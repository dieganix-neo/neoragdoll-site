// Everything that isn't a wall: benches, bunks, the train, the things you carry, and the Signalman. All of it is boxes and prisms.
import { Mesh } from '/marrow-lane/gl.js?v=20261230031043';
import { index as T } from '/marrow-lane/textures.js?v=20261230031043';
export const WAY = [(x, z) => [x, z], (x, z) => [-z, x], (x, z) => [-x, -z], (x, z) => [z, -x]];   // the four quarter turns
export class Shape extends Mesh {
  constructor() { super(); this.off = [0, 0, 0]; }
  at(x, y, z) { this.off = [x, y, z]; return this; }
  /** o: tex for all sides, or f (front, +z), b, l, r, t, u for one side, shown whole. tint, glow. */
  box(x0, y0, z0, x1, y1, z1, o = {}) {
    const [ox, oy, oz] = this.off, X = [x0 + ox, x1 + ox], Y = [y0 + oy, y1 + oy], Z = [z0 + oz, z1 + oz], P = (i, j, k) => [X[i], Y[j], Z[k]], all = o.tex || 'metal', w = x1 - x0, h = y1 - y0, d = z1 - z0;
    const one = (name, p, n, u, v) => { const own = o[name]; if (own === null) return; const t = T[own || all], U = own ? 1 : u / 2, V = own ? 1 : v / 2, s = own ? 0 : (x0 * 7.3 + z0 * 3.1) % 1; this.face(p, [[s, V], [s + U, V], [s + U, 0], [s, 0]], n, t, o.tint, o.glow || 0); };
    one('f', [P(0, 0, 1), P(1, 0, 1), P(1, 1, 1), P(0, 1, 1)], [0, 0, 1], w, h); one('b', [P(1, 0, 0), P(0, 0, 0), P(0, 1, 0), P(1, 1, 0)], [0, 0, -1], w, h);
    one('l', [P(0, 0, 0), P(0, 0, 1), P(0, 1, 1), P(0, 1, 0)], [-1, 0, 0], d, h); one('r', [P(1, 0, 1), P(1, 0, 0), P(1, 1, 0), P(1, 1, 1)], [1, 0, 0], d, h);
    one('t', [P(0, 1, 1), P(1, 1, 1), P(1, 1, 0), P(0, 1, 0)], [0, 1, 0], w, d); one('u', [P(0, 0, 0), P(1, 0, 0), P(1, 0, 1), P(0, 0, 1)], [0, -1, 0], w, d); return this;
  }
  /** A tube with n sides whose ends may differ: rings are [y, radius x, radius z, shift x, shift z]. The picture goes once round. */
  tube(n, rings, o = {}) {
    const [ox, oy, oz] = this.off, pt = (r, i) => { const a = (i + .5) / n * Math.PI * 2; return [ox + (r[3] || 0) + Math.sin(a) * r[1], oy + r[0], oz + (r[4] || 0) + Math.cos(a) * r[2]]; }, t = T[o.tex || 'metal'], top = rings.at(-1)[0], low = rings[0][0], rep = o.rep || 1;
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) { const a = rings[k], b = rings[k + 1], m = (i + 1) / n * Math.PI * 2, va = (top - a[0]) / (top - low || 1), vb = (top - b[0]) / (top - low || 1), u0 = (i / n + .5 + .5 / n) * rep, u1 = u0 + rep / n; this.face([pt(a, i), pt(a, i + 1), pt(b, i + 1), pt(b, i)], [[u0, va], [u1, va], [u1, vb], [u0, vb]], [Math.sin(m), 0, Math.cos(m)], t, o.tint, o.glow || 0); }
    if (!o.open) for (const [r, s] of [[rings.at(-1), 1], [rings[0], -1]]) for (let i = 0; i < n; i += 2) { const p = [pt(r, 0), pt(r, i + 1), pt(r, Math.min(n, i + 2)), pt(r, Math.min(n, i + 3))]; if (i + 1 < n) this.face(p, p.map(q => [q[0], q[2]]), [0, s, 0], t, o.tint, o.glow || 0); } return this;
  }
}
const DARK = [.28, .28, .3], GREY = [.55, .55, .56], BRASS = [.95, .75, .35];
/** Shapes of the things in map.js, standing on the floor, facing +z. s: across, d: deep, t: the thing itself. */
export const make = {
  bench(o, s, d) { o.box(-s / 2, .4, -d / 2 + .05, s / 2, .46, d / 2, { tex: 'wood' }).box(-s / 2, .52, -d / 2, s / 2, .92, -d / 2 + .06, { tex: 'wood' }); for (const x of [-s / 2 + .15, s / 2 - .2]) o.box(x, 0, -d / 2 + .05, x + .06, .4, d / 2 - .05, { tint: DARK }); },
  vending(o) { o.box(-.5, 0, -.35, .5, 1.9, .35, { f: 'vending', tint: [.8, .8, .8], tex: 'rust' }); },
  bin(o) { o.tube(8, [[0, .2, .2], [.85, .25, .25]], { tint: DARK }); o.tube(8, [[.8, .27, .27], [.9, .27, .27]], { tint: GREY }); },
  trolley(o) { o.box(-.5, .2, -.28, .5, .26, .28, { tint: GREY }).box(-.5, .9, -.28, .5, .95, .28, { tint: GREY }); for (const x of [-.48, .44]) for (const z of [-.26, .22]) o.box(x, .05, z, x + .04, .9, z + .04, { tint: DARK }); o.tube(6, [[.26, .14, .14], [.56, .18, .18]], { tint: [.8, .7, .1] }); o.at(.3, 0, 0).tube(6, [[.95, .05, .05], [1.2, .05, .05], [1.26, .02, .02]], { tint: [.3, .6, .8] }).at(0, 0, 0); o.box(.42, .26, -.02, .46, 1.7, .02, { tex: 'wood' }); },
  cupboard(o) { o.box(-.5, 0, -.4, .5, 2.1, .4, { f: 'cupdoor', tex: 'wood', tint: [.75, .75, .72] }); },
  locker(o) { o.box(-.39, 0, -.4, .39, 2, .4, { f: 'locker', tint: [.4, .5, .46] }); },
  curtain(o) { for (let i = 0; i < 6; i++) o.box(-.7 + i * .235, .1, .3 + (i % 2) * .08, -.47 + i * .235, 1.8, .34 + (i % 2) * .08, { tex: 'blanket' }); o.box(-.72, 1.8, .3, .72, 1.86, .36, { tint: DARK }).box(-.7, .3, -.38, .7, .42, .1, { tex: 'wood' }); },
  rubble(o, s, d) { const r = i => { const v = Math.sin(i * 91.7) * 4375.5; return v - Math.floor(v); }; for (let i = 0; i < 26; i++) { const w = .25 + r(i) * .7, x = (r(i + 40) - .5) * (s - w), z = (r(i + 80) - .5) * (d - w), h = (1.7 - Math.abs(x) / s * 1.2) * (.4 + r(i + 9) * .9); o.box(x - w / 2, 0, z - w / 2, x + w / 2, h, z + w / 2 * (.6 + r(i + 3)), { tex: i % 3 ? 'concrete' : 'brick' }); } o.box(-s / 2, .9, -.08, s / 2, 1.05, .08, { tex: 'wood' }); },
  ladder(o) { for (const x of [-.24, .18]) o.box(x, 0, -.05, x + .06, 2.4, .02, { tex: 'wood' }); for (let y = .3; y < 2.3; y += .32) o.box(-.2, y, -.04, .2, y + .05, .01, { tex: 'wood' }); },
  crate(o, s) { o.box(-s / 2, 0, -s / 2, s / 2, s, s / 2, { tex: 'wood' }); for (const y of [0, s - .1]) o.box(-s / 2 - .02, y, -s / 2 - .02, s / 2 + .02, y + .1, s / 2 + .02, { tex: 'wood', tint: [.7, .7, .7] }); },
  mapstand(o) { o.box(-.7, .7, -.05, .7, 1.95, .05, { f: 'mapA', b: 'mapA', tint: [1, 1, 1] }).box(-.66, 0, -.04, -.58, .7, .04, { tint: DARK }).box(.58, 0, -.04, .66, .7, .04, { tint: DARK }); },
  barrier(o) { o.box(-.85, 0, -.16, .85, 1, .16, { tint: [.75, .75, .78] }).box(-.85, 1, -.17, .85, 1.04, .17, { tint: DARK }); o.box(-.1, .35, -.5, -.06, .95, .5, { tint: [.7, .2, .2] }); o.box(-.7, 1.04, -.08, -.5, 1.07, .08, { tint: [.9, .7, .1] }); },
  railing(o) { for (const y of [.5, 1.05]) o.box(-.05, y, -.5, .05, y + .05, .5, { tint: GREY }); },
  ticketbox(o) { o.box(-.5, 0, -.3, .5, 2, .3, { f: 'ticket', tint: [.35, .4, .5] }); },
  booth(o) { o.box(-1, 0, -.75, 1, 2.1, .75, { tint: [.8, .75, .65], tex: 'panel' }); o.box(-.2, .1, .76, .9, 1.9, .8, { tex: 'blanket', tint: [.8, .3, .3] }); o.box(-.95, 1.5, .76, -.3, 2, .78, { tex: 'flat', tint: [.9, .9, .8] }); o.box(-.85, .7, .76, -.4, 1.3, .78, { f: 'people', tint: [2, 2, 2] }); },
  kiosk(o) { o.box(-2, 0, -1, 2, 1, .9, { tex: 'panel', f: 'papers' }).box(-2, 1.9, -1, 2, 2.4, 1, { tex: 'wood', tint: [.5, .15, .15] }).box(-2, 1, -1, 2, 1.9, -.9, { tex: 'wood', f: 'papers' }).box(-2, 1, -1, -1.9, 1.9, .9, { tex: 'wood' }).box(1.9, 1, -1, 2, 1.9, .9, { tex: 'wood' }).box(-1.8, 1, .1, 1.8, 1.05, .9, { t: 'papers', tex: 'wood' }); },
  wetsign(o) { o.box(-.16, 0, -.1, .16, .6, -.06, { tex: 'flat', tint: [.8, .65, .1] }).box(-.16, 0, .06, .16, .6, .1, { tex: 'flat', tint: [.8, .65, .1] }); },
  counter(o, s, d) { o.box(-s / 2, 0, -d / 2, s / 2, .95, d / 2, { tex: 'panel' }).box(-s / 2 - .03, .95, -d / 2 - .03, s / 2 + .03, 1, d / 2 + .03, { tex: 'wood' }); },
  cabinet(o) { o.box(-.4, 0, -.35, .4, 1.4, .35, { tint: [.45, .5, .45] }); for (let y = .06; y < 1.3; y += .45) o.box(-.36, y, .35, .36, y + .4, .37, { tint: [.52, .58, .52] }).box(-.08, y + .2, .37, .08, y + .24, .39, { tint: BRASS }); },
  shelf(o, s, d) { for (const y of [0, .6, 1.2, 1.95]) o.box(-s / 2, y, -d / 2, s / 2, y + .05, d / 2, { tint: GREY }); for (const x of [-s / 2, s / 2 - .05]) o.box(x, 0, -d / 2, x + .05, 2, d / 2, { tint: DARK }); const C = [[.5, .3, .2], [.25, .3, .45], [.5, .45, .3], [.3, .4, .3], [.6, .55, .5]]; for (let k = 0; k < 3; k++) for (let x = -s / 2 + .1, i = k; x < s / 2 - .4; i++) { const w = .2 + (i * 37 % 10) / 25, h = .16 + (i * 53 % 10) / 32; o.box(x, k * .6 + .05, -d / 2 + .08, x + w, k * .6 + .05 + h, d / 2 - .06, { tex: 'cloth', tint: C[(i * 3 + k) % 5].map(v => v * 1.6) }); x += w + .05 + (i * 29 % 10) / 40; } },
  stall(o) { o.box(-.65, .1, .7, .65, 2, .75, { f: 'doorLoo', tex: 'wood', tint: [.7, .7, .65] }).box(-.65, 0, -.75, -.6, 2.1, .75, { tex: 'wood', tint: [.7, .7, .65] }).box(.6, 0, -.75, .65, 2.1, .75, { tex: 'wood', tint: [.7, .7, .65] }); },
  sinks(o) { o.box(-.9, .7, -.3, .9, .85, .3, { tex: 'white', tint: [.75, .75, .7] }).box(-.9, 1.2, -.3, .9, 1.9, -.27, { tint: [.35, .4, .42] }); for (const x of [-.5, .4]) o.box(x, .85, -.25, x + .06, 1.05, -.1, { tint: GREY }); o.box(-.7, 0, -.2, -.6, .7, -.1, { tint: GREY }); },
  fusebox(o) { o.box(-.7, .5, -.2, .7, 1.9, .2, { f: 'fusebox', tint: [.4, .43, .4] }); for (const x of [-.4, .1, .4]) o.box(x, 1.9, -.1, x + .06, 3, -.04, { tint: DARK }); },
  transformer(o, s, d, t) { o.box(-s / 2, 0, -d / 2, s / 2, t.h - .3, d / 2, { tex: 'rust', tint: [.7, .8, .8] }); for (let x = -s / 2 + .1; x < s / 2; x += .2) o.box(x, .1, -d / 2 - .06, x + .05, t.h - .5, d / 2 + .06, { tint: DARK }); for (const x of [-.4, 0, .4]) o.at(x, 0, 0).tube(6, [[t.h - .3, .1, .1], [t.h, .06, .06]], { tex: 'white', tint: [.5, .35, .25] }).at(0, 0, 0); },
  table(o, s, d) { o.box(-s / 2, .74, -d / 2, s / 2, .8, d / 2, { tex: 'wood' }); for (const x of [-s / 2 + .05, s / 2 - .1]) for (const z of [-d / 2 + .05, d / 2 - .1]) o.box(x, 0, z, x + .05, .74, z + .05, { tex: 'wood', tint: [.6, .6, .6] }); o.at(s / 4, 0, 0).tube(6, [[.8, .05, .05], [.9, .06, .06]], { tex: 'white' }).at(0, 0, 0); },
  chair(o) { o.box(-.22, .42, -.22, .22, .47, .22, { tex: 'wood' }).box(-.22, .47, -.22, .22, .95, -.18, { tex: 'wood' }); for (const x of [-.2, .16]) for (const z of [-.2, .16]) o.box(x, 0, z, x + .04, .42, z + .04, { tint: DARK }); },
  sofa(o) { o.box(-.8, 0, -.4, .8, .42, .4, { tex: 'blanket', tint: [.7, .4, .35] }).box(-.8, .42, -.4, .8, .85, -.2, { tex: 'blanket', tint: [.7, .4, .35] }); },
  bunk(o, s, d, t) { for (const y of [.35, 1.15]) { o.box(-1, y, -.4, 1, y + .06, .4, { tex: 'wood' }).box(-.98, y + .06, -.36, .98, y + .16, .36, { tex: 'blanket' }).box(-.95, y + .16, -.28, -.6, y + .26, .28, { tex: 'cloth', tint: [1.2, 1.15, 1] }); if (Math.sin(t.x * 7 + y * 3 + t.z) > .1) o.at(.1, y + .16, 0).tube(6, [[0, .8, .3], [.16, .74, .24], [.26, .5, .12]], { tex: 'blanket', tint: [.8, .8, .85] }).at(0, 0, 0); } for (const x of [-1, .94]) for (const z of [-.4, .34]) o.box(x, 0, z, x + .06, 1.85, z + .06, { tex: 'wood', tint: [.7, .7, .7] }); },
  seats(o, s) { o.box(-s / 2, .12, -.27, s / 2, .44, .25, { tex: 'moquette' }).box(-s / 2, .44, -.29, s / 2, .92, -.16, { tex: 'moquette' }); for (let x = -s / 2; x <= s / 2 + .01; x += s / Math.max(2, Math.round(s / 1.6))) o.box(x - .03, .44, -.2, x + .03, .62, .25, { tint: DARK }); for (let x = -s / 2 + .1; x < s / 2; x += 1.6) o.box(x, .9, .27, x + .035, 2.2, .3, { tex: 'flat', tint: [.65, .5, .12] }); },
  driver(o) { o.box(-.7, 0, -.25, .7, .95, .25, { tint: [.35, .38, .36] }).box(-.7, .95, -.25, .7, 1, .25, { tint: DARK }); for (const x of [-.5, .3]) o.box(x, 1, -.05, x + .06, 1.2, .01, { tint: BRASS }); },
  levers(o) { o.box(-2, 0, -.35, 2, .7, .35, { tex: 'panel' }); for (let i = 0; i < 9; i++) o.box(-1.8 + i * .44, .7, -.04, -1.75 + i * .44, 1.4, .01, { tint: i === 4 ? [1, .15, .1] : i % 3 ? [.3, .3, .8] : [.9, .8, .2] }).box(-1.81 + i * .44, 1.4, -.05, -1.74 + i * .44, 1.6, .02, { tint: [.9, .9, .88] }); o.box(-2, 1.75, -.34, 2, 2.4, -.28, { tex: 'flat', tint: [.12, .14, .13] }); for (let i = 0; i < 9; i++) o.box(-1.8 + i * .44, 2, -.28, -1.7 + i * .44, 2.1, -.25, { tex: 'flat', tint: i === 4 ? [1, .1, .05] : [.25, .1, .08], glow: i === 4 ? 1 : 0 }); },
  siren(o) { o.box(-.3, 0, -.3, .3, .1, .3, { tint: DARK }).box(-.05, .1, -.05, .05, .7, .05, { tint: DARK }); o.at(0, .95, 0).tube(8, [[-.25, .2, .2], [-.1, .3, .3], [.1, .3, .3], [.25, .2, .2]], { tint: [.75, .2, .16] }).at(0, 0, 0); o.box(.3, .9, -.03, .55, .95, .02, { tint: GREY }).box(.5, .9, -.03, .55, 1.15, .02, { tint: GREY }); },
};
// Things you pick up
export const goods = {
  torch: o => o.box(-.17, 0, -.035, .08, .07, .035, { tint: [.8, .15, .12] }).box(.08, -.015, -.055, .2, .085, .055, { tint: GREY }).box(.2, 0, -.04, .205, .07, .04, { tex: 'flat', tint: [1, 1, .8], glow: 1 }),
  key: o => o.box(-.12, 0, -.05, -.02, .02, .05, { tint: BRASS }).box(-.02, .005, -.012, .12, .017, .012, { tint: BRASS }).box(.08, .005, .012, .11, .017, .04, { tint: BRASS }).box(-.3, 0, -.05, -.14, .015, .05, { tex: 'flat', tint: [.8, .15, .12] }),
  fuse: o => o.box(-.18, 0, -.04, -.1, .08, .04, { tint: BRASS }).box(-.1, .008, -.03, .1, .072, .03, { tex: 'white', tint: [.95, .93, .85] }).box(.1, 0, -.04, .18, .08, .04, { tint: BRASS }),
  battery: o => o.box(-.1, 0, -.04, .06, .08, .04, { tex: 'flat', tint: [.12, .12, .12] }).box(.06, 0, -.04, .1, .08, .04, { tint: BRASS }).box(.1, .025, -.015, .115, .055, .015, { tint: GREY }),
  page: o => o.box(-.12, 0, -.16, .12, .006, .16, { tex: 'paper', t: 'paper' }),
};
/** The hand that holds the torch, looking down -z. */
export const hand = o => { o.box(-.03, -.035, -.24, .03, .025, .02, { tint: [.75, .14, .12] }).box(-.045, -.05, -.34, .045, .04, -.24, { tint: GREY }); o.box(-.042, -.05, -.12, .046, -.03, -.02, { tex: 'skin' }).box(.03, -.04, -.12, .05, .02, -.02, { tex: 'skin' }).box(-.05, -.04, -.11, -.03, .03, -.04, { tex: 'skin' }).box(-.04, -.065, -.02, .06, .015, .16, { tex: 'cloth', tint: [.3, .34, .42] }); };

