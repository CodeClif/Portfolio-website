// Every 3D thing in the game is built here from simple shapes, so the page downloads no models.
// Things that never move are merged into one mesh each (one draw call); riders keep moving parts.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const _c = new THREE.Color();

// Collects coloured shapes and merges them into one geometry.
export class Kit {
  constructor() { this.parts = []; }
  add(geo, color, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, sx = s, sy = s, sz = s } = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute('uv');
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
    g.applyMatrix4(_m);
    _c.set(color);
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.parts.push(g);
    return this;
  }
  build() { const g = mergeGeometries(this.parts); this.parts.forEach((p) => p.dispose()); return g; }
}

export const flat = (extra = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, flatShading: true, ...extra });
export const smoothMat = (extra = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0, ...extra });

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, seg = 10) => new THREE.CylinderGeometry(rt, rb, h, seg);
const ball = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
const cone = (r, h, seg = 10) => new THREE.ConeGeometry(r, h, seg);
const ico = (r, d = 0) => new THREE.IcosahedronGeometry(r, d);

// ---------- Rider on a BMX ----------
// Faces +z, wheels on the ground at y = 0. Returns parts to animate.
const SKIN = ['#5a3a26', '#6b4430', '#4a2f20', '#7a4e34', '#3f281c'];
export function makeRider(jersey, helmet, seed = 0) {
  const g = new THREE.Group();
  const lean = new THREE.Group(); g.add(lean); // tilts on turns
  const spin = new THREE.Group(); lean.add(spin); // tricks in the air
  const metal = new THREE.MeshStandardMaterial({ color: jersey === '#e8412f' ? '#1d1d1f' : '#2b2f36', roughness: 0.35, metalness: 0.7 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#c9ccd2', roughness: 0.25, metalness: 0.9 });
  const rubber = new THREE.MeshStandardMaterial({ color: '#17171a', roughness: 0.9 });
  const skin = new THREE.MeshStandardMaterial({ color: SKIN[seed % SKIN.length], roughness: 0.6 });
  const shirt = new THREE.MeshStandardMaterial({ color: jersey, roughness: 0.75 });
  const shorts = new THREE.MeshStandardMaterial({ color: '#23262d', roughness: 0.85 });
  const hat = new THREE.MeshStandardMaterial({ color: helmet, roughness: 0.35, metalness: 0.15 });
  const shoe = new THREE.MeshStandardMaterial({ color: '#f2f2ee', roughness: 0.7 });

  const R = 0.3;
  const wheel = () => {
    const w = new THREE.Group();
    w.add(new THREE.Mesh(new THREE.TorusGeometry(R, 0.055, 8, 22), rubber));
    w.add(new THREE.Mesh(new THREE.TorusGeometry(R - 0.05, 0.015, 4, 22), chrome));
    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Mesh(cyl(0.008, 0.008, R * 2 - 0.1, 3), chrome);
      sp.rotation.z = (i / 5) * Math.PI; w.add(sp);
    }
    w.add(new THREE.Mesh(cyl(0.04, 0.04, 0.1, 8).rotateX(Math.PI / 2), chrome));
    w.children.forEach((c) => (c.rotation.y += Math.PI / 2));
    return w;
  };
  const back = wheel(), front = wheel();
  back.position.set(0, R + 0.03, -0.5); front.position.set(0, R + 0.03, 0.52);
  spin.add(back, front);
  const tube = (a, b, r, mat) => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    const m = new THREE.Mesh(cyl(r, r, va.distanceTo(vb), 6), mat);
    m.position.copy(va).add(vb).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
    spin.add(m); return m;
  };
  const by = R + 0.03;
  tube([0, by, -0.5], [0, 0.42, -0.05], 0.025, metal); // chain stay
  tube([0, 0.42, -0.05], [0, 0.72, -0.18], 0.028, metal); // seat tube
  tube([0, 0.72, -0.18], [0, by, -0.5], 0.022, metal); // seat stay
  tube([0, 0.42, -0.05], [0, 0.8, 0.42], 0.03, metal); // down tube
  tube([0, 0.72, -0.18], [0, 0.8, 0.42], 0.028, metal); // top tube
  tube([0, by, 0.52], [0, 0.98, 0.38], 0.022, chrome); // fork
  tube([-0.28, 1.02, 0.36], [0.28, 1.02, 0.36], 0.018, chrome); // bars
  tube([0, 0.82, 0.4], [0, 1.02, 0.36], 0.02, chrome);
  const seat = new THREE.Mesh(box(0.1, 0.04, 0.24), rubber); seat.position.set(0, 0.76, -0.2); spin.add(seat);
  for (const sx of [-1, 1]) { const grip = new THREE.Mesh(cyl(0.025, 0.025, 0.1, 6).rotateZ(Math.PI / 2), rubber); grip.position.set(sx * 0.26, 1.02, 0.36); spin.add(grip); }

  // Body: standing on the pedals, leaning forward.
  const body = new THREE.Group(); body.position.set(0, 0.95, -0.02); spin.add(body);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.36, 4, 10), shirt);
  torso.rotation.x = 0.95; torso.position.set(0, 0.26, 0.12); torso.scale.set(1.05, 1, 0.82); body.add(torso);
  const neck = new THREE.Mesh(cyl(0.06, 0.07, 0.12, 8), skin); neck.position.set(0, 0.5, 0.36); neck.rotation.x = 0.6; body.add(neck);
  const head = new THREE.Mesh(ball(0.12, 12, 10), skin); head.position.set(0, 0.58, 0.44); body.add(head);
  const lid = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), hat);
  lid.position.set(0, 0.6, 0.43); lid.rotation.x = 0.35; body.add(lid);
  const visor = new THREE.Mesh(box(0.2, 0.025, 0.09), hat); visor.position.set(0, 0.63, 0.58); visor.rotation.x = 0.2; body.add(visor);
  for (const sx of [-1, 1]) { // arms to the bars
    const a = new THREE.Vector3(sx * 0.17, 0.38, 0.28), b = new THREE.Vector3(sx * 0.25, 0.06, 0.38);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, a.distanceTo(b) - 0.06, 3, 6), shirt);
    arm.position.copy(a).add(b).multiplyScalar(0.5);
    arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    body.add(arm);
    const hand = new THREE.Mesh(ball(0.04, 6, 5), skin); hand.position.copy(b); body.add(hand);
  }
  const shortsMesh = new THREE.Mesh(box(0.3, 0.16, 0.26), shorts); shortsMesh.position.set(0, 0.02, -0.04); body.add(shortsMesh);
  // Legs pedal: hip -> knee -> foot on a crank.
  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(sx * 0.1, 0.0, -0.02); body.add(hip);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.3, 3, 6), shorts); thigh.position.y = -0.19; hip.add(thigh);
    const knee = new THREE.Group(); knee.position.y = -0.38; hip.add(knee);
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.3, 3, 6), skin); shin.position.y = -0.18; knee.add(shin);
    const foot = new THREE.Mesh(box(0.08, 0.06, 0.18), shoe); foot.position.set(0, -0.37, 0.04); knee.add(foot);
    legs.push({ hip, knee, side: sx });
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  return { group: g, lean, spin, back, front, body, legs };
}

