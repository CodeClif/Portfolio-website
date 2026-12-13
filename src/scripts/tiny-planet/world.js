// Builds the tiny planet: dirt ground, the looping track with its jumps, the rock cave,
// the rock climb, a pond, clumps of trees, boulders, a cabin, a plane and birds.
import * as THREE from 'three';
import { makeTrack, rng, fbm, noise3, smooth } from './track.js';
import { makeCourse } from './course.js';
import * as M from './models.js';
import { groundMaterial, rockMaterial, leafMaterial, leafDepth } from './look.js';

export const HALF = 3.6; // half the track's width
export const PLANET = {
  R: 27,
  shape: { a1: 0.13, a2: 0.06, p1: 0.7, p2: 2.1 },
  colors: { grassTint: '#e2f0cf', sand: '#c79a6c', water: '#3f7f7a', skyTop: '#2c6cc2', skyHorizon: '#8cbbe6', fog: '#a9c9e6', sun: '#fff0d8', hemiSky: '#dcecff', hemiGround: '#6a4a2e', dust: '#b98a62' }
};

const _x = new THREE.Vector3(), _z = new THREE.Vector3(), _y = new THREE.Vector3();
export function orient(obj, pos, up, fwd) {
  _z.copy(fwd).addScaledVector(up, -fwd.dot(up)).normalize();
  _x.crossVectors(up, _z).normalize();
  obj.matrix.makeBasis(_x, up, _z).setPosition(pos);
  obj.matrixAutoUpdate = false;
  obj.matrixWorldNeedsUpdate = true;
}
function matrixAt(pos, up, fwd, sx, sy, sz, out = new THREE.Matrix4()) {
  _z.copy(fwd).addScaledVector(up, -fwd.dot(up)).normalize();
  _x.crossVectors(up, _z).normalize();
  return out.makeBasis(_x.multiplyScalar(sx), _y.copy(up).multiplyScalar(sy), _z.multiplyScalar(sz)).setPosition(pos);
}

