// The window's behaviour. Recording, playing, hotkeys and files are done by
// src/main.cpp; the two sides talk in plain strings: "name|value|value".
// What a macro looks like and how it turns into something to play: macro.js.
const $ = id => document.getElementById(id);
const host = window.chrome?.webview, MAC = !!window.neoMac;
if (MAC) for (const b of document.querySelectorAll('[title*=Ctrl],[title*=Alt]')) b.title = b.title.replace('Ctrl', 'Command').replace('Alt', 'Option');
const send = (...parts) => host?.postMessage(parts.join('|'));

const ACTIONS = ['record', 'play', 'stop'];
const ACTION_NAMES = { record: 'Record', play: 'Play', stop: 'Stop' };
// F6 and F7 belong to Neo Auto Clicker, F9 and F10 to NEO Timer. Any of these also stops, so Stop needs no key of its own.
const DEFAULT_KEYS = { record: { mods: 2, vk: 119, label: MAC ? 'Control+F8' : 'Ctrl+F8' }, play: { mods: 0, vk: 119, label: 'F8' }, stop: null };
const MOVEMENT = { screen: 'On screen', camera: 'Game camera', off: 'Clicks only' };
const ROW = 36;

let saved = {}, keys = { ...DEFAULT_KEYS }, movement = 'screen';
let macros = [];                  // { name, loops, times, speed, gap, steps }
let current = null, chosen = new Set(), anchor = 0, history = [];
let mode = 'idle', message = '', warned = false, repeat = { repeatDelay: 500, repeatEvery: 33 };

// Text sizes where every pixel of the font covers whole screen pixels, also when Windows scales the screen.
function sharpText() {
  const r = devicePixelRatio, fit = r < 1 ? Math.round : Math.floor;
  for (const n of [2, 3]) document.documentElement.style.setProperty(`--f${n * 8}`, `${8 * Math.max(1, fit(n * r)) / r}px`);
}
sharpText();
addEventListener('resize', sharpText);

// ---------- small pictures, 12 by 12, drawn in whole pixels like the font ----------
const PICTURES = {
  key: '............ ............ xxxxxxxxxxxx x..........x x.x.xx.x.x.x x..........x x.x.x.xx.x.x x..........x x..xxxxxx..x x..........x xxxxxxxxxxxx ............',
  click: '..x......... ..xx........ ..xxx....... ..xxxx...... ..xxxxx..... ..xxxxxx.... ..xxxxxxx... ..xxxxx..... ..xx.xx..... ..x..xx..... ......xx.... ......xx....',
  move: '.....xx..... ....xxxx.... .....xx..... .....xx..... .x...xx...x. xxxxxxxxxxxx xxxxxxxxxxxx .x...xx...x. .....xx..... .....xx..... ....xxxx.... .....xx.....',
  look: '............ ............ ...xxxxxx... .xx......xx. x....xx....x x...xxxx...x x...xxxx...x x....xx....x .xx......xx. ...xxxxxx... ............ ............',
  wheel: '...xxxxxx... ..x......x.. ..x..xx..x.. ..x..xx..x.. ..x..xx..x.. ..x......x.. ..x......x.. ..x......x.. ..x......x.. ..x......x.. ..x......x.. ...xxxxxx...',
  wait: '...xxxxxx... ..x......x.. .x...xx...x. x....xx....x x....xx....x x....xxxx..x x....xxxx..x x..........x x..........x .x........x. ..x......x.. ...xxxxxx...',
  copy: '............ .xxxxxxx.... .x.....x.... .x.....x.... .x..xxxxxxx. .x..x.....x. .x..x.....x. .xxxx.....x. ....x.....x. ....x.....x. ....xxxxxxx. ............',
  bin: '............ ....xxxx.... .xxxxxxxxxx. ............ ..xxxxxxxx.. ..x.x..x.x.. ..x.x..x.x.. ..x.x..x.x.. ..x.x..x.x.. ..x.x..x.x.. ..xxxxxxxx.. ............',
  undo: '............ ...x........ ..xx........ .xxxxxxxx... xxxxxxxxxx.. .xxxxxxxxxx. ..xx.....xx. ...x.....xx. .........xx. ....xxxxxx.. ....xxxxx... ............',
  up: '............ .....xx..... ....xxxx.... ...xxxxxx... ..xx.xx.xx.. .xx..xx..xx. .....xx..... .....xx..... .....xx..... .....xx..... .....xx..... ............',
  down: '............ .....xx..... .....xx..... .....xx..... .....xx..... .....xx..... .xx..xx..xx. ..xx.xx.xx.. ...xxxxxx... ....xxxx.... .....xx..... ............',
  aim: '.....xx..... .....xx..... ...xxxxxx... ..x..xx..x.. ..x......x.. xxxx.xx.xxxx xxxx.xx.xxxx ..x......x.. ..x..xx..x.. ...xxxxxx... .....xx..... .....xx.....',
};
const picture = (name, size = 24) => `<svg width="${size}" height="${size}" viewBox="0 0 12 12" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><path d="${PICTURES[name].split(' ').map((row, y) => [...row.matchAll(/x+/g)].map(m => `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`).join('')).join('')}"/></svg>`;
for (const [id, name] of [['copy', 'copy'], ['remove', 'bin'], ['undo', 'undo'], ['up', 'up'], ['down', 'down'], ['double', 'copy'], ['delete', 'bin']]) $(id).innerHTML = picture(name);

