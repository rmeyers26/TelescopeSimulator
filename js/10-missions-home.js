/* Telescope Simulator – 10-missions-home.js
   Classic script (not an ES module) so the page also works when opened straight from disk.
   All files share one global scope and must load in numeric order (see index.html). */
'use strict';
/* =====================================================================
   MISSIONS (Education mode) – point the real (simulated) telescope at targets to earn badges
   ===================================================================== */
const MISSIONS = [
  {
    id: 'polaris',
    b: '⭐',
    t: 'Find the North Star',
    goal: 'Point the telescope at Polaris.',
    obj: 'Polaris',
    tol: 0.4,
    hint: 'Try Learn → “Find the North Star” first. Then press STARS on the controller, pick Bright stars, scroll to Polaris and press ENTER twice.'
  },
  {
    id: 'saturn',
    b: '🪐',
    t: 'See Saturn’s rings',
    goal: 'Point at Saturn and use the 9 mm or 6 mm eyepiece.',
    obj: 'saturn',
    tol: 0.12,
    minMag: 300,
    hint: 'Press SOLAR SYSTEM, scroll to Saturn and press ENTER twice. Then pick 9 mm or 6 mm under the eyepiece view.'
  },
  {
    id: 'moon',
    b: '🌙',
    t: 'Craters on the Moon',
    goal: 'Point the telescope at the Moon.',
    obj: 'moon',
    tol: 0.3,
    hint: 'Press SOLAR SYSTEM – the Moon is first. If it is not up, speed up time in the Sky tab until it rises.'
  },
  {
    id: 'galaxy',
    b: '🌌',
    t: 'Find a galaxy',
    goal: 'Point at any galaxy, like the Andromeda Galaxy (M31).',
    kind: 'gal',
    tol: 0.35,
    obj: 'M31',
    hint: 'Press DEEP SKY → Messier, type 3 then 1, and press ENTER twice. Andromeda is 2.5 million light-years away!'
  },
  {
    id: 'cluster',
    b: '✨',
    t: 'Visit a star cluster',
    goal: 'Point at a star cluster such as the Pleiades (M45).',
    kind: 'oc gc',
    tol: 0.35,
    obj: 'M45',
    hint: 'Press DEEP SKY → Messier, type 4 then 5, press ENTER twice. Try the 40 mm eyepiece so the whole cluster fits.'
  },
  {
    id: 'collimate',
    b: '🔧',
    t: 'Fix the doughnut',
    goal: 'The telescope was bumped! Centre the dark hole in the out-of-focus star with the 3 collimation screws, then refocus.',
    obj: 'Polaris',
    tol: 0.4,
    fix: 'collimation', // troubleshooting mission: "Show me how" starts the fault (see 22-faults-ui.js)
    needs: () => collimationFixed(), // and it only counts once the fault is fixed and the star is sharp
    hint: 'Press “Show me how”. In the eyepiece the star is a doughnut. Use the Collimation buttons so the hole sits in the middle, then press 🎯 Focus for me and stay on Polaris.'
  }
];
const MSN = { done: {}, hold: {} };
MSN.done = store.getJSON('c11badges', {});
const NAKED = { n: 'Your eye', fov: 60, mag: 1, finder: true, eye: true };
function msTarget(m) {
  return OBJ.find(o => o.id === m.obj);
}
function msHit(m) {
  const st = driver.state(),
    T = st.truth;
  if (st.slewing) return null;
  const eq = horToEq(T.alt, T.az, jdNow());
  const cand = m.kind ? OBJ.filter(o => o.type === 'dso' && m.kind.split(' ').includes(o.kind)) : [msTarget(m)];
  const o = cand.find(o => o.alt > 0 && angSep({ ra: o.cra, dec: o.cdec }, eq) < m.tol);
  if (!o) return null;
  if (m.minMag && EPS[epI].mag < m.minMag) return null;
  if (m.needs && !m.needs()) return null; // troubleshooting missions: the fault must be fixed first
  return o;
}
/* ---- Missions panel ----
   The panel is built from small functions, each returning one piece of HTML, so every line stays short
   and each piece can be read (and changed) on its own. */
