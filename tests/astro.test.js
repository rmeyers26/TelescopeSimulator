/* Tests for the astronomy math in js/01-core-astro.js.
 * Run with:  node --test tests/
 *
 * Expected values come from facts independent of the code (equinoxes, J2000, Polaris near the pole, ...),
 * not from the code's own output, so a failure means the math really is off.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadCore } = require('./load-core.js');

const { run } = loadCore();
// assert.equal is exact; for real-number results we allow a tolerance (in degrees unless noted).
const near = (actual, expected, tol, msg) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${msg || ''} expected ${expected} ± ${tol}, got ${actual}`);

// Schlyter day number used by sunGeo/moonEq/planetEq: days since 1999-12-31 00:00 UT (JD 2451543.5).
const dayNumber = jd => jd - 2451543.5;
const J2000 = 2451545.0; // 2000-01-01 12:00 UT

test('angle helpers: norm360, wrap180, clamp', () => {
  assert.equal(run('norm360(-10)'), 350);
  assert.equal(run('norm360(370)'), 10);
  assert.equal(run('norm360(0)'), 0);
  assert.equal(run('wrap180(190)'), -170);
  assert.equal(run('wrap180(-190)'), 170);
  assert.equal(run('clamp(5, 0, 3)'), 3);
  assert.equal(run('clamp(-5, 0, 3)'), 0);
  assert.equal(run('clamp(2, 0, 3)'), 2);
});

test('angSep: separation between two sky positions', () => {
  const sep = (r1, d1, r2, d2) => run(`angSep({ra:${r1},dec:${d1}},{ra:${r2},dec:${d2}})`);
  near(sep(10, 20, 10, 20), 0, 1e-6, 'same point');
  near(sep(0, 0, 90, 0), 90, 1e-9, 'quarter turn along the equator');
  near(sep(0, 0, 180, 0), 180, 1e-9, 'opposite points');
  near(sep(0, 0, 0, 90), 90, 1e-9, 'equator to pole');
});

test('local sidereal time at J2000 on the Greenwich meridian is 280.46 degrees (18h41m50.5s)', () => {
  run('obs.lon = 0');
  near(run(`lstDeg(${J2000})`), 280.46061837, 1e-6);
  run('obs.lon = -112.074'); // restore Phoenix
});

test('sidereal time moves ~360.98 degrees per day, and east longitude adds to it', () => {
  run('obs.lon = 0');
  const a = run(`lstDeg(${J2000})`),
    b = run(`lstDeg(${J2000 + 1})`);
  near((b - a + 360) % 360, 0.98564736629, 1e-6, 'one solar day gains ~0.9856 deg');
  run('obs.lon = 15');
  near(run(`lstDeg(${J2000})`), (280.46061837 + 15) % 360, 1e-6, '15 deg east = +1 hour');
  run('obs.lon = -112.074');
});

test('eqToHor: a star on the meridian at Dec 0 has altitude 90 - latitude', () => {
  run('obs.lat = 33.448; obs.lon = 0');
  const lst = run(`lstDeg(${J2000})`);
  const { alt, az } = run(`eqToHor(${lst}, 0, ${J2000})`); // hour angle 0 = crossing due south
  near(alt, 90 - 33.448, 1e-6, 'altitude');
  near(az, 180, 1e-6, 'azimuth due south');
  run('obs.lon = -112.074');
});

test('eqToHor: Polaris sits at about the observer latitude, at any time of night', () => {
  run('obs.lat = 33.448');
  for (const hours of [0, 3, 6, 9, 12, 18]) {
    const { alt, az } = run(`eqToHor(37.95, 89.26, ${J2000 + hours / 24})`);
    near(alt, 33.448, 0.8, `altitude at +${hours}h`); // Polaris is 0.74 deg from the pole
    assert.ok(az < 2 || az > 358, `azimuth should be near north, got ${az}`);
  }
});

test('horToEq undoes eqToHor (round trip)', () => {
  run('obs.lat = 33.448; obs.lon = -112.074');
  for (const [ra, dec] of [
    [10, 20],
    [200, -40],
    [310.5, 55.25],
    [0.5, 0]
  ]) {
    const back = run(
      `(()=>{const h=eqToHor(${ra},${dec},${J2000 + 0.37});return horToEq(h.alt,h.az,${J2000 + 0.37});})()`
    );
    near(back.dec, dec, 1e-6, `dec of (${ra},${dec})`);
    near(Math.abs(back.ra - ra) % 360, 0, 1e-6, `ra of (${ra},${dec})`);
  }
});

test('precess: no change at J2000, and about 46 arcseconds of RA per year at RA=0, Dec=0', () => {
  const same = run(`precess(123.4, -20, ${J2000})`);
  near(same.ra, 123.4, 1e-12);
  near(same.dec, -20, 1e-12);
  const oneYear = run(`precess(0, 0, ${J2000 + 365.25})`);
  near(oneYear.ra, 46.1 / 3600, 1e-6, 'RA shift in degrees');
});

test("kepler: solves Kepler's equation (E - e*sin E = M)", () => {
  assert.equal(run('kepler(90, 0)'), Math.PI / 2); // a circle: E equals M
  for (const [M, e] of [
    [30, 0.1],
    [90, 0.5],
    [250, 0.2],
    [10, 0.0549]
  ]) {
    const E = run(`kepler(${M}, ${e})`);
    near(E - e * Math.sin(E), (M * Math.PI) / 180, 1e-9, `M=${M}, e=${e}`);
  }
});

test('Sun at J2000 is near RA 18h45m, Dec -23 degrees, 0.983 AU away', () => {
  const d = dayNumber(J2000);
  const sun = run(`(()=>{const s=sunGeo(${d});const q=eclToEq(s.x,s.y,0,${d});q.r=s.r;return q;})()`);
  near(sun.ra, 281.3, 1.0, 'RA (18h45m = 281.3 deg)');
  near(sun.dec, -23.0, 0.5, 'declination');
  near(sun.r, 0.983, 0.002, 'distance in AU (near perihelion)');
});

test('Sun declination at the 2000 equinox and solstice', () => {
  const dec = jd => {
    const d = dayNumber(jd);
    return run(`(()=>{const s=sunGeo(${d});return eclToEq(s.x,s.y,0,${d}).dec;})()`);
  };
  near(dec(2451623.8159), 0, 0.15, 'March equinox 2000-03-20 07:35 UT'); // JD 2451623.8159
  near(dec(2451716.575), 23.44, 0.05, 'June solstice 2000-06-21 01:48 UT'); // JD 2451716.5750
});

test('Moon: close to the Sun at new moon, opposite at full moon (January 2000)', () => {
  const elongation = jd => {
    const d = dayNumber(jd);
    return run(`(()=>{const s=sunGeo(${d});return angSep(eclToEq(s.x,s.y,0,${d}),moonEq(${d}));})()`);
  };
  assert.ok(elongation(2451550.2597) < 6, 'new moon 2000-01-06 18:14 UT'); // Moon latitude keeps it within ~5 deg
  assert.ok(elongation(2451564.6944) > 173, 'full moon 2000-01-21 04:40 UT');
});

test('Moon distance stays within its real range (55.9 to 63.8 Earth radii)', () => {
  for (let day = 0; day < 60; day += 1.5) {
    const dist = run(`moonEq(${dayNumber(J2000) + day}).dist`);
    assert.ok(dist > 55.5 && dist < 64.2, `day ${day}: ${dist}`);
  }
});

test('planets: geocentric distances stay inside their possible ranges (AU)', () => {
  const ranges = {
    Mercury: [0.54, 1.46],
    Venus: [0.26, 1.74],
    Mars: [0.37, 2.68],
    Jupiter: [3.9, 6.5],
    Saturn: [7.9, 11.1]
  };
  for (const [name, [lo, hi]] of Object.entries(ranges)) {
    for (let day = 0; day < 3650; day += 97) {
      const q = run(`planetEq('${name}', ${dayNumber(J2000) + day})`);
      assert.ok(q.dist > lo && q.dist < hi, `${name} day ${day}: ${q.dist}`);
      assert.ok(q.ra >= 0 && q.ra < 360 && Math.abs(q.dec) < 30, `${name} position sane`);
    }
  }
});

test('Moon position matches a published worked example (Meeus, Astronomical Algorithms, ex. 47.a)', () => {
  // 1992 April 12, 0h: Moon RA 134.688 deg, Dec +13.768 deg, distance 368,410 km (= 57.76 Earth radii).
  // The app uses a low-precision formula, so we allow about half a degree.
  const q = run(`moonEq(${dayNumber(2448724.5)})`);
  near(q.ra, 134.688, 0.6, 'RA');
  near(q.dec, 13.768, 0.6, 'Dec');
  near(q.dist, 368410 / 6378.14, 0.5, 'distance in Earth radii');
});