function el(tag, props = {}, ...children) { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; }

// ---------- keeping things ----------
const store = extra => { saved = { ...saved, ...extra }; send('save', JSON.stringify(saved)); };
const fileOf = m => JSON.stringify({ app: 'NEO Macro Recorder', loops: m.loops, times: m.times, speed: m.speed, gap: m.gap, steps: m.steps });
function saveMacro(m = current) { if (m) send('savemacro', m.name, fileOf(m)); }
// main.cpp always holds the chosen macro, so the Play hotkey works at once, also while the window is hidden.
function arm() {
  if (current) send('program', current.loops, Math.round(current.speed * 100), current.gap, toProgram(current.steps, { ...repeat, skip: ACTIONS.map(a => keys[a]?.vk).filter(Boolean) }));
  else send('program', 1, 100, 0, '');
}

// ---------- the list of macros ----------
const sortMacros = () => macros.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
function drawMacros() {
  $('count').textContent = macros.length || '';
  $('macros').replaceChildren(...macros.map(m => {
    const b = el('button', { className: 'item', title: m.name }, el('span', { textContent: m.name }), el('small', { textContent: m.steps.length ? showTime(duration(m.steps)) : 'Empty' }));
    b.setAttribute('aria-current', m === current);
    b.addEventListener('click', () => select(m));
    return b;
  }));
}
function select(m) {
  current = m; chosen.clear(); anchor = 0; history = []; message = '';
  $('list').scrollTop = 0;
  drawAll(); arm();
  if (m && saved.last !== m.name) store({ last: m.name });
  document.querySelector('.item[aria-current=true]')?.scrollIntoView({ block: 'nearest' });
}
function addMacro(raw, name) {
  const m = { name: freeName(name, macros.map(o => o.name)), ...cleanMacro(raw) };
  macros.push(m); sortMacros(); saveMacro(m); select(m);
  return m;
}
$('new').addEventListener('click', () => { addMacro({}, ''); $('name').focus(); $('name').select(); });
$('folder').addEventListener('click', () => send('folder'));
$('copy').addEventListener('click', () => { if (current) addMacro(current, current.name); });
$('remove').addEventListener('click', () => {
  const m = current; if (!m) return;
  const i = macros.indexOf(m);
  macros.splice(i, 1); send('deletemacro', m.name);
  select(macros[Math.min(i, macros.length - 1)] ?? null);
  toast(`Deleted ${m.name}`, () => { m.name = freeName(m.name, macros.map(o => o.name)); macros.push(m); sortMacros(); saveMacro(m); select(m); });
});
let toastTimer = 0, toastUndo = null;
const hideToast = () => $('toast').classList.remove('up');
function toast(text, undo) {
  toastUndo = undo; $('toast').firstElementChild.textContent = text; $('toast').lastElementChild.hidden = !undo;
  $('toast').classList.add('up'); clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, 7000);
}
$('toast').lastElementChild.addEventListener('click', () => { hideToast(); toastUndo?.(); });

$('name').addEventListener('change', () => {
  if (!current) return;
  const old = current.name, wanted = cleanName($('name').value);
  if (wanted && wanted !== old) {
    current.name = freeName(wanted, macros.filter(m => m !== current).map(m => m.name));
    send('renamemacro', old, current.name); sortMacros(); store({ last: current.name });
  }
  $('name').value = current.name; drawMacros();
});
$('name').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') { if (e.key === 'Escape') $('name').value = current.name; $('name').blur(); } });

