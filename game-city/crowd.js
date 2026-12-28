// Everybody on foot, you included: how they move, what they are thinking. What they want is only a point that moves about; their body (puppet.js) is limp and gets dragged after it.
import { J, NJ, REST, toWorld } from '/game-city/body.js?v=20261228215037';
import { Puppet, STAND, G0, bump } from '/game-city/puppet.js?v=20261228215037';
import { LINES } from '/game-city/talk.js?v=20261228215037';
import { outfit } from '/game-city/cast.js?v=20261228215037';
import { height } from '/game-city/data.js?v=20261228215037';
import { at } from '/game-city/traffic.js?v=20261228215037';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, turn = (a, b) => { const d = b - a; return Math.atan2(Math.sin(d), Math.cos(d)); }, R = Math.random, LAND = k => k > .26 && k < .5;
const FOLK = ['tee', 'hoodie', 'shorts', 'suit', 'woman', 'dress', 'jacket', 'runner'];
export const BLOWS = { jab: [.34, 9, 3], cross: [.42, 14, 4.5], hookL: [.46, 17, 5], hookR: [.46, 17, 5], upper: [.52, 26, 7], kick: [.62, 22, 7.5], bat: [.55, 42, 9] }, CHAIN = ['jab', 'cross', 'hookL', 'hookR', 'upper'];

