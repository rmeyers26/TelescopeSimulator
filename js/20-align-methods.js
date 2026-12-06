/* Telescope Simulator – 20-align-methods.js
   Classic script (not an ES module) so the page also works when opened straight from disk.
   All files share one global scope and must load in numeric order (see index.html).

   Extra alignment methods for the NexStar+ hand controller, as on the real Celestron scope:
     • SkyAlign        – centre ANY three bright objects; the scope works out which ones they are.
     • Auto Two-Star   – the scope picks the two alignment stars for you.
   plus a quality rating, so you can see how good the mount's model of the sky ended up.

   The maths (skyAlignSolve, alignQuality) has no DOM use so it can be unit-tested; the functions at the
   bottom drive the hand controller and are called from 11-hand-controller.js. */
'use strict';

const SKYALIGN = {
  minSep: 8, // objects must be at least this many degrees apart
  centreTol: 1.0, // an object counts as "centred" if the tube points within this many degrees of it (about an eyepiece field)
  maxAltOffset: 6, // a level-ish mount reads altitude within this many degrees of the truth
  maxScore: 3, // the best triple's leftover scatter (degrees on the sky) must be below this, or the alignment fails
  ambiguity: 1.5 // a second, different triple that fits nearly as well makes the answer ambiguous
};

// Objects SkyAlign can recognise: bright stars, planets and the Moon (never the Sun: it is unsafe to point at).
function skyAlignCandidates(objs = OBJ) {
  return objs.filter(
    o => o.alt > 5 && (o.type === 'planet' || o.type === 'moon' || (o.type === 'star' && o.mag < 2.5))
  );
}

// The candidate nearest to where the tube really points, if it is close enough to count as centred.
function nearestBright(pointing, cands, tol = SKYALIGN.centreTol) {
  let best = null,
    bestSep = tol;
  for (const c of cands) {
    const sep = dirSep(pointing, c);
    if (sep <= bestSep) {
      best = c;
      bestSep = sep;
    }
  }
  return best;
}

/* The heart of SkyAlign. `points` are the three {az, alt} positions the mount READ when the user pressed ALIGN
   (its own encoder frame, which is off by the hidden set-up error: north not exact, tripod not level). `cands` are the
   bright objects in the sky.
   Idea: for each possible triple of bright objects, ask "if these were the three objects, what constant azimuth and
   altitude offset would the mount have?" The RIGHT triple gives nearly the same offset for all three objects (only a
   little scatter from tripod tilt); a WRONG triple gives wildly different offsets. The score is that leftover scatter,
   in degrees on the sky: smaller is better.
   Returns { ok: true, objs: [a, b, c], score } or { ok: false, reason }. */
function skyAlignSolve(points, cands, opt = SKYALIGN) {
  if (points.length !== 3) return { ok: false, reason: 'Need 3 objects' };
  const pairs = [
    [0, 1],
    [0, 2],
    [1, 2]
  ];
  if (Math.min(...pairs.map(([i, j]) => dirSep(points[i], points[j]))) < opt.minSep)
    return { ok: false, reason: 'Objects too close' };
  // For each point, only objects at a plausible altitude can be the match.
  const near = points.map(p => cands.filter(c => Math.abs(c.alt - p.alt) <= opt.maxAltOffset));
  const mean = list => list.reduce((a, b) => a + b, 0) / list.length;
  let best = null,
    second = null; // best fit, and best fit that is a different triple
  for (const a of near[0])
    for (const b of near[1]) {
      if (b === a) continue;
      for (const c of near[2]) {
        if (c === a || c === b) continue;
        const trio = [a, b, c];
        // Offsets this triple would imply (azimuth measured relative to the first object so wrap-around is harmless).
        const azRel = trio.map((o, i) => wrap180(o.az - points[i].az - (a.az - points[0].az)));
        const altOff = trio.map((o, i) => o.alt - points[i].alt);
        const azMean = mean(azRel),
          altMean = mean(altOff);
        // Scatter around the common offset, on the sky (an azimuth error is smaller on the sky at high altitude).
        const score = trio.reduce(
          (sum, o, i) => sum + Math.hypot((azRel[i] - azMean) * Math.cos(o.alt * D2R), altOff[i] - altMean),
          0
        );
        const fit = { trio, score };
        if (!best || score < best.score) {
          second = best;
          best = fit;
        } else if (!second || score < second.score) second = fit;
      }
    }
  if (!best || best.score > opt.maxScore) return { ok: false, reason: 'No match found' };
  if (second && second.score < best.score * opt.ambiguity + 0.5) return { ok: false, reason: 'Ambiguous' };
  return { ok: true, objs: best.trio, score: best.score };
}

// Turn the mount's average pointing error (degrees) into words a learner can use.
function alignQuality(errDeg) {
  if (errDeg < 0.1) return { label: 'Excellent', tip: 'GoTo will land objects in the middle of the eyepiece.' };
  if (errDeg < 0.4) return { label: 'Good', tip: 'GoTo will land objects in a low-power eyepiece.' };
  if (errDeg < 1)
    return { label: 'Fair', tip: 'GoTo may miss in high power. Try 3-star or SkyAlign, and level the tripod.' };
  return { label: 'Poor', tip: 'GoTo will often miss. Level the tripod, then try SkyAlign or a 3-star alignment.' };
}
const alignDoneText = () => {
  const q = alignQuality(driver.alignError());
  return `Alignment complete – tracking is on. Quality: ${q.label}. ${q.tip}`;
};

