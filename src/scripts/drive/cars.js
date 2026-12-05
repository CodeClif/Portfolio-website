// The garage: our own designs, built from simple shapes. A new one opens as more places are found.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const paint = (color, extra = {}) => new THREE.MeshPhongMaterial({ color, shininess: 90, specular: '#777777', ...extra });
const glass = paint('#1d2b45'), tyre = new THREE.MeshLambertMaterial({ color: '#17181a' }), chrome = paint('#d9dde3', { specular: '#ffffff' });
const lampOn = new THREE.MeshBasicMaterial({ color: '#fff1b8' }), tail = new THREE.MeshBasicMaterial({ color: '#ff3b30' });

function kit() {
  const group = new THREE.Group(), wheels = [];
  const part = (material, w, h, d, x, y, z, r = 0.14) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), material);
    m.position.set(x, y, z); group.add(m); return m;
  };
  const wheel = (x, z, r, front) => {
    const hub = new THREE.Group(), spin = new THREE.Group();
    hub.position.set(x, r, z);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.38, 18).rotateZ(Math.PI / 2), tyre);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.42, 10).rotateZ(Math.PI / 2), chrome);
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.44, r * 0.95, 0.09), tyre);
    spin.add(ring, cap, spoke); hub.add(spin); group.add(hub);
    wheels.push({ hub, mesh: spin, front });
  };
  const wheelsAt = (w, front, back, r) => { for (const s of [-w, w]) { wheel(s, front, r, true); wheel(s, back, r, false); } };
  const lamps = (z, back, y, w) => { for (const s of [-w, w]) { part(lampOn, 0.34, 0.2, 0.08, s, y, z, 0.05); part(tail, 0.34, 0.18, 0.08, s, y, back, 0.05); } };
  return { group, wheels, part, wheelsAt, lamps };
}

const BUILD = {
  vintage() { // upright, big separate mudguards
    const k = kit(), body = paint('#1f6f50'), trim = paint('#14231d');
    k.part(body, 1.35, 0.75, 1.1, 0, 0.9, 1.0, 0.3);
    k.part(body, 1.65, 0.7, 1.7, 0, 0.9, -0.5, 0.25);
    k.part(glass, 1.5, 0.65, 1.35, 0, 1.55, -0.55, 0.2);
    k.part(trim, 1.7, 0.14, 1.55, 0, 1.94, -0.55);
    for (const s of [-0.9, 0.9]) { for (const z of [1.15, -1.05]) k.part(trim, 0.5, 0.2, 1.05, s, 1.02, z, 0.1); k.part(trim, 0.42, 0.1, 1.3, s, 0.55, 0); }
    k.part(chrome, 0.9, 0.62, 0.12, 0, 0.9, 1.6, 0.2);
    k.wheelsAt(0.92, 1.15, -1.05, 0.48);
    k.lamps(1.66, -1.38, 1.05, 0.62);
    return k;
  },
  muscle() { // long bonnet, short deck, twin stripes
    const k = kit(), body = paint('#e4571e'), stripe = paint('#17181a');
    k.part(body, 1.9, 0.55, 3.9, 0, 0.75, 0, 0.22);
    k.part(body, 0.8, 0.18, 0.9, 0, 1.08, 1.0);
    k.part(glass, 1.6, 0.5, 1.25, 0, 1.22, -0.55, 0.22);
    k.part(body, 1.55, 0.16, 0.8, 0, 1.52, -0.65);
    for (const s of [-0.22, 0.22]) { k.part(stripe, 0.2, 0.03, 1.7, s, 1.03, 1.1, 0.01); k.part(stripe, 0.2, 0.03, 0.8, s, 1.61, -0.65, 0.01); }
    k.part(stripe, 1.9, 0.1, 0.35, 0, 1.12, -1.8);
    k.wheelsAt(0.95, 1.25, -1.3, 0.46);
    k.lamps(1.96, -1.96, 0.8, 0.62);
    return k;
  },
  limo() { // long, two-tone and stately
    const k = kit(), body = paint('#4b1e63'), top = paint('#e9dfc7');
    k.part(body, 1.85, 0.7, 4.5, 0, 0.82, 0, 0.32);
    k.part(glass, 1.65, 0.55, 2.2, 0, 1.42, -0.55, 0.28);
    k.part(top, 1.7, 0.2, 2.05, 0, 1.76, -0.55, 0.1);
    k.part(chrome, 1.9, 0.08, 4.2, 0, 0.95, 0, 0.03);
    for (let i = -3; i <= 3; i++) k.part(chrome, 0.07, 0.4, 0.08, i * 0.14, 0.82, 2.27, 0.03);
    k.wheelsAt(0.93, 1.5, -1.5, 0.46);
    k.lamps(2.27, -2.27, 0.82, 0.68);
    return k;
  },
  crawler() { // a rounded future off-roader
    const k = kit(), body = paint('#dfe6ee'), accent = paint('#00b4a8');
    k.part(body, 1.9, 0.8, 3.2, 0, 1.15, 0, 0.4);
    k.part(glass, 1.55, 0.7, 1.7, 0, 1.78, 0.1, 0.35);
    k.part(accent, 1.95, 0.14, 3.25, 0, 1.0, 0, 0.05);
    k.part(accent, 1.2, 0.12, 0.5, 0, 2.2, -0.1);
    k.part(lampOn, 1.3, 0.1, 0.08, 0, 1.35, 1.62, 0.03);
    k.part(tail, 1.3, 0.1, 0.08, 0, 1.35, -1.62, 0.03);
    k.wheelsAt(1.08, 1.15, -1.15, 0.66);
    return k;
  },
  hover() { // no wheels: it floats
    const k = kit(), body = paint('#ff2e63'), ring = new THREE.MeshBasicMaterial({ color: '#5ef2ff' });
    k.part(body, 1.7, 0.45, 3.6, 0, 1.3, 0, 0.22);
    k.part(glass, 1.2, 0.5, 1.4, 0, 1.68, -0.1, 0.25);
    for (const s of [-1.25, 1.25]) {
      k.part(body, 0.9, 0.12, 0.8, s * 0.8, 1.2, -0.8, 0.05);
      for (const z of [1.1, -1.2]) {
        const t = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.1, 8, 24).rotateX(Math.PI / 2), ring);
        t.position.set(s * 0.95, 0.95, z); k.group.add(t);
      }
    }
    k.lamps(1.81, -1.81, 1.32, 0.55);
    return k;
  }
};

export const CARS = [
  { id: 'taxi', name: 'Accra taxi', need: 0, speed: 23 },
  { id: 'vintage', name: 'Old timer', need: 2, speed: 21 },
  { id: 'muscle', name: '’69 style muscle', need: 4, speed: 28 },
  { id: 'limo', name: 'Grand saloon', need: 6, speed: 25 },
  { id: 'crawler', name: 'Future crawler', need: 8, speed: 29 },
  { id: 'hover', name: 'Sky runner', need: 10, speed: 33 }
];

export function buildCar(id) {
  const { group, wheels } = BUILD[id]();
  return { body: group, wheels, floats: id === 'hover' };
}