// ---------- how it plays ----------
function numberBox(input, { min, max, step = 1, decimals = 0, get, set }) {
  const show = () => { input.value = get() ?? ''; };
  const take = () => { const v = parseFloat(input.value.replace(',', '.')); if (Number.isFinite(v)) set(Math.min(max, Math.max(min, +v.toFixed(decimals)))); show(); };
  const by = d => { set(Math.min(max, Math.max(min, +((get() ?? min) + d * step).toFixed(decimals)))); show(); };
  input.addEventListener('input', () => { const t = input.value.replace(decimals ? /[^\d.,]/g : min < 0 ? /[^\d-]/g : /\D/g, ''); if (t !== input.value) input.value = t; });
  input.addEventListener('change', take);
  input.addEventListener('focus', () => input.select());
  input.addEventListener('wheel', e => { if (document.activeElement === input) { e.preventDefault(); by(e.deltaY < 0 ? 1 : -1); } }, { passive: false });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); by((e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1)); }
    if (e.key === 'Enter') input.blur();
  });
  return show;
}
const setting = change => { if (!current) return; Object.assign(current, change); saveMacro(); arm(); drawSettings(); };
const showTimes = numberBox($('times'), { min: 1, max: 999999999, get: () => current?.times, set: v => setting({ times: v, loops: v }) });
const showSpeed = numberBox($('speed'), { min: .05, max: 100, step: .1, decimals: 2, get: () => current?.speed, set: v => setting({ speed: v }) });
const showGap = numberBox($('gap'), { min: 0, max: MAX_WAIT, step: 100, get: () => current?.gap, set: v => setting({ gap: v }) });
$('times').addEventListener('focus', () => { if (current && !current.loops) setting({ loops: current.times }); });
$('forever').addEventListener('click', () => setting({ loops: current?.loops ? 0 : current?.times }));
function drawSettings() {
  $('forever').setAttribute('aria-pressed', current?.loops === 0);
  $('times').classList.toggle('faint', current?.loops === 0);
}

// ---------- steps ----------
// Steps are never changed in place, so undo only has to remember the old list.
function change(steps, keep = chosen) {
  hideToast();
  history.push(current.steps); if (history.length > 100) history.shift();
  current.steps = steps; chosen = new Set([...keep].filter(i => i < steps.length));
  saveMacro(); arm(); drawSteps(); drawMacros();
}
function undo() {
  if (!history.length || !current) return;
  hideToast();
  current.steps = history.pop(); chosen.clear();
  saveMacro(); arm(); drawSteps(); drawMacros();
}
$('undo').addEventListener('click', undo);
const patch = values => change(current.steps.map((s, i) => chosen.has(i) ? { ...s, ...values } : s));

