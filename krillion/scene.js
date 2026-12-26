// The sea: a small canvas, drawn in big square pixels and stretched. One metre is two CSS pixels, the same
// scale the HTML hanging in the water uses, so both move together.
import { BOAT, KRILL, paint } from '/krillion/art.js?v=20261226033222';

export const SCALE = 2;
const PX = 3;                                 // CSS pixels in one drawn pixel
const hash = (a, b = 0) => { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); };
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgb = c => `rgb(${c[0]},${c[1]},${c[2]})`;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// Colours by depth
const WATER = [[0, [34, 100, 146]], [25, [26, 84, 130]], [60, [22, 66, 104]], [160, [28, 88, 136]], [330, [20, 62, 100]], [470, [12, 34, 60]], [620, [7, 16, 32]], [1000, [8, 20, 38]], [2000, [6, 14, 30]], [3500, [8, 11, 28]], [5000, [12, 9, 26]], [6500, [16, 7, 18]], [7200, [22, 8, 12]]];
function water(d) {
  let i = 1; while (i < WATER.length - 1 && WATER[i][0] < d) i++;
  const [a, ca] = WATER[i - 1], [b, cb] = WATER[i];
  return mix(ca, cb, clamp((d - a) / (b - a)));
}
const SKY = [[122, 197, 228], [158, 214, 236], [200, 232, 244], [232, 244, 249]];

function cloud(seed, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'), puffs = Array.from({ length: 7 }, (_, i) => ({ x: (i + .8) / 8.2 * w, r: h * (.24 + (.18 + .4 * hash(seed, i)) * Math.sin((i + 1) / 8 * Math.PI)) }));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const inside = (a, b) => b < h - 2 && puffs.some(p => (a - p.x) ** 2 / 1.7 + (b - h + 3 + p.r * .2) ** 2 < p.r ** 2);
    if (inside(i, j)) { x.fillStyle = !inside(i - 2, j - 3) || !inside(i, j - 2) ? '#fff' : j > h * .72 ? '#c9ddea' : '#eaf4fa'; x.fillRect(i, j, 1, 1); }
  }
  return c;
}

