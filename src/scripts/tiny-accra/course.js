// The shape of the dirt track (rollers, table tops, gap jumps) and where the trouble on the road goes.
// Heights are kept in a fine table so riders can follow the ground and fly off the lips.
import { smooth } from './track.js';

const STEP = 0.1;
export const LIP = { slope: 0.47 };

export function makeCourse(L, cfg, rand) {
  const N = Math.ceil(L / STEP) + 2;
  const H = new Float32Array(N);
  const features = [], spots = [];
  const set = (s, h) => { const i = Math.round(s / STEP); if (i >= 0 && i < N) H[i] = Math.max(H[i], h); };
  const paint = (s0, len, fn) => { for (let u = 0; u <= len; u += STEP) set(s0 + u, fn(u / len)); };

  const shapes = {
    rollers(s0) {
      const n = 3, len = 5.6, A = 0.6;
      for (let k = 0; k < n; k++) paint(s0 + k * len, len, (u) => A * Math.sin(Math.PI * u) ** 2);
      features.push({ type: 'rollers', s0, s1: s0 + n * len });
      return n * len;
    },
    table(s0) {
      const up = 5.6, top = 6, down = 12, Hh = 1.6;
      paint(s0, up, (u) => Hh * u ** 1.6);
      paint(s0 + up, top, () => Hh);
      paint(s0 + up + top, down, (u) => Hh * (1 - smooth(0, 1, u)));
      features.push({ type: 'table', s0, lip: s0 + up, s1: s0 + up + top + down });
      return up + top + down;
    },
    gap(s0) {
      const up = 5.6, Hh = 1.7, drop = 0.9, gap = 7 + rand() * 2, face = 1.1, HL = 1.5, back = 17;
      paint(s0, up, (u) => Hh * u ** 1.6);
      paint(s0 + up, drop, (u) => Hh * (1 - u));
      const l0 = s0 + up + drop + gap;
      paint(l0, face, (u) => HL * u);
      paint(l0 + face, back, (u) => HL * (1 - smooth(0, 1, u)));
      features.push({ type: 'gap', s0, lip: s0 + up, pit0: s0 + up + drop, pit1: l0, land0: l0 + face, s1: l0 + face + back });
      return up + drop + gap + face + back;
    }
  };

  // what happens along one lap
  const pool = cfg.course.flatMap(([t, w]) => Array(w).fill(t));
  let s = 70;
  const tunnelAt = L * 0.46;
  let tunnel = null, last = '';
  while (s < L - 60) {
    if (!tunnel && s > tunnelAt) {
      tunnel = { s0: s, s1: s + 58 };
      shapes.rollers(s + 16);
      s += 58 + 14;
      continue;
    }
    let type = pool[Math.floor(rand() * pool.length)];
    if (type === last) type = pool[Math.floor(rand() * pool.length)];
    last = type;
    if (shapes[type]) s += shapes[type](s);
    else if (type === 'crossing') { spots.push({ type, s: s + 6 }); s += 12; }
    else if (type === 'herd') { spots.push({ type, s: s + 4, animal: cfg.herd }); s += 9; }
    else if (type === 'holes') { const n = 2 + Math.floor(rand() * 3); for (let k = 0; k < n; k++) spots.push({ type: cfg.hole, s: s + k * 3.5 + rand() * 2, x: (rand() * 2 - 1) * 4.4 }); s += n * 3.5 + 4; }
    else if (type === 'gutter') { spots.push({ type: cfg.gutter, s: s + 2 }); s += 5; }
    s += 12 + rand() * 14;
  }

  const height = (s) => {
    const u = (((s % L) + L) % L) / STEP, i = Math.floor(u), f = u - i;
    return H[i] * (1 - f) + H[Math.min(N - 1, i + 1)] * f;
  };
  const slope = (s) => (height(s + 0.15) - height(s - 0.15)) / 0.3;
  return { height, slope, features, spots, tunnel, L };
}
