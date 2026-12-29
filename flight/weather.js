// The weather: what it looks like, and what it does to a plane. No page here, so the tests can check it.
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
/** cover: where clouds start (1 none, .3 nearly all sky). dull: how grey the light is. see: metres until fog hides things (0 no fog). bump: rough air. ice: metres above which ice grows. */
export const WEATHER = {
  clear: { name: 'Clear', cover: 1, wind: 1.5, bump: 0, dull: 0, about: 'Blue sky and still air.' },
  fair: { name: 'Fair', cover: .5, wind: 4, bump: .08, dull: 0, about: 'White clouds with rising air under them.' },
  windy: { name: 'Windy', cover: .56, wind: 13, bump: .45, dull: .05, about: 'A strong, gusty wind. Point the nose into it a little.' },
  rain: { name: 'Rain', cover: .36, wind: 7, bump: .22, dull: .75, see: 9000, rain: .7, base: 900, ice: 2200, about: 'Grey and wet. Hard to see far.' },
  storm: { name: 'Storm', cover: .32, wind: 12, bump: .4, dull: .93, see: 7000, rain: 1, base: 800, ice: 1500, cells: 6, about: 'Lightning and very rough air. The map shows the storms: fly around them.' },
  snow: { name: 'Snow', cover: .36, wind: 6, bump: .15, dull: .6, see: 4200, snow: 1, base: 850, ice: 250, about: 'Ice grows on the wings. Turn on the wing heat.' },
  fog: { name: 'Fog', cover: 1, wind: 1, bump: 0, dull: .5, see: 1100, about: 'You see one kilometre. Trust the dials.' },
};
/** Storms that drift with the wind: { x, z, r }. */
export function storms(w, t, half = 12000) { return Array.from({ length: w.cells || 0 }, (_, i) => { const wrap = v => ((v + half) % (half * 2) + half * 2) % (half * 2) - half; return { x: wrap(Math.sin(i * 12.9 + 1) * half + t * 7), z: wrap(Math.sin(i * 78.2 + 2) * half + t * 4), r: 1300 + 700 * Math.abs(Math.sin(i * 3.7)) }; }); }
export const inStorm = (list, p) => list.reduce((s, c) => Math.max(s, 1 - smooth(c.r * .55, c.r * 1.25, Math.hypot(p[0] - c.x, p[2] - c.z))), 0);
const hash = (i, j) => { const q = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return q - Math.floor(q); };
export const CELL = 1500;
/** The column of rising air in one square of the map: warm ground lets a bubble go, and a cloud marks it. */
export const thermal = (i, j) => ({ x: (i + .25 + hash(i, j) * .5) * CELL, z: (j + .25 + hash(j + 40, i) * .5) * CELL, up: 2 + hash(i + 9, j - 7) * 3.2, r: 210 + hash(i - 3, j) * 130 });
/** Air going up (or a little down) at p. o: { height(x, z), water(x, z), wind: [x, z], day: 0 to 1, top } */
export function lift(p, o) {
  const agl = p[1] - o.height(p[0], p[2]); let up = 0; if (o.day > 0) { const i = Math.floor(p[0] / CELL), j = Math.floor(p[2] / CELL); let s = -.35; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const t = thermal(i + a, j + b); if (o.water?.(t.x, t.z)) continue; const d = Math.hypot(p[0] - t.x, p[2] - t.z); if (d < t.r * 1.8) s = Math.max(s, t.up * (Math.exp(-((d / t.r) ** 2)) - .08)); } up += s * o.day * smooth(20, 130, agl) * (1 - smooth(o.top - 150, o.top + 120, p[1])); }
  const [wx, wz] = o.wind, V = Math.hypot(wx, wz); if (V > 2 && agl < 500) { const e = 90, gx = (o.height(p[0] + e, p[2]) - o.height(p[0] - e, p[2])) / (2 * e), gz = (o.height(p[0], p[2] + e) - o.height(p[0], p[2] - e)) / (2 * e); up += clamp((wx * gx + wz * gz) * .9, -4, 6) * (1 - smooth(120, 500, agl)); }
  return up;
}
/** Wind at p: it is slower near the ground, and it gusts. */
export function windAt(w, p, t, agl) { const low = clamp(.4 + agl / 90, .4, 1), gust = 1 + w.bump * .9 * (Math.sin(t * .7 + p[0] * .004) * .5 + Math.sin(t * 1.9 + p[2] * .01) * .3 + Math.sin(t * .23) * .4), V = w.wind * low * gust; return [V * .8, 0, V * .6]; }
/** The light of a day, made grey. */
export function dull(L, k, flash = 0) {
  if (!k && !flash) return L; const mix = (a, b, q) => a.map((v, i) => v + (b[i] - v) * q), lum = c => c[0] * .3 + c[1] * .55 + c[2] * .15, h = lum(L.horizon), t = lum(L.top), g = (h * .75 + t * .25) * (1 - k * .38), f = flash * 1.6;
  return { ...L, top: mix(L.top, [g * .72, g * .78, g * .88], k).map(v => v + f * .25), horizon: mix(L.horizon, [g * .94, g * .98, g * 1.05], k).map(v => v + f * .3), glow: L.glow.map(v => v * (1 - k)), light: L.light.map(v => v * (1 - k * .9)), round: mix(L.round, Array(3).fill(lum(L.round) * (1 + k * .5)), k * .7).map((v, i) => v + f * [.8, .9, 1.1][i]), exposure: L.exposure * (1 + k * .16) };
}
