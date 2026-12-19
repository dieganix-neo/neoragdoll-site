// Tag! — local multiplayer pixel-art tag for 2 to 4 players, with bots.
import { TILE, COLS, ROWS, VW, VH, PW, PH, K, MAP_NAMES, loadMap, newBody, step, buildNav, routeFrom,
         platformBelow, policyInput, steerDir, tileAt } from './core.js';
import { GLYPHS, CHAR_W } from './font.js';

const C = { // palette colours used from code (same 32-colour palette as the sprites)
  ink: '#1a1423', white: '#f4f1e6', lgrey: '#b9b4c2', grey: '#7c778a', dgrey: '#4a4559', night: '#2a2438',
  red: '#e8433f', blue: '#3d7cf5', green: '#3fb33a', yellow: '#f7c22a', orange: '#f27a1f', lyellow: '#ffe98a',
  purple: '#8f4ae0', lpurple: '#d79bff', cyan: '#46f0e0', lred: '#ff8a7a', lblue: '#8cc4ff', lgreen: '#9be36a',
};
const PCOL = [C.red, C.blue, C.green, C.yellow];
const PLIGHT = [C.lred, C.lblue, C.lgreen, C.lyellow];
const SCHEMES = [
  { name: 'WASD', l: ['KeyA'], r: ['KeyD'], u: ['KeyW'], d: ['KeyS'] },
  { name: 'ARROWS', l: ['ArrowLeft'], r: ['ArrowRight'], u: ['ArrowUp'], d: ['ArrowDown'] },
  { name: 'IJKL', l: ['KeyJ'], r: ['KeyL'], u: ['KeyI'], d: ['KeyK'] },
  { name: 'NUMPAD', l: ['Numpad4'], r: ['Numpad6'], u: ['Numpad8'], d: ['Numpad5', 'Numpad2'] },
];
const FR = { idle0: 0, idle1: 1, run: 2, jump: 6, fall: 7, tagged: 8 };
const STEP = 1000 / 60;
const PORTAL_CYCLE = 30 * 60, PORTAL_WARN = 2 * 60, PORTALS_ACTIVE = 4;

// ------------------------------------------------------------ canvas + scaling (integer, nearest neighbour)
const screen = document.getElementById('screen');
const sctx = screen.getContext('2d');
const view = document.createElement('canvas'); view.width = VW; view.height = VH;
const ctx = view.getContext('2d');
let scale = 1, fullW = VW, fullH = VH, ox = 0, oy = 0;
// The arena is drawn at a whole-number scale; whatever screen is left around it is filled with the
// map's own wall/ground tiles, so the game covers the full screen with no black bars.
function resize() {
  const dpr = window.devicePixelRatio || 1;
  const devW = Math.round(innerWidth * dpr), devH = Math.round(innerHeight * dpr);
  let dev = Math.floor(Math.min(devW / VW, devH / VH));
  if (dev < 1) dev = Math.min(devW / VW, devH / VH);
  scale = dev;
  fullW = Math.ceil(devW / dev); fullH = Math.ceil(devH / dev);
  ox = Math.floor((fullW - VW) / 2); oy = Math.floor((fullH - VH) / 2);
  screen.width = devW; screen.height = devH;
  screen.style.width = innerWidth + 'px'; screen.style.height = innerHeight + 'px';
  sctx.imageSmoothingEnabled = false;
  surroundCache = {};
}
let surroundCache = {};
function surround(name) {
  if (surroundCache[name]) return surroundCache[name];
  const m = getMap(name), th = m.theme;
  const c = document.createElement('canvas'); c.width = fullW; c.height = fullH;
  const g = c.getContext('2d');
  const hash = (x, y) => ((x * 73856093) ^ (y * 19349663)) >>> 0;
  const tx0 = -Math.ceil(ox / TILE) - 1, ty0 = -Math.ceil(oy / TILE) - 1;
  for (let ty = ty0; ty * TILE + oy < fullH; ty++) for (let tx = tx0; tx * TILE + ox < fullW; tx++) {
    if (tx >= 0 && tx < COLS && ty >= 0 && ty < ROWS) continue;
    const idx = hash(tx + 99, ty + 99) % 7 === 0 ? 16 + (hash(tx, ty) >>> 3) % 2 : 0;
    g.drawImage(IMG.tiles, idx * TILE, th * TILE, TILE, TILE, ox + tx * TILE, oy + ty * TILE, TILE, TILE);
  }
  return surroundCache[name] = c;
}
addEventListener('resize', resize); resize();


// ------------------------------------------------------------ assets
const IMG = {};
const ASSETS = ['players', 'crown', 'launchpad', 'teleporter', 'tiles', 'bg-meadow', 'bg-ruins', 'bg-foundry', 'logo'];
const loadImg = n => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(IMG[n] = i); i.onerror = rej; i.src = `/tag/assets/${n}.png`; });

// ------------------------------------------------------------ text
const glyphCache = {};
function glyph(ch, col) {
  const key = ch + col;
  if (glyphCache[key]) return glyphCache[key];
  const rows = GLYPHS[ch] || GLYPHS['?'];
  const c = document.createElement('canvas'); c.width = 5; c.height = 7;
  const g = c.getContext('2d'); g.fillStyle = col;
  rows.forEach((r, y) => [...r].forEach((v, x) => { if (v === '#') g.fillRect(x, y, 1, 1); }));
  return glyphCache[key] = c;
}
function text(str, x, y, col = C.white, shadow = true) {
  str = String(str).toUpperCase(); x = Math.round(x); y = Math.round(y);
  for (let i = 0; i < str.length; i++) {
    if (str[i] === ' ') continue;
    if (shadow) ctx.drawImage(glyph(str[i], C.ink), x + i * CHAR_W + 1, y + 1);
    ctx.drawImage(glyph(str[i], col), x + i * CHAR_W, y);
  }
}
const textW = s => String(s).length * CHAR_W - 1;
const textC = (s, cx, y, col, sh) => text(s, cx - Math.floor(textW(s) / 2), y, col, sh);

