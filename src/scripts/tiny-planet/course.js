// The shape of the dirt loop around the planet: a box jump, rollers, the cave, a gap jump,
// the rock climb with its big kicker, and a few side kickers you can steer onto.
// Heights live in a fine table so the bike can follow the ground and fly off the lips.
import { smooth } from './track.js';

const STEP = 0.05;

export function makeCourse(L) {
  const N = Math.ceil(L / STEP) + 2;
  const H = new Float32Array(N);
  const features = [], kickers = [];
  const set = (s, h) => { const i = Math.round(s / STEP); if (i >= 0 && i < N) H[i] = Math.max(H[i], h); };
  const paint = (s0, len, fn) => { for (let u = 0; u <= len; u += STEP) set(s0 + u, fn(u / len)); };

  const box = (s0) => { // a big box jump: kicker up, flat deck, long landing
    const up = 4.5, top = 5, down = 10, Hh = 1.9;
    paint(s0, up, (u) => Hh * u ** 1.7);
    paint(s0 + up, top, () => Hh);
    paint(s0 + up + top, down, (u) => Hh * (1 - smooth(0, 1, u)));
    features.push({ type: 'box', s0, lip: s0 + up, s1: s0 + up + top + down });
    return up + top + down;
  };
  const rollers = (s0, n = 3) => {
    const len = 4.6, A = 0.55;
    for (let k = 0; k < n; k++) paint(s0 + k * len, len, (u) => A * Math.sin(Math.PI * u) ** 2);
    features.push({ type: 'rollers', s0, s1: s0 + n * len });
    return n * len;
  };
  const gap = (s0) => {
    const up = 4.5, Hh = 1.7, drop = 0.8, pit = 5.5, face = 0.9, HL = 1.5, back = 14;
    paint(s0, up, (u) => Hh * u ** 1.7);
    paint(s0 + up, drop, (u) => Hh * (1 - u));
    const l0 = s0 + up + drop + pit;
    paint(l0, face, (u) => HL * u);
    paint(l0 + face, back, (u) => HL * (1 - smooth(0, 1, u)));
    features.push({ type: 'gap', s0, lip: s0 + up, pit0: s0 + up + drop, pit1: l0, s1: l0 + face + back });
    return up + drop + pit + face + back;
  };
  const climb = (s0) => { // up the rock, off the kicker at the top, a long landing down the far side
    const up = 12, Hh = 3.4, land = 16;
    paint(s0, up, (u) => Hh * (u < 0.7 ? smooth(0, 1, u / 0.7) * 0.82 : 0.82 + 0.18 * ((u - 0.7) / 0.3) ** 1.6));
    paint(s0 + up, 0.6, (u) => Hh * (1 - 0.12 * u));
    paint(s0 + up + 0.6, land, (u) => Hh * 0.88 * (1 - smooth(0, 1, u)));
    features.push({ type: 'climb', s0, lip: s0 + up, s1: s0 + up + 0.6 + land });
    return up + 0.6 + land;
  };

  // one lap, in order (scaled to fit)
  let s = 10;
  s += box(s) + 5;
  kickers.push({ s: s + 1, x: -1.9 }); s += 8;
  s += rollers(s) + 4;
  const tunnel = { s0: s, s1: s + 24 };
  s += 24 + 5;
  s += gap(s) + 4;
  kickers.push({ s: s + 1, x: 1.9 }); s += 8;
  const rock = { s0: s };
  s += climb(s); rock.s1 = s;
  s += 4;
  if (s + 12 < L) { s += rollers(s, 2) + 2; }

  // side kickers: a small ramp on one side of the track (steer onto it for air)
  const K = { len: 2.6, half: 1.25, h: 1.0 };
  const kick = (s0, x) => {
    let best = 0;
    for (const k of kickers) {
      let ds = s0 - k.s; ds = ((ds % L) + L) % L; if (ds > L / 2) ds -= L;
      if (ds < 0 || ds > K.len || Math.abs(x - k.x) > K.half) continue;
      best = Math.max(best, K.h * (ds / K.len) ** 1.7);
    }
    return best;
  };
  const base = (s) => {
    const u = (((s % L) + L) % L) / STEP, i = Math.floor(u), f = u - i;
    return H[i] * (1 - f) + H[Math.min(N - 1, i + 1)] * f;
  };
  const height = (s, x = 0) => Math.max(base(s), kick(s, x));
  const slope = (s, x = 0) => (height(s + 0.12, x) - height(s - 0.12, x)) / 0.24;
  return { height, base, slope, features, kickers, kicker: K, tunnel, rock, L, used: s };
}
