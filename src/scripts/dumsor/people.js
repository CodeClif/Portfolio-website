// Neighbours. The body joins the big shape; a moving arm or head can be its own small one.
const SKINS = [0x6b3f27, 0x7a4a2e, 0x55321f, 0x8a5535];

export function person(p, rand, x, y, z, o = {}) {
  const skin = o.skin ?? SKINS[Math.floor(rand() * SKINS.length)];
  const shirt = o.shirt ?? [0xd8452f, 0x2f7a6a, 0xe6c23a, 0x3d5bb0, 0xd9d4c6, 0x9a3f7a][Math.floor(rand() * 6)];
  const legs = o.legs ?? [0x2a2f4a, 0x4a3328, 0x1e1e24][Math.floor(rand() * 3)];
  const s = o.size ?? 1, face = o.face ?? 1; // face: 1 looks right, -1 looks left
  const at = (dx, dy, dz = 0) => [x + dx * s * face, y + dy * s, z + dz * s];
  const seat = o.pose === 'sit', hip = seat ? 0.55 : 0.82;
  for (const side of [-0.11, 0.11]) {
    if (seat) {
      p.rod(legs, at(0, hip, side), at(0.4, hip, side), 0.17 * s);
      p.rod(legs, at(0.4, hip, side), at(0.42, 0.06, side), 0.14 * s);
    } else p.rod(legs, at(0, hip, side), at(side * 0.4, 0.04, side), 0.16 * s);
  }
  if (o.dress) p.cone(shirt, ...at(seat ? 0.04 : 0, hip - (seat ? 0 : 0.12)), 0.6 * s, 0.55 * s, 0.45 * s);
  p.cone(shirt, ...at(0, hip + 0.32), 0.46 * s, 0.66 * s, 0.32 * s);
  p.can(skin, ...at(0, hip + 0.68), 0.11 * s, 0.14 * s);
  p.ball(skin, ...at(0.02, hip + 0.88), 0.32 * s, 0.35 * s, 0.31 * s);
  if (o.wrap) p.ball(o.wrap, ...at(-0.02, hip + 1.07), 0.36 * s, 0.24 * s, 0.34 * s);
  else p.ball(0x15100e, ...at(-0.03, hip + 0.95), 0.34 * s, 0.26 * s, 0.33 * s);
  const hands = o.hands ?? [[0.12, hip - 0.04], [0.16, hip - 0.02]];
  hands.forEach((h, i) => {
    if (!h) return;
    const side = i ? 0.24 : -0.24;
    const elbow = at((h[0]) * 0.45 - 0.03, (hip + 0.55 + h[1]) / 2 - 0.1, side);
    p.rod(shirt, at(0, hip + 0.56, side), elbow, 0.12 * s);
    p.rod(skin, elbow, at(h[0], h[1], side * 0.7), 0.09 * s);
    p.ball(skin, ...at(h[0], h[1], side * 0.7), 0.11 * s);
  });
}
