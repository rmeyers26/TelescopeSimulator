/* Telescope Simulator – 22-faults-ui.js
   Classic script (not an ES module) so the page also works when opened straight from disk.
   All files share one global scope and must load in numeric order (see index.html).

   The visible side of the faults in 21-faults.js:
   • comet-shaped stars in the eyepiece (called from drawEyepiece in 12-sky-eyepiece.js),
   • the repair controls (three screws, each with ⟲ / ⟳) under every focus row,
   • the screw heads on the 3D secondary holder turning as you adjust,
   • starting a fault from a mission (the "Fix the doughnut" mission in 10-missions-home.js).
   The doughnut itself (hole off-centre) is drawn by applyDefocus in 19-focus.js. */
'use strict';

/* ---- 1. comet-shaped stars when the collimation is off ---- */
// Smear everything on the eyepiece canvas into a short fading tail pointing the way the mirror is tilted.
function applyMiscollimation(x, c, ppd) {
  const len = collComaPx(COLL, ppd);
  if (len < 0.8) return; // at low power the tail is smaller than a pixel
  const mag = collMag(COLL),
    ux = COLL.x / mag,
    uy = COLL.y / mag,
    n = Math.min(10, Math.ceil(len / 1.5));
  seeTmp.width = c.width;
  seeTmp.height = c.height;
  seeTmp.getContext('2d').drawImage(c, 0, 0);
  x.save();
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalCompositeOperation = 'lighten'; // keep the brightest copy, so the sky background stays the same
  for (let i = 1; i <= n; i++) {
    x.globalAlpha = 0.55 * (1 - i / (n + 1));
    x.drawImage(seeTmp, (ux * len * i) / n, (uy * len * i) / n);
  }
  x.restore();
}

/* ---- 2. repair controls: a row under every focus row, visible only while a collimation fault is active ---- */
const collRowHTML = () =>
  `<div class="collrow" style="display:none"><span class="lbl">Collimation</span>` +
  COLL_SCREW_NAME.map(
    (name, k) =>
      `<span class="cscrew"><i>${name}</i>` +
      `<button class="b sm" data-cs="${k}:-0.125" title="Turn the ${name} screw anticlockwise (1/8 turn)">⟲</button>` +
      `<button class="b sm" data-cs="${k}:0.125" title="Turn the ${name} screw clockwise (1/8 turn)">⟳</button></span>`
  ).join('') +
  `<span class="collmsg"></span></div>`;
$$('.focrow').forEach(r => r.insertAdjacentHTML('afterend', collRowHTML()));

// "Fixed" = the hole is centred AND the star is back in focus (this is what the mission checks).
const collimationFixed = () => FAULTS.collimation.started && isCollimated(COLL) && focusSharp(EPS[epI]);
let collFixedSince = 0;
function collUI() {
  const f = FAULTS.collimation;
  if (f.active && collimationFixed()) {
    collFixedSince = collFixedSince || performance.now();
    if (performance.now() - collFixedSince > 4000) f.active = false; // tidy the controls away a few seconds after success
  } else collFixedSince = 0;
  let msg;
  const h = collHint(COLL);
  if (h)
    msg = `The hole is off-centre (${Math.round(collMag(COLL) * 100)}% out). Try the ${h.name} screw: ⟳ about ${h.eighths}/8 turn.`;
  else if (!focusSharp(EPS[epI])) msg = 'Hole centred ✔ Now press 🎯 Focus for me.';
  else msg = 'Collimated ✔';
  $$('.collrow').forEach(r => {
    r.style.display = f.active ? 'flex' : 'none';
    r.querySelector('.collmsg').textContent = msg;
  });
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-cs]');
  if (!b) return;
  const [k, t] = b.dataset.cs.split(':');
  collTurnScrew(+k, +t);
  collSyncModel();
  collUI();
});
setInterval(collUI, 400);

/* ---- 3. the three screw heads on the 3D secondary holder turn as you adjust them ---- */
const COLL_SCREW_MESHES =
  typeof ALLM !== 'undefined' ? ALLM.filter(m => m.userData.part === 'secondary' && m.userData.sub === 'screws') : [];
function collSyncModel() {
  COLL_SCREW_MESHES.forEach((m, k) => (m.rotation.z = (COLL.turns[k] || 0) * Math.PI * 2));
}

/* ---- 4. starting a fault from a mission ---- */
function startFault(name) {
  if (name !== 'collimation') return;
  collBump();
  FAULTS.collimation.active = FAULTS.collimation.started = true;
  collSyncModel();
  setEp(4); // 9 mm eyepiece: high power shows the doughnut well
  setFocus(FOCUS_BEST[4] + 4); // slightly out of focus on purpose: the star becomes a doughnut
  tab('ctrl');
  collUI();
  toast(
    'Someone knocked the telescope! The dark hole in the star should be in the MIDDLE. Use the Collimation buttons to centre it, ' +
      'then press 🎯 Focus for me.',
    9000
  );
}
