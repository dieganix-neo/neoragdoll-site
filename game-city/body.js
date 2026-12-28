// The guy's skeleton: 18 joints, 15 bones, and how the bones turn his mesh. There are no poses and no animations here or anywhere else:
// puppet.js throws the joints about with gravity, muscles, ropes and walls, and this file only finds out which way each bone then points.
// Joints are in the person's own frame: x forward, y up, z to the right.
export const J = { pelvis: 0, chest: 1, head: 2, nose: 3, shL: 4, elL: 5, haL: 6, shR: 7, elR: 8, haR: 9, hipL: 10, knL: 11, anL: 12, toL: 13, hipR: 14, knR: 15, anR: 16, toR: 17 };
export const NJ = 18, NB = 15;
const { pelvis, chest, head, nose, shL, elL, haL, shR, elR, haR, hipL, knL, anL, toL, hipR, knR, anR, toR } = J;

// His own measures, in metres, from the model (game-city-src/guy.json): a big head, a belly, long arms and very short legs.
// k: metres per unit of the model, low: the height of his soles in its units, stand: how high his hips are when he stands.
export const GUY = { k: .006534, low: -171.5, stand: .637, sh: [-.045, 1.105, .262], ua: .325, fa: .235, hip: [-.012, .43, .197], kn: [.004, .262, .224], an: [-.015, .088, .246] };
// Standing with his arms hanging down: the size of every body.
export const REST = (() => {
  const p = new Float32Array(NJ * 3), set = (i, x, y, z) => { p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z; }, g = GUY; set(pelvis, 0, g.stand, 0); set(chest, 0, 1.084, 0); set(head, .03, 1.5, 0); set(nose, .23, 1.5, 0);
  for (const [s, a, b, c, d, e, f, t] of [[-1, shL, elL, haL, hipL, knL, anL, toL], [1, shR, elR, haR, hipR, knR, anR, toR]]) { const [x, y, z] = g.sh; set(a, x, y, s * z); set(b, x - .02, y - g.ua * .985, s * (z + .05)); set(c, x + .03, y - (g.ua + g.fa) * .98, s * (z + .07)); set(d, g.hip[0], g.hip[1], s * g.hip[2]); set(e, g.kn[0], g.kn[1], s * g.kn[2]); set(f, g.an[0], g.an[1], s * g.an[2]); set(t, .085, .04, s * .25); }
  return p;
})();
export const BODY = [REST, REST].map(rest => ({ rest }));      // one build for everybody

