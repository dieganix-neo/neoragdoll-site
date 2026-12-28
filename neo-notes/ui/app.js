// NEO Notes, the part around Notes: it draws the pins as one picture, which src/main.cpp puts on top of
// every other window, and has their settings. The two sides talk in plain strings, "name|value|value".
const $ = id => document.getElementById(id);
const MAC = !!window.neoMac, host = window.chrome?.webview, notes = window.neoNotes;
const send = (...parts) => host?.postMessage(parts.join('|'));

const DEFAULTS = {
  show: true, size: 24, shade: 70, through: true, window: null, pins: null,   // where the window is, and the pins
  keys: [{ mods: 3, vk: 78, label: MAC ? 'Control+Option+N' : 'Ctrl+Alt+N' }, { mods: 3, vk: 86, label: MAC ? 'Control+Option+V' : 'Ctrl+Alt+V' }],
};
let settings = { ...DEFAULTS }, taken = [false, false], listening = null, ready = false;
const key = k => k && k.vk > 0 && k.vk < 255 ? { mods: k.mods & 7, vk: k.vk | 0, label: String(k.label).slice(0, 40) } : null;
const numbers = (a, n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite) ? a.map(Math.trunc) : null;
function clean(raw) {
  const s = { ...DEFAULTS, ...raw };
  return {
    show: !!s.show, size: [16, 24, 32, 48].includes(s.size) ? s.size : DEFAULTS.size, through: !!s.through,
    shade: Number.isFinite(s.shade) ? Math.min(100, Math.max(0, s.shade)) : DEFAULTS.shade,
    window: numbers(s.window, 4), pins: numbers(s.pins, 4),
    keys: [0, 1].map(i => Array.isArray(s.keys) ? key(s.keys[i]) : DEFAULTS.keys[i]),
  };
}
function set(changes) { Object.assign(settings, changes); send('save', JSON.stringify(settings)); draw(); }

// ---------- the pins ----------
const COLOR = { green: '#4fd46b', red: '#ff5a4a', blue: '#5fb4ff', purple: '#c08bff', gold: '#ffd84d', orange: '#ffae4d', pink: '#ff7ab8', cyan: '#5fd8ff' };
const LINES = 14;   // of one pin; the rest is a "…"
const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });

// Breaks a text into lines that fit
function wrap(text, wide) {
  const lines = [];
  for (const raw of text.split('\n')) {
    let line = '';
    for (let word of raw.replaceAll('\t', '  ').split(/(?<=\s)/)) {
      if (ctx.measureText((line + word).trimEnd()).width <= wide) { line += word; continue; }
      if (line.trim()) lines.push(line.trimEnd());
      line = '';
      while (ctx.measureText(word.trimEnd()).width > wide) {   // one very long word
        const letters = [...word]; let n = letters.length;
        while (n > 1 && ctx.measureText(letters.slice(0, n).join('')).width > wide) n--;
        lines.push(letters.slice(0, n).join('')); word = letters.slice(n).join('');
      }
      line = word;
    }
    lines.push(line.trimEnd());
    if (lines.length > LINES) break;
  }
  return lines;
}

