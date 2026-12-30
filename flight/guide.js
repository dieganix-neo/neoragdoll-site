// The landing guide: draws a way through the sky from where you are to the runway, and says one thing to do at a time.
// It can also fly that way by itself ("Show me"). No page here, so the tests can land every plane with it.
import { along } from '/flight/ports.js?v=20261230025229';
const D = Math.PI / 180, TAU = Math.PI * 2, G = 9.81, KNOT = 1.9438, FOOT = 3.2808, STEP = 40;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mod = v => { v = (v % TAU + TAU) % TAU; return v > TAU - 1e-3 ? 0 : v; }, turn = v => mod(v + Math.PI + 2e-3) - Math.PI - 2e-3;
/** Metres past the near end where the wheels should touch. */
export const touchAt = s => s.deck ? 45 : Math.min(180, s.length * .25);
/** How steep the way down is, in radians: three degrees, more where a hill stands under it. The four lights by the runway use it too. */
export function slope(s, end, height) {
  if (s.deck) return 3.9 * D; const c = Math.sin(s.heading) * end, n = -Math.cos(s.heading) * end; let most = 3 * D;
  for (let d = 260; d < 3400; d += 80) for (const r of [-60, 0, 60]) { const x = s.x - c * (s.length / 2 + d) - n * r, z = s.z - n * (s.length / 2 + d) + c * r; most = Math.max(most, Math.atan((height(x, z) + Math.min(38, 6 + d * .02) - s.y) / (d + touchAt(s)))); } return Math.min(most, 6.5 * D);
}
const right = a => [Math.cos(a), Math.sin(a)];
/** The shortest way from a place and heading to another with turns of radius R. Returns { long, at(d) -> [x, z, heading, turning] }, or null. */
export function curve([x, z], h, [u, v], k, R, cost = () => 0) {
  let best = null, least = 1e12;
  for (const t of [1, -1]) for (const e of [1, -1]) {
    const a = right(h), b = right(k), c = [x + t * R * a[0], z + t * R * a[1]], d = [u + e * R * b[0], v + e * R * b[1]], X = d[0] - c[0], Z = d[1] - c[1], far = Math.hypot(X, Z); let way = Math.atan2(X, -Z), L = far;
    if (t !== e) { if (far < 2 * R) continue; way += t * Math.asin(2 * R / far); L = Math.sqrt(far * far - 4 * R * R); } const p = mod(t * (way - h)), q = mod(e * (k - way)), long = R * (p + q) + L, w = walk({ long, t, e, c, d, way, p, q, L }, h, R), price = long + cost(w); if (price < least) { least = price; best = w; }
  }
  return best;
}
function walk(best, h, R) {
  const { t, e, c, d, way, p, q, L } = best, on = (o, s, a) => { const r = right(a); return [o[0] - s * R * r[0], o[1] - s * R * r[1], a, s]; };
  best.at = m => { if (m < R * p) return on(c, t, h + t * m / R); m -= R * p; if (m < L) { const w = on(c, t, way); return [w[0] + Math.sin(way) * m, w[1] - Math.cos(way) * m, way, 0]; } return on(d, e, way + e * Math.min((m - L) / R, q)); }; return best;
}
/** The engine power that holds a speed on a slope (radians, down is negative), 0 to 1. */
export function power(a, V, path) {
  const s = a.spec; if (s.rotor || s.winch) return 0; const rho = 1.225 * Math.exp(-Math.max(a.p[1], 0) / 9000), q = .5 * rho * V * V * s.area, CL = a.mass * G / q, drag = q * (s.drag + s.induced * CL * CL + s.flapDrag * a.flap + (s.folds ? .018 * a.gear : 0)), full = (s.power ? Math.min(s.thrust, s.power * .82 / V) : s.thrust * (1 - .15 * Math.min(V / 200, 1))) * rho / 1.225;
  return clamp((drag + a.mass * G * Math.sin(path)) / full);
}
const near5 = v => Math.round(v / 5) * 5;
/** The better end to land from here: the quicker way, but not with much wind from behind. */
export function bestEnd(s, a, wind, height) {
  if (s.deck) return 1; const cost = e => { const g = new Guide(s, e, height); g.plan(a); const h = g.heading, tail = wind[0] * Math.sin(h) - wind[1] * Math.cos(h); return g.total + Math.max(0, tail - 1) * 1500 + (g.slope / D - 3) * 1500; }; return cost(1) <= cost(-1) ? 1 : -1;
}
export class Guide {
  /** strip, end: 1 or -1 (tower.js landingEnd). height(x, z): the ground. */
  constructor(strip, end, height) { Object.assign(this, { strip, end, height }); this.slope = slope(strip, end, height); this.time = 0; this.planned = -9; this.key = ''; this.keyAt = -9; this.stage = 'fly'; this.done = null; this.again = 0; this.touch = null; this.auto = false; this.trim = 0; this.version = 0; }
  get heading() { return this.strip.heading + (this.end < 0 ? Math.PI : 0); }
  /** Metres to go to the touchdown spot, and to the right of the middle line. */
  local(p) { const [l, r] = along(this.strip, p[0], p[2]); return [-l * this.end + touchAt(this.strip) - this.strip.length / 2, r * this.end]; }
  glides(a) { return !!a.spec.winch || !a.spec.rotor && (a.fuel <= 0 || a.hurt.engine >= 1 && (!a.spec.twin || a.hurt.engine2 >= 1)); }
  /** Finds a new way from here. */
  plan(a) {
    const s = this.strip, sp = a.spec, H = this.heading, dir = [Math.sin(H), -Math.cos(H)], V = Math.max(sp.vref, 30), glide = this.glides(a), tan = this.tan = Math.tan(glide ? Math.max(this.slope, (sp.winch ? 3.6 : 6) * D) : this.slope), v = Math.hypot(a.v[0], a.v[2]), h = v > 8 ? Math.atan2(a.v[0], -a.v[2]) : a.face ? Math.atan2(a.face[0], -a.face[2]) : H;
    const R = this.R = sp.rotor ? 260 : clamp((V * 1.12) ** 2 / (G * Math.tan(27 * D)), 300, 2600), full = sp.rotor ? 700 : glide ? 1100 : clamp(V * 38, 1600, 4200), spot = [s.x + dir[0] * (touchAt(s) - s.length / 2), s.z + dir[1] * (touchAt(s) - s.length / 2)], fix = d => [spot[0] - dir[0] * d, spot[1] - dir[1] * d];
    const lead = Math.max(v, 20) * 1.5, from = [a.p[0] + Math.sin(h) * lead, a.p[2] - Math.cos(h) * lead], [togo, side] = this.local([from[0], 0, from[1]]), straight = Math.abs(turn(h - H)) < 50 * D, down = this.down = Math.tan((sp.winch ? 4 : glide ? 5.5 : sp.rotor ? 8 : sp.size > 5 ? 3 : sp.power ? 4.5 : 3.6) * D), tries = [], rise = Math.tan(6 * D), hills = (c, d) => { let w = 0; const low = s.y + d * tan; for (let m = 0; m < c.long; m += 120) { const [x, z] = c.at(m), g = this.height(x, z) + 90; w = Math.max(w, g - a.p[1] - (m + lead) * rise, g - low - (c.long - m) * down); } for (let m = 3300; m < d; m += 120) { const [x, z] = fix(m); w = Math.max(w, this.height(x, z) + 40 - s.y - m * tan); } return w * 90; };
    if (straight && togo > 500 && togo < full * 1.6 && Math.abs(side) < togo * .45) { const gap = Math.max(R * 2 * Math.sqrt(Math.min(Math.abs(side) / R, 1)), Math.abs(side) * 1.6) + 150; if (togo - gap > 350) tries.push(togo - gap); }
    for (const k of glide ? [1, .7, 1.4, 2, 3] : [1, 1.3, 1.7, 2.2, 3, 4]) tries.push(full * k);
    let pick = null; for (const d of tries) { const c = curve(from, h, fix(d), H, R, c => hills(c, d)); if (!c || d < full && c.long > togo * 1.35 + R) continue; const over = a.p[1] - (s.y + d * tan + (c.long + lead) * down), cost = c.long + d + Math.max(0, over) * 60 + hills(c, d); if (!pick || cost < pick.cost) pick = { d, c, cost, over }; if (over < 25 && hills(c, d) < 60) break; }
    if (!pick) pick = { d: full, c: curve(from, h, fix(full), H, R) }; const { d: fin, c } = pick, all = [], total = lead + c.long + fin, n = Math.ceil(total / STEP);
    for (let i = 0; i <= n; i++) { const m = Math.min(i * total / n, total), w = m < lead ? [a.p[0] + Math.sin(h) * m, a.p[2] - Math.cos(h) * m, h, 0] : m < lead + c.long ? c.at(m - lead) : [...fix(total - m), H, 0]; all.push({ x: w[0], z: w[1], h: w[2], bend: w[3], left: total - m, final: total - m <= fin }); }
    // Heights: hold what you have, then come down (or up) to the start of the last slope, and stay clear of the hills
    const start = s.y + fin * tan, up = Math.tan((sp.rotor ? 8 : sp.size > 5 ? 5 : 7) * D);
    const floor = all.map(q => { const c = Math.cos(q.h), g = Math.sin(q.h); return Math.max(this.height(q.x, q.z), this.height(q.x + c * 120, q.z + g * 120), this.height(q.x - c * 120, q.z - g * 120)); }), high = floor.map((_, i) => { let m = 0; for (let k = Math.max(0, i - 12); k <= Math.min(n, i + 12); k++) m = Math.max(m, floor[k]); return m; });
    all.forEach((q, i) => { const slow = s.y + q.left * tan; if (q.final) { q.y = slow; return; } const most = start + (q.left - fin) * down; q.y = a.p[1] > start ? Math.min(a.p[1], most) : glide ? a.p[1] : Math.min(start, a.p[1] + (total - q.left) * up); let sum = 0, k = 0; for (let e = Math.max(0, i - 12); e <= Math.min(n, i + 12); e += 3) { sum += high[e]; k++; } q.y = Math.max(q.y, Math.min(sum / k + (glide ? 40 : 110), Math.max(most, floor[i] + 60))); });
    const stepAt = total / n; for (let i = n - 1; i >= 0; i--) if (!all[i].final) all[i].y = Math.max(all[i].y, all[i + 1].y - stepAt * up * 1.4); for (let i = 1; i <= n; i++) if (!all[i].final) all[i].y = Math.max(all[i].y, all[i - 1].y - stepAt * down * 1.5);
    this.points = all; this.total = total; this.fin = fin; this.at = 0; this.planned = this.time; this.version++;
  }
  /** The place on the way that is `left` metres from the end. */
  spot(left) { const P = this.points, k = clamp((this.total - left) / this.total * (P.length - 1), 0, P.length - 1), i = Math.min(k | 0, P.length - 2), f = k - i, a = P[i], b = P[i + 1], m = (u, v) => u + (v - u) * f; return { x: m(a.x, b.x), y: m(a.y, b.y), z: m(a.z, b.z), h: a.h + turn(b.h - a.h) * f, left, tan: (a.y - b.y) / (this.total / (P.length - 1)), bend: b.bend }; }
  /** trim: in easy mode a plane whose stick is let go keeps to this slope, so it comes down with the way and settles by itself.
   *  Looks at the plane once a frame. Afterwards: now (what to say), steps, far (metres to go), high, side, speed... */
  update(dt, a) {
    this.time += dt; if (this.done) return; const s = this.strip, sp = a.spec, V = Math.hypot(a.v[0], a.v[2]), glide = this.glides(a), wheels = sp.wheels[1][1], up = this.up = a.p[1] + wheels - s.y; if (!this.points) this.plan(a); const [togo, side] = this.local(a.p), track = V > 4 ? Math.atan2(a.v[0], -a.v[2]) : this.heading;
    const onStrip = togo > -(s.length - touchAt(s)) - 30 && togo < touchAt(s) + 40 && Math.abs(side) < s.width / 2 + 25;
    if (a.ground || this.touch && up < 4) { this.trim = 0; if (a.touch) this.touch ||= { ...a.touch, side, togo, on: onStrip && Math.abs(side) < s.width / 2 + (sp.rotor ? 30 : 3) }; this.stage = 'roll'; this.side = side; this.far = 0; if (V < 1.5 && Math.abs(a.v[1]) < 1) { this.stage = 'stop'; this.done = this.report(a); } this.want = { speed: 0, path: 0, bank: 0, throttle: 0, flaps: 1, gear: true, brake: !s.deck }; return this.talk(a, { side, off: turn(this.heading - track), V }); }
    if (this.touch && a.air > .8) this.touch = null;
    // Where along the way are we? Only ever forwards
    let best = 1e12; const P = this.points, from = this.at; for (let i = Math.max(0, from - 2); i < Math.min(P.length, from + 14); i++) { const d = (P[i].x - a.p[0]) ** 2 + (P[i].z - a.p[2]) ** 2; if (d < best) { best = d; this.at = i; } }
    const q = P[this.at], ahead = (a.p[0] - q.x) * Math.sin(q.h) - (a.p[2] - q.z) * Math.cos(q.h); let left = q.final && Math.abs(turn(track - this.heading)) < 1.2 ? togo : clamp(q.left - ahead, -200, this.total); const here = this.spot(Math.max(left, 0)), off = (a.p[0] - here.x) * Math.cos(here.h) + (a.p[2] - here.z) * Math.sin(here.h), high = a.p[1] + (q.final ? wheels : 0) - here.y; Object.assign(this, { far: Math.max(left, 0), high, side: q.final ? side : off });
    const lost = Math.abs(off) > Math.max(420, this.R * .7) || Math.hypot(a.p[0] - here.x, a.p[2] - here.z) > this.R * 1.5 + 500 || Math.abs(turn(track - here.h)) > 2 && V > 12, on = q.final && left < 700, rest = s.length - touchAt(s) + togo;
    // Too high or too far to the side to land from here: fly round and try again
    const over = !sp.rotor && !glide && !s.water && on && (up > (rest - s.length * .2) * Math.tan(10 * D) + 18 || Math.abs(side) > s.width / 2 + 45 + Math.max(left, 0) * .5 && up < 60); if (over && !this.round) { this.round = this.time; this.again++; this.said = null; }
    if (this.round) { this.trim = 0; if (up > 70 || this.time - this.round > 12) { this.round = 0; this.plan(a); } this.stage = 'round'; this.want = { speed: sp.vref * 1.05, path: .12, bank: clamp(turn(this.heading - track) * 1.2, -.4, .4), throttle: 1, flaps: up > 60 ? 0 : .5, gear: up < 50, brake: false }; return this.talk(a, { side, off: 0, V }); }
    if (lost && this.time - this.planned > 4) { this.plan(a); return this.update(0, a); }
    // Steering: aim at a place on the way a few seconds ahead
    const look = Math.max(V * (q.final ? 4.2 : 3.6), sp.rotor ? 90 : 160), t = left - look > 0 ? this.spot(left - look) : (() => { const m = left - look, d = [Math.sin(this.heading), -Math.cos(this.heading)], e = this.spot(0); return { x: e.x - d[0] * m, z: e.z - d[1] * m, y: e.y, h: this.heading }; })(), aim = turn(Math.atan2(t.x - a.p[0], a.p[2] - t.z) - track), bank = Math.atan(2 * Math.max(V, 12) ** 2 * Math.sin(clamp(aim, -1.5, 1.5)) / look / G);
    const fin = q.final, flareAt = s.deck ? 0 : clamp(V * V * .0042 * Math.max(1, this.slope / D / 3.4), 3, 22) + (sp.size > 5 ? 3 : 0), slow = fin || left < this.fin + Math.max(1400, V * (sp.power ? 22 : 42)), cruise = glide ? 1.1 : 1.25; let speed = sp.vref * (fin ? (glide ? .95 : .8) : slow ? 1 : cruise), path = clamp(-here.tan - high / (V * (fin ? 5 : 8)), glide ? -.12 : -.2, .16);
    this.stage = !fin ? slow ? 'ready' : 'fly' : left < 260 && up < flareAt * 2.2 + 6 ? 'flare' : 'final';
    if (sp.rotor) { const d = Math.hypot(a.p[0] - P.at(-1).x, a.p[2] - P.at(-1).z); this.stage = d < 130 ? 'flare' : fin ? 'final' : slow ? 'ready' : 'fly'; speed = clamp(d * .06, 0, 44); if (d < 6) speed = 0; const vs = d < 14 ? -clamp(up * .35, .7, 3.5) : clamp((here.y + (d < 130 ? 6 : 0) - a.p[1]) * .3, -6, 5); path = vs; }
    const flare = !sp.rotor && this.stage === 'flare' && up < flareAt; if (flare) path = -Math.max(.55, up * .16) / Math.max(V, 15); this.flaring = flare;
    let throttle = sp.rotor ? clamp(.5 + path / (path > 0 ? 18 : 14), .08, 1) : flare ? 0 : clamp(power(a, speed, -here.tan) + (speed - a.speed) * .035); if (this.stage === 'flare' && up < flareAt * 1.6 && !s.deck && !sp.rotor) throttle *= .4; if (glide) throttle = 0;
    this.trim = sp.rotor ? 0 : flare ? path : fin || Math.abs(off) < 260 && Math.abs(high) < 170 ? clamp(-here.tan - high / (V * 12), -.13, .13) : 0; this.want = { speed, path, bank: clamp(bank, -.62, .62), throttle, flaps: glide ? (!sp.winch && fin && left < 1200 && high > -5 ? 1 : 0) : fin && a.speed < sp.vref * 1.12 ? 1 : slow && a.speed < sp.vref * 1.12 ? .5 : 0, gear: slow || up < 200, brake: glide ? (a.speed > speed * 1.12 || high > 25) && up > 4 : !sp.rotor && slow && !flare && a.speed > speed * (a.brake ? 1.08 : 1.22) && a.throttle < .1 }; this.aim = aim;
    this.talk(a, { side, off: aim, V, fin, high, left, glide });
  }
  /** Chooses the one thing to say. It stays a moment, so that it can be read. */
  talk(a, o) {
    const w = this.want, sp = a.spec, st = this.stage, s = this.strip, kn = near5(w.speed * KNOT), fast = a.speed > w.speed * 1.13 + 1, slow = a.speed < w.speed * .9 - 1, lean = Math.abs(o.off), fin = o.fin, tall = fin ? Math.max(9, this.far * .016) : 45, pct = near5(clamp(w.throttle) * 100); let k;
    if (st === 'stop') k = 'stop'; else if (st === 'roll') k = sp.rotor ? 'settle' : Math.abs(o.side) > s.width * .3 && o.V > 8 ? (o.side > 0 ? 'keepLeft' : 'keepRight') : a.throttle > .1 ? 'cut' : 'brake';
    else if (st === 'round') k = 'round';
    else if (sp.rotor) k = st === 'flare' ? (this.up < 1 ? 'settle' : a.speed > 6 ? 'hover' : 'lower') : lean > .3 ? (o.off > 0 ? 'right' : 'left') : this.high > 40 ? 'sink' : this.high < -30 ? 'rise' : fast && a.speed > 14 ? 'ease' : slow ? 'lean' : 'good';
    else if (this.flaring) k = s.deck ? 'deck' : a.throttle > .12 ? 'cut' : Math.abs(o.side) > s.width * .22 ? (o.side > 0 ? 'bitLeft' : 'bitRight') : 'flare';
    else {
      const bad = [[lean > (fin ? .055 : .14) || fin && Math.abs(o.side) > 7 + this.far * .025 ? 1 + lean * 5 : 0, (fin && lean < .055 ? o.side < 0 : o.off > 0) ? (lean > .3 ? 'right' : 'bitRight') : lean > .3 ? 'left' : 'bitLeft'], [o.high > tall ? 1 + o.high / tall * .5 : 0, o.glide ? 'brakeDown' : 'down'], [o.high < -tall ? 1.4 - o.high / tall * .6 : 0, o.glide ? 'stretch' : 'up'], [o.glide ? 0 : fast ? 1.2 + (a.speed / w.speed - 1.13) * 5 : 0, a.throttle < .06 && w.brake ? 'airBrake' : 'slower'], [o.glide ? 0 : slow ? 2 + (w.speed / a.speed - 1.1) * 8 : 0, 'faster']].sort((x, y) => y[0] - x[0])[0];
      if (sp.folds && w.gear && a.gearUp) k = 'gear'; else if (lean > .5 && bad[1].match(/left|right/)) k = bad[1]; else if (!o.glide && w.flaps > a.flaps && w.flaps === 1) k = 'flapsFull'; else if (!o.glide && w.flaps > a.flaps) k = 'flapsHalf'; else if (st === 'fly' && a.flaps > 0 && a.speed > sp.vref) k = 'flapsUp'; else k = bad[0] ? bad[1] : fin ? 'steady' : 'good';
    }
    const urgent = /round|flare|cut|deck|stop|brake$/.test(k); if (k !== this.key && (urgent || this.time - this.keyAt > 1.5)) { this.key = k; this.keyAt = this.time; } this.now = { key: this.key || k, knots: kn, power: pct, steep: Math.round(this.slope / D * 10) / 10 }; this.steps = this.list(a, o);
  }
  /** The whole landing as a list: name, done. The first one that is not done is the one to do now. */
  list(a, o) {
    const sp = a.spec, st = this.stage, order = ['fly', 'ready', 'final', 'flare', 'roll', 'stop'], n = order.indexOf(st), s = this.strip, L = [['Fly to the start', n >= 1]];
    if (sp.rotor) L.push(['Slow down', n >= 2 && a.speed < 30], ['Hover above it', n >= 3 && a.speed < 6 || n > 3], ['Lower it gently', n > 3]);
    else { if (!o.glide) L.push([`Under ${near5(sp.vref * 1.05 * KNOT)} knots`, n > 0 && a.speed < sp.vref * 1.08]); if (!sp.winch) L.push(['Flaps down', a.flap > .9]); if (sp.folds) L.push(['Wheels down', a.gear > .95]); L.push([s.deck ? 'Line up with the ship' : 'Line up', n > 3 || n >= 2 && Math.abs(o.side) < 25 && Math.abs(o.off) < .12], [s.deck ? 'Fly onto the deck' : 'Down to the runway', n > 3 || n === 3 && this.up < 15], [s.deck ? 'Catch a wire' : 'Touch down gently', n > 3]); }
    if (!sp.rotor) L.push(['Brake to a stop', st === 'stop']); return L;
  }
  report(a) {
    const t = this.touch || { sink: 0, side: 0, togo: 0, on: true }, feet = Math.round(Math.max(t.sink, 0) * FOOT * 60), [, side] = this.local(a.p), on = t.on && Math.abs(side) < this.strip.width / 2 + (a.spec.rotor ? 40 : 10); const soft = clamp(1.15 - feet / (this.strip.deck ? 2200 : 700)), mid = clamp(1.15 - Math.abs(t.side) / (this.strip.width / 2)), spot = clamp(1.2 - Math.abs(t.togo) / (this.strip.length * .4)), sum = a.spec.rotor ? soft : soft * .5 + mid * .28 + spot * .22;
    return { on, feet, side: Math.round(Math.abs(t.side)), right: t.side > 0, spot: Math.round(-t.togo), stars: !on ? 1 : sum > .82 ? 3 : sum > .5 ? 2 : 1, auto: this.auto || this.helped, tip: !on ? 'Line up earlier next time: stay on the gold path until the wheels touch.' : feet > (this.strip.deck ? 1300 : 420) ? 'Pull back a little sooner, just above the ground, for a softer touch.' : Math.abs(t.side) > this.strip.width * .28 ? 'Keep the middle line between your wheels.' : t.togo < -this.strip.length * .3 ? 'You floated a long way. Come in a bit slower, with the power off sooner.' : 'That is how it is done.' };
  }
  /** Flies the way by itself. Easy mode's stick: one side leans, forward goes down. */
  fly(a, dt) {
    const w = this.want, sp = a.spec; if (!w) return; this.helped = true; const ease = (v, to, r) => v + clamp(to - v, -dt * r, dt * r); a.rudder = 0;
    if (this.stage === 'roll' || a.ground) { a.throttle = 0; a.brake = 1; a.trim = 0; const lead = this.side / 45, t = Math.atan2(a.v[0], -a.v[2]), n = this.heading - lead * 1; a.stick[0] = ease(a.stick[0], a.speed > 2 && !sp.rotor ? clamp(turn(n - t) * 2.2, -.5, .5) : 0, 3); a.stick[1] = ease(a.stick[1], 0, 2); return; }
    if (sp.rotor) { const V = Math.hypot(a.v[0], a.v[2]), end = this.points.at(-1), d = Math.hypot(end.x - a.p[0], end.z - a.p[2]), f = a.face || [Math.sin(this.heading), 0, -Math.cos(this.heading)], ahead = a.v[0] * f[0] + a.v[2] * f[2]; void V; a.throttle = w.throttle; a.stick[0] = ease(a.stick[0], d < 3 ? 0 : clamp(turn(Math.atan2(end.x - a.p[0], a.p[2] - end.z) - Math.atan2(f[0], -f[2])) * (this.stage === 'flare' ? 1.8 : 0) + (this.stage === 'flare' ? 0 : this.aim * 1.2), -.8, .8), 3); a.stick[1] = ease(a.stick[1], clamp((ahead - w.speed) * .09, -.9, .9), 3); if (this.up < .3) a.throttle = .05; a.brake = 0; return; }
    a.stick[0] = ease(a.stick[0], clamp(w.bank / (sp.reach * D), -.85, .85), 4); a.stick[1] = ease(a.stick[1], clamp((w.path - (a.trim || 0)) / (sp.climb || (sp.power ? .42 : .5)), -1, 1), this.flaring ? 5 : 2.5); a.throttle = ease(a.throttle, w.throttle, this.flaring ? 1.4 : .5); a.brake = w.brake ? 1 : 0; a.flaps = w.flaps < a.flaps && this.stage !== 'round' && this.stage !== 'fly' ? a.flaps : w.flaps; if (sp.folds) { a.gearUp = !w.gear; a.gearHand = true; }
  }
}
// What is said for each thing to do: the words, how to do it by touch and by keyboard, the button to light up, and how much it matters (0 all is well, 1 mend this, 2 now!)
const SAY = {
  good: ['Good. Follow the gold path', 'It leads you to the runway', '', '', 0], steady: ['Perfect. Keep it like this', 'Stay inside the gold frames', '', '', 0],
  left: ['Turn left', 'Push the stick left', 'Hold A', 'stick', 1], right: ['Turn right', 'Push the stick right', 'Hold D', 'stick', 1], bitLeft: ['A little left', 'Nudge the stick left', 'Tap A', 'stick', 1], bitRight: ['A little right', 'Nudge the stick right', 'Tap D', 'stick', 1],
  down: ['Too high: go down', 'Push the stick away from you a little', 'Hold W for a moment', 'stick', 1], up: ['Too low: go up', 'Pull the stick towards you a little', 'Hold S for a moment', 'stick', 1],
  slower: ['Slow down to {k} knots', 'Slide the power down to about {p}%', 'Hold Space until the power is about {p}%', 'power', 1], faster: ['Speed up to {k} knots', 'Slide the power up to about {p}%', 'Hold Shift until the power is about {p}%', 'power', 1],
  flapsHalf: ['Flaps half down', 'Press Flaps once. They let you fly slowly', 'Press F once. They let you fly slowly', 'flaps', 1], flapsFull: ['Flaps all the way down', 'Press Flaps', 'Press F', 'flaps', 1], flapsUp: ['Flaps up for now', 'Press Flaps until they are up', 'Press F until they are up', 'flaps', 1], gear: ['Wheels down', 'Press Wheels', 'Press G', 'gear', 2],
  cut: ['Power off', 'Slide the power to zero', 'Hold Space', 'power', 2], flare: ['Pull back gently', 'Hold the nose up a little and let it settle', 'Tap S and let it settle', 'stick', 2], settleDown: ['Let it settle', 'Keep the wings level. It comes down softly by itself', 'Keep the wings level. It comes down softly by itself', '', 2], deck: ['Fly it onto the deck', 'Don’t pull. Catch a wire', 'Don’t pull. Catch a wire', '', 2],
  brake: ['You are down! Brake', 'Press Brake until you stop', 'Hold B until you stop', 'brake', 2], keepLeft: ['Steer left', 'Back to the middle line', 'Tap A, back to the middle line', 'stick', 2], keepRight: ['Steer right', 'Back to the middle line', 'Tap D, back to the middle line', 'stick', 2],
  round: ['Go round and try again', 'Full power, and climb straight ahead. Every pilot does this', 'Hold Shift and S. Every pilot does this', 'power', 2], stop: ['You landed!', '', '', '', 0],
  airBrake: ['Still too fast', 'Turn Brake on until you reach {k} knots', 'Hold B until you reach {k} knots', 'brake', 1], brakeDown: ['Too high: use the air brake', 'Turn Brake on', 'Hold B', 'brake', 1], stretch: ['You are low. Fly straight there', 'Keep the wings level and the brake off', 'Keep the wings level and let go of B', '', 1],
  sink: ['Too high: go down', 'Power just under half', 'Tap Space: power just under half', 'power', 1], rise: ['Too low: go up', 'Power just over half', 'Tap Shift: power just over half', 'power', 1], ease: ['Slow down to {k} knots', 'Pull the stick towards you', 'Hold S', 'stick', 1], lean: ['Fly forward', 'Push the stick away from you', 'Hold W', 'stick', 1], hover: ['Stop above the runway', 'Pull the stick towards you until you hang still', 'Hold S until you hang still', 'stick', 2], lower: ['Now go down gently', 'Power just under half', 'Tap Space: power just under half', 'power', 2], settle: ['You are down! Power off', 'Slide the power to zero', 'Hold Space', 'power', 2],
};
/** The words for guide.now: { say, how, show, tone }. keys: a keyboard is used. flip: the stick works the other way. easy: the plane helps. */
export function words(now, keys, flip, easy) { const q = SAY[easy && now.key === 'flare' ? 'settleDown' : now.key] || SAY.good, put = t => t.replace('{k}', now.knots).replace('{p}', now.power); let how = put(q[keys ? 2 : 1]) || put(q[1]); if (flip) how = how.replace(/\b(Hold|Tap) ([WS])\b/, (_, a, b) => `${a} ${b === 'W' ? 'S' : 'W'}`).replace(/Push the stick away from you|Pull the stick towards you/, m => m[1] === 'u' && m[2] === 's' ? 'Pull the stick towards you' : 'Push the stick away from you'); return { say: put(q[0]), how, show: q[3], tone: q[4] }; }
