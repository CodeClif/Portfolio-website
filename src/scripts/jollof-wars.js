// Jollof Wars: paint an army, press Fight, watch them settle it.
// Inspired by army-drawing battle games; all fighters and art are drawn here.
const BUDGET = 100;
const W = 390;
const BIG = 1.3; // how large fighters are drawn // the field is always this wide; its height follows the screen

const TYPES = {
  pounder: { name: 'Fufu man', cost: 5, hp: 72, speed: 32, reach: 17, hit: 15, every: 0.8, size: 11 },
  seller: { name: 'Kelewele', cost: 6, hp: 45, speed: 24, reach: 125, hit: 15, every: 1.4, size: 10, vsBig: 2.5 },
  goat: { name: 'Goat', cost: 3, hp: 42, speed: 66, reach: 13, hit: 9, every: 0.6, size: 10, push: 9 },
  okada: { name: 'Okada', cost: 8, hp: 90, speed: 100, reach: 16, hit: 18, every: 0.7, size: 12, charge: 45 },
  trotro: { name: 'Trotro', cost: 30, hp: 800, speed: 28, reach: 28, hit: 55, every: 1.3, size: 28, push: 16, splash: 24 }
};
const KEYS = Object.keys(TYPES);
const TEAMS = [
  { name: 'Ghana jollof', colour: '#d7261e', trim: '#f2b21b' },
  { name: 'Naija jollof', colour: '#0f8a52', trim: '#ffffff' }
];

