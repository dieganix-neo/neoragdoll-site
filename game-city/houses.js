// Turns one line of the city's data (a plot, a size, a kind, a seed) into a building.
// lod 0: everything, for the street you are in. lod 1: walls, windows, doors, roofs. lod 2: a painted box with the right roof, for the distance.
import { T, rng, pick, shade } from '/game-city/kit.js?v=20261228214635';
export const VIC = 0, SEMI = 1, SHOP = 2, PUB = 3, SLAB = 4, TOWER = 5, FLATS = 6, OFFICE = 7, SHED = 8, POSTWAR = 9, GARAGE = 10, BUNGALOW = 11, VILLA = 12, SKY = 13, DECO = 14;
export const STOREY = [3.0, 2.8, 3.3, 3.6, 2.8, 2.8, 3.0, 3.9, 7.0, 2.7, 2.5, 3.2, 3.3, 3.9, 3.4];
const DOORS = [0x1f3a5f, 0x7a1c22, 0x1e5a3a, 0x2b2b30, 0xd8a92a, 0x5a2a6a, 0x2f7f8f, 0xe9e6dc, 0xb5482a, 0x8fb3c4, 0x4a5a3a, 0xc24a6a, 0x3a3f8a, 0xf0c4b4];
const PAINT = [0xf2efe6, 0xe6d9b8, 0xc9d6d9, 0xe8c9b8, 0xd9e2c8, 0xf0dc9a, 0xb9cbe0, 0xd9b8c4, 0xffffff, 0xe0e0dc];
const STOCK = [0xfff4dc, 0xf0dfc0, 0xe6d2b0, 0xd8c6a8, 0xfae6c6, 0xcdbb9e], RED = [0xffffff, 0xf0d8cc, 0xe6c6b8, 0xd8b8aa];
const WHITE = 0xf4f1e8, STONE = 0xd9d0bc, WINS = [T.win1, T.win2, T.win3, T.win4];
const F = { NBL: 2, NBR: 1 };           // a neighbour joined on at -u, at +u
const roof = (k, P, layer, c, lod) => { k.slope(P, layer, c); if (!lod) k.slope(P, T.wood, 0xb8a890, true); };     // seen from underneath as well

export function building(k, b, lod, extra) {
  const r = rng(b.seed + 1), run = rng(b.run * 31 + 7); k.at(b.x, b.y, b.z, b.a);
  const h = b.st * STOREY[b.kind];
  if (lod === 2) return b.kind === SKY ? sky(k, b, 2, r, run) : far(k, b, h, run, r);
  [vic, semi, shop, pub, slab, tower, flats, office, shed, postwar, garage, bungalow, villa, sky, deco][b.kind](k, b, lod, r, run, extra);
}
// The centre was planned lower than it is built: offices and painted blocks get extra floors here, the same for drawing and for standing on.
export const floors = (kind, st) => kind === SKY ? Math.round(st * 1.25) + 3 : kind === DECO ? Math.round(st * 1.5) + 1 : kind === SHOP && st > 1 ? st + 1 : kind === FLATS || kind === OFFICE ? st + 2 : st;
// What a building is as something solid: boxes [half depth, half width, height] round its middle, and the rise of a pitched roof on top.
export function solid(b) {
  const h = b.st * STOREY[b.kind], D = b.d / 2, W = b.w / 2, K = b.kind, one = (t, rise = 0) => ({ boxes: [[D, W, t]], rise });
  if (K === SKY) { const n = b.st, S = STOREY[SKY], s = n < 12 ? 0 : b.seed % 6, at = q => Math.round(n * q) * S; return { rise: 0, boxes: s === 1 ? [[D, W, at(.55)], [D * .76, W * .76, at(.82)], [D * .5, W * .5, h]] : s === 2 ? [[D, W, at(.7)], [D * .8, W * .8, h]] : s === 4 ? [[D, W, at(.9)], [D * .6, W * .6, h]] : [[D, W, h]] }; }
  return K === VIC ? one(h + .25, D * .67) : K === SEMI ? one(h + .15, 3) : K === SHOP ? one(h + .1) : K === PUB ? one(h - .1, 2.8) : K === SLAB ? one(h + .4) : K === TOWER ? one(h + .9) : K === FLATS ? one(h + .3) : K === SHED ? one(h, 1.7) : K === POSTWAR ? one(h + .1, 1.9) : K === BUNGALOW ? one(b.st > 1 ? 5.7 : 3, 1.9) : K === DECO ? one(h + .1) : one(h);
}
export function buildingHeight(b) { const h = b.st * STOREY[b.kind]; return h + ({ 0: 2.7, 1: 3, 2: .9, 3: 3, 8: 1.8, 9: 2, 11: 1.9, 12: .6, 13: 2, 14: 1.1 }[b.kind] || 1); }

// ---------- shared parts ----------
function win(k, u, y, w, h, v, lod, r, o = {}) {
  const out = o.out || 1, lit = 1 + (r() * 125 | 0), L = o.layer || pick(r, WINS);
  if (lod) { k.wall(u - w / 2, u + w / 2, y, y + h, v + .02 * out, L, 0xffffff, out, true, lit); return; }
  const d = o.depth ?? .11, f = o.trim ?? WHITE, vi = v + .015 * out, a = u - w / 2, b = u + w / 2;
  k.wall(a, b, y, y + h, vi, L, 0xffffff, out, true, lit);
  // stone sill, lintel and jambs stand proud of the wall, so the glass reads as set back
  const box = (u0, u1, y0, y1, dd, c) => out > 0 ? k.box(u0, u1, y0, y1, v, v + dd, T.plain, c, 'flrtd') : k.box(u0, u1, y0, y1, v - dd, v, T.plain, c, 'blrtd');
  box(a - .1, b + .1, y - .1, y, d + .05, o.sill ?? STONE);
  if (o.surround) { box(a - .11, a, y, y + h, d * .6, f); box(b, b + .11, y, y + h, d * .6, f); }
  box(a - .11, b + .11, y + h, y + h + (o.lintel ?? .2), d * .7, o.surround ? f : STONE);
}
function wallHoles(k, u0, u1, y0, y1, v, layer, c, out) { k.wall(u0, u1, y0, y1, v, layer, c, out); }
function gable(k, w, d, h, rise, layer, c, wl, wc, b, o = {}, lod = 0) {
  const e = o.eave ?? .28, hu = w / 2, l = o.over && !(b.fl & F.NBL) ? .12 : 0, rr = o.over && !(b.fl & F.NBR) ? .12 : 0, m = -d / 2, drop = rise * e / (d / 2);
  roof(k, [[-hu - l, h - drop, e], [hu + rr, h - drop, e], [hu + rr, h + rise, m], [-hu - l, h + rise, m]], layer, c, lod);
  roof(k, [[-hu - l, h - drop, -d - e], [hu + rr, h - drop, -d - e], [hu + rr, h + rise, m], [-hu - l, h + rise, m]], layer, c, lod);
  for (const s of [-1, 1]) k.face([[s * hu, h, 0], [s * hu, h, -d], [s * hu, h + rise, m]], [s, 0, 0], wl, wc, [[0, h / 1.8], [-d / 1.8, h / 1.8], [m / 1.8, (h + rise) / 1.8]]);
}
function chimney(k, u, v, y0, top, c, layer, r, pots) {
  k.box(u - .28, u + .28, y0, top, v - .55, v + .55, layer, c, 'fblr'); k.box(u - .34, u + .34, top, top + .14, v - .61, v + .61, layer, shade(c, .82));
  for (let i = 0; i < pots; i++) k.tube(u, v - .4 + i * .8 / Math.max(1, pots - 1), top + .14, top + .14 + .35 + r() * .22, .11, .09, T.plain, pick(r, [0xc87a50, 0xb5683f, 0xd8b088]), 6);
}
function wheelie(k, u, v, c) { k.box(u - .27, u + .27, .06, .98, v - .3, v + .3, T.plain, c, 'fblr'); k.box(u - .3, u + .3, .98, 1.06, v - .34, v + .36, T.plain, shade(c, .75)); }
function plant(k, u, v, r, y = 0) { const s = .16 + r() * .12; k.tube(u, v, y, y + s * 1.6, s * .75, s, T.plain, pick(r, [0xb5623c, 0x6b7075, 0xe0d8c8, 0x34506a]), 7); k.blob(u, y + s * 2.4, v, s * 1.5, s * 1.5, T.foliage, pick(r, [0x7fae5a, 0x9ac46a, 0x5f9450, 0xc46a8a, 0xd8b04a]), r() * 99 | 0, 6, 4); }
function dish(k, u, y, v, r) { k.box(u - .03, u + .03, y - .25, y, v, v + .25, T.plain, 0x707478, 'flr'); k.tube(u, v + .3, y - .02, y + .05, .05, .05, T.plain, 0x888888, 5); const P = []; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; P.push([u + Math.cos(a) * .3, y + Math.sin(a) * .34, v + .3 + Math.sin(a) * .12]); } k.face(P, [0, -.3, .95], T.plain, 0xc9ccce, P.map(() => [.5, .5])); k.face(P, [0, .3, -.95], T.plain, 0xa9acae, P.map(() => [.5, .5])); }
function frontGarden(k, b, r, run, doorU, wallC, wl) {
  const f = b.f, w = b.w / 2, y = .0, hedge = r() < .16, open = r() < .07, L = b.fl & F.NBL, R = b.fl & F.NBR, hh = hedge ? 1.15 : .72 + (run() * 3 | 0) * .1;
  k.flat(-w, w, .0, f - .28, .025, pick(r, [T.paving, T.paving, T.concrete, T.garden, T.plaza, T.ballast]), pick(r, [0xffffff, 0xe8e0d4, 0xd8c8b8]));
  k.flat(doorU - .5, doorU + .5, .0, f - .1, .045, T.plaza, pick(r, [0xe8d8c8, 0xc8b0a0, 0x9a9aa4, 0xffffff]));       // the tiled path
  if (!open) for (const [a, e] of [[-w, doorU - .52], [doorU + .52, w]]) {
    if (e - a < .15) continue;
    if (hedge) k.box(a, e, 0, hh, f - .62, f - .2, T.leaf, pick(r, [0x9fc07a, 0x88a866, 0xb4cc88]));
    else { k.box(a, e, 0, hh, f - .32, f - .12, wl, wallC, 'fblr'); k.box(a, e, hh, hh + .07, f - .36, f - .08, T.concrete, 0xf0ece0); if (r() < .3) k.wall(a, e, hh + .07, hh + .62, f - .22, T.railing, 0x2a2c30, 1, false); }
  }
  if (!open) { for (const s of [-1, 1]) { k.box(doorU + s * .62 - .12, doorU + s * .62 + .12, 0, hh + .28, f - .34, f - .1, wl, wallC, 'fblr'); k.box(doorU + s * .62 - .15, doorU + s * .62 + .15, hh + .28, hh + .36, f - .37, f - .07, T.concrete, 0xf0ece0); } if (r() < .7) { const g = shade(pick(r, DOORS), 1), q = r() < .5; if (q) k.wall(doorU - .48, doorU + .48, .08, hh + .05, f - .2, T.palisade, g, 1, true); else k.box(doorU + .44, doorU + .5, .08, hh + .05, f - 1.15, f - .25, T.wood, g, 'lrt'); } }
  // a low wall between neighbours
  if (!R) k.box(w - .09, w, 0, hh, .02, f - .34, wl, wallC, 'fblrt'); k.box(-w, -w + .09, 0, hh, .02, f - .34, wl, wallC, 'fblrt');
  const s = doorU > 0 ? -1 : 1, free = f > 1.9; let u = s * (w - .5);
  if (free && r() < .82) { wheelie(k, u, f - .78, pick(r, [0x2f6b3c, 0x33363a, 0x2f6b3c])); if (r() < .6) wheelie(k, u - s * .66, f - .78, pick(r, [0x3a4a7a, 0x33363a, 0x8a5a2a])); }
  if (r() < .55) plant(k, doorU + s * .72, .35, r); if (r() < .35) plant(k, doorU - Math.sign(doorU) * -.62 * (Math.abs(doorU) + .62 < w - .2 ? 1 : -1), .3, r);
}
function backGarden(k, b, r, run) {
  const g = b.g, w = b.w / 2, d = b.d; if (g < 2) return; const c = pick(run, [0xd8b088, 0xb58a60, 0x8f7a66, 0xc49a70]);
  k.wall(-w + .03, w - .03, 0, 1.75, -d - g + .06, T.wood, c, -1); k.wall(-w + .03, w - .03, 0, 1.75, -d - g + .1, T.wood, c, 1);
  for (const [u, s] of (b.fl & F.NBR) ? [[-w + .05, 1]] : [[-w + .05, 1], [w - .05, -1]]) { k.side(-d - g + .1, -d, 0, 1.75, u, T.wood, c, s); k.side(-d - g + .1, -d, 0, 1.75, u - s * .03, T.wood, c, -s); }
  k.flat(-w + .1, w - .1, -d - Math.min(g - .2, 2.2), -d, .03, pick(r, [T.paving, T.concrete, T.wood]), 0xe8e2d8);
  if (g > 5.5 && r() < .45) { const s = r() < .5 ? -1 : 1, u = s * (w - 1.15), v = -d - g + 1.2; k.box(u - .9, u + .9, 0, 1.9, v - .8, v + .8, T.wood, pick(r, [0x9a7a58, 0x6f8a78, 0xb89a78]), 'fblr'); k.slope([[u - 1, 1.88, v - .9], [u + 1, 1.88, v - .9], [u + 1, 2.25, v + .9], [u - 1, 2.25, v + .9]], T.slate, 0x8a8a90); }
  if (g > 5 && r() < .5) { const u = (r() - .5) * w * .8, v = -d - g * .62; k.tube(u, v, 0, 1.5, .07, .05, T.wood, 0x8a6a4a, 5, false); k.blob(u, 2.2 + r() * .5, v, 1.0 + r() * .25, 1.0, T.foliage, pick(r, [0x7fae5a, 0x90b868, 0x6a9850, 0xa8b860]), r() * 999 | 0, 7, 5); }
}
const wallTex = (run, r) => { const p = r(); if (p < .1) return [T.render, pick(r, PAINT)]; const q = run(); return q < .62 ? [T.stock, pick(run, STOCK)] : [T.red, pick(run, RED)]; };

