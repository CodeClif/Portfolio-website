// Draw two armies, press Battle, watch them fight.
// Characters: KayKit packs by Kay Lousberg (CC0), trimmed and compressed in public/battle.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const BUDGET = 100;
const HALF_W = 4.6, HALF_D = 7; // the field, in world units
const TYPES = {
  skeleton: { name: 'Skeleton', model: 'skeleton', cost: 3, hp: 45, speed: 2.4, reach: 0.35, hit: 9, every: 0.8, radius: 0.3, size: 0.7 },
  knight: { name: 'Knight', model: 'knight', cost: 7, hp: 140, speed: 1.5, reach: 0.4, hit: 17, every: 1.0, radius: 0.34, size: 0.74 },
  barbarian: { name: 'Barbarian', model: 'barbarian', cost: 8, hp: 95, speed: 2.1, reach: 0.45, hit: 30, every: 1.1, radius: 0.34, size: 0.76 },
  archer: { name: 'Archer', model: 'archer', cost: 7, hp: 45, speed: 1.4, reach: 5, hit: 17, every: 1.5, radius: 0.3, size: 0.72, shot: 'arrow' },
  mage: { name: 'Mage', model: 'mage', cost: 10, hp: 45, speed: 1.2, reach: 4, hit: 22, every: 2.1, radius: 0.3, size: 0.72, shot: 'fire', splash: 1.1 },
  giant: { name: 'Giant', model: 'barbarian', cost: 30, hp: 850, speed: 1.0, reach: 0.7, hit: 55, every: 1.6, radius: 0.85, size: 1.65, splash: 1.1, push: 0.5 }
};
const KEYS = Object.keys(TYPES);
const TEAMS = [
  { name: 'Red', ring: 0xe5432f, tint: 0xffdbd2 },
  { name: 'Blue', ring: 0x2f74e5, tint: 0xd2e2ff }
];

