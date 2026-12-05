// The street, painted in code. Each layer is drawn once, in full colour, as it
// looks with the power on; the darkness is laid over it later.
export const WORLD_H = 1600;
export const GROUND = 1220;

let seed = 7;
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };

const brush = (g) => ({
  box(x, y, w, h, c, r = 0) { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); },
  oval(x, y, rx, ry, c, turn = 0) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2); g.fill(); },
  poly(c, ...p) { g.fillStyle = c; g.beginPath(); g.moveTo(...p[0]); p.slice(1).forEach((q) => g.lineTo(...q)); g.fill(); },
  line(c, w, ...p) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(...p[0]); p.slice(1).forEach((q) => g.lineTo(...q)); g.stroke(); },
  text(t, x, y, size, c) { g.fillStyle = c; g.font = `800 ${size}px system-ui, sans-serif`; g.textAlign = 'center'; g.fillText(t, x, y); }
});

// short dabs laid only where paint already is, so flat shapes look brushed
function dabs(g, x, y, w, h, count) {
  g.save();
  g.globalCompositeOperation = 'source-atop';
  g.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const px = x + rnd(0, w), py = y + rnd(0, h), a = rnd(-0.5, 0.5) + 1.2;
    g.strokeStyle = rnd() < 0.5 ? `rgba(255,236,200,${rnd(0.03, 0.12)})` : `rgba(30,12,40,${rnd(0.04, 0.14)})`;
    g.lineWidth = rnd(3, 9);
    g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * rnd(8, 26), py + Math.sin(a) * rnd(8, 26)); g.stroke();
  }
  g.restore();
}

function person(b, x, y, s, skin, cloth, { arm = 0, sit = false } = {}) {
  const hip = y - (sit ? 55 : 95) * s;
  b.line(skin, 17 * s, [x - 14 * s, hip], [x - (sit ? 45 : 20) * s, sit ? hip + 8 * s : y - 45 * s], [x - (sit ? 45 : 22) * s, y]);
  b.line(skin, 17 * s, [x + 14 * s, hip], [x + (sit ? 40 : 20) * s, sit ? hip + 8 * s : y - 45 * s], [x + (sit ? 42 : 24) * s, y]);
  b.poly(cloth, [x - 30 * s, hip + 14 * s], [x - 24 * s, hip - 90 * s], [x + 24 * s, hip - 90 * s], [x + 30 * s, hip + 14 * s]);
  b.line(skin, 13 * s, [x - 22 * s, hip - 80 * s], [x - 42 * s, hip - 40 * s], [x - 30 * s, hip - 5 * s]);
  b.line(skin, 13 * s, [x + 22 * s, hip - 80 * s], [x + 48 * s, hip - (45 + arm * 40) * s], [x + (60 + arm * 5) * s, hip - (25 + arm * 90) * s]);
  b.oval(x, hip - 117 * s, 23 * s, 27 * s, skin);
  b.oval(x, hip - 130 * s, 25 * s, 17 * s, '#17100f');
}

// far rooftops: slow to pass, so the street feels deep
export function paintFar(g, width) {
  const b = brush(g);
  for (let x = -100; x < width; x += rnd(110, 200)) {
    const w = rnd(130, 240), top = rnd(700, 940);
    const c = ['#5b4a63', '#6d4f5c', '#4a5470', '#725a52'][Math.floor(rnd(0, 4))];
    b.box(x, top, w, GROUND - top, c);
    b.poly('#4a3340', [x - 10, top], [x + w / 2, top - rnd(30, 70)], [x + w + 10, top]);
    for (let i = 0; i < 4; i++) b.box(x + 18 + (i % 2) * (w / 2), top + 35 + Math.floor(i / 2) * 85, 34, 40, rnd() < 0.5 ? '#ffd37a' : '#39304a');
  }
  b.line('#2b2233', 7, [width * 0.7, 940], [width * 0.7, 420]); // mast
  for (let y = 460; y < 900; y += 70) b.line('#2b2233', 3, [width * 0.7 - 30, y + 50], [width * 0.7, y], [width * 0.7 + 30, y + 50]);
  dabs(g, 0, 400, width, 850, width);
}

