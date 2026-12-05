import * as THREE from 'three';
import { buildTown, ISLAND } from './town.js';
import { glow } from './kit.js';
import { loadModels } from './models.js';
import { createSound } from './sound.js';
import { buildScenery } from './scenery.js';
import { CARS, buildCar } from './cars.js';
import { buildExtras } from './extras.js';
import { createMap } from './map.js';
import { places } from '../../data/drive-places.js';

const $ = (id) => document.getElementById(id);
const store = {
  get() { try { return new Set(JSON.parse(localStorage.getItem('clif-drive-found')) || []); } catch { return new Set(); } },
  set(set) { try { localStorage.setItem('clif-drive-found', JSON.stringify([...set])); } catch { /* private mode */ } }
};

export function startDrive() {
  const root = $('drive'), canvas = $('road'), base = root.dataset.base;
  const found = store.get();
  const list = $('list'), count = $('count');
  const tally = () => {
    count.textContent = `${found.size} / ${places.length}${found.size === places.length ? ' ★' : ''}`;
    count.setAttribute('aria-label', `${found.size} of ${places.length} places found. Show them all`);
    for (const li of list.querySelectorAll('li')) li.classList.toggle('found', found.has(li.dataset.id));
  };
  tally();
  count.addEventListener('click', () => { list.hidden = !list.hidden; count.setAttribute('aria-expanded', String(!list.hidden)); });

  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
  catch { list.hidden = false; $('hint').hidden = true; return; }
  let sharp = Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(sharp);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false; // nothing that casts a shadow ever moves

  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  scene.fog = new THREE.Fog(0xffffff, 120, 260);
  const camera = new THREE.PerspectiveCamera(36, 1, 1, 400);
  const sky = new THREE.HemisphereLight(0xbfaaff, 0xb0603a, 1.5);
  const sun = new THREE.DirectionalLight(0xffb066, 2.3);
  sun.position.set(70, 52, 30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -95, right: 95, top: 95, bottom: -95, near: 1, far: 220 });
  sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04;
  scene.add(sky, sun);

  const sea = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.MeshLambertMaterial({ color: '#2fa6b8' }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = -1.2;
  scene.add(sea);
  const town = buildTown(scene);
  const weak = (navigator.hardwareConcurrency || 4) < 4 || navigator.connection?.saveData;
  buildScenery(scene, town, weak);
  buildExtras(scene, town, sea);
  renderer.shadowMap.needsUpdate = true;

  // ---- the taxi: a stand-in until the real one arrives ----
  const car = { x: 0, z: 30, y: 0, vx: 0, vz: 0, vy: 0, heading: Math.PI, speed: 0 };
  const body = new THREE.Group(), tilt = new THREE.Group();
  const stand = new THREE.Group();
  const block = (w, h, d, color, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color })); m.position.y = y; stand.add(m); };
  block(1.7, 0.7, 3.2, '#facc15', 0.65); block(1.5, 0.6, 1.6, '#fde68a', 1.3);
  tilt.add(stand); body.add(tilt);
  const flat = (material, w, d, y) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material); m.rotation.x = -Math.PI / 2; m.position.y = y; return m; };
  const shadow = flat(glow('rgba(0,0,0,.45)'), 3.4, 4.6, 0.08);
  scene.add(body, shadow);
  let wheels = [], top = 23, floats = false, taxi = null, chosen = 'taxi';
  try { chosen = localStorage.getItem('clif-drive-car') || 'taxi'; } catch { /* private mode */ }
  const garage = $('garage');
  function pick(id) {
    const spec = CARS.find((c) => c.id === id && found.size >= c.need) || CARS[0];
    chosen = spec.id; top = spec.speed;
    const next = spec.id === 'taxi' ? { body: taxi?.taxi || stand, wheels: taxi?.wheels || [], floats: false } : buildCar(spec.id);
    next.body.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    tilt.clear(); tilt.add(next.body);
    wheels = next.wheels; floats = car.floats = next.floats;
    try { localStorage.setItem('clif-drive-car', chosen); } catch { /* private mode */ }
    showGarage();
  }
  function showGarage() {
    garage.replaceChildren(...CARS.map((c) => {
      const b = document.createElement('button');
      const open = found.size >= c.need;
      b.type = 'button'; b.disabled = !open;
      b.textContent = open ? c.name : `${c.name} · find ${c.need}`;
      b.setAttribute('aria-pressed', String(c.id === chosen));
      b.addEventListener('click', () => { pick(c.id); list.hidden = true; count.setAttribute('aria-expanded', 'false'); sound.wake(); sound.found(); });
      return b;
    }));
  }
  loadModels(`${base}drive/town-v1.glb`, scene, town).then((m) => {
    taxi = m;
    pick(chosen);
    renderer.shadowMap.needsUpdate = true;
    root.dataset.ready = 'true';
    keepForOffline();
  }).catch(() => { $('saved').textContent = 'Buildings did not load. Reload when you have signal.'; });

  // ---- night: Accra's clock, or a power cut ----
  const headlights = flat(glow('rgba(255,236,170,.75)', true), 8, 12, 0.12);
  headlights.position.z = 5.6; body.add(headlights);
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2), glow('rgba(255,200,110,.55)', true), town.lamps.length);
  town.lamps.forEach(([x, z], i) => pools.setMatrixAt(i, new THREE.Matrix4().setPosition(x, 0.1, z)));
  scene.add(pools);
  const hour = new Date().getUTCHours() + new Date().getUTCMinutes() / 60;
  const clock = new URLSearchParams(location.search).has('night') || hour >= 18.4 || hour < 5.8 ? 1 : hour >= 16.8 ? (hour - 16.8) / 1.6 * 0.55 : 0;
  const day = new THREE.Color('#f3a8b8'), dusk = new THREE.Color('#c0609a'), night = new THREE.Color('#17133a');
  let dark = clock, powerCut = false;
  const light = (n) => {
    n < 0.5 ? scene.background.lerpColors(day, dusk, n * 2) : scene.background.lerpColors(dusk, night, (n - 0.5) * 2);
    scene.fog.color.copy(scene.background);
    sky.intensity = 1.5 - n * 1.1;
    sun.intensity = 2.3 - n * 2;
    headlights.visible = n > 0.35; headlights.material.opacity = n;
    pools.visible = n > 0.35 && !powerCut; pools.material.opacity = n;
  };
  light(dark);

  // ---- controls: drag anywhere, or the arrow keys ----
  const sound = createSound();
  const stick = $('stick'), knob = stick.firstElementChild, hint = $('hint'), horn = $('horn');
  const input = { x: 0, z: 0 }, keys = new Set();
  let finger = null, from = [0, 0], moved = false;
  const begin = () => { sound.wake(); if (!moved) { moved = true; hint.hidden = true; horn.hidden = false; } };
  canvas.addEventListener('pointerdown', (e) => {
    if (finger !== null) return;
    finger = e.pointerId; from = [e.clientX, e.clientY];
    canvas.setPointerCapture?.(e.pointerId);
    stick.style.left = `${e.clientX}px`; stick.style.top = `${e.clientY}px`; stick.hidden = false;
    knob.style.transform = '';
    list.hidden = true;
    begin();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== finger) return;
    let dx = e.clientX - from[0], dy = e.clientY - from[1];
    const d = Math.hypot(dx, dy), max = 46;
    if (d > max) { dx *= max / d; dy *= max / d; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    input.x = d < 8 ? 0 : dx / max; input.z = d < 8 ? 0 : dy / max;
  });
  const lift = (e) => { if (e.pointerId !== finger) return; finger = null; input.x = input.z = 0; stick.hidden = true; };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  const ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] };
  addEventListener('keydown', (e) => { if (ARROWS[e.code]) { keys.add(e.code); e.preventDefault(); begin(); } });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  horn.addEventListener('click', () => { sound.wake(); sound.horn(); for (const p of town.props) if (Math.hypot(p.mesh.position.x - car.x, p.mesh.position.z - car.z) < 5) { p.v.y = 5; p.awake = true; } });
  $('mute').addEventListener('click', (e) => {
    const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
    e.currentTarget.setAttribute('aria-pressed', String(on));
    sound.mute(on);
  });

  pick(chosen);

  // tap the car to hop; two fingers zoom
  let zoomBy = 1, pinch = 0, tap = null;
  const fingers = new Map();
  const ray = new THREE.Raycaster();
  const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  canvas.addEventListener('pointerdown', (e) => {
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) { pinch = spread(); input.x = input.z = 0; stick.hidden = true; finger = null; }
    tap = { x: e.clientX, y: e.clientY, at: performance.now() };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2 && pinch) { const now = spread(); zoomBy = THREE.MathUtils.clamp(zoomBy * pinch / (now || pinch), 0.6, 1.7); pinch = now; }
  });
  const gone = (e) => {
    fingers.delete(e.pointerId);
    if (!tap || e.type !== 'pointerup' || performance.now() - tap.at > 250 || Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 10) return;
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera({ x: (e.clientX - box.left) / box.width * 2 - 1, y: -(e.clientY - box.top) / box.height * 2 + 1 }, camera);
    if (ray.ray.distanceSqToPoint(body.position) < 9 && car.y < 0.05) { car.vy = 11; sound.found(); }
  };
  canvas.addEventListener('pointerup', gone);
  canvas.addEventListener('pointercancel', gone);
  // stop the browser selecting or magnifying the page while a finger drags
  for (const type of ['touchstart', 'touchmove']) canvas.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  for (const type of ['selectstart', 'contextmenu', 'dblclick']) root.addEventListener(type, (e) => e.preventDefault());

  // ---- map ----
  $('all').open = false;
  const drawMap = createMap($('map'), found, (p) => {
    Object.assign(car, { x: p.ring[0], z: p.ring[1], y: 0, vx: 0, vz: 0, vy: 0 });
    safe = [car.x, car.z]; sunk = 0; ramp = null;
    lookAt.set(car.x, 0, car.z);
    list.hidden = true; count.setAttribute('aria-expanded', 'false');
    begin();
  });
  $('map').removeAttribute('hidden');
  count.addEventListener('click', () => drawMap(car));

  // ---- stops ----
  const card = $('card');
  let here = null;
  const arrive = (stop) => {
    here = stop;
    card.hidden = !stop;
    if (powerCut !== (stop?.place.id === 'dumsor')) {
      powerCut = stop?.place.id === 'dumsor';
      if (powerCut) sound.off();
    }
    if (!stop) return;
    const p = stop.place;
    card.href = p.href.startsWith('http') ? p.href : `${base}${p.href}/`;
    card.querySelector('strong').textContent = p.name;
    card.querySelector('span').textContent = p.line;
    if (!found.has(p.id)) {
      found.add(p.id); store.set(found); tally(); sound.found(); burst();
      showGarage();
      const won = CARS.find((c) => c.need === found.size);
      if (won) { $('saved').textContent = `${won.name} unlocked. Tap ${found.size} / ${places.length}.`; setTimeout(() => { $('saved').textContent = ''; }, 4500); }
      if (found.size === places.length) for (let i = 1; i < 6; i++) setTimeout(burst, i * 350);
    }
  };

  // confetti, in the flag's colours
  const bits = Array.from({ length: 90 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.45), new THREE.MeshBasicMaterial({ color: ['#ce1126', '#fcd116', '#006b3f'][i % 3], side: THREE.DoubleSide }));
    m.visible = false; scene.add(m);
    return { m, v: new THREE.Vector3(), life: 0 };
  });
  function burst() {
    for (const b of bits) {
      b.life = 1.6 + Math.random();
      b.m.visible = true;
      b.m.position.set(car.x, 2, car.z);
      b.v.set((Math.random() - 0.5) * 11, 6 + Math.random() * 10, (Math.random() - 0.5) * 11);
    }
  }

  // ---- movement ----
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  let safe = [0, 30], sunk = 0;
  function drive(dt) {
    let ix = input.x, iz = input.z;
    for (const key of keys) { ix += ARROWS[key][0]; iz += ARROWS[key][1]; }
    const push = Math.min(1, Math.hypot(ix, iz));
    const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
    let forward = car.vx * fx + car.vz * fz;
    let side = car.vx * fz - car.vz * fx;
    const water = Math.abs(car.x) > ISLAND + 2.5 || Math.abs(car.z) > ISLAND + 2.5;
    if (water || car.y < 0) {
      if (!sunk) sound.splash();
      sunk += dt;
      car.y -= dt * 3; car.vx *= 0.95; car.vz *= 0.95;
      if (sunk > 1.2) { sunk = 0; Object.assign(car, { x: safe[0], z: safe[1], y: 6, vx: 0, vz: 0, vy: 0 }); }
    } else {
      let turn = 0;
      if (push > 0.05) {
        const want = Math.atan2(ix, iz);
        let off = wrap(want - car.heading);
        const back = Math.abs(off) > 2.45 && forward < 5; // pull hard backwards to reverse out
        if (back) off = wrap(want + Math.PI - car.heading);
        turn = THREE.MathUtils.clamp(off * 4, -1, 1);
        const rate = 3.3 * Math.min(1, 0.3 + Math.abs(forward) / 9);
        car.heading += Math.sign(off) * Math.min(Math.abs(off), rate * dt);
        const target = back ? -8 * push : top * push * Math.max(0.4, Math.cos(off));
        forward += THREE.MathUtils.clamp(target - forward, -34 * dt, 19 * dt);
      } else forward *= Math.exp(-1.6 * dt);
      side *= Math.exp(-5.5 * dt); // a little slide in the corners
      for (const w of wheels) { w.mesh.rotation.x += forward * dt * 3.4; if (w.front) w.hub.rotation.y = turn * 0.45; }
      tilt.rotation.z += (THREE.MathUtils.clamp(turn * forward * 0.006, -0.1, 0.1) - tilt.rotation.z) * Math.min(1, dt * 8);
      const nx = Math.sin(car.heading), nz = Math.cos(car.heading);
      car.vx = nx * forward + nz * side;
      car.vz = nz * forward - nx * side;
      jump(dt);
    }
    car.x += car.vx * dt; car.z += car.vz * dt;

    // walls: the taxi is two circles, nose and tail
    if (!sunk && car.y < 2) for (const end of [0.85, -0.85]) {
      const cx = car.x + Math.sin(car.heading) * end, cz = car.z + Math.cos(car.heading) * end;
      for (const [x, z, w, d] of town.walls) {
        const px = THREE.MathUtils.clamp(cx, x - w, x + w), pz = THREE.MathUtils.clamp(cz, z - d, z + d);
        let dx = cx - px, dz = cz - pz, gap = Math.hypot(dx, dz);
        if (gap >= 1) continue;
        if (!gap) { dx = car.x - x; dz = car.z - z; gap = Math.hypot(dx, dz) || 1; dx /= gap; dz /= gap; gap = 0; } else { dx /= gap; dz /= gap; }
        car.x += dx * (1 - gap); car.z += dz * (1 - gap);
        const into = car.vx * dx + car.vz * dz;
        if (into < 0) { car.vx -= dx * into * 1.35; car.vz -= dz * into * 1.35; if (into < -5) sound.bump(-into); }
      }
    }
    car.speed = Math.hypot(car.vx, car.vz);
    if (!sunk && Math.abs(car.x) < ISLAND - 8 && Math.abs(car.z) < ISLAND - 8 && car.speed < 12) safe = [car.x, car.z];
    body.position.set(car.x, car.y + (floats ? Math.sin(performance.now() / 300) * 0.15 : 0), car.z);
    body.rotation.y = car.heading;
    shadow.position.set(car.x, 0.08, car.z);
    shadow.rotation.z = car.heading;
    shadow.visible = !sunk;
    sound.drive(car.speed);
  }

  // up a ramp the taxi follows the slope; off the top it flies
  let ramp = null;
  function jump(dt) {
    const on = town.ramps.find((r) => Math.abs(car.x - r.x) <= 3.5 && Math.abs(car.z - r.z) < 2.6);
    const height = on ? ((car.x - on.x) * on.dir + 3.5) * 2 / 7 : 0;
    if (on && car.y <= height + 0.3 && car.y >= height - 0.7) {
      car.y = height; car.vy = 0; ramp = on;
    } else {
      if (on && car.y < height - 0.7) { // met the tall end or a side
        car.x -= car.vx * dt * 2; car.z -= car.vz * dt * 2; car.vx *= -0.3; car.vz *= -0.3;
      }
      if (ramp) { car.vy = Math.max(0, car.vx * ramp.dir) * 0.45; ramp = null; }
      if (car.y > 0 || car.vy > 0) { car.vy -= 28 * dt; car.y = Math.max(0, car.y + car.vy * dt); if (!car.y) { if (car.vy < -6) sound.bump(-car.vy); car.vy = 0; } }
    }
    tilt.rotation.x = ramp ? -0.27 * Math.sin(car.heading) * ramp.dir : THREE.MathUtils.clamp(-car.vy * 0.018, -0.25, 0.25);
  }

  function scatter(dt) {
    for (const p of town.props) {
      const at = p.mesh.position;
      const dx = at.x - car.x, dz = at.z - car.z, d = Math.hypot(dx, dz);
      if (d < p.r + 1.5 && Math.abs(at.y - car.y - 0.8) < p.h / 2 + 1 && car.speed > 0.8) {
        const k = car.speed * 0.55 + 2;
        p.v.set((dx / (d || 1)) * k + car.vx * 0.6, 2 + car.speed * 0.28, (dz / (d || 1)) * k + car.vz * 0.6);
        p.spin.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9);
        if (!p.awake) sound.bump(car.speed);
        p.awake = true;
        car.vx *= 0.97; car.vz *= 0.97;
      }
      if (!p.awake) continue;
      p.v.y -= 26 * dt;
      at.addScaledVector(p.v, dt);
      p.mesh.rotation.x += p.spin.x * dt; p.mesh.rotation.y += p.spin.y * dt; p.mesh.rotation.z += p.spin.z * dt;
      const floor = Math.abs(at.x) > ISLAND + 3 || Math.abs(at.z) > ISLAND + 3 ? -6 : Math.min(p.h, p.r * 2) / 2;
      if (at.y < floor) {
        at.y = floor;
        p.v.y = Math.abs(p.v.y) > 3 ? -p.v.y * 0.35 : 0;
        p.v.x *= 0.86; p.v.z *= 0.86; p.spin.multiplyScalar(0.8);
        if (p.v.lengthSq() < 0.1) p.awake = false;
      }
    }
  }

  // ---- loop ----
  const lookAt = new THREE.Vector3(car.x, 0, car.z);
  let reach = 1;
  const resize = () => {
    const w = root.clientWidth, h = root.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    reach = w < h ? 1.55 : 0.95;
  };
  addEventListener('resize', resize);
  resize();
  let last = performance.now(), slow = 0, time = 0;
  renderer.setAnimationLoop((now) => {
    const real = (now - last) / 1000;
    const dt = Math.min(0.05, real);
    last = now; time += dt;
    // weak phone: trade a little sharpness for smooth driving
    slow = real > 0.026 && real < 0.2 ? slow + 1 : Math.max(0, slow - 2);
    if (slow > 90 && sharp > 1) { sharp = Math.max(1, sharp - 0.35); renderer.setPixelRatio(sharp); resize(); slow = 0; }

    for (let i = 0; i < 2; i++) drive(dt / 2);
    scatter(dt);
    for (const step of town.live) step(time, car);

    const stop = town.rings.find((r) => Math.hypot(car.x - r.place.ring[0], car.z - r.place.ring[1]) < 4.4) || null;
    if (stop !== here && (!stop || car.speed < 14)) arrive(stop);
    for (const r of town.rings) {
      const done = found.has(r.place.id);
      r.ring.material.color.set(r === here ? '#fcd116' : done ? '#22c55e' : '#ffffff');
      r.ring.scale.setScalar(done ? 1 : 1 + Math.sin(time * 3) * 0.07);
    }
    const target = powerCut ? 1 : clock;
    if (Math.abs(target - dark) > 0.002) { dark += (target - dark) * Math.min(1, dt * 7); light(dark); }

    for (const b of bits) {
      if (b.life <= 0) continue;
      b.life -= dt;
      b.v.y -= 14 * dt; b.v.multiplyScalar(Math.exp(-1.3 * dt));
      b.m.position.addScaledVector(b.v, dt);
      b.m.rotation.x += dt * 7; b.m.rotation.y += dt * 5;
      b.m.visible = b.life > 0 && b.m.position.y > 0;
    }

    lookAt.lerp(new THREE.Vector3(car.x + car.vx * 0.28, car.y * 0.3, car.z + car.vz * 0.28 - 2), 1 - Math.exp(-5 * dt));
    const zoom = reach * zoomBy * (1 + car.speed * 0.008);
    camera.position.set(lookAt.x, lookAt.y + 31 * zoom, lookAt.z + 27 * zoom);
    camera.lookAt(lookAt);
    renderer.render(scene, camera);
    root.dataset.at = `${car.x.toFixed(1)},${car.z.toFixed(1)}`;
  });

  // ---- keep everything on the phone for offline play ----
  async function keepForOffline() {
    if (!('serviceWorker' in navigator)) return;
    const worker = (await navigator.serviceWorker.ready).active;
    const files = performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.includes('/_astro/') || n.includes('/drive/'));
    files.push(`${location.origin}${base}drive/town-v1.glb`);
    const channel = new MessageChannel();
    channel.port1.onmessage = (e) => {
      if (!e.data) return;
      $('saved').textContent = 'Saved. Plays offline.';
      setTimeout(() => { $('saved').textContent = ''; }, 4000);
    };
    worker?.postMessage({ keep: [...new Set(files)], page: location.origin + location.pathname }, [channel.port2]);
  }
}