const MISSIONS_INTRO = n =>
  `<h2>Missions</h2><p class="mu">Use the hand controller (Control tab) to point the telescope at each target. ` +
  `Hold it there for 2 seconds to earn the badge. ${n}/${MISSIONS.length} badges.</p>`;
const NOT_UP_WARNING = '⚠ Not above the horizon right now – speed up time in the Sky tab. ';
// One mission card: badge, title (with a tick once earned), goal, hint and a "Show me how" button.
function missionCard(m) {
  const target = msTarget(m),
    isUp = target && target.alt > 0,
    isDone = MSN.done[m.id];
  return (
    `<div class="ms${isDone ? ' done' : ''}"><div class="bd">${m.b}</div><div style="flex:1">` +
    `<h4>${m.t}${isDone ? ' ✔' : ''}</h4><div>${m.goal}</div>\n` +
    `<div class="hint">${isUp ? '' : NOT_UP_WARNING}${m.hint}</div>` +
    `<div class="row"><button class="b sm" data-ms="${m.id}">Show me how</button></div></div></div>`
  );
}
// The three small sky views (eye / finder / telescope) drawn into these canvases by the compare code.
const compareCanvas = (id, label) => `<div><canvas id="${id}" width="220" height="220"></canvas>${label}</div>`;
const MISSIONS_COMPARE =
  `<h3>Your eye vs. finder vs. telescope</h3><p class="mu sm">The same patch of sky three ways, centred where the ` +
  `telescope points. The telescope sees a tiny piece of sky but makes it big and bright.</p>\n` +
  `<div class="cmp">${compareCanvas('cmp0', 'Your eye (60° wide)')}${compareCanvas('cmp1', 'Finder 9×50 (5°)')}` +
  `${compareCanvas('cmp2', '<span id="cmpT">Telescope</span>')}</div>\n` +
  `<div class="row"><button class="b sm" data-ms="reset">Reset badges</button></div>`;
function renderMissions() {
  const earned = MISSIONS.filter(m => MSN.done[m.id]).length;
  $('#p-miss').innerHTML = MISSIONS_INTRO(earned) + MISSIONS.map(missionCard).join('') + MISSIONS_COMPARE;
}
// The "Mission complete!" pop-up: the badge, what was found, and how many badges are earned so far.
const rewardHtml = (m, foundName, earned) =>
  `<div><div class="big">${m.b}</div><h2>Mission complete!</h2><p>${m.t}</p>` +
  `<p class="mu sm">You found ${foundName}. ${earned}/${MISSIONS.length} badges.</p>` +
  `<button class="b on" id="rwOk">Awesome!</button></div>`;
