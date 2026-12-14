// Tiny Planet: BMX on a tiny planet. The world rolls under you and the track keeps looping.
// Drag to steer. Buttons: Jump, Trick, Brake, Boost. Swipe up or down in the air to flip.
// Land tricks cleanly to build your multiplier; land mid-trick and you bail.
import * as THREE from 'three';
import { buildPlanet, orient, HALF, TUBE, PLANET } from './world.js';
import { makeRider } from './models.js';
import { loadTextures, wind } from './look.js';

const G = 14, HOP = 5, POP = 2.2, TOP = 13.5;
const TRICKS = {
  barspin: { t: 0.42, pts: 150, name: 'Barspin' },
  tailwhip: { t: 0.52, pts: 250, name: 'Tailwhip' },
  nohander: { t: 0.5, pts: 200, name: 'No-hander' },
  superman: { t: 0.66, pts: 350, name: 'Superman' },
  spin: { t: 0.58, pts: 300, name: '360' },
  backflip: { t: 0.82, pts: 500, name: 'Backflip' },
  frontflip: { t: 0.88, pts: 600, name: 'Frontflip' }
};
const STYLE = ['tailwhip', 'barspin', 'superman', 'nohander'];
const SAVE = 'tiny-planet-v1';
const AUTO = typeof location !== 'undefined' && new URLSearchParams(location.search).has('autopilot'); // testing: the computer rides