export class Person {
  constructor(G, name, x, z, a, o = {}) {
    this.G = G; this.seed = o.seed ?? (R() * 65536 | 0); const names = G.cast.names; this.type = Math.max(0, names.indexOf(name)); this.name = name; this.sex = G.cast.sex[this.type]; this.scale = name === 'hero' ? 1.02 : .95 + (this.seed % 17) / 170; this.look = outfit(name, this.seed);
    Object.assign(this, { x, z, a, y: 0, v: 0, dir: a, vy: 0, air: 0, phase: R(), t: R() * 50, mode: 'free', goal: null, hp: 100, nerve: (this.seed * 7919 % 1000) / 1000, kind: this.seed % 5, blend: 0, hit: null, gun: null, aim: 0, pitch: 0, kick: 0, flinch: 0, mood: 0, hurtT: 0, talk: 0, p: null, dead: false }, o); this.y = o.y ?? G.space.ground(x, z, 1e9); this.J = new Float32Array(NJ * 3); this.body = new Puppet(this.sex, this.scale); this.body.owner = this; this.gv = [0, 0]; this.rk = 1; this.put(this.a);
  }
  get _rag() { return this.body; }
  get rag() { return this.mode === 'rag' ? this.body : null; }
  get down() { return this.mode === 'rag' || this.mode === 'rise'; }
  ease() { } pose() { }
  // On the spot, on their feet.
  put(a) { toWorld(REST, this.x, this.y, this.z, a, this.scale, this.J); this.body.start(this.J, 0, 0, 0, a); this.px = this.x; this.pz = this.z; }
  // ---------- the guide, 120 times a second ----------
  will(dt, V) {
    const b = this.body, p = b.p, s = this.scale, F = b.F; b.loose(); b.mu = .65; if (this.mode === 'rag') { b.limp = Math.min(1, b.limp + dt * 9); for (let i = 0; i < 3; i++) b.up[i] = p[3 + i] - p[i]; return; } b.limp = 0; b.mu = .12;
    const seat = this.mode === 'seat', low = this.mode === 'cower' ? .72 : 1, e = this.rk, gx = this.x - p[0], gz = this.z - p[2], [vx, vz] = this.gv, sp = Math.hypot(V[0], V[2]);
    F[0] = clamp((vx - V[0]) * 11 + gx * 34, -30, 30); F[2] = clamp((vz - V[2]) * 11 + gz * 34, -30, 30); F[1] = clamp(G0 + (this.y + (seat ? .69 : STAND * low * (.45 + .55 * e)) * s - p[1]) * 170 - V[1] * 17, 0, 260);
    const c = Math.cos(this.a), n = Math.sin(this.a), tip = seat ? 0 : (b.lean || 0) * .13 * Math.min(1, sp * .6), f = this.mode === 'cower' ? .5 : seat ? -.08 : Math.min(.22, sp * .03); b.aim(this.a, c * f - n * tip, 1, n * f + c * tip, dt * (e < 1 ? 4 : 10)); b.trunk(6 + 5 * e, 4.5); this.phase = (this.phase + dt * (.6 + sp * .42)) % 1;
    if (seat) { b.guide('swing', this.t * .2, .8, 0, 6); return; } if (sp > .5) b.guide('go', this.phase, clamp((sp - 1.5) / 4, 0, 1), 4.5, 0); if (e > .25) b.walk(dt, V, this.y, 0, 0, 12 + 14 * e);
    const o = J.head * 3, at = (i, f, l, u, k) => b.grab(i, p[o] + c * f - n * l, p[o + 1] + u, p[o + 2] + n * f + c * l, k);
    if (this.mode === 'cower') { at(0, .1, -.18, .1, 14); at(1, .1, .18, .1, 14); } else if (this.mode === 'yield') { at(0, .1, -.5, .35, 13); at(1, .1, .5, .35, 13); } else if (this.mode === 'film') at(1, .5, .1, -.05, 13); else if (this.talk > 0) { const q = Math.sin(this.t * 9 + this.seed); at(this.seed & 1, .4, (this.seed & 1 ? .3 : -.3) + q * .15, -.35 + q * .2, 7); }
    if (this.hit) b.blow(this.hit.move, this.hit.k, this.a, this.pitch); else if (this.aim > .02 && this.gun) b.point(this.gun.hold, this.pitch, this.a, this.aim * .4);
  }
  // Drag the body after what they want.
  flesh(dt, cars) {
    const b = this.body, G = this.G, h = G.hero, p = b.p; this.t += dt; if (this.talk > 0) this.talk -= dt; if (dt > 0) { const vx = (this.x - this.px) / dt, vz = (this.z - this.pz) / dt, l = Math.hypot(vx, vz), k = l > 9 ? 0 : 1; this.gv[0] = vx * k; this.gv[1] = vz * k; } this.px = this.x; this.pz = this.z;
    const off = Math.hypot(p[0] - this.x, p[2] - this.z); if (off > 1.6 || Math.abs(p[1] - this.y - STAND) > 2.4) this.put(this.a); b.flat = this.y; if (this.rk < 1) this.rk = Math.min(1, this.rk + dt / 1.1);
    // Behind your back nobody flops: the body is only carried along until you look again.
    const far = this.far ?? 0; if (far > 999 && this.rk >= 1 && h && Math.hypot(h.x - this.x, h.z - this.z) > 9 && Math.abs(p[1] - this.y - STAND) < .4) { const q = b.q, mx = this.gv[0] * dt, mz = this.gv[1] * dt; for (let i = 0; i < NJ * 3; i += 3) { p[i] += mx; q[i] += mx; p[i + 2] += mz; q[i + 2] += mz; } for (const f of b.feet) if (f) { f.x += mx; f.z += mz; f.x0 += mx; f.z0 += mz; } this.J.set(p); return; }
    b.step(dt, G.space, [], far > 28); if (h && h !== this && !G.play.inside && Math.hypot(h.x - this.x, h.z - this.z) < 1.7 && !h.down) { bump(b, h.body); const near = h.speed > 4.4, d = Math.hypot(p[0] - this.x, p[2] - this.z); if (d > (near ? .28 : .5) && this.rk >= 1 && this.mode !== 'seat') { const V = b.vel([0, 0, 0]); this.by = h; this.fall(V[0], .5, V[2], d > .5 || near ? 'fall' : 'stumble'); if (this.gang) G.gang.rage(this.gang); else G.talk?.say(this, LINES.bump, 1); } }
    this.J.set(p); if (this.gun || this.club) b.dangle(dt, this.kick > .3 || this.aim > .8 ? [Math.cos(this.a), this.pitch || 0, Math.sin(this.a)] : null);
  }
  // ---------- knocked over, and up again ----------
  fall(vx, vy, vz, kind = 'fall', power = 1) { this.leave(); const b = this.body; if (this.mode === 'rag') return b; const V = b.vel([0, 0, 0]); b.shove(vx - V[0], vy - V[1], vz - V[2]); b.still = b.down = 0; b.flat = undefined; b.wall = undefined; this.mode = 'rag'; this.trip = kind === 'stumble' ? .55 : 0; b.limp = .6; this.hit = null; this.aim = 0; this.air = 0; this.v = 0; return b; }
  // Out of the calm pavement crowd: from now on this one decides alone.
  leave() { if (this.p) { const P = this.G.life.people; if (P.all.includes(this.p)) P.drop(this.p); this.p = null; } if (this.spot) { this.G.crowd.spots.delete(this.spot); this.spot = null; } if (this.mode === 'loop' || this.mode === 'idle' || this.mode === 'seat') { this.mode = 'free'; } }
  damage(n, by) { if (this.dead) return; this.hp -= n; this.hurtT = 0; this.by = by; if (this.hp <= 0) { if (this.gang && this.G.talk) this.G.talk.say(this, LINES.beaten); this.hp = 0; this.dead = true; this.gun && this.G.crowd.dropped(this); if (this.mode !== 'rag') this.fall(Math.cos(this.dir) * this.v, 0, Math.sin(this.dir) * this.v); if (this !== this.G.hero && by === this.G.hero) this.G.law.crime(this.cop ? 70 : this.foul ? 0 : 32, this.x, this.z); } }
  physics(dt, cars) {
    const g = this.body, G = this.G; if (this.mode === 'rise') { this.v = 0; this.flesh(dt, cars); if (this.rk >= 1) { this.mode = 'free'; G.crowd.up(this); } return; }
    if (this.asleep) { let near = false; for (const k of cars) if (Math.abs(k.x - g.p[0]) < 6 && Math.abs(k.z - g.p[2]) < 6 && Math.abs(k.v) > .5) near = true; if (!near) return; this.asleep = false; g.still = 0; }
    g.hitCar = 0; g.impact = 0; g.step(dt, G.space, cars, this.dead); this.x = g.p[0]; this.z = g.p[2]; this.y = g.gy ?? this.y;
    if (g.hitCar > 3 && g.car !== this.lastCar) { this.lastCar = g.car; this.damage((g.hitCar - 3) * 5, this.G.crowd.owner(g.car)); G.noise.thud(this.x, this.z, g.hitCar); G.garage.hurt(g.car.dents !== undefined ? g.car : null, Math.min(8, g.hitCar * .5), this.x, this.z, -(g.car.vx || 0), -(g.car.vz || 0)); } else if (g.impact > 5.5) this.damage((g.impact - 5.5) * 5, this.by);
    this.J.set(g.p); if (this.gun || this.club) g.dangle(dt, null); const up = () => { this.lastCar = null; this.a = this.dir = Math.atan2(g.p[11] - g.p[8], g.p[9] - g.p[6]); this.y = G.space.ground(this.x, this.z, this.y + .5); this.px = this.x; this.pz = this.z; g.feet = [null, null]; this.rk = this.trip ? .5 : 0; this.mode = 'rise'; };
    if (this.trip > 0 && !this.dead && (this.trip -= dt) <= 0) { if (g.p[1] - this.y > .3 && Math.hypot(...g.V) < 4) { this.trip = 1; up(); this.trip = 0; } return; }
    if (g.still > (this.dead ? .8 : .5 + this.nerve)) { if (this.dead) this.asleep = true; else up(); }
  }
  // ---------- on their own feet ----------
  move(dt, vx, vz, r = .28) {
    const S = this.G.space, x0 = this.x, z0 = this.z, d = Math.hypot(vx, vz) * dt, n = Math.max(1, Math.ceil(d / .22)); let hit = false; for (let i = 0; i < n; i++) { hit = S.clear(this.x + vx * dt / n, this.z + vz * dt / n, r, this.y + .02) || hit; const g = S.ground(S.px, S.pz, this.y, .62); if (g > this.y + .62 || g < this.y - 3.2 && !this.air && this !== this.G.hero) { hit = true; break; } this.x = S.px; this.z = S.pz; }
    const g = S.ground(this.x, this.z, this.y, .62); if (this.air || g < this.y - .45) { this.air += dt; this.vy -= 9.81 * 1.35 * dt; this.y += this.vy * dt; if (this.y <= g) { const hard = -this.vy; this.y = g; this.air = this.vy = 0; if (hard > 8.5) { this.damage((hard - 8) * 9); this.fall(vx, 0, vz); } else if (this === this.G.hero) this.G.noise.step(this.x, this.z, 1); } } else { this.y += (g - this.y) * Math.min(1, dt * 16); this.vy = 0; }
    this.moved = Math.hypot(this.x - x0, this.z - z0); return hit;
  }
  face(a, dt, k = 9) { this.a += turn(this.a, a) * Math.min(1, dt * k); }
  hitWith(move) { const [T] = BLOWS[move]; this.hit = { move, k: 0, T, done: false }; }
}

