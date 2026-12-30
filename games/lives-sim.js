// The world of Nine Lives: cats, zombies, bullets and everything that was built. It runs in steps, draws nothing
// and says what happened in `events`, so it is the same alone, with two at one screen, online, and in the tests.
// Online, the host's world is the real one. A guest runs only its own cat (drive, fight) and copies the rest (lives-net.js).
import { S, WIDE, HIGH, INSIDE, GATES, at, GUNS, gunAt, gunPrice, BUILDS, buildAt, buildPrice, PERKS, perkPrice, lifePrice, ZOMBIES, waveOf, toughness, fierceness, MOST_AT_ONCE, GIFTS, TOP_GUN, TOP_BUILD, TOP_PERK, TOP_LIVES, TOP_BUILDS } from './lives-rules.js?v=20261230031043';

export const STEP = 1 / 60;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, near = (v, to, by) => v < to ? Math.min(to, v + by) : Math.max(to, v - by), turnOf = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export const healthOf = cat => 100 + 20 * (cat.perks.health || 0);
const solid = (x, y) => at(Math.floor(x / S), Math.floor(y / S));
export const standing = c => !c.down && !c.out && !c.asleep;

export function newCat(id, who = 'neo', more = {}) {
  return { id, who, name: '', cape: who === 'creed' ? 'blue' : 'red', x: 24 * S, y: 19.5 * S, vx: 0, vy: 0, aim: 0, face: 1, hp: 100, coins: 150, guns: { pistol: 1 }, gun: 'pistol', ammo: {}, perks: {}, cool: 0, reload: 0, dash: 0, dashWait: 0, dx: 0, dy: 0, safe: 0, hurt: 0, rest: 0, down: 0, out: false, help: 0, carry: null, ready: false, shopping: false, firing: false, asleep: false, kills: 0, ...more };
}
export function makeWorld(cats, { wave = 0, lives = 3, bought = 0, rnd = Math.random } = {}) {
  const w = { cats, zombies: [], builds: [], shots: [], loot: [], events: [], wave, phase: 'break', phaseFor: 0, queue: [], spawnIn: 0, total: 0, lives, bought, time: 0, count: 0, next: 1, boost: { catnip: 0, coins: 0, freeze: 0 }, field: null, fieldIn: 0, taken: new Map(), over: false, rnd, copy: false };
  cats.forEach((c, i) => place(c, i)); return w;
}
const place = (c, i) => { c.x = (19.5 + (i % 4) * 3) * S; c.face = i % 2 ? 1 : -1; c.aim = i % 2 ? 0 : Math.PI; c.y = 19.7 * S; };
const tell = (w, ...e) => w.events.push(e);
export const tileOf = (x, y) => Math.floor(y / S) * WIDE + Math.floor(x / S);

// ---------- walking ----------
function blocked(x, y, r, inside) {
  for (const [a, b] of [[-r, -r * .6], [r, -r * .6], [-r, r * .4], [r, r * .4]]) { const t = solid(x + a, y + b); if (t === '#' || t === 'o' || inside && t === 'g') return true; } return false;
}
function walk(b, dx, dy, r, inside) {
  if (dx) { if (!blocked(b.x + dx, b.y, r, inside)) b.x += dx; else if (!dy) { for (const n of [-1, 1]) if (!blocked(b.x + dx, b.y + n * 5, r, inside)) { b.y += n * Math.abs(dx) * .7; break; } } }   // slips round a corner
  if (dy) { if (!blocked(b.x, b.y + dy, r, inside)) b.y += dy; else if (!dx) { for (const n of [-1, 1]) if (!blocked(b.x + n * 5, b.y + dy, r, inside)) { b.x += n * Math.abs(dy) * .7; break; } } }
}
// Can a bullet get there?
export function clear(x, y, X, Y) { const n = Math.ceil(Math.hypot(X - x, Y - y) / 6); for (let i = 1; i < n; i++) if (solid(x + (X - x) * i / n, y + (Y - y) * i / n) === '#') return false; return true; }

export function aimAt(w, x, y, range, not) {
  let best = null, least = range;
  for (const z of w.zombies) { if (z === not || z.dead || z.x < S || z.y < S * 2) continue; const d = Math.hypot(z.x - x, z.y - y) - (z.k.r - 5); if (d < least && clear(x, y, z.x, z.y)) { least = d; best = z; } }
  return best;
}

