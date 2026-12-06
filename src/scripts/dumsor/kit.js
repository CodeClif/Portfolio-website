// Building blocks for the city. Everything solid goes into a few big merged shapes, with the
// colour and the kind of light stored on every corner, so a whole city stays cheap to draw.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// kinds of surface: painted by the lamps / lit only while the grid is on / always glowing
export const SOLID = 0, GRID = 1, FLAME = 2;

export function seeded(seed) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}

const unit = {
  box: new THREE.BoxGeometry(1, 1, 1),
  can: new THREE.CylinderGeometry(0.5, 0.5, 1, 8),
  cone: new THREE.CylinderGeometry(0.3, 0.5, 1, 8),
  ball: new THREE.SphereGeometry(0.5, 9, 7),
  face: new THREE.PlaneGeometry(1, 1)
};
const tint = new THREE.Color();
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();

export function pile() {
  const parts = [];
  function add(shape, colour, kind, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    const g = unit[shape].clone().toNonIndexed();
    g.deleteAttribute('uv');
    m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), new THREE.Vector3(w, h, d));
    g.applyMatrix4(m);
    const n = g.attributes.position.count, colours = new Float32Array(n * 3), kinds = new Float32Array(n).fill(kind);
    tint.set(colour);
    for (let i = 0; i < n; i++) tint.toArray(colours, i * 3);
    g.setAttribute('colour', new THREE.BufferAttribute(colours, 3));
    g.setAttribute('kind', new THREE.BufferAttribute(kinds, 1));
    parts.push(g);
  }
  const api = {
    box: (c, x, y, z, w, h, d, rx, ry, rz, kind = SOLID) => add('box', c, kind, x, y, z, w, h, d, rx, ry, rz),
    can: (c, x, y, z, w, h, d = w, rx, ry, rz, kind = SOLID) => add('can', c, kind, x, y, z, w, h, d, rx, ry, rz),
    cone: (c, x, y, z, w, h, d = w, rx, ry, rz, kind = SOLID) => add('cone', c, kind, x, y, z, w, h, d, rx, ry, rz),
    ball: (c, x, y, z, w, h = w, d = w, kind = SOLID) => add('ball', c, kind, x, y, z, w, h, d),
    pane: (c, x, y, z, w, h, kind = GRID, ry = 0) => add('face', c, kind, x, y, z, w, h, 1, 0, ry),
    // a rod between two points: wires, arms, legs, table legs
    rod(c, a, b, thick, kind = SOLID) {
      const from = new THREE.Vector3(...a), way = new THREE.Vector3(...b).sub(from), length = way.length();
      e.setFromQuaternion(q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()));
      const mid = from.addScaledVector(way, 0.5);
      add('can', c, kind, mid.x, mid.y, mid.z, thick, length, thick, e.x, e.y, e.z);
    },
    mesh(material) {
      const g = mergeGeometries(parts);
      for (const part of parts) part.dispose();
      parts.length = 0;
      return new THREE.Mesh(g, material);
    }
  };
  return api;
}