function drawRows() {
  const list = $('list'), steps = current?.steps ?? [], from = Math.max(0, Math.floor(list.scrollTop / ROW) - 4), to = Math.min(steps.length, from + Math.ceil(list.clientHeight / ROW) + 9);
  $('rows').style.height = steps.length * ROW + 'px';
  const rows = [];
  for (let i = from; i < to; i++) {           // only the rows in view: a recording can have thousands
    const s = steps[i], d = describe(s), row = el('div', { className: 'step' + (chosen.has(i) ? ' on' : ''), id: 'step-' + i });
    row.style.top = i * ROW + 'px'; row.dataset.i = i;
    row.setAttribute('role', 'option'); row.setAttribute('aria-selected', chosen.has(i)); row.setAttribute('aria-setsize', steps.length); row.setAttribute('aria-posinset', i + 1);
    row.innerHTML = picture(d.icon);
    row.prepend(el('span', { className: 'n', textContent: i + 1 }));
    row.append(el('span', { textContent: d.title }), el('span', { className: 'd', textContent: d.detail }));
    if (s.k !== 'wait') row.append(el('span', { className: 'w' + (s.wait ? '' : ' zero'), textContent: '+' + showTime(s.wait) }));
    rows.push(row);
  }
  $('rows').replaceChildren(...rows);
}
$('list').addEventListener('scroll', drawRows);
function drawSteps() {
  const steps = current?.steps ?? [];
  $('total').textContent = steps.length ? `${steps.length.toLocaleString('en-GB')} · ${showTime(duration(steps))}` : '';
  $('undo').disabled = !history.length;
  $('still').disabled = !steps.some(s => s.k === 'move' || s.pts);
  $('nothing').hidden = steps.length > 0;
  $('nothing').replaceChildren(el('b', { textContent: 'Nothing here yet' }), el('span', { textContent: keys.record ? `Press ${keys.record.label} and do it once.` : 'Press Record and do it once.' }), el('span', { textContent: keys.play ? `Then ${keys.play.label} does it for you.` : 'Then Play does it for you.' }));
  drawRows(); drawEditor();
}
function choose(i, e = {}) {
  if (e.shiftKey && chosen.size) { const [a, b] = [Math.min(anchor, i), Math.max(anchor, i)]; chosen = new Set(Array.from({ length: b - a + 1 }, (_, n) => a + n)); }
  else if (e.ctrlKey || e.metaKey) { if (!chosen.delete(i)) chosen.add(i); anchor = i; }
  else { chosen = new Set([i]); anchor = i; }
  showStep(i); drawRows(); drawEditor();
}
function showStep(i) {
  const list = $('list');
  if (i * ROW < list.scrollTop) list.scrollTop = i * ROW;
  else if ((i + 1) * ROW > list.scrollTop + list.clientHeight) list.scrollTop = (i + 1) * ROW - list.clientHeight;
}
$('list').addEventListener('pointerdown', e => { const row = e.target.closest('.step'); if (row && e.button === 0) choose(+row.dataset.i, e); });
let cursor = 0;
$('list').addEventListener('keydown', e => {
  const steps = current?.steps ?? []; if (!steps.length) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const start = chosen.size ? (e.shiftKey ? cursor : e.key === 'ArrowDown' ? Math.max(...chosen) : Math.min(...chosen)) : -1;
    const keep = anchor, i = Math.min(steps.length - 1, Math.max(0, start + (e.key === 'ArrowDown' ? 1 : -1)));
    if (e.altKey) moveSteps(e.key === 'ArrowDown' ? 1 : -1); else { choose(i, { shiftKey: e.shiftKey }); if (e.shiftKey) anchor = keep; cursor = i; }
  } else if (e.key === 'Delete' || e.key === 'Backspace') deleteSteps();
  else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyA') { chosen = new Set(steps.keys()); drawRows(); drawEditor(); }
  else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyD') copySteps();
  else return;
  e.preventDefault();
});
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && mode === 'idle' && !listening && !document.querySelector('dialog[open]') && e.target.tagName !== 'INPUT') { e.preventDefault(); undo(); } });

const order = () => [...chosen].sort((a, b) => a - b);
function deleteSteps() {
  if (!chosen.size) return;
  const first = Math.min(...chosen), left = current.steps.filter((_, i) => !chosen.has(i));
  change(left, left.length ? [Math.min(first, left.length - 1)] : []);
}
function copySteps() {
  if (!chosen.size) return;
  const picked = order(), at = picked.at(-1) + 1, steps = [...current.steps];
  steps.splice(at, 0, ...picked.map(i => ({ ...steps[i] })));
  change(steps, picked.map((_, n) => at + n)); showStep(at + picked.length - 1);
}
function moveSteps(by) {
  const picked = order(), n = current?.steps.length; if (!picked.length || picked[0] + by < 0 || picked.at(-1) + by >= n) return;
  const steps = [...current.steps];
  for (const i of by > 0 ? picked.reverse() : picked) [steps[i], steps[i + by]] = [steps[i + by], steps[i]];
  change(steps, picked.map(i => i + by)); showStep(by > 0 ? Math.max(...chosen) : Math.min(...chosen));
}
$('up').addEventListener('click', () => moveSteps(-1));
$('down').addEventListener('click', () => moveSteps(1));
$('double').addEventListener('click', copySteps);
$('delete').addEventListener('click', deleteSteps);
$('still').addEventListener('click', () => { change(withoutMovement(current.steps), []); toast('Mouse movement removed', undo); });

const NEW_STEPS = {
  key: { k: 'key', wait: 100, vk: 32, sc: 0, ext: 0, act: 'tap', hold: 50 }, click: { k: 'click', wait: 100, button: 0, act: 'tap', hold: 50, x: null, y: null },
  move: { k: 'move', wait: 100, x: 0, y: 0 }, wheel: { k: 'wheel', wait: 100, delta: -120, side: 0, count: 1, every: 40, x: null, y: null }, wait: { k: 'wait', wait: 1000 },
};
$('add').addEventListener('click', () => menu($('add'), [['key', 'Press a key', 'key'], ['click', 'Click', 'click'], ['move', 'Move mouse', 'move'], ['wheel', 'Scroll', 'wheel'], ['wait', 'Wait', 'wait']], null, k => {
  if (!current) addMacro({}, '');
  const at = chosen.size ? Math.max(...chosen) + 1 : current.steps.length, steps = [...current.steps];
  steps.splice(at, 0, { ...NEW_STEPS[k] }); change(steps, [at]); anchor = at; showStep(at); drawRows();
  if (k === 'key') listenForStep();
}));