// ---------- Vehicles and animals (face +z) ----------
export function trotro(color = '#f2c230') {
  const k = new Kit();
  k.add(box(2.1, 1.7, 4.6), color, { y: 1.25 });
  k.add(box(2.12, 0.55, 3.4), '#26384a', { y: 1.65, z: -0.4 }); // windows
  k.add(box(2.0, 0.6, 0.06), '#26384a', { y: 1.6, z: 2.31, rx: -0.15 }); // windscreen
  k.add(box(2.14, 0.18, 4.62), '#2a6cc4', { y: 0.95 }); // stripe
  k.add(box(1.9, 0.5, 2.6), '#3a3a3a', { y: 2.35, z: -0.6 }); // luggage on the roof
  k.add(box(2.0, 0.12, 2.8), '#555', { y: 2.12, z: -0.6 });
  for (const [x, z] of [[-1, 1.5], [1, 1.5], [-1, -1.5], [1, -1.5]]) k.add(cyl(0.42, 0.42, 0.3, 12), '#151515', { x, z, y: 0.42, rz: Math.PI / 2 });
  k.add(box(0.3, 0.2, 0.05), '#ffe9a6', { x: -0.7, y: 0.85, z: 2.31 }).add(box(0.3, 0.2, 0.05), '#ffe9a6', { x: 0.7, y: 0.85, z: 2.31 });
  return k.build();
}
export function okada(shirt = '#2a6cc4') {
  const k = new Kit();
  k.add(cyl(0.32, 0.32, 0.12, 12), '#151515', { z: 0.62, y: 0.33, rz: Math.PI / 2 });
  k.add(cyl(0.32, 0.32, 0.12, 12), '#151515', { z: -0.62, y: 0.33, rz: Math.PI / 2 });
  k.add(box(0.34, 0.36, 1.1), '#b0121b', { y: 0.72 });
  k.add(box(0.3, 0.14, 0.7), '#1a1a1a', { y: 0.95, z: -0.25 });
  k.add(box(0.7, 0.05, 0.05), '#999', { y: 1.15, z: 0.55 });
  k.add(box(0.36, 0.55, 0.3), shirt, { y: 1.35, z: -0.15, rx: 0.2 }); // rider
  k.add(ball(0.14), '#3a2418', { y: 1.72, z: -0.05 });
  k.add(ball(0.16, 10, 6), '#222', { y: 1.78, z: -0.07, sy: 0.85 });
  k.add(box(0.36, 0.5, 0.28), '#c25c88', { y: 1.3, z: -0.5, rx: 0.1 }); // passenger
  k.add(ball(0.13), '#4a2f20', { y: 1.65, z: -0.5 });
  return k.build();
}
export function goat() {
  const k = new Kit();
  k.add(box(0.42, 0.4, 0.85), '#e8e2d6', { y: 0.62 });
  k.add(box(0.26, 0.28, 0.34), '#e8e2d6', { y: 0.92, z: 0.5, rx: -0.4 });
  k.add(cone(0.04, 0.2, 5), '#6b5a46', { x: -0.08, y: 1.12, z: 0.45, rx: -0.6 }).add(cone(0.04, 0.2, 5), '#6b5a46', { x: 0.08, y: 1.12, z: 0.45, rx: -0.6 });
  k.add(box(0.18, 0.15, 0.36), '#5a4632', { y: 0.7, z: -0.1 }); // patch
  for (const [x, z] of [[-0.14, 0.3], [0.14, 0.3], [-0.14, -0.3], [0.14, -0.3]]) k.add(box(0.07, 0.45, 0.07), '#d8d0c0', { x, z, y: 0.22 });
  return k.build();
}
export function chicken() {
  const k = new Kit();
  k.add(ball(0.2, 8, 6), '#f4efe4', { y: 0.32, sz: 1.3 });
  k.add(ball(0.11, 8, 6), '#f4efe4', { y: 0.55, z: 0.18 });
  k.add(box(0.05, 0.08, 0.1), '#d62d20', { y: 0.68, z: 0.18 });
  k.add(cone(0.04, 0.09, 4), '#f0a020', { y: 0.55, z: 0.31, rx: Math.PI / 2 });
  k.add(box(0.03, 0.2, 0.03), '#e09020', { x: -0.06, y: 0.1 }).add(box(0.03, 0.2, 0.03), '#e09020', { x: 0.06, y: 0.1 });
  return k.build();
}
export function cow() {
  const k = new Kit();
  k.add(box(0.75, 0.75, 1.7), '#d9cdb8', { y: 1.15 });
  k.add(ball(0.42, 8, 6), '#d9cdb8', { y: 1.65, z: -0.2, sx: 0.8, sy: 0.5 }); // hump
  k.add(box(0.4, 0.42, 0.55), '#cfc3ae', { y: 1.35, z: 1.0, rx: -0.5 });
  k.add(cone(0.06, 0.5, 6), '#efe6d2', { x: -0.3, y: 1.7, z: 0.9, rz: 1.0 }).add(cone(0.06, 0.5, 6), '#efe6d2', { x: 0.3, y: 1.7, z: 0.9, rz: -1.0 });
  for (const [x, z] of [[-0.25, 0.6], [0.25, 0.6], [-0.25, -0.6], [0.25, -0.6]]) k.add(box(0.14, 0.85, 0.14), '#bfb39e', { x, z, y: 0.42 });
  return k.build();
}