// Drawn in whole screen pixels: one pixel of the font is u of them, and everything else is a multiple of u.
function picture(pins) {
  const size = settings.size * (MAC ? devicePixelRatio : 1), u = size / 8, step = size + 2 * u, pad = 4 * u, bar = 2 * u, gap = 2 * u, wide = 19 * size;
  const font = `${size}px "NEO Pixel 8","Segoe UI","Segoe UI Emoji",sans-serif`, tall = Math.max(300, screen.availHeight * devicePixelRatio - 80);
  ctx.font = font;
  const cards = []; let height = 0;
  for (const [i, p] of pins.entries()) {
    const color = COLOR[p.place?.color] || COLOR.gold;
    const body = p.text ? wrap(p.text, wide) : [];
    if (body.length > LINES) { body.length = LINES; body[LINES - 1] = body[LINES - 1].slice(0, -1) + '…'; }
    const lines = [...(p.title ? wrap(p.title, wide).slice(0, 2).map(t => [t, color]) : []), ...body.map(t => [t, '#ffffff'])];
    let card = { lines, color, h: lines.length * step + 2 * pad - 2 * u };
    const left = pins.length - i, room = left > 1 ? step + 2 * pad + gap : 0;
    if (cards.length && height + card.h + room > tall) { card = { lines: [[`${left} more`, '#b6bccb']], color: '#8b93ad', h: step + 2 * pad - 2 * u }; cards.push(card); height += card.h + gap; break; }
    cards.push(card); height += card.h + gap;
  }
  const w = Math.ceil(Math.max(...cards.flatMap(c => c.lines.map(l => ctx.measureText(l[0]).width)))) + bar + 2 * pad + u, h = height - gap;
  canvas.width = w; canvas.height = h;
  ctx.font = font; ctx.textBaseline = 'alphabetic';
  let y = 0;
  for (const c of cards) {
    ctx.globalAlpha = settings.shade / 100; ctx.fillStyle = '#080b16'; ctx.fillRect(bar, y, w - bar, c.h);
    ctx.globalAlpha = 1; ctx.fillStyle = c.color; ctx.fillRect(0, y, bar, c.h);
    c.lines.forEach(([text, color], n) => {
      const x = bar + pad, base = y + pad + n * step + 7 * u;
      ctx.fillStyle = '#000000c0'; ctx.fillText(text, x + u, base + u);   // a hard shadow, to read it on snow too
      ctx.fillStyle = color; ctx.fillText(text, x, base);
    });
    y += c.h + gap;
  }
  return ctx.getImageData(0, 0, w, h);
}
// Windows wants blue first, and colours already multiplied by how solid they are
function bytes({ data }) {
  const out = new Uint8Array(data.length); let s = '';
  for (let i = 0; i < data.length; i += 4) { const a = data[i + 3]; out[i] = data[i + 2] * a / 255; out[i + 1] = data[i + 1] * a / 255; out[i + 2] = data[i] * a / 255; out[i + 3] = a; }
  for (let i = 0; i < out.length; i += 32768) s += String.fromCharCode(...out.subarray(i, i + 32768));
  return btoa(s);
}
let shown = '';
function paint() {
  if (!ready) return;
  const pins = settings.show ? notes.pins() : [];
  const now = JSON.stringify([pins.map(p => [p.title, p.text, p.place?.color]), settings.size, settings.shade]);
  if (now === shown) return;
  shown = now;
  if (!pins.length) { send('pins', 0, 0); return; }
  const image = picture(pins);
  send('pins', image.width, image.height, bytes(image));
}
notes.changed = paint;

// ---------- settings ----------
function put(el, text) { if (el.textContent !== text) el.textContent = text; }
function draw() {
  $('eye').setAttribute('aria-pressed', settings.show);
  $('eye').title = `${settings.show ? 'Hide' : 'Show'} the pins${settings.keys[0] && !taken[0] ? ` (${settings.keys[0].label})` : ''}`; $('eye').setAttribute('aria-label', $('eye').title);
  for (const b of $('sizes').children) b.setAttribute('aria-checked', +b.dataset.size === settings.size);
  $('shade').value = settings.shade; $('through').setAttribute('aria-checked', settings.through);
  for (const i of [0, 1]) { put($('key' + i), listening === i ? 'Press a key' : settings.keys[i]?.label ?? 'None'); $('key' + i).classList.toggle('listening', listening === i); }
  const clash = taken.findIndex((t, i) => t && settings.keys[i]);
  $('note').hidden = clash < 0; $('note').classList.toggle('bad', clash >= 0);
  put($('note'), clash < 0 ? '' : `Another app already uses ${settings.keys[clash].label}. Pick another key.`);
  paint();
}
function openSettings(on) { if (!on) listen(null); document.body.classList.toggle('settings', on); draw(); if (on) $('back').focus({ preventScroll: true }); }
$('eye').addEventListener('click', () => set({ show: !settings.show }));
$('gear').addEventListener('click', () => openSettings(!document.body.classList.contains('settings')));
$('back').addEventListener('click', () => openSettings(false));
$('sizes').addEventListener('click', e => { const s = +e.target.dataset.size; if (s) set({ size: s }); });
$('shade').addEventListener('input', () => set({ shade: +$('shade').value }));
$('through').addEventListener('click', () => { set({ through: !settings.through }); send('through', +settings.through); });

