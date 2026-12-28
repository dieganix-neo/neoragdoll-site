// Street furniture and trees, each a handful of boxes measured in 1/32 metre blocks. +z faces the road.
// A box: x, y, z of one corner, then of the other, colour, and what it does (1 glows at night, 2 leaves, 3 glass).
const IRON = '#2b2e34', STEEL = '#9aa1a8', WHITE = '#eceae4', RED = '#c8202c', GLASS = '#a9c4cc';
const box = (x, y, z, X, Y, Z, colour, kind = 0) => [x, y, z, X, Y, Z, colour, kind];
const seeded = s => () => { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0; return ((s ^ (s >>> 13)) >>> 0) / 4294967296; };

function tree(seed, fine) {
  const r = seeded(seed), out = [box(-5, -8, -5, 5, 92, 5, '#5c4836')], cell = fine ? 24 : 64, R = 92, cy = 170;
  if (fine) out.push(box(-28, 84, -3, 3, 90, 3, '#5c4836'), box(-3, 96, -3, 3, 102, 34, '#5c4836'), box(-3, 90, -30, 3, 96, 3, '#5c4836'));
  const lumps = [[0, cy, 0, R], [40, cy - 34, 18, 58], [-44, cy - 22, -12, 60], [8, cy - 28, -46, 56], [-10, cy + 40, 26, 62]];
  const inside = (x, y, z) => lumps.some(([a, b, c, q]) => Math.hypot(x - a, (y - b) * 1.05, z - c) < q * .82);
  const greens = ['#5b7f3a', '#4d7033', '#6a8f42', '#557a38'], n = Math.ceil(170 / cell);
  for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) for (let k = -n; k < n; k++) {
    const x = i * cell, y = cy + j * cell, z = k * cell, h = cell / 2;
    if (!inside(x + h, y + h, z + h)) continue;
    const hid = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].every(([a, b, c]) => inside(x + h + a * cell, y + h + b * cell, z + h + c * cell));
    if (hid || (fine && r() < .07)) continue;
    const s = fine ? Math.round(r() * 7) - 2 : 0;
    out.push(box(x - s, y - s, z - s, x + cell + s, y + cell + s, z + cell + s, greens[r() * 4 | 0], 2));
  }
  return out;
}
const bush = () => { const r = seeded(5), out = []; for (let i = 0; i < 16; i++) { const a = r() * 6.3, d = r() * 24, s = 9 + r() * 9 | 0, x = Math.cos(a) * d | 0, z = Math.sin(a) * d | 0, y = r() * 22 | 0; out.push(box(x - s, Math.max(y - s, -3), z - s, x + s, y + s, z + s, ['#5b7f3a', '#4d7033', '#6a8f42'][i % 3], 2)); } return out; };
const wheel = (x, z, c) => [box(x - 1, 2, z - 10, x, 4, z + 10, c), box(x - 1, 20, z - 10, x, 22, z + 10, c), box(x - 1, 4, z - 11, x, 20, z - 9, c), box(x - 1, 4, z + 9, x, 20, z + 11, c)];

