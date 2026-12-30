// Controllers for every game: finds out if it is a PS5, PS4 or Xbox one, draws the right buttons, walks
// through menus, vibrates and has a keyboard on the screen. A game calls scene({...}) and reads `pad`.
// How to use it: README, "Controllers".

// The names used everywhere, in the order of the browser's "standard" layout
export const NAMES = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'view', 'menu', 'ls', 'rs', 'up', 'down', 'left', 'right', 'home', 'touchpad'];
const WAYS = ['up', 'down', 'left', 'right'], clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// ---------- which controller is it? ----------
/** 'ps' or 'xbox' for the buttons, and the name to say. Browsers write the id each in their own way. */
export function identify(id = '') {
  const s = id.toLowerCase();
  if (/xbox|xinput|x-box|045e/.test(s)) return { kind: 'xbox', name: 'Xbox controller' };
  if (/dualsense|0ce6|0df2|ps5|playstation 5/.test(s)) return { kind: 'ps', name: 'PS5 controller' };
  if (/dualshock|05c4|09cc|0ba0|ps4|playstation 4/.test(s)) return { kind: 'ps', name: 'PS4 controller' };
  if (/054c|sony|playstation|^wireless controller/.test(s)) return { kind: 'ps', name: 'PlayStation controller' };
  return { kind: 'xbox', name: 'Controller' };
}

/** Every button from 0 to 1 by name, and the sticks. Some browsers hand over a PlayStation controller unsorted. */
export function layout(p) {
  const b = i => p.buttons[i]?.pressed ? Math.max(p.buttons[i].value, .01) : p.buttons[i]?.value || 0, ax = i => Number.isFinite(p.axes[i]) ? p.axes[i] : 0, v = {};
  if (p.mapping !== 'standard' && identify(p.id).kind === 'ps' && p.axes.length >= 6) {
    ['x', 'a', 'b', 'y', 'lb', 'rb', 'lt', 'rt', 'view', 'menu', 'ls', 'rs', 'home', 'touchpad'].forEach((n, i) => { v[n] = b(i); });
    for (const [n, i] of [['lt', 3], ['rt', 4]]) if (v[n]) v[n] = Math.max(.1, (ax(i) + 1) / 2);
    const hat = p.axes.length > 9 ? Math.round((ax(9) + 1) * 3.5) : 8, on = (...k) => k.includes(hat) && ax(9) <= 1.01 ? 1 : 0;   // the arrows are one number, clockwise from up
    Object.assign(v, { up: Math.max(on(7, 0, 1), b(14)), right: Math.max(on(1, 2, 3), b(17)), down: Math.max(on(3, 4, 5), b(15)), left: Math.max(on(5, 6, 7), b(16)) });
    return { v, sticks: [ax(0), ax(1), ax(2), ax(5)] };
  }
  NAMES.forEach((n, i) => { v[n] = b(i); });
  return { v, sticks: [ax(0), ax(1), ax(2), ax(3)] };
}
/** A resting stick is never quite at 0, so the middle counts as nothing and the rest is stretched out again. */
export function still(x, y, dead = .14) {
  const l = Math.hypot(x, y); if (l < dead) return [0, 0];
  const k = Math.min(1, (l - dead) / (.96 - dead)) / l; return [clamp(x * k, -1, 1), clamp(y * k, -1, 1)];
}
/** Where the next press goes: of the boxes that lie that way, the nearest, with the same row or column first. */
export function nearest(from, boxes, way) {
  const flat = way === 'left' || way === 'right', sign = way === 'right' || way === 'down' ? 1 : -1; let best = -1, least = Infinity;
  boxes.forEach((q, i) => {
    const [a0, a1, b0, b1, c0, c1, d0, d1] = flat ? [from.left, from.right, q.left, q.right, from.top, from.bottom, q.top, q.bottom] : [from.top, from.bottom, q.top, q.bottom, from.left, from.right, q.left, q.right];
    const ahead = sign > 0 ? b0 - a1 : a0 - b1, middle = (b0 + b1 - a0 - a1) / 2 * sign; if (middle <= 1 || ahead < -Math.min(a1 - a0, b1 - b0) * .5) return;
    const aside = Math.max(0, d0 - c1, c0 - d1); if (flat && aside > 0) return;   // left and right stay in the row
    const score = Math.max(0, ahead) + aside * 3 + Math.abs(d0 + d1 - c0 - c1) * .08; if (score < least) { least = score; best = i; }
  });
  return best;
}

