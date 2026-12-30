// The start screen: what it says, and the film behind it. Each shot follows the plane past one of the best places.
import { PLANES, KNOT, turned } from '/flight/physics.js?v=20261230020032';
import { NEED } from '/flight/ports.js?v=20261230020032';
const D = Math.PI / 180, mix = (a, b, k) => a + (b - a) * k, P = { back: 'M15 5l-7 7 7 7', cog: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4.5v5M8 14.5v5', help: 'M9 9a3 3 0 1 1 4.6 2.5c-1 .7-1.6 1.2-1.6 2.5M12 17.5v.1', friends: 'M9 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 9 11M3 19c.4-3.4 2.700-5 6-5s5.600 1.600 6 5M16 5a3 3 0 0 1 0 5.800M17.500 14.300c2.100.6 3.300 2.200 3.500 4.700' };
export const icon = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[k]}"/></svg>`;
/** The bar along the top of every tab. */
export const top = (modes, mode, crew) => `<header class="top"><a class="home" href="/tools" aria-label="Back to All Apps">${icon('back')}</a><span class="gap"></span><nav aria-label="What to fly">${modes.map(([k, t]) => `<button data-set="mode" data-value="${k}" aria-pressed="${k === mode}">${t}</button>`).join('')}</nav><button class="tool" data-do="friends" aria-label="Fly with a friend">${crew ? `${crew} aboard` : icon('friends')}</button><button class="tool" data-do="help" aria-label="How to fly">${icon('help')}</button><button class="tool" data-do="settings" aria-label="Settings">${icon('cog')}</button></header>`;
export const specs = k => { const s = PLANES[k], n = NEED[k], v = Math.round(s.never * KNOT / 5) * 5, row = (t, k, w) => `<div>${t}<i style="--v:${Math.round(Math.min(1, k) * 100)}%"></i><b>${w}</b></div>`; return `<div class="specs">${row('Top speed', v / 700, `${v} knots`)}${row('Runway', (n || 0) / 1500, s.rotor ? 'None' : `${n} m`)}${row('Turning', s.turn ? s.turn / Math.max(...Object.values(PLANES).map(p => p.turn || 0)) : .5, s.rotor ? 'On the spot' : s.group === 'Big' ? 'Heavy' : s.vref > 60 ? 'Sharp' : 'Easy')}${row('Fuel', (s.minutes || 0) / 40, s.winch ? 'No engine' : `${s.minutes} min`)}</div>`; };
export const short = k => { const s = PLANES[k]; return s.rotor ? 'Helicopter' : s.winch ? 'Glider' : s.floats ? 'Seaplane' : s.group === 'Jets' ? 'Jet' : s.group === 'Big' ? 'Big plane' : 'Propeller plane'; };
/** place: where the plane is halfway through; h: its heading; y: height; from, to: the camera's angle round the plane (0 is behind); up: its height; far: distance. */
const SHOTS = [
  { place: [-7700, -7500], h: 146, y: 26, from: 158, to: 196, up: .16, far: 1.05, late: -.6 },
  { place: [3300, -300], h: 62, y: 330, from: 24, to: -14, up: .3, far: 1.1 },
  { place: [-3300, -4300], h: 100, y: 1400, from: 118, to: 74, up: .1, far: 1.05 },
  { place: [7760, -760], h: 122, y: 62, from: 32, to: -8, up: .16, far: 1.1 },
  { place: [11000, 11900], h: 28, y: 95, from: 62, to: 20, up: .45, far: 1.1 },
  { place: [-3420, 480], h: 72, y: 130, from: -30, to: 12, up: .26, far: 1.05 },
  { place: [-10350, -9900], h: 60, y: 420, from: 140, to: 96, up: .14, far: 1 },
  { place: [6560, 500], h: 2, y: 80, from: 40, to: 4, up: .22, far: 1.1 },
];
export const LONG = 12;
export class Show {
  constructor(height) { this.height = height; this.n = 0; this.t = 0; }
  next(n = this.n + 1) { this.n = n % SHOTS.length; this.t = 0; }
  /** Moves the plane along its line. */
  place(a, dt) {
    this.t += dt; const s = SHOTS[this.n], h = s.h * D, v = Math.min(a.spec.vref * 1.05, 70), m = (this.t - LONG / 2) * v + (s.late || 0) * 60, x = s.place[0] + Math.sin(h) * m, z = s.place[1] - Math.cos(h) * m; if (this.low === undefined || this.of !== this.n) { this.of = this.n; this.low = s.y; for (let d = -LONG / 2 * v; d < LONG * .6 * v; d += 40) this.low = Math.max(this.low, this.height(s.place[0] + Math.sin(h) * d, s.place[1] - Math.cos(h) * d) + a.spec.cam * 1.1); }
    a.p = [x, this.low + Math.sin(this.t * .5) * a.spec.cam * .03, z]; a.q = turned(h + Math.sin(this.t * .3) * .02, .035, Math.sin(this.t * .42 + 1) * .1); a.v = [Math.sin(h) * v, 0, -Math.cos(h) * v]; a.speed = v; a.ground = false; a.wheels = 0; a.engine = a.throttle = .55; a.gear = a.spec.folds ? 0 : 1; a.flap = a.flaps = 0; a.spin += dt * 26;
  }
  /** Where the camera is and which way it looks. wide: a lying screen has the words on the left. */
  aim(a, wide) {
    const s = SHOTS[this.n], k = this.t / LONG, h = s.h * D, g = (mix(s.from, s.to, k)) * D, far = a.spec.cam * s.far * mix(1, .92, k) * (wide ? 1 : 1.35), b = h + Math.PI + g, p = [a.p[0] + Math.sin(b) * far, a.p[1] + a.spec.cam * s.up, a.p[2] - Math.cos(b) * far]; p[1] = Math.max(p[1], this.height(p[0], p[2]) + 3); let d = a.p.map((v, i) => v - p[i]); const l = Math.hypot(...d); d = d.map(v => v / l); const r = [-d[2], 0, d[0]], e = Math.hypot(...r); return { p, dir: d.map((v, i) => v - r[i] / e * (wide ? .2 : 0) - (i === 1 ? wide ? .0 : .06 : 0)) };
  }
}
