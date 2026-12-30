// The Ragdoll Islands: an invented map, made from numbers each time. Used by the page, its worker and the tests.
// x east, z south, metres. Heights are kept every 16 m in a square of 2048 by 2048.
export const N = 2048, CELL = 16, ORIGIN = -N * CELL / 2;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, step = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); }, mix = (a, b, k) => a + (b - a) * k;
export const seeded = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const PERM = new Uint8Array(512); { const r = seeded(77), p = [...Array(256).keys()]; for (let i = 255; i; i--) { const j = r() * (i + 1) | 0; [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) PERM[i] = p[i & 255]; }
const GX = new Float32Array(256), GY = new Float32Array(256); for (let i = 0; i < 256; i++) { GX[i] = Math.cos(i / 256 * Math.PI * 2); GY[i] = Math.sin(i / 256 * Math.PI * 2); }
/** Smooth noise, about -1 to 1. */
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = i & 255, b = j & 255, U = u * u * u * (u * (u * 6 - 15) + 10), V = v * v * v * (v * (v * 6 - 15) + 10);
  const g = (p, q, s, t) => { const h = PERM[PERM[a + p] + b + q]; return GX[h] * s + GY[h] * t; };
  return 1.5 * mix(mix(g(0, 0, u, v), g(1, 0, u - 1, v), U), mix(g(0, 1, u, v - 1), g(1, 1, u - 1, v - 1), U), V);
}
const layers = (x, y, n, gain = .5) => { let s = 0, a = 1, t = 0; for (let i = 0; i < n; i++) { s += noise(x, y) * a; t += a; a *= gain; const q = x * 1.6 + y * 1.2; y = -x * 1.2 + y * 1.6 + 17.3; x = q; } return s / t; };
const ridges = (x, y, n) => { let s = 0, a = .5, w = 1; for (let i = 0; i < n; i++) { let r = 1 - Math.abs(noise(x, y)); r *= r * w; w = clamp(r * 1.8); s += r * a; a *= .5; const q = x * 1.6 + y * 1.2; y = -x * 1.2 + y * 1.6 + 9.1; x = q; } return s; };