// ---------- joints to bones ----------
// Every bone gets a frame (3 axes and an origin) from the joints round it. Column order: x, y, z axis, origin.
const F = new Float32Array(NB * 12);
function frame(o, i, p, at, xx, xy, xz, zx, zy, zz) {    // x axis is kept, z is made square to it
  const l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l; const d = zx * xx + zy * xy + zz * xz; zx -= d * xx; zy -= d * xy; zz -= d * xz; const m = Math.hypot(zx, zy, zz) || 1; zx /= m; zy /= m; zz /= m;
  const k = i * 12; o[k] = xx; o[k + 1] = xy; o[k + 2] = xz; o[k + 3] = zy * xz - zz * xy; o[k + 4] = zz * xx - zx * xz; o[k + 5] = zx * xy - zy * xx; o[k + 6] = zx; o[k + 7] = zy; o[k + 8] = zz; o[k + 9] = p[at * 3]; o[k + 10] = p[at * 3 + 1]; o[k + 11] = p[at * 3 + 2];
}
export function frames(p, o = F) {
  const X = i => p[i * 3], Y = i => p[i * 3 + 1], Z = i => p[i * 3 + 2];
  const ux = X(chest) - X(pelvis), uy = Y(chest) - Y(pelvis), uz = Z(chest) - Z(pelvis);
  for (const [i, at, l, r] of [[0, pelvis, hipL, hipR], [1, chest, shL, shR]]) {
    const rx = X(r) - X(l), ry = Y(r) - Y(l), rz = Z(r) - Z(l); frame(o, i, p, at, uy * rz - uz * ry, uz * rx - ux * rz, ux * ry - uy * rx, rx, ry, rz);
  }
  const fx = X(nose) - X(head), fy = Y(nose) - Y(head), fz = Z(nose) - Z(head), nx = X(head) - X(chest), ny = Y(head) - Y(chest), nz = Z(head) - Z(chest);
  frame(o, 2, p, head, fx, fy, fz, fy * nz - fz * ny, fz * nx - fx * nz, fx * ny - fy * nx);
  // Limbs: the long axis is known, the hinge comes from how the joint is bent, helped by the body when it is straight.
  const limb = (i, a, b, c, s, w) => {
    const ax = X(b) - X(a), ay = Y(b) - Y(a), az = Z(b) - Z(a), bx = X(c) - X(b), by = Y(c) - Y(b), bz = Z(c) - Z(b), h = .012, hx = o[w * 12 + 6], hy = o[w * 12 + 7], hz = o[w * 12 + 8];
    const zx = (ay * bz - az * by) * s + hx * h, zy = (az * bx - ax * bz) * s + hy * h, zz = (ax * by - ay * bx) * s + hz * h;
    for (const [n, at, dx, dy, dz] of [[i, a, ax, ay, az], [i + 1, b, bx, by, bz]]) {   // y axis up the bone, z the hinge
      const l = Math.hypot(dx, dy, dz) || 1, yx = -dx / l, yy = -dy / l, yz = -dz / l; frame(o, n, p, at, yy * zz - yz * zy, yz * zx - yx * zz, yx * zy - yy * zx, zx, zy, zz);
    }
  };
  limb(3, shL, elL, haL, 1, 1); limb(6, shR, elR, haR, 1, 1); limb(9, hipL, knL, anL, -1, 0); limb(12, hipR, knR, anR, -1, 0);
  for (const [n, f, at] of [[5, 4, haL], [8, 7, haR]]) { for (let k = 0; k < 9; k++) o[n * 12 + k] = o[f * 12 + k]; o[n * 12 + 9] = X(at); o[n * 12 + 10] = Y(at); o[n * 12 + 11] = Z(at); }
  for (const [n, a, t, w] of [[11, anL, toL, 10], [14, anR, toR, 13]]) frame(o, n, p, a, X(t) - X(a), Y(t) - Y(a), Z(t) - Z(a), o[w * 12 + 6], o[w * 12 + 7], o[w * 12 + 8]);
  return o;
}
// Where the bones were when he was modelled: standing, but with his arms straight out to the sides.
const MADE = (() => { const o = frames(REST, new Float32Array(NB * 12)), g = GUY; for (const [s, a] of [[-1, 3], [1, 6]]) [0, g.ua, g.ua + g.fa].forEach((d, i) => o.set([1, 0, 0, 0, 0, -s, 0, s, 0, g.sh[0], g.sh[1], s * (g.sh[2] + d)], (a + i) * 12)); return o; })();
// Skinning matrices (3 rows of 4 per bone): from the modelled shape to these joints, which are in the world.
export function skin(p, out, o, scale = 1) {
  frames(p); const R = MADE;
  for (let b = 0; b < NB; b++) {
    const k = b * 12, q = o + k, t0 = F[k + 9], t1 = F[k + 10], t2 = F[k + 11];
    for (let r = 0; r < 3; r++) {
      const a = F[k + r], c = F[k + 3 + r], d = F[k + 6 + r], m0 = (a * R[k] + c * R[k + 3] + d * R[k + 6]) * scale, m1 = (a * R[k + 1] + c * R[k + 4] + d * R[k + 7]) * scale, m2 = (a * R[k + 2] + c * R[k + 5] + d * R[k + 8]) * scale;
      out[q + r * 4] = m0; out[q + r * 4 + 1] = m1; out[q + r * 4 + 2] = m2; out[q + r * 4 + 3] = (r === 0 ? t0 : r === 1 ? t1 : t2) - m0 * R[k + 9] - m1 * R[k + 10] - m2 * R[k + 11];
    }
  }
}
// From a person's own frame to the world.
export function toWorld(q, x, y, z, a, s, out) { const c = Math.cos(a), n = Math.sin(a); for (let i = 0; i < NJ * 3; i += 3) { const u = q[i] * s, w = q[i + 2] * s; out[i] = x + u * c - w * n; out[i + 1] = y + q[i + 1] * s; out[i + 2] = z + u * n + w * c; } return out; }
