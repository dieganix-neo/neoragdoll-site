// The window's behaviour. The time itself is kept by src/main.cpp, so it stays
// right while this page sleeps; the page only draws it. The two sides talk in
// plain strings: "name|value|value".
const $ = id => document.getElementById(id);
const host = window.chrome?.webview, MAC = !!window.neoMac;
const send = (...parts) => host?.postMessage(parts.join('|'));

const STOPWATCH = 0, COUNTDOWN = 1, LONGEST = 359999;       // 99:59:59 in seconds
const FULL = [320, 274], MINI = [208, 64];
const PRESETS = [['1m', 60], ['5m', 300], ['10m', 600], ['30m', 1800], ['1h', 3600]];
const DEFAULTS = {
  mode: STOPWATCH, duration: 300, sound: true, top: true, mini: false, place: null,
  keys: [{ mods: 0, vk: 120, label: 'F9' }, { mods: 0, vk: 121, label: 'F10' }],
};
let settings = { ...DEFAULTS };
let clocks = [{ running: false, ms: 0 }, { running: false, ms: 0 }], at = 0;   // as last heard from the app, at that moment
let typed = null;                                            // digits being typed as a new countdown
let taken = [false, false];                                  // hotkeys another app already has

// Text sizes where every pixel of the font covers whole screen pixels, also when Windows scales the screen.
function sharpText() {
  const r = devicePixelRatio, fit = r < 1 ? Math.round : Math.floor;
  for (const n of [2, 4, 6, 8]) document.documentElement.style.setProperty(`--f${n * 8}`, `${8 * Math.max(1, fit(n * r)) / r}px`);
}
sharpText();
addEventListener('resize', sharpText);

// ---------- settings ----------
const key = k => k && k.vk > 0 && k.vk < 255 ? { mods: k.mods & 7, vk: k.vk | 0, label: String(k.label).slice(0, 40) } : null;
function clean(raw) {
  const s = { ...DEFAULTS, ...raw };
  return {
    mode: s.mode === COUNTDOWN ? COUNTDOWN : STOPWATCH,
    duration: Number.isFinite(s.duration) ? Math.min(LONGEST, Math.max(1, Math.trunc(s.duration))) : DEFAULTS.duration,
    sound: !!s.sound, top: !!s.top, mini: !!s.mini,
    place: Array.isArray(s.place) && s.place.length === 2 && s.place.every(Number.isFinite) ? s.place.map(Math.trunc) : null,
    keys: [0, 1].map(i => Array.isArray(s.keys) ? key(s.keys[i]) : DEFAULTS.keys[i]),
  };
}
function set(changes) { Object.assign(settings, changes); send('save', JSON.stringify(settings)); }

// ---------- the time ----------
const now = clock => clock.ms + (clock.running ? performance.now() - at : 0);
const shown = () => clocks[settings.mode];
const total = () => settings.duration * 1000;
const ended = () => !clocks[COUNTDOWN].running && settings.duration > 0 && clocks[COUNTDOWN].ms >= total();
const two = n => String(n).padStart(2, '0');

function parts() {
  if (settings.mode === STOPWATCH) {
    const tenths = Math.floor(now(shown()) / 100), s = Math.floor(tenths / 10);
    return s < 3600 ? [`${two(Math.floor(s / 60))}:${two(s % 60)}`, `.${tenths % 10}`] : [`${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`, ''];
  }
  if (typed !== null) {
    const d = typed.padStart(6, '0');
    return [typed.length > 4 ? `${d.slice(0, 2)}:${d.slice(2, 4)}:${d.slice(4)}` : `${d.slice(2, 4)}:${d.slice(4)}`, ''];
  }
  const s = Math.ceil(Math.max(0, total() - now(shown())) / 1000);
  return [s < 3600 ? `${two(Math.floor(s / 60))}:${two(s % 60)}` : `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`, ''];
}

