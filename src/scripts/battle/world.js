// The fight itself: no drawing in here.
import { UNITS, TEAM_LIMIT } from './units.js';

export const W = 390;
const TILE = 10;   // terrain squares
const BUCKET = 24; // neighbour search squares

export function createWorld() {
  let H = 700;
  let units = [], shots = [], barrels = [], terrain = new Map(), events = [];
  let buckets = new Map();
  const count = [0, 0];

  const key = (x, y) => ((x / BUCKET) | 0) + ((y / BUCKET) | 0) * 1000;
  const tileKey = (x, y) => ((x / TILE) | 0) + ((y / TILE) | 0) * 1000;
  const tileAt = (x, y) => terrain.get(tileKey(x, y));
  const solid = (x, y) => { const t = tileAt(x, y); return t === 'wall' || t === 'tree'; };

  function index() {
    buckets = new Map();
    for (const u of units) {
      const k = key(u.x, u.y);
      const list = buckets.get(k);
      if (list) list.push(u); else buckets.set(k, [u]);
    }
  }

  function near(x, y, radius, visit) {
    for (let by = ((y - radius) / BUCKET) | 0; by <= ((y + radius) / BUCKET) | 0; by++) {
      for (let bx = ((x - radius) / BUCKET) | 0; bx <= ((x + radius) / BUCKET) | 0; bx++) {
        buckets.get(bx + by * 1000)?.forEach(visit);
      }
    }
  }

  function spawn(type, team, x, y) {
    const t = UNITS[type];
    if (count[team] >= TEAM_LIMIT) return false;
    x = Math.max(t.r, Math.min(W - t.r, x)); y = Math.max(t.r, Math.min(H - t.r, y));
    if (solid(x, y)) return false;
    let crowded = false;
    near(x, y, t.r + 14, (o) => { if (Math.hypot(o.x - x, o.y - y) < (o.r + t.r) * 0.92) crowded = true; });
    if (crowded) return false;
    const u = { type, team, x, y, z: 0, vx: 0, vy: 0, vz: 0, r: t.r, hp: t.hp, wait: Math.random() * 0.5, look: Math.random() * 0.3, face: team ? -1 : 1, anim: 'idle', t: Math.random(), target: null };
    units.push(u);
    const k = key(x, y);
    const list = buckets.get(k);
    if (list) list.push(u); else buckets.set(k, [u]);
    count[team]++;
    return true;
  }

  function lay(kind, x, y, radius) {
    if (kind === 'barrel') {
      if (!barrels.some((b) => Math.hypot(b.x - x, b.y - y) < 18)) barrels.push({ x, y });
      return;
    }
    if (kind === 'tree') radius = 4;
    for (let ty = y - radius; ty <= y + radius; ty += TILE) {
      for (let tx = x - radius; tx <= x + radius; tx += TILE) {
        if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue;
        const k = tileKey(tx, ty);
        if (kind === 'tree' && [k - 1, k + 1, k - 1000, k + 1000].some((n) => terrain.get(n) === 'tree')) continue;
        terrain.set(k, kind);
      }
    }
    events.push({ kind: 'ground' });
  }

  function erase(x, y, radius) {
    const gone = (o) => Math.hypot(o.x - x, o.y - y) < radius;
    units = units.filter((u) => { if (!gone(u)) return true; count[u.team]--; u.dead = true; return false; });
    barrels = barrels.filter((b) => !gone(b));
    let changed = false;
    for (const k of terrain.keys()) {
      if (Math.hypot((k % 1000 + 0.5) * TILE - x, (((k / 1000) | 0) + 0.5) * TILE - y) < radius) changed = terrain.delete(k);
    }
    if (changed) events.push({ kind: 'ground' });
    index();
  }

  function hurt(u, amount, fromX, fromY, knock = 0) {
    if (u.dead) return;
    u.hp -= amount;
    if (knock && u.type !== 'giant') {
      const d = Math.hypot(u.x - fromX, u.y - fromY) || 1;
      u.vx = (u.x - fromX) / d * knock * (0.5 + Math.random());
      u.vy = (u.y - fromY) / d * knock * (0.5 + Math.random());
      u.vz = knock * (0.6 + Math.random() * 0.6);
    }
    if (u.hp <= 0) { u.dead = true; count[u.team]--; events.push({ kind: 'death', unit: u }); }
  }

  function blast(x, y, radius, amount, spare, knock) {
    near(x, y, radius, (o) => { if (o.team !== spare && Math.hypot(o.x - x, o.y - y) < radius + o.r) hurt(o, amount, x, y, knock); });
  }

  // closest living enemy: look nearby first, then sample the whole field
  function seek(u) {
    let best = null, bestD = Infinity;
    const consider = (o) => {
      if (o.team === u.team || o.dead) return;
      const d = (o.x - u.x) ** 2 + (o.y - u.y) ** 2;
      if (d < bestD) { bestD = d; best = o; }
    };
    for (const radius of [24, 72]) { near(u.x, u.y, radius, consider); if (best) return best; }
    const stride = Math.max(1, (units.length / 90) | 0);
    for (let i = (Math.random() * stride) | 0; i < units.length; i += stride) consider(units[i]);
    if (!best) units.forEach(consider);
    return best;
  }

  function walk(u, dx, dy) {
    const ahead = u.r * 0.8;
    const blockedX = solid(u.x + dx + Math.sign(dx) * ahead, u.y), blockedY = solid(u.x, u.y + dy + Math.sign(dy) * ahead);
    // slide along walls rather than sticking to them
    if (!blockedX) u.x += dx; else if (!blockedY) u.y += Math.sign(dy || (u.look > 0.15 ? 1 : -1)) * Math.abs(dx);
    if (!blockedY) u.y += dy; else if (!blockedX) u.x += Math.sign(dx || (u.look > 0.15 ? 1 : -1)) * Math.abs(dy);
  }

  function step(dt) {
    index();
    for (const u of units) {
      if (u.dead) continue;
      const t = UNITS[u.type];
      u.t += dt;
      if (u.z > 0 || u.vz > 0) { // knocked into the air
        u.x += u.vx * dt; u.y += u.vy * dt; u.z += u.vz * dt; u.vz -= 420 * dt;
        if (u.z <= 0) { u.z = u.vz = u.vx = u.vy = 0; }
        continue;
      }
      u.wait -= dt; u.look -= dt;
      if (!u.target || u.target.dead || u.look <= 0) { u.target = seek(u); u.look = 0.25 + Math.random() * 0.3; }
      const o = u.target;
      if (!o) { u.anim = 'idle'; continue; }
      const dx = o.x - u.x, dy = o.y - u.y, d = Math.hypot(dx, dy) || 1;
      if (Math.abs(dx) > 2) u.face = Math.sign(dx);
      const gap = d - u.r - o.r;
      if (gap > t.reach) {
        const ground = tileAt(u.x, u.y);
        const pace = t.speed * dt * (ground === 'water' ? 0.35 : ground === 'ice' ? 1.7 : 1);
        walk(u, dx / d * pace, dy / d * pace);
        if (u.anim !== 'run') { u.anim = 'run'; u.t = Math.random(); }
      } else if (u.wait <= 0) {
        u.wait = t.every * (0.9 + Math.random() * 0.2);
        u.anim = 'attack'; u.t = 0;
        if (t.shot === 'flame') {
          events.push({ kind: 'flame', from: u, to: o });
          blast(o.x, o.y, t.splash, t.hit, u.team);
        } else if (t.shot) {
          shots.push({ kind: t.shot, x: u.x, y: u.y, sx: u.x, sy: u.y, tx: o.x, ty: o.y, age: 0, life: 0.12 + d / 260, by: u });
        } else if (t.splash) {
          blast(o.x, o.y, t.splash, t.hit, u.team, t.knock);
          events.push({ kind: 'slam', x: o.x, y: o.y });
        } else hurt(o, t.hit, u.x, u.y);
      } else if (u.anim === 'run') u.anim = 'idle';
      if (u.anim === 'attack' && u.t > 0.5) u.anim = 'idle';
    }

    // shoulder to shoulder, never inside one another
    index();
    for (const a of units) {
      if (a.dead || a.z > 0) continue;
      near(a.x, a.y, a.r + 13, (b) => {
        if (b === a || b.dead || b.z > 0) return;
        const dx = b.x - a.x, dy = b.y - a.y, min = (a.r + b.r) * 0.85;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min) return;
        const d = Math.sqrt(d2) || 0.1;
        const push = (min - d) / d * 0.25 * Math.min(1.6, (b.r / a.r) ** 2);
        if (!solid(a.x - dx * push, a.y - dy * push)) { a.x -= dx * push; a.y -= dy * push; }
      });
      a.x = Math.max(a.r, Math.min(W - a.r, a.x)); a.y = Math.max(a.r, Math.min(H - a.r, a.y));
    }

    for (const s of shots) {
      s.age += dt;
      const k = Math.min(1, s.age / s.life);
      s.x = s.sx + (s.tx - s.sx) * k; s.y = s.sy + (s.ty - s.sy) * k;
      if (k < 1) continue;
      const t = UNITS[s.by.type];
      if (t.splash) { blast(s.tx, s.ty, t.splash, t.hit, s.by.team, 50); events.push({ kind: 'burst', x: s.tx, y: s.ty }); }
      else {
        let struck = false;
        near(s.tx, s.ty, 6, (o) => { if (!struck && !o.dead && o.team !== s.by.team && Math.hypot(o.x - s.tx, o.y - s.ty) < o.r + 3) { struck = true; hurt(o, t.hit, s.sx, s.sy); } });
      }
    }
    shots = shots.filter((s) => s.age < s.life);

    barrels = barrels.filter((b) => {
      let touched = false;
      near(b.x, b.y, 10, (o) => { if (!o.dead && Math.hypot(o.x - b.x, o.y - b.y) < o.r + 7) touched = true; });
      if (!touched) return true;
      blast(b.x, b.y, 38, 90, -1, 150);
      events.push({ kind: 'boom', x: b.x, y: b.y });
      return false;
    });
    units = units.filter((u) => !u.dead);
  }

  return {
    step, spawn, lay, erase, index, TILE,
    get units() { return units; },
    get shots() { return shots; },
    get barrels() { return barrels; },
    get terrain() { return terrain; },
    count,
    drain() { const out = events; events = []; return out; },
    resize(height) { H = height; },
    clear() { units = []; shots = []; barrels = []; terrain = new Map(); buckets = new Map(); count[0] = count[1] = 0; events = [{ kind: 'ground' }]; }
  };
}
