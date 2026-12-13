// Tiny Accra: a BMX knockout race around tiny planets of Ghanaian cities.
// Drag to steer. Buttons: Jump, Trick, Brake, Boost. Swipe up or down in the air to flip.
// Tricks score style points and fill the boost meter; land before a trick finishes and you crash.
import * as THREE from 'three';
import { PLANETS } from './planets.js';
import { buildPlanet, orient, HALF } from './world.js';
import { makeRider } from './models.js';
import { loadTextures, wind } from './look.js';

const LAPS = 3;
const QUOTA = [8, 5]; // riders who go through after lap 1 and lap 2
const G = 24, HOP = 6.2, POP = 2.8; // POP: the extra you get by jumping right off a lip
const TRICKS = {
  barspin: { t: 0.4, pts: 150, name: 'Barspin' },
  tailwhip: { t: 0.5, pts: 250, name: 'Tailwhip' },
  nohander: { t: 0.5, pts: 200, name: 'No-hander' },
  superman: { t: 0.66, pts: 350, name: 'Superman' },
  spin: { t: 0.56, pts: 300, name: '360' },
  backflip: { t: 0.8, pts: 500, name: 'Backflip' },
  frontflip: { t: 0.86, pts: 600, name: 'Frontflip' }
};
const STYLE = ['tailwhip', 'barspin', 'superman', 'nohander'];
const NAMES = ['Kofi', 'Ama', 'Yaw', 'Esi', 'Kwame', 'Akosua', 'Kojo', 'Efua', 'Abena', 'Kwesi', 'Adjoa'];
const JERSEYS = ['#2a6cc4', '#16a085', '#f2c230', '#8e44ad', '#f4f1ea', '#1d1d1f', '#2e8b57', '#3aa7d8', '#7f8c8d', '#c25c88', '#5b6abf'];
const HELMETS = ['#f4f1ea', '#1d1d1f', '#2a6cc4', '#16a085', '#8e44ad', '#7f8c8d'];
const FRAMES = ['#d8d8dc', '#1d1d1f', '#2a6cc4', '#e8412f', '#16a085', '#f2c230'];
const SAVE = 'tiny-accra-v1';
const AUTO = typeof location !== 'undefined' && new URLSearchParams(location.search).has('autopilot'); // testing: the computer rides for you