// ---------- Road features (lie on the track; z is along the road, x across) ----------
export function ramp(w, len = 3.2, h = 1.1, color = '#7b5a3a') {
  const shape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(len, 0), new THREE.Vector2(len, h), new THREE.Vector2(len - 0.2, h)]);
  const g = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
  g.rotateY(-Math.PI / 2); g.translate(w / 2, 0, -len / 2);
  const k = new Kit();
  k.add(g, color);
  const planks = 6;
  for (let i = 0; i < planks; i++) {
    const t = (i + 0.5) / planks, z = -len / 2 + t * len;
    k.add(box(w + 0.04, 0.04, 0.08), '#5a3f26', { z, y: t * h * (len / (len - 0.2)) * 0.97 + 0.02, rx: -Math.atan2(h, len) });
  }
  k.add(box(w, 0.08, 0.1), '#fcd116', { y: h, z: len / 2 - 0.1 });
  g.dispose();
  return k.build();
}
export function gutter(w) {
  const k = new Kit();
  k.add(box(w, 0.06, 1.6), '#2b2724', { y: 0.01 });
  k.add(box(w, 0.2, 0.3), '#a8a49c', { y: 0.08, z: 0.95 }).add(box(w, 0.2, 0.3), '#a8a49c', { y: 0.08, z: -0.95 });
  k.add(box(w, 0.04, 1.4), '#3d4a3a', { y: 0.04 }); // dirty water
  return k.build();
}
export function log(w) {
  const k = new Kit();
  k.add(cyl(0.32, 0.36, w + 1, 9), '#6a4a2e', { y: 0.32, rz: Math.PI / 2 });
  k.add(cyl(0.3, 0.3, 0.05, 9), '#c49a62', { x: (w + 1) / 2 + 0.01, y: 0.32, rz: Math.PI / 2 });
  k.add(cyl(0.3, 0.3, 0.05, 9), '#c49a62', { x: -(w + 1) / 2 - 0.01, y: 0.32, rz: Math.PI / 2 });
  return k.build();
}
export function hole(r) {
  const k = new Kit();
  k.add(cyl(r, r * 0.7, 0.04, 14), '#2e2119', { y: 0.02 });
  k.add(new THREE.TorusGeometry(r, 0.09, 4, 14).rotateX(Math.PI / 2), '#6e4a32', { y: 0.04 });
  return k.build();
}
export function puddle(r, color = '#5b6f73') {
  const k = new Kit();
  k.add(cyl(r, r, 0.03, 18), color, { y: 0.03, sz: 0.6 });
  return k.build();
}
export function pad(w) {
  const k = new Kit();
  k.add(box(w, 0.04, 2.6), '#1d1d1f', { y: 0.02 });
  for (let i = 0; i < 3; i++) {
    for (const sx of [-1, 1]) k.add(box(w * 0.36, 0.05, 0.22), '#fcd116', { x: sx * w * 0.15, y: 0.04, z: -0.8 + i * 0.75, ry: sx * 0.6 });
  }
  return k.build();
}

