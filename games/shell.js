// The frame around every game: size, score, start, pause and end, keys, fingers, sounds and leaderboards.
// The page is /tools/games/<name>; without a name it is the list of games. A game (blocks.js and so on)
// gets this file's `host` and gives back { size, reset, tick, draw, press, down, move, up, ... }.
import { GAMES, BOARDS, better, shown } from '/games/rules.js?v=20261231011420';
import { forget } from '/games/kit.js?v=20261231011420';
import { pad as controller, scene, hints } from '/gamepad.js?v=20261231011420';

const LOAD = {
  blocks: () => import('/games/blocks.js?v=20261231011420'), snake: () => import('/games/snake.js?v=20261231011420'), 2048: () => import('/games/2048.js?v=20261231011420'),
  minesweeper: () => import('/games/minesweeper.js?v=20261231011420'), 'flappy-cat': () => import('/games/flappy-cat.js?v=20261231011420'), 'deep-miner': () => import('/games/deep-miner.js?v=20261231011420'),
  'caped-cat': () => import('/games/caped-cat.js?v=20261231011420'), 'nine-lives': () => import('/games/nine-lives.js?v=20261231011420'),
};
// Controllers: which button is which key of the game, and what the help says. The arrows and the left stick are always the arrows.
const HANDS = {
  blocks: { keys: { up: 'go', a: 'turn', b: 'KeyZ', x: 'hold', y: 'hold', lb: 'hold', rb: 'turn' }, says: [['arrows', 'Move'], ['a', 'Turn'], ['b', 'Turn back'], ['up', 'Drop'], ['x', 'Hold']] },
  snake: { keys: {}, says: [['arrows', 'Turn']] }, 2048: { keys: {}, says: [['arrows', 'Slide the gems']] },
  minesweeper: { keys: { a: 'go', x: 'KeyF', y: 'KeyF' }, says: [['arrows', 'Move'], ['a', 'Open'], ['x', 'Flag'], ['menu', 'New game and levels']] },
  'flappy-cat': { keys: { a: 'go', b: 'go', x: 'go', y: 'go', rt: 'go', rb: 'go' }, says: [['a', 'Flap']] },
  'deep-miner': { keys: {}, says: [['arrows', 'Dig that way']] },
  'caped-cat': { keys: { up: null, a: 'go', x: 'hit', y: 'shoot', rt: 'shoot', b: 'dash', rb: 'dash', lb: 'dash' }, stick: 'free', says: [[['stick', 'arrows'], 'Move'], ['a', 'Jump'], ['x', 'Attack'], [['y', 'rt'], 'Shoot'], ['b', 'Dash'], [['down', 'x'], 'In the air: dive']] },
  'nine-lives': { keys: { up: null, down: null, left: null, right: null }, says: [['stick', 'Walk'], [['look', 'rt'], 'Aim and shoot'], ['b', 'Dash'], ['a', 'Put down, mend, upgrade'], ['y', 'Shop'], ['x', 'Reload'], [['lb', 'rb'], 'Change gun'], ['up', 'Ready'], ['down', 'Sell']] },   // reads the buttons itself, for two players (lives-hands.js)
};
const app = document.getElementById('app'), own = document.documentElement.dataset.game, id = own || location.pathname.split('/')[3] || '';   // a game with an address of its own says its name on the page
const read = key => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } };
const saved = read('neo-games'); saved.best ||= {};
const save = () => { try { localStorage.setItem('neo-games', JSON.stringify(saved)); } catch {} };
const el = (tag, cls = '', text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; };
const button = (text, cls, click, label) => { const b = el('button', cls, text); if (label) b.setAttribute('aria-label', label); b.addEventListener('click', click); return b; };

if (LOAD[id]) play(); else list();

