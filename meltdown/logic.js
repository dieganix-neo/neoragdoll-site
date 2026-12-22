// Meltdown game logic: arenas, platformer physics, the bomb, the crumbling floor, rising lava and bots.
// No DOM here, so whole matches can be simulated in Node for testing. Everything runs at a fixed 60 steps per second.

export const W = 1600, H = 900, CELL = 50, COLS = 32, ROWS = 18, SLAB = 26;
export const LAVA0 = 838, LAVA_MAX = 600;
export const P = {
  hw: 19, h: 42, run: 6.3, acc: 0.9, fric: 0.95, airAcc: 0.55, airDrag: 0.14, grav: 0.72, maxFall: 17,
  jump: 15.2, airJump: 13.4, jumpCut: 5, coyote: 6, buffer: 7, drop: 12, boost: 1.12,
};
const HEAT_MAX = 170;        // frames standing on one slab before it starts to crack
const CRACK_T = 72;          // frames a cracked slab shakes before it falls
const BLAST_R = 125, KNOCK_R = 240;
export const WIN_ROUNDS = 3;

// '=' is a slab, 'S' is a slab with a spawn point on it. Each arena is 32 columns by 18 rows of 50px.
const ARENAS = {
  Caldera: {
    4: '............========............',
    7: '...=====................=====...',
    10: '..........S==========S..........',
    13: '.S=====..................=====S.',
  },
  Islands: {
    3: '......===..............===......',
    6: '...........==========...........',
    9: '..S====..................====S..',
    11: '............S======S............',
    14: '....=====..............=====....',
  },
  Spires: {
    3: '..===......................===..',
    5: '..............====..............',
    6: '......===..............===......',
    9: '..........S===....===S..........',
    12: '.S====.....==========.....====S.',
    15: '........====........====........',
  },
};
export const ARENA_NAMES = Object.keys(ARENAS);
export function arenaRows(name) {
  const rows = Array.from({ length: ROWS }, () => '.'.repeat(COLS));
  for (const [r, s] of Object.entries(ARENAS[name])) {
    if (s.length !== COLS) throw new Error(`${name} row ${r} is ${s.length} wide`);
    rows[r] = s;
  }
  return rows;
}

export function makeRng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const NONE = { dir: 0, jump: false, jumpPressed: false, down: false };

// ------------------------------------------------------------------ world
// slots: [{ id, bot, skill }] for each player in the match
export function newWorld(arena, slots, rng = Math.random) {
  const rows = arenaRows(arena);
  const grid = rows.map(() => new Array(COLS).fill(null));
  const blocks = [], spawns = [];
  rows.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch !== '=' && ch !== 'S') return;
    const b = { id: blocks.length, c, r, x: c * CELL, y: r * CELL, state: 0, t: 0, heat: 0, vx: 0, vy: 0, rot: 0, vr: 0, py: r * CELL, px: c * CELL };
    blocks.push(b); grid[r][c] = b;
    if (ch === 'S') spawns.push({ x: c * CELL + CELL / 2, y: r * CELL });
  }));
  const order = spawns.map((s, i) => i).sort(() => rng() - 0.5);
  const players = slots.map((s, i) => {
    const sp = spawns[order[i % spawns.length]];
    return {
      id: s.id, bot: !!s.bot, skill: s.skill ?? 1, alive: true,
      x: sp.x, y: sp.y, px: sp.x, py: sp.y, vx: 0, vy: 0, ground: true, coy: 0, airJ: 1, buf: 0, dropT: 0, stun: 0,
      boost: 1, face: sp.x < W / 2 ? 1 : -1, on: grid[sp.y / CELL][Math.floor(sp.x / CELL)], immune: 0,
      jumped: 0, landed: false, landV: 0, plan: null, planF: 0, outAt: 0, outBy: null,
    };
  });
  return {
    arena, rows, grid, blocks, players, rng, lavaY: LAVA0, tick: 0, t: 0, phase: 'count', phaseT: 0,
    bomb: { holder: null, t: 0, max: 1, nextIn: 0, count: 0, fly: 0, from: null },
    crumbleT: 200, winner: null, events: [],
  };
}