// dithered dark overlay (checkerboard of ink pixels, no alpha blending)
let ditherPat;
function dither(x, y, w, h) {
  if (!ditherPat) {
    const c = document.createElement('canvas'); c.width = 2; c.height = 2;
    const g = c.getContext('2d'); g.fillStyle = C.ink; g.fillRect(0, 0, 1, 1); g.fillRect(1, 1, 1, 1);
    ditherPat = ctx.createPattern(c, 'repeat');
  }
  ctx.fillStyle = ditherPat; ctx.fillRect(x, y, w, h);
}
function panel(x, y, w, h, border = C.lgrey) {
  ctx.fillStyle = C.ink; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = border; ctx.fillRect(x + 1, y + 1, w - 2, 1); ctx.fillRect(x + 1, y + h - 2, w - 2, 1);
  ctx.fillRect(x + 1, y + 1, 1, h - 2); ctx.fillRect(x + w - 2, y + 1, 1, h - 2);
}

// ------------------------------------------------------------ sound (tiny square-wave blips)
let actx = null, muted = localStorage.getItem('tag-muted') === '1';
function sfx(kind) {
  if (muted) return;
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  if (actx.state === 'suspended') actx.resume();
  const seq = {
    jump: [[440, 660, 0.07]], tag: [[880, 880, 0.06], [1320, 1320, 0.09]], launch: [[200, 900, 0.22]],
    tele: [[900, 300, 0.15]], beep: [[600, 600, 0.08]], go: [[900, 900, 0.18]], move: [[500, 500, 0.03]],
    shift: [[300, 500, 0.08], [500, 300, 0.08]], win: [[523, 523, 0.1], [659, 659, 0.1], [784, 784, 0.2]],
  }[kind];
  let t = actx.currentTime;
  for (const [f0, f1, d] of seq) {
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f1, t + d);
    g.gain.setValueAtTime(0.05, t); g.gain.linearRampToValueAtTime(0, t + d);
    o.connect(g).connect(actx.destination); o.start(t); o.stop(t + d + 0.02);
    t += d;
  }
}

// ------------------------------------------------------------ input
const down = new Set(), pressed = new Set();
const NAV = { up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'],
              ok: ['Enter', 'Space', 'NumpadEnter'], back: ['Escape', 'KeyP'] };
addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (!e.repeat) pressed.add(e.code);
  down.add(e.code);
  if (e.code === 'KeyM' && !e.repeat) { muted = !muted; localStorage.setItem('tag-muted', muted ? '1' : '0'); }
});
addEventListener('keyup', e => down.delete(e.code));
addEventListener('blur', () => down.clear());
const was = (list) => list.some(k => pressed.has(k));
const held = (list) => list.some(k => down.has(k));

// touch: on-screen buttons drive the first human player
const touch = { l: false, r: false, u: false, d: false, uP: false, dP: false };
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
function setupTouch() {
  const pad = document.getElementById('touch');
  if (!isTouch) return;
  for (const btn of pad.querySelectorAll('button')) {
    const k = btn.dataset.k;
    const on = e => { e.preventDefault(); if (!touch[k]) { if (k === 'u') touch.uP = true; if (k === 'd') touch.dP = true; } touch[k] = true; btn.classList.add('on'); };
    const off = e => { e.preventDefault(); touch[k] = false; btn.classList.remove('on'); };
    btn.addEventListener('pointerdown', on); btn.addEventListener('pointerup', off);
    btn.addEventListener('pointercancel', off); btn.addEventListener('pointerleave', off);
  }
}
setupTouch();
function showTouch(v) { document.getElementById('touch').classList.toggle('show', isTouch && v); }

let tapAt = null; // last tap/click position in game pixels
screen.addEventListener('pointerdown', e => {
  const r = screen.getBoundingClientRect();
  tapAt = { x: (e.clientX - r.left) / r.width * fullW - ox, y: (e.clientY - r.top) / r.height * fullH - oy };
});

// ------------------------------------------------------------ settings
const OPT = {
  slots: ['human', 'human', 'cpu', 'cpu'],
  skill: 1, map: 0, round: 1,
};
try { Object.assign(OPT, JSON.parse(localStorage.getItem('tag-opts') || '{}')); } catch {}
const SKILLS = ['EASY', 'NORMAL', 'HARD'];
const ROUNDS = [60, 90, 120, 180];
const MAPS_MENU = [...MAP_NAMES, 'RANDOM'];

