// Tag! game core: map parsing, platformer physics and the bot navigation graph.
// No DOM here, so it also runs in Node for testing. Everything runs at a fixed 60 steps per second.
import { MAP_ROWS } from './maps.js';

export const TILE = 8, COLS = 48, ROWS = 27, VW = COLS * TILE, VH = ROWS * TILE;
export const PW = 10, PH = 10; // player hitbox
export const K = {
  run: 1.6, accGround: 0.35, friction: 0.45, accAir: 0.22, dragAir: 0.06,
  grav: 0.24, maxFall: 5, jumpV: 4.6, jumpCut: 1.5, coyote: 6, buffer: 6, dropTime: 14,
  padVY: 7.4, padVX: 2.7, padTime: 45,
};
export const MAP_NAMES = Object.keys(MAP_ROWS);
export const THEMES = { MEADOW: 0, RUINS: 1, FOUNDRY: 2 };

export function loadMap(name) {
  const rows = MAP_ROWS[name];
  const grid = rows.map(r => r.split('').map(ch => (ch === '#' ? 1 : ch === '=' ? 2 : 0)));
  const tele = [], spawns = [], pads = [];
  rows.forEach((r, y) => r.split('').forEach((ch, x) => {
    if (ch === 'T') tele.push({ x: x * TILE + TILE / 2, y: (y + 1) * TILE }); // bottom-centre of the portal
    if (ch === 'S') spawns.push({ x: x * TILE + TILE / 2, y: (y + 1) * TILE });
  }));
  pads.push({ x0: 1 * TILE, x1: 3 * TILE, y: 25 * TILE, dir: 1 });
  pads.push({ x0: 45 * TILE, x1: 47 * TILE, y: 25 * TILE, dir: -1 });
  const map = { name, theme: THEMES[name], rows, grid, tele, spawns, pads };
  map.platforms = findPlatforms(map);
  return map;
}

export function tileAt(map, tx, ty) {
  if (tx < 0 || tx >= COLS || ty < 0 || ty >= ROWS) return 1;
  return map.grid[ty][tx];
}

export function newBody(x, y) {
  return { x, y, vx: 0, vy: 0, onGround: false, coyote: 0, jumpBuf: 0, jumpHeld: false, dropT: 0, launchT: 0, facing: 1,
           landed: false, launched: false, groundPlat: -1 };
}

function overlapsSolid(map, x, y) {
  const x0 = Math.floor(x / TILE), x1 = Math.floor((x + PW - 0.001) / TILE);
  const y0 = Math.floor(y / TILE), y1 = Math.floor((y + PH - 0.001) / TILE);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (tileAt(map, tx, ty) === 1) return true;
  return false;
}