// ---------- the Signalman, 2.5 m tall. Every part hangs from its joint at 0,0,0; front is -z.
export const man = {
  coat: o => o.tube(6, [[-1.15, .36, .3], [-.5, .29, .23], [0, .23, .17]], { tex: 'coat2', open: 1 }),
  chest: o => o.tube(6, [[0, .23, .17], [.35, .31, .2], [.62, .34, .2], [.72, .12, .11]], { tex: 'coat', rep: 1 }).tube(6, [[.7, .07, .07], [.92, .06, .06, 0, -.04]], { tex: 'skin', tint: [.5, .5, .48] }),
  arm: o => o.tube(5, [[-.62, .055, .055], [-.3, .075, .08], [.04, .1, .1]], { tex: 'coat2' }),
  fore: o => { o.tube(5, [[-.55, .05, .05], [-.1, .065, .065], [.02, .06, .06]], { tex: 'coat2' }).tube(5, [[-.68, .035, .05], [-.52, .04, .045]], { tex: 'skin' }); for (let i = 0; i < 4; i++) o.box(-.02, -.98 + i % 3 * .03, -.06 + i * .03, .005, -.66, -.042 + i * .03, { tex: 'skin' }); },
  leg: o => o.tube(5, [[-.62, .07, .07], [0, .1, .1]], { tex: 'coat2', tint: [.6, .6, .6] }),
  shin: o => o.tube(5, [[-.62, .055, .055], [0, .07, .07]], { tex: 'coat2', tint: [.6, .6, .6] }).box(-.07, -.72, -.24, .07, -.6, .1, { tex: 'flat', tint: [.06, .06, .06] }),
  head: o => { o.box(-.17, 0, -.13, .17, .42, .17, { tint: [.16, .16, .17] }).box(-.2, .4, -.34, .2, .44, .18, { tint: [.2, .2, .21] }).box(-.2, .22, -.32, -.17, .42, -.12, { tint: [.16, .16, .17] }).box(.17, .22, -.32, .2, .42, -.12, { tint: [.16, .16, .17] }); o.at(0, .44, .02).tube(8, [[0, .2, .2], [.05, .21, .21], [.13, .24, .24], [.16, .22, .22]], { tex: 'coat2' }).at(0, 0, 0); o.box(-.12, .46, -.24, .12, .475, -.14, { tex: 'flat', tint: [.04, .04, .04] }).box(-.03, .52, -.225, .03, .58, -.21, { tint: BRASS }); o.box(-.03, -.06, .14, .03, .5, .22, { tint: DARK }); },
  green: o => o.box(-.125, .07, -.15, .125, .35, -.13, { b: 'lens', tex: 'flat', tint: [.25, 1, .45], glow: 1 }), amber: o => o.box(-.125, .07, -.15, .125, .35, -.13, { b: 'lens', tex: 'flat', tint: [1, .68, .12], glow: 1 }), red: o => o.box(-.125, .07, -.15, .125, .35, -.13, { b: 'lens', tex: 'flat', tint: [1, .1, .05], glow: 1 }), out: o => o.box(-.125, .07, -.15, .125, .35, -.13, { b: 'lens', tex: 'flat', tint: [.12, .12, .12] }),
};
/** Somebody standing with their back to you. */
export const person = (o, c = [.6, .6, .65]) => { for (const x of [-.09, .09]) o.at(x, 0, 0).tube(5, [[0, .06, .08], [.8, .09, .09]], { tex: 'people', tint: c }); o.at(0, 0, 0).tube(6, [[.55, .26, .19], [1.05, .19, .13], [1.4, .23, .13], [1.47, .08, .08]], { tex: 'cloth', tint: c.map(v => v * .35) }).tube(6, [[1.47, .07, .08], [1.55, .1, .11], [1.7, .1, .11], [1.76, .05, .06]], { tex: 'skin', tint: [.5, .47, .44] }).tube(6, [[1.6, .11, .12, 0, .01], [1.72, .115, .125, 0, .01], [1.79, .06, .07]], { tex: 'cloth', tint: [.1, .09, .08] }); for (const s of [-1, 1]) o.at(s * .25, 0, 0).tube(4, [[.7, .04, .04], [1.38, .055, .06]], { tex: 'cloth', tint: c.map(v => v * .32) }); o.at(0, 0, 0); };
export const rat = o => o.box(-.05, .02, -.1, .05, .1, .1, { tex: 'cloth', tint: [.22, .19, .17] }).box(-.03, .02, -.18, .03, .08, -.1, { tex: 'cloth', tint: [.26, .22, .2] }).box(-.006, .03, .1, .006, .045, .34, { tex: 'skin' });

