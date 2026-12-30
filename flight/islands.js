// Puts the Ragdoll Islands together: the ground from land.js, then the city, towns, woods, boats and landmarks.
import { N, CELL, ORIGIN, STRIPS, CITY, TOWNS, PLACES, RIVER, rows, pave, fieldOf, noise } from '/flight/land.js?v=20261230031505';
import { slope } from '/flight/guide.js?v=20261230031505';
import { DOCKS, CARRIER, spot } from '/flight/ports.js?v=20261230031505';
import { landmarks } from '/flight/landmarks.js?v=20261230031505';
import { dress } from '/flight/dress.js?v=20261230031505';
import { PLANES } from '/flight/physics.js?v=20261230031505';
import { Scene } from '/flight/scene.js?v=20261230031505';
import { mix } from '/flight/gfx.js?v=20261230031505';

export async function islands(gfx, progress) {
  const h = new Float32Array(N * N), use = new Uint8Array(N * N * 4), piece = 64, jobs = []; for (let i = 0; i < N; i += piece) jobs.push([i, Math.min(i + piece, N)]);
  const total = jobs.length, put = r => { h.set(r.h, r.from * N); use.set(r.use, r.from * N * 4); };
  await new Promise(done => {
    let left = total; const next = w => { const j = jobs.shift(); if (j) w.postMessage(j); else w.terminate(); }, one = () => { progress(1 - --left / total); if (!left) done(); };
    const slow = () => { const j = jobs.shift(); if (!j) return; put(rows(...j)); one(); setTimeout(slow); };
    for (let i = 0, n = Math.min(6, Math.max(2, (navigator.hardwareConcurrency || 4) - 1)); i < n; i++) { const w = new Worker('/flight/land-worker.js?v=20261230031505', { type: 'module' }); let job = null; w.onmessage = ({ data }) => { put(data); one(); next(w); }; w.onerror = () => { slow(); }; job = jobs.shift(); if (job) w.postMessage(job); }
  });
  const field = fieldOf({ h, use, n: N, cell: CELL, ox: ORIGIN, oz: ORIGIN, outside: -60 }), bridges = pave(field);
  return new Scene(gfx, field, { name: 'Ragdoll Islands', strips: [...STRIPS, ...DOCKS, CARRIER], places: PLACES, fill: fill(field, bridges), dress: dress(field, gfx.tile), water: (x, z) => field.raw(x, z) < 0, rough: (x, z) => !paved(x, z) });
}
const local = (s, x, z) => { const dx = x - s.x, dz = z - s.z, c = Math.sin(s.heading), n = -Math.cos(s.heading); return [dx * c + dz * n, -dx * n + dz * c]; };
const paved = (x, z) => STRIPS.some(s => { const [a, b] = local(s, x, z); return Math.abs(a) < s.length / 2 + 1 && Math.abs(b) < s.width / 2 + 1 || Math.abs(a) < 175 && b > 0 && b < s.width / 2 + 114; });
const WALLS = [[.62, .60, .56], [.42, .47, .53], [.68, .58, .47], [.30, .34, .40], [.72, .72, .70], [.46, .30, .24], [.52, .55, .50]], HOUSE = [[.75, .70, .60], [.80, .78, .74], [.60, .42, .34], [.78, .66, .50], [.66, .70, .72]], SAILS = [[.9, .1, .12], [.95, .95, .95], [.1, .25, .5], [.95, .7, .1]];
// One great bridge at the mouth of the river, high enough to fly under
export const SPAN = { x: 5400, z: 5700, turn: 0, long: 1300, y: 62 };
{ const a = RIVER[8], b = RIVER[10]; SPAN.turn = Math.atan2(b[0] - a[0], b[1] - a[1]) + Math.PI / 2; }

