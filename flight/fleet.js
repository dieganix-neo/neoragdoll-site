// More planes, as lists of parts like the ones in models.js.
import { Shape, oval, wheel, blades, disc, PLANE_SHAPES } from '/flight/models.js?v=20261229154127';
const WHITE = '#dfe2e8', RED = '#e01822', INK = '#1a2036', DARK = '#15171c', STEEL = '#aeb4bf', GLASS = '#0e1c28';
const hull = (st, seg) => st.map(q => oval(q, seg)), shift = (rings, x, y = 0, z = 0) => rings.map(r => r.map(p => [p[0] + x, p[1] + y, p[2] + z]));
/** Both wings with their flaps and ailerons, and a tail. root, tip: [x, y, z of the front, depth]. */
function wings(parts, s, { root, tip, thick = .12, cut = .74, flap = [.12, .5], ail = [.55, .9], end = .92, col = WHITE, endCol = RED, moveCol = RED, lean = 0 }) {
  for (const x of [1, -1]) {
    const at = k => [x * (root[0] + (tip[0] - root[0]) * k), root[1] + (tip[1] - root[1]) * k, root[2] + (tip[2] - root[2]) * k, root[3] + (tip[3] - root[3]) * k], th = k => thick * (1 - .15 * k);
    s.wing(at(0), at(flap[0]), 0, 1, thick, col); s.wing(at(flap[0]), at(end), 0, cut, th(.5), col); if (ail[0] > flap[1]) s.wing(at(flap[1]), at(ail[0]), cut, 1, th(.5), col); if (end > ail[1]) s.wing(at(ail[1]), at(end), cut, 1, th(1), col); s.wing(at(end), at(1), 0, 1, th(1), endCol);
    for (const [[a, b], ch] of [[flap, 'flap'], [ail, x > 0 ? 'right' : 'left']]) { const q = new Shape(), p = at((a + b) / 2); q.wing(at(a), at(b), cut + .005, 1, th(.5), ch === 'flap' ? col : moveCol); parts.push({ s: q, ch, at: [p[0], p[1], p[2] + p[3] * cut], axis: [1, 0, -x * lean] }); }
  }
}
function tail(parts, s, { flat, tip, fin, top, thick = .09, col = WHITE, finCol = RED, moveCol = RED, cut = .62, all = false }) {
  for (const x of [1, -1]) { const A = [x * flat[0], ...flat.slice(1)], B = [x * tip[0], ...tip.slice(1)]; if (all) { const e = new Shape(); e.wing(A, B, 0, 1, thick, col); parts.push({ s: e, ch: 'tail', at: [0, flat[1], flat[2] + flat[3] * .6], axis: [1, 0, 0] }); } else { s.wing(A, B, 0, cut, thick, col); const e = new Shape(); e.wing(A, B, cut + .005, 1, thick, moveCol); parts.push({ s: e, ch: 'elevator', at: [0, flat[1], flat[2] + flat[3] * cut], axis: [1, 0, 0] }); } }
  if (fin) { s.wing(fin, top, 0, .7, thick, finCol); const r = new Shape(); r.wing(fin, top, .705, 1, thick, moveCol === finCol ? WHITE : moveCol); parts.push({ s: r, ch: 'rudder', at: [fin[0], (fin[1] + top[1]) / 2, (fin[2] + fin[3] * .7 + top[2] + top[3] * .7) / 2], axis: [0, 1, (top[2] + top[3] * .7 - fin[2] - fin[3] * .7) / (top[1] - fin[1])] }); }
}
/** Skin with paint by height: col(y, i, z). */
const painted = (s, st, seg, col, caps = true) => { const R = hull(st, seg); s.skin(R, (i, j) => col((R[i][j][1] + R[i + 1][j][1]) / 2, i, (st[i][0] + st[i + 1][0]) / 2, (R[i][j][0] + R[i + 1][j][0]) / 2), 4, caps); return s; };
const pod = (s, x, y, z, r, len, col = WHITE) => { s.skin(shift(hull([[z, r * .86, -r * .86, r * .86, 2], [z + .08, r, -r, r, 2], [z + len * .5, r * .98, -r * .98, r * .98, 2], [z + len, r * .55, -r * .55, r * .55, 2]], 20), x, y), (i) => [i ? col : STEEL, i ? 4 : 6], 4, false); s.tube('z', [x, y, z + .3], r * .84, r * .8, .5, '#0a0b0d', 0, 20); s.tube('z', [x, y, z + .02], .02, r * .3, .3, STEEL, 6, 12); s.tube('z', [x, y, z + len + .1], r * .5, r * .3, .7, '#4a4d55', 6, 16); };