// ---------- what a game reads ----------
const web = typeof document !== 'undefined', root = web ? document.documentElement : null;
const saved = (() => { try { return { buttons: 'auto', shake: true, ...JSON.parse(localStorage.getItem('neo-pad')) }; } catch { return { buttons: 'auto', shake: true }; } })();
const save = () => { try { localStorage.setItem('neo-pad', JSON.stringify(saved)); } catch {} };
export const pad = {
  on: false,   // the controller was the last thing used
  kind: 'xbox', name: '', x: 0, y: 0, rx: 0, ry: 0, lt: 0, rt: 0,   // all 0 while a menu is open
  has: n => playing && down.has(n) && !muted.has(n),
  rumble(strong, weak = strong, ms = 120) {
    if (!pad.on || !saved.shake || !device) return; const a = device.vibrationActuator;
    try { if (a?.playEffect) a.playEffect('dual-rumble', { duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) })?.catch?.(() => {}); else device.hapticActuators?.[0]?.pulse?.(clamp(strong, 0, 1), ms); } catch {}
  },
};
/** Every controller that is connected, each with its own buttons and sticks: for two players at one screen. `pad` is only the last one used. */
export function hands() {
  return [...(web && navigator.getGamepads?.() || [])].filter(p => p?.connected && p.buttons.length > 3 && p.axes.length > 1).map(p => { const q = layout(p), [x, y] = still(q.sticks[0], q.sticks[1]), [rx, ry] = still(q.sticks[2], q.sticks[3]); return { index: p.index, ...identify(p.id), v: q.v, x, y, rx, ry }; });
}
/** Vibrate one of them. */
export function shake(index, strong, weak = strong, ms = 120) {
  if (!saved.shake) return; const a = navigator.getGamepads?.()[index]?.vibrationActuator;
  try { a?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) })?.catch?.(() => {}); } catch {}
}
/** active(): is this part on screen. root(): the open menu (or several parts of it), or null while playing.
    play(name, again), release(name): buttons while playing. back(), menu(), extra(name): B, Menu and the others in a menu.
    controls(): [['a', 'Jump'], ...] for the help. pause(): the help opens or the controller is gone. typing(): the field
    to type in right now. first(): where a menu starts. place(): a word for the screen, if its heading doesn't tell it apart. stick: the left stick counts as arrows too ('free' allows diagonals). */
export function scene(def) { scenes.unshift(def); return def; }
const scenes = []; let device = null, playing = false, down = new Set(), muted = new Set(), given = new Set(), before = '', guard = 0, was = null, heldFor = {}, stickWay = {}, running = false, lastNow = 0;

