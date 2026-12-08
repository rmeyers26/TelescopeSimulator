/* Telescope Simulator – 03-driver.js
   Classic script (not an ES module) so the page also works when opened straight from disk.
   All files share one global scope and must load in numeric order (see index.html). */
'use strict';
/* =====================================================================
   3. TELESCOPE DRIVER LAYER
   The UI only talks to `driver`. SimDriver is the simulator. A real driver
   (NexStar serial / CPWI / ASCOM / INDI bridge) would implement the same API.
   ===================================================================== */
// Slew rates for keys 1–9, from the CPC 1100 manual: 1 = 0.5×, 2 = 1× (sidereal), 3 = 4×, 4 = 8×, 5 = 16×, 6 = 64× sidereal,
// 7 = 0.5°/s, 8 = 2°/s, 9 = 3°/s.  Sidereal rate = 360° per sidereal day ≈ 0.004178°/s.
const SIDEREAL = 0.004178,
  SLEW_RATES = [0, 0.5, 1, 4, 8, 16, 64].map(x => x * SIDEREAL).concat([0.5, 2, 3]);
const TRK_RATE = { off: 0, sidereal: 0, lunar: 0.549, solar: 0.0411 }; // eastward drift vs stars, deg/hour
class TelescopeDriver {
  // ---- interface ----
  get kind() {
    return 'abstract';
  }
  state() {
    throw new Error('not implemented');
  } // reported position, tracking, slewing...
  gotoRaDec(ra, dec) {
    throw new Error('not implemented');
  } // -> {ok,reason}
  setManual(azDir, altDir, rateDegPerSec) {} // variable-rate slew (NexStar 'P' command)
  stop() {}
  home() {}
  park() {}
  unpark() {}
  setTracking(mode) {} // 'off'|'sidereal'|'lunar'|'solar'
  addAlignPoint(o) {}
  clearAlign() {}
  centerTruth(h, off) {} // point the tube at the true direction h (az/alt), as a camera plate-solve would
  update(dt) {}
}
class SimDriver extends TelescopeDriver {
  constructor() {
    super();
    // `err` is the (hidden) real-world orientation error of a freshly set-up mount: not levelled, north not exact.
    this.s = {
      enc: { az: 0, alt: 0 },
      err: { az: (Math.random() < 0.5 ? -1 : 1) * (1.5 + Math.random() * 2.5), alt: (Math.random() - 0.5) * 2 },
      corr: { az: 0, alt: 0, a: 0, b: 0 },
      tilt: { a: 0, b: 0 },
      man: { az: 0, alt: 0 },
      manRate: 0.1,
      goto: null,
      moving: false,
      tracking: 'off',
      lock: null,
      parked: false,
      align: [],
      slewMax: 4,
      onArrive: null
    };
  }
  get kind() {
    return 'simulated';
  }
  // A tilted tripod adds an altitude error that changes as the fork turns: tilt.a*cos(az) + tilt.b*sin(az).
  truth(enc = this.s.enc) {
    const s = this.s,
      A = enc.az * D2R;
    return {
      az: norm360(enc.az + s.err.az),
      alt: enc.alt + s.err.alt + s.tilt.a * Math.cos(A) + s.tilt.b * Math.sin(A)
    };
  } // where the tube really points
  corrAlt(az) {
    const c = this.s.corr,
      A = az * D2R;
    return c.alt + c.a * Math.cos(A) + c.b * Math.sin(A);
  } // the alignment's altitude correction at a given encoder azimuth
  reported(enc = this.s.enc) {
    const s = this.s;
    return { az: norm360(enc.az + s.corr.az), alt: enc.alt + this.corrAlt(enc.az) };
  }
  // How wrong is the mount's idea of where it points? Average miss (degrees on the sky) between "reported" and
  // "truth", sampled over a grid of encoder positions covering the sky. Near 0 = a good alignment model.
  alignError() {
    let sum = 0,
      n = 0;
    for (let az = 0; az < 360; az += 45)
      for (const alt of [25, 50, 75]) {
        const enc = { az, alt };
        sum += dirSep(this.truth(enc), this.reported(enc));
        n++;
      }
    return sum / n;
  } // where the mount believes it points
  state() {
    const s = this.s,
      r = this.reported(),
      t = this.truth(),
      jd = jdNow(),
      re = horToEq(r.alt, r.az, jd),
      te = horToEq(t.alt, t.az, jd);
    return {
      az: r.az,
      alt: r.alt,
      ra: re.ra,
      dec: re.dec,
      truth: { az: t.az, alt: t.alt, ra: te.ra, dec: te.dec },
      tracking: s.tracking,
      slewing: !!s.goto,
      moving: s.moving || !!s.goto,
      aligned: s.align.length,
      parked: s.parked
    };
  }
  gotoRaDec(ra, dec) {
    const s = this.s;
    if (s.parked) this.unpark();
    const h = eqToHor(ra, dec, jdNow());
    if (h.alt - this.corrAlt(h.az - s.corr.az) < 0) return { ok: false, reason: 'below horizon' };
    s.goto = { ra, dec };
    s.lock = null;
    return { ok: true };
  }
  setManual(az, alt, rate) {
    const s = this.s;
    s.man.az = az;
    s.man.alt = alt;
    s.manRate = rate;
    if ((az || alt) && s.parked) this.unpark();
  }
  stop() {
    const s = this.s;
    if (s.goto || s.moving) {
      s.goto = null;
      s.onArrive = null;
      s.moving = false;
      this._relock();
    }
  }
  home(park) {
    const s = this.s;
    if (s.parked) s.parked = false;
    s.goto = { enc: { az: 0, alt: 0 }, park: !!park };
    s.lock = null;
    s.onArrive = null;
  }
  park() {
    this.home(true);
  }
  unpark() {
    this.s.parked = false;
  }
  setTracking(m) {
    this.s.tracking = m;
    if (m !== 'off') this._relock();
  }
  _relock() {
    const s = this.s,
      r = this.reported(),
      e = horToEq(r.alt, r.az, jdNow());
    s.lock = { ra: e.ra, dec: e.dec, t: simMs };
  }
  addAlignPoint(o, enc = this.s.enc) {
    // user has centred object `o` with the encoders at `enc` (default: where they are now);
    // learn the offset between encoders and sky
    const s = this.s,
      m = { az: wrap180(o.az - enc.az), alt: o.alt - enc.alt, at: enc.az };
    s.align.push(m);
    const n = s.align.length,
      az = s.align.reduce((a, b) => a + b.az, 0) / n;
    if (n < 3) {
      s.corr = { az, alt: s.align.reduce((a, b) => a + b.alt, 0) / n, a: 0, b: 0 };
      return n;
    } // 1–2 objects: a simple offset
    // 3+ objects: least-squares fit of alt error = c + a·cos(az) + b·sin(az), which also measures the tripod tilt
    const M = [
        [0, 0, 0],
        [0, 0, 0],
        [0, 0, 0]
      ],
      v = [0, 0, 0];
    for (const p of s.align) {
      const r = [1, Math.cos(p.at * D2R), Math.sin(p.at * D2R)];
      for (let i = 0; i < 3; i++) {
        v[i] += r[i] * p.alt;
        for (let j = 0; j < 3; j++) M[i][j] += r[i] * r[j];
      }
    }
    const det = m =>
        m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
        m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
        m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]),
      D = det(M);
    if (Math.abs(D) < 1e-6) {
      s.corr = { az, alt: s.align.reduce((a, b) => a + b.alt, 0) / n, a: 0, b: 0 };
      return n;
    }
    const sol = [0, 1, 2].map(k => det(M.map((row, i) => row.map((x, j) => (j === k ? v[i] : x)))) / D);
    s.corr = { az, alt: sol[0], a: sol[1], b: sol[2] };
    return n;
  }
  clearAlign() {
    this.s.align = [];
    this.s.corr = { az: 0, alt: 0, a: 0, b: 0 };
  }
  // A camera plate-solve tells the mount where the tube REALLY points, so it can nudge itself onto the exact target.
  // `h` is the true direction wanted (az/alt degrees); `off` is any leftover miss (e.g. an un-calibrated camera).
  centerTruth(h, off = { az: 0, alt: 0 }) {
    const s = this.s,
      az = norm360(h.az + off.az - s.err.az),
      A = az * D2R,
      alt = clamp(h.alt + off.alt - s.err.alt - s.tilt.a * Math.cos(A) - s.tilt.b * Math.sin(A), 0, 90);
    s.goto = { enc: { az, alt } };
    s.lock = null;
  }
  autoAlign() {
    // plate-solve: the camera recovers the true pointing, with a few arc-minutes of residual
    const s = this.s,
      t = this.truth(),
      m = {
        az: wrap180(t.az - s.enc.az) + (Math.random() - 0.5) * 0.06,
        alt: t.alt - s.enc.alt + (Math.random() - 0.5) * 0.06
      };
    s.align = [m, m, m];
    s.corr = { az: m.az, alt: s.err.alt + (Math.random() - 0.5) * 0.06, a: s.tilt.a, b: s.tilt.b };
    return 3; // plate solving measures the whole model
  }
  update(dt) {
    const s = this.s,
      jd = jdNow(),
      manual = (Math.abs(s.man.az) > 0.01 || Math.abs(s.man.alt) > 0.01) && !s.parked;
    if (manual) {
      s.goto = null;
      s.moving = true;
      s.lock = null;
      s.enc.az = norm360(s.enc.az + s.man.az * s.manRate * dt);
      s.enc.alt = clamp(s.enc.alt + s.man.alt * s.manRate * dt, 0, 90);
    } else if (s.goto) {
      let tAz, tAlt;
      if (s.goto.enc) {
        tAz = s.goto.enc.az;
        tAlt = s.goto.enc.alt;
      } else {
        const h = eqToHor(s.goto.ra, s.goto.dec, jd);
        tAz = norm360(h.az - s.corr.az);
        tAlt = clamp(h.alt - this.corrAlt(tAz), 0, 90);
      }
      const dA = wrap180(tAz - s.enc.az),
        dB = tAlt - s.enc.alt,
        dist = Math.hypot(dA, dB),
        step = Math.min(s.slewMax, 0.3 + dist * 1.6) * dt;
      s.moving = true;
      if (dist <= step + 1e-4) {
        s.enc.az = tAz;
        s.enc.alt = tAlt;
        const g = s.goto;
        s.goto = null;
        s.moving = false;
        if (g.park) {
          s.parked = true;
          s.tracking = 'off';
          s.lock = null;
        } else this._relock();
        if (s.onArrive) {
          const f = s.onArrive;
          s.onArrive = null;
          f();
        }
      } else {
        s.enc.az = norm360(s.enc.az + (dA / dist) * step);
        s.enc.alt += (dB / dist) * step;
      }
    } else {
      if (s.moving) {
        s.moving = false;
        this._relock();
      }
      if (s.tracking !== 'off' && s.lock && !s.parked) {
        // follow the sky: fixed RA/Dec advanced by the tracking-mode drift
        const ra = s.lock.ra + (TRK_RATE[s.tracking] * (simMs - s.lock.t)) / 3.6e6,
          h = eqToHor(ra, s.lock.dec, jd);
        s.enc.az = norm360(h.az - s.corr.az);
        s.enc.alt = clamp(h.alt - this.corrAlt(s.enc.az), 0, 90);
      }
    }
  }
}
/* Stub showing how real hardware would plug in (Web Serial / bridge). Disabled in this page. */
class NexStarSerialDriver extends TelescopeDriver {
  get kind() {
    return 'hardware';
  }
  async connect() {
    throw new Error('Hardware access is disabled in this simulator page.');
  }
}
const NEXSTAR_CMDS = [
  ['V', 'Get firmware version'],
  ['K x', 'Echo (connection test)'],
  ['e / E', 'Get RA/Dec (16-bit / precise)'],
  ['b / B', 'Get Az/Alt (16-bit / precise)'],
  ['r / R', 'GoTo RA/Dec'],
  ['a / A', 'GoTo Az/Alt'],
  ['s / S', 'Sync to RA/Dec'],
  ['T / t', 'Set / get tracking mode'],
  ['P', 'Variable-rate slew (axis, direction, rate)'],
  ['L', 'Is a GoTo in progress?'],
  ['M', 'Cancel GoTo'],
  ['J', 'Is alignment complete?']
];
const driver = new SimDriver();