let cells = '';
function drawTime() {
  const [big, small] = parts(), shape = big.replace(/\d/g, '0') + small.replace(/\d/g, '0');
  if (shape !== cells) {
    cells = shape;
    $('time').replaceChildren(...[...shape].map((c, i) => {
      const span = document.createElement('span');
      span.className = (c === '0' ? '' : 'dot ') + (i >= big.length ? 'small' : '');
      if (i === shape.length - 1) span.classList.add('last');
      return span;
    }));
    document.body.classList.toggle('long', big.length > 5);
  }
  [...big + small].forEach((c, i) => { const span = $('time').children[i]; if (span.textContent !== c) span.textContent = c; });
  if (settings.mode === COUNTDOWN) {
    const left = Math.max(0, total() - now(shown()));
    $('left').firstElementChild.style.transform = `scaleX(${total() ? left / total() : 0})`;
    document.body.classList.toggle('last10', shown().running && left <= 10000);
  } else document.body.classList.remove('last10');
}
// Redraws just when the next digit changes instead of 60 times a second: a game may be running underneath.
let next = 0;
function run() {
  clearTimeout(next); drawTime();
  if (!shown().running) return;
  const ms = now(shown());
  next = setTimeout(run, settings.mode === STOPWATCH ? 101 - ms % 100 : Math.min(250, Math.max(10, (total() - ms) % 1000 + 1)));
}

