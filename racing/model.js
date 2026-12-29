// The car, made from cross-sections like a boat's hull: every slice from tail to nose says how wide and high it is there.
import * as T from '/vendor/three-racing.js?v=20261229031300';
import { Pot, dress } from '/racing/world.js?v=20261229031300';

const ease = (a, b, v) => { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); }, mix = (a, b, f) => a + (b - a) * f;
const curve = pts => z => { let i = 0; while (i < pts.length - 2 && z > pts[i + 1][0]) i++; const [a, y1] = pts[i], [b, y2] = pts[i + 1]; return mix(y1, y2, ease(a, b, z)); };
const R = .345, HAIR = '#0d0f14', GREY = '#23272f', WHITE = '#ffffff';
const both = f => { f(1); f(-1); };
const disc = (p, x, y, z, r, k = WHITE, l = .05) => p.rod([x, y, z], [x, y, z + l], r, k, 14, r);
// Every body: ends (tail, nose), axles, wheel size, and curves along its length. deck: top of the body, half: half its width,
// crown: how far the wings rise over the wheels, roof: the glass and roof over it. trim adds what isn't a curve.
export const SHAPES = {
  gt: { ends: [-2.2, 2.24], axles: [-1.32, 1.36], r: R, tread: 1, track: .84, pipes: [.16, -.16, .4],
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
      wing.box(0, 1.33, -2.06, 1.84, .035, .4, 0, '#ffffff'); wing.box(0, 1.355, -2.24, 1.84, .05, .04, 0, '#ffffff'); for (const s of [1, -1]) wing.box(s * 1.05, .95, .6, .2, .12, .1, 0, '#ffffff');
      both(s => { const at = (x, z) => on(x, z, s), q = [at(.4, 2.1), at(.72, 1.98), at(.74, 1.84), at(.42, 2.0)]; head.quad(...(s > 0 ? q : q.reverse()), WHITE); tail.box(s * .8, .74, -2.21, .1, .1, .06, 0, WHITE); });
      tail.box(0, .775, -2.215, 1.62, .034, .05, 0, WHITE);
    } },
  // A long bonnet, a short fast back and a wide stance
  brute: { ends: [-2.25, 2.3], axles: [-1.32, 1.42], r: .36, tread: 1.12, track: .85, pipes: [.55, -.55, .3], shoulder: [.36, .7, .88, .97], arch: 1,
    deck: [[-2.25, .98], [-1.9, 1], [-1, .98], [.4, .94], [1.5, .91], [2.1, .86], [2.3, .8]],
    half: [[-2.25, .9], [-1.4, 1.01], [-.1, .95], [1.42, 1], [2.05, .95], [2.3, .87]],
    crown: [[-2.25, 0], [-1.35, .05], [-.4, 0], [.9, 0], [1.42, .03], [2.3, 0]],
    roof: [[-1.95, .96], [-1.1, 1.24], [-.55, 1.35], [-.1, 1.37], [.12, 1.33], [.82, .92]], glass: [-1.92, .82], lid: [-.95, .1], tuck: [.86, .92], foot: .8, top: .56,
    trim({ d, wing, head, tail }) {
      d.box(0, .16, 0, 1.6, .1, 3.3, 0, HAIR); d.box(0, .24, 2.26, 1.72, .07, .22, 0, HAIR); d.box(0, .3, -2.2, 1.6, .16, .12, 0, HAIR); d.box(0, .5, -2.27, .46, .13, .03, 0, '#f2c200');
      for (const y of [.5, .57, .64, .71]) d.box(0, y, 2.31, 1.06, .02, .03, 0, '#565d69');
      both(s => { d.box(s * .95, .2, .05, .12, .11, 1.9, 0, HAIR); d.rod([s * .88, 1.02, .42], [s * 1.04, 1.07, .4], .024, HAIR); d.rod([s * .55, .3, -2.2], [s * .55, .3, -2.36], .07, '#8b919d', 12, .075); disc(head, s * .7, .62, 2.29, .105); disc(d, s * .7, .62, 2.275, .135, '#3b414c'); for (const x of [.42, .57, .72]) tail.box(s * x, .78, -2.26, .1, .17, .05, 0, WHITE);
        wing.box(s * 1.05, 1.06, .38, .2, .13, .12, 0, WHITE); d.box(s * .22, 1.04, 1.02, .16, .05, .5, 0, HAIR); });
      wing.box(0, .985, 1.05, .74, .11, .9, 0, WHITE); d.box(0, .99, 1.51, .6, .06, .03, 0, HAIR); wing.box(0, 1.04, -2.14, 1.74, .1, .2, 0, WHITE);
    } },
  // Small, tall and eager, with lamps for a forest at night
  hopper: { ends: [-1.92, 2], axles: [-1.2, 1.26], r: .35, tread: 1, track: .81, pipes: [.42, .42, .3], shoulder: [.36, .68, .87, .97], tailPaint: true, arch: 1,
    deck: [[-1.92, .93], [-1.5, .98], [-.3, .95], [.6, .92], [1.3, .85], [1.8, .74], [2, .62]],
    half: [[-1.92, .86], [-1.2, .97], [-.2, .9], [.5, .9], [1.26, .97], [1.75, .89], [2, .74]],
    crown: [[-1.92, 0], [-1.2, .04], [-.4, 0], [.8, .01], [1.26, .06], [2, 0]],
    roof: [[-1.92, .94], [-1.6, 1.36], [-1.05, 1.49], [-.3, 1.51], [.05, 1.46], [1, .88]], glass: [-1.9, 1], lid: [-1.5, .02], tuck: [.93, .92], foot: .8, top: .62,
    trim({ d, wing, head, tail }) {
      d.box(0, .18, 0, 1.56, .1, 2.9, 0, HAIR); d.box(0, .24, 1.96, 1.44, .08, .2, 0, HAIR); d.box(0, .33, -1.92, 1.5, .24, .1, 0, HAIR); d.box(0, .62, -1.94, .46, .13, .03, 0, '#f2c200'); d.box(0, .5, 2.01, .86, .16, .03, 0, HAIR);
      both(s => { d.box(s * .9, .22, .03, .1, .1, 1.7, 0, HAIR); d.box(s * .84, .22, -1.64, .26, .26, .02, 0, '#c22a2a'); d.box(s * .84, .22, .82, .26, .22, .02, 0, '#c22a2a'); d.rod([s * .86, 1, .58], [s * 1, 1.05, .56], .022, HAIR); wing.box(s * 1.02, 1.04, .54, .2, .14, .1, 0, WHITE);
        head.box(s * .66, .66, 1.95, .26, .1, .1, s * .35, WHITE); tail.box(s * .72, .84, -1.92, .13, .3, .06, 0, WHITE); for (const x of [.17, .42]) { disc(d, s * x, .8, 1.98, .115, HAIR, .07); disc(head, s * x, .8, 2.04, .09, WHITE, .03); } });
      d.rod([.42, .3, -1.9], [.42, .3, -2.04], .075, '#5a606c', 12, .08); wing.box(0, 1.41, -1.76, 1.3, .035, .42, 0, WHITE); d.box(0, 1.48, -.95, .3, .07, .34, 0, HAIR); d.box(0, .73, 1.95, 1.06, .03, .06, 0, HAIR);
    } },
  // As low as it goes: a teardrop cabin, a fin and a wing on stilts
  arrow: { ends: [-2.36, 2.38], axles: [-1.36, 1.4], r: .35, tread: 1.1, track: .87, pipes: [0, 0, .55], tight: .04,
    deck: [[-2.36, .74], [-1.8, .82], [-1.1, .84], [-.2, .74], [.7, .68], [1.4, .66], [1.95, .47], [2.38, .33]],
    half: [[-2.36, .9], [-1.36, 1.03], [-.35, .84], [.5, .88], [1.4, 1.02], [2, .95], [2.38, .74]],
    crown: [[-2.36, .02], [-1.36, .1], [-.5, 0], [.7, .02], [1.4, .13], [1.95, .06], [2.38, 0]],
    roof: [[-1.7, .8], [-.9, .98], [-.1, 1.1], [.3, 1.12], [.6, 1.06], [1.45, .6]], glass: [-1.68, 1.42], lid: [-.55, .45], tuck: [.42, .72], foot: .66, top: .4,
    trim({ d, wing, head, tail, on }) {
      d.box(0, .12, 0, 1.6, .08, 3.6, 0, HAIR); d.box(0, .15, 2.24, 1.8, .04, .42, 0, HAIR); d.box(0, .34, -2.32, 1.6, .26, .1, 0, HAIR); d.box(0, .52, -2.385, .46, .12, .03, 0, '#f2c200'); d.box(0, .8, -1.45, .03, .32, 1.1, 0, HAIR);
      both(s => { d.box(s * .9, .17, 0, .14, .12, 1.7, 0, HAIR); d.box(s * .9, .5, -.55, .1, .26, .5, 0, HAIR); d.rod([s * .74, .84, .72], [s * .98, .92, .7], .018, HAIR); d.box(s * .94, .93, .68, .16, .09, .08, 0, HAIR); d.box(s * .42, .78, -2.12, .04, .42, .16, 0, GREY); d.box(s * .97, 1.05, -2.2, .03, .26, .5, 0, HAIR); for (const x of [.35, .6]) d.box(s * x, .22, -2.3, .03, .22, .4, 0, HAIR);
        const at = (x, z) => on(x, z, s), q = [at(.5, 2.2), at(.84, 1.86), at(.8, 1.72), at(.46, 2.12)]; head.quad(...(s > 0 ? q : q.reverse()), WHITE); tail.box(s * .86, .66, -2.36, .04, .2, .06, 0, WHITE); });
      d.rod([0, .55, -2.3], [0, .55, -2.44], .1, '#5a606c', 14, .11); wing.box(0, 1.19, -2.2, 1.92, .035, .42, 0, WHITE); tail.box(0, .72, -2.37, 1.7, .028, .05, 0, WHITE);
    } },
  // The little electric one with the black bonnet, tall thin wheels and a window line that dips by the back seats
  i3: { ends: [-1.98, 2], axles: [-1.3, 1.32], r: .375, tread: .72, track: .8, pipes: [], shoulder: [.38, .72, .9, .98], arch: 1, black: true,
    deck: [[-1.98, 1], [-1.45, 1.04], [-.95, .93], [-.45, .9], [-.1, 1], [.7, 1], [1.35, .95], [1.8, .85], [2, .74]],
    half: [[-1.98, .82], [-1.5, .9], [-.3, .89], [.7, .89], [1.4, .89], [1.8, .83], [2, .68]],
    crown: [[-1.98, 0], [2, 0]],
    roof: [[-1.96, 1.02], [-1.72, 1.5], [-1.2, 1.63], [-.4, 1.67], [.1, 1.61], [1.12, .97]], glass: [-1.94, 1.12], lid: [-1.62, .06], tuck: [.95, .92], foot: .8, top: .64,
    trim({ d, wing, head, tail }) {
      d.box(0, .2, 0, 1.5, .1, 3, 0, HAIR); d.box(0, .3, 1.95, 1.3, .16, .14, 0, HAIR); d.box(0, .36, -1.95, 1.5, .24, .12, 0, HAIR); d.box(0, .52, -2, .46, .13, .03, 0, '#f2c200'); d.box(0, 1.5, -1.76, 1.1, .035, .36, 0, HAIR); d.box(0, .5, 2.01, .46, .11, .02, 0, '#e8ebf0');
      both(s => { d.box(s * .87, .25, 0, .08, .12, 1.8, 0, HAIR); d.box(s * .885, .3, 0, .06, .03, 1.7, 0, '#2f8fe0'); d.rod([s * .86, 1.05, .72], [s * .98, 1.09, .7], .022, HAIR); wing.box(s * 1, 1.1, .68, .19, .14, .1, 0, WHITE);
        // The two closed grilles with their blue edge
        for (const [w, h, z, k] of [[.31, .2, 1.985, '#2f8fe0'], [.27, .16, 1.995, HAIR]]) d.box(s * .175, .67, z, w, h, .05, 0, k);
        // Lights shaped like a U, in front and on the black glass at the back
        for (const [x, y, w, h] of [[.55, .7, .035, .15], [.75, .7, .035, .15], [.65, .635, .235, .035]]) head.box(s * x, y, 1.93 - (x - .55) * .42, w, h, .07, s * .4, WHITE); d.box(s * .65, .71, 1.86, .28, .2, .08, s * .4, HAIR);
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
  const [deck, half, crown, roof] = [S.deck, S.half, S.crown, S.roof].map(curve), [z0, z1] = S.ends, slices = [], N = 72, [a0, a1, a2, a3] = S.shoulder || [.34, .62, .8, .94];
  for (let q = 0; q <= N; q++) {
    const z = z0 + q / N * (z1 - z0), h = deck(z), w = half(z), up = crown(z); let sill = mix(.2, .24, ease(z1 - .64, z1 - .04, z)) + ease(z0 + .45, z0, z) * .16;
    for (const a of S.axles) { const d = Math.abs(z - a), r = S.r + .075; if (d < r) sill = Math.max(sill, S.r + Math.sqrt(r * r - d * d)); }
    const top = Math.max(h, sill + (S.tight || .1)), mid = Math.max(sill + .02, top * .62);
    slices.push([z, [[0, top + .015], [w * a0, top + .01], [w * a1, top - .012], [w * a2, top + up - (S.arch ? .02 : 0)], [w * a3, top + up * .62 - (S.arch ? .07 : .05)], [w, Math.max(mid, sill + .03)], [w * .985, Math.max(sill + .015, mid - .2)], [w * .93, sill]]]);
  }
  // black: the bonnet, the tail and round the wheels stay black whatever the paint
  const two = (j, n, z) => { const m = Math.min(j, 14 - j); return m <= 1 && (z > .7 || z < -1.4) || m >= 6 || z < z0 + .08 ? DARK : [1, 1, 1]; };
  const [bp, bk] = hull(slices, S.black ? two : ONES, S.tailPaint ? [1, 1, 1] : ENDS, S.black ? [1, 1, 1] : ENDS), body = creased(bp, .62, bk);
  // Glass: from the foot of the windscreen, over the roof, down to the tail
  const glass = [], lid = [], [g0, g1] = S.glass, [back, front] = S.tuck;
  for (let q = 0; q <= 30; q++) { const z = g0 + q / 30 * (g1 - g0), y = roof(z), b = deck(z) - .03, t = Math.max(0, y - b), w = mix(S.foot - .03, S.top, ease(.1, .5, t)) * mix(back, 1, ease(g0, g0 + 1.02, z)) * mix(front, 1, ease(g1, g1 - .86, z)), f = S.foot * mix(back * .85 + (back > .8 ? .13 : 0), 1, ease(g0, g0 + .92, z)) * mix(front + .02, 1, ease(g1, g1 - .76, z)); glass.push([z, [[0, y], [w * .6, y - .008], [w, y - .045], [mix(w, f, .5) + .02, b + t * .48], [f, b]]]); if (z > S.lid[0] && z < S.lid[1]) lid.push([z, [[0, y + .012], [w * .6, y + .004], [w * .98, y - .03], [w * .98, y - .06]]]); }
  const cabin = creased(hull(glass)[0], .5), top = creased(...((h) => [h[0], .5, h[1].map(v => S.black ? .05 : 1)])(hull(lid, ONES)));
  const d = new Pot(), wing = new Pot(), head = new Pot(), tail = new Pot(); S.trim({ d, wing, head, tail, on: (x, z, s) => [x * s, deck(z) + crown(z) * ease(.5, .8, x / half(z)) + .022, z] });
  return { body, cabin, top, dark: d.geo(), wing: wing.geo(), head: head.geo(), tail: tail.geo() };
}
let round;
function wheel() {
  const flame = new T.ConeGeometry(.085, .9, 10, 1, true).rotateX(-Math.PI / 2);
  // Wheels: a tyre turned on a lathe, five double spokes and a brake disc
  const prof = [[.2, -.125], [.3, -.135], [.335, -.11], [.345, -.07], [.345, .07], [.335, .11], [.3, .135], [.2, .125]].map(([r, x]) => new T.Vector2(r, x)), tyre = new T.LatheGeometry(prof, 28).rotateZ(-Math.PI / 2), rim = new Pot();
  for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283, b = (i + 1) / 24 * 6.283, P = (x, r, q) => [x, Math.sin(q) * r, Math.cos(q) * r]; for (const s of [1, -1]) { const Q = [P(s * .13, .255, a), P(s * .13, .255, b), P(s * .1, .225, b), P(s * .1, .225, a)]; s > 0 ? rim.quad(...Q.reverse(), '#c9ced8') : rim.quad(...Q, '#c9ced8'); } rim.quad(P(-.1, .225, a), P(.1, .225, a), P(.1, .225, b), P(-.1, .225, b), '#3b3f48'); }
  for (let i = 0; i < 5; i++) for (const o of [-.16, .16]) { const a = i / 5 * 6.283, b = a + o; for (const s of [1, -1]) rim.rod([s * .085, Math.sin(a) * .05, Math.cos(a) * .05], [s * .118, Math.sin(b) * .235, Math.cos(b) * .235], .02, '#c9ced8', 4, .017); }
  rim.rod([-.1, 0, 0], [.1, 0, 0], .05, '#8b919d', 8); rim.rod([-.015, 0, 0], [.015, 0, 0], .19, '#4c5058', 18);
  return { flame, tyre, rim: rim.geo() };
}
const mats = {};
function common() {
  mats.dark ||= dress(new T.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .3 }), ''); mats.tyre ||= dress(new T.MeshStandardMaterial({ color: '#101114', roughness: .82 }), ''); mats.rim ||= dress(new T.MeshStandardMaterial({ vertexColors: true, roughness: .3, metalness: .85 }), '');
  mats.glass ||= dress(new T.MeshStandardMaterial({ color: '#07090e', roughness: .06, metalness: .4, envMapIntensity: 1.5 }), '');
  return mats;
}
export function makeModel(colour, { ghost = false, shine = 2, look = {} } = {}) {
  const S = SHAPES[look.car] || SHAPES.gt, p = parts[look.car in SHAPES ? look.car : 'gt'] ||= build(S), w = round ||= wheel(), m = common(), root = new T.Group(), body = new T.Group(); root.add(body);
  const see = ghost && new T.MeshBasicMaterial({ color: '#7fe3ff', transparent: true, opacity: .26, depthWrite: false, fog: false });
  const { finish = 'gloss', stripe, rims } = look, flat = finish === 'matte' || finish === 'chrome', [rough, metal, env] = { gloss: [.42, .55, 1.25], metallic: [.3, .88, 1.5], matte: [.72, .15, .8], chrome: [.05, 1, 1.7] }[finish] || [.42, .55, 1.25];
  const paint = see || dress(shine > 1 && !flat ? new T.MeshPhysicalMaterial({ vertexColors: true, color: colour, roughness: rough, metalness: metal, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: env }) : new T.MeshStandardMaterial({ vertexColors: true, color: colour, roughness: flat ? rough : rough * .6, metalness: flat ? metal : metal * .85, envMapIntensity: env }), '', stripe ? { stripe: true, uniforms: { uStripe: { value: new T.Color(stripe) } } } : {});
  const rim = !ghost && rims ? dress(new T.MeshStandardMaterial({ vertexColors: true, color: rims, roughness: .3, metalness: .6 }), '') : null;
  const head = see || new T.MeshBasicMaterial({ color: '#ffffff' }), tail = see || new T.MeshBasicMaterial({ color: '#ff2030' }), flame = new T.MeshBasicMaterial({ color: '#6fc8ff', transparent: true, opacity: .8, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
  const add = (g, mt, to = body, cast = true) => { const x = new T.Mesh(g, mt); x.castShadow = cast && !ghost; x.receiveShadow = !ghost && cast; to.add(x); return x; };
  add(p.body, paint); add(p.cabin, see || m.glass); add(p.top, paint); add(p.dark, see || m.dark); add(p.wing, paint); add(p.head, head, body, false); add(p.tail, tail, body, false);
  const fire = S.pipes.slice(0, 2).map(x => { const f = add(w.flame, flame, body, false); f.position.set(x, S.pipes[2], 0); f.visible = false; return f; });
  const wheels = [[S.track, S.axles[1]], [-S.track, S.axles[1]], [S.track, S.axles[0]], [-S.track, S.axles[0]]].map(([x, z]) => { const hub = new T.Group(), spin = new T.Group(); hub.position.set(x, S.r, z); hub.scale.set(S.tread, S.r / R, S.r / R); hub.add(spin); root.add(hub); add(w.tyre, see || m.tyre, spin); add(w.rim, see || rim || m.rim, spin, false); return { hub, spin }; });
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
