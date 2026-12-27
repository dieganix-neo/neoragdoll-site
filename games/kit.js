// What the games draw with: the pixel font, pixel pictures and cut glass gems, all on whole screen pixels.
// A game draws in its own small pixels; c.k is how many screen pixels one of those is.
export const INK = '#f4f6ff', DIM = '#aab3cf', DARK = '#0a0d18';
export const RED = '#ff3346', GREEN = '#4fd46b', BLUE = '#4f86ff', CYAN = '#5fd8ff', GOLD = '#ffd84d', ORANGE = '#ff9a3d', PURPLE = '#b48cff', PINK = '#ff7ab8';
const PALETTE = { w: '#f4f6ff', s: '#8b93ad', k: '#141a2c', r: RED, o: ORANGE, y: GOLD, g: GREEN, d: '#23894a', c: CYAN, b: BLUE, p: PURPLE, n: '#9a6238', e: '#a81c38' };

export const box = (c, x, y, w, h, colour) => { c.fillStyle = colour; const s = v => Math.round(v * c.k) / c.k; const a = s(x), b = s(y); c.fillRect(a, b, s(x + w) - a, s(y + h) - b); };
export const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };

const FONT = '"NEO Pixel 8",monospace';
// size: small pixels tall, a multiple of 8. Or `fit`: as large as fits in that many small pixels.
export function text(c, s, x, y, colour = INK, { size = 8, align = 'center', fit } = {}) {
  s = String(s);
  c.font = `8px ${FONT}`;
  const wide = c.measureText(s).width;
  if (fit) size = 8 * Math.max(1, Math.floor(Math.min(fit / wide, fit / 9) * c.k)) / c.k;
  const w = wide * size / 8, snap = v => Math.round(v * c.k) / c.k;
  c.font = `${size}px ${FONT}`;
  c.fillStyle = colour;
  // the capitals are 7 of the 8 pixels tall, standing on the line
  c.fillText(s, snap(align === 'center' ? x - (w - size / 8) / 2 : align === 'right' ? x - w : x), snap(y + size * 7 / 16));
}

// Pictures that don't change are drawn once for each size of screen pixel, then stamped.
const kept = new Map();
export function stamp(c, name, w, h, x, y, paint, scale = 1) {
  const key = `${name}|${w}|${h}|${c.k}`;
  let s = kept.get(key);
  if (!s) {
    if (kept.size > 400) kept.clear();
    s = document.createElement('canvas'); s.width = Math.ceil(w * c.k); s.height = Math.ceil(h * c.k);
    const p = s.getContext('2d'); p.k = c.k; p.scale(c.k, c.k); paint(p); kept.set(key, s);
  }
  const at = v => Math.round(v * c.k) / c.k, W = s.width / c.k, H = s.height / c.k;
  if (scale === 1) c.drawImage(s, at(x), at(y), W, H);
  else c.drawImage(s, x + W * (1 - scale) / 2, y + H * (1 - scale) / 2, W * scale, H * scale);
}
export const forget = () => kept.clear();
export const picture = (rows, palette = PALETTE) => c => rows.forEach((row, j) => [...row].forEach((p, i) => { if (palette[p]) box(c, i, j, 1, 1, palette[p]); }));
export const rows = s => s.trim().split(/\s+/);

// A cut gem, like the red one on the taskbar: flat facets, hard edges, one bright corner.
export function gem(c, x, y, s, colour, { scale = 1, dull = 0 } = {}) {
  stamp(c, `gem${colour}${dull}`, s, s, x, y, p => {
    const g = .5, e = s - g, k = s * .2, a = s * .27, b = s - a, m = s * .1;
    const poly = (fill, ...pts) => { p.fillStyle = dull ? mix(fill, '#141a2c', dull) : fill; p.beginPath(); pts.forEach(([X, Y], i) => i ? p.lineTo(X, Y) : p.moveTo(X, Y)); p.fill(); };
    const W = '#ffffff', K = '#05060d';
    poly(colour, [g + k, g], [e - k, g], [e, g + k], [e, e - k], [e - k, e], [g + k, e], [g, e - k], [g, g + k]);
    poly(mix(colour, W, .45), [g + k, g], [e - k, g], [b - m, a], [a + m, a]);
    poly(mix(colour, W, .62), [g + k, g], [a + m, a], [a, a + m], [g, g + k]);
    poly(mix(colour, W, .22), [g, g + k], [a, a + m], [a, b - m], [g, e - k]);
    poly(mix(colour, W, .1), [e - k, g], [e, g + k], [b, a + m], [b - m, a]);
    poly(mix(colour, K, .3), [e, g + k], [e, e - k], [b, b - m], [b, a + m]);
    poly(mix(colour, K, .55), [e, e - k], [e - k, e], [b - m, b], [b, b - m]);
    poly(mix(colour, K, .42), [e - k, e], [g + k, e], [a + m, b], [b - m, b]);
    poly(mix(colour, K, .2), [g + k, e], [g, e - k], [a, b - m], [a + m, b]);
    poly(mix(colour, W, .16), [a + m, a], [b - m, a], [a, b - m], [a, a + m]);
  }, scale);
}
// The dark glass a game is played on.
export function plate(c, w, h, colour = '#0a1022') { box(c, 0, 0, w, h, colour); }
