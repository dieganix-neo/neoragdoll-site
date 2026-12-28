// The ground of one square: roads, pavements, kerbs, water, garden walls, paint. And the structures that cross many squares: flyovers, tunnel, railway.
import { Kit, T, SIZE, shade, rng, pick } from '/game-city/kit.js?v=20261228215037';
import { height, HALF, CH, SHORE, shore } from '/game-city/data.js?v=20261228215037';
const LOOK = { road: [T.asphalt, 0xa8a8ae, 0], bus: [T.asphalt, 0xc07060, 0], pave: [T.paving, 0xe4e2dc, .12], kerb: [T.concrete, 0xe2dfd8, .12], garden: [T.garden, 0xf0f0e8, .12], park: [T.grass, 0xffffff, .12], yard: [T.concrete, 0xc4c2bc, .12], path: [T.path, 0xf0ece0, .12], plaza: [T.plaza, 0xf4f0ea, .12], water: [T.sheen, 0x3d5a62, -2.6], lake: [T.sheen, 0x46666a, -.35], runway: [T.asphalt, 0x9a9aa2, .12], meadow: [T.grass, 0xeaeccc, .12], verge: [T.grass, 0xf0f2dc, .12], ballast: [T.ballast, 0xe0dcd4, .12], marsh: [T.garden, 0xe8f0c8, .12], sand: [T.path, 0xfff0cc, .12], shoreline: [T.path, 0xf4e0b4, .12] };