// ---------- buttons drawn as pictures ----------
const WORDS = { ps: { lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', ls: 'L3', rs: 'R3', view: 'Create', menu: 'Options' }, xbox: { lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', ls: 'LS', rs: 'RS', view: 'View', menu: 'Menu' } };
const SHAPE = { a: ['#8fb4ff', '<path d="M6 6l8 8M14 6l-8 8"/>'], b: ['#ff7d86', '<circle cx="10" cy="10" r="4.6"/>'], x: ['#f59ad8', '<path d="M5.8 5.8h8.4v8.4H5.8z"/>'], y: ['#5fe0b0', '<path d="M10 5l5 8.6H5z"/>'] };
const LETTER = { a: ['#6fdc6a', '<path d="M6 14.5L10 5l4 9.5M7.5 11.5h5"/>'], b: ['#ff7068', '<path d="M7 5.5h3.6a2.2 2.2 0 010 4.4H7zM7 9.9h4.2a2.3 2.3 0 010 4.6H7z"/>'], x: ['#6fb2ff', '<path d="M6.4 5.4l7.2 9.2M13.6 5.4l-7.2 9.2"/>'], y: ['#ffd24d', '<path d="M6 5.4l4 5 4-5M10 10.4v4.3"/>'] };
const SAYS = { ps: { a: 'Cross', b: 'Circle', x: 'Square', y: 'Triangle' }, xbox: { a: 'A', b: 'B', x: 'X', y: 'Y' } };
const svg = (inner, box = '0 0 20 20') => `<svg viewBox="${box}" aria-hidden="true">${inner}</svg>`;
const cross = way => svg(`<path class="faint" d="M7 2h6v5h5v6h-5v5H7v-5H2V7h5z"/>${{ up: '<path class="full" d="M7 2h6v5l-3 3-3-3z"/>', down: '<path class="full" d="M7 18h6v-5l-3-3-3 3z"/>', left: '<path class="full" d="M2 7h5l3 3-3 3H2z"/>', right: '<path class="full" d="M18 7h-5l-3 3 3 3h5z"/>' }[way] || ''}`);
function face(n) {
  const k = pad.kind;
  if (SAYS[k][n]) { const [c, d] = (k === 'ps' ? SHAPE : LETTER)[n]; return [SAYS[k][n], `<i class="round" style="--k:${c}">${svg(d)}</i>`]; }
  if (n === 'stick' || n === 'look') return [n === 'stick' ? 'Left stick' : 'Right stick', `<i class="round big">${n === 'stick' ? 'L' : 'R'}</i>`];
  if (WAYS.includes(n) || n === 'arrows') return [n === 'arrows' ? 'Arrows' : 'Arrow ' + n, `<i class="cross">${cross(n)}</i>`];
  return [WORDS[k][n] || n, `<i class="bar">${WORDS[k][n] || n}</i>`];
}
/** HTML for a button. It changes by itself when another controller is used. */
export const key = n => { const [says, inner] = face(n); return `<span class="padkey" data-padkey="${n}" role="img" aria-label="${says}">${inner}</span>`; };
/** The button's name, for a sentence. */
export const say = n => face(n)[0];
const redraw = () => { for (const e of document.querySelectorAll('[data-padkey]')) { const [says, inner] = face(e.dataset.padkey); e.setAttribute('aria-label', says); e.innerHTML = inner; } };
/** A line of buttons and what they do, only seen while a controller is in use. */
export function hints(list, cls = '') { const p = document.createElement('p'); p.className = 'pad-only pad-hints ' + cls; p.innerHTML = list.map(([k, t]) => `<span>${[].concat(k).map(key).join('')} ${t}</span>`).join(''); return p; }
function named() {
  const who = identify(device?.id); pad.name = who.name; const kind = saved.buttons === 'auto' ? who.kind : saved.buttons;
  if (kind !== pad.kind) { pad.kind = kind; redraw(); } root.dataset.pad = pad.kind;
}

