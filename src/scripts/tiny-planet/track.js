// The race track: one closed loop that winds around a small planet.
// Everything on the planet is placed with three numbers: how far along the loop (s),
// how far to the right of the centre line (x), and how high above the ground (y).
import * as THREE from 'three';

const SAMPLES = 1600;

export function makeTrack(R, shape) {
  const { a1, a2, p1, p2 } = shape;
  const raw = [];
  const N = 2400;
  for (let i = 0; i <= N; i++) {
    const phi = (i / N) * Math.PI * 2;
    const th = a1 * Math.sin(2 * phi + p1) + a2 * Math.sin(3 * phi + p2);
    raw.push(new THREE.Vector3(Math.cos(th) * Math.cos(phi), Math.sin(th), Math.cos(th) * Math.sin(phi)).multiplyScalar(R));
  }
  // Re-sample so equal steps in s are equal distances on the ground.
  const cum = [0];
  for (let i = 1; i <= N; i++) cum.push(cum[i - 1] + raw[i].distanceTo(raw[i - 1]));
  const L = cum[N];
  const pos = [], up = [], fwd = [], right = [];
  let j = 0;
  for (let k = 0; k < SAMPLES; k++) {
    const target = (k / SAMPLES) * L;
    while (cum[j + 1] < target) j++;
    const f = (target - cum[j]) / (cum[j + 1] - cum[j]);
    pos.push(raw[j].clone().lerp(raw[j + 1], f).setLength(R));
  }
  for (let k = 0; k < SAMPLES; k++) {
    const n = pos[k].clone().normalize();
    const t = pos[(k + 1) % SAMPLES].clone().sub(pos[(k - 1 + SAMPLES) % SAMPLES]);
    t.addScaledVector(n, -t.dot(n)).normalize();
    up.push(n); fwd.push(t); right.push(new THREE.Vector3().crossVectors(t, n).normalize());
  }
  const step = L / SAMPLES;

  const wrap = (s) => ((s % L) + L) % L;
  // Frame at s: position on the centre line and the three directions there.
  function frame(s, out) {
    const u = wrap(s) / step;
    const i = Math.floor(u) % SAMPLES, i2 = (i + 1) % SAMPLES, f = u - Math.floor(u);
    out.p.copy(pos[i]).lerp(pos[i2], f);
    out.n.copy(up[i]).lerp(up[i2], f).normalize();
    out.t.copy(fwd[i]).lerp(fwd[i2], f).normalize();
    out.b.copy(right[i]).lerp(right[i2], f).normalize();
    return out;
  }
  const newFrame = () => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3(), b: new THREE.Vector3() });
  const tmp = newFrame();
  // World point at (s, x, y).
  function point(s, x, y, out = new THREE.Vector3()) {
    frame(s, tmp);
    return out.copy(tmp.p).addScaledVector(tmp.b, x).setLength(R + y);
  }

  // Ground distance from a direction on the planet to the nearest point of the centre line.
  const coarse = up.filter((_, k) => k % 4 === 0);
  function distance(dir) {
    let best = -2;
    for (const c of coarse) { const d = c.dot(dir); if (d > best) best = d; }
    return Math.acos(Math.min(1, best)) * R;
  }
  // Nearest s for a direction (slow, used only while building).
  function nearest(dir) {
    let best = -2, k = 0;
    for (let i = 0; i < SAMPLES; i += 2) { const d = up[i].dot(dir); if (d > best) { best = d; k = i; } }
    return k * step;
  }

  return { R, L, frame, newFrame, point, distance, nearest, wrap, pos, up, fwd, right, SAMPLES, step };
}

// Small deterministic random numbers, so each planet is the same every visit.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth 3D noise for hills and patches of colour.
function hash3(x, y, z) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  return l(
    l(l(hash3(xi, yi, zi), hash3(xi + 1, yi, zi), u), l(hash3(xi, yi + 1, zi), hash3(xi + 1, yi + 1, zi), u), v),
    l(l(hash3(xi, yi, zi + 1), hash3(xi + 1, yi, zi + 1), u), l(hash3(xi, yi + 1, zi + 1), hash3(xi + 1, yi + 1, zi + 1), u), v),
    w
  );
}
export const fbm = (x, y, z) => noise3(x, y, z) * 0.55 + noise3(x * 2.1, y * 2.1, z * 2.1) * 0.3 + noise3(x * 4.3, y * 4.3, z * 4.3) * 0.15;
export const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