export function ground(c, ci, cj, mats, hill) {
  const k = new Kit(), wat = new Kit(), x0 = -HALF + ci * CH, z0 = -HALF + cj * CH;
  for (let m = 0; m < mats.length; m++) {
    const P = c['g' + m]; if (!P) continue; const [layer, col, y] = LOOK[mats[m]], S = SIZE[layer], slip = mats[m] === 'shoreline', K = mats[m] === 'water' || mats[m] === 'lake' ? wat : k, o = K.n, I = c['i' + m];
    for (let i = 0; i < P.length; i += 2) { const x = x0 + P[i] / 128, z = z0 + P[i + 1] / 128; K.vert(z, y + height(x, z) + (slip ? shore(x, z) : 0), x, 0, 1, 0, x / S, z / S, layer, col, 0); }
    for (let i = 0; i < I.length; i += 3) K.idx.push(o + I[i], o + I[i + 1], o + I[i + 2]);
  }
  // upright faces along lines: kerbs, quays, bridge sides, walls
  k.at(0, 0, 0, 0);
  const seg = (key, f) => { const L = c['l_' + key]; if (L) for (let i = 0; i < L.length; i += 4) { const a = x0 + L[i] / 128, b = z0 + L[i + 1] / 128, e = x0 + L[i + 2] / 128, g = z0 + L[i + 3] / 128, l = Math.hypot(e - a, g - b); if (l > .02) f(a, b, e, g, l, (e - a) / l, (g - b) / l, height(a, b), height(e, g)); } };
  // both ways round, because the lines do not say which side is which
  const up = (a, b, e, g, ya, yb, za, zb, layer, col, s0 = 0) => { const l = Math.hypot(e - a, g - b), nx = -(g - b) / l, nz = (e - a) / l, S = SIZE[layer], q = [[s0 / S, 0], [(s0 + l) / S, 0], [(s0 + l) / S, (zb - yb) / S], [s0 / S, (za - ya) / S]]; if (layer === T.railing || layer === T.palisade) { q[2][1] = q[3][1] = 1; } for (const s of [1, -1]) k.face([[b, ya, a], [g, yb, e], [g, zb, e], [b, za, a]], [nz * s, 0, nx * s], layer, col, q); };
  seg('kerb', (a, b, e, g, l, dx, dz, h0, h1) => up(a, b, e, g, h0, h1, h0 + .12, h1 + .12, T.concrete, 0xc4c0b6));
  seg('quay', (a, b, e, g, l, dx, dz, h0, h1) => { up(a, b, e, g, h0 - 3, h1 - 3, h0 + .12, h1 + .12, T.stock, 0xb8a890); up(a, b, e, g, h0 + .12, h1 + .12, h0 + 1.2, h1 + 1.2, T.railing, 0x3a4a44); });
  seg('lake', (a, b, e, g, l, dx, dz, h0, h1) => up(a, b, e, g, h0 - .8, h1 - .8, h0 + .12, h1 + .12, T.concrete, 0xb8a888));
  const thick = (a, b, e, g, w, h, h0, h1, layer, col, cap) => { const l = Math.hypot(e - a, g - b), nx = -(g - b) / l * w, nz = (e - a) / l * w; const S = SIZE[layer]; for (const s of [1, -1]) k.face([[b + nz * s, h0, a + nx * s], [g + nz * s, h1, e + nx * s], [g + nz * s, h1 + h, e + nx * s], [b + nz * s, h0 + h, a + nx * s]], [nz * s / w, 0, nx * s / w], layer, col, [[0, 0], [l / S, 0], [l / S, h / S], [0, h / S]]); const c2 = cap ? w + .05 : w; const mx = nx / w * c2, mz = nz / w * c2; k.face([[b + mz, h0 + h, a + mx], [g + mz, h1 + h, e + mx], [g - mz, h1 + h, e - mx], [b - mz, h0 + h, a - mx]], [0, 1, 0], cap ? T.concrete : layer, cap ? 0xe4dccc : col, [[0, 0], [l / S, 0], [l / S, .1], [0, .1]]); const t = (e - a) / l, q = (g - b) / l; for (const [px, pz, hh, s] of [[a, b, h0, -1], [e, g, h1, 1]]) k.face([[pz + nz, hh, px + nx], [pz - nz, hh, px - nx], [pz - nz, hh + h, px - nx], [pz + nz, hh + h, px + nx]], [q * s, 0, t * s], layer, col, [[0, 0], [w * 2 / S, 0], [w * 2 / S, h / S], [0, h / S]]); };
  seg('bridge', (a, b, e, g, l, dx, dz, h0, h1) => { up(a, b, e, g, h0 - 1.3, h1 - 1.3, h0 + .12, h1 + .12, T.concrete, 0xd0c8b8); thick(a, b, e, g, .14, 1.1, h0 + .1, h1 + .1, T.concrete, 0xe0d8c8, true); });
  // the ends of the beach, where flat ground stands above the slope
  for (const x of [SHORE.x0, SHORE.x1]) if (x >= x0 && x < x0 + CH && z0 < SHORE.z1 && z0 + CH > SHORE.z0) { const a = Math.max(z0, SHORE.z0), b = Math.min(z0 + CH, SHORE.z1), s = x === SHORE.x0 ? 1 : -1, h = height(x, a), xi = x + s * .01; k.face([[a, h + .12 + shore(xi, a), x], [b, h + .12 + shore(xi, b), x], [b, h + .12, x], [a, h + .12, x]], [0, 0, s], T.stock, 0xc8b898, [[0, 0], [30, 0], [30, 1.5], [0, 1.5]]); }
  let w = 0; seg('brick', (a, b, e, g, l, dx, dz, h0, h1) => { const red = (a * 7 + b * 3 | 0) % 5 < 2; thick(a, b, e, g, .11, 1.75, h0 + .1, h1 + .1, red ? T.red : T.stock, 0xf0e0c8, true); const r = rng((a * 13 + b * 7 | 0) & 65535); if (l > 3.2 && r() < .16) { const q = r() * 16 | 0, sx = q % 4 / 4, sy = 1 - (q >> 2) / 4, t = (l / 2 - 1.1) / l, u = (l / 2 + 1.1) / l, nx = -dz * .125, nz = dx * .125; for (const s of [1, -1]) { const A = [b + (g - b) * t + nz * s, 0, a + (e - a) * t + nx * s], B = [b + (g - b) * u + nz * s, 0, a + (e - a) * u + nx * s], y0 = Math.min(h0, h1) + .3, f = s > 0; k.face([[A[0], y0, A[2]], [B[0], y0, B[2]], [B[0], y0 + 1.35, B[2]], [A[0], y0 + 1.35, A[2]]], [dx * s, 0, -dz * s], T.graffiti, 0xffffff, f ? [[sx, sy - .25], [sx + .25, sy - .25], [sx + .25, sy], [sx, sy]] : [[sx + .25, sy - .25], [sx, sy - .25], [sx, sy], [sx + .25, sy]]); } } });
  seg('hedge', (a, b, e, g, l, dx, dz, h0, h1) => thick(a, b, e, g, .28, 1.05, h0 + .1, h1 + .1, T.leaf, 0xa8c488, false));
  seg('palisade', (a, b, e, g, l, dx, dz, h0, h1) => up(a, b, e, g, h0 + .1, h1 + .1, h0 + 2.3, h1 + 2.3, T.palisade, 0x8a9a94));
  seg('rail', (a, b, e, g, l, dx, dz, h0, h1) => up(a, b, e, g, h0 + .1, h1 + .1, h0 + 1.5, h1 + 1.5, T.palisade, 0x2a4a6a));
  // road paint sits just above the road
  const paint = new Kit(); for (const [key, col] of [['m_w', 0xf2f2ee], ['m_y', 0xe8c02a]]) { const M = c[key]; if (M) for (let i = 0; i < M.length; i += 8) { const P = []; for (let j = 0; j < 8; j += 2) { const x = x0 + M[i + j] / 100, z = z0 + M[i + j + 1] / 100; P.push([z, height(x, z) + .012, x]); } paint.face(P, [0, 1, 0], T.plain, col, [[0, 0], [1, 0], [1, .1], [0, .1]]); } }
  return { ground: k, water: wat, paint };
}

