/* Tests for the object catalog and sky computation in js/02-catalogs.js.
 * Run with:  node --test tests/*.test.js
 *
 * Two kinds of test: (1) data checks that catch typos in the big text tables, and (2) computeSky() checks
 * against independent facts (a star crossing the meridian, Moon phases, Polaris near the pole).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadCore } = require('./load-core.js');

const { run } = loadCore({ files: ['01-core-astro.js', '02-catalogs.js'] });
const near = (actual, expected, tol, msg) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${msg || ''} expected ${expected} ± ${tol}, got ${actual}`);

const J2000_MS = Date.UTC(2000, 0, 1, 12); // 2000-01-01 12:00 UT (JD 2451545.0)
// Point the simulator at a place and time, then recompute every object's sky position.
const setSky = (ms, lat = 33.448, lon = -112.074) => {
  run(`obs.lat = ${lat}; obs.lon = ${lon}; simMs = ${ms}; computeSky();`);
};
const obj = id => JSON.parse(run(`JSON.stringify(OBJ.find(o => o.id === '${id}'))`));

/* ---------- 1. data checks ---------- */

test('catalog sizes: 222 sky objects (Sun, Moon, 5 planets, stars, deep-sky) and 27 extras', () => {
  assert.equal(run('OBJ.length'), 222);
  assert.equal(run('CAT.length'), 27);
  assert.equal(run("OBJ.filter(o => o.type === 'planet').length"), 5);
});

test('every id is unique (a duplicate would make the wrong object get selected)', () => {
  const dupes = run(`(() => {
    const seen = {}, dupes = [];
    [...OBJ, ...CAT].forEach(o => { if (seen[o.id]) dupes.push(o.id); seen[o.id] = 1; });
    return dupes;
  })()`);
  assert.deepEqual([...dupes], []);
});

test('stars, deep-sky objects and extras have coordinates in range (RA 0-360, Dec -90..90) and a magnitude', () => {
  const bad = run(`[...OBJ, ...CAT]
    .filter(o => !['sun', 'moon', 'planet'].includes(o.type))
    .filter(o => !(o.ra >= 0 && o.ra < 360 && o.dec >= -90 && o.dec <= 90 && Number.isFinite(o.mag)))
    .map(o => o.id)`);
  assert.deepEqual([...bad], []);
});

test('all 110 Messier objects are present', () => {
  const missing = run(`(() => {
    const m = [];
    for (let i = 1; i <= 110; i++) if (!OBJ.find(o => o.id === 'M' + i)) m.push(i);
    return m;
  })()`);
  assert.deepEqual([...missing], []);
});

test('deep-sky objects have a known kind, a positive size and a positive aspect ratio', () => {
  const bad = run(`OBJ.filter(o => o.type === 'dso')
    .filter(o => !KIND_NAME[o.kind] || !(o.size > 0) || !(o.ar > 0))
    .map(o => o.id)`);
  assert.deepEqual([...bad], []);
});

test('every constellation code used by an object has a full name', () => {
  const unknown = run(`[...new Set([...OBJ, ...CAT].filter(o => o.con && !CON_NAMES[o.con]).map(o => o.con))]`);
  assert.deepEqual([...unknown], []);
});

test('only stars brighter than magnitude 8 are loaded from the star table', () => {
  assert.equal(run("OBJ.filter(o => o.type === 'star' && o.mag >= 8).length"), 0);
});

test('spot checks against published coordinates (RA in degrees)', () => {
  near(obj('Sirius').ra, 101.287, 0.05, 'Sirius RA');
  near(obj('Sirius').dec, -16.716, 0.01, 'Sirius Dec');
  near(obj('Vega').ra, 279.235, 0.05, 'Vega RA');
  near(obj('Vega').dec, 38.784, 0.01, 'Vega Dec');
  near(obj('Polaris').dec, 89.264, 0.01, 'Polaris Dec');
  near(obj('M31').ra, 10.685, 0.05, 'Andromeda Galaxy RA');
  near(obj('M31').dec, 41.269, 0.01, 'Andromeda Galaxy Dec');
  const brightest = JSON.parse(
    run(`JSON.stringify(OBJ.filter(o => o.type === 'star').sort((a, b) => a.mag - b.mag)[0].id)`)
  );
  assert.equal(brightest, 'Sirius', 'brightest star in the sky');
});

test('the Messier/NGC extra tables agree with the objects actually loaded (position, kind, brightness)', () => {
  // Rows for objects already defined in the first table are otherwise ignored, so a typo there would go unnoticed.
  // Brightness may differ by up to 1 magnitude: published catalogs disagree (e.g. M37 is 5.6 or 6.2).
  const problems = run(`(() => {
    const out = [];
    const check = (table, prefix) => table.split(';').forEach(row => {
      const f = row.split(','), o = OBJ.find(x => x.id === prefix + f[0]);
      if (!o) { out.push(prefix + f[0] + ' is missing'); return; }
      if (Math.abs(o.ra - f[3] * 15) > 0.3) out.push(o.id + ' RA ' + o.ra / 15 + ' vs ' + f[3]);
      if (Math.abs(o.dec - f[4]) > 0.1) out.push(o.id + ' Dec ' + o.dec + ' vs ' + f[4]);
      if (Math.abs(o.mag - f[5]) > 1) out.push(o.id + ' mag ' + o.mag + ' vs ' + f[5]);
      if (o.kind !== f[2]) out.push(o.id + ' kind ' + o.kind + ' vs ' + f[2]);
    });
    check(MESSIER_TXT, 'M');
    check(NGC_TXT, 'NGC');
    return out;
  })()`);
  assert.deepEqual([...problems], []);
});