// ---------- changing a step ----------
function drawEditor() {
  const box = $('edit'), steps = current?.steps ?? [], picked = order();
  $('double').disabled = $('delete').disabled = !picked.length;
  $('up').disabled = !picked.length || picked[0] === 0; $('down').disabled = !picked.length || picked.at(-1) === steps.length - 1;
  if (!picked.length) { box.replaceChildren(el('span', { className: 'hint', textContent: steps.length ? 'Click a step to change it.' : '' })); return; }
  const s = steps[picked[0]], one = picked.length === 1, parts = [];
  const field = (label, control) => { const f = el('label', { className: 'field' }, el('span', { textContent: label }), control); parts.push(f); return control; };
  const number = (label, key, options = {}) => {
    const input = field(label, el('input', { className: 'input', inputMode: 'numeric', maxLength: 8 }));
    numberBox(input, { min: 0, max: MAX_WAIT, step: 10, get: () => (options.get ?? (() => current.steps[picked[0]]?.[key]))(), set: v => (options.set ?? (n => patch({ [key]: n })))(v), ...options.range })();
    input.dataset.field = key;
  };
  const pick = (label, options, value, set) => {
    const b = el('button', { className: 'select', innerHTML: '<span></span>' + ARROW }); b.firstChild.textContent = options.find(o => o[0] === value)?.[1] ?? '';
    b.addEventListener('click', () => menu(b, options, value, set)); field(label, b); b.setAttribute('aria-label', `${label}: ${b.textContent}`);
  };
  const ACTS = [['tap', 'Tap'], ['down', 'Down'], ['up', 'Up']];

  if (!one) parts.push(el('span', { className: 'hint', textContent: `${picked.length.toLocaleString('en-GB')} steps` }));
  number('Wait ms', 'wait');
  if (one && s.k === 'key') {
    const b = field('Key', el('button', { className: 'select', id: 'step-key', textContent: keyName(s.vk, s.ext, s.sc) }));
    b.addEventListener('click', () => listening === 'step' ? stopListening() : listenForStep());
    pick('Do', ACTS, s.act, act => patch({ act }));
    if (s.act === 'tap') number('Hold ms', 'hold');
  }
  if (one && s.k === 'click') {
    pick('Button', BUTTONS.map((b, i) => [i, b]), s.button, button => patch({ button }));
    pick('Do', ACTS, s.act, act => patch({ act }));
    if (s.act === 'tap') number('Hold ms', 'hold');
  }
  if (one && s.k === 'wheel') {
    const direction = s.side ? (s.delta > 0 ? 'right' : 'left') : s.delta > 0 ? 'up' : 'down', size = Math.abs(s.delta);
    pick('Way', [['up', 'Up'], ['down', 'Down'], ['left', 'Left'], ['right', 'Right']], direction, d => patch({ side: d === 'left' || d === 'right' ? 1 : 0, delta: d === 'up' || d === 'right' ? size : -size }));
    number('Notches', 'count', { range: { min: 1, max: 1000, step: 1 } });
  }
  if (one && (s.k === 'click' || s.k === 'move')) {
    const range = { min: -99999, max: 99999, step: 1 };
    if (s.x != null) for (const axis of ['x', 'y']) number(axis.toUpperCase(), axis, { range });
    const aim = el('button', { className: 'icon', innerHTML: picture('aim'), title: 'Pick a spot on the screen' }); aim.setAttribute('aria-label', aim.title);
    aim.addEventListener('click', () => send('pick', 'Click a spot, Esc cancels'));
    parts.push(aim);
  }
  box.replaceChildren(...parts);
}

