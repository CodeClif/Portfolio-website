// Tiny Accra: a BMX knockout race around tiny planets of Ghanaian cities.
// Drag to steer, tap to jump, tap again in the air to spin. Land a spin for a boost.
import * as THREE from 'three';
import { PLANETS } from './planets.js';
import { buildPlanet, orient, HALF } from './world.js';
import { makeRider } from './models.js';

const LAPS = 3;
const QUOTA = [8, 5]; // riders who go through after lap 1 and lap 2
const G = 24, JUMP = 8, RAMP = 10.5, RAMP_JUMP = 4, SPIN = 0.48;
const NAMES = ['Kofi', 'Ama', 'Yaw', 'Esi', 'Kwame', 'Akosua', 'Kojo', 'Efua', 'Abena', 'Kwesi', 'Adjoa'];
const JERSEYS = ['#2a6cc4', '#16a085', '#f2c230', '#8e44ad', '#f4f1ea', '#1d1d1f', '#2e8b57', '#3aa7d8', '#7f8c8d', '#c25c88', '#5b6abf'];
const HELMETS = ['#f4f1ea', '#1d1d1f', '#2a6cc4', '#16a085', '#8e44ad', '#7f8c8d'];
const SAVE = 'tiny-accra-v1';
const AUTO = typeof location !== 'undefined' && new URLSearchParams(location.search).has('autopilot'); // for testing: the computer rides for you

const load = () => { try { return JSON.parse(localStorage.getItem(SAVE)) || {}; } catch { return {}; } };
const store = (v) => { try { localStorage.setItem(SAVE, JSON.stringify(v)); } catch { /* private mode */ } };
const ord = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (k, dt) => 1 - Math.exp(-k * dt);