$('#p-miss').addEventListener('click', e => {
  const b = e.target.closest('[data-ms]');
  if (!b) return;
  const k = b.dataset.ms;
  if (k === 'reset') {
    MSN.done = {};
    store.remove('c11badges');
    renderMissions();
    return;
  }
  const m = MISSIONS.find(x => x.id === k),
    o = msTarget(m);
  if (!o) return;
  if (o.alt <= 0) {
    toast(o.name + ' is below the horizon now. Speed up time in the Sky tab.', 3500);
    return;
  }
  // Troubleshooting mission: break something first. Done before GoTo because in Education mode the first GoTo
  // only shows a safety question and returns false (22-faults-ui.js).
  if (m.fix) startFault(m.fix);
  if (doGoto(o)) {
    if (m.minMag && EPS[epI].mag < m.minMag) setEp(4);
    if (m.id === 'cluster') setEp(1);
    if (!m.fix) toast('Watch the telescope move! This is what the hand controller does when you press ENTER.', 3500);
  }
});
function missionsTick(dt) {
  {
    const st = driver.state();
    if (st.slewing || st.moving) MSN.armed = true;
  } // badges only count after the child has moved the telescope (it starts on Polaris)
  if (MSN.armed)
    for (const m of MISSIONS) {
      if (MSN.done[m.id]) continue;
      const o = msHit(m);
      MSN.hold[m.id] = o ? (MSN.hold[m.id] || 0) + dt : 0;
      if (MSN.hold[m.id] > 2) {
        MSN.done[m.id] = Date.now();
        haptic('success');
        store.setJSON('c11badges', MSN.done);
        const r = $('#reward');
        r.innerHTML = rewardHtml(m, o.name, MISSIONS.filter(x => MSN.done[x.id]).length);
        r.style.display = 'flex';
        $('#rwOk').onclick = () => {
          r.style.display = 'none';
        };
        renderMissions();
      }
    }
  if (curTab === 'miss') {
    drawEyepiece($('#cmp0'), NAKED);
    drawEyepiece($('#cmp1'), EPS[0]);
    drawEyepiece($('#cmp2'), EPS[epI]);
    $('#cmpT').textContent =
      `Telescope ${EPS[epI].n} (${EPS[epI].fov < 1 ? EPS[epI].fov.toFixed(2) : EPS[epI].fov.toFixed(1)}°, ${Math.round(EPS[epI].mag)}×)`;
  }
}
renderMissions();

/* ---- user-friendliness: night mode, More tools, welcome screen ---- */
function setRed(v) {
  document.body.classList.toggle('red', v);
  $('#bRed').classList.toggle('on', v);
  store.set('c11red', v ? '1' : '0');
  const w = $('#wRed');
  if (w) w.checked = v;
}
$('#bRed').onclick = () => setRed(!document.body.classList.contains('red'));
$('#bMore').onclick = () => {
  const on = document.body.classList.toggle('showadv');
  $('#bMore').textContent = on ? 'Less ▴' : 'More ▾';
};
function lessonIdx(start) {
  return LESSONS.findIndex(l => l.t.includes(start));
}
function startLesson(i) {
  if (i < 0) return;
  L.lesson = i;
  L.step = 0;
  renderLearn();
  doStep(LESSONS[i].s[0]);
}
/* ---- Welcome screen ----
   The tiles are data: to add or reorder one, edit this list (key = what the click handler below looks for). */
const WELCOME_TILES = [
  { key: 'tour', icon: '🧭', title: 'Quick tour', text: 'Where everything is, in 1 minute.' },
  { key: 'light', icon: '🔦', title: 'How does it work?', text: 'Follow a beam of light through the telescope.' },
  { key: 'north', icon: '⭐', title: 'Find the North Star', text: 'Use the Big Dipper trick, like sailors did.' },
  {
    key: 'drive',
    icon: '🎮',
    title: 'Drive the telescope',
    text: 'Big arrows and one-tap trips to Saturn, the Moon and more.'
  },
  { key: 'miss', icon: '🏅', title: 'Missions', text: 'Find targets, fix a problem and earn badges.' },
  { key: 'parts', icon: '🔧', title: 'Explore the parts', text: 'Tap any part to learn what it does.' },
  { key: 'setup', icon: '🧰', title: 'Set it up', text: 'Step-by-step setup from the manual.' }
];
const welcomeTile = t =>
  `<button data-w="${t.key}"${t.cls ? ` class="${t.cls}"` : ''}><span class="e">${t.icon}</span><b>${t.title}</b>${t.text}</button>`;
// The big first tile changes its text if the player already started "My First Night".
function firstNightTile() {
  const step = +store.get('c11fnStep');
  const resuming = step > 0 && store.get('c11fn') !== 'done';
  return welcomeTile({
    key: 'night',
    cls: 'wbig',
    icon: '🌙',
    title: 'My First Night',
    text: resuming
      ? 'Pick up where you left off (step ' + (step + 1) + ').'
      : 'Start here! Set up, align and find a planet, step by step.'
  });
}
const checkbox = (id, checked, label) =>
  `<label><input type="checkbox" id="${id}" ${checked ? 'checked' : ''}> ${label}</label>`;