const CSS = `.pad-only{display:none!important}.pad-on .pad-only{display:revert!important}.pad-on .no-pad{display:none!important}
.pad-on .pad-hints{display:flex!important;flex-wrap:wrap;justify-content:center;gap:4px 16px}.pad-hints span{white-space:nowrap}
.padkey{display:inline-block;vertical-align:middle;margin:0 1px;color:#fff}.padkey i{font-style:normal;display:inline-grid;place-items:center;box-sizing:border-box;height:24px;min-width:24px;background:#141a2c;box-shadow:inset 0 0 0 2px #ffffff50}
.padkey svg{width:20px;height:20px;fill:none;stroke:var(--k,#fff);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.padkey .round{border-radius:50%}.padkey .big{font-size:16px;line-height:24px;box-shadow:inset 0 0 0 2px #ffffff90}
.padkey .bar{padding:0 6px;border-radius:6px;font-size:16px;line-height:24px}.padkey .cross{background:none;box-shadow:none}.padkey .cross svg{width:24px;height:24px;stroke:none}.padkey .faint{fill:#ffffff48}.padkey .full{fill:#fff}
.pad-on :focus{outline:3px solid #ffd84d!important;outline-offset:-3px!important;filter:brightness(1.25)}.pad-on{cursor:none}
.pad-note{position:fixed;z-index:9999;left:50%;top:calc(16px + env(safe-area-inset-top));transform:translateX(-50%);max-width:calc(100vw - 32px);box-sizing:border-box;padding:8px 16px;background:#0b1020f2;box-shadow:inset 0 0 0 2px #ffffff40;color:#f4f6ff;font:16px/28px var(--font,sans-serif);text-align:center;pointer-events:none;animation:pad-in .2s}
@keyframes pad-in{from{opacity:0;translate:0 -12px}}
.pad-sheet{position:fixed;z-index:9998;inset:0;display:grid;place-items:center;padding:16px;background:#04071099;color:#f4f6ff;font:16px/24px var(--font,sans-serif);text-align:left}
.pad-card{box-sizing:border-box;width:min(100%,560px);max-height:100%;overflow:hidden auto;display:grid;gap:12px;padding:24px;background:#0b1228;box-shadow:inset 0 0 0 2px #ffffff40}
.pad-card h2{margin:0;font:inherit;font-size:24px;line-height:32px}.pad-card p{margin:0}.pad-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(232px,1fr));gap:4px 24px}.pad-list div{display:grid;grid-template-columns:88px 1fr;gap:8px;align-items:center;min-height:32px}.pad-list div>span:first-child{text-align:right}
.pad-pick{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.pad-pick b{font-weight:400;flex:0 0 88px;color:#b9c1d8}
.pad-card button,.pad-keys button{font:inherit;color:inherit;margin:0;min-height:40px;padding:4px 14px;border:0;border-radius:0;background:#ffffff18;box-shadow:inset 0 0 0 1px #ffffff40;cursor:pointer}.pad-card [aria-pressed=true]{background:#ffd84d38;box-shadow:inset 0 0 0 2px #ffd84d}
.pad-type{position:fixed;z-index:9997;left:50%;bottom:calc(8px + env(safe-area-inset-bottom));transform:translateX(-50%);box-sizing:border-box;width:min(calc(100vw - 16px),600px);display:grid;gap:8px;padding:12px;background:#0b1020f5;box-shadow:inset 0 0 0 2px #ffffff40;color:#f4f6ff;font:16px/24px var(--font,sans-serif)}
.pad-text{min-height:32px;font-size:24px;line-height:32px;white-space:pre;overflow:hidden;text-align:center}.pad-text::after{content:"";display:inline-block;width:3px;height:22px;margin-left:2px;vertical-align:-3px;background:#ffd84d}
.pad-keys{display:grid;grid-template-columns:repeat(10,1fr);gap:4px}.pad-keys button{padding:0;font-size:24px;min-height:36px}.pad-keys .at{background:#ffd84d;color:#0b1020}
.pad-type .pad-hints{margin:0;font-size:16px}`;

// ---------- small notes and the help ----------
const el = (tag, cls = '', html = '') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; if (tag === 'button') e.type = 'button'; return e; };
const top = () => [...document.querySelectorAll('dialog[open]')].pop() || document.body;   // an open dialog hides everything outside it
let noted = null, timer = 0;
function note(html, ms = 4200) { noted?.remove(); clearTimeout(timer); noted = el('div', 'pad-note', html); noted.setAttribute('role', 'status'); top().append(noted); timer = setTimeout(() => { noted?.remove(); noted = null; }, ms); }

let help = null;
function openHelp(s) {
  s.pause?.(); help = el('div', 'pad-sheet'); help.setAttribute('role', 'dialog'); help.setAttribute('aria-label', 'Controller'); top().append(help);
  help.addEventListener('click', e => { if (e.target === help) closeHelp(); }); fillHelp(s);
}
function fillHelp(s) {
  const list = s.controls?.() || [], card = el('div', 'pad-card', `<h2>${pad.name}</h2>${list.length ? `<div class="pad-list">${list.map(([k, t]) => `<div><span>${[].concat(k).map(key).join('')}</span><span>${t}</span></div>`).join('')}</div>` : ''}`);
  const pick = (title, now, all, set) => { const row = el('div', 'pad-pick', `<b>${title}</b>`); for (const [v, t] of all) { const b = el('button', '', t); b.setAttribute('aria-pressed', v === now); b.addEventListener('click', () => { set(v); save(); named(); fillHelp(s); }); row.append(b); } return row; };
  const done = el('button', 'fill', 'Done'); done.addEventListener('click', closeHelp);
  card.append(pick('Buttons', saved.buttons, [['auto', 'Auto'], ['ps', 'PS5'], ['xbox', 'Xbox']], v => { saved.buttons = v; }), pick('Vibration', saved.shake, [[true, 'On'], [false, 'Off']], v => { saved.shake = v; if (v) pad.rumble(.7, .7, 200); }), done);
  help.replaceChildren(card);
}
function closeHelp() { help?.remove(); help = null; }
const HELP = { root: () => help, back: closeHelp, menu: closeHelp };