// ---------- Victorian terrace ----------
function vic(k, b, lod, r, run) {
  const w = b.w, d = b.d, hu = w / 2, S = STOREY[VIC], jog = lod ? 0 : 0, h = b.st * S + .25, [wl0, wc0] = [run() < .62 ? T.stock : T.red, 0], tint = pick(run, wl0 === T.stock ? STOCK : RED), painted = r() < .13;
  const wl = painted ? T.render : wl0, wc = painted ? pick(r, PAINT) : shade(tint, .92 + r() * .14), bayType = run() < .22 ? 0 : run() < .5 ? 2 : 1, side = run() < .5 ? 1 : -1, slate = run() < .75, rise = d / 2 * (.62 + run() * .1), rc = slate ? shade(0xffffff, .86 + r() * .16) : pick(r, [0xffffff, 0xead8cc, 0xdcc8bc]);
  k.wall(-hu, hu, -.9, h, 0, wl, wc); k.wall(-hu, hu, -.9, h, -d, wl0, tint, -1); if (!(b.fl & F.NBL) || !lod || 1) k.side(-d, 0, -.9, h, -hu, wl0, tint, -1); k.side(-d, 0, -.9, h, hu, wl0, tint, 1);
  gable(k, w, d, h, rise, slate ? T.slate : T.tile, rc, wl0, tint, b, { over: true }, lod);
  const du = side * (hu - .78), bu = -side * (hu - 1.72 - (w > 5 ? .1 : 0)), door = pick(r, DOORS), surround = run() < .5, trim = r() < .85 ? WHITE : pick(r, PAINT);
  // front door with a light over it and one step
  k.wall(du - .46, du + .46, .16, 2.2, .02, T.door, door, 1, true); if (!lod) { k.wall(du - .46, du + .46, 2.26, 2.62, .02, T.win3, 0xffffff, 1, true, 1 + r() * 125 | 0); k.box(du - .62, du + .62, 0, .15, 0, .42, T.concrete, 0xe8e2d4); k.box(du - .62, du - .47, .15, 2.72, 0, .1, T.plain, trim, 'flrt'); k.box(du + .47, du + .62, .15, 2.72, 0, .1, T.plain, trim, 'flrt'); k.box(du - .66, du + .66, 2.66, 2.9, 0, .2, T.plain, trim, 'flrtd'); if (run() < .22) { roof(k, [[du - .95, 2.95, .85], [du + .95, 2.95, .85], [du + .95, 3.35, .02], [du - .95, 3.35, .02]], T.slate, 0xffffff, lod); for (const s of [-1, 1]) k.box(du + s * .85 - .05, du + s * .85 + .05, 0, 2.95, .72, .82, T.plain, trim, 'fblr'); } }
  // bay window: three sides, one or two floors
  const top = bayType === 2 ? 2 : 1, o = { surround, trim };
  if (bayType) {
    const p = .72, a = bu - 1.12, c = bu + 1.12, a1 = bu - .62, c1 = bu + .62, bh = top === 2 ? S * 2 - .05 : S - .1; const wa = [[a, 0, a1, p], [a1, p, c1, p], [c1, p, c, 0]];
    for (let i = 0; i < 3; i++) { const [u0, v0, u1, v1] = wa[i], len = Math.hypot(u1 - u0, v1 - v0), n = [-(v1 - v0) / len, 0, (u1 - u0) / len]; k.face([[u0, -.5, v0], [u1, -.5, v1], [u1, bh, v1], [u0, bh, v0]], n, wl, wc, [[u0 / 1.8, -.28], [(u0 + len) / 1.8, -.28], [(u0 + len) / 1.8, bh / 1.8], [u0 / 1.8, bh / 1.8]]);
      for (let f = 0; f < top; f++) { const y0 = f * S + .72, y1 = y0 + 1.62, m = i === 1 ? .1 : .13, lit = 1 + r() * 125 | 0, q = t => [u0 + (u1 - u0) * t + n[0] * .02, 0, v0 + (v1 - v0) * t + n[2] * .02], A = q(m), B = q(1 - m); k.face([[A[0], y0, A[2]], [B[0], y0, B[2]], [B[0], y1, B[2]], [A[0], y1, A[2]]], n, [T.win1, T.win2, T.win3, T.win4][(b.seed >> f * 2) & 3], 0xffffff, [[1, 0], [0, 0], [0, 1], [1, 1]], lit); if (!lod) { const s = .07, qq = (t, e) => [u0 + (u1 - u0) * t + n[0] * e, v0 + (v1 - v0) * t + n[2] * e], bar = (yy, hh, e) => { const X = qq(0, e), Y = qq(1, e), X0 = qq(0, 0), Y0 = qq(1, 0); k.face([[X[0], yy, X[1]], [Y[0], yy, Y[1]], [Y[0], yy + hh, Y[1]], [X[0], yy + hh, X[1]]], n, T.plain, trim, [[0, 0], [1, 0], [1, 1], [0, 1]]); k.face([[X[0], yy + hh, X[1]], [Y[0], yy + hh, Y[1]], [Y0[0], yy + hh, Y0[1]], [X0[0], yy + hh, X0[1]]], [0, 1, 0], T.plain, trim, [[0, 0], [1, 0], [1, 1], [0, 1]]); }; bar(y0 - .12, .12, .09); bar(y1, .2, .07); } } }
    const rh = bh + (top === 2 ? .75 : .55), rr = [[a - .1, bh, .02], [a1 - .06, bh, p + .1], [c1 + .06, bh, p + .1], [c + .1, bh, .02]], t0 = [a1 + .1, rh, .02], t1 = [c1 - .1, rh, .02];
    k.slope([rr[0], rr[1], t0], T.slate, rc); k.slope([rr[1], rr[2], t1, t0], T.slate, rc); k.slope([rr[2], rr[3], t1], T.slate, rc);
  } else win(k, bu, .75, 1.35, 1.65, 0, lod, r, o);
  for (let f = 1; f < b.st; f++) { if (f >= top || !bayType) win(k, bu, f * S + .72, 1.25, 1.55, 0, lod, r, o); win(k, du, f * S + .72, .82, 1.55, 0, lod, r, o); }
  // the back
  const ext = b.g >= 5 ? Math.min(3.4, b.g - 2.6) : 0, eu = -side * (hu - w * .27) * -1;
  for (let f = 0; f < b.st; f++) win(k, -eu, f * S + .8, 1.1, 1.4, -d, lod, r, { out: -1 }); if (!ext) for (let f = 0; f < b.st; f++) win(k, eu, f * S + .8, .9, 1.4, -d, lod, r, { out: -1 });
  if (ext > .8) { const a = eu - w * .23, c = eu + w * .23, eh = S * (b.st > 2 || run() < .5 ? 2 : 1) - .4; k.wall(a, c, -.6, eh, -d - ext, wl0, tint, -1); k.side(-d - ext, -d, -.6, eh, a, wl0, tint, -1); k.side(-d - ext, -d, -.6, eh, c, wl0, tint, 1); roof(k, [[a - .1, eh - .02, -d - ext - .1], [c + .1, eh - .02, -d - ext - .1], [c + .1, eh + .7, -d], [a - .1, eh + .7, -d]], T.slate, rc, lod); win(k, eu, .9, 1.1, 1.3, -d - ext, lod, r, { out: -1 }); }
  // party walls stand above the roof, with the chimney on one side
  const cu = side * (hu - .3); chimney(k, cu, -d / 2, h + rise * .5, h + rise + .75 + run() * .5, wl0 === T.stock ? 0xe0cba4 : 0xe0c0b0, wl0, r, lod ? 0 : 3 + (r() * 3 | 0));
  if (!lod) {
    for (const s of [0, 1]) { const v0 = s ? -d : 0, v1 = -d / 2, u = -hu, e = .16; k.slope([[u - .11, h + e, v0], [u + .11, h + e, v0], [u + .11, h + rise + e, v1], [u - .11, h + rise + e, v1]], T.concrete, 0xd8d0c0); k.face([[u - .11, h - .1, v0], [u - .11, h + e, v0], [u - .11, h + rise + e, v1], [u - .11, h + rise - .1, v1]], [-1, 0, 0], T.concrete, 0xc8c0b0, [[0, 0], [0, .1], [1, .1], [1, 0]]); k.face([[u + .11, h - .1, v0], [u + .11, h + e, v0], [u + .11, h + rise + e, v1], [u + .11, h + rise - .1, v1]], [1, 0, 0], T.concrete, 0xc8c0b0, [[0, 0], [0, .1], [1, .1], [1, 0]]); }
    k.box(-hu, hu, h - .34, h - .2, .2, .36, T.plain, 0x2b2d31, 'fblrtd'); k.box(-hu + .05, -hu + .15, .1, h - .3, .02, .13, T.plain, 0x2b2d31, 'flr');
    if (run() < .5) k.box(-hu, hu, h - .75, h - .5, 0, .12, wl0, shade(tint, 1.12), 'flrtd'); if (run() < .4) k.box(-hu, hu, S - .06, S + .12, 0, .06, T.plain, STONE, 'ftd');
    if (r() < .3) dish(k, bu + (r() < .5 ? -1 : 1) * .9, h - .75, .02, r); if (r() < .22) k.box(du - .16, du + .16, S + .1 + 2.45, S + 2.83, 0, .12, T.plain, pick(r, [0xf2f2ee, 0xe8d23a, 0x3a6ac0]), 'flrtd');
    if (r() < .16) { const u = bu * .7, y = h + rise * .28, v = -d / 2 * .28; k.box(u - .8, u + .8, y - .5, y + 1.3, v - 2, v, T.slate, 0xd8d8dc, 'lrt'); k.wall(u - .8, u + .8, y - .2, y + 1.3, v, T.plain, WHITE); win(k, u, y + .22, 1.2, .95, v, 1, r); } else if (r() < .3) { const f = .35, u = (r() - .5) * 2, y = h + rise * f, v = -d / 2 * f, sl = rise / (d / 2); k.face([[u - .4, y + .06, v], [u + .4, y + .06, v], [u + .4, y + .06 + sl * .9, v - .9], [u - .4, y + .06 + sl * .9, v - .9]], [0, .8, .6], T.win3, 0xffffff, [[0, 0], [1, 0], [1, 1], [0, 1]], 1 + r() * 125 | 0); }
    frontGarden(k, b, r, run, du, shade(tint, .95), wl0); backGarden(k, b, r, run);
  } else if (b.f > 1) { k.box(-hu, du - .5, 0, .8, b.f - .32, b.f - .12, wl0, tint, 'fbt'); k.box(du + .5, hu, 0, .8, b.f - .32, b.f - .12, wl0, tint, 'fbt'); if (b.g > 2) { k.wall(-hu, hu, 0, 1.75, -d - b.g + .06, T.wood, 0xc8a078, -1); k.side(-d - b.g, -d, 0, 1.75, -hu + .05, T.wood, 0xc8a078, 1); k.side(-d - b.g, -d, 0, 1.75, -hu + .05, T.wood, 0xc8a078, -1); } }
}