const load = () => { try { return JSON.parse(localStorage.getItem(SAVE)) || {}; } catch { return {}; } };
const store = (v) => { try { localStorage.setItem(SAVE, JSON.stringify(v)); } catch { /* private mode */ } };
const ord = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (k, dt) => 1 - Math.exp(-k * dt);
const ease = (p) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export async function startTinyAccra(root) {
  const $ = (id) => root.querySelector('#' + id);
  const canvas = $('ta-canvas');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch {
    $('ta-loading').textContent = 'This game needs WebGL, which this browser has turned off.';
    return;
  }
  const low = (navigator.hardwareConcurrency || 8) <= 4 || navigator.connection?.saveData === true;
  const quality = { low };
  const maxRatio = Math.min(devicePixelRatio || 1, low ? 1.4 : 1.8);
  let ratio = Math.min(maxRatio, low ? 1.15 : 1.5);
  renderer.setPixelRatio(ratio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const tex = await loadTextures(root.dataset.base, renderer);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 2400);
  scene.fog = new THREE.Fog('#cfe6ef', 80, 260);

  // sky that always has its horizon around the rider, wherever on the planet they are
  const skyU = { uUp: { value: new THREE.Vector3(0, 1, 0) }, uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: new THREE.Color() }, uDark: { value: 0 }, uFwd: { value: new THREE.Vector3(0, 0, 1) }, uTime: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 16), new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 uUp, uTop, uHor, uSunDir, uSun, uFwd; uniform float uDark, uTime; varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
      void main(){ vec3 d = normalize(vDir); float h = dot(d, uUp);
        vec3 c = mix(uHor, uTop, smoothstep(-0.02, 0.32, h));
        c = mix(c, uHor * 0.9, smoothstep(0.0, -0.3, h));
        float s = max(dot(d, uSunDir), 0.0);
        c += uSun * (pow(s, 900.0) * 3.0 + pow(s, 10.0) * 0.3);
        // clouds on a flat layer above you
        if (h > 0.0) {
          vec3 side = normalize(cross(uUp, uFwd)), fwd = cross(side, uUp);
          vec2 q = vec2(dot(d, side), dot(d, fwd)) / (h + 0.12) * 1.6 + vec2(uTime * 0.01, 0.0);
          float n = fbm(q + fbm(q * 0.5) * 0.6);
          float cover = smoothstep(0.48, 0.78, n) * smoothstep(0.0, 0.12, h);
          vec3 cloud = mix(vec3(0.82, 0.84, 0.88), vec3(1.0), smoothstep(0.5, 0.85, n)) + uSun * pow(s, 6.0) * 0.25;
          c = mix(c, cloud, cover * 0.92);
        }
        c *= 1.0 - uDark * 0.85;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  sky.renderOrder = -1; sky.frustumCulled = false;
  scene.add(sky);

  const hemi = new THREE.HemisphereLight('#cfe8ff', '#8a6a40', 1.25);
  const sun = new THREE.DirectionalLight('#fff1d6', 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 1, far: 240 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05;
  scene.add(hemi, sun, sun.target);
  // your headlamp, for the tunnel
  const lamp = new THREE.SpotLight('#fff2d6', 0, 46, 0.55, 0.6, 1.2);
  scene.add(lamp, lamp.target);

  // clouds
  const cloudMat = new THREE.SpriteMaterial({ map: tex.cloud, depthWrite: false, fog: false, transparent: true, opacity: 0.95 });
  const clouds = new THREE.Group(); scene.add(clouds);

  // ---------- particles: dust, splashes ----------
  const MAXP = 700;
  const pPos = new Float32Array(MAXP * 3), pVel = new Float32Array(MAXP * 3), pLife = new Float32Array(MAXP), pSize = new Float32Array(MAXP), pCol = new Float32Array(MAXP * 3);
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('life', new THREE.BufferAttribute(pLife, 1));
  pGeo.setAttribute('size', new THREE.BufferAttribute(pSize, 1));
  pGeo.setAttribute('tint', new THREE.BufferAttribute(pCol, 3));
  const points = new THREE.Points(pGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uScale: { value: 400 }, uLight: { value: 1 } },
    vertexShader: `attribute float life, size; attribute vec3 tint; varying float vL; varying vec3 vT; uniform float uScale;
      void main(){ vL = life; vT = tint; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * (2.2 - life * 1.2) * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vL; varying vec3 vT; uniform float uLight; void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); if (d > 0.5) discard; gl_FragColor = vec4(vT * uLight, (0.5 - d) * 1.1 * vL * vL); }`
  }));
  points.frustumCulled = false;
  scene.add(points);
  let pNext = 0;
  const dustColor = new THREE.Color(), splash = new THREE.Color('#d8eef2');
  const tmpV = new THREE.Vector3();
  function emit(p, up, n, speed, size, color = dustColor) {
    for (let i = 0; i < n; i++) {
      const k = pNext; pNext = (pNext + 1) % MAXP;
      pPos[k * 3] = p.x + (Math.random() - 0.5) * 0.4; pPos[k * 3 + 1] = p.y + (Math.random() - 0.5) * 0.4; pPos[k * 3 + 2] = p.z + (Math.random() - 0.5) * 0.4;
      tmpV.randomDirection().multiplyScalar(speed * (0.3 + Math.random() * 0.7)).addScaledVector(up, speed * 0.5);
      pVel[k * 3] = tmpV.x; pVel[k * 3 + 1] = tmpV.y; pVel[k * 3 + 2] = tmpV.z;
      pLife[k] = 1; pSize[k] = size * (0.6 + Math.random() * 0.8);
      pCol[k * 3] = color.r; pCol[k * 3 + 1] = color.g; pCol[k * 3 + 2] = color.b;
    }
  }
  function stepParticles(dt) {
    for (let k = 0; k < MAXP; k++) {
      if (pLife[k] <= 0) continue;
      pLife[k] -= dt * 0.9;
      pPos[k * 3] += pVel[k * 3] * dt; pPos[k * 3 + 1] += pVel[k * 3 + 1] * dt; pPos[k * 3 + 2] += pVel[k * 3 + 2] * dt;
      pVel[k * 3] *= 0.95; pVel[k * 3 + 1] *= 0.95; pVel[k * 3 + 2] *= 0.95;
    }
    for (const a of ['position', 'life', 'size', 'tint']) pGeo.attributes[a].needsUpdate = true;
  }

  // ---------- state ----------
  const save = load();
  save.unlocked = Math.max(1, save.unlocked || 1);
  save.best = save.best || {};
  const worlds = {};
  let world = null, planetIndex = 0, mode = 'menu', time = 0, countdown = 0, intro = 0, dark = 0;
  let snapCam = false, riders = [], player = null, crossed = [0, 0], finishedCount = 0, endTimer = 0, shake = 0, msgTimer = 0;
  const input = { brake: false, boost: false };
  const F = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3(), b: new THREE.Vector3() };
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), eye = new THREE.Vector3(), look = new THREE.Vector3(), camUp = new THREE.Vector3(0, 1, 0);
  const menuEye = new THREE.Vector3(), menuLook = new THREE.Vector3();

  function getWorld(i) {
    if (!worlds[i]) worlds[i] = buildPlanet(PLANETS[i], quality, tex);
    return worlds[i];
  }
  function makeClouds() {
    clouds.clear();
    const R = world.R;
    for (let i = 0; i < 60; i++) {
      const s = new THREE.Sprite(cloudMat);
      const d = new THREE.Vector3().randomDirection();
      s.position.copy(d).multiplyScalar(R + 38 + Math.random() * 60);
      const k = 34 + Math.random() * 46; s.scale.set(k, k * 0.6, 1);
      clouds.add(s);
    }
  }
  function showPlanet(i) {
    if (world) scene.remove(world.group);
    planetIndex = i;
    world = getWorld(i);
    scene.add(world.group);
    const c = PLANETS[i].colors;
    skyU.uTop.value.set(c.skyTop); skyU.uHor.value.set(c.skyHorizon); skyU.uSun.value.set(c.sun);
    scene.fog.color.set(c.fog);
    hemi.color.set(c.hemiSky); hemi.groundColor.set(c.hemiGround); sun.color.set(c.sun);
    dustColor.set(c.dust);
    makeClouds();
  }
  const gh = (s) => world.course.height(s);
  const gslope = (s) => world.course.slope(s);

  // ---------- riders ----------
  function makeRiders() {
    for (const r of riders) world.group.remove(r.model.group);
    riders = [];
    const level = planetIndex * 0.5;
    for (let i = 0; i < 12; i++) {
      const isPlayer = i === 7;
      const model = makeRider(isPlayer ? '#e8412f' : JERSEYS[i % JERSEYS.length], isPlayer ? '#fcd116' : HELMETS[i % HELMETS.length], i, isPlayer ? 7 : 10 + i * 3, isPlayer ? '#1d1d1f' : FRAMES[i % FRAMES.length]);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff6dd' }));
      glow.position.set(0, 1.0, 0.45); model.front.add(glow);
      world.group.add(model.group);
      const row = Math.floor(i / 4), col = i % 4;
      const skill = isPlayer ? 1 : 0.5 + ((i * 37) % 11) / 11 * 0.5;
      riders.push({
        i, isPlayer, model, name: isPlayer ? 'You' : NAMES[i % NAMES.length],
        s: -3 - row * 3.4 - (col % 2) * 0.8, x: (col - 1.5) * 2.7, xT: (col - 1.5) * 2.7, vx: 0, y: 0, vy: 0, v: 0,
        air: false, airT: 0, trick: null, combo: [], style: 0, meter: 0, crashT: 0, inv: 0, out: false, outT: 0, place: 0,
        vTop: isPlayer ? 24 : 21.4 + skill * 2.6 + level, skill, lane: (col - 1.5) * 2.7, think: Math.random() * 0.2,
        jumpBuf: 0, brakeT: 0, crank: Math.random() * 6, wheel: 0, lean: 0, tumble: 0, miss: new Set(), lastLap: 0, dustT: 0, styleIdx: 0, boosting: false
      });
    }
    player = riders[7];
    const mark = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 3), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    mark.rotation.x = Math.PI; mark.position.set(0, 2.3, 0.1); player.model.lean.add(mark); player.mark = mark;
    crossed = [0, 0]; finishedCount = 0; endTimer = 0;
  }

  const L = () => world.L;
  const sdist = (a, b) => { const l = L(); let d = ((a - b) % l + l) % l; if (d > l / 2) d -= l; return d; };

  const events = [];
  function crash(r, why = 'Ei!') {
    if (r.crashT > 0 || r.inv > 0) return;
    if (AUTO) events.push([r.name, 'crash', why, Math.round(r.s)]);
    r.crashT = 1.2; r.v *= 0.3; r.air = false; r.y = gh(r.s); r.vy = 0; r.trick = null; r.combo = [];
    world.track.point(r.s, r.x, r.y + 0.3, v1); v2.copy(v1).normalize();
    emit(v1, v2, 22, 5, 1.1);
    if (r.isPlayer) { shake = 0.8; say(why, 1000); }
  }
  function startTrick(r, id) {
    if (!r.air || r.crashT > 0 || r.trick) return;
    r.trick = { id, t: 0 };
  }
  function tapTrick(kind) {
    if (mode !== 'race' || !player || player.out || player.place || !player.air) return;
    if (kind === 'style') { startTrick(player, STYLE[player.styleIdx % STYLE.length]); if (!player.trick || player.trick.t === 0) player.styleIdx++; }
    else startTrick(player, kind);
  }
  function tapJump() {
    if (mode !== 'race' || !player || player.out || player.place || player.crashT > 0) return;
    if (player.air) { tapTrick('style'); return; }
    player.jumpBuf = 0.14;
  }

  // ---------- AI ----------
  function blockers(r, from, to) {
    const W = HALF, out = [];
    for (const hz of world.hazards) {
      const ds = sdist(hz.s, r.s);
      if (ds < from || ds > to) continue;
      let x = hz.x;
      const tArr = ds / Math.max(6, r.v);
      if (hz.kind === 'mover') x = world.moverX(hz, time + tArr);
      else if (hz.kind === 'animal') x = world.animalX(hz, time + tArr);
      out.push({ hz, ds, x });
    }
    return out;
  }
  function think(r) {
    const W = HALF;
    const ahead = blockers(r, 1, 34);
    let best = r.lane, bestCost = Infinity;
    for (let cand = -W + 0.8; cand <= W - 0.8; cand += 0.6) {
      let cost = Math.abs(cand - r.lane) * 0.15 + Math.abs(cand - r.x) * 0.1;
      for (const { hz, ds, x } of ahead) {
        const near = 1 - ds / 40;
        const dx = Math.abs(cand - x);
        if (hz.kind === 'hole' || hz.kind === 'mover' || (hz.kind === 'animal' && hz.h > 0.7)) { if (dx < hz.w + 1.0) cost += 60 * near; }
        else if (hz.kind === 'slow') { if (dx < hz.w + 0.6) cost += 8 * near; }
      }
      for (const o of riders) {
        if (o === r || o.out) continue;
        const d = sdist(o.s, r.s);
        if (d > 0 && d < 5 && Math.abs(o.x - cand) < 1) cost += 2;
      }
      if (cost < bestCost) { bestCost = cost; best = cand; }
    }
    r.xT = best;
    // a crossing blocked across the whole road: wait for it
    r.brakeT = bestCost > 25 ? 0.35 : 0;
    if (Math.random() < 0.02) r.lane = (Math.random() * 2 - 1) * (W - 2);
  }

  // ---------- one physics step for one rider ----------
  function step(r, dt) {
    const W = HALF;
    if (r.out) {
      r.v = Math.max(0, r.v - 18 * dt); r.s += r.v * dt;
      r.x += (Math.sign(r.x || 1) * (W + 1.5) - r.x) * damp(2, dt);
      r.y = gh(r.s); r.outT += dt;
      return;
    }
    r.inv = Math.max(0, r.inv - dt);
    r.jumpBuf = Math.max(0, r.jumpBuf - dt);
    r.brakeT = Math.max(0, r.brakeT - dt);
    if (r.crashT > 0) {
      r.crashT -= dt;
      r.v = Math.max(0, r.v - 24 * dt);
      r.s += r.v * dt; r.y = gh(r.s);
      if (r.crashT <= 0) { r.inv = 1.4; r.v = 8; r.tumble = 0; }
      return;
    }
    // speed
    const braking = r.isPlayer && !AUTO ? input.brake : r.brakeT > 0;
    let wantBoost = r.isPlayer && !AUTO ? input.boost : (r.meter > 40 && !r.air && Math.random() < 0.02) || (r.boosting && r.meter > 0);
    r.boosting = wantBoost && r.meter > 0;
    let target = r.vTop + (r.boosting ? 9 : 0);
    if (r.boosting) r.meter = Math.max(0, r.meter - 30 * dt);
    if (!r.isPlayer && player && !r.place && !player.out) {
      const lead = r.s - player.s;
      if (lead > 26) target -= 1.6; else if (lead < -26) target += 1.8;
    }
    if (r.place && !r.isPlayer) target = 10;
    for (const o of riders) {
      if (o === r || o.out || o.crashT > 0) continue;
      const d = o.s - r.s;
      if (d > 1.5 && d < 7 && Math.abs(o.x - r.x) < 1.2) { target += 1.6; break; }
    }
    if (countdown > 0.6) target = 0;
    if (braking) r.v = Math.max(0, r.v - 17 * dt);
    else if (!r.air) r.v += (target - r.v) * damp(r.v < target ? 0.9 : 1.5, dt);
    if (!r.air) r.v = Math.max(0, r.v - G * gslope(r.s) * 0.28 * dt); // uphill slows, downhill speeds up
    // steering
    if (r.isPlayer) r.xT = clamp(r.xT, -W + 0.5, W - 0.5);
    const before = r.x;
    const steer = (r.isPlayer ? 14 : 4 + r.skill * 3) * (r.air ? 0.5 : 1);
    r.x += clamp((r.xT - r.x) * damp(steer, dt), -11 * dt, 11 * dt);
    r.x = clamp(r.x, -W + 0.5, W - 0.5);
    r.vx = (r.x - before) / dt;
    if (Math.abs(r.x) > W - 0.65) r.v *= 1 - 0.6 * dt;

    if (!r.air) {
      const vyG = r.v * gslope(r.s);
      if (r.jumpBuf > 0) { r.jumpBuf = 0; r.air = true; r.vy = vyG + (gslope(r.s) > 0.2 ? POP : HOP); r.airT = 0; r.combo = []; r.s += r.v * dt; r.y += r.vy * dt; aiTakeoff(r); }
      else {
        const yb = r.y + vyG * dt - 0.5 * G * dt * dt;
        r.s += r.v * dt;
        const g1 = gh(r.s);
        if (yb > g1 + 0.03) { r.air = true; r.vy = vyG - G * dt; r.y = yb; r.airT = 0; r.combo = []; aiTakeoff(r); }
        else {
          r.y = g1;
          if (gslope(r.s) > 1.0 && r.v > 4) { crash(r, 'Cased it!'); return; } // rode into the face of a jump
        }
      }
    } else {
      r.vy -= G * dt; r.y += r.vy * dt; r.s += r.v * dt; r.airT += dt;
      if (r.trick) {
        r.trick.t += dt;
        const T = TRICKS[r.trick.id];
        if (r.trick.t >= T.t) { r.combo.push(r.trick.id); r.trick = null; if (r.isPlayer) say(TRICKS[r.combo[r.combo.length - 1]].name, 700); }
      }
      const g = gh(r.s);
      if (r.y <= g) land(r, g);
    }
    // the road
    const clear = r.y - gh(r.s);
    for (const hz of world.hazards) {
      const ds = sdist(r.s, hz.s);
      if (Math.abs(ds) > hz.len + 0.6) continue;
      const dx = Math.abs(r.x - hz.x);
      if (hz.kind === 'jump') { if (Math.abs(ds) < hz.len && clear < Math.max(0.12, hz.h)) crash(r, 'Ei!'); }
      else if (hz.kind === 'hole') { if (Math.abs(ds) < hz.len && dx < hz.w && clear < 0.1) crash(r, 'Pothole!'); }
      else if (hz.kind === 'slow') {
        if (Math.abs(ds) < hz.len + 0.4 && dx < hz.w && clear < 0.1) {
          r.v *= 1 - 2.4 * dt;
          if (Math.random() < 0.5) { world.track.point(r.s, r.x, r.y + 0.2, v1); v2.copy(v1).normalize(); emit(v1, v2, 1, 3, 0.5, hz.type === 'puddle' ? splash : dustColor); }
        }
      }
      else if (hz.kind === 'mover' || hz.kind === 'animal') {
        if (Math.abs(ds) < hz.len + 0.45 && dx < hz.w + 0.35 && clear < hz.h) crash(r, hz.kind === 'mover' ? 'Watch the traffic!' : 'Ei! The ' + hz.type + '!');
      }
    }
    if (!r.isPlayer || AUTO) aiHops(r);
    const lap = Math.floor(r.s / L());
    if (lap > r.lastLap && r.s > 0) { r.lastLap = lap; crossLine(r, lap); }
  }

  function land(r, g) {
    const vyG = r.v * gslope(r.s), impact = vyG - r.vy;
    r.air = false; r.y = g; r.vy = 0;
    world.track.point(r.s, r.x, g + 0.1, v1); v2.copy(v1).normalize();
    if (r.trick) {
      const p = r.trick.t / TRICKS[r.trick.id].t;
      if (p < 0.86) { r.trick = null; crash(r, 'Bailed!'); return; }
      r.combo.push(r.trick.id); r.trick = null;
    }
    if (impact > 24) { r.combo = []; crash(r, "Too hard!"); return; }
    emit(v1, v2, impact > 10 ? 16 : 8, 3.5, 0.9);
    let msg = '';
    if (impact > 13.5) { r.v *= 0.75; msg = 'Heavy landing'; if (r.isPlayer) shake = Math.max(shake, 0.35); }
    else if (gslope(r.s) < -0.06 && r.airT > 0.35) { r.v += 1.5; msg = 'Smooth'; }
    if (AUTO) events.push([r.name, 'land', impact.toFixed(1), r.airT.toFixed(2), r.combo.join('+'), Math.round(r.s)]);
    if (r.combo.length) {
      let pts = 0;
      r.combo.forEach((id, k) => { pts += TRICKS[id].pts * (1 + k * 0.5); });
      pts = Math.round(pts / 10) * 10;
      r.style += pts; r.meter = Math.min(100, r.meter + pts / 9);
      if (r.isPlayer) say(r.combo.map((id) => TRICKS[id].name).join(' + ') + `  +${pts}`, 1300);
    } else if (r.isPlayer && msg) say(msg, 700);
    if (r.isPlayer) shake = Math.max(shake, 0.12);
    r.combo = [];
  }

  // the computer riders pick a trick that fits the air they are going to get
  function aiTakeoff(r) {
    if (r.isPlayer && !AUTO) return;
    const airTime = (r.vy + Math.sqrt(Math.max(0, r.vy * r.vy))) / G;
    if (airTime < 0.45 || Math.random() > 0.35 + r.skill * 0.6) return;
    const fits = Object.keys(TRICKS).filter((id) => TRICKS[id].t < airTime * (0.75 + (1 - r.skill) * 0.4));
    if (fits.length) startTrick(r, fits[Math.floor(Math.random() * fits.length)]);
  }
  function aiHops(r) {
    if (r.air) return;
    for (const hz of world.hazards) {
      if (!(hz.kind === 'jump' || hz.kind === 'hole' || (hz.kind === 'animal' && hz.h < 1.2))) continue;
      const ds = sdist(hz.s, r.s);
      if (ds <= 0 || ds > r.v * 0.14 + hz.len) continue;
      const x = hz.kind === 'animal' ? world.animalX(hz, time) : hz.x;
      if (hz.kind !== 'jump' && Math.abs(x - r.x) > hz.w + 0.6) continue;
      const key = hz.s + ':' + Math.floor(r.s / L());
      if (r.miss.has(key)) continue;
      r.miss.add(key);
      if (Math.random() < 0.05 + (1 - r.skill) * 0.12) continue;
      r.jumpBuf = 0.1;
    }
    // pop off the lips of the big jumps
    for (const ft of world.course.features) {
      if (!ft.lip) continue;
      const ds = sdist(ft.lip, r.s);
      if (ds > 0 && ds < 0.6 && Math.random() < r.skill * 0.4) r.jumpBuf = 0.1;
    }
  }

  function crossLine(r, lap) {
    if (r.out || r.place) return;
    if (lap < LAPS) {
      const k = lap - 1;
      if (crossed[k] < QUOTA[k]) {
        crossed[k]++;
        if (r.isPlayer) say(`Through! Lap ${lap + 1}`, 1400);
        if (crossed[k] === QUOTA[k]) for (const o of riders) if (!o.out && o.lastLap < lap) knockOut(o);
      }
    } else {
      r.place = ++finishedCount;
      if (r.isPlayer) { say(r.place === 1 ? 'You win!' : `${ord(r.place)} place`, 2400); endTimer = 2.2; }
    }
  }
  function knockOut(r) {
    r.out = true; r.outT = 0;
    if (r.isPlayer) { say('Knocked out', 2200); endTimer = 2.2; }
  }

  // ---------- drawing a rider ----------
  const fw = new THREE.Vector3();
  function pose(r, dt) {
    const m = r.model;
    if (r.out && r.outT > 1.6) { m.group.visible = false; return; }
    m.group.visible = true;
    world.track.frame(r.s, F);
    world.track.point(r.s, r.x, r.y + 0.06, v1);
    v2.copy(v1).normalize();
    fw.copy(F.t).addScaledVector(F.b, clamp(r.vx / Math.max(6, r.v), -0.5, 0.5));
    // follow the slope of the dirt when on the ground, the flight path when in the air
    const pitch = r.air ? clamp(Math.atan2(r.vy, Math.max(4, r.v)) * 0.8, -0.6, 0.6) : Math.atan(gslope(r.s));
    fw.addScaledVector(v2, Math.tan(pitch)).normalize();
    orientTilted(m.group, v1, v2, fw);
    r.lean += (clamp(-r.vx * 0.045, -0.5, 0.5) - r.lean) * damp(10, dt);
    m.lean.rotation.z = r.lean;
    if (r.crashT > 0) { r.tumble = Math.min(1, r.tumble + dt * 4); m.lean.rotation.z = (r.i % 2 ? 1 : -1) * 1.35 * r.tumble; }
    // reset the trick parts, then pose the current trick
    m.air.rotation.set(0, 0, 0); m.whip.rotation.y = 0; m.bars.rotation.y = 0; m.body.rotation.x = 0; m.body.position.y = 0.96;
    for (const a of m.arms) a.sh.rotation.set(0, 0, 0);
    r.crank += r.v * dt * (r.air ? 0.2 : 1.05);
    for (const leg of m.legs) {
      const c = r.crank + (leg.side > 0 ? Math.PI : 0);
      leg.hip.rotation.x = -0.35 + Math.sin(c) * 0.42;
      leg.knee.rotation.x = 0.55 + Math.sin(c + 1.6) * 0.38;
    }
    m.crank.rotation.x = -r.crank;
    if (r.trick) {
      const p = clamp(r.trick.t / TRICKS[r.trick.id].t, 0, 1), e = ease(p), hump = Math.sin(Math.PI * p);
      switch (r.trick.id) {
        case 'barspin': m.bars.rotation.y = e * Math.PI * 2; for (const a of m.arms) a.sh.rotation.x = -0.6 * hump; break;
        case 'tailwhip': m.whip.rotation.y = e * Math.PI * 2; for (const leg of m.legs) { leg.hip.rotation.x = -1.2 * hump - 0.3; leg.knee.rotation.x = 1.6 * hump + 0.5; } m.body.position.y = 0.96 + 0.15 * hump; break;
        case 'nohander': for (const a of m.arms) { a.sh.rotation.x = -2.6 * hump; a.sh.rotation.z = a.side * 0.5 * hump; } m.body.rotation.x = -0.25 * hump; break;
        case 'superman': for (const leg of m.legs) { leg.hip.rotation.x = 1.5 * hump - 0.35 * (1 - hump); leg.knee.rotation.x = 0.2; } m.body.rotation.x = -0.35 * hump; m.body.position.y = 0.96 + 0.12 * hump; break;
        case 'spin': m.air.rotation.y = e * Math.PI * 2; break;
        case 'backflip': m.air.rotation.x = -e * Math.PI * 2; break;
        case 'frontflip': m.air.rotation.x = e * Math.PI * 2; break;
      }
    }
    r.wheel += (r.v * dt) / 0.33;
    m.back.rotation.x = m.frontWheel.rotation.x = r.wheel;
    if (r.mark) { r.mark.position.y = 2.3 + Math.sin(time * 4) * 0.07; r.mark.rotation.y = time * 2; r.mark.visible = !r.trick; }
    // dust from the back wheel
    if (!r.air && r.crashT <= 0 && r.v > 10 && !r.out) {
      r.dustT -= dt;
      if (r.dustT <= 0) { r.dustT = r.boosting ? 0.025 : 0.05; world.track.point(r.s - 0.7, r.x, r.y + 0.15, v1); v2.copy(v1).normalize(); emit(v1, v2, 1, 1.4, 0.75); }
    }
  }
  const _x = new THREE.Vector3(), _z = new THREE.Vector3(), _u = new THREE.Vector3();
  function orientTilted(obj, pos, up, fwd) { // like orient, but the bike may point up or down a slope
    _z.copy(fwd).normalize();
    _x.crossVectors(up, _z).normalize();
    _u.crossVectors(_z, _x).normalize();
    obj.matrix.makeBasis(_x, _u, _z).setPosition(pos);
    obj.matrixAutoUpdate = false; obj.matrixWorldNeedsUpdate = true;
  }

  // ---------- HUD ----------
  const hud = { lap: $('ta-lap'), pos: $('ta-pos'), cut: $('ta-cut'), big: $('ta-big'), hint: $('ta-hint'), meter: $('ta-meter'), style: $('ta-style') };
  let lastHud = '';
  function say(text, ms) { hud.big.textContent = text; hud.big.classList.toggle('long', text.length > 13); hud.big.classList.remove('on'); void hud.big.offsetWidth; hud.big.classList.add('on'); msgTimer = ms / 1000; }
  function ranking() {
    const done = riders.filter((r) => r.place).sort((a, b) => a.place - b.place);
    const racing = riders.filter((r) => !r.place && !r.out).sort((a, b) => b.s - a.s);
    return done.concat(racing);
  }
  function updateHud() {
    if (!player) return;
    const order = ranking();
    const rank = order.indexOf(player) + 1, total = order.length;
    const lap = clamp(Math.floor(Math.max(0, player.s) / L()) + 1, 1, LAPS);
    const cut = lap < LAPS ? `Top ${QUOTA[lap - 1]} go through` : 'Final lap';
    root.style.setProperty('--meter', (player.meter / 100).toFixed(3));
    const key = `${lap}|${rank}|${total}|${player.style}`;
    if (key === lastHud) return;
    lastHud = key;
    hud.lap.textContent = `Lap ${lap}/${LAPS}`;
    hud.pos.textContent = player.out ? 'Out' : `${ord(rank)} / ${total}`;
    hud.cut.textContent = cut;
    hud.style.textContent = player.style ? player.style.toLocaleString() : '';
    const safe = lap < LAPS ? rank <= QUOTA[lap - 1] : rank <= 3;
    hud.pos.classList.toggle('bad', !safe && !player.place);
  }

  // ---------- screens ----------
  const menu = $('ta-menu'), result = $('ta-result'), race = $('ta-hud'), pads = $('ta-pads');
  function renderMenu() {
    const p = PLANETS[planetIndex];
    const locked = planetIndex >= save.unlocked;
    $('ta-name').textContent = p.name;
    $('ta-line').textContent = locked ? `Finish top 3 in ${PLANETS[planetIndex - 1].name} to unlock.` : p.line;
    const best = save.best[p.id];
    $('ta-best').textContent = best ? `Best: ${ord(best)}` : '';
    $('ta-ride').disabled = locked;
    $('ta-ride').textContent = locked ? 'Locked' : 'Ride';
    $('ta-prev').disabled = planetIndex === 0;
    $('ta-next').disabled = planetIndex === PLANETS.length - 1;
    root.querySelectorAll('.ta-dot').forEach((d, i) => d.classList.toggle('on', i === planetIndex));
  }
  function goMenu(i = planetIndex) {
    mode = 'menu';
    for (const r of riders) world?.group.remove(r.model.group);
    riders = []; player = null;
    showPlanet(i);
    menu.hidden = false; result.hidden = true; race.hidden = true; pads.hidden = true;
    hud.big.classList.remove('on');
    renderMenu();
  }
  function startRace() {
    if (planetIndex >= save.unlocked) return;
    makeRiders();
    mode = 'race'; time = 0; countdown = 3.6; intro = 0; lastHud = '';
    menu.hidden = true; result.hidden = true; race.hidden = false; pads.hidden = false;
    say('3', 700);
    hud.hint.classList.add('on');
    setTimeout(() => hud.hint.classList.remove('on'), 7000);
  }
  function endRace() {
    mode = 'done';
    const p = PLANETS[planetIndex];
    const order = ranking();
    const place = player.place || order.indexOf(player) + 1;
    const won = !!player.place;
    if (won) {
      const prev = save.best[p.id];
      if (!prev || place < prev) save.best[p.id] = place;
      if (place <= 3 && planetIndex + 1 < PLANETS.length) save.unlocked = Math.max(save.unlocked, planetIndex + 2);
      store(save);
    }
    $('ta-verdict').textContent = won ? (place === 1 ? `You won ${p.name}!` : `${ord(place)} in ${p.name}`) : `Out in ${ord(Math.max(place, (QUOTA[Math.max(0, player.lastLap)] || 5) + 1))}`;
    const next = planetIndex + 1 < PLANETS.length && planetIndex + 1 < save.unlocked;
    const styleLine = `Style ${player.style.toLocaleString()}`;
    $('ta-sub').textContent = (won && place <= 3 && planetIndex + 1 < PLANETS.length ? `${PLANETS[planetIndex + 1].name} unlocked · ` : '') + styleLine;
    $('ta-nextcity').hidden = !next;
    if (next) $('ta-nextcity').textContent = PLANETS[planetIndex + 1].name + ' →';
    result.hidden = false; race.hidden = true; pads.hidden = true;
  }

  $('ta-ride').addEventListener('click', startRace);
  $('ta-prev').addEventListener('click', () => { if (planetIndex > 0) switchPlanet(planetIndex - 1); });
  $('ta-next').addEventListener('click', () => { if (planetIndex < PLANETS.length - 1) switchPlanet(planetIndex + 1); });
  $('ta-again').addEventListener('click', () => { result.hidden = true; startRace(); });
  $('ta-planets').addEventListener('click', () => goMenu());
  $('ta-nextcity').addEventListener('click', () => switchPlanet(planetIndex + 1, true));
  function switchPlanet(i, thenRace = false) {
    const loading = $('ta-loading');
    if (!worlds[i]) { loading.textContent = `Building ${PLANETS[i].name}…`; loading.hidden = false; }
    setTimeout(() => {
      goMenu(i); loading.hidden = true;
      if (thenRace) startRace();
    }, 30);
  }

  // ---------- input: drag to steer, swipe up/down in the air to flip, buttons ----------
  const pointers = new Map();
  canvas.addEventListener('pointerdown', (e) => {
    pointers.set(e.pointerId, { x: e.clientX, x0: e.clientX, y0: e.clientY, t: performance.now(), flicked: false });
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x; p.x = e.clientX;
    if (mode === 'race' && player && !player.out) player.xT += dx * ((HALF * 2) / Math.max(320, innerWidth * 0.7));
    const dy = e.clientY - p.y0;
    if (!p.flicked && performance.now() - p.t < 320 && Math.abs(dy) > 42 && Math.abs(dy) > Math.abs(e.clientX - p.x0) * 1.4) {
      p.flicked = true;
      tapTrick(dy < 0 ? 'backflip' : 'frontflip');
    }
  });
  const release = (e) => pointers.delete(e.pointerId);
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  const hold = (id, key) => {
    const el = $(id);
    const on = (e) => { e.preventDefault(); input[key] = true; el.classList.add('down'); };
    const off = () => { input[key] = false; el.classList.remove('down'); };
    el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off);
  };
  hold('ta-brake', 'brake'); hold('ta-boost', 'boost');
  const jumpBtn = $('ta-jump');
  jumpBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); jumpBtn.classList.add('down'); tapJump(); });
  const upJ = () => jumpBtn.classList.remove('down');
  jumpBtn.addEventListener('pointerup', upJ); jumpBtn.addEventListener('pointercancel', upJ); jumpBtn.addEventListener('pointerleave', upJ);
  // Trick button: tap for a style trick; swipe it up or down to flip, sideways for a 360
  const trickBtn = $('ta-trick');
  let tp = null;
  trickBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); tp = { x: e.clientX, y: e.clientY }; trickBtn.classList.add('down'); trickBtn.setPointerCapture?.(e.pointerId); });
  trickBtn.addEventListener('pointerup', (e) => {
    trickBtn.classList.remove('down');
    if (!tp) return;
    const dx = e.clientX - tp.x, dy = e.clientY - tp.y; tp = null;
    if (Math.hypot(dx, dy) < 18) tapTrick('style');
    else if (Math.abs(dy) > Math.abs(dx)) tapTrick(dy < 0 ? 'backflip' : 'frontflip');
    else tapTrick('spin');
  });
  trickBtn.addEventListener('pointercancel', () => { tp = null; trickBtn.classList.remove('down'); });

  const keys = new Set();
  addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code)) keys.add(e.code);
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) tapJump(); }
    if (['ArrowDown', 'KeyS'].includes(e.code)) { e.preventDefault(); input.brake = true; }
    if (['ArrowUp', 'KeyW', 'ShiftLeft', 'ShiftRight'].includes(e.code)) { e.preventDefault(); input.boost = true; }
    if (!e.repeat) {
      if (e.code === 'KeyQ') tapTrick('backflip');
      if (e.code === 'KeyE') tapTrick('frontflip');
      if (e.code === 'KeyR') tapTrick('spin');
      if (e.code === 'KeyF' || e.code === 'KeyK') tapTrick('style');
    }
    if (e.code === 'Enter' && mode === 'menu') startRace();
  });
  addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (['ArrowDown', 'KeyS'].includes(e.code)) input.brake = false;
    if (['ArrowUp', 'KeyW', 'ShiftLeft', 'ShiftRight'].includes(e.code)) input.boost = false;
  });
  root.querySelectorAll('.ta-pads button').forEach((b) => b.addEventListener('contextmenu', (e) => e.preventDefault()));

  // ---------- camera ----------
  function chaseCamera(dt, snap) {
    const r = player;
    const tall = camera.aspect < 0.85;
    const back = tall ? 7.4 : 7.8, height = tall ? 4.6 : 3.6;
    const ry = r.y * 0.75 + gh(r.s - back) * 0.25;
    world.track.point(r.s - back, r.x * 0.88, height + ry, v1);
    world.track.point(r.s + (tall ? 9 : 11), r.x * 0.9, (tall ? 0.6 : 1.3) + r.y * 0.7, v2);
    world.track.frame(r.s, F);
    if (snap) { eye.copy(v1); look.copy(v2); camUp.copy(F.n); }
    eye.lerp(v1, damp(12, dt)); look.lerp(v2, damp(14, dt)); camUp.lerp(F.n, damp(6, dt)).normalize();
  }
  function menuCamera() {
    const R = world.R;
    const vf = THREE.MathUtils.degToRad(camera.fov) / 2;
    const hf = Math.atan(Math.tan(vf) * camera.aspect);
    const d = (R * 1.18) / Math.sin(Math.min(vf, hf));
    const a = time * 0.06;
    menuEye.set(Math.sin(a) * d, d * 0.35, Math.cos(a) * d);
    const camRight = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
    const camUpv = new THREE.Vector3().crossVectors(camRight, menuEye.clone().negate().normalize()).normalize();
    menuLook.set(0, 0, 0).addScaledVector(camUpv, -R * (camera.aspect < 1 ? 0.42 : 0.25));
    return camUpv;
  }

  // ---------- main loop ----------
  function resize() {
    const w = root.clientWidth, h = root.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    points.material.uniforms.uScale.value = h * renderer.getPixelRatio() * 0.5;
  }
  addEventListener('resize', resize);
  resize();

  const baseHemi = 1.25, baseSun = 2.6;
  let last = performance.now(), slowSum = 0, slowN = 0;
  // keep it smooth: draw at lower resolution when the phone struggles, higher when it has room
  function adapt(raw) {
    if (raw > 0.1) return; // a hiccup (tab switch), not a slow phone
    slowSum += raw; slowN++;
    if (slowN < 90) return;
    const avg = slowSum / slowN; slowSum = 0; slowN = 0;
    let next = ratio;
    if (avg > 0.021 && ratio > 0.75) next = Math.max(0.75, ratio - 0.15);
    else if (avg < 0.0135 && ratio < maxRatio) next = Math.min(maxRatio, ratio + 0.1);
    if (next !== ratio) { ratio = next; renderer.setPixelRatio(ratio); resize(); }
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = (now - last) / 1000;
    const dt = Math.min(0.05, raw); last = now;
    if (document.hidden) return;
    if (!AUTO) adapt(raw);
    time += dt; wind.value = time;
    world.update(time);

    if (mode === 'menu') {
      const upv = menuCamera();
      camera.position.copy(menuEye); camera.up.copy(upv); camera.lookAt(menuLook);
      camera.fov = 45; camera.updateProjectionMatrix();
      scene.fog.near = 2000; scene.fog.far = 4000;
      skyU.uUp.value.copy(upv); skyU.uFwd.value.copy(menuLook).sub(menuEye).normalize();
      v1.copy(menuEye).normalize();
      skyU.uSunDir.value.copy(upv).multiplyScalar(0.6).addScaledVector(v1, 0.5).addScaledVector(new THREE.Vector3(Math.cos(time * 0.06), 0, -Math.sin(time * 0.06)), -0.6).normalize();
      sun.position.copy(skyU.uSunDir.value).multiplyScalar(300); sun.target.position.set(0, 0, 0);
      sun.castShadow = false; dark = 0; lamp.intensity = 0;
    } else {
      if (keys.size && player && !player.out) {
        const d = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
        player.xT += d * 11 * dt;
      }
      if (countdown > 0) {
        const before = Math.ceil(countdown - 0.6);
        countdown -= dt;
        const n = Math.ceil(countdown - 0.6);
        if (n !== before) say(n > 0 ? String(n) : 'Go!', n > 0 ? 700 : 600);
      }
      const steps = Math.ceil(dt / (1 / 90));
      const h = dt / steps;
      for (let k = 0; k < steps; k++) {
        for (const r of riders) { r.think -= h; if ((!r.isPlayer || AUTO) && r.think <= 0 && !r.out) { r.think = 0.12 + Math.random() * 0.08; think(r); } step(r, h); }
        for (let a = 0; a < riders.length; a++) for (let b = a + 1; b < riders.length; b++) {
          const A = riders[a], B = riders[b];
          if (A.out || B.out || A.crashT > 0 || B.crashT > 0) continue;
          const ds = sdist(A.s, B.s);
          if (Math.abs(ds) > 1.3 || Math.abs(A.y - B.y) > 0.9) continue;
          const dx = A.x - B.x;
          if (Math.abs(dx) < 0.8) {
            const push = (0.8 - Math.abs(dx)) * 0.5 * (dx >= 0 ? 1 : -1);
            A.x += push; B.x -= push; A.xT += push * 0.5; B.xT -= push * 0.5;
            if (ds < 0) A.v *= 0.995; else B.v *= 0.995;
          }
        }
      }
      for (const r of riders) pose(r, dt);
      intro = Math.min(1, intro + dt / 2.2);
      chaseCamera(dt, intro < 0.02 || snapCam); snapCam = false;
      const e = intro < 1 ? 1 - Math.pow(1 - intro, 3) : 1;
      if (intro < 1) {
        menuCamera();
        camera.position.copy(menuEye).lerp(eye, e);
        camera.up.set(0, 1, 0).lerp(camUp, e).normalize();
        camera.lookAt(v1.copy(menuLook).lerp(look, e));
      } else {
        camera.position.copy(eye);
        if (shake > 0) { camera.position.addScaledVector(v1.randomDirection(), shake * 0.3); shake = Math.max(0, shake - dt * 2.2); }
        camera.up.copy(camUp); camera.lookAt(look);
      }
      const fov = (camera.aspect < 0.85 ? 68 : 58) + (player.boosting ? 8 : 0) + Math.max(0, player.v - 22) * 0.35;
      camera.fov += (fov - camera.fov) * damp(4, dt); camera.updateProjectionMatrix();
      // inside the tunnel it gets dark and your headlamp comes on
      const tn = world.tunnel;
      let want = 0;
      if (tn) { const ds = sdist(player.s, tn.s0), len = tn.s1 - tn.s0; want = smoothstep(-2, 8, ds) * (1 - smoothstep(len - 8, len + 2, ds)); }
      dark += (want - dark) * damp(3, dt);
      scene.fog.near = (90 + (1 - e) * 2000) * (1 - dark * 0.85); scene.fog.far = (330 + (1 - e) * 3000) * (1 - dark * 0.8);
      world.track.frame(player.s, F);
      skyU.uUp.value.copy(camUp); skyU.uFwd.value.copy(F.t);
      const sd = skyU.uSunDir.value.copy(F.n).multiplyScalar(0.7).addScaledVector(F.t, 0.45).addScaledVector(F.b, 0.55).normalize();
      world.track.point(player.s + 6, player.x, 0, v2);
      sun.position.copy(v2).addScaledVector(sd, 110); sun.target.position.copy(v2);
      sun.castShadow = true;
      lamp.intensity = dark * 60;
      world.track.point(player.s, player.x, player.y + 1.3, lamp.position);
      world.track.point(player.s + 14, player.x + player.vx * 0.3, player.y, lamp.target.position);
      updateHud();
      if (endTimer > 0) { endTimer -= dt; if (endTimer <= 0 && mode === 'race') endRace(); }
    }
    hemi.intensity = baseHemi * (1 - dark * 0.88); sun.intensity = baseSun * (1 - dark * 0.95);
    skyU.uDark.value = dark; skyU.uTime.value = time; points.material.uniforms.uLight.value = 1 - dark * 0.7;
    sky.position.copy(camera.position);
    stepParticles(dt);
    if (msgTimer > 0) { msgTimer -= dt; if (msgTimer <= 0) hud.big.classList.remove('on'); }
    renderer.render(scene, camera);
  }

  setTimeout(() => {
    goMenu(0);
    $('ta-loading').hidden = true;
    requestAnimationFrame(frame);
  }, 30);

  function simulate(sec) { // testing: run the race forward without drawing
    const h = 1 / 90;
    for (let k = 0; k < sec * 90; k++) {
      time += h; world.update(time);
      if (countdown > 0) countdown -= h;
      for (const r of riders) { r.think -= h; if ((!r.isPlayer || AUTO) && r.think <= 0 && !r.out) { r.think = 0.15; think(r); } step(r, h); }
    }
  }
  root.__ta = { clouds, scene, warp: (s) => { for (const r of riders) { r.s += s - player.s; r.lastLap = Math.floor(r.s / L()); } snapCam = true; intro = 1; }, events, simulate, get riders() { return riders; }, get mode() { return mode; }, get world() { return world; }, get player() { return player; }, camera, tapJump, tapTrick, startRace, goMenu, setTime: (t) => { time = t; }, switchPlanet, save, input };
}