function fill(field, bridges) {
  const { height, raw, useAt } = field;
  const big = { x: SPAN.x, z: SPAN.z, c: Math.cos(SPAN.turn), s: Math.sin(SPAN.turn) }, along = (t, side = 0) => [big.x + big.s * t + big.c * side, big.z + big.c * t - big.s * side];
  const fixed = [];                                      // things with a place of their own: [x, z, how to add them]
  const put = (x, z, f) => fixed.push([x, z, f]);
  // Airfields: hangars, a control tower, lamps
  for (const s of STRIPS) {
    const c = Math.sin(s.heading), n = -Math.cos(s.heading), at = (a, b) => [s.x + c * a - n * b, s.z + n * a + c * b], turn = -s.heading, W = s.width / 2, small = s.length < 2000;
    for (let i = 0; i < (small ? 2 : 4); i++) { const [x, z] = at(-120 + i * 62, W + 142); put(x, z, add => add('hangar', x, s.y - .2, z, turn - Math.PI / 2 + Math.PI, 38, 15, 40, [[1, .32, .36], [1, 1, 1]][i % 2], 'box', 'hangar')); }
    { const [x, z] = at(small ? 60 : 150, W + 138); put(x, z, add => { add('control', x, s.y, z, 0, 1, small ? .7 : 1.15, 1); add('ghost', x, s.y - 30, z, 0, 6, 30 + 28 * (small ? .7 : 1.15), 6, [1, 1, 1], 'box', 'control tower'); }); }
    if (!small) for (let i = 0; i < 2; i++) { const [x, z] = at(-300 - i * 145, W + 170); put(x, z, add => add('tower', x, s.y - .5, z, turn, 60, 14, 130, [.8, .84, .9], 'box')); }
    // Planes that stand there: airliners at the big airfields, small ones at the others
    for (const a of small ? [-50, -30, 20] : [-90, -35]) { const kind = small ? 'sparrow' : 'albatross', [x, z] = at(a, W + (small ? 96 : 84)); put(x, z, add => { add(small ? 'parkedSmall' : 'parked', x, s.y - PLANES[kind].wheels[1][1], z, turn - Math.PI / 2 + (small ? Math.PI : 0), 1, 1, 1); if (small) add('ghost', x, s.y, z, turn, 9, 2.4, 7, [1, 1, 1], 'box', 'plane'); else { add('ghost', x, s.y, z, turn, 34, 6, 5, [1, 1, 1], 'box', 'plane'); add('ghost', x, s.y + 1, z, turn, 6, 3, 32, [1, 1, 1], 'box', 'plane'); } }); }
    for (let a = -s.length / 2; a <= s.length / 2 + 1; a += 50) for (const b of [-W - .8, W + .8]) { const [x, z] = at(a, b), end = Math.abs(a) > s.length / 2 - 300; put(x, z, (_, lamp) => lamp(x, s.y + .5, z, .9, end ? [1, .75, .25] : [1, .95, .8])); }
    for (const e of [-1, 1]) { for (let b = -W; b <= W; b += W / 4) { const [x, z] = at(e * (s.length / 2 + 2), b); put(x, z, (_, lamp) => lamp(x, s.y + .5, z, 1.1, [.1, 1, .3])); } for (let k = 1; k <= 7; k++) for (const b of [-3, 0, 3]) { const [x, z] = at(e * (s.length / 2 + k * 40), b); if (raw(x, z) > .5) put(x, z, (_, lamp) => lamp(x, height(x, z) + 1.2, z, 1.2, [1, .97, .9])); }
      for (let k = 0; k < 4; k++) { const [x, z] = at(e * (s.length / 2 - 180), (-W - 10 - k * 6) * e); put(x, z, (_, lamp) => lamp(x, s.y + 1, z, Math.tan(slope(s, -e, height) + (k - 1.5) * .45 * Math.PI / 180), [1, 1, 1], 3)); } }
  }
  // Docks: a pier from the shore, and buoys along the water you land on. The carrier: a ship with lamps along its deck
  for (const s of DOCKS) {
    const W = s.width / 2, turn = -s.heading; for (let l = -s.length / 2; l <= s.length / 2 + 1; l += 82) for (const r of [-W, W]) { const [x, z] = spot(s, l, r); put(x, z, (add, lamp) => { add('buoy', x, 0, z, l, 1, 1, 1); lamp(x, 2.4, z, .8, Math.abs(l) > s.length / 2 - 5 ? [.1, 1, .3] : [1, .85, .5]); }); }
    for (let r = W + 14; r < s.off + 30; r += 10) { const [x, z] = spot(s, 0, r * s.side); put(x, z, (add, lamp) => { add('jetty', x, 0, z, turn, 1, 1, 1); if (r % 20 < 10) lamp(x, 4, z, .7, [1, .8, .5]); }); }
    { const [x, z] = spot(s, -9, (s.off + 26) * s.side); put(x, z, add => add('house', x, Math.max(height(x, z), 1.4) - .4, z, turn, 14, 8, 10, [.95, .35, .35], 'box', 'dock house')); }
    for (const [l, r] of [[14, 20], [-15, 22], [15, 34]]) { const [x, z] = spot(s, l, (W + r) * s.side); if (raw(x, z) < -1.5) put(x, z, add => add('boat', x, 0, z, turn + Math.PI / 2, 1, 1, 1, SAILS[Math.abs(l + r) % 4])); }
  }
  { const s = CARRIER; put(s.x, s.z, (add, lamp) => { add('carrier', s.x, 0, s.z, -s.heading, 1, 1, 1); for (let l = -130; l <= 130; l += 20) for (const r of [-19.4, 19.4]) { const [x, z] = spot(s, l, r); lamp(x, s.y + .4, z, .7, l < -110 ? [.1, 1, .3] : [1, .9, .7]); } const [x, z] = spot(s, -4, 25); lamp(x, 62, z, 1.8, [1, .05, .03], 1); for (let k = 0; k < 3; k++) { const [u, v] = spot(s, -95, -22 - k * 1.2); lamp(u, s.y + 1.5 + k * .4, v, Math.tan((3.4 + k * .5) * Math.PI / 180), [1, 1, 1], 3); } }); }
  { const p = [-7200, 11600]; put(...p, (add, lamp) => { const y = height(...p); add('lighthouse', p[0], y - 1, p[1], 0, 1.3, 1.3, 1.3); add('ghost', p[0], y, p[1], 0, 8, 46, 8, [1, 1, 1], 'box', 'lighthouse'); lamp(p[0], y + 41, p[1], 3.2, [1, .9, .6], 0); }); }
  for (let i = 0; i < 21; i++) { const x = 300 + (i % 7) * 560 + (i / 7 | 0) * 190, z = 9000 + (i / 7 | 0) * 620; if (raw(x, z) < -3) put(x, z, (add, lamp) => { add('mast', x, 0, z, .3, 1, 1, 1); add('rotor', x - Math.sin(.3) * 5, 90, z - Math.cos(.3) * 5, .3, 1, 1, 1); add('ghost', x, 0, z, 0, 5, 92, 5, [1, 1, 1], 'box', 'wind turbine'); lamp(x, 93, z, 1.6, [1, .05, .03], 1); }); }
  landmarks(put, field, SAILS);
  // The long bridge: a deck on two towers with cables
  { const L = SPAN.long, tow = L * .3, Y = SPAN.y, ends = [-L / 2, L / 2];
    for (let t = ends[0]; t < ends[1]; t += 50) { const [x, z] = along(t + 25); put(x, z, (add, lamp) => { add('deck', x, Y, z, SPAN.turn, 24, 1.6, 50.5, [1, 1, 1], ''); add('cable', x, Y - 2, z, SPAN.turn, 24, 3.4, 50.5, [.9, .9, .92]); add('ghost', x, Y - 3.7, z, SPAN.turn, 24, 3.76, 50.5, [1, 1, 1], 'box', 'bridge'); for (const s of [-10, 10]) { const [a, b] = along(t, s); lamp(a, Y + 7, b, .8, [1, .8, .5]); } }); }
    for (const e of [-1, 1]) { const [x, z] = along(e * tow); put(x, z, (add, lamp) => { add('pylon', x, 0, z, SPAN.turn, 1, 1, 1); for (const s of [-13, 13]) { const [a, b] = along(e * tow, s); add('ghost', a, -5, b, SPAN.turn, 5, 132, 6, [1, .2, .27], 'box', 'bridge'); lamp(a, 130, b, 1.8, [1, .05, .03], 1); } }); }
    const sag = t => { const k = Math.abs(t) < tow ? t / tow : 1 - (Math.abs(t) - tow) / (L / 2 - tow); return Math.abs(t) < tow ? Y + 8 + (126 - Y - 8) * k * k : Y + (126 - Y) * k ** 1.3; };
    for (let t = ends[0]; t < ends[1]; t += 13) for (const s of [-11.5, 11.5]) { const [x, z] = along(t + 6.5, s), a = sag(t), b = sag(t + 13), m = (a + b) / 2; put(x, z, add => { add('cable', x, m, z, SPAN.turn, .9, Math.abs(b - a) + .9, 13.2, [1, .22, .28]); if (m - Y > 1) add('cable', x, (m + Y) / 2, z, SPAN.turn, .16, m - Y, .16, [.8, .82, .86]); }); }
    for (const e of ends) for (let k = 0; k < 9; k++) { const t = e + Math.sign(e) * k * 60, [x, z] = along(t + Math.sign(e) * 30), g = height(x, z), y = mix(Y, g + 1, k / 8), y2 = mix(Y, g + 1, (k + 1) / 8); put(x, z, add => { if (y > g) { add('deck', x, (y + y2) / 2, z, SPAN.turn, 24, 1.8, 61); if (y - g > 5) add('pier', x, g - 4, z, SPAN.turn, 14, (y + y2) / 2 - g + 2.6, 4, [1, 1, 1], 'box', 'bridge'); } }); } }
  for (let i = 0; i < bridges.length; i += 4) { const [a, b, c, d] = bridges.slice(i, i + 4), L = Math.hypot(c - a, d - b), turn = Math.atan2(c - a, d - b), y = Math.max(height(a, b), height(c, d), 6) + 1; for (let k = 0; k < L / 40; k++) { const t = (k + .5) / Math.ceil(L / 40), x = mix(a, c, t), z = mix(b, d, t); put(x, z, (add, lamp) => { add('deck', x, y, z, turn, 15, 1.2, L / Math.ceil(L / 40) + .5); add('ghost', x, y - 1.9, z, turn, 15, 1.95, L / Math.ceil(L / 40) + .5, [1, 1, 1], 'box', 'bridge'); add('pier', x, -8, z, turn, 10, y + 7, 3, [1, 1, 1], 'box', 'bridge'); lamp(x, y + 6, z, .7, [1, .8, .5]); }); } }
  for (const [x, z, y, c] of [[-900, 1500, 420, [1, .2, .27]], [-3600, 3200, 520, [.36, .7, 1]], [900, 4300, 380, [1, .75, .1]], [8200, 6300, 460, [.75, .5, 1]], [11000, 4600, 390, [.3, .85, .45]], [-8900, 7400, 350, [1, .5, .75]]]) put(x, z, (add, lamp) => { add('balloon', x, y, z, x, 1.25, 1.25, 1.25, c); add('ghost', x, y, z, 0, 14, 34, 14, [1, 1, 1], 'box', 'balloon'); lamp(x, y + 5, z, 1.5, [1, .55, .15]); });
  const inTown = [[CITY.x, CITY.z, CITY.r], ...TOWNS];

  return (X, Z, size, add, lamp, r) => {
    for (const [x, z, f] of fixed) if (x >= X && x < X + size && z >= Z && z < Z + size) f(add, lamp);
    // Streets: city blocks of 120 m, small plots in towns
    for (const [tx, tz, R] of inTown) {
      if (X > tx + R * 1.2 || X + size < tx - R * 1.2 || Z > tz + R * 1.2 || Z + size < tz - R * 1.2) continue; const city = R > 1000;
      for (let bz = Math.floor(Z / 120); bz * 120 < Z + size; bz++) for (let bx = Math.floor(X / 120); bx * 120 < X + size; bx++) {
        const x0 = bx * 120 + 60, z0 = bz * 120 + 60; if (x0 < X || x0 >= X + size || z0 < Z || z0 >= Z + size) continue; const y = raw(x0, z0); if (useAt(x0, z0, 2) < 150 || y < 3) continue;
        const d = Math.hypot(x0 - tx, z0 - tz) / R, park = fract3(bx + 4, bz + 4) > .86, dry = (x, z, m = 14) => raw(x + m, z) > 2.5 && raw(x - m, z) > 2.5 && raw(x, z + m) > 2.5 && raw(x, z - m) > 2.5 && useAt(x, z, 0) > 80;
        for (const [a, b] of [[-46, 0], [46, 0], [0, -46], [0, 46]]) lamp(x0 + a, y + 7, z0 + b, .8, [1, .74, .42]);
        if (park) { for (let i = 0; i < 26; i++) { const x = x0 + (r() - .5) * 92, z = z0 + (r() - .5) * 92; if (dry(x, z, 3)) add('oak', x, height(x, z), z, r() * 6, .8 + r() * .5, .8 + r() * .5, .8 + r() * .5, leaf(r)); } continue; }
        if (city && d < .78) {
          const core = Math.exp(-((d / .34) ** 2)), m = d < .3 && r() < .45 ? 1 : 2, w = 96 / m;
          for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const x = x0 - 48 + w * (i + .5), z = z0 - 48 + w * (j + .5); if (!dry(x, z, w * .4)) continue; const H = 13 + r() * 16 + core * (30 + r() ** 2 * 190), c = WALLS[r() * WALLS.length | 0], k = .62 + r() * .25, sx = w * k, sz = w * (.62 + r() * .25), y1 = height(x, z) - 1;
            if (H > 90) { const slim = Math.min(sx, 44), deep = Math.min(sz, 44); add('tower', x, y1, z, 0, sx, 14, sz, c, 'box'); const q = r(); if (q < .3) { add('spire', x, y1, z, 0, slim, H, deep, c, 'box'); } else { add('tower', x, y1, z, 0, slim, H, deep, c, 'box'); add('tower', x, y1, z, 0, slim * .72, H + 14 + r() * 26, deep * .72, c, 'box'); } if (H > 120) lamp(x, y1 + H + 42, z, 2, [1, .05, .03], 1); }
            else { add('tower', x, y1, z, 0, sx, H, sz, c, 'box'); if (r() < .5) add('tower', x + sx * .2, y1, z, 0, sx * .4, H + 4, sz * .5, c, 'box'); } }
        } else for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { if (i > 0 && i < 3 && j > 0 && j < 3) { if (r() < .5) { const x = x0 - 36 + i * 24, z = z0 - 36 + j * 24; add('oak', x, height(x, z), z, r() * 6, .7, .7, .7, leaf(r)); } continue; } if (r() < .14) continue; const x = x0 - 37 + i * 24.6 + r() * 3, z = z0 - 37 + j * 24.6 + r() * 3; if (dry(x, z, 8)) add('house', x, height(x, z) - .4, z, (j === 0 || j === 3 ? 0 : Math.PI / 2), 12 + r() * 4, 8 + r() * 3, 9 + r() * 2, HOUSE[r() * 5 | 0], 'box', 'house'); }
      }
    }
    // Woods, farmhouses, boats
    const wet = [raw(X + 200, Z + 200), raw(X + 800, Z + 200), raw(X + 200, Z + 800), raw(X + 800, Z + 800), raw(X + 512, Z + 512)]; if (Math.max(...wet) > -8) {
      for (let i = 0; i < 5200; i++) { const x = X + r() * size, z = Z + r() * size, w = useAt(x, z, 1), k = r(), q = r(), t = r(); if (k * 255 > w || w < 25) continue; const y = height(x, z); if (y < 4) continue; const s = .75 + q * .75, pine = y > 150 + t * 260 || noise(x / 600, z / 600) > .32; if (field.useAt(x, z, 0) < 60) continue; if (pine && steep(field, x, z) > 1.1) continue; add(pine ? 'pine' : 'oak', x, y - .3, z, q * 90, s, s * (.9 + t * .3), s, leaf(r, pine)); }
      for (let i = 0; i < 5; i++) { const x = X + r() * size, z = Z + r() * size, a = r() * 3; if (useAt(x, z, 3) > 200 && useAt(x, z, 0) > 250) { const y = height(x, z); add('house', x, y - .5, z, a, 15, 10, 11, HOUSE[r() * 5 | 0], 'box', 'farmhouse'); add('hangar', x + 26 * Math.cos(a), y - .5, z - 26 * Math.sin(a), a, 14, 8, 26, [.75, .3, .24], 'box', 'barn'); for (let k = 0; k < 7; k++) { const b = r() * 6, tx = x + Math.cos(b) * 34, tz = z + Math.sin(b) * 34; add('oak', tx, height(tx, tz), tz, b, 1, 1, 1, leaf(r)); } } }
      for (let i = 0; i < 90; i++) { const x = X + r() * size, z = Z + r() * size, t = r(); if (useAt(x, z, 3) > 120 && useAt(x, z, 0) > 200) add('oak', x, height(x, z), z, t * 9, .8 + t * .5, .8 + t * .5, .8 + t * .5, leaf(r)); }
    }
    for (let i = 0; i < 3; i++) { const x = X + r() * size, z = Z + r() * size, h = raw(x, z), q = r(), a = r() * 6; if (h < -5 && h > -45 && q < .8) add('boat', x, 0, z, a, 1, 1, 1, SAILS[q * 5 | 0] || SAILS[0]); else if (h <= -59 && q < .045 && Math.hypot(x, z) < 15500) { add('ship', x, 0, z, a, 1, 1, 1); lamp(x, 46, z, 1.6, [1, .95, .8]); } }
  };
}
const steep = (f, x, z) => Math.abs(f.raw(x + 16, z) - f.raw(x - 16, z)) / 32 + Math.abs(f.raw(x, z + 16) - f.raw(x, z - 16)) / 32;
const fract3 = (x, y) => { const f = v => v - Math.floor(v); let a = f(x * .1031), b = f(y * .1031), c = f(x * .1031); const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return f((a + b) * c); };   // the same number the ground's colours use for parks
const leaf = (r, pine) => { const k = r(), d = .62 + r() * .5; return pine ? [.24 * d, .36 * d, .25 * d] : k > .97 ? [.62 * d, .42 * d, .17 * d] : [(.30 + k * .16) * d, .47 * d, .22 * d]; };
