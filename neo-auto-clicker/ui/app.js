// The window's behaviour. Clicking, hotkeys and files are done by src/main.cpp;
// the two sides talk in plain strings: "name|value|value".
const $ = id => document.getElementById(id);
const host = window.chrome?.webview, MAC = !!window.neoMac;
const send = (...parts) => host?.postMessage(parts.join('|'));

const DEFAULTS = {
  hours: 0, minutes: 0, seconds: 0, ms: 100, repeat: 0, times: 10, button: 'left', type: 'single', fixed: 0, x: 0, y: 0,
};
const DEFAULT_KEYS = { start: { mods: 0, vk: 117, label: 'F6' }, stop: { mods: 0, vk: 118, label: 'F7' }, toggle: null };
const ACTIONS = ['start', 'stop', 'toggle'];
const NUMBERS = ['hours', 'minutes', 'seconds', 'ms', 'times', 'x', 'y'];

let settings = { ...DEFAULTS }, keys = { ...DEFAULT_KEYS }, language = 'en';
let saved = {};            // what is in the settings file
let running = false, blocked = false, clicks = 0, rate = 0, samples = [], warning = '';
const t = key => LANGUAGES[language][key] ?? LANGUAGES.en[key];

// Text sizes where every pixel of the font covers whole screen pixels, also when Windows scales the screen.
function sharpText() {
  const r = devicePixelRatio, fit = r < 1 ? Math.round : Math.floor;
  for (const n of [2, 3]) document.documentElement.style.setProperty(`--f${n * 8}`, `${8 * Math.max(1, fit(n * r)) / r}px`);
}
sharpText();
addEventListener('resize', sharpText);

// ---------- settings ----------
function clean(raw) {
  const out = { ...DEFAULTS };
  for (const k of NUMBERS) if (Number.isFinite(raw?.[k])) out[k] = Math.trunc(raw[k]);
  for (const k of ['repeat', 'fixed']) out[k] = raw?.[k] ? 1 : 0;
  if (['left', 'right', 'middle'].includes(raw?.button)) out.button = raw.button;
  if (['single', 'double'].includes(raw?.type)) out.type = raw.type;
  return out;
}
function cleanKeys(raw) {
  const out = { ...DEFAULT_KEYS };
  for (const a of ACTIONS) {
    if (!raw || !(a in raw)) continue;
    const k = raw[a];
    out[a] = k && k.vk > 0 && k.vk < 255 ? { mods: k.mods & 7, vk: k.vk | 0, label: String(k.label).slice(0, 40) } : null;
  }
  return out;
}
const interval = () => Math.max(1, ((settings.hours * 60 + settings.minutes) * 60 + settings.seconds) * 1000 + settings.ms);
function push() {
  send('config', interval(), settings.repeat ? Math.max(1, settings.times) : 0, settings.button, settings.type === 'double' ? 2 : 1, settings.fixed, settings.x, settings.y);
}
const store = extra => { saved = { ...saved, ...extra }; send('save', JSON.stringify(saved)); };