function sendKeys() {
  taken = [false, false];
  for (const i of [0, 1]) send('hotkey', i, 0, 0);
  settings.keys.forEach((k, i) => { if (k) send('hotkey', i, k.mods, k.vk); });
}
// While waiting for a key the hotkeys are off, so pressing one sets it instead of using it.
function listen(i) {
  if (i === listening) return;
  listening = i;
  if (i === null) sendKeys(); else for (const n of [0, 1]) send('hotkey', n, 0, 0);
  draw();
}
function setKey(i, k) { listening = null; const keys = settings.keys.map((old, n) => n === i ? k : k && old?.vk === k.vk && old.mods === k.mods ? null : old); settings.keys = keys; sendKeys(); set({ keys }); }
for (const i of [0, 1]) {
  $('key' + i).addEventListener('click', () => listen(listening === i ? null : i));
  $('clear' + i).addEventListener('click', () => setKey(i, null));
}
function keyLabel(e) {
  const named = { ' ': 'Space', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc', Delete: 'Del', Insert: 'Ins', PageUp: 'PgUp', PageDown: 'PgDn' };
  const name = e.code.startsWith('Numpad') ? 'Num ' + e.code.slice(6) : /^(Key|Digit)/.test(e.code) ? (e.keyCode >= 48 && e.keyCode <= 90 ? String.fromCharCode(e.keyCode) : e.code.replace(/^(Key|Digit)/, '')) : named[e.key] ?? (e.key.length === 1 ? e.key.toUpperCase() : e.key);
  return [e.ctrlKey && (MAC ? 'Control' : 'Ctrl'), e.altKey && (MAC ? 'Option' : 'Alt'), e.shiftKey && 'Shift', name].filter(Boolean).join('+');
}
addEventListener('keydown', e => {
  if (listening !== null) {
    e.preventDefault(); e.stopPropagation();
    if (['Control', 'Alt', 'AltGraph', 'Shift', 'Meta'].includes(e.key) || !e.keyCode || e.keyCode === 229 || e.repeat) return;
    // A letter alone as a hotkey would swallow that letter in every app, so it needs Ctrl or Alt
    if (/^(Key|Digit|Space|Enter|Backspace|Tab)/.test(e.code) && !e.ctrlKey && !e.altKey) { if (e.key === 'Tab') return; put($('key' + listening), MAC ? 'Add Control or Option' : 'Add Ctrl or Alt'); return; }
    setKey(listening, { mods: (e.altKey ? 1 : 0) | (e.ctrlKey ? 2 : 0) | (e.shiftKey ? 4 : 0), vk: e.keyCode, label: keyLabel(e) });
  } else if (e.key === 'Escape') {
    e.preventDefault();
    if (document.body.classList.contains('settings')) openSettings(false); else $('notes-root').querySelector('.nt-back')?.click();
  }
}, true);

// ---------- the window ----------
$('bar').addEventListener('pointerdown', e => { if (e.button === 0 && !e.target.closest('button')) send('drag', 2); });
for (const edge of document.querySelectorAll('.edge')) edge.addEventListener('pointerdown', e => { if (e.button === 0) send('drag', edge.dataset.at); });
$('min').addEventListener('click', () => send('minimize'));
// What was just typed is saved, and sent if it syncs, before the window goes
async function leave() {
  dispatchEvent(new Event('pagehide'));
  for (let i = 0; i < 20 && notes.waiting(); i++) await new Promise(r => setTimeout(r, 100));
  send('quit');
}
$('close').addEventListener('click', leave);
addEventListener('contextmenu', e => { if (!e.target.closest('input,textarea')) e.preventDefault(); });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { if (!e.target.closest('input,textarea')) e.preventDefault(); });

const HANDLERS = {
  init(text) {
    let raw; try { raw = JSON.parse(text); } catch { /* a broken file starts fresh */ }
    settings = clean(raw);
    if (settings.window) send('window', ...settings.window);
    if (settings.pins) send('pinsat', ...settings.pins);
    send('through', +settings.through); sendKeys();
    document.fonts.load('16px "NEO Pixel 8"').finally(() => { ready = true; draw(); send('shown'); });
  },
  windowat(...at) { set({ window: at.map(Number) }); },
  pinsat(...at) { set({ pins: at.map(Number) }); },
  hotkeyfailed(i) { taken[+i] = true; draw(); },
  hotkey(i) { if (i === '0') set({ show: !settings.show }); },
  copied(text) { if (notes.pin(text) && !settings.show) set({ show: true }); },   // from the second hotkey
  tick() { if (settings.show || !document.hidden) notes.sync(); },
  leave,
};
function receive(message) {
  const cut = message.indexOf('|'), name = cut < 0 ? message : message.slice(0, cut), rest = cut < 0 ? '' : message.slice(cut + 1);
  HANDLERS[name]?.(...(name === 'init' || name === 'copied' ? [rest] : rest.split('|')));
}
$('notes-open').click();
if (host) { host.addEventListener('message', e => receive(e.data)); send('ready'); }
else receive('init|{}');   // opened in a normal browser, to look at the design
