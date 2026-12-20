// Meltdown: hot potato on a floor that is lava. Rendering, input, sound, menus. Game rules live in logic.js.
import {
  W, H, CELL, SLAB, P, LAVA0, WIN_ROUNDS, ARENA_NAMES, arenaRows, newWorld, worldStep, lavaAt, NONE,
} from './logic.js';

const cv = document.getElementById('screen');
const ctx = cv.getContext('2d');
const FF = "ui-rounded, 'SF Pro Rounded', 'Nunito', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
const rand = (a, b) => a + Math.random() * (b - a);

// ------------------------------------------------------------------ view
const view = { cw: 0, ch: 0, dpr: 1, s: 1, ox: 0, oy: 0, x0: 0, x1: W, y0: 0, y1: H };
let bgCanvas = null;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const cw = Math.round(innerWidth * dpr), ch = Math.round(innerHeight * dpr);
  cv.width = cw; cv.height = ch;
  const s = Math.min(cw / W, ch / H);
  Object.assign(view, { cw, ch, dpr, s, ox: (cw - W * s) / 2, oy: (ch - H * s) * 0.62 });
  view.x0 = -view.ox / s; view.x1 = (cw - view.ox) / s; view.y0 = -view.oy / s; view.y1 = (ch - view.oy) / s;
  bgCanvas = buildBackground();
}
addEventListener('resize', resize);

