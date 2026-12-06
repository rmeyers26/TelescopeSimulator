/* Tests for the simulated mount in js/03-driver.js (GoTo, alignment, tracking).
 * Run with:  node --test tests/*.test.js
 *
 * The mount has a hidden real-world setup error (`err`: north not exact, not levelled; `tilt`: tripod tilt).
 * Alignment is the mount learning those errors from objects the user centres. These tests set the hidden
 * errors to known values, "centre" objects the way a user would, and check what the mount learned.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadCore } = require('./load-core.js');

const { run } = loadCore({ files: ['01-core-astro.js', '03-driver.js'] });
// Run a function INSIDE the sandbox, where the app's globals (driver, simMs, eqToHor ...) live.
const inCtx = (fn, ...args) =>
  JSON.parse(run(`JSON.stringify((${fn})(${args.map(a => JSON.stringify(a)).join(',')}))`));

// Set-up code shared by the tests (runs in the sandbox): a fresh mount with chosen hidden errors.
const setup = (err, tilt) => {
  obs.lat = 33.448;
  obs.lon = -112.074;
  simMs = Date.UTC(2026, 11, 5, 3, 0);
  const d = new SimDriver();
  d.s.err = err;
  d.s.tilt = tilt;
  globalThis.D = d;
  // angle between two (az, alt) directions, degrees
  globalThis.hsep = (a, b) => {
    const A = a.az * D2R,
      B = b.az * D2R,
      p = a.alt * D2R,
      q = b.alt * D2R;
    return Math.acos(clamp(Math.sin(p) * Math.sin(q) + Math.cos(p) * Math.cos(q) * Math.cos(A - B), -1, 1)) * R2D;
  };
  // "Centre" a sky position by moving the encoders until the TRUE pointing is on it (what the user does with the arrows).
  globalThis.centre = o => {
    d.s.enc.az = norm360(o.az - d.s.err.az);
    const A = d.s.enc.az * D2R;
    d.s.enc.alt = o.alt - d.s.err.alt - d.s.tilt.a * Math.cos(A) - d.s.tilt.b * Math.sin(A);
  };
  // Run the mount until its current GoTo finishes.
  globalThis.settle = () => {
    for (let i = 0; i < 4000 && D.s.goto; i++) D.update(0.05);
  };
  // How far the tube really points from a sky position, degrees.
  globalThis.missBy = o => hsep(D.truth(), o);
};

run('globalThis.setup = ' + setup); // make it available to the code that runs inside the sandbox

const SKY_POINTS = [
  { az: 20, alt: 40 },
  { az: 140, alt: 55 },
  { az: 260, alt: 35 }
];

test('slew-rate and tracking tables match the CPC manual', () => {
  const rates = run('SLEW_RATES.map(x => +(x / SIDEREAL).toFixed(3))');
  assert.deepEqual([...rates].slice(0, 7), [0, 0.5, 1, 4, 8, 16, 64], 'keys 1-6 are multiples of sidereal');
  const deg = run('SLEW_RATES.slice(7)');
  assert.deepEqual([...deg], [0.5, 2, 3], 'keys 7-9 are 0.5, 2 and 3 degrees per second');
  assert.equal(run('SIDEREAL'), 0.004178);
  assert.deepEqual(JSON.parse(run('JSON.stringify(TRK_RATE)')), { off: 0, sidereal: 0, lunar: 0.549, solar: 0.0411 });
});

test('an unaligned mount points where it believes only by luck: the hidden error shows', () => {
  const miss = inCtx(() => {
    setup({ az: 3, alt: 0.8 }, { a: 0, b: 0 });
    const target = { az: 140, alt: 55 };
    const e = horToEq(target.alt, target.az, jdNow());
    D.gotoRaDec(e.ra, e.dec);
    settle();
    return missBy(target);
  });
  // an azimuth error of 3 deg shrinks by cos(alt) on the sky; add the 0.8 deg altitude error
  const expected = Math.hypot(3 * Math.cos(55 * (Math.PI / 180)), 0.8);
  assert.ok(
    Math.abs(miss - expected) < 0.15,
    `an unaligned GoTo should miss by about ${expected.toFixed(2)} deg, got ${miss}`
  );
});

test('one aligned object removes a constant offset (no tilt): GoTo lands within 0.05 degrees everywhere', () => {
  const worst = inCtx(points => {
    setup({ az: -2.5, alt: -0.6 }, { a: 0, b: 0 });
    centre(points[0]);
    D.addAlignPoint(points[0]);
    let worst = 0;
    for (const t of points) {
      const e = horToEq(t.alt, t.az, jdNow());
      D.gotoRaDec(e.ra, e.dec);
      settle();
      worst = Math.max(worst, missBy(t));
    }
    return worst;
  }, SKY_POINTS);
  assert.ok(worst < 0.05, `worst miss ${worst}`);
});

test('with a tilted tripod, one object is not enough but three objects measure the tilt', () => {
  const [one, three] = inCtx(points => {
    const tilt = { a: 0.7, b: -0.5 };
    const trial = n => {
      setup({ az: 2, alt: 0.5 }, tilt);
      for (const p of points.slice(0, n)) {
        centre(p);
        D.addAlignPoint(p);
      }
      // test on spots away from the aligned objects
      let worst = 0;
      for (const t of [
        { az: 80, alt: 60 },
        { az: 200, alt: 30 },
        { az: 320, alt: 50 }
      ]) {
        const e = horToEq(t.alt, t.az, jdNow());
        D.gotoRaDec(e.ra, e.dec);
        settle();
        worst = Math.max(worst, missBy(t));
      }
      return worst;
    };
    return [trial(1), trial(3)];
  }, SKY_POINTS);
  assert.ok(one > 0.3, `one-object alignment should leave a tilt error, got ${one}`);
  assert.ok(three < 0.05, `three-object alignment should remove it, got ${three}`);
});

test('addAlignPoint counts objects, and clearAlign forgets them', () => {
  const r = inCtx(points => {
    setup({ az: 1, alt: 0.2 }, { a: 0, b: 0 });
    const counts = points.map(p => {
      centre(p);
      return D.addAlignPoint(p);
    });
    const before = D.state().aligned;
    D.clearAlign();
    return { counts, before, after: D.state().aligned, corr: D.s.corr };
  }, SKY_POINTS);
  assert.deepEqual(r.counts, [1, 2, 3]);
  assert.equal(r.before, 3);
  assert.equal(r.after, 0);
  assert.deepEqual(r.corr, { az: 0, alt: 0, a: 0, b: 0 });
});

test('autoAlign (plate solving) recovers the mount model to within a few arc-minutes', () => {
  const worst = inCtx(() => {
    setup({ az: -3, alt: 0.9 }, { a: 0.6, b: 0.3 });
    D.autoAlign();
    let worst = 0;
    for (const t of [
      { az: 30, alt: 45 },
      { az: 150, alt: 60 },
      { az: 250, alt: 30 },
      { az: 330, alt: 70 }
    ]) {
      const e = horToEq(t.alt, t.az, jdNow());
      D.gotoRaDec(e.ra, e.dec);
      settle();
      worst = Math.max(worst, missBy(t));
    }
    return worst;
  });
  assert.ok(worst < 0.15, `worst miss ${worst}`);
});

test('GoTo below the horizon is refused; above the horizon is accepted', () => {
  const r = inCtx(() => {
    setup({ az: 0, alt: 0 }, { a: 0, b: 0 });
    D.addAlignPoint({ az: 100, alt: 30 }); // (encoders are at 0,0, so this just sets an offset)
    const low = horToEq(-10, 100, jdNow()),
      high = horToEq(40, 100, jdNow());
    return [D.gotoRaDec(low.ra, low.dec), D.gotoRaDec(high.ra, high.dec)];
  });
  assert.equal(r[0].ok, false);
  assert.equal(r[0].reason, 'below horizon');
  assert.equal(r[1].ok, true);
});

test('stop() cancels a GoTo in progress', () => {
  const r = inCtx(() => {
    setup({ az: 0, alt: 0 }, { a: 0, b: 0 });
    const e = horToEq(60, 200, jdNow());
    D.gotoRaDec(e.ra, e.dec);
    D.update(0.05);
    const during = D.state().slewing;
    D.stop();
    return { during, after: D.state().slewing };
  });
  assert.deepEqual(r, { during: true, after: false });
});

test('sidereal tracking keeps a target in the field for hours; with tracking off the sky drifts away', () => {
  const r = inCtx(() => {
    const t = { az: 140, alt: 55 };
    const trial = mode => {
      setup({ az: -2, alt: 0.4 }, { a: 0, b: 0 });
      centre(t);
      D.addAlignPoint(t);
      const e = horToEq(t.alt, t.az, jdNow());
      D.setTracking(mode);
      D.gotoRaDec(e.ra, e.dec);
      settle();
      const startSky = e; // the target's sky position (RA/Dec) never changes
      simMs += 2 * 3600 * 1000; // two hours later
      for (let i = 0; i < 200; i++) D.update(0.05);
      const now = eqToHor(startSky.ra, startSky.dec, jdNow()); // where that star is now
      return hsep(D.truth(), now);
    };
    return { sidereal: trial('sidereal'), off: trial('off') };
  });
  assert.ok(r.sidereal < 0.1, `sidereal tracking drifted ${r.sidereal} deg in 2 hours`);
  assert.ok(r.off > 20, `without tracking the star should move about 30 degrees in 2 hours, moved ${r.off}`);
});

test('lunar and solar tracking drift against the stars at the manual rates (0.549 and 0.0411 deg/hour of RA)', () => {
  const r = inCtx(() => {
    const t = { az: 140, alt: 55 };
    const driftAfterTwoHours = mode => {
      setup({ az: 0, alt: 0 }, { a: 0, b: 0 });
      centre(t);
      D.addAlignPoint(t);
      const e = horToEq(t.alt, t.az, jdNow());
      D.setTracking(mode);
      D.gotoRaDec(e.ra, e.dec);
      settle();
      simMs += 2 * 3600 * 1000;
      for (let i = 0; i < 200; i++) D.update(0.05);
      return { drift: hsep(D.truth(), eqToHor(e.ra, e.dec, jdNow())), dec: e.dec };
    };
    return {
      sidereal: driftAfterTwoHours('sidereal'),
      lunar: driftAfterTwoHours('lunar'),
      solar: driftAfterTwoHours('solar')
    };
  });
  const cosDec = Math.cos((r.lunar.dec * Math.PI) / 180);
  assert.ok(r.sidereal.drift < 0.05, `sidereal ${r.sidereal.drift}`);
  assert.ok(
    Math.abs(r.lunar.drift - 0.549 * 2 * cosDec) < 0.1,
    `lunar drift ${r.lunar.drift}, expected ${(0.549 * 2 * cosDec).toFixed(2)}`
  );
  assert.ok(
    Math.abs(r.solar.drift - 0.0411 * 2 * cosDec) < 0.05,
    `solar drift ${r.solar.drift}, expected ${(0.0411 * 2 * cosDec).toFixed(2)}`
  );
});