// ---------- a cat ----------
// input: { x, y: where to walk (-1 to 1), aim: an angle or null to aim by itself, fire, auto: shoots by itself, dash, reload, swap, gun }
export function drive(w, c, input, dt, leash) {
  c.dashWait = Math.max(0, c.dashWait - dt); c.firing = false;
  if (!standing(c) || w.over) { c.vx = c.vy = 0; c.dash = 0; return; }
  const g = gunAt(c.gun, c.guns[c.gun] || 1); let { x: mx, y: my } = input; const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
  const top = 80 * (1 + .05 * (c.perks.speed || 0)) * (g.slow || 1) * (c.reload > 0 || !input.fire ? 1 : .88);
  if (c.dash > 0) { c.dash -= dt; c.vx = c.dx * 265; c.vy = c.dy * 265; }
  else {
    c.vx = near(c.vx, mx * top, 900 * dt); c.vy = near(c.vy, my * top, 900 * dt);
    if (input.dash && c.dashWait <= 0) { const a = l > .2 ? Math.atan2(my, mx) : c.aim; c.dx = Math.cos(a); c.dy = Math.sin(a); c.dash = .17; c.dashWait = 1.15 - .07 * (c.perks.speed || 0); c.safe = Math.max(c.safe, .24); tell(w, 'dash', c.id); }
  }
  let px = 0, py = 0; for (const z of w.zombies) if (z.kind === 'vacuum' && z.act === 1) { const d = Math.hypot(z.x - c.x, z.y - c.y); if (d < 150 && d > 18) { px += (z.x - c.x) / d * 46; py += (z.y - c.y) / d * 46; } }
  const X = c.x, Y = c.y; walk(c, (c.vx + px) * dt, (c.vy + py) * dt, 5, true);
  if (leash) { c.x = X < leash.x0 ? Math.max(X, c.x) : X > leash.x1 ? Math.min(X, c.x) : clamp(c.x, leash.x0, leash.x1); c.y = Y < leash.y0 ? Math.max(Y, c.y) : Y > leash.y1 ? Math.min(Y, c.y) : clamp(c.y, leash.y0, leash.y1); }
  if (input.gun && c.guns[input.gun] && input.gun !== c.gun) equip(w, c, input.gun);
  else if (input.swap) { const all = Object.keys(GUNS).filter(n => c.guns[n]); if (all.length > 1) equip(w, c, all[(all.indexOf(c.gun) + input.swap + all.length) % all.length]); }
  if (input.reload && !c.reload && (c.ammo[c.gun] ?? g.mag) < g.mag) startReload(w, c, g);
  const m = input.aim === null || input.aim === undefined ? aimAt(w, c.x, c.y, Math.min(g.range * .95, 210)) : null;
  if (input.aim !== null && input.aim !== undefined) c.aim = input.aim; else if (m) c.aim = Math.atan2(m.y - c.y, m.x - c.x); else if (l > .2) c.aim = Math.atan2(my, mx);
  if (Math.abs(Math.cos(c.aim)) > .12) c.face = Math.cos(c.aim) < 0 ? -1 : 1;
  c.firing = (!!input.fire || !!(input.auto && m)) && !c.carry && !c.shopping && c.dash <= 0;
}
function equip(w, c, gun) { c.gun = gun; c.reload = 0; c.cool = Math.max(c.cool, .15); tell(w, 'equip', c.id); }
const hasteOf = c => 1 + .07 * (c.perks.haste || 0);
function startReload(w, c, g) { c.reload = c.reloadAll = g.reload / hasteOf(c); tell(w, 'reload', c.id); }
export function fight(w, c, dt) {
  c.cool -= dt; if (!standing(c)) return;
  const level = c.guns[c.gun] || 1, g = gunAt(c.gun, level); c.ammo[c.gun] ??= g.mag;
  if (c.reload > 0) { c.reload -= dt; if (c.reload <= 0) { c.reload = 0; c.ammo[c.gun] = g.mag; tell(w, 'loaded', c.id); } return; }
  if (c.ammo[c.gun] <= 0) return startReload(w, c, g);
  if (!c.firing) { c.cool = Math.max(c.cool, 0); return; }
  let n = 0;
  while (c.cool <= 0 && c.ammo[c.gun] > 0 && n++ < 4) { c.cool += g.every / hasteOf(c); c.ammo[c.gun]--; const seed = Math.floor(w.rnd() * 900); fireGun(w, c.id, c.gun, level, c.x, c.y, c.aim, seed); tell(w, 'shot', c.id, c.gun, level, Math.round(c.x), Math.round(c.y), Math.round(c.aim * 100), seed); }
}
// The bullets of one shot. The seed makes the spray the same for everyone online.
export function fireGun(w, by, gun, level, x, y, aim, seed) {
  const g = gunAt(gun, level), many = g.pellets || 1; let q = seed + 1; const r = () => (q = q * 16807 % 2147483647) / 2147483647 - .5; r();
  for (let i = 0; i < many; i++) {
    const a = aim + r() * 2 * g.spread + (many > 1 ? (i / (many - 1) - .5) * g.spread : 0), v = g.speed * (many > 1 ? 1 + r() * .24 : 1), c = Math.cos(a), s = Math.sin(a);
    w.shots.push({ x: x + c * 9, y: y + s * 6, vx: c * v, vy: s * v, life: g.range / v, damage: g.damage, through: g.through || 0, push: g.push || 34, blast: g.blast || 0, burn: g.burn || 0, art: g.art || 'bullet', by, level, met: null, t: 0 });
  }
}

// ---------- hits ----------
const helper = (w, by) => w.cats.find(c => c.id === by);
export function strike(w, z, damage, angle, push, by, { quiet, always } = {}) {
  if (z.dead || w.copy) return; const c = helper(w, by); let crit = false;
  if (z.k.shield && !quiet && Math.cos(angle) * z.face < -.2 && z.stun <= 0) { damage *= .3; push = 0; if (w.rnd() < .5) tell(w, 'clink', Math.round(z.x), Math.round(z.y)); }
  if (c && !always) { damage *= 1 + .1 * (c.perks.power || 0); crit = w.rnd() < .05 + .05 * (c.perks.crit || 0); if (crit) damage *= 2; } if (w.boost.catnip > 0) damage *= 2;
  z.hp -= damage; z.hit = .09; const heavy = z.k.heavy || 1; z.kx += Math.cos(angle) * push / heavy; z.ky += Math.sin(angle) * push / heavy;
  if (!z.k.boss && push > 80) z.stun = Math.max(z.stun, .2 / heavy);
  tell(w, 'hit', Math.round(z.x), Math.round(z.y - z.k.tall / 2), Math.max(1, Math.round(damage)), crit ? 1 : 0, quiet ? 1 : 0); if (z.hp <= 0) kill(w, z, c);
}
function kill(w, z, by) {
  z.dead = true; if (by) by.kills++; tell(w, 'die', z.kind, Math.round(z.x), Math.round(z.y), z.look);
  if (z.kind === 'bomber') boom(w, z.x, z.y, 34, 60, 0, true);
  for (const c of w.cats) c.coins += Math.round(z.k.coins * [0, 1, .85, .72, .65][w.cats.length] * (1 + .08 * (c.perks.greed || 0)) * (w.boost.coins > 0 ? 2 : 1));
  if (z.k.boss) { for (const [kind, x] of [['heart', -16], ['catnip', 0], ['heart', 16]]) drop(w, kind, z.x + x, z.y); }
  else if (z.kind !== 'blob' && w.rnd() < .035 && w.loot.length < 6) { let all = 0; for (const g of Object.values(GIFTS)) all += g.often; let r = w.rnd() * all; for (const [k, g] of Object.entries(GIFTS)) if ((r -= g.often) < 0) { drop(w, k, z.x, z.y); break; } }
}
function drop(w, kind, x, y) { x = clamp(x, (INSIDE.x0 + 1) * S, (INSIDE.x1 - 1) * S); y = clamp(y, (INSIDE.y0 + 1) * S, (INSIDE.y1 - 1) * S); if ('#o'.includes(solid(x, y))) { const c = w.cats[0]; x += (c.x - x) * .3; y += (c.y - y) * .3; } w.loot.push({ id: w.next++, kind, x, y, t: 0 }); }
// friendly bangs never hurt cats; a bomber's do
function boom(w, x, y, r, damage, by, bad) {
  tell(w, 'boom', Math.round(x), Math.round(y), Math.round(r), bad ? 1 : 0); if (w.copy) return;
  for (const z of [...w.zombies]) { const d = Math.hypot(z.x - x, (z.y - y) * 1.25) - z.k.r; if (d < r && !z.dead) strike(w, z, damage * (1 - .5 * clamp(d / r)), Math.atan2(z.y - y, z.x - x), 150, by, { quiet: true }); }
  if (bad) { for (const c of w.cats) if (Math.hypot(c.x - x, c.y - y) < r) hurt(w, c, ZOMBIES.bomber.hit * fierceness(w.wave)); for (const b of [...w.builds]) if (Math.hypot(b.x - x, b.y - y) < r + 6) harm(w, b, 90); }
}
export function hurt(w, c, damage) {
  if (w.copy || c.safe > 0 || !standing(c) || w.over) return false;
  damage = Math.round(damage); c.hp -= damage; c.safe = .55; c.hurt = .25; c.rest = 0; tell(w, 'hurt', c.id, damage);
  if (c.hp <= 0) { c.hp = 0; c.down = 12; c.help = 0; c.firing = false; c.carry = null; c.shopping = false; tell(w, 'down', c.id); if (!w.cats.some(standing)) c.down = Math.min(c.down, 1.5); }
  return true;
}
function rise(w, c, free) { if (!free) w.lives--; c.down = 0; c.hp = Math.round(healthOf(c) * (free ? .5 : 1)); c.safe = 2.5; tell(w, 'rise', c.id, free ? 1 : 0); for (const z of w.zombies) { const d = Math.hypot(z.x - c.x, z.y - c.y); if (d < 70) strike(w, z, free ? 5 : 60, Math.atan2(z.y - c.y, z.x - c.x), 260, c.id, { quiet: true, always: true }); } }
function lying(w, c, dt) {
  const friends = w.cats.filter(o => o !== c && standing(o));
  if (friends.some(o => Math.hypot(o.x - c.x, o.y - c.y) < 20)) { c.help += dt / 2; if (c.help >= 1) return rise(w, c, true); } else c.help = Math.max(0, c.help - dt * .3);
  if (!friends.length) c.down = Math.min(c.down, 1.5); if (c.help > 0 && friends.length) return; c.down -= dt; if (c.down > 0) return;
  if (w.lives > 0) return rise(w, c);
  c.down = 0; c.out = true; tell(w, 'out', c.id);
}