const load = () => { try { return JSON.parse(localStorage.getItem(SAVE)) || {}; } catch { return {}; } };
const store = (v) => { try { localStorage.setItem(SAVE, JSON.stringify(v)); } catch { /* private mode */ } };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (k, dt) => 1 - Math.exp(-k * dt);
const ease = (p) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export async function startTinyPlanet(root) {
  const $ = (id) => root.querySelector('#' + id);
  const canvas = $('tp-canvas');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch {
    $('tp-status').textContent = 'This game needs WebGL, which this browser has turned off.';
    return;
  }
  const low = navigator.connection?.saveData === true || (navigator.hardwareConcurrency || 8) <= 2;
  const quality = { low };
  const maxRatio = Math.min(devicePixelRatio || 1, 2);
  let ratio = Math.min(maxRatio, 1.5);
  renderer.setPixelRatio(ratio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const bar = $('tp-bar'), status = $('tp-status');
  const progress = (k) => { bar.style.transform = `scaleX(${k.toFixed(3)})`; };
  const tex = await loadTextures(root.dataset.base, renderer, (k) => progress(0.08 + k * 0.62));
  status.textContent = 'Building the planet';
  progress(0.74);
  await new Promise((done) => requestAnimationFrame(() => setTimeout(done, 40))); // let the loading screen paint first
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.2, 3000);
  const c = PLANET.colors;
  scene.fog = new THREE.Fog(c.fog, 160, 420);

  // sky with soft clouds; its "up" follows the camera so the planet can roll freely
  const skyU = { uUp: { value: new THREE.Vector3(0, 1, 0) }, uFwd: { value: new THREE.Vector3(0, 0, 1) }, uTop: { value: new THREE.Color(c.skyTop) }, uHor: { value: new THREE.Color(c.skyHorizon) }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: new THREE.Color(c.sun) }, uDark: { value: 0 }, uTime: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 32, 16), new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 uUp, uTop, uHor, uSunDir, uSun, uFwd; uniform float uDark, uTime; varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
      void main(){ vec3 d = normalize(vDir); float h = dot(d, uUp);
        vec3 c = mix(uHor, uTop, smoothstep(-0.25, 0.6, h));
        float s = max(dot(d, uSunDir), 0.0);
        c += uSun * (pow(s, 900.0) * 3.0 + pow(s, 10.0) * 0.3);
        vec3 side = normalize(cross(uUp, uFwd)), fwd = cross(side, uUp);
        vec2 q = vec2(dot(d, side), dot(d, fwd)) / (abs(h) + 0.35) * 1.5 + vec2(uTime * 0.01, 0.0);
        float n = fbm(q + fbm(q * 0.5) * 0.6);
        float cover = smoothstep(0.46, 0.78, n);
        vec3 cloud = mix(vec3(0.74, 0.77, 0.82), vec3(1.0), smoothstep(0.5, 0.86, n)) + uSun * pow(s, 6.0) * 0.25;
        c = mix(c, cloud, cover * 0.9);
        c *= 1.0 - uDark * 0.9;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  sky.renderOrder = -1; sky.frustumCulled = false;
  scene.add(sky);

  const hemi = new THREE.HemisphereLight(c.hemiSky, c.hemiGround, 1.2);
  const sun = new THREE.DirectionalLight(c.sun, 2.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 1, far: 160 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3;
  scene.add(hemi, sun, sun.target);
  const lamp = new THREE.SpotLight('#fff1d8', 0, 45, 0.62, 0.6, 1.3);
  const glow = new THREE.PointLight('#ffd9a8', 0, 16, 1.4); // the lamp's spill on the cave walls around you
  scene.add(lamp, lamp.target, glow);

  // dust
  const MAXP = 500;
  const pPos = new Float32Array(MAXP * 3), pVel = new Float32Array(MAXP * 3), pLife = new Float32Array(MAXP), pSize = new Float32Array(MAXP);
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('life', new THREE.BufferAttribute(pLife, 1));
  pGeo.setAttribute('size', new THREE.BufferAttribute(pSize, 1));
  const points = new THREE.Points(pGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uScale: { value: 400 }, uColor: { value: new THREE.Color(c.dust) }, uLight: { value: 1 } },
    vertexShader: `attribute float life, size; varying float vL; uniform float uScale;
      void main(){ vL = life; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * (2.4 - life * 1.4) * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vL; uniform vec3 uColor; uniform float uLight; void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); if (d > 0.5) discard; gl_FragColor = vec4(uColor * uLight, (0.5 - d) * vL * vL * 0.9); }`
  }));
  points.frustumCulled = false; scene.add(points);
  let pNext = 0;
  const tmp = new THREE.Vector3();
  function emit(p, up, n, speed, size) {
    for (let i = 0; i < n; i++) {
      const k = pNext; pNext = (pNext + 1) % MAXP;
      pPos[k * 3] = p.x; pPos[k * 3 + 1] = p.y; pPos[k * 3 + 2] = p.z;
      tmp.randomDirection().multiplyScalar(speed * (0.3 + Math.random() * 0.7)).addScaledVector(up, speed * 0.5);
      pVel[k * 3] = tmp.x; pVel[k * 3 + 1] = tmp.y; pVel[k * 3 + 2] = tmp.z;
      pLife[k] = 1; pSize[k] = size * (0.6 + Math.random() * 0.8);
    }
  }
  function stepParticles(dt) {
    for (let k = 0; k < MAXP; k++) {
      if (pLife[k] <= 0) continue;
      pLife[k] -= dt * 0.8;
      for (let a = 0; a < 3; a++) { pPos[k * 3 + a] += pVel[k * 3 + a] * dt; pVel[k * 3 + a] *= 0.95; }
    }
    for (const a of ['position', 'life', 'size']) pGeo.attributes[a].needsUpdate = true;
  }

  // ---------- the world and the rider ----------
  const world = buildPlanet(quality, tex);
  scene.add(world.group);
  // big soft clouds all round, far away
  const cloudMat = new THREE.SpriteMaterial({ map: tex.cloud, depthWrite: false, fog: false, transparent: true });
  for (let i = 0; i < 34; i++) {
    const sp = new THREE.Sprite(cloudMat);
    sp.position.copy(new THREE.Vector3().randomDirection()).multiplyScalar(420 + Math.random() * 160);
    const k = 130 + Math.random() * 140; sp.scale.set(k, k * 0.62, 1);
    scene.add(sp);
  }
  progress(1);
  const gh = (s, x) => world.course.height(s, x);
  const gslope = (s, x) => world.course.slope(s, x);
  const L = world.L;
  const sdist = (a, b) => { let d = ((a - b) % L + L) % L; if (d > L / 2) d -= L; return d; };

  const model = makeRider('#c8302a', '#f2f2ee', 3, 7, '#e3b21c', '#3b5a85');
  const SIZE = 2.5; // the rider is drawn bigger than life so you can see the tricks from up here
  model.lean.scale.setScalar(SIZE);
  world.group.add(model.group);
  const rider = { s: 2, x: 0, xT: 0, vx: 0, y: 0, vy: 0, v: 0, air: false, airT: 0, trick: null, combo: [], crashT: 0, inv: 0, meter: 0, boosting: false, jumpBuf: 0, crank: 0, wheel: 0, lean: 0, tumble: 0, styleIdx: 0, dustT: 0 };
  const save = load();
  let score = 0, streak = 1, best = save.best || 0, laps = 0;
  const input = { brake: false, boost: false };
  let mode = 'menu', time = 0, dark = 0, shake = 0, msgTimer = 0, playT = 0;

  // ---------- HUD ----------
  const hud = { score: $('tp-score'), mult: $('tp-mult'), best: $('tp-best'), big: $('tp-big'), hint: $('tp-hint') };
  function say(text, ms) { hud.big.textContent = text; hud.big.classList.toggle('long', text.length > 13); hud.big.classList.remove('on'); void hud.big.offsetWidth; hud.big.classList.add('on'); msgTimer = ms / 1000; }
  let lastHud = '';
  function updateHud() {
    root.style.setProperty('--meter', (rider.meter / 100).toFixed(3));
    const key = score + '|' + streak + '|' + best;
    if (key === lastHud) return;
    lastHud = key;
    hud.score.textContent = score.toLocaleString();
    hud.mult.textContent = streak > 1 ? '×' + streak : '';
    hud.best.textContent = best ? 'Best ' + best.toLocaleString() : '';
  }

  // ---------- riding ----------
  const crashes = [];
  function crash(why = 'Bailed!') {
    if (rider.crashT > 0 || rider.inv > 0) return;
    crashes.push([why, Math.round(rider.s % L)]);
    rider.crashT = 1.3; rider.v *= 0.3; rider.air = false; rider.y = gh(rider.s, rider.x); rider.vy = 0; rider.trick = null; rider.combo = [];
    streak = 1;
    world.track.point(rider.s, rider.x, rider.y + 0.3, v1); v2.copy(v1).normalize(); emit(v1, v2, 20, 3.5, 0.8);
    shake = 0.6; say(why, 1000);
  }
  function startTrick(id) { if (rider.air && rider.crashT <= 0 && !rider.trick) rider.trick = { id, t: 0 }; }
  function tapTrick(kind) {
    if (mode !== 'play' || !rider.air) return;
    if (kind === 'style') { if (!rider.trick) { startTrick(STYLE[rider.styleIdx % STYLE.length]); rider.styleIdx++; } }
    else startTrick(kind);
  }
  function tapJump() {
    if (mode !== 'play' || rider.crashT > 0) return;
    if (rider.air) { tapTrick('style'); return; }
    rider.jumpBuf = 0.15;
  }
  function land(g) {
    const r = rider, sl = gslope(r.s, r.x), impact = r.v * sl - r.vy;
    r.air = false; r.y = g; r.vy = 0;
    world.track.point(r.s, r.x, g + 0.1, v1); v2.copy(v1).normalize();
    if (r.trick) {
      if (r.trick.t / TRICKS[r.trick.id].t < 0.86) { r.trick = null; crash('Bailed!'); return; }
      r.combo.push(r.trick.id); r.trick = null;
    }
    if (impact > 16) { crash('Too hard!'); return; }
    emit(v1, v2, impact > 7 ? 14 : 7, 2.6, 0.7);
    let msg = '';
    if (impact > 9.5) { r.v *= 0.78; msg = 'Heavy landing'; shake = Math.max(shake, 0.3); }
    else if (sl < -0.06 && r.airT > 0.35) { r.v += 1; msg = 'Smooth'; }
    if (r.combo.length) {
      let pts = 0;
      r.combo.forEach((id, k) => { pts += TRICKS[id].pts * (1 + k * 0.5); });
      pts = Math.round(pts * streak / 10) * 10;
      score += pts; r.meter = Math.min(100, r.meter + pts / 10);
      say(r.combo.map((id) => TRICKS[id].name).join(' + ') + `  +${pts}`, 1300);
      streak = Math.min(5, streak + 1);
      if (score > best) { best = score; save.best = best; store(save); }
    } else if (msg) say(msg, 700);
    shake = Math.max(shake, 0.1);
    r.combo = [];
  }
  function step(dt) {
    const r = rider, W = HALF;
    r.inv = Math.max(0, r.inv - dt);
    r.jumpBuf = Math.max(0, r.jumpBuf - dt);
    if (r.crashT > 0) {
      r.crashT -= dt;
      r.v = Math.max(0, r.v - 14 * dt);
      r.s += r.v * dt; r.y = gh(r.s, r.x);
      if (r.crashT <= 0) { r.inv = 1.2; r.v = 5; r.tumble = 0; }
      return;
    }
    if (AUTO) autopilot(r);
    r.boosting = input.boost && r.meter > 0 && mode === 'play';
    if (r.boosting) r.meter = Math.max(0, r.meter - 28 * dt);
    const target = mode === 'play' ? TOP + (r.boosting ? 5 : 0) : 7;
    if (input.brake) r.v = Math.max(0, r.v - 11 * dt);
    else if (!r.air) r.v += (target - r.v) * damp(r.v < target ? 0.8 : 1.4, dt);
    if (!r.air) r.v = Math.max(0, r.v - G * gslope(r.s, r.x) * 0.25 * dt);
    // steering
    const tw = tubeWeight(r.s), lim = W - 0.4 + (TUBE * 1.35 - (W - 0.4)) * tw;
    if (tw > 0 && !r.air) r.xT -= Math.sin(r.x / TUBE) * 5 * dt * tw; // the cave wall pulls you back down
    r.xT = clamp(r.xT, -lim, lim);
    const before = r.x;
    r.x += clamp((r.xT - r.x) * damp(r.air ? 6 : 10, dt), -9 * dt, 9 * dt);
    r.x = clamp(r.x, -lim, lim);
    r.vx = (r.x - before) / dt;
    if (!r.air) {
      const vyG = r.v * gslope(r.s, r.x);
      if (r.jumpBuf > 0) { r.jumpBuf = 0; r.air = true; r.vy = vyG + (gslope(r.s, r.x) > 0.2 ? POP : HOP); r.airT = 0; r.combo = []; r.s += r.v * dt; r.y += r.vy * dt; }
      else {
        const yb = r.y + vyG * dt - 0.5 * G * dt * dt;
        r.s += r.v * dt;
        const g1 = gh(r.s, r.x);
        if (yb > g1 + 0.02) { r.air = true; r.vy = vyG - G * dt; r.y = yb; r.airT = 0; r.combo = []; }
        else {
          r.y = g1;
          if (gslope(r.s, r.x) > 1.0 && r.v > 3) { crash('Cased it!'); return; }
        }
      }
    } else {
      r.vy -= G * dt; r.y += r.vy * dt; r.s += r.v * dt; r.airT += dt;
      if (r.trick) {
        r.trick.t += dt;
        if (r.trick.t >= TRICKS[r.trick.id].t) { r.combo.push(r.trick.id); say(TRICKS[r.trick.id].name, 600); r.trick = null; }
      }
      const g = gh(r.s, r.x);
      if (r.y <= g) land(g);
    }
    const lap = Math.floor(r.s / L);
    if (lap > laps) { laps = lap; }
  }
  // testing only: ride the lines and throw tricks that fit
  function autopilot(r) {
    let want = 0;
    if (tubeWeight(r.s) > 0.5) want = Math.sin(time * 1.3) * TUBE * 1.1; // carve up the cave walls
    r.xT = want;
    if (!r.air) { for (const ft of world.course.features) if (ft.lip) { const ds = sdist(ft.lip, r.s); if (ds > 0 && ds < 0.4) r.jumpBuf = 0.1; } }
    else if (!r.trick && r.vy > 3 && r.airT < 0.1) {
      const airTime = 2 * r.vy / G;
      const fits = Object.keys(TRICKS).filter((id) => TRICKS[id].t < airTime * 0.85);
      if (fits.length) startTrick(fits[Math.floor(Math.random() * fits.length)]);
    }
  }

  // ---------- the cave is a round tube: sideways becomes up the wall ----------
  function tubeWeight(s) {
    const tn = world.tunnel, ds = sdist(s, tn.s0), len = tn.s1 - tn.s0;
    if (ds < 0 || ds > len) return 0;
    return smoothstep(0, 4, Math.min(ds, len - ds));
  }
  const _c = new THREE.Vector3(), _p = new THREE.Vector3(), _d = new THREE.Vector3(), FF = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3(), b: new THREE.Vector3() };
  // where the rider is (out) and which way is up for them (up); `back` shifts along the track
  function riderPlace(r, out, up, back = 0) {
    const s = r.s + back;
    world.track.point(s, r.x, r.y + 0.05, out);
    up.copy(out).normalize();
    const tw = tubeWeight(s);
    if (tw > 0) {
      world.track.frame(s, FF);
      const ph = r.x / TUBE;
      world.track.point(s, 0, TUBE, _c);
      _d.copy(FF.n).multiplyScalar(-Math.cos(ph)).addScaledVector(FF.b, Math.sin(ph)); // from the tube's middle to the wall
      _p.copy(_c).addScaledVector(_d, TUBE - r.y - 0.05);
      out.lerp(_p, tw);
      up.lerp(_d.negate(), tw).normalize();
    }
    return out;
  }

  // ---------- drawing the rider ----------
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), fw = new THREE.Vector3();
  const F = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3(), b: new THREE.Vector3() };
  const _x = new THREE.Vector3(), _u = new THREE.Vector3(), _z = new THREE.Vector3();
  function orientTilted(obj, pos, up, fwd) {
    _z.copy(fwd).normalize(); _x.crossVectors(up, _z).normalize(); _u.crossVectors(_z, _x).normalize();
    obj.matrix.makeBasis(_x, _u, _z).setPosition(pos); obj.matrixAutoUpdate = false; obj.matrixWorldNeedsUpdate = true;
  }
  function pose(dt) {
    const r = rider, m = model;
    world.track.frame(r.s, F);
    riderPlace(r, v1, v2);
    fw.copy(F.t).addScaledVector(F.b, clamp(r.vx / Math.max(4, r.v), -0.5, 0.5));
    const pitch = r.air ? clamp(Math.atan2(r.vy, Math.max(3, r.v)) * 0.8, -0.6, 0.6) : Math.atan(gslope(r.s));
    fw.addScaledVector(v2, Math.tan(pitch)).normalize();
    orientTilted(m.group, v1, v2, fw);
    r.lean += (clamp(-r.vx * 0.06, -0.55, 0.55) - r.lean) * damp(8, dt);
    m.lean.rotation.z = r.lean;
    if (r.crashT > 0) { r.tumble = Math.min(1, r.tumble + dt * 4); m.lean.rotation.z = 1.35 * r.tumble; }
    m.air.rotation.set(0, 0, 0); m.whip.rotation.y = 0; m.bars.rotation.y = 0; m.body.rotation.x = 0; m.body.position.y = 0.96;
    for (const a of m.arms) a.sh.rotation.set(0, 0, 0);
    r.crank += r.v * dt * (r.air ? 0.2 : 1.6);
    for (const leg of m.legs) {
      const cr = r.crank + (leg.side > 0 ? Math.PI : 0);
      leg.hip.rotation.x = -0.35 + Math.sin(cr) * 0.42;
      leg.knee.rotation.x = 0.55 + Math.sin(cr + 1.6) * 0.38;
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
    r.wheel += (r.v * dt) / 0.35;
    m.back.rotation.x = m.frontWheel.rotation.x = r.wheel;
    if (!r.air && r.crashT <= 0 && r.v > 6) {
      r.dustT -= dt;
      if (r.dustT <= 0) { r.dustT = r.boosting ? 0.02 : 0.04; riderPlace(r, v1, v2, -1.2); emit(v1, v2, 1, 1.1, 0.75); }
    }
  }

  // ---------- camera: above and behind, the rider in the middle and the little planet rolling under them;
  // down behind the bike in the cave ----------
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), camUp = new THREE.Vector3(0, 1, 0);
  const rp = new THREE.Vector3(), ru = new THREE.Vector3();
  let camInit = false, zoom = 0, closeUp = 0;
  function cameraFrame(dt) {
    const r = rider, R = world.R;
    world.track.frame(r.s, F);
    const tall = camera.aspect < 0.85;
    zoom += (closeUp - zoom) * damp(2.2, dt);
    const k = smoothstep(0, 1, zoom);
    riderPlace(r, rp, ru);
    // planet view
    const up = tall ? R * 1.12 : R * 0.85, back = tall ? R * 0.7 : R * 0.66, side = R * 0.18;
    const far = rp.clone().addScaledVector(F.n, up).addScaledVector(F.t, -back).addScaledVector(F.b, side);
    const farLook = rp.clone().addScaledVector(F.n, -1.5).addScaledVector(F.t, 2);
    const farUp = F.n.clone().multiplyScalar(0.94).addScaledVector(F.b, 0.34).normalize(); // a slight tilt, like the reference
    // close view: behind the bike, pulled toward the middle of the cave
    world.track.point(r.s - 7, 0, TUBE * 0.9, _c);
    const near = _c.clone().lerp(rp.clone().addScaledVector(F.t, -7).addScaledVector(ru, 3.2), 0.55);
    const nearLook = rp.clone().addScaledVector(F.t, 4).addScaledVector(ru, 1.4);
    const nearUp = F.n.clone().lerp(ru, 0.5).normalize();
    const e = far.lerp(near, k), l = farLook.lerp(nearLook, k), u = farUp.lerp(nearUp, k).normalize();
    if (!camInit) { eye.copy(e); look.copy(l); camUp.copy(u); camInit = true; }
    eye.lerp(e, damp(3.2, dt)); look.lerp(l, damp(5, dt)); camUp.lerp(u, damp(3, dt)).normalize();
    camera.position.copy(eye);
    if (shake > 0) { camera.position.addScaledVector(v1.randomDirection(), shake * 0.2); shake = Math.max(0, shake - dt * 2.2); }
    camera.up.copy(camUp); camera.lookAt(look);
    const fov = (tall ? 62 : 50) + (rider.boosting ? 3 : 0) + k * 6;
    camera.fov += (fov - camera.fov) * damp(4, dt); camera.updateProjectionMatrix();
  }

  // ---------- screens ----------
  const menu = $('tp-menu'), hudEl = $('tp-hud'), pads = $('tp-pads');
  function start() {
    mode = 'play'; score = 0; streak = 1; playT = 0;
    menu.hidden = true; hudEl.hidden = false; pads.hidden = false;
    hud.hint.classList.add('on'); setTimeout(() => hud.hint.classList.remove('on'), 6500);
    lastHud = '';
  }
  $('tp-ride').addEventListener('click', start);

  // ---------- input ----------
  const pointers = new Map();
  canvas.addEventListener('pointerdown', (e) => { pointers.set(e.pointerId, { x: e.clientX, x0: e.clientX, y0: e.clientY, t: performance.now(), flicked: false }); canvas.setPointerCapture?.(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x; p.x = e.clientX;
    if (mode === 'play') rider.xT += dx * ((HALF * 2) / Math.max(300, innerWidth * 0.6));
    const dy = e.clientY - p.y0;
    if (!p.flicked && performance.now() - p.t < 320 && Math.abs(dy) > 42 && Math.abs(dy) > Math.abs(e.clientX - p.x0) * 1.4) { p.flicked = true; tapTrick(dy < 0 ? 'backflip' : 'frontflip'); }
  });
  const release = (e) => pointers.delete(e.pointerId);
  canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
  const hold = (id, key) => {
    const el = $(id);
    const on = (e) => { e.preventDefault(); input[key] = true; el.classList.add('down'); };
    const off = () => { input[key] = false; el.classList.remove('down'); };
    el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off);
  };
  hold('tp-brake', 'brake'); hold('tp-boost', 'boost');
  const jumpBtn = $('tp-jump');
  jumpBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); jumpBtn.classList.add('down'); tapJump(); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) jumpBtn.addEventListener(ev, () => jumpBtn.classList.remove('down'));
  const trickBtn = $('tp-trick');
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
  root.querySelectorAll('.tp-pads button').forEach((b) => b.addEventListener('contextmenu', (e) => e.preventDefault()));
  const keys = new Set();
  addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code)) keys.add(e.code);
    if (e.code === 'Space') { e.preventDefault(); if (mode === 'menu') start(); else if (!e.repeat) tapJump(); }
    if (['ArrowDown', 'KeyS'].includes(e.code)) { e.preventDefault(); input.brake = true; }
    if (['ArrowUp', 'KeyW', 'ShiftLeft', 'ShiftRight'].includes(e.code)) { e.preventDefault(); input.boost = true; }
    if (!e.repeat) {
      if (e.code === 'KeyQ') tapTrick('backflip');
      if (e.code === 'KeyE') tapTrick('frontflip');
      if (e.code === 'KeyR') tapTrick('spin');
      if (e.code === 'KeyF' || e.code === 'KeyK') tapTrick('style');
    }
    if (e.code === 'Enter' && mode === 'menu') start();
  });
  addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (['ArrowDown', 'KeyS'].includes(e.code)) input.brake = false;
    if (['ArrowUp', 'KeyW', 'ShiftLeft', 'ShiftRight'].includes(e.code)) input.boost = false;
  });

  // ---------- loop ----------
  function resize() {
    const w = root.clientWidth, h = root.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    points.material.uniforms.uScale.value = h * renderer.getPixelRatio() * 0.5;
  }
  addEventListener('resize', resize);
  resize();
  let last = performance.now(), slowSum = 0, slowN = 0;
  function adapt(raw) { // lower the resolution if the phone struggles, raise it when there is room
    if (raw > 0.1) return;
    slowSum += raw; slowN++;
    if (slowN < 90) return;
    const avg = slowSum / slowN; slowSum = 0; slowN = 0;
    let next = ratio;
    if (avg > 0.021 && ratio > 0.75) next = Math.max(0.75, ratio - 0.15);
    else if (avg < 0.0135 && ratio < maxRatio) next = Math.min(maxRatio, ratio + 0.1);
    if (next !== ratio) { ratio = next; renderer.setPixelRatio(ratio); resize(); }
  }
  function simulate(dt) {
    const steps = Math.ceil(dt / (1 / 120)), h = dt / steps;
    for (let k = 0; k < steps; k++) step(h);
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now;
    if (document.hidden) return;
    if (!AUTO) adapt(raw);
    time += dt; wind.value = time; skyU.uTime.value = time;
    world.update(time);
    if (keys.size && mode === 'play') rider.xT += ((keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0)) * 7 * dt;
    if (mode === 'menu') { rider.xT = Math.sin(time * 0.4) * 1.5; }
    simulate(dt);
    pose(dt);
    // the cave: dark, with your headlamp on
    const tn = world.tunnel, ds = sdist(rider.s, tn.s0), len = tn.s1 - tn.s0;
    const want = smoothstep(-2, 4, ds) * (1 - smoothstep(len - 4, len + 3, ds));
    dark += (want - dark) * damp(3, dt);
    closeUp = smoothstep(-16, -4, ds) * (1 - smoothstep(len + 2, len + 10, ds)); // the camera comes down behind you before the cave
    cameraFrame(dt);
    world.track.frame(rider.s, F);
    skyU.uUp.value.copy(camUp); skyU.uFwd.value.copy(F.t);
    const sd = skyU.uSunDir.value.copy(F.n).multiplyScalar(0.75).addScaledVector(F.t, -0.3).addScaledVector(F.b, 0.55).normalize(); // the sun is behind the camera, so what you see is lit
    const centre = F.n.clone().multiplyScalar(world.R * 0.6);
    sun.position.copy(centre).addScaledVector(sd, 90); sun.target.position.copy(centre);
    hemi.intensity = 1.2 * (1 - dark * 0.9); sun.intensity = 2.7 * (1 - dark * 0.96);
    skyU.uDark.value = dark; points.material.uniforms.uLight.value = 1 - dark * 0.7;
    lamp.intensity = dark * 140; glow.intensity = dark * 6;
    glow.position.copy(lamp.position).addScaledVector(F.t, 2);
    riderPlace(rider, lamp.position, ru); lamp.position.addScaledVector(ru, 2.4);
    world.track.frame(rider.s, F); lamp.target.position.copy(lamp.position).addScaledVector(F.t, 10).addScaledVector(ru, -2.6);
    scene.fog.near = 160 * (1 - dark * 0.92); scene.fog.far = 420 * (1 - dark * 0.88);
    sky.position.copy(camera.position);
    stepParticles(dt);
    if (mode === 'play') updateHud();
    if (msgTimer > 0) { msgTimer -= dt; if (msgTimer <= 0) hud.big.classList.remove('on'); }
    renderer.render(scene, camera);
  }
  const loader = $('tp-loading');
  loader.classList.add('done');
  setTimeout(() => { loader.hidden = true; }, 600);
  menu.hidden = false;
  requestAnimationFrame(frame);

  root.__tp = { crashes, get score() { return score; }, rider, world, camera, start, simulate: (sec) => { for (let i = 0; i < sec * 60; i++) { time += 1 / 60; world.update(time); simulate(1 / 60); } }, warp: (s) => { rider.s = s; camInit = false; const ds = sdist(s, world.tunnel.s0); zoom = smoothstep(-16, -4, ds) * (1 - smoothstep(world.tunnel.s1 - world.tunnel.s0 + 2, world.tunnel.s1 - world.tunnel.s0 + 10, ds)); dark = zoom > 0.9 && ds > 2 ? 1 : 0; }, tapJump, tapTrick, input };
}
