// The inside of every plane: a cabin in 3D, levers that move and can be pulled, and a panel of working instruments.
// Everything here is measured in metres from the pilot's eye (x right, y up, -z ahead). README, "Flight Simulator".
import * as S from '/flight/shaders.js?v=20261229023327';
import { Shape } from '/flight/models.js?v=20261229023327';
import { Hud } from '/flight/hud.js?v=20261229023327';
import { angles, limits, KNOT, FOOT } from '/flight/physics.js?v=20261229023327';

const BLACK = '#14161b', PANEL = '#39404e', GREY = '#5c6370', LIGHT = '#8d929c', RED = '#e01822', STEEL = '#aeb4bf', WHITE = '#e8eaf0', HAZARD = '#ffd84d';
/** half: half the panel's width. roof: a closed cabin. grip: what you steer with. glass: screens in place of dials. */
export const CABINS = {
  sparrow: { half: .52, roof: true, grip: 'yoke', trim: '#7d7467', power: [.2, -.36] },
  swift: { half: .43, grip: 'stick', trim: '#5a2a30', power: [-.31, -.34] },
  heron: { half: .52, roof: true, grip: 'yoke', trim: '#8a7a4e', power: [.2, -.36] },
  kite: { half: .34, grip: 'stick', trim: '#6b7280', power: [-.25, -.34] },
  hummingbird: { half: .42, roof: true, low: .13, grip: 'stick', trim: '#2c4a6e', power: [-.3, -.36] },
  peregrine: { half: .44, grip: 'stick', trim: '#3a414d', power: [-.33, -.34], glass: 'jet' },
  albatross: { half: .58, roof: true, post: true, overhead: true, grip: 'yoke', trim: '#6c7480', power: [.2, -.36], twin: true, glass: 'airliner' },
  pelican: { half: .58, roof: true, post: true, overhead: true, grip: 'yoke', trim: '#5d6650', power: [.2, -.36], twin: true },
  kestrel: { half: .45, grip: 'stick', trim: '#3d4552', power: [-.34, -.34], glass: 'jet' },
};
const TOP = -.17, DEEP = -.7, FACE = -.62;                   // the panel: its top, its bottom, and how far ahead it is
const lerp = (a, b, k) => a + (b - a) * k;