export function lavaAt(w, x, tick = w.tick) {
  return w.lavaY + 7 * Math.sin(x * 0.011 + tick * 0.035) + 4 * Math.sin(x * 0.029 - tick * 0.05) + 2.5 * Math.sin(x * 0.053 + tick * 0.08);
}

const solidAt = (grid, r, c) => {
  if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return null;
  const b = grid[r][c];
  return b && b.state < 2 ? b : null;
};

// ------------------------------------------------------------------ physics (x = centre, y = feet)
export function physStep(b, inp, grid) {
  b.landed = false; b.jumped = 0;
  if (inp.dir) b.face = inp.dir;
  if (inp.jumpPressed) b.buf = P.buffer; else if (b.buf > 0) b.buf--;
  if (b.dropT > 0) b.dropT--;
  if (b.stun > 0) b.stun--;
  const sp = P.run * b.boost * (b.stun > 0 ? 0.5 : 1);
  const target = inp.dir * sp;
  if (b.ground) b.vx += clamp(target - b.vx, -(inp.dir ? P.acc : P.fric), inp.dir ? P.acc : P.fric);
  else if (inp.dir) b.vx += clamp(target - b.vx, -P.airAcc, P.airAcc);
  else b.vx -= Math.sign(b.vx) * Math.min(Math.abs(b.vx), P.airDrag);
  if (b.ground) { b.coy = P.coyote; b.airJ = 1; } else if (b.coy > 0) b.coy--;
  if (inp.down && b.ground) { b.dropT = P.drop; b.ground = false; b.coy = 0; b.y += 1; }
  if (b.buf > 0) {
    if (b.coy > 0) { b.vy = -P.jump; b.buf = 0; b.coy = 0; b.ground = false; b.jumped = 1; }
    else if (b.airJ > 0) { b.vy = -P.airJump; b.airJ--; b.buf = 0; b.jumped = 2; }
  }
  if (!inp.jump && b.vy < -P.jumpCut) b.vy += (-P.jumpCut - b.vy) * 0.5;
  b.vy = Math.min(P.maxFall, b.vy + P.grav);
  b.x += b.vx;
  if (b.x < P.hw) { b.x = P.hw; if (b.vx < 0) b.vx = 0; }
  if (b.x > W - P.hw) { b.x = W - P.hw; if (b.vx > 0) b.vx = 0; }
  const py = b.y;
  b.y += b.vy;
  const was = b.ground;
  b.ground = false; b.on = null;
  if (b.vy >= 0 && b.dropT <= 0) {
    const r0 = Math.max(0, Math.ceil((py - 0.01) / CELL)), r1 = Math.min(ROWS - 1, Math.floor(b.y / CELL));
    const cm = Math.floor(b.x / CELL), cl = Math.floor((b.x - P.hw + 5) / CELL), cr = Math.floor((b.x + P.hw - 5) / CELL);
    for (let r = r0; r <= r1 && !b.ground; r++) {
      const blk = solidAt(grid, r, cm) || solidAt(grid, r, cl) || solidAt(grid, r, cr);
      if (blk) { b.landV = b.vy; b.y = r * CELL; b.vy = 0; b.ground = true; b.on = blk; }
    }
  }
  if (b.ground && !was) b.landed = true;
}

