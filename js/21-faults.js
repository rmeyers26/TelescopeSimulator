/* Telescope Simulator – 21-faults.js
   Classic script (not an ES module) so the page also works when opened straight from disk.
   All files share one global scope and must load in numeric order (see index.html).

   FAULTS THAT TEACH: things that really go wrong with a telescope, simulated so a learner can diagnose and fix them.
   This file is the physics and state only (no DOM use, so it can be unit-tested); 22-faults-ui.js draws it and
   adds the controls.

   COLLIMATION. A Schmidt-Cassegrain's secondary mirror must be tilted exactly right, or the optics are "out of
   collimation". The classic test is to DEFOCUS a bright star: it becomes a doughnut whose dark hole (the shadow of
   the secondary mirror) should sit in the middle. If the hole is off to one side, three screws on the secondary
   holder tilt the mirror to fix it. In focus, bad collimation turns stars into little comets (coma).

   The state is one vector `COLL` = how far, and in which direction, the dark hole is off-centre:
   (0, 0) is perfect, length 1 is badly out. x is to the right, y is DOWN (like the eyepiece canvas). */
'use strict';

const COLL = { x: 0, y: 0, turns: [0, 0, 0] }; // `turns` = how far each screw has been turned, only for the 3D model
const COLL_GAIN = 1.6; // how much the hole moves for one full turn of one screw
const COLL_GOOD = 0.12; // closer than this to centre counts as collimated
// Where each screw sits as seen in the eyepiece view: top, lower left, lower right (same order as the 3D model).
const COLL_SCREW_DIR = [
  { x: 0, y: -1 },
  { x: -Math.sqrt(3) / 2, y: 0.5 },
  { x: Math.sqrt(3) / 2, y: 0.5 }
];
const COLL_SCREW_NAME = ['top', 'lower-left', 'lower-right'];

const collMag = c => Math.hypot(c.x, c.y);
const isCollimated = c => collMag(c) < COLL_GOOD;

// Turning screw k CLOCKWISE (positive turns) pushes the hole AWAY from that screw; anticlockwise pulls it toward it.
// Returns the new offset; does not change COLL.
const collTurn = (c, k, turns) => ({
  x: c.x - turns * COLL_GAIN * COLL_SCREW_DIR[k].x,
  y: c.y - turns * COLL_GAIN * COLL_SCREW_DIR[k].y
});

// In the defocused doughnut (outer radius r pixels) the hole centre is shifted by this many pixels.
const collHoleShift = (c, r) => ({ x: c.x * 0.35 * r, y: c.y * 0.35 * r });

// In focus, miscollimation smears a star into a comet. Tail length in pixels at `ppd` pixels per degree (about 6
// arcseconds when badly out, so it only shows at high power).
const collComaPx = (c, ppd) => ((collMag(c) * 6) / 3600) * ppd;

// Which screw to turn, and how far? The screw the hole is nearest to, turned clockwise by the amount that removes the
// offset along that screw (rounded to 1/16 of a turn). Repeating this always converges. null if already collimated.
function collHint(c) {
  if (isCollimated(c)) return null;
  let best = 0,
    bestDot = -Infinity;
  COLL_SCREW_DIR.forEach((d, k) => {
    const dot = c.x * d.x + c.y * d.y;
    if (dot > bestDot) {
      bestDot = dot;
      best = k;
    }
  });
  const turns = Math.max(1 / 16, Math.round((bestDot / COLL_GAIN) * 16) / 16);
  return { screw: best, name: COLL_SCREW_NAME[best], turns, eighths: Math.max(1, Math.round(turns * 8)) };
}

// Knock the secondary out of line (a bump in the car): a random direction, 0.85-1.2 units off by default.
function collBump(angle = Math.random() * Math.PI * 2, size = 0.85 + Math.random() * 0.35) {
  COLL.x = Math.cos(angle) * size;
  COLL.y = Math.sin(angle) * size;
  COLL.turns = [0, 0, 0];
}
// Turn screw k by `turns` full turns (positive = clockwise) and remember it for the 3D model.
function collTurnScrew(k, turns) {
  const n = collTurn(COLL, k, turns);
  COLL.x = n.x;
  COLL.y = n.y;
  COLL.turns[k] += turns;
}

// Which faults are in play. `started` stays true once a fault mission has begun (so a mission can tell "fixed" from
// "never broken"); `active` shows the repair controls.
const FAULTS = { collimation: { active: false, started: false } };
