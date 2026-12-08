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

/* ---------------- StarSense AutoAlign 2 (optional camera) ----------------
   A simulated model of a plate-solving camera: it images a few patches of sky, matches the star patterns to a catalogue
   and gives the mount its true pointing. The numbers below are the SIMULATOR's settings, not Celestron's specifications.
   The pure helpers (starSenseFields, starSenseBlocker, startupScreens) have no DOM use so they can be unit-tested. */
const STARSENSE = {
  name: 'StarSense AutoAlign 2',
  fields: 3, // sky patches imaged for one alignment
  spread: 25, // degrees of azimuth between patches
  minAlt: 25, // patches stay between these altitudes (clear of the horizon haze and the zenith)
  maxAlt: 80,
  imageMs: 1400, // simulated time spent imaging each patch
  solveMs: 1800, // simulated plate-solving time
  darkSunAlt: -6 // the Sun must be at least this far below the horizon, or the sky is too bright to see stars
};

// Where the scope points for each patch: spread around where it points now, kept inside the altitude limits.
function starSenseFields(enc, o = STARSENSE) {
  const alt0 = Math.max(o.minAlt, enc.alt),
    steps = [
      { daz: o.spread, dalt: 15 },
      { daz: -o.spread, dalt: 25 },
      { daz: 0, dalt: 10 }
    ];
  return steps
    .slice(0, o.fields)
    .map(f => ({ az: norm360(enc.az + f.daz), alt: clamp(alt0 + f.dalt, o.minAlt, o.maxAlt) }));
}

// Can the camera align right now? null = yes. Otherwise two short hand-controller lines (a, b) and an explanation.
function starSenseBlocker(st, o = STARSENSE) {
  if (!st.fitted)
    return {
      a: 'StarSense 2',
      b: 'Not fitted',
      tip: 'Fit the camera first: press the StarSense 2 button in the toolbar.'
    };
  if (st.sunAlt > o.darkSunAlt)
    return {
      a: 'Sky too bright',
      b: 'Wait for dark',
      tip: 'StarSense 2 needs to see stars. The Sun is still too high: wait for twilight to end (or change the time), or use SkyAlign.'
    };
  return null;
}

// The screens the hand controller shows in turn at power-up. `hot` = the camera was just plugged into a scope that is already on,
// so only the detection screen is shown (no "CPC Ready" start-up).
function startupScreens(fitted, place, hot = false) {
  const list = hot ? [] : [{ a: 'CPC Ready', b: 'NexStar+ starting', sec: 2.4 }];
  if (fitted) {
    list.push({ a: 'StarSense 2', b: 'Camera detected', sec: 2 });
    if (!hot) list.push({ a: 'Time & location', b: place || 'OK', sec: 1.8 });
  }
  return list;
}

// What the camera remembers and how it behaves (the SIMULATOR's model of the real unit's menu: Precise GoTo, Center Calibrate...).
const SSX = {
  finderTol: 2.5, // degrees: how close the star must be to the crosshairs of the finder to pass step 1 of Center Calibrate
  eyepieceTol: 0.3, // degrees: ... and to the middle of a high-power eyepiece for step 2
  calibMinAlt: 25, // calibration stars must be at least this high
  manualMinAlt: 20, // Manual Align points must be above the horizon haze
  manualMinSep: 60, // Manual Align: second point at least this far (degrees) from the first
  thirdMinSep: 30, // ... and an optional third at least this far from both
  preciseMs: 1800 // simulated time for the camera to image and solve after a GoTo
};
function ssRandomOffset(rnd = Math.random) {
  // Before Center Calibrate the camera's field of view is not exactly centred on the telescope's: a fixed small miss (degrees).
  const a = rnd() * 2 * Math.PI,
    d = 0.25 + rnd() * 0.2;
  return { az: Math.cos(a) * d, alt: Math.sin(a) * d };
}
const SS = { precise: true, calibrated: false, offset: ssRandomOffset(), preciseTip: false };

// Center Calibrate: is the star close enough to the centre for this step? null = yes.
function starSenseCenterCheck(sepDeg, step, o = SSX) {
  const tol = step === 'finder' ? o.finderTol : o.eyepieceTol;
  if (sepDeg <= tol) return null;
  return step === 'finder' ? { a: 'Not in finder', b: 'Centre it, ENTER' } : { a: 'Not centred', b: 'Use slow rates' };
}

