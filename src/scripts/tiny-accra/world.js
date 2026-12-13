// Builds one planet: ground, sea, road, houses, trees, landmarks and the trouble on the road.
import * as THREE from 'three';
import { makeTrack, rng, fbm, noise3, smooth } from './track.js';
import * as M from './models.js';

export const HALF = 6.2; // half the road's width

const UP = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _z = new THREE.Vector3(), _sc = new THREE.Vector3();

// Orient an object so +y is the planet's up and +z points along `fwd`.
export function orient(obj, pos, up, fwd) {
  _z.copy(fwd).addScaledVector(up, -fwd.dot(up)).normalize();
  _x.crossVectors(up, _z).normalize();
  obj.matrix.makeBasis(_x, up, _z).setPosition(pos);
  obj.matrixAutoUpdate = false;
  obj.matrixWorldNeedsUpdate = true;
}
function matrixAt(pos, up, fwd, scale, out) {
  _z.copy(fwd).addScaledVector(up, -fwd.dot(up)).normalize();
  _x.crossVectors(up, _z).normalize();
  out.makeBasis(_x.multiplyScalar(scale.x), _sc.copy(up).multiplyScalar(scale.y), _z.clone().multiplyScalar(scale.z)).setPosition(pos);
  return out;
}

function roadTexture(c) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 512;
  const x = cv.getContext('2d');
  x.fillStyle = c.road; x.fillRect(0, 0, 256, 512);
  const r = rng(5);
  const wear = x.createLinearGradient(0, 0, 256, 0); // the middle is worn lighter
  wear.addColorStop(0, 'rgba(0,0,0,0.18)'); wear.addColorStop(0.5, 'rgba(255,235,210,0.14)'); wear.addColorStop(1, 'rgba(0,0,0,0.18)');
  x.fillStyle = wear; x.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 5200; i++) { // grit and pebbles
    x.fillStyle = r() < 0.55 ? c.roadDark : r() < 0.5 ? '#f3e2c8' : '#5a3a28';
    x.globalAlpha = 0.25 + r() * 0.5;
    const s = 1 + r() * 2.5; x.fillRect(r() * 256, r() * 512, s, s);
  }
  for (let i = 0; i < 70; i++) { // big patches, lighter and darker, so the road reads at a distance
    const px = r() * 256, py = r() * 512, rad = 18 + r() * 50;
    const g = x.createRadialGradient(px, py, 0, px, py, rad);
    const tone = r() < 0.5 ? '90,45,25' : '235,200,160';
    g.addColorStop(0, `rgba(${tone},0.22)`); g.addColorStop(1, `rgba(${tone},0)`);
    x.globalAlpha = 1; x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }
  x.globalAlpha = 0.45; x.strokeStyle = c.roadDark; // wheel ruts
  for (const u of [70, 92, 160, 186]) { x.lineWidth = 7 + r() * 5; x.beginPath(); x.moveTo(u, 0); for (let v = 0; v <= 512; v += 32) x.lineTo(u + Math.sin(v / 60 + u) * 4, v); x.stroke(); }
  x.globalAlpha = 0.85; x.fillStyle = '#f4efe4'; x.fillRect(6, 0, 5, 512); x.fillRect(245, 0, 5, 512);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function kerbTexture(cols) {
  const cv = document.createElement('canvas'); cv.width = 16; cv.height = 96;
  const x = cv.getContext('2d');
  cols.forEach((col, i) => { x.fillStyle = col; x.fillRect(0, i * 32, 16, 32); });
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter;
  return t;
}