// ---------- a keyboard on the screen ----------
const ROWS = ['1234567890', 'qwertyuiop', "asdfghjkl'", 'zxcvbnm-.&'];
let board = null, field = null, at = [4, 1], capital = false, asked = false;   // asked: the game wants typing right now, nobody opened it
function openKeys(input, byGame) { closeKeys(); field = input; asked = byGame; capital = !byGame && !input.value; board = el('div', 'pad-type', '<div class="pad-text"></div><div class="pad-keys"></div>'); board.append(hints([['a', 'Type'], ['x', 'Delete'], ['y', 'Space'], ['lb', 'Capital'], ['menu', 'Done'], ...byGame ? [] : [['b', 'Close']]]));
  board.addEventListener('pointerdown', e => e.preventDefault()); board.addEventListener('click', e => { const b = e.target.closest('.pad-keys button'); if (b) type(b.textContent); }); top().append(board); root.classList.add('pad-typing'); drawKeys(); }
function closeKeys() { board?.remove(); board = field = null; root?.classList.remove('pad-typing'); }
function drawKeys() {
  board.firstChild.textContent = field.value; const keys = board.children[1], all = ROWS.join('');
  if (!keys.children.length) keys.append(...[...all].map(() => { const b = el('button'); b.tabIndex = -1; return b; }));
  [...all].forEach((c, i) => { const b = keys.children[i]; b.textContent = capital ? c.toUpperCase() : c; b.className = i === at[1] * 10 + at[0] ? 'at' : ''; });
}
function type(c) {
  if (field.readOnly || field.disabled) return; const v = c === null ? field.value.slice(0, -1) : field.value + c;
  if (field.maxLength > 0 && v.length > field.maxLength) return; field.value = v; capital = capital && c === null && !v; field.dispatchEvent(new Event('input', { bubbles: true })); drawKeys();
}
function keysPress(n) {
  if (n === 'left' || n === 'right') at[0] = (at[0] + (n === 'left' ? 9 : 1)) % 10; else if (n === 'up' || n === 'down') at[1] = (at[1] + (n === 'up' ? 3 : 1)) % 4;
  else if (n === 'a') return type(board.children[1].children[at[1] * 10 + at[0]].textContent); else if (n === 'x') return type(null); else if (n === 'y') return type(' '); else if (n === 'lb' || n === 'rb') capital = !capital;
  else if (n === 'menu') { const f = field, mine = asked; if (!mine) closeKeys(); f.dispatchEvent(new Event('change', { bubbles: true })); f.form?.requestSubmit(); if (!mine) return; }
  else if (n === 'b' && !asked) return closeKeys();
  if (board) drawKeys();
}