function peregrine() {
  const body = new Shape(), nose = new Shape(), gear = new Shape(), w = new Shape(), parts = [], GREY = '#9aa3b1', PALE = '#b9c0cb', st = [[-8.1, .02, -.12, -.08, 2], [-7.4, .2, -.32, .1, 2], [-6.2, .42, -.52, .34, 2.1], [-5, .58, -.66, .52, 2.2], [-4.4, .64, -.72, .58, 2.3], [-3, .8, -.84, .66, 2.5], [-1.4, 1.05, -.92, .72, 3], [1, 1.2, -.92, .72, 3.4], [3.6, 1.15, -.78, .66, 3.2], [5.6, .95, -.56, .56, 2.8], [6.6, .82, -.44, .5, 2.6]];
  const paint = (y, i, z) => [i === 0 && z < -7 ? DARK : z < -6.6 ? INK : y > .36 && z < -4.2 ? DARK : y < -.45 ? '#7f8896' : z > 5.4 ? '#5a606c' : GREY, 4], R = hull(st, 30), col = k => (i, j) => paint((R[i + k][j][1] + R[i + k + 1][j][1]) / 2, i + k, (st[i + k][0] + st[i + k + 1][0]) / 2); nose.skin(R.slice(0, 5), col(0), 4, 'front'); body.skin(R.slice(4), col(4), 4, 'back');
  body.skin(hull([[-5.5, .1, .3, .5, 2], [-4.9, .36, .3, .95, 2], [-3.9, .47, .3, 1.32, 2], [-2.9, .46, .3, 1.36, 2], [-1.8, .36, .4, 1.12, 2], [0, .14, .5, .8, 2]], 22), GLASS, 5);
  for (const x of [1, -1]) { const I = shift(hull([[-3.1, .3, -.62, .26, 4], [-2.9, .34, -.66, .3, 4], [-.6, .36, -.72, .4, 4], [2.4, .12, -.4, .4, 3]], 18), x * 1.02); body.skin(I, PALE, 4, false); const c = I[0].map(p => [p[0], p[1], p[2] + .2]); for (let j = 1; j < 17; j++) body.tri(c[0], c[j], c[j + 1], '#07080a', 0); body.tube('z', [x * .46, .02, 6.9], .46, .37, 1, '#4a4d55', 6, 20); body.tube('z', [x * .46, .02, 7.33], .33, .33, .14, '#1c0f08', 0, 16);
    w.wing([x * 1.0, .1, -2.6, 2.6], [x * 1.9, .06, -.2, .5], 0, 1, .04, PALE); gear.stick([x * 1.1, -.5, 1.1], [x * 1.45, -1.45, 1.3], .07, STEEL); wheel(gear, [x * 1.45, -1.75, 1.3], .34);
    w.wing([x * .85, .55, 3.7, 2.2], [x * 1.45, 2.5, 5.4, 1.05], 0, .72, .06, PALE); const r = new Shape(); r.wing([x * .85, .55, 3.7, 2.2], [x * 1.45, 2.5, 5.4, 1.05], .725, 1, .06, RED); parts.push({ s: r, ch: 'rudder', at: [x * 1.15, 1.5, 5.75], axis: [x * .3, 1, .42] }); w.stick([x * 5.0, -.05, 1.3], [x * 5.0, -.05, 4.1], .05, INK, 4); }
  wings(parts, w, { root: [1.05, .05, -1.2, 4.6], tip: [4.95, -.05, 2, 1.35], thick: .055, flap: [.05, .5], ail: [.52, .9], cut: .78, end: .94, col: GREY, lean: .2, moveCol: PALE });
  tail(parts, w, { flat: [.9, .05, 4.9, 2.1], tip: [2.75, .0, 6.5, .9], thick: .06, col: PALE, all: true });
  gear.stick([0, -.5, -3.9], [0, -1.5, -4], .06, STEEL); wheel(gear, [0, -1.75, -4], .26);
  return { cabin: body, parts: [{ s: nose }, { s: w }, { s: gear, ch: 'gear' }, ...parts], flames: [[-.46, .02, 7.4, .32], [.46, .02, 7.4, .32]], lights: [[-5, 0, 2, 1, .05, .03], [5, 0, 2, .05, 1, .15], [0, .75, 6.6, 1, 1, 1]] };
}
function albatross() {
  const body = new Shape(), nose = new Shape(), gear = new Shape(), w = new Shape(), parts = [], S = 36, st = [[-18, .05, -.75, -.6, 2], [-17.4, .7, -1.35, .15, 2], [-16.4, 1.25, -1.75, .95, 2], [-15.2, 1.65, -1.95, 1.55, 2], [-14.1, 1.85, -2.02, 1.85, 2], [-13, 1.95, -2.05, 1.95, 2], ...Array.from({ length: 23 }, (_, i) => [-12 + i * 1, 1.98, -2.05, 1.98, 2]), [12, 1.8, -1.6, 1.98, 2], [14, 1.35, -.85, 1.95, 2], [16.2, .75, .15, 1.8, 2], [18.2, .16, 1.0, 1.55, 2]], R = hull(st, S);
  const col = k => (i, j) => { const a = i + k, y = (R[a][j][1] + R[a + 1][j][1]) / 2, z = (st[a][0] + st[a + 1][0]) / 2; if (z < -14.6 && z > -16.6 && y > .72 && y < 1.62) return [GLASS, 5]; if (y < -1.1) return [INK, 4]; if (y < -.72) return [RED, 4]; if (y > 1.1 && z > 11.5) return [RED, 4]; return [WHITE, 4]; };
  nose.skin(R.slice(0, 5), (i, j) => i === 3 && R[4][j][1] > 1 ? null : col(0)(i, j), 4, 'front'); body.skin(R.slice(4), col(4), 4, 'back');
  for (const x of [1, -1]) {
    for (let i = 0; i < 40; i++) { const z = -11.7 + i * .56, X = x * 1.975; if (i === 9 || i === 30) continue; const p = [[X, .42, z], [X, .42, z + .25], [X * .985, .78, z + .25], [X * .985, .78, z]]; x > 0 ? body.quad(p[1], p[0], p[3], p[2], GLASS, 3) : body.quad(p[0], p[1], p[2], p[3], GLASS, 3); }
    for (const z of [-13.1, 11.2]) { const X = x * 2.0, p = [[X, -.5, z], [X, -.5, z + .9], [X * .97, 1.3, z + .9], [X * .97, 1.3, z]], q = '#b9bec9'; x > 0 ? body.quad(p[1], p[0], p[3], p[2], q, 4) : body.quad(p[0], p[1], p[2], p[3], q, 4); }
    pod(w, x * 5.6, -1.95, -3.6, 1.02, 4.0); w.wing([x * 5.6, -1.2, -2.2, 3.4], [x * 5.62, -.7, -1.2, 3], 0, 1, .1, WHITE); w.wing([x * 16.6, .32, 4.2, 1.5], [x * 17.2, 2.1, 5.2, .7], 0, 1, .09, RED);
    gear.stick([x * 3.5, -1.2, 1.7], [x * 3.6, -2.9, 1.8], .14, STEEL); wheel(gear, [x * 3.35, -3.35, 1.8], .5); wheel(gear, [x * 3.95, -3.35, 1.8], .5);
  }
  body.skin(hull([[-4.4, .6, -2.2, -1.4, 3], [-3, 1.7, -2.45, -1.2, 3], [3, 1.7, -2.45, -1.2, 3], [5, .5, -2.1, -1.4, 3]], 20), WHITE, 4);
  wings(parts, w, { root: [1.6, -1.3, -4.2, 7], tip: [16.7, .3, 4.2, 1.6], thick: .11, flap: [.08, .58], ail: [.68, .93], cut: .76, end: .97, col: '#ccd1da', endCol: '#ccd1da', moveCol: '#b7bdc8', lean: .1 });
  tail(parts, w, { flat: [.6, 1.3, 13.6, 3.6], tip: [6.3, 1.65, 16.6, 1.5], fin: [0, 1.7, 11.6, 5.4], top: [0, 7.6, 16.4, 2.2], thick: .09, col: '#ccd1da', finCol: RED, moveCol: '#b7bdc8', cut: .68 });
  gear.stick([0, -1.6, -11.4], [0, -2.95, -11.5], .11, STEEL); wheel(gear, [-.22, -3.35, -11.5], .38); wheel(gear, [.22, -3.35, -11.5], .38);
  return { cabin: body, parts: [{ s: nose, front: true }, { s: w }, { s: gear, ch: 'gear', up: 1.5 }, ...parts], lights: [[-17.1, .5, 4.8, 1, .05, .03], [17.1, .5, 4.8, .05, 1, .15], [0, 2.1, 0, 1, .1, .1]] };
}
function pelican() {
  const body = new Shape(), nose = new Shape(), gear = new Shape(), w = new Shape(), parts = [], OLIVE = '#6d7a62', SAND = '#8b957c', st = [[-13.4, .05, -.5, -.3, 2], [-12.8, .75, -1.15, .35, 2], [-11.8, 1.3, -1.65, 1.05, 2.1], [-10.7, 1.65, -1.9, 1.85, 2.2], [-9.8, 1.85, -2, 2.3, 2.3], [-8.4, 2.0, -2.05, 2.5, 2.4], [0, 2.0, -2.05, 2.5, 2.4], [5, 2.0, -2.0, 2.5, 2.4], [8.5, 1.6, -.6, 2.5, 2.3], [12, .9, 1.0, 2.5, 2.2], [14.6, .2, 2.0, 2.6, 2]], R = hull(st, 32), col = k => (i, j) => { const a = i + k, y = (R[a][j][1] + R[a + 1][j][1]) / 2, z = (st[a][0] + st[a + 1][0]) / 2; if (z < -10 && z > -11.9 && y > .85) return [GLASS, 5]; return [y < -.9 ? SAND : z < -12.4 ? INK : OLIVE, 4]; };
  nose.skin(R.slice(0, 5), (i, j) => i === 3 && R[4][j][1] > 1.2 ? null : col(0)(i, j), 4, 'front'); body.skin(R.slice(4), col(4), 4, 'back'); const props = [];
  for (const x of [1, -1]) {
    for (const [X, z] of [[5, -3.5], [9.8, -3]]) { w.skin(shift(hull([[z - .9, .32, -.32, .32, 2], [z - .5, .5, -.62, .46, 2.2], [z + 1.4, .55, -.72, .5, 2.4], [z + 3.6, .22, -.2, .3, 2]], 18), x * X, 2.45), OLIVE, 4); w.tube('z', [x * X, 2.45, z - 1.1], .02, .3, .5, RED, 4, 14); props.push({ s: blades(4, 2.05, DARK), disc: disc(2.05), at: [x * X, 2.45, z - .98] }); }
    body.skin(shift(hull([[-1.6, .1, -1.9, -1.2, 3], [-.4, .5, -2.2, -.9, 3], [2.8, .5, -2.2, -.9, 3], [4.4, .1, -1.8, -1.2, 3]], 16), x * 2.1), SAND, 4); gear.stick([x * 2.2, -1.6, .8], [x * 2.2, -2.3, .8], .16, STEEL); for (const z of [.4, 2.0]) wheel(gear, [x * 2.2, -2.75, z], .52);
    for (let i = 0; i < 6; i++) { const z = -6.5 + i * 2.3, X = x * 2.0, p = [[X, .5, z], [X, .5, z + .4], [X * .99, .9, z + .4], [X * .99, .9, z]]; x > 0 ? body.quad(p[1], p[0], p[3], p[2], GLASS, 3) : body.quad(p[0], p[1], p[2], p[3], GLASS, 3); }
  }
  wings(parts, w, { root: [0, 2.55, -2.9, 4.6], tip: [19.4, 2.7, -1.6, 2.1], thick: .13, flap: [.12, .6], ail: [.64, .93], cut: .74, end: .97, col: OLIVE, endCol: RED, moveCol: SAND });
  tail(parts, w, { flat: [.1, 2.4, 11.4, 3.2], tip: [7.6, 2.5, 12.2, 1.7], fin: [0, 2.3, 9.6, 5.2], top: [0, 8.1, 13.2, 2.3], thick: .1, col: OLIVE, finCol: OLIVE, moveCol: SAND });
  gear.stick([0, -1.6, -8.9], [0, -2.4, -9], .12, STEEL); wheel(gear, [-.24, -2.75, -9], .4); wheel(gear, [.24, -2.75, -9], .4);
  return { cabin: body, parts: [{ s: nose, front: true }, { s: w }, { s: gear, ch: 'gear', up: 1.1 }, ...parts], props, lights: [[-19.5, 2.75, -.8, 1, .05, .03], [19.5, 2.75, -.8, .05, 1, .15], [0, 8.2, 14.5, 1, .1, .1]] };
}
function heron() {
  const body = new Shape(), nose = new Shape(), w = new Shape(), parts = [], YELLOW = '#f0b21a', st = [[-3.9, .4, -.36, .36, 2.2], [-3.7, .56, -.6, .5, 2.4], [-2.9, .64, -.72, .62, 2.6], [-2.3, .68, -.78, .74, 2.8], [-1.7, .7, -.8, 1.26, 3], [-1.5, .7, -.8, 1.34, 3], [1.6, .7, -.74, 1.36, 3], [2.4, .6, -.52, 1.16, 2.8], [4, .36, .0, .92, 2.4], [6, .1, .42, .72, 2]], R = hull(st, 28), col = k => (i, j) => { const a = i + k, y = (R[a][j][1] + R[a + 1][j][1]) / 2, z = (st[a][0] + st[a + 1][0]) / 2; if (y > .56 && y < 1.16 && (a === 3 || a === 5)) return [GLASS, 5]; if (a === 3 && y > .5) return [GLASS, 5]; return [y > -.05 && y < .16 ? INK : y <= -.05 ? YELLOW : WHITE, 4, z]; };
  nose.skin(R.slice(0, 4), col(0), 4, 'front'); body.skin(R.slice(3), col(3), 4, 'back'); nose.ball([0, 0, -3.9], .24, YELLOW, 4, 14);
  for (const x of [1, -1]) {
    w.stick([x * .66, -.55, -.2], [x * 3.5, 1.36, -.15], .06, WHITE, 4); const f = shift(hull([[-4.1, .05, .1, .22, 2], [-3.6, .32, -.22, .3, 2.2], [-2, .42, -.42, .34, 2.4], [.2, .42, -.42, .34, 2.4], [.25, .4, -.26, .34, 2.4], [2.8, .14, .06, .3, 2]], 18), x * 1.45, -1.62); w.skin(f, (i, j) => [j > 9 ? YELLOW : WHITE, 4], 4); for (const z of [-1.6, .6]) { w.stick([x * .5, -.7, z], [x * 1.45, -1.32, z - .1], .05, STEEL); } w.stick([x * .5, -.7, .5], [x * 1.45, -1.32, -1.5], .03, STEEL);
  }
  for (const z of [-1.7, .55]) w.stick([-1.45, -1.4, z], [1.45, -1.4, z], .04, STEEL);
  wings(parts, w, { root: [0, 1.38, -1.15, 1.95], tip: [7.4, 1.5, -.9, 1.5], thick: .13, flap: [.1, .52], ail: [.54, .9], end: .94, col: WHITE, endCol: YELLOW, moveCol: YELLOW });
  tail(parts, w, { flat: [.08, .66, 4.6, 1.3], tip: [2.5, .68, 4.8, .95], fin: [0, .7, 3.9, 1.9], top: [0, 2.55, 5.0, .95], col: WHITE, finCol: YELLOW, moveCol: INK });
  return { cabin: body, parts: [{ s: nose }, { s: w }, ...parts], props: [{ s: blades(3, 1.25), disc: disc(1.25), at: [0, 0, -4.02] }], lights: [[-7.4, 1.55, -.3, 1, .05, .03], [7.4, 1.55, -.3, .05, 1, .15], [0, 2.65, 5.7, 1, 1, 1]] };
}
function kite() {
  const body = new Shape(), nose = new Shape(), w = new Shape(), parts = []; const st = [[-3.3, .02, -.1, -.04, 2], [-3, .16, -.26, .08, 2], [-2.3, .27, -.4, .2, 2.1], [-1.9, .3, -.42, .24, 2.1], [-.9, .33, -.42, .3, 2.1], [.2, .3, -.36, .34, 2.1], [1.2, .17, -.16, .26, 2], [4.3, .07, .04, .2, 2]], paint = y => [y < -.2 ? RED : WHITE, 4]; painted(nose, st.slice(0, 4), 22, paint, 'front'); painted(body, st.slice(3), 22, paint, 'back');
  body.skin(hull([[-2.7, .06, .05, .16, 2], [-2.2, .24, .05, .42, 2], [-1.5, .3, .05, .62, 2], [-.8, .29, .1, .62, 2], [-.1, .12, .2, .42, 2]], 18), GLASS, 5);
  wings(parts, w, { root: [0, .3, -.5, .92], tip: [8.6, .85, -.15, .36], thick: .13, flap: [.05, .5], ail: [.54, .93], cut: .8, end: .96, col: WHITE }); tail(parts, w, { flat: [0, 1.32, 3.9, .55], tip: [1.35, 1.34, 4.02, .36], fin: [0, .1, 3.4, 1.05], top: [0, 1.36, 3.86, .66], thick: .1, moveCol: WHITE });
  wheel(body, [0, -.68, -1.0], .2, [0, -.35, -.9]); body.stick([0, -.2, 4], [0, -.45, 4.05], .04, DARK); for (const x of [1, -1]) w.stick([x * 5.5, .5, .1], [x * 5.5, .2, .15], .02, STEEL);
  return { cabin: body, parts: [{ s: nose }, { s: w }, ...parts], lights: [[-8.6, .9, 0, 1, .05, .03], [8.6, .9, 0, .05, 1, .15], [0, 1.45, 4.5, 1, 1, 1]] };
}
function hummingbird() {
  const body = new Shape(), nose = new Shape(), w = new Shape(), BLUE = '#1f6fc9', st = [[-3, .12, -.5, -.2, 2], [-2.8, .5, -.82, .2, 2.1], [-2.3, .82, -1, .62, 2.3], [-1.7, .95, -1.04, .95, 2.4], [-1.2, .98, -1.05, 1.04, 2.5], [.6, .96, -1, 1.08, 2.5], [1.5, .72, -.7, 1.06, 2.4], [2.4, .34, .1, .96, 2.2], [6.9, .13, .5, .8, 2]], R = hull(st, 28), col = k => (i, j) => { const a = i + k, y = (R[a][j][1] + R[a + 1][j][1]) / 2; if (y > -.32 && a < 4) return [GLASS, 5]; if (y > -.1 && y < .75 && a === 4) return [GLASS, 5]; return [y < -.5 ? INK : a > 6 ? BLUE : y < -.36 ? WHITE : BLUE, 4]; };
  body.skin(R.slice(0, 5), col(0), 4, 'front'); nose.skin(R.slice(4), col(4), 4, 'back');
  w.skin(hull([[-.9, .3, 1, 1.24, 3], [-.4, .46, 1, 1.5, 3], [1, .46, 1, 1.5, 3], [2.2, .2, .9, 1.24, 3]], 18), WHITE, 4); w.tube('y', [0, 1.66, 0], .1, .08, .5, STEEL, 6, 12); w.ball([0, 1.94, 0], .16, DARK, 6, 10);
  for (const x of [1, -1]) { w.stick([x * 1.15, -1.58, -2], [x * 1.15, -1.58, 1.6], .05, STEEL); w.stick([x * 1.15, -1.58, -2], [x * 1.12, -1.4, -2.35], .05, STEEL); for (const z of [-1.1, .8]) w.stick([x * 1.15, -1.56, z], [x * .6, -.92, z], .045, STEEL); w.wing([x * .1, .66, 5.2, .6], [x * 1.2, .66, 5.3, .5], 0, 1, .1, WHITE); }
  w.wing([0, .6, 6.1, 1.2], [0, 2.0, 7, .6], 0, 1, .09, WHITE); w.wing([0, .6, 6.3, .8], [0, -.2, 6.8, .4], 0, 1, .09, WHITE);
  const main = new Shape(); for (let i = 0; i < 4; i++) { const a = i / 4 * 6.2832, c = Math.cos(a), q = Math.sin(a), P = (d, k) => [c * d - q * k, q * d + c * k, 0]; for (const [m, n, e, f, col_] of [[.25, .9, .07, .14, DARK], [.9, 4.7, .14, .14, '#30343d'], [4.7, 5.1, .14, .12, HOT]]) main.quad(P(m, -e), P(n, -f), P(n, f), P(m, e), col_, 0); }
  return { cabin: body, parts: [{ s: nose }, { s: w }], props: [{ s: main, disc: disc(5.1), at: [0, 1.93, 0], lie: 'y', rate: .55 }, { s: blades(2, .85, DARK), disc: disc(.85), at: [.22, .95, 6.95], lie: 'x', rate: 1.6 }], lights: [[-1.2, .7, 5.5, 1, .05, .03], [1.2, .7, 5.5, .05, 1, .15], [0, 2.05, 7.4, 1, .1, .1]] };
}
const HOT = '#ffd84d';
Object.assign(PLANE_SHAPES, { peregrine, albatross, pelican, heron, kite, hummingbird });
