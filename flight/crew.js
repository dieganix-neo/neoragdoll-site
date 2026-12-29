// Flying one plane together. The one who has the controls works out the flight and tells the others where the plane is,
// so the stick never lags; the others follow, and can still press flaps, wheels and brakes.
import { makeNet, awake } from '/racing/net.js?v=20261229030100';
import { PLANES, plane } from '/flight/physics.js?v=20261229030100';
const R = (v, n = 100) => Math.round(v * n) / n, all = (l, n) => l.map(v => R(v, n)), num = v => Number.isFinite(v), nums = (l, n) => Array.isArray(l) && l.length === n && l.every(num), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const HURT = ['left', 'right', 'engine', 'engine2', 'gear', 'flaps', 'leak'];
/** A plane as a short message, and back. */
export const pack = (a, ms, time) => ({ k: a.kind, ms: Math.round(ms), t: R(time, 10), p: all(a.p), q: all(a.q, 1e4), v: all(a.v), w: all(a.w, 1e3), s: all([...a.stick, a.rudder, a.throttle, a.engine, a.flaps, a.flap, a.brake, a.gear, a.fuel, a.heat, a.ice, a.load, a.speed]), u: all(a.surfaces), h: all(HURT.map(k => a.hurt[k] || 0)), b: [a.gearUp, a.warm, a.ground, a.stalled, a.burning, a.care, !!a.auto].map(Number), n: a.wheels, c: a.crashed || 0 });
export const fair = m => m && Object.hasOwn(PLANES, m.k) && num(m.ms) && num(m.t) && nums(m.p, 3) && nums(m.q, 4) && nums(m.v, 3) && nums(m.w, 3) && nums(m.s, 14) && nums(m.u, 3) && nums(m.h, HURT.length) && nums(m.b, 7) && num(m.n) && Math.abs(Math.hypot(...m.q) - 1) < .05;
/** Everything but the place, which moves smoothly in follow(). */
export function wear(a, m) { [a.stick[0], a.stick[1], a.rudder, a.throttle, a.engine, a.flaps, a.flap, a.brake, a.gear, a.fuel, a.heat, a.ice, a.load, a.speed] = m.s; a.surfaces = [...m.u]; HURT.forEach((k, i) => { a.hurt[k] = m.h[i]; }); [a.gearUp, a.warm, a.ground, a.stalled, a.burning, a.care] = m.b.map(Boolean); a.wheels = m.n; }
export function unpack(m) { const a = plane(m.k, m.p, 0); a.q = [...m.q]; a.v = [...m.v]; a.w = [...m.w]; wear(a, m); return a; }
/** Moves a plane to where it must be now, going by what was last said about it. age: seconds since then. */
export function follow(a, m, age, dt) {
  age = clamp(age, 0, .6); const to = m.p.map((v, i) => v + m.v[i] * age), far = Math.hypot(...to.map((v, i) => v - a.p[i])), k = far > 90 ? 1 : 1 - Math.exp(-dt * 9); wear(a, m); a.p = a.p.map((v, i) => { const s = v + m.v[i] * dt; return far > 90 ? to[i] : s + (to[i] - s) * k; }); a.v = [...m.v]; a.w = [...m.w];
  const [x, y, z, w] = m.q, [p, q, r] = m.w, h = age / 2, t = [x + h * (w * p + y * r - z * q), y + h * (w * q + z * p - x * r), z + h * (w * r + x * q - y * p), w - h * (x * p + y * q + z * r)], s = t.reduce((n, v, i) => n + v * a.q[i], 0) < 0 ? -1 : 1, mixed = a.q.map((v, i) => v + (t[i] * s - v) * k), l = Math.hypot(...mixed); a.q = mixed.map(v => v / l);
}
export class Crew {
  /** on: { change(), news(text), state(m), press(what), out(why), start(info) } */
  constructor(name, on) {
    this.on = on; this.room = null; this.pilot = 0; this.last = null; this.heard = 0; this.sent = 0; this.joining = ''; this.flying = false;
    this.net = makeNet(() => ({ name: name(), look: {} }), (t, m) => this[`_${t}`]?.(m), 'flight');
  }
  get captain() { return this.room?.host === this.net.id; }
  get mine() { return !this.room || this.pilot === this.net.id; }
  name(id) { return this.room?.people.find(p => p.id === id)?.name || 'Your friend'; }
  make(info) { this.info = info; this.making = true; this.net.open(); if (this.net.on) this._hi(); }
  join(code) { this.joining = String(code).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5); this.net.open(); if (this.net.on) this._hi(); }
  close() { this.net.send('leave'); this.net.close(); this.room = null; this.pilot = 0; this.last = null; this.joining = ''; this.making = false; }
  _hi() { if (this.joining) this.net.send('join', { code: this.joining }); else if (this.making && !this.room) this.net.send('make', { open: false, info: this.info }); }
  _no(m) { this.joining = ''; this.net.close(); this.on.out(m.why); }
  _out(m) { this.close(); this.on.out(m.why); }
  _off() { this.on.news('Connection lost. Trying again...'); }
  _room({ room }) {
    const had = this.room, boss = this.boss; if (!room) { if (had) { this.room = null; this.close(); this.on.out('The cockpit is closed.'); } return; }
    this.room = room; this.joining = ''; this.making = false; this.boss ??= room.host; if (!had) { this.pilot = room.host; this.boss = room.host; }
    if (had && boss !== undefined && room.host !== boss) { this.boss = undefined; this.close(); return this.on.out('The captain has left the plane.'); }
    if (had) for (const p of room.people) if (!had.people.some(q => q.id === p.id)) { this.on.news(`${p.name} has joined the crew`); if (this.captain && this.flying) this.sent = 0; } if (had) for (const p of had.people) if (!room.people.some(q => q.id === p.id)) this.on.news(`${p.name} has left`);
    const p = room.people.find(q => q.id === this.pilot); if (this.captain && (!p || p.away) && this.pilot !== this.net.id) this.give(this.net.id); if (this.captain && this.flying) this.tell({ pilot: this.pilot }); this.on.change();
  }
  _x({ f, d }) {
    if (!this.room || !d || typeof d !== 'object') return;
    if (d.s && f === this.pilot && fair(d.s)) { this.heard = performance.now(); if (!this.last || d.s.ms > this.last.ms || d.s.ms < this.last.ms - 5000) { this.last = d.s; this.on.state(d.s); } }
    if (num(d.pilot) && (f === this.room.host || f === this.pilot) && this.room.people.some(p => p.id === d.pilot) && d.pilot !== this.pilot) { this.pilot = d.pilot; this.heard = performance.now(); this.on.change(true); }
    if (d.ask && this.mine) this.on.news(`${this.name(f)} asks for the controls`, true); if (typeof d.press === 'string' && this.mine) this.on.press(d.press, this.name(f)); if (d.menu && f === this.room.host) this.on.rest(); if (d.say && typeof d.say === 'string' && f === this.pilot) this.on.news(d.say.slice(0, 120));
  }
  tell(d) { this.net.send('x', { d }); }
  give(id) { this.pilot = id; this.tell({ pilot: id }); this.heard = performance.now(); this.on.change(true); }
  /** The button in the plane: give, take or ask for the controls. */
  swap() { if (this.captain && !this.mine) return this.give(this.net.id); if (!this.mine) { this.tell({ ask: 1 }); return this.on.news('You asked for the controls'); } const next = this.captain ? this.room.people.find(p => p.id !== this.net.id && !p.away) : { id: this.room.host }; if (next) this.give(next.id); else this.on.news('Nobody else is here yet'); }
  get word() { return this.mine ? (this.captain ? 'Give controls' : 'Give back') : this.captain ? 'Take controls' : 'Ask to fly'; }
  /** From the one who flies, about 12 times a second. */
  send(a, time, now) { if (!this.net.on || this.room.people.length < 2 || now - this.sent < 80 || this.net.waiting > 4000) return; this.sent = now; this.tell({ s: pack(a, this.net.now(), time) }); }
  get age() { return this.last ? (this.net.now() - this.last.ms) / 1000 : 0; }
  get silent() { return this.last ? (performance.now() - this.heard) / 1000 : 0; }
}
export { awake };
