// The instruments, the map and the arrows, drawn on one canvas over the view.
import { angles, KNOT, FOOT, unrotate, rotate } from '/flight/physics.js?v=20261229015019';
import { ROADS } from '/flight/land.js?v=20261229015019';
const FONT = n => `${n}px "NEO Pixel 8", monospace`, W = '#f4f6ff', DIM = '#aab3cf', RED = '#ff3346', GOLD = '#ffd84d', D = Math.PI / 180, TAU = Math.PI * 2;
const pad = (n, k) => String(n).padStart(k, '0');
export class Hud {
  constructor(canvas) { this.canvas = canvas; this.x = canvas.getContext('2d'); }
  size(w, h) { const k = Math.min(devicePixelRatio || 1, 2); if (this.w === w && this.h === h && this.k === k) return; this.w = w; this.h = h; this.k = k; this.canvas.width = w * k; this.canvas.height = h * k; }
  text(s, x, y, size = 16, col = W, align = 'left') { const c = this.x; c.font = FONT(size); c.textAlign = align; x = Math.round(x); y = Math.round(y); c.fillStyle = '#03071a'; c.fillText(s, x + 2, y + 2); c.fillStyle = col; c.fillText(s, x, y); }
  dial(x, y, r) { const c = this.x; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = '#080c1aE8'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#ffffff50'; c.stroke(); }
  needle(x, y, a, r, col = W, w = 3) { const c = this.x; c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(-w, 8); c.lineTo(0, -r); c.lineTo(w, 8); c.closePath(); c.fillStyle = col; c.fill(); c.restore(); }
  gauge(x, y, r, { from = -140, to = 140, max, step, by = 1, value, label, bands = [], digits, zero = 0 }) {
    const c = this.x, at = v => (from + (to - from) * Math.min(Math.max(v / max, 0), 1.02)) * D; this.dial(x, y, r);
    for (const [a, b, col] of bands) { c.beginPath(); c.arc(x, y, r - 5, at(a) - Math.PI / 2, at(b) - Math.PI / 2); c.lineWidth = 4; c.strokeStyle = col; c.stroke(); }
    c.fillStyle = W; for (let v = 0; v <= max; v += step) { const a = at(v), s = Math.sin(a), q = -Math.cos(a); c.beginPath(); c.moveTo(x + s * (r - 4), y + q * (r - 4)); c.lineTo(x + s * (r - 12), y + q * (r - 12)); c.lineWidth = 2; c.strokeStyle = W; c.stroke(); if (r > 46 && (v / step) % 2 === 0) { c.font = FONT(8); c.textAlign = 'center'; c.fillText((v - zero) / by, x + s * (r - 21), y + q * (r - 21) + 3); } }
    if (label) { c.font = FONT(8); c.textAlign = 'center'; c.fillStyle = DIM; c.fillText(label, x, y - r * .32); } if (digits !== undefined) { c.font = FONT(16); c.textAlign = 'center'; c.fillStyle = W; c.fillText(digits, x, y + r * .56); }
    this.needle(x, y, at(value), r - 14); c.beginPath(); c.arc(x, y, 5, 0, TAU); c.fillStyle = RED; c.fill();
  }
  horizon(x, y, r, a) {
    const c = this.x, n = angles(a.q), k = r / (28 * D); c.save(); c.beginPath(); c.arc(x, y, r, 0, TAU); c.clip(); c.translate(x, y); c.rotate(-n.bank); const o = Math.max(-r * 3, Math.min(r * 3, n.pitch * k));
    c.fillStyle = '#2f7fd8'; c.fillRect(-r * 2, -r * 4, r * 4, r * 4 + o); c.fillStyle = '#7a4f2c'; c.fillRect(-r * 2, o, r * 4, r * 6); c.fillStyle = W; c.fillRect(-r * 2, o - 1, r * 4, 2);
    for (const p of [-20, -10, 10, 20]) { const w = p % 20 ? r * .22 : r * .36; c.fillRect(-w, o - p * D * k - 1, w * 2, 2); } c.restore();
    c.lineWidth = 2; c.strokeStyle = '#ffffff70'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); c.fillStyle = GOLD; c.fillRect(x - r * .5, y - 1.5, r * .3, 3); c.fillRect(x + r * .2, y - 1.5, r * .3, 3); c.fillRect(x - 2, y - 2, 4, 4); this.needle(x, y, 0, 0); c.beginPath(); c.moveTo(x, y - r + 3); c.lineTo(x - 5, y - r + 12); c.lineTo(x + 5, y - r + 12); c.fill();
  }
  tape(x, y, w, heading) { const c = this.x, deg = heading / D; c.save(); c.beginPath(); c.rect(x - w / 2, y, w, 34); c.fillStyle = '#080c1ac0'; c.fill(); c.clip(); for (let d = Math.floor((deg - 60) / 10) * 10; d < deg + 60; d += 10) { const q = x + (d - deg) * w / 90, v = ((d % 360) + 360) % 360; c.fillStyle = W; c.fillRect(Math.round(q), y, 2, v % 30 ? 6 : 10); if (v % 30 === 0) { c.font = FONT(16); c.textAlign = 'center'; c.fillStyle = v % 90 ? DIM : W; c.fillText({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[v] || v / 10, q + 1, y + 28); } } c.restore(); c.fillStyle = RED; c.beginPath(); c.moveTo(x, y + 9); c.lineTo(x - 6, y - 1); c.lineTo(x + 6, y - 1); c.fill(); }

  // ---------- the map ----------
  chart(scene) {
    if (this.sheetOf === scene) return this.sheet; this.sheetOf = scene; const f = scene.field, n = 1024, s = f.n / n, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }), im = x.createImageData(n, n), P = im.data; const London = scene.place === 1;
    for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++, o += 4) { const k = Math.min(j * s, f.n - 1) * f.n + Math.min(i * s, f.n - 1), h = f.h[k], u = k * 4; let q;
      if (h < 0) q = h > -14 && !London ? [38, 112, 150] : [22, 62, 104]; else { q = London ? [74, 80, 92] : [96, 138, 70]; if (!London) { if (f.use[u + 3] > 120) q = [172, 162, 88]; if (f.use[u + 1] > 90) q = [48, 92, 48]; if (f.use[u + 2] > 120) q = [150, 152, 162]; if (h > 300) q = [128, 122, 112]; if (h > 720) q = [238, 242, 250]; if (h < 3.5) q = [222, 204, 154]; } else if (f.use[u + 2] < 100) q = [70, 118, 60]; const l = 1 + Math.max(-.45, Math.min(.45, (f.h[Math.min(k + 1, f.h.length - 1)] - h + (f.h[Math.min(k + f.n, f.h.length - 1)] - h)) * -.028)); q = q.map(v => v * l); } P[o] = q[0]; P[o + 1] = q[1]; P[o + 2] = q[2]; P[o + 3] = 255; }
    x.putImageData(im, 0, 0); const K = n / (f.n * f.cell), at = (a, b) => [(a - f.ox) * K, (b - f.oz) * K];
    if (London) for (const t of scene.tiles.values()) { const [a, b] = at(t.X, t.Z); x.fillStyle = '#8b8f9c'; x.fillRect(a, b, 256 * K + .6, 256 * K + .6); if (!t.solid) continue; x.fillStyle = '#c9ccd6'; for (let j = 0; j < 256; j += 16) for (let i = 0; i < 256; i += 16) if (t.solid[(j + 8) * 256 + i + 8]) x.fillRect(a + i * K, b + j * K, 1, 1); }
    else { x.strokeStyle = '#3b3f4c'; x.lineWidth = 1.4; for (const r of ROADS) { x.beginPath(); r.forEach((p, i) => { const [a, b] = at(...p); i ? x.lineTo(a, b) : x.moveTo(a, b); }); x.stroke(); } }
    for (const q of scene.strips) { const [a, b] = at(q.x, q.z); x.save(); x.translate(a, b); x.rotate(q.heading); x.fillStyle = '#15171c'; x.fillRect(-2.5, -q.length * K / 2, 5, q.length * K); x.fillStyle = '#fff'; x.fillRect(-.6, -q.length * K / 2, 1.2, q.length * K); x.restore(); }
    this.sheet = c; this.K = K; return c;
  }
  map(scene, a, x, y, w, h, wide, extra = {}) {               // wide: metres across. Returns where a map point is on the screen.
    const c = this.x, f = scene.field, img = this.chart(scene), k = w / wide, P = extra.middle || a.p, spot = (p, q) => [x + w / 2 + (p - P[0]) * k, y + h / 2 + (q - P[2]) * k]; c.save(); c.beginPath(); const b = 12; c.moveTo(x + b, y); c.lineTo(x + w, y); c.lineTo(x + w, y + h - b); c.lineTo(x + w - b, y + h); c.lineTo(x, y + h); c.lineTo(x, y + b); c.closePath(); c.fillStyle = scene.place ? '#4a505c' : '#163e68'; c.fill(); c.save(); c.clip();
    const [ox, oy] = spot(f.ox, f.oz), s = k / this.K; c.imageSmoothingEnabled = s < 3; c.drawImage(img, ox, oy, 1024 * s, 1024 * s);
    for (const [i, g] of (extra.gates || []).entries()) { const [u, v] = spot(g.p[0], g.p[2]), n = i - extra.next; if (n < 0) continue; c.fillStyle = n ? '#ff3346' : GOLD; c.fillRect(Math.round(u) - 3, Math.round(v) - 3, 6, 6); }
    if (extra.names) { for (const q of scene.places) { const [u, v] = spot(q.x, q.z); c.textAlign = 'center'; this.text(q.name, u, v, 16, W, 'center'); } for (const q of scene.strips) { const [u, v] = spot(q.x, q.z); this.text(q.name, u, v + 26, 16, GOLD, 'center'); } }
    if (a) { const [u, v] = spot(a.p[0], a.p[2]); c.translate(Math.min(Math.max(u, x + 8), x + w - 8), Math.min(Math.max(v, y + 8), y + h - 8)); c.rotate(angles(a.q).heading); c.beginPath(); c.moveTo(0, -10); c.lineTo(7, 8); c.lineTo(0, 4); c.lineTo(-7, 8); c.closePath(); c.fillStyle = W; c.fill(); c.lineWidth = 2; c.strokeStyle = '#03071a'; c.stroke(); }
    c.restore(); c.lineWidth = 2; c.strokeStyle = '#ffffff48'; c.stroke(); c.restore(); return spot;
  }

  // ---------- one frame ----------
  draw(s) {                                              // s: { a, scene, view, cam, target, touch, map, landing, box }
    const { a, scene } = s, c = this.x, { w, h, k } = this; c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, w, h); if (!a) return;
    const n = angles(a.q), kn = a.speed * KNOT, ft = a.p[1] * FOOT, vs = a.v[1] * FOOT * 60, small = w < 700 || h < 480, spec = a.spec, vmax = spec.power ? (a.kind === 'swift' ? 240 : 160) : 480, stall = Math.sqrt(2 * spec.mass * 9.81 / (1.225 * spec.area * 1.55)) * KNOT, bands = [[stall * .86, stall * 1.55, '#ffffffc0'], [stall, vmax * .75, '#4fd46b'], [vmax * .75, vmax * .92, GOLD], [vmax * .92, vmax, RED]];
    const tall = s.touch && w < 620, above = Math.min(176, h * .44) + 24, inside = s.view === 'cockpit';                     // a phone held upright: dials go above the controls
    if (!inside) {
      const r = small ? 38 : 56, y = h - r - (tall ? above : small ? 10 : 18), gap = r * 2 + 10, X = w / 2 + (s.touch && w < 1000 && !tall ? -10 : 0); this.gauge(X - gap, y, r, { max: vmax, step: vmax / 16, value: kn, label: 'KNOTS', bands, digits: Math.round(kn) }); this.horizon(X, y, r, a); this.clock(X + gap, y, r, ft);
      if (!small) this.text(`${vs > 0 ? '+' : ''}${Math.round(vs / 50) * 50} ft/min`, X + gap, y - r - 12, 16, DIM, 'center');
    } else if (s.glass) this.glass(a, s.cam, n, kn, ft);
    if (!tall && !inside) this.tape(w / 2, small ? 8 : 14, small ? 180 : 320, n.heading);
    if (s.map) this.map(scene, a, s.box.x, s.box.y, s.box.w, s.box.h, scene.place ? 3600 : 6500, s.target ? { gates: s.target.gates, next: s.target.next } : {});
    if (s.target) this.arrow(s.target.p, s.cam, s.target.word, a);
    const warn = a.stalled ? 'STALL: push the nose down' : s.pullUp ? 'PULL UP' : ''; if (warn && (s.time * 2.5 | 0) % 2 === 0) this.text(warn, w / 2, h * .3, 24, RED, 'center');
  }
  clock(x, y, r, ft) { const c = this.x; this.dial(x, y, r); for (let i = 0; i < 10 && r > 46; i++) { const a = i / 10 * TAU, s = Math.sin(a), q = -Math.cos(a); c.fillStyle = W; c.font = FONT(8); c.textAlign = 'center'; c.fillText(i, x + s * (r - 13), y + q * (r - 13) + 3); } c.font = FONT(8); c.textAlign = 'center'; c.fillStyle = DIM; c.fillText('FEET', x, y - r * .32); c.font = FONT(16); c.fillStyle = W; c.fillText(Math.round(ft / 10) * 10, x, y + r * .56); this.needle(x, y, ft / 10000 * TAU, r * .5, DIM, 5); this.needle(x, y, ft / 1000 * TAU, r - 22); c.beginPath(); c.arc(x, y, 5, 0, TAU); c.fillStyle = RED; c.fill(); }
  compass(x, y, r, heading) { const c = this.x; this.dial(x, y, r); c.save(); c.translate(x, y); c.rotate(-heading); for (let d = 0; d < 360; d += 30) { c.save(); c.rotate(d * D); c.fillStyle = W; c.fillRect(-1, -r + 4, 2, 7); c.font = FONT(d % 90 ? 8 : 16); c.textAlign = 'center'; c.fillStyle = d % 90 ? DIM : W; c.fillText({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[d] || d / 10, 0, -r + 28); c.restore(); } c.restore(); this.needle(x, y, 0, r * .4, RED, 5); }
  /** The jet's green picture on the glass ahead: speed, height, where the nose points and where you are really going. */
  glass(a, cam, n, kn, ft) {
    const c = this.x, { w, h } = this, f = h / 2 / Math.tan(cam.fov / 2), G = '#5dff8a', spot = d => { const dot = q => d[0] * q[0] + d[1] * q[1] + d[2] * q[2], z = dot(cam.ahead); return z < .3 ? null : [w / 2 + dot(cam.right) / z * f, h / 2 - dot(cam.up) / z * f]; }, nose = spot(rotate(a.q, [0, 0, -1])); if (!nose) return; const [X, Y] = nose, R = Math.min(w, h) * .27;
    c.save(); c.beginPath(); c.rect(X - R * 1.25, Y - R * .95, R * 2.5, R * 1.6); c.clip(); c.lineWidth = 2; const line = (list, col = G) => { for (const [o, k] of [['#03140980', 4], [col, 2]]) { c.strokeStyle = o; c.lineWidth = k; c.beginPath(); for (const [a, b, x, y] of list) { c.moveTo(a, b); c.lineTo(x, y); } c.stroke(); } };
    c.save(); c.translate(X, Y); c.rotate(-n.bank); for (let p = -90; p <= 90; p += 10) { const y = (n.pitch - p * D) * f; if (Math.abs(y) > R * .9) continue; const s = p ? R * .34 : R * .8, g = R * .12; if (p < 0) line([0, 1, 2].flatMap(i => [[g + i * s / 4, y, g + (i + .6) * s / 4, y], [-g - i * s / 4, y, -g - (i + .6) * s / 4, y]])); else line([[g, y, g + s * .7, y], [-g, y, -g - s * .7, y]]); if (p) { this.text(Math.abs(p), g + s * .7 + 14, y + 3, 8, G, 'center'); } } c.restore();
    line([[X - 12, Y, X - 4, Y], [X + 4, Y, X + 12, Y], [X, Y - 10, X, Y - 4]]); if (a.speed > 12) { const q = spot(a.v.map(v => v / Math.hypot(...a.v))); if (q) { c.beginPath(); c.arc(q[0], q[1], 7, 0, TAU); c.stroke(); line([[q[0] - 16, q[1], q[0] - 7, q[1]], [q[0] + 7, q[1], q[0] + 16, q[1]], [q[0], q[1] - 13, q[0], q[1] - 7]]); } } c.restore();
    this.text(Math.round(kn), X - R * 1.02, Y + 6, 16, G, 'center'); this.text(Math.round(ft / 10) * 10, X + R * 1.02, Y + 6, 16, G, 'center'); this.text(`${a.load.toFixed(1)} G`, X - R * 1.02, Y + 34, 8, G, 'center'); this.text(String(Math.round(n.heading / D) % 360).padStart(3, '0'), X, Y - R * .98, 16, G, 'center');
  }
  arrow(p, cam, word, a) {
    const c = this.x, { w, h } = this, d = [p[0] - cam.p[0], p[1] - cam.p[1], p[2] - cam.p[2]], dot = q => d[0] * q[0] + d[1] * q[1] + d[2] * q[2], f = h / 2 / Math.tan(cam.fov / 2), z = dot(cam.ahead), x = dot(cam.right), y = dot(cam.up), away = Math.hypot(p[0] - a.p[0], p[1] - a.p[1], p[2] - a.p[2]); let X = w / 2 + x / Math.abs(z) * f, Y = h / 2 - y / Math.abs(z) * f; const out = z < 0 || X < 50 || X > w - 50 || Y < 70 || Y > h - 180, far = `${word ? word + ' ' : ''}${away > 950 ? (away / 1000).toFixed(1) + ' km' : Math.round(away / 10) * 10 + ' m'}`;
    if (!out) { const s = 14; c.strokeStyle = GOLD; c.lineWidth = 2; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.beginPath(); c.moveTo(X + i * s, Y + j * (s - 7)); c.lineTo(X + i * s, Y + j * s); c.lineTo(X + i * (s - 7), Y + j * s); c.stroke(); } this.text(far, X, Y - 24, 16, GOLD, 'center'); return; }
    const t = z < 0 ? Math.atan2(-y + (Math.abs(x) < 1 ? 1 : 0), x || 1) : Math.atan2(Y - h / 2, X - w / 2), R = Math.min(w, h) * .3; X = w / 2 + Math.cos(t) * R * 1.35; Y = h * .46 + Math.sin(t) * R * .8; c.save(); c.translate(X, Y); c.rotate(t); c.beginPath(); c.moveTo(20, 0); c.lineTo(-8, -14); c.lineTo(-2, 0); c.lineTo(-8, 14); c.closePath(); c.fillStyle = GOLD; c.fill(); c.lineWidth = 2; c.strokeStyle = '#03071a'; c.stroke(); c.restore(); this.text(far, X, Y + 34, 16, GOLD, 'center');
  }
}
export { pad, unrotate, rotate };