// ------------------------------------------------------------------ colours
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
function mix(a, b, k) { const A = hexRgb(a), B = hexRgb(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], k))).join(',')})`; }
const PLAYER_COLS = ['#35d8ff', '#ff4fa8', '#8ef04c', '#a98bff'];
const PAL = PLAYER_COLS.map(c => ({ base: c, light: mix(c, '#ffffff', 0.55), dark: mix(c, '#140a1c', 0.55), deep: mix(c, '#140a1c', 0.75), grad: null }));

function rr(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
const glowCache = new Map();
function glowSprite(color) {
  if (glowCache.has(color)) return glowCache.get(color);
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  const [r, gg, b] = hexRgb(color);
  gr.addColorStop(0, `rgba(${r},${gg},${b},1)`); gr.addColorStop(0.25, `rgba(${r},${gg},${b},.55)`);
  gr.addColorStop(0.6, `rgba(${r},${gg},${b},.12)`); gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  glowCache.set(color, c);
  return c;
}
function glow(x, y, r, color, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.drawImage(glowSprite(color), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}
function text(str, x, y, size, fill, { align = 'center', weight = 800, base = 'middle', stroke = null, lw = 0, alpha = 1, spacing = 0 } = {}) {
  ctx.font = `${weight} ${size}px ${FF}`;
  ctx.textAlign = align; ctx.textBaseline = base; ctx.globalAlpha = alpha;
  if ('letterSpacing' in ctx) ctx.letterSpacing = spacing + 'px';
  if (stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.strokeText(str, x, y); }
  ctx.fillStyle = fill; ctx.fillText(str, x, y);
  ctx.globalAlpha = 1;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
}

// ------------------------------------------------------------------ sound (all synthesised)
let ac = null, master = null, noiseBuf = null;
let muted = localStorage.getItem('meltdown-muted') === '1';
function audio() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC(); master = ac.createGain(); master.gain.value = muted ? 0 : 0.55; master.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function setMuted(m) { muted = m; localStorage.setItem('meltdown-muted', m ? '1' : '0'); if (master) master.gain.value = m ? 0 : 0.55; }
function tone(f0, f1, dur, type = 'sine', vol = 0.15, delay = 0) {
  if (!ac || muted) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.05);
}
function noise(dur, vol, type, f0, f1 = f0, delay = 0, q = 1) {
  if (!ac || muted) return;
  const t = ac.currentTime + delay, src = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = noiseBuf; src.loop = true;
  fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(fl).connect(g).connect(master); src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
}
let lastCrackSfx = 0;
const sfx = {
  jump: () => tone(380, 720, 0.12, 'sine', 0.09),
  airJump: () => { tone(560, 1100, 0.13, 'triangle', 0.07); noise(0.12, 0.04, 'highpass', 2500); },
  land: (v) => noise(0.07, Math.min(0.08, v * 0.006), 'lowpass', 900, 300),
  pass: () => { tone(300, 1000, 0.14, 'sawtooth', 0.05); noise(0.16, 0.08, 'bandpass', 900, 3500, 0, 2); },
  give: () => { noise(0.4, 0.06, 'highpass', 3000, 6000); tone(200, 400, 0.25, 'triangle', 0.06); },
  tick: (u) => tone(u === 2 ? 1600 : u === 1 ? 1350 : 1150, u === 2 ? 1500 : 1100, 0.05, 'square', 0.035 + u * 0.015),
  boom: () => { noise(1.1, 0.7, 'lowpass', 2200, 80); tone(120, 35, 0.7, 'sine', 0.55); noise(0.25, 0.25, 'highpass', 1500, 400); },
  sizzle: () => { noise(0.8, 0.22, 'highpass', 2500, 5000); tone(500, 120, 0.4, 'sine', 0.12); },
  plop: () => { noise(0.3, 0.06, 'bandpass', 700, 300, 0, 3); },
  crack: () => { const n = performance.now(); if (n - lastCrackSfx < 120) return; lastCrackSfx = n; noise(0.12, 0.07, 'bandpass', 1800, 900, 0, 4); },
  count: () => tone(620, 620, 0.16, 'sine', 0.14),
  go: () => { tone(880, 880, 0.12, 'sine', 0.13); tone(1320, 1320, 0.3, 'sine', 0.12, 0.1); },
  roundWin: () => [523, 659, 784].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.1, i * 0.09)),
  champion: () => [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, f * 1.002, 0.3, 'triangle', 0.11, i * 0.11)),
  ui: () => tone(700, 900, 0.06, 'sine', 0.07),
};

// ------------------------------------------------------------------ input
const down = new Set(), pressed = new Set();
const SCHEMES = [
  { name: 'W A S D', join: 'W', l: ['KeyA'], r: ['KeyD'], u: ['KeyW'], d: ['KeyS'] },
  { name: 'Arrow keys', join: '↑', l: ['ArrowLeft'], r: ['ArrowRight'], u: ['ArrowUp'], d: ['ArrowDown'] },
  { name: 'I J K L', join: 'I', l: ['KeyJ'], r: ['KeyL'], u: ['KeyI'], d: ['KeyK'] },
  { name: 'Numpad 8456', join: '8', l: ['Numpad4'], r: ['Numpad6'], u: ['Numpad8'], d: ['Numpad5', 'Numpad2'] },
];
addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'Backspace'].includes(e.code)) e.preventDefault();
  audio();
  if (!e.repeat) pressed.add(e.code);
  down.add(e.code);
});
addEventListener('keyup', e => down.delete(e.code));
addEventListener('blur', () => { down.clear(); if (mode === 'play') mode = 'paused'; });
const held = (l) => l.some(k => down.has(k));
const hit = (...l) => l.some(k => pressed.has(k));

const touch = { l: false, r: false, u: false, d: false, uP: false, dP: false };
for (const btn of document.querySelectorAll('.pad button')) {
  const k = btn.dataset.k;
  const on = e => { e.preventDefault(); audio(); if (!touch[k]) { if (k === 'u') touch.uP = true; if (k === 'd') touch.dP = true; } touch[k] = true; btn.classList.add('on'); };
  const off = e => { e.preventDefault(); touch[k] = false; btn.classList.remove('on'); };
  btn.addEventListener('pointerdown', on); btn.addEventListener('pointerup', off);
  btn.addEventListener('pointercancel', off); btn.addEventListener('pointerleave', off);
}
document.querySelector('#pauseBtn button').addEventListener('pointerdown', e => { e.preventDefault(); if (mode === 'play') { mode = 'paused'; sfx.ui(); } });
function showTouch(game) {
  const t = isTouch && game && slots.some(s => s.type === 'human' && s.ctrl === 'touch');
  document.getElementById('padL').classList.toggle('show', t);
  document.getElementById('padR').classList.toggle('show', t);
  document.getElementById('pauseBtn').classList.toggle('show', isTouch && game);
}

// gamepads: stick or d-pad to move, A to jump, down to drop
const padPrev = [];
function readPads() {
  const out = [];
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (let i = 0; i < 4; i++) {
    const g = pads[i];
    if (!g || !g.connected) { out[i] = null; continue; }
    const bt = (n) => !!(g.buttons[n] && g.buttons[n].pressed);
    const ax = g.axes[0] || 0, ay = g.axes[1] || 0;
    const st = { l: ax < -0.4 || bt(14), r: ax > 0.4 || bt(15), u: bt(0) || bt(12), d: ay > 0.6 || bt(13), b: bt(1), start: bt(9) };
    const pr = padPrev[i] || {};
    st.uP = st.u && !pr.u; st.dP = st.d && !pr.d; st.bP = st.b && !pr.b; st.startP = st.start && !pr.start;
    padPrev[i] = st; out[i] = st;
  }
  return out;
}

let hits = [];   // clickable areas made by the last frame, in world units
cv.addEventListener('pointerdown', e => {
  audio();
  const x = (e.clientX * view.dpr - view.ox) / view.s, y = (e.clientY * view.dpr - view.oy) / view.s;
  for (let i = hits.length - 1; i >= 0; i--) {
    const h = hits[i];
    if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) { h.fn(); sfx.ui(); return; }
  }
});

// ------------------------------------------------------------------ menus and match state
let mode = 'lobby';   // lobby | play | paused | end
const ARENA_CHOICES = [...ARENA_NAMES, 'Random'];
let arenaIdx = clamp(+(localStorage.getItem('meltdown-arena') ?? 0) || 0, 0, ARENA_CHOICES.length - 1);
let slots = isTouch
  ? [{ type: 'human', ctrl: 'touch' }, { type: 'bot' }, { type: 'bot' }, { type: 'empty' }]
  : [{ type: 'human', ctrl: 'key0' }, { type: 'bot' }, { type: 'empty' }, { type: 'empty' }];
let match = null, world = null, champion = null;
let shake = 0, flash = 0, banner = null, lobbyT = 0;
const anim = PLAYER_COLS.map(() => ({ sq: 0, sv: 0, run: 0, blink: 100, lookX: 0, lookY: 0 }));
let particles = [];
const embers = Array.from({ length: 70 }, () => ({ x: rand(-200, W + 200), y: rand(0, H), v: rand(0.4, 1.4), ph: rand(0, 6.28), s: rand(1.2, 3.2) }));
const crust = Array.from({ length: 26 }, () => ({ x: rand(-300, W + 300), d: rand(16, 120), w: rand(30, 110), h: rand(4, 9), sp: rand(-0.25, 0.25) }));

const slotName = (i) => slots[i].type === 'bot' ? `CPU ${i + 1}` : `P${i + 1}`;
const slotCtrlName = (s) => s.ctrl === 'touch' ? 'Touch' : s.ctrl?.startsWith('pad') ? `Gamepad ${+s.ctrl.slice(3) + 1}` : SCHEMES[+s.ctrl.slice(3)].name;
const playerCount = () => slots.filter(s => s.type !== 'empty').length;

function joinHuman(ctrl) {
  if (slots.some(s => s.type === 'human' && s.ctrl === ctrl)) return;
  let i = slots.findIndex(s => s.type === 'empty');
  if (i < 0) i = slots.findIndex(s => s.type === 'bot');
  if (i < 0) return;
  slots[i] = { type: 'human', ctrl }; sfx.ui();
}
function leaveHuman(ctrl) {
  const i = slots.findIndex(s => s.type === 'human' && s.ctrl === ctrl);
  if (i >= 0) { slots[i] = { type: 'empty' }; sfx.ui(); }
}
function addBot() { const i = slots.findIndex(s => s.type === 'empty'); if (i >= 0) { slots[i] = { type: 'bot' }; sfx.ui(); } }
function removeBot() { for (let i = 3; i >= 0; i--) if (slots[i].type === 'bot') { slots[i] = { type: 'empty' }; sfx.ui(); return; } }
function cycleSlot(i) {
  const s = slots[i];
  if (s.type === 'empty') slots[i] = { type: 'bot' };
  else if (s.type === 'bot' && isTouch && !slots.some(q => q.ctrl === 'touch')) slots[i] = { type: 'human', ctrl: 'touch' };
  else slots[i] = { type: 'empty' };
}
function cycleArena(d) { arenaIdx = (arenaIdx + d + ARENA_CHOICES.length) % ARENA_CHOICES.length; localStorage.setItem('meltdown-arena', arenaIdx); }

function startMatch() {
  if (playerCount() < 2) return;
  match = { wins: [0, 0, 0, 0], round: 0, ids: slots.map((s, i) => (s.type === 'empty' ? -1 : i)).filter(i => i >= 0) };
  champion = null;
  startRound();
}
function startRound() {
  match.round++;
  const arena = ARENA_CHOICES[arenaIdx] === 'Random' ? ARENA_NAMES[Math.floor(Math.random() * ARENA_NAMES.length)] : ARENA_CHOICES[arenaIdx];
  world = newWorld(arena, match.ids.map(i => ({ id: i, bot: slots[i].type === 'bot', skill: 1 })));
  particles = []; banner = null; flash = 0; shake = 0;
  for (const a of anim) { a.sq = 0; a.sv = 0; }
  mode = 'play'; showTouch(true);
}
function toLobby() { mode = 'lobby'; world = null; match = null; particles = []; showTouch(false); }

function humanInput(i) {
  const s = slots[i], pads = lastPads;
  if (s.ctrl === 'touch') {
    const inp = { dir: (touch.r ? 1 : 0) - (touch.l ? 1 : 0), jump: touch.u, jumpPressed: touch.uP, down: touch.dP };
    return inp;
  }
  if (s.ctrl.startsWith('pad')) {
    const g = pads[+s.ctrl.slice(3)];
    if (!g) return NONE;
    return { dir: (g.r ? 1 : 0) - (g.l ? 1 : 0), jump: g.u, jumpPressed: g.uP, down: g.dP };
  }
  const k = SCHEMES[+s.ctrl.slice(3)];
  return { dir: (held(k.r) ? 1 : 0) - (held(k.l) ? 1 : 0), jump: held(k.u), jumpPressed: hit(...k.u), down: hit(...k.d) };
}

// ------------------------------------------------------------------ particles
function part(o) { particles.push(Object.assign({ vx: 0, vy: 0, g: 0, drag: 1, life: 30, max: 30, size: 4, rot: 0, vr: 0, add: false, k: 'dot', color: '#fff' }, o)); }
function burst(x, y, n, color, sp = 6, k = 'spark', extra = {}) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2), v = rand(sp * 0.3, sp);
    const life = rand(18, 40);
    part({ k, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, color, add: true, drag: 0.92, g: 0.12, size: rand(2, 4), ...extra });
  }
}
function smoke(x, y, n, color = '#3a2a33', size = 18, spread = 30) {
  for (let i = 0; i < n; i++) {
    const life = rand(40, 80);
    part({ k: 'smoke', x: x + rand(-spread, spread) * 0.4, y: y + rand(-spread, spread) * 0.3, vx: rand(-1.5, 1.5), vy: rand(-2.2, -0.4), drag: 0.96,
           life, max: life, size: rand(size * 0.6, size * 1.2), color });
  }
}
function dust(x, y, n, dir = 0) {
  for (let i = 0; i < n; i++) {
    const life = rand(16, 28);
    part({ k: 'smoke', x: x + rand(-12, 12), y: y - 2, vx: (dir || (Math.random() < 0.5 ? -1 : 1)) * rand(0.6, 2.6), vy: rand(-1.2, -0.2), drag: 0.9,
           life, max: life, size: rand(5, 9), color: '#b8a8c2', alpha: 0.35 });
  }
}
function droplets(x, y, n, power = 9) {
  for (let i = 0; i < n; i++) {
    const life = rand(30, 60);
    part({ k: 'drop', x: x + rand(-14, 14), y, vx: rand(-power * 0.45, power * 0.45), vy: -rand(power * 0.35, power), g: 0.42, life, max: life, size: rand(2.5, 6), color: '#ffb02e', add: true });
  }
}
function ring(x, y, r1, color, life = 24, width = 6) { part({ k: 'ring', x, y, life, max: life, size: r1, color, add: true, width }); }
function chunks(x, y, n, sp = 6) {
  for (let i = 0; i < n; i++) {
    const life = rand(40, 80);
    part({ k: 'chunk', x: x + rand(-20, 20), y: y + rand(-6, 6), vx: rand(-sp, sp), vy: -rand(2, sp + 3), g: 0.45, life, max: life, size: rand(4, 9), rot: rand(0, 6), vr: rand(-0.3, 0.3), color: '#2b2433' });
  }
}
function confetti(n) {
  const cols = ['#ffd34d', '#ff4fa8', '#35d8ff', '#8ef04c', '#ffffff', '#ff8a3d'];
  for (let i = 0; i < n; i++) {
    const life = rand(120, 220);
    part({ k: 'confetti', x: rand(0, W), y: rand(-200, -10), vx: rand(-1.5, 1.5), vy: rand(1, 4), g: 0.04, drag: 0.995, life, max: life, size: rand(7, 13), rot: rand(0, 6), vr: rand(-0.2, 0.2), color: cols[i % cols.length] });
  }
}

function stepParticles() {
  const lavaY = world ? world.lavaY : LAVA0;
  for (const p of particles) {
    p.vx *= p.drag; p.vy = p.vy * p.drag + p.g; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life--;
    if (p.k === 'drop' && p.vy > 0 && p.y > lavaY + 6) p.life = 0;
    if (p.k === 'chunk' && p.y > lavaY + 10) { p.life = 0; }
    if (p.k === 'smoke') p.size *= 1.015;
  }
  particles = particles.filter(p => p.life > 0);
  if (particles.length > 900) particles.splice(0, particles.length - 900);
  for (const e of embers) {
    e.y -= e.v; e.ph += 0.03; e.x += Math.sin(e.ph) * 0.4;
    if (e.y < -60) { e.y = lavaY + rand(0, 30); e.x = rand(view.x0 - 50, view.x1 + 50); }
  }
}

// ------------------------------------------------------------------ world events -> effects and sound
function headPos(p, a = 1) {
  const x = lerp(p.px, p.x, a), y = lerp(p.py, p.y, a), an = anim[p.id];
  return { x, y: y - 44 * (1 + an.sq) - 24 };
}
function handleEvents() {
  for (const e of world.events) {
    switch (e.type) {
      case 'jump': {
        const an = anim[e.p.id]; an.sq = 0.22; an.sv = 0;
        if (e.air) { ring(e.p.x, e.p.y, 26, PAL[e.p.id].base, 16, 4); burst(e.p.x, e.p.y, 6, PAL[e.p.id].light, 3); sfx.airJump(); }
        else { dust(e.p.x, e.p.y, 4); sfx.jump(); }
        break;
      }
      case 'land': {
        const an = anim[e.p.id]; an.sq = -Math.min(0.3, e.v * 0.022); an.sv = 0;
        if (e.v > 8) { dust(e.p.x - 10, e.p.y, 3, -1); dust(e.p.x + 10, e.p.y, 3, 1); }
        sfx.land(e.v);
        break;
      }
      case 'pass': {
        const mx = (e.from.x + e.to.x) / 2, my = (e.from.y + e.to.y) / 2 - 30;
        burst(mx, my, 22, '#ffd34d', 8); ring(mx, my, 70, '#ffd34d', 18, 5);
        anim[e.to.id].sq = -0.25; shake = Math.max(shake, 4);
        sfx.pass();
        break;
      }
      case 'give': { const h = headPos(e.p); ring(h.x, h.y, 60, '#ff7a2e', 24, 6); burst(h.x, h.y, 16, '#ffd34d', 6); sfx.give(); break; }
      case 'tick': sfx.tick(e.urgency); break;
      case 'boom': {
        flash = 1; shake = 24;
        burst(e.x, e.y, 60, '#ffd34d', 16, 'spark', { g: 0.2 });
        burst(e.x, e.y, 30, '#ff5a1f', 10, 'spark');
        ring(e.x, e.y, 260, '#ffb347', 30, 14); ring(e.x, e.y, 150, '#ffffff', 18, 8);
        smoke(e.x, e.y, 26, '#2a1d25', 34, 90);
        chunks(e.x, e.y, 10, 9);
        part({ k: 'glow', x: e.x, y: e.y, life: 26, max: 26, size: 300, color: '#ff8a2e', add: true });
        part({ k: 'ghost', x: e.x, y: e.y + 20, vy: -1.2, life: 90, max: 90, size: 1, color: PAL[e.p.id].base, id: e.p.id });
        sfx.boom();
        break;
      }
      case 'out':
        if (e.why === 'lava') {
          smoke(e.x, e.y - 10, 14, '#d9c9cf', 20, 40); burst(e.x, e.y, 20, '#ffcc4d', 7);
          part({ k: 'ghost', x: e.x, y: e.y - 20, vy: -1.2, life: 90, max: 90, size: 1, color: PAL[e.p.id].base, id: e.p.id });
          shake = Math.max(shake, 8); sfx.sizzle();
        }
        break;
      case 'splash':
        if (e.big) droplets(e.x, world.lavaY, 34, 12);
        else { droplets(e.x, world.lavaY, 12, 7); smoke(e.x, world.lavaY - 5, 4, '#cdb8c0', 14, 30); sfx.plop(); }
        break;
      case 'crack': sfx.crack(); dust(e.b.x + CELL / 2, e.b.y + SLAB, 2); break;
      case 'fall': chunks(e.b.x + CELL / 2, e.b.y + SLAB / 2, 3, 3); break;
      case 'count': if (e.n > 0) sfx.count(); else sfx.go(); break;
      case 'defuse': { const h = headPos(e.p); smoke(h.x, h.y, 8, '#5a4a55', 14, 20); break; }
      case 'roundOver': {
        const wnr = e.winner;
        if (wnr) {
          match.wins[wnr.id]++;
          const champ = match.wins[wnr.id] >= WIN_ROUNDS;
          banner = { text: champ ? `${slotName(wnr.id)} WINS THE MATCH` : `${slotName(wnr.id)} TAKES THE ROUND`, color: PAL[wnr.id].base, t: 0 };
          if (champ) { champion = wnr.id; confetti(160); sfx.champion(); } else sfx.roundWin();
        } else banner = { text: 'NOBODY SURVIVED', color: '#ffb347', t: 0 };
        break;
      }
    }
  }
  world.events.length = 0;
}

// ------------------------------------------------------------------ update (60 steps per second)
let lastPads = [];
function update() {
  lastPads = readPads();
  lobbyT++;
  if (hit('KeyM')) setMuted(!muted);
  const pads = lastPads;
  if (mode === 'lobby') {
    SCHEMES.forEach((k, i) => { if (hit(...k.u)) joinHuman('key' + i); if (hit(...k.d)) leaveHuman('key' + i); });
    pads.forEach((g, i) => { if (!g) return; if (g.uP) joinHuman('pad' + i); if (g.bP) leaveHuman('pad' + i); if (g.startP) startMatch(); });
    if (hit('KeyB')) addBot();
    if (hit('Backspace', 'Delete', 'KeyX')) removeBot();
    if (hit('Tab')) { cycleArena(down.has('ShiftLeft') || down.has('ShiftRight') ? -1 : 1); sfx.ui(); }
    if (hit('Enter', 'Space', 'NumpadEnter')) startMatch();
  } else if (mode === 'paused') {
    if (hit('Escape', 'KeyP', 'Enter') || pads.some(g => g && g.startP)) mode = 'play';
    else if (hit('KeyR')) startMatch();
    else if (hit('KeyQ', 'Backspace')) toLobby();
  } else if (mode === 'end') {
    if (hit('Enter', 'Space') || pads.some(g => g && g.startP)) startMatch();
    else if (hit('Escape', 'Backspace')) toLobby();
  } else if (mode === 'play') {
    if (hit('Escape', 'KeyP') || pads.some(g => g && g.startP)) { mode = 'paused'; pressed.clear(); return; }
    const inputs = [];
    for (const i of match.ids) if (slots[i].type === 'human') inputs[i] = humanInput(i);
    worldStep(world, inputs);
    handleEvents();
    if (world.phase === 'over' && world.phaseT >= (champion != null ? 200 : 170)) {
      if (champion != null) { mode = 'end'; showTouch(false); } else startRound();
    }
  }
  if (mode === 'play' || mode === 'end') {
    // fuse sparks
    const h = world?.bomb.holder;
    if (h && h.alive && world.bomb.fly <= 0) {
      const f = fuseEnd(h);
      part({ k: 'spark', x: f.x, y: f.y, vx: rand(-2.5, 2.5), vy: rand(-3.5, 0.5), g: 0.12, drag: 0.94, life: rand(10, 22), max: 20, size: rand(1.5, 3), color: '#ffd34d', add: true });
    }
    if (world) for (const p of world.players) {
      const an = anim[p.id];
      an.sv += -an.sq * 0.22; an.sv *= 0.72; an.sq += an.sv;
      if (p.ground && Math.abs(p.vx) > 0.8) an.run += Math.abs(p.vx) * 0.05; else an.run *= 0.85;
      if (--an.blink < -8) an.blink = rand(90, 260);
    }
  }
  stepParticles();
  shake *= 0.88; if (shake < 0.3) shake = 0;
  flash *= 0.86;
  if (banner) banner.t++;
  pressed.clear(); touch.uP = false; touch.dP = false;
}

// ------------------------------------------------------------------ background
function buildBackground() {
  const c = document.createElement('canvas'); c.width = view.cw; c.height = view.ch;
  const g = c.getContext('2d');
  g.setTransform(view.s, 0, 0, view.s, view.ox, view.oy);
  const { x0, x1, y0, y1 } = view;
  const sky = g.createLinearGradient(0, y0, 0, y1);
  sky.addColorStop(0, '#0b0510'); sky.addColorStop(0.4, '#22091a'); sky.addColorStop(0.7, '#4a1019'); sky.addColorStop(1, '#7a210e');
  g.fillStyle = sky; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 160; i++) {
    const x = lerp(x0, x1, rnd()), y = lerp(y0, 420, rnd() ** 1.4), r = rnd() * 1.4 + 0.3;
    g.globalAlpha = (1 - (y - y0) / (420 - y0)) * (0.3 + rnd() * 0.6);
    g.fillStyle = '#fff1e6'; g.beginPath(); g.arc(x, y, r, 0, 6.29); g.fill();
  }
  g.globalAlpha = 1;
  const heat = g.createRadialGradient(800, 980, 50, 800, 980, 1100);
  heat.addColorStop(0, 'rgba(255,110,30,.45)'); heat.addColorStop(0.5, 'rgba(200,50,20,.15)'); heat.addColorStop(1, 'rgba(120,20,20,0)');
  g.fillStyle = heat; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  // volcano
  const vx = 1210, vy = 395;
  g.beginPath(); g.moveTo(vx - 520, 860); g.quadraticCurveTo(vx - 160, 520, vx - 70, vy); g.lineTo(vx + 70, vy + 6);
  g.quadraticCurveTo(vx + 170, 520, vx + 560, 860); g.closePath();
  const vg = g.createLinearGradient(0, vy, 0, 860); vg.addColorStop(0, '#3a1222'); vg.addColorStop(1, '#1d0a14');
  g.fillStyle = vg; g.fill();
  const cr = g.createRadialGradient(vx, vy, 4, vx, vy, 220);
  cr.addColorStop(0, 'rgba(255,170,60,.85)'); cr.addColorStop(0.2, 'rgba(255,90,30,.35)'); cr.addColorStop(1, 'rgba(255,60,20,0)');
  g.fillStyle = cr; g.fillRect(vx - 230, vy - 230, 460, 460);
  g.strokeStyle = 'rgba(255,110,40,.16)'; g.lineWidth = 7; g.lineCap = 'round';
  for (const [dx, len] of [[-30, 150], [12, 210], [44, 120]]) {
    g.beginPath(); g.moveTo(vx + dx * 0.5, vy + 4); g.quadraticCurveTo(vx + dx * 1.6, vy + len * 0.5, vx + dx * 2.6, vy + len); g.stroke();
  }
  // ridges
  const ridge = (base, amp, f, color, rim) => {
    g.beginPath(); g.moveTo(x0, y1);
    for (let x = x0; x <= x1 + 20; x += 20) {
      const y = base - amp * (0.55 * Math.sin(x * f + 1.3) + 0.3 * Math.sin(x * f * 2.7 + 0.4) + 0.15 * Math.sin(x * f * 6.1));
      g.lineTo(x, y);
    }
    g.lineTo(x1 + 20, y1); g.closePath(); g.fillStyle = color; g.fill();
    if (rim) { g.strokeStyle = rim; g.lineWidth = 2; g.stroke(); }
  };
  ridge(700, 110, 0.0042, '#260c19', 'rgba(255,110,60,.12)');
  ridge(790, 80, 0.0071, '#16070f', 'rgba(255,120,60,.22)');
  return c;
}

// ------------------------------------------------------------------ drawing the world
let slabGrad, slabUnder, botGrad;
function makeGrads() {
  slabGrad = ctx.createLinearGradient(0, 0, 0, SLAB);
  slabGrad.addColorStop(0, '#5a5068'); slabGrad.addColorStop(0.18, '#3d3549'); slabGrad.addColorStop(1, '#1d1824');
  slabUnder = ctx.createLinearGradient(0, SLAB - 14, 0, SLAB);
  slabUnder.addColorStop(0, 'rgba(255,110,40,0)'); slabUnder.addColorStop(1, 'rgba(255,120,40,.85)');
  botGrad = ctx.createRadialGradient(-6, -7, 1, 0, 0, 19);
  botGrad.addColorStop(0, '#77708a'); botGrad.addColorStop(0.45, '#2c2635'); botGrad.addColorStop(1, '#100c15');
  for (const p of PAL) {
    p.grad = ctx.createRadialGradient(-9, -33, 2, -2, -24, 34);
    p.grad.addColorStop(0, p.light); p.grad.addColorStop(0.45, p.base); p.grad.addColorStop(1, p.dark);
  }
}
function hash(n) { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4); n = Math.imul(n, 0x27d4eb2d); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; }
function cracksFor(b) {
  if (b.cracks) return b.cracks;
  const out = [], cx = 12 + hash(b.id * 3 + 1) * 26, cy = 6 + hash(b.id * 7) * 12;
  for (let k = 0; k < 3; k++) {
    let a = hash(b.id * 11 + k) * 6.28, x = cx, y = cy; const pts = [[x, y]];
    for (let s = 0; s < 4; s++) { a += (hash(b.id * 13 + k * 5 + s) - 0.5) * 1.2; x += Math.cos(a) * 7; y += Math.sin(a) * 4; pts.push([clamp(x, 4, CELL - 4), clamp(y, 2, SLAB - 2)]); }
    out.push(pts);
  }
  return (b.cracks = out);
}
function drawSlab(b, a, lavaY, t) {
  const x = lerp(b.px, b.x, a), y = lerp(b.py, b.y, a);
  let sx = 0, sy = 0, k = 0;
  if (b.state === 1) { k = 1 - b.t / b.max; sx = Math.sin(t * 1.9 + b.id) * k * 2.6; sy = Math.cos(t * 2.3 + b.id) * k * 1.4; }
  ctx.save();
  ctx.translate(x + CELL / 2 + sx, y + SLAB / 2 + sy);
  if (b.rot) ctx.rotate(b.rot);
  ctx.translate(-CELL / 2, -SLAB / 2);
  rr(1.5, 0, CELL - 3, SLAB, 8); ctx.fillStyle = slabGrad; ctx.fill();
  const near = clamp(1 - (lavaY - y) / 520, 0, 1);
  ctx.globalAlpha = 0.25 + near * 0.6; ctx.fillStyle = slabUnder; ctx.fill(); ctx.globalAlpha = 1;
  rr(6, 1.5, CELL - 12, 3.5, 2); ctx.fillStyle = 'rgba(205,190,230,.42)'; ctx.fill();
  ctx.fillStyle = 'rgba(15,10,20,.5)';
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(8 + hash(b.id * 5 + i) * 34, 10 + hash(b.id * 9 + i) * 11, 1.4, 0, 6.29); ctx.fill(); }
  const heat = b.state === 0 ? b.heat / 170 : 1;
  if (heat > 0.02) {
    rr(1.5, 0, CELL - 3, SLAB, 8);
    ctx.globalAlpha = heat * 0.45; ctx.fillStyle = '#ff5a1f'; ctx.fill(); ctx.globalAlpha = 1;
  }
  if (b.state >= 1 || heat > 0.55) {
    const kk = b.state >= 1 ? 0.5 + k * 0.5 : (heat - 0.55) * 1.2;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const pass of [0, 1]) {
      ctx.strokeStyle = pass ? '#fff0a8' : 'rgba(255,110,30,.6)';
      ctx.lineWidth = pass ? 1 + kk * 1.2 : 3 + kk * 4;
      for (const pts of cracksFor(b)) {
        ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
        const n = Math.max(2, Math.ceil(pts.length * clamp(kk + 0.2, 0, 1)));
        for (let i = 1; i < n; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

function fuseCurve(k) { // bomb-local fuse point along a curve, k in 0..1
  const x0 = 6, y0 = -21, cx = 20, cy = -40, x1 = 28, y1 = -26;
  const u = 1 - k;
  return { x: u * u * x0 + 2 * u * k * cx + k * k * x1, y: u * u * y0 + 2 * u * k * cy + k * k * y1 };
}
function bombPos(h, a = 1) {
  const bomb = world.bomb, hp = headPos(h, a);
  hp.y += Math.sin(lobbyT * 0.12) * 2;
  if (bomb.fly > 0 && bomb.from) {
    const k = 1 - (bomb.fly - a) / 10, kk = clamp(k, 0, 1);
    return { x: lerp(bomb.from.x, hp.x, kk), y: lerp(bomb.from.y - 68, hp.y, kk) - Math.sin(kk * Math.PI) * 70 };
  }
  return hp;
}
function fuseEnd(h) {
  const b = bombPos(h), f = fuseCurve(clamp(world.bomb.t / world.bomb.max, 0, 1));
  return { x: b.x + f.x, y: b.y + f.y };
}
function drawBomb(x, y, frac, t) {
  ctx.save(); ctx.translate(x, y);
  const urgent = frac < 0.22;
  const pulse = urgent ? (Math.sin(t * (0.25 + (0.22 - frac) * 2.2)) * 0.5 + 0.5) : 0;
  ctx.globalCompositeOperation = 'lighter';
  glow(0, 0, 46 + pulse * 30, urgent ? '#ff3b1f' : '#ff8a2e', 0.35 + pulse * 0.5);
  ctx.globalCompositeOperation = 'source-over';
  ctx.beginPath(); ctx.arc(0, 0, 19, 0, 6.29); ctx.fillStyle = botGrad; ctx.fill();
  if (pulse > 0) { ctx.globalAlpha = pulse * 0.7; ctx.fillStyle = '#ff2a12'; ctx.fill(); ctx.globalAlpha = 1; }
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(-7, -8, 5, 3, -0.7, 0, 6.29); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill();
  ctx.save(); ctx.rotate(0.35); rr(-6, -25, 12, 8, 2.5); ctx.fillStyle = '#4b4456'; ctx.fill(); ctx.restore();
  if (frac > 0.005) {
    ctx.beginPath();
    for (let i = 0; i <= 12; i++) { const p = fuseCurve(frac * i / 12); i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); }
    ctx.strokeStyle = '#d9c29a'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.stroke();
  }
  const e = fuseCurve(frac);
  ctx.globalCompositeOperation = 'lighter';
  glow(e.x, e.y, 16 + Math.random() * 6, '#ffcc4d', 0.9);
  glow(e.x, e.y, 5, '#ffffff', 1);
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();
}

function drawBlob(p, x, y, an, opts = {}) {
  const pal = PAL[p.id], face = p.face || 1;
  const sy = 1 + an.sq, sx = 1 - an.sq * 0.7;
  const onG = opts.ground ?? p.ground;
  const lean = clamp((p.vx || 0) * 0.022, -0.14, 0.14);
  if (onG && !opts.noShadow) { ctx.beginPath(); ctx.ellipse(x, y + 1, 21 * sx, 4.5, 0, 0, 6.29); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fill(); }
  ctx.save(); ctx.translate(x, y); ctx.rotate(lean);
  // feet
  const step = onG ? Math.sin(an.run) * 5 : 0, lift = onG ? 0 : 4;
  ctx.fillStyle = pal.deep;
  ctx.beginPath(); ctx.ellipse(-9 + step, -3 - lift - Math.max(0, Math.sin(an.run)) * 3, 7, 4.5, 0, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.ellipse(9 - step, -3 - lift - Math.max(0, -Math.sin(an.run)) * 3, 7, 4.5, 0, 0, 6.29); ctx.fill();
  const bob = onG ? Math.abs(Math.sin(an.run)) * 2.5 : 0;
  ctx.translate(0, -3 - bob);
  ctx.scale(sx, sy);
  // body
  rr(-20, -41, 40, 40, 17);
  ctx.fillStyle = pal.grad; ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = pal.deep; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(-9, -32, 6.5, 3.8, -0.6, 0, 6.29); ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fill();
  // face
  const ex = face * 4.5, ey = -25;
  const blink = an.blink < 0 ? 0.12 : 1;
  const holder = opts.holder;
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(ex + s * 8, ey, 6, 7.5 * blink, 0, 0, 6.29); ctx.fillStyle = '#fff'; ctx.fill();
    if (blink > 0.5) {
      ctx.beginPath(); ctx.arc(ex + s * 8 + an.lookX * 2.6, ey + an.lookY * 3, holder ? 2.6 : 3.4, 0, 6.29); ctx.fillStyle = '#17111d'; ctx.fill();
    }
  }
  ctx.strokeStyle = pal.deep; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  if (holder) {
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(ex + s * 3, ey - 10); ctx.lineTo(ex + s * 12, ey - 13); ctx.stroke(); }
    ctx.beginPath(); ctx.ellipse(ex, -12, 3.5, 4 + Math.sin(lobbyT * 0.5) * 0.8, 0, 0, 6.29); ctx.fillStyle = pal.deep; ctx.fill();
  } else {
    ctx.beginPath(); ctx.arc(ex, -15, 4, 0.2, Math.PI - 0.2); ctx.stroke();
  }
  ctx.restore();
  if (p.stun > 0) {
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const a = lobbyT * 0.2 + i * 2.09;
      glow(x + Math.cos(a) * 18, y - 52 + Math.sin(a) * 5, 7, '#ffe066', 0.9);
    }
    ctx.globalCompositeOperation = 'source-over';
  }
}

function drawLava(t, lavaY) {
  const { x0, x1, y1 } = view;
  const wy = (x) => lavaY + 7 * Math.sin(x * 0.011 + t * 0.035) + 4 * Math.sin(x * 0.029 - t * 0.05) + 2.5 * Math.sin(x * 0.053 + t * 0.08);
  ctx.globalCompositeOperation = 'lighter';
  const hg = ctx.createLinearGradient(0, lavaY - 240, 0, lavaY);
  hg.addColorStop(0, 'rgba(255,90,20,0)'); hg.addColorStop(1, 'rgba(255,110,30,.32)');
  ctx.fillStyle = hg; ctx.fillRect(x0, lavaY - 240, x1 - x0, 240);
  ctx.globalCompositeOperation = 'source-over';
  ctx.beginPath();
  const xs = Math.floor(x0 / 16) * 16 - 16;
  ctx.moveTo(xs, wy(xs));
  for (let x = xs + 16; x <= x1 + 16; x += 16) ctx.lineTo(x, wy(x));
  const surface = new Path2D(); surface.moveTo(xs, wy(xs)); for (let x = xs + 16; x <= x1 + 16; x += 16) surface.lineTo(x, wy(x));
  ctx.lineTo(x1 + 16, y1 + 10); ctx.lineTo(xs, y1 + 10); ctx.closePath();
  const lg = ctx.createLinearGradient(0, lavaY - 12, 0, Math.max(lavaY + 240, y1));
  lg.addColorStop(0, '#fff2a6'); lg.addColorStop(0.06, '#ffc23a'); lg.addColorStop(0.22, '#ff6a14'); lg.addColorStop(0.6, '#b0200b'); lg.addColorStop(1, '#4e0b07');
  ctx.fillStyle = lg; ctx.fill();
  ctx.save(); ctx.clip();
  const span = (x1 - x0) + 600;
  for (const c of crust) {
    const cx = ((c.x + t * c.sp - x0 + 300) % span + span) % span + x0 - 300;
    const cy = wy(cx) + c.d;
    ctx.beginPath(); ctx.ellipse(cx, cy, c.w, c.h, 0, 0, 6.29);
    ctx.fillStyle = c.d < 40 ? 'rgba(150,30,8,.28)' : 'rgba(90,10,5,.3)'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + c.w * 0.3, cy - c.h * 0.6, c.w * 0.4, 1.6, 0, 0, 6.29);
    ctx.fillStyle = 'rgba(255,235,160,.25)'; ctx.fill();
  }
  ctx.restore();
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(255,150,50,.35)'; ctx.lineWidth = 16; ctx.stroke(surface);
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = 'rgba(255,248,205,.95)'; ctx.lineWidth = 3.5; ctx.stroke(surface);
  // bubbles
  for (let i = 0; i < 9; i++) {
    const per = 90 + i * 17, ph = (t + i * 37) % per, k = ph / per;
    const bx = x0 + ((hash(i * 31 + Math.floor((t + i * 37) / per)) * (x1 - x0)));
    const r = Math.sin(k * Math.PI) * (5 + (i % 3) * 3);
    if (r < 0.5) continue;
    const by = wy(bx) - r * 0.4;
    ctx.beginPath(); ctx.arc(bx, by, r, Math.PI, 0); ctx.fillStyle = '#ffd25a'; ctx.fill();
    ctx.beginPath(); ctx.arc(bx - r * 0.35, by - r * 0.4, r * 0.28, 0, 6.29); ctx.fillStyle = 'rgba(255,255,230,.8)'; ctx.fill();
  }
}

function drawParticles(additive) {
  if (additive) ctx.globalCompositeOperation = 'lighter';
  for (const p of particles) {
    if (p.add !== additive) continue;
    const k = p.life / p.max;
    switch (p.k) {
      case 'spark': {
        ctx.strokeStyle = p.color; ctx.globalAlpha = k; ctx.lineWidth = p.size; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 2.2, p.y - p.vy * 2.2); ctx.stroke();
        break;
      }
      case 'drop': glow(p.x, p.y, p.size * 2.4, '#ff8a2e', k); ctx.globalAlpha = k; ctx.fillStyle = '#ffe08a'; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.6, 0, 6.29); ctx.fill(); break;
      case 'glow': glow(p.x, p.y, p.size * (1.2 - k * 0.4), p.color, k); break;
      case 'ring': {
        const r = p.size * (1 - k * k);
        ctx.strokeStyle = p.color; ctx.globalAlpha = k; ctx.lineWidth = p.width * k + 1;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 6.29); ctx.stroke();
        break;
      }
      case 'smoke': {
        ctx.globalAlpha = (p.alpha ?? 0.55) * Math.min(1, k * 1.6) * Math.min(1, (1 - k) * 8);
        ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 6.29); ctx.fill();
        break;
      }
      case 'chunk': {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = Math.min(1, k * 3);
        ctx.fillStyle = p.color; ctx.beginPath(); ctx.moveTo(-p.size, -p.size * 0.4); ctx.lineTo(p.size * 0.2, -p.size * 0.8);
        ctx.lineTo(p.size, p.size * 0.3); ctx.lineTo(-p.size * 0.3, p.size * 0.7); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,120,40,.6)'; ctx.fillRect(-p.size * 0.3, p.size * 0.2, p.size * 0.9, 1.5);
        ctx.restore();
        break;
      }
      case 'confetti': {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = Math.min(1, k * 4);
        ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2 * Math.abs(Math.cos(p.rot * 3)) + 1);
        ctx.restore();
        break;
      }
      case 'ghost': {
        ctx.save(); ctx.globalAlpha = k * 0.6; ctx.translate(p.x + Math.sin(p.life * 0.15) * 6, p.y);
        rr(-14, -30, 28, 30, 13); ctx.fillStyle = p.color; ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.ellipse(-5, -19, 3, 4, 0, 0, 6.29); ctx.ellipse(5, -19, 3, 4, 0, 0, 6.29); ctx.fill();
        ctx.restore();
        break;
      }
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

function drawEmbers(lavaY) {
  ctx.globalCompositeOperation = 'lighter';
  for (const e of embers) {
    const k = clamp((e.y + 60) / (lavaY + 60), 0, 1);
    glow(e.x, e.y, e.s * 3.2, '#ff7a2e', 0.25 + k * 0.6);
  }
  ctx.globalCompositeOperation = 'source-over';
}

// ------------------------------------------------------------------ HUD and overlays
function pill(x, y, w, h, fill = 'rgba(20,8,18,.62)', stroke = 'rgba(255,255,255,.14)') {
  rr(x, y, w, h, h / 2); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = stroke; ctx.stroke();
}
function panel(x, y, w, h, r = 22) {
  rr(x, y, w, h, r);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(46,22,40,.78)'); g.addColorStop(1, 'rgba(20,8,18,.82)');
  ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,220,200,.16)'; ctx.stroke();
}
function button(x, y, w, h, label, fn, { primary = false, size = 30, enabled = true } = {}) {
  rr(x, y, w, h, h / 2);
  if (primary && enabled) {
    const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#ffcf4a'); g.addColorStop(1, '#ff6a1f');
    ctx.fillStyle = g; ctx.fill();
    ctx.globalCompositeOperation = 'lighter'; glow(x + w / 2, y + h / 2, w * 0.55, '#ff7a2e', 0.18 + Math.sin(lobbyT * 0.06) * 0.06); ctx.globalCompositeOperation = 'source-over';
    rr(x + 3, y + 3, w - 6, h * 0.42, h / 2); ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fill();
    text(label, x + w / 2, y + h / 2 + 1, size, '#3a0d06', { weight: 900, spacing: 2 });
  } else {
    ctx.fillStyle = enabled ? 'rgba(255,255,255,.1)' : 'rgba(255,255,255,.04)'; ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.stroke();
    text(label, x + w / 2, y + h / 2 + 1, size, enabled ? '#fff' : 'rgba(255,255,255,.35)', { weight: 800 });
  }
  if (enabled) hits.push({ x, y, w, h, fn });
}

function drawHud() {
  const ids = match.ids, cw = 204, gap = 14, tw = ids.length * cw + (ids.length - 1) * gap;
  let x = W / 2 - tw / 2;
  for (const id of ids) {
    const p = world.players.find(q => q.id === id), pal = PAL[id];
    const alive = p.alive;
    ctx.globalAlpha = alive ? 1 : 0.45;
    pill(x, 16, cw, 52);
    ctx.beginPath(); ctx.arc(x + 26, 42, 15, 0, 6.29); ctx.fillStyle = pal.base; ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(x + 21, 40, 3, 4, 0, 0, 6.29); ctx.ellipse(x + 31, 40, 3, 4, 0, 0, 6.29); ctx.fill();
    text(slotName(id), x + 50, 43, 22, '#fff', { align: 'left', weight: 800 });
    for (let k = 0; k < WIN_ROUNDS; k++) {
      ctx.beginPath(); ctx.arc(x + 136 + k * 20, 42, 7, 0, 6.29);
      if (k < match.wins[id]) { ctx.fillStyle = '#ffd34d'; ctx.fill(); }
      else { ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.stroke(); }
    }
    if (!alive) { ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + 18, 34); ctx.lineTo(x + 34, 50); ctx.moveTo(x + 34, 34); ctx.lineTo(x + 18, 50); ctx.stroke(); }
    ctx.globalAlpha = 1;
    if (world.bomb.holder === p) { ctx.globalCompositeOperation = 'lighter'; glow(x + cw - 6, 22, 14, '#ffb02e', 0.9); ctx.globalCompositeOperation = 'source-over'; }
    x += cw + gap;
  }
  text(`ROUND ${match.round}`, 30, 42, 22, 'rgba(255,255,255,.75)', { align: 'left', weight: 800, spacing: 2 });
  if (world.t > 40 * 60 - 180 && world.t < 40 * 60 + 120 && world.phase === 'live') {
    const a = Math.sin(world.t * 0.15) * 0.3 + 0.7;
    text('THE LAVA IS RISING', W / 2, 108, 30, '#ffb347', { weight: 900, alpha: a, spacing: 3, stroke: 'rgba(40,5,5,.7)', lw: 6 });
  }
}

function bigText(str, y, size, colTop, colBot, scale = 1, alpha = 1) {
  ctx.save(); ctx.translate(W / 2, y); ctx.scale(scale, scale);
  ctx.font = `900 ${size}px ${FF}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.globalAlpha = alpha;
  if ('letterSpacing' in ctx) ctx.letterSpacing = size * 0.04 + 'px';
  ctx.lineJoin = 'round'; ctx.lineWidth = size * 0.09; ctx.strokeStyle = 'rgba(30,4,8,.75)'; ctx.strokeText(str, 0, 0);
  const g = ctx.createLinearGradient(0, -size / 2, 0, size / 2); g.addColorStop(0, colTop); g.addColorStop(1, colBot);
  ctx.fillStyle = g; ctx.fillText(str, 0, 0);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.restore();
}
function drawCountdown() {
  if (world.phase === 'count') {
    const n = 3 - Math.floor(world.phaseT / 60), k = (world.phaseT % 60) / 60;
    const sc = 1 + Math.pow(1 - k, 4) * 0.8;
    bigText(String(n), 430, 220, '#fff6c8', '#ff8a2e', sc, k < 0.8 ? 1 : 1 - (k - 0.8) * 3);
    text(`ROUND ${match.round}  ·  ${world.arena.toUpperCase()}`, W / 2, 102, 28, '#fff', { weight: 800, spacing: 4, stroke: 'rgba(30,4,8,.6)', lw: 6 });
    if (match.round === 1) text('Touch someone to pass the bomb. Stay off the lava.', W / 2, 138, 22, 'rgba(255,235,220,.85)', { weight: 600, stroke: 'rgba(30,4,8,.6)', lw: 5 });
    // name tags
    for (const p of world.players) {
      const hp = headPos(p);
      text(slotName(p.id), hp.x, hp.y - 4, 22, PAL[p.id].light, { weight: 900, stroke: 'rgba(20,6,14,.8)', lw: 5 });
    }
  } else if (world.phase === 'live' && world.phaseT < 45) {
    const k = world.phaseT / 45;
    bigText('GO!', 430, 220, '#fff6c8', '#ff8a2e', 1 + k * 0.4, 1 - k);
  }
}
function drawBanner() {
  if (!banner) return;
  const k = clamp(banner.t / 18, 0, 1), e = 1 - Math.pow(1 - k, 3);
  const y = 400;
  ctx.save(); ctx.globalAlpha = e;
  const w = 1100 * (0.7 + 0.3 * e);
  const g = ctx.createLinearGradient(W / 2 - w / 2, 0, W / 2 + w / 2, 0);
  g.addColorStop(0, 'rgba(20,6,14,0)'); g.addColorStop(0.2, 'rgba(20,6,14,.75)'); g.addColorStop(0.8, 'rgba(20,6,14,.75)'); g.addColorStop(1, 'rgba(20,6,14,0)');
  ctx.fillStyle = g; ctx.fillRect(W / 2 - w / 2, y - 60, w, 120);
  ctx.restore();
  bigText(banner.text, y, 68, '#ffffff', banner.color, 0.85 + 0.15 * e, e);
}