// ---------- all games ----------
function list() {
  document.getElementById('back').href = '/tools'; document.getElementById('back').setAttribute('aria-label', 'Back to All Apps');
  const grid = el('div', 'grid'), arts = [], still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const slug of Object.keys(LOAD).sort((a, b) => (a === '2048') - (b === '2048'))) {   // number keys always come first in an object
    const g = GAMES[slug];
    const a = el('a', 'card'), art = el('canvas'), best = Object.keys(BOARDS).filter(b => saved.best[b] !== undefined && (b === slug || slug === 'minesweeper' && b.startsWith('mines')))[0];
    a.href = '/tools/games/' + slug; art.dataset.art = 'game-' + slug; arts.push(art);
    a.append(art, el('b', '', g.name), el('span', '', best ? `Your best: ${shown(best, saved.best[best])}` : g.about));
    grid.append(a);
  }
  app.className = 'list'; app.append(grid);
  scene({ root: () => [app, document.querySelector('.top')], back() { location.href = '/tools'; }, controls: () => [['arrows', 'Choose'], ['a', 'Play'], ['b', 'Back to All Apps']] });
  const paint = now => { arts.forEach((c, i) => window.neoCards.paint(c, c.dataset.art, now, i * 1.7)); if (!still) requestAnimationFrame(paint); };
  document.fonts.load('8px "NEO Pixel 8"').finally(() => requestAnimationFrame(paint));
}

// ---------- sounds: short square beeps, made on the spot ----------
let audio;
const SOUNDS = {   // [from Hz, to Hz, seconds, loudness, shape, seconds until it starts]
  tick: [[320, 320, .025, .25]], turn: [[420, 560, .04, .3]], land: [[150, 90, .06, .5]], drop: [[260, 70, .09, .6]],
  clear: [[520, 520, .07, .5], [780, 780, .1, .5, 'square', .07]], level: [[520, 520, .07, .5], [660, 660, .07, .5, 'square', .07], [880, 880, .14, .5, 'square', .14]],
  big: [[523, 523, .08, .5], [659, 659, .08, .5, 'square', .08], [784, 784, .08, .5, 'square', .16], [1046, 1046, .2, .5, 'square', .24]],
  eat: [[440, 880, .07, .5]], join: [[330, 495, .07, .45]], point: [[880, 1175, .07, .4]], flap: [[300, 520, .07, .35, 'triangle']],
  dig: [[170, 110, .05, .45]], clink: [[1300, 1100, .04, .3]], hiss: [[1800, 2600, .3, .12, 'sawtooth']], boom: [[130, 30, .35, .9, 'sawtooth'], [70, 25, .45, .9]], lose: [[392, 370, .12, .5], [311, 294, .12, .5, 'square', .13], [233, 110, .35, .5, 'square', .26]],
};
function sound(name) {
  if (saved.mute) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state !== 'running') audio.resume();
    for (const [a, b, secs, loud, type = 'square', wait = 0] of SOUNDS[name]) {
      const o = audio.createOscillator(), g = audio.createGain(), at = audio.currentTime + wait;
      o.type = type; o.frequency.setValueAtTime(a, at); o.frequency.exponentialRampToValueAtTime(b, at + secs);
      g.gain.setValueAtTime(loud * .13, at); g.gain.exponentialRampToValueAtTime(.0004, at + secs);
      o.connect(g).connect(audio.destination); o.start(at); o.stop(at + secs + .01);
    }
  } catch {}
}

// Pictures on the thumb buttons, 12 by 12
const PADS = Object.fromEntries(Object.entries({
  sword: 'M9 0h3v3h-1v1h-1v1H9v1H8v1H7v1H6v1H5v1h1v1H5v-1H4V9H3v1H2v1H1v1H0v-1h1v-1h1V9h1V8H2V7H1V6h1v1h1v1h1V7h1V6h1V5h1V4h1V3h1V2h-.0z', bow: 'M5 0h2v1h1v1h1v2h1v4H9v2H8v1H7v1H5v-1h1v-1h1V9h1V7H3v2H2V8H0V7h2V5H0V4h2V3h1v2h5V3H7V2H6V1H5z',
  dash: 'M0 3h4v1H0zM1 6h3v1H1zM0 9h4v1H0zM6 1h2v1h1v1h1v1h1v1h1v2h-1v1h-1v1H9v1H8v1H6V9h1V8H5V4h2V3H6z', jump: 'M5 0h2v1h1v1h1v1h1v1h1v1H8v4H4V5H1V4h1V3h1V2h1V1h1zM1 10h2v1H1zm3 0h4v1H4zm5 0h2v1H9z',
}).map(([k, d]) => [k, `<svg viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true"><path d="${d}"/></svg>`]));