export function buildPlanet(quality, tex) {
  const cfg = PLANET, c = cfg.colors, R = cfg.R, W = HALF;
  const group = new THREE.Group();
  const track = makeTrack(R, cfg.shape);
  const L = track.L;
  const course = makeCourse(L);
  const gh = course.height;
  const rand = rng(5);
  const disposables = [];
  const keep = (x) => { disposables.push(x); return x; };
  const f = track.newFrame();
  const amount = quality.low ? 0.65 : 1;
  const angle = (a, b) => Math.acos(Math.min(1, a.dot(b))) * R;

  // landmarks off the track
  const sideDir = (s, x) => track.point(s, x, 0).normalize();
  const pond = { dir: sideDir(course.features.find((ft) => ft.type === 'gap').pit0 + 3, W + 9), r: 5.2 };
  const spire = { dir: sideDir(course.rock.s0 + 6, -(W + 9)), r: 5 };
  const cab = { s: course.features.find((ft) => ft.type === 'box').s0 - 4, x: W + 5.5 };
  const keepOut = [{ dir: pond.dir, r: pond.r + 1.5 }, { dir: spire.dir, r: spire.r }, { dir: sideDir(cab.s, cab.x), r: 3 }];

  function ground(dir) {
    const d = track.distance(dir);
    const near = smooth(W + 1.5, W + 9, d);
    const n1 = fbm(dir.x * 2.4 + 3, dir.y * 2.4, dir.z * 2.4);
    let h = Math.pow(Math.max(0, n1 - 0.35), 1.4) * 4 * near;
    h += (noise3(dir.x * 14, dir.y * 14, dir.z * 14) - 0.5) * 0.4 * near;
    const pa = angle(pond.dir, dir);
    const inPond = 1 - smooth(pond.r * 0.6, pond.r + 1.2, pa);
    h = h * (1 - inPond) - 1.4 * inPond;
    const green = smooth(0.48, 0.62, fbm(dir.x * 3.1 + 9, dir.y * 3.1, dir.z * 3.1)) * near;
    return { h, d, near, green, pond: inPond };
  }

  // ----- ground -----
  const sphere = keep(new THREE.SphereGeometry(R, quality.low ? 160 : 220, quality.low ? 100 : 140));
  const pos = sphere.attributes.position;
  const mixw = new Float32Array(pos.count * 3), shade = new Float32Array(pos.count);
  const dir = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    dir.fromBufferAttribute(pos, i).normalize();
    const g = ground(dir);
    const r = R + g.h - (g.d < W + 2.8 ? 0.1 : 0);
    pos.setXYZ(i, dir.x * r, dir.y * r, dir.z * r);
    const v = noise3(dir.x * 9, dir.y * 9, dir.z * 9);
    mixw[i * 3] = 1 - g.green * 0.85; // mostly dirt, green where the trees grow
    mixw[i * 3 + 1] = 0;
    mixw[i * 3 + 2] = g.pond > 0.05 ? Math.min(1, g.pond * 2) : 0;
    shade[i] = 0.8 + v * 0.32;
  }
  sphere.setAttribute('mixw', new THREE.BufferAttribute(mixw, 3));
  sphere.setAttribute('shade', new THREE.BufferAttribute(shade, 1));
  sphere.computeVertexNormals();
  const groundMesh = new THREE.Mesh(sphere, keep(groundMaterial(tex, c, quality)));
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  // pond
  {
    const disk = new THREE.Mesh(keep(new THREE.CircleGeometry(pond.r + 0.4, 40)), keep(new THREE.MeshStandardMaterial({ color: c.water, roughness: 0.06, metalness: 0.15, transparent: true, opacity: 0.9 })));
    disk.geometry.rotateX(-Math.PI / 2);
    const p = pond.dir.clone().multiplyScalar(R - 0.75);
    orient(disk, p, pond.dir, new THREE.Vector3(0, 0, 1).cross(pond.dir).normalize());
    group.add(disk);
  }

  // ----- the track: raised dirt with sloped sides; rock on the climb -----
  function ribbon(sa, sb, mat) {
    const xs = [-(W + 3.2), -(W + 1.0), -W, -W * 0.5, 0, W * 0.5, W, W + 1.0, W + 3.2];
    const step = 0.2, n = Math.ceil((sb - sa) / step), cols = xs.length;
    const P = new Float32Array((n + 1) * cols * 3), U = new Float32Array((n + 1) * cols * 2), C = new Float32Array((n + 1) * cols * 3), idx = [];
    const p = new THREE.Vector3();
    for (let k = 0; k <= n; k++) {
      const s = sa + (k / n) * (sb - sa), h = course.base(s);
      for (let j = 0; j < cols; j++) {
        const x = xs[j], ax = Math.abs(x);
        let y = h + 0.08;
        if (ax > W + 1.5) y = -0.18; else if (ax > W) y = h * 0.75 + 0.16;
        track.point(s, x, y, p);
        const o = k * cols + j;
        P.set([p.x, p.y, p.z], o * 3);
        U.set([x / 3, s / 3], o * 2);
        const dark = ax > W ? 0.8 : 0.95 + noise3(s * 0.15, x * 0.4, 2) * 0.12;
        C.set([dark, dark, dark], o * 3);
      }
      if (k < n) for (let j = 0; j < cols - 1; j++) { const a = k * cols + j; idx.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols); }
    }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true; mesh.castShadow = true;
    group.add(mesh);
  }
  const dirtMat = keep(new THREE.MeshStandardMaterial({ map: tex.dirt, normalMap: tex['dirt-n'], normalScale: new THREE.Vector2(1.2, 1.2), roughness: 1, vertexColors: true, color: '#f3d2b8' }));
  const rockRoad = keep(new THREE.MeshStandardMaterial({ map: tex.rock, normalMap: tex['rock-n'], roughness: 0.95, vertexColors: true, color: '#d8ccc0' }));
  const r0 = course.rock.s0 - 1, r1 = course.rock.s1 + 1;
  ribbon(r1, r0 + L, dirtMat);
  ribbon(r0, r1, rockRoad);

  // side kickers: wooden ramps
  const woodMat = keep(M.flat());
  for (const k of course.kickers) {
    const K = course.kicker;
    const mesh = new THREE.Mesh(keep(M.ramp(K.half * 2, K.len, K.h, '#8a6440')), woodMat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    track.frame(k.s + K.len / 2, f);
    orient(mesh, track.point(k.s + K.len / 2, k.x, 0.05), track.point(k.s + K.len / 2, k.x, 0).normalize(), f.t);
    group.add(mesh);
  }

  // ----- rock: the cave, the hill over it, the climb, the spire -----
  const rockMat = keep(rockMaterial(tex));
  const rockGeos = [1.3, 2.7, 5.1].map((sd) => keep(M.rockGeo(sd, 3)));
  const rockLists = [[], [], []];
  const addRock = (p, up, sc, squash = 0.8) => rockLists[rockLists[0].length % 3 === 0 ? 0 : (rockLists[1].length <= rockLists[2].length ? 1 : 2)].push(matrixAt(p, up, new THREE.Vector3().randomDirection(), sc, sc * squash, sc));
  const tunnel = course.tunnel;
  {
    const { s0, s1 } = tunnel;
    const segS = Math.ceil((s1 - s0) / 0.4), segA = 24;
    const P = [], U = [], idx = [];
    const p = new THREE.Vector3();
    for (let i = 0; i <= segS; i++) {
      const s = s0 + (i / segS) * (s1 - s0);
      const flare = 1 + Math.pow(Math.max(0, 1 - Math.min(i, segS - i) / 4), 2) * 0.4;
      for (let j = 0; j <= segA; j++) {
        const th = (j / segA) * Math.PI;
        const bump = (noise3(s * 0.4, th * 2.5, 3.1) - 0.5) * 1.0 + (noise3(s * 1.3, th * 7, 1.7) - 0.5) * 0.35;
        track.point(s, Math.cos(th) * (W + 3.0 + bump) * flare, Math.sin(th) * (7.2 + bump * 1.2) * flare + course.base(s) - 0.25, p);
        P.push(p.x, p.y, p.z); U.push(th * 2.2, s / 2.5);
      }
    }
    for (let i = 0; i < segS; i++) for (let j = 0; j < segA; j++) { const a = i * (segA + 1) + j, b = a + segA + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, keep(new THREE.MeshStandardMaterial({ map: tex.rock, normalMap: tex['rock-n'], roughness: 0.95, side: THREE.DoubleSide, color: '#b9aea4' })));
    mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
    // the rock hill the cave goes through
    for (let s = s0 - 1; s < s1 + 1; s += 1.7) for (const side of [-1, 1]) {
      const th = 0.35 + rand() * 0.9;
      const p2 = track.point(s, side * Math.cos(th) * (W + 5.6), Math.sin(th) * 7.6 - 1.2);
      addRock(p2, p2.clone().normalize(), 2.2 + rand() * 1.6, 0.7);
    }
    for (let s = s0 + 2; s < s1 - 2; s += 3.4) { const p2 = track.point(s, (rand() - 0.5) * 4, 8.4 + rand() * 0.6); addRock(p2, p2.clone().normalize(), 2.6 + rand() * 1.2, 0.5); }
    for (let k = 0; k < Math.ceil((s1 - s0) / 4) + 2; k++) keepOut.push({ dir: track.point(s0 - 3 + k * 4, 0, 0).normalize(), r: W + 10 });
  }
  // rock walls along the climb, and the spire
  for (let s = course.rock.s0; s < course.rock.s1; s += 2) for (const side of [-1, 1]) {
    if (rand() < 0.35) continue;
    const p2 = track.point(s, side * (W + 2.6 + rand() * 1.5), course.base(s) * 0.6 - 0.6);
    addRock(p2, p2.clone().normalize(), 1.2 + rand() * 1.6, 0.8);
  }
  for (let k = 0; k < 6; k++) keepOut.push({ dir: track.point(course.rock.s0 + k * 5, 0, 0).normalize(), r: W + 4 });
  {
    const up = spire.dir, side = new THREE.Vector3(1, 0, 0).cross(up).normalize();
    const base = up.clone().multiplyScalar(R - 0.6);
    addRock(base, up, 4.6, 1.1);
    addRock(base.clone().addScaledVector(up, 4.2).addScaledVector(side, 0.6), up, 3.4, 1.4);
    addRock(base.clone().addScaledVector(up, 8).addScaledVector(side, -0.4), up, 2.2, 1.6);
    addRock(base.clone().addScaledVector(side, 3.4), up, 2.4, 0.9);
  }
  rockGeos.forEach((g, i) => {
    const inst = new THREE.InstancedMesh(g, rockMat, Math.max(1, rockLists[i].length));
    rockLists[i].forEach((m, j) => inst.setMatrixAt(j, m)); inst.count = rockLists[i].length;
    inst.castShadow = true; inst.receiveShadow = true; group.add(inst);
  });

  // cabin
  {
    const mesh = new THREE.Mesh(keep(M.cabin()), woodMat); mesh.castShadow = true; mesh.receiveShadow = true;
    track.frame(cab.s, f);
    const p = track.point(cab.s, cab.x, 0), up = p.clone().normalize();
    orient(mesh, p.addScaledVector(up, -0.1), up, f.b.clone().multiplyScalar(-1)); group.add(mesh);
  }

  // ----- trees in clumps, bushes, grass -----
  const free = (d, g, r) => {
    if (g.d < W + 2.6 + r) return false;
    if (g.pond > 0.05) return false;
    for (const k of keepOut) if (angle(k.dir, d) < k.r + r) return false;
    return true;
  };
  const clumps = [];
  for (let i = 0; i < 24; i++) {
    for (let t = 0; t < 40; t++) {
      const s = rand() * L, x = (rand() < 0.5 ? -1 : 1) * (W + 5 + rand() * 9);
      const d = track.point(s, x, 0).normalize();
      if (free(d, ground(d), 3) && clumps.every((cl) => angle(cl, d) > 6)) { clumps.push(d); break; }
    }
  }
  for (let i = 0; i < 4; i++) clumps.push(new THREE.Vector3().randomDirection());
  const leafMat = keep(leafMaterial(tex)), depth = keep(leafDepth(tex));
  const barkMat = keep(new THREE.MeshStandardMaterial({ map: tex.bark, roughness: 0.95 }));
  const tints = [new THREE.Color('#ffffff'), new THREE.Color('#e8f4d8'), new THREE.Color('#f6f0c8')];
  for (const [type, count, scale] of [['forest', 110, 0.62], ['tropical', 150, 0.8], ['bush', 220, 0.9]]) {
    const variants = [0, 1, 2].map(() => M.plant(type, rand));
    const n = Math.round(count * amount / 3);
    variants.forEach((v) => {
      if (v.trunk) keep(v.trunk);
      if (v.leaves) keep(v.leaves);
      const trunk = v.trunk ? new THREE.InstancedMesh(v.trunk, barkMat, n) : null;
      const leaves = v.leaves ? new THREE.InstancedMesh(v.leaves, leafMat, n) : null;
      let k = 0, tries = 0;
      while (k < n && tries++ < n * 30) {
        const cl = clumps[Math.floor(rand() * clumps.length)];
        const spread = type === 'bush' ? 7 : 5;
        const d = cl.clone().addScaledVector(new THREE.Vector3().randomDirection(), (rand() * spread) / R).normalize();
        const g = ground(d);
        if (!free(d, g, type === 'bush' ? 0.3 : 1.2)) continue;
        const sz = scale * (0.75 + rand() * 0.5);
        const p = d.clone().multiplyScalar(R + g.h - 0.1);
        const m = matrixAt(p, d, new THREE.Vector3().randomDirection(), sz, sz * (0.85 + rand() * 0.3), sz);
        trunk?.setMatrixAt(k, m);
        if (leaves) { leaves.setMatrixAt(k, m); leaves.setColorAt(k, tints[k % 3].clone().multiplyScalar(0.8 + rand() * 0.3)); }
        k++;
      }
      for (const m of [trunk, leaves]) if (m) { m.count = k; m.castShadow = true; m.receiveShadow = true; group.add(m); }
      if (leaves) leaves.customDepthMaterial = depth;
    });
  }
  {
    const n = Math.round(2600 * amount);
    const mat = keep(new THREE.MeshStandardMaterial({ map: tex.tuft, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1 }));
    const inst = new THREE.InstancedMesh(keep(M.tuftGeo()), mat, n);
    const col = new THREE.Color(), base = new THREE.Color('#c8dc98');
    let k = 0, tries = 0;
    while (k < n && tries++ < n * 6) {
      const d = rand() < 0.5 ? track.point(rand() * L, (rand() < 0.5 ? -1 : 1) * (W + 1.6 + rand() * 4), 0).normalize() : clumps[Math.floor(rand() * clumps.length)].clone().addScaledVector(new THREE.Vector3().randomDirection(), (rand() * 9) / R).normalize();
      const g = ground(d);
      if (g.pond > 0.2 || g.d < W + 1.5) continue;
      let ok = true; for (const ko of keepOut.slice(1)) if (angle(ko.dir, d) < ko.r - 1) { ok = false; break; }
      if (!ok) continue;
      const sz = 0.45 + rand() * 0.6;
      inst.setMatrixAt(k, matrixAt(d.clone().multiplyScalar(R + g.h - 0.1), d, new THREE.Vector3().randomDirection(), sz, sz * (0.7 + rand() * 0.7), sz));
      inst.setColorAt(k, col.copy(base).multiplyScalar(0.7 + rand() * 0.45)); k++;
    }
    inst.count = k; inst.receiveShadow = true; group.add(inst);
  }

  // ----- the plane and the birds going round -----
  const planeMesh = new THREE.Mesh(keep(M.plane()), keep(M.flat({ roughness: 0.5 })));
  planeMesh.castShadow = true; group.add(planeMesh);
  const birdMat = keep(new THREE.MeshBasicMaterial({ color: '#2a2a2e', side: THREE.DoubleSide }));
  const birds = Array.from({ length: 7 }, (_, i) => { const b = new THREE.Mesh(keep(M.bird()), birdMat); b.scale.setScalar(0.55); group.add(b); return { b, k: i }; });
  const axisP = new THREE.Vector3(0.3, 1, 0.2).normalize(), axisB = new THREE.Vector3(-0.6, 0.2, 1).normalize();
  const q = new THREE.Quaternion(), p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), up = new THREE.Vector3();
  const startP = new THREE.Vector3().crossVectors(axisP, new THREE.Vector3(1, 0, 0)).normalize().multiplyScalar(R + 17);
  const startB = new THREE.Vector3().crossVectors(axisB, new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(R + 9);
  function update(time) {
    p0.copy(startP).applyQuaternion(q.setFromAxisAngle(axisP, time * 0.11));
    p1.copy(startP).applyQuaternion(q.setFromAxisAngle(axisP, time * 0.11 + 0.02));
    orient(planeMesh, p0, up.copy(p0).normalize(), p1.sub(p0));
    for (const { b, k } of birds) {
      const a = time * 0.16 + k * 0.035 + Math.sin(k * 3.1) * 0.02;
      p0.copy(startB).applyQuaternion(q.setFromAxisAngle(axisB, a));
      p0.addScaledVector(axisB, Math.sin(k * 1.7) * 1.4);
      p1.copy(startB).applyQuaternion(q.setFromAxisAngle(axisB, a + 0.02));
      b.position.copy(p0); b.up.copy(p0).normalize(); b.lookAt(p1);
      b.scale.y = 0.55 * (0.4 + Math.abs(Math.sin(time * 8 + k)));
    }
  }
  update(0);

  function dispose() {
    group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
    for (const d of disposables) d.dispose?.();
  }
  return { group, track, course, R, L, W, tunnel, rock: course.rock, update, dispose };
}
