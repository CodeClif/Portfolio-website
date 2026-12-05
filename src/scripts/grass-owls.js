// Night belongs to the owls: six kinds found in Ghana, drawn in code and
// flown across the sky as flat sprites with four wing positions.
import * as THREE from 'three';

const KINDS = [
  { name: 'Barn owl', body: '#c99a5b', belly: '#f4ead8', face: '#fffaf0', eye: '#17120d', size: 2.5 },
  { name: 'African wood owl', body: '#7a4a2a', belly: '#c7a077', face: '#a9744a', eye: '#241008', size: 2.5 },
  { name: 'Pearl-spotted owlet', body: '#8a603d', belly: '#e8d9c0', face: '#c9a880', eye: '#ffd23f', size: 1.6, spots: true },
  { name: 'Greyish eagle-owl', body: '#7d7a76', belly: '#cfcac2', face: '#b5b0a8', eye: '#2a1a10', size: 3.1, tufts: true },
  { name: 'Northern white-faced owl', body: '#8f949c', belly: '#d9dde2', face: '#ffffff', eye: '#ff8a1f', size: 2.1, tufts: true, rim: true },
  { name: 'African scops owl', body: '#75685a', belly: '#b6a998', face: '#a39583', eye: '#ffc933', size: 1.7, tufts: true }
];
const FRAMES = 4;
const W = 256, H = 192;
const WING_TIPS = [-62, -18, 34, -18];

function draw(g, kind, tip) {
  const oval = (x, y, rx, ry, color) => { g.fillStyle = color; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
  const poly = (color, ...pts) => { g.fillStyle = color; g.beginPath(); g.moveTo(...pts[0]); pts.slice(1).forEach((p) => g.lineTo(...p)); g.fill(); };
  for (const side of [-1, 1]) {
    const x = (d) => 128 + side * d;
    g.fillStyle = kind.body;
    g.beginPath();
    g.moveTo(x(22), 88);
    g.quadraticCurveTo(x(70), 62 + tip * 0.6, x(124), 96 + tip);
    // scalloped flight feathers along the trailing edge
    g.quadraticCurveTo(x(106), 106 + tip * 0.9, x(98), 116 + tip * 0.8);
    g.quadraticCurveTo(x(82), 110 + tip * 0.6, x(72), 124 + tip * 0.5);
    g.quadraticCurveTo(x(54), 116 + tip * 0.25, x(24), 124);
    g.fill();
  }
  poly(kind.body, [108, 140], [148, 140], [138, 176], [118, 176]); // tail
  oval(128, 112, 31, 45, kind.body);
  oval(128, 122, 21, 31, kind.belly);
  if (kind.tufts) for (const s of [-1, 1]) poly(kind.body, [128 + s * 10, 56], [128 + s * 34, 24], [128 + s * 33, 68]);
  oval(128, 70, 36, 31, kind.body);
  if (kind.rim) { oval(115, 72, 20, 23, '#14141a'); oval(141, 72, 20, 23, '#14141a'); }
  oval(115, 72, 17, 20, kind.face);
  oval(141, 72, 17, 20, kind.face);
  for (const x of [115, 141]) { oval(x, 70, 7.5, 7.5, kind.eye); oval(x, 70, 3.5, 3.5, '#0b0908'); oval(x - 2, 67, 1.8, 1.8, '#ffffff'); }
  poly('#c9902f', [122, 79], [134, 79], [128, 92]); // beak
  if (kind.spots) for (let i = 0; i < 14; i++) oval(108 + (i * 17) % 42, 104 + (i * 11) % 40, 2.4, 2.4, '#fff8ea');
}

function sheet(kind) {
  const canvas = document.createElement('canvas');
  canvas.width = W * FRAMES; canvas.height = H;
  const g = canvas.getContext('2d');
  WING_TIPS.forEach((tip, i) => { g.save(); g.translate(i * W, 0); draw(g, kind, tip); g.restore(); });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.repeat.set(1 / FRAMES, 1);
  return texture;
}

export function createOwls(scene) {
  const owls = KINDS.map((kind, i) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: sheet(kind), transparent: true, depthWrite: false, fog: false }));
    sprite.scale.set(kind.size, kind.size * H / W, 1);
    sprite.visible = false;
    scene.add(sprite);
    const dir = i % 2 ? 1 : -1;
    return {
      sprite, name: kind.name, dir,
      // spread along the flight path so some are on screen straight away
      x: dir * (-12 + i * 4.6),
      y: 6.4 + ((i * 2.3) % 5.2),
      z: -9 - ((i * 5) % 13),
      speed: 1.1 + (i % 3) * 0.45
    };
  });
  return {
    owls,
    update(t, dt, night) {
      owls.forEach((owl, i) => {
        owl.sprite.visible = night > 0.05;
        if (!owl.sprite.visible) return;
        owl.x += owl.dir * owl.speed * dt;
        if (Math.abs(owl.x) > 15) { owl.dir = -owl.dir; owl.x = Math.sign(owl.x) * 15; }
        owl.sprite.position.set(owl.x, owl.y + Math.sin(t * 0.9 + i * 2) * 0.55, owl.z);
        // a few flaps, then a long silent glide
        const beating = Math.sin(t * 0.7 + i * 1.9) > -0.1;
        owl.sprite.material.map.offset.x = (beating ? Math.floor(t * 7 + i) % FRAMES : 1) / FRAMES;
        owl.sprite.material.opacity = night;
      });
    }
  };
}