function showSettings() {
  for (const k of NUMBERS) $(k).value = settings[k];
  for (const k of ['repeat', 'fixed']) document.querySelector(`input[name=${k}][value="${settings[k]}"]`).checked = true;
  document.querySelector('.times').classList.toggle('faint', !settings.repeat);
  document.querySelector('.xy').classList.toggle('faint', !settings.fixed);
  drawSelects();
}
for (const k of NUMBERS) {
  const input = $(k), signed = k === 'x' || k === 'y';   // screens left of the main one have negative positions
  const set = v => { settings[k] = v; push(); };
  input.addEventListener('input', () => {
    const text = signed ? input.value.replace(/[^\d-]/g, '').replace(/(?!^)-/g, '') : input.value.replace(/\D/g, '');
    if (text !== input.value) input.value = text;
    set(parseInt(text, 10) || 0);
  });
  input.addEventListener('focus', () => {
    input.select();
    if (k === 'times' && !settings.repeat) choose('repeat', 1);
    if (signed && !settings.fixed) choose('fixed', 1);
  });
  input.addEventListener('blur', () => {
    if (k === 'times') settings.times = Math.max(1, settings.times);
    if (interval() === 1) settings.ms = 1;       // all four boxes at zero
    showSettings(); push();
  });
  const step = by => {
    const max = 10 ** input.maxLength - 1, min = signed ? -99999 : 0;
    set(Math.min(signed ? 99999 : max, Math.max(min, settings[k] + by))); input.value = settings[k];
  };
  input.addEventListener('wheel', e => { if (document.activeElement === input) { e.preventDefault(); step(e.deltaY < 0 ? 1 : -1); } }, { passive: false });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); step((e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1)); }
    if (e.key === 'Enter') input.blur();
  });
}
function choose(name, value) { settings[name] = value; showSettings(); push(); }
for (const r of document.querySelectorAll('input[type=radio]')) r.addEventListener('change', () => choose(r.name, +r.value));

// ---------- drop-downs ----------
const SELECTS = {
  language: { options: () => Object.keys(LANGUAGES).map(k => [k, LANGUAGES[k].name]), get: () => language, set: v => { language = v; translate(); store({ language }); } },
  button: { options: () => ['left', 'right', 'middle'].map(k => [k, t(k)]), get: () => settings.button, set: v => choose('button', v) },
  type: { options: () => ['single', 'double'].map(k => [k, t(k)]), get: () => settings.type, set: v => choose('type', v) },
};
let closeMenu = null;
function drawSelects() {
  for (const [id, s] of Object.entries(SELECTS)) {
    const label = s.options().find(o => o[0] === s.get())[1];
    let span = $(id).querySelector('span');
    if (!span) {
      $(id).innerHTML = '<span></span><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5"/></svg>';
      span = $(id).querySelector('span');
    }
    span.textContent = label;
    $(id).setAttribute('aria-description', label);
  }
}
function openMenu(id) {
  const s = SELECTS[id], box = $(id), options = s.options(), menu = document.createElement('ul');
  menu.className = 'menu'; menu.setAttribute('role', 'listbox');
  let at = options.findIndex(o => o[0] === s.get());
  const items = options.map(([value, label]) => {
    const li = document.createElement('li');
    li.textContent = label; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', value === s.get());
    li.addEventListener('pointerenter', () => mark(options.findIndex(o => o[0] === value)));
    li.addEventListener('click', () => pick());
    menu.append(li); return li;
  });
  const mark = i => { at = (i + items.length) % items.length; items.forEach((li, n) => li.classList.toggle('at', n === at)); };
  const pick = () => { const value = options[at][0]; shut(); s.set(value); };
  const r = box.getBoundingClientRect();
  menu.style.minWidth = r.width + 'px'; document.body.append(menu); mark(at);
  menu.style.left = Math.max(8, Math.min(innerWidth - menu.offsetWidth - 8, document.dir === 'rtl' ? r.left : r.right - menu.offsetWidth)) + 'px';
  menu.style.top = Math.min(innerHeight - menu.offsetHeight - 8, r.bottom + 5) + 'px';
  box.setAttribute('aria-expanded', true);
  const onKey = e => {
    if (e.key === 'ArrowDown') mark(at + 1); else if (e.key === 'ArrowUp') mark(at - 1);
    else if (e.key === 'Enter' || e.key === ' ') pick(); else if (e.key === 'Escape' || e.key === 'Tab') shut(); else return;
    e.preventDefault(); e.stopPropagation();
  };
  const onDown = e => { if (!menu.contains(e.target) && !box.contains(e.target)) shut(); };
  const shut = closeMenu = () => {
    closeMenu = null; box.setAttribute('aria-expanded', false); menu.classList.add('out'); setTimeout(() => menu.remove(), 130);
    removeEventListener('keydown', onKey, true); removeEventListener('pointerdown', onDown, true);
  };
  addEventListener('keydown', onKey, true); addEventListener('pointerdown', onDown, true);
}
for (const id of Object.keys(SELECTS)) {
  $(id).setAttribute('aria-haspopup', 'listbox'); $(id).setAttribute('aria-expanded', false);
  $(id).addEventListener('click', () => { const mine = $(id).getAttribute('aria-expanded') === 'true'; closeMenu?.(); if (!mine) openMenu(id); });
}