// ---------- the way to the cats: how far every tile is ----------
const DIST = new Int32Array(WIDE * HIGH);
function chart(w) {
  const f = w.field ||= new Int32Array(WIDE * HIGH); DIST.fill(1e6); const rings = [[]];
  const goals = w.cats.filter(standing); for (const c of goals.length ? goals : w.cats) { const t = tileOf(c.x, c.y); DIST[t] = 0; rings[0].push(t); }
  for (let d = 0; d < rings.length && d < 400; d++) for (const t of rings[d] || []) {
    if (DIST[t] !== d) continue; const x = t % WIDE, y = (t - x) / WIDE;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b, k = at(X, Y); if (k === '#' || k === 'o') continue; const n = Y * WIDE + X, b2 = w.taken.get(n), D = d + 2 + (b2 && !BUILDS[b2.kind].flat ? 14 : 0); if (D < DIST[n]) { DIST[n] = D; (rings[D] ||= []).push(n); } }
    rings[d + 1] ||= [];
  }
  f.set(DIST);
}
export const charted = w => { chart(w); return w.field; };
function wayOf(w, z) {
  const x = Math.floor(z.x / S), y = Math.floor(z.y / S); let best = w.field[y * WIDE + x] ?? 1e6, X = x, Y = y; const free = (a, b) => { const k = at(a, b); return k === '.' || k === 'g'; };
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { if (!free(x + a, y + b) || a && b && !(free(x + a, y) && free(x, y + b))) continue; const d = w.field[(y + b) * WIDE + x + a]; if (d < best) { best = d; X = x + a; Y = y + b; } }
  return [X, Y];
}