export async function startBattle() {
  const $ = (id) => document.getElementById(id);
  const root = document.querySelector('.war');
  const base = root.dataset.base;
  const canvas = $('field'), bar = $('bar'), go = $('go'), wipe = $('wipe'), result = $('result'), status = $('status');

  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
  catch { status.textContent = 'This needs WebGL, which your browser has turned off.'; return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8ec5e8);
  scene.fog = new THREE.Fog(0x8ec5e8, 30, 62);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 120);
  const sun = new THREE.DirectionalLight(0xfff2da, 2.1);
  sun.position.set(-4, 9, 5);
  scene.add(sun, new THREE.HemisphereLight(0xcfe8ff, 0x5a7a45, 1.5));

  // grass painted once onto a texture
  const lawn = document.createElement('canvas');
  lawn.width = lawn.height = 512;
  const lg = lawn.getContext('2d');
  lg.fillStyle = '#6fa64a'; lg.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    lg.fillStyle = ['rgba(60,110,35,.22)', 'rgba(165,205,95,.2)', 'rgba(90,140,55,.25)'][i % 3];
    lg.beginPath(); lg.ellipse(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 9, 1 + Math.random() * 5, Math.random() * 3, 0, 7); lg.fill();
  }
  const grass = new THREE.CanvasTexture(lawn);
  grass.colorSpace = THREE.SRGBColorSpace;
  grass.wrapS = grass.wrapT = THREE.RepeatWrapping;
  grass.repeat.set(9, 9);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshLambertMaterial({ map: grass }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const flat = (geometry, colour, opacity = 1) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2;
    return mesh;
  };
  const midline = flat(new THREE.PlaneGeometry(HALF_W * 2, 0.08), 0xffffff, 0.65);
  midline.position.y = 0.012;
  scene.add(midline);

  const shadowGeo = new THREE.CircleGeometry(1, 20);
  const ringGeo = new THREE.RingGeometry(0.86, 1.1, 28);
  const barGeo = new THREE.PlaneGeometry(1, 1);

  // frame the whole field in the space above the bottom bar
  function resize() {
    const w = root.clientWidth, h = root.clientHeight;
    renderer.setSize(w, h, false);
    const usable = h - bar.offsetHeight;
    camera.aspect = w / h;
    camera.setViewOffset(w, h, 0, (h - usable) / 2, w, h);
    const aim = new THREE.Vector3(0, 0, 0);
    const dir = new THREE.Vector3(0, Math.sin(0.76), Math.cos(0.76));
    const corner = new THREE.Vector3();
    for (let distance = 12; distance < 60; distance += 0.4) {
      camera.position.copy(dir).multiplyScalar(distance);
      camera.lookAt(aim);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();
      const fits = [[-1, -1], [1, -1], [-1, 1], [1, 1]].every(([x, z]) => {
        corner.set(x * HALF_W, 0, z * HALF_D).project(camera);
        const px = (corner.x + 1) / 2 * w, py = (1 - corner.y) / 2 * h;
        return px > 4 && px < w - 4 && py > 40 && py < usable - 6;
      });
      if (fits) break;
    }
  }

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const models = {};
  let loaded = 0;
  const names = [...new Set(KEYS.map((k) => TYPES[k].model))];
  try {
    await Promise.all(names.map(async (name) => {
      const gltf = await loader.loadAsync(`${base}battle/${name}.glb`);
      const tinted = TEAMS.map(({ tint }) => {
        const cache = new Map();
        return (material) => {
          if (!cache.has(material)) { const m = material.clone(); m.color.multiply(new THREE.Color(tint)); cache.set(material, m); }
          return cache.get(material);
        };
      });
      models[name] = { scene: gltf.scene, clips: Object.fromEntries(gltf.animations.map((a) => [a.name, a])), tinted };
      status.textContent = `Loading fighters… ${++loaded}/${names.length}`;
    }));
  } catch {
    status.textContent = 'The fighters didn’t load. Check your connection and reload.';
    return;
  }

  // trees, rocks and camps around the edge; the game works without them
  loader.loadAsync(`${base}battle/scenery.glb`).then((gltf) => {
    const set = (name, x, z, size, turn = 0) => {
      const prop = gltf.scene.getObjectByName(name)?.clone();
      if (!prop) return;
      prop.position.set(x, 0, z); prop.scale.setScalar(size); prop.rotation.y = turn;
      scene.add(prop);
    };
    for (let i = 0; i < 11; i++) {
      const z = -9.5 + i * 1.75;
      for (const side of [-1, 1]) set(['treeA', 'rockA', 'treeB', 'rockC'][(i + (side > 0 ? 2 : 0)) % 4], side * (HALF_W + 0.9 + (i % 3) * 0.4), z, 2, i * 1.7);
    }
    for (let x = -9; x <= 9; x += 2.6) { set('trees', x, -HALF_D - 2.6, 1.9, x); set('trees', x + 1.2, -HALF_D - 5, 2.4, x * 2); }
    set('flagBlue', 0, -HALF_D - 0.7, 2.6);
    set('flagRed', HALF_W + 0.3, HALF_D - 0.6, 2.6);
  }).catch(() => {});

  function figure(type, team) {
    const t = TYPES[type], model = models[t.model];
    const body = SkeletonUtils.clone(model.scene);
    body.traverse((o) => {
      if (o.isMesh) { if (t.model !== 'skeleton') o.material = model.tinted[team](o.material); o.frustumCulled = false; }
    });
    body.scale.setScalar(t.size);
    const mixer = new THREE.AnimationMixer(body);
    const actions = {};
    for (const [name, clip] of Object.entries(model.clips)) actions[name] = mixer.clipAction(clip);
    return { body, mixer, actions };
  }

  // portraits for the picker, rendered from the real models
  function portraits() {
    const size = 160;
    const snap = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    snap.setSize(size, size);
    const stage = new THREE.Scene();
    const light = new THREE.DirectionalLight(0xffffff, 2.2);
    light.position.set(2, 3, 4);
    stage.add(light, new THREE.HemisphereLight(0xffffff, 0x445566, 1.6));
    const eye = new THREE.PerspectiveCamera(28, 1, 0.1, 20);
    const pictures = KEYS.map((type) => {
      const f = figure(type, 0);
      f.body.scale.setScalar(type === 'giant' ? 1.12 : 1);
      f.body.rotation.y = 0.45;
      f.actions.idle?.play(); f.mixer.update(0.2);
      stage.add(f.body);
      eye.position.set(0, 1.9, 6.4); eye.lookAt(0, 1.25, 0);
      snap.render(stage, eye);
      stage.remove(f.body);
      return snap.domElement.toDataURL();
    });
    snap.dispose(); snap.forceContextLoss();
    return pictures;
  }

  let army = [], units = [], shots = [], flashes = [], mode = 'draw', chosen = 'knight';
  let challenged = false, mine = [], clock = 0;
  const spent = (team) => army.filter((u) => u.team === team).reduce((sum, u) => sum + TYPES[u.type].cost, 0);

  function add(type, team, x, z) {
    const t = TYPES[type], f = figure(type, team);
    const holder = new THREE.Group();
    holder.position.set(x, 0, z);
    f.body.rotation.y = team === 0 ? Math.PI : 0; // face the other side
    const shade = flat(shadowGeo, 0x0d2208, 0.28); shade.scale.setScalar(t.radius * 1.1); shade.position.y = 0.01;
    const ring = flat(ringGeo, TEAMS[team].ring, 0.95); ring.scale.setScalar(t.radius); ring.position.y = 0.018;
    const health = new THREE.Mesh(barGeo, new THREE.MeshBasicMaterial({ color: TEAMS[team].ring, depthTest: false }));
    health.position.y = t.size * 2.7; health.renderOrder = 2; health.visible = false;
    holder.add(shade, ring, health, f.body);
    scene.add(holder);
    f.actions.idle.play(); f.mixer.update(Math.random());
    const unit = { type, team, ...f, holder, ring, health, x, z, hp: t.hp, wait: Math.random() * 0.4, doing: 'idle', pending: null, dead: 0 };
    army.push(unit);
    return unit;
  }

  function discard(list) {
    for (const u of list) { u.mixer.stopAllAction(); scene.remove(u.holder); }
  }

  function play(u, name, seconds) {
    if (u.doing === name && !seconds) return;
    const next = u.actions[name], last = u.actions[u.doing];
    next.reset();
    const once = name === 'attack' || name === 'death';
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat);
    next.clampWhenFinished = once;
    next.timeScale = seconds ? next.getClip().duration / seconds : 1;
    if (last && last !== next) last.fadeOut(0.12);
    next.fadeIn(0.12).play();
    u.doing = name;
  }

  const fits = (type, x, z) => army.every((u) => Math.hypot(u.x - x, u.z - z) >= (TYPES[type].radius + TYPES[u.type].radius) * 1.15);
  const inside = (type, x, z) => Math.abs(x) <= HALF_W - TYPES[type].radius && Math.abs(z) <= HALF_D - 0.2 && Math.abs(z) >= 0.5;

  function place(x, z) {
    const team = z > 0 ? 0 : 1;
    if (challenged && team === 1) return;
    if (!inside(chosen, x, z) || spent(team) + TYPES[chosen].cost > BUDGET || !fits(chosen, x, z)) return;
    add(chosen, team, x, z);
    refresh();
  }

  function refresh() {
    $('red').textContent = `Red ${BUDGET - spent(0)}`;
    $('blue').textContent = `Blue ${BUDGET - spent(1)}`;
    go.disabled = !army.some((u) => u.team === 0);
    wipe.hidden = mode !== 'draw' || !army.some((u) => u.team === 0 || !challenged);
    status.textContent = mode === 'draw' && !army.length ? 'Drag on the grass to draw your army' : '';
  }

  // nobody drew the other side, so the game raises it
  function raiseEnemy() {
    const plan = ['giant', 'knight', 'knight', 'barbarian', 'archer', 'archer', 'mage', 'skeleton', 'skeleton', 'skeleton'];
    let money = BUDGET;
    for (let tries = 0; tries < 800 && money >= 3; tries++) {
      const type = plan[Math.floor(Math.random() * plan.length)];
      const x = (Math.random() - 0.5) * HALF_W * 1.7, z = -1 - Math.random() * (HALF_D - 1.4);
      if (TYPES[type].cost > money || !inside(type, x, z) || !fits(type, x, z)) continue;
      add(type, 1, x, z);
      money -= TYPES[type].cost;
    }
  }

  // armies travel in the link: one digit and two positions per fighter
  const to36 = (v) => Math.round(THREE.MathUtils.clamp(v, 0, 1) * 1295).toString(36).padStart(2, '0');
  const pack = (list) => list.map((u) => KEYS.indexOf(u.type) + to36((u.x + HALF_W) / (HALF_W * 2)) + to36(Math.abs(u.z) / HALF_D)).join('');
  function unpack(code) {
    let money = BUDGET;
    for (const [, k, x, z] of code.matchAll(/([0-5])([0-9a-z]{2})([0-9a-z]{2})/g)) {
      const type = KEYS[k];
      if ((money -= TYPES[type].cost) < 0) break;
      add(type, 1, parseInt(x, 36) / 1295 * HALF_W * 2 - HALF_W, -parseInt(z, 36) / 1295 * HALF_D);
    }
  }

  // the drawn positions are remembered so "Again" can line everyone up once more
  let drawn = [];
  function fight() {
    if (!army.some((u) => u.team === 1)) raiseEnemy();
    drawn = army.map(({ type, team, x, z }) => ({ type, team, x, z }));
    mine = drawn.filter((u) => u.team === 0);
    units = [...army];
    mode = 'fight'; clock = 0;
    bar.style.visibility = 'hidden';
    refresh();
    thud(120, 0.5);
  }

  function hurt(target, amount, from, push) {
    if (target.dead) return;
    target.hp -= amount;
    if (push && target.type !== 'giant') {
      const d = Math.hypot(target.x - from.x, target.z - from.z) || 1;
      target.x += (target.x - from.x) / d * push;
      target.z += (target.z - from.z) / d * push;
    }
    if (target.hp <= 0) {
      target.dead = 0.001;
      play(target, 'death', 0.9);
      target.ring.visible = target.health.visible = false;
    } else {
      target.health.visible = true;
      target.health.scale.set(TYPES[target.type].radius * 2 * target.hp / TYPES[target.type].hp, 0.09, 1);
    }
  }

  function around(u, x, z, radius, amount, push) {
    for (const o of units) {
      if (o.team !== u.team && !o.dead && Math.hypot(o.x - x, o.z - z) < radius + TYPES[o.type].radius) hurt(o, amount, u, push);
    }
  }

  const arrowGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.5, 6).rotateX(Math.PI / 2);
  const arrowMat = new THREE.MeshLambertMaterial({ color: 0x4a2e17 });
  const fireGeo = new THREE.SphereGeometry(0.16, 12, 10);
  const fireMat = new THREE.MeshBasicMaterial({ color: 0xffa226 });

  function flash(x, z, radius, colour) {
    const mesh = flat(shadowGeo, colour, 0.6);
    mesh.position.set(x, 0.05, z);
    scene.add(mesh);
    flashes.push({ mesh, radius, age: 0 });
  }

  // the blow lands part of the way through the swing
  function land(u, target) {
    const t = TYPES[u.type];
    if (t.shot) {
      const mesh = new THREE.Mesh(t.shot === 'fire' ? fireGeo : arrowGeo, t.shot === 'fire' ? fireMat : arrowMat);
      const from = new THREE.Vector3(u.x, t.size * 1.4, u.z);
      mesh.position.copy(from);
      scene.add(mesh);
      shots.push({ mesh, from, target, to: new THREE.Vector3(target.x, 0.6, target.z), age: 0, life: 0.15 + Math.hypot(target.x - u.x, target.z - u.z) * 0.07, by: u });
    } else if (t.splash) {
      around(u, target.x, target.z, t.splash, t.hit, t.push);
      flash(target.x, target.z, t.splash, 0xd9c28a);
      thud(60, 0.3);
    } else {
      hurt(target, t.hit, u);
      if (Math.random() < 0.3) thud(110 + Math.random() * 90, 0.07);
    }
  }

  function step(dt) {
    clock += dt;
    for (const u of units) {
      if (u.dead) {
        u.dead += dt;
        if (u.dead > 2) u.holder.position.y -= dt * 0.4;
        if (u.dead > 4) u.holder.visible = false;
        continue;
      }
      if (mode !== 'fight') continue;
      const t = TYPES[u.type];
      let target = null, best = Infinity;
      for (const o of units) {
        if (o.team === u.team || o.dead) continue;
        const d = Math.hypot(o.x - u.x, o.z - u.z) - TYPES[o.type].radius - t.radius;
        if (d < best) { best = d; target = o; }
      }
      u.wait -= dt;
      if (u.pending && (u.pending.in -= dt) <= 0) {
        if (!u.pending.target.dead) land(u, u.pending.target);
        u.pending = null;
      }
      if (!target) continue;
      const dx = target.x - u.x, dz = target.z - u.z, d = Math.hypot(dx, dz) || 1;
      const turn = Math.atan2(dx, dz) - u.body.rotation.y;
      u.body.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 10);
      if (best > t.reach && !u.pending) {
        u.x += dx / d * t.speed * dt; u.z += dz / d * t.speed * dt;
        play(u, 'run');
      } else if (u.wait <= 0 && best <= t.reach) {
        u.wait = t.every;
        play(u, 'attack', t.every * 0.85);
        u.pending = { target, in: t.every * 0.4 };
      } else if (u.doing === 'run') play(u, 'idle');
    }
    // bodies push each other apart, the heavy ones giving less ground
    for (let i = 0; i < units.length; i++) {
      const a = units[i];
      if (a.dead) continue;
      for (let j = i + 1; j < units.length; j++) {
        const b = units[j];
        if (b.dead) continue;
        const gap = TYPES[a.type].radius + TYPES[b.type].radius;
        const dx = b.x - a.x || 0.01, dz = b.z - a.z, d = Math.hypot(dx, dz);
        if (d < gap) {
          const move = (gap - d) / d * 0.5;
          const wa = TYPES[a.type].radius ** 2, wb = TYPES[b.type].radius ** 2;
          a.x -= dx * move * wb * 2 / (wa + wb) / 2; a.z -= dz * move * wb * 2 / (wa + wb) / 2;
          b.x += dx * move * wa * 2 / (wa + wb) / 2; b.z += dz * move * wa * 2 / (wa + wb) / 2;
        }
      }
      a.x = THREE.MathUtils.clamp(a.x, -HALF_W, HALF_W);
      a.z = THREE.MathUtils.clamp(a.z, -HALF_D, HALF_D);
    }
    for (const s of shots) {
      s.age += dt;
      const k = Math.min(1, s.age / s.life);
      if (!s.target.dead) s.to.set(s.target.x, 0.6, s.target.z);
      s.mesh.position.lerpVectors(s.from, s.to, k);
      s.mesh.position.y += Math.sin(k * Math.PI) * 0.8;
      s.mesh.lookAt(s.to);
      if (k === 1) {
        const t = TYPES[s.by.type];
        if (t.splash) { around(s.by, s.to.x, s.to.z, t.splash, t.hit); flash(s.to.x, s.to.z, t.splash, 0xff8a1f); thud(90, 0.2); }
        else if (!s.target.dead) hurt(s.target, t.hit, s.by);
        scene.remove(s.mesh);
      }
    }
    shots = shots.filter((s) => s.age < s.life);
    if (mode === 'fight') {
      const alive = [0, 1].map((team) => units.filter((u) => u.team === team && !u.dead).length);
      if (!alive[0] || !alive[1] || clock > 75) finish();
    }
  }

  function finish() {
    mode = 'over';
    const left = [0, 1].map((team) => units.filter((u) => u.team === team && !u.dead).reduce((sum, u) => sum + u.hp, 0));
    const winner = left[0] >= left[1] ? 0 : 1;
    units.filter((u) => !u.dead).forEach((u) => play(u, u.team === winner ? 'cheer' : 'idle'));
    $('verdict').textContent = `${TEAMS[winner].name} wins`;
    $('send').textContent = 'Challenge a friend';
    result.hidden = false;
    thud(winner ? 90 : 330, 0.6);
  }

  // small synthesized knocks, no sound files to download
  let audio;
  function thud(pitch, length) {
    if (!audio) return;
    const o = audio.createOscillator(), v = audio.createGain(), now = audio.currentTime;
    o.type = 'triangle';
    o.frequency.setValueAtTime(pitch, now); o.frequency.exponentialRampToValueAtTime(pitch / 2, now + length);
    v.gain.setValueAtTime(0.12, now); v.gain.exponentialRampToValueAtTime(0.001, now + length);
    o.connect(v).connect(audio.destination);
    o.start(now); o.stop(now + length);
  }
  const wake = () => { const A = window.AudioContext || window.webkitAudioContext; if (A) { audio ??= new A(); audio.resume(); } };

  portraits().forEach((picture, i) => {
    const type = KEYS[i];
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'unit'; button.setAttribute('role', 'radio');
    button.setAttribute('aria-checked', String(type === chosen));
    const img = Object.assign(new Image(), { src: picture, alt: TYPES[type].name });
    const label = Object.assign(document.createElement('span'), { textContent: `${TYPES[type].name}` });
    const cost = Object.assign(document.createElement('b'), { textContent: TYPES[type].cost });
    button.append(img, label, cost);
    button.onclick = () => {
      chosen = type;
      for (const other of $('units').children) other.setAttribute('aria-checked', String(other === button));
    };
    $('units').append(button);
  });

  const ray = new THREE.Raycaster(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), point = new THREE.Vector3();
  const at = (e) => {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera);
    if (ray.ray.intersectPlane(floor, point)) place(point.x, point.z);
  };
  let drawing = false;
  canvas.addEventListener('pointerdown', (e) => { wake(); if (mode !== 'draw') return; drawing = true; canvas.setPointerCapture(e.pointerId); at(e); });
  canvas.addEventListener('pointermove', (e) => { if (drawing && mode === 'draw') at(e); });
  for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, () => { drawing = false; });

  const lineUp = (list) => {
    discard(army); army = []; units = [];
    shots.forEach((s) => scene.remove(s.mesh)); flashes.forEach((f) => scene.remove(f.mesh));
    shots = []; flashes = [];
    list.forEach((u) => add(u.type, u.team, u.x, u.z));
    mode = 'draw'; result.hidden = true; bar.style.visibility = '';
    refresh();
  };
  go.onclick = () => { wake(); fight(); };
  wipe.onclick = () => lineUp(challenged ? army.filter((u) => u.team === 1) : []);
  // keep my side; a friend's army stays to be beaten, a random one is replaced
  $('again').onclick = () => lineUp(drawn.filter((u) => challenged || u.team === 0));
  $('send').onclick = async () => {
    const url = `${location.origin}${location.pathname}#army=${pack(mine)}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Battle', text: 'Beat my army if you can.', url });
      else { await navigator.clipboard.writeText(url); $('send').textContent = 'Link copied'; }
    } catch { /* they closed the share sheet */ }
  };

  resize();
  addEventListener('resize', resize);
  const code = location.hash.match(/army=([0-9a-z]+)/)?.[1];
  if (code) { unpack(code); challenged = army.length > 0; }
  refresh();
  resize(); // the bar has its real height now

  let last;
  renderer.setAnimationLoop((time) => {
    const dt = Math.min(0.05, (time - (last ?? time)) / 1000);
    last = time;
    if (mode !== 'draw') step(dt);
    for (const u of army) {
      u.holder.position.x = u.x; u.holder.position.z = u.z;
      u.health.quaternion.copy(camera.quaternion);
      u.mixer.update(dt);
    }
    for (const f of flashes) {
      f.age += dt;
      f.mesh.scale.setScalar(f.radius * Math.min(1, 0.3 + f.age * 3));
      f.mesh.material.opacity = Math.max(0, 0.6 - f.age * 1.3);
      if (f.age > 0.5) scene.remove(f.mesh);
    }
    flashes = flashes.filter((f) => f.age <= 0.5);
    renderer.render(scene, camera);
  });
}