// ------------------------------------------------------------------ one step of the world
export function worldStep(w, inputs = []) {
  w.tick++; w.phaseT++;
  const ev = w.events;
  if (w.phase === 'count') {
    for (const p of w.players) { p.px = p.x; p.py = p.y; }
    if (w.phaseT % 60 === 0 && w.phaseT <= 180) ev.push({ type: 'count', n: 3 - w.phaseT / 60 });
    if (w.phaseT >= 180) { w.phase = 'live'; w.phaseT = 0; w.bomb.nextIn = 50; }
    return;
  }
  w.t++;
  const alive = w.players.filter(p => p.alive);

  for (const p of alive) {
    p.px = p.x; p.py = p.y;
    const inp = p.bot ? botInput(w, p) : (inputs[p.id] || NONE);
    physStep(p, inp, w.grid);
    if (p.jumped) ev.push({ type: 'jump', p, air: p.jumped === 2 });
    if (p.landed) ev.push({ type: 'land', p, v: p.landV });
    if (p.immune > 0) p.immune--;
  }

  // passing the bomb, then players bump each other
  const h = w.bomb.holder;
  if (h && h.alive && w.bomb.fly <= 0) {
    for (const q of alive) {
      if (q === h || q.immune > 0) continue;
      if (Math.abs(q.x - h.x) < P.hw * 2 - 2 && Math.abs(q.y - h.y) < P.h - 4) { passBomb(w, h, q); break; }
    }
  }
  if (w.bomb.fly > 0) w.bomb.fly--;
  for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) {
    const a = alive[i], b = alive[j], dx = b.x - a.x;
    if (Math.abs(dx) < P.hw * 1.8 && Math.abs(b.y - a.y) < P.h * 0.8) {
      const push = (P.hw * 1.8 - Math.abs(dx)) * 0.25 * (dx >= 0 ? 1 : -1);
      a.x = clamp(a.x - push, P.hw, W - P.hw); b.x = clamp(b.x + push, P.hw, W - P.hw);
    }
  }

  // slabs: heat from standing, cracking, falling, melting
  for (const p of alive) if (p.ground && p.on && p.on.state === 0 && w.phase === 'live') {
    p.on.heat++;
    if (p.on.heat > HEAT_MAX) crack(w, p.on, CRACK_T);
  }
  for (const b of w.blocks) {
    b.px = b.x; b.py = b.y;
    if (b.state === 0 && b.y + 6 > w.lavaY) crack(w, b, 30);
    if (b.state === 1 && --b.t <= 0) drop(w, b, 0, 0);
    else if (b.state === 2) {
      b.vy = Math.min(14, b.vy + 0.5); b.y += b.vy; b.x += b.vx; b.vx *= 0.99; b.rot += b.vr;
      if (!b.splashed && b.y + 10 > lavaAt(w, b.x + CELL / 2)) { b.splashed = true; ev.push({ type: 'splash', x: b.x + CELL / 2, big: false }); }
      if (b.y > w.lavaY + 90) b.state = 3;
    }
  }
  if (w.tick % 60 === 0) w.blocks = w.blocks.filter(b => b.state < 3);

  // random crumbling gets faster as the round goes on
  if (w.phase === 'live' && --w.crumbleT <= 0) {
    const ok = w.blocks.filter(b => b.state === 0);
    if (ok.length) crack(w, ok[Math.floor(w.rng() * ok.length)], CRACK_T);
    w.crumbleT = Math.max(40, 165 - (w.t / 60) * 2.4);
  }
  // after 40 seconds the lava starts to rise
  if (w.t > 40 * 60) w.lavaY = Math.max(LAVA_MAX, w.lavaY - 0.12);

  // lava
  for (const p of alive) if (p.y - 10 > lavaAt(w, p.x)) eliminate(w, p, 'lava');

  // the bomb
  const bomb = w.bomb;
  if (bomb.holder) {
    if (!bomb.holder.alive) bomb.holder = null;
    else {
      bomb.t--;
      const s = bomb.t / 60, every = s > 5 ? 30 : s > 2.5 ? 15 : 8;
      if (bomb.t % every === 0) ev.push({ type: 'tick', urgency: s > 5 ? 0 : s > 2.5 ? 1 : 2 });
      if (bomb.t <= 0) explode(w, bomb.holder);
    }
  } else if (w.phase === 'live' && w.players.filter(p => p.alive).length >= 2 && --bomb.nextIn <= 0) {
    const live = w.players.filter(p => p.alive);
    giveBomb(w, live[Math.floor(w.rng() * live.length)]);
  }

  const left = w.players.filter(p => p.alive);
  if (w.phase === 'live' && left.length <= 1) {
    w.phase = 'over'; w.phaseT = 0; w.winner = left[0] || null;
    if (bomb.holder) { ev.push({ type: 'defuse', p: bomb.holder }); bomb.holder = null; }
    ev.push({ type: 'roundOver', winner: w.winner });
  }
}