async function api(data, query = '') {
  let r;
  try { r = await fetch('/api/games' + query, data && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }); }
  catch { throw Error('Can’t reach the leaderboard. Check your internet.'); }
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(out.error || 'The leaderboard isn’t working right now.');
  return out;
}

// ---------- one game ----------
async function play() {
  const info = GAMES[id], root = document.documentElement;
  document.getElementById('name').textContent = info.name;
  const touch = matchMedia('(any-pointer: coarse)').matches;
  app.className = 'game g-' + id;
  const bar = el('div', 'bar'), stats = el('div', 'stats'), tools = el('div', 'tools'), stage = el('div', 'stage'), canvas = el('canvas'), over = el('div', 'over'), pad = el('div', 'pad'), toast = el('div', 'toast');
  canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', info.name); toast.setAttribute('role', 'status');
  stage.append(canvas, toast, over); bar.append(stats, tools); app.append(bar, stage, pad);
  if (own) document.getElementById('back').href = 'https://neoragdoll.co.uk/tools/games';
  const c = canvas.getContext('2d', { alpha: false });
  let game, mode, state = 'load', board, token = null, asked = 0, last = 0, frame = 0, size = [1, 1], ended = 0, dirty = true;

  // The server notes when a game starts; without that note a score can't be saved
  function begin() { const mine = ++asked; token = null; api({ action: 'start', board }).then(r => { if (mine === asked) token = r.token; }, () => {}); }
  const host = {
    touch, stage, held: new Set(), sound, el, button, quiet: () => !!saved.mute, token: () => token, best: () => saved.best[board] || 0,
    resume(old) { asked++; token = old || null; }, began: begin, state: () => state, pause: () => pause(), again: () => ready(true), scores: () => scores(),
    buzz() { controller.rumble(.5, .7, 110); try { navigator.vibrate?.(15); } catch {} },
    toast(text) { toast.textContent = text; toast.classList.remove('on'); void toast.offsetWidth; toast.classList.add('on'); },
    stats(list) {
      const best = saved.best[board], all = best === undefined ? list : [...list, ['Best', shown(board, best)]];
      if (stats.children.length !== all.length) stats.replaceChildren(...all.map(() => { const d = el('div'); d.append(el('span'), el('b')); return d; }));
      all.forEach(([name, value], i) => { const [n, v] = stats.children[i].children, s = typeof value === 'number' ? value.toLocaleString('en-GB') : value; if (n.textContent !== name) n.textContent = name; if (v.textContent !== s) v.textContent = s; });
    },
    // For a game with screens of its own (Caped Cat): put one up, start playing, note a best score made before
    menu(cls, ...parts) { state = 'menu'; listener = null; if (!newBack) backTo = null; newBack = false; host.held.clear(); cover(cls, ...parts); wake(); if (keyed) host.enter(over.querySelector('button')); },
    // back(f): what Escape and B do on the menu that comes next. listen(f): this menu gets every key itself, and no controller walks through it.
    back(f) { backTo = f; newBack = true; }, listen(f) { listener = f; act = null; document.activeElement?.blur?.(); },
    // The buttons on the screen: one set, or one for each player in `list`, who gets them through finger(player, key, on)
    thumbs(list, finger) { if (!touch || !game?.thumbs) return; pad.classList.toggle('keep', !!list?.length); pad.classList.toggle('two', list?.length > 1); pad.replaceChildren(); if (!list) thumbs(game.thumbs); else for (const i of list) thumbs(game.thumbs, key => { if (state === 'play') finger(i, key, true); }, key => finger(i, key, false)); pad.hidden = !pad.children.length; },
    enter(b) { act = null; if (keyed) b?.focus({ preventScroll: true }); },
    start(old, on) { state = 'play'; if (on) board = on; else if (game.board) board = game.board(mode); uncover(); if (old) host.resume(old); else begin(); wake(); },
    play() { state = 'play'; uncover(); wake(); },
    known(score, on = id) { if (score > 0 && !(saved.best[on] >= score)) { saved.best[on] = score; save(); } },
    get cover() { return over; },
    over(result) {
      if (state !== 'play') return;
      state = 'ending'; dirty = true; host.held.clear();
      setTimeout(() => { if (state === 'ending') finish(result); }, result.wait ?? 450);
    },
  };

  // ---------- the screens over the game ----------
  let keyed = false;   // the last thing used was a key, so show where Enter goes
  let listener = null, backTo = null, newBack = false;
  let act = null;   // what Enter and Space do on this screen
  function cover(cls, ...parts) { over.className = 'over on ' + cls; const glass = el('div', 'glass'); glass.append(...parts.filter(Boolean)); over.replaceChildren(glass); glass.scrollTop = 0; }
  function uncover() { listener = null; over.className = 'over'; over.replaceChildren(); act = null; }
  function ready(again) {
    board = game.board ? game.board(mode) : id;
    game.fresh?.(stage.clientWidth, stage.clientHeight);
    host.held.clear(); token = null; asked++;
    game.reset(mode, again); fit(); dirty = true; ended = 0;
    if (game.home) { state = 'menu'; uncover(); game.home(); }
    else if (game.instant) { state = 'play'; uncover(); if (!token && !game.board && !(game.once && !again && localStorage.getItem('neo-2048'))) begin(); hint(); }
    else { state = 'ready'; over.className = 'over on ready'; over.replaceChildren(el('p', 'no-pad', game.how), hints(HANDS[id].says), el('p', 'blink no-pad', touch ? 'Tap to start' : 'Press a key to start'), el('p', 'blink pad-only', 'Press a button to start')); act = null; }
    pauseButton.hidden = !!game.quiet;
    wake();
  }
  function hint() { if (!saved.seen?.[id]) { (saved.seen ||= {})[id] = 1; save(); host.toast(controller.on ? HANDS[id].says.map(([, does]) => does).join(', ') + '. The View or Create button shows how' : game.how); } }
  function start() { if (state !== 'ready') return; state = 'play'; uncover(); begin(); wake(); }
  // Online the world can't wait: another window in front doesn't stop it, and it goes on behind the pause screen
  function pause(away) {
    if (state !== 'play' || game.quiet || away === true && game.online) return;
    state = 'pause'; host.held.clear(); game.up?.({ x: -99, y: -99 });
    cover('', el('h2', '', 'Paused'), button('Carry on', 'fill', carryOn), button(game.leave || 'Start again', '', () => { game.rest?.(false); ready(true); }));
    act = carryOn; game.rest?.(true); game.paused?.(true);
  }
  function carryOn() { state = 'play'; uncover(); game.rest?.(false); wake(); game.paused?.(false); }
  function finish({ board: on = board, score, title, say, again = 'Play again' }) {
    state = 'over'; ended = performance.now();
    const counts = score > 0, first = saved.best[on] === undefined, record = counts && (first || better(on, score, saved.best[on]));
    if (record) { saved.best[on] = score; saved.bestAt = Date.now(); saved.bestGame = id; save(); if (!first) sound('big'); }
    cover('end', el('h2', '', title || (record && !first ? 'New best!' : 'Game over')), counts ? el('p', 'big', shown(on, score)) : null, say ? el('p', '', say) : null,
      record && !first && title ? el('p', 'gold', 'New best!') : null, counts && !record ? el('p', '', `Your best is ${shown(on, saved.best[on])}`) : null,
      button(again, 'fill', () => ready(true)), counts ? saveForm(on, score) : null);
    act = () => ready(true);
  }
  function saveForm(on, score) {
    const form = el('form', 'save'), name = el('input'), go = el('button', '', 'Save score'), note = el('p', 'note'), row = el('div', 'row');
    go.type = 'submit'; name.maxLength = 16; name.placeholder = 'Your name'; name.autocomplete = 'nickname'; name.spellcheck = false; name.setAttribute('aria-label', 'Your name for the leaderboard');
    name.value = saved.name || read('neo-speed').name || read('neo-typetest').name || '';
    note.setAttribute('role', 'status'); row.append(name, go); form.append(row, note);
    const mine = token;
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (!mine) { note.textContent = 'The leaderboard couldn’t be reached when this game started, so it can’t be saved.'; return; }
      saved.name = name.value.trim(); save(); go.disabled = true; note.textContent = 'Saving...';
      try {
        const r = await api({ action: 'save', board: on, token: mine, name: name.value, score });
        note.textContent = r.better ? `Saved. You’re #${r.rank}.` : `Your best, ${shown(on, r.best)}, still stands at #${r.rank}.`;
        row.replaceChildren(button('See the leaderboard', '', () => scores(on, r.scores)));
      } catch (err) { note.textContent = err.message; go.disabled = false; }
    });
    return form;
  }

  // ---------- leaderboard ----------
  let leave = null;
  function scores(on = board, rows) {
    if (state === 'load' || state === 'ending') return;
    if (!leave) {   // remember the screen it covers
      const was = [state, over.className, [...over.childNodes], act];
      if (state === 'play') { host.held.clear(); game.up?.({ x: -99, y: -99 }); }
      leave = () => { leave = null; [state, over.className] = was; over.replaceChildren(...was[2]); act = was[3]; if (state === 'play' && !game.quiet) pause(); wake(); };
    }
    state = 'board'; act = () => leave();
    const box = el('div', 'rows'), say = t => box.replaceChildren(el('p', 'note', t)), mine = Object.keys(BOARDS).filter(b => b === id || b.startsWith(id + '-') || id === 'minesweeper' && b.startsWith('mines-'));
    const tabs = el('div', 'chips');
    if (mine.length > 1) tabs.append(...mine.map(b => { const t = button(BOARDS[b].label, '', () => scores(b)); t.setAttribute('aria-pressed', b === on); return t; }));
    cover('board', el('h2', '', 'Leaderboard'), mine.length > 1 ? tabs : null, box, button('Back', 'fill', () => leave()));
    const fill = list => {
      if (!list.length) return say('No scores yet. Be the first!');
      const table = el('table'), body = table.createTBody(), me = (saved.name || '').toLowerCase();
      list.forEach((s, i) => { const tr = body.insertRow(); if (me && s.name.toLowerCase() === me) tr.className = 'me'; for (const v of [i + 1, s.name, shown(on, s.score)]) tr.append(el('td', '', v)); });
      box.replaceChildren(table);
    };
    if (rows) return fill(rows);
    say('Loading...');
    api(null, '?board=' + on).then(r => { if (box.isConnected) fill(r.scores); }, e => say(e.message));
  }

  // ---------- drawing ----------
  let k = 1;
  function fit() {
    const w = stage.clientWidth, h = stage.clientHeight, dpr = window.devicePixelRatio || 1;
    if (!w || !h || !game) return;
    size = game.size(w, h);
    k = Math.max(1, Math.floor(Math.min(w * dpr / size[0], h * dpr / size[1])));   // whole screen pixels only
    const W = size[0] * k, H = size[1] * k;
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; forget(); }
    canvas.style.width = W / dpr + 'px'; canvas.style.height = H / dpr + 'px';
    const r = stage.getBoundingClientRect(), snap = (v, off) => Math.round((v + off) * dpr) / dpr - off;
    canvas.style.left = snap((w - W / dpr) / 2, r.left) + 'px'; canvas.style.top = snap((h - H / dpr) / 2, r.top) + 'px';
    dirty = true; paint();
  }
  function paint() { c.setTransform(k, 0, 0, k, 0, 0); c.k = k; c.imageSmoothingEnabled = false; c.globalAlpha = 1; c.fillStyle = '#060a16'; c.fillRect(0, 0, size[0], size[1]); game.draw(c, size[0], size[1]); dirty = false; }
  function loop(now) {
    frame = 0;
    const ms = Math.min(50, last ? now - last : 16); last = now;
    const on = state === 'play' || game.online && (state === 'pause' || state === 'board');
    if (on) game.tick(ms);
    else if (state === 'ready' || state === 'menu') game.hover?.(ms);
    else if (state === 'ending') game.after ? game.after(ms) : game.quiet && game.tick(ms);
    paint();
    if (on || state === 'play' || state === 'ready' || state === 'menu' || state === 'ending') frame = requestAnimationFrame(loop);
  }
  function wake() { if (!frame) { last = 0; frame = requestAnimationFrame(loop); } }

  // ---------- two thumbs ----------
  // Left, down and right are one pad, so a thumb can slide from one to the next. Buttons on the right can be held together.
  function thumbs({ left, right }, press_ = press, release = key => host.held.delete(key)) {
    const pair = el('div', 'pair'); pad.append(pair); pad.classList.add('thumbs'); app.classList.add('two-thumbs');
    const side = el('div', 'side'), keys = left.map(([key, face, label]) => { const b = el('div', 'key', face); b.dataset.key = key; b.setAttribute('aria-label', label); side.append(b); return b; });
    let finger = null, on = null;
    const slide = e => {
      const r = side.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, k = keys[x < .36 ? 0 : x > .64 ? 2 : 1]; if (k === on) return;
      if (on) { on.classList.remove('on'); release(on.dataset.key); } on = k; k.classList.add('on'); if (state === 'play') press_(k.dataset.key);
    };
    const lift = e => { if (e.pointerId !== finger) return; finger = null; on?.classList.remove('on'); if (on) release(on.dataset.key); on = null; };
    side.addEventListener('pointerdown', e => { if (finger !== null) return; e.preventDefault(); finger = e.pointerId; try { side.setPointerCapture(e.pointerId); } catch {} slide(e); });
    side.addEventListener('pointermove', e => { if (e.pointerId === finger) slide(e); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) side.addEventListener(n, lift);
    const hand = el('div', 'hand');
    for (const [key, face, label] of right) {
      const b = el('div', 'key round k-' + face); b.setAttribute('role', 'button'); b.setAttribute('aria-label', label); b.innerHTML = PADS[face]; hand.append(b);
      b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch {} b.classList.add('on'); press_(key); });
      for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => { b.classList.remove('on'); release(key); });
    }
    pair.append(side, hand); for (const n of ['touchstart', 'touchmove', 'contextmenu']) pair.addEventListener(n, e => e.preventDefault(), { passive: false });
  }

  // ---------- keys ----------
  const KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down', Space: 'go' };
  const press = (key, repeat) => {
    if (state === 'ready') { if (repeat) return; start(); host.held.add(key); game.first?.(key); return; }
    if (state !== 'play') return;
    host.held.add(key);
    if (!repeat || game.quiet && key !== 'go') game.press?.(key);
  };
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input')) return;
    const key = KEYS[e.code] || e.code, pressable = e.target.closest?.('button,a'); keyed = true;
    if (state === 'menu' && listener) { if (KEYS[e.code]) e.preventDefault(); if (!e.repeat && !/^(Tab|Meta|Control|Alt)/.test(e.code)) { if (e.code === 'Enter' && pressable) return; e.preventDefault(); listener(e.code); } return; }
    if (state === 'menu') {   // arrows walk through the buttons, 1 2 3 pick one
      const all = [...over.querySelectorAll('button')], at = all.indexOf(document.activeElement), way = { left: -1, up: -1, right: 1, down: 1 }[key], n = /^Digit([1-9])$/.exec(e.code);
      if (way && all.length) { e.preventDefault(); all[(at + way + all.length) % all.length].focus(); } else if (n && over.querySelector('.cards')) all[n[1] - 1]?.click(); else if (key === 'KeyM') mute.click(); else if (key === 'Escape') backTo?.();
      if ((key === 'go' || key === 'Enter') && (!pressable || e.repeat)) e.preventDefault();
      return;
    }
    if (key === 'Escape' || key === 'KeyP') { if (state === 'board') leave(); else if (state === 'pause') carryOn(); else pause(); return; }
    if (key === 'KeyM') { mute.click(); return; }
    if ((key === 'go' || key === 'Enter') && (pressable && state !== 'play' && state !== 'ready')) return;   // that presses the button
    if (state === 'play' && game.split?.()) { if (!/^(Tab|Meta|Control|Alt|CapsLock|F\d)/.test(e.code)) { e.preventDefault(); if (!e.repeat) game.key(e.code, true); } return; }
    if (KEYS[e.code]) e.preventDefault();
    if (/^(Tab|Meta|Control|Alt|CapsLock|F\d)/.test(e.code)) return;
    if (act && (key === 'go' || key === 'Enter')) { if (!e.repeat && performance.now() - ended > 500) { e.preventDefault(); act(); } return; }
    press(key, e.repeat);
  });
  addEventListener('keyup', e => { host.held.delete(KEYS[e.code] || e.code); if (game?.split?.()) game.key(e.code, false); });

  // ---------- a controller ----------
  let barOpen = false;   // Minesweeper and 2048 have no pause, so Menu goes to the buttons around the board
  const hand = HANDS[id], keyOf = n => n in hand.keys ? hand.keys[n] : ['left', 'right', 'up', 'down'].includes(n) ? n : null;
  scene({
    stick: hand.stick || 'one', repeat: id === 'minesweeper', controls: () => [...hand.says, ['menu', id === 'minesweeper' ? 'Buttons and levels' : 'Pause']].filter(([k], i, all) => all.findIndex(q => q[0] === k) === i),
    root() { if (state !== 'play') barOpen = false; return barOpen ? [bar, pad, document.querySelector('.top')] : state === 'play' || state === 'ready' || state === 'ending' || state === 'load' || listener ? null : [over, bar, pad, document.querySelector('.top')]; },
    play(n, again) { if (listener || state === 'play' && game.split?.() && n !== 'menu') return; if (n === 'menu') { if (state === 'play') { if (game.quiet) barOpen = true; else pause(); } else if (state === 'ready') start(); return; } const key = keyOf(n); if (key) press(key, again); else if (state === 'ready' && !again) start(); },
    release(n) { const key = keyOf(n); if (key) host.held.delete(key); },
    back() { if (barOpen) barOpen = false; else if (state === 'board') leave(); else if (state === 'pause') carryOn(); else if (state === 'menu') backTo?.(); },
    pause() { if (!game?.quiet) pause(); },
  });

  // ---------- fingers and the mouse ----------
  let finger = null, swipe = null;
  addEventListener('pointerdown', () => { keyed = false; }, true);
  const spot = e => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * size[0] / r.width, y: (e.clientY - r.top) * size[1] / r.height }; };
  stage.addEventListener('pointerdown', e => {
    if (e.target.closest('.glass') || e.button === 1) return;
    window.focus();
    if (state === 'ready') { start(); if (!game.swipe) game.first && !game.down ? game.first('go') : game.down?.(spot(e), e); if (!game.swipe && game.down) finger = e.pointerId; if (game.swipe) swipe = { x: e.clientX, y: e.clientY, id: e.pointerId }; }
    else if (state === 'play') {
      if (game.swipe) swipe = { x: e.clientX, y: e.clientY, id: e.pointerId };
      else { finger = e.pointerId; game.down?.(spot(e), e); }
    } else return;
    try { stage.setPointerCapture(e.pointerId); } catch {}
  });
  stage.addEventListener('pointermove', e => {
    if (state !== 'play') return;
    if (swipe?.id === e.pointerId) {
      const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < game.swipe || swipe.done) return;
      const way = Math.abs(dx) > Math.abs(dy) ? dx < 0 ? 'left' : 'right' : dy < 0 ? 'up' : 'down';
      game.press(way);
      if (game.once) swipe.done = true; else Object.assign(swipe, { x: e.clientX, y: e.clientY });   // the snake can turn again without lifting
    } else if (finger === e.pointerId) game.move?.(spot(e), e);
  });
  const lift = e => { if (swipe?.id === e.pointerId) swipe = null; if (finger === e.pointerId) { finger = null; if (state === 'play') e.type === 'pointerup' ? game.up?.(spot(e), e) : game.up?.({ x: -99, y: -99 }, e); } };
  stage.addEventListener('pointerup', lift); stage.addEventListener('pointercancel', lift);
  for (const name of ['touchstart', 'touchmove', 'contextmenu', 'gesturestart', 'dblclick']) stage.addEventListener(name, e => { if (!e.target.closest('.glass')) e.preventDefault(); }, { passive: false });
  // Out of sight, or another window on top: wait
  addEventListener('blur', () => { host.held.clear(); if (!game?.stays?.()) pause(true); });   // online, the others go on
  addEventListener('focus', () => { if (state !== 'pause' && !document.hidden) game?.rest?.(false); });
  addEventListener('neo-rest', () => { host.held.clear(); pause(true); game?.rest?.(true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); if (document.hidden || state !== 'pause') game?.rest?.(document.hidden); });

  // ---------- the buttons ----------
  const icon = d => `<svg viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true"><path d="${d}"/></svg>`;
  const pauseButton = button('', 'icon', () => state === 'pause' ? carryOn() : pause(), 'Pause'); pauseButton.innerHTML = icon('M2 1h3v10H2zM7 1h3v10H7z');
  const again = button('', 'icon', () => { if (state !== 'load') { leave = null; game.rest?.(false); ready(true); } }, 'New game'); again.innerHTML = icon('M4 1h4v1H4zM2 3V2h2v1zM1 4h1v4H1zm1 4h2v2H2zm2 2h4v1H4zm4-1h2v1H8zm2-2h1v2h-1zM8 2h1V0h1v5H6V4h2z');
  const mute = button('', 'icon', () => { saved.mute = !saved.mute; save(); shownMute(); game?.muted?.(); sound('point'); }, 'Sound');
  const shownMute = () => { mute.innerHTML = icon('M1 4h2V3h1V2h1V1h1v10H5v-1H4V9H3V8H1z' + (saved.mute ? 'M7 4h1v1h1v1h1V5h1V4h1v1h-1v1h-1v1h1v1h1v1h-1V8h-1V7H9v1H8v1H7V8h1V7h1V6H8V5H7z' : 'M7 4h1v4H7zM9 2h1v1h1v6h-1v1H9V9h1V3H9z')); mute.setAttribute('aria-pressed', !saved.mute); };
  const cup = button('', 'icon', () => leave ? leave() : scores(), 'Leaderboard'); cup.innerHTML = icon('M3 1h6v1h2v3h-1v1H9v1H8v1H7v1h1v1h1v1H3v-1h1V9h1V8H4V7H3V6H2V5H1V2h2zM2 3v2h1V3zm7 0v2h1V3z');
  for (const b of [pauseButton, again, mute, cup]) b.addEventListener('pointerdown', e => e.preventDefault());   // Space stays with the game
  tools.append(pauseButton, again, mute, cup); shownMute();

  game = (await LOAD[id]()).default(host);
  canvas.game = game;   // the tests play through this
  if (game.modes) {
    mode = game.modes.some(([m]) => m === saved.mode) ? saved.mode : game.modes[0][0];
    const chips = el('div', 'chips');
    chips.append(...game.modes.map(([m, name]) => { const b = button(name, '', () => { mode = saved.mode = m; save(); for (const x of chips.children) x.setAttribute('aria-pressed', x === b); leave = null; ready(true); }); b.setAttribute('aria-pressed', m === mode); return b; }));
    pad.append(chips);
  }
  for (const [, name, click, on] of touch && game.toggles || []) { const b = button(name(), 'toggle', () => { click(); b.textContent = name(); b.setAttribute('aria-pressed', on()); }); b.setAttribute('aria-pressed', on()); pad.append(b); }
  if (touch && game.buttons) for (const [key, face, label] of game.buttons) {
    const b = el('button', 'key', face); b.setAttribute('aria-label', label);
    b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch {} b.classList.add('on'); if (state === 'ready') start(); else press(key); });
    for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => { b.classList.remove('on'); host.held.delete(key); });
    b.addEventListener('contextmenu', e => e.preventDefault()); b.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
    pad.append(b);
  }
  if (touch && game.thumbs) host.thumbs(null);
  pad.hidden = !pad.children.length;
  await document.fonts.load('8px "NEO Pixel 8"').catch(() => {});
  ready(false);
  new ResizeObserver(fit).observe(stage);
  window.focus();
}
