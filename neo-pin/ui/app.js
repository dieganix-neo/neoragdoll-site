// The window's behaviour. Pinning, fading and the hotkey are done by src/main.cpp;
// the two sides talk in plain strings: "name|value|value".
const $ = id => document.getElementById(id);
const host = window.chrome?.webview, MAC = !!window.neoMac;
const send = (...parts) => host?.postMessage(parts.join('|'));

const DEFAULT_KEY = { mods: 3, vk: 80, label: MAC ? 'Control+Option+P' : 'Ctrl+Alt+P' };
const HELP = 'Drag me onto a window';
const NOTES = {
  pinned: ['Pinned!'],
  unpinned: ['Unpinned'],
  already: ['Already pinned'],
  nothing: ['No window there'],
  hung: ['That window is not responding', true],
  refused: ['Run NEO Pin as admin for that app', true],
  taken: ['Another app uses that hotkey', true],
  screen: ['Allow Screen Recording first', true],   // Mac
};
let key = DEFAULT_KEY, listening = false, carrying = false;

// Sizes where every pixel of the font and the pin covers whole screen pixels, also when Windows scales the screen.
function sharp() {
  const r = devicePixelRatio, fit = r < 1 ? Math.round : Math.floor, whole = n => Math.max(1, fit(n * r)) / r;
  document.documentElement.style.setProperty('--f16', `${8 * whole(2)}px`);
  document.documentElement.style.setProperty('--px', `${whole(4)}px`);
  $('art').style.width = `${$('art').width * whole(4)}px`;
}
function drawPin() {
  const [colours, drawing] = $('pin-art').textContent.trim().replace(/\r/g, '').split('\n\n').map(s => s.split('\n'));
  const at = Object.fromEntries(colours.map(l => l.split(' '))), art = $('art'), c = art.getContext('2d');
  art.width = drawing[0].length; art.height = drawing.length;
  drawing.forEach((row, y) => [...row].forEach((k, x) => { if (at[k]) { c.fillStyle = '#' + at[k]; c.fillRect(x, y, 1, 1); } }));
}
drawPin(); sharp();
addEventListener('resize', sharp);
// The window is exactly as tall as what is in it.
new ResizeObserver(() => send('height', Math.ceil($('bar').offsetHeight + document.querySelector('main').offsetHeight))).observe(document.querySelector('main'));

// ---------- the line next to the pin ----------
let quiet = 0;
function say(text = HELP, warn = false) { $('say').textContent = text; $('say').classList.toggle('warn', warn); }
function note(name) {
  const [text, warn] = NOTES[name] ?? []; if (!text) return;
  say(text, warn); clearTimeout(quiet); quiet = setTimeout(() => { if (!carrying) say(); }, warn ? 6000 : 1800);
}

// ---------- the pin ----------
$('pin').addEventListener('pointerdown', e => { if (e.button === 0 && !carrying) send('pickup'); });
$('pin').addEventListener('click', e => { if (e.detail === 0 && !carrying) send('pickup'); });   // with the keyboard

// ---------- pinned windows ----------
const rows = new Map();
function makeRow(id) {
  const row = document.createElement('div'), name = document.createElement('b'), off = document.createElement('button'), fade = document.createElement('input');
  row.className = 'row glass';
  off.title = 'Unpin'; off.innerHTML = '<svg width="10" height="10" viewBox="0 0 12 12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M1.500 1.500l9 9M10.500 1.500l-9 9"/></svg>';
  off.addEventListener('click', () => send('unpin', id));
  fade.type = 'range'; fade.className = 'fade'; fade.min = 20; fade.max = 100; fade.title = 'See-through';
  fade.addEventListener('input', () => { paint(fade); send('fade', id, fade.value); });
  row.append(name, off, fade); $('list').prepend(row);
  return { row, name, off, fade };
}
function paint(fade) { fade.style.setProperty('--at', `${(fade.value - 20) / 80 * 100}%`); }
function showPins(text) {
  const now = text ? text.split('\x1e').map(p => p.split('\x1f')) : [];
  for (const [id, r] of rows) if (!now.some(p => p[0] === id)) { r.row.remove(); rows.delete(id); }
  for (const [id, opacity, title] of now) {
    if (!rows.has(id)) rows.set(id, makeRow(id));
    const r = rows.get(id);
    r.name.textContent = r.name.title = title; r.off.setAttribute('aria-label', `Unpin ${title}`); r.fade.setAttribute('aria-label', `How solid ${title} is`);
    if (document.activeElement !== r.fade || !r.fade.matches(':active')) r.fade.value = opacity;
    paint(r.fade);
  }
}