/* ---------- 2. computeSky ---------- */

test('computeSky gives every object a finite position: altitude -90..90, azimuth 0..360', () => {
  setSky(Date.UTC(2026, 11, 5, 3, 0));
  const bad = run(`[...OBJ, ...CAT].filter(o =>
      !(Number.isFinite(o.alt) && o.alt >= -90 && o.alt <= 90 && Number.isFinite(o.az) && o.az >= 0 && o.az < 360 &&
        Number.isFinite(o.cra) && Number.isFinite(o.cdec))).map(o => o.id)`);
  assert.deepEqual([...bad], []);
});

test('a star on the meridian: Sirius at J2000 stands 90 - |lat - dec| high, due south', () => {
  // Choose the longitude so the local sidereal time equals Sirius's RA at J2000 (no precession then).
  const lat = 33.448;
  const sirius = obj('Sirius');
  const lon = ((sirius.ra - run('lstDeg(2451545.0) - obs.lon') + 540) % 360) - 180;
  setSky(J2000_MS, lat, lon);
  const s = obj('Sirius');
  near(s.alt, 90 - (lat - sirius.dec), 0.01, 'altitude');
  near(s.az, 180, 0.05, 'azimuth');
});

test("Polaris stays near the observer's latitude all night", () => {
  for (const hour of [0, 4, 8, 12, 16, 20]) {
    setSky(Date.UTC(2026, 11, 5, hour));
    const p = obj('Polaris');
    near(p.alt, 33.448, 1.0, `altitude at ${hour}h UT`);
    assert.ok(p.az < 3 || p.az > 357, `azimuth near north, got ${p.az}`);
  }
});

test('Sun at J2000: Dec about -23 degrees, angular size about 0.54 degrees', () => {
  setSky(J2000_MS);
  const sun = obj('sun');
  near(sun.cdec, -23.0, 0.5, 'declination');
  near(sun.diam, 0.5332 / 0.983, 0.003, 'diameter in degrees');
});

test('Moon phase: dark at new moon, bright at full moon (January 2000)', () => {
  setSky(Date.UTC(2000, 0, 6, 18, 14)); // new moon
  assert.ok(run('MOON.illum') < 0.03, `new moon illumination ${run('MOON.illum')}`);
  setSky(Date.UTC(2000, 0, 21, 4, 40)); // full moon
  assert.ok(run('MOON.illum') > 0.97, `full moon illumination ${run('MOON.illum')}`);
  setSky(Date.UTC(2000, 0, 14, 5, 34)); // first quarter
  near(run('MOON.illum'), 0.5, 0.08, 'first quarter illumination');
  assert.ok(Number.isFinite(run('MOON.limb')), 'bright-limb angle is a number');
});

test('Moon apparent size stays between 0.48 and 0.57 degrees', () => {
  for (let day = 0; day < 30; day += 2) {
    setSky(J2000_MS + day * 86400000);
    const d = run('MOON.diam');
    assert.ok(d > 0.48 && d < 0.57, `day ${day}: ${d}`);
  }
});

test('Moon is seen lower than the geocentric prediction (parallax), by less than 1 degree', () => {
  setSky(Date.UTC(2000, 0, 21, 4, 40)); // full moon, evening in Arizona: Moon above the horizon
  const jd = run('jdNow()');
  const geo = run(`(() => { const q = moonEq(${jd} - 2451543.5); return eqToHor(q.ra, q.dec, ${jd}); })()`);
  const shown = obj('moon');
  assert.ok(geo.alt > 5, `test setup: Moon should be well above the horizon, got ${geo.alt}`);
  const drop = geo.alt - shown.alt;
  assert.ok(drop > 0.2 && drop < 1.0, `parallax drop ${drop}`);
});

test('planet apparent sizes are plausible (degrees)', () => {
  // Real extremes in arcseconds / 3600: Mercury 4.5-13", Venus 9.7-66", Mars 3.5-25", Jupiter 29.8-50.1", Saturn 14.5-20.1" (a little slack added).
  const ranges = {
    Mercury: [0.0011, 0.0038],
    Venus: [0.0026, 0.0187],
    Mars: [0.0009, 0.0071],
    Jupiter: [0.0082, 0.0142],
    Saturn: [0.0039, 0.0057]
  };
  for (const [name, [lo, hi]] of Object.entries(ranges)) {
    for (let year = 2000; year < 2012; year++) {
      setSky(Date.UTC(year, 5, 1));
      const d = obj(name.toLowerCase()).diam;
      assert.ok(d > lo && d < hi, `${name} ${year}: ${d}`);
    }
  }
});