// ---------- drop-downs ----------
const ARROW = '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5"/></svg>';
let closeMenu = null;
function menu(box, options, value, set) {
  if (closeMenu) { const mine = closeMenu.box === box; closeMenu(); if (mine) return; }
  const list = el('ul', { className: 'menu' }); list.setAttribute('role', 'listbox');
  let at = Math.max(0, options.findIndex(o => o[0] === value));
  const items = options.map(([v, label, icon], i) => {
    const li = el('li', { innerHTML: icon ? picture(icon) : '' }, label); li.setAttribute('role', 'option'); li.setAttribute('aria-selected', v === value);
    li.addEventListener('pointerenter', () => mark(i)); li.addEventListener('click', () => pick());
    list.append(li); return li;
  });
  const mark = i => { at = (i + items.length) % items.length; items.forEach((li, n) => li.classList.toggle('at', n === at)); };
  const pick = () => { const v = options[at][0]; shut(); set(v); };
  const r = box.getBoundingClientRect();
  list.style.minWidth = r.width + 'px'; document.body.append(list); mark(at);
  list.style.left = Math.max(8, Math.min(innerWidth - list.offsetWidth - 8, r.right - list.offsetWidth)) + 'px';
  list.style.top = (r.bottom + 5 + list.offsetHeight > innerHeight - 8 ? r.top - 5 - list.offsetHeight : r.bottom + 5) + 'px';
  box.setAttribute('aria-expanded', true);
  const onKey = e => {
    if (e.key === 'ArrowDown') mark(at + 1); else if (e.key === 'ArrowUp') mark(at - 1);
    else if (e.key === 'Enter' || e.key === ' ') pick(); else if (e.key === 'Escape' || e.key === 'Tab') shut(); else return;
    e.preventDefault(); e.stopPropagation();
  };
  const onDown = e => { if (!list.contains(e.target) && !box.contains(e.target)) shut(); };
  const shut = closeMenu = () => {
    closeMenu = null; box.setAttribute('aria-expanded', false); list.classList.add('out'); setTimeout(() => list.remove(), 130);
    removeEventListener('keydown', onKey, true); removeEventListener('pointerdown', onDown, true);
  };
  closeMenu.box = box;
  addEventListener('keydown', onKey, true); addEventListener('pointerdown', onDown, true);
}
$('movement').addEventListener('click', () => menu($('movement'), Object.entries(MOVEMENT), movement, v => { movement = v; send('movement', v); store({ movement: v }); drawMovement(); }));
function drawMovement() {
  $('movement').innerHTML = '<span></span>' + ARROW; $('movement').firstChild.textContent = MOVEMENT[movement];
  $('movement').title = { screen: 'Records where the mouse goes on the screen', camera: 'Records how far the mouse turns, for 3D games that hold the pointer', off: 'Records clicks and keys, but not the movement in between' }[movement];
}

// ---------- record and play ----------
function drawStatus() {
  const text = mode === 'recording' ? 'Recording' : mode === 'playing' ? 'Playing' : message || 'Ready';
  $('status').textContent = text;
  document.body.classList.toggle('warned', mode === 'idle' && warned && !!message);
}
function say(text, bad = false) { message = text; warned = bad; drawStatus(); }
function setMode(m) {
  mode = m;
  for (const name of ['recording', 'playing']) document.body.classList.toggle(name, m === name);
  document.body.classList.toggle('locked', m !== 'idle');
  for (const box of [document.querySelector('.columns'), $('hotkeys'), $('movement')]) box.inert = m !== 'idle';
  if (m !== 'idle') { closeMenu?.(); document.activeElement?.blur?.(); }
  drawButtons(); drawStatus();
}
function drawButtons() {
  for (const a of ACTIONS) $(a).textContent = ACTION_NAMES[a] + (keys[a] ? ` (${keys[a].label})` : a === 'stop' && keys.play && mode !== 'idle' ? ` (${keys.play.label})` : '');
  $('record').disabled = mode !== 'idle'; $('stop').disabled = mode === 'idle';
  $('play').disabled = mode !== 'idle' || !current?.steps.length;
  const stopKey = keys.stop ?? keys.play ?? keys.record;
  send('hint', stopKey ? `${stopKey.label} stops` : '');
}
$('record').addEventListener('click', () => { if (keys.record || keys.play || keys.stop) send('record'); else say('Set a hotkey first, to stop with', true); });
$('play').addEventListener('click', () => { if (keys.record || keys.play || keys.stop) send('play'); else say('Set a hotkey first, to stop with', true); });
$('stop').addEventListener('click', () => send('stop'));

function recorded(total, events) {
  setMode('idle');
  const steps = fromRecording(events, +total);
  if (!steps.some(s => s.k !== 'wait')) { say('Nothing was recorded', true); return; }
  // An empty macro gets filled, a finished one is never overwritten.
  if (current && !current.steps.length) { current.steps = steps; saveMacro(); select(current); }
  else addMacro({ steps }, '');
  say(`Recorded ${showTime(+total)}`);
}