const D = Math.PI / 180;
// Runways: middle, heading, length, width, height above the sea. grass: no asphalt. n: how hard the landing is.
export const STRIPS = [
  { id: 'neo', name: 'NEO International', x: -1300, z: 2900, heading: 70 * D, length: 2300, width: 46, y: 14 },
  { id: 'button', name: 'Button Field', x: 9700, z: 5600, heading: 140 * D, length: 1150, width: 28, y: 22 },
  { id: 'paw', name: 'Paw Beach', x: -10000, z: 7300, heading: 92 * D, length: 1050, width: 26, y: 7 },
  { id: 'whisker', name: 'Whisker Ridge', x: -4700, z: -4300, heading: 28 * D, length: 950, width: 26, y: 360 },
  { id: 'pebble', name: 'Pebble International', x: -11200, z: -2300, heading: 112 * D, length: 2100, width: 46, y: 8 },
  { id: 'snowpaw', name: 'Snowpaw Field', x: -10212, z: -9347, heading: 62 * D, length: 1200, width: 30, y: 46 },
  { id: 'coral', name: 'Coral Key', x: 11000, z: 13050, heading: 82 * D, length: 1100, width: 28, y: 5 },
];
export const CITY = { x: 3000, z: -300, r: 1750 }, TOWNS = [[-4200, 4900, 420], [5200, 3300, 380], [-5600, 800, 360], [900, 5600, 330], [8600, 4300, 340], [10900, 6700, 300], [-9000, 5700, 280], [7600, -5600, 260], [-9150, -9900, 280]];
export const TOWN_NAMES = ['Mittenby', 'Purrford', 'Napworth', 'Yarnley', 'Buttonham', 'Tailsend', 'Pawmouth', 'Emberfoot', 'Frostwick'];
/** Mountain tops for the map. */
export const PEAKS = [['Old Whisker', -3624, -4732], ['Frost Ear', -9820, -11244]];
// Places with something great on them: middle, how wide the level ground is, its height
export const SITES = { stadium: [4950, -900, 150, 12], castle: [-3560, 250, 85, 62], lookout: [-868, -5668, 34, 1378], cat: [7850, -900, 62, 16] };
export const PLACES = [
  ['NEO City', 3000, -300, 1300], ['Mount Mitten', 9300, -8600, 2300], ['Whisker Ridge', -2600, -7300, 2400], ['The Paw', -10000, 6200, 2300], ['Button Island', 9700, 5300, 2200],
  ['Lighthouse Rock', -7200, 11600, 700], ['Windmill Bank', 1800, 9300, 1300], ['Longspan Bridge', 5400, 5700, 700], ['Pebble Island', -11200, -2300, 1500], ['Snowpaw', -10700, -11000, 2300], ['The Lagoon', 11300, 11500, 1900], ['Mirror Lake', -2900, 800, 600], ['The Great Cat', 7850, -900, 700], ['Castle Mew', -3560, 250, 420], ['The Lookout', -868, -5668, 600], ['Sea Arch', -7700, -7500, 500], ['Storm Platform', -13300, -6100, 600], ['NEO Harbour', 6315, 260, 500], ['Sandy Pier', -700, 8800, 500], ['NEO Stadium', 4950, -900, 450],
].map(([name, x, z, r]) => ({ name, x, z, r }));
// Blobs of land: middle, size, low ground, mountains
const LANDS = [
  [0, 1200, 7300, 26, 60], [-2600, -6300, 4900, 60, 1080], [2600, -3800, 4300, 40, 330], [-10000, 7000, 2000, 12, 20],
  [-12250, 4950, 720, 10, 14], [-10900, 3900, 800, 10, 14], [-9200, 3850, 800, 10, 14], [-7750, 4800, 720, 10, 14],
  [9700, 5400, 3100, 28, 45], [-7200, 11600, 330, 16, 25], [11800, -300, 900, 14, 120], [13500, 1700, 500, 12, 60],
  [-11750, -2520, 950, 8, 10], [-10650, -2080, 950, 8, 10], [7850, -900, 360, 8, 5],
  [-10700, -11100, 2750, 46, 1000], [-7300, -12600, 420, 16, 60],
  [11000, 13050, 1000, 7, 3], [12900, 12500, 420, 5, 4], [13250, 11200, 520, 5, 6], [12400, 9900, 460, 5, 5], [10900, 9650, 540, 6, 6], [9500, 10500, 480, 5, 5], [9350, 11900, 440, 5, 4],
];
/** Warm shallow water inside a ring of islands. */
export const LAGOON = { x: 11250, z: 11450, r: 2150 }, LAKE = { x: -2900, z: 800, r: 430 };
const VOLCANO = { x: 9300, z: -8600, r: 4400, top: 1480, hole: 430 };
export const RIVER = [[-900, -4200], [300, -2900], [1300, -1900], [2300, -1150], [2900, -350], [2750, 700], [3300, 1900], [4300, 3000], [4900, 4300], [5400, 5700], [6100, 7600]];
const toLine = (x, z, line) => { let best = 1e12, at = 0; for (let i = 0; i < line.length - 1; i++) { const [a, b] = line[i], [c, d] = line[i + 1], u = c - a, v = d - b, k = clamp(((x - a) * u + (z - b) * v) / (u * u + v * v)), q = (x - a - u * k) ** 2 + (z - b - v * k) ** 2; if (q < best) { best = q; at = (i + k) / (line.length - 1); } } return [Math.sqrt(best), at]; };