// ---------- zombies ----------
export function spawn(w, kind, x, y) {
  if (x === undefined) { const cat = w.cats[Math.floor(w.rnd() * w.cats.length)], far = GATES.filter(g => Math.hypot((g.x + g.w / 2) * S - cat.x, (g.y + g.h / 2) * S - cat.y) > 110), g = far[Math.floor(w.rnd() * far.length)] || GATES[0]; x = (g.x + .5 + w.rnd() * (g.w - 1)) * S; y = g.y === 0 ? 1.4 * S : g.y > 20 ? (HIGH - .6) * S : (g.y + .6 + w.rnd() * (g.h - 1.2)) * S; if (g.x === 0) x = .5 * S; if (g.x > 40) x = (WIDE - .5) * S; }
  const k = ZOMBIES[kind], tough = k.boss ? toughness(w.wave) * (1 + .75 * (w.cats.length - 1)) : toughness(w.wave), z = { id: w.next = w.next % 8000 + 1, kind, k, x, y, hp: k.health * tough, full: k.health * tough, face: 1, kx: 0, ky: 0, act: 0, actFor: 0, wait: w.rnd() * .5, hit: 0, stun: 0, slow: 0, burn: 0, burnBy: 0, t: w.rnd() * 9, look: Math.floor(w.rnd() * 4), dead: false, big: k.boss ? 2.5 : 0 };
  w.zombies.push(z); if (k.boss) tell(w, 'boss', kind); return z;
}
function bite(w, z, c) { if (hurt(w, c, z.k.hit * fierceness(w.wave))) z.act = 2; }
function shoot(w, z, a, v, art, damage) { const e = [Math.round(z.x), Math.round(z.y), Math.round(a * 100), v, art, Math.round(damage)]; badShot(w, ...e); tell(w, 'bad', ...e); }
export function badShot(w, x, y, a, v, art, damage) { w.shots.push({ x, y, vx: Math.cos(a / 100) * v, vy: Math.sin(a / 100) * v, life: 3.2, damage, bad: true, art, t: 0 }); }
function live(w, z, dt) {
  const k = z.k; z.t += dt; z.hit = Math.max(0, z.hit - dt); z.stun = Math.max(0, z.stun - dt); z.slow = Math.max(0, z.slow - dt); z.wait -= dt; z.actFor -= dt;
  if (z.burn > 0) { z.burn -= dt; z.burnIn = (z.burnIn || 0) - dt; if (z.burnIn <= 0) { z.burnIn = .4; strike(w, z, z.burnHit || 4, 0, 0, z.burnBy, { quiet: true, always: true }); if (z.dead) return; } }
  if (w.boost.freeze > 0 && !k.boss) return;
  // the nearest cat
  let c = null, far = 1e9; for (const o of w.cats) if (standing(o)) { const d = Math.hypot(o.x - z.x, o.y - z.y); if (d < far) { far = d; c = o; } }
  let speed = k.speed * (1 + Math.min(.3, w.wave * .012)) * (z.slow > 0 ? k.boss ? .8 : .5 : 1), vx = 0, vy = 0, foe = null;
  if (k.boss) [vx, vy] = BOSS[z.kind](w, z, c, far, speed, dt);
  else if (c && z.stun <= 0) {
    const reach = k.r + 9;
    if (z.act && z.actFor <= 0) z.act = 0;
    if (k.shoots && far < k.shoots && z.wait <= 0 && clear(z.x, z.y, c.x, c.y)) { z.act = 1; z.actFor = .5; z.wait = k.every + w.rnd(); z.spit = .42; }
    if (z.spit > 0 && (z.spit -= dt) <= 0) { z.act = 2; z.actFor = .25; shoot(w, z, Math.atan2(c.y - z.y, c.x - z.x), 96, 'goo', k.hit * fierceness(w.wave)); }
    if (k.bomb && far < 20 && !z.fuse) { z.fuse = .55; z.act = 1; z.actFor = 9; }
    if (z.fuse) { z.fuse -= dt; if (z.fuse <= 0) { z.dead = true; tell(w, 'die', z.kind, Math.round(z.x), Math.round(z.y), z.look); boom(w, z.x, z.y, k.bomb, 60, 0, true); return; } speed = 0; }
    if (far < reach && !k.bomb) { if (z.wait <= 0) { z.act = 1; z.actFor = .22; z.wait = k.every; z.bite = .2; } }
    if (z.bite > 0 && (z.bite -= dt) <= 0) { z.actFor = .2; if (z.gnaw && z.gnaw.hp > 0) { z.act = 2; harm(w, z.gnaw, k.hit * (k.smash || 1) * fierceness(w.wave)); } else if (far < reach + 5) bite(w, z, c); z.gnaw = null; }
    const hold = k.shoots && far < k.shoots * .8 && clear(z.x, z.y, c.x, c.y) || far < reach - 3 || z.bite > 0 && !k.flies;
    if (!hold && speed) {
      let a;
      if (k.flies) a = Math.atan2(c.y - z.y, c.x - z.x) + Math.sin(z.t * 2.4 + z.id) * .7;
      else if (far < 30) a = Math.atan2(c.y - z.y, c.x - z.x);
      else { const [X, Y] = wayOf(w, z); a = Math.atan2((Y + .5) * S - z.y, (X + .5) * S - z.x) + Math.sin(z.t * 1.7 + z.id) * .16; const b = w.taken.get(Y * WIDE + X); if (b && !BUILDS[b.kind].flat) foe = b; }
      vx = Math.cos(a) * speed; vy = Math.sin(a) * speed;
    }
    if (!foe && !k.flies) foe = w.builds.find(b => !BUILDS[b.kind].flat && Math.hypot(b.x - z.x, b.y - z.y) < k.r + 9);
    if (foe && Math.hypot(foe.x - z.x, foe.y - z.y) < k.r + 12) { if (k.bomb) { z.fuse ||= .55; z.act = 1; z.actFor = 9; } else if (z.wait <= 0) { z.act = 1; z.actFor = .22; z.wait = k.every; z.bite = .2; z.gnaw = foe; } vx *= .1; vy *= .1; }
    if (Math.abs(c.x - z.x) > 4) z.face = c.x < z.x ? -1 : 1;
  }
  // they don't stand inside each other
  let sx = 0, sy = 0; if (!k.boss) for (const o of w.zombies) if (o !== z) { const dx = z.x - o.x, dy = z.y - o.y, r = (k.r + o.k.r) * .85; if (Math.abs(dx) < r && Math.abs(dy) < r) { const d = Math.hypot(dx, dy) || .1; if (d < r) { sx += dx / d * (r - d) * 5; sy += dy / d * (r - d) * 5; } } }
  z.kx *= 1 - Math.min(1, 9 * dt); z.ky *= 1 - Math.min(1, 9 * dt); const X = (vx + z.kx + clamp(sx, -40, 40)) * dt, Y = (vy + z.ky + clamp(sy, -40, 40)) * dt; z.go = Math.hypot(vx, vy);
  if (k.flies || k.boss) { z.x = clamp(z.x + X, 8, WIDE * S - 8); z.y = clamp(z.y + Y, 20, HIGH * S - 4); } else { if (blocked(z.x, z.y, 4)) { z.x += X; z.y += Y; } else walk(z, X, Y, 4); }
}
const BOSS = {
  // walks, then charges in a line, and calls friends
  king(w, z, c, far, speed, dt) {
    if (!c) return [0, 0]; const a = Math.atan2(c.y - z.y, c.x - z.x); smash(w, z, dt);
    if (z.act === 1 && z.actFor <= 0) { z.act = 2; z.actFor = .8; z.line = a; tell(w, 'roar', Math.round(z.x), Math.round(z.y)); } else if (z.act === 2 && z.actFor <= 0) { z.act = 0; z.big = 3.2; tell(w, 'stomp', Math.round(z.x), Math.round(z.y), 60); }
    if (!z.act) { z.face = c.x < z.x ? -1 : 1; if ((z.big -= dt) <= 0) { if (w.rnd() < .35 && w.zombies.length < 40) { z.big = 2.5; for (let i = 0; i < 4; i++) { const b = i * 1.57 + .6; const x = z.x + Math.cos(b) * 30, y = z.y + Math.sin(b) * 24; if (!blocked(x, y, 4, true)) spawn(w, 'walker', x, y); } tell(w, 'roar', Math.round(z.x), Math.round(z.y)); } else { z.act = 1; z.actFor = .75; } } }
    return z.act === 1 ? [0, 0] : z.act === 2 ? [Math.cos(z.line) * 165, Math.sin(z.line) * 165] : [Math.cos(a) * speed, Math.sin(a) * speed];
  },
  // hops, and leaves jellies where she lands
  queen(w, z, c, far, speed, dt) {
    if (!c) return [0, 0]; const a = Math.atan2(c.y - z.y, c.x - z.x); smash(w, z, dt); z.face = c.x < z.x ? -1 : 1;
    if (z.act === 1 && z.actFor <= 0) { z.act = 2; z.actFor = .7; z.line = a; z.jump = Math.min(170, far / .7); } else if (z.act === 2 && z.actFor <= 0) { z.act = 0; z.big = 1.6 + w.rnd(); stomp(w, z, 46); for (let i = 0; i < 3 && w.zombies.length < 45; i++) spawn(w, 'blob', z.x + (i - 1) * 16, z.y + 6); }
    if (!z.act && (z.big -= dt) <= 0) { z.act = 1; z.actFor = .5; }
    return z.act === 1 ? [0, 0] : z.act === 2 ? [Math.cos(z.line) * z.jump, Math.sin(z.line) * z.jump] : [Math.cos(a) * speed, Math.sin(a) * speed];
  },
  // keeps away and throws rings of bones
  bones(w, z, c, far, speed, dt) {
    if (!c) return [0, 0]; const a = Math.atan2(c.y - z.y, c.x - z.x); smash(w, z, dt); z.face = c.x < z.x ? -1 : 1;
    if (z.act === 1 && z.actFor <= 0) { z.act = 2; z.actFor = .4; const n = z.fan = ((z.fan || 0) + 1) % 2, hit = z.k.hit * .6 * fierceness(w.wave); if (n) for (let i = 0; i < 16; i++) shoot(w, z, i / 16 * 6.283 + z.t, 88, 'bone', hit); else for (let i = -3; i < 4; i++) shoot(w, z, a + i * .16, 125, 'bone', hit); } else if (z.act === 2 && z.actFor <= 0) { z.act = 0; z.big = 1.5 + w.rnd(); }
    if (!z.act && (z.big -= dt) <= 0) { z.act = 1; z.actFor = .55; }
    const go = far < 80 ? -.7 : far > 130 ? 1.3 : 0, side = Math.sin(z.t * .5) * .8; return z.act ? [0, 0] : [(Math.cos(a) * go - Math.sin(a) * side) * speed, (Math.sin(a) * go + Math.cos(a) * side) * speed];
  },
  // pulls the cats in (see drive), then rushes at them
  vacuum(w, z, c, far, speed, dt) {
    if (!c) return [0, 0]; const a = Math.atan2(c.y - z.y, c.x - z.x); smash(w, z, dt); if (z.act !== 2) z.face = c.x < z.x ? -1 : 1;
    if (z.act === 1 && z.actFor <= 0) { z.act = 2; z.actFor = 1; z.line = a; tell(w, 'roar', Math.round(z.x), Math.round(z.y)); } else if (z.act === 2 && z.actFor <= 0) { z.act = 0; z.big = 2.6; for (let i = 0; i < 10; i++) shoot(w, z, i / 10 * 6.283, 80, 'dust', z.k.hit * .4 * fierceness(w.wave)); }
    if (!z.act && (z.big -= dt) <= 0) { z.act = 1; z.actFor = 1.9; }
    return z.act === 1 ? [0, 0] : z.act === 2 ? [Math.cos(z.line) * 150, Math.sin(z.line) * 150] : [Math.cos(a) * speed, Math.sin(a) * speed];
  },
};
function smash(w, z, dt) {
  if (z.kind === 'queen' && z.act === 2) return;   // in the air
  for (const c of w.cats) if (Math.hypot(c.x - z.x, (c.y - z.y) * 1.3) < z.k.r + 5) hurt(w, c, z.k.hit * fierceness(w.wave));
  for (const b of [...w.builds]) if (!BUILDS[b.kind].flat && Math.hypot(b.x - z.x, b.y - z.y) < z.k.r + 9) harm(w, b, z.k.hit * z.k.smash * dt);
}
function stomp(w, z, r) { tell(w, 'stomp', Math.round(z.x), Math.round(z.y), r); for (const c of w.cats) if (Math.hypot(c.x - z.x, (c.y - z.y) * 1.3) < r) hurt(w, c, z.k.hit * fierceness(w.wave)); for (const b of [...w.builds]) if (Math.hypot(b.x - z.x, b.y - z.y) < r) harm(w, b, 110); }