// ---------- hotkeys ----------
let listening = null, note = '';
function sendKeys(on = true) { for (const a of ACTIONS) send('hotkey', ACTIONS.indexOf(a), 0, 0); if (on) for (const a of ACTIONS) if (keys[a]) send('hotkey', ACTIONS.indexOf(a), keys[a].mods, keys[a].vk); }
function drawKeys() {
  $('keys-note').textContent = note || 'They work in every app. While recording or playing, any of them stops.'; $('keys-note').classList.toggle('bad', !!note);
  $('keys-list').replaceChildren(...ACTIONS.map(a => {
    const set = el('button', { className: 'set' + (listening === a ? ' listening' : ''), textContent: listening === a ? 'Press a key' : keys[a]?.label ?? 'None' }); set.setAttribute('aria-label', `${ACTION_NAMES[a]}: ${set.textContent}`);
    set.addEventListener('click', () => { const again = listening === a; stopListening(); if (!again) { listening = a; note = ''; sendKeys(false); drawKeys(); } });
    const clear = el('button', { className: 'clear', title: 'Clear', innerHTML: '<svg width="10" height="10" viewBox="0 0 12 12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M1.5 1.5l9 9M10.5 1.5l-9 9"/></svg>' }); clear.setAttribute('aria-label', `Clear: ${ACTION_NAMES[a]}`);
    clear.addEventListener('click', () => { keys[a] = null; note = ''; listening = null; keysChanged(); });
    return el('div', { className: 'key' }, el('span', { textContent: ACTION_NAMES[a] }), set, clear);
  }));
}
function keysChanged() { keys = { ...keys }; sendKeys(); drawKeys(); drawButtons(); drawSteps(); arm(); store({ keys }); }
// While waiting for a key the hotkeys are off, so pressing F8 sets it instead of starting.
function listenForStep() { stopListening(); listening = 'step'; sendKeys(false); $('step-key')?.classList.add('listening'); if ($('step-key')) $('step-key').textContent = 'Press it'; }
function stopListening() { if (!listening) return; const was = listening; listening = null; sendKeys(); if (was === 'step') drawEditor(); else drawKeys(); }
addEventListener('pointerdown', e => { if (listening === 'step' && !e.target.closest('#step-key')) stopListening(); }, true);

const SIDES = { ShiftLeft: 160, ShiftRight: 161, ControlLeft: 162, ControlRight: 163, AltLeft: 164, AltRight: 165 };
const EXTENDED = new Set([33, 34, 35, 36, 37, 38, 39, 40, 45, 46, 91, 92, 93, 111, 144, 163, 165]);
addEventListener('keydown', e => {
  if (!listening) return;
  e.preventDefault(); e.stopPropagation();
  if (!e.keyCode || e.keyCode === 229 || e.repeat) return;
  if (listening === 'step') {
    const numpad = e.code.startsWith('Numpad'), vk = SIDES[e.code] ?? e.keyCode;
    listening = null; sendKeys();
    patch({ vk, sc: 0, ext: e.code === 'NumpadEnter' || (EXTENDED.has(vk) && (!numpad || vk === 111)) ? 1 : 0 });
    return;
  }
  if (['Control', 'Alt', 'AltGraph', 'Shift', 'Meta'].includes(e.key)) return;
  const mods = (e.altKey ? 1 : 0) | (e.ctrlKey ? 2 : 0) | (e.shiftKey ? 4 : 0), vk = e.keyCode;
  const key = { mods, vk, label: [mods & 2 && (MAC ? 'Control' : 'Ctrl'), mods & 1 && (MAC ? 'Option' : 'Alt'), mods & 4 && 'Shift', keyName(vk, 0)].filter(Boolean).join('+') };
  for (const a of ACTIONS) if (keys[a]?.vk === vk && keys[a].mods === mods) keys[a] = null;   // one key, one job
  keys[listening] = key; listening = null; note = ''; keysChanged();
}, true);
function cleanKeys(raw) {
  const out = { ...DEFAULT_KEYS };
  for (const a of ACTIONS) if (raw && a in raw) { const k = raw[a]; out[a] = k && k.vk > 0 && k.vk < 255 ? { mods: k.mods & 7, vk: k.vk | 0, label: String(k.label).slice(0, 40) } : null; }
  return out;
}
$('hotkeys').addEventListener('click', () => { note = ''; drawKeys(); openDialog('keys'); });