// ---------- the last train: a carriage 14 m long, doors on the platform side (+z), and its front
export const DOORS = [2.4, 7, 11.6];
export function carriage(o) {
  const L = 14, H = 2.35, side = (z, n, a, b, tex) => { const w = b - a; o.face(n > 0 ? [[a, -.1, z], [b, -.1, z], [b, H, z], [a, H, z]] : [[b, -.1, z], [a, -.1, z], [a, H, z], [b, H, z]], [[0, 1], [w / 2, 1], [w / 2, 0], [0, 0]], [0, 0, n], T[tex]); };
  const lit = (z, n, a, b) => { const e = n * .015, w = b - a; o.face([[a, .72, z + e], [b, .72, z + e], [b, 1.98, z + e], [a, 1.98, z + e]], [[0, .52], [w / 2, .52], [w / 2, .19], [0, .19]], [0, 0, n], T.trainlit, [1, 1, 1], 1); };
  side(-1.32, -1, .2, L - .2, 'trainside'); lit(-1.32, -1, .2, L - .2); let x = .2; for (const d of [...DOORS, null]) { const to = d === null ? L - .2 : d - .75; side(1.32, 1, x, to, 'trainside'); lit(1.32, 1, x, to); if (d !== null) x = d + .75; }
  o.box(.2, H, -1.32, L - .2, H + .16, 1.32, { tex: 'trainceil', tint: [.35, .33, .32] }).box(.2, -.16, -1.3, L - .2, -.02, 1.3, { tex: 'trainfloor', tint: [1, 1, 1], glow: .35 }).box(.2, -.75, -1, L - .2, -.16, 1, { tint: [.12, .12, .13] });
  o.box(.25, .15, -1.27, L - .25, 1, -1.05, { tex: 'moquette', glow: .5 }).box(.25, 1, -1.28, L - .25, H, -1.26, { f: null, tex: 'trainwall', tint: [1, .95, .8], glow: .6 }).face([[.25, 1, -1.25], [L - .25, 1, -1.25], [L - .25, H, -1.25], [.25, H, -1.25]], [[0, .56], [7, .56], [7, 0], [0, 0]], [0, 0, 1], T.trainwall, [1, .95, .8], .65); o.box(.3, H - .06, -.3, L - .3, H - .01, .3, { tex: 'flat', tint: [1, .95, .8], glow: 1 });
  for (const e of [0, L - .2]) o.box(e, -.6, -1.3, e + .2, H + .1, 1.3, { tint: [.1, .1, .1] });
}
export const slab = o => { for (const s of [-1, 1]) o.face([[-.38, 0, s * .02], [.38, 0, s * .02], [.38, 2.1, s * .02], [-.38, 2.1, s * .02]], [[.02, 1], [.49, 1], [.49, .1], [.02, .1]], [0, 0, s], T.traindoor); };
export const nose = o => o.box(-.12, -.6, -1.34, 0, 2.5, 1.34, { l: 'trainfront', tex: 'rust' }).box(.0, -.6, -1.34, .05, 2.5, 1.34, { r: 'trainfront', tex: 'rust' });
export const beams = o => { for (const z of [-.86, .86]) o.box(.05, .72, z - .13, .08, .98, z + .13, { tex: 'flat', tint: [1, .97, .8], glow: 1 }); };
/** A door in one or two leaves, hung on the left end of an edge along +x. */
export const leaf = (o, w, h, look, both) => o.box(0, 0, -.035, w, h, .035, { f: look, b: look, tex: look === 'gate' ? 'metal' : 'steel', tint: [1, 1, 1], ...(look === 'gate' ? { t: null, u: null, l: null, r: null } : {}) });