// ---------- Scenery ----------
export function palm(lean = 0.25) {
  const k = new Kit();
  const segs = 7;
  let x = 0, y = 0;
  for (let i = 0; i < segs; i++) {
    const t = i / segs;
    k.add(cyl(0.16 - t * 0.05, 0.19 - t * 0.05, 0.92, 6), i % 2 ? '#8a6a48' : '#7a5c3d', { x, y: y + 0.45, rz: -lean * (0.3 + t) });
    x += Math.sin(lean * (0.3 + t)) * 0.9; y += Math.cos(lean * (0.3 + t)) * 0.9;
  }
  // drooping fronds
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const g = box(0.55, 0.04, 2.4); g.translate(0, 0, 1.2); g.rotateX(0.45); g.rotateY(a);
    k.add(g, i % 2 ? '#3d8a33' : '#55a23f', { x, y: y + 0.05 });
  }
  k.add(ball(0.22, 6, 5), '#5a4128', { x, y: y - 0.1 });
  return k.build();
}
export function broadTree(trunk = '#6b4a30', leaf = '#3c7d32', h = 2.6) {
  const k = new Kit();
  k.add(cyl(0.18, 0.28, h, 7), trunk, { y: h / 2 });
  k.add(ico(1.5, 1), leaf, { y: h + 0.9, sy: 0.75 });
  k.add(ico(1.1, 1), leaf, { x: 0.9, y: h + 0.5, z: 0.3, sy: 0.75 });
  k.add(ico(1.0, 1), leaf, { x: -0.8, y: h + 0.6, z: -0.4, sy: 0.75 });
  return k.build();
}
export function kapok() {
  const k = new Kit();
  k.add(cyl(0.45, 0.8, 9, 8), '#8d8577', { y: 4.5 });
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; k.add(box(0.15, 1.2, 1.2), '#8d8577', { x: Math.cos(a) * 0.6, y: 0.6, z: Math.sin(a) * 0.6, ry: -a }); }
  k.add(ico(3.2, 1), '#2f6e2a', { y: 9.8, sy: 0.45 });
  k.add(ico(2.4, 1), '#3a7f30', { x: 2, y: 9.2, sy: 0.45 });
  k.add(ico(2.2, 1), '#2c6627', { x: -2.2, y: 9.4, z: 0.6, sy: 0.45 });
  return k.build();
}
export function baobab() {
  const k = new Kit();
  k.add(cyl(0.9, 1.25, 4.2, 9), '#9a8774', { y: 2.1 });
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    const g = cyl(0.12, 0.25, 2.2, 5); g.translate(0, 1.1, 0); g.rotateZ(0.9); g.rotateY(a);
    k.add(g, '#8c7a68', { y: 3.9 });
  }
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; k.add(ico(0.7, 0), '#6f8a3a', { x: Math.cos(a) * 1.9, y: 5.4, z: Math.sin(a) * 1.9, sy: 0.6 }); }
  return k.build();
}
export function sheaTree() {
  const k = new Kit();
  k.add(cyl(0.15, 0.24, 1.8, 6), '#5e4632', { y: 0.9 });
  k.add(ico(1.3, 1), '#7c8f3a', { y: 2.5, sy: 0.7 });
  k.add(ico(0.9, 0), '#8a9c44', { x: 0.7, y: 2.3, sy: 0.7 });
  return k.build();
}
export function bush(color = '#4b8a37') {
  const k = new Kit();
  k.add(ico(0.7, 0), color, { y: 0.4, sy: 0.7 });
  k.add(ico(0.5, 0), color, { x: 0.55, y: 0.3, sy: 0.7 });
  return k.build();
}
export function rock(color = '#8f8578') {
  const k = new Kit();
  k.add(ico(0.8, 0), color, { y: 0.2, sx: 1.2, sy: 0.6 });
  return k.build();
}

