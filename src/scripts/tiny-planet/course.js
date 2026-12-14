// The shape of the dirt loop around the planet: big sculpted box jumps, rollers, the cave,
// a gap past the pond, and the rock you climb and launch off.
// Heights live in a fine table so the bike can follow the ground and fly off the lips.
import { smooth } from './track.js';

const STEP = 0.05;

export function makeCourse(L) {
  const N = Math.ceil(L / STEP) + 2;
  const H = new Float32Array(N);
  const features = [];
  const set = (s, h) => { const i = Math.round(s / STEP); if (i >= 0 && i < N) H[i] = Math.max(H[i], h); };
  const paint = (s0, len, fn) => { for (let u = 0; u <= len; u += STEP) set(s0 + u, fn(u / len)); };

  const box = (s0, Hh = 2.8, top = 6) => { // a big block of dirt: ramp up, flat deck, long landing
    const up = 7.5, down = 12;
    paint(s0, up, (u) => Hh * u ** 1.7);
    paint(s0 + up, top, () => Hh);
    paint(s0 + up + top, down, (u) => Hh * (1 - smooth(0, 1, u)));
    features.push({ type: 'box', s0, lip: s0 + up, s1: s0 + up + top + down, h: Hh });
    return up + top + down;
  };
  const rollers = (s0, n = 3) => {
    const len = 4.8, A = 0.7;
    for (let k = 0; k < n; k++) paint(s0 + k * len, len, (u) => A * Math.sin(Math.PI * u) ** 2);
    features.push({ type: 'rollers', s0, s1: s0 + n * len });
    return n * len;
  };
  const gap = (s0) => {
    const up = 6, Hh = 2.2, drop = 0.6, pit = 6, face = 0.8, HL = 2, back = 13;
    paint(s0, up, (u) => Hh * u ** 1.7);
    paint(s0 + up, drop, (u) => Hh * (1 - u));
    const l0 = s0 + up + drop + pit;
    paint(l0, face, (u) => HL * u);
    paint(l0 + face, back, (u) => HL * (1 - smooth(0, 1, u)));
    features.push({ type: 'gap', s0, lip: s0 + up, pit0: s0 + up + drop, pit1: l0, s1: l0 + face + back });
    return up + drop + pit + face + back;
  };
  const climb = (s0) => { // up the big rock, off its lip into the sky, a long landing down the far side
    const up = 13, Hh = 4, land = 17;
    paint(s0, up, (u) => Hh * (u < 0.7 ? smooth(0, 1, u / 0.7) * 0.8 : 0.8 + 0.2 * ((u - 0.7) / 0.3) ** 1.6));
    paint(s0 + up, 0.6, (u) => Hh * (1 - 0.12 * u));
    paint(s0 + up + 0.6, land, (u) => Hh * 0.88 * (1 - smooth(0, 1, u)));
    features.push({ type: 'climb', s0, lip: s0 + up, s1: s0 + up + 0.6 + land });
    return up + 0.6 + land;
  };

  // one lap, in order
  let s = 8;
  s += box(s) + 4;
  s += rollers(s) + 4;
  const tunnel = { s0: s, s1: s + 28 };
  s += 28 + 5;
  s += gap(s) + 4;
  const rock = { s0: s };
  s += climb(s); rock.s1 = s;
  s += 4;
  if (s + 26 < L) s += box(s, 2.2, 4) + 2;

  const height = (s) => {
    const u = (((s % L) + L) % L) / STEP, i = Math.floor(u), f = u - i;
    return H[i] * (1 - f) + H[Math.min(N - 1, i + 1)] * f;
  };
  const slope = (s) => (height(s + 0.12) - height(s - 0.12)) / 0.24;
  return { height, base: height, slope, features, tunnel, rock, L, used: s };
}
