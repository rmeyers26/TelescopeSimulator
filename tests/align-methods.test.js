/* Tests for js/20-align-methods.js: SkyAlign identification, candidates, centring, alignment quality.
 * Run with:  node --test tests/*.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadCore } = require('./load-core.js');

const { run } = loadCore({ files: ['01-core-astro.js', '02-catalogs.js', '03-driver.js', '20-align-methods.js'] });
const inCtx = (fn, ...args) =>
  JSON.parse(run(`JSON.stringify((${fn})(${args.map(a => JSON.stringify(a)).join(',')}))`));

// Sandbox helpers: put the observer somewhere at some time, update every object's sky position, make a mount.
const setup = (lat, lon, ms, err, tilt) => {
  obs.lat = lat;
  obs.lon = lon;
  simMs = ms;
  computeSky();
  const d = new SimDriver();
  d.s.err = err || { az: 0, alt: 0 };
  d.s.tilt = tilt || { a: 0, b: 0 };
  globalThis.D = d;
  // Encoder reading when the tube truly points at sky position o (what the user does by centring with the arrows).
  globalThis.encFor = o => {
    const az = norm360(o.az - d.s.err.az),
      A = az * D2R;
    return { az, alt: o.alt - d.s.err.alt - d.s.tilt.a * Math.cos(A) - d.s.tilt.b * Math.sin(A) };
  };
};
run('globalThis.setup = ' + setup);

test('dirSep: angle between two az/alt directions', () => {
  const sep = (a, b) => run(`dirSep(${JSON.stringify(a)}, ${JSON.stringify(b)})`);
  assert.equal(sep({ az: 10, alt: 20 }, { az: 10, alt: 20 }), 0);
  assert.ok(Math.abs(sep({ az: 0, alt: 0 }, { az: 90, alt: 0 }) - 90) < 1e-9);
  assert.ok(Math.abs(sep({ az: 359, alt: 0 }, { az: 1, alt: 0 }) - 2) < 1e-9, 'wraps around north');
  assert.ok(Math.abs(sep({ az: 0, alt: 0 }, { az: 0, alt: 90 }) - 90) < 1e-9);
});

test('SkyAlign candidates: bright stars, planets and the Moon above the horizon; never the Sun', () => {
  const r = inCtx(() => {
    setup(33.448, -112.074, Date.UTC(2026, 11, 5, 3, 0));
    const c = skyAlignCandidates();
    return {
      types: [...new Set(c.map(o => o.type))].sort(),
      hasSun: c.some(o => o.type === 'sun'),
      allUp: c.every(o => o.alt > 5),
      faint: c.filter(o => o.type === 'star' && o.mag >= 2.5).length,
      count: c.length
    };
  });
  assert.equal(r.hasSun, false);
  assert.equal(r.allUp, true);
  assert.equal(r.faint, 0);
  assert.ok(
    r.types.every(t => ['moon', 'planet', 'star'].includes(t)),
    JSON.stringify(r.types)
  );
  assert.ok(r.count >= 8 && r.count <= 60, `a sensible number of candidates, got ${r.count}`);
});

test('SkyAlign never offers the Sun, even at midday when it is the brightest thing up', () => {
  const r = inCtx(() => {
    setup(33.448, -112.074, Date.UTC(2026, 11, 5, 20, 0)); // 1 pm in Phoenix
    return { sunAlt: OBJ.find(o => o.type === 'sun').alt, offered: skyAlignCandidates().some(o => o.type === 'sun') };
  });
  assert.ok(r.sunAlt > 20, `test set-up: the Sun should be up, alt ${r.sunAlt}`);
  assert.equal(r.offered, false);
});

test('nearestBright: centred means within the tolerance, and it picks the closest object', () => {
  const r = inCtx(() => {
    const cands = [
      { name: 'A', az: 100, alt: 40 },
      { name: 'B', az: 100.8, alt: 40 }
    ];
    return {
      onA: nearestBright({ az: 100.1, alt: 40 }, cands)?.name,
      onB: nearestBright({ az: 100.7, alt: 40 }, cands)?.name,
      far: nearestBright({ az: 120, alt: 40 }, cands) === null
    };
  });
  assert.deepEqual(r, { onA: 'A', onB: 'B', far: true });
});

test('SkyAlign identifies the three centred objects across many places and times, despite the hidden mount error', () => {
  const r = inCtx(() => {
    // small deterministic pseudo-random generator so the test never flakes
    let seed = 12345;
    const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
    const places = [
      [33.448, -112.074],
      [51.5, -0.12],
      [-33.9, 151.2],
      [40.7, -74],
      [35.7, 139.7],
      [-23.5, -46.6]
    ];
    const out = { trials: 0, ok: 0, wrong: 0, reasons: {}, worstScore: 0 };
    for (let t = 0; t < 120; t++) {
      const [lat, lon] = places[t % places.length];
      const ms = Date.UTC(2026, Math.floor(rnd() * 12), 1 + Math.floor(rnd() * 27), Math.floor(rnd() * 24), 0);
      const err = { az: (rnd() < 0.5 ? -1 : 1) * (1.5 + rnd() * 2.5), alt: (rnd() - 0.5) * 2 }; // as the real constructor makes them
      const tilt = { a: (rnd() - 0.5) * 1.6, b: (rnd() - 0.5) * 1.6 }; // tripod up to ~0.8 deg off level (the levelling game's range)
      setup(lat, lon, ms, err, tilt);
      const cands = skyAlignCandidates().filter(o => o.alt > 15);
      // pick three well-separated objects the way a user would
      const pick = [];
      for (let tries = 0; tries < 200 && pick.length < 3; tries++) {
        const o = cands[Math.floor(rnd() * cands.length)];
        if (o && !pick.includes(o) && pick.every(p => dirSep(p, o) >= 15)) pick.push(o);
      }
      if (pick.length < 3) continue;
      out.trials++;
      const res = skyAlignSolve(pick.map(encFor), skyAlignCandidates());
      if (res.ok) {
        out.ok++;
        out.worstScore = Math.max(out.worstScore, res.score);
        if (res.objs.some((o, i) => o.id !== pick[i].id)) out.wrong++;
      } else out.reasons[res.reason] = (out.reasons[res.reason] || 0) + 1;
    }
    return out;
  });
  assert.ok(r.trials >= 100, `enough trials ran: ${r.trials}`);
  assert.equal(r.wrong, 0, 'when SkyAlign answers, it must never name the wrong objects');
  assert.ok(
    r.ok / r.trials >= 0.95,
    `SkyAlign should succeed in most cases, got ${r.ok}/${r.trials} (${JSON.stringify(r.reasons)})`
  );
});

test('SkyAlign refuses objects that are too close together, and finds nothing in an empty sky', () => {
  const r = inCtx(() => {
    setup(33.448, -112.074, Date.UTC(2026, 11, 5, 3, 0));
    const near = skyAlignSolve(
      [
        { az: 100, alt: 40 },
        { az: 104, alt: 41 },
        { az: 200, alt: 30 }
      ],
      skyAlignCandidates()
    );
    const empty = skyAlignSolve(
      [
        { az: 100, alt: 40 },
        { az: 160, alt: 41 },
        { az: 220, alt: 30 }
      ],
      []
    );
    const two = skyAlignSolve([{ az: 1, alt: 1 }], skyAlignCandidates());
    return { near, empty, two };
  });
  assert.deepEqual(r.near, { ok: false, reason: 'Objects too close' });
  assert.deepEqual(r.empty, { ok: false, reason: 'No match found' });
  assert.equal(r.two.ok, false);
});

test('a finished SkyAlign leaves the mount with an excellent model (flat set-up error, then with a tilted tripod)', () => {
  const r = inCtx(() => {
    const run1 = tilt => {
      setup(33.448, -112.074, Date.UTC(2026, 11, 5, 3, 0), { az: -3, alt: 0.7 }, tilt);
      const cands = skyAlignCandidates().filter(o => o.alt > 20);
      const pick = [];
      for (const o of cands.sort((a, b) => a.mag - b.mag)) if (pick.every(p => dirSep(p, o) >= 30)) pick.push(o);
      const three = pick.slice(0, 3);
      const encs = three.map(encFor);
      const res = skyAlignSolve(encs, skyAlignCandidates());
      if (!res.ok) return { solved: false, reason: res.reason };
      res.objs.forEach((o, i) => D.addAlignPoint(o, encs[i]));
      return { solved: true, error: D.alignError(), aligned: D.state().aligned };
    };
    return { flat: run1({ a: 0, b: 0 }), tilted: run1({ a: 0.6, b: -0.4 }) };
  });
  assert.ok(r.flat.solved, JSON.stringify(r.flat));
  assert.ok(r.flat.error < 0.05, `flat error ${r.flat.error}`);
  assert.ok(r.tilted.solved, JSON.stringify(r.tilted));
  assert.ok(r.tilted.error < 0.1, `tilted error ${r.tilted.error}`);
  assert.equal(r.tilted.aligned, 3);
});

test('alignError tells good alignments from poor ones', () => {
  const r = inCtx(() => {
    setup(33.448, -112.074, Date.UTC(2026, 11, 5, 3, 0), { az: 2.5, alt: 0.6 }, { a: 0.8, b: -0.5 });
    const unaligned = D.alignError();
    const p = { az: 90, alt: 45 };
    D.addAlignPoint(p, encFor(p)); // one object only: cannot see the tilt
    const oneStar = D.alignError();
    for (const q of [
      { az: 210, alt: 40 },
      { az: 330, alt: 55 }
    ])
      D.addAlignPoint(q, encFor(q));
    const threeStar = D.alignError();
    return { unaligned, oneStar, threeStar };
  });
  assert.ok(r.unaligned > 1.5, `unaligned ${r.unaligned}`);
  assert.ok(r.oneStar > 0.2 && r.oneStar < r.unaligned, `one star ${r.oneStar}`);
  assert.ok(r.threeStar < 0.05, `three stars ${r.threeStar}`);
});

test('alignQuality words match the thresholds', () => {
  const label = e => run(`alignQuality(${e}).label`);
  assert.equal(label(0.02), 'Excellent');
  assert.equal(label(0.2), 'Good');
  assert.equal(label(0.7), 'Fair');
  assert.equal(label(2), 'Poor');
  assert.ok(run('alignQuality(2).tip').includes('Level the tripod'));
});