// A unit house: walls 1 x 1 x 1 sitting on y = 0. Roof drawn separately so each can have its own colour.
export const unitBox = () => { const g = box(1, 1, 1); g.translate(0, 0.5, 0); return g; };
export const slabRoof = () => { const g = box(1.12, 0.08, 1.12); g.translate(0, 1.04, 0); return g; };
export const pitchedRoof = () => {
  const g = new THREE.CylinderGeometry(0, 0.82, 0.5, 4, 1); g.rotateY(Math.PI / 4); g.translate(0, 1.25, 0); return g;
};
export const hutBody = () => { const g = cyl(0.5, 0.52, 1, 12); g.translate(0, 0.5, 0); return g; };
export const hutRoof = () => { const g = cone(0.72, 0.8, 12); g.translate(0, 1.38, 0); return g; };
export function windows() {
  // a dark band of windows and a door, as a thin shell around a unit house
  const k = new Kit();
  k.add(box(1.01, 0.18, 1.01), '#2f3540', { y: 0.68 });
  k.add(box(0.22, 0.45, 1.02), '#3b2a1e', { y: 0.23 });
  return k.build();
}

// ---------- Landmarks ----------
export function finishArch(w, label) {
  const g = new THREE.Group();
  const k = new Kit();
  for (const sx of [-1, 1]) {
    k.add(box(0.7, 6, 0.7), '#f4f1ea', { x: sx * (w / 2 + 0.6), y: 3 });
    k.add(box(0.9, 0.4, 0.9), '#1d1d1f', { x: sx * (w / 2 + 0.6), y: 0.2 });
  }
  k.add(box(w + 2.4, 1.4, 0.4), '#1d1d1f', { y: 6.2 });
  g.add(new THREE.Mesh(k.build(), flat()));
  // chequered banner with the planet's name
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128;
  const x = c.getContext('2d');
  for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#f4f1ea'; x.fillRect(i * 32, j * 32, 32, 32); }
  x.fillStyle = '#111'; x.fillRect(300, 14, 424, 100);
  x.fillStyle = '#fcd116'; x.font = '800 66px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(label.toUpperCase(), 512, 66);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(w + 2.2, 1.25), new THREE.MeshBasicMaterial({ map: tex }));
  banner.position.set(0, 6.2, 0.21); g.add(banner);
  const back = banner.clone(); back.rotation.y = Math.PI; back.position.z = -0.21; g.add(back);
  return g;
}

