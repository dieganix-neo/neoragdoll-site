// The map as a picture: painted in tiles from the same numbers as the land, so it stays sharp however near you go.
// A tile is 256 pixels square; level L has 64 / 2^L metres to a pixel. Tiles are painted a little each frame.
import { ROADS, CITY, roadLine, noise } from '/flight/land.js?v=20270102020456';
const T = 256, TOP = 64, FINEST = 5, clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k;
const fract = v => v - Math.floor(v), hash = (x, y) => fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);
const FIELDS = [[201, 188, 110], [164, 182, 98], [184, 156, 104], [146, 172, 90], [178, 160, 196], [212, 200, 134]];
let lines = null;
export class Chart {
  constructor(scene) { this.scene = scene; this.f = scene.field; this.tiles = new Map(); this.queue = []; this.now = null; this.size = this.f.n * this.f.cell; this.painted = 0; }
  key(l, i, j) { return l * 1e6 + i * 1e3 + j; }
  get(l, i, j) { const k = this.key(l, i, j), t = this.tiles.get(k); if (t) { t.used = ++this.painted; if (t.done) return t.c; } else { const c = document.createElement('canvas'); c.width = c.height = T; this.tiles.set(k, { c, l, i, j, done: false, used: ++this.painted, asked: 0 }); } this.tiles.get(k).asked = performance.now(); return null; }
  /** Paints for some milliseconds. all: until everything asked for is there. True when nothing is left. */
  work(ms, all) {
    const end = performance.now() + ms; for (;;) { if (!this.now) { let best = null; const t0 = performance.now(); for (const t of this.tiles.values()) if (!t.done && (all || t.l < 2 || t0 - t.asked < 700) && (!best || t.l < best.l || t.l === best.l && t.asked > best.asked)) best = t; if (!best) return true; this.now = { t: best, run: this.paint(best) }; } if (this.now.run.next().done) { this.now.t.done = true; this.now = null; if (this.tiles.size > 260) this.thin(); } if (performance.now() > end && !all) return false; }
  }
  thin() { const old = [...this.tiles.entries()].filter(([, t]) => t.done && t.l > 1).sort((a, b) => a[1].used - b[1].used).slice(0, 90); for (const [k] of old) this.tiles.delete(k); }
  /** The rough map of everything, painted once. */
  ready() { for (let l = 0; l < 2; l++) { const n = this.size / (T * TOP / 2 ** l); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) this.get(l, i, j); } }
  * paint({ c, l, i, j }) {
    const m = TOP / 2 ** l, f = this.f, X = f.ox + i * T * m, Z = f.oz + j * T * m, W = T + 2, H = new Float32Array(W * W), x = c.getContext('2d', { willReadFrequently: true }), im = x.createImageData(T, T), P = im.data, { h, use, n, cell } = f;
    const at = (px, pz) => { const u = clamp((px - f.ox) / cell, 0, n - 1.001), v = clamp((pz - f.oz) / cell, 0, n - 1.001), a = u | 0, b = v | 0, s = u - a, t = v - b, k = b * n + a; return (h[k] * (1 - s) + h[k + 1] * s) * (1 - t) + (h[k + n] * (1 - s) + h[k + n + 1] * s) * t; };
    for (let b = 0; b < W; b++) { for (let a = 0; a < W; a++) H[b * W + a] = at(X + (a - .5) * m, Z + (b - .5) * m); if (b % 40 === 39) yield; }
    const step = [200, 100, 100, 50, 20, 10][l], tall = 1.5 / Math.max(m, 5);
    for (let b = 0, o = 0; b < T; b++) {
      const pz = Z + (b + .5) * m; for (let a = 0; a < T; a++, o += 4) {
        const px = X + (a + .5) * m, k = (b + 1) * W + a + 1, e = H[k], gx = (H[k + 1] - H[k - 1]) / 2, gz = (H[k + W] - H[k - W]) / 2; let r, g, q;
        if (e < 0) { const t = clamp(-e / 58), d = Math.pow(t, .55); r = mix(116, 24, d); g = mix(200, 78, d); q = mix(202, 128, d); if (e > -4 && l > 0) { const w = 1 + e / 4; r += 40 * w; g += 24 * w; q += 16 * w; } if (l > 1 && Math.floor(e / 20) !== Math.floor(H[k + 1] / 20)) { r *= .92; g *= .95; q *= .97; } }
        else {
          const u = clamp((px - f.ox) / cell, 0, n - 1.001), v = clamp((pz - f.oz) / cell, 0, n - 1.001), ia = u | 0, ib = v | 0, s = u - ia, t = v - ib, K = (ib * n + ia) * 4, get = c => (use[K + c] * (1 - s) + use[K + 4 + c] * s) * (1 - t) + (use[K + n * 4 + c] * (1 - s) + use[K + n * 4 + 4 + c] * s) * t, wood = get(1), town = get(2), farm = get(3), steep = Math.hypot(gx, gz) / m, grain = l > 1 ? (hash(px / m | 0, pz / m | 0) - .5) * 8 : 0;
          const up = clamp(e / 520); r = mix(134, 158, up); g = mix(170, 150, up); q = mix(94, 108, up);
          if (farm > 120) { const c = .82, d = .57, A = px * c - pz * d, B = px * d + pz * c, row = Math.floor(B / 210), wide = 130 + hash(row, 3) * 170, col = Math.floor(A / wide + hash(row, 9)), F = FIELDS[hash(row, col) * FIELDS.length | 0]; r = F[0]; g = F[1]; q = F[2]; if (l > 1) { const x1 = fract(A / wide + hash(row, 9)) * wide, x2 = fract(B / 210) * 210; if (Math.min(x1, x2) < Math.max(5, m * .7)) { r = 108; g = 132; q = 72; } } }
          if (wood > 90) { const w = l > 1 ? .9 + noise(px / 60, pz / 60) * .16 : 1; r = 66 * w; g = 112 * w; q = 66 * w; }
          if (steep > .62 || e > 640) { const w = clamp((steep - .55) * 4 + clamp((e - 600) / 90)); r = mix(r, 146, w); g = mix(g, 136, w); q = mix(q, 124, w); }
          const snow = 700 - 330 * clamp((4500 - Math.hypot(px + 10700, pz + 11100)) / 2000); if (e > snow) { const w = clamp((e - snow - 20 + noise(px / 300, pz / 300) * 70) / 50) * clamp(1.5 - steep * .9); r = mix(r, 244, w); g = mix(g, 247, w); q = mix(q, 252, w); }
          if (e < 3.2) { r = 232; g = 216; q = 168; }
          if (town > 120 && e >= 3) { r = 190; g = 183; q = 176; if (l > 1) { const bx = Math.floor(px / 120), bz = Math.floor(pz / 120), sx = Math.abs(fract(px / 120) - .5) * 120, sz = Math.abs(fract(pz / 120) - .5) * 120, road = Math.max(sx, sz) > 60 - Math.max(6, m * .6); if (road) { r = 238; g = 234; q = 224; } else { const v = hash(bx, bz); if (v > .9) { r = 132; g = 172; q = 104; } else { const w = l > 3 ? (hash(Math.floor(px / 24), Math.floor(pz / 24)) > .32 ? 0 : 26) : v * 16; const big = Math.hypot(px - CITY.x, pz - CITY.z) < CITY.r * .55; r = (big ? 158 : 196) + w; g = (big ? 160 : 170) + w; q = (big ? 172 : 156) + w; } } } }
          const light = clamp(1 + (gx + gz) * tall * .55, .5, 1.34); r = r * light + grain; g = g * light + grain; q = q * light + grain;
          if (e > 8) { const p = Math.floor(e / step), p2 = Math.floor(H[k + 1] / step), p3 = Math.floor(H[k + W] / step); if (p !== p2 || p !== p3) { const strong = Math.max(p, p2, p3) % 5 === 0 ? .30 : .15; r *= 1 - strong; g *= 1 - strong; q *= 1 - strong * .9; } }
        }
        if (l > 0 && (e < 0) !== (H[k + 1] < 0) || l > 0 && (e < 0) !== (H[k + W] < 0)) { r *= .6; g *= .64; q *= .68; }
        P[o] = r; P[o + 1] = g; P[o + 2] = q; P[o + 3] = 255;
      } if (b % 12 === 11) yield;
    }
    x.putImageData(im, 0, 0); lines ||= ROADS.map(roadLine); const at2 = (a, b) => [(a - X) / m, (b - Z) / m];
    x.lineJoin = x.lineCap = 'round'; for (const [w, col] of [[Math.max(20 / m, 2.6), '#5b5348'], [Math.max(13 / m, 1.3), '#ffe9b0']]) { x.lineWidth = w; x.strokeStyle = col; for (const r of lines) { x.beginPath(); r.forEach((p, i) => { const [a, b] = at2(...p); i ? x.lineTo(a, b) : x.moveTo(a, b); }); x.stroke(); } }
    for (const s of this.scene.strips) { const [a, b] = at2(s.x, s.z), L = s.length / m, w = Math.max(s.width / m, 4); if (a < -L || b < -L || a > T + L || b > T + L) continue; x.save(); x.translate(a, b); x.rotate(s.heading);
      if (s.water) { x.strokeStyle = '#ffffffb0'; x.lineWidth = 1.2; x.setLineDash([6, 5]); x.strokeRect(-w / 2, -L / 2, w, L); x.setLineDash([]); }
      else if (s.deck) { x.fillStyle = '#4a525e'; x.beginPath(); x.moveTo(0, -L / 2 - w * .4); x.lineTo(w / 2, -L / 2 + w); x.lineTo(w / 2, L / 2); x.lineTo(-w / 2, L / 2); x.lineTo(-w / 2, -L / 2 + w); x.closePath(); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 1; x.stroke(); }
      else { if (l > 1) { x.fillStyle = '#7fae5c'; x.fillRect(-w / 2 - 60 / m, -L / 2 - 90 / m, w + 120 / m, L + 180 / m); x.fillStyle = '#b9b4a8'; x.fillRect(w / 2 + 32 / m, -170 / m, 80 / m, 340 / m); for (const y of [-140, 140]) x.fillRect(0, (y - 8) / m, w / 2 + 36 / m, 16 / m); } x.fillStyle = '#23262e'; x.fillRect(-w / 2, -L / 2, w, L); x.fillStyle = '#fff'; if (l > 2) { for (let y = -L / 2 + 80 / m; y < L / 2 - 80 / m; y += 50 / m) x.fillRect(-.6, y, 1.2, 30 / m); for (const e of [-1, 1]) for (let q = -2; q <= 2; q++) x.fillRect(q * w / 6 - w / 24, e * (L / 2 - 20 / m) - 13 / m, w / 12, 26 / m); } else x.fillRect(-.5, -L / 2 + 1, 1, L - 2); } x.restore(); }
  }
  /** Puts the map on a canvas. mid: the place in the middle; m: metres to one unit of the canvas; dpr: real pixels to a unit. */
  draw(c, x, y, w, h, mid, m, dpr = 1) {
    const f = this.f, want = clamp(Math.ceil(Math.log2(TOP / (m / dpr * 1.25))), 0, FINEST), x0 = mid[0] - w / 2 * m, z0 = mid[1] - h / 2 * m, x1 = x0 + w * m, z1 = z0 + h * m; c.fillStyle = '#184e80'; c.fillRect(x, y, w, h); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    const cover = (l, s, i, j) => { const e = s / m, px = x + (f.ox + i * s - x0) / m, py = y + (f.oz + j * s - z0) / m; return [px, py, e + .6, e + .6]; }; for (const l of new Set([0, Math.min(1, want), want])) { const s = T * TOP / 2 ** l, n = this.size / s, i0 = Math.max(0, Math.floor((x0 - f.ox) / s)), i1 = Math.min(n - 1, Math.floor((x1 - f.ox) / s)), j0 = Math.max(0, Math.floor((z0 - f.oz) / s)), j1 = Math.min(n - 1, Math.floor((z1 - f.oz) / s));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { let t = this.get(l, i, j); if (t) { c.drawImage(t, ...cover(l, s, i, j)); continue; } if (l === want) for (let u = l - 1; u > 1; u--) { const d = 2 ** (l - u), q = this.tiles.get(this.key(u, i / d | 0, j / d | 0)); if (q?.done) { const p = T / d; c.drawImage(q.c, (i % d) * p, (j % d) * p, p, p, ...cover(l, s, i, j)); break; } } } }
  }
}