function drawPause() {
  ctx.fillStyle = 'rgba(10,3,8,.6)'; ctx.fillRect(view.x0, view.y0, view.x1 - view.x0, view.y1 - view.y0);
  panel(W / 2 - 260, 250, 520, 400, 30);
  bigText('PAUSED', 330, 64, '#fff6c8', '#ff8a2e');
  button(W / 2 - 180, 400, 360, 64, 'Resume', () => { mode = 'play'; }, { primary: true, size: 28 });
  button(W / 2 - 180, 480, 360, 56, 'Restart match', () => startMatch(), { size: 24 });
  button(W / 2 - 180, 552, 360, 56, 'Back to lobby', () => toLobby(), { size: 24 });
  if (!isTouch) text('Esc resume  ·  R restart  ·  Q lobby  ·  M sound', W / 2, 690, 20, 'rgba(255,255,255,.55)', { weight: 600 });
}
function drawEnd() {
  const id = champion, pal = PAL[id];
  ctx.fillStyle = 'rgba(10,3,8,.45)'; ctx.fillRect(view.x0, view.y0, view.x1 - view.x0, view.y1 - view.y0);
  ctx.globalCompositeOperation = 'lighter'; glow(W / 2, 330, 260, pal.base, 0.35); ctx.globalCompositeOperation = 'source-over';
  const an = anim[id];
  an.lookX = Math.sin(lobbyT * 0.03); an.lookY = -0.3;
  ctx.save(); ctx.translate(W / 2, 400 - Math.abs(Math.sin(lobbyT * 0.08)) * 30); ctx.scale(2.6, 2.6);
  drawBlob({ id, face: 1, vx: 0 }, 0, 0, an, { ground: true, noShadow: true });
  ctx.restore();
  bigText(`${slotName(id)} WINS!`, 520, 96, '#ffffff', pal.base);
  const ids = match.ids;
  text(ids.map(i => `${slotName(i)} ${match.wins[i]}`).join('     '), W / 2, 596, 26, 'rgba(255,255,255,.8)', { weight: 700 });
  button(W / 2 - 290, 650, 280, 70, 'Rematch', () => startMatch(), { primary: true });
  button(W / 2 + 10, 650, 280, 70, 'Lobby', () => toLobby());
  if (!isTouch) text('Enter rematch  ·  Esc lobby', W / 2, 760, 20, 'rgba(255,255,255,.55)', { weight: 600 });
}

