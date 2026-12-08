/* Tests for the StarSense AutoAlign 2 helpers in js/20-align-methods.js: where the camera looks, when it refuses, and the start-up screens.
 * Run with:  node --test tests/*.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadCore } = require('./load-core.js');

const { run } = loadCore({ files: ['01-core-astro.js', '02-catalogs.js', '03-driver.js', '20-align-methods.js'] });
const call = (fn, ...args) => JSON.parse(run(`JSON.stringify((${fn})(${args.map(a => JSON.stringify(a)).join(',')}))`));

test('starSenseFields: three patches, spread out, inside the altitude limits', () => {
  const f = call('starSenseFields', { az: 100, alt: 40 });
  assert.equal(f.length, 3);
  for (const p of f) {
    assert.ok(p.alt >= 25 && p.alt <= 80, `alt ${p.alt}`);
    assert.ok(p.az >= 0 && p.az < 360, `az ${p.az}`);
  }
  assert.equal(new Set(f.map(p => p.az)).size, 3, 'three different azimuths');
});

test('starSenseFields: wraps azimuth past north and lifts a scope pointing near the horizon', () => {
  const f = call('starSenseFields', { az: 350, alt: 2 });
  assert.ok(f.every(p => p.az >= 0 && p.az < 360));
  assert.ok(
    f.every(p => p.alt >= 25),
    'never images the horizon haze'
  );
  const high = call('starSenseFields', { az: 10, alt: 88 });
  assert.ok(
    high.every(p => p.alt <= 80),
    'never images the zenith'
  );
});

test('starSenseBlocker: needs the camera fitted and a dark sky', () => {
  assert.equal(call('starSenseBlocker', { fitted: false, sunAlt: -30 }).b, 'Not fitted');
  assert.equal(call('starSenseBlocker', { fitted: true, sunAlt: 20 }).a, 'Sky too bright');
  assert.equal(
    call('starSenseBlocker', { fitted: true, sunAlt: -3 }).a,
    'Sky too bright',
    'civil twilight is still too bright'
  );
  assert.equal(call('starSenseBlocker', { fitted: true, sunAlt: -12 }), null);
});

test('startupScreens: the camera adds a detection screen and a time-and-location screen', () => {
  const plain = call('startupScreens', false, 'Phoenix');
  assert.deepEqual(
    plain.map(s => s.a),
    ['CPC Ready']
  );
  const fitted = call('startupScreens', true, 'Phoenix');
  assert.deepEqual(
    fitted.map(s => s.a),
    ['CPC Ready', 'StarSense 2', 'Time & location']
  );
  assert.equal(fitted[2].b, 'Phoenix');
});

test('startupScreens: plugging the camera into a scope that is already on shows only the detection screen', () => {
  assert.deepEqual(
    call('startupScreens', true, 'Phoenix', true).map(s => s.a),
    ['StarSense 2']
  );
  assert.deepEqual(call('startupScreens', false, 'Phoenix', true), []);
});