// ---------- dialogs ----------
function openDialog(id) { closeMenu?.(); $(id).showModal(); $(id).querySelector('[data-close]').focus({ focusVisible: false }); }
function closeDialog(d) {
  if (!d.open || d.classList.contains('out')) return;
  stopListening();
  d.classList.add('out'); setTimeout(() => { d.close(); d.classList.remove('out'); }, 150);
}
for (const d of document.querySelectorAll('dialog')) {
  d.querySelector('[data-close]').addEventListener('click', () => closeDialog(d));
  d.addEventListener('cancel', e => { e.preventDefault(); closeDialog(d); });
  d.addEventListener('pointerdown', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeDialog(d); } });
}
function welcome() {
  $('welcome-list').replaceChildren(...[
    `${keys.record?.label ?? 'Record'} starts recording, ${keys.play?.label ?? 'Play'} plays it.`,
    `${(keys.stop ?? keys.play ?? keys.record)?.label ?? 'A hotkey'} stops at any moment.`,
    'Everything you type gets recorded, so never record a password.',
    'For 3D games, set Mouse to Game camera.',
  ].map(textContent => el('li', { textContent })));
  openDialog('welcome');
}
$('more').addEventListener('click', welcome);

// ---------- window ----------
function drawAll() {
  drawMacros(); drawSettings(); showTimes(); showSpeed(); showGap();
  $('name').value = current?.name ?? ''; $('name').placeholder = current ? '' : 'No macro yet';
  for (const id of ['name', 'copy', 'remove', 'times', 'speed', 'gap', 'forever']) $(id).disabled = !current;
  drawSteps(); drawButtons(); drawStatus(); drawMovement();
}
$('bar').addEventListener('pointerdown', e => { if (e.button === 0 && !e.target.closest('button')) { closeMenu?.(); send('drag'); } });
$('min').addEventListener('click', () => send('minimize'));
function leave() { document.activeElement?.blur?.(); document.body.classList.add('closing'); setTimeout(() => send('quit'), 170); }
$('close').addEventListener('click', leave);
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('dragstart', e => e.preventDefault());
addEventListener('pointerdown', e => {
  const b = e.target.closest?.('.btn'); if (!b || b.disabled) return;
  const r = b.getBoundingClientRect(), d = 2 * Math.hypot(Math.max(e.clientX - r.left, r.right - e.clientX), r.height), s = el('i', { className: 'ripple' });
  s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
  b.append(s); setTimeout(() => s.remove(), 600);
});

// ---------- messages from the app ----------
const HANDLERS = {
  keyboard(delay, every, ...symbols) {
    repeat = { repeatDelay: +delay || 500, repeatEvery: +every || 33 };
    for (const s of symbols) { const [vk, c] = s.split(','); layoutKeys[vk] = String.fromCharCode(c).toUpperCase(); }
  },
  macro(text) {
    const cut = text.indexOf('|'), name = text.slice(0, cut);
    try { macros.push({ name, ...cleanMacro(JSON.parse(text.slice(cut + 1))) }); } catch { say(`${name} can't be read`, true); }
  },
  init(text) {
    try { saved = JSON.parse(text) || {}; } catch { saved = {}; }
    keys = cleanKeys(saved.keys); movement = Object.hasOwn(MOVEMENT, saved.movement) ? saved.movement : 'screen';
    sortMacros(); const trouble = message;
    sendKeys(); send('movement', movement); select(macros.find(m => m.name === saved.last) ?? macros[0] ?? null);
    if (trouble) say(trouble, true);
    send('shown');
  },
  shown() { if (document.body.classList.contains('shown')) return; document.body.classList.add('shown'); drawRows(); if (!saved.welcomed) { store({ welcomed: 1 }); welcome(); } },
  mode(m, loops) { if (m === 'idle' && mode === 'playing') message = `Played ${(+loops).toLocaleString('en-GB')} time${loops === '1' ? '' : 's'}`; warned = false; setMode(m); },
  recorded(text) { const cut = text.indexOf('|'); recorded(text.slice(0, cut), text.slice(cut + 1)); },
  empty() { say('Record something first', true); },
  saved(ok) { if (ok !== '1') say("Couldn't save the file", true); },
  hotkeyfailed(i) { const k = keys[ACTIONS[i]]; if (!k) return; note = `${k.label} is used by another app. Pick another key.`; say(`${k.label} is used by another app`, true); drawKeys(); },
  picked(x, y) { if (chosen.size === 1) patch({ x: +x, y: +y }); },
  active(on) { document.body.classList.toggle('asleep', on !== '1'); motes(on === '1'); },
  leave() { leave(); },
};
function receive(text) {
  const cut = text.indexOf('|'), name = cut < 0 ? text : text.slice(0, cut), rest = cut < 0 ? '' : text.slice(cut + 1);
  HANDLERS[name]?.(...(['init', 'macro', 'recorded'].includes(name) ? [rest] : rest.split('|')));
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
else { receive('init|{"welcomed":1}'); receive('shown'); }   // opened in a normal browser, to look at the design