// ---------- 1930s semi ----------
function semi(k, b, lod, r, run, extra) {
  const w = b.w, d = b.d, hu = w / 2, S = STOREY[SEMI], h = S * 2 + .15, tint = pick(run, RED), left = b.fl & F.NBR, right = b.fl & F.NBL, outer = right ? 1 : -1, pebble = run() < .5, ul = pebble ? T.pebble : T.render, uc = pick(r, [0xffffff, 0xf4ead4, 0xf0f0ea, 0xe8dcc4, 0xe4e8dc]), rise = 3.0, rc = pick(run, [0xffffff, 0xe8d0c4, 0xd8c0b4]);
  for (const [v, o] of [[0, 1], [-d, -1]]) { k.wall(-hu, hu, -.9, S, v, T.red, tint, o); k.wall(-hu, hu, S, h, v, ul, uc, o); } for (const s of [-1, 1]) { k.side(-d, 0, -.9, S, s * hu, T.red, tint, s); k.side(-d, 0, S, h, s * hu, ul, uc, s); }
  const e = .4, io = -outer * hu, oo = outer * (hu + e), rg = outer * (hu - 2.6), m = -d / 2, y0 = h - .25;     // hipped at the free end
  roof(k, [[io, y0, e], [oo, y0, e], [rg, h + rise, m], [io, h + rise, m]], T.tile, rc, lod); roof(k, [[io, y0, -d - e], [oo, y0, -d - e], [rg, h + rise, m], [io, h + rise, m]], T.tile, rc, lod); roof(k, [[oo, y0, e], [oo, y0, -d - e], [rg, h + rise, m]], T.tile, rc, lod);
  if (!(left || right)) { k.face([[io, h, 0], [io, h, -d], [io, h + rise, m]], [-outer, 0, 0], ul, uc, [[0, 0], [4, 0], [2, 1]]); }
  const bu = -outer * (hu - 1.75), du = outer * (hu - 1.0), o = { surround: true, trim: WHITE, depth: .08 };
  // round bay, two floors, with its own gable
  const p = .85, n = 5, R = 1.35, P = []; for (let i = 0; i <= n; i++) { const a = Math.PI * i / n; P.push([bu - Math.cos(a) * R, Math.sin(a) * p]); }
  for (let i = 0; i < n; i++) { const [u0, v0] = P[i], [u1, v1] = P[i + 1], l = Math.hypot(u1 - u0, v1 - v0), nn = [-(v1 - v0) / l, 0, (u1 - u0) / l], f = (y, yy, L, c, lit, st) => k.face([[u0, y, v0], [u1, y, v1], [u1, yy, v1], [u0, yy, v0]], nn, L, c, st ? [[1, 0], [0, 0], [0, 1], [1, 1]] : [[u0 / 2, y / 2], [(u0 + l) / 2, y / 2], [(u0 + l) / 2, yy / 2], [u0 / 2, yy / 2]], lit); f(-.5, .75, T.red, tint, 0); f(.75, 2.25, pick(r, WINS), 0xffffff, 1 + r() * 125 | 0, 1); f(2.25, S + .7, T.tile, rc, 0); f(S + .7, S + 2.15, pick(r, WINS), 0xffffff, 1 + r() * 125 | 0, 1); f(S + 2.15, h - .05, T.plain, WHITE, 0); }
  { const a = bu - R - .2, c = bu + R + .2, gy = h - .1, gt = h + 1.55, vf = p + .12, vb = -d / 2 * (1.55 / rise) - .3; k.face([[a, gy, vf], [c, gy, vf], [bu, gt, vf]], [0, 0, 1], run() < .5 ? T.wood : ul, uc, [[0, 0], [1.6, 0], [.8, .8]]); roof(k, [[a - .1, gy - .1, vf + .1], [bu, gt + .06, vf + .1], [bu, gt + .06, vb], [a - .1, gy - .1, vb * .15]], T.tile, rc, lod); roof(k, [[c + .1, gy - .1, vf + .1], [bu, gt + .06, vf + .1], [bu, gt + .06, vb], [c + .1, gy - .1, vb * .15]], T.tile, rc, lod); k.face([[a, gy, 0], [c, gy, 0], [c, gy, vf], [a, gy, vf]], [0, -1, 0], T.plain, WHITE, [[0, 0], [1, 0], [1, 1], [0, 1]]); }
  // porch and door
  const door = pick(r, DOORS); k.wall(du - .5, du + .5, .16, 2.25, .02, T.door, door, 1, true); win(k, du, S + .8, 1.0, 1.15, 0, lod, r, o);
  for (let f = 0; f < 2; f++) for (const u of [-1.5, 1.4]) win(k, u, f * S + .85, 1.3, 1.25, -d, lod, r, { ...o, out: -1 }); win(k, 0, 0, .01, .01, 0, 1, r);
  chimney(k, -outer * (hu - .32), m, h + 1.6, h + rise + .85, tint, T.red, r, lod ? 0 : 4);
  if (lod) return; k.box(du - .75, du + .75, 0, .15, 0, .7, T.concrete, 0xe8e2d4); roof(k, [[du - .95, 2.5, 1.0], [du + .95, 2.5, 1.0], [du + .95, 2.95, .02], [du - .95, 2.95, .02]], T.tile, rc, lod); k.box(du - .95, du + .95, 2.36, 2.5, .9, 1.0, T.plain, WHITE, 'fblrd'); for (const s of [-1, 1]) k.box(du + s * .82 - .06, du + s * .82 + .06, 0, 2.4, .82, .94, T.plain, WHITE, 'fblr');
  k.box(-hu, hu, h - .32, h - .2, e - .06, e + .06, T.plain, WHITE, 'fblrtd'); if (r() < .35) dish(k, du + outer * .6, h - .7, .02, r);
  const f = b.f, dv = outer, d0 = Math.min(dv * .15, dv * hu), d1 = Math.max(dv * .15, dv * hu), g0 = Math.min(-dv * hu, dv * .15), g1 = Math.max(-dv * hu, dv * .15);
  k.flat(d0, d1, 0, f - .06, .03, pick(r, [T.plaza, T.asphalt, T.concrete, T.ballast]), pick(r, [0xffffff, 0xe0c8b8, 0xd0d0d0])); k.flat(g0, g1, .0, f - .3, .025, r() < .75 ? T.grass : T.ballast, 0xffffff);
  if (r() < .5) { k.box(g0, g1, 0, .95, f - .66, f - .2, T.leaf, pick(r, [0x9fc07a, 0x88a866])); } else { k.box(g0, g1, 0, .62, f - .32, f - .12, T.red, tint, 'fblr'); k.box(g0, g1, .62, .7, f - .36, f - .08, T.concrete, 0xf0ece0); }
  if (r() < .6) k.blob((g0 + g1) / 2 + (r() - .5), .5, f * .62, .55, .6, T.foliage, pick(r, [0x7fae5a, 0x9ac46a, 0xc46a8a, 0xc8b050]), r() * 999 | 0, 7, 4); if (r() < .5) plant(k, du - outer * .95, .5, r);
  if (r() < .55 && extra) extra.push([b, outer * 1.55, f - 2.65, r() * 65535 | 0]); else wheelie(k, outer * (hu - .5), 1.5, 0x2f6b3c);
  backGarden(k, b, r, run);
}

