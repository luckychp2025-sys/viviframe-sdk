import {test} from 'node:test';import assert from 'node:assert/strict';
import {makeGrokRequest,parseGrokResult,askProvider} from '../src/conversation.js';
test('Grok request uses stateless structured response and bounded input',()=>{
 const r=makeGrokRequest(' hello ');assert.equal(r.store,false);assert.equal(r.input[1].content,'hello');assert.equal(r.text.format.type,'json_schema');assert.ok(!('apiKey' in r));assert.throws(()=>makeGrokRequest(''));
});
test('Grok result extracts typed reply and rejects missing content',()=>{
 const result={output:[{type:'reasoning'},{type:'message',content:[{type:'output_text',text:'{"text":"Hello","emotion":"happy","intensity":0.8}'}]}]};assert.deepEqual(parseGrokResult(result),{text:'Hello',emotion:'happy',intensity:.8});assert.throws(()=>parseGrokResult({output:[]}));
});
test('offline provider never invokes fetch',async()=>{const res=await askProvider('hello',{mode:'mock',fetchImpl:()=>{throw Error('unexpected network')}});assert.equal(res.emotion,'happy')});
test('live provider error is explicit and not silently replaced with mock',async()=>{await assert.rejects(askProvider('hello',{mode:'grok',fetchImpl:async()=>({ok:false,json:async()=>({error:'Grok is disabled'})})}),/Grok is disabled/)});
test('browser voice selection never chooses a remote voice',async()=>{
 const {selectLocalVoice}=await import('../src/conversation.js');
 const voices=[{lang:'ko-KR',localService:false},{lang:'ko-KR',localService:true}];
 assert.equal(selectLocalVoice(voices,'ko-KR'),voices[1]);
 assert.equal(selectLocalVoice([{lang:'ko-KR',localService:false}],'ko-KR'),null);
});

test('provider list is isolated and lookup is explicit', async () => {
  const {listProviders} = await import('sei-avatar-sdk');
  const list = listProviders();
  assert.deepEqual(list.map(p => [p.id, p.requiresServer]), [['mock', false], ['grok', true]]);
  list.pop();
  assert.equal(listProviders().length, 2);
  for (const mode of ['missing', 'constructor', '__proto__', null]) {
    await assert.rejects(askProvider('hello', {mode}), /Unknown provider/);
  }
});

test('profile language localizes the sample without forwarding profile text', async () => {
  let called = false;
  const r = await askProvider('hello', {
    profile: {language: 'ja', personality: 'private'}, fetchImpl: () => { called = true; }
  });
  assert.match(r.text, /こんにちは/);
  assert.ok(!r.text.includes('private'));
  assert.equal(called, false);
});

test('live request accepts only bounded dialogue and explicit style fields', async () => {
  const history = Array.from({length: 12}, (_, i) => ({role:'user', text: String(i), token:'discard'}));
  const profile = {language:'ja', name:' A ', personality:'gentle', apiKey:'discard', voiceEnabled:true};
  const reply = {text:'Hi!', emotion:'happy', intensity:.4};
  const signal = new AbortController().signal;
  const actual = await askProvider(' hello ', {mode:'grok', history, profile, signal, fetchImpl: async (url, opts) => {
    assert.equal(url, '/api/reply');
    assert.equal(opts.method, 'POST');
    assert.equal(opts.mode, 'same-origin');
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.signal, signal);
    const body = JSON.parse(opts.body);
    assert.deepEqual(body.profile, {name:'A', language:'ja', personality:'gentle'});
    assert.equal(body.history.length, 8);
    assert.deepEqual(body.history[0], {role:'user', text:'4'});
    assert.ok(!opts.body.includes('discard'));
    const request = makeGrokRequest(body.message, body.history, profile);
    assert.ok(!JSON.stringify(request).includes('discard'));
    assert.equal(request.input[0].role, 'system');
    assert.ok(!request.input[0].content.includes('gentle'));
    assert.equal(request.input[1].role, 'user');
    assert.match(request.input[1].content, /gentle/);
    assert.equal(request.input.at(-1).content, 'hello');
    return {ok:true, json:async()=>({reply})};
  }});
  assert.deepEqual(actual, reply);
  assert.throws(() => makeGrokRequest('hi', [], {language:'unsupported'}));
});

test('multi-byte turns fit the gateway byte limit and newest history wins', async () => {
  const history = Array.from({length:8}, (_, i) => ({role:'assistant', text: i + '가'.repeat(1200)}));
  await askProvider('가'.repeat(1000), {mode:'grok', history, fetchImpl: async (_, opts) => {
    assert.ok(Buffer.byteLength(opts.body) <= 16000);
    const turns = JSON.parse(opts.body).history;
    assert.ok(turns.at(-1).text.startsWith('7'));
    assert.ok(turns.every(turn => turn.text.length <= 1000));
    return {ok:true, json:async()=>({reply:{text:'Ok', emotion:'neutral', intensity:0}})};
  }});
});

test('missing, unreachable and malformed live providers fail explicitly', async () => {
  for (const fetchImpl of [null, async()=>{throw new TypeError('offline')}, async()=>new Response('unavailable')]) {
    await assert.rejects(askProvider('hi', {mode:'grok', fetchImpl}), /npm run server/);
  }
  for (const reply of [{text:'Hi'}, {text:'Hi',emotion:'happy',intensity:2}, {text:'Hi',emotion:'no',intensity:.2}]) {
    await assert.rejects(askProvider('hi', {mode:'grok', fetchImpl:async()=>Response.json({reply})}), /Invalid/);
  }
  const signal = AbortSignal.abort();
  await assert.rejects(askProvider('hi', {mode:'grok', signal, fetchImpl: async()=>{throw signal.reason}}), {name:'AbortError'});
});
