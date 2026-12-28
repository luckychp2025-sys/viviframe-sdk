import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createDemoBridge, taskSignal} from 'sei-avatar-sdk';

const request = {requestId:'r1', title:'  Draft a sample outline  '};

test('submission is idempotent and snapshots are immutable and ordered', () => {
  let tick = 40;
  const bridge = createDemoBridge({now: () => ++tick, idFactory: () => 't1'});
  const log = [];
  const unsubscribe = bridge.subscribe(task => log.push(task));
  const task = bridge.submit(request);
  assert.equal(task.id, 't1');
  assert.equal(task.title, 'Draft a sample outline');
  assert.equal(task.updatedAt, 41);
  assert.throws(() => {task.state = 'completed'}, TypeError);
  assert.equal(bridge.submit(request), task);
  assert.throws(() => bridge.submit({...request, title:'Different request'}));
  assert.throws(() => bridge.advance('t1', 'accept'));
  const running = bridge.advance('t1', 'start');
  assert.equal(bridge.submit(request), running);
  assert.throws(() => bridge.advance('t1', 'start'));
  assert.throws(() => bridge.advance('t1', 'accept'));
  assert.throws(() => bridge.advance('t1', {type:'fail', expectedRevision:task.revision}), /Stale/);
  const review = bridge.advance('t1', {type:'report', summary:'Draft ready', expectedRevision:running.revision});
  assert.equal(bridge.get('t1'), review);
  assert.equal(review.summary, 'Draft ready');
  assert.throws(() => bridge.advance('t1', 'report'));
  const done = bridge.advance('t1', 'accept');
  assert.equal(done.state, 'completed');
  assert.equal(done.summary, 'Draft ready');
  assert.equal(bridge.submit(request), done);
  for (const event of ['start','report','accept','fail']) assert.throws(() => bridge.advance('t1', event));
  assert.deepEqual(log.map(t=>t.state), ['queued','running','awaiting_review','completed']);
  assert.deepEqual(log.map(t=>t.revision), [0,1,2,3]);
  assert.equal(bridge.get('t1'), done);
  unsubscribe();
  assert.throws(() => bridge.submit({...request, requestId:'r2'}), /Duplicate task ID/);
});

test('failure is terminal, with independent tasks and removable listeners', () => {
  const bridge = createDemoBridge();
  let calls = 0;
  const off = bridge.subscribe(() => calls++);
  const ids = new Set();
  for (const steps of [[], ['start'], ['start','report']]) {
    const {id} = bridge.submit({...request, requestId:'req-' + steps.length});
    ids.add(id);
    off();
    for (const step of steps) bridge.advance(id, step);
    const failed = bridge.advance(id, {type:'fail', summary:'Simulation stopped'});
    assert.equal(failed.state, 'failed');
    assert.equal(failed.summary, 'Simulation stopped');
    for (const event of ['start','report','accept','fail']) assert.throws(() => bridge.advance(id, event));
    assert.equal(bridge.get(id), failed);
  }
  assert.equal(calls, 1);
  assert.equal(ids.size, 3);
});

test('invalid requests, ids, events and summaries cannot change state', () => {
  const bridge = createDemoBridge();
  assert.throws(() => bridge.get('missing'));
  assert.throws(() => bridge.advance('missing', 'start'));
  assert.throws(() => bridge.subscribe(null));
  for (const patch of [{title:' '},{title:123},{title:'x'.repeat(201)},{requestId:''},{requestId:null}]) {
    assert.throws(() => bridge.submit({...request, ...patch}));
  }
  const task = bridge.submit(request);
  for (const event of [null, 'toString', 'completed', {type:'fail',summary:'a'.repeat(1001)}]) {
    assert.throws(() => bridge.advance(task.id, event));
    assert.equal(bridge.get(task.id), task);
  }
});

test('every task state maps to a runtime signal', () => {
  for (const [state, avatarState, emotion] of [
    ['queued','idle','neutral'], ['running','thinking','neutral'],
    ['awaiting_review','listening','relaxed'], ['completed','idle','happy'], ['failed','idle','sad']
  ]) assert.deepEqual(taskSignal(state), {state:avatarState, emotion});
  assert.throws(() => taskSignal('not-a-state'));
});

test('a subscriber starting the task preserves event order for other listeners', () => {
  const bridge = createDemoBridge();
  const log = [];
  bridge.subscribe(task => { if (task.state === 'queued') bridge.advance(task.id, 'start'); });
  bridge.subscribe(task => log.push(task.state));
  const task = bridge.submit(request);
  assert.deepEqual(log, ['queued', 'running']);
  assert.equal(bridge.get(task.id).state, 'running');
});