// ------------------------------------------------------------ map rendering (pre-rendered layer per map)
const maps = {}, layers = {};
function getMap(name) {
  if (!maps[name]) { maps[name] = loadMap(name); buildNav(maps[name]); }
  return maps[name];
}
function mapLayer(name) {
  if (layers[name]) return layers[name];
  const m = getMap(name), th = m.theme;
  const c = document.createElement('canvas'); c.width = VW; c.height = VH;
  const g = c.getContext('2d');
  g.drawImage(IMG['bg-' + name.toLowerCase()], 0, 0);
  const solid = (x, y) => tileAt(m, x, y) === 1;
  const hash = (x, y) => ((x * 73856093) ^ (y * 19349663)) >>> 0;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const t = m.grid[y][x];
    if (t === 1) {
      const mask = (y > 0 && !solid(x, y - 1) ? 1 : 0) | (x < COLS - 1 && !solid(x + 1, y) ? 2 : 0) |
                   (y < ROWS - 1 && !solid(x, y + 1) ? 4 : 0) | (x > 0 && !solid(x - 1, y) ? 8 : 0);
      let idx = mask;
      if (mask === 0 && hash(x, y) % 7 === 0) idx = 16 + (hash(x, y) >>> 3) % 2;
      g.drawImage(IMG.tiles, idx * TILE, th * TILE, TILE, TILE, x * TILE, y * TILE, TILE, TILE);
    } else if (t === 2) {
      const l = m.grid[y][x - 1] === 2, r = m.grid[y][x + 1] === 2;
      const idx = 18 + (!l && !r ? 3 : !l ? 0 : !r ? 2 : 1);
      g.drawImage(IMG.tiles, idx * TILE, th * TILE, TILE, TILE, x * TILE, y * TILE, TILE, TILE);
    }
  }
  // decorations on top of solid ground where nothing else is
  for (let y = 1; y < ROWS; y++) for (let x = 3; x < COLS - 3; x++) {
    if (m.grid[y][x] === 1 && m.grid[y - 1][x] === 0 && !m.rows[y - 1][x].match(/[TSLR]/) && hash(x, y) % 5 === 0)
      g.drawImage(IMG.tiles, (22 + hash(y, x) % 4) * TILE, th * TILE, TILE, TILE, x * TILE, (y - 1) * TILE, TILE, TILE);
  }
  return layers[name] = c;
}

// ------------------------------------------------------------ game state
let state = 'loading'; // loading | menu | play | paused | over
let G = null;
let menuSel = 0, pauseSel = 0, frame = 0;

function startGame() {
  const mapName = OPT.map === MAPS_MENU.length - 1 ? MAP_NAMES[Math.floor(Math.random() * MAP_NAMES.length)] : MAP_NAMES[OPT.map];
  const map = getMap(mapName);
  const players = [];
  OPT.slots.forEach((kind, i) => {
    if (kind === 'off') return;
    const sp = map.spawns[i];
    const p = { id: i, kind, body: newBody(sp.x - PW / 2, sp.y - PH), itTime: 0, stunT: 0, immuneT: 0, teleLock: false,
                bot: kind === 'cpu' ? newBot(OPT.skill) : null, anim: 0, squash: 0 };
    p.body.facing = sp.x < VW / 2 ? 1 : -1;
    players.push(p);
  });
  G = {
    map, mapName, players, it: players[Math.floor(Math.random() * players.length)], timeLeft: ROUNDS[OPT.round] * 60,
    countdown: 3 * 60 + 30, particles: [], portals: { active: [], cycle: PORTAL_CYCLE }, msg: null, padAnim: [0, 0],
    touchPlayer: players.find(p => p.kind === 'human') || null, shake: 0,
  };
  shufflePortals();
  G.msg = { text: `P${G.it.id + 1} IS IT!`, col: PCOL[G.it.id], t: 200 };
  state = 'play';
  showTouch(!!G.touchPlayer);
}

function shufflePortals() {
  const n = G.map.tele.length, old = new Set(G.portals.active);
  const idx = [...Array(n).keys()].sort(() => Math.random() - 0.5);
  // prefer spots that were not active last cycle, so the portals visibly move
  idx.sort((a, b) => (old.has(a) ? 1 : 0) - (old.has(b) ? 1 : 0));
  G.portals.active = idx.slice(0, PORTALS_ACTIVE);
}
const portalRect = (i) => { const t = G.map.tele[i]; return { x: t.x - 6, y: t.y - 16, w: 12, h: 16 }; };
const portalsLive = () => G.portals.cycle > PORTAL_WARN;

function humanInput(p) {
  const s = SCHEMES[p.id];
  let dir = (held(s.r) ? 1 : 0) - (held(s.l) ? 1 : 0);
  let jump = held(s.u), jumpPressed = was(s.u), dn = was(s.d);
  if (G.touchPlayer === p) {
    dir += (touch.r ? 1 : 0) - (touch.l ? 1 : 0); dir = Math.sign(dir);
    jump = jump || touch.u; jumpPressed = jumpPressed || touch.uP; dn = dn || touch.dP;
  }
  return { dir, jump, jumpPressed, down: dn };
}

const NO_INPUT = { dir: 0, jump: false, jumpPressed: false, down: false };

