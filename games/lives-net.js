// What goes over the line in Nine Lives. The host's world is the real one: 14 times a second it sends where everything
// is (snapshot) and what happened. A guest moves its own cat, tells the host where it is and what it shot, and asks
// for everything else (act in lives-sim.js). The rooms server allows 1,500 letters a message and 40 messages a second.
import { ZOMBIES, BUILDS, GIFTS, GUNS, PERKS, S, WIDE } from './lives-rules.js?v=20261230031043';
import { aimFor, newCat, healthOf } from './lives-sim.js?v=20261230031043';

export const GAP = 1 / 14, KINDS = Object.keys(ZOMBIES), BUILT = Object.keys(BUILDS), GOT = Object.keys(GIFTS), GUN = Object.keys(GUNS), PERK = Object.keys(PERKS), MOST = 1380;
// Numbers as letters: 91 signs that JSON writes as one letter each
const SIGNS = Array.from({ length: 92 }, (_, i) => String.fromCharCode(35 + i)).filter(c => c !== '\\'), BACK = new Map(SIGNS.map((c, i) => [c, i]));
const one = n => SIGNS[Math.max(0, Math.min(90, Math.round(n)))], two = n => { n = Math.max(0, Math.min(8280, Math.round(n))); return SIGNS[Math.floor(n / 91)] + SIGNS[n % 91]; };
const from = (s, i) => BACK.get(s[i]) || 0, from2 = (s, i) => from(s, i) * 91 + from(s, i + 1);

export function snapshot(w) {
  let z = '', b = '';
  for (const o of w.zombies) z += two(o.id) + one(KINDS.indexOf(o.kind) * 4 + o.look) + two(o.x) + two(o.y) + one(Math.ceil(Math.max(0, o.hp) / o.full * 14) * 6 + o.act * 2 + (o.face > 0 ? 1 : 0)) + one((o.hit > 0 ? 1 : 0) + (o.slow > 0 ? 2 : 0) + (o.burn > 0 ? 4 : 0));
  for (const o of w.builds) b += one(o.hp / 90 > 1 ? 60 + Math.min(30, o.hp / 90) : o.hp / 1.5) + one((Math.atan2(Math.sin(o.aim), Math.cos(o.aim)) + Math.PI) * 14) + one((o.hit > 0 ? 1 : 0) + (o.on ? 2 : 0));
  return { k: 's', z, b, l: w.loot.map(o => [o.id, GOT.indexOf(o.kind), Math.round(o.x), Math.round(o.y)]),
    c: w.cats.map(c => [c.id, Math.round(c.x), Math.round(c.y), Math.round(c.aim * 100) % 628, Math.ceil(c.hp), Math.round(c.down * 10), c.coins, GUN.indexOf(c.gun), (c.out ? 1 : 0) | (c.ready ? 2 : 0) | (c.asleep ? 4 : 0) | (c.dash > 0 ? 8 : 0) | (c.safe > 0 ? 16 : 0) | (c.reload > 0 ? 32 : 0), Math.round(c.help * 100), c.carry ? BUILT.indexOf(c.carry) : -1, c.kills]),
    m: [w.phase === 'wave' ? 1 : 0, w.wave, w.lives, w.queue.length, Math.round(w.count), ...['catnip', 'coins', 'freeze'].map(k => Math.round(w.boost[k] * 10)), w.bought] };
}
// What changes seldom, sent when it does: who is who and owns what, and what stands where
export const sheet = w => ({ k: 'c', c: w.cats.map(c => [c.id, c.who === 'creed' ? 1 : 0, c.cape, c.name, GUN.map(g => c.guns[g] || 0).join(''), PERK.map(g => c.perks[g] || 0).join('')]) });
export const plan = w => ({ k: 'b', b: w.builds.map(b => [b.id, BUILT.indexOf(b.kind), b.tx, b.ty, b.level]) });
// Events into as many messages as are allowed; small things are dropped first
export function letters(w, events) {
  const first = snapshot(w), out = [first]; let size = JSON.stringify(first).length + 8, now = first; now.e = []; if (size > MOST) { now = { k: 'e', e: [] }; out.push(now); size = 24; }
  const small = e => e[0] === 'hit' && e[5] || e[0] === 'chip' || e[0] === 'pew'; if (events.length > 40) events = events.filter(e => !small(e)); if (events.length > 60) events = events.filter(e => e[0] !== 'hit' && e[0] !== 'clink');
  for (const e of events) { const n = JSON.stringify(e).length + 1; if (size + n > MOST) { if (out.length > 1) break; now = { k: 'e', e: [] }; out.push(now); size = 24; } now.e.push(e); size += n; } return out;
}