// Manual Align: may the camera take a reference here? `prev` = true pointings of the references already taken.
function starSenseManualCheck(prev, cur, o = SSX) {
  if (cur.alt < o.manualMinAlt) return { a: 'Too low', b: `Aim above ${o.manualMinAlt}°` };
  const need = prev.length === 1 ? o.manualMinSep : o.thirdMinSep;
  if (prev.length && prev.some(p => dirSep(p, cur) < need)) return { a: 'Too close', b: `Move >${need}° away` };
  return null;
}

// After a GoTo, should the camera nudge the scope onto the object (Precise GoTo)?
function starSensePreciseApplies(c, o = STARSENSE) {
  return !!(
    c.fitted &&
    c.precise &&
    c.aligned > 0 &&
    c.powered &&
    !c.busy &&
    c.mode === 'idle' &&
    c.sunAlt <= o.darkSunAlt
  );
}

// The miss left after Precise GoTo: a few arc-seconds once calibrated, a fraction of a degree before.
function starSensePreciseOffset(calibrated, offset, rnd = Math.random) {
  const j = () => (rnd() - 0.5) * 0.03;
  return calibrated ? { az: j(), alt: j() } : { az: offset.az + j(), alt: offset.alt + j() };
}

/* ---------------- hand-controller steps ---------------- */

let startupId = 0, // bumped on every power-up/power-off so stale startup timers do nothing
  ssJob = 0; // bumped to cancel a running StarSense alignment
let ssRunning = false;

// Power-up sequence on the hand controller. With the StarSense camera fitted, it then offers to align.
function hcStartup(hot = false) {
  const id = ++startupId,
    fitted = !hidden.has('starsense'),
    screens = startupScreens(fitted, typeof loc !== 'undefined' ? loc.name : '', hot);
  let t = 0;
  screens.forEach((sc, i) => {
    setTimeout(() => {
      if (id === startupId && POWER.on) hcMsg(sc.a, sc.b, sc.sec + 0.4);
    }, t * 1000);
    t += sc.sec;
  });
  if (!fitted) return;
  setTimeout(() => {
    if (id !== startupId || !POWER.on || HC.mode !== 'idle') return;
    const block = starSenseBlocker({ fitted, sunAlt: SUN.alt });
    if (block) {
      hcMsg(block.a, block.b, 3.5);
      toast(block.tip, 5000);
      return;
    }
    const kept = driver.state().aligned > 0; // Education mode keeps the alignment across power-off
    openPick('StarSense 2 ready', [
      { label: kept ? 'Re-align now' : 'Align now', sub: 'ENTER', act: startStarSense },
      {
        label: kept ? 'Keep alignment' : 'Skip for now',
        sub: kept ? `${driver.state().aligned}-star` : 'use ALIGN later',
        act: () => {
          unwind();
          hcMsg(kept ? 'Alignment kept' : 'Skipped', kept ? '' : 'Press ALIGN later', 2.6);
        }
      }
    ]);
  }, t * 1000);
}
function hcStartupCancel() {
  startupId++;
  preciseId++;
  HC.cal = HC.sm = null;
  starSenseCancel();
}
function starSenseCancel() {
  const was = ssRunning;
  ssJob++;
  ssRunning = false;
  return was;
}