function update() {
  frame++;
  const g = G;
  if (g.msg && --g.msg.t <= 0) g.msg = null;
  if (g.countdown > 0) {
    g.countdown--;
    if (g.countdown % 60 === 0 && g.countdown > 0 && g.countdown <= 180) sfx('beep');
    if (g.countdown === 0) sfx('go');
  }
  const live = g.countdown === 0;
  if (live) {
    g.timeLeft--;
    g.it.itTime++;
    if (--g.portals.cycle <= 0) { shufflePortals(); g.portals.cycle = PORTAL_CYCLE; sfx('shift'); }
    if (g.portals.cycle === PORTAL_WARN) g.msg = { text: 'PORTALS SHIFTING', col: C.lpurple, t: 100 };
  }
  for (const p of g.players) {
    const b = p.body;
    let inp = NO_INPUT;
    if (live && p.stunT <= 0) inp = p.kind === 'human' ? humanInput(p) : botInput(p, g);
    if (p.stunT > 0) p.stunT--;
    if (p.immuneT > 0) p.immuneT--;
    const wasGround = b.onGround;
    const vy0 = b.vy;
    step(b, inp, g.map);
    if (vy0 >= 0 && b.vy < -K.jumpV + 1 && !b.launched) { sfx('jump'); puff(b.x + PW / 2, b.y + PH, 3, C.white); }
    if (b.landed && vy0 > 2.5) { puff(b.x + PW / 2, b.y + PH, 4, C.lgrey); p.squash = 6; }
    if (b.launched) {
      sfx('launch'); g.padAnim[b.padHit.dir > 0 ? 0 : 1] = 12; g.shake = 4;
      burst(b.x + PW / 2, b.y + PH, 10, [C.orange, C.yellow, C.white]);
    }
    if (p.squash > 0) p.squash--;
    // teleporters
    const box = { x: b.x, y: b.y, w: PW, h: PH };
    let inPortal = -1;
    if (portalsLive()) for (const i of g.portals.active) {
      const r = portalRect(i);
      if (box.x < r.x + r.w - 3 && box.x + box.w > r.x + 3 && box.y < r.y + r.h && box.y + box.h > r.y + 4) inPortal = i;
    }
    if (inPortal < 0) p.teleLock = false;
    else if (!p.teleLock && live) {
      const others = g.portals.active.filter(i => i !== inPortal);
      const dest = g.map.tele[others[Math.floor(Math.random() * others.length)]];
      burst(b.x + PW / 2, b.y + PH / 2, 8, [C.purple, C.lpurple, C.cyan]);
      b.x = dest.x - PW / 2; b.y = dest.y - PH; b.vy = Math.min(b.vy, 0);
      burst(b.x + PW / 2, b.y + PH / 2, 8, [C.purple, C.lpurple, C.cyan]);
      p.teleLock = true; sfx('tele');
      if (p.bot) p.bot.plan = null;
    }
    p.anim++;
  }
  // tagging
  if (live && g.it.stunT <= 0) {
    const a = g.it.body;
    for (const p of g.players) {
      if (p === g.it || p.immuneT > 0) continue;
      const b = p.body;
      if (a.x + 1 < b.x + PW - 1 && a.x + PW - 1 > b.x + 1 && a.y + 1 < b.y + PH - 1 && a.y + PH - 1 > b.y + 1) {
        const old = g.it;
        old.immuneT = 100;
        g.it = p; p.stunT = 60; p.body.vx *= 0.3;
        g.msg = { text: `P${p.id + 1} IS IT!`, col: PCOL[p.id], t: 90 };
        burst(b.x + PW / 2, b.y + PH / 2, 16, [C.yellow, C.white, PCOL[old.id]]);
        sfx('tag'); g.shake = 6;
        for (const q of g.players) if (q.bot) q.bot.plan = null;
        break;
      }
    }
  }
  for (const pt of g.particles) { pt.x += pt.vx; pt.y += pt.vy; pt.vy += pt.g; pt.life--; }
  g.particles = g.particles.filter(pt => pt.life > 0);
  g.padAnim = g.padAnim.map(v => Math.max(0, v - 1));
  if (g.shake > 0) g.shake--;
  if (live && g.timeLeft <= 0) { state = 'over'; showTouch(false); sfx('win'); }
}

function puff(x, y, n, col) {
  for (let i = 0; i < n; i++) G.particles.push({ x, y: y - 1, vx: (Math.random() - 0.5) * 1.6, vy: -Math.random() * 0.6, g: 0.02, life: 12 + Math.random() * 8, col });
}
function burst(x, y, n, cols) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = 0.6 + Math.random() * 1.6;
    G.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 0.04, life: 18 + Math.random() * 14, col: cols[i % cols.length] });
  }
}

// ------------------------------------------------------------ bots
const SKILL_CFG = [
  { replan: 26, dawdle: 0.012, chaseRange: 40, portals: false, aimJitter: 18 },
  { replan: 12, dawdle: 0.004, chaseRange: 56, portals: true, aimJitter: 6 },
  { replan: 4, dawdle: 0, chaseRange: 72, portals: true, aimJitter: 0 },
];
function newBot(skill) { return { cfg: SKILL_CFG[skill], plan: null, think: 0, goal: -1, goalT: 0, target: null, dawdle: 0, jumpT: 0 }; }

function centre(b) { return { x: b.x + PW / 2, y: b.y + PH / 2 }; }

