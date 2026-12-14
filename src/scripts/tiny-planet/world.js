// Builds the tiny planet: a smooth red-brown clay ball with a lighter dirt track sculpted into
// big box jumps, a rock cave you can ride up the walls of, a pond with a fence, a big pale rock
// you climb and launch off, a rock spire, dense tropical trees, a cabin, a tent, a plane, birds and bats.
import * as THREE from 'three';
import { makeTrack, rng, fbm, noise3, smooth } from './track.js';
import { makeCourse } from './course.js';
import * as M from './models.js';
import { groundMaterial, leafMaterial, leafDepth } from './look.js';

export const HALF = 3.6; // half the track's width
export const TUBE = 4.8; // radius of the cave
export const PLANET = {
  R: 29,
  shape: { a1: 0.12, a2: 0.05, p1: 0.7, p2: 2.1 },
  colors: { clay: '#a95a33', green: '#e9f5c6', sand: '#b9946a', water: '#4d8c86', skyTop: '#2468c4', skyHorizon: '#8fbde9', fog: '#a9cbe9', sun: '#fff2dc', hemiSky: '#e2efff', hemiGround: '#7a4a2a', dust: '#c9946a' }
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
  const tunnel = course.tunnel, rockZone = course.rock;
  const gapF = course.features.find((ft) => ft.type === 'gap');
  const boxF = course.features.find((ft) => ft.type === 'box');

  // where things go, off the track
  const sideDir = (s, x) => track.point(s, x, 0).normalize();
  const pond = { dir: sideDir(gapF.pit0 + 2, W + 8.5), r: 5 };
  const spire = { dir: sideDir(rockZone.s0 + 9, -(W + 10)), r: 5.5 };
  const camp = { s: boxF.s0 - 5, x: W + 6 };
  const keepOut = [{ dir: pond.dir, r: pond.r + 2 }, { dir: spire.dir, r: spire.r + 1 }, { dir: sideDir(camp.s, camp.x), r: 4.5 }];
  for (let k = 0; k < Math.ceil((tunnel.s1 - tunnel.s0) / 4) + 4; k++) keepOut.push({ dir: track.point(tunnel.s0 - 6 + k * 4, 0, 0).normalize(), r: W + 8 });
  for (let k = 0; k < 8; k++) keepOut.push({ dir: track.point(rockZone.s0 + k * 4, 0, 0).normalize(), r: W + 6 });

  // clumps of jungle: mostly on the two sides of the planet, away from the track
  const clumps = [];
  for (let i = 0; i < 30 && clumps.length < 26; i++) {
    for (let t = 0; t < 60; t++) {
      const s = rand() * L, x = (rand() < 0.5 ? -1 : 1) * (W + 5 + rand() * 16);
      const d = track.point(s, x, 0).normalize();
      if (track.distance(d) < W + 4) continue;
      if (keepOut.some((k) => angle(k.dir, d) < k.r + 2)) continue;
      if (clumps.some((cl) => angle(cl, d) < 6)) continue;
      clumps.push(d); break;
    }
  }
  const nearClump = (d) => { let m = 1e9; for (const cl of clumps) m = Math.min(m, angle(cl, d)); return m; };

  function ground(dir) {
    const d = track.distance(dir);
    const near = smooth(W + 0.5, W + 7, d);
    const n1 = fbm(dir.x * 2.2 + 3, dir.y * 2.2, dir.z * 2.2);
    let h = (Math.pow(Math.max(0, n1 - 0.3), 1.3) * 3.2 + (noise3(dir.x * 9, dir.y * 9, dir.z * 9) - 0.5) * 0.6) * near;
    const pa = angle(pond.dir, dir);
    const inPond = 1 - smooth(pond.r * 0.7, pond.r + 1.0, pa);
    h = h * (1 - inPond) - 1.3 * inPond;
    const green = (1 - smooth(4, 9, nearClump(dir))) * near;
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
    const r = R + g.h - (g.d < W + 1 ? 0.15 : 0);
    pos.setXYZ(i, dir.x * r, dir.y * r, dir.z * r);
    const v = noise3(dir.x * 5, dir.y * 5, dir.z * 5);
    mixw[i * 3] = 0; mixw[i * 3 + 1] = g.green; mixw[i * 3 + 2] = Math.min(1, g.pond * 2);
    shade[i] = 0.86 + v * 0.24;
  }
  sphere.setAttribute('mixw', new THREE.BufferAttribute(mixw, 3));
  sphere.setAttribute('shade', new THREE.BufferAttribute(shade, 1));
  sphere.computeVertexNormals();
  const groundMesh = new THREE.Mesh(sphere, keep(groundMaterial(tex, c)));
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  // ----- the track: lighter dirt, cut into blocks with steep sides -----
  const trackMat = keep(new THREE.MeshStandardMaterial({ map: tex.track, roughness: 1, vertexColors: true }));
  const paleRock = keep(new THREE.MeshStandardMaterial({ map: tex.clay, normalMap: tex['rock-n'], normalScale: new THREE.Vector2(0.25, 0.25), roughness: 0.95, vertexColors: true, color: '#e6ddd0' }));
  function ribbon(sa, sb, mat, wall = 0.35) {
    const xs = [-(W + wall), -W, -W * 0.5, 0, W * 0.5, W, W + wall];
    const step = 0.2, n = Math.ceil((sb - sa) / step), cols = xs.length;
    const P = new Float32Array((n + 1) * cols * 3), U = new Float32Array((n + 1) * cols * 2), C = new Float32Array((n + 1) * cols * 3), idx = [];
    const p = new THREE.Vector3();
    for (let k = 0; k <= n; k++) {
      const s = sa + (k / n) * (sb - sa), h = gh(s);
      for (let j = 0; j < cols; j++) {
        const x = xs[j], outer = Math.abs(x) > W + 0.01;
        track.point(s, x, outer ? -0.3 : h + 0.06, p);
        const o = k * cols + j;
        P.set([p.x, p.y, p.z], o * 3);
        U.set([(x + W) / (2 * W), s / 6], o * 2);
        const sh = outer ? 0.72 : 1;
        C.set([sh, sh, sh], o * 3);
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
  ribbon(tunnel.s1, rockZone.s0, trackMat);
  ribbon(rockZone.s0, rockZone.s1, paleRock, 0.6);
  ribbon(rockZone.s1, tunnel.s0 + L, trackMat);

  // ----- the cave: a round tube you can ride up the sides of -----
  const caveMat = keep(new THREE.MeshStandardMaterial({ map: tex.clay, normalMap: tex['rock-n'], normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.95, color: '#a89c90' }));
  const rockMat = keep(new THREE.MeshStandardMaterial({ map: tex.clay, normalMap: tex['rock-n'], normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.95, color: '#ddd3c6' }));
  const darkRock = keep(new THREE.MeshStandardMaterial({ color: '#3a3430', roughness: 0.9 }));
  {
    const { s0, s1 } = tunnel;
    const segS = Math.ceil((s1 - s0) / 0.35), segA = 36;
    const P = [], U = [], idx = [];
    const p = new THREE.Vector3();
    for (let i = 0; i <= segS; i++) {
      const s = s0 + (i / segS) * (s1 - s0);
      const flare = 1 + Math.pow(Math.max(0, 1 - Math.min(i, segS - i) / 5), 2) * 0.5;
      for (let j = 0; j <= segA; j++) {
        const ph = (j / segA) * Math.PI * 2;
        const bump = ph > 0.5 && ph < Math.PI * 2 - 0.5 ? (noise3(s * 0.3, ph * 2, 1.1) - 0.5) * 0.9 : 0; // the floor stays smooth
        const r = (TUBE + bump) * (1 + (flare - 1) * smooth(0.5, 1.4, Math.min(ph, Math.PI * 2 - ph))); // mouths open up, floor stays put
        track.point(s, Math.sin(ph) * r, TUBE - Math.cos(ph) * r - 0.05, p);
        P.push(p.x, p.y, p.z); U.push(ph * 1.5, s / 3);
      }
    }
    for (let i = 0; i < segS; i++) for (let j = 0; j < segA; j++) { const a = i * (segA + 1) + j, b = a + segA + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, caveMat); mesh.receiveShadow = true; group.add(mesh);
    const outer = new THREE.Mesh(g, keep(new THREE.MeshStandardMaterial({ color: '#8a8078', side: THREE.BackSide }))); outer.castShadow = true; group.add(outer);
    // dark stones stuck in the walls
    const stone = keep(M.rockGeo(7.7, 1));
    const n = 60, st = new THREE.InstancedMesh(stone, darkRock, n);
    for (let i = 0; i < n; i++) {
      const s = s0 + 2 + rand() * (s1 - s0 - 4), ph = 0.9 + rand() * (Math.PI * 2 - 1.8);
      const pp = track.point(s, Math.sin(ph) * (TUBE - 0.05), TUBE - Math.cos(ph) * (TUBE - 0.05));
      const inward = track.point(s, 0, TUBE).sub(pp).normalize();
      const k = 0.25 + rand() * 0.35;
      st.setMatrixAt(i, matrixAt(pp, inward, new THREE.Vector3().randomDirection(), k * 1.4, k * 0.5, k));
    }
    group.add(st);
  }
  // pale rock all over the cave, the climb, and the spire
  const boulders = [keep(M.rockGeo(1.3, 3)), keep(M.rockGeo(2.7, 3)), keep(M.rockGeo(5.1, 3))];
  const lists = [[], [], []];
  let li = 0;
  const addRock = (p, up, sc, squash = 0.8) => { lists[li++ % 3].push(matrixAt(p, up, new THREE.Vector3().randomDirection(), sc, sc * squash, sc)); };
  for (let s = tunnel.s0 - 2; s < tunnel.s1 + 2; s += 2.4) for (const side of [-1, 1]) {
    const th = 0.25 + rand() * 1.1;
    const p2 = track.point(s, side * Math.cos(th) * (TUBE + 3.2), Math.sin(th) * (TUBE + 4.2) + 1.2);
    addRock(p2, p2.clone().normalize(), 3 + rand() * 2, 0.8);
  }
  for (let s = tunnel.s0 + 1; s < tunnel.s1 - 1; s += 3) { const p2 = track.point(s, (rand() - 0.5) * 3, TUBE * 2 + 0.6); addRock(p2, p2.clone().normalize(), 3.4 + rand() * 1.5, 0.55); }
  for (let s = rockZone.s0; s < rockZone.s1 - 6; s += 2.6) for (const side of [-1, 1]) {
    const p2 = track.point(s, side * (W + 2.4 + rand() * 1.4), gh(s) * 0.7 - 0.8);
    addRock(p2, p2.clone().normalize(), 2 + rand() * 2.2, 0.85);
  }
  {
    const up = spire.dir, side = new THREE.Vector3(1, 0, 0).cross(up).normalize();
    const base = up.clone().multiplyScalar(R - 0.8);
    addRock(base, up, 5.2, 1.0);
    addRock(base.clone().addScaledVector(up, 5).addScaledVector(side, 0.8), up, 4, 1.4);
    addRock(base.clone().addScaledVector(up, 10).addScaledVector(side, -0.3), up, 2.8, 1.7);
    addRock(base.clone().addScaledVector(side, 4), up, 2.6, 0.9);
  }
  boulders.forEach((g, i) => {
    const inst = new THREE.InstancedMesh(g, rockMat, Math.max(1, lists[i].length));
    lists[i].forEach((m, j) => inst.setMatrixAt(j, m)); inst.count = lists[i].length;
    inst.castShadow = true; inst.receiveShadow = true; group.add(inst);
  });

  // ----- pond with a fence, the camp -----
  {
    const disk = new THREE.Mesh(keep(new THREE.CircleGeometry(pond.r + 0.3, 48)), keep(new THREE.MeshStandardMaterial({ color: c.water, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.88 })));
    disk.geometry.rotateX(-Math.PI / 2);
    orient(disk, pond.dir.clone().multiplyScalar(R - 0.7), pond.dir, new THREE.Vector3(0, 0, 1).cross(pond.dir).normalize());
    group.add(disk);
    const wood = keep(M.flat());
    const fenceGeo = keep(M.fence(3.2));
    const ax = new THREE.Vector3(0, 0, 1).cross(pond.dir).normalize(), bx = new THREE.Vector3().crossVectors(pond.dir, ax);
    for (let k = 0; k < 9; k++) {
      if (k === 4) continue; // a gap in the fence
      const a0 = (k / 9) * Math.PI * 2, a1 = ((k + 1) / 9) * Math.PI * 2, rr = (pond.r + 1.6) / R;
      const d0 = pond.dir.clone().addScaledVector(ax, Math.cos(a0) * rr).addScaledVector(bx, Math.sin(a0) * rr).normalize();
      const d1 = pond.dir.clone().addScaledVector(ax, Math.cos(a1) * rr).addScaledVector(bx, Math.sin(a1) * rr).normalize();
      const m = new THREE.Mesh(fenceGeo, wood); m.castShadow = true;
      const up = d0.clone().add(d1).normalize();
      const along = d1.clone().sub(d0).normalize();
      const p = d0.clone().multiplyScalar(R + ground(d0).h - 0.1);
      const fwd = new THREE.Vector3().crossVectors(along, up); // so the fence's local +x runs along `along`
      orient(m, p, up, fwd.multiplyScalar(-1)); group.add(m);
    }
  }
  const wood = keep(M.flat());
  const putAt = (geo, s, x, turn = 0) => {
    const mesh = new THREE.Mesh(geo, wood); mesh.castShadow = true; mesh.receiveShadow = true;
    track.frame(s, f);
    const p = track.point(s, x, 0), up = p.clone().normalize();
    const fwd = f.t.clone().applyAxisAngle(up, turn);
    orient(mesh, p.addScaledVector(up, ground(up).h - 0.1), up, fwd);
    group.add(mesh);
  };
  putAt(keep(M.cabin()), camp.s, camp.x, -Math.PI / 2);
  putAt(keep(M.tent()), camp.s + 5, camp.x + 1, 0.4);
  const crateG = keep(M.crate());
  putAt(crateG, camp.s - 3, W + 2.2, 0.3); putAt(crateG, camp.s - 2.2, W + 2.6, 1.1); putAt(crateG, gapF.s1 + 2, -(W + 2.3), 0.6);

  // ----- jungle: tall trees, palms, ferns, bushes, grass -----
  const free = (d, g, r) => {
    if (g.d < W + 1.2 + r) return false;
    if (g.pond > 0.05) return false;
    for (const k of keepOut) if (angle(k.dir, d) < k.r + r) return false;
    return true;
  };
  const leafMat = keep(leafMaterial(tex)), depth = keep(leafDepth(tex));
  const barkMat = keep(new THREE.MeshStandardMaterial({ map: tex.bark, roughness: 0.95, color: '#d8cfc4' }));
  const tints = ['#f4ffd8', '#e2f4c2', '#fff6c8'].map((x) => new THREE.Color(x));
  const kinds = [['tropical', 150, 1.25, 6], ['palm', 40, 0.8, 7], ['forest', 30, 0.75, 6], ['fern', 160, 1.1, 8], ['bush', 200, 1.0, 9]];
  for (const [type, count, scale, spread] of kinds) {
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
        const d = cl.clone().addScaledVector(new THREE.Vector3().randomDirection(), (Math.pow(rand(), 0.7) * spread) / R).normalize();
        const g = ground(d);
        if (!free(d, g, type === 'bush' || type === 'fern' ? 0.2 : 1)) continue;
        const sz = scale * (0.75 + rand() * 0.5);
        const m = matrixAt(d.clone().multiplyScalar(R + g.h - 0.1), d, new THREE.Vector3().randomDirection(), sz, sz * (0.85 + rand() * 0.3), sz);
        trunk?.setMatrixAt(k, m);
        if (leaves) { leaves.setMatrixAt(k, m); leaves.setColorAt(k, tints[k % 3].clone().multiplyScalar(0.85 + rand() * 0.25)); }
        k++;
      }
      for (const m of [trunk, leaves]) if (m) { m.count = k; m.castShadow = true; m.receiveShadow = true; group.add(m); }
      if (leaves) leaves.customDepthMaterial = depth;
    });
  }
  // a little green on top of the spire and the cave hill
  {
    const v = M.plant('bush', rand); keep(v.leaves);
    const inst = new THREE.InstancedMesh(v.leaves, leafMat, 14);
    for (let i = 0; i < 14; i++) {
      const top = i < 6 ? spire.dir.clone().multiplyScalar(R + 13.5 - i * 0.6).add(new THREE.Vector3().randomDirection().multiplyScalar(1.4))
        : track.point(tunnel.s0 + 3 + (i - 6) * 3, (rand() - 0.5) * 6, TUBE * 2 + 2.4);
      inst.setMatrixAt(i, matrixAt(top, top.clone().normalize(), new THREE.Vector3().randomDirection(), 1.4, 1.2, 1.4));
      inst.setColorAt(i, tints[i % 3]);
    }
    inst.castShadow = true; group.add(inst);
  }
  {
    const n = Math.round(2400 * amount);
    const mat = keep(new THREE.MeshStandardMaterial({ map: tex.tuft, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1 }));
    const inst = new THREE.InstancedMesh(keep(M.tuftGeo()), mat, n);
    const col = new THREE.Color(), base = new THREE.Color('#d2e4a0');
    let k = 0, tries = 0;
    while (k < n && tries++ < n * 6) {
      const d = rand() < 0.3 ? track.point(rand() * L, (rand() < 0.5 ? -1 : 1) * (W + 0.8 + rand() * 2.5), 0).normalize() : clumps[Math.floor(rand() * clumps.length)].clone().addScaledVector(new THREE.Vector3().randomDirection(), (rand() * 10) / R).normalize();
      const g = ground(d);
      if (g.pond > 0.2 || g.d < W + 0.6) continue;
      let ok = true; for (const ko of keepOut) if (angle(ko.dir, d) < ko.r - 2) { ok = false; break; }
      if (!ok) continue;
      const sz = 0.5 + rand() * 0.7;
      inst.setMatrixAt(k, matrixAt(d.clone().multiplyScalar(R + g.h - 0.1), d, new THREE.Vector3().randomDirection(), sz, sz * (0.7 + rand() * 0.7), sz));
      inst.setColorAt(k, col.copy(base).multiplyScalar(0.75 + rand() * 0.4)); k++;
    }
    inst.count = k; inst.receiveShadow = true; group.add(inst);
  }

  // ----- the plane, the birds, and bats at the cave -----
  const planeMesh = new THREE.Mesh(keep(M.plane()), keep(M.flat({ roughness: 0.5 })));
  planeMesh.castShadow = true; group.add(planeMesh);
  const birdMat = keep(new THREE.MeshBasicMaterial({ color: '#2a2a2e', side: THREE.DoubleSide }));
  const birdGeo = keep(M.bird());
  const birds = Array.from({ length: 7 }, (_, i) => { const b = new THREE.Mesh(birdGeo, birdMat); group.add(b); return { b, k: i }; });
  const cave = track.point(tunnel.s0 - 2, 0, TUBE * 1.6);
  const bats = Array.from({ length: 9 }, (_, i) => { const b = new THREE.Mesh(birdGeo, birdMat); group.add(b); return { b, k: i }; });
  const axisP = new THREE.Vector3(0.3, 1, 0.2).normalize(), axisB = new THREE.Vector3(-0.6, 0.2, 1).normalize();
  const q = new THREE.Quaternion(), p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), up = new THREE.Vector3();
  const startP = new THREE.Vector3().crossVectors(axisP, new THREE.Vector3(1, 0, 0)).normalize().multiplyScalar(R + 19);
  const startB = new THREE.Vector3().crossVectors(axisB, new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(R + 10);
  const caveUp = cave.clone().normalize(), caveX = new THREE.Vector3(1, 0, 0).cross(caveUp).normalize(), caveY = new THREE.Vector3().crossVectors(caveUp, caveX);
  function update(time) {
    p0.copy(startP).applyQuaternion(q.setFromAxisAngle(axisP, time * 0.1));
    p1.copy(startP).applyQuaternion(q.setFromAxisAngle(axisP, time * 0.1 + 0.02));
    orient(planeMesh, p0, up.copy(p0).normalize(), p1.sub(p0));
    for (const { b, k } of birds) {
      const a = time * 0.15 + k * 0.035 + Math.sin(k * 3.1) * 0.02;
      p0.copy(startB).applyQuaternion(q.setFromAxisAngle(axisB, a)).addScaledVector(axisB, Math.sin(k * 1.7) * 1.4);
      p1.copy(startB).applyQuaternion(q.setFromAxisAngle(axisB, a + 0.02));
      b.position.copy(p0); b.up.copy(p0).normalize(); b.lookAt(p1);
      b.scale.set(0.6, 0.6 * (0.3 + Math.abs(Math.sin(time * 8 + k))), 0.6);
    }
    for (const { b, k } of bats) { // bats flutter round the cave mouth
      const a = time * (1.1 + (k % 3) * 0.25) + k * 0.7, rr = 2.5 + (k % 4) * 0.9;
      b.position.copy(cave).addScaledVector(caveX, Math.cos(a) * rr).addScaledVector(caveY, Math.sin(a) * rr * 0.6).addScaledVector(caveUp, Math.sin(a * 2.3 + k) * 1.2 + 1.5);
      b.up.copy(caveUp); b.lookAt(p1.copy(b.position).addScaledVector(caveX, -Math.sin(a)).addScaledVector(caveY, Math.cos(a)));
      b.scale.set(0.35, 0.35 * (0.2 + Math.abs(Math.sin(time * 18 + k))), 0.35);
    }
  }
  update(0);

  function dispose() {
    group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
    for (const d of disposables) d.dispose?.();
  }
  return { group, track, course, R, L, W, tunnel, rock: rockZone, update, dispose };
}