function showWelcome() {
  const el = $('#welcome');
  const red = store.get('c11red') === '1',
    show = store.get('c11welcome') !== '0';
  el.innerHTML =
    `<div><button class="b wclose" data-w="close" title="Close">✕</button><h1>🔭 Welcome to the telescope simulator!</h1>` +
    `<p class="mu">This is a Celestron C11 telescope on its computer-controlled mount. What would you like to do first?</p>\n` +
    `<div class="wtiles">\n${firstNightTile()}\n${WELCOME_TILES.map(welcomeTile).join('\n')}</div>\n` +
    `<div class="wopts">${checkbox('wRed', red, '🔴 Night mode (red light, for outdoors)')}${checkbox('wShow', show, 'Show this at start')}</div>\n` +
    `<p class="mu sm" style="margin-top:10px">Tips: drag to spin the view · pinch or scroll to zoom · tap a part to learn ` +
    `about it · ❓ Help brings this back.</p>\n` +
    `<div class="row" style="justify-content:flex-end"><button class="b on" data-w="close">Just explore</button></div></div>`;
  el.style.display = 'flex';
}
$('#welcome').addEventListener('change', e => {
  if (e.target.id === 'wRed') setRed(e.target.checked);
  if (e.target.id === 'wShow') {
    store.set('c11welcome', e.target.checked ? '1' : '0');
  }
});
$('#welcome').addEventListener('click', e => {
  const b = e.target.closest('[data-w]');
  if (!b && e.target.id !== 'welcome') return;
  $('#welcome').style.display = 'none';
  const k = b ? b.dataset.w : 'close';
  if (k === 'night') {
    let s = 0;
    s = +store.get('c11fnStep') || 0;
    fnStart(s > 0);
  } else if (k === 'tour') startTour();
  else if (k === 'light') startLesson(lessonIdx('Follow the light'));
  else if (k === 'north') startLesson(lessonIdx('Find the North Star'));
  else if (k === 'drive') tab('ctrl');
  else if (k === 'miss') tab('miss');
  else if (k === 'setup') tab('setup');
  else if (k === 'parts') {
    tab('parts');
    if (!labState.on) $('#bLab').click();
  }
});
$('#bHelp').onclick = showWelcome;
// phone menu: the toolbar collapses to icons; ☰ opens every tool, and choosing one closes it again
$('#bMenu').onclick = () => {
  document.body.classList.toggle('topopen');
};
$('#top').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b && b.id !== 'bMenu' && b.id !== 'bMore' && document.body.classList.contains('topopen'))
    setTimeout(() => document.body.classList.remove('topopen'), 150);
});
cv.addEventListener('pointerdown', () => document.body.classList.remove('topopen'));
/* ---- home screen: choose a telescope. Add future models to SCOPES; each entry's load() builds/activates its scene ---- */
const SCOPES = [
  {
    id: 'c11cpc',
    name: 'Celestron C11',
    sub: 'CPC Deluxe 1100 HD',
    kind: 'Schmidt-Cassegrain on a computerized GoTo fork mount',
    facts: [
      '280 mm (11-inch) mirror – about 1,600× more light than your eye',
      '2800 mm focal length · f/10',
      'NexStar+ hand controller with 40,000-object database',
      'Optional StarSense AutoAlign 2 camera, Telrad and eyepiece kit'
    ],
    load: () => {}
  }, // the C11 scene is built at start-up, so loading it needs no extra work
  {
    id: 's50',
    name: 'Seestar S50 Pro',
    sub: 'Smart telescope by ZWO / Celestron',
    kind: 'All-in-one smart telescope: it finds north, tracks and stacks photos by itself',
    emoji: '🌟', // fallback if the picture is missing
    img: 'assets/seestar-s50-pro.jpg', // the card's picture: a render of our own 3D model
    url: 'seestar.html',
    facts: [
      '50 mm apochromatic telephoto (f/5.2, 2.8° field) plus a 63° wide-angle camera',
      'Four modes: Stargazing, Milky Way, Solar System, Scenery',
      'Plate-solving: no manual alignment · optional EQ mode with a wedge',
      'Duo-Band filter, magnetic solar filter, dew heater, 9-hour battery'
    ]
  }
]; // entries with a `url` open their own simulator page
const COMING = [
  { e: '🔭', t: 'Refractor', s: 'A lens telescope, like Galileo’s' },
  { e: '🪣', t: 'Dobsonian', s: 'A big mirror on a simple push-around base' }
];
const homeState = { scope: null, thumb: null };
// One big card for a finished telescope. It shows its own picture (`img`), else the live snapshot (C11), else an emoji.
function scopeCard(sc) {
  const showThumb = !sc.img && !sc.url && homeState.thumb;
  const bg = sc.img
    ? `background-image:url(${sc.img});background-position:center 12%`
    : showThumb
      ? `background-image:url(${homeState.thumb})`
      : '';
  const label = sc.img ? ` role="img" aria-label="${sc.name}"` : '';
  return (
    `<button class="scard main" data-scope="${sc.id}">` +
    `<div class="im" style="${bg}"${label}>${sc.img || showThumb ? '' : sc.emoji || '🔭'}</div>\n` +
    `<div class="bd"><span class="pill">${sc.kind}</span><h3>${sc.name}</h3><div class="sub">${sc.sub}</div>` +
    `<ul>${sc.facts.map(f => `<li>${f}</li>`).join('')}</ul><span class="go">Explore this telescope ▸</span></div></button>`
  );
}
// A greyed-out card for a telescope that is planned but not built yet.
const comingCard = c =>
  `<div class="scard soon"><div class="im">${c.e}</div><div class="bd"><span class="pill">Coming soon</span>` +
  `<h3>${c.t}</h3><div class="sub">${c.s}</div></div></div>`;