// input: { dir: -1|0|1, jump: bool (held), jumpPressed: bool, down: bool (pressed this step) }
export function step(b, inp, map) {
  b.landed = false; b.launched = false;
  if (inp.dir) b.facing = inp.dir;
  if (inp.jumpPressed) b.jumpBuf = K.buffer; else if (b.jumpBuf > 0) b.jumpBuf--;
  if (b.dropT > 0) b.dropT--;
  if (b.launchT > 0) b.launchT--;
  // drop through a one-way platform
  if (inp.down && b.onGround && b.groundType === 2) { b.dropT = K.dropTime; b.onGround = false; b.y += 1; }
  // horizontal
  const maxSp = b.launchT > 0 ? K.padVX : K.run;
  const target = inp.dir * maxSp;
  if (b.onGround) {
    const a = inp.dir ? K.accGround : K.friction;
    if (Math.abs(b.vx) > K.run && b.launchT <= 0 && inp.dir === Math.sign(b.vx)) b.vx -= Math.sign(b.vx) * 0.1;
    else b.vx += Math.max(-a, Math.min(a, target - b.vx));
  } else if (inp.dir) {
    const a = b.launchT > 0 ? 0.06 : K.accAir;
    if (Math.abs(b.vx) > maxSp && Math.sign(b.vx) === inp.dir) b.vx -= Math.sign(b.vx) * 0.04;
    else b.vx += Math.max(-a, Math.min(a, target - b.vx));
  } else {
    b.vx -= Math.sign(b.vx) * Math.min(Math.abs(b.vx), b.launchT > 0 ? 0.01 : K.dragAir);
  }
  // jump
  if (b.onGround) b.coyote = K.coyote; else if (b.coyote > 0) b.coyote--;
  if (b.jumpBuf > 0 && b.coyote > 0) {
    b.vy = -K.jumpV; b.jumpBuf = 0; b.coyote = 0; b.onGround = false;
  }
  if (!inp.jump && b.vy < -K.jumpCut && b.launchT <= 0) b.vy = -K.jumpCut;
  b.vy = Math.min(K.maxFall, b.vy + K.grav);
  // move X
  b.x += b.vx;
  if (overlapsSolid(map, b.x, b.y)) {
    if (b.vx > 0) b.x = Math.floor((b.x + PW) / TILE) * TILE - PW;
    else b.x = Math.floor(b.x / TILE + 1) * TILE;
    if (overlapsSolid(map, b.x, b.y)) b.x -= b.vx; // safety
    b.vx = 0;
  }
  // move Y
  const wasGround = b.onGround;
  const prevBottom = b.y + PH;
  b.y += b.vy;
  b.onGround = false;
  if (b.vy > 0) {
    const bottom = b.y + PH;
    const ty = Math.floor((bottom - 0.001) / TILE);
    const x0 = Math.floor(b.x / TILE), x1 = Math.floor((b.x + PW - 0.001) / TILE);
    let landType = 0;
    for (let tx = x0; tx <= x1; tx++) {
      const t = tileAt(map, tx, ty);
      if (t === 1) landType = 1;
      else if (t === 2 && landType === 0 && b.dropT === 0 && prevBottom <= ty * TILE + 0.01) landType = 2;
    }
    if (landType) {
      b.y = ty * TILE - PH; b.vy = 0; b.onGround = true; b.groundType = landType;
      if (!wasGround) b.landed = true;
    }
  } else if (b.vy < 0 && overlapsSolid(map, b.x, b.y)) {
    b.y = Math.floor(b.y / TILE + 1) * TILE; b.vy = 0;
  }
  // launch pads
  if (b.onGround) {
    const cx = b.x + PW / 2;
    for (const p of map.pads) {
      if (cx >= p.x0 && cx <= p.x1 && Math.abs(b.y + PH - p.y) < 1) {
        b.vy = -K.padVY; b.vx = p.dir * K.padVX; b.launchT = K.padTime; b.onGround = false; b.launched = true; b.padHit = p;
      }
    }
  }
  b.groundPlat = b.onGround ? platformAt(map, b.x + PW / 2, b.y + PH) : -1;
}

// ------------------------------------------------------------ platforms + navigation graph for bots
function findPlatforms(map) {
  const plats = [], idx = map.grid.map(r => r.map(() => -1));
  for (let y = 1; y < ROWS; y++) {
    let cur = null;
    for (let x = 0; x < COLS; x++) {
      const t = map.grid[y][x];
      const ok = t !== 0 && map.grid[y - 1][x] !== 1 && (y < 2 || map.grid[y - 2][x] !== 1);
      if (ok && x > 0 && x < COLS - 1) {
        if (!cur || cur.oneway !== (t === 2)) { cur = { id: plats.length, y, x0: x, x1: x, oneway: t === 2 }; plats.push(cur); }
        else cur.x1 = x;
        idx[y][x] = cur.id;
      } else cur = null;
    }
  }
  map.platIdx = idx;
  return plats;
}

export function platformAt(map, px, feetY) {
  const ty = Math.round(feetY / TILE), tx = Math.floor(px / TILE);
  if (ty < 0 || ty >= ROWS) return -1;
  let id = map.platIdx[ty]?.[tx] ?? -1;
  if (id < 0) { // standing on a tile edge with the centre over air: check the tiles beside it
    id = map.platIdx[ty]?.[Math.floor((px - PW / 2 + 1) / TILE)] ?? -1;
    if (id < 0) id = map.platIdx[ty]?.[Math.floor((px + PW / 2 - 1) / TILE)] ?? -1;
  }
  return id;
}

// Platform below a point (for targets that are in the air).
export function platformBelow(map, px, py) {
  const tx = Math.max(1, Math.min(COLS - 2, Math.floor(px / TILE)));
  for (let ty = Math.max(1, Math.floor(py / TILE)); ty < ROWS; ty++) {
    const id = map.platIdx[ty][tx];
    if (id >= 0) return id;
    if (map.grid[ty][tx] === 1) break;
  }
  return -1;
}

