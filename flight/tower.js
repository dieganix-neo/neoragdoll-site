// The voice on the radio. It watches a flight and says what a control tower would. No page here, so the tests can check it.
import { along } from '/flight/ports.js?v=20261231011420';
const D = Math.PI / 180, two = n => String(n).padStart(2, '0'), three = n => String((Math.round(n) + 359) % 360 + 1).padStart(3, '0');
/** The end of a strip to come in from: 1 or -1. Into the wind, unless a hill is in the way. */
export function landingEnd(s, wind, height) {
  if (s.deck) return 1; const score = e => { const c = Math.sin(s.heading) * e, n = -Math.cos(s.heading) * e; let hill = 0; for (let d = 300; d < 2600; d += 230) { const x = s.x - c * (s.length / 2 + d), z = s.z - n * (s.length / 2 + d); hill = Math.max(hill, (height(x, z) - s.y - 12) / d); } return -(wind[0] * c + wind[1] * n) - Math.max(0, hill - .035) * 260; };
  return score(1) >= score(-1) ? 1 : -1;
}
export const runway = (s, end) => two(Math.round(((s.heading / D + (end < 0 ? 180 : 0)) % 360) / 10) || 36);
const lane = (s, end) => s.water ? `water ${runway(s, end)}` : s.deck ? 'the deck' : `runway ${runway(s, end)}`;
/** Where to aim: first a point on the way in, then the runway itself. */
export function aim(s, end, p, height, straight) {
  const c = Math.sin(s.heading) * end, n = -Math.cos(s.heading) * end, dx = p[0] - s.x, dz = p[2] - s.z, l = dx * c + dz * n + s.length / 2, r = -dx * n + dz * c, down = s.deck ? 45 : Math.min(180, s.length * .25), near = [s.x + c * (down - s.length / 2), s.y, s.z + n * (down - s.length / 2)];
  if (straight || l > -2600 && l < s.length && Math.abs(r) < 160 + Math.max(0, -l) * .22) return { p: near, word: s.water ? 'Dock' : s.deck ? 'Deck' : 'Runway', final: true };
  const out = s.length / 2 + 2300, x = s.x - c * out, z = s.z - n * out; return { p: [x, Math.max(s.y + 2300 * Math.tan(4 * D), height(x, z) + 90), z], word: 'Approach', final: false };
}
export class Tower {
  constructor(strips, wind, height, call) { Object.assign(this, { strips, wind, height, call }); this.said = {}; this.quiet = 0; this.ends = new Map(); }
  end(s) { if (!this.ends.has(s)) this.ends.set(s, landingEnd(s, this.wind, this.height)); return this.ends.get(s); }
  name(s) { return s.deck ? 'Carrier' : `${s.name.split(' ')[0]} ${s.water ? 'Harbour' : 'Tower'}`; }
  get air() { const V = Math.hypot(...this.wind); return V < 2 ? 'wind calm' : `wind ${three(Math.atan2(-this.wind[0], this.wind[1]) / D)} at ${Math.round(V * 1.944)} knots`; }
  once(key, s, text) { if (this.said[key]) return null; this.said[key] = true; this.quiet = 6; return { from: this.name(s), text: `${this.call}, ${text}` }; }
  /** o: { to: where the flight is going or null, up: metres above the ground, down: true when it stopped on a strip }. Says one thing, or null. */
  update(dt, a, o) {
    this.quiet -= dt; if (this.quiet > 0) return null; const at = this.strips.find(s => { const [l, r] = along(s, a.p[0], a.p[2]); return Math.abs(l) < s.length / 2 + 40 && Math.abs(r) < s.width / 2 + 40; }), H = ((Math.atan2(a.v[0], -a.v[2]) / D) + 360) % 360;
    if (a.ground && at && !this.flew) { this.home = at; const f = [Math.sin(at.heading), -Math.cos(at.heading)], face = a.face ? (a.face[0] * f[0] + a.face[2] * f[1] < 0 ? -1 : 1) : 1; return this.once('go', at, a.spec.rotor ? `${this.air}. Cleared for take-off, any direction.` : at.deck ? `${this.air}. Catapult ready. Full power when you are.` : `${this.air}. ${lane(at, face)[0].toUpperCase() + lane(at, face).slice(1)}, cleared for take-off.`); }
    if (!a.ground && o.up > 70 && this.home && !this.flew) { this.flew = true; if (o.to && o.to !== this.home) { const h = Math.atan2(o.to.x - a.p[0], a.p[2] - o.to.z) / D, turn = (h - H + 540) % 360 - 180; return this.once('off', this.home, `${Math.abs(turn) < 15 ? 'fly' : `turn ${turn < 0 ? 'left' : 'right'}`} heading ${three(h)} for ${o.to.name}. Have a good flight.`); } return this.once('off', this.home, 'you are clear to fly as you like.'); }
    if (!a.ground) this.flew = true; if (!this.flew) return null;
    let s = o.to; if (!s) { let d = 5200; for (const q of this.strips) { const e = Math.hypot(a.p[0] - q.x, a.p[2] - q.z), to = Math.atan2(q.x - a.p[0], a.p[2] - q.z) / D, off = Math.abs((to - H + 540) % 360 - 180); if (e < d && off < 35 && o.up < 900 && (q.water ? a.spec.floats : !q.deck || a.spec.vref > 40)) { d = e; s = q; } } }
    if (a.ground && at) { const w = this.once('down' + at.id, at, at.deck ? 'welcome aboard.' : at.water ? 'welcome. Mind the boats.' : 'welcome. Leave the runway when you can.'); if (w) this.said['in' + at.id] = this.said['clear' + at.id] = this.said['around' + at.id] = false; return w; }
    if (!s || a.ground) return null; const end = this.end(s), d = Math.hypot(a.p[0] - s.x, a.p[2] - s.z), g = aim(s, end, a.p, this.height, a.spec.rotor);
    if (d > 9000 && this.said['in' + s.id]) this.said['in' + s.id] = this.said['clear' + s.id] = this.said['down' + s.id] = false;
    if (d < 6500 && !this.said['in' + s.id]) { this.said['down' + s.id] = false; return this.once('in' + s.id, s, `${this.air}. ${a.spec.rotor ? 'Come straight in' : `Expect ${lane(s, end)}`}${s.deck ? '. Aim for the wires at the near end' : a.spec.rotor ? '' : `. Come down to ${Math.round((s.y + 240) * 3.28 / 100) * 100} feet`}.`); }
    const [l] = along(s, a.p[0], a.p[2]), out = -l * end - s.length / 2, facing = Math.cos(H * D - s.heading) * end;
    if (this.said['in' + s.id] && g.final && !a.spec.rotor && out > 250 && out < 2300 && facing > .85) {
      if (out < 750) { const bad = a.spec.folds && a.gear < .5 ? 'your wheels are up' : a.p[1] - s.y > out * .16 + 45 ? 'you are too high' : a.speed > a.spec.vref * 1.45 ? 'you are too fast' : ''; if (bad) { this.said['clear' + s.id] = false; return this.once('around' + s.id, s, `${bad}. Go around and try again.`); } return null; }
      this.said['around' + s.id] = false; return this.once('clear' + s.id, s, `cleared to land, ${lane(s, end)}.${a.spec.folds && a.gear < .5 ? ' Check your wheels.' : ''}`);
    }
    return null;
  }
}
/** Digits one by one, so a voice reads them like a pilot. */
export const spoken = t => t.replace(/\b(heading|wind|runway|water) (\d+)/gi, (_, w, n) => `${w} ${n.split('').join(' ')}`).replace(/\b0\b/g, 'zero');