// Accra's Independence Arch with the black star on top, wide enough to ride under.
export function blackStarGate(w) {
  const k = new Kit();
  const half = w / 2 + 1.6;
  for (const sx of [-1, 1]) {
    k.add(box(2.4, 8, 2.4), '#f1ede4', { x: sx * half, y: 4 });
    k.add(box(2.8, 0.5, 2.8), '#d9d3c6', { x: sx * half, y: 0.25 });
    for (let i = 0; i < 4; i++) k.add(box(0.12, 7, 0.1), '#dcd6ca', { x: sx * half + (i - 1.5) * 0.5, y: 4.2, z: 1.22 });
  }
  k.add(box(half * 2 + 2.4, 2.2, 2.4), '#f1ede4', { y: 9.1 });
  k.add(box(half * 2 + 2.8, 0.35, 2.8), '#d9d3c6', { y: 10.35 });
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i / 10) * Math.PI * 2, r = i % 2 ? 0.75 : 1.8;
    i ? star.lineTo(Math.cos(a) * r, Math.sin(a) * r) : star.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const sg = new THREE.ExtrudeGeometry(star, { depth: 0.5, bevelEnabled: false }); sg.translate(0, 0, -0.25);
  k.add(sg, '#111111', { y: 12.4 });
  k.add(box(1.4, 1.2, 1.4), '#f1ede4', { y: 10.9 });
  sg.dispose();
  return k.build();
}

