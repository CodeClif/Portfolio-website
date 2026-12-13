// Builds one planet: ground, sea, the dirt track with its jumps, the rock tunnel, trees, grass,
// rocks, shops with painted signs, landmarks, and the traffic and animals that cross the road.
import * as THREE from 'three';
import { makeTrack, rng, fbm, noise3, smooth } from './track.js';
import { makeCourse } from './course.js';
import * as M from './models.js';
import { groundMaterial, rockMaterial, leafMaterial, leafDepth, signAtlas, SIGNS } from './look.js';

export const HALF = 6.2; // half the road's width

const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _z = new THREE.Vector3(), _y = new THREE.Vector3();

// Orient an object so +y is the planet's up and +z points along `fwd`.
export function orient(obj, pos, up, fwd) {
  _z.copy(fwd).addScaledVector(up, -fwd.dot(up)).normalize();
  _x.crossVectors(up, _z).normalize();
  obj.matrix.makeBasis(_x, up, _z).setPosition(pos);
  obj.matrixAutoUpdate = false;
  obj.matrixWorldNeedsUpdate = true;
}
function matrixAt(pos, up, fwd, sx, sy, sz, out) {
  _z.copy(fwd).addScaledVector(up, -fwd.dot(up)).normalize();
  _x.crossVectors(up, _z).normalize();
  return out.makeBasis(_x.multiplyScalar(sx), _y.copy(up).multiplyScalar(sy), _z.multiplyScalar(sz)).setPosition(pos);
}

function asphaltTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#4a4a4c'; x.fillRect(0, 0, 64, 512);
  for (let i = 0; i < 1600; i++) { x.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,.25)' : 'rgba(255,255,255,.12)'; x.fillRect(Math.random() * 64, Math.random() * 512, 1.5, 1.5); }
  x.fillStyle = '#e8c33a'; for (let v = 0; v < 512; v += 64) x.fillRect(30, v, 4, 36);
  x.fillStyle = 'rgba(240,240,235,.8)'; x.fillRect(2, 0, 3, 512); x.fillRect(59, 0, 3, 512);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function buildPlanet(cfg, quality, tex) {
  const group = new THREE.Group();
  const R = cfg.R, c = cfg.colors, W = HALF;
  const track = makeTrack(R, cfg.shape);
  const L = track.L;
  const rand = rng(cfg.seed);
  const course = makeCourse(L, cfg, rand);
  const gh = course.height;
  const disposables = [];
  const keep = (x) => { disposables.push(x); return x; };
  const f = track.newFrame();
  const amount = quality.low ? 0.6 : 1;

  // ----- the sea (Accra) -----
  let coastDir = null, coastS = 0;
  if (cfg.sea) {
    coastS = L * 0.64;
    track.frame(coastS, f);
    const a = (W + 30) / R;
    coastDir = f.n.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.b, Math.sin(a)).normalize();
  }
  const keepOut = []; // spots kept clear: { dir, r }
  const flatSpots = []; // where the ground is levelled (cross roads, tunnel hill)
  const crossings = course.spots.filter((sp) => sp.type === 'crossing');
  for (const cr of crossings) for (let x = -(W + 44); x <= W + 44; x += 4) flatSpots.push({ dir: track.point(cr.s, x, 0).normalize(), r: 6 });
  const outcrops = [];
  for (let i = 0; i < cfg.outcrops; i++) {
    const s = rand() * L, side = rand() < 0.5 ? -1 : 1, x = side * (W + 16 + rand() * 26);
    outcrops.push({ dir: track.point(s, x, 0).normalize(), size: 5 + rand() * 7 });
  }

  const angle = (a, b) => Math.acos(Math.min(1, a.dot(b))) * R;
  function ground(dir) {
    const d = track.distance(dir);
    let near = smooth(W + 4, W + 24, d);
    for (const fs of flatSpots) { const a = angle(fs.dir, dir); if (a < fs.r + 10) near = Math.min(near, smooth(fs.r, fs.r + 10, a)); }
    const n1 = fbm(dir.x * 2.2 + 7, dir.y * 2.2, dir.z * 2.2);
    let h = Math.pow(Math.max(0, n1 - 0.33), 1.5) * cfg.hills * 3.2 * near;
    h += (noise3(dir.x * 20, dir.y * 20, dir.z * 20) - 0.5) * 0.45 * near;
    let rock = smooth(0.6, 0.85, n1) * near * 0.9;
    for (const o of outcrops) { const a = angle(o.dir, dir); if (a < o.size * 2.4) { const k = (1 - smooth(o.size * 0.6, o.size * 2.4, a)) * near; h += k * o.size * 0.4; rock = Math.max(rock, k); } }
    let sea = 0;
    if (coastDir) {
      sea = smooth(0.6, 0.78, dir.dot(coastDir) + (n1 - 0.5) * 0.12) * smooth(W + 8, W + 18, d);
      h = h * (1 - sea) - 3.4 * sea;
    }
    return { h, d, sea, n1, rock };
  }

  // ----- ground -----
  const segW = quality.low ? 220 : 320, segH = quality.low ? 130 : 190;
  const sphere = keep(new THREE.SphereGeometry(R, segW, segH));
  const pos = sphere.attributes.position;
  const mixw = new Float32Array(pos.count * 3), shade = new Float32Array(pos.count);
  const dir = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    dir.fromBufferAttribute(pos, i).normalize();
    const g = ground(dir);
    const r = R + g.h - (g.d < W + 4.5 ? 0.12 : 0);
    pos.setXYZ(i, dir.x * r, dir.y * r, dir.z * r);
    const v = noise3(dir.x * 11, dir.y * 11, dir.z * 11);
    const dirt = Math.max(1 - smooth(W + 4, W + 7 + v * 4, g.d), smooth(0.66, 0.78, noise3(dir.x * 6 + 3, dir.y * 6, dir.z * 6)) * 0.85);
    const sand = coastDir ? smooth(0.06, 0.3, g.sea + smooth(0.55, 0.6, dir.dot(coastDir)) * 0.5) : 0;
    mixw[i * 3] = dirt; mixw[i * 3 + 1] = quality.low ? 0 : g.rock; mixw[i * 3 + 2] = sand;
    shade[i] = 0.82 + v * 0.3;
  }
  sphere.setAttribute('mixw', new THREE.BufferAttribute(mixw, 3));
  sphere.setAttribute('shade', new THREE.BufferAttribute(shade, 1));
  sphere.computeVertexNormals();
  const groundMesh = new THREE.Mesh(sphere, keep(groundMaterial(tex, c, quality)));
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  if (coastDir) {
    const water = new THREE.Mesh(keep(new THREE.SphereGeometry(R - 0.8, 140, 90)), keep(new THREE.MeshStandardMaterial({ color: c.water, roughness: 0.08, metalness: 0.1, normalMap: tex['rock-n'], normalScale: new THREE.Vector2(0.15, 0.15) })));
    water.material.normalMap.repeat.set(60, 30);
    group.add(water);
  }

  // ----- the dirt track: a raised strip with sloped sides, shaped by the jumps -----
  {
    const xs = [-(W + 5), -(W + 1.3), -W, -W * 0.5, 0, W * 0.5, W, W + 1.3, W + 5];
    const step = 0.3, n = Math.ceil(L / step), cols = xs.length;
    const P = new Float32Array((n + 1) * cols * 3), U = new Float32Array((n + 1) * cols * 2), C = new Float32Array((n + 1) * cols * 3), idx = [];
    const p = new THREE.Vector3();
    for (let k = 0; k <= n; k++) {
      const s = (k % n) * (L / n), sv = k * (L / n), h = gh(s);
      for (let j = 0; j < cols; j++) {
        const x = xs[j], ax = Math.abs(x);
        let y = h + 0.1;
        if (ax > W + 2) y = -0.22; else if (ax > W) y = h * 0.72 + 0.22;
        track.point(s, x, y, p);
        const o = (k * cols + j);
        P.set([p.x, p.y, p.z], o * 3);
        U.set([x / 4, sv / 4], o * 2);
        const dark = ax > W ? 0.78 : 0.96 + noise3(s * 0.08, x * 0.3, 1) * 0.1;
        C.set([dark, dark, dark], o * 3);
      }
      if (k < n) for (let j = 0; j < cols - 1; j++) { const a = k * cols + j; idx.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols); } // faces up
    }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const mat = keep(new THREE.MeshStandardMaterial({ map: tex.dirt, normalMap: tex['dirt-n'], normalScale: new THREE.Vector2(1.3, 1.3), roughness: 1, vertexColors: true, color: cfg.id === 'tamale' ? '#ffe2c8' : '#ffffff' }));
    const road = new THREE.Mesh(g, mat);
    road.receiveShadow = true; road.castShadow = true;
    group.add(road);
  }

  // start line
  {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 32;
    const x = cv.getContext('2d');
    for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#f4f1ea'; x.fillRect(i * 16, j * 16, 16, 16); }
    const t = keep(new THREE.CanvasTexture(cv)); t.colorSpace = THREE.SRGBColorSpace;
    const line = new THREE.Mesh(keep(new THREE.PlaneGeometry(W * 2, 1.4)), keep(new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 })));
    line.geometry.rotateX(-Math.PI / 2);
    track.frame(0, f);
    orient(line, track.point(0, 0, gh(0) + 0.13), f.n, f.t); line.receiveShadow = true; group.add(line);
  }

  const flatMat = keep(M.flat());
  const placeOnRoad = (mesh, s, x, y = 0, side = 0) => {
    track.frame(s, f);
    const p = track.point(s, x, y), up = p.clone().normalize();
    orient(mesh, p, up, side ? f.b.clone().multiplyScalar(side) : f.t.clone());
    group.add(mesh);
    return mesh;
  };

  // ----- rock tunnel -----
  const rockMat = keep(rockMaterial(tex));
  let tunnel = null;
  if (course.tunnel) {
    const { s0, s1 } = course.tunnel;
    tunnel = { s0, s1 };
    const segS = Math.ceil((s1 - s0) / 0.6), segA = 22;
    const P = [], U = [], idx = [];
    const p = new THREE.Vector3();
    for (let i = 0; i <= segS; i++) {
      const s = s0 + (i / segS) * (s1 - s0);
      const flare = 1 + Math.pow(Math.max(0, 1 - Math.min(i, segS - i) / 3), 2) * 0.35; // wider at the mouths
      for (let j = 0; j <= segA; j++) {
        const th = (j / segA) * Math.PI;
        const bump = (noise3(s * 0.25, th * 2.5, 3.1) - 0.5) * 1.6 + (noise3(s * 0.9, th * 7, 1.7) - 0.5) * 0.5;
        const rx = (W + 2.4 + bump) * flare, ry = (6.4 + bump) * flare;
        track.point(s, Math.cos(th) * rx, Math.sin(th) * ry + gh(s) - 0.3, p);
        P.push(p.x, p.y, p.z); U.push(th * 3, s / 3);
      }
    }
    for (let i = 0; i < segS; i++) for (let j = 0; j < segA; j++) { const a = i * (segA + 1) + j, b = a + segA + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const tm = keep(new THREE.MeshStandardMaterial({ map: tex.rock, normalMap: tex['rock-n'], roughness: 0.95, side: THREE.DoubleSide, color: '#b8a89a' }));
    const mesh = new THREE.Mesh(g, tm); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
    // a hill of boulders over it
    const geo = keep(M.rockGeo(4.2, 2));
    const n = Math.round((s1 - s0) / 3.2) * 2 + 8;
    const inst = new THREE.InstancedMesh(geo, rockMat, n);
    for (let i = 0; i < n; i++) {
      const s = s0 - 2 + rand() * (s1 - s0 + 4), side = i % 2 ? 1 : -1;
      const th = 0.25 + rand() * 1.1;
      const x = side * Math.cos(th) * (W + 6), y = Math.sin(th) * 7.5 - 1;
      const p2 = track.point(s, x, y), up = p2.clone().normalize();
      const sc = 3 + rand() * 3.5;
      matrixAt(p2, up, new THREE.Vector3().randomDirection(), sc, sc * (0.7 + rand() * 0.4), sc, _m);
      inst.setMatrixAt(i, _m);
    }
    inst.castShadow = true; inst.receiveShadow = true; group.add(inst);
    keepOut.push(...Array.from({ length: Math.ceil((s1 - s0) / 6) + 2 }, (_, k) => ({ dir: track.point(s0 - 6 + k * 6, 0, 0).normalize(), r: W + 9 })));
  }

  // ----- landmarks -----
  const arch = M.finishArch(W * 2 + 2, cfg.name);
  arch.traverse((o) => { if (o.isMesh) { o.castShadow = true; keep(o.geometry); keep(o.material); } });
  placeOnRoad(arch, 0, 0, gh(0));
  const addLandmark = (geo, s, x, side = 0, clear = 8) => {
    const mesh = new THREE.Mesh(keep(geo), flatMat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    placeOnRoad(mesh, s, x, 0, side);
    keepOut.push({ dir: track.point(s, x, 0).normalize(), r: clear });
    return mesh;
  };
  const freeFlat = (want) => { // a flat bit of road near `want`
    let s = want;
    for (let k = 0; k < 200; k++) { if (Math.abs(gh(s)) < 0.01 && Math.abs(gh(s - 8)) < 0.01 && Math.abs(gh(s + 8)) < 0.01 && !(tunnel && s > tunnel.s0 - 12 && s < tunnel.s1 + 12)) return s; s += 2; }
    return want;
  };
  for (const id of cfg.landmarks) {
    if (id === 'gate') addLandmark(M.blackStarGate(W * 2 + 2.5), freeFlat(L * 0.3), 0, 0, 9);
    if (id === 'lighthouse') addLandmark(M.lighthouse(), coastS, W + 13, -1, 8);
    if (id === 'market') { const s = freeFlat(L * 0.74); addLandmark(M.marketStalls('#8c8f93', 6), s, -(W + 5.5), -1, 9); addLandmark(M.marketStalls('#a44e2a', 5), s + 3, W + 5.5, 1, 8); }
    if (id === 'kejetia') { const s = freeFlat(L * 0.78); addLandmark(M.marketStalls('#2e8b57', 7), s, -(W + 5.5), -1, 10); addLandmark(M.marketStalls('#2e8b57', 7), s, W + 5.5, 1, 10); addLandmark(M.marketStalls('#2e8b57', 6), s + 4, W + 10, 1, 8); }
    if (id === 'mosque') addLandmark(M.mudMosque(), freeFlat(L * 0.56), -(W + 13), 1, 12);
  }

  // ----- billboards: the ad spots, by the big jumps where everyone looks -----
  const billboards = [];
  const lips = course.features.filter((ft) => ft.type !== 'rollers');
  const boardAt = lips.length >= 4 ? [0, 1, 2, 3].map((k) => lips[Math.floor((k + 0.5) * lips.length / 4)].lip) : [L * 0.12, L * 0.38, L * 0.58, L * 0.86];
  boardAt.forEach((s, k) => {
    const side = k % 2 ? -1 : 1, x = side * (W + 6.5);
    const b = M.billboard();
    b.traverse((o) => { if (o.isMesh) { o.castShadow = true; keep(o.geometry); keep(o.material); } });
    track.frame(s, f);
    const p = track.point(s + 6, x, 0), up = p.clone().normalize();
    orient(b, p, up, f.t.clone().multiplyScalar(-1).addScaledVector(f.b, -side * 0.5).normalize()); group.add(b);
    keepOut.push({ dir: up.clone(), r: 5 });
    billboards.push({ s, side, mesh: b });
  });

  // ----- people watching -----
  {
    const zones = [[-34, 30]];
    for (const ft of lips.slice(0, 4)) zones.push([ft.lip - 4, 12]);
    const spots = [];
    for (const [from, len] of zones) {
      for (let s = from; s < from + len; s += 0.9) for (const side of [-1, 1]) {
        if (rand() < 0.3) continue;
        spots.push({ s, x: side * (W + 2.4 + rand() * 2.6), side });
      }
      for (let s = from; s < from + len; s += 4) for (const side of [-1, 1]) keepOut.push({ dir: track.point(s, side * (W + 3.5), 0).normalize(), r: 2.6 });
    }
    const bodyG = keep(new THREE.CapsuleGeometry(0.22, 0.75, 3, 8)); bodyG.translate(0, 0.62, 0);
    const headG = keep(new THREE.SphereGeometry(0.15, 10, 8)); headG.translate(0, 1.36, 0);
    const legsG = keep(new THREE.CylinderGeometry(0.16, 0.13, 0.5, 6)); legsG.translate(0, 0.25, 0);
    const mat = keep(new THREE.MeshStandardMaterial({ roughness: 0.8 }));
    const parts = [bodyG, headG, legsG].map((g) => new THREE.InstancedMesh(g, mat, spots.length));
    const shirts = ['#e8412f', '#fcd116', '#2a6cc4', '#f4f1ea', '#16a085', '#8e44ad', '#f28c28', '#c25c88', '#006b3f'];
    const skins = ['#5a3a26', '#6b4430', '#4a2f20', '#7a4e34', '#3f281c'];
    spots.forEach((sp, i) => {
      track.frame(sp.s, f);
      const p = track.point(sp.s, sp.x, 0.05), up = p.clone().normalize();
      const face = f.b.clone().multiplyScalar(-sp.side).addScaledVector(f.t, -0.6 + rand() * 0.5);
      const k = 0.92 + rand() * 0.2;
      matrixAt(p, up, face, k, k, k, _m);
      parts.forEach((m) => m.setMatrixAt(i, _m));
      parts[0].setColorAt(i, new THREE.Color(shirts[Math.floor(rand() * shirts.length)]));
      parts[1].setColorAt(i, new THREE.Color(skins[Math.floor(rand() * skins.length)]));
      parts[2].setColorAt(i, new THREE.Color(rand() < 0.5 ? '#23262d' : '#3a4a6a'));
    });
    for (const m of parts) { m.castShadow = true; group.add(m); }
  }

  // ----- trouble on the road -----
  const hazards = [];
  const geoCache = {};
  const geoFor = (key, make) => geoCache[key] || (geoCache[key] = keep(make()));
  const asphalt = keep(asphaltTexture());
  for (const sp of course.spots) {
    const s = sp.s;
    if (sp.type === 'gutter') hazards.push({ type: 'gutter', kind: 'jump', s, x: 0, w: W + 1, len: 0.8, h: 0, mesh: placeOnRoad(new THREE.Mesh(geoFor('gutter', () => M.gutter(W * 2 + 2.6)), flatMat), s, 0, 0.1) });
    if (sp.type === 'log') hazards.push({ type: 'log', kind: 'jump', s, x: 0, w: W + 1, len: 0.4, h: 0.65, mesh: placeOnRoad(new THREE.Mesh(geoFor('log', () => M.log(W * 2 + 1)), flatMat), s, 0, 0.1) });
    if (sp.type === 'pothole') hazards.push({ type: 'pothole', kind: 'hole', s, x: sp.x, w: 1.15, len: 1.0, mesh: placeOnRoad(new THREE.Mesh(geoFor('hole', () => M.hole(1.25)), flatMat), s, sp.x, 0.12) });
    if (sp.type === 'puddle') hazards.push({ type: 'puddle', kind: 'slow', s, x: sp.x, w: 2.4, len: 1.4, mesh: placeOnRoad(new THREE.Mesh(geoFor('puddle', () => M.puddle(2.6, '#55686a')), keep(M.smoothMat({ roughness: 0.05 }))), s, sp.x, 0.12) });
    if (sp.type === 'sand') hazards.push({ type: 'sand', kind: 'slow', s, x: sp.x, w: 3, len: 2.2, mesh: placeOnRoad(new THREE.Mesh(geoFor('sand', () => M.puddle(3.2, '#e8c995')), flatMat), s, sp.x, 0.12) });
    if (sp.type === 'crossing') {
      // a tarred cross road with a line of traffic on it
      const span = W + 44, P = [], U = [], idx = [];
      const p = new THREE.Vector3();
      let k = 0;
      for (let x = -span; x <= span; x += 2, k++) {
        for (const ds of [-3.4, 3.4]) { track.point(s + ds, x, 0.14, p); P.push(p.x, p.y, p.z); U.push(ds > 0 ? 1 : 0, x / 8); }
        if (x > -span) { const a = (k - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      const g = keep(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
      g.setIndex(idx); g.computeVertexNormals();
      const road = new THREE.Mesh(g, keep(new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.85, side: THREE.DoubleSide })));
      road.receiveShadow = true; group.add(road);
      const dirSign = rand() < 0.5 ? -1 : 1, speed = 7 + rand() * 2.5, cars = 3 + Math.floor(rand() * 2), phase = rand() * 100;
      let off = 0;
      for (let i = 0; i < cars; i++) {
        const kind = cfg.traffic[Math.floor(rand() * cfg.traffic.length)];
        const sizes = { trotro: [2.35, 1.1, 2.4], taxi: [2.1, 0.9, 1.6], okada: [0.75, 0.35, 1.8], moto: [0.75, 0.35, 1.8] }[kind];
        const geo = kind === 'trotro' ? geoFor('trotro' + (i % 2), () => M.trotro(i % 2 ? '#f2c230' : '#e9eef0'))
          : kind === 'taxi' ? geoFor('taxi' + (i % 3), () => M.taxi(['#c8202a', '#2a6cc4', '#e9eef0'][i % 3]))
          : geoFor('okada' + (i % 3), () => M.okada(['#2a6cc4', '#e8412f', '#16a085'][i % 3]));
        const mesh = new THREE.Mesh(geo, flatMat); mesh.castShadow = true; group.add(mesh);
        hazards.push({ type: kind, kind: 'mover', s: s + (dirSign > 0 ? -1.4 : 1.4), x: 0, w: sizes[0], len: sizes[1], h: sizes[2], speed, dir: dirSign, phase: phase + off, span, mesh });
        off += sizes[0] * 2 + 7 + rand() * 9;
      }
    }
    if (sp.type === 'herd') {
      const kind = sp.animal, n = kind === 'cow' ? 3 : 5, dirSign = rand() < 0.5 ? -1 : 1, phase = rand() * 30;
      const size = { goat: [0.5, 0.3, 1.1], chicken: [0.3, 0.3, 0.6], cow: [1.0, 0.45, 1.9] }[kind];
      for (let i = 0; i < n; i++) {
        const mesh = new THREE.Mesh(geoFor(kind, M[kind]), flatMat); mesh.castShadow = true; group.add(mesh);
        hazards.push({ type: kind, kind: 'animal', s: s + (rand() - 0.5) * 1.6, x: 0, w: size[0], len: size[1], h: size[2], dir: dirSign, phase, lag: i * (kind === 'cow' ? 2.6 : 1.3), mesh });
      }
    }
  }
  for (const hz of hazards) if (hz.mesh) { hz.mesh.receiveShadow = true; if (hz.kind !== 'hole' && hz.kind !== 'slow') hz.mesh.castShadow = true; }

  // ----- scenery scattered over the planet -----
  const free = (d, g, r) => {
    if (g.d < W + 5 + r) return false;
    if (g.sea > 0.02) return false;
    for (const k of keepOut) if (angle(k.dir, d) < k.r + r) return false;
    for (const fs of flatSpots) if (angle(fs.dir, d) < 4.5 + r) return false;
    return true;
  };
  const randomDir = () => new THREE.Vector3().randomDirection();
  const nearTrackDir = (from, spread) => {
    const s = rand() * L, x = (rand() < 0.5 ? -1 : 1) * (W + from + Math.pow(rand(), 1.5) * spread);
    return track.point(s, x, 0).normalize();
  };
  const leafMat = keep(leafMaterial(tex)), depth = keep(leafDepth(tex));
  const barkMat = keep(new THREE.MeshStandardMaterial({ map: tex.bark, roughness: 0.95 }));
  const tint = { accra: '#ffffff', kumasi: '#e6f2dc', tamale: '#f4e2a8' }[cfg.id];
  for (const [type, count] of cfg.trees) {
    const variants = [0, 1, 2].map(() => M.plant(type, rand));
    const n = Math.round(count * amount / 3);
    variants.forEach((v) => {
      if (v.trunk) keep(v.trunk); if (v.leaves) keep(v.leaves);
      const trunk = v.trunk ? new THREE.InstancedMesh(v.trunk, barkMat, n) : null;
      const leaves = v.leaves ? new THREE.InstancedMesh(v.leaves, leafMat, n) : null;
      let k = 0, tries = 0;
      const big = type === 'baobab' || type === 'forest' ? 3 : 1;
      while (k < n && tries++ < n * 14) {
        const d = rand() < 0.72 ? nearTrackDir(type === 'bush' ? 1.5 : 3, 40) : randomDir();
        const g = ground(d);
        if (!free(d, g, big)) continue;
        if (g.rock > 0.6 && type !== 'bush') continue;
        const sz = 0.8 + rand() * 0.5;
        const p = d.clone().multiplyScalar(R + g.h - 0.1);
        matrixAt(p, d, new THREE.Vector3().randomDirection(), sz, sz * (0.85 + rand() * 0.3), sz, _m);
        trunk?.setMatrixAt(k, _m);
        if (leaves) { leaves.setMatrixAt(k, _m); const t = new THREE.Color(tint).multiplyScalar(0.82 + rand() * 0.3); leaves.setColorAt(k, t); }
        k++;
      }
      for (const m of [trunk, leaves]) if (m) { m.count = k; m.castShadow = true; m.receiveShadow = true; group.add(m); }
      if (leaves) leaves.customDepthMaterial = depth;
    });
  }
  // grass tufts along the road edges and around
  {
    const n = Math.round(cfg.tufts * amount);
    const mat = keep(new THREE.MeshStandardMaterial({ map: tex.tuft, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1 }));
    const inst = new THREE.InstancedMesh(keep(M.tuftGeo()), mat, n);
    const col = new THREE.Color(), base = new THREE.Color({ accra: '#d8f0b0', kumasi: '#b8e09a', tamale: '#f0d890' }[cfg.id]);
    let k = 0, tries = 0;
    while (k < n && tries++ < n * 6) {
      const d = rand() < 0.75 ? nearTrackDir(1.3, 16) : nearTrackDir(4, 60);
      const g = ground(d);
      if (g.sea > 0.01 || g.rock > 0.7) continue;
      let ok = true; for (const fs of flatSpots) if (angle(fs.dir, d) < 4) { ok = false; break; }
      if (!ok) continue;
      const sz = 0.6 + rand() * 0.9;
      matrixAt(d.clone().multiplyScalar(R + g.h - 0.12), d, new THREE.Vector3().randomDirection(), sz, sz * (0.7 + rand() * 0.7), sz, _m);
      inst.setMatrixAt(k, _m); inst.setColorAt(k, col.copy(base).multiplyScalar(0.75 + rand() * 0.4)); k++;
    }
    inst.count = k; inst.receiveShadow = true; group.add(inst);
  }
  // boulders and outcrops
  {
    const geos = [1.3, 2.7, 5.1].map((sd) => keep(M.rockGeo(sd, 2)));
    const lists = geos.map(() => []);
    for (const o of outcrops) {
      const cnt = 5 + Math.floor(rand() * 5);
      for (let i = 0; i < cnt; i++) {
        const d = o.dir.clone().addScaledVector(new THREE.Vector3().randomDirection(), (o.size * 0.9) / R).normalize();
        const g = ground(d); if (g.sea > 0.01) continue;
        const sc = o.size * (0.35 + rand() * 0.55);
        lists[i % 3].push(matrixAt(d.clone().multiplyScalar(R + g.h - sc * 0.3), d, new THREE.Vector3().randomDirection(), sc, sc * (0.6 + rand() * 0.6), sc, new THREE.Matrix4()));
      }
    }
    let k = 0, tries = 0;
    while (k < cfg.rocks * amount && tries++ < cfg.rocks * 10) {
      const d = rand() < 0.6 ? nearTrackDir(2, 30) : randomDir();
      const g = ground(d); if (!free(d, g, 1)) continue;
      const sc = 0.4 + Math.pow(rand(), 2) * 2.2;
      lists[k % 3].push(matrixAt(d.clone().multiplyScalar(R + g.h - sc * 0.25), d, new THREE.Vector3().randomDirection(), sc, sc * (0.6 + rand() * 0.5), sc, new THREE.Matrix4()));
      k++;
    }
    geos.forEach((g, i) => {
      const inst = new THREE.InstancedMesh(g, rockMat, Math.max(1, lists[i].length));
      lists[i].forEach((m, j) => inst.setMatrixAt(j, m)); inst.count = lists[i].length;
      inst.castShadow = true; inst.receiveShadow = true; group.add(inst);
    });
  }

  // houses and shops; the ones by the road get painted sign boards
  {
    const H = cfg.houses, n = Math.round(H.count * amount);
    const hut = H.kind === 'hut';
    const body = keep(hut ? M.hutBody() : M.unitBox()), roof = keep(hut ? M.hutRoof() : M.slabRoof());
    const wallMat = keep(new THREE.MeshStandardMaterial({ map: tex.plaster, roughness: 0.9 }));
    const roofMat = keep(new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: hut ? 0 : 0.3, flatShading: true }));
    const iBody = new THREE.InstancedMesh(body, wallMat, n), iRoof = new THREE.InstancedMesh(roof, roofMat, n);
    const iWin = hut ? null : new THREE.InstancedMesh(keep(M.windows()), flatMat, n);
    const signs = [];
    let k = 0, tries = 0;
    while (k < n && tries++ < n * 16) {
      const near = rand() < 0.75;
      const s = rand() * L, side = rand() < 0.5 ? -1 : 1;
      const w = hut ? 2.2 + rand() * 1.4 : 3 + rand() * 3, dep = hut ? w : 3 + rand() * 3;
      const off = near ? W + 6 + dep * 0.5 + rand() * 6 : W + 14 + rand() * 50;
      const d = track.point(s, side * off, 0).normalize();
      const g = ground(d);
      if (!free(d, g, Math.max(w, dep) * 0.6)) continue;
      if (g.h > 1.6) continue;
      const tall = hut ? w * 0.9 : (rand() < 0.7 ? 2.6 + rand() * 0.8 : 4.8 + rand() * 1.8);
      track.frame(s, f);
      const p = d.clone().multiplyScalar(R + Math.min(g.h, 0.3) - 0.1);
      matrixAt(p, d, f.t, w, tall, dep, _m);
      iBody.setMatrixAt(k, _m); iRoof.setMatrixAt(k, _m); iWin?.setMatrixAt(k, _m);
      iBody.setColorAt(k, new THREE.Color(H.walls[Math.floor(rand() * H.walls.length)]));
      iRoof.setColorAt(k, new THREE.Color(H.roofs[Math.floor(rand() * H.roofs.length)]));
      keepOut.push({ dir: d.clone(), r: Math.max(w, dep) * 0.55 });
      if (!hut && near && off < W + 14) {
        // the sign faces the road, above the shop front
        const face = f.b.clone().multiplyScalar(-side);
        const sp = p.clone().addScaledVector(face, w * 0.5 + 0.06).addScaledVector(d, Math.min(tall, 2.8) * 0.78);
        signs.push({ m: matrixAt(sp, d, face, 2.6, 1.22, 1, new THREE.Matrix4()), i: Math.floor(rand() * SIGNS.length) });
      }
      k++;
    }
    for (const m of [iBody, iRoof, iWin]) if (m) { m.count = k; m.castShadow = true; m.receiveShadow = true; group.add(m); }
    if (signs.length) {
      const plane = keep(new THREE.PlaneGeometry(1, 1));
      const which = new Float32Array(signs.length);
      const atlas = keep(signAtlas());
      const mat = keep(new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.7 }));
      mat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float sign;')
          .replace('#include <uv_vertex>', `#include <uv_vertex>
            float col = mod(sign, 4.0), row = floor(sign / 4.0);
            vMapUv = vec2((col * 256.0 + 4.0 + uv.x * 248.0) / 1024.0, 1.0 - (row * 256.0 + 186.0 - uv.y * 116.0) / 1024.0);`);
      };
      const inst = new THREE.InstancedMesh(plane, mat, signs.length);
      signs.forEach((sg, i) => { inst.setMatrixAt(i, sg.m); which[i] = sg.i; });
      plane.setAttribute('sign', new THREE.InstancedBufferAttribute(which, 1));
      inst.castShadow = false; inst.receiveShadow = true; group.add(inst);
    }
  }

  // ----- moving traffic and animals -----
  const p = new THREE.Vector3(), up = new THREE.Vector3(), fw = new THREE.Vector3();
  function moverX(hz, t) {
    const span = hz.span * 2;
    const u = ((t * hz.speed + hz.phase) % span + span) % span;
    return hz.dir * (u - hz.span);
  }
  function animalX(hz, t) {
    // the herd walks across, waits on the far side, and comes back
    const cycle = 26, u = ((t - hz.lag * 0.9 + hz.phase) % cycle + cycle) % cycle;
    const walk = Math.min(1, Math.max(0, (u - 2) / 10)) - Math.min(1, Math.max(0, (u - 15) / 10));
    return hz.dir * ((W + 6) - walk * (2 * W + 12)) + (hz.lag ? Math.sin(hz.lag * 7) * 0.6 : 0);
  }
  function update(time) {
    for (const hz of hazards) {
      if (hz.kind === 'mover') {
        hz.x = moverX(hz, time);
        track.frame(hz.s, f);
        track.point(hz.s, hz.x, 0.12, p); up.copy(p).normalize();
        orient(hz.mesh, p, up, fw.copy(f.b).multiplyScalar(hz.dir));
      } else if (hz.kind === 'animal') {
        const x0 = hz.x;
        hz.x = animalX(hz, time);
        const moving = Math.abs(hz.x - x0) > 1e-4;
        track.frame(hz.s, f);
        track.point(hz.s, hz.x, 0.12 + (moving ? Math.abs(Math.sin(time * 9 + hz.lag)) * 0.06 : 0), p); up.copy(p).normalize();
        if (moving) hz.face = hz.x > x0 ? 1 : -1;
        orient(hz.mesh, p, up, fw.copy(f.b).multiplyScalar(hz.face || 1).addScaledVector(f.t, 0.2));
      }
    }
  }
  update(0);

  function dispose() {
    group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
    for (const d of disposables) d.dispose?.();
  }

  return { group, track, course, hazards, billboards, update, dispose, R, L, W, coastDir, tunnel, moverX, animalX };
}
