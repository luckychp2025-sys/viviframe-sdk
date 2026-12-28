const transitions = {
  queued: {start: 'running', fail: 'failed'},
  running: {report: 'awaiting_review', fail: 'failed'},
  awaiting_review: {accept: 'completed', fail: 'failed'},
  completed: {},
  failed: {}
};

const signals = {
  queued: {state: 'idle', emotion: 'neutral'},
  running: {state: 'thinking', emotion: 'neutral'},
  awaiting_review: {state: 'listening', emotion: 'relaxed'},
  completed: {state: 'idle', emotion: 'happy'},
  failed: {state: 'idle', emotion: 'sad'}
};

export function taskSignal(state) {
  if (!Object.hasOwn(signals, state)) throw new Error('Unknown task state');
  return {...signals[state]};
}

function bounded(value, max, field) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) {
    throw new Error('Invalid ' + field + ' (1–' + max + ' characters)');
  }
  return value.trim();
}

/** In-memory simulator. A request ID belongs to exactly one title in this bridge. */
export function createDemoBridge({now = Date.now, idFactory = () => crypto.randomUUID()} = {}) {
  const requests = new Map(), tasks = new Map(), listeners = new Set();
  const pending = [];
  function publish(snapshot) {
    const task = Object.freeze(snapshot);
    tasks.set(task.id, task);
    // Deliver each revision to all subscribers before any reentrant updates.
    pending.push(task);
    if (pending.length === 1) {
      while (pending.length) {
        for (const listener of [...listeners]) {
          try { listener(pending[0]); }
          catch (error) { globalThis.reportError?.(error); }
        }
        pending.shift();
      }
    }
    return task;
  }

  function get(id) {
    if (!tasks.has(id)) throw new Error('Unknown task ID');
    return tasks.get(id);
  }

  function submit(request) {
    const requestId = bounded(request?.requestId, 128, 'request ID');
    const title = bounded(request?.title, 200, 'task title');
    if (requests.has(requestId)) {
      const task = get(requests.get(requestId));
      if (task.title !== title) throw new Error('Request ID already used for a different task');
      return task;
    }
    const id = bounded(idFactory(), 128, 'task ID');
    if (tasks.has(id)) throw new Error('Duplicate task ID');
    const task = {id, requestId, title, state: 'queued', summary: '', revision: 0, updatedAt: now()};
    requests.set(requestId, id);
    return publish(task);
  }

  function advance(id, event) {
    const task = get(id);
    const {type, summary, expectedRevision} = typeof event === 'string' ? {type: event} : event ?? {};
    if (expectedRevision !== undefined && expectedRevision !== task.revision) throw new Error('Stale task revision');
    const allowed = transitions[task.state];
    if (typeof type !== 'string' || !Object.hasOwn(allowed, type)) throw new Error('Invalid task transition from ' + task.state);
    let result = task.summary;
    if (type === 'report' || type === 'fail') {
      const fallback = type === 'report' ? 'Simulated result ready for review.' : 'Simulated failure.';
      result = summary === undefined ? fallback : bounded(summary, 1000, 'summary');
    }
    return publish({...task, state: allowed[type], summary: result, revision: task.revision + 1, updatedAt: now()});
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') throw new TypeError('Expected a task listener');
    listeners.add(listener);
    return () => listeners.delete(listener);
  }
  return {submit, get, advance, subscribe};
}