const lamp = (h, arm) => [box(-4, 0, -4, 4, 34, 4, IRON), box(-2, 34, -2, 2, h, 2, IRON), box(-1, h - 2, 0, 1, h, arm, IRON), box(-4, h - 3, arm - 6, 4, h + 1, arm + 14, '#4a4e56'), box(-3, h - 4, arm - 4, 3, h - 3, arm + 12, '#fff0c8', 1)];
export const MODELS = [
  lamp(256, 30),                                                                                                     // 0 tall lamp
  [box(-2, 0, -2, 2, 96, 2, IRON), box(-7, 68, 2, 7, 104, 8, '#17191d'), box(-9, 66, 1, 9, 106, 2, '#17191d'), box(-3, 94, 8, 3, 100, 9, '#ff4a3a', 1), box(-3, 83, 8, 3, 89, 9, '#5a4214'), box(-3, 72, 8, 3, 78, 9, '#174a2c'),
    box(-6, 66, 8, 6, 67, 12, '#17191d'), box(-4, 101, 8, 4, 102, 12, '#17191d'), box(-3, 32, 2, 3, 42, 5, '#d8b430')],                 // 1 traffic light
  [box(-2, 0, -2, 2, 100, 2, STEEL), box(-2, 70, 2, 14, 100, 3, WHITE), box(2, 86, 1, 12, 96, 4, RED), box(4, 88, 0, 10, 94, 5, WHITE), box(0, 90, 0, 14, 92, 5, RED), box(-1, 72, 1, 13, 82, 4, '#d8dbe0'), box(-8, 38, -3, 8, 62, -1, '#e8e6dc'), box(-9, 37, -4, 9, 63, -3, IRON)], // 2 bus stop
  [box(-60, 0, -20, -57, 78, -17, IRON), box(57, 0, -20, 60, 78, -17, IRON), box(-60, 0, 14, -57, 78, 17, IRON), box(57, 0, 14, 60, 78, 17, IRON), box(-1, 0, -20, 1, 78, -18, IRON), box(-64, 78, -23, 64, 82, 26, '#3a3e46'), box(-62, 82, -21, 62, 84, 24, '#c9ced4'),
    box(-57, 8, -19, 57, 74, -18, GLASS, 3), box(-59, 8, -17, -58, 74, 8, GLASS, 3), box(58, 6, -17, 60, 76, 14, '#e2ddd0', 1), box(61, 6, -17, 62, 76, 14, IRON), box(-40, 15, -14, 40, 18, -6, RED), box(-36, 0, -11, -34, 15, -9, IRON), box(34, 0, -11, 36, 15, -9, IRON), box(-60, 74, 24, 60, 82, 27, RED), box(-30, 76, 27, 30, 80, 28, WHITE)], // 3 bus shelter
  [],
  [box(-9, -30, -20, 9, 34, 20, '#94694f'), box(-10, 28, -21, 10, 31, 21, '#b08a6c'), box(-4, 34, -16, 4, 46, -8, '#b5643f'), box(-4, 34, -4, 4, 46, 4, '#b5643f'), box(-4, 34, 8, 4, 46, 16, '#b5643f')],                // 5 chimney
  [box(-28, 3, -18, 28, 38, 18, '#b7bdc3'), box(-28, 0, -14, -24, 3, 14, IRON), box(24, 0, -14, 28, 3, 14, IRON), box(-20, 38, -12, -2, 40, 12, '#5a6068'), box(2, 38, -12, 20, 40, 12, '#5a6068'), box(-29, 8, -14, -28, 32, 14, '#7e868e')],                // 6 plant on a roof
  [box(-3, 0, -3, 3, 32, 3, IRON), box(-4, 28, -4, 4, 31, 4, IRON), box(-3, 23, -3.2, 3, 26, 3.2, WHITE), box(-2, 32, -2, 2, 34, 2, IRON)],                                                                           // 7 bollard
  [...[0, 1, 2, 3].map(i => box(-28, 14, -7 + i * 4, 28, 15, -4 + i * 4, '#8a643f')), ...[0, 1, 2].map(i => box(-28, 18 + i * 4, -9, 28, 21 + i * 4, -8, '#8a643f')), box(-25, 0, -8, -22, 28, -6, IRON), box(22, 0, -8, 25, 28, -6, IRON), box(-25, 0, 6, -22, 14, 8, IRON), box(22, 0, 6, 25, 14, 8, IRON), box(-26, 22, -8, -24, 23, 8, IRON), box(24, 22, -8, 26, 23, 8, IRON)],   // 8 bench
  [box(-8, 0, -8, 8, 30, 8, '#26292f'), box(-9, 36, -9, 9, 39, 9, '#26292f'), box(-8, 30, -8, -6, 36, 8, '#26292f'), box(6, 30, -8, 8, 36, 8, '#26292f'), box(-6, 16, 8, 6, 22, 8.5, '#d9b23a')],                                 // 9 bin
  [box(-7, 0, -7, 7, 5, 7, '#17181b'), box(-6, 5, -6, 6, 46, 6, RED), box(-8, 43, -8, 8, 46, 8, RED), box(-7, 46, -7, 7, 50, 7, RED), box(-4, 50, -4, 4, 52, 4, RED), box(-4, 38, 6, 4, 40, 6.6, '#17181b'), box(-3, 25, 6, 3, 34, 6.6, WHITE), box(6, 5, -4, 7, 43, 4, RED), box(-7, 5, -4, -6, 43, 4, RED), box(-4, 5, 6, 4, 24, 7, RED)], // 10 post box
  [box(-1, 0, -12, 1, 26, -10, STEEL), box(-1, 0, 10, 1, 26, 12, STEEL), box(-1, 24, -10, 1, 26, 10, STEEL)],                                                                                                               // 11 bike stand
  [box(-15, 0, -2, 15, 70, 2, '#23262d'), box(-15, 60, -2.4, 15, 70, 2.4, '#e9c62c'), box(-12, 28, -2.4, 12, 57, 2.4, '#e6e8e4', 0), box(-12, 12, -2.4, 12, 25, 2.4, '#7f8b96')],                                      // 12 map sign
  [box(-18, 0, -1, -16, 48, 1, '#6b553f'), box(16, 0, -1, 18, 48, 1, '#6b553f'), box(-16, 22, -1, 16, 46, 1, '#e4dfcf'), box(-13, 36, 1, 13, 44, 1.5, '#6f9a58'), box(-13, 25, 1, 13, 34, 1.5, '#8a8f95')],            // 13 board
  [box(-20, 0, -16, 20, 42, 16, '#3f6f52'), box(-21, 42, -17, 21, 46, 17, '#2c3036'), box(-8, 30, 16, 8, 38, 17, '#17181b')],                                                                                            // 14 recycling
  [box(-6, 0, -4, 6, 48, 4, '#e8eaec'), box(-4, 34, 4, 4, 44, 4.6, '#2f7fd0', 1), box(-2, 22, 4, 2, 27, 6, '#17181b')],                                                                                                      // 15 charger
  [box(-24, 0, -1, -22, 34, 1, STEEL), box(22, 0, -1, 24, 34, 1, STEEL), box(-24, 32, -1, 24, 34, 1, STEEL), box(-24, 16, -1, 24, 18, 1, STEEL)],                                                                         // 16 cycle barrier
  [...Array.from({ length: 8 }, (_, i) => box(-2, i * 11, -2, 2, i * 11 + 11, 2, i % 2 ? WHITE : '#17181b')), box(-5, 88, -5, 5, 98, 5, '#f6a81e', 1), box(-4, 98, -4, 4, 99, 4, '#f6a81e', 1)],                         // 17 zebra beacon
  [box(-20, 0, -20, 20, 16, 20, '#b3ada0'), box(-7, 16, -7, 9, 60, 7, '#77705f'), box(-14, 40, -4, 4, 82, 8, '#8b8370'), box(-3, 74, -6, 13, 100, 5, '#6b6455')],                                                              // 18 artwork
  [box(-4, 0, -4, 4, 256, 4, '#6b553f'), box(-24, 236, -2, 24, 240, 2, '#6b553f')],                                                                                                                                       // 19 telegraph pole
  [box(-3, 0, 14, 3, 26, 20, '#3a3e46'), ...wheel(0, -12, '#1b1d21'), ...wheel(0, 6, '#1b1d21'), box(-1, 14, -12, 1, 17, 6, RED), box(-1, 16, -8, 1, 32, -6, RED), box(-1, 16, 3, 1, 36, 5, RED), box(-3, 32, -12, 3, 34, -5, '#1b1d21'), box(-10, 35, 3, 10, 37, 5, '#1b1d21')], // 20 hire bike
  lamp(184, 18),                                                                                                     // 21 side street lamp
  [box(-4, 0, -4, 4, 232, 4, '#7d858d'), box(-2, 206, 0, 2, 210, 88, '#7d858d'), box(-1, 172, 80, 1, 206, 82, '#7d858d'), box(-1, 186, 0, 1, 188, 80, '#7d858d')],                                                            // 22 overhead line mast
  [box(-18, 0, -2, -15, 46, 2, IRON), box(15, 0, -2, 18, 46, 2, IRON), box(-15, 38, -1, 15, 40, 1, IRON), box(-15, 5, -1, 15, 7, 1, IRON), ...Array.from({ length: 7 }, (_, i) => box(-13 + i * 4, 5, -.5, -12 + i * 4, 44, .5, IRON))], // 23 gate
  tree(11, true), bush(),                                                                                               // 24 tree, 25 bush
  tree(11, false),                                                                                                      // 26 tree from far away
];
// How far away each is still worth drawing, in metres
export const REACH = MODELS.map((_, i) => ({ 0: 700, 1: 420, 2: 320, 3: 420, 5: 900, 6: 900, 21: 520, 22: 900, 24: 150, 25: 500 })[i] || 240);