// ---------- what was built ----------
export function spotFor(c) { const x = clamp(Math.floor((c.x + Math.cos(c.aim) * 20) / S), INSIDE.x0, INSIDE.x1 - 1), y = clamp(Math.floor((c.y + Math.sin(c.aim) * 18) / S), INSIDE.y0, INSIDE.y1 - 1); return { tx: x, ty: y }; }
export function canBuild(w, tx, ty) {
  if (at(tx, ty) !== '.' || w.taken.has(ty * WIDE + tx) || w.builds.length >= TOP_BUILDS) return false;
  return !GATES.some(g => tx >= g.x - 1 && tx <= g.x + g.w && ty >= g.y - 1 && ty <= g.y + g.h);   // the ways in stay open
}
export function addBuild(w, kind, tx, ty, by, level = 1, hp) { const b = { id: w.next = w.next % 8000 + 1, kind, tx, ty, x: (tx + .5) * S, y: (ty + .8) * S, level, hp: hp ?? buildAt(kind, level).health, by, wait: .4, aim: 0, t: 0, hit: 0 }; w.builds.push(b); w.taken.set(ty * WIDE + tx, b); w.fieldIn = 0; return b; }
function unbuild(w, b) { w.builds.splice(w.builds.indexOf(b), 1); w.taken.delete(b.ty * WIDE + b.tx); w.fieldIn = 0; }
function harm(w, b, damage) { if (b.hp <= 0) return; b.hp -= damage; b.hit = .12; if (b.hp <= 0) { tell(w, 'broke', b.kind, Math.round(b.x), Math.round(b.y)); unbuild(w, b); } }
export const nearBuild = (w, c) => { let best = null, d = 26; for (const b of w.builds) { const l = Math.hypot(b.x - c.x - Math.cos(c.aim) * 6, b.y - c.y - Math.sin(c.aim) * 6); if (l < d) { d = l; best = b; } } return best; };
export const repairPrice = b => Math.ceil(BUILDS[b.kind].price * .5 * (1 - b.hp / buildAt(b.kind, b.level).health));
// What the use button does next to something you built: mend it if it is hurt, else make it better
export function fixOf(b) { const full = buildAt(b.kind, b.level).health; if (b.hp < full * .75) return { does: 'mend', price: repairPrice(b) }; if (b.kind === 'trap' || b.level >= TOP_BUILD) return b.hp < full ? { does: 'mend', price: repairPrice(b) } : null; return { does: 'better', price: buildPrice(b.kind, b.level) }; }
const worth = b => Math.round(BUILDS[b.kind].price * (1 + (b.level - 1) * .7) * .5 * Math.max(.2, b.hp / buildAt(b.kind, b.level).health));