export class Crowd {
  constructor(G) { this.G = G; this.all = []; this.map = new Map(); this.spots = new Set(); this.drops = []; this.t = 0; G.life.people.solid = true; this.want = 0; }
  add(name, x, z, a, o) { const p = new Person(this.G, name, x, z, a, o); this.all.push(p); return p; }
  remove(q) { q.gone = true; if (q.p) { this.map.delete(q.p); if (this.G.life.people.all.includes(q.p)) this.G.life.people.drop(q.p); } if (q.spot) this.spots.delete(q.spot); const i = this.all.indexOf(q); if (i >= 0) this.all.splice(i, 1); }
  clear() { for (const q of [...this.all]) if (q !== this.G.hero) this.remove(q); this.drops.length = 0; }
  owner(k) { const G = this.G; return k && (k === G.mine || k.blame === G.hero) ? G.hero : null; }
  // ---------- who is about ----------
  fill(first) {
    const G = this.G, P = G.life.people, e = G.eye; for (const p of P.all) if (!this.map.has(p)) { const n = FOLK[p.seed % FOLK.length], q = new Person(G, n, p.x, p.z, p.a, { p, mode: 'loop', seed: p.seed }); this.map.set(p, q); this.all.push(q); }
    for (const [p, q] of this.map) if (q.p !== p || !P.all.includes(p)) { this.map.delete(p); if (q.p === p) this.remove(q); }
    for (const q of [...this.all]) { if (q === G.hero || q.cop && !q.dead) continue; const d = Math.hypot(q.x - e.x, q.z - e.z); if (d > (q.gang || q.host ? 230 : 125) || q.dead && q.asleep && (q.gonna = (q.gonna || 0) + .4) > 50 && d > 25 && !G.sees(q.x, q.z)) this.remove(q); }
    // people who are not going anywhere: on benches, at bus stops, by a kiosk, in twos and threes for a chat
    let idle = 0; for (const q of this.all) if (q.spot) idle++; if (idle > 34 * this.want) return; const near = first ? 6 : 30;
    for (const s of G.world.squares.values()) { const m = s.data; if (!m?.props) continue; const x0 = -3072 + s.i * 256, z0 = -3072 + s.j * 256; if (Math.abs(x0 + 128 - e.x) > 200 || Math.abs(z0 + 128 - e.z) > 200) continue; for (let i = 0; i < m.props.pos.length / 2; i++) { const kind = G.world.meta.kinds[m.props.k[i * 3]]; if (!SIT[kind]) continue; const x = x0 + m.props.pos[i * 2] / 128, z = z0 + m.props.pos[i * 2 + 1] / 128, d = Math.hypot(x - e.x, z - e.z); if (d > 95 || d < near) continue; const key = s.i + '_' + s.j + '_p' + i, h = Math.imul((s.i * 31 + s.j) * 997 + i, 2654435761) >>> 0; if ((h % 100) / 100 > SIT[kind] * this.want || this.spots.has(key) || G.world.gone.has(key) || this.used?.has(key) || !first && G.sees(x, z)) continue; const a = m.props.k[i * 3 + 1] / 256 * Math.PI * 2, c = Math.cos(a), n = Math.sin(a), at = (f, l, b, o) => { const X = x + c * f - n * l, Z = z + n * f + c * l; if (G.space.clear(X, Z, .24, G.space.ground(X, Z)) && kind !== 'bench' && kind !== 'kiosk') return; this.add(FOLK[(h >>> 4) % 8], X, Z, a + b, { spot: key, seed: h >> 8 & 65535, ...o }); this.spots.add(key); if (++idle > 34) return; }; if (kind === 'bench') at(.14, (h & 1 ? .4 : -.4), 0, { mode: 'seat' }); else if (kind === 'kiosk') at(1.75, (h & 1 ? .5 : -.5), Math.PI, { mode: 'idle', kind: 4 }); else at(1.1 + (h & 3) * .2, ((h >>> 3 & 3) - 1.5) * .5, h % 6, { mode: 'idle', kind: (h >>> 6) % 5 }); } }
    const Pq = [0, 0]; for (let n = first ? 60 : 3; n-- && idle < 26 * this.want;) { const ang = R() * 6.283, d = near + 6 + R() * (85 - near), g = P.grid.get((e.x + Math.cos(ang) * d + 3072 >> 6) * 128 + (e.z + Math.sin(ang) * d + 3072 >> 6)); if (!g) continue; const k = (R() * g.length / 2 | 0) * 2, l = P.loops[g[k]], s = (g[k + 1] + R() * 24) % l.L; at(l, s, Pq); const [x, z] = Pq, D = Math.hypot(x - e.x, z - e.z); if (D < near || D > 100 || !first && G.sees(x, z)) continue; at(l, (s + .5) % l.L, Pq); const nx = -(Pq[1] - z) * 2, nz = (Pq[0] - x) * 2, side = R() < .5 ? 1 : -1, cx = x + nx * side * 1.75, cz = z + nz * side * 1.75, y = G.space.ground(cx, cz), rd = G.roads.nearest(cx, cz, 4); if (rd && rd.d < .9 || G.space.clear(cx, cz, .95, y) || this.all.some(q => Math.hypot(q.x - cx, q.z - cz) < 2)) continue; const m = 2 + (R() < .35), key = 'g' + x.toFixed(1) + z.toFixed(1), a0 = Math.atan2(nz, nx) + (R() < .5 ? 0 : 1.57); this.spots.add(key); for (let i = 0; i < m; i++) { const a = a0 + i / m * 6.283, r = m === 2 ? .52 : .62; this.add(FOLK[R() * 8 | 0], cx + Math.cos(a) * r, cz + Math.sin(a) * r, a + Math.PI, { mode: 'idle', kind: [3, 0, 3, 4][R() * 4 | 0], spot: key }); idle++; } }
  }
  // ---------- frights ----------
  alarm(x, z, r, what, not) { const G = this.G; for (const q of this.all) { if (q === not || q === G.hero || q.cop || q.gang || q.host || q.dead || q.down) continue; const d = Math.hypot(q.x - x, q.z - z); if (d > r) continue; if (what === 'crash') { if (q.nerve > .55 && d > 4 && d < 26 && q.mode !== 'flee') { q.leave(); q.ease(); q.mode = 'film'; q.from = [x, z]; q.mood = 6 + R() * 7; } continue; } this.scare(q, x, z, what === 'fist' ? 5 + R() * 5 : 10 + R() * 12); } if (what === 'shot' || what === 'blast') for (const c of G.life.traffic.cars) if (Math.hypot(c.x - x, c.z - z) < r) { c.eager = 1.7; c.panic = 9; } }
  scare(q, x, z, t) { if (q.gang || q.host) return; if (q.mode === 'fight' && q.foe === this.G.hero && q.nerve > .93) return; q.leave(); if (q.mode === 'cower' || q.mode === 'yield') { q.mood = Math.max(q.mood, t); return; } q.from = [x, z]; q.mood = t; if (q.nerve < .14 && Math.hypot(q.x - x, q.z - z) < 14) { q.ease(.3); q.mode = 'cower'; q.v = 0; } else { q.mode = 'flee'; q.pace = 3.9 + q.nerve * 1.7; q.goal = null; if (q.nerve > .3 && R() < .16) this.G.noise.shout(q.x, q.z, q.sex); } }
  // Somebody who was hit gets back on their feet: run, or square up?
  up(q) { if (q === this.G.hero || q.cop) return; if (q.gang) return this.G.gang.up(q); if (q.host) { q.mode = 'host'; return; } if (q.by === this.G.hero || q.by) { const b = q.by; if (q.nerve > .72 && b === this.G.hero && !this.G.hero.gun && !this.G.play.inside && q.hp > 30) { q.mode = 'fight'; q.foe = b; q.mood = 18; q.cool = .5; } else this.scare(q, b.x, b.z, 14); } else { q.mode = 'free'; q.mood = 0; } }
  // The driver of a car that was just knocked out of the traffic gets out to look, to argue or to run.
  crashed(c, hard, d) { const G = this.G; if (d === G.me) { c.blame = null; G.law.crime(4 + hard * .8, c.x, c.z); } this.alarm(c.x, c.z, 24, 'crash'); c.out = 1.6 + R() * 2; c.angry = d === G.me; }
  getOut(c, side = 1, o = {}) { const G = this.G, a = c.a + Math.PI / 2, x = c.x + Math.cos(a) * side * 1.45, z = c.z + Math.sin(a) * side * 1.45, y = G.space.ground(x, z, c.y + 1); if (G.space.clear(x, z, .3, y)) { if (Math.hypot(G.space.px - x, G.space.pz - z) > .8) return null; } return this.add(FOLK[R() * 8 | 0], G.space.px, G.space.pz, a + (side < 0 ? Math.PI : 0), { y, ...o }); }
  shock(x, y, z, r) { for (const q of this.all) { const dx = q.x - x, dz = q.z - z, d = Math.hypot(dx, dz) || 1; if (d > r || q === this.G.hero && this.G.play.inside) continue; const k = 1 - d / r, v = 4 + 11 * k; if (q.mode === 'rag') { q.asleep = false; q._rag.hit(J.chest, dx / d * v, v * .6, dz / d * v, .9); } else q.fall(dx / d * v, v * .55, dz / d * v); q.damage(130 * k * k, this.G.hero); } }
  dropped(q) { const g = q.gun; q.gun = null; this.drops.push({ x: q.x, z: q.z, y: q.y, kind: g.id, t: 0, n: g.mag * 2 }); if (this.drops.length > 12) this.drops.shift(); }