function crack(w, b, t) {
  if (b.state !== 0) return;
  b.state = 1; b.t = t; b.max = t;
  w.events.push({ type: 'crack', b });
}
function drop(w, b, vx, vy) {
  b.state = 2; b.vx = vx; b.vy = vy; b.vr = (w.rng() - 0.5) * (vx ? 0.25 : 0.06);
  if (w.grid[b.r][b.c] === b) w.grid[b.r][b.c] = null;
  w.events.push({ type: 'fall', b });
}

function giveBomb(w, p) {
  const bomb = w.bomb;
  bomb.count++;
  bomb.max = bomb.t = Math.round(60 * (bomb.count === 1 ? 15 + w.rng() * 6 : 10 + w.rng() * 6));
  bomb.holder = p; bomb.fly = 0; bomb.from = null;
  for (const q of w.players) q.boost = 1;
  p.boost = P.boost;
  w.events.push({ type: 'give', p });
}
function passBomb(w, h, q) {
  const bomb = w.bomb;
  bomb.holder = q; bomb.fly = 10; bomb.from = { x: h.x, y: h.y };
  h.immune = 50; h.boost = 1; q.boost = P.boost; q.stun = 22;
  const d = q.x >= h.x ? 1 : -1;
  h.vx -= d * 4; q.vx += d * 3;
  q.plan = null;
  w.events.push({ type: 'pass', from: h, to: q });
}
function explode(w, h) {
  const bx = h.x, by = h.y - 34;
  w.events.push({ type: 'boom', x: bx, y: by, p: h });
  eliminate(w, h, 'bomb');
  for (const b of w.blocks) {
    if (b.state >= 2) continue;
    const dx = b.x + CELL / 2 - bx, dy = b.y + SLAB / 2 - by, d = Math.hypot(dx, dy);
    if (d < BLAST_R) drop(w, b, (dx / (d || 1)) * (3 + w.rng() * 5), -3 - w.rng() * 7);
  }
  for (const q of w.players) {
    if (!q.alive) continue;
    const dx = q.x - bx, dy = q.y - 20 - by, d = Math.hypot(dx, dy);
    if (d > KNOCK_R) continue;
    const f = (1 - d / KNOCK_R) * 15 + 3;
    q.vx += (dx / (d || 1)) * f; q.vy = Math.min(q.vy, -f * 0.6 - 3);
    q.ground = false; q.stun = Math.max(q.stun, 16); q.plan = null;
  }
  w.bomb.holder = null; w.bomb.nextIn = 100;
}
function eliminate(w, p, why) {
  if (!p.alive) return;
  p.alive = false; p.outAt = w.tick; p.outBy = why;
  w.events.push({ type: 'out', p, why, x: p.x, y: p.y });
  if (why === 'lava') w.events.push({ type: 'splash', x: p.x, big: true });
}

// ------------------------------------------------------------------ bots
// Each bot tries a handful of short input plans (walk, jump, double jump, drop) by simulating its own body with the
// real physics, scores where each one ends up, and follows the best for a few frames before planning again.
function planInput(pl, f) {
  const jumping = pl.jump || pl.dj >= 0;
  return { dir: pl.dir, jump: jumping && f < 40, jumpPressed: (f === 0 && pl.jump) || f === pl.dj, down: f === 0 && !!pl.drop };
}

function botInput(w, p) {
  const pl = p.plan;
  if (!pl || p.planF >= pl.commit || (p.landed && p.planF > 2)) { p.plan = makePlan(w, p); p.planF = 0; }
  return planInput(p.plan, p.planF++);
}