function showHome() {
  const el = $('#home');
  const red = document.body.classList.contains('red');
  el.innerHTML =
    `<div class="hw"><div style="font-size:40px">🔭</div><h1>Telescope Simulator</h1><div class="tag">Learn how a real ` +
    `telescope works – pick one to explore, drive and use under tonight’s sky.</div>\n` +
    `<div class="scopes">${SCOPES.map(scopeCard).join('')}\n</div>` +
    `<h3 style="margin:26px 0 10px;color:#aab4cf">More telescopes on the way</h3>` +
    `<div class="scopes">${COMING.map(comingCard).join('')}</div>\n` +
    `<div class="hopts">${checkbox('hRed', red, '🔴 Night mode')}${checkbox('hEdu', edu.on, '🎓 Education mode (simpler, kid-friendly)')}</div></div>`;
  el.style.display = 'block';
}
function chooseScope(id) {
  const sc = SCOPES.find(x => x.id === id);
  if (!sc) return;
  if (sc.url) {
    location.href = sc.url;
    return;
  } // a separate simulator page (e.g. the Seestar)
  homeState.scope = sc;
  sc.load();
  $('#home').style.display = 'none';
  document.title = sc.name + ' – Telescope Simulator';
  if (typeof tourFirstRun === 'function' && tourFirstRun()) return; // first visit: quick tour instead of the welcome screen
  let show = true;
  show = store.get('c11welcome') !== '0';
  if (show) showWelcome();
}
$('#home').addEventListener('click', e => {
  const c = e.target.closest('[data-scope]');
  if (c) chooseScope(c.dataset.scope);
});
$('#home').addEventListener('change', e => {
  if (e.target.id === 'hRed') setRed(e.target.checked);
  if (e.target.id === 'hEdu') setEdu(e.target.checked);
});
$('#bHome').onclick = showHome;