// ---------- text ----------
function translate() {
  document.documentElement.lang = language; document.dir = LANGUAGES[language].rtl ? 'rtl' : 'ltr';
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of document.querySelectorAll('[data-label]')) { el.setAttribute('aria-label', t(el.dataset.label)); if (el.tagName === 'BUTTON') el.title = t(el.dataset.label); }
  drawSelects(); drawButtons(); drawStatus(); drawKeys();
}
function drawButtons() {
  for (const a of ACTIONS) $(a).textContent = `${t(a)} (${keys[a] ? keys[a].label : '-'})`;
}
function drawStatus() {
  const n = clicks.toLocaleString(language), text = running
    ? (blocked ? t('blocked') : `${n} ${t('clicks')}${rate >= 1 ? ` · ${rate.toLocaleString(language)}/s` : ''}`)
    : warning || (clicks ? `${n} ${t('clicks')}` : t('ready'));
  if ($('status').textContent !== text) $('status').textContent = text;
  document.body.classList.toggle('blocked', running && blocked);
  document.body.classList.toggle('warned', !running && !!warning);
}

// ---------- start and stop ----------
function setRunning(on) {
  running = on; samples = []; rate = 0; blocked = false;
  if (on) { clicks = 0; warning = ''; closeMenu?.(); }
  document.body.classList.toggle('running', on);
  $('start').disabled = on; $('stop').disabled = !on;
  for (const f of document.querySelectorAll('fieldset')) f.disabled = on;
  $('reset').disabled = on;
  drawStatus();
}
function setCount(n, isBlocked) {
  const now = performance.now();
  clicks = n; blocked = isBlocked;
  samples.push([now, n]); while (samples.length > 2 && now - samples[0][0] > 1000) samples.shift();
  const [t0, n0] = samples[0]; if (now - t0 > 250) rate = Math.round((n - n0) * 1000 / (now - t0));
  drawStatus();
}
$('start').addEventListener('click', () => { push(); send('start'); });
$('stop').addEventListener('click', () => send('stop'));
$('toggle').addEventListener('click', () => { push(); send('toggle'); });
$('pick').addEventListener('click', () => send('pick', t('pickHint')));

function flash(id, key) {
  const b = $(id); b.textContent = t(key); b.classList.add('done');
  clearTimeout(b.timer); b.timer = setTimeout(() => { b.textContent = t(b.dataset.t); b.classList.remove('done'); }, 1400);
}
let savingByHand = false;
$('save').addEventListener('click', () => { savingByHand = true; store({ settings, keys, language }); });
$('reset').addEventListener('click', () => {
  settings = { ...DEFAULTS }; keys = { ...DEFAULT_KEYS }; warning = ''; clicks = 0;
  showSettings(); push(); sendKeys(); drawButtons(); drawStatus(); store({ settings, keys }); flash('reset', 'wasReset');
});