// ALIGN ▸ StarSense AutoAlign 2: slew to a few sky patches, image each, plate-solve, then set the alignment.
function startStarSense() {
  const block = starSenseBlocker({ fitted: !hidden.has('starsense'), sunAlt: SUN.alt });
  if (block) {
    unwind();
    hcMsg(block.a, block.b, 3);
    toast(block.tip, 5000);
    return;
  }
  const s = driver.s;
  if (s.parked) driver.unpark();
  unwind();
  HC.al = { n: 0, first: null, cur: null };
  if (driver.state().tracking === 'off') driver.setTracking('sidereal');
  const pts = starSenseFields(s.enc),
    N = pts.length,
    job = ++ssJob;
  ssRunning = true;
  const alive = () => job === ssJob && POWER.on;
  let i = 0;
  const next = () => {
    if (!alive()) return;
    if (i >= N) {
      hcMsg('StarSense 2', 'Solving…', 5);
      setTimeout(() => {
        if (!alive()) return;
        driver.autoAlign();
        driver.setTracking('sidereal');
        ssRunning = false;
        hcMsg('StarSense 2', 'Align Success!', 3.5); // the real hand control shows this after the camera's alignment references
        toast(alignDoneText(), 6000);
        ssAfterAlign();
      }, STARSENSE.solveMs);
      return;
    }
    hcMsg('StarSense 2', `Slewing ${i + 1}/${N}`, 60);
    s.goto = { enc: pts[i] };
    s.lock = null;
    s.onArrive = () => {
      if (!alive()) return;
      hcMsg('StarSense 2', `Imaging ${i + 1}/${N}`, 5);
      i++;
      setTimeout(next, STARSENSE.imageMs);
    };
  };
  toast(
    'StarSense AutoAlign 2: the scope will point at a few patches of sky, photograph them and work out where it is pointing.',
    5000
  );
  next();
}

// After a sky alignment the real hand control starts Center Calibrate by itself if the camera has never been calibrated.
function ssAfterAlign() {
  if (SS.calibrated) return;
  setTimeout(() => {
    if (!POWER.on || HC.mode !== 'idle' || HC.cal || HC.sm || !driver.state().aligned) return;
    toast(
      'The camera has not been centre-calibrated yet, so Precise GoTo would land objects a little off-centre. Pick a bright star to calibrate now (BACK skips it).',
      7000
    );
    startCenterCalibrate();
  }, 3800);
}

const ssFitted = () => !hidden.has('starsense');
// Run a camera job (imaging then solving) that BACK can cancel; `done` runs when it finishes.
function ssJobRun(first, second, done) {
  const job = ++ssJob;
  ssRunning = true;
  const alive = () => job === ssJob && POWER.on;
  hcMsg('StarSense 2', first, 5);
  setTimeout(() => {
    if (!alive()) return;
    hcMsg('StarSense 2', second, 5);
    setTimeout(() => {
      if (!alive()) return;
      ssRunning = false;
      done();
    }, STARSENSE.solveMs);
  }, STARSENSE.imageMs);
}
// Returns true (after telling the user) if the camera cannot work right now.
function ssBlocked() {
  const block = starSenseBlocker({ fitted: ssFitted(), sunAlt: SUN.alt });
  if (!block) return false;
  unwind();
  hcMsg(block.a, block.b, 3);
  toast(block.tip, 5000);
  return true;
}

/* ---------------- Precise GoTo: after a slew the camera photographs the sky and nudges the scope onto the object ---------------- */
let preciseId = 0; // bumped by every new GoTo, so an older Precise GoTo that is still waiting does nothing
function preciseGotoAfter(o, done, force) {
  const ctx = {
    fitted: ssFitted(),
    precise: force || SS.precise,
    aligned: driver.state().aligned,
    powered: POWER.on,
    busy: !!(HC.cal || HC.sm || done), // slews that belong to a guided flow are not nudged
    mode: HC.mode,
    sunAlt: SUN.alt
  };
  if (!starSensePreciseApplies(ctx)) {
    done && done();
    return;
  }
  const id = ++preciseId;
  hcMsg('Star Sensing', 'Precise GoTo', 5);
  if (!SS.preciseTip) {
    SS.preciseTip = true;
    toast(
      'Precise GoTo: when the slew ends the camera photographs the stars, plate-solves them and nudges the scope so the object sits in the middle.',
      6000
    );
  }
  setTimeout(() => {
    if (id !== preciseId || !POWER.on || driver.s.goto || driver.s.moving) return;
    driver.centerTruth(eqToHor(o.cra, o.cdec, jdNow()), starSensePreciseOffset(SS.calibrated, SS.offset));
    driver.s.onArrive = () => {
      hcMsg('Precise GoTo', SS.calibrated ? 'Centred' : 'Done', 2.4);
      done && done();
    };
  }, SSX.preciseMs);
}
// StarSense ▸ Precise GoTo: re-centre the last GoTo target with the camera.
function ssPreciseNow() {
  unwind();
  if (ssBlocked()) return;
  if (!driver.state().aligned) {
    hcMsg('Align first', 'Sky align needed', 3);
    return;
  }
  if (!HC.last) {
    hcMsg('Precise GoTo', 'GoTo an object', 3);
    return;
  }
  preciseGotoAfter(HC.last, null, true);
}