export function lighthouse() {
  const k = new Kit();
  const bands = 7;
  for (let i = 0; i < bands; i++) {
    const r0 = 1.5 - i * 0.12, r1 = 1.5 - (i + 1) * 0.12;
    k.add(cyl(r1, r0, 2, 14), i % 2 ? '#f4f1ea' : '#c8202a', { y: i * 2 + 1 });
  }
  k.add(cyl(0.9, 0.9, 0.2, 14), '#2a2a2a', { y: 14.1 });
  k.add(cyl(0.6, 0.6, 1.2, 10), '#ffe9a6', { y: 14.8 });
  k.add(cone(0.85, 0.9, 10), '#c8202a', { y: 15.85 });
  k.add(box(3, 2.2, 3), '#f4f1ea', { x: 2.2, y: 1.1 });
  k.add(box(3.2, 0.2, 3.2), '#8a4a2a', { x: 2.2, y: 2.3 });
  return k.build();
}

export function mudMosque() {
  const k = new Kit();
  const mud = '#c98b56', dark = '#a8703f', wood = '#4e3824';
  k.add(box(9, 4, 7), mud, { y: 2 });
  for (const [x, z, h] of [[-4, -3, 8], [4, -3, 8], [-4, 3, 6.5], [4, 3, 6.5], [0, -3.2, 10]]) {
    k.add(cyl(0.75, 1.15, h, 8), dark, { x, z, y: h / 2 });
    k.add(cone(0.78, 1.2, 8), mud, { x, z, y: h + 0.6 });
    for (let i = 1; i < h; i += 1.6) for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) k.add(cyl(0.05, 0.05, 1.0, 4), wood, { x: x + Math.cos(a) * 0.9, z: z + Math.sin(a) * 0.9, y: i, rz: Math.PI / 2, ry: a });
  }
  for (let i = -3; i <= 3; i++) k.add(cyl(0.05, 0.05, 0.9, 4), wood, { x: i * 1.2, y: 3, z: 3.6, rx: Math.PI / 2 });
  k.add(box(1.6, 2.4, 0.2), '#3a2a1c', { y: 1.2, z: 3.55 });
  return k.build();
}

export function marketStalls(roof = '#2e8b57', n = 6) {
  const k = new Kit();
  const cloth = ['#e8412f', '#fcd116', '#2a6cc4', '#f28c28', '#8e44ad', '#16a085'];
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 2.4;
    for (const [px, pz] of [[-1, -0.9], [1, -0.9], [-1, 0.9], [1, 0.9]]) k.add(box(0.1, 2.2, 0.1), '#6b4a30', { x: x + px, z: pz, y: 1.1 });
    k.add(box(2.3, 0.08, 2.2), roof, { x, y: 2.25, rx: 0.12 });
    k.add(box(2.0, 0.7, 1.2), '#8a6a48', { x, y: 0.35, z: 0.3 });
    k.add(box(1.8, 0.25, 1.0), cloth[i % cloth.length], { x, y: 0.82, z: 0.3 });
  }
  return k.build();
}

// An ad board on two legs. The face is a separate mesh so its picture can change.
export function billboard() {
  const g = new THREE.Group();
  const k = new Kit();
  for (const sx of [-1.6, 1.6]) k.add(box(0.22, 4.2, 0.22), '#4a4a4f', { x: sx, y: 2.1 });
  k.add(box(5.4, 2.9, 0.18), '#2a2a2e', { y: 4.6 });
  k.add(box(5.2, 0.1, 0.5), '#4a4a4f', { y: 3.1, z: 0.25 });
  g.add(new THREE.Mesh(k.build(), flat()));
  const c = document.createElement('canvas'); c.width = 512; c.height = 272;
  const x = c.getContext('2d');
  const grad = x.createLinearGradient(0, 0, 512, 272); grad.addColorStop(0, '#fcd116'); grad.addColorStop(1, '#f2a516');
  x.fillStyle = grad; x.fillRect(0, 0, 512, 272);
  x.fillStyle = '#111'; x.textAlign = 'center';
  x.font = '900 64px system-ui, sans-serif'; x.fillText('YOUR AD', 256, 112);
  x.font = '900 64px system-ui, sans-serif'; x.fillText('HERE', 256, 176);
  x.font = '600 24px system-ui, sans-serif'; x.fillText('This spot is always for sale', 256, 232);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 2.7), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
  face.position.set(0, 4.6, 0.1); g.add(face);
  return g;
}