export function steerDir(b, q) {
  const cx = b.x + PW / 2, lo = q.x0 * TILE + 6, hi = (q.x1 + 1) * TILE - 6;
  const mid = (lo + hi) / 2;
  if (cx < lo) return 1;
  if (cx > hi) return -1;
  if (Math.abs(cx - mid) > 3 && Math.abs(b.vx) < 0.6) return 0;
  return b.vx > 0.6 ? -1 : b.vx < -0.6 ? 1 : 0;
}

// policy: 0 jump+steer, 1 jump straight then steer from apex, 2 walk off left, 3 walk off right, 4 drop
export function policyInput(policy, t, b, q, startPlat) {
  const steer = steerDir(b, q);
  switch (policy) {
    case 0: return { dir: steer, jump: true, jumpPressed: t === 0, down: false };
    case 1: return { dir: b.vy < -0.3 ? 0 : steer, jump: true, jumpPressed: t === 0, down: false };
    case 2: case 3: {
      const off = b.onGround && b.groundPlat === startPlat;
      return { dir: off ? (policy === 2 ? -1 : 1) : steer, jump: false, jumpPressed: false, down: false };
    }
    case 4: return { dir: t < 8 ? 0 : steer, jump: false, jumpPressed: false, down: t === 0 };
  }
}

function simulate(map, P, col, policy, Q) {
  const b = newBody(col * TILE + TILE / 2 - PW / 2, P.y * TILE - PH);
  b.onGround = true; b.groundType = P.oneway ? 2 : 1; b.groundPlat = P.id;
  for (let t = 0; t < 240; t++) {
    step(b, policyInput(policy, t, b, Q, P.id), map);
    if (b.onGround && t > 0) {
      if (b.groundPlat === P.id && t < 6) continue;
      return { plat: b.groundPlat, frames: t, x: b.x };
    }
  }
  return null;
}

// edges[p] = list of { to, col, policy, steer, frames }
export function buildNav(map) {
  const plats = map.platforms, edges = plats.map(() => []);
  for (const P of plats) {
    const best = new Map();
    const add = (to, e) => { const o = best.get(to); if (!o || o.frames + o.walk > e.frames + e.walk) best.set(to, e); };
    for (let col = P.x0; col <= P.x1; col++) {
      const policies = [0, 1];
      if (col === P.x0) policies.push(2);
      if (col === P.x1) policies.push(3);
      if (P.oneway) policies.push(4);
      for (const Q of plats) {
        if (Q === P) continue;
        const dy = P.y - Q.y; // >0 means Q is higher
        if (dy > 6 && !(P.y === 25)) continue;
        const dx = Math.max(0, Q.x0 - P.x1, P.x0 - Q.x1);
        if (dx > 22) continue;
        for (const pol of policies) {
          if ((pol === 2 || pol === 3 || pol === 4) && dy > 0) continue;
          const r = simulate(map, P, col, pol, Q);
          if (r && r.plat >= 0 && r.plat !== P.id) add(r.plat, { to: r.plat, col, policy: pol, steer: Q.id, frames: r.frames, walk: 0, exact: r.plat === Q.id });
        }
      }
    }
    // prefer edges whose steer target is the platform they actually reach
    edges[P.id] = [...best.values()];
  }
  map.edges = edges;
  return edges;
}

// Dijkstra from a body position. Returns { dist[], first[] (first edge on the path), prev[] }
export function routeFrom(map, plat, x) {
  const n = map.platforms.length, dist = new Array(n).fill(Infinity), first = new Array(n).fill(null);
  dist[plat] = 0;
  const done = new Array(n).fill(false);
  for (;;) {
    let u = -1, bd = Infinity;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < bd) { bd = dist[i]; u = i; }
    if (u < 0) break;
    done[u] = true;
    for (const e of map.edges[u]) {
      const walk = u === plat ? Math.abs(e.col * TILE + TILE / 2 - x) / K.run : 20;
      const d = bd + e.frames + walk;
      if (d < dist[e.to]) { dist[e.to] = d; first[e.to] = u === plat ? e : first[u]; }
    }
  }
  return { dist, first };
}