function work(w, b, dt) {
  b.t += dt; b.hit = Math.max(0, b.hit - dt); b.wait -= dt; const k = buildAt(b.kind, b.level), hand = 1 + .12 * (helper(w, b.by)?.perks.handy || 0);
  if (b.kind === 'trap') { if (w.zombies.some(z => !z.k.flies && Math.hypot(z.x - b.x, z.y - b.y) < z.k.r + 5)) { unbuild(w, b); boom(w, b.x, b.y, k.blast, k.damage * hand * toughness(w.wave) ** .5, b.by); } return; }
  if (b.kind === 'bed') { for (const c of w.cats) if (standing(c) && c.hp < healthOf(c) && Math.hypot(c.x - b.x, c.y - b.y) < k.range) { c.hp = Math.min(healthOf(c), c.hp + k.heal * dt); c.beds = true; } return; }
  if (!k.damage || w.phase !== 'wave') return;
  if (b.kind === 'sprinkler') { const wet = w.zombies.filter(z => Math.hypot(z.x - b.x, z.y - b.y) < k.range + z.k.r); b.on = wet.length > 0; for (const z of wet) z.slow = .3; if (b.wait <= 0 && wet.length) { b.wait = k.every; for (const z of wet) strike(w, z, k.damage * hand, 0, 0, b.by, { quiet: true, always: true }); } return; }
  if (b.kind === 'mortar') { if (b.wait > 0) return; let best = null, most = 0; for (const z of w.zombies) { const d = Math.hypot(z.x - b.x, z.y - b.y); if (d > k.range || d < k.near || z.x < S * 2 || z.y < S * 3) continue; let n = z.k.boss ? 5 : 1; for (const o of w.zombies) if (Math.hypot(o.x - z.x, o.y - z.y) < k.blast) n++; if (n > most) { most = n; best = z; } }
    if (best) { b.wait = k.every; b.aim = Math.atan2(best.y - b.y, best.x - b.x); const e = [b.x, b.y, best.x, best.y].map(Math.round); lob(w, ...e, k.blast, k.damage * hand, b.by); tell(w, 'lob', ...e, Math.round(k.blast)); } else b.wait = .3; return; }
  const z = b.wait <= .1 && aimAt(w, b.x, b.y, k.range); if (!z) return; b.aim = Math.atan2(z.y - b.y, z.x - b.x); if (b.wait > 0) return; b.wait = k.every;
  if (b.kind === 'sentry') { sentryShot(w, b.x, b.y, b.aim, k.damage * hand, b.by); tell(w, 'pew', Math.round(b.x), Math.round(b.y), Math.round(b.aim * 100)); }
  if (b.kind === 'zapper') { let from = b, last = z; const met = new Set(), line = [b.x, b.y - 18]; for (let i = 0; i < k.chain && last; i++) { met.add(last); line.push(last.x, last.y - last.k.tall / 2); strike(w, last, k.damage * hand * .85 ** i, Math.atan2(last.y - from.y, last.x - from.x), 30, b.by, { quiet: true }); from = last; last = w.zombies.find(o => !met.has(o) && !o.dead && Math.hypot(o.x - from.x, o.y - from.y) < 48); } tell(w, 'zap', ...line.map(Math.round)); }
}
export const sentryShot = (w, x, y, aim, damage, by) => w.shots.push({ x: x + Math.cos(aim) * 9, y: y + Math.sin(aim) * 7, vx: Math.cos(aim) * 400, vy: Math.sin(aim) * 400, life: .33, damage, through: 0, push: 16, art: 'bullet', by, met: null, t: 0, high: 5 });
export const lob = (w, x, y, X, Y, blast, damage = 0, by = 0) => w.shots.push({ x, y, vx: (X - x) / .9, vy: (Y - y) / .9, life: .9, all: .9, damage, blast, art: 'yarn', by, t: 0, lob: true });

// ---------- bullets ----------
function fly(w, q, dt) {
  q.life -= dt; q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; let end = q.life <= 0;
  if (q.lob) { if (end) boom(w, q.x, q.y, q.blast, q.damage, q.by); return end; }
  if (!end && solid(q.x, q.y) === '#') { end = true; tell(w, 'chip', Math.round(q.x), Math.round(q.y)); }
  if (q.bad) { if (!end) for (const c of w.cats) if (standing(c) && Math.abs(c.x - q.x) < 8 && Math.abs(c.y - q.y) < 7 && c.dash <= 0) { if (hurt(w, c, q.damage) || w.copy) end = true; } return end; }
  if (!end) for (const z of w.zombies) {
    if (z.dead || q.met?.has(z.id) || Math.abs(z.x - q.x) > z.k.r + 3 || Math.abs(z.y - q.y) > (z.k.boss ? 16 : 8)) continue;
    if (q.blast) { end = true; break; }
    if (q.burn) { z.burn = q.burn; z.burnBy = q.by; z.burnHit = q.damage * .55; }
    strike(w, z, q.damage, Math.atan2(q.vy, q.vx), q.push, q.by); if (q.through-- > 0) (q.met ||= new Set()).add(z.id); else { end = true; break; }
  }
  if (end && q.blast) boom(w, q.x, q.y, q.blast, q.damage, q.by); return end;
}

