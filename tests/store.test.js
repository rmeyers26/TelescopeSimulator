/* Tests for the `store` localStorage helper in js/01-core-astro.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadCore } = require('./load-core.js');

// A tiny in-memory stand-in for the browser's localStorage.
const fakeStorage = () => {
  const data = new Map();
  return {
    getItem: k => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: k => data.delete(k)
  };
};
// A storage that throws on every call, like a browser with storage blocked.
const blockedStorage = () => {
  const boom = () => {
    throw new Error('SecurityError');
  };
  return { getItem: boom, setItem: boom, removeItem: boom };
};

test('get/set/remove round trip, with fallback for missing keys', () => {
  const { run } = loadCore({ localStorage: fakeStorage() });
  assert.equal(run("store.get('nope')"), null);
  assert.equal(run("store.get('nope', 'dflt')"), 'dflt');
  run("store.set('a', 1)");
  assert.equal(run("store.get('a')"), '1'); // values come back as strings
  run("store.remove('a')");
  assert.equal(run("store.get('a')"), null);
});

test('getJSON/setJSON keep objects intact, and bad JSON falls back', () => {
  const ls = fakeStorage();
  const { run } = loadCore({ localStorage: ls });
  run("store.setJSON('badges', {moon: 123, ok: true})");
  assert.deepEqual(JSON.parse(JSON.stringify(run("store.getJSON('badges')"))), { moon: 123, ok: true });
  ls.setItem('broken', '{not json');
  assert.equal(JSON.stringify(run("store.getJSON('broken', {})")), '{}');
});

test('never throws when storage is blocked or missing', () => {
  for (const localStorage of [blockedStorage(), undefined]) {
    const { run } = loadCore({ localStorage });
    assert.doesNotThrow(() => run("store.set('a', '1'); store.remove('a'); store.setJSON('b', {})"));
    assert.equal(run("store.get('a', 'fallback')"), 'fallback');
    assert.equal(run("store.getJSON('b', 42)"), 42);
  }
});
