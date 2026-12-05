// The town, drawn from code: it appears (and can be driven) before any model has downloaded.
import * as THREE from 'three';
import { soup, box, cyl, sign } from './kit.js';
import { places } from '../../data/drive-places.js';

export const ISLAND = 68;

export function buildTown(scene) {
  const walls = [];   // [x, z, halfWidth, halfDepth]
  const props = [];   // loose things the taxi can send flying
  const live = [];    // things that move on their own: (time, car) => {}
  const lamps = [];   // [x, z] pools of light at night
  const ground = soup(), things = soup();
  const wall = (x, z, w, d) => walls.push([x, z, w / 2, d / 2]);
  const solid = (x, y, z, w, h, d, color, block = true) => { things.add(box(w, h, d), color, x, y + h / 2, z); if (block) wall(x, z, w, d); };
  const loose = (geometry, color, x, z, r, h) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color }));
    mesh.position.set(x, h / 2, z);
    scene.add(mesh);
    props.push({ mesh, r, h, home: mesh.position.clone(), v: new THREE.Vector3(), spin: new THREE.Vector3(), awake: false });
    return mesh;
  };

  // land, beach and roads
  ground.add(box(ISLAND * 2 + 6, 2, ISLAND * 2 + 6), '#f0b878', 0, -1.15, 0);
  ground.add(box(ISLAND * 2, 2, ISLAND * 2), '#e8a04e', 0, -1, 0);
  for (const at of [-40, 0, 40]) {
    const across = at === 0 ? 0.012 : 0.02;
    ground.add(box(12.4, 0.02, 92.4), '#e9b79a', at, 0.005, 0);
    ground.add(box(92.4, 0.02, 12.4), '#d8d3c4', 0, 0.006, at);
    ground.add(box(9, 0.02, 89), '#6d5578', at, 0.02 + across, 0);
    ground.add(box(89, 0.02, 9), '#55585f', 0, 0.018 + across, at);
    for (let s = -36; s <= 36; s += 6) {
      if (Math.abs(s) < 7 || Math.abs(Math.abs(s) - 40) < 7) continue;
      ground.add(box(0.28, 0.02, 2.6), '#f4efdc', at, 0.05, s);
      ground.add(box(2.6, 0.02, 0.28), '#f4efdc', s, 0.05, at);
    }
  }
  for (const at of [-40, 40]) for (const s of [-28, -10, 10, 28]) lamps.push([at, s], [s, at]);

  // a name and a parking ring for every stop
  const rings = places.map((p) => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.3, 4, 40), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(p.ring[0], 0.09, p.ring[1]);
    const name = sign(p.name);
    name.position.set(p.x, p.id === 'forecast' ? 11 : 8.4, p.z);
    scene.add(ring, name);
    return { place: p, ring };
  });
  const at = Object.fromEntries(places.map((p) => [p.id, p]));

  { // Pumply: a fuel station
    const { x, z } = at.pumply;
    ground.add(box(18, 0.04, 13), '#b9bcc1', x, 0.04, z + 1);
    solid(x, 0, z - 5, 10, 4, 3.4, '#fdfaf2');
    solid(x, 4, z - 5, 10.6, 0.6, 4, '#0f9d58', false);
    for (const dx of [-5.5, 5.5]) solid(x + dx, 0, z + 2, 0.6, 5, 0.6, '#e7e9ec');
    solid(x, 5, z + 2, 13, 0.8, 6.4, '#0f9d58', false);
    solid(x, 5.2, z + 2, 13.2, 0.35, 6.6, '#facc15', false);
    for (const dx of [-2.6, 2.6]) { solid(x + dx, 0, z + 2, 1.2, 2.2, 0.9, '#ef4444'); solid(x + dx, 1.3, z + 2.48, 0.8, 0.6, 0.05, '#111827', false); }
    for (let i = 0; i < 6; i++) loose(cyl(0.55, 1.3), ['#2563eb', '#ef4444', '#facc15'][i % 3], x + 8 + (i % 2) * 1.3, z - 3 + i, 0.6, 1.3);
  }
  { // Forecast: market bars that never settle
    const { x, z } = at.forecast;
    ground.add(box(17, 0.04, 9), '#243049', x, 0.04, z);
    const bars = Array.from({ length: 7 }, (_, i) => {
      const bar = new THREE.Mesh(box(1.5, 1, 1.5), new THREE.MeshLambertMaterial());
      bar.position.x = x - 6.6 + i * 2.2; bar.position.z = z;
      scene.add(bar);
      return bar;
    });
    wall(x, z, 15, 1.8);
    let before = 4;
    live.push((t) => bars.forEach((bar, i) => {
      const h = 3.6 + Math.sin(t * 0.7 + i * 1.7) * 1.8 + Math.sin(t * 1.9 + i) * 0.7 + i * 0.35;
      bar.scale.y = h; bar.position.y = h / 2;
      bar.material.color.set(i === 0 || h >= before ? '#22c55e' : '#ef4444');
      before = h;
    }));
  }
  { // Dame: a board you can drive on, with pieces you can scatter
    const { x, z } = at.dame;
    const s = 2.2;
    ground.add(box(8 * s + 1, 0.04, 8 * s + 1), '#7c4a21', x, 0.04, z + 1);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) ground.add(box(s, 0.04, s), (i + j) % 2 ? '#5b3a1e' : '#f3dfb8', x + (i - 3.5) * s, 0.07, z + 1 + (j - 3.5) * s);
    for (let i = 0; i < 8; i++) for (const j of [0, 1, 6, 7]) if ((i + j) % 2) loose(cyl(0.8, 0.55, 20), j < 2 ? '#1f2937' : '#fff7ed', x + (i - 3.5) * s, z + 1 + (j - 3.5) * s, 0.8, 0.55);
  }
  { // Touch grass: blades that lean away from the taxi
    const { x, z } = at.grass;
    ground.add(cyl(11, 0.06, 40), '#6fae3e', x, 0.05, z);
    const blade = new THREE.ConeGeometry(0.11, 1.5, 3); blade.translate(0, 0.75, 0);
    const count = 900;
    const grass = new THREE.InstancedMesh(blade, new THREE.MeshLambertMaterial({ color: '#4c9a2a' }), count);
    grass.frustumCulled = false;
    const roots = Array.from({ length: count }, (_, i) => {
      const a = i * 2.39996, r = Math.sqrt((i + 0.5) / count) * 10;
      return { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, h: 0.6 + (i * 37 % 11) / 14, lean: 0, lx: 0, lz: 0 };
    });
    const o = new THREE.Object3D();
    const set = (i, b, sway) => {
      o.position.set(b.x, 0, b.z);
      o.rotation.set(b.lz * b.lean, 0, -b.lx * b.lean + sway);
      o.scale.set(1, b.h, 1);
      o.updateMatrix(); grass.setMatrixAt(i, o.matrix);
    };
    roots.forEach((b, i) => set(i, b, 0));
    scene.add(grass);
    live.push((t, car) => {
      if (Math.hypot(car.x - x, car.z - z) > 40) return;
      roots.forEach((b, i) => {
        const dx = b.x - car.x, dz = b.z - car.z, d = Math.hypot(dx, dz);
        if (d < 2.4) { b.lean = 1.35; b.lx = dx / (d || 1); b.lz = dz / (d || 1); } else b.lean *= 0.985;
        set(i, b, Math.sin(t * 1.8 + b.x + b.z) * 0.09);
      });
      grass.instanceMatrix.needsUpdate = true;
    });
  }
  { // DwaPage: a kiosk with a striped awning
    const { x, z } = at.dwapage;
    solid(x, 0, z, 8, 4, 4, '#f59e0b');
    solid(x, 1, z + 2.03, 5.6, 2, 0.1, '#3f2a14', false);
    for (let i = 0; i < 8; i++) things.add(box(1, 0.18, 2.4), i % 2 ? '#ffffff' : '#dc2626', x - 3.5 + i, 3.8, z + 2.9, 0, 0.35);
    for (let i = 0; i < 9; i++) loose(box(1, 1, 1), ['#b45309', '#d97706', '#92400e'][i % 3], x + 6 + (i % 3) * 1.05, z + Math.floor(i / 3) * 1.05, 0.65, 1);
  }
  { // Nsem Cards: giant cards stood on end
    const { x, z } = at.nsem;
    [['#1f2937', -5], ['#b91c1c', 0], ['#166534', 5]].forEach(([color, dx], i) => {
      const ry = (1 - i) * 0.25;
      things.add(box(3.8, 6.2, 0.35), color, x + dx, 3.2, z, ry);
      things.add(box(3.2, 5.6, 0.05), '#fdf6e3', x + dx + Math.sin(ry) * 0.2, 3.2, z + 0.2, ry);
      for (const r of [1.15, 0.65]) things.add(new THREE.TorusGeometry(r, 0.16, 8, 24), color, x + dx + Math.sin(ry) * 0.3, 3.7, z + 0.28, ry);
      things.add(box(2.2, 0.22, 0.05), color, x + dx + Math.sin(ry) * 0.3, 1.6, z + 0.3, ry);
      wall(x + dx, z, 3.8, 1);
    });
  }
  { // Notes: a stack of big books
    const { x, z } = at.notes;
    [['#1d4ed8', 9, 0.05], ['#dc2626', 8, -0.18], ['#ca8a04', 8.6, 0.12], ['#0f766e', 7.4, -0.06]].forEach(([color, w, ry], i) => {
      things.add(box(w, 1.3, 5), color, x, 0.65 + i * 1.35, z, ry);
      things.add(box(w - 0.3, 1, 0.1), '#f8f4e6', x + Math.sin(ry) * 2.52, 0.65 + i * 1.35, z + Math.cos(ry) * 2.52, ry);
    });
    wall(x, z, 9, 5.4);
  }
  { // Battle: two ranks of skittles
    const { x, z } = at.battle;
    ground.add(box(18, 0.04, 14), '#d9c58f', x, 0.04, z + 2);
    for (const [side, color] of [[-1, '#e8412f'], [1, '#2f72e8']]) {
      for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) loose(new THREE.CapsuleGeometry(0.38, 0.8, 4, 10), color, x + side * (3.5 + i * 1.5), z - 1 + j * 1.5, 0.45, 1.55);
      solid(x + side * 8.6, 0, z - 4, 0.3, 6, 0.3, '#6b4a2b');
      solid(x + side * 7.4, 4.4, z - 4, 2.2, 1.5, 0.1, color, false);
    }
  }
  { // About: a small house and the flag
    const { x, z } = at.about;
    solid(x - 2, 0, z, 7, 4, 5, '#fff1d6');
    things.add(new THREE.ConeGeometry(5.4, 2.8, 4), '#b4452f', x - 2, 5.4, z, Math.PI / 4);
    solid(x - 2, 0, z + 2.53, 1.4, 2.4, 0.08, '#7c4a21', false);
    solid(x + 4, 0, z, 0.25, 7.4, 0.25, '#d1d5db');
    ['#ce1126', '#fcd116', '#006b3f'].forEach((color, i) => solid(x + 5.8, 6.4 - i * 0.7, z, 3.4, 0.7, 0.08, color, false));
    things.add(new THREE.OctahedronGeometry(0.34), '#111111', x + 5.8, 6.05, z + 0.1);
  }
  { // Dumsor: a house with its lights out, and a pole with sagging lines
    const { x, z } = at.dumsor;
    solid(x - 1, 0, z, 8, 4.4, 5, '#4b5263');
    things.add(new THREE.ConeGeometry(6, 2.6, 4), '#2b2f3a', x - 1, 5.7, z, Math.PI / 4);
    solid(x + 5.5, 0, z, 0.4, 8, 0.4, '#5b4632');
    solid(x + 5.5, 7.2, z, 3, 0.25, 0.3, '#5b4632', false);
    const lamp = new THREE.Mesh(box(1.5, 1.3, 0.1), new THREE.MeshBasicMaterial());
    lamp.position.set(x - 2.8, 2.2, z + 2.56);
    scene.add(lamp);
    live.push((t) => lamp.material.color.set(Math.sin(t * 13) + Math.sin(t * 2.3) > 0.9 ? '#ffe9a3' : '#1b1e26'));
  }
  // bollards and boxes to knock about
  for (let i = 0; i < 12; i++) loose(new THREE.ConeGeometry(0.5, 1.3, 10), '#f97316', -3 + (i % 2) * 6, 22 - Math.floor(i / 2) * 3, 0.5, 1.3);
  for (let row = 0, n = 0; row < 4; row++) for (let i = 0; i < 4 - row; i++, n++) {
    const crate = loose(box(1.5, 1.5, 1.5), n % 2 ? '#f59e0b' : '#d97706', -3 + i * 1.6 + row * 0.8, 54, 0.9, 1.5);
    crate.position.y = crate.userData.y = 0.75 + row * 1.5;
    props.at(-1).home.y = crate.position.y;
  }
  // two ramps on the south road
  const ramps = [{ x: -20, z: 40, dir: -1 }, { x: 20, z: 40, dir: 1 }];
  for (const { x, z, dir } of ramps) {
    const slope = Math.atan(2 / 7);
    things.add(box(7.28, 0.25, 4.6), '#facc15', x, 0.9, z, 0, 0, slope * dir);
    for (const s of [-2.45, 2.45]) things.add(box(7.28, 0.3, 0.3), '#17181a', x, 0.95, z + s, 0, 0, slope * dir);
    things.add(box(0.3, 1.9, 4.6), '#b45309', x + dir * 3.4, 0.95, z);
  }
  // palms along the beach
  for (let i = 0; i < 44; i++) {
    const side = i % 4, s = -58 + (Math.floor(i / 4) * 11.7) + side;
    const [x, z] = [[s, 65], [65, s], [-65, s], [s, -66]][side];
    things.add(cyl(0.36, 4.6, 7, 0.22), '#8a6a45', x, 2.3, z, 0, 0, 0.08);
    for (let k = 0; k < 6; k++) things.add(box(3, 0.1, 0.8), k % 2 ? '#2f8f46' : '#3aa655', x - 0.2 + Math.cos(k) * 1.2, 4.5, z - Math.sin(k) * 1.2, k, 0, -0.28);
    wall(x, z, 0.7, 0.7);
  }

  const floor = ground.mesh(); floor.castShadow = false;
  scene.add(floor, things.mesh());
  return { walls, props, live, lamps, rings, ramps };
}