  // ---------- a blow, from anybody to anybody ----------
  land(q) {
    const m = q.hit.move, [, dmg, push] = BLOWS[m], reach = m === 'bat' ? 1.75 : m === 'kick' ? 1.5 : 1.3; let best = null, bd = reach; for (const o of this.all) { if (o === q || o.dead || q.cop && o.cop || o === this.G.hero && this.G.play.inside || Math.abs(o.y - q.y) > 1) continue; const d = Math.hypot(o.x - q.x, o.z - q.z); if (d < bd && Math.abs(turn(q.a, Math.atan2(o.z - q.z, o.x - q.x))) < .95) { bd = d; best = o; } }
    const G = this.G, c = Math.cos(q.a), s = Math.sin(q.a); if (!best) { if (q === G.hero) { for (const k of G.garage.near(q.x, q.z, 4)) { const dx = q.x + c * .8 - k.x, dz = q.z + s * .8 - k.z, kc = Math.cos(k.a), ks = Math.sin(k.a); if (Math.abs(dx * kc + dz * ks) < k.h + .25 && Math.abs(-dx * ks + dz * kc) < (k.wide || .92) + .25) { const car = k.health !== undefined ? k : k.seg !== undefined ? null : G.garage.fromKerb(k); if (car) G.garage.hurt(car, m === 'bat' ? 7 : 2.6, q.x + c * .9, q.z + s * .9, c, s); G.noise.crash(q.x, q.z, m === 'bat' ? 5 : 2); G.law.crime(2, q.x, q.z); break; } } } return; }
    G.noise.punch(best.x, best.z, dmg); if (q === G.hero) { G.play.shake(.12 + dmg / 200); G.law.crime(best.cop ? 26 : best.foul ? 0 : 8, best.x, best.z); this.alarm(best.x, best.z, 11, 'fist', best); G.fx.puff(best.J[J.chest * 3] - c * .15, best.J[J.chest * 3 + 1] + .1, best.J[J.chest * 3 + 2] - s * .15); }
    if (best === G.hero) { best.damage(dmg * .42, q); best.flinch = .28; G.play.shake(.25); if (m === 'upper' || m === 'bat') this.knock(best, c, s, push * .7, J.head); return; }
    best.by = q; best.damage(dmg, q); if (!best.dead) this.anger(best, q); const joint = m === 'kick' ? J.pelvis : m === 'upper' || R() < .5 ? J.head : J.chest; this.knock(best, c, s, push, joint, best.dead || dmg > 24 || best.hp < 25);
  }
  anger(q, by) { if (q.cop || q.host) return; if (q.gang) { if (by === this.G.hero) this.G.gang.rage(q.gang); return; } if (by === this.G.hero && this.G.talk) this.G.talk.say(q, LINES.hurt); q.leave(); if (by === this.G.hero && q.nerve > .55 && !this.G.hero.gun && q.mode !== 'flee') { q.mode = 'fight'; q.foe = by; q.mood = 20; q.cool = .4 + R() * .5; } }
  knock(q, c, s, push, joint, down) { const was = q.mode; if (down || push > 6.5) { q.fall(c * push * .45, .6, s * push * .45, 'fall').hit(joint, c * push, push * .15, s * push); } else if (push > 4 || q.mode === 'rag') { const r = q.fall(c * push * .32, 0, s * push * .32, 'stumble', 1.1); r.hit(joint, c * push * .8, 0, s * push * .8); } else { q.flinch = .28; q.body.hit(joint, c * push * .8, 0, s * push * .8); } if (was === 'cower' && q.mode !== 'rag') q.mode = 'cower'; }