/* ---------------- Plate Solve, Polar Align, Version, Factory Reset ---------------- */
function ssPlateSolve() {
  unwind();
  if (ssBlocked()) return;
  ssJobRun('Imaging…', 'Solving…', () => {
    const st = driver.state(),
      t = st.truth;
    hcMsg(`RA ${fmtRA(t.ra)}`, `Dec ${fmtDec(t.dec)}`, 9);
    toast(
      `Plate solve: the camera says the tube points at RA ${fmtRA(t.ra)}, Dec ${fmtDec(t.dec)}. The mount itself believed it pointed ${dirSep(st, t).toFixed(2)}° away from that.`,
      7000
    );
  });
}
function ssPolarAlign() {
  unwind();
  hcMsg('Polar Align', 'Needs EQ wedge', 3.5);
  toast(
    'Polar alignment is for equatorial mounts, or an AZ mount on an equatorial wedge. This CPC stands on its altazimuth fork, so it cannot be polar aligned.',
    6000
  );
}
function ssFactoryReset() {
  unwind();
  SS.calibrated = false;
  SS.offset = ssRandomOffset();
  hcMsg('Factory Reset', 'Power cycle mount', 4);
  toast(
    'StarSense factory reset: the stored centre calibration is erased. As the manual says, switch the mount off and on again, then centre-calibrate once more.',
    7000
  );
}
function starSenseMenu() {
  openPick('StarSense', [
    { label: 'Precise GoTo', sub: SS.precise ? 'On' : 'Off', act: ssPreciseNow },
    { label: 'Plate Solve', sub: 'where am I?', act: ssPlateSolve },
    { label: 'Center Calibrate', sub: SS.calibrated ? 'done' : 'needed', act: startCenterCalibrate },
    { label: 'Polar Align', act: ssPolarAlign },
    {
      label: 'Version',
      act: () => {
        unwind();
        hcMsg('SSAA version', 'v35.12.02', 4);
      }
    },
    {
      label: 'Settings',
      act: () =>
        openPick('Settings', [
          {
            label: 'Use Precise GoTo',
            sub: SS.precise ? 'On' : 'Off',
            act: () => {
              SS.precise = !SS.precise;
              unwind();
              hcMsg('Precise GoTo', SS.precise ? 'On' : 'Off', 2.4);
            }
          }
        ])
    },
    { label: 'Factory Reset', act: ssFactoryReset }
  ]);
}

/* ---------------- Center Calibrate: line the camera up with the telescope ---------------- */
// Slew to a bright star; the user centres it in the finder (ENTER) and then in a high-power eyepiece (ALIGN).
function startCenterCalibrate() {
  unwind();
  if (ssBlocked()) return;
  if (!driver.state().aligned) {
    hcMsg('Align first', 'Sky align needed', 3);
    toast('Centre calibration needs a sky alignment first, so the telescope can find the star.', 5000);
    return;
  }
  const up = o => o.alt > SSX.calibMinAlt,
    stars = OBJ.filter(o => o.type === 'star' && o.mag < 2.3 && up(o)).sort((a, b) => a.mag - b.mag),
    planets = OBJ.filter(o => o.type === 'planet' && up(o));
  openPick('Center calibrate', [
    { label: 'Named stars', sub: stars.length + ' up', act: () => calibPick(stars) },
    { label: 'Solar System', sub: planets.length + ' up', act: () => calibPick(planets) }
  ]);
}
function calibPick(list) {
  if (!list.length) {
    unwind();
    hcMsg('Nothing up', `above ${SSX.calibMinAlt}° now`, 3);
    return;
  }
  openPick(
    'Calibrate on',
    list.map(o => ({ label: o.name, sub: `alt ${o.alt.toFixed(0)}°`, o, act: () => calibSlew(o) }))
  );
}
function calibSlew(o) {
  unwind();
  const c = { o, step: 'finder' };
  HC.cal = c; // marks the slew as part of a guided flow, so Precise GoTo does not centre the star for the user
  const arrived = () => {
    if (!POWER.on) return;
    HC.cal = c;
    HC.mode = 'calib';
  };
  if (!doGoto(o, arrived) && !driver.state().slewing) HC.cal = null; // refused (or waiting for the safety prompt, which re-runs doGoto)
}
function calibAccept() {
  if (driver.state().slewing) {
    hcMsg('Wait', 'Still slewing');
    return;
  }
  const c = HC.cal,
    bad = starSenseCenterCheck(dirSep(driver.truth(), c.o), c.step);
  if (bad) {
    hcMsg(bad.a, bad.b, 2.6);
    return;
  }
  if (c.step === 'finder') {
    c.step = 'eyepiece';
    hcMsg('Finder OK', 'Now eyepiece', 2.2);
    toast('Now centre the star in a high-power eyepiece (use the slow rates, 1-3), then press ALIGN.', 6000);
    return;
  }
  HC.cal = null;
  unwind();
  SS.calibrated = true;
  hcMsg('Center Calib', 'Success', 3.5);
  toast(
    'Centre calibration done: the camera now knows exactly where the eyepiece looks, so Precise GoTo lands objects in the middle of the field. The unit remembers this until a Factory Reset.',
    7000
  );
  setTimeout(() => {
    if (!POWER.on || HC.mode !== 'idle') return;
    hcMsg('Sky align', 'again', 2.4);
    openPick('Align again', [
      { label: 'Auto Align', sub: 'StarSense', act: startStarSense },
      { label: 'Not now', act: () => unwind() }
    ]);
  }, 3800);
}