// ---------- buying: every change a player can ask for ----------
// Returns what went wrong, or nothing. Online a guest sends the same words to the host.
export function act(w, c, [what, a, b] = []) {
  const pay = n => c.coins >= n ? (c.coins -= n, true) : false, poor = 'Not enough coins';
  if (w.over || c.out && what !== 'ready') return 'Not now';
  if (what === 'gun') { if (!Object.hasOwn(GUNS, a)) return 'What is that?'; const level = c.guns[a] || 0; if (level >= TOP_GUN) return 'Already the best'; if (!pay(gunPrice(a, level))) return poor; c.guns[a] = level + 1; c.ammo[a] = gunAt(a, level + 1).mag; if (!level) equip(w, c, a); return void tell(w, 'buy', c.id); }
  if (what === 'equip') { if (!c.guns[a]) return 'Not yours yet'; return void equip(w, c, a); }
  if (what === 'perk') { if (!Object.hasOwn(PERKS, a)) return 'What is that?'; const level = c.perks[a] || 0; if (level >= TOP_PERK) return 'Already the best'; if (!pay(perkPrice(a, level))) return poor; c.perks[a] = level + 1; if (a === 'health') c.hp += 20; return void tell(w, 'buy', c.id); }
  if (what === 'life') { if (w.lives >= TOP_LIVES) return 'A cat has only nine'; if (!pay(lifePrice(w.bought))) return poor; w.lives++; w.bought++; return void tell(w, 'buy', c.id); }
  if (what === 'mend') { const n = w.builds.reduce((s, q) => s + repairPrice(q), 0); if (!n) return 'Nothing is broken'; if (!pay(n)) return poor; for (const q of w.builds) q.hp = buildAt(q.kind, q.level).health; return void tell(w, 'buy', c.id); }
  if (what === 'carry') { if (a && !Object.hasOwn(BUILDS, a)) return 'What is that?'; if (a && c.coins < BUILDS[a].price) return poor; if (a && w.builds.length >= TOP_BUILDS) return 'The park is full'; c.carry = a || null; if (a) c.shopping = false; return; }
  if (what === 'place') { if (!c.carry || c.down) return 'Nothing to put down'; const kind = c.carry; if (!Number.isInteger(a) || !Number.isInteger(b) || !canBuild(w, a, b) || Math.hypot((a + .5) * S - c.x, (b + .5) * S - c.y) > 60) return 'No room there'; if (!pay(BUILDS[kind].price)) { c.carry = null; return poor; } addBuild(w, kind, a, b, c.id); tell(w, 'built', a, b); if (c.coins < BUILDS[kind].price || w.builds.length >= TOP_BUILDS) c.carry = null; return; }
  if (what === 'fix' || what === 'sell') {
    const q = w.builds.find(o => o.id === a); if (!q || Math.hypot(q.x - c.x, q.y - c.y) > 60 || c.down) return 'Too far away';
    if (what === 'sell') { c.coins += worth(q); unbuild(w, q); return void tell(w, 'sold', Math.round(q.x), Math.round(q.y)); }
    const f = fixOf(q); if (!f) return 'Already the best'; if (!pay(f.price)) return poor; if (f.does === 'better') q.level++; q.hp = buildAt(q.kind, q.level).health; return void tell(w, 'fixed', Math.round(q.x), Math.round(q.y), f.does === 'better' ? 1 : 0);
  }
  if (what === 'shop') { c.shopping = !!a && w.phase === 'break' && !c.down; if (c.shopping) { c.carry = null; c.ready = false; } return; }
  if (what === 'ready') { if (w.phase === 'break') { c.ready = !!a; if (a) { c.shopping = false; c.carry = null; } } }
}

// ---------- things another computer moves: from the last place heard to the newest ----------
export function aimFor(o, x, y, gap) { if (o.tx === undefined || Math.hypot(x - o.x, y - o.y) > 90) { o.x = x; o.y = y; } o.fx = o.x; o.fy = o.y; o.tx = x; o.ty = y; o.at = 0; o.gap = gap; }
export function glide(o, dt) { if (o.tx === undefined) return; o.at += dt; const f = Math.min(1.2, o.at / o.gap); o.x = o.fx + (o.tx - o.fx) * f; o.y = o.fy + (o.ty - o.fy) * f; }

// ---------- waves ----------
function startWave(w) {
  w.wave++; w.phase = 'wave'; w.phaseFor = 0; w.count = 0; w.queue = waveOf(w.wave, w.cats.filter(c => !c.asleep).length || 1, w.rnd); w.total = w.queue.length; w.spawnIn = .5; for (const c of w.cats) { c.ready = c.shopping = false; c.ammo = {}; c.reload = 0; } tell(w, 'wave', w.wave);
}
function endWave(w) {
  w.phase = 'break'; w.phaseFor = 0; w.count = 0; w.shots = w.shots.filter(q => !q.bad); w.boost = { catnip: 0, coins: 0, freeze: 0 };
  for (const c of w.cats) { if (c.out || c.down) { c.out = false; c.down = 0; } c.hp = healthOf(c); c.coins += 40 + 12 * w.wave; c.reload = 0; }
  tell(w, 'clear', w.wave);
}
export function step(w, inputs, dt = STEP, leash) {
  w.time += dt; w.phaseFor += dt; if (w.over) return;
  for (const c of w.cats) {
    for (const k of ['safe', 'hurt']) c[k] = Math.max(0, c[k] - dt); if (c.down) lying(w, c, dt);
    if (c.remote) glide(c, dt); else { if (inputs[c.id]) drive(w, c, inputs[c.id], dt, leash); fight(w, c, dt); }
    c.rest += dt; if (standing(c) && c.perks.heal && c.rest > 3 && c.hp < healthOf(c)) c.hp = Math.min(healthOf(c), c.hp + c.perks.heal * 1.4 * dt);
  }
  if (w.phase === 'break') {
    const here = w.cats.filter(c => !c.asleep), ready = here.filter(c => c.ready).length;
    if (here.length && ready === here.length) startWave(w); else if (ready) { w.count += dt; if (w.count > 40) startWave(w); } else w.count = 0;
  } else {
    if (w.queue.length && w.zombies.length < MOST_AT_ONCE && (w.spawnIn -= dt) <= 0) { const n = Math.min(w.queue.length, 1 + Math.floor(w.wave / 6) + (w.cats.length > 2 ? 1 : 0)); for (let i = 0; i < n; i++) spawn(w, w.queue.shift()); w.spawnIn = Math.max(.32, 1.15 - w.wave * .045) * (.6 + w.rnd() * .8); if (!w.zombies.length) w.spawnIn = .2; }
    else if (!w.queue.length && !w.zombies.length) endWave(w);
  }
  if ((w.fieldIn -= dt) <= 0) { w.fieldIn = .25; chart(w); }
  for (const z of [...w.zombies]) if (!z.dead) live(w, z, dt); w.zombies = w.zombies.filter(z => !z.dead);
  for (const b of [...w.builds]) work(w, b, dt);
  moveShots(w, dt); w.zombies = w.zombies.filter(z => !z.dead);
  for (const k in w.boost) w.boost[k] = Math.max(0, w.boost[k] - dt);
  for (const l of w.loot) { l.t += dt; const c = w.cats.find(c => standing(c) && Math.hypot(c.x - l.x, c.y - l.y) < 15); if (c) { l.gone = true; gift(w, l, c); } else if (l.t > 18) l.gone = true; } w.loot = w.loot.filter(l => !l.gone);
  if (w.phase === 'wave' && w.lives <= 0 && w.cats.every(c => c.out || c.asleep && c.down || c.asleep)) { w.over = true; tell(w, 'over', w.wave); }
}
export function moveShots(w, dt) { const keep = []; for (const q of w.shots.splice(0)) if (!fly(w, q, dt)) keep.push(q); w.shots.push(...keep); }
function gift(w, l, c) {
  tell(w, 'gift', l.kind, Math.round(l.x), Math.round(l.y)); if (l.kind === 'heart') for (const o of w.cats) { if (standing(o)) o.hp = Math.min(healthOf(o), o.hp + healthOf(o) * .4); }
  else if (l.kind === 'nuke') { for (const z of [...w.zombies]) strike(w, z, z.k.boss ? z.full * .12 : 1e5, 0, 0, c.id, { quiet: true, always: true }); }
  else w.boost[l.kind] = l.kind === 'freeze' ? 6 : 12;
}