/** How high the ground is before it is stored, metres above the sea. */
export function ground(x, z) {
  let near = Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r * 1.25 + 1700 || Math.hypot(x + 11200, z + 2300) < 2400; for (const [a, b, r] of LANDS) if (!near) near = Math.hypot(x - a, z - b) < r * 1.25 + Math.min(1, r / 3000) * 1700; near ||= Math.hypot(x - LAGOON.x, z - LAGOON.z) < LAGOON.r * 1.2; if (!near) return -60;
  const bx = layers(x / 4200, z / 4200, 6, .55) * 1700, bz = layers(x / 4200 + 40, z / 4200 - 9, 6, .55) * 1700;
  let h = -60;
  for (const [a, b, r, low, high] of LANDS) {
    const bend = Math.min(1, r / 3000), wx = x + bx * bend, wz = z + bz * bend, d = Math.hypot(wx - a, wz - b) / r * (r > 1100 ? 1 : 1 + .34 * noise(x / r * 1.7 + a, z / r * 1.7 + b) + .12 * noise(x / 160, z / 160)); if (d > 1.25) continue; const t = 1 - d;
    let q = -60 + 64 * step(-.25, .06, t) + low * step(.02, .2, t) + 9 * step(.045, .075, t) * step(-.1, .3, noise(x / 1500 + 7, z / 1500));
    if (high > 100) q += high * step(.08, .62, t) * Math.pow(ridges(x / 3600 + a, z / 3600, 7), 1.2) * 1.45; else q += high * step(.05, .4, t) * (layers(x / 1300, z / 1300, 5) * .9 + .35);
    h = Math.max(h, q);
  }
  { const v = VOLCANO, dx = x + bx * .5 - v.x, dz = z + bz * .5 - v.z, d = Math.hypot(dx, dz) / v.r;
    if (d < 1.25) { const t = 1 - d, cut = 1 - ridges(Math.atan2(dz, dx) * 2.2, d * 1.4 + 5, 4) * .5; let q = -60 + 64 * step(-.25, .06, t) + (v.top * Math.pow(Math.max(t, 0), 2.1) * 1.38) * mix(cut, 1, step(.4, .95, t)); const rim = Math.hypot(dx, dz) / v.hole; if (rim < 1.6) { const lip = v.top * Math.pow(1 - v.hole / v.r, 2.1) * 1.38; q = mix(lip - 260 * step(1, .25, rim) + layers(x / 160, z / 160, 3) * 16, q, step(.85, 1.5, rim)); } h = Math.max(h, q); } }
  if (h > 1) h += layers(x / 420, z / 420, 5) * Math.min(h * .12, 22);
  { const d = Math.hypot(x - LAGOON.x, z - LAGOON.z) / LAGOON.r; if (d < 1.15 && h < -3) h = Math.max(h, mix(-60, -4 - 5 * noise(x / 380, z / 380) - 3 * Math.abs(noise(x / 120, z / 120)), step(1.15, .8, d))); }
  { const d = Math.hypot(x - LAKE.x + noise(x / 420, z / 420) * 210, (z - LAKE.z + noise(z / 420, x / 420) * 210) * 1.35); if (d < LAKE.r + 900 && h > -12) h = Math.min(h, mix(-11, Math.max(h, 0), step(LAKE.r * .5, LAKE.r + 160 + Math.min(Math.max(h, 0) * 3, 700), d))); }
  // The river, wider towards the sea
  if (x > -1200 && x < 6900 && z > -5200 && z < 8000) { const [d, k] = toLine(x + noise(x / 500, z / 500) * 90, z + noise(z / 500, x / 500) * 90, RIVER), w = 28 + k * k * 210; h = Math.min(h, mix(mix(6, -9, step(0, .16, k)), Math.max(h, 0), step(w * .55, w + 90 + Math.min(h * 1.5, 560), d))); }
  // Level ground for the city, towns and runways
  { const d = Math.hypot(x - CITY.x, z - CITY.z); if (d < CITY.r * 1.5 && h > 2) h = mix(9, h, step(CITY.r * .8, CITY.r * 1.5, d)); }
  for (const [a, b, r] of TOWNS) { const d = Math.hypot(x - a, z - b); if (d < r * 2 && h > 3) h = mix(Math.min(h, 24) * .3 + 9, h, step(r * .8, r * 2, d)); }
  for (const k in SITES) { const [a, b, r, y] = SITES[k], d = Math.hypot(x - a, z - b); if (d < r * 3.2) h = mix(y, h, step(r, r * 3.2, d)); }
  for (const s of STRIPS) { const dx = x - s.x, dz = z - s.z, c = Math.sin(s.heading), n = -Math.cos(s.heading), a = Math.abs(dx * c + dz * n) - s.length / 2 - 110, b = Math.abs(-dx * n + dz * c) - s.width / 2 - 170, d = Math.hypot(Math.max(a, 0), Math.max(b, 0)); if (d < 700) h = mix(s.y, h, step(0, s.id === 'whisker' || s.id === 'snowpaw' ? 700 : 480, d)); }
  return h;
}
export const ROADS = [
  [[-1300, 3300], [-300, 2300], [1200, 1200], [2100, 300], [3000, -300]], [[-1300, 3300], [-2600, 4200], [-4200, 4900]], [[-1300, 3300], [-200, 4700], [900, 5600]],
  [[-4200, 4900], [-5300, 3000], [-5600, 800], [-4700, -1000], [-2600, -900], [300, -900], [3000, -300]], [[3000, -300], [4200, 900], [4900, 2100], [5200, 3300]], [[900, 5600], [2600, 4900], [4000, 4600], [5200, 3300]],
  [[3000, -300], [3900, -2300], [3400, -4200], [4500, -5300]], [[-4700, -1000], [-5400, -2600], [-4700, -4000]], [[8600, 4300], [9400, 5000], [10900, 6700]], [[-9000, 5700], [-9700, 6700], [-10300, 7050]], [[-10150, -9080], [-9700, -9450], [-9150, -9900]], [[3000, -300], [4100, 150], [5300, 420], [6250, 300]],
];
/** Where nothing may grow, because something great stands there. */
export const onSite = (x, z) => { for (const k in SITES) { const [a, b, r] = SITES[k]; if (Math.hypot(x - a, z - b) < r * (k === 'castle' ? .62 : .85)) return true; } return x > 6245 && x < 6460 && z > -20 && z < 540; };
/** Four numbers for each spot: how near a road is, woods, streets, farms. */
export function landUse(x, z, h) {
  if (h < -2) return [255, 0, 0, 0];
  const w = noise(x / 900, z / 900) * .6 + noise(x / 260, z / 260) * .4; let town = 0;
  for (const [a, b, r] of [[CITY.x, CITY.z, CITY.r], ...TOWNS]) { const d = Math.hypot(x - a, z - b) / r + w * .12; town = Math.max(town, step(1.06, .96, d)); }
  if (h < 2.5) town = 0; let clear = 1; for (const k in SITES) { const [a, b, r] = SITES[k]; if (Math.hypot(x - a, z - b) < r * 1.12) return [255, 0, 0, 0]; }
  for (const s of STRIPS) { const dx = x - s.x, dz = z - s.z, c = Math.sin(s.heading), n = -Math.cos(s.heading); if (Math.abs(dx * c + dz * n) < s.length / 2 + 420 && Math.abs(-dx * n + dz * c) < s.width / 2 + 210) clear = 0; }
  const farm = h > 3 && h < 95 && clear ? step(-.12, .02, noise(x / 2600 + 5, z / 2600) + w * .1) * (1 - town) * (Math.hypot(x - LAGOON.x, z - LAGOON.z) < 2900 || x < -7000 && z < -8000 ? 0 : 1) : 0;
  const wood = h > 5 && h < 640 && clear ? step(-.1, .25, w + noise(x / 2100 - 8, z / 2100) * .8 + (h > 120 ? .25 : 0)) * (1 - town) * (1 - farm * .93) * step(660, 520, h + w * 90) : 0;
  return [255, wood * 255, town * 255, farm * 255];
}
/** Rows from..to of the map, for a worker. */
export function rows(from, to) {
  const h = new Float32Array((to - from) * N), use = new Uint8Array((to - from) * N * 4);
  for (let j = from, i = 0; j < to; j++) for (let k = 0; k < N; k++, i++) { const x = ORIGIN + k * CELL, z = ORIGIN + j * CELL, far = Math.abs(x) > 14800 || Math.abs(z) > 14800; h[i] = far ? -60 : ground(x, z); const u = far ? [255, 0, 0, 0] : landUse(x, z, h[i]); use[i * 4] = u[0]; use[i * 4 + 1] = u[1]; use[i * 4 + 2] = u[2]; use[i * 4 + 3] = u[3]; }
  return { from, h, use };
}
/** A road as many points along a smooth bend. */
export function roadLine(road) {
  const pts = []; for (let i = 0; i < road.length - 1; i++) { const at = j => road[clamp(j, 0, road.length - 1)], [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], m = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 40); for (let k = 0; k < m; k++) { const t = k / m, f = q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t); pts.push([f(0), f(1)]); } } pts.push(road.at(-1)); return pts;
}
/** Draws the roads into the first number of `use` (metres from the middle, times five) and says where they cross water. */
export function pave(field) {
  const { h, use, n, cell, ox, oz } = field, bridges = [], side = field.side = new Uint8Array(n * n).fill(255);
  for (const road of ROADS) {
    const pts = roadLine(road);
    for (let i = 0; i < pts.length - 1; i++) { const [a, b] = pts[i], [c, d] = pts[i + 1], R = 52; for (let z = Math.ceil((Math.min(b, d) - R - oz) / cell); z <= (Math.max(b, d) + R - oz) / cell; z++) for (let x = Math.ceil((Math.min(a, c) - R - ox) / cell); x <= (Math.max(a, c) + R - ox) / cell; x++) { const q = (z * n + x) * 4, px = ox + x * cell, pz = oz + z * cell, dd = toLine(px, pz, [pts[i], pts[i + 1]])[0]; if (dd * 5 < use[q]) { use[q] = dd * 5; side[z * n + x] = 127.5 + Math.sign((c - a) * (pz - b) - (d - b) * (px - a)) * Math.min(dd, 50) * 2.5; } if (dd < 22) use[q + 1] = 0; } }
    const wet = p => h[Math.round((p[1] - oz) / cell) * n + Math.round((p[0] - ox) / cell)] < 2.2; let from = -1;
    for (let i = 0; i < pts.length; i++) { if (wet(pts[i])) { if (from < 0) from = i; } else if (from >= 0) { const a = pts[Math.max(from - 2, 0)], b = pts[Math.min(i + 1, pts.length - 1)]; if (i - from > 1) bridges.push([...a, ...b]); from = -1; } }
  }
  return bridges;
}
/** A field answers height(x, z) exactly as the triangles that are drawn. */
export function fieldOf(o) {
  const { h, n, cell, ox, oz } = o;
  o.raw = (x, z) => { const u = (x - ox) / cell, v = (z - oz) / cell; if (u < 0 || v < 0 || u >= n - 1 || v >= n - 1) return o.outside; const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * n + i, p = h[k], q = h[k + 1], r = h[k + n], s = h[k + n + 1]; return a + b < 1 ? p + (q - p) * a + (r - p) * b : s + (r - s) * (1 - a) + (q - s) * (1 - b); };
  o.height = (x, z) => Math.max(o.raw(x, z), 0); o.useAt = (x, z, c) => { const i = Math.round((x - ox) / cell), j = Math.round((z - oz) / cell); return i < 0 || j < 0 || i >= n || j >= n ? 0 : o.use[(j * n + i) * 4 + c]; };
  return o;
}