// ---------- the guest's side ----------
export function readSheet(w, m, mine) {
  const old = new Map(w.cats.map(c => [c.id, c])); let fresh = null;
  w.cats = m.c.map(([id, who, cape, name, guns, perks]) => {
    const c = old.get(id) || newCat(id, who ? 'creed' : 'neo'); c.who = who ? 'creed' : 'neo'; c.cape = cape; c.name = name; const had = c.guns; c.guns = {}; [...guns].forEach((l, i) => { if (+l) c.guns[GUN[i]] = +l; }); c.perks = {}; [...perks].forEach((l, i) => { if (+l) c.perks[PERK[i]] = +l; });
    if (id === mine && old.has(id)) for (const g of Object.keys(c.guns)) if (!had[g]) fresh = g; if (fresh && id === mine) { c.gun = fresh; c.reload = 0; } return c;
  });
}
export function readPlan(w, m) {
  const old = new Map(w.builds.map(b => [b.id, b])); w.taken.clear();
  w.builds = m.b.map(([id, kind, tx, ty, level]) => { const b = old.get(id) || { id, tx, ty, x: (tx + .5) * S, y: (ty + .8) * S, hp: 1, aim: 0, t: 0, hit: 0 }; b.kind = BUILT[kind]; b.level = level; w.taken.set(ty * WIDE + tx, b); return b; });
}
export function readSnapshot(w, m, mine) {
  const had = new Map(w.zombies.map(z => [z.id, z])), next = [];
  for (let i = 0; i + 9 <= m.z.length; i += 9) {
    const id = from2(m.z, i), n = from(m.z, i + 2), x = from2(m.z, i + 3), y = from2(m.z, i + 5), s = from(m.z, i + 7), f = from(m.z, i + 8), kind = KINDS[n >> 2]; if (!kind) continue; let z = had.get(id);
    if (!z || z.kind !== kind) z = { id, kind, k: ZOMBIES[kind], look: n & 3, x, y, full: 14, hit: 0, t: id, stun: 0, slow: 0, burn: 0 };
    aimFor(z, x, y, GAP); z.hp = Math.floor(s / 6); z.act = s % 6 >> 1; z.face = s & 1 ? 1 : -1; if (f & 1) z.hit = .09; z.slow = f & 2 ? .3 : 0; z.burn = f & 4 ? .3 : 0; next.push(z);
  }
  w.zombies = next;
  w.builds.forEach((b, i) => { const h = from(m.b, i * 3); b.hp = h > 60 ? (h - 60) * 90 : h * 1.5; b.aim = from(m.b, i * 3 + 1) / 14 - Math.PI; const f = from(m.b, i * 3 + 2); if (f & 1) b.hit = .12; b.on = !!(f & 2); });
  const loot = new Map(w.loot.map(l => [l.id, l])); w.loot = m.l.map(([id, kind, x, y]) => loot.get(id) || { id, kind: GOT[kind], x, y, t: 0 });
  for (const [id, x, y, aim, hp, down, coins, gun, f, help, carry, kills] of m.c) {
    const c = w.cats.find(q => q.id === id); if (!c) continue; const own = id === mine;
    if (!own) { aimFor(c, x, y, GAP); c.aim = aim / 100; c.face = Math.abs(Math.cos(c.aim)) > .12 ? Math.cos(c.aim) < 0 ? -1 : 1 : c.face; c.gun = GUN[gun]; c.dash = f & 8 ? .1 : 0; c.reload = f & 32 ? .5 : 0; if (f & 16) c.safe = .15; }
    else if (c.tx === undefined) { c.x = c.tx = x; c.y = c.ty = y; }
    Object.assign(c, { hp, down: down / 10, coins, out: !!(f & 1), ready: !!(f & 2), asleep: !!(f & 4), help: help / 100, carry: BUILT[carry] || null, kills });
  }
  const [phase, wave, lives, left, count, catnip, double, freeze, bought] = m.m; Object.assign(w, { phase: phase ? 'wave' : 'break', wave, lives, count, bought }); w.queue.length = left; w.boost = { catnip: catnip / 10, coins: double / 10, freeze: freeze / 10 };
}
// ---------- the host's side: what a guest says about its own cat ----------
const fine = (v, a, b) => Number.isFinite(v) && v >= a && v <= b;
export function readGuest(w, c, d, shot) {
  if (!Array.isArray(d)) return; const [x, y, aim, gun, f, shots] = d; if (!fine(x, 16, WIDE * S - 16) || !fine(y, 40, 540) || !fine(aim, -700, 700)) return;
  aimFor(c, x, y, .05); c.aim = aim / 100; c.face = Math.abs(Math.cos(c.aim)) > .12 ? Math.cos(c.aim) < 0 ? -1 : 1 : c.face; if (c.guns[GUN[gun]]) c.gun = GUN[gun]; if (f & 1) { if (!(c.dash > 0)) c.safe = Math.max(c.safe, .24); c.dash = .1; } else c.dash = 0; c.reload = f & 2 ? .5 : 0;
  if (Array.isArray(shots) && !c.down && !c.out) for (const s of shots.slice(0, 6)) if (Array.isArray(s) && fine(s[0], -700, 700) && fine(s[1], 0, 900)) shot(c, s[0], s[1]);
}
export const guestSays = (c, shots) => ({ k: 'p', d: [Math.round(c.x), Math.round(c.y), Math.round(Math.atan2(Math.sin(c.aim), Math.cos(c.aim)) * 100), GUN.indexOf(c.gun), (c.dash > 0 ? 1 : 0) | (c.reload > 0 ? 2 : 0), shots] });
export { healthOf };
