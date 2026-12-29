// The car, made from cross-sections like a boat's hull: every slice from tail to nose says how wide and high it is there.
import * as T from '/vendor/three-racing.js?v=20261229162844';
import { Pot, dress } from '/racing/world.js?v=20261229162844';
import { creased as smoothed } from '/racing/plants.js?v=20261229162844';

const ease = (a, b, v) => { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); }, mix = (a, b, f) => a + (b - a) * f;
const curve = pts => z => { let i = 0; while (i < pts.length - 2 && z > pts[i + 1][0]) i++; const [a, y1] = pts[i], [b, y2] = pts[i + 1]; return mix(y1, y2, ease(a, b, z)); };
const R = .345, HAIR = '#0d0f14', GREY = '#23272f', WHITE = '#ffffff';
const both = f => { f(1); f(-1); };
const disc = (p, x, y, z, r, k = WHITE, l = .05) => p.rod([x, y, z], [x, y, z + l], r, k, 14, r);
// A rounded box, for mirrors, seats and helmets: the smaller fat is, the squarer
const pod = (p, x, y, z, w, h, l, k = WHITE, fat = .55, n = 12, m = 7) => {
  const sq = v => Math.sign(v) * Math.abs(v) ** fat, P = (i, j) => { const a = i / n * 6.2832, b = (j / m - .5) * Math.PI, c = j === 0 || j === m ? 0 : sq(Math.cos(b)); return [x + sq(Math.cos(a)) * c * w / 2, y + sq(Math.sin(b)) * h / 2, z + sq(Math.sin(a)) * c * l / 2]; };
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { if (j) p.tri(P(i, j), P(i + 1, j + 1), P(i + 1, j), k); if (j < m - 1) p.tri(P(i, j), P(i, j + 1), P(i + 1, j + 1), k); }
};
// A wing with a real section, thick in front and thin behind, tipped up at the back. z is its middle.
const foil = (p, y, z, wide, chord, k = WHITE, tip = .07) => {
  const sec = [[.5, 0], [.44, .1], [.2, .15], [-.15, .1], [-.5, 0], [-.15, -.02], [.2, -.06], [.44, -.07]].map(([a, b]) => [y + b * chord * .62 + tip * (.5 - a) ** 2, z + a * chord]), W = wide / 2;
  for (let i = 0; i < 8; i++) { const [y0, z0] = sec[i], [y1, z1] = sec[(i + 1) % 8]; p.quad([W, y0, z0], [-W, y0, z0], [-W, y1, z1], [W, y1, z1], k); if (i > 0 && i < 7) for (const s of [1, -1]) { const a = [s * W, ...sec[0]], b = [s * W, y0, z0], c = [s * W, y1, z1]; s > 0 ? p.tri(a, b, c, k) : p.tri(a, c, b, k); } }
};
const mirror = ({ wing, d }, s, x, y, z, w = .2, h = .13) => { pod(wing, s * x, y, z, w, h, .15); d.box(s * x, y - h * .36, z - .078, w * .78, h * .72, .012, 0, '#9fb4c8'); };
// Every body: ends (tail, nose), axles, wheel size, and curves along its length. deck: top of the body, half: half its width,
// door: back, front, bottom and top of the gap round it. bonnet: where it starts and ends, half its width. seat: where the driver sits.
// crown: how far the wings rise over the wheels, roof: the glass and roof over it. trim adds what isn't a curve.
export const SHAPES = {
  gt: { door: [-.62, .66, .3, .8], bonnet: [1.12, 2.02, .56], seat: -0.12, ends: [-2.2, 2.24], axles: [-1.32, 1.36], r: R, tread: 1, track: .84, pipes: [.16, -.16, .4],
    deck: [[-2.2, .86], [-1.9, .93], [-1.2, .95], [-.5, .9], [.6, .82], [1.4, .7], [2, .52], [2.24, .42]],
    half: [[-2.2, .84], [-1.75, .97], [-1.3, 1], [-.3, .92], [.6, .92], [1.35, .97], [1.9, .88], [2.24, .66]],
    crown: [[-2.2, .02], [-1.3, .07], [-.4, 0], [.9, .02], [1.36, .09], [1.9, .05], [2.24, .01]],
    roof: [[-1.75, .9], [-1.2, 1.06], [-.55, 1.22], [-.05, 1.255], [.3, 1.2], [1.06, .8]], glass: [-1.72, 1.06], lid: [-.72, .2], tuck: [.72, .86], foot: .77, top: .5,
    trim({ d, wing, head, tail, on }) {
      const k = HAIR, g = GREY;
    d.box(0, .13, 0, 1.62, .1, 3.2, 0, k); d.box(0, .15, 2.08, 1.5, .05, .5, 0, k); for (const s of [1, -1]) { d.box(s * .93, .15, .02, .1, .1, 1.7, 0, k); d.box(s * .8, .16, 2.1, .06, .2, .42, 0, k); d.rod([s * .9, .92, .62], [s * 1.02, .97, .6], .022, k); d.box(s * .58, .98, -1.98, .05, .34, .2, 0, g); d.box(s * .92, 1.24, -2.06, .035, .24, .46, 0, k); d.box(s * .47, .16, -2.1, .035, .24, .4, 0, k); d.box(s * .94, .55, -.62, .06, .2, .42, 0, k); }
  d.box(0, .3, -2.15, 1.5, .24, .1, 0, k); d.box(0, .28, 2.1, .7, .13, .12, 0, k); for (const s of [.16, -.16]) d.rod([s, .4, -2.12], [s, .4, -2.29], .062, '#5a606c', 12, .066);
  d.box(0, .56, -2.225, .46, .13, .03, 0, '#f2c200'); for (const y of [.42, .5, .62, .7]) for (const s of [1, -1]) d.box(s * .53, y, -2.21, .5, .02, .02, 0, g);
  for (let i = 0; i < 4; i++) d.box(0, .985 + i * .024 - .05, -1.34 - i * .11, .7 - i * .05, .03, .05, 0, k);
      foil(wing, 1.34, -2.06, 1.84, .42); both(s => mirror({ wing, d }, s, 1.06, 1, .6));
      both(s => { const at = (x, z) => on(x, z, s), q = [at(.4, 2.1), at(.72, 1.98), at(.74, 1.84), at(.42, 2.0)]; head.quad(...(s > 0 ? q : q.reverse()), WHITE); tail.box(s * .8, .74, -2.21, .1, .1, .06, 0, WHITE); });
      tail.box(0, .775, -2.215, 1.62, .034, .05, 0, WHITE);
    } },
  // A long bonnet, a short fast back and a wide stance
  brute: { door: [-.62, .78, .32, .84], bonnet: [.86, 2.2, .7], seat: -0.2, ends: [-2.25, 2.3], axles: [-1.32, 1.42], r: .36, tread: 1.12, track: .85, pipes: [.55, -.55, .3], shoulder: [.36, .7, .88, .97], arch: 1,
    deck: [[-2.25, .98], [-1.9, 1], [-1, .98], [.4, .94], [1.5, .91], [2.1, .86], [2.3, .8]],
    half: [[-2.25, .9], [-1.4, 1.01], [-.1, .95], [1.42, 1], [2.05, .95], [2.3, .87]],
    crown: [[-2.25, 0], [-1.35, .05], [-.4, 0], [.9, 0], [1.42, .03], [2.3, 0]],
    roof: [[-1.95, .96], [-1.1, 1.24], [-.55, 1.35], [-.1, 1.37], [.12, 1.33], [.82, .92]], glass: [-1.92, .82], lid: [-.95, .1], tuck: [.86, .92], foot: .8, top: .56,
    trim({ d, wing, head, tail }) {
      d.box(0, .16, 0, 1.6, .1, 3.3, 0, HAIR); d.box(0, .24, 2.26, 1.72, .07, .22, 0, HAIR); d.box(0, .3, -2.2, 1.6, .16, .12, 0, HAIR); d.box(0, .5, -2.27, .46, .13, .03, 0, '#f2c200');
      for (const y of [.5, .57, .64, .71]) d.box(0, y, 2.31, 1.06, .02, .03, 0, '#565d69');
      both(s => { d.box(s * .95, .2, .05, .12, .11, 1.9, 0, HAIR); d.rod([s * .88, 1.02, .42], [s * 1.04, 1.07, .4], .024, HAIR); d.rod([s * .55, .3, -2.2], [s * .55, .3, -2.36], .07, '#8b919d', 12, .075); disc(d, s * .7, .62, 2.275, .14, '#9aa2b0'); disc(d, s * .7, .62, 2.285, .122, HAIR); pod(head, s * .7, .62, 2.335, .13, .13, .06, WHITE, 1); for (let i = 0; i < 16; i++) { const P = q => [s * .7 + Math.cos(q / 16 * 6.2832) * .102, .62 + Math.sin(q / 16 * 6.2832) * .102, 2.342]; head.rod(P(i), P(i + 1), .009, WHITE, 4); } for (const x of [.42, .57, .72]) tail.box(s * x, .78, -2.26, .1, .17, .05, 0, WHITE);
        mirror({ wing, d }, s, 1.06, 1.12, .38); d.box(s * .22, 1.04, 1.02, .16, .05, .5, 0, HAIR); });
      wing.box(0, .985, 1.05, .74, .11, .9, 0, WHITE); d.box(0, .99, 1.51, .6, .06, .03, 0, HAIR); foil(wing, 1.0, -2.08, 1.7, .34, WHITE, .14); d.box(0, .95, -2.1, 1.5, .06, .12, 0, HAIR);
    } },
  // Small, tall and eager, with lamps for a forest at night
  hopper: { door: [-.42, .78, .36, .86], bonnet: [1, 1.9, .66], seat: -0.12, ends: [-1.92, 2], axles: [-1.2, 1.26], r: .35, tread: 1, track: .81, pipes: [.42, .42, .3], shoulder: [.36, .68, .87, .97], tailPaint: true, arch: 1,
    deck: [[-1.92, .93], [-1.5, .98], [-.3, .95], [.6, .92], [1.3, .85], [1.8, .74], [2, .62]],
    half: [[-1.92, .86], [-1.2, .97], [-.2, .9], [.5, .9], [1.26, .97], [1.75, .89], [2, .74]],
    crown: [[-1.92, 0], [-1.2, .04], [-.4, 0], [.8, .01], [1.26, .06], [2, 0]],
    roof: [[-1.92, .94], [-1.6, 1.36], [-1.05, 1.49], [-.3, 1.51], [.05, 1.46], [1, .88]], glass: [-1.9, 1], lid: [-1.5, .02], tuck: [.93, .92], foot: .8, top: .62,
    trim({ d, wing, head, tail }) {
      d.box(0, .18, 0, 1.56, .1, 2.9, 0, HAIR); d.box(0, .24, 1.96, 1.44, .08, .2, 0, HAIR); d.box(0, .33, -1.92, 1.5, .24, .1, 0, HAIR); d.box(0, .62, -1.94, .46, .13, .03, 0, '#f2c200'); d.box(0, .5, 2.01, .86, .16, .03, 0, HAIR);
      both(s => { d.box(s * .9, .22, .03, .1, .1, 1.7, 0, HAIR); d.box(s * .84, .22, -1.64, .26, .26, .02, 0, '#c22a2a'); d.box(s * .84, .22, .82, .26, .22, .02, 0, '#c22a2a'); d.rod([s * .86, 1, .58], [s * 1, 1.05, .56], .022, HAIR); mirror({ wing, d }, s, 1.03, 1.1, .54);
        pod(d, s * .69, .72, 1.9, .34, .17, .2, HAIR, .6); pod(head, s * .74, .72, 1.965, .1, .1, .1, WHITE, 1); pod(head, s * .61, .72, 1.985, .1, .1, .08, WHITE, 1); head.box(s * .67, .642, 1.985, .24, .014, .03, s * .3, WHITE); tail.box(s * .72, .84, -1.92, .13, .3, .06, 0, WHITE); for (const x of [.17, .42]) { disc(d, s * x, .8, 1.98, .115, HAIR, .07); pod(head, s * x, .8, 2.05, .185, .185, .05, WHITE, 1); d.box(s * x, .795, 2.074, .2, .01, .012, 0, HAIR); d.box(s * x, .705, 2.074, .01, .19, .012, 0, HAIR); } });
      d.rod([.42, .3, -1.9], [.42, .3, -2.04], .075, '#5a606c', 12, .08); foil(wing, 1.42, -1.8, 1.3, .44, WHITE, .03); d.box(0, 1.48, -.95, .3, .07, .34, 0, HAIR); d.box(0, .73, 1.95, 1.06, .03, .06, 0, HAIR);
    } },
  // As low as it goes: a teardrop cabin, a fin and a wing on stilts
  arrow: { door: [-.36, .86, .24, .64], bonnet: [1.5, 2.2, .5], seat: 0.24, ends: [-2.36, 2.38], axles: [-1.36, 1.4], r: .35, tread: 1.1, track: .87, pipes: [0, 0, .55], tight: .04,
    deck: [[-2.36, .74], [-1.8, .82], [-1.1, .84], [-.2, .74], [.7, .68], [1.4, .66], [1.95, .47], [2.38, .33]],
    half: [[-2.36, .9], [-1.36, 1.03], [-.35, .84], [.5, .88], [1.4, 1.02], [2, .95], [2.38, .74]],
    crown: [[-2.36, .02], [-1.36, .1], [-.5, 0], [.7, .02], [1.4, .13], [1.95, .06], [2.38, 0]],
    roof: [[-1.7, .8], [-.9, .98], [-.1, 1.1], [.3, 1.12], [.6, 1.06], [1.45, .6]], glass: [-1.68, 1.42], lid: [-.55, .45], tuck: [.42, .72], foot: .66, top: .4,
    trim({ d, wing, head, tail, on }) {
      d.box(0, .12, 0, 1.6, .08, 3.6, 0, HAIR); d.box(0, .15, 2.24, 1.8, .04, .42, 0, HAIR); d.box(0, .34, -2.32, 1.6, .26, .1, 0, HAIR); d.box(0, .52, -2.385, .46, .12, .03, 0, '#f2c200'); d.box(0, .8, -1.45, .03, .32, 1.1, 0, HAIR);
      both(s => { d.box(s * .9, .17, 0, .14, .12, 1.7, 0, HAIR); d.box(s * .9, .5, -.55, .1, .26, .5, 0, HAIR); d.rod([s * .74, .84, .72], [s * .98, .92, .7], .018, HAIR); pod(d, s * .96, .97, .68, .17, .1, .13, HAIR); d.box(s * .96, .935, .61, .13, .07, .012, 0, '#9fb4c8'); d.box(s * .42, .78, -2.12, .04, .42, .16, 0, GREY); d.box(s * .97, 1.05, -2.2, .03, .26, .5, 0, HAIR); for (const x of [.35, .6]) d.box(s * x, .22, -2.3, .03, .22, .4, 0, HAIR);
        const at = (x, z) => on(x, z, s), q = [at(.5, 2.2), at(.84, 1.86), at(.8, 1.72), at(.46, 2.12)]; head.quad(...(s > 0 ? q : q.reverse()), WHITE); tail.box(s * .86, .66, -2.36, .04, .2, .06, 0, WHITE); });
      d.rod([0, .55, -2.3], [0, .55, -2.44], .1, '#5a606c', 14, .11); foil(wing, 1.2, -2.2, 1.92, .44); tail.box(0, .72, -2.37, 1.7, .028, .05, 0, WHITE);
    } },
  // The little electric one with the black bonnet, tall thin wheels and a window line that dips by the back seats
  i3: { door: [-.28, .82, .36, .9], bonnet: [1.14, 1.88, .62], seat: 0.02, ends: [-1.98, 2], axles: [-1.3, 1.32], r: .375, tread: .72, track: .8, pipes: [], shoulder: [.38, .72, .9, .98], arch: 1, black: true,
    deck: [[-1.98, 1], [-1.45, 1.04], [-.95, .93], [-.45, .9], [-.1, 1], [.7, 1], [1.35, .95], [1.8, .85], [2, .74]],
    half: [[-1.98, .82], [-1.5, .9], [-.3, .89], [.7, .89], [1.4, .89], [1.8, .83], [2, .68]],
    crown: [[-1.98, 0], [2, 0]],
    roof: [[-1.96, 1.02], [-1.72, 1.5], [-1.2, 1.63], [-.4, 1.67], [.1, 1.61], [1.12, .97]], glass: [-1.94, 1.12], lid: [-1.62, .06], tuck: [.95, .92], foot: .8, top: .64,
    trim({ d, wing, head, tail }) {
      d.box(0, .2, 0, 1.5, .1, 3, 0, HAIR); d.box(0, .3, 1.95, 1.3, .16, .14, 0, HAIR); d.box(0, .36, -1.95, 1.5, .24, .12, 0, HAIR); d.box(0, .52, -2, .46, .13, .03, 0, '#f2c200'); foil(d, 1.52, -1.78, 1.12, .38, HAIR, .03); d.box(0, .5, 2.01, .46, .11, .02, 0, '#e8ebf0');
      both(s => { d.box(s * .87, .25, 0, .08, .12, 1.8, 0, HAIR); d.box(s * .885, .3, 0, .06, .03, 1.7, 0, '#2f8fe0'); d.rod([s * .86, 1.05, .72], [s * .98, 1.09, .7], .022, HAIR); mirror({ wing, d }, s, 1.01, 1.17, .68, .19, .14);
        // The two closed grilles with their blue edge
        for (const [w, h, z, k] of [[.31, .2, 1.985, '#2f8fe0'], [.27, .16, 1.995, HAIR]]) d.box(s * .175, .67, z, w, h, .05, 0, k);
        // Lights shaped like a U, in front and on the black glass at the back
        for (const [x, y, w, h] of [[.55, .7, .035, .15], [.75, .7, .035, .15], [.65, .635, .235, .035]]) head.box(s * x, y, 1.93 - (x - .55) * .42, w, h, .07, s * .4, WHITE); pod(d, s * .655, .755, 1.87, .33, .23, .17, HAIR, .5); pod(head, s * .65, .755, 1.945, .075, .075, .07, WHITE, 1);
        for (const [x, y, w, h] of [[.47, .86, .035, .2], [.72, .86, .035, .2], [.595, .775, .285, .035]]) tail.box(s * x, y, -1.99, w, h, .05, 0, WHITE); });
    } },
};