export function paintStreet(g, width) {
  const b = brush(g);
  b.box(0, GROUND, width, WORLD_H - GROUND, '#9a5a3c'); // red earth
  b.box(0, GROUND + 150, width, 130, '#4b4650');
  for (let x = 0; x < width; x += 170) b.box(x, GROUND + 208, 80, 12, '#d9c98a');

  const house = (x, w, top, wall, roof) => {
    b.box(x, top, w, GROUND - top, wall);
    b.poly(roof, [x - 24, top + 8], [x + 40, top - 70], [x + w - 40, top - 70], [x + w + 24, top + 8]);
    for (let i = x; i < x + w; i += 26) b.line('rgba(40,20,20,.3)', 3, [i, top - 62], [i - 10, top + 4]);
    b.box(x, GROUND - 60, w, 60, 'rgba(60,20,20,.35)');
  };
  const windowAt = (x, y, w, h, inside) => {
    b.box(x - 10, y - 10, w + 20, h + 20, '#3d2b2b', 6);
    b.box(x, y, w, h, '#ffd37a');
    inside?.();
    b.line('#3d2b2b', 6, [x + w / 2, y], [x + w / 2, y + h]);
  };

  // the kelewele corner
  house(60, 560, 700, '#d8a04a', '#8e3b32');
  windowAt(130, 790, 130, 150);
  b.box(400, 900, 120, 320, '#2f6b6a', 8);
  b.box(130, 730, 400, 44, '#1f4e8c', 6);
  b.text('GOD IS GOOD STORE', 330, 762, 28, '#fff3d0');
  person(b, 330, 1300, 1.2, '#5a3422', '#c8403a', { sit: true });
  b.poly('#e7b23c', [300, 1080], [334, 1040], [362, 1078]); // headscarf
  b.box(380, 1230, 200, 18, '#6b4528');
  b.line('#4d301c', 14, [400, 1245], [390, 1330]); b.line('#4d301c', 14, [560, 1245], [570, 1330]);
  b.oval(440, 1218, 58, 22, '#2a2528'); // pan
  for (let i = 0; i < 46; i++) b.box(rnd(395, 478), rnd(1196, 1222), rnd(10, 18), rnd(9, 14), rnd() < 0.5 ? '#c9641e' : '#8f3a14', 3);
  b.box(530, 1160, 30, 66, '#ffd98a', 8); b.box(524, 1146, 42, 16, '#4a4038'); b.box(522, 1224, 46, 12, '#4a4038'); // lantern

  // the match that just stopped
  house(720, 520, 640, '#5f9a8b', '#6a4a3a');
  windowAt(800, 760, 300, 200, () => {
    b.box(890, 800, 180, 110, '#16161c', 8); b.box(900, 810, 160, 90, '#3f8f4a');
    b.line('#e8f5e0', 3, [980, 810], [980, 900]); b.oval(1015, 852, 8, 8, '#ffffff');
    person(b, 850, 1070, 0.85, '#3d2418', '#e8c53a', { arm: 1 });
  });
  // a student by one candle
  windowAt(790, 1030, 110, 120, () => { person(b, 830, 1215, 0.65, '#5a3422', '#e9e4da', { sit: true }); b.box(868, 1120, 9, 30, '#f4eddc'); b.oval(872, 1112, 5, 10, '#ffb02e'); });

  // a ball, kicked and stopped in the air (drawn live, so it can fall)
  person(b, 1330, 1330, 1.05, '#4a2a1c', '#2c7a4b', { arm: 0.6 });

  // the driver with the phone
  house(1500, 460, 760, '#c9755a', '#43506b');
  windowAt(1580, 850, 110, 130); windowAt(1770, 850, 110, 130);
  b.poly('#e9b32c', [1560, 1290], [1575, 1215], [1660, 1200], [1710, 1140], [1870, 1140], [1930, 1205], [1990, 1220], [1995, 1290]);
  b.poly('#8fb3c9', [1675, 1198], [1718, 1155], [1780, 1155], [1780, 1198]); b.poly('#8fb3c9', [1795, 1198], [1795, 1155], [1862, 1155], [1905, 1200]);
  for (const x of [1650, 1900]) { b.oval(x, 1292, 48, 48, '#18151a'); b.oval(x, 1292, 20, 20, '#aaa4a0'); }
  person(b, 2040, 1330, 1.05, '#5a3422', '#3a5fa8', { arm: 0.35 });
  b.box(2096, 1150, 26, 44, '#cfeaff', 5);

  // the generator that is about to cough
  house(2200, 560, 680, '#8d78a8', '#7a3b2e');
  windowAt(2290, 800, 150, 160); windowAt(2540, 800, 150, 160);
  b.box(2340, 720, 330, 46, '#8c1f2b', 6); b.text('COLD STORE', 2505, 754, 30, '#ffe9b8');
  b.box(2420, 1180, 180, 110, '#c4362f', 14); b.box(2440, 1155, 140, 30, '#2b2b30', 10);
  b.oval(2465, 1235, 28, 28, '#2b2b30'); b.line('#d8d2c8', 8, [2420, 1180], [2600, 1180]);
  person(b, 2360, 1320, 1.1, '#3d2418', '#d9d4cc', { arm: -0.2 });

  // pole and wires
  b.line('#3a2a26', 22, [1425, GROUND + 40], [1425, 380]);
  b.line('#3a2a26', 12, [1360, 420], [1490, 420]);
  for (const dy of [0, 36]) { g.strokeStyle = '#241c22'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 470 + dy); g.quadraticCurveTo(700, 640 + dy, 1425, 420 + dy); g.quadraticCurveTo(2200, 650 + dy, width, 480 + dy); g.stroke(); }
  b.oval(1470, 455, 26, 18, '#fff1b8');
  dabs(g, 0, 380, width, WORLD_H - 380, width * 3);
}

// things close to the eye, which sweep past fastest
export function paintFront(g, width) {
  const b = brush(g);
  for (const x of [40, 1180, 2330, 3300]) {
    b.line('#2c1f1a', 30, [x, WORLD_H], [x + 14, 1280]);
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI + (i / 8) * Math.PI;
      b.oval(x + 14 + Math.cos(a) * 95, 1285 + Math.sin(a) * 75, 105, 27, i % 2 ? '#1f5a37' : '#2f7544', a);
    }
  }
  b.box(0, 1560, width, 40, '#2a1a18');
  dabs(g, 0, 1150, width, 450, width / 2);
}