export function buildPlanet(cfg, quality) {
  const group = new THREE.Group();
  const R = cfg.R, c = cfg.colors, W = HALF;
  const track = makeTrack(R, cfg.shape);
  const L = track.L;
  const rand = rng(cfg.seed);
  const disposables = [];
  const keep = (x) => { disposables.push(x); return x; };
  const f = track.newFrame();

  // ----- where the sea is (Accra) -----
  let coastDir = null, coastS = 0;
  if (cfg.sea) {
    coastS = L * 0.62;
    track.frame(coastS, f);
    const a = (W + 26) / R;
    coastDir = f.n.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.b, Math.sin(a)).normalize();
  }
  const keepOut = []; // spots kept clear for landmarks: { dir, r }

  function ground(dir) {
    const d = track.distance(dir);
    const near = smooth(W + 2.5, W + 22, d);
    const n1 = fbm(dir.x * 2.2 + 7, dir.y * 2.2, dir.z * 2.2);
    let h = Math.pow(Math.max(0, n1 - 0.35), 1.6) * cfg.hills * 3.2 * near;
    h += (noise3(dir.x * 18, dir.y * 18, dir.z * 18) - 0.5) * 0.35 * near;
    let sea = 0;
    if (coastDir) {
      sea = smooth(0.62, 0.8, dir.dot(coastDir) + (n1 - 0.5) * 0.12) * smooth(W + 7, W + 16, d);
      h = h * (1 - sea) - 3.2 * sea;
    }
    return { h, d, sea, n1 };
  }

  // ----- ground -----
  const segW = quality.low ? 200 : 280, segH = quality.low ? 120 : 170;
  const sphere = keep(new THREE.SphereGeometry(R, segW, segH));
  const pos = sphere.attributes.position, col = new Float32Array(pos.count * 3);
  const dir = new THREE.Vector3(), cc = new THREE.Color(), tmpC = new THREE.Color();
  const grass = c.grass.map((x) => new THREE.Color(x)), earth = new THREE.Color(c.earth), sand = new THREE.Color(c.sand), shoulder = new THREE.Color(c.shoulder);
  for (let i = 0; i < pos.count; i++) {
    dir.fromBufferAttribute(pos, i).normalize();
    const g = ground(dir);
    pos.setXYZ(i, dir.x * (R + g.h), dir.y * (R + g.h), dir.z * (R + g.h));
    const v = noise3(dir.x * 9, dir.y * 9, dir.z * 9);
    cc.copy(grass[0]).lerp(grass[1], smooth(0.3, 0.7, g.n1)).lerp(grass[2], smooth(0.45, 0.8, v) * 0.6);
    cc.lerp(earth, smooth(0.66, 0.76, noise3(dir.x * 7 + 3, dir.y * 7, dir.z * 7)) * 0.6);
    cc.lerp(shoulder, 1 - smooth(W + 0.5, W + 3.5 + v * 2, g.d));
    if (coastDir) cc.lerp(sand, smooth(0.08, 0.35, g.sea + smooth(0.55, 0.62, dir.dot(coastDir)) * 0.5));
    tmpC.setRGB(0.92 + v * 0.16, 0.92 + v * 0.16, 0.92 + v * 0.16); cc.multiply(tmpC);
    col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b;
  }
  sphere.setAttribute('color', new THREE.BufferAttribute(col, 3));
  sphere.deleteAttribute('uv');
  sphere.computeVertexNormals();
  const groundMesh = new THREE.Mesh(sphere, keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })));
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  if (coastDir) {
    const water = new THREE.Mesh(keep(new THREE.SphereGeometry(R - 0.7, 120, 80)), keep(new THREE.MeshStandardMaterial({ color: c.water, roughness: 0.12, metalness: 0.05 })));
    group.add(water);
  }

  // ----- road and kerbs -----
  function ribbon(x0, x1, lift, vScale, uFrom = 0, uTo = 1) {
    const n = track.SAMPLES, P = new Float32Array((n + 1) * 2 * 3), U = new Float32Array((n + 1) * 2 * 2), idx = [];
    const p = new THREE.Vector3();
    for (let k = 0; k <= n; k++) {
      const s = (k % n) * track.step, sv = k * track.step;
      for (let j = 0; j < 2; j++) {
        track.point(s, j ? x1 : x0, lift, p);
        P.set([p.x, p.y, p.z], (k * 2 + j) * 3);
        U.set([j ? uTo : uFrom, sv / vScale], (k * 2 + j) * 2);
      }
      if (k < n) { const a = k * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  const roadTex = keep(roadTexture(c));
  const road = new THREE.Mesh(ribbon(-W, W, 0.09, 12), keep(new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.92 })));
  road.receiveShadow = true; group.add(road);
  const kerbTex = keep(kerbTexture(c.kerb));
  const kerbMat = keep(new THREE.MeshStandardMaterial({ map: kerbTex, roughness: 0.6 }));
  for (const side of [-1, 1]) {
    const k = new THREE.Mesh(ribbon(side * W, side * (W + 0.7), 0.16, 4.5), kerbMat);
    k.receiveShadow = true; group.add(k);
  }
  // start line
  {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 32;
    const x = cv.getContext('2d');
    for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#f4f1ea'; x.fillRect(i * 16, j * 16, 16, 16); }
    const tex = keep(new THREE.CanvasTexture(cv)); tex.colorSpace = THREE.SRGBColorSpace;
    const line = new THREE.Mesh(keep(new THREE.PlaneGeometry(W * 2, 1.6)), keep(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 })));
    line.geometry.rotateX(-Math.PI / 2);
    track.frame(0, f);
    orient(line, track.point(0, 0, 0.12), f.n, f.t); group.add(line);
  }

  // ----- landmarks -----
  const flatMat = keep(M.flat());
  const placeOnRoad = (mesh, s, x, y = 0, side = 0) => {
    track.frame(s, f);
    const p = track.point(s, x, y), up = p.clone().normalize();
    const fwd = side ? f.b.clone().multiplyScalar(side) : f.t.clone();
    orient(mesh, p, up, fwd);
    group.add(mesh);
    return mesh;
  };
  const arch = M.finishArch(W * 2, cfg.name);
  arch.traverse((o) => { if (o.isMesh) { o.castShadow = true; keep(o.geometry); keep(o.material); } });
  placeOnRoad(arch, 0, 0, 0);

  const addLandmark = (geo, s, x, side = 0, clear = 8) => {
    const mesh = new THREE.Mesh(keep(geo), flatMat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    placeOnRoad(mesh, s, x, 0, side);
    keepOut.push({ dir: track.point(s, x, 0).normalize(), r: clear });
    return mesh;
  };
  for (const id of cfg.landmarks) {
    if (id === 'gate') addLandmark(M.blackStarGate(W * 2), L * 0.3, 0, 0, 9);
    if (id === 'lighthouse') addLandmark(M.lighthouse(), coastS, W + 11, -1, 8);
    if (id === 'market') { addLandmark(M.marketStalls('#8c8f93', 6), L * 0.72, -(W + 4.5), -1, 9); addLandmark(M.marketStalls('#a44e2a', 5), L * 0.75, W + 4.5, 1, 8); }
    if (id === 'kejetia') { addLandmark(M.marketStalls('#2e8b57', 7), L * 0.78, -(W + 4.5), -1, 10); addLandmark(M.marketStalls('#2e8b57', 7), L * 0.78, W + 4.5, 1, 10); addLandmark(M.marketStalls('#2e8b57', 6), L * 0.81, W + 9, 1, 8); }
    if (id === 'mosque') addLandmark(M.mudMosque(), L * 0.55, -(W + 12), 1, 12);
    if (id === 'forest') {
      const kap = keep(M.kapok());
      for (let i = 0; i < 6; i++) {
        const s = L * 0.42 + i * 9;
        for (const side of [-1, 1]) {
          const m = new THREE.Mesh(kap, flatMat); m.castShadow = true;
          placeOnRoad(m, s + side * 3, side * (W + 2.6), 0, side);
          keepOut.push({ dir: track.point(s, side * (W + 2.6), 0).normalize(), r: 5 });
        }
        const canopy = new THREE.Mesh(keep(new THREE.IcosahedronGeometry(3.4, 1)), keep(new THREE.MeshStandardMaterial({ color: '#2f6e2a', roughness: 0.9, flatShading: true })));
        canopy.castShadow = true;
        const p = track.point(s + 1.5, 0, 10.6), up = p.clone().normalize();
        track.frame(s, f); orient(canopy, p, up, f.t); canopy.matrix.scale(new THREE.Vector3(1.7, 0.42, 1.1));
        group.add(canopy);
      }
    }
  }

  // ----- billboards: the ad spots -----
  const billboards = [];
  for (const [at, side] of [[0.12, 1], [0.38, -1], [0.58, 1], [0.86, -1]]) {
    const s = L * at, x = side * (W + 3.2);
    const b = M.billboard();
    b.traverse((o) => { if (o.isMesh) { o.castShadow = true; keep(o.geometry); keep(o.material); } });
    track.frame(s, f);
    const p = track.point(s, x, 0), up = p.clone().normalize();
    const face = f.t.clone().multiplyScalar(-1).addScaledVector(f.b, -side * 0.45).normalize();
    orient(b, p, up, face); group.add(b);
    keepOut.push({ dir: up.clone(), r: 5 });
    billboards.push({ s, side, mesh: b });
  }

  // ----- people watching from the roadside -----
  {
    const zones = [[-34, 30], [L * 0.3 - 14, 14], [L * 0.72 - 10, 18]];
    const spots = [];
    for (const [from, len] of zones) {
      for (let s = from; s < from + len; s += 0.9) for (const side of [-1, 1]) {
        if (rand() < 0.25) continue;
        spots.push({ s, x: side * (W + 1.4 + rand() * 2.6), side });
      }
      for (let s = from; s < from + len; s += 4) for (const side of [-1, 1]) keepOut.push({ dir: track.point(s, side * (W + 2.5), 0).normalize(), r: 2.6 });
    }
    const bodyG = keep(new THREE.CapsuleGeometry(0.22, 0.75, 3, 8)); bodyG.translate(0, 0.62, 0);
    const headG = keep(new THREE.SphereGeometry(0.15, 10, 8)); headG.translate(0, 1.36, 0);
    const legsG = keep(new THREE.CylinderGeometry(0.16, 0.13, 0.5, 6)); legsG.translate(0, 0.25, 0);
    const mat = keep(new THREE.MeshStandardMaterial({ roughness: 0.8 }));
    const bodies = new THREE.InstancedMesh(bodyG, mat, spots.length), heads = new THREE.InstancedMesh(headG, mat, spots.length), legs = new THREE.InstancedMesh(legsG, mat, spots.length);
    const shirts = ['#e8412f', '#fcd116', '#2a6cc4', '#f4f1ea', '#16a085', '#8e44ad', '#f28c28', '#c25c88', '#006b3f'];
    const skins = ['#5a3a26', '#6b4430', '#4a2f20', '#7a4e34', '#3f281c'];
    spots.forEach((sp, i) => {
      track.frame(sp.s, f);
      const p = track.point(sp.s, sp.x, 0.1), up = p.clone().normalize();
      const face = f.b.clone().multiplyScalar(-sp.side).addScaledVector(f.t, -0.6 + rand() * 0.5);
      const k = 0.92 + rand() * 0.2;
      matrixAt(p, up, face, new THREE.Vector3(k, k, k), _m);
      bodies.setMatrixAt(i, _m); heads.setMatrixAt(i, _m); legs.setMatrixAt(i, _m);
      bodies.setColorAt(i, new THREE.Color(shirts[Math.floor(rand() * shirts.length)]));
      heads.setColorAt(i, new THREE.Color(skins[Math.floor(rand() * skins.length)]));
      legs.setColorAt(i, new THREE.Color(rand() < 0.5 ? '#23262d' : '#3a4a6a'));
    });
    for (const m of [bodies, heads, legs]) { m.castShadow = true; group.add(m); }
  }

  // ----- trouble on the road -----
  const hazards = [];
  const pool = cfg.hazards.flatMap(([t, w]) => Array(w).fill(t));
  const geoCache = {};
  const geoFor = (key, make) => geoCache[key] || (geoCache[key] = keep(make()));
  let s = 90;
  let last = '';
  while (s < L - 45) {
    let type = pool[Math.floor(rand() * pool.length)];
    if (type === last) type = pool[Math.floor(rand() * pool.length)];
    last = type;
    const lane = () => (rand() * 2 - 1) * (W - 2.2);
    const hz = { type, s, x: 0, w: 1, len: 1, h: 0 };
    if (type === 'gutter') Object.assign(hz, { kind: 'jump', w: W + 1, len: 0.8, mesh: new THREE.Mesh(geoFor('gutter', () => M.gutter(W * 2 + 1.4)), flatMat) });
    if (type === 'log') Object.assign(hz, { kind: 'jump', w: W + 1, len: 0.4, h: 0.65, mesh: new THREE.Mesh(geoFor('log', () => M.log(W * 2)), flatMat) });
    if (type === 'pothole') Object.assign(hz, { kind: 'hole', x: lane(), w: 1.15, len: 1.0, mesh: new THREE.Mesh(geoFor('hole', () => M.hole(1.25)), flatMat) });
    if (type === 'puddle') Object.assign(hz, { kind: 'slow', x: lane(), w: 2.4, len: 1.4, mesh: new THREE.Mesh(geoFor('puddle', () => M.puddle(2.6, '#4f6466')), M.smoothMat({ roughness: 0.08 })) });
    if (type === 'sand') Object.assign(hz, { kind: 'slow', x: lane(), w: 3, len: 2.2, mesh: new THREE.Mesh(geoFor('sand', () => M.puddle(3.2, '#e6c590')), flatMat) });
    if (type === 'ramp') Object.assign(hz, { kind: 'ramp', x: lane(), w: 2, len: 1.6, mesh: new THREE.Mesh(geoFor('ramp', () => M.ramp(4)), flatMat) });
    if (type === 'pad') Object.assign(hz, { kind: 'pad', x: lane(), w: 1.7, len: 1.3, mesh: new THREE.Mesh(geoFor('pad', () => M.pad(3.4)), flatMat) });
    if (type === 'trotro') Object.assign(hz, { kind: 'mover', w: 2.35, len: 1.1, h: 2.4, speed: 6 + rand() * 2, mesh: new THREE.Mesh(geoFor('trotro' + (hazards.length % 2), () => M.trotro(hazards.length % 2 ? '#f2c230' : '#e9eef0')), flatMat) });
    if (type === 'okada' || type === 'moto') Object.assign(hz, { kind: 'mover', w: 0.75, len: 0.35, h: 1.8, speed: 9 + rand() * 3, mesh: new THREE.Mesh(geoFor('okada' + (hazards.length % 3), () => M.okada(['#2a6cc4', '#e8412f', '#16a085'][hazards.length % 3])), flatMat) });
    if (type === 'goat') Object.assign(hz, { kind: 'animal', x: lane(), w: 0.5, len: 0.3, h: 1.1, amp: 2 + rand() * 2.5, mesh: new THREE.Mesh(geoFor('goat', M.goat), flatMat) });
    if (type === 'chicken') Object.assign(hz, { kind: 'animal', x: lane(), w: 0.3, len: 0.3, h: 0.6, amp: 2.5 + rand() * 2, mesh: new THREE.Mesh(geoFor('chicken', M.chicken), flatMat) });
    if (type === 'cow') Object.assign(hz, { kind: 'animal', x: lane(), w: 1.0, len: 0.45, h: 1.9, amp: 1.5 + rand() * 1.5, mesh: new THREE.Mesh(geoFor('cow', M.cow), flatMat) });
    hz.phase = rand() * 100; hz.dir = rand() < 0.5 ? -1 : 1;
    hz.mesh.castShadow = hz.kind === 'mover' || hz.kind === 'animal' || hz.kind === 'ramp' || type === 'log';
    hz.mesh.receiveShadow = true;
    group.add(hz.mesh);
    // a group of animals or two holes sometimes
    hazards.push(hz);
    if ((type === 'pothole' || type === 'goat' || type === 'chicken') && rand() < 0.6) {
      const twin = { ...hz, x: hz.x > 0 ? hz.x - 4 - rand() * 2 : hz.x + 4 + rand() * 2, s: s + 3 + rand() * 4, phase: rand() * 100, mesh: new THREE.Mesh(hz.mesh.geometry, hz.mesh.material) };
      twin.mesh.castShadow = hz.mesh.castShadow; group.add(twin.mesh); hazards.push(twin);
    }
    if (type === 'ramp' && rand() < 0.6) { // a gutter after the ramp: jump it
      const g2 = { type: 'gutter', kind: 'jump', s: s + 9, x: 0, w: W + 1, len: 0.8, h: 0, mesh: new THREE.Mesh(geoFor('gutter', () => M.gutter(W * 2 + 1.4)), flatMat) };
      group.add(g2.mesh); hazards.push(g2); s += 8;
    }
    s += 30 + rand() * 18;
  }
  // keep the paths of crossing vehicles clear of houses and trees
  for (const hz of hazards) if (hz.kind === 'mover') for (let x = -(W + 16); x <= W + 16; x += 4) if (Math.abs(x) > W) keepOut.push({ dir: track.point(hz.s, x, 0).normalize(), r: 3.2 });
  // ----- scenery scattered over the planet -----
  const makers = {
    palm: () => M.palm(0.18 + rand() * 0.2), broad: () => M.broadTree(), kapok: () => M.kapok(), baobab: () => M.baobab(),
    shea: () => M.sheaTree(), bush: () => M.bush(c.grass[2]), rock: () => M.rock()
  };
  const free = (d, g, r) => {
    if (g.d < W + 2.5 + r) return false;
    if (g.sea > 0.02) return false;
    for (const k of keepOut) if (Math.acos(Math.min(1, k.dir.dot(d))) * R < k.r + r) return false;
    return true;
  };
  const randomDir = () => { const u = rand() * 2 - 1, a = rand() * Math.PI * 2, s = Math.sqrt(1 - u * u); return new THREE.Vector3(s * Math.cos(a), u, s * Math.sin(a)); };
  const nearTrackDir = (spread) => {
    const s = rand() * L, x = (rand() < 0.5 ? -1 : 1) * (W + 3 + Math.pow(rand(), 1.6) * spread);
    return track.point(s, x, 0).normalize();
  };
  const scale = (quality.low ? 0.6 : 1) * 1.7;
  for (const [type, count] of cfg.trees) {
    const geo = keep(makers[type]());
    const n = Math.round(count * scale);
    const inst = new THREE.InstancedMesh(geo, flatMat, n);
    let k = 0, tries = 0;
    const big = type === 'kapok' || type === 'baobab' ? 3 : 1;
    while (k < n && tries++ < n * 12) {
      const d = rand() < 0.7 ? nearTrackDir(46) : randomDir();
      const g = ground(d);
      if (!free(d, g, big)) continue;
      const sz = 0.75 + rand() * 0.6;
      const p = d.clone().multiplyScalar(R + g.h - 0.05);
      const yaw = new THREE.Vector3().randomDirection();
      matrixAt(p, d, yaw.lengthSq() > 0 ? yaw : UP, new THREE.Vector3(sz, sz * (0.85 + rand() * 0.3), sz), _m);
      inst.setMatrixAt(k++, _m);
    }
    inst.count = k;
    inst.castShadow = type !== 'bush' && type !== 'rock'; inst.receiveShadow = true;
    group.add(inst);
  }

  // houses, lined up with the road when they are near it
  {
    const H = cfg.houses, n = Math.round(H.count * scale);
    const hut = H.kind === 'hut';
    const body = keep(hut ? M.hutBody() : M.unitBox()), roof = keep(hut ? M.hutRoof() : M.slabRoof());
    const wallMat = keep(new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true }));
    const roofMat = keep(new THREE.MeshStandardMaterial({ roughness: 0.7, flatShading: true }));
    const iBody = new THREE.InstancedMesh(body, wallMat, n), iRoof = new THREE.InstancedMesh(roof, roofMat, n);
    const iWin = hut ? null : new THREE.InstancedMesh(keep(M.windows()), flatMat, n);
    let k = 0, tries = 0;
    while (k < n && tries++ < n * 14) {
      const near = rand() < 0.85;
      const d = near ? nearTrackDir(30) : randomDir();
      const g = ground(d);
      const w = hut ? 2.2 + rand() * 1.4 : 2.6 + rand() * 3, dep = hut ? w : 2.6 + rand() * 3;
      if (!free(d, g, Math.max(w, dep) * 0.6 + 0.6)) continue;
      if (g.h > 1.8) continue;
      const tall = hut ? w * 0.9 : (rand() < 0.75 ? 2.4 + rand() * 0.8 : 4.6 + rand() * 1.8);
      track.frame(track.nearest(d), f);
      const along = near || hut ? f.t : new THREE.Vector3().randomDirection();
      const p = d.clone().multiplyScalar(R + Math.min(g.h, 0.4) - 0.1);
      matrixAt(p, d, along, new THREE.Vector3(w, tall, dep), _m);
      iBody.setMatrixAt(k, _m); iRoof.setMatrixAt(k, _m); if (iWin) iWin.setMatrixAt(k, _m);
      iBody.setColorAt(k, new THREE.Color(H.walls[Math.floor(rand() * H.walls.length)]));
      iRoof.setColorAt(k, new THREE.Color(H.roofs[Math.floor(rand() * H.roofs.length)]));
      k++;
    }
    for (const m of [iBody, iRoof, iWin]) if (m) { m.count = k; m.castShadow = true; m.receiveShadow = true; group.add(m); }
  }

  // static ones are placed once
  for (const hz of hazards) {
    if (hz.kind === 'mover' || hz.kind === 'animal') continue;
    placeOnRoad(hz.mesh, hz.s, hz.x, 0.1);
  }
  // keep road bits that sit under these clear of scenery
  const p = new THREE.Vector3(), up = new THREE.Vector3(), fw = new THREE.Vector3();
  const X0 = W + 14;
  function update(time) {
    for (const hz of hazards) {
      if (hz.kind === 'mover') {
        const span = X0 * 2;
        const u = ((time * hz.speed + hz.phase * 7) % span + span) % span;
        hz.x = hz.dir * (u - X0);
        track.frame(hz.s, f);
        track.point(hz.s, hz.x, 0.1, p); up.copy(p).normalize();
        fw.copy(f.b).multiplyScalar(hz.dir);
        orient(hz.mesh, p, up, fw);
      } else if (hz.kind === 'animal') {
        const w = 0.45, k = Math.sin(time * w + hz.phase);
        const base = hz.base ?? (hz.base = hz.x);
        hz.x = Math.max(-W + 0.6, Math.min(W - 0.6, base + hz.amp * k));
        const moving = Math.cos(time * w + hz.phase);
        track.frame(hz.s, f);
        track.point(hz.s, hz.x, 0.1 + Math.abs(Math.sin(time * 9 + hz.phase)) * 0.05, p); up.copy(p).normalize();
        fw.copy(f.b).multiplyScalar(moving >= 0 ? 1 : -1).addScaledVector(f.t, 0.25);
        orient(hz.mesh, p, up, fw);
      }
    }
  }
  update(0);

  function dispose() {
    group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
    for (const d of disposables) d.dispose?.();
  }

  return { group, track, hazards, billboards, update, dispose, R, L, W, coastDir };
}