// Smooth where the surface flows, sharp where it folds
function creased(pos, angle, colours) {
  const n = pos.length / 9, fn = [], at = new Map(), key = i => `${Math.round(pos[i * 3] * 2e3)},${Math.round(pos[i * 3 + 1] * 2e3)},${Math.round(pos[i * 3 + 2] * 2e3)}`, a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  for (let f = 0; f < n; f++) { a.fromArray(pos, f * 9); b.fromArray(pos, f * 9 + 3).sub(a); c.fromArray(pos, f * 9 + 6).sub(a); const v = b.clone().cross(c), l = v.length(); fn.push([v.clone().normalize(), l]); for (let k = 0; k < 3; k++) { const q = key(f * 3 + k); (at.get(q) || at.set(q, []).get(q)).push(f); } }
  const N = new Float32Array(pos.length), lim = Math.cos(angle); for (let f = 0; f < n; f++) for (let k = 0; k < 3; k++) { const s = new T.Vector3(); for (const g of at.get(key(f * 3 + k))) if (fn[g][0].dot(fn[f][0]) > lim) s.addScaledVector(fn[g][0], fn[g][1]); s.normalize().toArray(N, (f * 3 + k) * 3); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); if (colours) g.setAttribute('color', new T.BufferAttribute(new Float32Array(colours), 3)); return g;
}
// slices: [z, [[x, y], ...] for one half from the middle of the top round to the bottom]. Mirrored, and closed at both ends.
function hull(slices, colour, tail = ENDS, nose = ENDS) {
  const P = [], K = [], tri = (a, b, c, k) => { P.push(...a, ...b, ...c); if (K) for (let i = 0; i < 3; i++) K.push(...k); };
  const full = slices.map(([z, h]) => [...h.map(([x, y]) => [x, y, z]), ...h.slice().reverse().map(([x, y]) => [-x, y, z])]);
  for (let i = 0; i < full.length - 1; i++) for (let j = 0; j < full[i].length - 1; j++) { const a = full[i][j], b = full[i][j + 1], c = full[i + 1][j + 1], d = full[i + 1][j], k = colour ? colour(j, full[i].length, a[2]) : [1, 1, 1]; tri(a, c, b, k); tri(a, d, c, k); }
  for (const [e, s] of [[full[0], 1], [full.at(-1), -1]]) { const m = e.reduce((q, p) => [q[0] + p[0] / e.length, q[1] + p[1] / e.length, p[2]], [0, 0, 0]); for (let j = 0; j < e.length; j++) { const a = e[j], b = e[(j + 1) % e.length]; s > 0 ? tri(m, a, b, tail) : tri(m, b, a, nose); } }
  return [P, K];
}
const ENDS = [.018, .02, .026], ONES = () => [1, 1, 1];   // the flat tail and nose are black
const parts = {}, DARK = [.045, .05, .06];
function build(S) {
  const [deck, half, crown, roof] = [S.deck, S.half, S.crown, S.roof].map(curve), [z0, z1] = S.ends, [a0, a1, a2, a3] = S.shoulder || [.34, .62, .8, .94], r = S.r + .075;
  // Slices close together where the arches are
  let zs = Array.from({ length: 65 }, (_, q) => z0 + q / 64 * (z1 - z0)); for (const a of S.axles) { zs = zs.filter(z => Math.abs(z - a) > r + .06); for (let q = 0; q <= 22; q++) zs.push(a - Math.cos(q / 22 * Math.PI) * r); zs.push(a - r - .004, a + r + .004, a - r - .05, a + r + .05); }
  zs = zs.filter(z => z >= z0 && z <= z1).sort((a, b) => a - b).filter((z, i, l) => !i || z - l[i - 1] > .0015);
  // Twice as many points round the section, on a curve through the ones given
  const soft = h => h.flatMap((p, i) => { if (i === h.length - 1) return [p]; const a = h[Math.max(0, i - 1)], b = h[i + 1], c = h[Math.min(h.length - 1, i + 2)]; return [p, [0, 1].map(k => (9 * (p[k] + b[k]) - a[k] - c[k]) / 16)]; });
  const section = z => {
    const h = deck(z), up = crown(z), w = half(z); let sill = mix(.2, .24, ease(z1 - .64, z1 - .04, z)) + ease(z0 + .45, z0, z) * .16, lip = 0;
    for (const a of S.axles) { const d = Math.abs(z - a); if (d <= r) sill = Math.max(sill, S.r + Math.sqrt(Math.max(0, r * r - d * d))); lip = Math.max(lip, ease(r + .16, r - .02, d)); }
    const top = Math.max(h, sill + (S.tight || .1)), mid = Math.max(sill + .02, top * .62), f = lip * .028;
    return soft([[0, top + .015], [w * a0, top + .01], [w * a1, top - .012], [w * a2, top + up - (S.arch ? .02 : 0)], [w * a3 + f * .4, top + up * .62 - (S.arch ? .07 : .05)], [w + f, Math.max(mid, sill + .03)], [w * .985 + f * 1.25, Math.max(sill + .015, mid - .2)], [w * .93 + f * 1.5, sill]]);
  };
  const slices = zs.map(z => [z, section(z)]);
  // How far out the body is at a height, for what sits on its side
  const side = (z, y) => { const h = section(z); for (let i = h.length - 2; i >= 5; i--) if (h[i][1] >= y) return mix(h[i + 1][0], h[i][0], (y - h[i + 1][1]) / ((h[i][1] - h[i + 1][1]) || 1)); return h[5][0]; };
  // black: the bonnet, the tail and round the wheels stay black whatever the paint
  const two = (j, n, z) => { const m = Math.min(j, 28 - j) / 2; return m <= 1 && (z > .7 || z < -1.4) || m >= 5.5 || z < z0 + .08 ? DARK : [1, 1, 1]; };
  const [bp, bk] = hull(slices, S.black ? two : ONES, S.tailPaint ? [1, 1, 1] : ENDS, S.black ? [1, 1, 1] : ENDS), body = creased(bp, .62, bk);
  // Glass: from the foot of the windscreen, over the roof, down to the tail
  const glass = [], lid = [], [g0, g1] = S.glass, [back, front] = S.tuck;
  for (let q = 0; q <= 30; q++) { const z = g0 + q / 30 * (g1 - g0), y = roof(z), b = deck(z) - .03, t = Math.max(0, y - b), w = mix(S.foot - .03, S.top, ease(.1, .5, t)) * mix(back, 1, ease(g0, g0 + 1.02, z)) * mix(front, 1, ease(g1, g1 - .86, z)), f = S.foot * mix(back * .85 + (back > .8 ? .13 : 0), 1, ease(g0, g0 + .92, z)) * mix(front + .02, 1, ease(g1, g1 - .76, z)); glass.push([z, [[0, y], [w * .6, y - .008], [w, y - .045], [mix(w, f, .5) + .02, b + t * .48], [f, b]]]); if (z > S.lid[0] && z < S.lid[1]) lid.push([z, [[0, y + .012], [w * .6, y + .004], [w * .98, y - .03], [w * .98, y - .06]]]); }
  const cabin = creased(hull(glass)[0], .5), roofed = hull(lid, ONES), K = S.black ? .05 : 1, d = new Pot(), wing = new Pot(), head = new Pot(), tail = new Pot(), frame = new Pot();
  // Pillars and the frame round the windows, a hair outside the glass
  const G = glass.map(([z, h]) => h.map(([x, y]) => [x, y, z])), lerp = (a, b, f) => a.map((v, k) => mix(v, b[k], f)), ink = new T.Color(.03, .033, .04), own = new T.Color(K, K, K);
  const slat = (a, b, c, e, s, k) => { const P = q => [s * (q[0] + .012), q[1] + .006, q[2]]; s > 0 ? frame.quad(P(a), P(b), P(c), P(e), k) : frame.quad(P(e), P(c), P(b), P(a), k); };
  both(s => {
    for (let q = 0; q < G.length - 1; q++) { const A = G[q], B = G[q + 1], z = (A[0][2] + B[0][2]) / 2, thick = z < S.lid[0] ? .34 : .17; if (z < S.lid[0] + .06 && z > g0 + .06 || z > S.lid[1] - .06 && z < g1 - .06) slat(lerp(A[2], A[3], thick), lerp(B[2], B[3], thick), lerp(B[2], B[3], -.02), lerp(A[2], A[3], -.02), s, own); slat(A[4], B[4], lerp(B[4], B[3], .09), lerp(A[4], A[3], .09), s, ink); }
    const q = G.findIndex(h => h[0][2] > S.door[0] - .02); if (q > 0) for (const [a, b] of [[2, 3], [3, 4]]) slat(G[q - 1][b], G[q][b], G[q][a], G[q - 1][a], s, ink);
    // Door handles, and a dark tub over each wheel
    const hz = S.door[0] + .16, hy = S.door[3] - .1; d.box(s * (side(hz, hy) + .006), hy, hz, .022, .026, .15, 0, S.black ? HAIR : '#30343d');
    for (const a of S.axles) for (let i = 0; i < 12; i++) { const P = (q, x) => { const t = q / 12 * Math.PI; return [s * x, S.r + Math.sin(t) * (r - .004), a + Math.cos(t) * (r - .004)]; }, x0 = S.track - .3, x1 = half(a) * .97, c = [s * x0, S.r, a]; d.quad(P(i, x0), P(i, x1), P(i + 1, x1), P(i + 1, x0), '#07080a'); d.quad(P(i + 1, x0), P(i + 1, x1), P(i, x1), P(i, x0), '#07080a'); d.tri(P(i, x0), P(i + 1, x0), c, '#050608'); d.tri(P(i + 1, x0), P(i, x0), c, '#050608'); }
  });
  const top = (() => { const a = frame.geo().attributes; return creased([...roofed[0], ...a.position.array], .5, [...roofed[1].map(v => K * v), ...a.color.array]); })();
  // Inside: a floor over the body, two seats, a dashboard, and someone at the wheel on the right
  const inn = new Pot(), z = S.seat, y = roof(z), low = deck(z) + .02;
  for (let q = 0; q < G.length - 1; q++) { const a = G[q][4], b = G[q + 1][4]; if (a[2] > g0 + .1 && b[2] < g1 - .04) inn.quad([-a[0] * .97, a[1] + .058, a[2]], [-b[0] * .97, b[1] + .058, b[2]], [b[0] * .97, b[1] + .058, b[2]], [a[0] * .97, a[1] + .058, a[2]], '#0b0c10'); }
  for (const x of [.33, -.33]) { pod(inn, x, low + .06, z - .3, .42, .44, .16, '#20242e', .5); pod(inn, x, y - .15, z - .32, .24, .15, .1, '#2b303c', .5); }
  pod(inn, 0, low + .05, z + .62, 1.12, .17, .3, '#14161c', .5);
  for (let i = 0; i < 14; i++) { const P = q => [-.33 + Math.cos(q / 14 * 6.2832) * .145, low + .12 + Math.sin(q / 14 * 6.2832) * .135, z + .38 - Math.sin(q / 14 * 6.2832) * .05]; inn.rod(P(i), P(i + 1), .016, '#0a0b0e', 5); }
  pod(inn, -.33, low + .04, z - .12, .42, .36, .24, '#e8ecf4', .7); pod(inn, -.33, y - .185, z - .1, .235, .235, .27, '#ff8a2b', .92, 16, 10); pod(inn, -.33, y - .175, z - .03, .2, .085, .16, '#0a0d14', .8); inn.box(-.33, y - .08, z - .1, .05, .018, .22, 0, '#f4f6ff');
  both(s => inn.rod([-.33 + s * .19, low + .14, z - .08], [-.33 + s * .13, low + .13, z + .34], .045, '#d6dbe6', 6));
  S.trim({ d, wing, head, tail, on: (x, z, s) => [x * s, deck(z) + crown(z) * ease(.5, .8, x / half(z)) + .022, z] });
  return { body, cabin, top, inside: smoothed(inn, .8), dark: smoothed(d, .5), wing: smoothed(wing, .7), head: head.geo(), tail: tail.geo() };
}
let round;
function wheel() {
  const flame = new T.ConeGeometry(.085, .9, 10, 1, true).rotateX(-Math.PI / 2);
  // Wheels: a tyre turned on a lathe with grooves in it, ten slim spokes in pairs, a disc, and a caliper that doesn't turn
  const prof = [[.222, -.118], [.232, -.128], [.262, -.138], [.3, -.139], [.327, -.128], [.341, -.108], [.345, -.088], [.345, -.062], [.334, -.059], [.334, -.047], [.345, -.044], [.345, -.008], [.334, -.005], [.334, .005], [.345, .008], [.345, .044], [.334, .047], [.334, .059], [.345, .062], [.345, .088], [.341, .108], [.327, .128], [.3, .139], [.262, .138], [.232, .128], [.222, .118]].map(([r, x]) => new T.Vector2(r, x));
  const tyre = new T.LatheGeometry(prof, 32).rotateZ(-Math.PI / 2), rim = new Pot(), light = '#d3d8e1', dim = '#8f96a3', TAU = Math.PI * 2;
  const ring = (s, r0, x0, r1, x1, k, n = 32) => { for (let i = 0; i < n; i++) { const P = (x, r, q) => [s * x, Math.sin(q / n * TAU) * r, Math.cos(q / n * TAU) * r], Q = [P(x0, r0, i), P(x1, r1, i), P(x1, r1, i + 1), P(x0, r0, i + 1)]; rim.quad(...(s > 0 ? Q : Q.reverse()), k); } };
  both(s => {
    ring(s, .238, .13, .226, .132, light); ring(s, .226, .132, .212, .108, light); ring(s, .212, .108, .205, .02, dim);
    for (let i = 0; i < 5; i++) for (const o of [-.2, .2]) {   // a spoke: a bar with sloping sides
      const at = i / 5 * TAU, Q = (q, r, x, w) => { const u = Math.sin(q), v = Math.cos(q), P = (x, w) => [s * x, u * r + v * w, v * r - u * w]; return [P(x, w), P(x, -w), P(x - .03, -w * 1.3), P(x - .03, w * 1.3)]; }, A = Q(at + o * .35, .045, .1, .015), B = Q(at + o * 1.5, .219, .118, .0105);
      for (const [m, n, k] of [[0, 1, light], [1, 2, dim], [3, 0, dim]]) s > 0 ? rim.quad(A[m], B[m], B[n], A[n], k) : rim.quad(A[n], B[n], B[m], A[m], k);
    }
    rim.rod([s * .04, 0, 0], [s * .102, 0, 0], .058, light, 14, .046); rim.rod([s * .1, 0, 0], [s * .108, 0, 0], .026, '#2a2e37', 10); for (let i = 0; i < 5; i++) { const a = (i + .5) / 5 * TAU; rim.rod([s * .08, Math.sin(a) * .036, Math.cos(a) * .036], [s * .106, Math.sin(a) * .036, Math.cos(a) * .036], .007, '#3a3f4b', 5); }
  });
  rim.rod([-.012, 0, 0], [.012, 0, 0], .178, '#7d838e', 28); rim.rod([.012, 0, 0], [-.012, 0, 0], .178, '#7d838e', 28); rim.rod([-.016, 0, 0], [.016, 0, 0], .1, '#34383f', 18);
  const grip = new Pot(); for (let i = 0; i < 6; i++) { const P = (q, r, x) => { const a = .25 + q / 6 * 1.05; return [x, Math.sin(a) * r, -Math.cos(a) * r]; }; for (const x of [.05, -.05]) grip.quad(P(i, .125, x), P(i + 1, .125, x), P(i + 1, .198, x), P(i, .198, x), WHITE); grip.quad(P(i, .198, -.05), P(i, .198, .05), P(i + 1, .198, .05), P(i + 1, .198, -.05), WHITE); }
  return { flame, tyre, rim: smoothed(rim, .5), grip: grip.geo() };
}
const mats = {};
function common() {
  mats.dark ||= dress(new T.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .3 }), ''); mats.tyre ||= dress(new T.MeshStandardMaterial({ color: '#101114', roughness: .82 }), ''); mats.rim ||= dress(new T.MeshStandardMaterial({ vertexColors: true, roughness: .3, metalness: .85 }), '');
  mats.inside ||= dress(new T.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .1 }), ''); mats.grip ||= dress(new T.MeshStandardMaterial({ color: '#e02a34', roughness: .4, metalness: .2, side: T.DoubleSide }), '');
  mats.clear ||= dress(new T.MeshStandardMaterial({ color: '#0a1016', roughness: .04, metalness: .35, envMapIntensity: 1.6, transparent: true, opacity: .56 }), '');
  mats.glass ||= dress(new T.MeshStandardMaterial({ color: '#07090e', roughness: .06, metalness: .4, envMapIntensity: 1.5 }), '');
  return mats;
}
export function makeModel(colour, { ghost = false, shine = 2, look = {} } = {}) {
  const S = SHAPES[look.car] || SHAPES.gt, p = parts[look.car in SHAPES ? look.car : 'gt'] ||= build(S), w = round ||= wheel(), m = common(), root = new T.Group(), body = new T.Group(); root.add(body);
  const see = ghost && new T.MeshBasicMaterial({ color: '#7fe3ff', transparent: true, opacity: .26, depthWrite: false, fog: false });
  const { finish = 'gloss', stripe, rims } = look, flat = finish === 'matte' || finish === 'chrome', [rough, metal, env] = { gloss: [.42, .55, 1.25], metallic: [.3, .88, 1.5], matte: [.72, .15, .8], chrome: [.05, 1, 1.7] }[finish] || [.42, .55, 1.25];
  const paint = see || dress(shine > 1 && !flat ? new T.MeshPhysicalMaterial({ vertexColors: true, color: colour, roughness: rough, metalness: metal, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: env }) : new T.MeshStandardMaterial({ vertexColors: true, color: colour, roughness: flat ? rough : rough * .6, metalness: flat ? metal : metal * .85, envMapIntensity: env }), '', { paint: true, stripe: !!stripe, uniforms: { uStripe: { value: new T.Color(stripe || '#fff') }, uDoor: { value: new T.Vector4(...S.door) }, uBonnet: { value: new T.Vector3(...S.bonnet) } } });
  const rim = !ghost && rims ? dress(new T.MeshStandardMaterial({ vertexColors: true, color: rims, roughness: .3, metalness: .6 }), '') : null;
  const head = see || new T.MeshBasicMaterial({ color: '#ffffff' }), tail = see || new T.MeshBasicMaterial({ color: '#ff2030' }), flame = new T.MeshBasicMaterial({ color: '#6fc8ff', transparent: true, opacity: .8, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
  const add = (g, mt, to = body, cast = true) => { const x = new T.Mesh(g, mt); x.castShadow = cast && !ghost; x.receiveShadow = !ghost && cast; to.add(x); return x; };
  add(p.body, paint); const clear = shine > 0 && !ghost; if (clear) add(p.inside, m.inside, body, false); { const g = add(p.cabin, see || (clear ? m.clear : m.glass)); if (clear) g.renderOrder = 55; } add(p.top, paint); add(p.dark, see || m.dark); add(p.wing, paint); add(p.head, head, body, false); add(p.tail, tail, body, false);
  const fire = S.pipes.slice(0, 2).map(x => { const f = add(w.flame, flame, body, false); f.position.set(x, S.pipes[2], 0); f.visible = false; return f; });
  const wheels = [[S.track, S.axles[1]], [-S.track, S.axles[1]], [S.track, S.axles[0]], [-S.track, S.axles[0]]].map(([x, z]) => { const hub = new T.Group(), spin = new T.Group(); hub.position.set(x, S.r, z); hub.scale.set(S.tread, S.r / R, S.r / R); hub.add(spin); root.add(hub); add(w.tyre, see || m.tyre, spin); add(w.rim, see || rim || m.rim, spin, false); if (!ghost) add(w.grip, m.grip, hub, false); return { hub, spin }; });
  let roll = 0, dive = 0, turned = 0;
  return { root, paint, body,
    // c: the car's state. slope: how the road tilts under it.
    show(c, dt, slope, night, time) {
      root.position.set(c.x, c.y, c.z); root.rotation.set(0, c.h, 0); root.rotateX(-Math.atan(slope));
      roll += (Math.max(-.075, Math.min(.075, (c.spin || 0) * (c.speed || 0) * .0021)) - roll) * Math.min(1, dt * 8); dive += (((c.brake || 0) * .035 - (c.gas || 0) * .012 - (c.boosting ? .02 : 0)) * ((c.speed || 0) > 1) - dive) * Math.min(1, dt * 7); body.rotation.set(dive, 0, roll); body.position.y = (c.rough || 0) * Math.min(1, (c.speed || 0) / 20) * Math.sin(time * 71) * .018;
      turned += (c.speed || 0) * dt / S.r; for (const [i, w] of wheels.entries()) { w.spin.rotation.x = turned; if (i < 2) w.hub.rotation.y = (c.steer || 0) * .42 / (1 + Math.abs(c.speed || 0) * .012) - Math.max(-.35, Math.min(.35, (c.side || 0) * -.02)) * (c.slide ? 1 : 0); }
      if (!ghost) { head.color.setRGB(1, .97, .9).multiplyScalar(1 + night * 11); tail.color.setRGB(1, .03, .05).multiplyScalar((c.brake > .1 ? 7 : .75 + night * 2.2)); flame.color.setRGB(.35, .75, 1).multiplyScalar(3.4); for (const f of fire) { f.visible = !!c.boosting; f.scale.z = .75 + Math.random() * .5; f.position.z = S.ends[0] - .07 - f.scale.z * .45; } }
    },
    // The gallery and its shadow light aren't worth more than this for cars far away
    far(on) { for (const w of wheels) w.spin.children[1].visible = !on; },
    dispose() { paint.dispose(); rim?.dispose(); if (!see) { head.dispose(); tail.dispose(); } flame.dispose(); root.removeFromParent(); } };
}