// A strip along cross-sections [x, z, dx, dz, y], between offsets l0 and l1 to the left.
function strip(k, S, l0, l1, dy, layer, col, up = 1, dy1 = dy) {
  let s = 0; const W = SIZE[layer];
  for (let i = 0; i + 1 < S.length; i++) { const [a, b] = [S[i], S[i + 1]], d = Math.hypot(b[0] - a[0], b[1] - a[1]), P = (q, l, y) => [q[1] - q[2] * l, height(q[0], q[1]) + q[4] + y, q[0] + q[3] * l]; k.face([P(a, l0, dy), P(b, l0, dy), P(b, l1, dy1), P(a, l1, dy1)], [0, up, 0], layer, col, [[s / W, l0 / W], [(s + d) / W, l0 / W], [(s + d) / W, l1 / W], [s / W, l1 / W]]); s += d; }
}
function face(k, S, l, y0, y1, layer, col, side) {   // y0, y1: functions of a section, or numbers above the deck
  let s = 0; const W = SIZE[layer], f = (y, q) => typeof y === 'function' ? y(q) : q[4] + y;
  for (let i = 0; i + 1 < S.length; i++) { const a = S[i], b = S[i + 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]), ha = height(a[0], a[1]), hb = height(b[0], b[1]), p = (q, y) => [q[1] - q[2] * l, y, q[0] + q[3] * l], A0 = ha + f(y0, a), A1 = ha + f(y1, a), B0 = hb + f(y0, b), B1 = hb + f(y1, b); if (A1 - A0 > .01 || B1 - B0 > .01) k.face([p(a, A0), p(b, B0), p(b, B1), p(a, A1)], [-a[2] * side, 0, a[3] * side], layer, col, [[s / W, 0], [(s + d) / W, 0], [(s + d) / W, (B1 - B0) / W], [s / W, (A1 - A0) / W]]); s += d; }
}
function barrier(k, S, l, w, h, layer, col) { face(k, S, l + w, 0, h, layer, col, 1); face(k, S, l - w, 0, h, layer, col, -1); strip(k, S, l - w, l + w, h, layer, shade(col, 1.06)); }
const lanesPaint = (k, S) => { for (const s of [1, -1]) { strip(k, S, s * 1.95 - .08, s * 1.95 + .08, .02, T.plain, 0xf2f2ee); strip(k, S, s * 12.9 - .1, s * 12.9 + .1, .02, T.plain, 0xf2f2ee); } let d = 0; for (let i = 0; i + 1 < S.length; i++) { const l = Math.hypot(S[i + 1][0] - S[i][0], S[i + 1][1] - S[i][1]); if (Math.floor(d / 9) !== Math.floor((d + l) / 9)) for (const o of [5.7, 9.3, -5.7, -9.3]) { const a = S[i], b = S[i + 1], t = Math.min(1, 3 / l), m = a.map((v, j) => v + (b[j] - v) * t); strip(k, [a, m], o - .06, o + .06, .02, T.plain, 0xf2f2ee); } d += l; } };