const label = (name, i) => settings.keys[i] && !taken[i] ? `${name} (${settings.keys[i].label})` : name;
function put(el, text) { if (el.textContent !== text) el.textContent = text; }
function draw() {
  const clock = shown(), body = document.body.classList, idle = !clock.running && clock.ms === 0;
  const down = settings.mode === COUNTDOWN, done = down && ended();
  body.toggle('countdown', down); body.toggle('idle', idle); body.toggle('running', clock.running);
  body.toggle('done', done); body.toggle('paused', !clock.running && !idle && !done);
  body.toggle('typing', typed !== null); body.toggle('mini', settings.mini);
  for (const m of [STOPWATCH, COUNTDOWN]) {
    $('tab' + m).setAttribute('aria-selected', settings.mode === m);
    $('tab' + m).classList.toggle('busy', clocks[m].running);
  }
  $('tab1').classList.toggle('ended', ended());

  const word = clock.running ? 'Pause' : done ? 'Again' : idle ? 'Start' : 'Resume';
  put($('toggle'), label(word, 0)); put($('reset'), label('Reset', 1));
  $('toggle').disabled = down && settings.duration === 0; $('reset').disabled = idle;
  $('mini-toggle').title = word; $('mini-toggle').setAttribute('aria-label', word);
  $('mini-toggle').querySelector('path').setAttribute('d', clock.running ? 'M2 1h3.5v12H2zM8.5 1H12v12H8.5z' : 'M3 1h2v1h2v1h2v1h2v1h2v4h-2v1H9v1H7v1H5v1H3z');

  const clash = taken.findIndex((t, i) => t && settings.keys[i]);
  const chips = down && idle && typed === null && clash < 0;
  $('chips').hidden = !chips; $('status').hidden = chips;
  for (const c of $('chips').children) c.setAttribute('aria-pressed', +c.dataset.seconds === settings.duration);
  $('status').classList.toggle('bad', idle && clash >= 0 && typed === null);
  put($('status'), typed !== null ? 'Type a time, then Enter' : done ? 'Time is up' : !clock.running && !idle ? 'Paused'
    : idle ? (clash >= 0 ? `Another app uses ${settings.keys[clash].label}` : 'Ready')
    : down ? `Ends at ${new Date(Date.now() + total() - now(clock)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Running');
  drawSettings(); run();
}

function setMode(mode) { endTyping(); set({ mode }); send('mode', mode); draw(); }
function setDuration(seconds) { set({ duration: Math.min(LONGEST, Math.max(0, seconds)) }); send('duration', total()); }
for (const m of [STOPWATCH, COUNTDOWN]) $('tab' + m).addEventListener('click', () => setMode(m));
for (const [name, seconds] of PRESETS) {
  const b = document.createElement('button');
  b.className = 'chip'; b.textContent = name; b.dataset.seconds = seconds;
  b.addEventListener('click', () => { setDuration(seconds); draw(); });
  $('chips').append(b);
}
function toggle() { endTyping(); if (!$('toggle').disabled) send('toggle'); }
$('toggle').addEventListener('click', toggle); $('mini-toggle').addEventListener('click', toggle);
$('reset').addEventListener('click', () => send('reset'));

// ---------- typing a countdown: digits come in from the right, as on a microwave ----------
const canType = () => settings.mode === COUNTDOWN && !shown().running && shown().ms === 0 && !settings.mini && !document.body.classList.contains('settings');
let before = 0;
function type(digits) {
  if (typed === null) before = settings.duration;
  typed = digits.replace(/^0+/, '').slice(0, 6);
  const d = typed.padStart(6, '0');
  setDuration(+d.slice(0, 2) * 3600 + +d.slice(2, 4) * 60 + +d.slice(4));
  draw();
}
function endTyping(keep = true) {
  if (typed === null) return;
  typed = null;
  if (!keep || !settings.duration) setDuration(before);
  draw();
}
$('time').addEventListener('click', () => { if (canType() && typed === null) { before = settings.duration; typed = ''; draw(); } });
addEventListener('pointerdown', e => { if (typed !== null && !e.target.closest('#time')) endTyping(); }, true);
addEventListener('keydown', e => {
  if (listening !== null || e.ctrlKey || e.altKey || e.metaKey) return;
  const onButton = document.activeElement?.tagName === 'BUTTON';
  if (e.key === 'Escape') { if (typed !== null) endTyping(false); else if (document.body.classList.contains('settings')) openSettings(false); else return; }
  else if (document.body.classList.contains('settings')) return;
  else if (/^\d$/.test(e.key) && canType()) { if ((typed ?? '').length < 6) type((typed ?? '') + e.key); }
  else if (e.key === 'Backspace' && typed !== null) type(typed.slice(0, -1));
  else if (e.key === 'Enter' && typed !== null) endTyping();
  else if (e.key === ' ' && !onButton && !e.repeat) toggle();
  else return;
  e.preventDefault();
});
$('time').addEventListener('wheel', e => {
  if (!canType()) return;
  endTyping();
  const minutes = settings.duration / 60, to = e.deltaY < 0 ? Math.floor(minutes) + 1 : Math.ceil(minutes) - 1;
  setDuration(Math.max(1, to) * 60); draw();
}, { passive: true });

// ---------- settings page and hotkeys ----------
let listening = null;
function sendKeys() {
  taken = [false, false];
  for (const i of [0, 1]) send('hotkey', i, 0, 0);
  settings.keys.forEach((k, i) => { if (k) send('hotkey', i, k.mods, k.vk); });
}
function drawSettings() {
  for (const i of [0, 1]) {
    const text = listening === i ? 'Press a key' : settings.keys[i]?.label ?? 'None';
    put($('key' + i), text); $('key' + i).setAttribute('aria-label', `${['Start / pause', 'Reset'][i]} hotkey: ${text}`);
    $('key' + i).classList.toggle('listening', listening === i);
  }
  $('sound').setAttribute('aria-checked', settings.sound); $('top').setAttribute('aria-checked', settings.top);
  const clash = taken.findIndex((t, i) => t && settings.keys[i]);
  $('note').classList.toggle('bad', clash >= 0);
  put($('note'), clash >= 0 ? `Another app already uses ${settings.keys[clash].label}. Pick another key.` : 'Hotkeys also work while you are in a game.');
}
function openSettings(on) {
  endTyping(); if (!on) listen(null);
  document.body.classList.toggle('settings', on); $('title').textContent = on ? 'Settings' : 'NEO Timer'; draw();
}
$('gear').addEventListener('click', () => openSettings(true));
$('back').addEventListener('click', () => openSettings(false));
$('sound').addEventListener('click', () => { set({ sound: !settings.sound }); send('sound', +settings.sound); if (settings.sound) send('preview'); drawSettings(); });
$('top').addEventListener('click', () => { set({ top: !settings.top }); send('top', +settings.top); drawSettings(); });

// While waiting for a key the hotkeys are switched off, so pressing F9 sets it instead of starting.
function listen(i) {
  if (i === listening) return;
  listening = i;
  if (i === null) sendKeys(); else for (const n of [0, 1]) send('hotkey', n, 0, 0);
  drawSettings();
}
function setKey(i, k) { const keys = settings.keys.map((old, n) => n === i ? k : k && old?.vk === k.vk && old.mods === k.mods ? null : old); set({ keys }); listening = null; sendKeys(); draw(); }
for (const i of [0, 1]) {
  $('key' + i).addEventListener('click', () => listen(listening === i ? null : i));
  $('clear' + i).addEventListener('click', () => setKey(i, null));
}
function keyLabel(e) {
  const named = { ' ': 'Space', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc', Delete: 'Del', Insert: 'Ins', PageUp: 'PgUp', PageDown: 'PgDn' };
  const key = e.code.startsWith('Numpad') ? 'Num ' + (e.code.slice(6).length === 1 ? e.code.slice(6) : ({ Add: '+', Subtract: '-', Multiply: '*', Divide: '/', Decimal: '.' })[e.code.slice(6)] ?? e.code.slice(6))
    : /^(Key|Digit)/.test(e.code) ? (e.keyCode >= 48 && e.keyCode <= 90 ? String.fromCharCode(e.keyCode) : e.code.replace(/^(Key|Digit)/, '')) : named[e.key] ?? (e.key.length === 1 ? e.key.toUpperCase() : e.key);
  return [e.ctrlKey && (MAC ? 'Control' : 'Ctrl'), e.altKey && (MAC ? 'Option' : 'Alt'), e.shiftKey && 'Shift', key].filter(Boolean).join('+');
}
addEventListener('keydown', e => {
  if (listening === null) return;
  e.preventDefault(); e.stopPropagation();
  if (['Control', 'Alt', 'AltGraph', 'Shift', 'Meta'].includes(e.key) || !e.keyCode || e.keyCode === 229 || e.repeat) return;
  setKey(listening, { mods: (e.altKey ? 1 : 0) | (e.ctrlKey ? 2 : 0) | (e.shiftKey ? 4 : 0), vk: e.keyCode, label: keyLabel(e) });
}, true);

// ---------- window ----------
function setMini(mini) { endTyping(); set({ mini }); draw(); send('size', ...(mini ? MINI : FULL)); }
$('shrink').addEventListener('click', () => setMini(true));
$('grow').addEventListener('click', () => setMini(false));
addEventListener('pointerdown', e => { if (e.button === 0 && e.target.closest(settings.mini ? 'body' : '#bar') && !e.target.closest('button')) send('drag'); });
$('min').addEventListener('click', () => send('minimize'));
function leave() { document.body.classList.add('closing'); setTimeout(() => send('quit'), 170); }
$('close').addEventListener('click', leave);
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('dragstart', e => e.preventDefault());
addEventListener('pointerdown', e => {
  const b = e.target.closest?.('.btn'); if (!b || b.disabled) return;
  const r = b.getBoundingClientRect(), d = 2 * Math.hypot(Math.max(e.clientX - r.left, r.right - e.clientX), r.height), s = document.createElement('i');
  s.className = 'ripple'; s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
  b.append(s); setTimeout(() => s.remove(), 600);
});

// ---------- messages from the app ----------
const HANDLERS = {
  init(text) {
    let raw; try { raw = JSON.parse(text); } catch { /* a broken file starts fresh */ }
    settings = clean(raw);
    send('size', ...(settings.mini ? MINI : FULL)); if (settings.place) send('place', ...settings.place);
    send('sound', +settings.sound); send('top', +settings.top); send('duration', total()); send('mode', settings.mode);
    sendKeys(); draw(); send('shown');
  },
  shown() { document.body.classList.add('shown'); },
  state(mode, upRuns, up, downRuns, down) {
    at = performance.now();
    clocks = [{ running: upRuns === '1', ms: +up }, { running: downRuns === '1', ms: +down }];
    if (shown().running) typed = null;   // started with the hotkey while typing
    draw();
  },
  // The countdown can end behind a stopwatch. Show it, unless that would hide a running one.
  finished() { if (!clocks[STOPWATCH].running && settings.mode !== COUNTDOWN) setMode(COUNTDOWN); },
  hotkeyfailed(i) { taken[+i] = true; draw(); },
  moved(x, y) { set({ place: [+x, +y] }); },
  active(on) { document.body.classList.toggle('asleep', on !== '1'); motes(on === '1'); if (on !== '1') endTyping(); },
  leave() { leave(); },
};
function receive(message) {
  const cut = message.indexOf('|'), name = cut < 0 ? message : message.slice(0, cut), rest = cut < 0 ? '' : message.slice(cut + 1);
  HANDLERS[name]?.(...(name === 'init' ? [rest] : rest.split('|')));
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
  const all = Array.from({ length: 26 }, () => make());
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
else { receive('init|{}'); receive('shown'); }   // opened in a normal browser, to look at the design