{
  let red = false,
    show = true;
  red = store.get('c11red') === '1';
  show = store.get('c11welcome') !== '0';
  setRed(red);
  showHome();
} // the home screen comes first; the welcome screen follows once a telescope is chosen

/* ---- toolbar ---- */
$('#bOrbit').onclick = () => setMode('orbit');
$('#bWalk').onclick = () => setMode('walk');
$$('#top [data-v]').forEach(b => (b.onclick = () => viewFrom(b.dataset.v)));
$('#bReset').onclick = () => {
  setMode('orbit');
  tweenTo({ tx: 0, ty: 1.45, tz: 0, yaw: 2.4, pitch: 0.22, dist: 3.5 });
};
$('#bCut').onclick = () => setCut(!cut.on);
$('#bStar').onclick = () => {
  toggleHide('starsense');
  $('#bStar').classList.toggle('on', !hidden.has('starsense'));
  if (POWER.on) {
    if (hidden.has('starsense')) starSenseCancel();
    else hcStartup(true); // plugged into a scope that is already on: the controller detects it
  }
  renderParts();
};
// dew shield slides along the tube axis: off = 0.9 m forward, on = seated on the corrector cell
const dewS = { t: 0, to: 0, e: null };
$('#bDew').onclick = () => {
  dewS.to = dewS.to ? 0 : 1;
  $('#bDew').classList.toggle('on', !dewS.to);
  if (dewS.to && sel.part === 'dew') hcMsgNone();
};
function hcMsgNone() {}
// cinematic mode: letterbox bars, longer lens, slow automatic camera move. Touching the scene stops the move.
const cine = { on: false };
function setCine(v) {
  cine.on = v;
  document.body.classList.toggle('cine', v);
  $('#bCine').classList.toggle('on', v);
  camera.fov = v ? 32 : 45;
  camera.updateProjectionMatrix();
  if (v) {
    setMode('orbit');
    cam.tw = null;
  }
}
$('#bCine').onclick = () => setCine(!cine.on);
$('#bFol').onclick = () => {
  follow.on = !follow.on;
  $('#bFol').classList.toggle('on', follow.on);
};
cv.addEventListener('pointerdown', () => {
  cine.paused = true;
  clearTimeout(cine.pt);
  cine.pt = setTimeout(() => (cine.paused = false), 4000);
});
(function () {
  const g = $('#grain'),
    x = g.getContext('2d');
  const id = x.createImageData(256, 256);
  for (let i = 0; i < id.data.length; i += 4) {
    const v = Math.random() * 255;
    id.data[i] = id.data[i + 1] = id.data[i + 2] = v;
    id.data[i + 3] = 255;
  }
  x.putImageData(id, 0, 0);
})();
$('#bA1').onclick = () => setArms(1);
$('#bA2').onclick = () => setArms(2);