// ---------- keeping a game for later ----------
export const pack = w => ({ wave: w.wave, lives: w.lives, bought: w.bought, builds: w.builds.map(b => [b.kind, b.tx, b.ty, b.level, Math.ceil(b.hp), b.by]), cats: w.cats.map(c => ({ id: c.id, who: c.who, cape: c.cape, coins: c.coins, guns: { ...c.guns }, gun: c.gun, perks: { ...c.perks }, kills: c.kills })) });
export function unpack(d) {
  const n = (v, a, b) => Number.isFinite(v) ? clamp(Math.floor(v), a, b) : a, some = (o, all, top) => Object.fromEntries(Object.entries(o || {}).filter(([k, v]) => Object.hasOwn(all, k) && v > 0).map(([k, v]) => [k, n(v, 1, top)]));
  if (!d || !Array.isArray(d.cats) || !d.cats.length || !(d.wave > 0)) return null;
  const cats = d.cats.slice(0, 4).map((c, i) => newCat(i + 1, c.who === 'creed' ? 'creed' : 'neo', { coins: n(c.coins, 0, 1e7), guns: { pistol: 1, ...some(c.guns, GUNS, TOP_GUN) }, perks: some(c.perks, PERKS, TOP_PERK), kills: n(c.kills, 0, 1e7), ...(typeof c.cape === 'string' ? { cape: c.cape } : {}) }));
  d.cats.slice(0, 4).forEach((c, i) => { if (cats[i].guns[c.gun]) cats[i].gun = c.gun; cats[i].hp = healthOf(cats[i]); });
  const w = makeWorld(cats, { wave: n(d.wave, 1, 1e4), lives: n(d.lives, 0, TOP_LIVES), bought: n(d.bought, 0, 99) });
  for (const [kind, x, y, level, hp, by] of Array.isArray(d.builds) ? d.builds : []) if (Object.hasOwn(BUILDS, kind) && canBuild(w, x, y)) { const l = n(level, 1, TOP_BUILD); addBuild(w, kind, x, y, by, l, n(hp, 1, buildAt(kind, l).health)); }
  return w;
}

// A cat that plays by itself: behind the main menu, and in the tests
export function bot(w, c, skill = 1) {
  const z = aimAt(w, c.x, c.y, 200), input = { x: 0, y: 0, aim: null, fire: !!z, dash: false }; let ax = 0, ay = 0;
  for (const o of w.zombies) { const d = Math.hypot(o.x - c.x, o.y - c.y) - o.k.r; if (d < 75) { const f = (75 - d) / 75; ax += (c.x - o.x) / (d + 6) * f; ay += (c.y - o.y) / (d + 6) * f; if (d < 12 && skill > .5) input.dash = true; } }
  for (const o of w.cats) if (o !== c && Math.hypot(o.x - c.x, o.y - c.y) < 40) { ax += (c.x - o.x || c.id) / 60; ay += (c.y - o.y) / 60; }
  for (const q of w.shots) if (q.bad) { const d = Math.hypot(q.x - c.x, q.y - c.y); if (d < 36) { ax += -q.vy / 160; ay += q.vx / 160; } }
  for (const l of w.loot) { const d = Math.hypot(l.x - c.x, l.y - c.y); if (d < 120) { ax += (l.x - c.x) / d * .5; ay += (l.y - c.y) / d * .5; } }
  const mx = 24 * S - c.x, my = 19 * S - c.y, m = Math.hypot(mx, my); ax += mx / 260 + my / (m + 40) * .35; ay += my / 170 - mx / (m + 40) * .35; const l = Math.hypot(ax, ay); if (l > .12) { input.x = ax / l; input.y = ay / l; } return input;
}
// How it spends its coins
export function botShop(w, c) {
  const want = ['smg', 'shotgun', 'rifle', 'minigun']; for (let i = 0; i < 40; i++) {
    const gun = want.find(g => !c.guns[g]), did = [];
    if (gun && gunPrice(gun, 0) <= c.coins) did.push(['gun', gun]); else { const best = [...want].reverse().find(g => c.guns[g]) || 'pistol'; c.gun = best; did.push(['gun', best], ['perk', 'health'], ['perk', 'power'], ['perk', 'haste'], ['life']); }
    if (w.builds.length < 5 + w.wave && c.coins > 180) for (let k = 0; k < 30; k++) { const x = 17 + Math.floor(w.rnd() * 14), y = 12 + Math.floor(w.rnd() * 14); if (canBuild(w, x, y)) { const kind = ['sentry', 'post', 'zapper', 'sprinkler'][Math.floor(w.rnd() * 4)]; if (c.coins >= BUILDS[kind].price) { c.coins -= BUILDS[kind].price; addBuild(w, kind, x, y, c.id); } break; } }
    if (!did.some(d => !act(w, c, d))) break;
  }
}
