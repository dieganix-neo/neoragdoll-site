// Everything small that is only there when you are near: roofs, balconies, gardens, cars, bushes, rocks and hedges.
// islands.js puts the big things down; this looks at them and dresses them. Made only near the plane, and only where the quality level asks for it.
import { STRIPS, CITY, onSite } from '/flight/land.js?v=20261230001424';
const F = v => v - Math.floor(v), hash2 = (x, y) => { let a = F(x * .1031), b = F(y * .1030), c = F(x * .0973); const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return [F((a + b) * c), F((a + c) * b)]; }, hash = (x, y) => { let a = F(x * .1031), b = F(y * .1031), c = a; const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return F((a + b) * c); };
/** The field a spot lies in, by the same sum as the ground's colours: [distance to its edge, what grows there from 0 to 1, the way its rows run]. */
export function farm(x, z, tile) {
  const u = x + tile.at(x / 5200, z / 5200) * 420, v = z + tile.at(z / 5200 + .4, x / 5200 + .4) * 420, I = Math.floor(u / 230), J = Math.floor(v / 230); let m1 = 9, m2 = 9, bx = 0, by = 0;
  for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const a = I + i, b = J + j, h = hash2(a, b), p = a + .5 + (h[0] - .5) * .72 - u / 230, q = b + .5 + (h[1] - .5) * .72 - v / 230, r = Math.max(Math.abs(p * .9 + q * .3), Math.abs(q * .9 - p * .3)); if (r < m1) { m2 = m1; m1 = r; bx = a; by = b; } else m2 = Math.min(m2, r); }
  return [m2 - m1, hash(bx, by), hash(bx + 7, by + 7) * 3.14];
}
const CARS = [[.75, .76, .78], [.04, .04, .05], [.5, .04, .05], [.05, .12, .32], [.25, .27, .3], [.7, .7, .66], [.06, .2, .14], [.75, .45, .06]], CLOTH = [[.7, .08, .1], [.06, .2, .4], [.08, .3, .18], [.75, .5, .08], [.3, .1, .35]], BLOOM = [[.85, .12, .14], [.9, .75, .12], [.9, .9, .9], [.45, .25, .75], [.95, .45, .6]];
export function dress(field, tile) {
  const { height, raw, useAt } = field, slope = (x, z) => Math.abs(raw(x + 8, z) - raw(x - 8, z)) / 16 + Math.abs(raw(x, z + 8) - raw(x, z - 8)) / 16, green = (r, d = 1) => { const k = r(), l = (.6 + r() * .5) * d; return [(.3 + k * .16) * l, .47 * l, .22 * l]; }, stone = r => { const k = .3 + r() * .2; return [k, k * .95, k * .87]; };
  /** q: the big things of this square. rich: 1 to 3. Stops often, so that the work can be spread over many frames. */
  return function* (X, Z, size, q, add, r, rich) {
    const towers = []; for (const k of ['tower', 'spire']) { const t = q.kinds[k] || []; for (let o = 0; o < t.length; o += 12) towers.push({ spire: k === 'spire', x: t[o], y: t[o + 1], z: t[o + 2], turn: t[o + 3], sx: t[o + 4], sy: t[o + 5], sz: t[o + 6], seed: t[o + 7], col: [t[o + 8], t[o + 9], t[o + 10]] }); }
    const inside = (b, x, z, m = 0) => { const dx = x - b.x, dz = z - b.z, c = Math.cos(b.turn), s = Math.sin(b.turn); return Math.abs(dx * c - dz * s) < b.sx / 2 + m && Math.abs(dx * s + dz * c) < b.sz / 2 + m; };
    for (const t of towers) {
      yield;
      const C = Math.cos(t.turn), S = Math.sin(t.turn), at = (u, v) => [t.x + u * C + v * S, t.z - u * S + v * C], top = t.y + t.sy, near = towers.filter(b => b !== t && Math.abs(b.x - t.x) < 90 && Math.abs(b.z - t.z) < 90), over = near.filter(b => b.y + b.sy > top + .5), free = (x, z, m = 1) => !over.some(b => inside(b, x, z, m)), style = t.seed * 7.13 % 1, pale = t.col.map(v => Math.min(1, v * 1.25 + .06)), dark = t.col.map(v => v * .7), low = !near.some(b => b.sx * b.sz > t.sx * t.sz * 1.05 && inside(b, t.x, t.z));
      if (t.spire) { for (let k = 1; k < 5; k++) add('rim', t.x, t.y + t.sy * .72 * k / 5, t.z, t.turn, t.sx + .8, .7, t.sz + .8, pale); add('rim', t.x, t.y + t.sy * .72, t.z, t.turn, t.sx + 1, 1.2, t.sz + 1, pale); add('mast2', t.x, t.y + t.sy * 1.1, t.z, 0, .8, .8, .8); }
      else {
        add('rim', t.x, top - .1, t.z, t.turn, t.sx, 1.2, t.sz, dark); add('rim', t.x, top - .9, t.z, t.turn, t.sx + .9, .8, t.sz + .9, pale);
        const tall = t.sy > 60, open = free(t.x, t.z, 0), pad = open && tall && t.seed > .62 && Math.min(t.sx, t.sz) > 21; if (pad) add('helipad', t.x, top, t.z, 0, 1, 1, 1); else if (open && t.sy > 85) add('mast2', t.x, top + 3, t.z, 0, 1.2, 1.3, 1.2);
        if (!pad) { if (open) add('block', t.x, top, t.z, t.turn, Math.min(9, t.sx * .3), 3.2, Math.min(7, t.sz * .3), pale); const n = Math.min(9, Math.round(t.sx * t.sz / 95)) * (rich > 1 ? 1 : .5), garden = style > .7 && t.sy < 40;
          for (let i = 0; i < n; i++) { const [x, z] = at((r() - .5) * (t.sx - 7), (r() - .5) * (t.sz - 7)), k = r(), a = t.turn + (r() < .5 ? 0 : Math.PI / 2); if (!free(x, z, 2.2) || open && Math.hypot(x - t.x, z - t.z) < 6.5) continue; if (garden && k < .6) { add('bush', x, top, z, k * 9, 1.1, 1.1, 1.1, green(r)); if (k < .2) add('bench', x + 2, top, z, a, 1, 1, 1); } else if (k < .5) add('cooler', x, top, z, a, 1, 1, 1); else if (k < .6 && t.sy < 60 && t.sy > 15) add('tank', x, top, z, a, 1, 1, 1); else if (k < .74) add('solar', x, top, z, t.turn, 1, 1, 1); else if (k < .84) add('dish', x, top, z, a + k * 5, 1, 1, 1); else add('block', x, top, z, a, 2 + k * 2, 1 + k * 1.6, 3, dark); } }
      }
      const H = t.spire ? t.sy * .72 : t.sy; if (H > 18) {
        if (style >= .4 && style < .7) for (let y = 14.6; y < H - 5; y += rich > 1 ? 13.6 : 27.2) add('rim', t.x, t.y + y - .25, t.z, t.turn, t.sx + .6, .5, t.sz + .6, pale);
        if (rich > 1 && (H > 60 || style > .85)) for (const side of [0, 1, 2, 3]) { const w = side % 2 ? t.sz : t.sx, d = (side % 2 ? t.sx : t.sz) / 2 + .3, bays = Math.max(1, Math.floor(w / 3.6)), a = side * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); for (let i = 0; i <= bays; i += 2) { const u = -w / 2 + w * i / bays, [x, z] = at(u * c + d * s, -u * s + d * c); add('block', x, t.y + 1, z, t.turn + a, .4, H - 1, .7, style < .4 ? [.6, .63, .68] : pale); } }
        else if (rich > 1 && H < 80) for (const side of style < .4 ? [0, 2] : [0, 1, 2, 3]) { const w = side % 2 ? t.sz : t.sx, d = (side % 2 ? t.sx : t.sz) / 2, bays = Math.max(1, Math.floor(w / 3.6)), a = side * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); for (let i = 1; i < bays - 1; i += 3) { const u = -w / 2 + w * (i + .5) / bays, [x, z] = at(u * c + d * s, -u * s + d * c); for (let y = 6.8; y + 14.6 < H; y += 17) add('balcony', x, t.y + y - .1, z, t.turn + a, 1, 1, 1); } }
      }
      if (low && !(t.sx === 60 && t.sy === 14)) for (const side of [0, 1, 2, 3]) { const w = side % 2 ? t.sz : t.sx, d = (side % 2 ? t.sx : t.sz) / 2, a = side * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); for (let u = -w / 2 + 4; u < w / 2 - 3; u += 7.2) if (r() < .55) { const [x, z] = at(u * c + d * s, -u * s + d * c); if (near.some(b => inside(b, x, z))) continue; add('awning', x, Math.max(height(x, z), t.y) + 2.5, z, t.turn + a, 5.4, 1.5, 1.7, CLOTH[r() * 5 | 0]); } }
    }
    // Houses: trim on the side of the street, and a garden
    const H = q.kinds.house || []; for (let o = 0; o < H.length; o += 12) {
      if (o % 96 === 0) yield;
      const [x, y, z, turn, sx, sy, sz] = H.subarray(o, o + 7), bx = Math.floor(x / 120) * 120 + 60, bz = Math.floor(z / 120) * 120 + 60, town = useAt(x, z, 2) > 100, a = town && Math.sin(turn) * (x - bx) + Math.cos(turn) * (z - bz) < 0 ? turn + Math.PI : turn, C = Math.cos(a), S = Math.sin(a), at = (u, v) => [x + u * C + v * S, z - u * S + v * C], put = (k, u, v, t = 0, sx = 1, sy = 1, sz = 1, col) => { const [p, w] = at(u, v), g = raw(p, w); if (g > 1.2) add(k, p, g - .05, w, a + t, sx, sy, sz, col); };
      add('trim', x, y, z, a, sx, sy, sz); if (y < 2) continue; const paint = r() < .6 ? [.85, .85, .82] : [.35, .24, .16];
      put('block', 0, sz / 2 + 3.4, 0, 1.3, .1, 5.2, [.42, .4, .37]); const front = sz / 2 + 5.6; for (let u = -10; u <= 10; u += 4.1) if (Math.abs(u) > 2 && !(town && u > 5)) put('fence', u + (u < 0 ? .6 : -.6), front, 0, 4.1, 1, 1, paint);
      if (rich > 1) { for (const u of [-sx / 2 - 1.2, -3, 3]) put('bush', u, sz / 2 + 1.1, r() * 6, .7, .6, .7, green(r)); if (r() < .7) put('blooms', (r() < .5 ? -1 : 1) * 3.4, sz / 2 + 3.2, 0, 1, 1, .8, BLOOM[r() * 5 | 0]); put('hedge', -11.6, 0, 0, 5, 1.5 + r() * .6, 15, green(r, .8)); }
      if (r() < .65) { put('block', sx / 2 + 2.3, 2, 0, 2.6, .08, 11, [.2, .2, .2]); put('car', sx / 2 + 2.3, 1 + r() * 3, r() < .5 ? 0 : Math.PI, 1, 1, 1, CARS[r() * 8 | 0]); } const k = r(); if (k < .16) put('pool', 0, -sz / 2 - 5.6, Math.PI / 2); else if (k < .5) put('shed', 4 * (k < .3 ? 1 : -1), -sz / 2 - 4.5, 0, 1, 1, 1, [.35, .28, .2]); if (r() < .5) put('oak', -6 + r() * 4, -sz / 2 - 6, r() * 6, .62, .62, .62, green(r));
      if (!town) { put('silo', -14, -9); if (r() < .6) put('tractor', 16, 9, r() * 6); }
    }
    // Streets every 120 metres, where there is a town
    const lit = (x, z, m = 5) => useAt(x, z, 2) > 170 && raw(x - m, z - m) > 2.6 && raw(x + m, z + m) > 2.6 && useAt(x, z, 0) > 0;
    for (let bz = Math.ceil((Z - 60) / 120); bz * 120 + 60 < Z + size; bz++) for (let bx = Math.ceil((X - 60) / 120); bx * 120 + 60 < X + size; bx++) {
      yield;
      const x0 = bx * 120 + 60, z0 = bz * 120 + 60; if (useAt(x0, z0, 2) < 150 || raw(x0, z0) < 3) continue; const city = Math.hypot(x0 - CITY.x, z0 - CITY.z) < CITY.r, busy = city ? .5 : .2, park = hash(bx + 4, bz + 4) > .86;
      const G = (k, x, z, a, s = 1, col) => { if (lit(x, z)) add(k, x, height(x, z), z, a, s, s, s, col); };
      for (const [a, b, t] of [[-46, 0, Math.PI], [46, 0, 0], [0, -46, Math.PI / 2], [0, 46, -Math.PI / 2]]) G('lamppost', x0 + a, z0 + b, t);
      for (const way of [0, 1]) for (const lane of [-7.3, -2.8, 2.8, 7.3]) for (let l = 14; l < 106; l += 6.2) { const still = Math.abs(lane) > 5; if (r() > busy * (still ? .8 : .3)) continue; const k = r(), up = lane > 0 ? 0 : Math.PI, name = !still && k > .92 ? 'bus' : k > .85 ? 'van' : 'car'; if (name === 'bus') { if (l > 90 || l < 20) continue; l += 6.2; } const e = bx * 120 + (way ? l : lane), f = bz * 120 + (way ? lane : l); G(name, e, f, way ? up + Math.PI / 2 : up, 1, name === 'bus' ? [.6, .04, .06] : CARS[k * 90 % 8 | 0]); }
      if (city) for (const way of [0, 1]) for (const s of [-1, 1]) for (let l = 20; l < 104; l += 17) { const e = bx * 120 + (way ? l : s * 11.4), f = bz * 120 + (way ? s * 11.4 : l); if (r() < .75 && lit(e, f) && !towers.some(b => inside(b, e, f, 1.5))) add('oak', e, height(e, f), f, r() * 6, .62, .7, .62, green(r)); else if (r() < .4) G('bench', e, f, way ? 0 : Math.PI / 2); }
      if (park) { G('fountain', x0, z0, 0, 1.2); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; G('bench', x0 + Math.sin(a) * 9, z0 + Math.cos(a) * 9, a); } for (let i = 0; i < 40 * rich; i++) { const x = x0 + (r() - .5) * 88, z = z0 + (r() - .5) * 88; if (Math.hypot(x - x0, z - z0) > 11) G(i % 3 ? 'blooms' : 'bush', x, z, r() * 6, .8 + r() * .5, i % 3 ? BLOOM[i % 5] : green(r)); } }
    }
    // Airfields: gates, trucks, a wind sock
    for (const s of STRIPS) {
      if (s.x < X - 1500 || s.x > X + size + 1500 || s.z < Z - 1500 || s.z > Z + size + 1500) continue; const c = Math.sin(s.heading), n = -Math.cos(s.heading), W = s.width / 2, put = (k, a, b, t = 0) => { const x = s.x + c * a - n * b, z = s.z + n * a + c * b; if (x >= X && x < X + size && z >= Z && z < Z + size) add(k, x, height(x, z), z, -s.heading + t, 1, 1, 1); };
      put('sock', 120, -W - 24); put('sock', -s.length / 2 + 160, W + 16); put('tanker', 96, W + 104, 1.4); if (s.length > 2000) { for (const a of [-100, -50, 5]) { put('baggage', a + 24, W + 101, 1.2); } put('tanker', -20, W + 98, .3); put('van', 40, W + 106, .8); for (let i = 0; i < 9; i++) put('van', -150 + i * 5, W + 116, Math.PI / 2); }
    }
    // Wild ground
    if (Math.max(raw(X + 200, Z + 200), raw(X + 800, Z + 200), raw(X + 200, Z + 800), raw(X + 800, Z + 800), raw(X + 512, Z + 512)) < -8) return;
    const clear = (x, z) => useAt(x, z, 0) > 55 && useAt(x, z, 2) < 40 && !onSite(x, z); for (let i = 0, n = 2600 + 1500 * rich; i < n; i++) {
      if (i % 100 === 0) yield; const x = X + r() * size, z = Z + r() * size, k = r(), t = r(), y = raw(x, z); if (y < .25 || !clear(x, z)) continue; const w = useAt(x, z, 1), up = slope(x, z), a = t * 40, strip = STRIPS.some(s => { const dx = x - s.x, dz = z - s.z, c = Math.sin(s.heading), n = -Math.cos(s.heading); return Math.abs(dx * c + dz * n) < s.length / 2 + 300 && Math.abs(-dx * n + dz * c) < s.width / 2 + 180; }); if (strip) continue;
      const S = (name, s, col, h = s) => add(name, x, y - .06, z, a, s, h, s, col);
      if (y < 1.7) { if (up < .25 && k < .5) S('reeds', .8 + t * .5, [.55, .6, .35]); else if (k > .93) S('rock', .4 + t, stone(r)); continue; }
      if (y < 5.5 && w < 90) { if (k < .11 && z > -3500) S('palm', .85 + t * .4, green(r, 1.1)); else if (k < .2) S('rock', .3 + t * .9, stone(r)); else if (k < .24) S('log', .8 + t * .5); else if (k < .4) S('fern', 1 + t * .6, [.42, .46, .24]); continue; }
      if (up > .55 || y > 640) { if (up < 1.6 && k < .5 && (up > .4 || k < .12)) { if (k < .1) S('crag', 1 + t * 2.2, stone(r)); else S('rock', .5 + t * 1.6, stone(r)); } if (y > 600 || k < .75) continue; }
      if (r() * 255 < w) { if (k < .2) S('fern', .9 + t * .8, green(r, .8)); else if (k < .44) S('bush', .7 + t * .9, green(r, .75)); else if (k < .5) S('rock', .4 + t, stone(r)); else if (k < .525) S('log', .8 + t * .6); else if (k < .545) S('snag', .9 + t * .5); else if (k < .68 && y < 180) S('birch', .8 + t * .5, green(r, 1.1)); else if (y > 150 + t * 200 || (k * 10) % 1 < .25) add('pine', x, y - .3, z, a, .6 + t * .8, .7 + t * .8, .6 + t * .8, [.15 + t * .05, .24 + t * .06, .16]); else add('oak', x, y - .3, z, a, .6 + t * .7, .6 + t * .7, .6 + t * .7, green(r)); }
      else if (useAt(x, z, 3) < 60) { if (k < .1) S('bush', .5 + t * .8, green(r)); else if (k < .2) S('blooms', .8 + t * .6, BLOOM[t * 5 | 0]); else if (k < .24) S('rock', .3 + t * .9, stone(r)); else if (k < .255) S('oak', .9 + t * .5, green(r)); else if (k < .262) S('birch', .9 + t * .4, green(r)); }
    }
    // Farms: hedges along the edges of the fields, bales, cows
    for (let j = 0; j < size; j += 32) for (let i = 0; i < size; i += 32) {
      if (i % 128 === 0) yield;
      if (useAt(X + i + 16, Z + j + 16, 3) < 170 || !clear(X + i + 16, Z + j + 16)) continue; const f = farm(X + i + 16, Z + j + 16, tile);
      if (f[0] < .2 && rich > 1) for (let v = 2; v < 32; v += 4) for (let u = 2; u < 32; u += 4) { const x = X + i + u + r() * 2, z = Z + j + v + r() * 2, g = farm(x, z, tile); if (g[0] < .02 && useAt(x, z, 0) > 70) { const t = r(); if (t > .97) add('oak', x, height(x, z), z, t * 90, .9, .9, .9, green(r)); else add('bush', x, height(x, z) - .1, z, t * 9, 1.5 + t, 1.3 + t * .8, 1.5 + t, green(r, .7)); } }
      if (f[0] > .16) { const x = X + i + 16, z = Z + j + 16, k = r(); if (f[1] < .3 && k < .5) add('bale', x, height(x, z), z, f[2] + (k < .1 ? 1 : 0), 1, 1, 1); else if (f[1] >= .5 && f[1] < .66 && k < .35) for (let c = 0; c < 3; c++) { const p = x + r() * 14, w = z + r() * 14; add('cow', p, height(p, w), w, r() * 6, 1, 1, 1); } else if (f[1] >= .66 && f[1] < .8 && k < .02) add('tractor', x, height(x, z), z, f[2], 1, 1, 1); }
    }
  };
}
