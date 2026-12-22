'use strict';
// Profile icons: a block of 3 faces with 8 x 8 pixels each, or the person's own picture.
// A block is saved as 192 colours (top, left, right), six hex digits each.
const NEO_ICONS = (() => {
  const N = 8, W = 500, H = 560;
  const COLORS = {
    blue: ['#8fb6ff', '#4e7fe0'], purple: ['#c9a8ff', '#8a5fe0'], green: ['#8fe3a0', '#4aa863'], red: ['#ff9d94', '#d9534c'],
    gold: ['#ffe08a', '#dba53a'], cyan: ['#93ecee', '#3fb2ba'], pink: ['#ffb3dc', '#e06aae'], grey: ['#d5dae3', '#8a93a3'],
  };
  // Each face maps a pixel (u, v) to the canvas: x = a*u + c*v + e, y = b*u + d*v + f.
  const a = 240 / N, b = 120 / N, t = 280 / N;
  const FACES = [[a, b, -a, b, 250, 20], [a, b, 0, t, 10, 140], [a, -b, 0, t, 250, 260]];
  const SHADE = [1, .92, .66];

  const rgb = hex => [0, 2, 4].map(i => parseInt(hex.replace('#', '').slice(i, i + 2), 16));
  const hex = c => c.map(x => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('');
  const light = (c, by) => hex(rgb(c).map(x => (by > 0 ? x + (255 - x) * by : x * (1 + by))));
  function random(seed) {
    let r = 2166136261; for (const c of String(seed)) r = Math.imul(r ^ c.charCodeAt(0), 16777619);
    return () => { r = Math.imul(r ^ (r >>> 15), 2246822507) + 0x9e3779b9 | 0; return ((r ^ (r >>> 13)) >>> 0) / 4294967296; };
  }

  // Block styles. Each gets a pixel and says which colour it has, and how much lighter or darker it is.
  const STYLES = {
    Grass: r => { const crust = Array.from({ length: N * 3 }, () => 2 + Math.floor(r() * 2.4)); return (f, u, v) => (f === 0 ? [0, 0] : v < crust[f * N + u] ? [0, -.14] : [1, 0]); },
    Stone: () => () => [1, 0],
    Ore: r => { const spots = Array.from({ length: 3 }, () => { const s = new Set(); for (let i = 0; i < 4; i++) { const u = Math.floor(r() * 7), v = Math.floor(r() * 7); s.add(v * N + u); s.add(v * N + u + 1); if (r() < .6) s.add((v + 1) * N + u); } return s; }); return (f, u, v) => (spots[f].has(v * N + u) ? [0, .12] : [1, 0]); },
    Bricks: () => (f, u, v) => (v % 4 === 3 || (u + (v % 8 > 3 ? 4 : 0)) % 8 === 7 ? [0, 0] : [1, 0]),
    Planks: () => (f, u, v) => (v % 4 === 3 ? [1, -.35] : u === (v % 8 > 3 ? 2 : 6) ? [1, -.2] : [Math.floor(v / 4) % 2, 0]),
    Band: () => (f, u, v) => (f === 0 ? [(u === 0 || v === 0 || u === 7 || v === 7) ? 1 : 0, 0] : v > 2 && v < 6 ? [0, 0] : [1, u % 2 ? -.12 : 0]),
    Checks: () => (f, u, v) => [(Math.floor(u / 2) + Math.floor(v / 2)) % 2, 0],
    Crate: () => (f, u, v) => (u === 0 || v === 0 || u === 7 || v === 7 || u === v || u === 7 - v ? [0, 0] : [1, -.08]),
  };
  function make(style, one, two, seed) {
    const r = random(seed), pick = STYLES[style](r); let out = '';
    for (let f = 0; f < 3; f++) for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) {
      const [which, by] = pick(f, u, v), noise = (Math.floor(r() * 5) - 2) * .05;
      out += light(which ? two : one, Math.max(-1, Math.min(1, by + noise)));
    }
    return out;
  }
  const standard = (color, seed) => make('Grass', ...(COLORS[color] || COLORS.blue), seed);

  function draw(canvas, cells) {
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext('2d');
    for (let f = 0; f < 3; f++) {
      g.setTransform(...FACES[f]);
      for (let i = 0; i < N * N; i++) { g.fillStyle = `#${light(cells.slice((f * 64 + i) * 6, (f * 64 + i) * 6 + 6), SHADE[f] - 1)}`; g.fillRect(i % N, Math.floor(i / N), 1.03, 1.03); }
    }
  }
  /** Which pixel is at this place on the canvas: 0 to 191, or -1. */
  function hit(x, y) {
    for (let f = 0; f < 3; f++) {
      const [p, q, r, s, e, k] = FACES[f], det = p * s - q * r, dx = x - e, dy = y - k;
      const u = Math.floor((s * dx - r * dy) / det), v = Math.floor((p * dy - q * dx) / det);
      if (u >= 0 && v >= 0 && u < N && v < N) return f * 64 + v * N + u;
    }
    return -1;
  }
  const cache = new Map();
  function url(cells) {
    if (!cache.has(cells)) { if (cache.size > 300) cache.clear(); const c = document.createElement('canvas'); draw(c, cells); cache.set(cells, c.toDataURL()); }
    return cache.get(cells);
  }
  /** Shrinks a picture file to a small square. */
  async function picture(file) {
    let img; try { img = await createImageBitmap(file); } catch { throw new Error('That file isn’t a picture NEO can open'); }
    const c = document.createElement('canvas'), side = Math.min(img.width, img.height), small = side < 128;
    c.width = c.height = 256;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = !small; g.imageSmoothingQuality = 'high';
    g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 256, 256);
    return c.toDataURL('image/webp', .92);
  }
  return { COLORS, STYLES, make, standard, draw, hit, url, picture };
})();