// ---------- menus ----------
const parts = r => [].concat(r).filter(Boolean), inside = (r, e) => e && parts(r).some(p => p.contains(e));
const spots = r => parts(r).flatMap(p => [...p.querySelectorAll('button,a[href],input:not([type=hidden]):not([type=file]),select,textarea,summary,[tabindex="0"]')]).filter(e => !e.disabled && !e.closest('[inert]') && e.getClientRects().length && (e.checkVisibility?.({ visibilityProperty: true }) ?? true));
const label = e => (e.getAttribute('aria-label') || e.dataset.value || e.textContent || e.id).trim(), title = r => (current.place?.() || '') + (parts(r)[0]?.querySelector('h1,h2')?.textContent || '');
const go = e => { e.focus({ preventScroll: true }); e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
/** Menus here are often drawn anew after every press, so the place in them is remembered by its words. */
function settle(s, r) {
  const now = document.activeElement; let all;
  if (!inside(r, now) || !now.getClientRects().length || now.disabled || was?.title !== title(r) || was.root !== parts(r)[0]) {
    all = spots(r); if (!all.length) return null; const same = was && was.title === title(r) && parts(r)[0] === was.root;
    const e = same && (label(all[was.i] || all[0]) === was.label ? all[was.i] : all.find(q => label(q) === was.label) || all[Math.min(was.i, all.length - 1)]) || s.first?.() || parts(r).map(p => p.querySelector('.fill,.go:is(button)')).find(q => q && all.includes(q)) || all[0];
    go(e); was = { title: title(r), root: parts(r)[0], label: label(e), i: all.indexOf(e) }; return e;
  }
  return now;
}
function remember(r, e) { was = { title: title(r), root: parts(r)[0], label: label(e), i: spots(r).indexOf(e) }; }
const scroller = (e, r) => { for (let q = e; q && q !== document.documentElement; q = q.parentElement) if (q.scrollHeight > q.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(q).overflowY)) return q; return parts(r).flatMap(p => [p, ...p.querySelectorAll('*')]).find(q => q.scrollHeight > q.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(q).overflowY)) || document.scrollingElement; };
const fire = (e, ...names) => names.forEach(n => e.dispatchEvent(new Event(n, { bubbles: true })));
function menuPress(s, r, n) {
  const e = settle(s, r);
  if (n === 'b') return s.back?.(); if (n === 'menu') return (s.menu || s.back)?.(); if (!WAYS.includes(n) && n !== 'a') return s.extra?.(n);
  if (!e) return;
  if (n === 'a') {
    if (e.matches('input:not([type=range],[type=checkbox],[type=radio],[type=button],[type=submit],[type=color]),textarea')) return openKeys(e);
    remember(r, e);
    if (e.type === 'color') { const all = ['#ff3346', '#ff8a1f', '#ffd84d', '#4fd46b', '#22d3ee', '#1f6bff', '#8b5cf6', '#ff6fae', '#ffffff', '#15181f']; e.value = all[(all.indexOf(e.value) + 1) % all.length]; return fire(e, 'input', 'change'); }
    if (e.tagName === 'SELECT') { e.selectedIndex = (e.selectedIndex + 1) % e.options.length; return fire(e, 'input', 'change'); }
    return e.click();
  }
  if (e.type === 'range' && (n === 'left' || n === 'right')) { const lo = +e.min || 0, hi = +(e.max || 100), step = +e.step || 1; e.value = +e.value + (n === 'left' ? -1 : 1) * Math.max(step, Math.round((hi - lo) / 24 / step) * step); remember(r, e); return fire(e, 'input', 'change'); }
  const all = spots(r).filter(q => q !== e), i = nearest(e.getBoundingClientRect(), all.map(q => q.getBoundingClientRect()), n);
  if (i >= 0) { go(all[i]); remember(r, all[i]); } else if (n === 'up' || n === 'down') scroller(e, r)?.scrollBy({ top: n === 'up' ? -140 : 140, behavior: 'smooth' });
}

