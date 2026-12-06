// Accra on one evening: the street the camera walks down, and the city behind it.
import * as THREE from 'three';
import { pile, seeded, SOLID, GRID, FLAME } from './kit.js';
import { person } from './people.js';

export const GAP = 15; // distance between the places the camera stops at
export const PLACES = 10;
const WALLS = [0xd99a3c, 0xb8603a, 0x3f8a80, 0x7c6aa8, 0xc9b79a, 0x5b7fae, 0xa9473f, 0x8a9a5b];
const ROOFS = [0x8a3524, 0x5d6470, 0x7a4a30, 0x3c5560];
const SKY_WINDOWS = [0xffd890, 0xffe9bd, 0xbfe0ff];

export function buildCity(material) {
  const group = new THREE.Group();
  const movers = [], signs = [], lamps = [], cars = [];
  const rand = seeded(1914);
  const pick = (list) => list[Math.floor(rand() * list.length)];

  // a candle, lantern, torch or phone: a glowing dot that also lights what is near
  const light = (p, x, y, z, colour = 0xffb04a, strength = 1, reach = 5, size = 0.12) => {
    p.ball(colour, x, y, z, size, size * 1.5, size, FLAME);
    lamps.push({ at: new THREE.Vector3(x, y + 0.1, z + 0.25), colour: new THREE.Color(colour), strength, reach, car: false });
  };

  function sign(text, x, y, z, w, back = '#123f7a', ink = '#f4ecdc') {
    const canvas = document.createElement('canvas');
    canvas.width = 768; canvas.height = 144;
    const c = canvas.getContext('2d');
    c.fillStyle = back; c.fillRect(0, 0, 768, 144);
    c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '900 96px system-ui, sans-serif'; c.fillText(text, 384, 78, 736);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.1, w * 1.1 * 144 / 768), new THREE.MeshBasicMaterial({ map }));
    mesh.position.set(x, y, z);
    group.add(mesh); signs.push(mesh);
  }

  function window_(p, x, y, z, w, h, who) {
    p.box(0x3a2418, x, y, z, w + 0.14, h + 0.14, 0.08);
    if (who) {
      // someone sitting up by a candle
      p.pane(0x7a4a24, x, y, z + 0.05, w, h, SOLID);
      p.cone(pick(WALLS), x - w * 0.14, y - h * 0.25, z + 0.12, w * 0.42, h * 0.5, 0.12);
      p.ball(0x4a2c1c, x - w * 0.12, y + h * 0.12, z + 0.14, w * 0.26, h * 0.3, 0.12);
      light(p, x + w * 0.26, y - h * 0.12, z + 0.16, 0xffa83a, 0.55, 2.4, 0.08);
      p.box(0xe9e2d0, x + w * 0.26, y - h * 0.32, z + 0.14, 0.05, h * 0.32, 0.05);
    } else p.pane(pick(SKY_WINDOWS), x, y, z + 0.05, w, h, GRID);
    p.box(0x3a2418, x, y, z + 0.17, 0.05, h, 0.03);
    p.box(0x3a2418, x, y, z + 0.17, w, 0.04, 0.03);
    p.box(0x5a3a28, x, y - h / 2 - 0.1, z + 0.12, w + 0.28, 0.08, 0.28);
  }

  function house(p, x, z, w, h, d, windows = true) {
    const wall = pick(WALLS);
    p.box(wall, x, h / 2, z, w, h, d);
    p.box(pick(ROOFS), x, h + 0.08, z, w + 0.35, 0.18, d + 0.35, 0.03 - rand() * 0.06);
    if (rand() < 0.45) { // a water tank on the roof
      p.can(rand() < 0.5 ? 0x20232a : 0x2e5aa0, x + w * 0.2, h + 0.85, z, 0.9, 0.95);
      p.box(0x444444, x + w * 0.2, h + 0.3, z, 0.8, 0.3, 0.8);
    }
    if (!windows) return;
    const cols = Math.max(1, Math.floor(w / 1.2)), rows = Math.max(1, Math.floor(h / 1.4));
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      if (rand() < 0.2) continue;
      const wx = x - w / 2 + (i + 0.5) * (w / cols), wy = 0.9 + j * 1.35;
      p.pane(rand() < 0.07 ? 0xffa040 : 0x151725, wx, wy, z + d / 2 + 0.012, 0.55, 0.65, SOLID);
      if (rand() < 0.15) { // a candle behind the glass, still there in the dark
        p.pane(0x8a4416, wx, wy, z + d / 2 + 0.02, 0.5, 0.6, FLAME);
        p.pane(0xffd070, wx + 0.1, wy - 0.08, z + d / 2 + 0.03, 0.1, 0.22, FLAME);
      } else if (rand() < 0.7) p.pane(pick(SKY_WINDOWS), wx, wy, z + d / 2 + 0.02, 0.5, 0.6, GRID);
    }
  }

  function palm(p, x, z, h) {
    const top = [x + (rand() - 0.5) * 0.8, h, z];
    p.rod(0x6a4a30, [x, 0, z], top, 0.22);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      p.rod(0x2f6a3a, top, [top[0] + Math.cos(a) * 1.3, h - 0.5, top[2] + Math.sin(a) * 1.3], 0.14);
    }
  }

  function car(p, x, z, body, face = 1, lights = false, long = 2.4) {
    p.box(body, x, 0.62, z, long, 0.6, 1.25);
    p.box(body, x - face * 0.2, 1.17, z, long * 0.6, 0.55, 1.18);
    p.box(0x9fc4d8, x - face * 0.2, 1.2, z + 0.6, long * 0.5, 0.36, 0.02);
    for (const dx of [-long * 0.32, long * 0.32]) for (const dz of [-0.62, 0.62]) p.can(0x15151a, x + dx, 0.32, z + dz, 0.62, 0.2, 0.62, Math.PI / 2);
    if (!lights) return;
    for (const dz of [-0.4, 0.4]) p.ball(0xfff2c8, x + face * long / 2, 0.66, z + dz, 0.16, 0.16, 0.16, FLAME);
    lamps.push({ at: new THREE.Vector3(x + face * (long / 2 + 1.4), 0.8, z + 0.6), colour: new THREE.Color(0xfff0c8), strength: 1.1, reach: 6, car: true });
  }

  // ---------- ground, road, gutters ----------
  const span = GAP * (PLACES - 1), ground = pile();
  for (let x = -60; x < span + 60; x += 6) {
    ground.box(0x8a4a2c, x, -0.15, 0.6, 6, 0.3, 6.2);
    ground.box(0x3a3a42, x, -0.19, 6.4, 6, 0.3, 5.6);
    ground.box(0xc9b04a, x, -0.03, 6.4, 2.2, 0.02, 0.14);
    ground.box(0x2a2420, x, -0.2, 3.6, 6, 0.3, 0.3);
    ground.box(0x7a4128, x, -0.16, 16.2, 6, 0.3, 14);
    ground.box(0x4a2f26, x, -0.3, -45, 6, 0.3, 86);
  }
  group.add(ground.mesh(material));

  // ---------- the city behind, row after row ----------
  for (let row = 0; row < 8; row++) {
    const p = pile(), z = -8.5 - row * 7.5;
    for (let x = -48 + rand() * 3; x < span + 48;) {
      const w = 2.2 + rand() * 3.2, h = 1.8 + rand() * rand() * (3 + row * 1.5);
      if (rand() < 0.12) palm(p, x + 0.6, z + 1, 3.5 + rand() * 3);
      else house(p, x + w / 2, z + (rand() - 0.5) * 2, w, h, 3);
      x += w + 0.4 + rand() * 1.4;
    }
    group.add(p.mesh(material));
  }
  // a tall block, a mast and a church tower to steer by
  const far = pile();
  for (const [x, z, h] of [[20, -52, 17], [58, -62, 22], [104, -48, 15]]) {
    house(far, x, z, 7, h, 5);
    far.rod(0x888888, [x + 2, h, z], [x + 2, h + 5, z], 0.14);
    far.ball(0xff3b30, x + 2, h + 5, z, 0.35, 0.35, 0.35, FLAME);
  }
  group.add(far.mesh(material));
  // the other side of the road, low so we see over it
  const near = pile();
  for (let x = -40; x < span + 40; x += 5 + rand() * 3) {
    house(near, x, 22 + rand() * 3, 2 + rand() * 2, 1.2 + rand() * 1.2, 2.4);
    if (rand() < 0.3) palm(near, x + 2.5, 19, 3 + rand() * 2);
  }
  group.add(near.mesh(material));

  // ---------- the street, one place at a time ----------
  const places = Array.from({ length: PLACES }, pile);
  const wires = pile();

  // the houses that make the street wall; a place can keep its middle open for a shop
  places.forEach((p, i) => {
    const x = i * GAP, wall = WALLS[i % WALLS.length];
    // shop shell: back wall, side walls, floor above with windows, awning
    if (i !== 7 && i !== 8) {
      p.box(wall, x, 1.45, -3.1, 6.2, 2.9, 0.3);
      for (const dx of [-3, 3]) p.box(wall, x + dx, 1.45, -2.2, 0.3, 2.9, 1.8);
      p.box(wall, x, 4.35, -2.7, 6.4, 2.9, 1.1);
      p.box(0x5a3428, x, 2.92, -1.7, 6.8, 0.16, 1.4);
      p.box(ROOFS[i % ROOFS.length], x, 5.9, -2.5, 7, 0.2, 2);
      for (let k = 0; k < 3; k++) window_(p, x - 2 + k * 2, 4.35, -2.12, 1, 1.15, (i + k) % 3 === 1);
      p.box(0x6a4a30, x, 0.04, -1.9, 6, 0.08, 2.2);
    }
    // what lies between two places
    house(p, x + GAP / 2, -3.4, 3.4, 2.4 + rand() * 2.6, 2.4);
    for (const side of [-1, 1]) house(p, x + side * 4.7, -4.4, 2.4, 2 + rand() * 2, 2);
    if (i % 2) palm(p, x + GAP / 2 - 1.5, -0.8, 3.6 + rand());
    for (let k = 0; k < 3; k++) { // passers-by and sitters
      const px = x + GAP / 2 - 2.6 + k * 2 + rand(), pz = 0.4 + rand() * 1.8;
      person(p, rand, px, 0, pz, { face: rand() < 0.5 ? -1 : 1, dress: rand() < 0.5, hands: k === 1 ? [[0.28, 1.12], [0.1, 0.8]] : undefined });
      if (k === 1) light(p, px + 0.22, 1.18, pz + 0.18, 0xcfe4ff, 0.35, 1.8, 0.09);
    }
    for (let k = 0; k < 5; k++) p.box(pick(WALLS), x - 7 + rand() * 14, 0.2, -1 - rand() * 0.5, 0.4, 0.4, 0.4, 0, rand());
    // utility poles and the useless wires
    wires.can(0x4a3324, x + GAP / 2 + 1.6, 3.4, 2.9, 0.18, 6.8);
    wires.box(0x4a3324, x + GAP / 2 + 1.6, 6.4, 2.9, 1.2, 0.1, 0.1);
    for (const dy of [6.45, 6.15]) {
      const a = x + GAP / 2 + 1.6 - GAP;
      for (let k = 0; k < 6; k++) {
        const at = (t) => [a + GAP * t, dy - Math.sin(t * Math.PI) * 0.35, 2.9];
        wires.rod(0x101014, at(k / 6), at((k + 1) / 6), 0.025);
      }
    }
  });
  group.add(wires.mesh(material));

  const table = (p, x, y, z, w, d, colour = 0x6a432a) => {
    p.box(colour, x, y, z, w, 0.09, d);
    for (const dx of [-w / 2 + 0.08, w / 2 - 0.08]) for (const dz of [-d / 2 + 0.08, d / 2 - 0.08]) p.box(colour, x + dx, y / 2, z + dz, 0.08, y, 0.08);
  };
  const moving = (build, motion) => {
    const p = pile(); build(p);
    const mesh = p.mesh(material);
    group.add(mesh); movers.push({ mesh, motion });
    return mesh;
  };

  // 0: kelewele by lantern
  {
    const p = places[0], x = 0;
    sign('GOD IS GOOD', x - 0.1, 2.45, -2.9, 2.8);
    person(p, rand, x - 0.9, 0, 0.1, { shirt: 0xd8341f, wrap: 0xe8a11c, dress: true, pose: 'sit', hands: [[0.72, 1.02], [0.5, 0.9]] });
    p.can(0x6a432a, x - 0.9, 0.28, 0.1, 0.55, 0.5);
    table(p, x + 0.5, 0.82, 0.15, 1.7, 0.8);
    p.cone(0x1c1c20, x + 0.15, 0.96, 0.15, 0.8, 0.18, 0.8, Math.PI);
    for (let k = 0; k < 42; k++) p.box(pick([0xf08a1c, 0xd86a12, 0xf2a52c, 0xa8480e]), x + 0.15 + (rand() - 0.5) * 0.55, 1.05 + rand() * 0.08, 0.15 + (rand() - 0.5) * 0.4, 0.1, 0.08, 0.1, rand(), rand(), rand());
    light(p, x + 1.05, 1.12, 0.2, 0xffd27a, 1.7, 6.5, 0.2);
    p.box(0x2f7a6a, x + 2.1, 1.1, -2.9, 1, 2.2, 0.1);
    person(p, rand, x + 2.2, 0, 0.7, { face: -1 }); person(p, rand, x + 2.7, 0, -0.2, { face: -1, size: 0.62 });
    moving((q) => q.rod(0xd9d4c6, [0, 0, 0], [0.45, -0.18, 0], 0.05), (m, t) => { m.position.set(x - 0.2 + Math.sin(t * 3) * 0.07, 1.2, 0.2); m.rotation.y = Math.sin(t * 3) * 0.3; });
    for (let k = 0; k < 14; k++) {
      moving((q) => q.ball(0xffb03a, 0, 0, 0, 0.035, 0.035, 0.035, FLAME), (m, t) => {
        const u = (t * 0.5 + k / 14) % 1;
        m.position.set(x + 0.15 + Math.sin(k * 9 + u * 4) * 0.22, 1.1 + u * 0.8, 0.15); m.scale.setScalar(1 - u);
      });
    }
  }
  // 1: homework by one candle
  {
    const p = places[1], x = GAP;
    table(p, x + 0.2, 0.85, 0, 1.6, 0.8);
    person(p, rand, x - 0.7, 0, 0.05, { shirt: 0x7a3b3b, dress: true, pose: 'sit', size: 0.9, hands: [[0.68, 0.9], [0.55, 0.9]] });
    p.can(0x6a432a, x - 0.7, 0.24, 0.05, 0.45, 0.45);
    p.box(0xf0ead8, x - 0.02, 0.91, 0.1, 0.55, 0.03, 0.4);
    for (let k = 0; k < 4; k++) p.box(pick(WALLS), x + 0.75, 0.93 + k * 0.07, -0.1, 0.4, 0.065, 0.3, 0, rand() * 0.4);
    p.box(0xf0ead8, x + 0.4, 1.05, 0.15, 0.07, 0.32, 0.07);
    light(p, x + 0.4, 1.27, 0.15, 0xffa63a, 1.5, 5, 0.11);
    person(p, rand, x + 1.9, 0, -1.4, { face: -1, shirt: 0x3d5bb0, pose: 'sit', size: 0.65 });
    p.box(0x243a2c, x, 1.9, -2.9, 2.6, 1.3, 0.08);
    sign('BECE: MONDAY', x, 2.15, -2.84, 2.2, '#243a2c', '#d9e6d9');
  }
  // 2: the barber's clippers stop halfway
  {
    const p = places[2], x = GAP * 2;
    sign('BARBERING SHOP', x, 2.55, -1, 3.8, '#f0ead8', '#8a2a1c');
    p.box(0x8a2a2a, x - 0.2, 0.55, 0, 0.7, 0.14, 0.7); p.box(0x8a2a2a, x - 0.55, 1.0, 0, 0.14, 0.9, 0.7); p.can(0x999999, x - 0.2, 0.26, 0, 0.18, 0.5);
    person(p, rand, x - 0.3, 0.08, 0, { shirt: 0xd9d4c6, pose: 'sit' });
    p.cone(0xe8e4d8, x - 0.25, 1.05, 0, 0.9, 0.8, 0.7);
    p.box(0xc98a5a, x - 0.16, 1.62, 0.15, 0.13, 0.12, 0.2); // the half that is already cut
    person(p, rand, x + 0.75, 0, -0.35, { face: -1, shirt: 0x2f7a6a, hands: [[0.75, 1.68], [0.55, 1.3]] });
    p.box(0x20232a, x + 0.04, 1.69, -0.22, 0.2, 0.1, 0.1);
    light(p, x + 1.25, 1.5, 0.3, 0xdcebff, 1.4, 5.5, 0.1);
    person(p, rand, x + 1.45, 0, 0.2, { face: -1, size: 0.85, hands: [[0.28, 1.28], null] });
    for (let k = 0; k < 3; k++) { p.box(0x3a2418, x - 2 + k * 0.9, 1.75, -2.9, 0.7, 0.9, 0.06); p.pane(0x6a7a8a, x - 2 + k * 0.9, 1.75, -2.86, 0.6, 0.8, SOLID); }
    for (let k = 0; k < 2; k++) person(p, rand, x - 2.1 + k * 0.75, 0, -1.3, { pose: 'sit' });
  }
  // 3: the cold store, thawing
  {
    const p = places[3], x = GAP * 3;
    sign('COLD STORE', x, 2.55, -1, 3.2, '#0f5a78');
    p.box(0x9aaab4, x + 0.2, 0.55, -0.2, 2.1, 1, 0.95);
    p.box(0xb4c2ca, x + 0.2, 1.55, -0.68, 2.1, 0.1, 0.95, -1.15);
    p.box(0x9ab8c4, x + 0.2, 1.02, -0.2, 1.9, 0.1, 0.8);
    for (let k = 0; k < 16; k++) {
      const fx = x - 0.65 + (k % 8) * 0.24, fz = -0.4 + Math.floor(k / 8) * 0.36;
      p.ball(0x8fa8b8, fx, 1.12, fz, 0.34, 0.1, 0.13); p.cone(0x6a8494, fx - 0.2, 1.12, fz, 0.14, 0.1, 0.03, 0, 0, Math.PI / 2);
    }
    p.ball(0x6ea8c8, x + 0.8, 0.01, 0.55, 1.5, 0.02, 0.7);
    person(p, rand, x - 1.4, 0, 0.15, { shirt: 0x2f6a8a, wrap: 0xd8452f, dress: true, hands: [[0.12, 1.75], [0.6, 1.1]] });
    light(p, x + 1.2, 2.0, 0.6, 0xbfe0ff, 0.8, 5, 0.12);
    person(p, rand, x + 1.85, 0, 0.1, { face: -1, hands: [[0.82, 1.5], [0.3, 1.1]] });
    for (let k = 0; k < 3; k++) p.box(0x2a5a8a, x - 2.2 + k * 0.7, 0.3, -2.2, 0.6, 0.5, 0.6);
    moving((q) => q.ball(0xbfe8ff, 0, 0, 0, 0.05, 0.09, 0.05, FLAME), (m, t) => m.position.set(x + 1.27, 0.95 - (t * 0.9 % 1) * 0.9, 0.3));
  }
  // 4: three dresses due, the machine is dead
  {
    const p = places[4], x = GAP * 4;
    sign('NO. 1 FASHION', x, 2.55, -1, 3.4, '#7a1f5a');
    table(p, x, 0.85, 0, 1.4, 0.7, 0x3a2418);
    p.box(0x20232a, x + 0.1, 1.0, 0, 0.7, 0.18, 0.2); p.box(0x20232a, x + 0.38, 1.18, 0, 0.14, 0.36, 0.18); p.box(0x20232a, x + 0.12, 1.34, 0, 0.62, 0.14, 0.18);
    person(p, rand, x - 0.9, 0, 0.05, { shirt: 0x9a3f7a, wrap: 0x2f7a6a, dress: true, pose: 'sit', hands: [[0.75, 0.98], [0.55, 1.45]] });
    p.can(0x6a432a, x - 0.9, 0.25, 0.05, 0.45, 0.48);
    p.box(0xe6c23a, x - 0.1, 0.88, 0.25, 0.9, 0.04, 0.5); p.box(0xe6c23a, x - 0.1, 0.62, 0.52, 0.9, 0.5, 0.03);
    light(p, x + 0.65, 1.15, 0.2, 0xffb24a, 1.5, 5.5, 0.14);
    for (let k = 0; k < 3; k++) { // dresses on hangers
      const dx = x + 0.9 + k * 0.7;
      p.cone([0xd8452f, 0x3d5bb0, 0x2f9a6a][k], dx, 1.55, -2.5, 0.65, 1.15, 0.2);
      p.rod(0xcccccc, [dx - 0.25, 2.18, -2.5], [dx + 0.25, 2.18, -2.5], 0.03);
    }
    for (let k = 0; k < 7; k++) p.can(pick(WALLS), x - 2.4 + (k % 4) * 0.28, 0.3 + Math.floor(k / 4) * 0.5, -2.7, 0.22, 0.5);
  }
  // 5: one generator, thirty phones
  {
    const p = places[5], x = GAP * 5;
    sign('PHONE CHARGING', x, 2.55, -1, 3.6, '#e6c23a', '#20180a');
    table(p, x + 0.1, 0.95, -0.4, 2.8, 0.8);
    for (let k = 0; k < 30; k++) {
      const px = x - 1.15 + (k % 10) * 0.27, pz = -0.68 + Math.floor(k / 10) * 0.27;
      p.box(0x15151a, px, 1.02, pz, 0.15, 0.04, 0.22);
      p.pane(pick([0x6ee08a, 0x8ac8ff, 0xffd27a]), px, 1.07, pz + 0.05, 0.08, 0.05, FLAME);
    }
    lamps.push({ at: new THREE.Vector3(x, 1.6, 0.3), colour: new THREE.Color(0xa8d8ff), strength: 1.2, reach: 4.5, car: false });
    light(p, x + 1.3, 2.2, -0.2, 0xfff0c0, 1.5, 6, 0.18);
    person(p, rand, x - 0.2, 0, -1.2, { shirt: 0xd8452f });
    for (let k = 0; k < 5; k++) person(p, rand, x - 2.3 + k * 0.5 + (k > 2 ? 2.2 : 0), 0, 0.5 + (k % 2) * 0.5, { face: k > 2 ? -1 : 1, hands: [[0.32, 1.2], null] });
    p.box(0xd8452f, x + 2.4, 0.45, -1.2, 0.9, 0.7, 0.7); p.can(0x20232a, x + 2.4, 0.9, -1.2, 0.3, 0.2);
    for (let k = 0; k < 5; k++) moving((q) => q.ball(0x6a6a72, 0, 0, 0, 0.3, 0.3, 0.3), (m, t) => {
      const u = (t * 0.35 + k / 5) % 1;
      m.position.set(x + 2.4 + u * 0.7, 1 + u * 1.8, -1.2); m.scale.setScalar(0.3 + u * (1 - u) * 2.4);
    });
  }
  // 6: too hot to sleep inside
  {
    const p = places[6], x = GAP * 6;
    p.box(0x3d5bb0, x, 0.1, 0.1, 2.9, 0.06, 1.4);
    for (let k = 0; k < 6; k++) p.box(0xe6c23a, x - 1.2 + k * 0.48, 0.14, 0.1, 0.1, 0.02, 1.4);
    for (const [cx, shirt] of [[-0.55, 0xd9d4c6], [0.5, 0x2f9a6a]]) { // two children on the mat
      p.cone(shirt, x + cx, 0.28, 0.25, 0.3, 0.6, 0.24, 0, 0, Math.PI / 2);
      p.ball(0x6b3f27, x + cx - 0.42, 0.32, 0.25, 0.3);
      p.rod(0x6b3f27, [x + cx + 0.3, 0.24, 0.25], [x + cx + 0.75, 0.2, 0.3], 0.12);
    }
    person(p, rand, x - 1.55, 0, -0.2, { shirt: 0x2f7a6a, wrap: 0xd8452f, dress: true, pose: 'sit', hands: [null, [0.2, 0.7]] });
    p.can(0x6a432a, x - 1.55, 0.26, -0.2, 0.5, 0.5);
    moving((q) => { q.rod(0x7a4a2e, [-0.35, -0.25, 0], [0, 0, 0], 0.09); q.rod(0x6a4a30, [0, 0, 0], [0.18, 0.12, 0], 0.04); q.can(0xe6c23a, 0.36, 0.24, 0, 0.45, 0.04, 0.45, Math.PI / 2); },
      (m, t) => { m.position.set(x - 0.9, 0.95, 0.1); m.rotation.z = Math.sin(t * 5) * 0.4; });
    light(p, x + 1.7, 0.4, 0.4, 0xffb04a, 1.4, 5, 0.18);
    p.box(0x3a2418, x + 1.2, 1.05, -2.9, 1.1, 2.1, 0.08); // the door left open
    for (let k = 0; k < 8; k++) p.box(pick(WALLS), x - 2.6 + k * 0.4, 2.1 - (k % 2) * 0.06, -1.1, 0.32, 0.55, 0.03);
    p.rod(0x222222, [x - 2.9, 2.4, -1.1], [x + 0.6, 2.4, -1.1], 0.02);
  }
  // 7: the junction with no traffic lights
  {
    const p = places[7], x = GAP * 7;
    for (const dx of [-3.6, 3.6]) {
      p.can(0x3a3a40, x + dx, 1.6, 3.4, 0.16, 3.2); p.box(0x20232a, x + dx, 3.5, 3.4, 0.4, 1.05, 0.3);
      for (let k = 0; k < 3; k++) { p.ball(0x24262c, x + dx, 3.82 - k * 0.32, 3.57, 0.22); }
      p.ball([0xff3b30, 0x35e06a][dx > 0 ? 1 : 0], x + dx, dx > 0 ? 3.18 : 3.82, 3.6, 0.2, 0.2, 0.2, GRID);
    }
    house(p, x - 4, -3.5, 4, 4.2, 2); house(p, x + 3.6, -3.8, 4.4, 5.2, 2);
    car(p, x - 3.4, 4.9, 0xd8d4c8, 1, true, 3.4); p.box(0xe6a21c, x - 3.4, 0.78, 5.54, 3.3, 0.16, 0.02); // trotro
    car(p, x + 3.1, 7.5, 0x8a1f1f, -1, true); car(p, x + 0.4, 1.6, 0x2a4a8a, -1, true); car(p, x - 6.8, 7.6, 0x2f6a4a, 1, true);
    person(p, rand, x + 0.1, 0, 5.8, { shirt: 0xd8f24a, hands: [[-0.55, 1.95], [0.75, 1.35]] });
    for (let k = 0; k < 7; k++) person(p, rand, x - 2.4 + k * 0.8, 0, -0.8 - (k % 3) * 0.4, { dress: k % 2 === 0, face: k % 2 ? 1 : -1 });
  }
  // 8: the one house with a generator
  {
    const p = places[8], x = GAP * 8;
    p.box(0xb0a898, x, 2.5, -3.2, 5.4, 5, 2);
    p.box(0x8a3524, x, 5.15, -3.1, 6, 0.3, 2.6);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      p.box(0x3a2418, x - 1.7 + i * 1.7, 1.9 + j * 1.8, -2.18, 1.15, 1.15, 0.05);
      p.pane(0xd9b868, x - 1.7 + i * 1.7, 1.9 + j * 1.8, -2.14, 1, 1, FLAME);
    }
    p.box(0xb8a890, x - 2.4, 0.9, -0.9, 2.2, 1.8, 0.3); p.box(0xb8a890, x + 2.4, 0.9, -0.9, 2.2, 1.8, 0.3);
    for (let k = 0; k < 11; k++) p.box(0x20232a, x - 1.25 + k * 0.25, 0.8, -0.9, 0.06, 1.6, 0.06);
    lamps.push({ at: new THREE.Vector3(x, 2.6, -0.6), colour: new THREE.Color(0xffe6a8), strength: 0.9, reach: 8, car: false });
    for (let k = 0; k < 3; k++) person(p, rand, x - 2 + k * 0.7, 0, 0.7 + k * 0.2, { size: 0.65 + k * 0.1 }); // children looking in
    p.box(0xe6a21c, x + 3.7, 0.4, -0.3, 0.9, 0.7, 0.6);
  }
  // 9: the chop bar, waiting by phone torch
  {
    const p = places[9], x = GAP * 9;
    sign('CHOP BAR', x, 2.55, -1, 2.8, '#8a2a1c');
    p.box(0x15151a, x, 1.85, -2.85, 1.8, 1.05, 0.1); p.pane(0x8ac8ff, x, 1.85, -2.78, 1.65, 0.92, GRID); p.pane(0x2f9a4a, x, 1.72, -2.77, 1.65, 0.5, GRID);
    for (const dx of [-1.35, 1.35]) { table(p, x + dx, 0.72, 0.2, 1, 0.8); p.can(0x20232a, x + dx - 0.2, 0.87, 0.2, 0.34, 0.18); p.can(0x8a1f1f, x + dx + 0.25, 0.92, 0.25, 0.13, 0.32); }
    for (const [dx, face] of [[-2.2, 1], [-0.5, -1], [0.5, 1], [2.2, -1]]) person(p, rand, x + dx, 0, 0.2, { face, pose: 'sit', hands: [[0.5, 0.95], [0.3, 1.05]] });
    for (let k = 0; k < 4; k++) person(p, rand, x - 1.5 + k, 0, -1.7, { pose: 'sit', face: k < 2 ? 1 : -1 });
    light(p, x - 1.35, 0.95, 0.35, 0xdcebff, 1.2, 4, 0.08); light(p, x + 1.35, 1.1, 0.35, 0xffb04a, 1.4, 5, 0.12);
  }
  for (const p of places) group.add(p.mesh(material));

  return { group, movers, signs, lamps };
}