function botInput(p, g) {
  const bot = p.bot, b = p.body, map = g.map, cfg = bot.cfg;
  const me = centre(b);
  // executing a jump/fall from the nav graph: follow the same policy the graph was built with
  if (bot.plan && bot.plan.phase === 'act') {
    const pl = bot.plan;
    const inp = policyInput(pl.edge.policy, pl.t, b, map.platforms[pl.edge.steer], pl.from);
    pl.t++;
    if ((b.landed && pl.t > 3) || pl.t > 260) bot.plan = null;
    return inp;
  }
  if (bot.dawdle > 0) { bot.dawdle--; return NO_INPUT; }
  if (Math.random() < cfg.dawdle) bot.dawdle = 20 + Math.random() * 30;
  if (!b.onGround) { // airborne without a plan (knocked off, teleported): steer towards whatever we are chasing
    const tx = bot.airTarget ?? me.x;
    return { dir: Math.abs(tx - me.x) > 4 ? Math.sign(tx - me.x) : 0, jump: true, jumpPressed: false, down: false };
  }
  const myPlat = b.groundPlat;
  if (myPlat < 0) return { dir: b.facing, jump: false, jumpPressed: false, down: false };
  const it = g.it;
  let goalPlat = -1, direct = null;

  if (p === it) {
    // pick a target: nearest by travel time, sticky for a while
    if (!bot.target || bot.target.immuneT > 0 || --bot.goalT <= 0 || !g.players.includes(bot.target)) {
      const r = routeFrom(map, myPlat, me.x);
      let best = null, bd = Infinity;
      for (const q of g.players) {
        if (q === p || q.immuneT > 0) continue;
        const qp = q.body.onGround ? q.body.groundPlat : platformBelow(map, q.body.x + PW / 2, q.body.y + PH);
        let d = qp >= 0 ? r.dist[qp] : 9999;
        d += Math.hypot(q.body.x - b.x, q.body.y - b.y) * 0.5 + Math.random() * cfg.aimJitter * 4;
        if (d < bd) { bd = d; best = q; }
      }
      bot.target = best; bot.goalT = 90;
    }
    const tq = bot.target;
    if (!tq) return NO_INPUT;
    const t = centre(tq.body);
    bot.airTarget = t.x;
    const dx = t.x - me.x, dy = t.y - me.y;
    const tPlat = tq.body.onGround ? tq.body.groundPlat : platformBelow(map, t.x, tq.body.y + PH);
    if ((tPlat === myPlat && Math.abs(dy) < 30) || (Math.abs(dx) < cfg.chaseRange && Math.abs(dy) < 14)) {
      direct = { dir: Math.abs(dx) > 2 ? Math.sign(dx) : 0, jump: dy < -10 && Math.abs(dx) < 36 };
    } else if (Math.abs(dx) < 26 && dy < -8 && dy > -44 && tq.body.vy >= 0) {
      direct = { dir: Math.sign(dx), jump: true }; // target just above: hop up at them
    } else goalPlat = tPlat;
  } else {
    // runner: keep away from whoever is It
    const ib = it.body, ic = centre(ib);
    const dx = me.x - ic.x, dy = me.y - ic.y, dist = Math.hypot(dx, dy);
    bot.airTarget = me.x + Math.sign(dx || 1) * 40;
    // portal escape
    if (cfg.portals && dist < 90 && portalsLive()) {
      for (const i of g.portals.active) {
        const t = map.tele[i];
        const pp = platformBelow(map, t.x, t.y - 4);
        if (pp === myPlat && Math.sign(t.x - me.x) !== Math.sign(ic.x - me.x || 0.01) && Math.abs(t.x - me.x) < 120) {
          direct = { dir: Math.sign(t.x - me.x), jump: false };
        }
      }
    }
    if (!direct && dist < 60 && Math.abs(dy) < 20) {
      let dir = Math.sign(dx) || (me.x < VW / 2 ? 1 : -1);
      const wallAhead = tileAt(map, Math.floor((me.x + dir * 10) / TILE), Math.floor(me.y / TILE)) === 1;
      const P = map.platforms[myPlat];
      const nearEdge = dir > 0 ? me.x > (P.x1 + 1) * TILE - 10 : me.x < P.x0 * TILE + 10;
      direct = { dir, jump: wallAhead || (dist < 34 && Math.random() < 0.08) || (nearEdge && Math.random() < 0.5) };
      if (wallAhead && dist < 24) direct = { dir: -dir, jump: true }; // cornered: jump over them
    }
    if (!direct) {
      if (bot.goal < 0 || --bot.goalT <= 0 || bot.goal === myPlat && dist < 110) {
        const ip = ib.onGround ? ib.groundPlat : platformBelow(map, ic.x, ib.y + PH);
        const ri = ip >= 0 ? routeFrom(map, ip, ic.x) : null;
        const rm = routeFrom(map, myPlat, me.x);
        let best = -1, bs = -Infinity;
        map.platforms.forEach((q, j) => {
          if (rm.dist[j] === Infinity) return;
          const di = ri ? Math.min(ri.dist[j], 600) : 300;
          const qx = (q.x0 + q.x1 + 1) * TILE / 2, qy = q.y * TILE;
          const s = di + Math.hypot(qx - ic.x, qy - ic.y) * 0.8 - rm.dist[j] * 0.5 + Math.random() * 40;
          if (s > bs) { bs = s; best = j; }
        });
        bot.goal = best; bot.goalT = 60 + Math.random() * 90;
      }
      goalPlat = bot.goal;
      if (goalPlat === myPlat) { // wander on the safe platform, away from It
        const P = map.platforms[myPlat];
        const far = Math.abs(P.x0 * TILE - ic.x) > Math.abs((P.x1 + 1) * TILE - ic.x) ? P.x0 * TILE + 8 : (P.x1 + 1) * TILE - 8;
        direct = { dir: Math.abs(far - me.x) > 4 ? Math.sign(far - me.x) : 0, jump: false };
      }
    }
  }

  if (direct) {
    bot.plan = null;
    const jp = direct.jump && bot.jumpT <= 0;
    if (jp) bot.jumpT = 14;
    if (bot.jumpT > 0) bot.jumpT--;
    return { dir: direct.dir, jump: direct.jump || bot.jumpT > 6, jumpPressed: jp, down: false };
  }
  if (goalPlat < 0 || goalPlat === myPlat) return NO_INPUT;
  // route through the nav graph
  if (!bot.plan || bot.plan.from !== myPlat || bot.plan.goal !== goalPlat || --bot.think <= 0) {
    const r = routeFrom(map, myPlat, me.x);
    const e = r.first[goalPlat];
    bot.think = cfg.replan;
    bot.plan = e ? { edge: e, phase: 'walk', from: myPlat, goal: goalPlat, t: 0, walkT: 0 } : null;
    if (!e) return { dir: Math.sign(bot.airTarget - me.x) || 0, jump: false, jumpPressed: false, down: false };
  }
  const pl = bot.plan;
  const tx = pl.edge.col * TILE + TILE / 2;
  const off = tx - me.x;
  if (++pl.walkT > 240) { bot.plan = null; return { dir: 0, jump: true, jumpPressed: true, down: false }; }
  if (Math.abs(off) > 1.5) {
    // brake early so we arrive nearly stopped (the graph was simulated from standing)
    const stopDist = (b.vx * b.vx) / (2 * K.friction) + 1;
    const dir = Math.abs(off) <= stopDist && Math.sign(b.vx) === Math.sign(off) ? 0 : Math.sign(off);
    return { dir, jump: false, jumpPressed: false, down: false };
  }
  if (Math.abs(b.vx) > 0.5) return NO_INPUT;
  pl.phase = 'act'; pl.t = 0;
  const inp = policyInput(pl.edge.policy, 0, b, map.platforms[pl.edge.steer], pl.from);
  pl.t = 1;
  return inp;
}