// ---------- every frame ----------
// In NEO OS a game sits in a window of its own: the one in front gets the controller
const front = () => { if (document.hasFocus()) return true; try { return window.top !== window && !!window.frameElement?.closest('.win.on') && window.top.document.hasFocus(); } catch { return false; } };
const REPEAT = [380, 95];
function mute() { for (const n of given) was_.release?.(n); given.clear(); for (const n of down) if (n !== 'lt' && n !== 'rt') muted.add(n); }
const greeted = new Set(); let was_ = {}, current = {};   // the scene that was told about the buttons in `given`
function loop(now) {
  const all = [...navigator.getGamepads?.() || []].filter(p => p?.connected && p.buttons.length > 3 && p.axes.length > 1);
  if (!all.length) { running = false; if (device) lost(); return; }
  requestAnimationFrame(loop);
  // The one in your hands: whichever was pressed last
  const reads = all.map(p => { const q = layout(p); return { p, q, busy: NAMES.some(n => q.v[n] > .5) || Math.hypot(q.sticks[0], q.sticks[1]) > .6 }; }), same = reads.find(o => o.p.index === device?.index);
  const { p, q } = same?.busy ? same : reads.find(o => o.busy) || same || reads[0], fresh = !device || device.index !== p.index || device.id !== p.id; device = p;
  const next = new Set(NAMES.filter(n => q.v[n] > (n === 'lt' || n === 'rt' ? .4 : down.has(n) ? .3 : .5)));
  if (fresh) { muted = new Set(next); down = next; heldFor = {}; named(); if (!greeted.has(p.index + p.id)) note(`${pad.name} connected. ${key('view')} shows the controls`); greeted.add(p.index + p.id); use(); }   // the press that wakes it does nothing else
  if (!front()) { if (given.size) mute(); down = next; pad.x = pad.y = pad.rx = pad.ry = pad.lt = pad.rt = 0; playing = false; return; }

  const s = help ? HELP : scenes.find(d => !d.active || d.active()) || {}, wants = !help && pad.on && s.typing?.() || null;
  if (wants && field !== wants) openKeys(wants, true); else if (board && (asked && !wants || !field.isConnected)) closeKeys();
  current = s; const r = board ? null : s.root?.() || null, menu = !!(r && parts(r).length), mode = `${board ? 'keys' : menu ? 'menu' : 'play'}${help ? 'help' : scenes.indexOf(s)}`;
  if (mode !== before) { mute(); if (menu && before.startsWith('play')) guard = now + 400; before = mode; was_ = s; if (!menu) was = null; }
  playing = !board && !menu;

  // The left stick as arrows: all the time in menus, and in a game that asks for it
  const [x, y] = still(q.sticks[0], q.sticks[1]), [rx, ry] = still(q.sticks[2], q.sticks[3]);
  if (!playing || s.stick) for (const [n, v, o] of [['left', -x, y], ['right', x, y], ['up', -y, x], ['down', y, x]]) { stickWay[n] = v > (stickWay[n] ? .35 : .5) && (s.stick === 'free' && playing || v >= Math.abs(o) * (stickWay[n] ? .8 : 1.1)); if (stickWay[n]) next.add(n); }
  Object.assign(pad, playing ? { x, y, rx, ry, lt: q.v.lt < .04 ? 0 : q.v.lt, rt: q.v.rt < .04 ? 0 : q.v.rt } : { x: 0, y: 0, rx: 0, ry: 0, lt: 0, rt: 0 });

  const pressed = [...next].filter(n => !down.has(n)), let_go = [...down].filter(n => !next.has(n)); down = next;
  for (const n of let_go) { muted.delete(n); delete heldFor[n]; if (given.delete(n)) was_.release?.(n); }
  if (pressed.length || Math.hypot(x, y) > .3 || Math.hypot(rx, ry) > .3 || q.v.lt > .3 || q.v.rt > .3) { if (!document.hasFocus()) window.focus(); if (!pad.on) use(); }
  const when = p.timestamp > 0 && now - p.timestamp < 60 && performance.now() >= p.timestamp ? p.timestamp : performance.now();
  if (menu && pad.on) { settle(s, r); if (ry) scroller(document.activeElement, r)?.scrollBy(0, ry * Math.min(50, now - lastNow) * 1.1); } lastNow = now;
  for (const n of pressed) { if (muted.has(n)) continue; heldFor[n] = now + REPEAT[0]; if (press(s, r, menu, n, false, when, now) === false) return; }
  for (const n of WAYS.concat('x')) if (heldFor[n] && now >= heldFor[n] && !muted.has(n) && (n !== 'x' || board)) { heldFor[n] = now + REPEAT[1]; press(s, r, menu, n, true, when, now); }
}
function press(s, r, menu, n, again, when, now) {
  if (n === 'view' && !help && !board) { openHelp(s); return false; }   // the rest of this frame belonged to the game
  if (board) return void keysPress(n);
  if (menu) { if (n === 'a' && now < guard) return; const open = help; menuPress(s, r, n); return open === help; }
  if (again && !s.repeat) return; given.add(n); was_ = s; s.play?.(n, again, when);
}
function use() { pad.on = true; root.classList.add('pad-on'); for (const s of scenes) s.use?.(); }
function off() { if (!pad.on) return; pad.on = false; root.classList.remove('pad-on'); if (board) closeKeys(); }
function lost() { if (given.size) mute(); device = null; greeted.clear(); down.clear(); muted.clear(); Object.assign(pad, { x: 0, y: 0, rx: 0, ry: 0, lt: 0, rt: 0 }); playing = false; const on = pad.on; closeHelp(); off(); note('Controller disconnected'); if (on) scenes.find(d => !d.active || d.active())?.pause?.(); }
function begin() { if (!running) { running = true; requestAnimationFrame(loop); } }

if (web) {
  document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));
  addEventListener('gamepadconnected', begin); addEventListener('gamepaddisconnected', begin);
  if ([...navigator.getGamepads?.() || []].some(Boolean)) begin();
  addEventListener('pointerdown', e => { if (!e.target.closest?.('.pad-type,.pad-sheet')) off(); }, true); addEventListener('keydown', e => { if (e.isTrusted) off(); }, true);
  let moved = 0; addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && (moved += Math.abs(e.movementX) + Math.abs(e.movementY)) > 60) { moved = 0; off(); } }, true);
  setInterval(() => { moved = 0; }, 1000);
}