/* ---------------- hand-controller steps ---------------- */

// ALIGN ▸ SkyAlign: the user slews to any bright object, centres it and presses ENTER, three times.
function startSkyAlign() {
  HC.al = { sky: true, n: 0, pts: [] };
  driver.clearAlign();
  if (driver.state().tracking === 'off') driver.setTracking('sidereal');
  unwind();
  HC.mode = 'skycenter';
  hcMsg('SkyAlign', 'Centre any bright star, planet or Moon', 3);
  toast(
    'SkyAlign: use the arrow keys to centre ANY bright star, planet or the Moon, then press ENTER. Do it for 3 objects that are far apart.'
  );
}
function skyAlignAccept() {
  if (driver.state().slewing) {
    hcMsg('Wait', 'Still slewing');
    return;
  }
  const hit = nearestBright(driver.truth(), skyAlignCandidates());
  if (!hit) {
    hcMsg('No bright object', 'Centre a star or planet', 2.6);
    return;
  }
  const enc = { az: driver.s.enc.az, alt: driver.s.enc.alt };
  if (HC.al.pts.some(p => dirSep(p.enc, enc) < SKYALIGN.minSep)) {
    hcMsg('Too close', `Pick one >${SKYALIGN.minSep}° away`, 2.6);
    return;
  }
  HC.al.pts.push({ enc, centred: hit }); // `centred` = what the user really centred (only used to compare with the answer)
  if (HC.al.pts.length < 3) {
    hcMsg(`Object ${HC.al.pts.length} accepted`, `Now centre object ${HC.al.pts.length + 1}`, 1.8);
    return;
  }
  finishSkyAlign();
}
function finishSkyAlign() {
  const pts = HC.al.pts;
  const res = skyAlignSolve(
    pts.map(p => p.enc),
    skyAlignCandidates()
  );
  unwind();
  if (!res.ok) {
    driver.clearAlign();
    hcMsg('Align failed', res.reason, 3);
    toast(
      `SkyAlign failed (${res.reason}). Try three bright objects that are farther apart, and make sure each is well centred.`
    );
    return;
  }
  res.objs.forEach((o, i) => driver.addAlignPoint(o, pts[i].enc));
  driver.setTracking('sidereal');
  ALIGN_DONE_AT = performance.now();
  hcMsg('Align success', 'SkyAlign', 2.5);
  toast(`SkyAlign matched ${res.objs.map(o => o.name).join(', ')}. ` + alignDoneText());
}

// Auto Two-Star: the scope chooses the next alignment star itself (brightest one that is up and far enough from the first).
function autoPickStar(n) {
  const used = HC.al.used || [];
  const choice = OBJ.filter(o => o.type === 'star' && o.mag < 2.3 && o.alt > 25 && !used.includes(o))
    .sort((a, b) => a.mag - b.mag)
    .find(o => used.every(u => angSep({ ra: o.cra, dec: o.cdec }, { ra: u.cra, dec: u.cdec }) >= 35));
  if (!choice) {
    hcMsg('No star found', 'Try Two-Star Align', 3);
    unwind();
    return;
  }
  alignSlew(choice, n);
}

/* ---------------- Utilities menu, hibernate and power-off ---------------- */

const HIB = { on: false }; // true while the scope is hibernating: power-off then keeps the alignment

// On a real CPC the alignment is lost at power-off unless you used Hibernate. Education mode keeps it (kinder for beginners).
function powerOffText() {
  const lost = !edu.on && !HIB.on && driver.state().aligned > 0;
  if (lost) driver.clearAlign();
  if (HIB.on) return 'Telescope OFF (hibernating) – your alignment is saved. Turn it on and it wakes up aligned.';
  if (lost)
    return 'Telescope OFF – the alignment is lost, as on a real CPC. Next time use Utilities ▸ Hibernate to keep it.';
  return 'Telescope OFF – motors and hand controller have no power.';
}
function hibernate() {
  unwind();
  if (!driver.state().aligned) {
    hcMsg('Hibernate', 'Not aligned yet', 2.6);
    return;
  }
  HIB.on = true;
  hcMsg('Hibernating', 'Power off now', 3);
  setPower(false);
}
function wakeFromHibernate() {
  HIB.on = false;
  hcMsg('Hibernate', 'Woke up aligned', 3);
}
function showPosition() {
  unwind();
  const st = driver.state();
  hcMsg(`RA ${fmtRA(st.ra)} Dec ${fmtDec(st.dec)}`, `Az ${st.az.toFixed(1)}° Alt ${st.alt.toFixed(1)}°`, 6);
}
// The raw motor-encoder angles (before the alignment model is applied), as the real "Get Axis Position" shows.
function showAxisPosition() {
  unwind();
  const e = driver.s.enc;
  hcMsg(`Az axis ${e.az.toFixed(2)}°`, `Alt axis ${e.alt.toFixed(2)}°`, 6);
}
function factorySetting() {
  unwind();
  driver.clearAlign();
  HCS.allowSun = false;
  HCS.revUD = true;
  HIB.on = false;
  hcMsg('Factory setting', 'Alignment cleared', 3);
  toast('Factory settings restored: alignment cleared, Allow Sun off.');
}