// ---------- hotkeys ----------
let listening = null, note = '';
function sendKeys() { for (const a of ACTIONS) send('hotkey', ACTIONS.indexOf(a), 0, 0); for (const a of ACTIONS) if (keys[a]) send('hotkey', ACTIONS.indexOf(a), keys[a].mods, keys[a].vk); }
function drawKeys() {
  $('keys-note').textContent = note || t('keysHelp'); $('keys-note').classList.toggle('bad', !!note);
  $('keys-list').replaceChildren(...ACTIONS.map(a => {
    const row = document.createElement('div'), name = document.createElement('span'), set = document.createElement('button'), clear = document.createElement('button');
    row.className = 'key'; name.textContent = t(a);
    set.className = 'set' + (listening === a ? ' listening' : ''); set.textContent = listening === a ? t('press') : keys[a]?.label ?? t('none'); set.setAttribute('aria-label', `${t(a)}: ${set.textContent}`);
    set.addEventListener('click', () => listen(listening === a ? null : a));
    clear.className = 'clear'; clear.title = t('clear'); clear.setAttribute('aria-label', `${t('clear')}: ${t(a)}`);
    clear.innerHTML = '<svg width="10" height="10" viewBox="0 0 12 12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M1.5 1.5l9 9M10.5 1.5l-9 9"/></svg>';
    clear.addEventListener('click', () => { keys[a] = null; listening = null; note = ''; keysChanged(); });
    row.append(name, set, clear); return row;
  }));
}
// While waiting for a key the old hotkeys are switched off, so pressing F6 sets it instead of starting.
function listen(a) { listening = a; note = ''; if (a) for (const i of [0, 1, 2]) send('hotkey', i, 0, 0); else sendKeys(); drawKeys(); }
function keysChanged() { keys = { ...keys }; sendKeys(); drawKeys(); drawButtons(); store({ keys }); }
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
  const key = { mods: (e.altKey ? 1 : 0) | (e.ctrlKey ? 2 : 0) | (e.shiftKey ? 4 : 0), vk: e.keyCode, label: keyLabel(e) };
  for (const a of ACTIONS) if (keys[a]?.vk === key.vk && keys[a].mods === key.mods) keys[a] = null;   // one key, one job
  keys[listening] = key; listening = null; note = ''; keysChanged();
}, true);
function hotkeyFailed(i) {
  const k = keys[ACTIONS[i]]; if (!k) return;
  warning = note = t('taken').replace('{key}', k.label); drawKeys(); drawStatus();
}
function closeKeys() {
  if (!$('keys').open || $('keys').classList.contains('out')) return;
  if (listening) listen(null);
  $('keys').classList.add('out'); setTimeout(() => { $('keys').close(); $('keys').classList.remove('out'); }, 150);
}
$('hotkeys').addEventListener('click', () => { note = ''; warning = ''; drawStatus(); drawKeys(); $('keys').showModal(); $('keys-done').focus({ focusVisible: false }); });
$('keys-done').addEventListener('click', closeKeys);
$('keys').addEventListener('cancel', e => { e.preventDefault(); closeKeys(); });
$('keys').addEventListener('pointerdown', e => { if (e.target === $('keys')) { const r = $('keys').getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeKeys(); } });

// ---------- window ----------
$('bar').addEventListener('pointerdown', e => { if (e.button === 0 && !e.target.closest('button')) { closeMenu?.(); send('drag'); } });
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
    try { saved = JSON.parse(text) || {}; } catch { saved = {}; }
    settings = clean(saved.settings); keys = cleanKeys(saved.keys);
    const wanted = saved.language ?? navigator.language.slice(0, 2);
    language = Object.hasOwn(LANGUAGES, wanted) ? wanted : 'en';
    showSettings(); translate(); push(); sendKeys(); send('shown');
  },
  shown() { document.body.classList.add('shown'); },
  running(on) { setRunning(on === '1'); },
  count(n, isBlocked) { setCount(+n, isBlocked === '1'); },
  saved(ok) { if (savingByHand) flash('save', ok === '1' ? 'saved' : 'notSaved'); savingByHand = false; },
  hotkeyfailed(i) { hotkeyFailed(+i); },
  picked(x, y) { settings.x = +x; settings.y = +y; choose('fixed', 1); },
  active(on) { document.body.classList.toggle('asleep', on !== '1'); motes(on === '1'); },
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
  const all = Array.from({ length: 80 }, () => make());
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
else { receive('init|{"language":"en"}'); receive('shown'); }   // opened in a normal browser, to look at the design