function makePlan(w, p) {
  const cands = [];
  const canJump = p.ground || p.coy > 0;
  for (const dir of [-1, 0, 1]) {
    cands.push({ dir, jump: false, dj: -1 });
    if (canJump) {
      cands.push({ dir, jump: true, dj: -1 }, { dir, jump: true, dj: 12 }, { dir, jump: true, dj: 22 });
      if (p.ground && p.on) cands.push({ dir, jump: false, dj: -1, drop: true });
    } else if (p.airJ > 0) {
      cands.push({ dir, jump: true, dj: -1 }, { dir, jump: false, dj: 8 });
    }
  }
  const goal = botGoal(w, p);
  let best = null, bestS = -Infinity;
  const noise = (1.6 - p.skill) * 70;
  for (const c of cands) {
    const s = scorePlan(w, p, c, goal) + w.rng() * noise;
    if (s > bestS) { bestS = s; best = c; }
  }
  best.commit = 5 + Math.floor(w.rng() * (4 + (2 - p.skill) * 4));
  return best;
}

function botGoal(w, p) {
  const h = w.bomb.holder;
  if (h === p) {
    let tgt = null, td = Infinity;
    for (const q of w.players) {
      if (!q.alive || q === p || q.immune > 0) continue;
      const d = Math.hypot(q.x - p.x, (q.y - p.y) * 1.4);
      if (d < td) { td = d; tgt = q; }
    }
    return { mode: 'chase', tgt, urgent: w.bomb.t < 240 };
  }
  if (h && h.alive) return { mode: 'flee', h };
  return { mode: 'roam' };
}

const simBody = (p) => ({ x: p.x, y: p.y, vx: p.vx, vy: p.vy, ground: p.ground, coy: p.coy, airJ: p.airJ, buf: p.buf,
                          dropT: p.dropT, stun: p.stun, boost: p.boost, face: p.face, on: p.on, landed: false, jumped: 0, landV: 0 });

function scorePlan(w, p, c, goal) {
  const b = simBody(p);
  const jumping = c.jump || c.dj >= 0;
  const minF = jumping || c.drop ? 3 : 14;
  let f = 0, died = false, closest = Infinity;
  const lava = w.lavaY - 8;
  for (; f < 75; f++) {
    physStep(b, planInput(c, f), w.grid);
    if (b.y > lava) { died = true; break; }
    if (goal.mode === 'chase' && goal.tgt) {
      const t = goal.tgt, k = Math.min(f, 20);
      const d = Math.hypot(b.x - (t.x + t.vx * k * 0.6), b.y - t.y);
      if (d < closest) closest = d;
    } else if (goal.mode === 'flee') {
      const h = goal.h, k = Math.min(f, 15);
      const d = Math.hypot(b.x - (h.x + h.vx * k), (b.y - h.y) * 1.2);
      if (d < closest) closest = d;
    }
    if (b.ground && f >= minF) break;
  }
  if (died) return -100000 + f * 100;
  let s = 0;
  if (b.ground && b.on) {
    const blk = b.on;
    if (blk.state === 1) s -= 250 + (1 - blk.t / (blk.max || CRACK_T)) * 400;
    s -= blk.heat * 1.6;
    if (solidAt(w.grid, blk.r, blk.c - 1)) s += 18;
    if (solidAt(w.grid, blk.r, blk.c + 1)) s += 18;
  } else s -= 140;
  s -= Math.max(0, b.y - (w.lavaY - 170)) * 3;
  if (goal.mode === 'chase' && goal.tgt) {
    const t = goal.tgt;
    s -= Math.hypot(b.x - t.x, (b.y - t.y) * 1.4) * (goal.urgent ? 1.6 : 1.1);
    if (closest < 34) s += 900;
  } else if (goal.mode === 'flee') {
    const h = goal.h;
    s += Math.min(Math.hypot(b.x - h.x, (b.y - h.y) * 1.4), 650);
    if (closest < 75) s -= 900;
  } else {
    s -= Math.abs(b.x - W / 2) * 0.15 + b.y * 0.1;
  }
  if (c.jump) s -= 4;
  if (c.dj >= 0) s -= 8;
  if (c.drop) s -= 6;
  return s;
}