export function structure(s, all) {
  const k = new Kit(), paint = new Kit();
  if (s.kind === 'fly') {
    const S = s.sec, W = 13.5, lowY = q => q[4] < 5.2 ? -.6 : q[4] - 1.2;
    strip(k, S, -W, W, 0, T.asphalt, 0xa0a0a8); strip(k, S.filter(q => q[4] >= 5), -W - .3, W + .3, -1.2, T.concrete, 0xb0aca4, -1); lanesPaint(paint, S);
    for (const sd of [1, -1]) { face(k, S, sd * (W + .3), lowY, 1.05, T.concrete, 0xdcd8ce, sd); face(k, S, sd * (W - .05), 0, 1.05, T.concrete, 0xd0ccc2, -sd); strip(k, S, sd > 0 ? W - .05 : -W - .3, sd > 0 ? W + .3 : -W + .05, 1.05, T.concrete, 0xe8e4da); }
    barrier(k, S, 0, .3, .85, T.concrete, 0xd8d4ca);
    // the end walls where the solid ramp gives way to open deck
    for (let i = 1; i < S.length; i++) if (S[i][4] >= 5.2 !== S[i - 1][4] >= 5.2) { const q = S[i][4] >= 5.2 ? S[i] : S[i - 1], sg = S[i][4] >= 5.2 ? 1 : -1, h = height(q[0], q[1]); k.face([[-1, 1], [1, 1]].map(([l]) => [q[1] - q[2] * l * (W + .3), h - .6, q[0] + q[3] * l * (W + .3)]).concat([[1], [-1]].map(([l]) => [q[1] - q[2] * l * (W + .3), h + q[4] - 1.2, q[0] + q[3] * l * (W + .3)])), [q[3] * sg, 0, q[2] * sg], T.concrete, 0xc8c4ba, [[0, 0], [7, 0], [7, 1.4], [0, 1.4]]); }
    for (const [x, z, dx, dz, y] of s.piers) { const h = height(x, z); k.at(x, h, z, Math.atan2(dz, dx)); for (const l of [-8, 8]) k.tube(l, 0, -.5, y - 1.9, .8, .8, T.concrete, 0xd4d0c6, 14, false); k.box(-W + 1, W - 1, y - 2, y - 1.15, -.9, .9, T.concrete, 0xd4d0c6, 'fblrd'); k.at(0, 0, 0, 0); }
  } else if (s.kind === 'cut') {
    const S = s.sec, W = 13.5; strip(k, S, -14, 14, 0, T.asphalt, 0x94949c); lanesPaint(paint, S); barrier(k, S, 0, .3, .85, T.concrete, 0xd8d4ca); let d = 0; const D = S.map((q, i) => i ? d += Math.hypot(q[0] - S[i - 1][0], q[1] - S[i - 1][1]) : 0), [c0, c1] = s.cover, inn = S.filter((q, i) => D[i] >= c0 - .5 && D[i] <= c1 + .5), out = [S.filter((q, i) => D[i] <= c0 + .5), S.filter((q, i) => D[i] >= c1 - .5)];
    for (const o of out) for (const sd of [1, -1]) { face(k, o, sd * 14, 0, () => .12, T.concrete, 0xccc8be, -sd); face(k, o, sd * 14.0, () => .1, () => 1.2, T.concrete, 0xdcd8ce, -sd); face(k, o, sd * 14.28, () => .1, () => 1.2, T.concrete, 0xdcd8ce, sd); const flatTop = o.map(q => [q[0], q[1], q[2], q[3], 1.2]); strip(k, flatTop, sd > 0 ? 14 : -14.28, sd > 0 ? 14.28 : -14, 0, T.concrete, 0xe8e4da); }
    for (const sd of [1, -1]) { face(k, inn, sd * 14, 0, 2.6, T.plain, 0xe8e6da, -sd); face(k, inn, sd * 14, 2.6, () => -.9, T.concrete, 0xb8b4aa, -sd); const lamp = inn.map(q => [q[0], q[1], q[2], q[3], -1.05]); let run = 0; for (let i = 0; i + 1 < lamp.length; i += 2) { const o = k.n; strip(k, [lamp[i], lamp[i + 1]], sd * 7 - .2, sd * 7 + .2, 0, T.win3, 0xffffff, -1); for (let j = o; j < k.n; j++) k.nor[j * 4 + 3] = 1; } }
    strip(k, inn.map(q => [q[0], q[1], q[2], q[3], -.9]), -14, 14, 0, T.concrete, 0x9a968e, -1);
    for (const [q, sg] of [[inn[0], -1], [inn[inn.length - 1], 1]]) { const h = height(q[0], q[1]), P = (l, y) => [q[1] - q[2] * l, h + y, q[0] + q[3] * l]; k.face([P(-14, -1.9), P(14, -1.9), P(14, 1.2), P(-14, 1.2)], [q[3] * sg, 0, q[2] * sg], T.concrete, 0xe0dcd2, [[0, 0], [7, 0], [7, .8], [0, .8]]); k.face([P(-14, .1), P(14, .1), P(14, 1.2), P(-14, 1.2)], [-q[3] * sg, 0, -q[2] * sg], T.concrete, 0xe0dcd2, [[0, 0], [7, 0], [7, .3], [0, .3]]); k.face([P(-14, -1.9), P(14, -1.9), P(14, -.9), P(-14, -.9)], [-q[3] * sg, 0, -q[2] * sg], T.concrete, 0xb0aca2, [[0, 0], [7, 0], [7, .3], [0, .3]]); }
  } else {
    // the railway: brick arches where there is room, steel spans over roads and water
    const P = s.piers, Y = s.y;
    const line = all.rail; let S = []; const tot = []; { let d = 0; for (let i = 0; i < line.length; i++) { if (i) d += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]); tot.push(d); } const L = d; for (let d2 = 0; d2 <= L; d2 += 8) { let i = 1; while (tot[i] < d2 && i < tot.length - 1) i++; const t = (d2 - tot[i - 1]) / (tot[i] - tot[i - 1]), a = line[i - 1], b = line[i], m = Math.hypot(b[0] - a[0], b[1] - a[1]); S.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (b[0] - a[0]) / m, (b[1] - a[1]) / m, Y]); } }
    strip(k, S, -4.6, 4.6, 0, T.ballast, 0xd8d4cc); strip(k, S, -4.8, 4.8, -.7, T.concrete, 0x8a8278, -1);
    for (const sd of [1, -1]) { face(k, S, sd * 4.8, -.7, .95, T.stock, 0xc8b498, sd); face(k, S, sd * 4.55, 0, .95, T.stock, 0xc0ac90, -sd); strip(k, S, sd > 0 ? 4.5 : -4.85, sd > 0 ? 4.85 : -4.5, .95, T.concrete, 0xd8d0c0); for (const t of [1.25, 2.7]) { const g = sd * t; strip(k, S, g - .05, g + .05, .22, T.metal, 0xb8a898); face(k, S, g + .05, .05, .22, T.metal, 0x8a7a6a, 1); face(k, S, g - .05, .05, .22, T.metal, 0x8a7a6a, -1); } }
    for (let i = 0; i < P.length; i++) {
      const [x, z, dx, dz] = P[i], h = height(x, z); k.at(x, h, z, Math.atan2(dz, dx)); k.box(-4.7, 4.7, -.6, Y - .7, -.85, .85, T.stock, 0xc4b094, 'fblr'); if (i + 1 >= P.length) continue; const Q = P[i + 1], g = s.gaps[i];
      const ang = Math.atan2(Q[1] - z, Q[0] - x), h2 = height(Q[0], Q[1]); k.at(x, h, z, ang); const dh = h2 - h;
      if (g < 15) { const n = 9, a = .85, b = g - .85, r = (b - a) / 2, sp = Y - 1.35 - Math.min(r, 3.2), ry = Math.min(r, 3.2); for (let j = 0; j < n; j++) { const t0 = Math.PI * j / n, t1 = Math.PI * (j + 1) / n, v0 = a + r - Math.cos(t0) * r, v1 = a + r - Math.cos(t1) * r, y0 = sp + Math.sin(t0) * ry, y1 = sp + Math.sin(t1) * ry, e = v => dh * v / g; for (const sd of [1, -1]) k.face([[sd * 4.7, y0 + e(v0), v0], [sd * 4.7, y1 + e(v1), v1], [sd * 4.7, Y - .7 + e(v1), v1], [sd * 4.7, Y - .7 + e(v0), v0]], [sd, 0, 0], T.stock, 0xc8b498, [[v0 / 1.8, y0 / 1.8], [v1 / 1.8, y1 / 1.8], [v1 / 1.8, Y / 1.8], [v0 / 1.8, Y / 1.8]]); k.face([[-4.7, y0 + e(v0), v0], [4.7, y0 + e(v0), v0], [4.7, y1 + e(v1), v1], [-4.7, y1 + e(v1), v1]], [0, -Math.sin((t0 + t1) / 2), Math.cos((t0 + t1) / 2)], T.stock, 0xa08c74, [[0, t0], [5, t0], [5, t1], [0, t1]]); } }
      else { for (const sd of [1, -1]) for (const q of [1, -1]) k.face([[sd * 5 + q * .1, Y - 1.25, .5], [sd * 5 + q * .1, Y - 1.25 + dh, g - .5], [sd * 5 + q * .1, Y + 1.15 + dh, g - .5], [sd * 5 + q * .1, Y + 1.15, .5]], [q, 0, 0], T.metal, 0x5f7f78, [[0, 0], [g / 2, 0], [g / 2, 1], [0, 1]]); for (const sd of [1, -1]) k.face([[sd * 5 - .3, Y + 1.15, .5], [sd * 5 + .3, Y + 1.15, .5], [sd * 5 + .3, Y + 1.15 + dh, g - .5], [sd * 5 - .3, Y + 1.15 + dh, g - .5]], [0, 1, 0], T.metal, 0x6f8f88, [[0, 0], [.3, 0], [.3, g], [0, g]]); }
    }
    k.at(0, 0, 0, 0);
  }
  return { ground: k, paint };
}
