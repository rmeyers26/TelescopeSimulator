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

test('starSenseCenterCheck: the finder step is forgiving, the eyepiece step is strict', () => {
  assert.equal(call('starSenseCenterCheck', 2, 'finder'), null);
  assert.ok(call('starSenseCenterCheck', 4, 'finder'));
  assert.equal(call('starSenseCenterCheck', 0.2, 'eyepiece'), null);
  assert.ok(call('starSenseCenterCheck', 1, 'eyepiece'), 'a star 1 degree off is outside a high-power field');
});

test('starSenseManualCheck: low sky and nearby points are refused', () => {
  assert.equal(call('starSenseManualCheck', [], { az: 90, alt: 40 }), null);
  assert.ok(call('starSenseManualCheck', [], { az: 90, alt: 10 }), 'too low');
  const first = [{ az: 90, alt: 45 }];
  assert.ok(call('starSenseManualCheck', first, { az: 120, alt: 45 }), 'second point must be 60 degrees away');
  assert.equal(call('starSenseManualCheck', first, { az: 200, alt: 50 }), null);
  const two = [first[0], { az: 200, alt: 50 }];
  assert.ok(call('starSenseManualCheck', two, { az: 100, alt: 50 }), 'third point must be 30 degrees from both');
  assert.equal(call('starSenseManualCheck', two, { az: 330, alt: 40 }), null);
});

test('starSensePreciseApplies: needs the camera, an alignment, power, a dark sky and an idle controller', () => {
  const ok = { fitted: true, precise: true, aligned: 3, powered: true, busy: false, mode: 'idle', sunAlt: -30 };
  assert.equal(call('starSensePreciseApplies', ok), true);
  for (const bad of [
    { fitted: false },
    { precise: false },
    { aligned: 0 },
    { powered: false },
    { busy: true },
    { mode: 'center' },
    { sunAlt: 20 }
  ])
    assert.equal(call('starSensePreciseApplies', { ...ok, ...bad }), false, JSON.stringify(bad));
});

test('starSensePreciseOffset: tiny once calibrated, a fraction of a degree before', () => {
  const off = { az: 0.3, alt: -0.2 };
  const after = call('starSensePreciseOffset', true, off);
  assert.ok(Math.abs(after.az) < 0.05 && Math.abs(after.alt) < 0.05);
  const before = call('starSensePreciseOffset', false, off);
  assert.ok(Math.hypot(before.az, before.alt) > 0.2);
});

test('ssRandomOffset: always a quarter to a half degree', () => {
  for (let i = 0; i < 20; i++) {
    const o = call('ssRandomOffset'),
      d = Math.hypot(o.az, o.alt);
    assert.ok(d >= 0.25 && d <= 0.45 + 1e-9, `offset ${d}`);
  }
});
