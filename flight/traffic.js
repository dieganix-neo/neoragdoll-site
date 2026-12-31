// Other planes in the sky. They fly between airfields on rails, so they cost next to nothing. No page here, so the tests can follow them.
import { curve, touchAt } from '/flight/guide.js?v=20261231011420';
import { turned, PLANES } from '/flight/physics.js?v=20261231011420';
import { landingEnd } from '/flight/tower.js?v=20261231011420';
const G = 9.81, D = Math.PI / 180, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const ROUTES = [['albatross', 'neo', 'pebble', 1150, 0], ['pelican', 'neo', 'coral', 620, 0], ['sparrow', 'button', 'paw', 430, 0], ['swift', 'coral', 'button', 380, 0], ['heron', 'paw', 'button', 340, 0], ['sparrow', 'snowpaw', 'pebble', 420, 0]];
/** One flight as pieces: roll, climb and cruise, come down, stop. */
class Trip {
  constructor([kind, from, to, high, loop], strips, height, wind) {
    const s = PLANES[kind], A = strips.find(q => q.id === from), B = strips.find(q => q.id === to), V = this.V = s.vref * 1.25, R = clamp(V * V / G / Math.tan(24 * D), 400, 3000), end = q => landingEnd(q, wind, height), e = end(A), f = end(B); this.kind = kind; this.legs = -s.wheels[1][1]; this.spec = s;
    const at = (q, e, m) => [q.x + Math.sin(q.heading) * e * m, q.z - Math.cos(q.heading) * e * m], H = A.heading + (e < 0 ? Math.PI : 0), K = B.heading + (f < 0 ? Math.PI : 0), up = A.length / 2 + 600, fin = B.length / 2 - touchAt(B) + 3200, start = at(A, e, 60 - A.length / 2), a = at(A, e, up), b = at(B, f, -fin); const parts = [[start, a, H, null]]; let p = a, h = H;
    if (loop) { const far = [A.x + Math.sin(H) * loop, A.z - Math.cos(H) * loop], c = curve(p, h, far, H + 2.2, R); parts.push([null, null, 0, c]); p = far; h = H + 2.2; } const c = curve(p, h, b, K, R); parts.push([null, null, 0, c]); const stop = at(B, f, touchAt(B) - B.length / 2 + Math.min(B.length * .55, 900)); parts.push([b, stop, K, null]);
    this.parts = parts.map(([u, v, h, c]) => c ? { long: c.long, at: c.at } : { long: Math.hypot(v[0] - u[0], v[1] - u[1]), at: m => [u[0] + Math.sin(h) * m, u[1] - Math.cos(h) * m, h, 0] }); this.long = this.parts.reduce((s, q) => s + q.long, 0); this.R = R;
    // Heights every 100 m: up at 5 degrees, down at 3, clear of the hills
    const n = this.n = Math.ceil(this.long / 100), y = this.y = new Float32Array(n + 1), lift = A.length * .42, down = this.long - (Math.min(B.length * .55, 900)), g = this.floor = i => { const [x, z] = this.path(i * this.long / n); return height(x, z); }; for (let i = 0; i <= n; i++) { const m = i * this.long / n; y[i] = Math.max(Math.min(high, A.y + Math.max(0, m - lift) * .1, B.y + Math.max(0, down - m) * .0524), 0); const clear = Math.min(160, (m - lift - 700) * .09, (down - 2300 - m) * .06); if (clear > 0) y[i] = Math.max(y[i], g(i) + clear); } const step = this.long / n; for (let i = n - 1; i >= 0; i--) if (i * step > lift) y[i] = Math.max(y[i], Math.min(y[i + 1] - step * .13, 1e9)); for (let i = 1; i <= n; i++) if (i * step < down) y[i] = Math.max(y[i], Math.min(y[i - 1] - step * .09, 1e9)); for (let i = 0; i <= n; i++) if (i * step <= lift) y[i] = A.y; else if (i * step >= down) y[i] = B.y; this.lift = lift; this.down = down;
    // Speed: gathers on the runway, slows before the next, stops
    this.speed = m => m < lift ? Math.max(3, Math.sqrt(m / lift) * s.vref * .72) : m > down ? Math.max(1.5, s.vref * .72 * Math.sqrt(Math.max(0, 1 - (m - down) / (this.long - down)))) : clamp(s.vref * .72 + Math.min((m - lift) * .02, (down - m) * .012), 0, V);
  }
  path(m) { for (const q of this.parts) { if (m <= q.long || q === this.parts.at(-1)) return q.at(Math.min(m, q.long)); m -= q.long; } }
}
export class Traffic {
  constructor(strips, height, wind = [0, 0]) { this.list = ROUTES.map((r, i) => { const t = new Trip(r, strips, height, wind); return { trip: t, kind: t.kind, m: t.long * ((i * .37 + .3) % .8), rest: 0, spec: t.spec, p: [0, 0, 0], q: [0, 0, 0, 1], spin: 0, gear: 1, bank: 0 }; }); this.ship = { shape: 'airship', p: [0, 0, 0], turn: 0, a: 0 }; this.tick(0); }
  /** you: your place. Nobody lands or takes off while you are close to that runway. */
  tick(dt, you) {
    for (const o of this.list) {
      const t = o.trip, near = you && Math.hypot(you[0] - o.p[0], you[2] - o.p[2]) < 1400 && Math.abs(you[1] - o.p[1]) < 120; if (o.rest > 0) { o.rest -= dt; if (o.rest <= 0 && !near) o.m = 0; else if (o.rest <= 0) o.rest = 5; } else { o.v = t.speed(o.m); o.m += o.v * dt; if (o.m >= t.long - 2) { o.rest = 45; } } o.hidden = o.rest > 0;
      const [x, z, h, bend] = t.path(o.m), k = clamp(o.m / t.long * t.n, 0, t.n - .001), i = k | 0, y = t.y[i] + (t.y[i + 1] - t.y[i]) * (k - i), rise = Math.atan((t.y[i + 1] - t.y[i]) / (t.long / t.n)); o.bank += ((bend || 0) * 24 * D - o.bank) * Math.min(1, dt * .8); o.nose = (o.nose || 0) + (rise - (o.nose || 0)) * Math.min(1, dt); o.heading = h; o.p = [x, y + t.legs - .05, z]; o.q = turned(h, o.nose + (o.m > t.lift && o.m < t.down ? .03 : 0), o.bank); o.spin += 26 * dt; o.gear = y - t.y[0] < 60 && o.m < t.lift + 900 || o.m > t.down - 2200 ? 1 : 0;
    }
    const s = this.ship; s.a += dt * 11 / 3400; s.p = [600 + Math.cos(s.a) * 3400, 560 + Math.sin(s.a * 3) * 30, 1900 + Math.sin(s.a) * 3400]; s.turn = Math.PI - s.a; s.heading = Math.atan2(-Math.sin(s.a), -Math.cos(s.a));
  }
}