export function makeScene(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const clouds = [cloud(1, 74, 27), cloud(5, 50, 18), cloud(9, 62, 22), cloud(14, 40, 15)];
  const bubbles = [], ink = [];
  let W = 1, H = 1, focus = 0;                // focus: the row that shows the camera's depth
  const krill = { x: .8, d: 60, vx: 0, vd: 0, flip: false };
  const scene = {
    depth: 0, target: null, time: 0, glow: 0,
    resize(width, height, focusY) {
      W = Math.ceil(width / PX); H = Math.ceil(height / PX); focus = focusY / PX;
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; canvas.style.width = W * PX + 'px'; canvas.style.height = H * PX + 'px'; }
      ctx.imageSmoothingEnabled = false;
    },
    burst(x, d, n = 14) { for (let i = 0; i < n; i++) bubbles.push({ x: x / PX + (Math.random() - .5) * 60, d: d + (Math.random() - .5) * 18, r: Math.random() < .3 ? 2 : 1, s: 14 + Math.random() * 26, p: Math.random() * 9 }); },
    puff(x, d) { ink.push({ x: x / PX + (Math.random() - .5) * 7, d, r: 2 + Math.random() * 4, age: 0 }); },
    surprise() { krill.vd -= 60; krill.vx += (Math.random() - .5) * .8; },
    draw,
  };

  function draw(dt) {
    const t = scene.time += dt, cam = scene.depth, k = SCALE / PX;     // k: drawn pixels per metre
    const y = d => Math.round(focus + (d - cam) * k), depthAt = row => cam + (row - focus) / k;
    const surface = focus - cam * k;
    const box = (x, yy, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(yy), Math.round(w), Math.round(h)); };

    // --- sky ---
    if (surface > -8) {
      const horizon = Math.max(1, focus + 200 * k * .62);              // colours stay put as the camera leaves
      for (let j = 0; j < surface + 3; j++) {
        const f = clamp((j + horizon - surface) / horizon) * 3, i = Math.min(2, Math.floor(f)), step = Math.floor((f - i) * 5 + (j % 2 ? .5 : 0)) / 5;
        box(0, j, W, 1, rgb(mix(SKY[i], SKY[i + 1], clamp(step))));
      }
      const sy = surface - Math.max(118, H * .47) , sx = W * .84;
      for (const [r, a] of [[30, .14], [26, .2], [22, .3]]) { ctx.globalAlpha = a; disc(sx, sy, r + Math.sin(t * 1.3), '#ffe9a8'); }
      ctx.globalAlpha = 1; disc(sx, sy, 17, '#f9d57c'); disc(sx, sy, 14, '#ffe08c');
      clouds.forEach((c, i) => {
        const span = W + c.width + 40, x = ((hash(i, 3) * .3 + i / 4) * span + t * (1.2 + i * .5)) % span - c.width - 10;
        ctx.drawImage(c, Math.round(x), Math.round(surface - Math.max(118, H * .47) * [1.06, .98, .62, .8][i] - 6));
      });
      const bx = Math.round(W * .27), bob = Math.sin(t * 1.4) * 1.5;
      ctx.save(); ctx.translate(bx + 10, Math.round(surface - 22 + bob)); ctx.scale(2, 2); paint(ctx, BOAT, -10, 0); ctx.restore();
    }

    // --- water, in bands with a dithered edge ---
    for (let j = Math.max(0, Math.floor(surface) - 3); j < H; j++) {
      const d = depthAt(j), wide = 16, band = Math.floor(d / wide), into = d / wide - band;
      const c = water((band + (into > .75 && j % 2 ? 1 : 0)) * wide);
      ctx.fillStyle = rgb(c);
      if (j < surface + 4) { for (let i = 0; i < W; i += 2) if (j >= surface + Math.sin(i * .035 + t * 1.1) * 1.6 + Math.sin(i * .013 - t * .7) * 1.6) ctx.fillRect(i, j, 2, 1); }
      else ctx.fillRect(0, j, W, 1);
    }
    if (surface > -4) for (let i = 0; i < W; i += 2) { ctx.fillStyle = '#9fdcef'; ctx.fillRect(i, Math.round(surface + Math.sin(i * .035 + t * 1.1) * 1.6 + Math.sin(i * .013 - t * .7) * 1.6), 2, 1); }

    // --- light from above ---
    const rays = clamp(1 - (cam - 100) / 300);
    if (rays > 0) for (let r = 0; r < 6; r++) {
      const x0 = W * (r + .4) / 6 + Math.sin(t * .2 + r) * 8, lean = -18 + r * 7;
      ctx.fillStyle = `rgba(150,215,245,${(.05 + .035 * Math.sin(t * .7 + r * 2)) * rays})`;
      for (let j = Math.max(0, Math.round(surface + 40)); j < Math.min(H, surface + 330 * k); j += 3) { const f = (j - surface) / 220; ctx.fillRect(Math.round((x0 + lean * f * 3) / 3) * 3, j, Math.round(7 + f * 9), 3); }
    }

    // --- cliffs and pillars in the deep ---
    const far = cam > 500 || depthAt(H) > 700;
    if (far) for (let j = 0; j < H; j += 2) {
      const d = depthAt(j); if (d < 700) continue;
      const grow = clamp((d - 700) / 500), c = water(d);
      ctx.fillStyle = rgb(mix(c, [2, 4, 12], .55));
      const l = (12 + 26 * hash(Math.floor(d / 34), 1) * .5 + 22 * Math.sin(d / 97) + 16 * Math.sin(d / 41 + 1)) * grow, r = (12 + 13 * hash(Math.floor(d / 28), 2) + 24 * Math.sin(d / 83 + 2) + 14 * Math.sin(d / 37)) * grow;
      if (l > 0) ctx.fillRect(0, j, Math.round(l), 2);
      if (r > 0) ctx.fillRect(W - Math.round(r), j, Math.round(r), 2);
    }
    for (let n = Math.floor(depthAt(0) / 420); n <= Math.floor(depthAt(H) / 420) + 1; n++) {   // rock spires
      if (n < 2) continue;
      for (let s = 0; s < 2; s++) {
        const foot = n * 420 + 260 * hash(n, s + 4), tall = 130 + 170 * hash(n, s + 7), x = W * (s ? .72 + .2 * hash(n, 9) : .08 + .2 * hash(n, 8));
        ctx.fillStyle = rgb(mix(water(foot - tall / 2), [2, 5, 14], .38));
        for (let j = Math.max(0, y(foot - tall)); j < Math.min(H, y(foot)); j += 2) { const f = (depthAt(j) - foot + tall) / tall, wide = 5 + 16 * f ** .7 + 3 * hash(Math.floor(depthAt(j) / 18), n); ctx.fillRect(Math.round(x - wide / 2), j, Math.round(wide), 2); }
      }
    }

    // --- kelp up both sides ---
    for (let side = 0; side < 2; side++) for (let s = 0; s < 3; s++) {
      const top = 210 + s * 90 + side * 40, foot = 620 + s * 60, x0 = side ? W - 14 - s * 17 : 13 + s * 17;
      if (depthAt(H) < top || depthAt(0) > foot) continue;
      ctx.fillStyle = rgb(mix(water(Math.max(cam, 200)), [4, 10, 24], .72 - s * .16));
      for (let d = Math.max(top, Math.floor(depthAt(0) / 6) * 6); d < Math.min(foot, depthAt(H)); d += 3) {
        const x = Math.round(x0 + Math.sin(d / 38 + t * .8 + s) * 4), j = y(d), leaf = Math.floor(d / 3) % 8;
        ctx.fillRect(x, j, 3, 3);
        if (leaf < 4 && d - top > 14) { const w = (4 - leaf) * 2 + 1; ctx.fillRect(x - w - 1, j - leaf, w, 2); ctx.fillRect(x + 4, j - leaf - 3, w, 2); }
      }
    }

    // --- fish going about their day ---
    for (let n = Math.floor(depthAt(0) / 70) - 1; n <= Math.floor(depthAt(H) / 70) + 1; n++) {
      if (n < 1 || n > 98) continue;
      const count = n < 6 ? 4 : 1 + Math.floor(hash(n, 20) * 2), way = hash(n, 21) < .5 ? 1 : -1, pace = 5 + hash(n, 22) * 8;
      for (let f = 0; f < count; f++) {
        const x = ((hash(n, 23) + f * .09 + hash(n, f + 30) * .05) * W + t * pace * way) % (W + 30), at = (x + W + 30) % (W + 30) - 15, j = y(n * 70 + hash(n, f + 40) * 34 + Math.sin(t + f) * 2), big = hash(n, f + 24) < .22 ? 1.8 : 1;
        fish(Math.round(at), j, way, big, rgb(mix(water(n * 70), [3, 8, 20], .7)));
      }
    }
    // --- lights in the dark ---
    if (depthAt(H) > 600) for (let n = Math.floor(depthAt(0) / 22); n <= depthAt(H) / 22; n++) {
      if (n * 22 < 640) continue;
      const on = Math.sin(t * (.6 + hash(n, 50)) + n) * .5 + .5;
      ctx.globalAlpha = on * .75;
      box(hash(n, 51) * W + Math.sin(t * .3 + n) * 5, y(n * 22 + hash(n, 52) * 20), 1, 1, n * 22 > 4200 ? '#ff7f8f' : hash(n, 53) < .6 ? '#3fd0c0' : '#7f9cff');
    }
    ctx.globalAlpha = 1;
    // --- drifting specks ---
    ctx.fillStyle = '#d6e9ff';
    for (let i = 0; i < 46; i++) {
      const layer = .5 + hash(i, 60) * .5, j = ((hash(i, 61) * H - cam * k * layer + t * 2 * layer) % H + H) % H;
      if (j < surface + 4) continue;
      ctx.globalAlpha = .15 + .35 * hash(i, 62); ctx.fillRect(Math.round((hash(i, 63) * W + Math.sin(t * .4 + i) * 4 + W) % W), Math.round(j), 1, 1);
    }
    ctx.globalAlpha = 1;

    // --- ink and bubbles ---
    for (let i = ink.length; i--;) { const p = ink[i]; p.age += dt; p.d -= dt * 8; if (p.age > 1.6) { ink.splice(i, 1); continue; } ctx.globalAlpha = .55 * (1 - p.age / 1.6); disc(p.x, y(p.d), p.r + p.age * 4, '#5a0f22'); }
    ctx.globalAlpha = 1;
    if (Math.random() < dt * .5) bubbles.push({ x: Math.random() * W, d: depthAt(H), r: 1, s: 20, p: 0 });
    for (let i = bubbles.length; i--;) {
      const b = bubbles[i]; b.d -= b.s * dt; const j = y(b.d), x = Math.round(b.x + Math.sin(t * 3 + b.p) * 2);
      if (b.d < 3 || j < -6) { bubbles.splice(i, 1); continue; }
      ctx.fillStyle = '#bfe6f7';
      if (b.r === 1) ctx.fillRect(x, j, 1, 1); else { ctx.fillRect(x, j - 1, 2, 1); ctx.fillRect(x, j + 2, 2, 1); ctx.fillRect(x - 1, j, 1, 2); ctx.fillRect(x + 2, j, 1, 2); }
    }

    // --- the krill: follows the answer down, waits by the prompt, wanders otherwise ---
    const go = scene.target || { x: .5 + .38 * Math.sin(t * .23), d: cam + 70 + 28 * Math.sin(t * .5) };
    krill.vx = lerp(krill.vx, (go.x - krill.x) * 1.8, clamp(dt * 3)); krill.vd = lerp(krill.vd, (go.d - krill.d) * 2.6, clamp(dt * 5));
    krill.x += krill.vx * dt; krill.d = clamp(krill.d + krill.vd * dt, cam - H / k, cam + H / k * 1.2);
    if (Math.abs(krill.vx) > .02) krill.flip = krill.vx < 0;
    const kx = Math.round(krill.x * W), kj = Math.round(y(krill.d) + Math.sin(t * 5) * 1.2);
    for (const [r, a] of [[17, .07], [12, .1]]) { ctx.globalAlpha = a; disc(kx, kj, r, '#ff4a6e'); }
    ctx.globalAlpha = 1; paint(ctx, KRILL, kx - 8, kj - 6, krill.flip);
    if (Math.random() < dt * .7) bubbles.push({ x: kx + (krill.flip ? -7 : 7), d: krill.d - 4, r: 1, s: 24, p: Math.random() * 6 });
  }
  function disc(x, yy, r, c) { ctx.fillStyle = c; x = Math.round(x); yy = Math.round(yy); r = Math.max(1, r); for (let j = -Math.floor(r); j <= r; j++) { const w = Math.round(Math.sqrt(r * r - j * j)); ctx.fillRect(x - w, yy + j, w * 2 + 1, 1); } }
  function fish(x, j, way, size, c) {
    ctx.fillStyle = c;
    const w = Math.round(4 * size), h = Math.max(1, Math.round(1.6 * size));
    for (let r = -h; r <= h; r++) { const half = Math.round(w * Math.sqrt(1 - (r / (h + .6)) ** 2)); ctx.fillRect(x - half, j + r, half * 2, 1); }
    for (let f = 0; f < 3; f++) ctx.fillRect(x - way * (w + f), j - f, 1, f * 2 + 1);   // the tail
  }
  return scene;
}