  // ---------- every frame ----------
  step(dt) {
    const G = this.G, hero = G.hero, cars = this.cars = G.garage.near(G.eye.x, G.eye.z, 70); for (const k of cars) if (k.seg !== undefined) { k.shape ||= k.bus ? null : G.shapeOf(k); k.wide = k.bus ? 1.24 : k.shape.W; } if ((this.t += dt) > .4) { this.t = 0; this.fill(false); }
    let live = 0; for (const q of [...this.all]) {
      if (q.gone) continue; if (q === hero) { if (q.kick > 0) q.kick = Math.max(0, q.kick - dt * 7); if (q.hit && !(q.down)) { const h = q.hit; h.k += dt / h.T; if (!h.done && LAND(h.k)) { h.done = true; this.land(q); } if (h.k >= 1) q.hit = null; } if (!G.play.inside) q.live(dt, cars); continue; } if (q.kick > 0) q.kick = Math.max(0, q.kick - dt * 7); if (q.mode === 'rag' || q.mode === 'rise') { if (q.asleep || ++live < 16) q.physics(dt, cars); else if (q !== hero && q.dead) q.asleep = true; q.pose(dt); continue; } if (q.hit) { const h = q.hit; h.k += dt / h.T; if (!h.done && LAND(h.k)) { h.done = true; this.land(q); } if (h.k >= 1) q.hit = null; }
      q.hurtT += dt; if (q.p) this.follow(q, dt); else if (q.gang) G.gang.think(q, dt); else if (!q.cop && q.mode !== 'host' && q.mode !== 'chat') this.think(q, dt); if (q.gone || q.mode === 'rag') { q.pose(dt); continue; }
      this.meetCars(q, dt); if (q.mode !== 'rag' && q.mode !== 'seat') this.apart(q); q.flesh(dt, cars);
    }
    // drivers who have had a crash
    for (const c of G.garage.cars) if (c.out > 0 && (c.out -= dt) <= 0) { const s = c.tip || c.wreck ? null : this.getOut(c, 1) || this.getOut(c, -1); if (s) { s.by = c.angry ? hero : null; s.nerve = R(); if (c.angry && s.nerve > .6 && !G.play.inside) { s.mode = 'fight'; s.foe = hero; s.mood = 16; s.cool = 1; } else if (c.burn || c.health < 30 || s.nerve < .4) this.scare(s, c.x, c.z, 8); else { s.mode = 'film'; s.from = [c.x, c.z]; s.mood = 9; } } }
    for (let i = this.drops.length - 1; i >= 0; i--) { const d = this.drops[i]; d.t += dt; if (d.t > .6 && !G.play.inside && Math.hypot(d.x - hero.x, d.z - hero.z) < 1 && Math.abs(d.y - hero.y) < 1.2 && !hero.down) { G.arms.give(d.kind, d.n); this.drops.splice(i, 1); } else if (d.t > 90) this.drops.splice(i, 1); }
  }
  // the calm ones walk the loops worked out beforehand (people.js)
  follow(q, dt) { const p = q.p, x = p.x + p.px, z = p.z + p.pz; q.v = p.v; q.a = q.dir = p.a; q.x = x; q.z = z; const y = height(x, z) + (p.st === 2 ? .02 : .13) + this.G.me.shore(x, z) + this.G.me.hill(x, z); q.y = Math.abs(y - q.y) > 1 ? y : q.y + (y - q.y) * Math.min(1, dt * 14); const h = this.G.hero; if (h && !this.G.play.inside && Math.hypot(h.x - x, h.z - z) < .62 && h.v > 6.4 && !h.down) { this.G.talk?.say(q, LINES.bump, 1); this.knock(q, Math.cos(h.dir), Math.sin(h.dir), 4.6, J.chest); q.by = null; } }
  think(q, dt) {
    const G = this.G; q.mood -= dt; if (q.mode === 'idle' || q.mode === 'seat') { q.v = 0; return; }
    if (q.mode === 'cower' || q.mode === 'yield') { q.v = 0; if (q.mood < 0) { q.ease(.35); q.mode = 'flee'; q.mood = 4; q.pace = 3.5; q.from ||= [q.x, q.z]; } return; }
    if (q.mode === 'film') { q.v = 0; q.face(Math.atan2(q.from[1] - q.z, q.from[0] - q.x), dt, 5);  if (q.mood < 0) { q.ease(); q.mode = 'free'; } return; }
    if (q.mode === 'fight') { const f = q.foe, d = Math.hypot(f.x - q.x, f.z - q.z); if (f.dead || q.mood < 0 || d > 22 || f.gun && f.aim > .5 || f === G.hero && G.play.inside && d > 3) { q.ease(); if (f.gun) this.scare(q, f.x, f.z, 10); else q.mode = 'free'; return; } q.face(Math.atan2(f.z - q.z, f.x - q.x), dt, 8); q.cool -= dt; const go = d > 1.05 ? Math.min(3.6, (d - .95) * 4) : d < .7 ? -1 : 0; q.dir = go < 0 ? q.a + Math.PI : q.a; q.v = q.hit ? 0 : Math.abs(go); q.move(dt, Math.cos(q.dir) * q.v, Math.sin(q.dir) * q.v); if (d < 1.2 && q.cool < 0 && !q.hit && !f.down) { q.hitWith(CHAIN[R() * 5 | 0]); q.cool = .75 + R() * .9; } return; }
    // walking or running off, round whatever is in the way
    const run = q.mode === 'flee' && q.mood > 0; if (q.mode === 'flee' && !run) q.mode = 'free'; if (!q.goal || (q.plan = (q.plan || 0) - dt) < 0) { q.plan = .7 + R(); let best = -1e9; const S = G.space, base = run ? Math.atan2(q.z - q.from[1], q.x - q.from[0]) : q.dir; for (let i = 0; i < 7; i++) { const a = base + (i ? (R() - .5) * (run ? 3.4 : 2.4) : 0), n = run ? 9 : 5; let free = 0; for (let d = 1; d <= n; d += 2) { const x = q.x + Math.cos(a) * d, z = q.z + Math.sin(a) * d; if (S.clear(x, z, .3, q.y + .05) || Math.abs(S.ground(x, z, q.y + 1) - q.y) > 1.5 + d * .3) break; free = d; } const gx = q.x + Math.cos(a) * 5, gz = q.z + Math.sin(a) * 5, rd = G.roads.nearest(gx, gz, 3); const w = free * (run ? 1.6 : 1) - Math.abs(turn(base, a)) * 1.6 - (rd && rd.d < 0 ? run ? 1.5 : 7 : 0) + (run ? Math.hypot(gx - q.from[0], gz - q.from[1]) * .35 : 0); if (w > best) { best = w; q.goal = a; } } }
    const want = run ? q.pace : 1.15 + q.nerve * .4; q.v += (want - q.v) * Math.min(1, dt * 5); q.dir += turn(q.dir, q.goal) * Math.min(1, dt * 7); q.a = q.dir; if (q.move(dt, Math.cos(q.dir) * q.v, Math.sin(q.dir) * q.v) && q.moved < q.v * dt * .4) { q.plan = Math.min(q.plan, .12); q.stuck = (q.stuck || 0) + dt; if (q.stuck > 1) { q.goal = R() * 6.28; q.stuck = 0; q.plan = .8; } } else q.stuck = 0;
  }
  // ---------- people and cars ----------
  meetCars(q, dt) {
    const G = this.G; for (const k of this.cars) {
      const dx = q.x - k.x, dz = q.z - k.z; if (Math.abs(dx) > 26 || Math.abs(dz) > 26 || Math.abs(k.y - q.y) > 1.6) continue; const c = Math.cos(k.a), s = Math.sin(k.a), f = dx * c + dz * s, l = -dx * s + dz * c, w = (k.wide || .92), vx = k.vx ?? c * k.v, vz = k.vz ?? s * k.v, sp = Math.hypot(vx, vz), over = Math.abs(f) < k.h + .24 && Math.abs(l) < w + .24;
      if (over) {
        const nx = Math.abs(f) - k.h > Math.abs(l) - w ? [c * Math.sign(f), s * Math.sign(f)] : [-s * Math.sign(l), c * Math.sign(l)], into = vx * nx[0] + vz * nx[1]; if (sp > 2.6 && (into > 1.5 || sp > 5)) { const by = this.owner(k); q.by = by; const push = q.fall(Math.cos(q.dir) * q.v + vx * .35, .3, Math.sin(q.dir) * q.v + vz * .35, sp > 4.4 ? 'fall' : 'stumble', 1); push.hitCar = 0; q.lastCar = null; this.alarm(q.x, q.z, 22, sp > 5 ? 'fist' : 'crash'); if (by && q !== G.hero) G.law.crime(sp > 5 ? 14 : 5, q.x, q.z); if (k.seg !== undefined) k.shock = 4; return; }
        // a slow or standing car simply does not let you through
        const ex = k.h + .24 - Math.abs(f), el = w + .24 - Math.abs(l); let ux, uz, D; if (ex < el) { D = ex; ux = c * Math.sign(f || 1); uz = s * Math.sign(f || 1); } else { D = el; ux = -s * Math.sign(l || 1); uz = c * Math.sign(l || 1); } if (q.p) { q.leave(); q.mode = 'free'; q.goal = null; } if (!G.space.clear(q.x + ux * D, q.z + uz * D, .22, q.y)) { q.x += ux * D; q.z += uz * D; } else { q.x = G.space.px; q.z = G.space.pz; } continue;
      }
      // somebody sees it coming and throws themselves aside (or doesn't)
      if (q === G.hero || k.seg !== undefined || sp < 7) continue; const ax = (dx * vx + dz * vz) / sp, side = (-dx * vz + dz * vx) / sp; if (ax > 0 && ax < sp * .75 + 2 && Math.abs(side) < 1.35 && q.sawCar !== k) { q.sawCar = k; if (q.nerve < .5 || sp > 24) continue; const g = side < 0 ? -1 : 1, jx = -vz / sp * g, jz = vx / sp * g; q.by = this.owner(k); q.ease(.1); q.fall(jx * 4.6, 2.1, jz * 4.6, 'fall'); q.mood = 8; if (R() < .5) G.noise.shout(q.x, q.z, q.sex); return; }
    }
  }
  apart(q) { if (q.p) return; for (const o of this.all) { if (o === q || o.mode === 'rag' || o.mode === 'board' || o === this.G.hero && this.G.play.inside) continue; const dx = q.x - o.x, dz = q.z - o.z; if (Math.abs(dx) > .6 || Math.abs(dz) > .6 || Math.abs(q.y - o.y) > 1.2) continue; const d = Math.hypot(dx, dz) || .01, D = .5 - d; if (D > 0) { const k = o.p || o.mode === 'idle' ? 1 : .5; const x = q.x + dx / d * D * k, z = q.z + dz / d * D * k; if (!this.G.space.clear(x, z, .26, q.y)) { q.x = x; q.z = z; } } } }
  // people standing in the road, for the traffic to brake for
  inRoad() { const out = [], G = this.G, e = G.eye; for (const q of this.all) { if (q.p || q === G.hero && G.play.inside || out.length > 22) continue; const d = Math.hypot(q.x - e.x, q.z - e.z); if (d > 90) continue; const n = G.roads.nearest(q.x, q.z, 1); if (n && n.d < .1) out.push({ x: q.x, z: q.z, c: 1, s: 0, hx: .25, hz: .25, v: 0, deck: '' }); } return out; }
  draw(cam, view) {
    const C = this.G.cast, G = this.G; C.begin(); const list = this.all.filter(q => !(q === G.hero && (G.play.inside || G.play.eyes))); for (const q of list) { const dx = q.x - cam.x, dz = q.z - cam.z; q.far = dx * view.x + dz * view.z < -3 ? 1e4 : Math.hypot(dx, dz); } list.sort((a, b) => a.far - b.far); let n = 0; for (const q of list) { if (q.far > 180) break; C.put(q.type, q.J, q.look, q === G.hero || q.far < 7 && n < 8 ? 0 : q.far < 32 ? 1 : 2, q.scale, q.body.eye); n++; } C.end(); this.seen = list;
  }
}
const SIT = { bench: .75, busstop: .7, kiosk: .9, parasol: .6, stall: .7, picnic: .5 };
export { turn };