function shell(C) {
  const s = new Shape(), w = C.half, side = w + .07, sill = TOP - .05 - (C.low || 0), lid = x => TOP + .045 - .05 * (x / w) ** 2;
  s.box(-side, DEEP, FACE - .05, side, TOP - .01, FACE, PANEL);
  // The shield over the panel keeps the sun off it
  const n = 14; for (let i = 0; i < n; i++) { const a = lerp(-side, side, i / n), b = lerp(-side, side, (i + 1) / n), y = lid(a), Y = lid(b), z = FACE + .07, far = FACE - .42; s.quad([a, y, z], [b, Y, z], [b, Y - .03, far], [a, y - .03, far], BLACK); s.quad([a, y - .035, z], [b, Y - .035, z], [b, Y, z], [a, y, z], '#22252c'); s.quad([a, y - .035, FACE], [b, Y - .035, FACE], [b, Y - .035, z], [a, y - .035, z], BLACK); }
  for (const x of [1, -1]) {
    const X = x * side, q = (a, b, c, d, col, m) => x > 0 ? s.quad(a, b, c, d, col, m) : s.quad(d, c, b, a, col, m);
    q([X, -.95, -1.05], [X, -.95, 1], [X, sill, 1], [X, sill, -1.05], C.trim); q([X, sill, -1.05], [X, sill, 1], [X + x * .05, sill + .005, 1], [X + x * .05, sill + .005, -1.05], BLACK);
    s.box(...(x > 0 ? [side - .13, -.62, -.42, side, -.5, .5] : [-side, -.62, -.42, -side + .13, -.5, .5]), GREY); s.box(...(x > 0 ? [side - .11, -.5, -.36, side - .02, -.492, -.1] : [-side + .02, -.5, -.36, -side + .11, -.492, -.1]), BLACK);
    for (let i = 0; i < 4; i++) { const z = -.33 + i * .07, u = X - x * .065; s.box(u - .012, -.492, z - .012, u + .012, -.472, z + .012, i % 2 ? STEEL : LIGHT, 6); }
    if (C.roof) { s.stick([x * (side + .02), sill, -.98], [x * (side - .06), .3, -.42], .018, C.frame || BLACK, 0); s.stick([x * (side + .02), sill, .32], [x * (side - .04), .3, .3], .024, C.frame || BLACK, 0); s.stick([x * (side - .06), .28, -.46], [x * (side - .06), .28, 1], .022, C.frame || BLACK, 0); s.box(...(x > 0 ? [.06, .2, -.44, .4, .27, -.425] : [-.4, .2, -.44, -.06, .27, -.425]), '#2a2d35'); }
  }
  if (C.roof) { s.quad([-side, .3, -.46], [side, .3, -.46], [side, .3, 1], [-side, .3, 1], '#c4bfb2'); if (C.post) s.stick([0, lid(0) - .03, -1.02], [0, .3, -.44], .016, C.frame || BLACK, 0); if (C.overhead) { s.box(-.2, .22, -.4, .2, .3, .12, PANEL); for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) s.box(-.16 + i * .08 - .011, .2, -.34 + j * .11, -.16 + i * .08 + .011, .22, -.31 + j * .11, (i + j) % 5 ? LIGHT : HAZARD, (i * 3 + j) % 7 ? 6 : 7); } }
  else {                                                      // a bubble: a bow ahead, a bow behind, and mirrors
    const bow = (z, h, lean, r) => { let p = null; for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI, q = [Math.cos(a) * (side + .02), sill + Math.sin(a) * h, z + Math.sin(a) * lean]; if (p) s.stick(p, q, r, BLACK, 0); p = q; } };
    bow(-.66, .56, .26, .013); bow(.55, .62, .05, .022); s.box(-.07, .28, -.42, .07, .325, -.405, BLACK); s.quad([-.064, .284, -.404], [.064, .284, -.404], [.064, .32, -.404], [-.064, .32, -.404], '#9fc3e6', 6);
  }
  s.box(-side, -1, -1.05, side, -.95, 1, '#22252c'); s.box(-.24, -.72, .16, .24, .1, .3, '#2b2f3a'); s.box(-.14, .1, .18, .14, .26, .28, '#2b2f3a'); s.box(-.26, -.8, -.3, .26, -.7, .2, '#343947'); s.quad([-side, -1, 1], [side, -1, 1], [side, C.roof ? .3 : sill, 1], [-side, C.roof ? .3 : sill, 1], C.trim);
  if (C.roof || C.glass === 'airliner') s.box(-.02 + C.power[0] - .07, -.95, FACE, C.power[0] + .09, -.5, -.34, PANEL);
  if (C.power[0] < 0) { const x = C.power[0]; s.box(x - .1, -.6, -.62, x + .05, -.46, -.2, GREY); s.box(x - .012, -.462, -.56, x + .012, -.455, -.3, BLACK); }
  return s;
}
const knob = (s, c, r, col) => s.ball(c, r, col, 4, 12);
function levers(C) {
  const out = {}, [x, y] = C.power, add = (id, s, at, axis, reach, tip) => { out[id] = { s, at, axis, reach, tip }; };
  { const s = new Shape(), p = [x, y - .24, FACE + .2]; s.stick(p, [x, y, FACE + .2], .008, STEEL); if (C.power[0] < 0) s.tube('x', [x, y + .01, FACE + .2], .026, .026, .09, C.twin ? WHITE : BLACK, 4, 14); else knob(s, [x, y + .01, FACE + .2], .027, BLACK); s.box(x - .012, y + .026, FACE + .19, x + .012, y + .031, FACE + .21, RED, 4); add('power', s, p, [1, 0, 0], v => .04 - v * .7, [x, y + .01, FACE + .2]); }
  { const X = C.power[0] < 0 ? .3 : .31, s = new Shape(), p = [X, -.52, FACE + .05]; s.stick(p, [X, -.4, FACE + .1], .006, STEEL); s.box(X - .03, -.415, FACE + .095, X + .03, -.385, FACE + .115, WHITE, 4); add('flaps', s, p, [1, 0, 0], v => -.25 + v * .75, [X, -.4, FACE + .1]); }
  { const s = new Shape(), X = -.2, p = [X, -.42, FACE + .02]; s.stick(p, [X, -.39, FACE + .1], .006, STEEL); s.tube('x', [X, -.387, FACE + .108], .022, .022, .02, BLACK, 0, 14); s.tube('x', [X, -.387, FACE + .108], .009, .009, .024, WHITE, 4, 8); add('gear', s, p, [1, 0, 0], v => .45 - v * .8, [X, -.387, FACE + .108]); }
  { const s = new Shape(), X = .4 > C.half ? C.half - .03 : .4, p = [X, -.46, FACE + .02]; s.stick(p, [X, -.44, FACE + .12], .006, STEEL); s.box(X - .032, -.452, FACE + .115, X + .032, -.428, FACE + .135, RED, 4); add('brake', s, p, [0, 0, 1], v => v * .5, [X, -.44, FACE + .125]); }
  return out;
}
function grip(C) {
  const s = new Shape();
  if (C.grip === 'yoke') { const c = [0, -.45, FACE + .17]; s.stick([0, -.45, FACE - .02], c, .009, GREY); s.box(-.05, -.475, c[2] - .012, .05, -.425, c[2] + .014, BLACK); for (const x of [1, -1]) { s.stick([x * .04, -.45, c[2]], [x * .13, -.455, c[2]], .012, BLACK, 0); s.stick([x * .13, -.465, c[2]], [x * .145, -.38, c[2] + .012], .015, BLACK, 0); } s.box(.138, -.378, c[2], .152, -.368, c[2] + .022, RED, 4); return { s, at: [0, -.45, c[2]], yoke: true }; }
  const top = -.43, z = -.33; s.stick([0, -.9, z], [0, top - .09, z], .011, STEEL); s.stick([0, top - .1, z], [0, top, z - .012], .019, BLACK, 0); s.box(-.024, top - .004, z - .034, .024, top + .024, z + .012, BLACK); s.box(-.016, top + .022, z - .02, -.004, top + .03, z - .006, RED, 4); s.box(.004, top + .022, z - .02, .016, top + .03, z - .006, HAZARD, 4); return { s, at: [0, -.9, z] };
}