// ------------------------------------------------------------------ lobby
const DECOR = [
  { x: 40, y: 700, n: 3, ph: 0 }, { x: 1410, y: 690, n: 3, ph: 2 }, { x: 150, y: 590, n: 2, ph: 4 }, { x: 1350, y: 575, n: 2, ph: 1 },
];
function drawLobby(t) {
  for (const d of DECOR) {
    const y = d.y + Math.sin(t * 0.02 + d.ph) * 6;
    for (let i = 0; i < d.n; i++) drawSlab({ id: i + d.ph * 10, px: d.x + i * CELL, x: d.x + i * CELL, py: y, y, state: 0, heat: 0, rot: Math.sin(t * 0.015 + d.ph) * 0.02 }, 1, LAVA0, t);
  }
  drawLava(t, LAVA0);
  drawParticles(true);
  // title
  const ty = 128 + Math.sin(t * 0.03) * 4;
  ctx.globalCompositeOperation = 'lighter'; glow(W / 2, ty, 420, '#ff6a1f', 0.22); ctx.globalCompositeOperation = 'source-over';
  bigText('MELTDOWN', ty, 132, '#fff3b0', '#ff5a1f');
  text('Pass the bomb. Don’t touch the lava.', W / 2, 222, 28, 'rgba(255,236,222,.85)', { weight: 600 });
  // player cards
  const cw = 300, ch = 270, gap = 26, sx = W / 2 - (4 * cw + 3 * gap) / 2, cy = 268;
  slots.forEach((s, i) => {
    const x = sx + i * (cw + gap), pal = PAL[i];
    panel(x, cy, cw, ch, 26);
    if (s.type !== 'empty') {
      rr(x, cy, cw, 6, 3); ctx.fillStyle = pal.base; ctx.fill();
      ctx.globalCompositeOperation = 'lighter'; glow(x + cw / 2, cy + 120, 120, pal.base, 0.16); ctx.globalCompositeOperation = 'source-over';
      const an = anim[i];
      an.lookX = Math.sin(t * 0.02 + i) * 0.8; an.lookY = Math.cos(t * 0.017 + i * 2) * 0.4;
      if (--an.blink < -8) an.blink = rand(90, 260);
      an.sv += -an.sq * 0.22; an.sv *= 0.72; an.sq += an.sv;
      if ((t + i * 40) % 160 === 0) an.sq = 0.2;
      ctx.save(); ctx.translate(x + cw / 2, cy + 168); ctx.scale(2.3, 2.3);
      drawBlob({ id: i, face: i % 2 ? -1 : 1, vx: 0 }, 0, 0, an, { ground: true });
      ctx.restore();
      text(s.type === 'bot' ? `CPU ${i + 1}` : `PLAYER ${i + 1}`, x + cw / 2, cy + 206, 28, '#fff', { weight: 900, spacing: 2 });
      text(s.type === 'bot' ? 'Computer player' : slotCtrlName(s), x + cw / 2, cy + 236, 22, pal.light, { weight: 700 });
    } else {
      rr(x + 20, cy + 20, cw - 40, ch - 40, 20);
      ctx.setLineDash([10, 10]); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.stroke(); ctx.setLineDash([]);
      text('+', x + cw / 2, cy + 100, 64, 'rgba(255,255,255,.4)', { weight: 300 });
      text(isTouch ? 'Tap to add a CPU' : 'Press your jump key', x + cw / 2, cy + 168, 22, 'rgba(255,255,255,.7)', { weight: 700 });
      text(isTouch ? '' : 'or click to add a CPU', x + cw / 2, cy + 198, 20, 'rgba(255,255,255,.45)', { weight: 600 });
    }
    hits.push({ x, y: cy, w: cw, h: ch, fn: () => cycleSlot(i) });
  });
  // arena picker
  const ay = 566, aw = 520, ax = W / 2 - aw / 2;
  panel(ax, ay, aw, 92, 46);
  button(ax + 12, ay + 14, 64, 64, '‹', () => cycleArena(-1), { size: 44 });
  button(ax + aw - 76, ay + 14, 64, 64, '›', () => cycleArena(1), { size: 44 });
  const an = ARENA_CHOICES[arenaIdx];
  text('ARENA', ax + 110, ay + 30, 16, 'rgba(255,255,255,.5)', { align: 'left', weight: 800, spacing: 3 });
  text(an, ax + 110, ay + 62, 32, '#fff', { align: 'left', weight: 900 });
  // mini preview
  const px = ax + 300, py = ay + 18, pw = 130, ph = 56;
  rr(px, py, pw, ph, 10); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fill();
  if (an !== 'Random') {
    const rows = arenaRows(an), cs = pw / 32;
    ctx.fillStyle = '#c8b9d8';
    rows.forEach((row, r) => [...row].forEach((ch2, c) => { if (ch2 !== '.') ctx.fillRect(px + c * cs, py + r * (ph / 18) - 2, cs - 0.6, 2.2); }));
    ctx.fillStyle = '#ff7a2e'; ctx.fillRect(px, py + ph - 5, pw, 5);
  } else text('?', px + pw / 2, py + ph / 2 + 2, 36, 'rgba(255,255,255,.6)', { weight: 900 });
  // start
  const ok = playerCount() >= 2;
  button(W / 2 - 170, 690, 340, 84, 'START', () => startMatch(), { primary: true, size: 38, enabled: ok });
  const help = isTouch
    ? 'Tap a card to add or remove a CPU  ·  first to 3 rounds wins'
    : 'Join with W · ↑ · I · Num 8 · gamepad A    B add CPU    X remove CPU    Tab arena    Enter start    M sound';
  text(ok ? help : 'Add at least one more player or CPU to start', W / 2, 800, 20, ok ? 'rgba(255,255,255,.6)' : '#ffb347', { weight: 600 });
  // sound toggle
  button(W - 96, 22, 70, 56, muted ? '🔇' : '🔊', () => setMuted(!muted), { size: 26 });
}