export function startTinyAccra(root) {
  const $ = (id) => root.querySelector('#' + id);
  const canvas = $('ta-canvas');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch {
    $('ta-loading').textContent = 'This game needs WebGL, which this browser has turned off.';
    return;
  }
  const low = (navigator.hardwareConcurrency || 8) <= 4 || navigator.connection?.saveData === true;
  const quality = { low };
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, low ? 1.3 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 2400);
  scene.fog = new THREE.Fog('#cfe6ef', 80, 260);

  // sky that always has its horizon around the rider, wherever on the planet they are
  const skyU = { uUp: { value: new THREE.Vector3(0, 1, 0) }, uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: new THREE.Color() } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 16), new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 uUp, uTop, uHor, uSunDir, uSun; varying vec3 vDir;
      void main(){ vec3 d = normalize(vDir); float h = dot(d, uUp);
        vec3 c = mix(uHor, uTop, smoothstep(-0.02, 0.55, h));
        c = mix(c, uHor * 0.92, smoothstep(0.0, -0.3, h));
        float s = max(dot(d, uSunDir), 0.0);
        c += uSun * (pow(s, 900.0) * 3.0 + pow(s, 12.0) * 0.28);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  sky.renderOrder = -1; sky.frustumCulled = false;
  scene.add(sky);

  const hemi = new THREE.HemisphereLight('#cfe8ff', '#8a6a40', 1.15);
  const sun = new THREE.DirectionalLight('#fff1d6', 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 220 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
  scene.add(hemi, sun, sun.target);

  // ---------- particles: dust, splashes ----------
  const MAXP = 500;
  const pPos = new Float32Array(MAXP * 3), pVel = new Float32Array(MAXP * 3), pLife = new Float32Array(MAXP), pSize = new Float32Array(MAXP), pCol = new Float32Array(MAXP * 3);
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('life', new THREE.BufferAttribute(pLife, 1));
  pGeo.setAttribute('size', new THREE.BufferAttribute(pSize, 1));
  pGeo.setAttribute('tint', new THREE.BufferAttribute(pCol, 3));
  const points = new THREE.Points(pGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uScale: { value: 400 } },
    vertexShader: `attribute float life, size; attribute vec3 tint; varying float vL; varying vec3 vT; uniform float uScale;
      void main(){ vL = life; vT = tint; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * (1.6 - life * 0.6) * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vL; varying vec3 vT; void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); if (d > 0.5) discard; gl_FragColor = vec4(vT, (0.5 - d) * 1.4 * vL * 0.8); }`
  }));
  points.frustumCulled = false;
  scene.add(points);
  let pNext = 0;
  const dustColor = new THREE.Color();
  function emit(p, up, n, speed, size, color = dustColor, spread = 1) {
    for (let i = 0; i < n; i++) {
      const k = pNext; pNext = (pNext + 1) % MAXP;
      pPos[k * 3] = p.x + (Math.random() - 0.5) * 0.4 * spread; pPos[k * 3 + 1] = p.y + (Math.random() - 0.5) * 0.4 * spread; pPos[k * 3 + 2] = p.z + (Math.random() - 0.5) * 0.4 * spread;
      const r = new THREE.Vector3().randomDirection().multiplyScalar(speed * (0.3 + Math.random() * 0.7)).addScaledVector(up, speed * 0.6);
      pVel[k * 3] = r.x; pVel[k * 3 + 1] = r.y; pVel[k * 3 + 2] = r.z;
      pLife[k] = 1; pSize[k] = size * (0.6 + Math.random() * 0.8);
      pCol[k * 3] = color.r; pCol[k * 3 + 1] = color.g; pCol[k * 3 + 2] = color.b;
    }
  }
  function stepParticles(dt) {
    for (let k = 0; k < MAXP; k++) {
      if (pLife[k] <= 0) continue;
      pLife[k] -= dt * 1.4;
      pPos[k * 3] += pVel[k * 3] * dt; pPos[k * 3 + 1] += pVel[k * 3 + 1] * dt; pPos[k * 3 + 2] += pVel[k * 3 + 2] * dt;
      pVel[k * 3] *= 0.96; pVel[k * 3 + 1] *= 0.96; pVel[k * 3 + 2] *= 0.96;
    }
    pGeo.attributes.position.needsUpdate = true; pGeo.attributes.life.needsUpdate = true;
    pGeo.attributes.size.needsUpdate = true; pGeo.attributes.tint.needsUpdate = true;
  }

  // ---------- state ----------
  const save = load();
  save.unlocked = Math.max(1, save.unlocked || 1);
  save.best = save.best || {};
  const worlds = {};
  let world = null, planetIndex = 0, mode = 'menu', time = 0, raceTime = 0, countdown = 0, intro = 0;
  let riders = [], player = null, crossed = [0, 0], finishedCount = 0, endTimer = 0, shake = 0, msgTimer = 0;
  const F = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3(), b: new THREE.Vector3() };
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), eye = new THREE.Vector3(), look = new THREE.Vector3(), camUp = new THREE.Vector3(0, 1, 0);
  const menuEye = new THREE.Vector3(), menuLook = new THREE.Vector3();

  function getWorld(i) {
    if (!worlds[i]) worlds[i] = buildPlanet(PLANETS[i], quality);
    return worlds[i];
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
    dustColor.set(c.shoulder).lerp(new THREE.Color('#e8d8c0'), 0.35);
  }

  // ---------- riders ----------
  function makeRiders() {
    for (const r of riders) world.group.remove(r.model.group);
    riders = [];
    const level = planetIndex * 0.55;
    for (let i = 0; i < 12; i++) {
      const isPlayer = i === 7;
      const model = makeRider(isPlayer ? '#e8412f' : JERSEYS[i % JERSEYS.length], isPlayer ? '#fcd116' : HELMETS[i % HELMETS.length], i);
      world.group.add(model.group);
      const row = Math.floor(i / 4), col = i % 4;
      const skill = isPlayer ? 1 : 0.55 + ((i * 37) % 11) / 11 * 0.45;
      riders.push({
        i, isPlayer, model, name: isPlayer ? 'You' : NAMES[i % NAMES.length],
        s: -3 - row * 3.4 - (col % 2) * 0.8, x: (col - 1.5) * 2.7, xT: (col - 1.5) * 2.7, vx: 0, y: 0, vy: 0, v: 0,
        air: false, spinT: -1, spins: 0, crashT: 0, inv: 0, boost: 0, out: false, outT: 0, place: 0,
        vTop: isPlayer ? 25 : 22.6 + skill * 2 + level, skill, lane: (col - 1.5) * 2.7, think: Math.random() * 0.2,
        jumpBuf: 0, crank: Math.random() * 6, wheel: 0, lean: 0, tumble: 0, miss: new Set(), lastLap: 0, dustT: 0
      });
    }
    player = riders[7];
    // a small white arrow floats over your head so you can find yourself in the pack
    const mark = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 3), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    mark.rotation.x = Math.PI; mark.position.set(0, 2.25, 0.1); player.model.lean.add(mark); player.mark = mark;
    crossed = [0, 0]; finishedCount = 0; endTimer = 0;
  }

  const L = () => world.L;
  const sdist = (a, b) => { const l = L(); let d = ((a - b) % l + l) % l; if (d > l / 2) d -= l; return d; }; // a - b along the loop

  function crash(r) {
    if (r.crashT > 0 || r.inv > 0) return;
    r.crashT = 1.15; r.v *= 0.3; r.air = false; r.y = 0; r.vy = 0; r.spinT = -1; r.spins = 0; r.boost = 0;
    world.track.point(r.s, r.x, 0.3, v1); v2.copy(v1).normalize();
    emit(v1, v2, 18, 5, 0.9);
    if (r.isPlayer) { shake = 0.7; say('Ei!', 900); }
  }
  function jump(r, power = JUMP) {
    if (r.air || r.crashT > 0) return;
    r.air = true; r.vy = power; r.spins = 0; r.spinT = -1;
  }
  function tap() {
    if (mode !== 'race' || !player || player.out || player.place) return;
    if (player.crashT > 0) return;
    if (player.air) { if (player.spinT < 0) { player.spinT = 0; } return; }
    player.jumpBuf = 0.22;
  }

  // ---------- AI ----------
  function think(r) {
    const W = HALF;
    const ahead = [];
    for (const hz of world.hazards) {
      const ds = sdist(hz.s, r.s);
      if (ds < 1 || ds > 36) continue;
      let x = hz.x;
      if (hz.kind === 'mover') { // where it will be when we get there
        const tArr = ds / Math.max(8, r.v), span = (W + 14) * 2;
        const u = (((time + tArr) * hz.speed + hz.phase * 7) % span + span) % span;
        x = hz.dir * (u - W - 14);
      }
      ahead.push({ hz, ds, x });
    }
    let best = r.lane, bestCost = Infinity;
    for (let cand = -W + 0.8; cand <= W - 0.8; cand += 0.6) {
      let cost = Math.abs(cand - r.lane) * 0.15 + Math.abs(cand - r.x) * 0.1;
      for (const { hz, ds, x } of ahead) {
        const dx = Math.abs(cand - x);
        const near = 1 - ds / 40;
        if (hz.kind === 'hole' || hz.kind === 'animal' || hz.kind === 'mover') { if (dx < hz.w + 1.0) cost += 60 * near; }
        else if (hz.kind === 'slow') { if (dx < hz.w + 0.6) cost += 8 * near; }
        else if (hz.kind === 'ramp' || hz.kind === 'pad') { if (dx < hz.w - 0.3 && r.skill > 0.6) cost -= 6 * near; }
      }
      for (const o of riders) { // don't sit right behind someone
        if (o === r || o.out) continue;
        const d = sdist(o.s, r.s);
        if (d > 0 && d < 5 && Math.abs(o.x - cand) < 1) cost += 2;
      }
      if (cost < bestCost) { bestCost = cost; best = cand; }
    }
    r.xT = best;
    if (Math.random() < 0.02) r.lane = (Math.random() * 2 - 1) * (W - 2);
  }

  // ---------- one physics step for one rider ----------
  function step(r, dt) {
    const W = HALF;
    if (r.out) { // pull over and stop
      r.v = Math.max(0, r.v - 18 * dt); r.s += r.v * dt;
      r.x += (Math.sign(r.x || 1) * (W + 1.5) - r.x) * damp(2, dt);
      r.outT += dt;
      return;
    }
    if (r.place && !r.isPlayer) { r.v = Math.max(9, r.v - 6 * dt); }
    r.inv = Math.max(0, r.inv - dt);
    r.jumpBuf = Math.max(0, r.jumpBuf - dt);
    if (r.crashT > 0) {
      r.crashT -= dt;
      r.v = Math.max(0, r.v - 26 * dt);
      r.s += r.v * dt;
      if (r.crashT <= 0) { r.inv = 1.3; r.v = 9; r.tumble = 0; }
      return;
    }
    // speed
    let target = r.vTop + r.boost;
    if (!r.isPlayer && player && !r.place && !player.out) { // keep the pack close to you
      const lead = r.s - player.s;
      if (lead > 26) target -= 1.6; else if (lead < -26) target += 1.8;
    }
    for (const o of riders) { // slipstream
      if (o === r || o.out || o.crashT > 0) continue;
      const d = o.s - r.s;
      if (d > 1.5 && d < 7 && Math.abs(o.x - r.x) < 1.2) { target += 1.8; break; }
    }
    if (countdown > 0.6) target = 0;
    r.v += (target - r.v) * damp(r.v < target ? 0.9 : 1.6, dt);
    r.boost = Math.max(0, r.boost - 4.5 * dt);
    // steering
    if (r.isPlayer) { r.xT = clamp(r.xT, -W + 0.5, W - 0.5); }
    const before = r.x;
    const steer = r.isPlayer ? 14 : 4 + r.skill * 3;
    r.x += clamp((r.xT - r.x) * damp(steer, dt), -11 * dt, 11 * dt);
    r.x = clamp(r.x, -W + 0.5, W - 0.5);
    r.vx = (r.x - before) / dt;
    if (Math.abs(r.x) > W - 0.65) r.v *= 1 - 0.6 * dt;
    r.s += r.v * dt;
    // air
    if (r.air) {
      r.vy -= G * dt; r.y += r.vy * dt;
      if (r.spinT >= 0) { r.spinT += dt; if (r.spinT >= SPIN) { r.spins++; r.spinT = -1; } }
      if (r.y <= 0) {
        r.y = 0; r.vy = 0; r.air = false;
        world.track.point(r.s, r.x, 0.1, v1); v2.copy(v1).normalize();
        if (r.spinT >= 0 && r.spinT < SPIN * 0.82) { r.spinT = -1; r.inv = 0; crash(r); return; }
        r.spinT = -1;
        emit(v1, v2, 8, 3, 0.7);
        if (r.spins > 0) {
          r.boost = Math.min(16, r.boost + 7 * r.spins);
          if (r.isPlayer) say(r.spins > 1 ? 'Double 360!' : '360!', 900);
        }
        if (r.isPlayer) shake = Math.max(shake, 0.15);
        r.spins = 0;
      }
    } else if (r.jumpBuf > 0) {
      // hold the jump if a ramp is right in front: you get more air from the ramp
      let rampAhead = false;
      for (const hz of world.hazards) if (hz.kind === 'ramp') { const ds = sdist(hz.s, r.s); if (ds > -1.6 && ds < 4 && Math.abs(r.x - hz.x) < hz.w) rampAhead = true; }
      if (!rampAhead) { r.jumpBuf = 0; jump(r); }
    }
    // the road
    for (const hz of world.hazards) {
      const ds = sdist(r.s, hz.s);
      if (Math.abs(ds) > hz.len + 0.6) continue;
      const dx = Math.abs(r.x - hz.x);
      if (hz.kind === 'jump') { if (Math.abs(ds) < hz.len && r.y < Math.max(0.12, hz.h)) crash(r); }
      else if (hz.kind === 'hole') { if (Math.abs(ds) < hz.len && dx < hz.w && r.y < 0.1) crash(r); }
      else if (hz.kind === 'slow') {
        if (Math.abs(ds) < hz.len + 0.4 && dx < hz.w && r.y < 0.1) {
          r.v *= 1 - 2.4 * dt;
          if (Math.random() < 0.5) { world.track.point(r.s, r.x, 0.2, v1); v2.copy(v1).normalize(); emit(v1, v2, 1, 3, 0.5, hz.type === 'puddle' ? splash : dustColor); }
        }
      }
      else if (hz.kind === 'ramp') {
        if (ds > -hz.len && ds < hz.len && dx < hz.w && !r.air) {
          const extra = r.jumpBuf > 0 || (!r.isPlayer && Math.random() < r.skill * 0.7);
          r.jumpBuf = 0;
          jump(r, RAMP + (extra ? RAMP_JUMP : 0));
          if (!r.isPlayer && Math.random() < r.skill * 0.9) r.spinT = 0;
        }
      }
      else if (hz.kind === 'pad') { if (Math.abs(ds) < hz.len && dx < hz.w && r.y < 0.3) { if (r.boost < 10 && r.isPlayer) say('Boost', 600); r.boost = Math.max(r.boost, 12); } }
      else if (hz.kind === 'mover' || hz.kind === 'animal') { if (Math.abs(ds) < hz.len + 0.45 && dx < hz.w + 0.35 && r.y < hz.h) crash(r); }
    }
    // AI jumps for gutters and logs (and sometimes misses)
    if ((!r.isPlayer || AUTO) && !r.air) {
      for (const hz of world.hazards) {
        if (hz.kind !== 'jump' && !(hz.kind === 'animal' && hz.h < 0.7) && !(hz.kind === 'hole')) continue;
        const ds = sdist(hz.s, r.s);
        const when = r.v * 0.14 + hz.len;
        if (ds > 0 && ds < when) {
          if (hz.kind !== 'jump' && Math.abs(hz.x - r.x) > hz.w + 0.5) continue;
          const key = hz.s + ':' + Math.floor(r.s / L());
          if (!r.miss.has(key)) { r.miss.add(key); if (Math.random() < 0.06 + (1 - r.skill) * 0.12) continue; jump(r); }
        }
      }
      if (r.air && r.vy > 6 && r.spinT < 0 && r.spins === 0 && Math.random() < r.skill * 0.04) r.spinT = 0;
    }
    // laps
    const lap = Math.floor(r.s / L());
    if (lap > r.lastLap && r.s > 0) { r.lastLap = lap; crossLine(r, lap); }
  }
  const splash = new THREE.Color('#d8eef2');

  function crossLine(r, lap) {
    if (r.out || r.place) return;
    if (lap < LAPS) {
      const k = lap - 1;
      if (crossed[k] < QUOTA[k]) {
        crossed[k]++;
        if (r.isPlayer) say(`Through! Lap ${lap + 1}`, 1400);
        if (crossed[k] === QUOTA[k]) {
          for (const o of riders) if (!o.out && o.lastLap < lap) knockOut(o);
        }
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
    world.track.point(r.s, r.x, r.y + 0.08, v1);
    v2.copy(v1).normalize();
    fw.copy(F.t).addScaledVector(F.b, clamp(r.vx / Math.max(6, r.v), -0.5, 0.5));
    orient(m.group, v1, v2, fw);
    r.lean += (clamp(-r.vx * 0.045, -0.5, 0.5) - r.lean) * damp(10, dt);
    m.lean.rotation.z = r.lean;
    // crash tumble, spin trick, pitch in the air
    if (r.crashT > 0) { r.tumble = Math.min(1, r.tumble + dt * 4); m.lean.rotation.z = (r.i % 2 ? 1 : -1) * 1.35 * r.tumble; }
    m.spin.rotation.y = r.spinT >= 0 ? (r.spinT / SPIN) * Math.PI * 2 : 0;
    m.spin.rotation.x += ((r.air ? -clamp(r.vy * 0.025, -0.35, 0.35) : 0) - m.spin.rotation.x) * damp(8, dt);
    r.wheel += (r.v * dt) / 0.33;
    m.back.rotation.x = m.front.rotation.x = r.wheel;
    r.crank += r.v * dt * (r.air ? 0.3 : 1.1);
    for (const leg of m.legs) {
      const c = r.crank + (leg.side > 0 ? Math.PI : 0);
      leg.hip.rotation.x = -0.35 + Math.sin(c) * 0.42;
      leg.knee.rotation.x = 0.55 + Math.sin(c + 1.6) * 0.38;
    }
    m.body.position.y = 0.95 + Math.sin(r.crank * 2) * 0.012;
    if (r.mark) { r.mark.position.y = 2.25 + Math.sin(time * 4) * 0.07; r.mark.rotation.y = time * 2; }
    // dust from the back wheel
    if (!r.air && r.crashT <= 0 && r.v > 12 && !r.out) {
      r.dustT -= dt;
      if (r.dustT <= 0) { r.dustT = 0.06; world.track.point(r.s - 0.6, r.x, 0.15, v1); v2.copy(v1).normalize(); emit(v1, v2, 1, 1.2, 0.55); }
    }
  }

  // ---------- HUD ----------
  const hud = { lap: $('ta-lap'), pos: $('ta-pos'), cut: $('ta-cut'), big: $('ta-big'), hint: $('ta-hint') };
  let lastHud = '';
  function say(text, ms) { hud.big.textContent = text; hud.big.classList.add('on'); msgTimer = ms / 1000; }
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
    let cut = '';
    if (lap < LAPS) { const q = QUOTA[lap - 1]; cut = `Top ${q} go through`; }
    else cut = 'Final lap';
    const key = `${lap}|${rank}|${total}|${cut}|${rank <= (QUOTA[lap - 1] || 3)}`;
    if (key === lastHud) return;
    lastHud = key;
    hud.lap.textContent = `Lap ${lap}/${LAPS}`;
    hud.pos.textContent = player.out ? 'Out' : `${ord(rank)} / ${total}`;
    hud.cut.textContent = cut;
    const safe = lap < LAPS ? rank <= QUOTA[lap - 1] : rank <= 3;
    hud.pos.classList.toggle('bad', !safe && !player.place);
  }

  // ---------- screens ----------
  const menu = $('ta-menu'), result = $('ta-result'), race = $('ta-hud');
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
    menu.hidden = false; result.hidden = true; race.hidden = true;
    hud.big.classList.remove('on');
    renderMenu();
  }
  function startRace() {
    if (planetIndex >= save.unlocked) return;
    makeRiders();
    mode = 'race'; time = 0; raceTime = 0; countdown = 3.6; intro = 0; lastHud = '';
    menu.hidden = true; result.hidden = true; race.hidden = false;
    say('3', 700);
    hud.hint.classList.add('on');
    setTimeout(() => hud.hint.classList.remove('on'), 6000);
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
    $('ta-sub').textContent = won && place <= 3 && planetIndex + 1 < PLANETS.length ? `${PLANETS[planetIndex + 1].name} unlocked` : won ? 'Top 3 unlocks the next city' : 'Jump the gutters. Spin off the ramps.';
    $('ta-nextcity').hidden = !next;
    if (next) $('ta-nextcity').textContent = PLANETS[planetIndex + 1].name + ' →';
    result.hidden = false; race.hidden = true;
  }

  $('ta-ride').addEventListener('click', startRace);
  $('ta-prev').addEventListener('click', () => { if (planetIndex > 0) switchPlanet(planetIndex - 1); });
  $('ta-next').addEventListener('click', () => { if (planetIndex < PLANETS.length - 1) switchPlanet(planetIndex + 1); });
  $('ta-again').addEventListener('click', () => { result.hidden = true; startRace(); });
  $('ta-planets').addEventListener('click', () => goMenu());
  $('ta-nextcity').addEventListener('click', () => { switchPlanet(planetIndex + 1, true); });
  function switchPlanet(i, thenRace = false) {
    const loading = $('ta-loading');
    if (!worlds[i]) { loading.textContent = `Building ${PLANETS[i].name}…`; loading.hidden = false; }
    setTimeout(() => {
      goMenu(i); loading.hidden = true;
      if (thenRace) startRace();
    }, 30);
  }

  // ---------- input ----------
  const pointers = new Map();
  canvas.addEventListener('pointerdown', (e) => {
    pointers.set(e.pointerId, { x: e.clientX, x0: e.clientX, y0: e.clientY, t: performance.now(), moved: 0 });
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x; p.x = e.clientX;
    p.moved = Math.max(p.moved, Math.hypot(e.clientX - p.x0, e.clientY - p.y0));
    if (mode === 'race' && player && !player.out) player.xT += dx * ((HALF * 2) / Math.max(320, innerWidth * 0.7));
  });
  const up = (e) => {
    const p = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (p && p.moved < 14 && performance.now() - p.t < 320) tap();
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', (e) => pointers.delete(e.pointerId));
  const keys = new Set();
  addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code)) keys.add(e.code);
    if (['Space', 'ArrowUp', 'KeyW'].includes(e.code)) { e.preventDefault(); if (!e.repeat) tap(); }
    if (e.code === 'Enter' && mode === 'menu') startRace();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));

  // ---------- camera ----------
  function chaseCamera(dt, snap) {
    const r = player;
    // phones held upright see a narrow slice, so the camera rides higher and looks down at the planet
    const tall = camera.aspect < 0.85;
    const back = tall ? 7.2 : 7.6, height = tall ? 5.0 : 3.8;
    world.track.point(r.s - back, r.x * 0.88, height + r.y * 0.45, v1);
    world.track.point(r.s + (tall ? 9 : 11), r.x * 0.9, (tall ? 0.4 : 1.2) + r.y * 0.5, v2);
    world.track.frame(r.s, F);
    if (snap) { eye.copy(v1); look.copy(v2); camUp.copy(F.n); }
    eye.lerp(v1, damp(13, dt)); look.lerp(v2, damp(14, dt)); camUp.lerp(F.n, damp(6, dt)).normalize();
  }
  function menuCamera() {
    const R = world.R;
    const vf = THREE.MathUtils.degToRad(camera.fov) / 2;
    const hf = Math.atan(Math.tan(vf) * camera.aspect);
    const d = (R * 1.14) / Math.sin(Math.min(vf, hf));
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

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (document.hidden) return;
    time += dt;
    world.update(time);

    if (mode === 'menu') {
      const upv = menuCamera();
      camera.position.copy(menuEye); camera.up.copy(upv); camera.lookAt(menuLook);
      camera.fov = 45; camera.updateProjectionMatrix();
      scene.fog.near = 2000; scene.fog.far = 4000;
      skyU.uUp.value.copy(upv);
      v1.copy(menuEye).normalize();
      skyU.uSunDir.value.copy(upv).multiplyScalar(0.6).addScaledVector(v1, 0.5).addScaledVector(new THREE.Vector3(Math.cos(time * 0.06), 0, -Math.sin(time * 0.06)), -0.6).normalize();
      sun.position.copy(skyU.uSunDir.value).multiplyScalar(300); sun.target.position.set(0, 0, 0);
      sun.castShadow = false;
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
      } else raceTime += dt;
      const steps = Math.ceil(dt / (1 / 90));
      const h = dt / steps;
      for (let k = 0; k < steps; k++) {
        for (const r of riders) { r.think -= h; if ((!r.isPlayer || AUTO) && r.think <= 0 && !r.out) { r.think = 0.12 + Math.random() * 0.08; think(r); } step(r, h); }
        // riders bump into each other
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
      chaseCamera(dt, intro < 0.02);
      const e = intro < 1 ? 1 - Math.pow(1 - intro, 3) : 1;
      if (intro < 1) {
        menuCamera();
        camera.position.copy(menuEye).lerp(eye, e);
        camera.up.copy(new THREE.Vector3(0, 1, 0)).lerp(camUp, e).normalize();
        v1.copy(menuLook).lerp(look, e);
        camera.lookAt(v1);
      } else {
        camera.position.copy(eye);
        if (shake > 0) { camera.position.addScaledVector(v1.randomDirection(), shake * 0.35); shake = Math.max(0, shake - dt * 2.2); }
        camera.up.copy(camUp); camera.lookAt(look);
      }
      const fov = (camera.aspect < 0.85 ? 68 : 58) + Math.min(10, player.boost * 0.7) + Math.max(0, player.v - 22) * 0.3;
      camera.fov += (fov - camera.fov) * damp(4, dt); camera.updateProjectionMatrix();
      scene.fog.near = 90 + (1 - e) * 2000; scene.fog.far = 320 + (1 - e) * 3000;
      // sun: always daytime above the rider
      world.track.frame(player.s, F);
      skyU.uUp.value.copy(camUp);
      const sd = skyU.uSunDir.value.copy(F.n).multiplyScalar(0.72).addScaledVector(F.t, 0.42).addScaledVector(F.b, 0.55).normalize();
      world.track.point(player.s + 6, player.x, 0, v2);
      sun.position.copy(v2).addScaledVector(sd, 100); sun.target.position.copy(v2);
      sun.castShadow = true;
      updateHud();
      if (endTimer > 0) { endTimer -= dt; if (endTimer <= 0 && mode === 'race') endRace(); }
    }
    sky.position.copy(camera.position);
    stepParticles(dt);
    if (msgTimer > 0) { msgTimer -= dt; if (msgTimer <= 0) hud.big.classList.remove('on'); }
    renderer.render(scene, camera);
  }

  // first planet: let the page paint "Building…" first
  setTimeout(() => {
    goMenu(0);
    $('ta-loading').hidden = true;
    requestAnimationFrame(frame);
  }, 30);

  // for testing in a browser console
  root.__ta = { get riders() { return riders; }, get mode() { return mode; }, get world() { return world; }, get player() { return player; }, camera, tap, startRace, goMenu, setTime: (t) => { time = t; }, switchPlanet, save };
}
