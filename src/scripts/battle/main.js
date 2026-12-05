// Paint two armies, press Start, watch them fight. Inspired by neal.fun's
// Battle Draw; the code and screen here are our own.
import { UNITS, TERRAIN, TEAMS } from './units.js';
import { createStudio, CELL, FEET, FRAMES, START } from './sprites.js';
import { createWorld, W } from './world.js';

const DRAWN = 33; // size of one frame on the field

export async function startBattle() {
  const $ = (id) => document.getElementById(id);
  const root = document.querySelector('.war');
  const base = root.dataset.base;
  const canvas = $('field'), g = canvas.getContext('2d');
  const world = createWorld();
  const sheets = {};
  let studio;
  try { studio = createStudio(base); }
  catch { $('status').textContent = 'This needs WebGL, which your browser has turned off.'; return; }

  let scale = 1, H = 700, dpr = 1;
  const ground = document.createElement('canvas'), marks = document.createElement('canvas');
  let mode = 'draw', paused = false, erasing = false, muted = false;
  let chosen = 'knight', tab = 'Army', sparks = [], souls = [], placed = [{}, {}];

  function resize() {
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = root.clientWidth * dpr; canvas.height = root.clientHeight * dpr;
    scale = canvas.width / W;
    H = canvas.height / scale - $('dock').offsetHeight * dpr / scale;
    world.resize(H);
    for (const layer of [ground, marks]) { layer.width = canvas.width; layer.height = canvas.height; }
    paintGround();
  }

  function paintGround() {
    const p = ground.getContext('2d'), s = world.TILE;
    p.setTransform(scale, 0, 0, scale, 0, 0);
    p.clearRect(0, 0, W, 2000);
    for (const [k, kind] of world.terrain) {
      const x = (k % 1000) * s, y = ((k / 1000) | 0) * s;
      if (kind === 'tree') {
        p.fillStyle = 'rgba(0,0,0,.16)'; p.beginPath(); p.ellipse(x + 5, y + 9, 8, 3.5, 0, 0, 7); p.fill();
        p.fillStyle = '#7a5233'; p.fillRect(x + 3.5, y + 2, 3, 8);
        for (const [dx, dy, r, c] of [[5, -1, 9, '#2f7536'], [3, -4, 6.5, '#46944a'], [2, -6, 3.5, '#6db563']]) { p.fillStyle = c; p.beginPath(); p.arc(x + dx, y + dy, r, 0, 7); p.fill(); }
        continue;
      }
      p.fillStyle = TERRAIN[kind].colour;
      p.fillRect(x, y, s + 0.4, s + 0.4);
      if (kind === 'wall') { p.fillStyle = '#8b877f'; p.fillRect(x, y, s, 3); p.fillStyle = '#524f4a'; p.fillRect(x, y + s - 2, s, 2); }
    }
  }

  // a soft round puff, drawn once and stamped for fire, smoke and sparks
  const puff = (inner, outer) => {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const p = c.getContext('2d'), fade = p.createRadialGradient(16, 16, 1, 16, 16, 16);
    fade.addColorStop(0, inner); fade.addColorStop(1, outer);
    p.fillStyle = fade; p.fillRect(0, 0, 32, 32);
    return c;
  };
  const PUFFS = {
    fire: puff('rgba(255,214,90,1)', 'rgba(255,90,20,0)'),
    smoke: puff('rgba(90,80,75,.7)', 'rgba(90,80,75,0)'),
    magic: puff('rgba(220,190,255,1)', 'rgba(130,70,230,0)')
  };
  function spray(kind, x, y, n, spread, size, life) {
    for (let i = 0; i < n && sparks.length < 700; i++) {
      sparks.push({ kind, x: x + (Math.random() - 0.5) * spread, y: y + (Math.random() - 0.5) * spread, vx: (Math.random() - 0.5) * spread, vy: -Math.random() * 26, size: size * (0.6 + Math.random() * 0.8), age: 0, life: life * (0.6 + Math.random() * 0.8) });
    }
  }

  function scorch(x, y, radius, colour) {
    const p = marks.getContext('2d');
    p.setTransform(scale, 0, 0, scale, 0, 0);
    p.fillStyle = colour; p.beginPath(); p.ellipse(x, y, radius, radius * 0.55, 0, 0, 7); p.fill();
  }

  // synthesized knocks and booms, rate limited so a big fight stays bearable
  let audio, noise, quietUntil = 0;
  function wake() {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return;
    audio ??= new A(); audio.resume();
    if (!noise) {
      noise = audio.createBuffer(1, audio.sampleRate / 2, audio.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
    }
  }
  function sound(pitch, volume, gap = 0.07) {
    if (!audio || muted || audio.currentTime < quietUntil) return;
    quietUntil = audio.currentTime + gap;
    const source = audio.createBufferSource(), filter = audio.createBiquadFilter(), level = audio.createGain();
    source.buffer = noise; filter.type = 'lowpass'; filter.frequency.value = pitch; level.gain.value = volume;
    source.connect(filter).connect(level).connect(audio.destination);
    source.start();
  }

  function react() {
    for (const e of world.drain()) {
      if (e.kind === 'ground') paintGround();
      else if (e.kind === 'death') {
        souls.push({ unit: e.unit, age: 0 });
        scorch(e.unit.x, e.unit.y, e.unit.r * 0.9, 'rgba(120,40,30,.1)');
        sound(500, 0.1, 0.1);
      } else if (e.kind === 'flame') {
        const { from, to } = e;
        for (let i = 1; i <= 5; i++) spray('fire', from.x + (to.x - from.x) * i / 5, from.y - 8 + (to.y - from.y) * i / 5, 1, 7, 5 + i * 1.6, 0.35);
        if (Math.random() < 0.15) spray('smoke', to.x, to.y - 8, 1, 8, 12, 1);
        sound(900, 0.05, 0.12);
      } else if (e.kind === 'burst') { spray('magic', e.x, e.y - 6, 8, 18, 9, 0.4); sound(1400, 0.12); }
      else if (e.kind === 'slam') { spray('smoke', e.x, e.y, 8, 26, 12, 0.6); sound(220, 0.5, 0.2); }
      else {
        spray('fire', e.x, e.y - 6, 40, 46, 18, 0.5); spray('smoke', e.x, e.y - 8, 14, 40, 20, 1.3);
        scorch(e.x, e.y, 24, 'rgba(40,30,25,.14)');
        sound(420, 0.8, 0.15);
      }
    }
  }

  function draw(dt) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#f7f5ef'; g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(ground, 0, 0);
    g.drawImage(marks, 0, 0);
    g.setTransform(scale, 0, 0, scale, 0, 0);
    if (mode === 'draw') {
      g.strokeStyle = '#b9b6ad'; g.lineWidth = 1.2; g.setLineDash([2, 5]);
      g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke(); g.setLineDash([]);
    }
    // team-coloured shadows first, then bodies from the back row forward
    const list = [...world.units].sort((a, b) => a.y - b.y);
    for (const team of [0, 1]) {
      g.fillStyle = TEAMS[team].colour; g.globalAlpha = 0.3; g.beginPath();
      for (const u of list) if (u.team === team) { g.moveTo(u.x + u.r, u.y); g.ellipse(u.x, u.y, u.r, u.r * 0.5, 0, 0, 7); }
      g.fill();
    }
    g.globalAlpha = 1;
    for (const b of world.barrels) {
      g.fillStyle = '#d4492f'; g.beginPath(); g.roundRect(b.x - 6, b.y - 13, 12, 15, 3); g.fill();
      g.fillStyle = '#8f2a18'; g.fillRect(b.x - 6, b.y - 10, 12, 2); g.fillRect(b.x - 6, b.y - 3, 12, 2);
      g.fillStyle = '#e8735c'; g.beginPath(); g.ellipse(b.x, b.y - 13, 6, 2.4, 0, 0, 7); g.fill();
    }
    for (const u of list) {
      const sheet = sheets[u.type]?.[u.team];
      if (!sheet) continue;
      const size = DRAWN * (UNITS[u.type].size || 1);
      const frame = u.anim === 'run' ? START.run + ((u.t * 11) % FRAMES.run | 0)
        : u.anim === 'attack' ? START.attack + Math.min(FRAMES.attack - 1, (u.t * 12) | 0) : START.idle;
      g.drawImage(sheet, frame * CELL, u.face < 0 ? CELL : 0, CELL, CELL, u.x - size / 2, u.y - u.z - size * FEET, size, size);
    }
    for (const s of world.shots) {
      const lift = Math.sin(Math.min(1, s.age / s.life) * Math.PI) * 14 + 9;
      if (s.kind === 'orb') { g.drawImage(PUFFS.magic, s.x - 6, s.y - lift - 6, 12, 12); continue; }
      const dx = s.tx - s.sx, dy = s.ty - s.sy, d = Math.hypot(dx, dy) || 1;
      g.strokeStyle = '#3b2a1a'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(s.x, s.y - lift); g.lineTo(s.x - dx / d * 7, s.y - lift - dy / d * 7); g.stroke();
    }
    // the fallen rise as a fading ghost of themselves
    for (const soul of souls) {
      soul.age += dt;
      const { unit } = soul, sheet = sheets[unit.type]?.[unit.team];
      const size = DRAWN * (UNITS[unit.type].size || 1);
      g.globalAlpha = Math.max(0, 0.55 - soul.age * 0.5);
      g.filter = 'none';
      g.globalCompositeOperation = 'source-over';
      if (sheet) g.drawImage(sheet, 0, unit.face < 0 ? CELL : 0, CELL, CELL, unit.x - size / 2 + Math.sin(soul.age * 7) * 3, unit.y - size * FEET - soul.age * 30, size, size);
    }
    souls = souls.filter((s) => s.age < 1.1).slice(-150);
    for (const p of sparks) {
      p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const k = p.age / p.life, size = p.size * (0.7 + k);
      g.globalAlpha = Math.max(0, 1 - k);
      g.drawImage(PUFFS[p.kind], p.x - size / 2, p.y - size / 2, size, size);
    }
    g.globalAlpha = 1;
    sparks = sparks.filter((p) => p.age < p.life);
  }

  // ---- the screen around the field ----
  let shown = '';
  function counters() {
    const tally = new Map();
    for (const u of world.units) { const k = `${u.team}:${u.type}`; tally.set(k, (tally.get(k) || 0) + 1); }
    const rows = [...tally].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const next = JSON.stringify([rows, world.count]);
    if (next === shown) return;
    shown = next;
    $('red').textContent = `Red ${world.count[0]}`;
    $('blue').textContent = `Blue ${world.count[1]}`;
    $('tally').replaceChildren(...rows.map(([k, n]) => {
      const [team, type] = k.split(':');
      const li = document.createElement('li');
      li.style.color = TEAMS[team].colour;
      li.textContent = `${n} ${UNITS[type].name}`;
      return li;
    }));
    $('go').hidden = mode !== 'draw' || !(world.count[0] && world.count[1]);
    $('status').textContent = mode !== 'draw' || world.units.length ? ''
      : 'Drag to paint armies. Red on the left, blue on the right.';
  }

  function icon(type) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const p = c.getContext('2d');
    if (UNITS[type]) {
      const sheet = sheets[type]?.[1];
      if (sheet) p.drawImage(sheet, 14, 12, CELL - 28, CELL - 28, 0, 0, 64, 64);
    } else {
      p.fillStyle = TERRAIN[type].colour; p.beginPath();
      if (type === 'tree') p.arc(32, 30, 22, 0, 7); else p.roundRect(12, 14, 40, 38, type === 'barrel' ? 10 : 5);
      p.fill();
    }
    return c;
  }

  const filming = {};
  const film = (type) => filming[type] ??= studio.film(type).then((s) => { sheets[type] = s; });

  async function showTab(name) {
    tab = name;
    for (const b of $('tabs').children) b.setAttribute('aria-selected', String(b.textContent === name));
    const types = name === 'Terrain' ? Object.keys(TERRAIN) : Object.keys(UNITS).filter((k) => UNITS[k].tab === name);
    if (name !== 'Terrain' && types.some((k) => !sheets[k])) {
      $('units').textContent = 'Loading fighters…';
      try { for (const type of types) await film(type); }
      catch { types.forEach((k) => { if (!sheets[k]) delete filming[k]; }); $('units').textContent = 'Couldn’t load. Tap the tab to retry.'; return; }
      if (tab !== name) return;
    }
    if (!types.includes(chosen)) chosen = types[0];
    $('units').replaceChildren(...types.map((type) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-pressed', String(type === chosen));
      button.append(icon(type), Object.assign(document.createElement('span'), { textContent: (UNITS[type] || TERRAIN[type]).name }));
      button.onclick = () => {
        chosen = type; setErasing(false);
        for (const other of $('units').children) other.setAttribute('aria-pressed', String(other === button));
      };
      return button;
    }));
  }

  for (const name of ['Army', 'Mythical', 'Terrain']) {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: name });
    button.setAttribute('role', 'tab');
    button.onclick = () => showTab(name);
    $('tabs').append(button);
  }

  // ---- painting ----
  let finger = null;
  function brush() {
    if (!finger) return;
    const { x, y } = finger;
    if (erasing) { world.erase(x, y, 24); return; }
    if (y > H) return;
    if (TERRAIN[chosen]) { world.lay(chosen, x, y, 6); return; }
    if (!sheets[chosen]) return;
    const team = x < W / 2 ? 0 : 1, r = UNITS[chosen].r;
    if (r > 8) { world.spawn(chosen, team, x, y); return; }
    // scatter a handful under the finger, kept to its own side
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * 7, d = Math.sqrt(Math.random()) * 24;
      const px = x + Math.cos(a) * d;
      if (mode === 'draw' && (px < W / 2) !== (team === 0)) continue;
      if (world.spawn(chosen, team, px, y + Math.sin(a) * d)) placed[team][chosen] = (placed[team][chosen] || 0) + 1;
    }
  }
  const spot = (e) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * dpr / scale, y: (e.clientY - r.top) * dpr / scale }; };
  canvas.addEventListener('pointerdown', (e) => { wake(); if (mode === 'over') return; finger = spot(e); canvas.setPointerCapture(e.pointerId); brush(); });
  canvas.addEventListener('pointermove', (e) => { if (finger) { finger = spot(e); brush(); } });
  for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, () => { finger = null; });

  function setErasing(on) { erasing = on; $('erase').setAttribute('aria-pressed', String(on)); }
  $('erase').onclick = () => setErasing(!erasing);
  function reset() {
    world.clear(); sparks = []; souls = []; placed = [{}, {}]; shown = '';
    marks.getContext('2d').clearRect(0, 0, marks.width, marks.height);
    mode = 'draw'; paused = false; $('pause').setAttribute('aria-pressed', 'false');
    $('result').hidden = true; $('stats').hidden = true;
  }
  $('clear').onclick = reset;
  $('again').onclick = reset;
  $('pause').onclick = () => { paused = !paused; $('pause').setAttribute('aria-pressed', String(paused)); };
  $('mute').onclick = () => { muted = !muted; $('mute').setAttribute('aria-pressed', String(muted)); };
  $('go').onclick = () => { wake(); mode = 'fight'; clock = 0; shown = ''; sound(600, 0.5); };
  $('more').onclick = () => { $('stats').hidden = !$('stats').hidden; };

  function finish() {
    mode = 'over';
    const [red, blue] = world.count;
    $('verdict').textContent = red === blue ? 'It’s a draw!' : `${TEAMS[red > blue ? 0 : 1].name} team wins!`;
    $('verdict').style.color = red === blue ? '#222' : TEAMS[red > blue ? 0 : 1].colour;
    $('stats').replaceChildren(...[0, 1].flatMap((team) => Object.entries(placed[team]).map(([type, n]) => {
      const left = world.units.filter((u) => u.team === team && u.type === type).length;
      const li = document.createElement('li');
      li.style.color = TEAMS[team].colour;
      li.textContent = `${UNITS[type].name}: ${left} of ${n} left`;
      return li;
    })));
    $('result').hidden = false;
  }

  addEventListener('resize', resize);
  resize();
  await showTab('Army');
  resize();
  counters();

  let last, clock = 0, held = 0;
  function frame(time) {
    const dt = Math.min(0.05, (time - (last ?? time)) / 1000);
    last = time;
    // holding still keeps pouring fighters in
    if (finger && (held += dt) > 0.07) { held = 0; brush(); }
    if (mode !== 'draw' && !paused) {
      world.step(dt);
      clock += dt;
      if (mode === 'fight' && (!world.count[0] || !world.count[1] || clock > 150)) finish();
    }
    react();
    draw(paused ? 0 : dt);
    counters();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