// every fighter is drawn facing right, feet at 0,0
function drawUnit(g, type, team) {
  const { colour, trim } = TEAMS[team];
  const oval = (x, y, rx, ry, fill) => { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); };
  const box = (x, y, w, h, fill, r = 2) => { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  const line = (x1, y1, x2, y2, stroke, width) => { g.strokeStyle = stroke; g.lineWidth = width; g.lineCap = 'round'; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
  const skin = '#6b3d22', dark = '#241208';
  const person = () => {
    line(-3, -7, -4, 0, dark, 3); line(3, -7, 4, 0, dark, 3);
    box(-6, -18, 12, 12, colour, 4); box(-6, -10, 12, 2.5, trim, 0);
    oval(0, -23, 5.5, 5.5, skin);
    oval(2.4, -23.5, 0.9, 0.9, dark);
  };
  if (type === 'pounder') {
    person(); oval(0, -27, 5.5, 2.6, dark);
    line(5, -15, 10, -18, skin, 2.6); line(10, -31, 11, -4, '#e8c48a', 3.4);
  } else if (type === 'seller') {
    person(); oval(0, -27.5, 6.5, 3.8, trim); oval(-5, -29, 2.6, 2.6, trim);
    line(4, -14, 11, -14, skin, 2.6); box(7, -17, 12, 4, '#c9ced4', 2);
    [[9, -19], [13, -20], [16, -18.5]].forEach(([x, y]) => oval(x, y, 2.4, 2.4, '#b25a12'));
  } else if (type === 'goat') {
    [-7, -3, 4, 7].forEach((x) => line(x, -7, x, 0, dark, 2));
    oval(0, -10, 10, 6, '#e9dcc4'); oval(-3, -11, 4, 3.5, '#7a4a28');
    oval(10, -16, 4.8, 4, '#e9dcc4'); oval(11.5, -17, 0.9, 0.9, dark);
    line(8, -19, 5, -24, dark, 1.8); line(11, -19, 10, -24, dark, 1.8);
    line(-10, -12, -13, -16, '#e9dcc4', 2.4); box(5, -13, 4, 3, colour, 1);
  } else if (type === 'okada') {
    [-10, 10].forEach((x) => { oval(x, -5, 5.5, 5.5, dark); oval(x, -5, 2, 2, '#aaa'); });
    box(-11, -12, 21, 6, colour, 3); line(10, -5, 7, -17, '#888', 2.4);
    line(-1, -13, 5, -8, dark, 3); box(-6, -24, 9, 12, trim, 4);
    line(0, -20, 7, -17, skin, 2.4); oval(0, -28, 5.5, 5.5, colour); box(1, -29, 5, 3, dark, 1);
  } else {
    box(-25, -35, 50, 28, colour, 7); box(-25, -21, 50, 9, trim, 0);
    for (let x = -21; x < 12; x += 11) box(x, -31, 9, 9, '#bfe6f2');
    box(13, -31, 10, 11, '#bfe6f2');
    oval(17, -25, 2.8, 3, skin);
    g.fillStyle = dark; g.font = '700 6px system-ui'; g.textAlign = 'center'; g.fillText('GOD DEY', -1, -14.5);
    box(-22, -39, 22, 4, '#7a4a28'); box(-8, -43, 13, 5, '#3f6fb5');
    [-15, 15].forEach((x) => { oval(x, -6, 6.5, 6.5, dark); oval(x, -6, 2.4, 2.4, '#aaa'); });
  }
}

export function startWar() {
  const $ = (id) => document.getElementById(id);
  const canvas = $('field'), g = canvas.getContext('2d');
  const bar = $('bar'), go = $('go'), wipe = $('wipe'), result = $('result');

  // draw each fighter once and stamp it afterwards, so big armies stay smooth
  const stamps = KEYS.reduce((all, type) => {
    all[type] = TEAMS.map((_, team) => {
      const c = document.createElement('canvas');
      c.width = 192; c.height = 176;
      const s = c.getContext('2d');
      s.setTransform(3, 0, 0, 3, 96, 150);
      drawUnit(s, type, team);
      return c;
    });
    return all;
  }, {});

  let H = 700, floor = 560, scale = 1, dpr = 1, ground;
  let army = [], units = [], shots = [], marks = [], mode = 'draw', chosen = 'pounder';
  let clock = 0, dumsorAt = 0, dark = 0, challenged = false, mine = [];
  const mid = () => floor / 2;
  const spent = (team) => army.filter((u) => u.team === team).reduce((sum, u) => sum + TYPES[u.type].cost, 0);

  function resize() {
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
    scale = canvas.width / W;
    const newH = canvas.height / scale;
    const newFloor = newH - (bar.offsetHeight || 140) * dpr / scale;
    if (floor > 0) [...army, ...units].forEach((u) => { u.y *= newFloor / floor; });
    H = newH; floor = newFloor;
    // red earth with pebbles, painted once
    ground = document.createElement('canvas');
    ground.width = canvas.width; ground.height = canvas.height;
    const p = ground.getContext('2d');
    p.fillStyle = '#c98a4b'; p.fillRect(0, 0, ground.width, ground.height);
    for (let i = 0; i < 900; i++) {
      p.fillStyle = i % 3 ? 'rgba(120,60,20,.16)' : 'rgba(255,230,180,.18)';
      p.beginPath(); p.arc(Math.random() * ground.width, Math.random() * ground.height, (1 + Math.random() * 3) * dpr, 0, 7); p.fill();
    }
  }

  const fighter = (type, team, x, y) => ({ type, team, x, y, hp: TYPES[type].hp, wait: Math.random() * 0.4, face: x < W / 2 ? 1 : -1, hop: Math.random() * 6, first: true });

  function place(x, y) {
    const t = TYPES[chosen];
    const team = y > mid() ? 0 : 1;
    if (challenged && team === 1) return;
    x = Math.max(t.size, Math.min(W - t.size, x));
    y = Math.max(70, Math.min(floor - 6, y));
    if (Math.abs(y - mid()) < 22 || spent(team) + t.cost > BUDGET) return;
    if (army.some((u) => Math.hypot(u.x - x, u.y - y) < (t.size + TYPES[u.type].size) * 1.15)) return;
    army.push(fighter(chosen, team, x, y));
    refresh();
  }

  function refresh() {
    go.disabled = !army.some((u) => u.team === 0);
    wipe.hidden = mode !== 'draw' || !army.some((u) => u.team === 0 || !challenged);
  }

  // nobody drew the other side, so the game raises it
  function raiseEnemy() {
    const plan = ['trotro', 'okada', 'okada', 'pounder', 'pounder', 'pounder', 'seller', 'seller', 'goat', 'goat', 'goat'];
    let money = BUDGET;
    for (let tries = 0; tries < 600 && money >= 3; tries++) {
      const type = plan[Math.floor(Math.random() * plan.length)], t = TYPES[type];
      if (t.cost > money) continue;
      const x = 30 + Math.random() * (W - 60), y = 80 + Math.random() * (mid() - 120);
      if (army.some((u) => Math.hypot(u.x - x, u.y - y) < (t.size + TYPES[u.type].size) * 1.2)) continue;
      army.push(fighter(type, 1, x, y));
      money -= t.cost;
    }
  }

  // armies travel in the link: one letter and two positions per fighter
  const pack = (list) => list.map((u) => KEYS.indexOf(u.type)
    + Math.round(u.x / W * 1295).toString(36).padStart(2, '0')
    + Math.round(Math.abs(u.y - mid()) / mid() * 1295).toString(36).padStart(2, '0')).join('');

  function unpack(code) {
    const list = [];
    let money = BUDGET;
    for (const [, k, x, y] of code.matchAll(/([0-4])([0-9a-z]{2})([0-9a-z]{2})/g)) {
      const type = KEYS[k];
      if ((money -= TYPES[type].cost) < 0) break;
      list.push(fighter(type, 1, parseInt(x, 36) / 1295 * W, Math.max(70, mid() - parseInt(y, 36) / 1295 * mid())));
    }
    return list;
  }

  function fight() {
    if (!army.some((u) => u.team === 1)) raiseEnemy();
    mine = army.filter((u) => u.team === 0);
    units = army.map((u) => fighter(u.type, u.team, u.x, u.y));
    shots = []; marks = []; clock = 0; dark = 0;
    dumsorAt = 3 + Math.random() * 4;
    mode = 'fight';
    bar.style.visibility = 'hidden';
    refresh();
    thud(180, 0.25);
  }

  function hurt(target, amount, from, push = 0) {
    target.hp -= amount;
    if (push && target.type !== 'trotro') {
      const d = Math.hypot(target.x - from.x, target.y - from.y) || 1;
      target.x += (target.x - from.x) / d * push;
      target.y += (target.y - from.y) / d * push;
    }
    if (target.hp <= 0 && !target.down) {
      target.down = true;
      marks.push({ x: target.x, y: target.y, team: target.team });
    }
  }

  function strike(u, target, t) {
    if (t.reach > 60) {
      shots.push({ x: u.x, y: u.y - 16, from: { x: u.x, y: u.y }, target, tx: target.x, ty: target.y, age: 0, life: 0.45, team: u.team, hit: t.hit * (target.type === 'trotro' ? t.vsBig || 1 : 1) });
      return;
    }
    const amount = u.first && t.charge ? t.charge : t.hit;
    u.first = false;
    if (t.splash) units.forEach((o) => { if (o.team !== u.team && Math.hypot(o.x - target.x, o.y - target.y) < t.splash) hurt(o, amount, u, t.push); });
    else hurt(target, amount, u, t.push);
    u.lunge = 0.15;
    if (Math.random() < 0.3) thud(t.size > 15 ? 70 : 120 + Math.random() * 80, 0.06);
  }

  function step(dt) {
    clock += dt;
    // the light goes off once in every battle, and everybody stops to complain
    if (dumsorAt && clock > dumsorAt) { dumsorAt = 0; dark = 2.2; thud(55, 0.4); }
    if (dark > 0) { dark -= dt; return; }
    for (const u of units) {
      if (u.down) continue;
      const t = TYPES[u.type];
      let target = null, best = Infinity;
      for (const o of units) {
        if (o.team === u.team || o.down) continue;
        const d = Math.hypot(o.x - u.x, o.y - u.y) - TYPES[o.type].size;
        if (d < best) { best = d; target = o; }
      }
      u.wait -= dt; u.lunge = Math.max(0, (u.lunge || 0) - dt);
      if (!target) continue;
      const dx = target.x - u.x, dy = target.y - u.y, d = Math.hypot(dx, dy) || 1;
      if (Math.abs(dx) > 3) u.face = Math.sign(dx);
      if (best > t.reach) {
        u.x += dx / d * t.speed * dt; u.y += dy / d * t.speed * dt; u.hop += dt * t.speed * 0.25;
      } else if (u.wait <= 0) {
        u.wait = t.every;
        strike(u, target, t);
      }
    }
    // keep bodies from standing inside one another
    for (let i = 0; i < units.length; i++) {
      const a = units[i];
      if (a.down) continue;
      for (let j = i + 1; j < units.length; j++) {
        const b = units[j];
        if (b.down) continue;
        const gap = TYPES[a.type].size + TYPES[b.type].size;
        const dx = b.x - a.x || 0.1, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d < gap) {
          const move = (gap - d) / d * 0.5;
          const heavyA = TYPES[a.type].size ** 2, heavyB = TYPES[b.type].size ** 2, total = heavyA + heavyB;
          a.x -= dx * move * heavyB / total; a.y -= dy * move * heavyB / total;
          b.x += dx * move * heavyA / total; b.y += dy * move * heavyA / total;
        }
      }
      a.x = Math.max(8, Math.min(W - 8, a.x)); a.y = Math.max(50, Math.min(floor - 4, a.y));
    }
    for (const s of shots) {
      s.age += dt;
      const k = Math.min(1, s.age / s.life);
      if (!s.target.down) { s.tx = s.target.x; s.ty = s.target.y; }
      s.x = s.from.x + (s.tx - s.from.x) * k;
      s.y = s.from.y - 16 + (s.ty - s.from.y) * k - Math.sin(k * Math.PI) * 30;
      if (k === 1 && !s.target.down) hurt(s.target, s.hit, s.from);
    }
    shots = shots.filter((s) => s.age < s.life);
    units = units.filter((u) => !u.down);
    const alive = [0, 1].map((team) => units.filter((u) => u.team === team).length);
    if (!alive[0] || !alive[1] || clock > 60) finish();
  }

  function finish() {
    mode = 'over';
    const left = [0, 1].map((team) => units.filter((u) => u.team === team).reduce((sum, u) => sum + u.hp, 0));
    const winner = left[0] >= left[1] ? 0 : 1;
    const standing = units.filter((u) => u.team === winner).length;
    $('verdict').textContent = `${TEAMS[winner].name} wins`;
    $('detail').textContent = `${standing} still standing after ${Math.round(clock)} seconds.`;
    $('send').textContent = 'Challenge a friend';
    result.hidden = false;
    thud(winner ? 90 : 330, 0.5);
  }

  function draw(time) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(ground, 0, 0);
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.textAlign = 'center';
    if (mode === 'draw') {
      g.strokeStyle = 'rgba(255,248,236,.7)'; g.lineWidth = 2; g.setLineDash([8, 8]);
      g.beginPath(); g.moveTo(0, mid()); g.lineTo(W, mid()); g.stroke(); g.setLineDash([]);
      g.font = '700 14px system-ui';
      [0, 1].forEach((team) => {
        g.fillStyle = TEAMS[team].colour;
        const y = team ? mid() - 12 : mid() + 22;
        g.fillText(`${TEAMS[team].name} · ${BUDGET - spent(team)}`, W / 2, y);
      });
      if (!army.some((u) => u.team === 0)) {
        g.fillStyle = '#2a1609'; g.font = '600 16px system-ui';
        g.fillText('Drag here to raise your army', W / 2, (mid() + floor) / 2);
      }
    }
    for (const m of marks) { g.fillStyle = m.team ? 'rgba(15,100,60,.25)' : 'rgba(150,30,10,.28)'; g.beginPath(); g.ellipse(m.x, m.y - 2, 9, 4.5, 0, 0, 7); g.fill(); }
    const list = mode === 'draw' ? army : units;
    for (const u of [...list].sort((a, b) => a.y - b.y)) {
      const t = TYPES[u.type];
      g.fillStyle = 'rgba(60,25,5,.22)'; g.beginPath(); g.ellipse(u.x, u.y, t.size, t.size * 0.4, 0, 0, 7); g.fill();
      const hop = mode === 'fight' ? Math.abs(Math.sin(u.hop)) * 3 : 0;
      g.save();
      g.translate(u.x + (u.lunge ? u.face * 4 : 0), u.y - hop);
      g.scale(u.type === 'trotro' ? 1 : u.face, 1); // never mirror the lettering
      g.drawImage(stamps[u.type][u.team], -32 * BIG, -50 * BIG, 64 * BIG, 176 / 3 * BIG);
      g.restore();
      if (u.hp < t.hp) {
        const top = u.y - (u.type === 'trotro' ? 50 : 36) * BIG;
        g.fillStyle = '#2a1609'; g.fillRect(u.x - 8, top, 16, 2.5);
        g.fillStyle = TEAMS[u.team].trim; g.fillRect(u.x - 8, top, 16 * u.hp / t.hp, 2.5);
      }
    }
    g.fillStyle = '#b25a12';
    for (const s of shots) { g.beginPath(); g.arc(s.x, s.y, 3.2, 0, 7); g.fill(); }
    if (dark > 0 && mode === 'fight') {
      g.fillStyle = 'rgba(6,5,20,.88)'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#ffd36b'; g.font = '700 26px system-ui';
      g.fillText('Light off!', W / 2, mid());
    }
  }

  // small synthesized knocks, no sound files to download
  let audio;
  function thud(pitch, length) {
    if (!audio) return;
    const o = audio.createOscillator(), v = audio.createGain(), now = audio.currentTime;
    o.type = 'triangle';
    o.frequency.setValueAtTime(pitch, now); o.frequency.exponentialRampToValueAtTime(pitch / 2, now + length);
    v.gain.setValueAtTime(0.12, now); v.gain.exponentialRampToValueAtTime(0.001, now + length);
    o.connect(v).connect(audio.destination);
    o.start(now); o.stop(now + length);
  }
  const wake = () => { const A = window.AudioContext || window.webkitAudioContext; if (A) { audio ??= new A(); audio.resume(); } };

  for (const type of KEYS) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'unit'; button.setAttribute('role', 'radio');
    button.setAttribute('aria-checked', String(type === chosen));
    const icon = document.createElement('canvas');
    icon.width = 192; icon.height = 176;
    const zoom = type === 'trotro' ? 1.05 : 1.55;
    icon.getContext('2d').drawImage(stamps[type][0], 96 - 96 * zoom, 168 - 150 * zoom, 192 * zoom, 176 * zoom);
    const label = document.createElement('span');
    label.textContent = `${TYPES[type].name} ${TYPES[type].cost}`;
    button.append(icon, label);
    button.onclick = () => {
      chosen = type;
      for (const other of $('units').children) other.setAttribute('aria-checked', String(other === button));
    };
    $('units').append(button);
  }

  let drawing = false;
  const at = (e) => place(e.clientX * dpr / scale, e.clientY * dpr / scale);
  canvas.addEventListener('pointerdown', (e) => { wake(); if (mode !== 'draw') return; drawing = true; canvas.setPointerCapture(e.pointerId); at(e); });
  canvas.addEventListener('pointermove', (e) => { if (drawing && mode === 'draw') at(e); });
  for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, () => { drawing = false; });

  const reset = (keep) => {
    army = keep; units = []; shots = []; marks = []; mode = 'draw';
    result.hidden = true; bar.style.visibility = '';
    refresh();
  };
  go.onclick = () => { wake(); fight(); };
  wipe.onclick = () => reset(challenged ? army.filter((u) => u.team === 1) : []);
  // keep my side; a friend's army stays to be beaten, a random one is replaced
  $('again').onclick = () => reset(challenged ? army : army.filter((u) => u.team === 0));

  $('send').onclick = async () => {
    const url = `${location.origin}${location.pathname}#army=${pack(mine)}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Jollof Wars', text: 'Beat my army if you can.', url });
      else { await navigator.clipboard.writeText(url); $('send').textContent = 'Link copied'; }
    } catch { /* they closed the share sheet */ }
  };

  let last;
  function frame(time) {
    const dt = Math.min(0.05, (time - (last ?? time)) / 1000);
    last = time;
    if (mode === 'fight') step(dt);
    draw(time);
    requestAnimationFrame(frame);
  }

  resize();
  addEventListener('resize', resize);
  const code = location.hash.match(/army=([0-9a-z]+)/)?.[1];
  if (code) {
    army = unpack(code);
    challenged = army.length > 0;
  }
  refresh();
  requestAnimationFrame(frame);
}