// ------------------------------------------------------------ rendering
function drawPlayer(p, isIt) {
  const b = p.body;
  let f;
  if (p.stunT > 0) f = FR.tagged + ((p.anim >> 3) & 1);
  else if (!b.onGround) f = b.vy < 0 ? FR.jump : FR.fall;
  else if (Math.abs(b.vx) > 0.3) f = FR.run + ((p.anim / 5 | 0) % 4);
  else f = (p.anim % 90) > 80 || p.squash > 0 ? FR.idle1 : FR.idle0;
  const row = p.id + (isIt ? 4 : 0);
  const sx = Math.round(b.x + PW / 2 - 8), sy = Math.round(b.y + PH - 16 + 1);
  if (p.immuneT > 0 && (p.immuneT >> 2) % 2 === 0 && p.immuneT < 100) { /* blink while safe from tag-back */
    if ((frame >> 2) % 2) return;
  }
  ctx.save();
  if (b.facing < 0) { ctx.translate(sx + 16, sy); ctx.scale(-1, 1); ctx.drawImage(IMG.players, f * 16, row * 16, 16, 16, 0, 0, 16, 16); }
  else ctx.drawImage(IMG.players, f * 16, row * 16, 16, 16, sx, sy, 16, 16);
  ctx.restore();
  if (isIt) {
    const bob = (frame >> 4) % 2;
    const top = f === FR.jump ? sy - 2 : f >= FR.tagged ? sy + 4 : sy + 1;
    ctx.drawImage(IMG.crown, ((frame >> 3) % 2) * 9, 0, 9, 8, sx + 4, top - 7 - bob, 9, 8);
  }
}

function drawWorld() {
  const g = G;
  ctx.drawImage(mapLayer(g.mapName), 0, 0);
  // launch pads
  g.map.pads.forEach((pad, i) => {
    const fr = g.padAnim[i] > 8 ? 1 : g.padAnim[i] > 0 ? 2 : 0;
    ctx.drawImage(IMG.launchpad, fr * 16, 0, 16, 10, pad.x0, pad.y - 10, 16, 10);
  });
  // portals: live ones swirl, during a shift they flicker dim at the old and new spots
  const live = portalsLive();
  g.portals.active.forEach(i => {
    const t = g.map.tele[i];
    let fr = (frame >> 3) % 4;
    if (!live) { if ((frame >> 2) % 2) return; fr = 4 + ((frame >> 3) % 2); }
    ctx.drawImage(IMG.teleporter, fr * 16, 0, 16, 16, t.x - 8, t.y - 16 + 1, 16, 16);
  });
  for (const p of g.players) if (p !== g.it) drawPlayer(p, false);
  drawPlayer(g.it, true);
  for (const pt of g.particles) { ctx.fillStyle = pt.col; ctx.fillRect(Math.round(pt.x), Math.round(pt.y), 1, 1); }
  // labels at the start of the round
  if (g.countdown > 0) for (const p of g.players) {
    const lab = p.kind === 'cpu' ? 'CPU' : `P${p.id + 1}`;
    textC(lab, p.body.x + PW / 2, p.body.y - 20, PLIGHT[p.id]);
  }
}