// ---------- hotkey ----------
function drawKey() {
  $('key').textContent = listening ? 'Press keys' : key?.label ?? 'None'; $('key').classList.toggle('listening', listening);
  $('key').title = listening ? 'Backspace for no hotkey' : 'Pins or unpins the window you are using. Click to change it.';
}
const sendKey = () => send('hotkey', key?.mods ?? 0, key?.vk ?? 0);
// While waiting for a new hotkey the old one is off, so pressing it again just keeps it.
function listen(on) { if (on === listening) return; listening = on; if (on) send('hotkey', 0, 0); else sendKey(); drawKey(); }
$('key').addEventListener('click', () => listen(!listening));
$('key').addEventListener('blur', () => listen(false));
function keyLabel(e) {
  const named = { ' ': 'Space', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc', Delete: 'Del', Insert: 'Ins', PageUp: 'PgUp', PageDown: 'PgDn' };
  const key = e.code.startsWith('Numpad') ? 'Num ' + (e.code.slice(6).length === 1 ? e.code.slice(6) : ({ Add: '+', Subtract: '-', Multiply: '*', Divide: '/', Decimal: '.' })[e.code.slice(6)] ?? e.code.slice(6))
    : /^(Key|Digit)/.test(e.code) ? (e.keyCode >= 48 && e.keyCode <= 90 ? String.fromCharCode(e.keyCode) : e.code.replace(/^(Key|Digit)/, '')) : named[e.key] ?? (e.key.length === 1 ? e.key.toUpperCase() : e.key);
  return [e.ctrlKey && (MAC ? 'Control' : 'Ctrl'), e.altKey && (MAC ? 'Option' : 'Alt'), e.shiftKey && 'Shift', key].filter(Boolean).join('+');
}
addEventListener('keydown', e => {
  if (!listening) return;
  e.preventDefault(); e.stopPropagation();
  if (['Control', 'Alt', 'AltGraph', 'Shift', 'Meta'].includes(e.key) || !e.keyCode || e.keyCode === 229 || e.repeat) return;
  const mods = (e.altKey ? 1 : 0) | (e.ctrlKey ? 2 : 0) | (e.shiftKey ? 4 : 0);
  if (e.key === 'Escape' && !mods) return listen(false);
  if (e.key === 'Backspace' && !mods) key = null;
  else if (!(mods & 3) && !/^F\d+$/.test(e.key)) return;   // a plain letter would stop working everywhere else
  else key = { mods, vk: e.keyCode, label: keyLabel(e) };
  listen(false); send('save', JSON.stringify({ key }));
}, true);

// ---------- window ----------
$('bar').addEventListener('pointerdown', e => { if (e.button === 0 && !e.target.closest('button')) send('drag'); });
$('min').addEventListener('click', () => send('minimize'));
function leave() { document.body.classList.add('closing'); setTimeout(() => send('quit'), 170); }
$('close').addEventListener('click', leave);
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('dragstart', e => e.preventDefault());

// ---------- messages from the app ----------
const HANDLERS = {
  init(text) {
    let saved; try { saved = JSON.parse(text); } catch {}
    const k = saved?.key;
    key = k === null ? null : k && k.vk > 0 && k.vk < 255 ? { mods: k.mods & 7, vk: k.vk | 0, label: String(k.label).slice(0, 40) } : DEFAULT_KEY;
    say(); drawKey(); sendKey(); send('shown');
  },
  shown() { document.body.classList.add('shown'); },
  carrying(on) {
    carrying = on === '1'; document.body.classList.toggle('carrying', carrying);
    clearTimeout(quiet); say(carrying ? 'Drop it, or click a window' : HELP);
  },
  pins: showPins,
  note,
  hotkeyfailed() { note('taken'); },   // Mac
  active(on) { motes(on === '1'); document.body.classList.toggle('asleep', on !== '1'); },
  leave,
};
function receive(message) {
  const cut = message.indexOf('|');
  HANDLERS[cut < 0 ? message : message.slice(0, cut)]?.(cut < 0 ? '' : message.slice(cut + 1));   // titles can hold a "|", so the rest stays whole
}

// ---------- drifting motes, as on the passwords site ----------
const motes = (() => {
  const canvas = $('motes'), ctx = canvas.getContext('2d');
  const tones = ['214,226,255', '196,181,255', '255,255,255', '150,200,255'];
  const sprites = tones.map(c => Array.from({ length: 8 }, (_, i) => {
    const s = document.createElement('canvas'); s.width = s.height = 48;
    const x = s.getContext('2d'), g = x.createRadialGradient(24, 24, 0, 24, 24, 24), b = i / 7;
    g.addColorStop(0, `rgba(${c},1)`); g.addColorStop(.2 + .15 * b, `rgba(${c},${.9 - .5 * b})`); g.addColorStop(.45 + .25 * b, `rgba(${c},${.12 + .1 * b})`); g.addColorStop(1, `rgba(${c},0)`);
    x.fillStyle = g; x.fillRect(0, 0, 48, 48); return s;
  }));
  let w, h, last = 0, clock = 0, frame = 0, awake = true;
  const make = y => { const z = Math.random() ** 1.6; return { x: Math.random(), y: y ?? Math.random(), z, size: 1 + z * 3.6, speed: .006 + z * .018, sway: Math.random() * 6.28, tone: Math.random() < .45 ? 0 : Math.random() < .5 ? 1 : Math.random() < .6 ? 2 : 3, blur: Math.min(7, Math.round(Math.abs(z - .55) * 12)) }; };
  const all = Array.from({ length: 45 }, () => make());
  function resize() { w = innerWidth; h = innerHeight; const r = devicePixelRatio; canvas.width = w * r; canvas.height = h * r; ctx.setTransform(r, 0, 0, r, 0, 0); }
  function draw(now) {
    const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now; clock += dt;
    ctx.clearRect(0, 0, w, h); ctx.globalCompositeOperation = 'lighter';
    for (const m of all) {
      m.y -= m.speed * dt * (1 + .3 * Math.sin(clock * .3 + m.sway)); m.x += (Math.sin(clock * .25 + m.sway) * .007 + .0024) * dt;
      if (m.y < -.05) Object.assign(m, make(1.05)); if (m.x > 1.05) m.x = -.05;
      const beam = Math.exp(-((m.x - .78 + m.y * .35) ** 2) * 18) * (1 - m.y), twinkle = .55 + .45 * Math.sin(clock * (1 + m.z * 2) + m.sway * 3), s = m.size * (3 + m.blur * .9);
      ctx.globalAlpha = Math.min(1, (.25 + .45 * m.z + .7 * beam) * twinkle); ctx.drawImage(sprites[m.tone][m.blur], m.x * w - s / 2, m.y * h - s / 2, s, s);
    }
    frame = awake && !matchMedia('(prefers-reduced-motion: reduce)').matches ? requestAnimationFrame(draw) : 0;
  }
  addEventListener('resize', resize); resize(); frame = requestAnimationFrame(draw);
  // Asleep while another app is in front, so nothing is drawn while you play.
  return on => { awake = on; if (on && !frame) { last = 0; frame = requestAnimationFrame(draw); } };
})();

if (host) { host.addEventListener('message', e => receive(e.data)); send('ready'); }
else {   // opened in a normal browser, to look at the design
  receive('init|{}'); receive('shown');
  receive('pins|1\x1f100\x1fUntitled - Notepad\x1e2\x1f60\x1fNEO - Google Chrome');
}
