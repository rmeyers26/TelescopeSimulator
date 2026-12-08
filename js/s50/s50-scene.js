/* Seestar S50 Pro Simulator – s50-scene.js
   The 3D world, built with Three.js: ground and table, the short carbon-fibre tripod, the S50 Pro itself
   (base → battery column with the power button → turning/tilting optical head), the EQ wedge and magnetic solar filter,
   a sky dome with the real bright stars, and a simple orbit camera.
   World axes: +Y is up, +X is east, -Z is north.  The head's lens looks along its local -Z direction,
   so an azimuth of 0° (north) means "the lens faces -Z".  Needs Three.js and s50-model.js. */
'use strict';

const SC = {}; // everything the scene exposes to the rest of the app
const SKY_R = 40; // radius of the sky dome (metres)
const TABLE_TOP = 0.76; // height of the little table the tripod stands on (metres)
const SCOPE_H = TABLE_TOP + 0.227; // tripod head height: the manual says the tripod is 227 mm tall (widest leg angle)
const dirFromAltAz = (alt, az, r = 1) =>
  new THREE.Vector3(
    Math.cos(alt * D2R) * Math.sin(az * D2R),
    Math.sin(alt * D2R),
    -Math.cos(alt * D2R) * Math.cos(az * D2R)
  ).multiplyScalar(r); // alt/az → 3D direction

function initScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1; // photographic colour handling
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true; // shadows are recomputed only when something moves                                                  // soft shadows
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x04060c).convertSRGBToLinear();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.02, 200);
  const sRGB = h => new THREE.Color(h).convertSRGBToLinear(); // hex colours are written in sRGB; the renderer wants linear
  const tex = c => {
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
  };

  /* ---- reflections: a little "photo studio" (soft boxes + a dim dome) that shiny surfaces mirror ---- */
  try {
    const es = new THREE.Scene(),
      g = document.createElement('canvas');
    g.width = 4;
    g.height = 256;
    const c = g.getContext('2d'),
      gr = c.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#1b2438');
    gr.addColorStop(0.45, '#3a465e');
    gr.addColorStop(0.5, '#2a2e36');
    gr.addColorStop(1, '#0b0c0f');
    c.fillStyle = gr;
    c.fillRect(0, 0, 4, 256);
    es.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(30, 24, 16),
        new THREE.MeshBasicMaterial({ map: tex(g), side: THREE.BackSide })
      )
    );
    const box = (w, h, x, y, z, r, gg, b) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(r, gg, b), side: THREE.DoubleSide })
      );
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      es.add(m);
    };
    box(4, 3, 4, 4, 5, 9, 9, 9); // big warm key soft-box, front-right-above
    box(1, 4, -5, 1.5, 2, 1.6, 2, 3.2); // cool tall fill strip on the left
    box(5, 1, 0, 5, -4, 3, 3, 3.6); // rim strip behind and above
    box(3, 1.2, -3, 0.5, -5, 1, 1, 1.2);
    const pm = new THREE.PMREMGenerator(renderer);
    SC.envTex = pm.fromScene(es, 0.03).texture;
    scene.environment = SC.envTex;
    pm.dispose();
  } catch (e) {
    console.warn('Environment map unavailable', e);
  }

  /* ---- lights (a "night helper" studio light so the telescope stays visible; real nights are darker!) ---- */
  scene.add(new THREE.HemisphereLight(0xdde3ff, 0x1a1d26, 0.25));
  const key = new THREE.DirectionalLight(0xfff9f2, 2.0);
  key.position.set(1.6, SCOPE_H + 1.6, 1.9);
  key.target.position.set(0, SCOPE_H + 0.1, 0);
  scene.add(key, key.target);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -0.9, right: 0.9, top: 0.9, bottom: -0.9, near: 0.3, far: 6 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = 0.006;
  const rim = new THREE.DirectionalLight(0x7a96ff, 0.9);
  rim.position.set(-3, SCOPE_H + 1, -2.5);
  scene.add(rim);

  /* ---- ground + compass letters ---- */
  const grassTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d'),
      r = mulberry32(11);
    g.fillStyle = '#2b3a22';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5200; i++) {
      const x = r() * 256,
        y = r() * 256,
        l = 3 + r() * 7;
      g.strokeStyle = `rgba(${(30 + r() * 40) | 0},${(60 + r() * 60) | 0},${(20 + r() * 30) | 0},${0.35 + r() * 0.4})`;
      g.lineWidth = 0.8 + r();
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 3, y - l);
      g.stroke();
    }
    const t = tex(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(12, 12);
    return t;
  })(); // a procedural patch of grass
  const patioTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d'),
      r = mulberry32(5);
    g.fillStyle = '#4a4338';
    g.fillRect(0, 0, 512, 512); // flagstone: irregular tan slabs with dark gaps
    for (let y = 0; y < 512; y += 96)
      for (let x = -40; x < 512; x += 120) {
        const w = 96 + r() * 40,
          h = 80 + r() * 30,
          ox = x + r() * 30,
          oy = y + r() * 20,
          v = (150 + r() * 34) | 0,
          col = `rgb(${v + 12},${v},${v - 22})`;
        g.fillStyle = col;
        g.beginPath();
        g.moveTo(ox + 10, oy);
        g.lineTo(ox + w - 8, oy + r() * 6);
        g.lineTo(ox + w, oy + h - 10);
        g.lineTo(ox + w - 12, oy + h);
        g.lineTo(ox + 6, oy + h - r() * 6);
        g.lineTo(ox, oy + 12);
        g.closePath();
        g.fill();
        for (let i = 0; i < 40; i++) {
          g.fillStyle = `rgba(${(60 + r() * 60) | 0},${(45 + r() * 40) | 0},30,${0.05 + r() * 0.09})`;
          g.fillRect(ox + r() * w, oy + r() * h, 2 + r() * 14, 2 + r() * 8);
        }
      }
    const t = tex(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(5, 5);
    return t;
  })();
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(9, 64),
    new THREE.MeshStandardMaterial({ color: sRGB(0x1b211d), roughness: 1, envMapIntensity: 0.2 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  function label(txt, col) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = col;
    g.font = 'bold 96px system-ui';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(txt, 64, 70);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(c), transparent: true, depthWrite: false }));
    s.scale.set(0.7, 0.7, 1);
    return s;
  }
  [
    ['N', 0, '#ff7a6b'],
    ['E', 90, '#c9d4f0'],
    ['S', 180, '#c9d4f0'],
    ['W', 270, '#c9d4f0']
  ].forEach(([t, az, col]) => {
    const s = label(t, col);
    s.position.copy(dirFromAltAz(0, az, 6.5));
    s.position.y = 0.35;
    scene.add(s);
  });

  /* ---- the sky dome: real bright stars, the Moon, the Sun and planets (positions refreshed twice a second) ---- */
  const starObjs = OBJ.filter(o => o.type === 'star'),
    starPos = new Float32Array(starObjs.length * 3),
    starCol = new Float32Array(starObjs.length * 3);
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ size: 2.4, sizeAttenuation: false, vertexColors: true, depthWrite: false })
  );
  stars.frustumCulled = false;
  scene.add(stars);
  function glow(col, size) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d'),
      gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, col);
    gr.addColorStop(0.35, col);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(c), transparent: true, depthWrite: false }));
    s.scale.set(size, size, 1);
    return s;
  }
  const moon = glow('#f4f1e4', 3.2),
    sun = glow('#fff2b0', 7),
    bodies = { moon, sun };
  scene.add(moon);
  scene.add(sun);
  ['mercury', 'venus', 'mars', 'jupiter', 'saturn'].forEach(n => {
    const s = glow(
      { mercury: '#d8d0c8', venus: '#fff6d8', mars: '#ff9a70', jupiter: '#ffe6c0', saturn: '#f0dca0' }[n],
      1.1
    );
    bodies[n] = s;
    scene.add(s);
  });
  function updateSky() {
    starObjs.forEach((o, i) => {
      const v = dirFromAltAz(o.alt, o.az, SKY_R),
        b = o.alt < -1 ? 0 : clamp(1.15 - o.mag * 0.2, 0.28, 1) * clamp(1 - (SUN.alt + 6) / 12, 0, 1); // stars fade at dawn/dusk
      starPos.set([v.x, v.y, v.z], i * 3);
      starCol.set([b, b, b * 1.05], i * 3);
    });
    starGeo.attributes.position.needsUpdate = true;
    starGeo.attributes.color.needsUpdate = true;
    for (const id in bodies) {
      const o = OBJ.find(x => x.id === id);
      if (!o) continue;
      bodies[id].visible = o.alt > -1;
      bodies[id].position.copy(dirFromAltAz(o.alt, o.az, SKY_R - 1));
    }
    moon.material.opacity = 0.35 + 0.65 * (MOON.illum || 0);
    scene.background
      .setRGB(
        0.016 + 0.35 * clamp((SUN.alt + 8) / 14, 0, 1) * 0.6,
        0.024 + 0.45 * clamp((SUN.alt + 8) / 14, 0, 1) * 0.7,
        0.05 + 0.7 * clamp((SUN.alt + 8) / 14, 0, 1)
      )
      .convertSRGBToLinear(); // the sky brightens in the daytime
  }

  /* ---- materials ---- */
  const white = new THREE.MeshPhysicalMaterial({
    color: sRGB(0xf0f1f3),
    roughness: 0.42,
    metalness: 0,
    clearcoat: 0.45,
    clearcoatRoughness: 0.38,
    envMapIntensity: 0.9
  }); // satin white plastic
  const blackGlass = new THREE.MeshPhysicalMaterial({
    color: sRGB(0x050506),
    roughness: 0.05,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    reflectivity: 0.85,
    envMapIntensity: 1.9
  }); // glossy black glass
  const dark = new THREE.MeshStandardMaterial({
    color: sRGB(0x15171b),
    roughness: 0.5,
    metalness: 0.4,
    envMapIntensity: 1
  }); // matte black anodised metal
  const lensGlass = new THREE.MeshPhysicalMaterial({
    color: sRGB(0x0b2a1a),
    roughness: 0.03,
    metalness: 0.25,
    clearcoat: 1,
    clearcoatRoughness: 0,
    envMapIntensity: 2.4,
    emissive: sRGB(0x03100a)
  }); // coated lens: green
  const lensGlass2 = new THREE.MeshPhysicalMaterial({
    color: sRGB(0x2b1140),
    roughness: 0.03,
    metalness: 0.3,
    clearcoat: 1,
    clearcoatRoughness: 0,
    envMapIntensity: 2.4
  }); // second coating: purple
  const carbon = new THREE.MeshStandardMaterial({
    color: sRGB(0x1a1b1e),
    roughness: 0.5,
    metalness: 0.35,
    envMapIntensity: 0.8
  });
  const legMetal = new THREE.MeshStandardMaterial({
    color: sRGB(0x2c2f35),
    roughness: 0.32,
    metalness: 0.85,
    envMapIntensity: 1.1
  });
  const silver = new THREE.MeshStandardMaterial({
    color: sRGB(0xb9bdc5),
    roughness: 0.22,
    metalness: 0.95,
    envMapIntensity: 1.4
  }); // the bright aluminium ring round the lens window

  /* Smooth the shading of a (non-indexed) geometry: vertices at the same spot share an averaged normal, but only with faces that
     bend away by less than `deg` degrees, so real creases stay sharp while curved surfaces look round. */
  function creaseNormals(g, deg) {
    const p = g.attributes.position,
      n = g.attributes.normal,
      N = p.count,
      key = i => Math.round(p.getX(i) * 5e4) + ',' + Math.round(p.getY(i) * 5e4) + ',' + Math.round(p.getZ(i) * 5e4);
    const groups = new Map();
    for (let i = 0; i < N; i++) {
      const k = key(i);
      let a = groups.get(k);
      if (!a) {
        a = [];
        groups.set(k, a);
      }
      a.push(i);
    }
    const out = new Float32Array(N * 3),
      cs = Math.cos((deg * Math.PI) / 180);
    for (const idx of groups.values())
      for (const i of idx) {
        let x = 0,
          y = 0,
          z = 0;
        const nx = n.getX(i),
          ny = n.getY(i),
          nz = n.getZ(i);
        for (const j of idx) {
          const mx = n.getX(j),
            my = n.getY(j),
            mz = n.getZ(j);
          if (nx * mx + ny * my + nz * mz > cs) {
            x += mx;
            y += my;
            z += mz;
          }
        }
        const l = Math.hypot(x, y, z) || 1;
        out[i * 3] = x / l;
        out[i * 3 + 1] = y / l;
        out[i * 3 + 2] = z / l;
      }
    n.array.set(out);
    n.needsUpdate = true;
  }

  /* ---- helpers: rounded boxes (the real body has no sharp corners) ---- */
  function rrShape(w, h, r, rb = r) {
    // a rounded rectangle (rb = the bottom corners' radius, if different); long straight edges are cut into short pieces,
    const x = -w / 2,
      y = -h / 2,
      sh = new THREE.Shape(); // because three.js' bevel pinches the middle of one long straight edge
    const ln = (x2, y2) => {
      const c = sh.currentPoint,
        n = Math.max(2, Math.ceil(Math.hypot(x2 - c.x, y2 - c.y) / 0.006));
      for (let i = 1; i <= n; i++) sh.lineTo(c.x + ((x2 - c.x) * i) / n, c.y + ((y2 - c.y) * i) / n);
    };
    sh.moveTo(x + rb, y);
    ln(x + w - rb, y);
    sh.absarc(x + w - rb, y + rb, rb, -Math.PI / 2, 0);
    ln(x + w, y + h - r);
    sh.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    ln(x + r, y + h);
    sh.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    ln(x, y + rb);
    sh.absarc(x + rb, y + rb, rb, Math.PI, 1.5 * Math.PI);
    return sh;
  }
  function rrBox(w, h, d, r, bev, mat, rb = r) {
    // w × h × d box with rounded edges, centred on its own origin
    const depth = Math.max(0.0005, d - 2 * bev),
      g = new THREE.ExtrudeGeometry(
        rrShape(w - 2 * bev, h - 2 * bev, Math.max(0.001, r - bev), Math.max(0.001, rb - bev)),
        { depth, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 4, curveSegments: 18 }
      );
    g.translate(0, 0, -depth / 2);
    return new THREE.Mesh(g, mat);
  }

  /* ---- little table + short carbon-fibre tripod (manual: 227 mm tall, 737 mm across at the widest leg angle) ---- */
  function woodTex() {
    // a procedural oak-like table top
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d'),
      r = mulberry32(7);
    g.fillStyle = '#b68a5b';
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 300; i++) {
      const y = r() * 512;
      g.strokeStyle = `rgba(${(70 + r() * 55) | 0},${(40 + r() * 30) | 0},${(18 + r() * 10) | 0},${0.05 + r() * 0.13})`;
      g.lineWidth = 0.5 + r() * 2.4;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= 512; x += 32) g.lineTo(x, y + Math.sin(x * 0.02 + i) * 5);
      g.stroke();
    }
    const t = tex(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  const tmat = new THREE.MeshStandardMaterial({
    color: sRGB(0x2a2e35),
    roughness: 0.5,
    metalness: 0.7,
    envMapIntensity: 0.8
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTex(),
    roughness: 0.5,
    metalness: 0,
    envMapIntensity: 0.45
  });
  const tableG = new THREE.Group();
  scene.add(tableG); // the little table (hidden when the telescope stands on the grass)
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.03, 64), [woodMat, woodMat, tmat]);
  top.position.y = TABLE_TOP - 0.015;
  tableG.add(top);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, TABLE_TOP - 0.04, 24), tmat);
  col.position.y = (TABLE_TOP - 0.04) / 2;
  tableG.add(col);
  const tbase = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.03, 40), tmat);
  tbase.position.y = 0.015;
  tableG.add(tbase);
  function leg(a, b, r, mat) {
    const d = new THREE.Vector3().subVectors(b, a),
      m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r, d.length(), 20), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return m;
  }
  // soft "contact shadow" blobs: a dark fuzzy dot under each foot, so it looks pressed onto the wood
  const blobTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d'),
      gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,.65)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  function blob(x, z, r) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(r * 2, r * 2),
      new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, TABLE_TOP + 0.0015, z);
    m.userData.noShadow = true;
    rig.add(m);
  }
  const rig = new THREE.Group();
  scene.add(rig); // rig = tripod + telescope: moved down onto the grass, or up onto the table
  const tripod = new THREE.Group();
  rig.add(tripod);
  for (let i = 0; i < 3; i++) {
    const ang = i * 2.0944 + Math.PI / 2,
      top3 = new THREE.Vector3(0, SCOPE_H - 0.02, 0),
      foot = new THREE.Vector3(Math.cos(ang) * 0.33, TABLE_TOP + 0.017, Math.sin(ang) * 0.33),
      mid = top3.clone().lerp(foot, 0.55);
    tripod.add(leg(top3, mid, 0.017, carbon));
    tripod.add(leg(mid, foot, 0.012, legMetal)); // upper (carbon) and lower (telescopic) leg sections
    {
      const dir = new THREE.Vector3().subVectors(foot, mid).normalize(),
        cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.0165, 0.04, 24), carbon),
        tip = new THREE.Mesh(new THREE.SphereGeometry(0.0165, 20, 14), carbon);
      cap.position.copy(foot).addScaledVector(dir, -0.016);
      cap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      tip.position.copy(foot).addScaledVector(dir, 0.004);
      tripod.add(cap, tip);
    } // rounded black rubber foot cap
    const clamp1 = new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.0145, 0.02, 20), legMetal);
    clamp1.position.copy(mid);
    clamp1.quaternion.copy(leg(top3, mid, 0.017, carbon).quaternion);
    tripod.add(clamp1); // leg-lock collar
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.034, 16).rotateZ(Math.PI / 2), legMetal);
    hinge.position.set(Math.cos(ang) * 0.05, SCOPE_H - 0.02, Math.sin(ang) * 0.05);
    hinge.rotation.y = -ang + Math.PI / 2;
    tripod.add(hinge); // leg hinge
    blob(foot.x, foot.z, 0.07);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.03, 36), legMetal);
  hub.position.y = SCOPE_H - 0.021;
  tripod.add(hub);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.012, 36), carbon);
  plate.position.y = SCOPE_H - 0.006;
  tripod.add(plate); // the platform the S50 Pro screws onto
  for (let i = 0; i < 3; i++) {
    const a2 = i * 2.0944 + Math.PI / 2 + 1.047,
      bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.0052, 0.0052, 0.006, 6), legMetal);
    bolt.position.set(Math.cos(a2) * 0.047, SCOPE_H - 0.0225 + 0.016, Math.sin(a2) * 0.047);
    tripod.add(bolt);
  } // hex bolts
  blob(0, 0, 0.2);

  /* ---- the telescope: 140 wide × 268 tall × 149 deep (mm), from the manufacturer's drawing and photos (S50 Pro: 140 W × 268 H × 149 D mm) ----
     The whole L-shaped BODY (flat foot + thin battery column at the rear) turns on the tripod (azimuth). The big optical HEAD is a rounded
     slab that hangs in front of the column on a pivot at its top (altitude); its lens window is on the big flat front face.
     Zero position: the head hangs straight down in front of the column, lens facing forward. */
  const tiltG = new THREE.Group();
  tiltG.position.y = SCOPE_H;
  rig.add(tiltG); // tiltG: whole unit, wobbles until it has levelled itself
  const eqG = new THREE.Group();
  tiltG.add(eqG); // eqG: tips the whole unit onto the EQ wedge's angle
  const wedge = new THREE.Group();
  eqG.add(wedge);
  wedge.visible = false; // the EQ wedge: a plate under the telescope on an adjustable strut
  {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.19), legMetal);
    plate.position.y = -0.006;
    wedge.add(plate);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 12), legMetal);
    post.position.set(0, -0.06, 0.08);
    wedge.add(post);
  }
  const joint = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.008, 36), dark);
  joint.position.y = 0.001;
  joint.visible = false; // (the quick-release plate now fills the gap between foot and tripod, so no separate joint ring is drawn)
  eqG.add(joint); // the turning joint at the tripod thread (Ø49 mm)
  const azG = new THREE.Group();
  eqG.add(azG); // azG: everything that turns left/right
  const foot = rrBox(0.14, 0.078, 0.149, 0.026, 0.012, white);
  foot.position.y = 0.039;
  azG.add(foot); // the flat foot (its front step is ~68 mm tall)       // the flat foot
  // ---- the quick-release plate under the foot (from the underside drawing) ----
  // A square plate held to the base by ONE slotted "plate mounting screw" (with a fold-out D-ring) and locked by a small set screw. Its 3/8"-16
  // mounting stud screws into the tripod. The plate sits on the tripod platform, so the whole body is lifted by the plate's thickness.
  const PLATE_T = 0.006;
  azG.position.y = PLATE_T;
  const plateG = new THREE.Group(); // plate spans y = -PLATE_T … 0 in azG coordinates
  azG.add(plateG);
  const plateLabels = []; // 3D points (in azG coordinates) that the "Underside" view labels
  {
    const metal = new THREE.MeshStandardMaterial({ color: sRGB(0x3a3e45), roughness: 0.42, metalness: 0.75 });
    const steel = new THREE.MeshStandardMaterial({ color: sRGB(0xaeb4bc), roughness: 0.3, metalness: 0.9 });
    const darkSteel = new THREE.MeshStandardMaterial({ color: sRGB(0x15171a), roughness: 0.5, metalness: 0.6 });
    const body = rrBox(0.066, 0.066, PLATE_T, 0.008, 0.0015, metal);
    body.rotation.x = Math.PI / 2;
    body.position.y = -PLATE_T / 2;
    plateG.add(body);
    // the plate's underside: a fine mesh in four sectors separated by ribs, with a ring round the centre screw
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#2c3036';
    g.fillRect(0, 0, 256, 256);
    g.save();
    g.beginPath();
    g.roundRect ? g.roundRect(14, 14, 228, 228, 22) : g.rect(14, 14, 228, 228);
    g.clip();
    g.strokeStyle = 'rgba(150,158,170,.55)';
    g.lineWidth = 1.2;
    for (let k = -256; k < 512; k += 7) {
      g.beginPath();
      g.moveTo(k, 0);
      g.lineTo(k + 256, 256);
      g.moveTo(k + 256, 0);
      g.lineTo(k, 256);
      g.stroke();
    }
    g.strokeStyle = '#1a1c20';
    g.lineWidth = 15; // the ribs: a cross through the centre …
    g.beginPath();
    g.moveTo(128, 0);
    g.lineTo(128, 256);
    g.moveTo(0, 128);
    g.lineTo(256, 128);
    g.stroke();
    g.beginPath(); // … and a ring round the screw
    g.arc(128, 128, 54, 0, Math.PI * 2);
    g.stroke();
    g.restore();
    g.strokeStyle = '#7b8290';
    g.lineWidth = 5;
    g.beginPath();
    g.roundRect ? g.roundRect(10, 10, 236, 236, 26) : g.rect(10, 10, 236, 236);
    g.stroke(); // a bright rim
    const under = new THREE.Mesh(
      new THREE.PlaneGeometry(0.06, 0.06),
      new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.55, metalness: 0.45 })
    );
    under.rotation.x = Math.PI / 2; // faces down
    under.position.y = -PLATE_T - 0.0002;
    plateG.add(under);
    // the 3/8"-16 mounting stud (threaded, with a slot) that screws into the tripod, and the D-ring beside it
    const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.0048, 0.0048, 0.007, 20), steel);
    stud.position.y = -PLATE_T - 0.0035;
    plateG.add(stud);
    for (let i = 0; i < 4; i++) {
      const th = new THREE.Mesh(new THREE.TorusGeometry(0.0048, 0.0004, 5, 20).rotateX(Math.PI / 2), darkSteel);
      th.position.y = -PLATE_T - 0.0012 - i * 0.0014;
      plateG.add(th);
    }
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.0095, 0.0006, 0.0013), darkSteel);
    slot.position.y = -PLATE_T - 0.00705;
    plateG.add(slot);
    const dRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.0072, 0.0008, 6, 24, Math.PI * 1.65).rotateX(Math.PI / 2),
      steel
    );
    dRing.position.y = -PLATE_T - 0.0011;
    dRing.rotation.y = 0.6;
    plateG.add(dRing);
    // the small set screw that locks the plate (hex socket)
    const setScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.0026, 0.0026, 0.0014, 6), darkSteel);
    setScrew.position.set(0.0145, -PLATE_T - 0.0008, -0.011);
    plateG.add(setScrew);
    plateLabels.push(
      { text: 'Quick-release plate', p: new THREE.Vector3(0.026, -PLATE_T, 0.027), side: 'r' },
      { text: 'Set screw', p: new THREE.Vector3(0.0145, -PLATE_T - 0.0015, -0.011), side: 'r' },
      { text: '3/8″-16 mounting screw (D-ring)', p: new THREE.Vector3(0, -PLATE_T - 0.0075, 0), side: 'l' }
    );
  }
  const underLabels = document.createElement('div'); // little name tags, positioned over the 3D view in the "Underside" view
  underLabels.id = 'underLabels';
  canvas.parentElement.appendChild(underLabels);
  plateLabels.forEach(l => {
    l.el = document.createElement('span');
    l.el.className = l.side;
    l.el.textContent = l.text;
    underLabels.appendChild(l.el);
  });
  underLabels.style.display = 'none';
  // logos in soft grey: "☆ Seestar" on the RIGHT side of the foot (it reads correctly from the right, as in the product photos), "S50 Pro" (red S) on the FRONT of the foot's step (as on the real unit)
  function logo(draw, w, x, z, rotY) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const g = c.getContext('2d');
    g.textBaseline = 'middle';
    draw(g);
    const lg = new THREE.Mesh(
      new THREE.PlaneGeometry(w, w / 4),
      new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false, opacity: 0.9 })
    );
    lg.rotation.y = rotY;
    lg.position.set(x, 0.04, z);
    lg.userData.noShadow = true;
    azG.add(lg);
  }
  logo(
    g => {
      g.fillStyle = '#7d838c';
      g.font = '300 70px system-ui,sans-serif';
      g.fillText('☆', 92, 64);
      g.fillText('Seestar', 150, 66);
    },
    0.075,
    0.0706,
    -0.005,
    Math.PI / 2
  );
  logo(
    g => {
      g.font = '300 66px system-ui,sans-serif';
      g.fillStyle = '#d23a3a';
      g.fillText('S', 150, 66);
      g.fillStyle = '#7d838c';
      g.fillText('50 Pro', 184, 66);
    },
    0.07,
    0,
    -0.0747,
    Math.PI
  );
  // the battery column at the rear, 68 mm deep, with a big rounded top
  const column = rrBox(0.14, 0.268, 0.076, 0.0695, 0.011, white, 0.004);
  column.position.set(0, 0.134, 0.0365);
  azG.add(column); // runs from the base to the top, so column and foot form one smooth L
  const panel = rrBox(0.1, 0.2, 0.004, 0.05, 0.001, blackGlass);
  panel.position.set(0, 0.14, 0.0737);
  azG.add(panel); // black glass face, set into the white frame (faces backwards, +Z)
  {
    /* the slotted vent (fan/speaker grille): diagonal slots in a tall rounded pill in the upper part of the rear panel (56 mm wide in the drawing) */
    const W = 116,
      Hh = 240,
      c = document.createElement('canvas');
    c.width = W;
    c.height = Hh;
    const g = c.getContext('2d');
    g.beginPath();
    g.roundRect ? g.roundRect(0, 0, W, Hh, 30) : g.rect(0, 0, W, Hh);
    g.clip();
    g.strokeStyle = 'rgba(120,130,150,.55)';
    g.lineWidth = 3;
    for (let k = -Hh; k < W + Hh; k += 11) {
      g.beginPath();
      g.moveTo(k, 0);
      g.lineTo(k + Hh, Hh);
      g.stroke();
    } // "\" slots, like the drawing
    const vent = new THREE.Mesh(
      new THREE.PlaneGeometry(0.058, 0.12),
      new THREE.MeshStandardMaterial({
        map: tex(c),
        transparent: true,
        roughness: 0.5,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2
      })
    );
    vent.position.set(0, 0.172, 0.0759);
    vent.userData.noShadow = true;
    azG.add(vent);
  }
  for (const sx of [-1, 1]) {
    const seam = new THREE.Mesh(
      new THREE.BoxGeometry(0.0009, 0.21, 0.0009),
      new THREE.MeshStandardMaterial({ color: sRGB(0x6b7078), roughness: 0.8 })
    );
    seam.position.set(sx * 0.0702, 0.125, 0.04);
    azG.add(seam);
  } // the thin vertical gap between the rear shell and the body
  const bezel = new THREE.Mesh(
    new THREE.TorusGeometry(0.0138, 0.0022, 10, 40),
    new THREE.MeshStandardMaterial({ color: 0x4a4d55, roughness: 0.3, metalness: 0.8 })
  );
  bezel.position.set(0, 0.0705, 0.0772);
  azG.add(bezel);
  const btnMat = new THREE.MeshBasicMaterial({ color: 0xf2f2f2 }); // the power button: a white disc…
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.0098, 0.0098, 0.004, 28).rotateX(Math.PI / 2), btnMat);
  btn.position.set(0, 0.0705, 0.0772);
  azG.add(btn);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x000000 }); // …inside a ring of light (the power indicator)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0122, 0.0017, 8, 40), ringMat);
  ring.position.set(0, 0.0705, 0.078);
  azG.add(ring);
  const ledGlow = glow('#ffffff', 0.034);
  ledGlow.material.blending = THREE.AdditiveBlending;
  ledGlow.material.opacity = 0;
  ledGlow.position.set(0, 0.0705, 0.0805);
  azG.add(ledGlow); // soft halo round the ring
  const ledLight = new THREE.PointLight(0xffffff, 0, 0.16);
  ledLight.position.set(0, 0.0705, 0.103);
  azG.add(ledLight); // the ring lights the glass a little
  const dots = [0, 1, 2, 3].map(i => {
    const m = new THREE.MeshBasicMaterial({ color: 0x300000 }),
      d = new THREE.Mesh(new THREE.SphereGeometry(0.0018, 8, 8), m);
    d.position.set(0, 0.0945 + i * 0.0077, 0.0772);
    azG.add(d);
    return m;
  }); // 4 battery lights, in a column above the button
  const port = new THREE.Mesh(
    new THREE.BoxGeometry(0.002, 0.011, 0.0046),
    new THREE.MeshStandardMaterial({ color: 0x08090b, roughness: 0.4 })
  );
  port.position.set(-0.0705, 0.064, 0.0552);
  azG.add(port); // USB-C port on the left side
  // USB-C charging cable (visible while a charger is plugged in)
  const cable = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.0715, 0.064, 0.0552),
        new THREE.Vector3(-0.1, 0.07, 0.06),
        new THREE.Vector3(-0.15, -0.05, 0.1),
        new THREE.Vector3(-0.2, -0.2, 0.16),
        new THREE.Vector3(-0.3, -0.226, 0.2)
      ]),
      24,
      0.0032,
      8
    ),
    new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6 })
  );
  azG.add(cable);
  cable.visible = false;
  // THE HEAD: a slab 128 wide × 167 tall × 78 thick, hanging vertically in FRONT of the column and hinged at its TOP end (the pivot is the centre of
  // the rounded top). Its big flat front face (−Z) carries the lens window near the top; its rounded bottom end hovers ~22 mm above the foot's step
  // (an open pocket you can see through). alt 0° = hanging straight down, lens facing forward (the "zero position"); raising alt swings the bottom
  // end forward, so the window faces higher and higher; at 90° the slab points forward and the lens looks straight up. It never touches the column.
  const altG = new THREE.Group();
  altG.position.set(0, 0.2325, -0.039);
  azG.add(altG);
  const HT = 0.071,
    HW = 0.14,
    HB = -0.1495; // thickness, width, y of the bottom (relative to the pivot)
  {
    /* The head is a densely subdivided ROUNDED BOX, then shaped with a little maths: (1) its rear-top is an arc about the pivot (so it never
       touches the column when it tilts), (2) its bottom is half-round when seen from the front – a tall pill. Dense = smooth shading. */
    const rad = 0.022,
      top = HT / 2,
      H = top - HB,
      g = new THREE.BoxGeometry(HW, H, HT, 36, 56, 24),
      p = g.attributes.position,
      v = new THREE.Vector3(),
      c = new THREE.Vector3(),
      d = new THREE.Vector3();
    const inner = new THREE.Vector3(HW / 2 - rad, H / 2 - rad, HT / 2 - rad),
      ninner = inner.clone().negate(),
      Rc = 0.04,
      Rt = 0.05;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      c.copy(v).clamp(ninner, inner);
      d.copy(v).sub(c);
      if (d.lengthSq() > 1e-12) {
        d.normalize().multiplyScalar(rad);
        v.copy(c).add(d);
      } // round every edge
      v.y += (top + HB) / 2; // put the pivot at the origin (the top is at +HT/2)
      {
        const ax = Math.abs(v.x),
          sg = Math.sign(v.x); // big round ends seen from the front/back (like the stadium shape in the drawing's rear view)
        let cx = HW / 2 - Rc,
          cy = HB + Rc;
        if (ax > cx && v.y < cy) {
          const dx = ax - cx,
            dy = cy - v.y,
            l = Math.hypot(dx, dy);
          if (l > Rc) {
            v.x = sg * (cx + (dx * Rc) / l);
            v.y = cy - (dy * Rc) / l;
          }
        }
        cx = HW / 2 - Rt;
        cy = top - Rt;
        if (ax > cx && v.y > cy) {
          const dx = ax - cx,
            dy = v.y - cy,
            l = Math.hypot(dx, dy);
          if (l > Rt) {
            v.x = sg * (cx + (dx * Rt) / l);
            v.y = cy + (dy * Rt) / l;
          }
        }
      }
      if (v.y > 0 && v.z > 0) {
        const l = Math.hypot(v.z, v.y);
        if (l > top) {
          v.z *= top / l;
          v.y *= top / l;
        }
      } // rear-top: a circular arc about the pivot
      {
        const zr = HT / 2 - 0.004,
          yz = HB + zr;
        if (v.y < yz) {
          const k = Math.sqrt(Math.max(0, 1 - Math.pow((yz - v.y) / zr, 2)));
          v.z *= Math.max(k, 0.7);
        }
      } // bottom: also rounded seen from the side (a bulb, as on the real unit)
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    creaseNormals(g, 60);
    altG.add(new THREE.Mesh(g, white));
  }
  // a hair-line groove round the head near its bottom, like the rim of a separate base ring (seen in the side-view video)
  {
    const ring = rrBox(
      0.132,
      HT + 0.0008,
      0.0012,
      0.04,
      0.0004,
      new THREE.MeshStandardMaterial({ color: sRGB(0xaab0b8), roughness: 0.6 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = HB + 0.022;
    altG.add(ring);
  }
  const nose = rrBox(0.056, 0.128, 0.006, 0.028, 0.0025, white);
  nose.position.set(0, -0.027, -HT / 2 - 0.0015);
  altG.add(nose); // a raised boss round the window
  const zF = -HT / 2 - 0.0045; // z of the boss's front face
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: sRGB(0xe4e8ee),
    roughness: 0.25,
    clearcoat: 0.8,
    clearcoatRoughness: 0.15
  });
  const frame = rrBox(0.05, 0.114, 0.002, 0.025, 0.0008, rimMat);
  frame.position.set(0, -0.03, zF - 0.0028);
  altG.add(frame); // silver ring
  const win = rrBox(0.044, 0.106, 0.002, 0.022, 0.0008, blackGlass);
  win.position.set(0, -0.03, zF - 0.0036);
  altG.add(win); // dark window (almost flush, as on the real unit)
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.0285, 0.0305, 0.004, 48).rotateX(Math.PI / 2), dark);
  collar.position.set(0, -0.009, zF - 0.004);
  altG.add(collar);
  const bezelL = new THREE.Mesh(new THREE.TorusGeometry(0.0285, 0.0015, 14, 56), silver);
  bezelL.position.set(0, -0.009, zF - 0.0046);
  altG.add(bezelL);
  const lens = new THREE.Mesh(
    new THREE.SphereGeometry(0.027, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 1, 0.13),
    lensGlass
  );
  lens.position.set(0, -0.009, zF - 0.0042);
  altG.add(lens); // a gently domed coated glass (green…)
  const lens2 = new THREE.Mesh(
    new THREE.SphereGeometry(0.0165, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 1, 0.1),
    lensGlass2
  );
  lens2.position.set(0, -0.009, zF - 0.0049);
  altG.add(lens2); // …and purple
  const bezel2 = new THREE.Mesh(new THREE.TorusGeometry(0.0105, 0.0015, 10, 32), silver);
  bezel2.position.set(0, -0.064, zF - 0.0042);
  altG.add(bezel2); // the small wide-angle camera, below the big lens
  const cam2 = new THREE.Mesh(
    new THREE.SphereGeometry(0.0095, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 1, 0.2),
    lensGlass
  );
  cam2.position.set(0, -0.064, zF - 0.004);
  altG.add(cam2);
  // THE WINDOW IS ON THE HEAD'S RIGHT-HAND SIDE FACE (+x, the same side as the "Seestar" logo), not on the front.
  // Trick: the window parts above were modelled on a "front" face (−z). Put them in a group and turn the group a quarter turn about y so that −z becomes +x;
  // shifting the group by (HW − HT)/2 moves them from the 71 mm-deep front face out to the side face, which is 140 mm across.
  // The side face is only 71 mm deep, so the pill stands upright: big lens on top, small camera below.
  const WIN_Y = -0.05,
    sideG = new THREE.Group(),
    lensG = new THREE.Group();
  sideG.position.set((HW - HT) / 2, 0, 0);
  sideG.rotation.y = -Math.PI / 2;
  altG.add(sideG);
  lensG.position.set(0, WIN_Y, 0);
  sideG.add(lensG);
  [nose, frame, win, collar, bezelL, lens, lens2, bezel2, cam2].forEach(m => {
    m.position.y -= WIN_Y;
    lensG.add(m);
  });
  nose.position.y = frame.position.y = win.position.y = 0; // the pill is centred on the group
  [collar, bezelL, lens, lens2].forEach(m => {
    m.position.y = 0.027;
    m.scale.set(0.64, 0.64, 1); // smaller lenses to fit the narrow pill
  });
  [bezel2, cam2].forEach(m => {
    m.position.y = -0.036;
    m.scale.set(0.62, 0.62, 1);
  });
  const dewMat = new THREE.MeshBasicMaterial({ color: 0xdde8f0, transparent: true, opacity: 0, depthWrite: false }); // fog on the lens (dew)
  const dewDisc = new THREE.Mesh(new THREE.CircleGeometry(0.04, 48).rotateY(Math.PI), dewMat);
  dewDisc.position.set(0, WIN_Y + 0.027, zF - 0.0085);
  dewDisc.scale.setScalar(0.5);
  sideG.add(dewDisc);
  const solar = new THREE.Group();
  sideG.add(solar);
  solar.visible = false; // magnetic solar filter, stuck over the window
  {
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.052, 0.006, 40).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x2a2218, roughness: 0.3, metalness: 0.6 })
    );
    cap.position.set(0, WIN_Y, zF - 0.0085);
    cap.scale.set(0.62, 1.2, 1); // an upright oval that covers the whole pill
    solar.add(cap);
    const rimR = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.002, 8, 40), legMetal);
    rimR.position.set(0, WIN_Y, zF - 0.0115);
    rimR.scale.set(0.62, 1.2, 1);
    solar.add(rimR);
  }

  function shadowify(root) {
    root.traverse(m => {
      if (m.isMesh && !m.material.isMeshBasicMaterial && !m.userData.noShadow) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
  }
  shadowify(tiltG);
  shadowify(tripod);
  top.castShadow = true;
  top.receiveShadow = true;
  col.castShadow = true;

  /* ---- aim line: shows where the telescope points ---- */
  const beam = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, -0.05), new THREE.Vector3(0, 0, -30)]),
    new THREE.LineBasicMaterial({ color: 0x4da3ff, transparent: true, opacity: 0.7 })
  );
  beam.visible = false;
  beam.rotation.y = -Math.PI / 2; // along the head's +x: out of the window
  altG.add(beam);

  /* ---- orbit camera (drag to rotate, wheel / pinch to zoom) ---- */
  const orbit = { yaw: 0.75, pitch: 0.2, dist: 1.25, ty: SCOPE_H + 0.12 };
  SC.orbit = orbit; // (exposed so tests can aim the camera)
  const views = {
    orbit: null,
    back: { yaw: 0, pitch: 0.1, dist: 1.1 },
    front: { yaw: Math.PI, pitch: 0.1, dist: 1.1 },
    side: { yaw: Math.PI / 2, pitch: 0.06, dist: 1.1 },
    top: { yaw: Math.PI, pitch: 1.45, dist: 1.2 },
    under: { yaw: Math.PI, pitch: -0.1, dist: 0.46 } // the unit is lifted off the tripod and tipped back (see SC.update)
  };
  let viewMode = 'orbit';
  function setView(v) {
    viewMode = v;
    SC.follow = null;
    SC.showBase = v === 'under'; // only the Underside view lifts the telescope off the tripod
    orbit.ty = SCOPE_H + 0.12 + rig.position.y; // default aim point (rig.position.y = how far the grass/table setting moved everything)
    if (views[v] && v !== 'orbit') {
      Object.assign(orbit, views[v]);
      if (v === 'under')
        orbit.ty = SCOPE_H + 0.28 + rig.position.y; // aim at the lifted plate
      else {
        SC.follow = v;
        SC.followBase = views[v].yaw;
      }
    }
  } // Front / Back / Side / Top follow the telescope as it turns
  const ptrs = new Map();
  let pinch = 0;
  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pinch = 0;
    markCustom();
  });
  canvas.addEventListener('pointerup', e => ptrs.delete(e.pointerId));
  canvas.addEventListener('pointercancel', e => ptrs.delete(e.pointerId));
  canvas.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId);
    if (!p) return;
    if (ptrs.size === 1 && viewMode !== 'eye') {
      orbit.yaw -= (e.clientX - p.x) * 0.006;
      orbit.pitch = clamp(orbit.pitch + (e.clientY - p.y) * 0.006, -0.2, 1.5);
    }
    if (ptrs.size === 1 && viewMode === 'eye') {
      SC.eye.yaw -= (e.clientX - p.x) * 0.003;
      SC.eye.pitch = clamp(SC.eye.pitch + (e.clientY - p.y) * 0.003, -0.5, 0.5);
    }
    p.x = e.clientX;
    p.y = e.clientY;
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()],
        d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) orbit.dist = clamp((orbit.dist * pinch) / d, 0.35, 6);
      pinch = d;
    }
  });
  canvas.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      orbit.dist = clamp(orbit.dist * Math.exp(e.deltaY * 0.0012), 0.35, 6);
    },
    { passive: false }
  );
  function markCustom() {
    if (viewMode !== 'orbit' && viewMode !== 'eye') {
      SC.follow = null;
      viewMode = 'orbit';
      SC.onViewChange && SC.onViewChange('orbit');
    }
  } // dragging on a preset view hands control back to free orbit

  /* ---- per-frame update: pose the telescope from the mount's numbers, then draw ---- */
  const tmp = new THREE.Vector3(),
    q = new THREE.Quaternion();
  SC.eye = { yaw: 0, pitch: 0 };
  SC.update = function (m, t, led) {
    if (m.mountMode === 'eq' && !m.parked) {
      // On the EQ wedge the turret turns about the POLAR axis: its angle is the hour angle, the head tilt is the declination.
      const e = horToEq(m.alt, m.az, jdNow()),
        H = (lstDeg(jdNow()) - e.ra) * D2R;
      eqG.rotation.x = -(90 - m.eq.wedgeAlt) * D2R;
      eqG.position.y = 0.03;
      wedge.visible = true;
      azG.rotation.y = Math.PI - H + Math.PI / 2; // (+90°: the lens looks out of the body's right side)
      altG.rotation.z = e.dec * D2R;
    } else {
      eqG.rotation.x = m.mountMode === 'eq' ? -(90 - m.eq.wedgeAlt) * D2R : 0;
      eqG.position.y = m.mountMode === 'eq' ? 0.03 : 0;
      wedge.visible = m.mountMode === 'eq';
      azG.rotation.y = Math.PI / 2 - m.az * D2R; // the lens looks out of the body's right side, so turn the body 90° more
      altG.rotation.z = m.alt * D2R; // the head tips about the front-back axis, lifting the window
    }
    tiltG.rotation.x = m.tilt.x * D2R * (1 + 0.03 * Math.sin(t * 5));
    tiltG.rotation.z = m.tilt.z * D2R;
    // "Underside" view: glide the whole unit up off the tripod and tip it back so its underside faces the camera (and glide it back afterwards)
    SC._base += ((SC.showBase ? 1 : 0) - SC._base) * 0.12;
    if (SC._base < 0.002) SC._base = 0;
    tiltG.position.y = SCOPE_H + 0.3 * SC._base;
    tiltG.rotation.x += 1.25 * SC._base;
    dewMat.opacity = m.dew * 0.85;
    solar.visible = m.solarFilter;
    cable.visible = m.charger !== 'none';
    // indicator ring + button + battery lights, following the pattern table in the manual
    if (led) {
      const k = (a => {
        switch (a) {
          case 'solid':
            return 1;
          case 'breath':
            return 0.15 + 0.85 * (0.5 + 0.5 * Math.sin((t * 6.283) / 5));
          case 'breathFast':
            return 0.15 + 0.85 * (0.5 + 0.5 * Math.sin((t * 6.283) / 1.6));
          case 'blink':
            return Math.floor(t * 1.2) % 2;
          case 'blinkFast':
            return Math.floor(t * 5) % 2;
          case 'run':
            return Math.floor(t * 10) % 3 === 0 ? 1 : 0.25;
          default:
            return 0;
        }
      })(led.anim);
      ringMat.color.setRGB(led.col[0] * k, led.col[1] * k, led.col[2] * k);
      ledGlow.material.color.setRGB(led.col[0], led.col[1], led.col[2]);
      ledGlow.material.opacity = 0.4 * k;
      ledLight.color.setRGB(led.col[0], led.col[1], led.col[2]);
      ledLight.intensity = 0.05 * k;
      led.batt.forEach((s, i) => {
        const on =
          s === 'on' || (s === 'blink' && Math.floor(t * 1.2) % 2) || (s === 'blinkFast' && Math.floor(t * 5) % 2);
        dots[i].color.setHex(on ? 0xff2a1a : 0x300000);
      });
    }
    const sig =
      m.az * 1.3 +
      m.alt * 2.1 +
      m.tilt.x * 3 +
      m.tilt.z * 5 +
      (m.mountMode === 'eq' ? 7 : 0) +
      (m.solarFilter ? 11 : 0) +
      m.eq.wedgeAlt * 0.1 +
      (m.charger !== 'none' ? 13 : 0); // did the telescope move? then the shadows need redrawing
    if (Math.abs(sig - SC._sig) > 1e-4 || (SC._base > 0 && SC._base < 1)) {
      SC._sig = sig;
      renderer.shadowMap.needsUpdate = true;
    }
    beam.visible = SC.showBeam;
    if (SC.follow && viewMode !== 'eye') orbit.yaw = SC.followBase + azG.rotation.y - Math.PI / 2; // keep looking at the same side of the body
    updateEye();
    updateUnderLabels();
    renderer.render(scene, camera);
  };
  // pin each name tag to its 3D point (only once the unit has settled in the Underside view)
  const labelPos = new THREE.Vector3();
  function updateUnderLabels() {
    const show = SC._base > 0.97 && viewMode !== 'eye';
    underLabels.style.display = show ? 'block' : 'none';
    if (!show) return;
    plateG.updateWorldMatrix(true, false);
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    plateLabels.forEach(l => {
      labelPos.copy(l.p);
      azG.localToWorld(labelPos).project(camera);
      l.el.style.left = ((labelPos.x * 0.5 + 0.5) * w).toFixed(1) + 'px';
      l.el.style.top = ((-labelPos.y * 0.5 + 0.5) * h).toFixed(1) + 'px';
    });
  }
  function updateEye() {
    if (viewMode === 'eye') {
      altG.updateWorldMatrix(true, false); // camera sits at the lens, looking where the lens looks
      altG.getWorldQuaternion(q);
      tmp.set(HW / 2 + 0.005, WIN_Y + 0.027, 0).applyMatrix4(altG.matrixWorld);
      camera.position.copy(tmp);
      camera.quaternion.copy(q);
      camera.rotateY(-Math.PI / 2); // the window looks along the head's +x, a camera looks along its own −z
      camera.rotateY(SC.eye.yaw);
      camera.rotateX(SC.eye.pitch);
      camera.fov = 34;
    } else {
      camera.fov = 40;
      const c = Math.cos(orbit.pitch);
      camera.position.set(
        Math.sin(orbit.yaw) * c * orbit.dist,
        orbit.ty + Math.sin(orbit.pitch) * orbit.dist,
        Math.cos(orbit.yaw) * c * orbit.dist
      );
      camera.lookAt(0, orbit.ty, 0);
    }
    camera.updateProjectionMatrix();
  }
  SC.resize = function () {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (w && h) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
  };
  SC.setView = v => {
    if (v === 'eye') {
      viewMode = 'eye';
      SC.eye.yaw = SC.eye.pitch = 0;
    } else setView(v);
  };
  SC._sig = 0;
  SC._base = 0; // 0 = standing on the tripod … 1 = lifted and tipped for the Underside view
  SC.showBase = false;
  SC.vertexCount = () => {
    let n = 0;
    scene.traverse(o => {
      if (o.geometry && o.geometry.attributes.position) n += o.geometry.attributes.position.count;
    });
    return n;
  }; // how heavy is the scene? (for tuning)
  /* Graphics quality: 'high' = shadows + sharp pixels, 'fast' = no shadows, normal pixels (for slower phones and laptops) */
  SC.setQuality = function (q) {
    SC.quality = q;
    renderer.setPixelRatio(q === 'fast' ? 1 : Math.min(devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = q !== 'fast';
    scene.environment = q === 'fast' ? null : SC.envTex || null; // no mirror-reflections in Fast mode
    scene.traverse(o => {
      if (o.material)
        [].concat(o.material).forEach(m => {
          if (m.isMeshPhysicalMaterial) {
            if (m.userData.cc === undefined) m.userData.cc = m.clearcoat;
            m.clearcoat = q === 'fast' ? 0 : m.userData.cc;
          } // and no clear-coat layer
          m.needsUpdate = true;
        });
    });
    renderer.shadowMap.needsUpdate = true;
    SC.resize();
  };
  /* Where does the telescope stand? On the grass (like the product photos) or on a little table. */
  SC.setSurface = function (k) {
    SC.surface = k;
    const dy = k === 'table' ? 0 : -TABLE_TOP;
    rig.position.y = dy;
    tableG.visible = k === 'table'; // grass / patio: on the ground; table: up on the table
    ground.material.map = k === 'grass' ? grassTex : k === 'patio' ? patioTex : null;
    ground.material.color.copy(
      k === 'grass' ? new THREE.Color(0.55, 0.6, 0.55) : k === 'patio' ? new THREE.Color(0.5, 0.5, 0.5) : sRGB(0x1b211d)
    );
    ground.material.needsUpdate = true;
    orbit.ty = SCOPE_H + 0.12 + dy;
    key.target.position.y = SCOPE_H + 0.1 + dy;
    key.position.y = SCOPE_H + 1.6 + dy;
    rim.position.y = SCOPE_H + 1 + dy;
    renderer.shadowMap.needsUpdate = true;
  };
  SC.updateSky = updateSky;
  SC.showBeam = false;
  addEventListener('resize', SC.resize);
  SC.resize();
  updateSky();
}