// ---------- shop with flats over it ----------
function signUV(i) { const row = i % 16; return [T.sign1 + (i >> 4), [0, 1 - (row + 1) / 16 + .004, 1, 1 - row / 16 - .004]]; }
const isPub = i => i >= 24 && i < 28;
function shop(k, b, lod, r, run) {
  const w = b.w, d = b.d, hu = w / 2, S = STOREY[SHOP], h = S * b.st + .1, st = run() < .55, wl = st ? T.stock : T.red, tint = pick(run, st ? STOCK : RED), paint = r() < .22, fl = paint ? T.render : wl, fc = paint ? pick(r, PAINT) : shade(tint, .92 + r() * .14), par = .85;
  let si = r() * 32 | 0; if (isPub(si)) si = si + 4 & 31; const [sl, suv] = signUV(si), shut = r() < .1, frame = pick(r, [0x24303a, 0x3a1c1c, 0x1c3a2a, 0xe8e4d8, 0x15161a, 0x4a3424]);
  k.wall(-hu, hu, 3.0, h + par, 0, fl, fc); k.wall(-hu, hu, -.9, h + par, -d, wl, tint, -1); k.side(-d, 0, -.9, h + par, -hu, wl, tint, -1); k.side(-d, 0, -.9, h + par, hu, wl, tint, 1);
  k.flat(-hu, hu, -d, 0, h, T.concrete, 0x9a9a9c); k.wall(-hu, hu, h, h + par, -.24, wl, tint, -1); k.wall(-hu, hu, h, h + par, -d + .02, wl, tint, 1); k.flat(-hu, hu, -.26, .1, h + par, T.concrete, 0xe0d8c8);
  const fd = hu - .55, sd = run() < .5 ? 1 : -1, du = sd * (hu - .55);        // the flats' own door at one end
  k.wall(-hu, hu, -.5, .45, 0, T.plain, frame); k.wall(du - .42, du + .42, .1, 2.2, .02, T.door, pick(r, DOORS), 1, true); k.wall(-hu, hu, .45, 3.0, -.01, T.plain, frame);
  const a = sd > 0 ? -hu + .15 : -hu + 1.12, c = sd > 0 ? hu - 1.12 : hu - .15, lit = 1 + r() * 70 | 0, mid = a + (c - a) * (r() < .5 ? .3 : .7);
  if (shut) { k.wall(a, c, .1, 2.4, .02, T.shutter, pick(r, [0xffffff, 0x9ab0c0, 0xc0c4c8]), 1); if (!lod) { const g = r() * 16 | 0, x = g % 4 / 4, y = 1 - (g >> 2) / 4; k.wall(mid - .9, mid + .9, .5, 1.9, .035, T.graffiti, 0xffffff, 1, true, 0, [x, y - .25, x + .25, y]); } }
  else { for (const [p, q] of [[a, mid - .47], [mid + .47, c]]) if (q - p > .3) k.wall(p, q, .5, 2.42, .02, T.shop, 0xffffff, 1, true, lit); k.wall(mid - .44, mid + .44, .08, 2.42, .02, T.win3, 0xffffff, 1, true, lit); }
  k.wall(a, c, 2.55, 3.05, lod ? .03 : .2, sl, 0xffffff, 1, true, lit, suv);
  for (let f = 1; f < b.st; f++) for (const u of [-hu * .48, hu * .48]) win(k, u, f * S + .65, 1.15, 1.75, 0, lod, r, { surround: run() < .5 });
  for (let f = 0; f < b.st; f++) for (const u of [-hu * .5, hu * .5]) win(k, u, f * S + .9, 1, 1.4, -d, lod, r, { out: -1 });
  if (lod) return; k.box(a - .06, c + .06, 2.5, 3.1, 0, .18, T.plain, frame, 'lrtd'); k.box(-hu, hu, 3.1, 3.24, 0, .24, T.plain, shade(frame, 1.2), 'flrtd'); for (const s of [-1, 1]) k.box(s * (hu - .08) - .08, s * (hu - .08) + .08, 0, 3.24, 0, .14, T.plain, STONE, 'flrt');
  k.box(-hu, hu, h + .1, h + .28, 0, .22, T.plain, STONE, 'flrtd'); if (r() < .36 && !shut) { const c0 = pick(r, [0xc03a30, 0x2a6a4a, 0x2a4a8a, 0xd8a030, 0x3a3a40]), n = 8, ww = (c - a) / n; for (let i = 0; i < n; i++) { const u0 = a + i * ww, col = i % 2 ? 0xf4f0e6 : c0; k.slope([[u0, 2.25, 1.25], [u0 + ww, 2.25, 1.25], [u0 + ww, 2.62, .19], [u0, 2.62, .19]], T.plain, col); k.slope([[u0, 2.24, 1.25], [u0 + ww, 2.24, 1.25], [u0 + ww, 2.61, .19], [u0, 2.61, .19]], T.plain, shade(col, .6), true); k.wall(u0, u0 + ww, 2.05, 2.25, 1.25, T.plain, col); } }
  if (r() < .4) k.box(hu - 1.2, hu - .5, S + 2.6, S + 3.1, 0, .32, T.plain, 0xd8d8d4, 'flrtd'); if (r() < .3) dish(k, -hu * .1, h - .4, .02, r); chimney(k, -sd * (hu - .3), -d * .5, h, h + 2.1, tint, wl, r, 4);
  k.box(hu * .1, hu * .1 + 1.4, h, h + .9, -d * .75, -d * .75 + 1, T.metal, 0xc8ccd0); backGarden(k, b, r, run);
}

function pub(k, b, lod, r, run) {
  const w = b.w, d = b.d, hu = w / 2, S = STOREY[PUB], h = S * b.st, si = 24 + (r() * 4 | 0), [sl, suv] = signUV(si), tile = [0x1f5a40, 0x6a1a22, 0x1f3a6a, 0x2a2a2e][si & 3], tint = pick(r, RED);
  for (const [v, o] of [[0, 1], [-d, -1]]) { k.wall(-hu, hu, -.9, S, v, T.plain, tile, o); k.wall(-hu, hu, S, h, v, T.red, tint, o); } for (const s of [-1, 1]) { k.side(-d, 0, -.9, S, s * hu, T.plain, tile, s); k.side(-d, 0, S, h, s * hu, T.red, tint, s); }
  const e = .4, rise = 2.8, y0 = h - .1; const rg = hu - d / 2; for (const s of [1, -1]) { const v = s > 0 ? e : -d - e; k.slope([[-hu - e, y0, v], [hu + e, y0, v], [rg > .3 ? rg : .1, h + rise, -d / 2], [rg > .3 ? -rg : -.1, h + rise, -d / 2]], T.slate, 0xffffff); k.slope([[s * (hu + e), y0, e], [s * (hu + e), y0, -d - e], [s * (rg > .3 ? rg : .1), h + rise, -d / 2]], T.slate, 0xe8e8f0); }
  for (const s of [-1, 1]) k.wall(s * (hu * .5) - .5, s * (hu * .5) + .5, .1, 2.3, .02, T.door, shade(tile, 1.6), 1, true, 0); for (const u of [-hu * .82, 0, hu * .82]) win(k, u, .9, u ? 1.3 : 2.2, 1.7, 0, lod, r, { layer: T.win2, surround: true, trim: 0xe8c878 });
  k.wall(-hu * .8, hu * .8, 2.85, 3.5, .1, sl, 0xffffff, 1, true, 20, suv); for (const s of [-1, 1]) for (const v of [-d * .28, -d * .7]) k.side(v - .7, v + .7, .9, 2.6, s * (hu + .02), T.win2, 0xffffff, s, true, 30);
  for (let f = 1; f < b.st; f++) { for (const u of [-hu * .7, -hu * .23, hu * .23, hu * .7]) win(k, u, f * S + .8, 1.2, 1.8, 0, lod, r, { surround: true }); for (const u of [-hu * .5, hu * .5]) win(k, u, f * S + .8, 1.1, 1.6, -d, lod, r, { out: -1 }); for (const s of [-1, 1]) for (const v of [-d * .28, -d * .7]) k.side(v - .6, v + .6, f * S + .8, f * S + 2.5, s * (hu + .02), T.win1, 0xffffff, s, true, 1 + r() * 125 | 0); }
  chimney(k, hu - .9, -d / 2, h + .5, h + rise + .9, tint, T.red, r, lod ? 0 : 5); if (lod) return;
  k.box(-hu, hu, S - .12, S + .12, 0, .2, T.plain, 0xe8c878, 'flrtd'); k.box(-hu, hu, h - .3, h - .05, 0, .3, T.plain, WHITE, 'flrtd'); k.box(hu * .23 + .95, hu * .23 + 1.02, S + 1.6, S + 1.7, 0, 1.1, T.plain, 0x15161a, 'flrtd'); k.side(.15, 1.05, S + .45, S + 1.58, hu * .23 + .95, T.plain, tile, -1); k.side(.15, 1.05, S + .45, S + 1.58, hu * .23 + 1.02, T.plain, tile, 1);
  for (let i = 0; i < 5; i++) { const u = -hu * .8 + i * hu * .4; k.blob(u, S - .55, .3, .3, .28, T.foliage, pick(r, [0xe05a7a, 0xf0a0c0, 0xe8c84a, 0x8ac46a]), i + b.seed, 6, 4); }
}

