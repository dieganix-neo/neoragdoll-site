// A small mesh builder. Everything in the city is made with it: walls, roofs, boxes and tubes with a texture layer, a tint and a "lit at night" number.
export const T = { plain: 0, stock: 1, red: 2, render: 3, pebble: 4, slate: 5, tile: 6, asphalt: 7, paving: 8, grass: 9, garden: 10, concrete: 11, path: 12, wood: 13, metal: 14, door: 15, win1: 16, win2: 17, win3: 18, win4: 19, office: 20, shop: 21, leaf: 22, ballast: 23, plaza: 24, sign1: 25, sign2: 26, graffiti: 27, railing: 28, farhouse: 29, farflat: 30, shutter: 31, palisade: 32, foliage: 33, farshop: 34, sheen: 35 };
// metres covered by one repeat of each texture
export const SIZE = [4, 1.8, 1.8, 3, 2, 2.4, 2.4, 6, 2.4, 5, 5, 4, 4, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1.4, 3, 3, 1, 1, 1, 1.2, 1, 1, 1, 1.2, 3, 1, 1];
export const rng = seed => { let a = (seed * 2654435761) >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
export const pick = (r, a) => a[r() * a.length | 0];
const rgb = c => [c >> 16 & 255, c >> 8 & 255, c & 255];
export const shade = (c, k) => { const [r, g, b] = rgb(c); const f = v => Math.max(0, Math.min(255, v * k)) | 0; return f(r) << 16 | f(g) << 8 | f(b); };

export class Kit {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.idx = []; this.n = 0; this.at(0, 0, 0, 0); }
  // Local frame: u along the front, y up, v out of the front. `ang` is the direction the front faces.
  at(x, y, z, ang) { this.x = x; this.y = y; this.z = z; this.ox = Math.cos(ang); this.oz = Math.sin(ang); this.rx = -this.oz; this.rz = this.ox; return this; }
  vert(u, y, v, nu, ny, nv, s, t, layer, c, lit) {
    this.pos.push(this.x + this.rx * u + this.ox * v, this.y + y, this.z + this.rz * u + this.oz * v);
    this.nor.push((this.rx * nu + this.ox * nv) * 127, ny * 127, (this.rz * nu + this.oz * nv) * 127, lit);
    this.uv.push(s, t); this.col.push(c >> 16 & 255, c >> 8 & 255, c & 255, layer); return this.n++;
  }
  // Any flat shape with corners in order; `n` is the way it faces. uvs: per corner, in repeats.
  face(P, n, layer, c, uvs, lit = 0) {
    const a = P[0], b = P[1], d = P[2], e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    // the local frame (u, y, v) is left-handed seen in the world, so the sign is turned round here once and for all
    const s = -((e1[1] * e2[2] - e1[2] * e2[1]) * n[0] + (e1[2] * e2[0] - e1[0] * e2[2]) * n[1] + (e1[0] * e2[1] - e1[1] * e2[0]) * n[2]), o = this.n;
    for (let i = 0; i < P.length; i++) this.vert(P[i][0], P[i][1], P[i][2], n[0], n[1], n[2], uvs[i][0], uvs[i][1], layer, c, lit);
    for (let i = 1; i < P.length - 1; i++) s > 0 ? this.idx.push(o, o + i, o + i + 1) : this.idx.push(o, o + i + 1, o + i);
  }
  wall(u0, u1, y0, y1, v, layer, c, out = 1, stretch = false, lit = 0, uvb) {
    if (u1 - u0 < .004 || y1 - y0 < .004) return; stretch ||= !!uvb; const S = SIZE[layer], q = uvb || (stretch ? [0, 0, 1, 1] : [u0 / S, y0 / S, u1 / S, y1 / S]);
    this.face([[u0, y0, v], [u1, y0, v], [u1, y1, v], [u0, y1, v]], [0, 0, out], layer, c, out > 0 && stretch ? [[q[2], q[1]], [q[0], q[1]], [q[0], q[3]], [q[2], q[3]]] : [[q[0], q[1]], [q[2], q[1]], [q[2], q[3]], [q[0], q[3]]], lit);
  }
  side(v0, v1, y0, y1, u, layer, c, out = 1, stretch = false, lit = 0) {
    if (v1 - v0 < .004 || y1 - y0 < .004) return; const S = SIZE[layer], q = stretch ? [0, 0, 1, 1] : [v0 / S, y0 / S, v1 / S, y1 / S];
    this.face([[u, y0, v0], [u, y0, v1], [u, y1, v1], [u, y1, v0]], [out, 0, 0], layer, c, [[q[0], q[1]], [q[2], q[1]], [q[2], q[3]], [q[0], q[3]]], lit);
  }
  flat(u0, u1, v0, v1, y, layer, c, up = 1) { const S = SIZE[layer]; this.face([[u0, y, v0], [u1, y, v0], [u1, y, v1], [u0, y, v1]], [0, up, 0], layer, c, [[u0 / S, v0 / S], [u1 / S, v0 / S], [u1 / S, v1 / S], [u0 / S, v1 / S]]); }
  // faces: any of f(ront) b(ack) l r t(op) d(own)
  box(u0, u1, y0, y1, v0, v1, layer, c, faces = 'fblrt', lit = 0) {
    for (const f of faces) f === 'f' ? this.wall(u0, u1, y0, y1, v1, layer, c, 1, false, lit) : f === 'b' ? this.wall(u0, u1, y0, y1, v0, layer, c, -1, false, lit) : f === 'l' ? this.side(v0, v1, y0, y1, u0, layer, c, -1) : f === 'r' ? this.side(v0, v1, y0, y1, u1, layer, c, 1) : this.flat(u0, u1, v0, v1, f === 't' ? y1 : y0, layer, c, f === 't' ? 1 : -1);
  }
  // Sloping face through three or more points; the texture runs along u and up the slope.
  slope(P, layer, c, down) {
    const [a, b, d] = P, e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const l = Math.hypot(...n) || 1; n = n.map(v => v / l); if (n[1] < 0 !== !!down) n = n.map(v => -v);
    const S = SIZE[layer], h = Math.hypot(n[0], n[2]) || 1, tu = [n[2] / h, 0, -n[0] / h], tv = [n[1] * tu[2], n[2] * tu[0] - n[0] * tu[2], -n[1] * tu[0]];
    this.face(P, n, layer, c, P.map(p => h < .02 ? [p[0] / S, p[2] / S] : [(p[0] * tu[0] + p[2] * tu[2]) / S, (p[0] * tv[0] + p[1] * tv[1] + p[2] * tv[2]) / S]));
  }
  tube(u, v, y0, y1, r0, r1, layer, c, n = 8, cap = true, lit = 0) {
    const o = this.n, S = SIZE[layer];
    for (let i = 0; i <= n; i++) { const a = i / n * 6.28318, cu = Math.cos(a), cv = Math.sin(a), k = (r0 - r1) / (y1 - y0 || 1), m = Math.hypot(1, k); this.vert(u + cu * r0, y0, v + cv * r0, cu / m, k / m, cv / m, i / n * 6.28 * r0 / S, y0 / S, layer, c, lit); this.vert(u + cu * r1, y1, v + cv * r1, cu / m, k / m, cv / m, i / n * 6.28 * r0 / S, y1 / S, layer, c, lit); }
    for (let i = 0; i < n; i++) { const a = o + i * 2; this.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    if (cap && r1 > .01) { const P = []; for (let i = 0; i < n; i++) { const a = i / n * 6.28318; P.push([u + Math.cos(a) * r1, y1, v + Math.sin(a) * r1]); } this.face(P, [0, 1, 0], layer, c, P.map(p => [p[0] / S, p[2] / S]), lit); }
  }
  // A lumpy ball, for tree crowns and bushes.
  blob(u, y, v, r, ry, layer, c, seed = 1, n = 8, m = 5) {
    const o = this.n, R = rng(seed * 97 + 13), w = []; for (let i = 0; i < 6; i++) w.push([R() * 6.28, 1 + (R() * 3 | 0), R() * 6.28, 1 + (R() * 2 | 0)]);
    const S = SIZE[layer];
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      const a = i / n * 6.28318, b = (j / m - .5) * 3.14159, cb = Math.cos(b); let k = 1; for (const [p, f, q, g] of w) k += .045 * Math.sin(a * f + p) * Math.cos(b * g * 2 + q);
      const nx = Math.cos(a) * cb, ny = Math.sin(b), nz = Math.sin(a) * cb, d = .62 + .38 * (ny * .5 + .5); this.vert(u + nx * r * k, y + ny * ry * k, v + nz * r * k, nx * .85, Math.min(1, ny * .8 + .35), nz * .85, a * r / S, b * ry / S, layer, shade(c, d), 0);
    }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = o + j * (n + 1) + i, b = a + n + 1; if (j) this.idx.push(a, a + 1, b); if (j < m - 1) this.idx.push(a + 1, b + 1, b); if (!j) this.idx.push(a, b + 1, b); }
  }
  arrays() {
    const n = this.n; return { n, pos: new Float32Array(this.pos), nor: new Int8Array(this.nor), uv: new Float32Array(this.uv), col: new Uint8Array(this.col), idx: n < 65536 ? new Uint16Array(this.idx) : new Uint32Array(this.idx) };
  }
}