// ------------------------------------------------------------------ main render
function render(a) {
  hits = [];
  if (!slabGrad) makeGrads();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(bgCanvas, 0, 0);
  const sx = shake ? (Math.random() - 0.5) * shake : 0, sy = shake ? (Math.random() - 0.5) * shake : 0;
  ctx.setTransform(view.s, 0, 0, view.s, view.ox + sx * view.s, view.oy + sy * view.s);
  const t = lobbyT;
  if (mode === 'lobby' || !world) {
    drawEmbers(LAVA0);
    ctx.setTransform(view.s, 0, 0, view.s, view.ox, view.oy);
    drawLobby(t);
    return;
  }
  const lavaY = world.lavaY;
  drawEmbers(lavaY);
  for (const b of world.blocks) if (b.state < 3) drawSlab(b, b.state === 2 ? a : 1, lavaY, t);
  const h = world.bomb.holder;
  let look = null;
  if (h) look = bombPos(h, a);
  for (const p of world.players) {
    if (!p.alive) continue;
    const an = anim[p.id];
    const x = lerp(p.px, p.x, a), y = lerp(p.py, p.y, a);
    let tx = p.face * 40, ty = 0;
    if (p === h) {
      let best = null, bd = Infinity;
      for (const q of world.players) if (q.alive && q !== p) { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = q; } }
      if (best) { tx = best.x - x; ty = best.y - y; }
    } else if (look) { tx = look.x - x; ty = look.y - (y - 25); }
    const d = Math.hypot(tx, ty) || 1;
    an.lookX = lerp(an.lookX, tx / d, 0.2); an.lookY = lerp(an.lookY, ty / d, 0.2);
    drawBlob(p, x, y, an, { holder: p === h });
  }
  if (h && h.alive) { const bp = bombPos(h, a); drawBomb(bp.x, bp.y, clamp(world.bomb.t / world.bomb.max, 0, 1), world.tick); }
  drawParticles(false);
  drawLava(world.tick, lavaY);
  drawParticles(true);
  ctx.setTransform(view.s, 0, 0, view.s, view.ox, view.oy);
  if (flash > 0.02) {
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,200,140,${flash * 0.55})`;
    ctx.fillRect(view.x0, view.y0, view.x1 - view.x0, view.y1 - view.y0); ctx.globalCompositeOperation = 'source-over';
  }
  if (mode === 'end') { drawEnd(); drawParticles(false); return; }
  drawHud();
  drawCountdown();
  drawBanner();
  if (mode === 'paused') drawPause();
}

// ------------------------------------------------------------------ loop
const STEP = 1000 / 60;
let last = performance.now(), acc = 0;
function frame(now) {
  acc += Math.min(100, now - last); last = now;
  while (acc >= STEP) { update(); acc -= STEP; }
  render(acc / STEP);
  requestAnimationFrame(frame);
}
resize();
showTouch(false);
requestAnimationFrame(frame);

// test hook: ?demo=<arena> jumps straight into a CPU-only match
const qs = new URLSearchParams(location.search);
if (qs.has('demo')) {
  const n = +(qs.get('n') || 4);
  slots = [0, 1, 2, 3].map(i => (i < n ? { type: 'bot' } : { type: 'empty' }));
  if (qs.get('human')) slots[0] = { type: 'human', ctrl: isTouch ? 'touch' : 'key0' };
  const ai = ARENA_CHOICES.indexOf(qs.get('demo'));
  if (ai >= 0) arenaIdx = ai;
  startMatch();
}
window.__meltdown = { get world() { return world; }, get mode() { return mode; }, step: (n) => { for (let i = 0; i < n; i++) update(); } };