// ---------- blocks of flats ----------
function facade(k, u0, u1, y, sh, floors, v, out, lod, r, bay, o) {
  const n = Math.max(1, Math.round((u1 - u0) / bay)), bw = (u1 - u0) / n;
  for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) { const u = u0 + (i + .5) * bw, y0 = y + f * sh; o(k, u, y0, bw, f, i, n, v, out, lod, r); }
}
const sidewin = (k, d, h0, sh, floors, u, s, r, step, lod) => { const n = Math.max(1, Math.round(d / step)); for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) { const v = -d + (i + .5) * d / n; k.side(v - .65, v + .65, h0 + f * sh + .85, h0 + f * sh + 2.15, u + .02 * s, pick(r, WINS), 0xffffff, s, true, 1 + r() * 125 | 0); } };
function balcony(k, u, y, w, v, out, dep, c, lod, glass) {
  const a = v, b = v + out * dep, v0 = Math.min(a, b), v1 = Math.max(a, b); k.box(u - w / 2, u + w / 2, y - .16, y, v0, v1, T.concrete, 0xe8e4da, lod ? 'fbt' : 'fblrtd');
  if (glass) { k.wall(u - w / 2, u + w / 2, y, y + 1.05, b, T.plain, c, out); k.wall(u - w / 2, u + w / 2, y, y + 1.05, b - out * .04, T.plain, c, -out); } else { k.wall(u - w / 2, u + w / 2, y, y + 1.05, b, T.railing, c, out); k.wall(u - w / 2, u + w / 2, y, y + 1.05, b - out * .02, T.railing, c, -out); }
  if (!lod) for (const s of [-1, 1]) { k.side(v0, v1, y, y + 1.05, u + s * w / 2, glass ? T.plain : T.railing, c, s); k.side(v0, v1, y, y + 1.05, u + s * (w / 2 - .02), glass ? T.plain : T.railing, c, -s); }
}
function slab(k, b, lod, r, run) {
  const { w, d } = b, hu = w / 2, S = STOREY[SLAB], h = S * b.st + .2, st = run() < .6, wl = st ? T.stock : T.red, c = pick(run, st ? STOCK : RED), col = pick(run, [0x2f6a9a, 0x8a3030, 0x3a7a5a, 0xd8a838, 0xe8e4da]), dd = d - 1.5;
  // deck access: open walkways along the front, stair towers, balconies at the back. The walkway lies inside the plot.
  k.wall(-hu, hu, -.9, h, -1.5, wl, c); k.wall(-hu, hu, -.9, h, -d + 1.2, wl, c, -1); k.side(-d + 1.2, -1.5, -.9, h, -hu, wl, c, -1); k.side(-d + 1.2, -1.5, -.9, h, hu, wl, c, 1); k.flat(-hu, hu, -d + 1.2, -1.5, h + .4, T.concrete, 0x9a9a9c); for (const [v, o] of [[-1.5, 1], [-d + 1.2, -1]]) k.wall(-hu, hu, h, h + .5, v, T.concrete, 0xe0dcd0, o); for (const s of [-1, 1]) k.side(-d + 1.2, -1.5, h, h + .5, s * hu, T.concrete, 0xe0dcd0, s);
  facade(k, -hu + 3, hu, 0, S, b.st, -1.5, 1, lod, r, 5.2, (k, u, y, bw) => { k.wall(u - bw * .36, u - bw * .36 + .92, y + .05, y + 2.1, -1.48, T.door, pick(r, DOORS), 1, true); win(k, u + bw * .16, y + 1, 1.7, 1.15, -1.5, 1, r); });
  for (let f = 1; f < b.st; f++) { const y = f * S; k.box(-hu + 3, hu, y - .18, y, -1.5, -.05, T.concrete, 0xd8d4c8, 'fbrtd'); k.wall(-hu + 3, hu, y, y + 1.1, -.06, T.plain, col); k.wall(-hu + 3, hu, y, y + 1.1, -.14, T.plain, shade(col, .8), -1); k.side(-1.5, -.06, y, y + 1.1, hu - .01, T.plain, col, 1); }
  k.box(-hu + 3, hu, h - .02, h + .14, -1.5, 0, T.concrete, 0xd8d4c8, 'fbrtd'); if (!lod) for (let u = -hu + 3.1; u < hu; u += 5.2) k.box(u - .1, u + .1, 0, h, -.26, -.06, T.concrete, 0xe0dcd0, 'fblr');
  k.box(-hu, -hu + 3, -.9, h + 2.2, -4.5, -.0, wl, shade(c, .92), 'fblrt'); for (let f = 0; f < b.st; f++) k.wall(-hu + .5, -hu + 2.5, f * S + 1.0, f * S + 2.3, .02, T.win3, 0xffffff, 1, true, 5); k.wall(-hu + .8, -hu + 2.2, .05, .95, .02, T.metal, col, 1);
  facade(k, -hu, hu, 0, S, b.st, -d + 1.2, -1, lod, r, 5.2, (k, u, y, bw, f) => { win(k, u - bw * .22, y + .95, 1.5, 1.2, -d + 1.2, 1, r, { out: -1 }); k.wall(u + .3, u + 2.0, y + .08, y + 2.2, -d + 1.18, T.win1, 0xffffff, -1, true, 1 + r() * 125 | 0); if (f) balcony(k, u + 1.15, y, 2.3, -d + 1.2, -1, 1.15, col, lod); });
  sidewin(k, d - 2.7, 0, S, 0, hu, 1, r, 3, lod); if (!lod && r() < .7) { const g = r() * 16 | 0, x = g % 4 / 4, y = 1 - (g >> 2) / 4; k.face([[hu + .02, .3, -d + 3], [hu + .02, .3, -d + 6], [hu + .02, 2.3, -d + 6], [hu + .02, 2.3, -d + 3]], [1, 0, 0], T.graffiti, 0xffffff, [[x, y - .25], [x + .25, y - .25], [x + .25, y], [x, y]]); }
  if (!lod) { k.box(2, 4.5, h + .4, h + 1.8, -d + 3, -d + 5, T.metal, 0xb8bcc0); for (let i = 0; i < 4; i++) dish(k, -hu + 6 + i * 7 * (hu / 29), h - .4, -d * 0 - 0.06 + .05, r); }
}
function tower(k, b, lod, r, run) {
  const { w, d } = b, hu = w / 2, S = STOREY[TOWER], h = S * b.st, c = pick(run, [0xe8e4d8, 0xd8d4cc, 0xe0d0b8]), col = pick(run, [0x3a6a9a, 0xb0483a, 0x3a8a6a, 0xd8a030]);
  for (const [v, o] of [[0, 1], [-d, -1]]) { k.wall(-hu, hu, -.9, h + 1, v, T.concrete, c, o); facade(k, -hu + 2.6, hu - 2.6, S, S, b.st - 1, v, o, lod, r, 4, (k, u, y) => win(k, u, y + .85, 2.5, 1.35, v, 1, r, { out: o })); }
  for (const s of [-1, 1]) { k.side(-d, 0, -.9, h + 1, s * hu, T.concrete, c, s); sidewin(k, d - 5, S, S, 0, s * hu, s, r, 4, lod); const n = 4; for (let f = 1; f < b.st; f++) for (let i = 0; i < n; i++) { const v = -d + 2.6 + (i + .5) * (d - 5.2) / n; k.side(v - 1.1, v + 1.1, f * S + .85, f * S + 2.2, s * (hu + .02), pick(r, WINS), 0xffffff, s, true, 1 + r() * 125 | 0); } }
  for (let f = 1; f < b.st; f++) for (const sv of [0, -d]) { const o = sv ? -1 : 1; for (const s of [-1, 1]) { k.wall(s > 0 ? hu - 2.4 : -hu + .2, s > 0 ? hu - .2 : -hu + 2.4, f * S, f * S + 1.05, sv + o * .03, T.plain, col, o); k.wall(s > 0 ? hu - 2.4 : -hu + .2, s > 0 ? hu - .2 : -hu + 2.4, f * S + 1.05, f * S + 2.6, sv + o * .02, T.win4, 0xc8c8c8, o, true, 1 + r() * 125 | 0); } if (!lod) k.wall(-hu, hu, f * S - .14, f * S, sv + o * .04, T.plain, shade(c, .84), o); }
  k.flat(-hu, hu, -d, 0, h + .9, T.concrete, 0x9a9a9c); k.box(-4, 4, h + .9, h + 4, -d / 2 - 4, -d / 2 + 4, T.concrete, shade(c, .9)); k.wall(-2, 2, .1, 2.5, .03, T.shop, 0xffffff, 1, true, 10); k.box(-2.6, 2.6, 2.7, 2.95, 0, 2.2, T.plain, col); for (const s of [-1, 1]) k.box(s * 2.4 - .1, s * 2.4 + .1, 0, 2.7, 1.9, 2.1, T.plain, 0xf0f0f0, 'fblr');
  if (!lod) for (let i = 0; i < 3; i++) k.tube(-2 + i * 2, -d / 2, h + 4, h + 7 + i, .05, .03, T.plain, 0xc0c0c0, 5);
}
function flats(k, b, lod, r, run) {
  const { w, d } = b, hu = w / 2, S = STOREY[FLATS], n = b.st, h = S * n, bc = pick(run, [0xd8c8b0, 0xb0a090, 0x8a7a70, 0xf0e8d8, 0xc89a80]), wl = run() < .7 ? T.stock : T.red, zinc = pick(run, [0x5a6068, 0x3a4048, 0x7a8a8a]), back = n > 5 ? 1 : 0, h1 = S * (n - back), rail = pick(run, [0x30343a, 0xb8d0d8, 0x30343a]);
  for (const [v, o] of [[0, 1], [-d, -1]]) k.wall(-hu, hu, -.9, h1 + .9, v, wl, bc, o); for (const s of [-1, 1]) k.side(-d, 0, -.9, h1 + .9, s * hu, wl, bc, s); k.flat(-hu, hu, -d, 0, h1 + (back ? .05 : .5), T.concrete, 0xb0b0ac);
  if (back) k.box(-hu + 1.6, hu - 1.6, h1, h + .4, -d + 1.6, -1.6, T.metal, zinc);
  for (const [v, o] of [[0, 1], [-d, -1]]) { facade(k, -hu + .6, hu - .6, 0, S, n - back, v, o, lod, r, 3.9, (k, u, y, bw, f, i) => { const bal = (i + (b.run & 1)) % 2 === 0 && f; if (!f && o > 0 && i === (b.run % 3)) { k.wall(u - 1, u + 1, .05, 2.5, v + .02 * o, T.shop, 0xffffff, o, true, 8); if (!lod) k.box(u - 1.5, u + 1.5, 2.6, 2.8, 0, 1.5, T.plain, zinc); return; } k.wall(u - (bal ? 1.05 : .75), u + (bal ? 1.05 : .75), y + (bal ? .05 : .45), y + 2.45, v + .02 * o, pick(r, WINS), 0xffffff, o, true, 1 + r() * 125 | 0); if (bal) balcony(k, u, y, 2.7, v, o, 1.35, rail, lod, rail > 0x900000); else if (!lod) { k.box(u + .8, u + 1.25, y + .45, y + 2.45, o > 0 ? 0 : v - .04, o > 0 ? .04 : v, T.metal, zinc, 'fb'); } });
    if (back) facade(k, -hu + 2, hu - 2, h1, S, 1, o > 0 ? -1.6 : -d + 1.6, o, lod, r, 3.6, (k, u, y, bw, f, i, nn, vv) => k.wall(u - 1.2, u + 1.2, y + .1, y + 2.4, vv + .02 * o, pick(r, WINS), 0xffffff, o, true, 1 + r() * 125 | 0)); }
  for (const s of [-1, 1]) for (let f = 0; f < n - back; f++) for (const v of [-d * .3, -d * .7]) k.side(v - .5, v + .5, f * S + .6, f * S + 2.4, s * (hu + .02), pick(r, WINS), 0xffffff, s, true, 1 + r() * 125 | 0);
  if (!lod) { for (let i = 0; i < 4; i++) { const u = -hu * .6 + i * hu * .4, y = h + (back ? .45 : .5); k.slope([[u - 1, y + .1, -d * .6], [u + 1, y + .1, -d * .6], [u + 1, y + .7, -d * .6 - 1.4], [u - 1, y + .7, -d * .6 - 1.4]], T.office, 0x4a5a80); } }
}
function office(k, b, lod, r, run) {
  const { w, d } = b, hu = w / 2, S = STOREY[OFFICE], n = b.st, h = S * n, tint = pick(r, [0xffffff, 0xd8ecf4, 0xc8e0d8, 0xf0e0c8, 0xb8c8e0]), stone = r() < .4, sc = pick(r, [0xe8e0d0, 0xb8a898, 0x8a9098]), lit = 20 + r() * 60 | 0, S1 = 1;
  const nu = Math.round(w / 3), nd = Math.round(d / 3);
  if (stone) { for (const [v, o] of [[0, 1], [-d, -1]]) { k.wall(-hu, hu, -.9, h + 1.2, v, T.concrete, sc, o); facade(k, -hu + .3, hu - .3, S, S, n - 1, v, o, 1, r, 3, (k, u, y, bw) => k.wall(u - bw * .36, u + bw * .36, y + .5, y + 3.3, v + .02 * o, T.office, tint, o, true, 1 + r() * 125 | 0)); } for (const s of [-1, 1]) { k.side(-d, 0, -.9, h + 1.2, s * hu, T.concrete, sc, s); for (let f = 1; f < n; f++) for (let i = 0; i < nd; i++) { const v = -d + (i + .5) * d / nd; k.side(v - 1.05, v + 1.05, f * S + .5, f * S + 3.3, s * (hu + .02), T.office, tint, s, true, 1 + r() * 125 | 0); } } }
  else { const row = (f0, f1, lt) => { const y0 = f0 * S, y1 = f1 * S, uv = nn => [0, 0, nn, f1 - f0]; for (const [v, o] of [[0, 1], [-d, -1]]) k.wall(-hu, hu, y0, y1, v, T.office, tint, o, true, lt, uv(nu)); for (const s of [-1, 1]) k.face([[s * hu, y0, -d], [s * hu, y0, 0], [s * hu, y1, 0], [s * hu, y1, -d]], [s, 0, 0], T.office, tint, [[0, 0], [nd, 0], [nd, f1 - f0], [0, f1 - f0]], lt); }; for (let f = 1; f < n; f++) row(f, f + 1, 1 + r() * 125 | 0); for (const [v, o] of [[0, 1], [-d, -1]]) k.wall(-hu, hu, h, h + 1.2, v, T.plain, 0xc0c8cc, o); for (const s of [-1, 1]) k.side(-d, 0, h, h + 1.2, s * hu, T.plain, 0xc0c8cc, s); if (!lod) for (let i = 0; i <= nu; i++) { const u = -hu + i * w / nu; for (const [v0, v1] of [[0, .16], [-d - .16, -d]]) k.box(u - .06, u + .06, S, h + 1.2, v0, v1, T.plain, 0xdfe5e8, 'fblr'); } }
  // ground floor: lobby glass behind columns
  for (const [v, o] of [[0, 1], [-d, -1]]) { k.wall(-hu, hu, -.9, .3, v, T.concrete, 0x9a9a9a, o); k.wall(-hu, hu, .3, S, v, T.shop, 0xd8e4ea, o, true, lit, [0, 0, Math.round(w / 4), 1]); } for (const s of [-1, 1]) { k.side(-d, 0, -.9, .3, s * hu, T.concrete, 0x9a9a9a, s); k.face([[s * hu, .3, -d], [s * hu, .3, 0], [s * hu, S, 0], [s * hu, S, -d]], [s, 0, 0], T.shop, 0xd8e4ea, [[0, 0], [Math.round(d / 4), 0], [Math.round(d / 4), 1], [0, 1]], lit); }
  k.flat(-hu, hu, -d, 0, h + .3, T.concrete, 0xa8a8a8); k.box(-hu * .5, hu * .5, h + .3, h + 3.2, -d * .75, -d * .25, T.metal, 0xb8c0c4); if (!lod) { k.box(-2.4, 2.4, 3.1, 3.4, 0, 2, T.plain, 0x30343a); for (let i = 0; i < 3; i++) k.tube(-hu * .3 + i * hu * .3, -d * .15, h + .3, h + 1.6, .8, .8, T.metal, 0xd0d4d8, 10); }
}
function shed(k, b, lod, r) {
  const { w, d } = b, hu = w / 2, h = STOREY[SHED], c = pick(r, [0xb8c4cc, 0x8aa0b0, 0xc8c4b8, 0x7a9a8a, 0xd0a890]), rise = 1.7, brick = r() < .4; const wl = T.metal;
  for (const [v, o] of [[0, 1], [-d, -1]]) { k.wall(-hu, hu, -.9, 2.2, v, brick ? T.red : T.concrete, 0xffffff, o); k.wall(-hu, hu, 2.2, h, v, wl, c, o); } for (const s of [-1, 1]) { k.side(-d, 0, -.9, 2.2, s * hu, brick ? T.red : T.concrete, 0xffffff, s); k.side(-d, 0, 2.2, h, s * hu, wl, c, s); } gable(k, w, d, h, rise, T.metal, shade(c, .85), T.metal, c, { fl: 0 }, { eave: .2 });
  const n = Math.max(2, Math.round(w / 9)); for (let i = 0; i < n; i++) { const u = -hu + (i + .5) * w / n; if (i === 0) { k.wall(u - .5, u + .5, .1, 2.2, .03, T.door, 0x3a5a7a, 1, true); k.wall(u + .9, u + 2.8, 1, 2.1, .03, T.win3, 0xffffff, 1, true, 9); } else k.wall(u - 2, u + 2, .06, 4.4, .03, T.shutter, pick(r, [0xffffff, 0xd8a040, 0x6a8ab0, 0xc05040])); if (!lod && i) { for (const s of [-1, 1]) k.box(u + s * 2.25 - .1, u + s * 2.25 + .1, 0, 1.1, .1, .3, T.plain, 0xf0c020); } }
  const [sl, suv] = signUV([7, 21, 19, 15][r() * 4 | 0]); k.wall(-hu * .55, hu * .55, h - 1.5, h - .4, .05, sl, 0xffffff, 1, true, 30, suv);
  if (!lod) for (let i = 0; i < n; i++) for (const s of [0, 1]) { const u = -hu + (i + .5) * w / n, sl2 = rise / (d / 2), v = s ? -d + d * .18 : -d * .18, y = h + sl2 * d * .18 + .06, e = s ? 1 : -1; k.face([[u - .8, y, v], [u + .8, y, v], [u + .8, y + sl2 * d * .16, v + e * d * .16], [u - .8, y + sl2 * d * .16, v + e * d * .16]], [0, .99, .1], T.plain, 0xe8f0f0, [[0, 0], [1, 0], [1, 1], [0, 1]], 40); }
}
function postwar(k, b, lod, r, run) {
  const { w, d } = b, hu = w / 2, S = STOREY[POSTWAR], h = S * b.st + .1, st = run() < .5, wl = st ? T.stock : T.red, c = pick(run, st ? STOCK : RED), clad = pick(run, [T.tile, T.render, T.wood, T.plain]), cc = clad === T.tile ? 0xf0d8cc : pick(r, [0xf0ece0, 0xd8e4e8, 0xe8dcb8, 0xf0ece0]), rise = 1.9, side = run() < .5 ? 1 : -1;
  k.wall(-hu, hu, -.9, h, 0, wl, c); k.wall(-hu, hu, -.9, h, -d, wl, c, -1); k.side(-d, 0, -.9, h, -hu, wl, c, -1); k.side(-d, 0, -.9, h, hu, wl, c, 1); gable(k, w, d, h, rise, T.tile, pick(run, [0xc8b0a4, 0x9a9090, 0xe0c8bc]), wl, c, b, { over: true }, lod);
  const du = side * (hu - .85), bu = -side * (hu - 1.9), o = { trim: WHITE, depth: .06, lintel: .1 }; k.wall(du - .46, du + .46, .1, 2.15, .02, T.door, pick(r, DOORS), 1, true); win(k, bu, .75, 2.2, 1.45, 0, lod, r, o);
  for (let f = 1; f < b.st; f++) { k.wall(-hu + .06, hu - .06, f * S - .2, f * S + .85, .05, clad, cc); win(k, bu, f * S + .9, 2.0, 1.25, .0, lod, r, o); win(k, du, f * S + .9, .95, 1.25, 0, lod, r, o); } for (let f = 0; f < b.st; f++) for (const u of [-1.3, 1.3]) win(k, u, f * S + .9, 1.4, 1.2, -d, lod, r, { ...o, out: -1 });
  if (lod) return; k.box(du - .85, du + .85, 2.35, 2.5, 0, .95, T.plain, WHITE); k.box(-hu, hu, h - .24, h - .12, .22, .34, T.plain, WHITE, 'fblrtd'); if (r() < .3) dish(k, bu, h - .5, .05, r); chimney(k, side * (hu - .35), -d * .5, h + 1, h + rise + .6, c, wl, r, 2); frontGarden(k, b, r, run, du, c, wl); backGarden(k, b, r, run);
}
function garage(k, b, lod, r) {
  const { w, d } = b, hu = w / 2, h = STOREY[GARAGE], n = Math.round(w / 3); k.wall(-hu, hu, -.9, h, 0, T.concrete, 0xe0dcd0); k.wall(-hu, hu, -.9, h, -d, T.concrete, 0xe0dcd0, -1); for (const s of [-1, 1]) k.side(-d, 0, -.9, h, s * hu, T.concrete, 0xe0dcd0, s); k.flat(-hu, hu, -d, 0, h, T.concrete, 0x8a8a8c);
  for (let i = 0; i < n; i++) { const u = -hu + (i + .5) * w / n; k.wall(u - 1.2, u + 1.2, .05, 2.1, .02, T.shutter, pick(r, [0x4a7aa8, 0x3a7a5a, 0xa84a3a, 0xffffff, 0xd8b040])); if (!lod && r() < .35) { const g = r() * 16 | 0, x = g % 4 / 4, y = 1 - (g >> 2) / 4; k.wall(u - 1, u + 1, .3, 1.8, .035, T.graffiti, 0xffffff, 1, true, 0, [x, y - .25, x + .25, y]); } }
}