/* ---- numbered labels from the CPC Deluxe HD manual (Figure 3) ---- */
const LABS = [
  ['1', 'Control panel (A–F)', m => m.material.map === panelTex, 'near'],
  ['2', 'Mirror lock knobs', m => m.userData.part === 'rearcell' && m.userData.sub === 'lockknob', 'near'],
  ['3', 'Star diagonal', m => m.userData.part === 'diagonal'],
  ['4', 'Hand control', m => m.userData.part === 'handset' && m.userData.keypad, 'near'],
  ['5', 'Eyepiece', m => m.userData.part === 'eyepiece'],
  ['6', 'Finderscope', m => m.userData.part === 'finder' && m.userData.sub !== 'bracket'],
  ['7', 'Finder quick-release bracket', m => m.userData.part === 'finder' && m.userData.sub === 'bracket'],
  ['8', 'Optical tube', m => m.userData.part === 'tube' && m.userData.sub === 'shell'],
  ['9', 'Schmidt corrector', m => m.userData.part === 'corrector'],
  ['10', 'Altitude locking knob', m => m.userData.part === 'fork' && m.userData.sub === 'pivot', 'near'],
  ['11', 'Carrying handle', m => m.userData.part === 'fork' && m.userData.sub === 'handle', 'near'],
  ['12', 'Azimuth locking knob', m => m.userData.part === 'fork' && m.userData.sub === 'clutch', 'near'],
  ['13', 'Tripod', m => m.userData.part === 'tripod' && m.userData.sub === 'head'],
  ['14', 'Accessory tray', m => m.userData.part === 'tripod' && m.userData.sub === 'tray'],
  ['15', 'Focus knob', m => m.userData.part === 'focuser' && m.userData.sub === 'knob']
];
const labState = { on: false, els: null, box: new THREE.Box3(), v: new THREE.Vector3() };
function updLabels() {
  if (!labState.els) {
    const h = document.createElement('div');
    document.body.appendChild(h);
    labState.els = LABS.map(l => {
      const e = document.createElement('div');
      e.className = 'lab';
      e.innerHTML = `<b>${l[0]}</b>${l[1]}`;
      h.appendChild(e);
      return e;
    });
  }
  const r = cv.getBoundingClientRect();
  LABS.forEach((l, i) => {
    const e = labState.els[i];
    if (!labState.on) {
      e.style.display = 'none';
      return;
    }
    let ms = ALLM.filter(m => l[2](m) && isShown(m) && !hidden.has(m.userData.part));
    if (l[3] && ms.length > 1) {
      const cp = camera.position;
      ms = [
        ms.reduce((a, b) =>
          labState.box.setFromObject(b).getCenter(labState.v).distanceTo(cp) <
          labState.box.setFromObject(a).getCenter(labState.v).distanceTo(cp)
            ? b
            : a
        )
      ];
    } // several copies (left/right arm): label the one nearest the camera
    if (!ms.length) {
      e.style.display = 'none';
      return;
    }
    labState.box.makeEmpty();
    ms.forEach(m => labState.box.expandByObject(m));
    labState.box.getCenter(labState.v).project(camera);
    if (labState.v.z > 1) {
      e.style.display = 'none';
      return;
    }
    e.style.display = 'block';
    e.style.left = r.left + ((labState.v.x + 1) / 2) * r.width + 'px';
    e.style.top = r.top + ((1 - labState.v.y) / 2) * r.height + 'px';
  });
}
function setEdu(v) {
  edu.on = v;
  {
    const h = document.getElementById('hEdu');
    if (h) h.checked = v;
  }
  document.body.classList.toggle('edu', v);
  $('#bEdu').classList.toggle('on', v);
  store.set('c11edu', v ? '1' : '0');
  if (v && curTab === 'link') tab('miss');
  showInfo();
  renderLearn();
  renderMissions();
}
$('#bEdu').onclick = () => setEdu(!edu.on);
// Education mode is on by default; the choice is remembered on this device
{
  let v = null;
  v = store.get('c11edu');
  document.addEventListener('DOMContentLoaded', () => setEdu(v !== '0'));
} // runs after every script file has loaded
$('#bDip').onclick = () => {
  guide.on = !guide.on;
  $('#bDip').classList.toggle('on', guide.on);
};
$('#bLab').onclick = () => {
  labState.on = !labState.on;
  $('#bLab').classList.toggle('on', labState.on);
};
$('#bOpt').onclick = () => {
  optics.on = !optics.on;
  $('#bOpt').classList.toggle('on', optics.on);
};
$('#exp').oninput = e => {
  exp.target = +e.target.value;
  if (exp.target > 0.3 && cam.mode === 'orbit' && cam.dist < 5.5 && !cam.tw)
    tweenTo({ tx: cam.tx, ty: cam.ty + 0.2, tz: cam.tz, yaw: cam.yaw, pitch: cam.pitch, dist: 6 });
};
