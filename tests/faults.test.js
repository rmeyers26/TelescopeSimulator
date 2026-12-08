/* Tests for the collimation physics in js/21-faults.js.
 * Run with:  node --test tests/*.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadCore } = require('./load-core.js');

const { run } = loadCore({ files: ['01-core-astro.js', '21-faults.js'] });
const inCtx = (fn, ...args) =>
  JSON.parse(run(`JSON.stringify((${fn})(${args.map(a => JSON.stringify(a)).join(',')}))`));
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} expected ${b} ± ${tol}, got ${a}`);

test('a fresh scope is collimated; a bump knocks it out by 0.85 to 1.2 units in the chosen direction', () => {
  assert.equal(run('isCollimated(COLL)'), true);
  const r = inCtx(() => {
    collBump(0, 1);
    return { x: COLL.x, y: COLL.y, ok: isCollimated(COLL) };
  });
  near(r.x, 1, 1e-9);
  near(r.y, 0, 1e-9);
  assert.equal(r.ok, false);
  const sizes = inCtx(() => {
    const out = [];
    for (let i = 0; i < 200; i++) {
      collBump();
      out.push(collMag(COLL));
    }
    return out;
  });
  assert.ok(
    sizes.every(s => s >= 0.85 && s <= 1.2),
    'bump size stays within 0.85 to 1.2'
  );
});

test('the collimated threshold is 0.12 units from centre', () => {
  assert.equal(run('isCollimated({x: 0.11, y: 0})'), true);
  assert.equal(run('isCollimated({x: 0.13, y: 0})'), false);
  assert.equal(run('isCollimated({x: 0.09, y: 0.09})'), false, 'diagonal: length 0.127');
});

test('turning a screw clockwise pushes the hole away from it, anticlockwise pulls it toward it', () => {
  // Hole displaced straight toward the top screw: clockwise on the top screw should bring it back to centre.
  const r = inCtx(() => {
    const start = { x: 0, y: -0.8 }; // hole is toward the top
    return { cw: collTurn(start, 0, 0.5), acw: collTurn(start, 0, -0.5) };
  });
  near(r.cw.y, 0, 1e-9, 'half a turn clockwise removes the 0.8 offset');
  near(r.acw.y, -1.6, 1e-9, 'anticlockwise moves the hole further toward the screw');
  // One full turn moves the hole by the gain (1.6 units) along the screw's direction.
  const full = inCtx(() => collTurn({ x: 0, y: 0 }, 2, 1));
  near(Math.hypot(full.x, full.y), 1.6, 1e-9);
  near(full.x, -1.6 * (Math.sqrt(3) / 2), 1e-9);
});

test('the three screws are 120 degrees apart, so any offset can be corrected', () => {
  const dirs = inCtx(() => COLL_SCREW_DIR);
  for (const d of dirs) near(Math.hypot(d.x, d.y), 1, 1e-12, 'unit vectors');
  const dot = (a, b) => a.x * b.x + a.y * b.y;
  near(dot(dirs[0], dirs[1]), -0.5, 0.001);
  near(dot(dirs[0], dirs[2]), -0.5, 0.001);
  near(dot(dirs[1], dirs[2]), -0.5, 0.001);
});

test('following the hint always fixes the collimation, quickly, from any direction', () => {
  const r = inCtx(() => {
    let worstSteps = 0,
      failures = 0;
    for (let deg = 0; deg < 360; deg += 7)
      for (const size of [0.3, 0.85, 1.2, 1.5]) {
        let c = { x: Math.cos((deg * Math.PI) / 180) * size, y: Math.sin((deg * Math.PI) / 180) * size },
          steps = 0;
        while (!isCollimated(c) && steps < 40) {
          const h = collHint(c);
          c = collTurn(c, h.screw, h.turns);
          steps++;
        }
        worstSteps = Math.max(worstSteps, steps);
        if (!isCollimated(c)) failures++;
      }
    return { worstSteps, failures };
  });
  assert.equal(r.failures, 0);
  assert.ok(r.worstSteps <= 12, `needed at most 12 hint steps, took ${r.worstSteps}`);
});

test('the hint names the screw nearest the hole and a sensible amount; none when collimated', () => {
  assert.equal(run('collHint({x: 0.02, y: 0})'), null);
  const top = inCtx(() => collHint({ x: 0, y: -0.8 }));
  assert.equal(top.screw, 0);
  assert.equal(top.name, 'top');
  near(top.turns, 0.5, 0.0001, 'a 0.8 offset takes half a turn');
  assert.equal(top.eighths, 4);
  const lowerRight = inCtx(() => collHint({ x: 0.7, y: 0.4 }));
  assert.equal(lowerRight.name, 'lower-right');
});

test('collTurnScrew changes COLL and remembers the turns for the 3D screw heads', () => {
  const r = inCtx(() => {
    collBump(Math.PI / 2, 1); // hole straight down (+y)
    collTurnScrew(1, 0.25);
    collTurnScrew(1, 0.125);
    return { x: COLL.x, y: COLL.y, turns: COLL.turns };
  });
  near(r.turns[1], 0.375, 1e-12);
  assert.deepEqual([r.turns[0], r.turns[2]], [0, 0]);
  near(r.x, 0.375 * 1.6 * (Math.sqrt(3) / 2), 1e-9);
  near(r.y, 1 - 0.375 * 1.6 * 0.5, 1e-9);
});

test('doughnut hole shift scales with the doughnut size; coma scales with miscollimation and magnification', () => {
  const s = inCtx(() => collHoleShift({ x: 1, y: -0.5 }, 40));
  near(s.x, 14, 1e-9);
  near(s.y, -7, 1e-9);
  assert.equal(run('collHoleShift({x: 0, y: 0}, 50).x'), 0);
  // 6 arcsec at 1 unit: at 3600 px/degree that is 6 px.
  near(run('collComaPx({x: 1, y: 0}, 3600)'), 6, 1e-9);
  near(run('collComaPx({x: 0.5, y: 0}, 3600)'), 3, 1e-9);
  assert.ok(run('collComaPx({x: 1, y: 0}, 200)') < 0.4, 'at low power the comet tail is invisible');
  assert.equal(run('collComaPx({x: 0, y: 0}, 9999)'), 0);
});