// ---------------------------------------------------------------- the panel, drawn in millimetres: 1000 across, 0 at the top
const H = 520, FONT = n => `${n}px "NEO Pixel 8", monospace`, TAU = Math.PI * 2, INK = '#f4f6ff', DIM = '#aab3cf', GREEN = '#4fd46b', CYAN = '#5fd4ff', PINK = '#ff6bd6';
export class Panel {
  constructor(gfx) { this.gfx = gfx; this.canvas = document.createElement('canvas'); this.hud = new Hud(this.canvas); this.at = -1; this.map = 0; }
  size() { const w = { low: 1024 }[this.gfx.level.shadows ? '' : 'low'] || (this.gfx.scale > 1.8 ? 2048 : 1536); if (w !== this.canvas.width) { this.canvas.width = w; this.canvas.height = Math.round(w * H / 1000); this.fresh = true; } }
  /** Draws the instruments for plane a and hands them to the graphics card, at most 30 times a second. */
  update(a, C, more, now) {
    this.size(); if (now - this.at < 1 / 31 && !this.fresh && now >= this.at) return this.tex; this.at = now; this.fresh = false; const h = this.hud, c = h.x, k = this.canvas.width / 1000; c.setTransform(k, 0, 0, k, 0, 0); c.textBaseline = 'alphabetic';
    c.fillStyle = '#2f3541'; c.fillRect(0, 0, 1000, H); c.fillStyle = '#ffffff10'; for (const x of [40, 960]) for (const y of [24, 290]) { c.beginPath(); c.arc(x, y, 5, 0, TAU); c.fill(); }
    const n = angles(a.q), v = { n, kn: a.speed * KNOT, ft: a.p[1] * FOOT, vs: a.v[1] * FOOT * 60, ...limits(a) }; C.glass ? this.screens(a, C, v, more) : this.dials(a, C, v, more); this.lights(a, C, more);
    const gl = this.gfx.gl; if (!this.tex) this.tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, this.canvas); gl.generateMipmap(gl.TEXTURE_2D); for (const [p, q] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, q); return this.tex;
  }
  rim(x, y, r) { const c = this.hud.x; c.beginPath(); c.arc(x, y, r + 5, 0, TAU); c.fillStyle = '#0a0c11'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#4a5162'; c.stroke(); }
  dials(a, C, v, more) {
    const h = this.hud, r = 60, X = [330, 463, 596], Y = [80, 213]; for (const x of X) for (const y of Y) this.rim(x, y, r);
    h.gauge(X[0], Y[0], r, { max: v.top, step: v.step, value: v.kn, label: 'KNOTS', bands: v.bands, digits: Math.round(v.kn) }); h.horizon(X[1], Y[0], r, a); h.clock(X[2], Y[0], r, v.ft);
    this.turn(X[0], Y[1], r, a, v); h.compass(X[1], Y[1], r, v.n.heading); h.gauge(X[2], Y[1], r, { from: -250, to: 70, max: 4000, step: 500, by: 1000, zero: 2000, value: Math.max(-2000, Math.min(2000, v.vs)) + 2000, label: 'CLIMB' });
    const small = (x, y, o) => { this.rim(x, y, 36); h.gauge(x, y, 36, { from: -120, to: 120, ...o }); };
    if (a.spec.winch) { small(708, 58, { max: 6, step: 1, value: a.load, label: 'G', digits: a.load.toFixed(1) }); return; } const rpm = a.engine > .01 ? 700 + a.engine * 1900 : 0; small(708, 58, { max: 2800, step: 700, value: rpm, label: 'RPM', bands: [[2000, 2600, GREEN], [2600, 2800, '#ff3346']], digits: Math.round(rpm / 10) * 10 }); this.extras(a, small);
  }
  extras(a, small) { small(708, 146, { max: 1, step: .25, value: a.fuel, label: 'FUEL', bands: [[0, .15, '#ff3346'], [.15, 1, GREEN]], digits: Math.round(a.fuel * 100) }); small(708, 234, { max: 1.3, step: .325, value: a.heat, label: 'TEMP', bands: [[.3, .92, GREEN], [.92, 1.3, '#ff3346']], digits: Math.round(40 + a.heat * 80) }); }
  turn(x, y, r, a, v) { const h = this.hud, c = h.x; h.dial(x, y, r); const rate = Math.max(-1, Math.min(1, a.speed > 5 ? 9.81 * Math.tan(Math.max(-1.3, Math.min(1.3, v.n.bank))) / a.speed / .0524 : 0)); c.fillStyle = INK; for (const s of [-1, 1]) for (const q of [0, .36]) { c.save(); c.translate(x, y); c.rotate(s * q); c.fillRect(s * (r - 4) - (s > 0 ? 10 : 0), -1.5, 10, 3); c.restore(); } c.save(); c.translate(x, y); c.rotate(rate * .36); c.fillRect(-r * .66, -2, r * 1.32, 4); c.fillRect(-2, -14, 4, 14); c.beginPath(); c.arc(0, 0, 6, 0, TAU); c.fill(); c.restore(); c.fillStyle = '#000'; c.fillRect(x - 24, y + 24, 48, 13); c.fillStyle = INK; c.beginPath(); c.arc(x - Math.max(-1, Math.min(1, a.beta * 6)) * 17, y + 30.5, 5.5, 0, TAU); c.fill(); c.fillStyle = '#ffffff70'; c.fillRect(x - 8, y + 24, 1.5, 13); c.fillRect(x + 7, y + 24, 1.5, 13); c.font = FONT(8); c.textAlign = 'center'; c.fillStyle = DIM; c.fillText('TURN', x, y - 24); }
  screen(x, y, w, h) { const c = this.hud.x; c.fillStyle = '#0a0c11'; c.fillRect(x - 9, y - 9, w + 18, h + 18); c.strokeStyle = '#4a5162'; c.lineWidth = 2; c.strokeRect(x - 9, y - 9, w + 18, h + 18); c.fillStyle = '#03060c'; c.fillRect(x, y, w, h); }
  /** The main flying screen: horizon, speed on the left, height on the right, heading below. */
  flying(a, v, x, y, w, h) {
    const q = this.hud, c = q.x; this.screen(x, y, w, h); c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); const mx = x + w / 2, my = y + h * .46, k = h / 44 / (Math.PI / 180); c.save(); c.translate(mx, my); c.rotate(-v.n.bank); const o = Math.max(-h * 2, Math.min(h * 2, v.n.pitch * k)); c.fillStyle = '#1f6fc9'; c.fillRect(-w, -h * 4, w * 2, h * 4 + o); c.fillStyle = '#744b28'; c.fillRect(-w, o, w * 2, h * 4); c.fillStyle = INK; c.fillRect(-w, o - 1, w * 2, 2); c.font = FONT(8); c.textAlign = 'center';
    for (let p = -60; p <= 60; p += 5) { const t = o - p * k * Math.PI / 180; if (!p || Math.abs(t) > h * .36) continue; const s = p % 10 ? 14 : 30; c.fillRect(-s, t - 1, s * 2, 2); if (p % 10 === 0) c.fillText(Math.abs(p), s + 12, t + 3); } c.restore();
    c.fillStyle = HAZARD; c.fillRect(mx - 46, my - 2, 26, 4); c.fillRect(mx + 20, my - 2, 26, 4); c.fillRect(mx - 2.5, my - 2.5, 5, 5);
    const tape = (X, val, step, px, num, left, bands = []) => { c.fillStyle = '#060a14b0'; c.fillRect(X, y, 46, h); for (const [a0, b0, col] of bands) { c.fillStyle = col; c.fillRect(left ? X + 42 : X, my - (b0 - val) * px, 4, (b0 - a0) * px); } c.fillStyle = INK; c.font = FONT(8); c.textAlign = 'center'; for (let t = Math.floor((val - h / px) / step) * step; t < val + h / px; t += step) { if (t < 0) continue; const Y = my - (t - val) * px; c.fillRect(left ? X + 38 : X, Y - .75, 8, 1.5); if (Math.round(t / step) % 2 === 0) c.fillText(t, X + (left ? 19 : 27), Y + 3); } c.fillStyle = '#000'; c.fillRect(X, my - 12, 46, 24); c.strokeStyle = INK; c.lineWidth = 1.5; c.strokeRect(X, my - 12, 46, 24); c.fillStyle = INK; c.font = FONT(16); c.fillText(num, X + 23, my + 6); };
    tape(x, v.kn, v.top > 300 ? 20 : 10, v.top > 300 ? .8 : 1.6, Math.round(v.kn), true, v.bands); tape(x + w - 46, v.ft, 100, .28, Math.round(v.ft / 10) * 10 > 9990 ? (v.ft / 1000).toFixed(1) + 'k' : Math.round(v.ft / 10) * 10, false);
    q.tape(mx, y + h - 34, w - 104, v.n.heading); c.fillStyle = Math.abs(v.vs) > 60 ? GREEN : DIM; c.font = FONT(8); c.textAlign = 'center'; c.fillText(`${v.vs > 0 ? '+' : ''}${Math.round(v.vs / 50) * 50}`, x + w - 23, y + h - 6); c.fillText('KNOTS', x + 23, y + h - 6); c.restore();
  }
  engines(a, C, v, x, y, w, h) { const c = this.hud.x; this.screen(x, y, w, h); const bars = this.gauges(a, C); const W = w / bars.length; bars.forEach(([name, val, text, red], i) => { const X = x + i * W + W / 2, top = y + 30, len = h - 64; c.fillStyle = '#1d2536'; c.fillRect(X - 9, top, 18, len); c.fillStyle = red ? '#ff3346' : GREEN; const f = Math.max(0, Math.min(1, val)); c.fillRect(X - 9, top + len * (1 - f), 18, len * f); c.fillStyle = DIM; c.font = FONT(8); c.textAlign = 'center'; c.fillText(name, X, y + 18); c.fillStyle = red ? '#ff3346' : INK; c.fillText(text, X, y + h - 14); }); }
  gauges(a) { const n = (w, k) => [w, a.engine * (a.hurt[k] >= 1 ? .06 : 1), Math.round(a.engine * (a.hurt[k] >= 1 ? 6 : 100)) + '%', a.hurt[k] >= 1]; return [...(a.spec.twin ? [n('ENG 1', 'engine'), n('ENG 2', 'engine2')] : [n('POWER', 'engine')]), ['TEMP', a.heat / 1.2, Math.round(40 + a.heat * 80), a.heat > .92], ['FUEL', a.fuel, Math.round(a.fuel * 100) + '%', a.fuel < .15], ['FLAPS', a.flap, Math.round(a.flap * 40), a.hurt.flaps >= 1]]; }
  moving(a, C, more, x, y, w, h) { const q = this.hud; this.screen(x, y, w, h); if (more.scene) { q.map(more.scene, a, x, y, w, h, more.scene.place ? 5200 : 12000, more.extra || {}); q.text(more.scene.place ? '5 KM' : '12 KM', x + 10, y + h - 8, 8, CYAN); } }
  screens(a, C, v, more) { this.flying(a, v, 262, 26, 240, 250); this.moving(a, C, more, 524, 26, 214, 170); this.engines(a, C, v, 524, 216, 214, 92); }
  lights(a, C, more) {
    const c = this.hud.x, list = this.warnings(a, more); c.font = FONT(8); c.textAlign = 'center'; list.forEach(([t, on, col], i) => { const x = 168 + (i % 2) * 40 - 20, y = 28 + (i >> 1) * 28; c.fillStyle = on ? col : '#12151c'; c.fillRect(x, y, 37, 25); c.strokeStyle = '#3a4152'; c.lineWidth = 1.5; c.strokeRect(x, y, 37, 25); c.fillStyle = on ? '#0a0c12' : '#5a6276'; c.fillText(t, x + 19, y + 16); });
    c.fillStyle = '#080b10'; c.fillRect(772, 26, 118, 62); c.strokeStyle = '#3a4152'; c.strokeRect(772, 26, 118, 62); c.font = FONT(16); c.textAlign = 'left'; c.fillStyle = HAZARD; c.fillText(more.clock || '', 782, 50); c.fillStyle = GREEN; c.fillText(`${String(Math.round(angles(a.q).heading * 180 / Math.PI) % 360).padStart(3, '0')} DEG`, 782, 76);
  }
  warnings(a, more) { return [['STALL', a.stalled, '#ff3346'], ['PULL', more.pullUp, '#ff3346'], ['BRAKE', a.brake > 0, HAZARD], ['FLAPS', a.flap > .05, GREEN], ['GEAR', !a.spec.rotor, a.hurt.gear > .6 ? '#ff3346' : a.gear > .95 ? GREEN : a.gear < .05 ? '#12151c' : HAZARD], ['FUEL', a.fuel < .15, HAZARD], ['HOT', a.heat > .92, '#ff3346'], ['ICE', a.ice > .12, CYAN], ['AUTO', !!a.auto, GREEN], ['WING', a.hurt.left + a.hurt.right > .15, '#ff3346'], ['ENG', a.hurt.engine + a.hurt.engine2 > .3, '#ff3346']]; }
}
// ---------------------------------------------------------------- drawing it all
const insideV = S.HEAD + S.FRAME + `layout(location=0) in vec3 v; layout(location=1) in vec4 n; layout(location=2) in vec4 c; uniform mat4 model; out vec3 pos, loc, nor, tint; flat out int kind;
void main() { loc = v; kind = int(n.w * 127. + .5); pos = (model * vec4(v, 1)).xyz; nor = mat3(model) * n.xyz; tint = c.rgb * c.rgb; gl_Position = view * vec4(pos, 1); }`;
const insideF = S.HEAD + S.FRAME + S.LIGHT + S.HASH + `in vec3 pos, loc, nor, tint; flat in int kind; uniform float open; out vec4 colour;
void main() {
  vec3 n = normalize(nor), v = normalize(pos - eye); if (dot(n, v) > 0.) n = -n; float deep = mix(.3, 1., smoothstep(-.75, -.12, loc.y)), d = max(dot(n, sunDir), 0.) * open * deep * (sunDir.y > .02 ? 1. : .4);
  vec3 c = tint * (around(n) * deep * 1.15 + sunCol * d * .55); if (kind == 6 || kind == 4) { vec3 r = reflect(v, n); c += (kind == 6 ? .35 : .1) * skyAt(vec3(r.x, abs(r.y), r.z)) * deep * pow(1. - max(dot(n, -v), 0.), 2.) + sunCol * pow(max(dot(r, sunDir), 0.), 40.) * .3 * open * deep; }
  if (kind == 7) c = tint * (.5 + night * 1.2); c += tint * vec3(.55, .16, .08) * night * .22; colour = vec4(c, 1);
}`;
const panelV = S.HEAD + S.FRAME + `uniform mat4 model; uniform vec4 at; uniform float face; out vec2 uv; out vec3 nor; void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); vec3 v = vec3(mix(-at.x, at.x, q.x), mix(at.z, at.y, q.y), face); uv = vec2(v.x + .5, (at.w - v.y) / .52); nor = mat3(model) * vec3(0, 0, 1); gl_Position = view * model * vec4(v, 1); }`;
const panelF = S.HEAD + S.FRAME + S.LIGHT + `uniform sampler2D from; in vec2 uv; in vec3 nor; out vec4 colour; void main() { vec3 t = texture(from, uv).rgb; t *= t; float lum = dot(around(nor), vec3(.33)); colour = vec4(t * (around(nor) * 1.7 + sunCol * .12 * max(dot(nor, sunDir), 0.) + .16 + .30 * night) * mix(1., .78, smoothstep(.0, .06, .06 - uv.y)), 1); }`;
export class Cockpit {
  constructor(actors) { this.actors = actors; this.gfx = actors.gfx; this.made = {}; this.panel = new Panel(this.gfx); this.more = {}; this.fresh = false; }
  get(kind) { if (this.made[kind]) return this.made[kind]; const C = CABINS[kind], L = levers(C), g = grip(C), m = q => this.actors.mesh(q); for (const k in L) L[k].mesh = m(L[k].s); return this.made[kind] = { C, shell: m(shell(C)), levers: L, grip: { ...g, mesh: m(g.s) } }; }
  /** Where the levers' knobs are, from the middle of the plane, to find out which one a finger is on. */
  handles(a) { const d = this.get(a.kind), out = []; for (const id in d.levers) { if (this.lacks(a, id)) continue; const l = d.levers[id], t = l.reach(this.value(a, id)), p = l.tip.map((v, i) => v - l.at[i]), c = Math.cos(t), s = Math.sin(t), q = l.axis[0] ? [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c] : [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]; out.push({ id, p: q.map((v, i) => v + l.at[i] + a.spec.eye[i]) }); } return out; }
  lacks(a, id) { return id === 'gear' && !a.spec.folds; }
  value(a, id) { return id === 'power' ? a.throttle : id === 'flaps' ? a.flaps : id === 'gear' ? (a.gearUp ? 0 : 1) : a.brake; }
  draw(M, a, tool) {
    const { gfx } = this, gl = gfx.gl, d = this.get(a.kind), { mul, move, about } = tool, E = mul(M, move(...a.spec.eye)), u = gfx.use('inside', insideV, insideF); gl.uniform1f(u.open, d.C.roof ? .35 : 1); const put = (q, m) => this.actors.put(u, q, m); put(d.shell, E); this.soft ||= {};
    for (const id in d.levers) { if (this.lacks(a, id)) continue; const l = d.levers[id], want = this.value(a, id), v = this.soft[id] = this.soft[id] === undefined ? want : this.soft[id] + (want - this.soft[id]) * .3; put(l.mesh, mul(E, mul(mul(move(...l.at), about(l.axis, l.reach(v))), move(...l.at.map(q => -q))))); }
    const g = d.grip, [x, y] = this.pull ||= [0, 0]; this.pull = [x + (a.surfaces[0] - x) * .4, y + (Math.max(-1, Math.min(1, a.surfaces[1])) - y) * .4]; const turn = g.yoke ? mul(move(0, 0, this.pull[1] * .05), mul(mul(move(...g.at), about([0, 0, 1], -this.pull[0] * 1.1)), move(...g.at.map(v => -v)))) : mul(mul(move(...g.at), mul(about([0, 0, 1], -this.pull[0] * .24), about([1, 0, 0], this.pull[1] * .2))), move(...g.at.map(v => -v))); put(g.mesh, mul(E, turn));
    const tex = this.panel.update(a, d.C, this.more, gfx.time); gfx.bind('from', tex); const p = gfx.use('panel', panelV, panelF); gl.uniformMatrix4fv(p.model, false, E); gl.uniform4f(p.at, d.C.half + .02, TOP - .012, DEEP, TOP - .012); gl.uniform1f(p.face, FACE + .002); gl.bindVertexArray(gfx.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gfx.bind('from', gfx.one); gfx.use('plane', S.planeV, S.planeF);
  }
}