function fmtTime(fr) { const s = Math.ceil(fr / 60); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

function drawHud() {
  const g = G;
  ctx.fillStyle = C.ink; ctx.fillRect(0, 0, VW, 9);
  const slots = [3, 70, 258, 326];
  for (const p of g.players) {
    const x = slots[p.id];
    if (p === g.it) ctx.drawImage(IMG.crown, 0, 0, 9, 8, x - 1, 0, 9, 8);
    else { ctx.fillStyle = PCOL[p.id]; ctx.fillRect(x + 1, 2, 5, 5); }
    text(`${p.kind === 'cpu' ? 'C' : 'P'}${p.id + 1} ${(p.itTime / 60).toFixed(1)}`, x + 9, 1, PCOL[p.id], false);
  }
  const t = fmtTime(g.timeLeft);
  textC(t, VW / 2, 1, g.timeLeft < 600 && (frame >> 4) % 2 ? C.red : C.white, false);
  if (g.countdown > 0) {
    const n = Math.ceil(g.countdown / 60) - 0;
    const s = g.countdown > 180 ? 'GET READY' : n > 0 ? String(n) : 'GO!';
    const w = textW(s) + 14;
    panel(VW / 2 - w / 2 | 0, 32, w, 15, C.yellow);
    textC(s, VW / 2, 36, C.white);
  } else if (g.countdown === 0 && g.timeLeft > ROUNDS[OPT.round] * 60 - 50) {
    panel(VW / 2 - 16, 32, 32, 15, C.yellow);
    textC('GO!', VW / 2, 36, C.yellow);
  }
  if (g.msg) {
    const w = textW(g.msg.text) + 12;
    panel(VW / 2 - w / 2 | 0, 14, w, 15, g.msg.col);
    textC(g.msg.text, VW / 2, 18, g.msg.col);
  }
  if (g.portals.cycle <= PORTAL_WARN) textC('PORTALS SHIFTING', VW / 2, VH - 8, C.lpurple);
}

// ------------------------------------------------------------ menu
const MENU_ROWS = 8; // 4 players, skill, map, round, start
function slotLabel(i) {
  const k = OPT.slots[i];
  return k === 'human' ? `HUMAN ${SCHEMES[i].name}` : k === 'cpu' ? 'CPU BOT' : 'OFF';
}
const activeCount = () => OPT.slots.filter(s => s !== 'off').length;
function changeOpt(row, d) {
  if (row < 4) {
    const order = ['human', 'cpu', 'off'];
    OPT.slots[row] = order[(order.indexOf(OPT.slots[row]) + d + 3) % 3];
  } else if (row === 4) OPT.skill = (OPT.skill + d + 3) % 3;
  else if (row === 5) OPT.map = (OPT.map + d + MAPS_MENU.length) % MAPS_MENU.length;
  else if (row === 6) OPT.round = (OPT.round + d + ROUNDS.length) % ROUNDS.length;
  localStorage.setItem('tag-opts', JSON.stringify(OPT));
  sfx('move');
}
function tryStart() {
  if (activeCount() < 2) { sfx('beep'); return; }
  startGame(); sfx('go');
}
const menuRowY = r => 44 + r * 17;

function updateMenu() {
  frame++;
  if (was(NAV.up)) { menuSel = (menuSel + MENU_ROWS - 1) % MENU_ROWS; sfx('move'); }
  if (was(NAV.down)) { menuSel = (menuSel + 1) % MENU_ROWS; sfx('move'); }
  if (menuSel < 7) { if (was(NAV.left)) changeOpt(menuSel, -1); if (was(NAV.right)) changeOpt(menuSel, 1); }
  if (was(NAV.ok)) { if (menuSel === 7) tryStart(); else changeOpt(menuSel, 1); }
  if (tapAt) {
    for (let r = 0; r < MENU_ROWS; r++) {
      const y = menuRowY(r);
      if (tapAt.y >= y - 4 && tapAt.y < y + 12 && tapAt.x > 60 && tapAt.x < VW - 60) {
        menuSel = r;
        if (r === 7) tryStart();
        else changeOpt(r, tapAt.x < VW / 2 - 10 ? -1 : 1);
      }
    }
  }
}

const menuMapName = () => OPT.map === MAPS_MENU.length - 1 ? MAP_NAMES[(frame / 120 | 0) % MAP_NAMES.length] : MAP_NAMES[OPT.map];
let ditherScr;
function ditherScreenPat() {
  if (!ditherScr) {
    const c = document.createElement('canvas'); c.width = 2; c.height = 2;
    const g = c.getContext('2d'); g.fillStyle = C.ink; g.fillRect(0, 0, 1, 1); g.fillRect(1, 1, 1, 1);
    ditherScr = sctx.createPattern(c, 'repeat');
  }
  return ditherScr;
}
function drawMenu() {
  const name = menuMapName();
  ctx.drawImage(mapLayer(name), 0, 0);
  dither(0, 0, VW, VH);
  ctx.drawImage(IMG.logo, (VW - IMG.logo.width) / 2 | 0, 8);
  panel(64, 36, VW - 128, 146);
  const labels = ['PLAYER 1', 'PLAYER 2', 'PLAYER 3', 'PLAYER 4', 'BOT SKILL', 'MAP', 'ROUND'];
  for (let r = 0; r < MENU_ROWS; r++) {
    const y = menuRowY(r), sel = r === menuSel;
    if (sel) { ctx.fillStyle = C.night; ctx.fillRect(68, y - 4, VW - 136, 15); }
    if (r < 7) {
      let val;
      if (r < 4) {
        val = slotLabel(r);
        const off = OPT.slots[r] === 'off';
        if (!off) {
          const f = OPT.slots[r] === 'cpu' ? 0 : ((frame >> 3) % 4) + 2;
          ctx.drawImage(IMG.players, (sel ? (2 + ((frame / 5 | 0) % 4)) : f === 0 ? 0 : 0) * 16, r * 16, 16, 16, 72, y - 6, 16, 16);
        }
        text(labels[r], 92, y, off ? C.grey : PCOL[r]);
      } else {
        text(labels[r], 92, y, C.lgrey);
        val = r === 4 ? SKILLS[OPT.skill] : r === 5 ? MAPS_MENU[OPT.map] : `${ROUNDS[OPT.round]} SEC`;
      }
      const vx = 196;
      text(sel ? `< ${val} >` : `  ${val}`, vx, y, sel ? C.white : C.lgrey);
    } else {
      const ok = activeCount() >= 2;
      textC(ok ? (sel ? '> START <' : 'START') : 'NEED 2 PLAYERS', VW / 2, y, ok ? (sel && (frame >> 4) % 2 ? C.yellow : C.white) : C.red);
    }
  }
  textC('ARROWS/WASD: CHOOSE   ENTER: START   M: SOUND', VW / 2, 190, C.lgrey);
  textC('LEAST TIME AS IT WINS', VW / 2, 202, C.yellow);
}

// ------------------------------------------------------------ pause + results
const PAUSE_ITEMS = ['RESUME', 'RESTART', 'MENU'];
function updatePause() {
  frame++;
  if (was(NAV.up)) pauseSel = (pauseSel + 2) % 3;
  if (was(NAV.down)) pauseSel = (pauseSel + 1) % 3;
  if (tapAt) for (let i = 0; i < 3; i++) if (Math.abs(tapAt.y - (96 + i * 14 + 3)) < 7) { pauseSel = i; pressed.add('Enter'); }
  if (was(NAV.ok)) {
    if (pauseSel === 0) state = 'play';
    if (pauseSel === 1) startGame();
    if (pauseSel === 2) { state = 'menu'; showTouch(false); }
    showTouch(state === 'play' && !!G.touchPlayer);
  } else if (was(['Escape'])) { state = 'play'; showTouch(!!G.touchPlayer); }
}
function drawPause() {
  drawWorld(); drawHud(); dither(0, 9, VW, VH - 9);
  panel(VW / 2 - 50, 70, 100, 72);
  textC('PAUSED', VW / 2, 78, C.yellow);
  PAUSE_ITEMS.forEach((s, i) => textC(i === pauseSel ? `> ${s} <` : s, VW / 2, 96 + i * 14, i === pauseSel ? C.white : C.lgrey));
}
function updateOver() {
  frame++;
  if (was(NAV.ok) || (tapAt && tapAt.y > 150)) startGame();
  else if (was(['Escape'])) state = 'menu';
}
function drawOver() {
  drawWorld(); dither(0, 0, VW, VH);
  const ranked = [...G.players].sort((a, b) => a.itTime - b.itTime);
  panel(VW / 2 - 90, 24, 180, 150, C.yellow);
  const w = ranked[0];
  textC(`${w.kind === 'cpu' ? 'CPU' : 'PLAYER'} ${w.id + 1} WINS!`, VW / 2, 34, PCOL[w.id]);
  textC('TIME SPENT AS IT', VW / 2, 50, C.lgrey);
  ranked.forEach((p, i) => {
    const y = 66 + i * 22;
    const f = i === 0 ? FR.jump : p === G.it ? FR.tagged : FR.idle0;
    ctx.drawImage(IMG.players, f * 16, (p.id + (p === G.it ? 4 : 0)) * 16, 16, 16, VW / 2 - 70, y - 5, 16, 16);
    if (i === 0) ctx.drawImage(IMG.crown, 0, 0, 9, 8, VW / 2 - 66, y - 13, 9, 8);
    text(`${i + 1}. ${p.kind === 'cpu' ? 'CPU' : 'P'}${p.id + 1}`, VW / 2 - 48, y, PCOL[p.id]);
    text(`${(p.itTime / 60).toFixed(1)}S`, VW / 2 + 30, y, C.white);
  });
  textC(isTouch ? 'TAP HERE FOR A REMATCH' : 'ENTER: REMATCH   ESC: MENU', VW / 2, 160, (frame >> 4) % 2 ? C.yellow : C.white);
}

// ------------------------------------------------------------ main loop
let acc = 0, last = performance.now();
function loop(now) {
  acc += Math.min(100, now - last); last = now;
  while (acc >= STEP) {
    acc -= STEP;
    if (state === 'menu') updateMenu();
    else if (state === 'play') {
      if (was(NAV.back)) { state = 'paused'; pauseSel = 0; showTouch(false); }
      else update();
    } else if (state === 'paused') updatePause();
    else if (state === 'over') updateOver();
    pressed.clear(); tapAt = null; touch.uP = false; touch.dP = false;
  }
  if (state === 'menu') drawMenu();
  else if (state === 'play') { drawWorld(); drawHud(); }
  else if (state === 'paused') drawPause();
  else if (state === 'over') drawOver();
  sctx.imageSmoothingEnabled = false;
  const sh = state === 'play' && G.shake > 0 ? ((G.shake % 2) ? 1 : -1) : 0;
  const mapName = state === 'menu' ? menuMapName() : G ? G.mapName : MAP_NAMES[0];
  sctx.drawImage(surround(mapName), 0, 0, fullW, fullH, 0, 0, fullW * scale, fullH * scale);
  if (state !== 'play') { // dim the surround like the arena (dither drawn at game-pixel size)
    sctx.save(); sctx.scale(scale, scale); sctx.fillStyle = ditherScreenPat(); sctx.fillRect(0, 0, fullW, fullH); sctx.restore();
  }
  sctx.drawImage(view, 0, 0, VW, VH, (ox + sh) * scale, oy * scale, VW * scale, VH * scale);
  requestAnimationFrame(loop);
}

Promise.all(ASSETS.map(loadImg)).then(() => {
  MAP_NAMES.forEach(getMap);
  state = 'menu';
  window.__tag = { get state() { return state; }, get G() { return G; }, OPT, startGame };
  requestAnimationFrame(loop);
}).catch(err => { document.body.insertAdjacentHTML('beforeend', `<p style="color:#fff">Could not load the game: ${err}</p>`); });