// ---------- the sunny side: bungalows, hillside villas, the towers of downtown and the painted blocks round it ----------
const SUNNY = [0xf6e3c0, 0xf2c9a8, 0xf0b8a0, 0xcfe4dc, 0xf7efd8, 0xf3d58c, 0xd8e2ee, 0xe9c4c4, 0xfaf6ec, 0xc9dcb8], ROOFS = [0xf0b090, 0xd89878, 0xb8a8a0, 0xe8c0a0, 0xa89890], VILLAS = [0xfaf8f2, 0xf2ede2, 0xe6e2da, 0xd9d2c6], NEON = [0xff4f8a, 0x3fd8ff, 0xffb43a, 0x7a5cff, 0x4affa0, 0xff6a3a];
const drive = (k, u, w, f) => k.box(u - w / 2, u + w / 2, -.12, .035, .05, f, T.concrete, 0xe0dcd2, 'flrt');
function bungalow(k, b, lod, r, run, extra) {
  const { w, d } = b, hu = w / 2, two = b.st > 1, h = two ? 5.7 : 3.0, c = pick(r, SUNNY), wood = r() < .3, wl = wood ? T.wood : T.render, rc = pick(r, ROOFS), s = r() < .5 ? 1 : -1, gu = s * (hu - 1.75), trim = r() < .5 ? 0xffffff : shade(c, .62), f = b.f || 5;
  for (const [v, o] of [[0, 1], [-d, -1]]) k.wall(-hu, hu, -1.4, h, v, wl, c, o); for (const q of [-1, 1]) k.side(-d, 0, -1.4, h, q * hu, wl, c, q); gable(k, w, d, h, 1.7, T.tile, rc, wl, c, { ...b, fl: 0 }, { eave: .45 }, lod);
  // garage, door, windows
  k.wall(gu - 1.35, gu + 1.35, .04, 2.3, .03, T.shutter, pick(r, [0xffffff, 0xf0ece0, 0xc8d4dc, 0xb89878]));
  const du = gu - s * 2.55; k.wall(du - .5, du + .5, .06, 2.15, .03, T.door, pick(r, DOORS), 1, true); const wu = -s * (hu - 1.9), o = { trim, depth: .06, lintel: .1 }; win(k, wu, .85, 2.3, 1.35, 0, lod, r, o); if (w > 11) win(k, wu + s * 2.7, .85, 1.3, 1.35, 0, lod, r, o);
  if (two) for (const u of [-hu * .6, 0, hu * .6]) win(k, u, 3.75, 1.7, 1.25, 0, lod, r, o); for (const u of [-hu * .55, hu * .1, hu * .6]) win(k, u, .85, 1.8, 1.3, -d, lod, r, { ...o, out: -1 }); for (const q of [-1, 1]) for (const v of [-d * .3, -d * .7]) k.side(v - .7, v + .7, 1, 2.2, q * (hu + .02), pick(r, WINS), 0xffffff, q, true, 1 + r() * 125 | 0);
  if (lod) return; drive(k, gu, 3, f); k.box(du - .55, du + .55, -.12, .04, .05, f, T.paving, 0xe8e0d0, 'flrt');
  // porch over the door
  const p0 = Math.min(du - .9, wu - 1.4), p1 = Math.max(du + .9, wu + 1.4); k.box(p0, p1, 2.55, 2.72, .02, 1.9, T.plain, trim); for (const u of [p0 + .12, p1 - .12]) k.box(u - .09, u + .09, 0, 2.55, 1.65, 1.83, T.plain, trim, 'fblr'); k.box(p0, p1, -.3, .05, .02, 1.9, T.concrete, 0xd8d0c0, 'flrt');
  if (r() < .5 && extra) extra.push([b, gu, f - 2.75, r() * 65535 | 0]); for (let i = 0; i < 3; i++) k.blob(wu - 1.2 + i * 1.2, .35, 2.5, .5, .45, T.foliage, pick(r, [0x9ab86a, 0x7fa858, 0xc8a0b0]), i + 3, 7, 4); if (r() < .6) { k.box(-s * hu + s * .4 - .06, -s * hu + s * .4 + .06, 0, 1.05, f - .5, f - .38, T.plain, 0xf0f0ea, 'fblr'); k.box(-s * hu + s * .4 - .12, -s * hu + s * .4 + .12, 1.05, 1.32, f - .7, f - .2, T.plain, pick(r, NEON.slice(2))); }
  if (b.g > 7 && r() < .4) { k.box(-2.8, 2.8, -.12, .06, -d - 6.6, -d - 2, T.paving, 0xf0ece2, 'fblrt'); k.flat(-2.3, 2.3, -d - 6.1, -d - 2.5, .075, T.sheen, 0x4fc0d0); }
}
function villa(k, b, lod, r, run, extra) {
  const { w, d } = b, hu = w / 2, S = STOREY[VILLA], c = pick(r, VILLAS), s = r() < .5 ? 1 : -1, warm = pick(r, [0xc89868, 0xa87848, 0x8a8a8a]), f = b.f || 6, g = (u0, u1, y0, y1, v, o = 1) => { k.wall(u0, u1, y0, y1, v + .02 * o, T.office, 0xe8f4f8, o, true, 1 + r() * 125 | 0, [0, 0, Math.max(1, Math.round((u1 - u0) / 1.8)), 1]); };
  // two boxes, the upper one pushed sideways, with a wooden wall and long panes of glass
  const a0 = -hu, a1 = hu, t0 = s > 0 ? -hu + w * .3 : -hu, t1 = s > 0 ? hu : hu - w * .3; const box = (u0, u1, y0, y1, v0, v1, L, col) => k.box(u0, u1, y0, y1, v0, v1, L, col, 'fblrt');
  box(a0, a1, -1.8, S, -d, -1.4, T.render, c); box(t0, t1, S, S * 2, -d + .8, 0, T.render, c); k.flat(t0, t1, -1.4, 0, S, T.render, shade(c, .85), -1); box(a0 - .15, a1 + .15, S - .1, S + .18, -d - .1, -1.2, T.plain, 0xffffff); box(t0 - .3, t1 + .3, S * 2, S * 2 + .26, -d + .5, .4, T.plain, 0xffffff); k.flat(t0 - .3, t1 + .3, -d + .5, .4, S * 2, T.plain, 0xe0dcd4, -1);
  const gu = -s * (hu - 2.9); k.wall(gu - 2.4, gu + 2.4, .04, 2.6, -1.37, T.wood, warm); g(s > 0 ? -hu + 6.2 : -hu + .5, s > 0 ? hu - .5 : hu - 6.2, .15, S - .45, -1.4); g(t0 + .5, t1 - .5, S + .35, S * 2 - .4, 0); g(-hu + .6, hu - .6, .1, S - .4, -d, -1); g(t0 + .6, t1 - .6, S + .4, S * 2 - .4, -d + .8, -1);
  for (const q of [-1, 1]) k.box(q * (hu - .12) - .1, q * (hu - .12) + .1, 0, S, -.35, -.15, T.plain, 0xffffff, 'fblr'); if (lod) return; drive(k, gu, 5, f); if (extra && r() < .7) extra.push([b, gu + (r() < .5 ? 1.2 : -1.2), f - 3.4, r() * 65535 | 0]); for (let i = 0; i < 5; i++) k.blob(s * (1 + i * 1.1), .4, 1.2, .55, .5, T.foliage, 0x8fb070, i + 2, 7, 4);
  k.box(t0, t1, S * 2 + .26, S * 2 + .3, -d + .6, .3, T.plain, 0xffffff, 't'); if (b.g > 6) { k.box(-hu + .6, hu - .6, -.6, .08, -d - b.g + .8, -d - .1, T.wood, 0xd8b890, 'fblrt'); k.flat(-hu + 1.6, hu - 1.6, -d - Math.min(b.g - 1.4, 7), -d - 2, .095, T.sheen, 0x46b8cc); }
}
// Glass or stone from the pavement to the clouds. Every floor band has its own lights at night.
function sky(k, b, lod, r, run) {
  const { w, d } = b, hu = w / 2, S = STOREY[SKY], n = b.st, H = n * S, style = b.seed % 6, step = lod === 2 ? 6 : lod ? 2 : 1, tint = pick(r, [0xbfe0f0, 0x9cc4dc, 0xc8e8e0, 0xe8d8c0, 0x88a8c0, 0xd8e4f0]), stone = pick(r, [0xe8dcc8, 0xd8c4a8, 0xc8bcb0, 0xf0e8dc]), V = -d / 2;
  const tier = (hw, hd, f0, f1, solid) => { const nu = Math.max(1, Math.round(hw * 2 / 3)), nd = Math.max(1, Math.round(hd * 2 / 3));
    if (solid && lod < 2) { for (const [v, o] of [[V + hd, 1], [V - hd, -1]]) k.wall(-hw, hw, f0 * S, f1 * S + 1, v, T.concrete, stone, o); for (const s of [-1, 1]) k.side(V - hd, V + hd, f0 * S, f1 * S + 1, s * hw, T.concrete, stone, s); }
    for (let f = f0; f < f1; f += step) { const g = Math.min(f1, f + step), y0 = f * S, y1 = g * S, m = g - f;
      if (solid && lod < 2) { const bw = hw * 2 / nu, bd = hd * 2 / nd; for (const [v, o] of [[V + hd + .03, 1], [V - hd - .03, -1]]) for (let i = 0; i < nu; i += lod ? nu : 1) { const e = lod ? nu : 1; k.wall(-hw + i * bw + bw * .2, -hw + (i + e) * bw - bw * .2, y0 + .5, y1 - .3, v, T.office, tint, o, true, 1 + r() * 125 | 0, [0, 0, e, m]); } for (const s of [-1, 1]) k.face([[s * (hw + .03), y0 + .5, V - hd + bd * .2], [s * (hw + .03), y0 + .5, V + hd - bd * .2], [s * (hw + .03), y1 - .3, V + hd - bd * .2], [s * (hw + .03), y1 - .3, V - hd + bd * .2]], [s, 0, 0], T.office, tint, [[0, 0], [nd, 0], [nd, m], [0, m]], 1 + r() * 125 | 0); }
      else { const c = solid ? stone : tint; for (const [v, o] of [[V + hd, 1], [V - hd, -1]]) k.wall(-hw, hw, y0, y1, v, T.office, c, o, true, 1 + r() * 125 | 0, [0, 0, nu, m]); for (const s of [-1, 1]) k.face([[s * hw, y0, V - hd], [s * hw, y0, V + hd], [s * hw, y1, V + hd], [s * hw, y1, V - hd]], [s, 0, 0], T.office, c, [[0, 0], [nd, 0], [nd, m], [0, m]], 1 + r() * 125 | 0); } }
    k.flat(-hw, hw, V - hd, V + hd, f1 * S, T.concrete, 0xa8a8a8); if (!lod || solid) for (const [v, o] of [[V + hd, 1], [V - hd, -1]]) k.box(-hw, hw, f1 * S - .3, f1 * S + 1, Math.min(v, v - o * .3), Math.max(v, v - o * .3), T.plain, solid ? stone : 0xd0d8dc, 'fbt'); };
  const top = (y, hw) => { if (lod === 2) return; k.box(-hw * .5, hw * .5, y, y + 3.4, V - hw * .4, V + hw * .4, T.metal, 0xb0b8bc); };
  const glow = pick(run, [...NEON, 0xfff0d0, 0xfff0d0]);
  if (style === 0 || n < 12) { tier(hu, d / 2, 1, n); top(H, hu); if (lod < 2) for (let i = 0; i <= 4; i++) { const u = -hu + i * w / 4; for (const [v0, v1] of [[0, .5], [-d - .5, -d]]) k.box(u - .14, u + .14, S, H + 1.4, v0, v1, T.plain, 0xe4eaee, 'fblrt'); } }
  else if (style === 1) { const a = Math.round(n * .55), c = Math.round(n * .82); tier(hu, d / 2, 1, a, true); tier(hu * .76, d * .38, a, c, true); tier(hu * .5, d * .25, c, n, true); k.tube(0, V, H, H + 14, .5, .05, T.plain, 0xe8e0d0, 6); if (lod < 2) for (const q of [0, 1, 2]) k.box(-hu * .5 - .1, hu * .5 + .1, H - 2 - q * 3, H - 1.6 - q * 3, V - d * .25 - .1, V + d * .25 + .1, T.plain, glow, 'fblr', 1); }
  else if (style === 2) { const a = Math.round(n * .7); tier(hu, d / 2, 1, a); tier(hu * .8, d * .4, a, n); top(H, hu * .8); k.box(-hu * .8 - .15, hu * .8 + .15, H - .5, H + .5, V - d * .4 - .15, V + d * .4 + .15, T.plain, glow, 'fblr', 1); }
  else if (style === 3) { tier(hu, d / 2, 1, n, true); top(H, hu); }
  else if (style === 4) { const a = Math.round(n * .9); for (const s of [-1, 1]) if (lod < 2) for (const q of [-1, 1]) k.box(s * hu - .5, s * hu + .5, 0, H, V + q * d / 2 - .5, V + q * d / 2 + .5, T.plain, 0x4a545c, 'fblrt'); tier(hu, d / 2, 1, a); tier(hu * .6, d * .3, a, n); k.slope([[-hu * .6, H, V + d * .3], [hu * .6, H, V + d * .3], [hu * .6, H + 7, V - d * .3], [-hu * .6, H + 7, V - d * .3]], T.office, tint); for (const s of [-1, 1]) k.face([[s * hu * .6, H, V + d * .3], [s * hu * .6, H, V - d * .3], [s * hu * .6, H + 7, V - d * .3]], [s, 0, 0], T.plain, 0x8a9aa4, [[0, 0], [1, 0], [1, 1]]); k.wall(-hu * .6, hu * .6, H, H + 7, V - d * .3, T.plain, 0x8a9aa4, -1); }
  else { let f = 1, i = 0; while (f < n) { const g = Math.min(n, f + 5), q = i++ % 2 ? .93 : 1; tier(hu * q, d / 2 * q, f, g); f = g; } top(H, hu); }
  // street level: tall lobby glass, dark columns, a canopy
  for (const [v, o] of [[0, 1], [-d, -1]]) { k.wall(-hu, hu, -1, .3, v, T.concrete, 0x9a9a9a, o); k.wall(-hu, hu, .3, S, v, T.office, 0xe8f0f2, o, true, 8, [0, 0, Math.round(w / 2.4), 1]); } for (const s of [-1, 1]) { k.side(-d, 0, -1, .3, s * hu, T.concrete, 0x9a9a9a, s); k.face([[s * hu, .3, -d], [s * hu, .3, 0], [s * hu, S, 0], [s * hu, S, -d]], [s, 0, 0], T.office, 0xe8f0f2, [[0, 0], [Math.round(d / 2.4), 0], [Math.round(d / 2.4), 1], [0, 1]], 8); }
  if (lod === 2) return; k.flat(-hu, hu, -d, 0, S, T.concrete, 0x888888); for (let i = 0; i <= 4; i++) { const u = -hu + .4 + i * (w - .8) / 4; for (const v of [-.2, -d + .2]) k.box(u - .35, u + .35, -.5, S, v - .3, v + .3, T.plain, 0x3a4046, 'fblr'); } k.box(-3.2, 3.2, 3.3, 3.55, 0, 2.6, T.plain, 0x30363c, 'fblrtd'); k.box(-3.1, 3.1, 3.36, 3.48, 2.6, 2.64, T.plain, glow, 'f', 1);
}
// Two to six floors, painted, shops below, a neon line that comes on at night.
function deco(k, b, lod, r, run) {
  const { w, d } = b, hu = w / 2, S = STOREY[DECO], n = b.st, h = S * n + .8, c = pick(r, SUNNY), c2 = r() < .5 ? 0xffffff : shade(c, .72), brick = r() < .2, wl = brick ? T.red : T.render, neon = pick(r, NEON), arch = r() < .4, bay = 3.2;
  for (const [v, o] of [[0, 1], [-d, -1]]) k.wall(-hu, hu, -1.2, h, v, wl, c, o); for (const s of [-1, 1]) k.side(-d, 0, -1.2, h, s * hu, wl, c, s); k.flat(-hu, hu, -d, 0, h - .7, T.concrete, 0xb0aca4);
  for (const [v, o] of [[0, 1], [-d, -1]]) facade(k, -hu + .4, hu - .4, S, S, n - 1, v, o, lod, r, bay, (k, u, y, bw, f, i) => { const wd = arch && i % 3 === 1 ? .55 : .95; k.wall(u - wd, u + wd, y + .7, y + 2.6, v + .025 * o, pick(r, WINS), 0xffffff, o, true, 1 + r() * 125 | 0); if (!lod && o > 0) { k.box(u - wd - .1, u + wd + .1, y + .58, y + .7, 0, .14, T.plain, c2); if (!arch && i % 2 === 0) balcony(k, u, y + .12, 2.4, v, o, .95, 0x40484e, lod); } });
  for (const s of [-1, 1]) for (let f = 1; f < n; f++) for (const q of [.25, .5, .75]) k.side(-d * q - .7, -d * q + .7, f * S + .8, f * S + 2.4, s * (hu + .02), pick(r, WINS), 0xffffff, s, true, 1 + r() * 125 | 0);
  // shops
  const m = Math.max(1, Math.round(w / 6.5)), sw = w / m; for (let i = 0; i < m; i++) { const u = -hu + (i + .5) * sw, a = pick(r, [0xd04a4a, 0x2f8a7a, 0x2a5a9a, 0xe0a030, 0xf0ece0, 0x6a3a7a]), [sl, suv] = signUV(r() * 30 | 0); k.wall(u - sw * .43, u + sw * .43, .25, 2.75, .03, T.shop, 0xffffff, 1, true, 4 + r() * 20 | 0); k.wall(u - sw * .43, u + sw * .43, 2.78, 3.32, .05, sl, 0xffffff, 1, true, 12, suv); if (!lod && r() < .6) { k.slope([[u - sw * .42, 2.35, 1.35], [u + sw * .42, 2.35, 1.35], [u + sw * .42, 2.8, .06], [u - sw * .42, 2.8, .06]], T.plain, a); k.slope([[u - sw * .42, 2.34, 1.35], [u + sw * .42, 2.34, 1.35], [u + sw * .42, 2.79, .06], [u - sw * .42, 2.79, .06]], T.plain, shade(a, .7), true); k.wall(u - sw * .42, u + sw * .42, 2.15, 2.35, 1.35, T.plain, a); } }
  for (const [y, t] of [[S - .02, .12], [h - .7, .25], [h - .25, .3]]) { k.box(-hu - .04, hu + .04, y, y + t, 0, .12, T.plain, c2, 'fblrt'); if (lod < 1) k.box(-hu - .04, hu + .04, y, y + t, -d - .12, -d, T.plain, c2, 'fblrt'); }
  if (n > 2 && r() < .6) { k.box(-.55, .55, S + .6, h + 2.6, .1, .55, T.plain, c2, 'fblrt'); for (const s of [-1, 1]) k.box(s * .5 - .05, s * .5 + .05, S + .8, h + 2.4, .55, .6, T.plain, neon, 'f', 1); k.box(-hu, -.6, h + .05, h + .12, 0, .06, T.plain, neon, 'f', 1); k.box(.6, hu, h + .05, h + .12, 0, .06, T.plain, neon, 'f', 1); }
  if (!lod) { k.tube(hu * .5, -d * .6, h - .7, h + 1.6, 1.1, 1.1, T.wood, 0xb89878, 10); k.box(-hu * .5 - 1, -hu * .5 + 1, h - .7, h + .4, -d * .7, -d * .5, T.metal, 0xc8ccd0); }
}