/** Every model as one buffer of corners: position (3 floats), normal (3 bytes), kind, colour (3 bytes). */
export function build() {
  const parts = [], data = [];
  const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  let n = 0;
  const F = [];
  for (const boxes of MODELS) {
    const first = n;
    for (const [x, y, z, X, Y, Z, colour, kind] of boxes) {
      const lo = [x, y, z], hi = [X, Y, Z], rgb = hex(colour);
      for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
        const u = (a + 1) % 3, v = (a + 2) % 3, c = [0, 0, 0], nn = [0, 0, 0]; nn[a] = s; c[a] = s > 0 ? hi[a] : lo[a];
        const p = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]; if (s < 0) p.reverse();
        for (const [i, j] of p) { c[u] = i ? hi[u] : lo[u]; c[v] = j ? hi[v] : lo[v]; F.push([...c, ...nn, kind, ...rgb]); n++; }
      }
    }
    parts.push([first, n - first]);
  }
  const buf = new ArrayBuffer(n * 20), f = new Float32Array(buf), b = new Uint8Array(buf), s = new Int8Array(buf);
  F.forEach((q, i) => { for (let k = 0; k < 3; k++) { f[i * 5 + k] = q[k] / 32; s[i * 20 + 12 + k] = q[3 + k] * 127; b[i * 20 + 16 + k] = q[7 + k]; } b[i * 20 + 15] = q[6]; });
  return { buf, parts };
}