/* ---------------- Manual Align: the user chooses clear patches of sky, the camera solves each ---------------- */
function startStarSenseManual() {
  if (ssBlocked()) return;
  const s = driver.s;
  if (s.parked) driver.unpark();
  unwind();
  driver.clearAlign();
  if (driver.state().tracking === 'off') driver.setTracking('sidereal');
  HC.sm = { pts: [], busy: false };
  HC.mode = 'ssmanual';
  hcMsg('Manual Align', 'Slew to clear sky', 3);
  toast(
    `StarSense Manual Align: use the arrow keys to point at a clear patch of sky (no trees or buildings), then press ENTER. The camera does the rest. Make the second point at least ${SSX.manualMinSep}° away; a third point makes it more accurate.`,
    8000
  );
}
function ssManualAccept() {
  const sm = HC.sm;
  if (sm.busy) return;
  if (driver.state().slewing || driver.s.moving) {
    hcMsg('Wait', 'Still slewing');
    return;
  }
  const t = driver.truth(),
    bad = starSenseManualCheck(
      sm.pts.map(p => p.truth),
      t
    );
  if (bad) {
    hcMsg(bad.a, bad.b, 2.8);
    return;
  }
  sm.busy = true;
  const enc = { az: driver.s.enc.az, alt: driver.s.enc.alt };
  ssJobRun('Imaging…', 'Solving…', () => {
    sm.busy = false;
    sm.pts.push({ enc, truth: { az: t.az, alt: t.alt } });
    if (sm.pts.length === 1) {
      hcMsg('Point 1 solved', `Slew ${SSX.manualMinSep}°+ away`, 3.5);
    } else if (sm.pts.length === 2) {
      openPick('Add 3rd point?', [
        {
          label: 'Yes',
          sub: 'more accurate',
          act: () => {
            unwind();
            HC.mode = 'ssmanual';
            hcMsg('Manual Align', 'Third point', 2.6);
          }
        },
        { label: 'No', sub: 'finish with 2', act: finishStarSenseManual }
      ]);
    } else finishStarSenseManual();
  });
}
function finishStarSenseManual() {
  const sm = HC.sm,
    j = () => (Math.random() - 0.5) * 0.06; // a few arc-minutes of solving noise
  HC.sm = null;
  unwind();
  sm.pts.forEach(p => driver.addAlignPoint({ az: p.truth.az + j(), alt: p.truth.alt + j() }, p.enc));
  driver.setTracking('sidereal');
  ALIGN_DONE_AT = performance.now();
  hcMsg('StarSense 2', 'Align Success!', 3.5);
  toast(alignDoneText(), 6000);
  ssAfterAlign();
}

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
