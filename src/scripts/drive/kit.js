// Small helpers: every still thing in the town is poured into a few big meshes, so a phone draws very little.
import * as THREE from 'three';

export function soup() {
  const pos = [], nor = [], col = [];
  const v = new THREE.Vector3(), c = new THREE.Color(), n = new THREE.Matrix3();
  return {
    add(geometry, color, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
      const g = geometry.index ? geometry.toNonIndexed() : geometry;
      const m = new THREE.Matrix4().compose(v.set(x, y, z).clone(), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
      n.getNormalMatrix(m);
      c.set(color);
      const p = g.attributes.position, q = g.attributes.normal, a = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        a.fromBufferAttribute(p, i).applyMatrix4(m); pos.push(a.x, a.y, a.z);
        a.fromBufferAttribute(q, i).applyMatrix3(n).normalize(); nor.push(a.x, a.y, a.z);
        col.push(c.r, c.g, c.b);
      }
    },
    mesh() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    }
  };
}

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (r, h, s = 12, top = r) => new THREE.CylinderGeometry(top, r, h, s);

export function sign(text) {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  const font = '800 64px system-ui, sans-serif';
  g.font = font;
  canvas.width = Math.ceil(g.measureText(text).width) + 60; canvas.height = 104;
  g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#fff'; g.beginPath(); g.roundRect(0, 0, canvas.width, 104, 52); g.fill();
  g.fillStyle = '#17181a'; g.fillText(text, canvas.width / 2, 56);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthWrite: false }));
  sprite.scale.set(canvas.width / 52, 2, 1);
  return sprite;
}

// a soft round patch, used for shadows under moving things and for pools of light at night
export function glow(color, additive = false) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d');
  const r = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  r.addColorStop(0, color); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
}