// ---------- far away ----------
function far(k, b, h, run, r) {
  const { w, d, kind } = b, hu = w / 2, lit = 1 + r() * 125 | 0; let L = T.farhouse, nu = 1, ny = b.st / 2, c = 0xffffff, roof = [T.slate, 0xffffff], rise = 0;
  if (kind === VIC) { const st = run() < .62; c = st ? shade(pick(run, STOCK), .8) : shade(0xd08068, .95); if (st) c = 0xd8bd92; if (r() < .13) c = pick(r, PAINT); rise = d / 2 * .66; h += .25; } else if (kind === SEMI) { c = pick(r, [0xf4ead4, 0xf0f0ea, 0xd89a80]); roof = [T.tile, 0xf0dcd0]; rise = 3; ny = 1; } else if (kind === POSTWAR) { c = 0xd8b898; roof = [T.tile, 0xc8b0a4]; rise = 1.9; } else if (kind === SHOP) { L = T.farshop; c = run() < .55 ? 0xdcc49c : 0xd09078; roof = [T.concrete, 0x9a9a9c]; h += .9; } else if (kind === PUB) { L = T.farshop; c = 0xc88870; rise = 2.8; }
  else if (kind === BUNGALOW) { c = pick(run, SUNNY); roof = [T.tile, pick(r, ROOFS)]; rise = 1.9; ny = 1; } else if (kind === VILLA) { c = pick(r, VILLAS); L = T.farflat; nu = 3; ny = 2; roof = [T.concrete, 0xe8e4dc]; } else if (kind === DECO) { c = pick(r, SUNNY); L = T.farflat; nu = Math.round(w / 3.4); ny = b.st; roof = [T.concrete, 0xb0aca4]; h += .8; }
  else if (kind === OFFICE) { L = T.office; nu = Math.round(w / 3); ny = b.st; roof = [T.concrete, 0xa8a8a8]; h += 1; } else if (kind === SHED) { L = T.metal; c = 0xb8c4cc; nu = w / 2; ny = 3; roof = [T.metal, 0xa8b0b4]; rise = 1.7; } else if (kind === GARAGE) { L = T.shutter; c = 0x9ab0b8; nu = 5; ny = 1; roof = [T.concrete, 0x8a8a8c]; }
  else { L = T.farflat; nu = Math.round(w / 4); ny = b.st; c = kind === TOWER ? 0xf0ece0 : kind === SLAB ? 0xd8bd92 : pick(run, [0xe0ccb0, 0xb8a898, 0xf0e8d8, 0xd0a088]); roof = [T.concrete, 0xa8a8a8]; h += .5; }
  const nd = Math.max(1, Math.round(d / (w / nu))), plain = L === T.farhouse || L === T.farshop;
  for (const [v, o] of [[0, 1], [-d, -1]]) k.wall(-hu, hu, -.9, h, v, L, c, o, true, lit, [0, 0, nu, ny]); for (const s of [-1, 1]) if (plain) { if (!(b.fl & (s < 0 ? 1 : 2))) k.side(-d, 0, -.9, h, s * hu, T.render, shade(c, .92), s); } else k.face([[s * hu, -.9, -d], [s * hu, -.9, 0], [s * hu, h, 0], [s * hu, h, -d]], [s, 0, 0], L, c, [[0, 0], [nd, 0], [nd, ny], [0, ny]], lit);
  if (rise) { const m = -d / 2; k.slope([[-hu, h, 0], [hu, h, 0], [hu, h + rise, m], [-hu, h + rise, m]], ...roof); k.slope([[-hu, h, -d], [hu, h, -d], [hu, h + rise, m], [-hu, h + rise, m]], ...roof); if (kind !== VIC || !(b.fl & F.NBL)) k.face([[-hu, h, 0], [-hu, h, -d], [-hu, h + rise, m]], [-1, 0, 0], T.render, c, [[0, 0], [1, 0], [.5, 1]]); if (kind !== VIC || !(b.fl & F.NBR)) k.face([[hu, h, 0], [hu, h, -d], [hu, h + rise, m]], [1, 0, 0], T.render, c, [[0, 0], [1, 0], [.5, 1]]); }
  else k.flat(-hu, hu, -d, 0, h - .1, ...roof);
}
