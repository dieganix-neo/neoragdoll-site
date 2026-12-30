// Marrow Lane: the menus, your body, the story as it happens, and drawing it all. The plan of the station is in map.js.
import * as M from '/marrow-lane/map.js?v=20261230031043';
import { Guard, LEVELS } from '/marrow-lane/guard.js?v=20261230031043';
import { Screen, Mesh, chain, move, turnX, turnY, turnZ, size } from '/marrow-lane/gl.js?v=20261230031043';
import { paint, index as T } from '/marrow-lane/textures.js?v=20261230031043';
import { build, lightAt } from '/marrow-lane/build.js?v=20261230031043';
import { Shape, WAY, goods, hand, man, person, rat, carriage, slab, nose, beams, leaf, DOORS } from '/marrow-lane/shapes.js?v=20261230031043';
import { Sound } from '/marrow-lane/sound.js?v=20261230031043';
import { PAGES, NOTES, PHONE, CALLS, GOALS, HINTS, ENDINGS } from '/marrow-lane/story.js?v=20261230031043';
import { scene as padScene, pad, key } from '/gamepad.js?v=20261230031043';

const $ = s => document.querySelector(s), clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k, rand = (a, b) => a + Math.random() * (b - a), far = (a, b, c, d) => Math.hypot(a - c, b - d);
const view = $('#view'), sheet = $('#sheet'), root = document.documentElement, snd = new Sound();
// ---------- what is kept in this browser
const store = (() => { try { return JSON.parse(localStorage.getItem('neo-marrow')) || {}; } catch { return {}; } })();
const S = store.set = { volume: 80, music: 70, look: 50, bright: 50, invert: false, wobble: 1, sharp: 0, crt: false, bob: true, hints: true, ...store.set }; store.ends ||= [];
const keep = () => { try { localStorage.setItem('neo-marrow', JSON.stringify(store)); } catch {} };

let gfx, blocks, models, state = 'boot', guard = new Guard(), you, f, time = 0, prev = 0, locked = false, touch = false, noLock = false;
const keys = new Set(), stick = { x: 0, y: 0 }, held = { run: false, duck: false };
const fresh = level => { M.resetDoors(); you = { x: M.START.x, z: M.START.z, y: 0, yaw: 0, pitch: 0, tall: 1.62, vy: 0, wind: 1, tired: 0, phase: 0, torch: false, hidden: null, hiddenFor: 0, light: 0, noise: 0, shake: 0, hurt: 0, stand: 0 }; f = { level, has: [], battery: 1, cells: 0, done: {}, played: 0, deaths: 0 }; held.run = held.duck = false; };
fresh('normal');
const has = id => f.has.includes(id), fuses = () => f.has.filter(i => i.startsWith('fuse')).length, pages = () => f.has.filter(i => i.startsWith('page')).length;
const goalNow = () => !has('torch') ? 'torch' : !f.done.phone ? f.done.hall ? 'phone' : 'out' : !has('staffKey') ? 'key' : !f.done.power ? fuses() < 3 ? 'fuses' : 'fusebox' : !f.done.signal ? 'signal' : f.done.clear ? 'walk' : 'train';

// ---------- saving
function save() {
  if (state !== 'play' || f.done.signal || guard.state === 'hunt') return; store.save = { ...f, has: [...f.has], done: { ...f.done }, x: you.x, z: you.z, yaw: you.yaw, torch: you.torch, open: M.doors.filter(o => o.want).map(o => o.id), free: M.doors.filter(o => !o.locked).map(o => o.id) }; keep(); const s = $('#saved'); s.hidden = false; clearTimeout(save.t); save.t = setTimeout(() => { s.hidden = true; }, 1600);
}
function load() {
  const s = store.save; fresh(s.level); Object.assign(f, structuredClone(s)); Object.assign(you, { x: s.x, z: s.z, yaw: s.yaw, torch: s.torch, y: M.floorAt(s.x, s.z) }); for (const o of M.doors) { o.locked = !s.free.includes(o.id); o.want = s.open.includes(o.id) ? 1 : 0; o.open = o.want; }
  setup(); begin();
}
/** Puts the station the way the story has left it. */
function setup() {
  guard = new Guard(f.level); W.coming = f.done.loose ? 14 : 0; W.main = f.done.power ? 1 : 0; W.black = 0; W.train = null; W.ghosts = []; W.queue = []; W.talk = null; W.ring = 2; W.sayWait = 30; W.crowd = []; W.first = null; W.climb = null; W.zap = 0; W.lid = 1; W.fade = 1; W.flash = [0, 0, 0, 0]; W.goal = ''; W.goalFor = 0; W.still = 0; W.hum = null; W.run = 0; W.dead = null; caption('');
  board(f.done.power ? 'boardOn' : 'boardOff'); gfx.swap(T.adQuiet, f.done.power ? T.adGone : T.adQuiet);
}
const board = n => gfx.swap(T.boardOff, T[n]);
// The state of the world that isn't saved
const W = { main: 0, dim: 1, black: 0, coming: 0, train: null, ghosts: [], queue: [], talk: null, ring: 0, sayWait: 30, crowd: [], first: null, climb: null, lid: 1, fade: 1, flash: [0, 0, 0, 0], goal: '', goalFor: 0, fear: 0, tear: 0, beat: 0, drip: 2, rats: [[14, 1.5, 1], [52, 1.5, -1], [-12, 9.5, 1], [76, 25, 1]].map(([x, z, d]) => ({ x, z, d, home: x, t: rand(0, 4), run: 0 })), cap: 0 };
const later = (sec, run) => W.queue.push({ t: sec, run });
function caption(t, sec = 4) { $('#caption').textContent = t; W.cap = t ? sec : 0; }
/** The loudspeakers. */
function call(name, wait = 60) { const d = snd.say(name) || 4; caption(CALLS[name], d + 1); W.sayWait = wait; }
const say = (t, sec = 3.5) => caption(t, sec);

// ---------- menus
function show(html, cls = '', on = {}) {
  sheet.className = cls; sheet.innerHTML = html ? `<div class="card ${on.card || ''}">${html}</div>` : ''; for (const b of sheet.querySelectorAll('[data-do]')) b.addEventListener('click', () => { snd.start(); snd.blip(); on[b.dataset.do]?.(b); });
  $('#hud').hidden = state !== 'play' && state !== 'intro'; $('#touch').hidden = !(touch && state === 'play'); if (html) { sheet.scrollTop = 0; if (!touch) sheet.querySelector('.go,button:not(:disabled)')?.focus({ preventScroll: true }); } else document.activeElement?.blur?.();
}
const b = (go, t, small = '', more = '') => `<button data-do="${go}" ${more}>${t}${small ? `<small>${small}</small>` : ''}</button>`;
function home() {
  state = 'menu'; unlock(); fresh('normal'); setup(); snd.play(true); snd.rails(0); snd.hush(); const s = store.save;
  const where = s ? { torch: 'Platform 1', out: 'Looking for a way out', phone: 'Ticket hall', key: 'Ticket office', fuses: `${s.has.filter(i => i.startsWith('fuse')).length} of 3 fuses`, fusebox: '3 of 3 fuses', signal: 'The power is on' }[(() => { const old = f; f = { ...f, ...s }; const g = goalNow(); f = old; return g; })()] : '';
  show(`<h1>MARROW LANE</h1>${s ? b('go', 'Continue', `${where}, ${LEVELS[s.level].name}`) : ''}${b('new', 'New game')}${b('set', 'Settings')}${b('how', 'How to play')}${b('ends', 'Endings', `${store.ends.length} of 2 found`)}<a class="go away" href="/tools">Back to All Apps</a>`, '', { go: load, new: choose, set: () => settings(home), how: () => how(home), ends: endings });
}
function choose() { show(`<h2>New game</h2>${b('easy', LEVELS.easy.name, 'He is slower and hears less')}${b('normal', LEVELS.normal.name, 'The way it is meant to be')}${b('hard', LEVELS.hard.name, 'He is nearly as fast as you, and he does not give up')}${store.save ? '<p>This replaces your saved game.</p>' : ''}${b('back', 'Back')}`, '', { easy: () => start('easy'), normal: () => start('normal'), hard: () => start('hard'), back: home }); }
function endings() { show(`<h2>Endings</h2>${Object.entries(ENDINGS).map(([k, e]) => store.ends.includes(k) ? `<p><span style="color:var(--paper)">${e.name}</span>\n${e.text}</p>` : `<p><span style="color:var(--paper)">Not found yet</span>\n${k === 'clear' ? 'Somebody has to tell him. Read everything he wrote.' : 'Get on the last train.'}</p>`).join('')}${b('back', 'Back')}`, '', { back: home }); }
function how(back) {
  const list = touch ? [['Left side', 'Walk'], ['Right side', 'Look around'], ['Use', 'Doors, things, hiding places'], ['Torch', 'Turn it on and off'], ['Run, Crouch', 'Tap to start and stop']] : pad.on ? CONTROLS().map(([k, t]) => [[].concat(k).map(key).join(''), t]) : [['W A S D', 'Walk'], ['Mouse', 'Look around'], ['E or click', 'Use, pick up, hide'], ['F', 'Torch'], ['R', 'Change the battery'], ['Shift', 'Run'], ['C or Ctrl', 'Crouch'], ['N', 'What you have found'], ['Esc', 'Pause']];
  show(`<h2>How to play</h2><div class="keys">${list.map(([a, t]) => `<b>${a}</b><span>${t}</span>`).join('')}</div><p style="margin-top:16px">He carries a signal lamp where his head should be. Green, he is walking his round. Amber, he heard something. Red, he has seen you.\n\nRunning is loud. Your torch can be seen from a long way off. Lockers and cupboards are safe, unless he watches you climb in.</p>${b('back', 'Back')}`, back === home ? '' : 'mid', { back });
}
function settings(back) {
  const range = (k, t) => `<label><span>${t}</span><input type="range" min="0" max="100" step="5" value="${S[k]}" data-set="${k}"></label>`, pick = (k, t, all) => `<div class="pick"><span>${t}</span><button data-pick="${k}">${all.find(a => a[0] === S[k])?.[1] ?? all[0][1]}</button></div>`;
  const P = { sharp: [[0, 'PS1'], [1, 'Sharper'], [2, 'Sharpest']], wobble: [[1, 'PS1'], [2, 'Extra'], [0, 'Off']], crt: [[false, 'Off'], [true, 'On']], bob: [[true, 'On'], [false, 'Off']], invert: [[false, 'Off'], [true, 'On']], hints: [[true, 'On'], [false, 'Off']] };
  show(`<h2>Settings</h2><div class="rows">${range('volume', 'Sound')}${range('music', 'Menu music')}${range('bright', 'Brightness')}${range('look', 'Look speed')}${pick('sharp', 'Picture', P.sharp)}${pick('wobble', 'Wobble', P.wobble)}${pick('crt', 'TV lines', P.crt)}${pick('bob', 'Head movement', P.bob)}${pick('invert', 'Look upside down', P.invert)}${pick('hints', 'Hints', P.hints)}</div>${b('back', 'Back')}`, back === home ? '' : 'mid', { back });
  for (const i of sheet.querySelectorAll('[data-set]')) i.addEventListener('input', () => { S[i.dataset.set] = +i.value; apply(); }); for (const q of sheet.querySelectorAll('[data-pick]')) q.addEventListener('click', () => { const k = q.dataset.pick, all = P[k], i = (all.findIndex(a => a[0] === S[k]) + 1) % all.length; S[k] = all[i][0]; q.textContent = all[i][1]; snd.start(); snd.blip(); apply(); });
}
function apply() { snd.set(S.volume / 100, S.music / 100); if (snd.c && state === 'menu') snd.song.gain.setTargetAtTime(S.music / 100, snd.c.currentTime, .1); root.classList.toggle('crt', S.crt); if (gfx) { gfx.look = { snap: S.wobble === 2 ? 2.2 : S.wobble, bend: S.wobble ? 1 : 0, dither: S.sharp < 2 ? 1 : 0, grain: 1, bright: .95 + S.bright / 100 * .9 }; } keep(); }
function pause() {
  if (state !== 'play' && state !== 'intro') return; const from = state; state = 'pause'; unlock(); snd.c?.suspend?.(); const g = goalNow();
  const back = () => { state = from; snd.c?.resume?.(); show(''); if (from === 'intro') showIntro(); lock(); };
  const draw = () => show(`<h2>Paused</h2><p>${GOALS[g]}</p>${b('back', 'Keep playing')}${b('found', 'What you have found', `${pages()} of 7 pages`)}${S.hints ? b('hint', 'Give me a hint') : ''}${b('set', 'Settings')}${b('how', 'How to play')}${b('home', 'Main menu', 'You keep everything up to the last save')}`, 'mid', { back, set: () => settings(draw), how: () => how(draw), found: () => found(draw), home: () => { snd.c?.resume?.(); home(); }, hint: () => show(`<h2>Hint</h2><p>${hint()}</p>${b('b', 'Back')}`, 'mid', { b: draw }) }); pause.back = back; draw();
}
const hint = () => { const g = goalNow(); return g === 'fuses' ? HINTS[['fuse1', 'fuse2', 'fuse3'].find(k => !has(k))] : HINTS[g]; };
function found(back) {
  const read = f.has.filter(i => i.startsWith('page')).map(i => +i.slice(4)).sort(), own = [has('torch') && 'Torch', f.cells && `${f.cells} spare batter${f.cells === 1 ? 'y' : 'ies'}`, has('staffKey') && 'Staff key', has('cabKey') && 'Cab key', !f.done.power && fuses() && `${fuses()} of 3 fuses`].filter(Boolean);
  show(`<h2>What you have found</h2><p>${own.join(', ') || 'Nothing yet'}</p>${read.map(i => b('p' + i, PAGES[i].head, `Page ${i + 1}`)).join('')}${b('back', 'Back')}`, 'mid', { back, ...Object.fromEntries(read.map(i => ['p' + i, () => note(PAGES[i], () => found(back))])) });
}
function note(n, then) { snd.paper(); show(`<h2>${n.head}</h2><p>${n.text}</p>${b('ok', 'Put it down')}`, 'mid note', { ok: then }); }
/** Something to read while the game waits. */
function read(n, then) { state = 'read'; unlock(); const go = () => { state = 'play'; show(''); lock(); then?.(); }; read.back = go; note(n, go); }
function keypad(o) {
  state = 'read'; unlock(); let typed = ''; const out = () => { state = 'play'; show(''); lock(); }, draw = () => { $('.shown').textContent = typed.padEnd(4, '_'); }; read.back = out;
  const press = d => { if (typed.length < 4) typed += d; snd.click(); draw(); if (typed.length === 4) setTimeout(() => { if (typed === o.code) { o.locked = false; o.want = 1; snd.pick(); snd.door([M.doorMiddle(o)[0], 11, M.doorMiddle(o)[1]]); out(); save(); } else { snd.locked(); typed = ''; if ($('.shown')) draw(); you.noise = 9; } }, 250); };
  show(`<p class="shown">____</p><div class="pad4">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => b('d' + d, d)).join('')}${b('del', 'Del')}${b('d0', 0)}${b('out', 'Leave')}</div>`, 'mid', { card: 'code', out, del: () => { typed = typed.slice(0, -1); draw(); }, ...Object.fromEntries([...'0123456789'].map(d => ['d' + d, () => press(d)])) }); keypad.press = press;
}

// ---------- the beginning
let introAt = 0;
function start(level) { snd.start(); fresh(level); setup(); state = 'intro'; introAt = 0; snd.play(false); delete store.save; keep(); show(''); showIntro(); lock(); W.fade = 0; W.lid = 0; W.train = { x: 16, v: 0, open: 0, go: 'leave' }; }
const INTRO = [[.8, 'The 23:52. You only closed your eyes for a second.'], [4.6, 'You do not remember getting off.'], [8, '']];
function showIntro() { $('#hud').hidden = false; $('#touch').hidden = true; }
function begin() { state = 'play'; snd.start(); snd.play(false); show(''); lock(); W.fade = 0; W.fadeIn = 1; you.noise = 0; }
function intro(dt) {
  const was = introAt; introAt += dt; for (const [t, s] of INTRO) if (was < t && introAt >= t) caption(s, 9);
  if (introAt > 7) { W.fade = clamp((introAt - 7) / 1.5); W.lid = introAt < 9 ? clamp((introAt - 7.4) * .5) * .6 : introAt < 9.7 ? .6 - (introAt - 9) * .7 : clamp(.1 + (introAt - 9.7) * .9); } if (was < 6.4 && introAt >= 6.4) snd.chime([40, 1.5, 1.5]);
  if (introAt > 8.6 && W.train?.go === 'leave') { W.train.v = Math.min(17, W.train.v + dt * 2.6); }
  you.pitch = mix(-.35, 0, clamp((introAt - 9) / 2)); you.yaw = -.5 * clamp((introAt - 10.5) / 3.5) + .15; you.tall = mix(1.15, 1.62, clamp((introAt - 12.5) / 1.5));
  if (introAt > 14.5) { state = 'play'; W.lid = 1; W.fade = 1; f.done.intro = 1; show(''); say('It is 00:47. You need a light.'); if (locked === false) lock(); save(); }
}
const skipIntro = () => { if (state === 'intro' && introAt > .5 && introAt < 13.5) { introAt = 13.6; W.fade = 1; W.lid = 1; if (W.train) { W.train.x = 60; W.train.v = 16; } caption(''); } };

// ---------- using things
function reachable() {
  const eye = [you.x, you.y + you.tall, you.z], cp = Math.cos(you.pitch), look = [-Math.sin(you.yaw) * cp, Math.sin(you.pitch), -Math.cos(you.yaw) * cp]; let best = null, score = touch || pad.on ? .62 : .74;
  const see = (x, y, z, o, most = 2.1, through) => { const dx = x - eye[0], dy = y - eye[1], dz = z - eye[2], d = Math.hypot(dx, dy, dz), flat = Math.hypot(dx, dz); if (flat > most || Math.abs(dy) > 2.2) return; const dot = flat < .45 && !o.door ? .97 : (dx * look[0] + dy * look[1] + dz * look[2]) / d, s = dot - d * .06 + (o.bonus || 0); if (dot > (touch ? .55 : .7) && s > score - .12 && (!best || s > best.s) && (through || M.sees(eye[0], eye[2], x, z))) best = { ...o, s, x, y, z }; };
  for (const i of M.items) if (!has(i.id)) see(i.x, i.y, i.z, { item: i, bonus: .12, text: { torch: 'Take the torch', key: 'Take the key', fuse: 'Take the fuse', battery: 'Take the battery', page: 'Read the page' }[i.kind] });
  for (const u of M.uses) { const text = USE[u.id]?.(); if (text) see(u.x, u.y, u.z, { use: u.id, text, bonus: .05 }, 2.3); }
  for (const o of M.doors) { let [x, z] = M.doorMiddle(o); const w = o.len / 2 - .3, pull = (v, m) => clamp(v, m - w, m + w); if (o.d === 'h') { x = pull(you.x, x); z += you.z > z ? -.3 : .3; } else { z = pull(you.z, z); x += you.x > x ? -.3 : .3; } see(x, eye[1] - .1, z, { door: o, text: o.want ? 'Close' : 'Open', bonus: o.want ? -.15 : 0 }, 2.1, 1); }
  for (const t of M.things) if (t.hide) see(t.x, t.y + 1.2, t.z, { hide: t, text: 'Hide' }, 1.9);
  if (W.train?.open > .8) for (let c = 0; c < 3; c++) for (const d of DOORS) see(W.train.x + c * 14 + d, 1.3, 2.9, { board: 1, text: 'Get on the train', bonus: .3 }, 2.4, 1); return best;
}
const USE = {
  phone: () => f.done.phone ? '' : 'Answer the phone', fusebox: () => f.done.power ? '' : fuses() ? 'Fuse box' : 'Look at the fuse box', lever: () => !f.done.power ? 'Try the lever' : f.done.signal ? '' : 'Pull the red lever', siren: () => f.done.clear ? '' : 'Hand siren',
  plaque: () => 'Read the plate', memo: () => 'Read the notice', shutter: () => 'Try the shutter', rota: () => 'Read the rota', cat: () => 'Look at the poster', chocolate: () => 'Try the machine', chocolate2: () => 'Try the machine', rules: () => 'Read the rules', machine: () => 'Try the ticket machine',
};
function use() {
  if (state === 'intro') return skipIntro(); if (state !== 'play' || W.climb) return; if (W.talk) { W.talk.left = 0; snd.hush(); return; } if (you.hidden) return out(); const t = reachable(); if (!t) return;
  if (t.item) return take(t.item); if (t.board) return board_(); if (t.hide) { you.hidden = t.hide; you.hiddenFor = 0; you.yaw = [Math.PI, Math.PI / 2, 0, -Math.PI / 2][t.hide.turn]; you.pitch = 0; you.torch = false; snd.door([t.x, t.y, t.z]); return; }
  if (t.door) return door(t.door); ACT[t.use]?.();
}
function out() { const t = you.hidden, [a, c] = WAY[t.turn](0, (t.turn % 2 ? t.sx : t.sz) / 2 + .42); you.hidden = null; you.x = t.x + a; you.z = t.z + c; you.y = M.floorAt(you.x, you.z); snd.door([you.x, you.y + 1, you.z]); you.noise = 4; }
function door(o) {
  const [x, z] = M.doorMiddle(o), at = [x, you.y + 1, z];
  if (o.locked) {
    if (o.key && has(o.key)) { o.locked = false; o.want = 1; snd.locked(); snd.door(at); say('The key turns.'); if (o.id === 'staff') later(1, () => save()); return; }
    if (o.bolt && (o.bolt === 'south' ? you.z > o.z : you.z < o.z)) { o.locked = false; o.want = 1; snd.clunk(); say(o.opens); save(); return; }
    if (o.code) return keypad(o); snd.locked(); you.noise = 5; say(o.shut); return;
  }
  o.want = o.want ? 0 : 1; snd.door(at, /Steel|gate/.test(o.look)); you.noise = 5;
}
function take(i) {
  f.has.push(i.id); snd.pick(); const g = i.kind;
  if (g === 'torch') { you.torch = true; f.battery = 1; say('A torch. The battery won\'t last for ever.'); later(26, () => { if (state === 'play' && !f.done.hall) call('closed'); }); W.ghosts.push({ x: 64, z: 5, yaw: 1.2, line: 1 }); }
  if (g === 'battery') { f.cells++; say(`A spare battery. You have ${f.cells}.`); }
  if (i.id === 'staffKey') { say('The staff key.'); f.done.first = 1; W.first = { t: 0 }; later(3, () => { if (state === 'play') snd.bang([84, 11, 13]); }); }
  if (i.id === 'cabKey') say('The key to a driver\'s cab.');
  if (g === 'fuse') { const n = fuses(); say(n < 3 ? `A fuse. ${n} of 3.` : 'The third fuse. Take them to the substation.'); later(5, () => { if (state !== 'play' || !f.done.loose || f.level === 'easy') return; if (!guard.here) guard.enter(you, 20); if (guard.state !== 'hunt') { guard.rest = 0; guard.state = 'listen'; guard.t = 0; guard.aim(you.x, you.z); snd.bell([guard.x, guard.y + 2, guard.z], true); } }); if (n === 2) W.ghosts.push(...[60, 61.3, 62.6, 63.9].map(x => ({ x, z: 5, yaw: 0, line: 1 })), ...[49, 51].map(x => ({ x, z: 25.6, yaw: Math.PI / 2 }))); }
  if (g === 'page') { read(PAGES[i.page], () => { if (pages() === 7) say('That is all of them. He is waiting for somebody to tell him.', 6); save(); }); return; } save();
}
const ACT = {
  phone() { f.done.phone = 1; snd.click(); W.talk = { i: -1, left: 0 }; },
  fusebox() { const n = fuses(); if (n < 3) return say(n ? `Three slots. You have ${n} of the fuses.` : 'Three empty slots. STATION LIGHTING, it says.'); f.done.power = 1; guard.away(); W.coming = 0; for (let i = 0; i < 3; i++) later(i * .8, () => { snd.clunk(); you.shake = .3; }); later(3, () => { W.rise = 0; W.main = .01; snd.clunk(); board('boardOn'); gfx.swap(T.adQuiet, T.adGone); W.coming = 26; W.ghosts = []; }); later(5.5, () => call('power')); later(12, () => { say('The staff train is held at a signal. The signal cabin is down the platform 2 tunnel.', 6); save(); }); save(); },
  lever() {
    if (!f.done.power) { snd.locked(); return say('It won\'t move. There is no current.'); } f.done.signal = 1; snd.clunk(); you.shake = .4; board('boardRun'); later(1.4, () => call('last', 200));
    if (f.done.clear) { later(3, () => say('The signal is green. Go home.', 5)); return; } later(5.5, () => { W.black = 1.6; snd.bell([97, 1, 25.5]); }); later(7, () => { guard.begin(98.6, 25.5); guard.fury = true; guard.hunt(you); snd.whistle([98, 1, 25.5]); say('RUN', 2.5); });
  },
  siren() {
    if (pages() < 7) return say(pages() ? `A siren with a handle. You don't know yet what it means to him. You have ${pages()} of his 7 pages.` : 'A siren with a handle, for practice.'); f.done.clear = 1; snd.siren(11); guard.fury = false; guard.away(); W.coming = 0; W.queue = []; W.calm = 0; say('You turn the handle and keep it steady. One long note.', 8); later(11, () => { call('clear', 300); board(f.done.signal ? 'boardHere' : 'boardOn'); }); later(12, () => { crowd(); save(); });
  },
  plaque: () => read(NOTES.plaque), memo: () => read(NOTES.memo), rota: () => read(NOTES.rota), rules: () => read(NOTES.rules), cat: () => read(NOTES.cat),
  shutter() { snd.bang([113.5, 11, 13.5]); you.noise = 14; say('Shut, and locked from outside. You can hear rain.'); }, chocolate() { snd.locked(); say('It takes old pennies.'); }, chocolate2() { snd.locked(); say('It takes old pennies.'); }, machine() { snd.click(); say('Out of order, since 1994 by the look of it.'); },
};
/** After the All Clear: the ones who waited, and him with his lamp out. */
function crowd() { W.crowd = [[21, 5.6, .4], [22.1, 5.2, -.6], [29, 5.9, 2], [34.5, 5.4, .2], [35.4, 5.7, -.3], [42, 5.8, .1], [48, 5.3, .5], [49, 5.8, -.8], [55.6, 5.6, 0], [28, 13.2, -1.5], [44, 14.4, 1.3], [50, 12.6, -1.4]].map(([x, z, yaw], i) => ({ x, z, yaw, i })); W.pell = { x: 39.4, z: 5.4, yaw: 0 }; }

// ---------- one step of the game
function play(dt) {
  f.played += dt; const wasGoal = W.goal, g = goalNow(), line = g === 'fuses' ? `${GOALS.fuses} (${fuses()} of 3)` : GOALS[g]; if (line !== wasGoal) { W.goal = line; $('#goal').textContent = line; W.goalFor = 7; } W.goalFor -= dt; $('#goal').classList.toggle('on', W.goalFor > 0);
  if (W.fadeIn) { W.fade = Math.min(1, W.fade + dt * 1.2); if (W.fade >= 1) W.fadeIn = 0; }
  for (const q of [...W.queue]) if ((q.t -= dt) <= 0) { W.queue.splice(W.queue.indexOf(q), 1); q.run(); if (state !== 'play') return; }
  if (W.talk) { W.talk.left -= dt; you.wait = .1; if (W.talk.left <= 0) { const l = PHONE[++W.talk.i]; if (l) { W.talk.left = (snd.say(l[0], 1) || l[1].length * .07) + .5; caption(l[1], W.talk.left + .2); } else { W.talk = null; snd.click(); caption(''); save(); } } }
  body(dt); if (state !== 'play') return; story(dt); foe(dt);
}
function body(dt) {
  if (you.hidden) { you.hiddenFor += dt; you.noise = 0; you.light = 0; const t = you.hidden, [a, c] = WAY[t.turn](0, (t.turn % 2 ? t.sx : t.sz) / 2 + .03); you.x = t.x; you.z = t.z; you.peek = [t.x + a, t.z + c]; const mid = [Math.PI, Math.PI / 2, 0, -Math.PI / 2][t.turn], d = Math.atan2(Math.sin(you.yaw - mid), Math.cos(you.yaw - mid)); you.yaw = mid + clamp(d, -.75, .75); you.pitch = clamp(you.pitch, -.4, .4); you.wind = Math.min(1, you.wind + dt / 6); you.tall += (1.5 - you.tall) * Math.min(1, dt * 8); return; }
  you.peek = null; if (W.climb) { const q = W.climb; q.t += dt / .55; const k = clamp(q.t); you.x = mix(q.x0, q.x1, k * k); you.z = mix(q.z0, q.z1, k * k); you.y = mix(q.y0, q.y1, 1 - (1 - k) ** 2); if (k >= 1) W.climb = null; return; }
  let mx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + stick.x + pad.x, mz = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) + stick.y + pad.y; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } if (W.talk) mx = mz = 0;
  const go = Math.min(1, l) * (W.talk ? 0 : 1), duck = held.duck || keys.has('KeyC') || keys.has('ControlLeft'), want = (held.run || keys.has('ShiftLeft') || keys.has('ShiftRight') || pad.has('ls') || pad.lt > .4) && go > .6 && !duck, run = want && !you.puffed; if (go < .1) held.run = held.run && touch && stick.on;
  const chased = guard.fury; you.wind = clamp(you.wind + (run ? -dt / (chased ? 13 : 7) : dt / (go ? 9 : 5))); if (you.wind <= 0) you.puffed = true; if (you.wind > .28) you.puffed = false;
  const q = M.zoneAt(you.x, you.z), speed = (run ? 4.3 : duck ? 1.15 : 2.35) * (chased && !run ? 1.15 : 1) * go, s = Math.sin(you.yaw), c = Math.cos(you.yaw), dx = (mx * c + mz * s) / (go || 1) * speed * dt, dz = (-mx * s + mz * c) / (go || 1) * speed * dt, ox = you.x, oz = you.z;
  if (go) M.slide(you, dx, dz); else M.slide(you, 0, 0);
  if (go && you.ledge) { you.push = (you.push || 0) + dt; if (you.push > .22) { const [a, e] = you.ledge; const tx = you.x + a * .75, tz = you.z + e * .75; W.climb = { t: 0, x0: you.x, z0: you.z, y0: you.y, x1: tx, z1: tz, y1: M.floorAt(tx, tz) }; you.push = 0; snd.step('cloth', .8); you.noise = 5; return; } } else you.push = 0;
  const floor = M.floorAt(you.x, you.z); if (you.y > floor + .32) { you.vy -= 12 * dt; you.y = Math.max(floor, you.y + you.vy * dt); if (you.y === floor) { snd.step(floorKind(), 1.3); you.shake = .15; you.noise = 7; you.vy = 0; } } else { you.y += (floor - you.y) * Math.min(1, dt * 16); you.vy = 0; }
  const went = Math.hypot(you.x - ox, you.z - oz), pace = went / dt; you.speed = pace; you.phase += went * (run ? 1.75 : duck ? 2.6 : 2.3); if (Math.floor(you.phase / Math.PI) !== you.foot) { you.foot = Math.floor(you.phase / Math.PI); if (pace > .3) snd.step(floorKind(), run ? .75 : duck ? .08 : .3); }
  you.tall += ((duck ? .95 : 1.62) - you.tall) * Math.min(1, dt * 9); you.noise = Math.max(pace < .3 ? 0 : (run ? 15 : duck ? 1.3 : 5) * (q?.look[0] === 'ballast' ? 1.35 : 1), (you.noise || 0) - dt * 14);
  if (you.torch) { f.battery -= dt / 330; if (f.battery <= 0) { f.battery = 0; swapCell(); } }
  if ((W.lit = (W.lit || 0) - dt) <= 0) { W.lit = .2; const o = lightAt(you.x, you.y + 1.2, you.z); you.around = [0, 1, 2].map(i => o.e[i] * W.dim + o.m[i] * W.main); you.light = clamp((you.torch ? .72 : 0) + (you.around[0] + you.around[1]) * .28) * (duck ? .6 : 1); }
  // The live rails, once the current is on
  if (f.done.power && !f.done.ended && q && /Track|tunnel/.test(q.id) && you.y < -.8) { const z = you.z - (q.z0 < 10 ? 0 : 24), live = q.z0 < 10 ? .35 : 2.65; if (!(you.x > 89 && you.x < 92 && q.id === 'tunnelSE') && (Math.abs(z - 1.5) < .15 || Math.abs(z - live) < .15) && !(W.zap > 0)) { snd.zap(); W.flash = [.8, .9, 1, .9]; you.shake = 1; if (you.hurt > 0 && f.level !== 'easy') return die('rail'); you.hurt = 4; W.zap = 1.2; const to = z - 1.5 >= 0 && z < 2.2 ? .5 : -.5; M.slide(you, 0, to); say('The rails are live. Stay off them.'); } } W.zap -= dt; you.hurt -= dt;
}
const floorKind = () => ({ ballast: 'stone', step: 'metal', trainfloor: 'wood', plank: 'wood', steel: 'metal' })[M.zoneAt(you.x, you.z)?.look[0]] || 'tile';
function swapCell() { if (!has('torch')) return; if (f.cells > 0 && f.battery < .95) { f.cells--; f.battery = 1; snd.click(); say(`New battery. ${f.cells} left.`); } else if (f.battery <= 0) { if (you.torch) say('The battery is dead.'); you.torch = false; } }
function torch() { if (state !== 'play' || you.hidden) return; if (!has('torch')) return say('You have no light.'); if (!you.torch && f.battery <= 0) { swapCell(); if (f.battery <= 0) { snd.click(); return say('The battery is dead.'); } } you.torch = !you.torch; W.lit = 0; snd.click(); }

function story(dt) {
  const q = M.zoneAt(you.x, you.z); if (!q) return; if (!f.done.hall && q.id === 'hall') { f.done.hall = 1; save(); }
  if (!f.done.phone && has('torch') && (W.ring -= dt) <= 0) { W.ring = 3.1; if (['hall', 'escalator'].includes(q.id) || f.done.hall) snd.ring([94, 11.2, 7.3, M.sees(you.x, you.z, 94, 7.4)]); }
  // The first time you see him: at the foot of the escalators, green, quite still
  if (f.done.first && !f.done.loose) { W.first ||= { t: 0 }; const o = W.first; if (!o.on && q.id === 'escalator' && you.x < 77) { o.on = 1; guard.stand(60.6, 12, -Math.PI / 2); snd.bell([60, 2, 12], false); } if (o.on) { const facing = Math.sin(you.yaw) > .3; o.t += facing ? dt : 0; if (you.x - guard.x < 9.5 || o.t > 5) { f.done.loose = 1; W.black = 2.4; snd.sting(.8); snd.bell([guard.x, 2, guard.z]); later(.35, () => guard.away()); W.coming = 16; later(5, () => save()); } } else if (!o.on && o.t === 0 && q.id !== 'hall' && q.id !== 'escalator') { f.done.loose = 1; W.coming = 10; } }
  // People who are not there when you get close
  if (f.done.loose && !f.done.g1 && q.id === 'north') { f.done.g1 = 1; const e = you.x < 38 ? 1 : -1; W.ghosts.push(...[0, 1.2, 2.5].map((d, i) => ({ x: you.x + e * (17 + d), z: 4.3 + i % 2, yaw: 0, line: 1 })).filter(o => o.x > 12 && o.x < 64)); }
  if (!f.done.g2 && q.id === 'shelterS') { f.done.g2 = 1; W.ghosts.push({ x: -23, z: 17.5, yaw: Math.PI / 2 }, { x: -23.6, z: 16.9, yaw: 1.2 }); } if (!f.done.g3 && q.id === 'train') { f.done.g3 = 1; W.ghosts.push({ x: you.x < 48 ? 56 : 40, z: 25.5, yaw: you.x < 48 ? -Math.PI / 2 : Math.PI / 2 }); }
  for (const o of [...W.ghosts]) { const d = far(o.x, o.z, you.x, you.z); if (d < 7.5 && M.sees(o.x, o.z, you.x, you.z) && Math.abs(M.floorAt(o.x, o.z) - you.y) < 2) { W.ghosts.splice(W.ghosts.indexOf(o), 1); snd.whisper([o.x, you.y + 1.5, o.z]); W.black = Math.max(W.black, .5); you.shake = Math.max(you.shake, .1); } }
  // Loudspeakers
  W.sayWait -= dt; W.run = you.speed > 3.6 ? W.run + dt : Math.max(0, W.run - dt * .3); if (W.sayWait < 0 && f.done.loose && !f.done.signal && !f.done.clear) { if (W.run > 3 && q.id === 'north') call('running', 100); else if (you.torch && W.run < 1 && /shelter|south/.test(q.id) && !f.done.slept) { f.done.slept = 1; call('sleeping', 90); } else if (Math.random() < dt / 70) call(['service', 'gap', 'shelter', 'gap'][Math.floor(Math.random() * 4)], 80); }
  // The last train
  if (f.done.signal && !W.train) { W.wait = (W.wait ?? (f.done.clear ? 40 : 45)) - dt; if (W.wait < 0 || q.id === 'north' || q.id.startsWith('crossN')) { W.train = { x: -75, v: 24, open: 0, go: 'come' }; snd.rails(.3); } }
}
function foe(dt) {
  if (W.coming > 0 && (W.coming -= dt) <= 0) guard.enter(you, f.level === 'hard' ? 18 : 24);
  const news = guard.update(dt, you), at = [guard.x, guard.y + 1.2, guard.z], clear = guard.here && M.sees(guard.x, guard.z, you.x, you.z), d = guard.here ? Math.hypot(guard.x - you.x, guard.z - you.z, (guard.y - you.y)) : 99;
  for (const n of news) { if (n === 'hunt') { if (!guard.fury || !W.whistled) { snd.whistle(at); snd.sting(clear ? 1 : .5); W.whistled = guard.fury; } } if (n === 'heard') snd.bell(at, !clear); if (n === 'door') snd.door(at); if (n === 'calm') snd.bell(at, true); if (n === 'caught' || n === 'dragged') return die(n); }
  if (guard.speed > .2) { W.stride = (W.stride || 0) + guard.speed * dt; if (W.stride > (guard.state === 'hunt' ? 1.35 : .95)) { W.stride = 0; snd.boot(at, !clear, guard.state === 'hunt'); if (d < 5) you.shake = Math.max(you.shake, .06); } }
  const path = guard.map?.[M.cellOf(guard.x, guard.z)] ?? 99, close = guard.here && guard.state !== 'stand' ? clamp(1 - Math.min(path, d * 1.6) / 22) : 0, red = guard.state === 'hunt'; W.near = close; W.fear += ((red ? .75 + close * .25 : guard.lamp === 'amber' && guard.here ? .25 + close * .3 : close * .3) - W.fear) * Math.min(1, dt * (red ? 3 : .7)); W.tear = red && clear ? clamp(1 - d / 11) * .5 : 0;
  W.beat -= dt; if (W.fear > .3 && W.beat <= 0) { W.beat = mix(1.1, .48, W.fear); snd.heart(W.fear * .7); pad.rumble(W.fear * .35, 0, 60); } if ((you.puffed || you.hidden && W.fear > .2) && (W.puff = (W.puff || 0) - dt) <= 0) { W.puff = you.hidden ? 2.4 : 1.35; snd.breath(you.hidden ? .05 : .13); }
}
function die(how) {
  if (state !== 'play') return; state = 'dead'; f.deaths++; W.dead = { t: 0, how }; you.hidden = null; $('#hud').hidden = true; $('#touch').hidden = true; caption(''); snd.hush(); if (how !== 'rail') { snd.caught(); pad.rumble(1, 1, 900); }
}
function dying(dt) {
  const o = W.dead, was = o.t; o.t += dt; if (o.how === 'rail') { W.fade = clamp(1 - o.t); } else { you.shake = .8; W.fade = o.t < 1.25 ? 1 : 0; W.flash = [.8, .05, .02, o.t > 1 ? 1 : (Math.floor(o.t * 14) % 3 === 0 ? .25 : 0)]; W.tear = 1.4; }
  if (was < 2.6 && o.t >= 2.6) { unlock(); W.flash = [0, 0, 0, 0]; snd.rails(0); if (o.how !== 'rail') { snd.say('shelter'); } const again = () => { const d = f.deaths; if (store.save) { load(); f.deaths = store.save.deaths = d; keep(); } else start(f.level); }; dying.again = again; show(`<h2>${o.how === 'rail' ? 'The rails are live' : 'You are back in the shelter'}</h2><p>${o.how === 'rail' ? 'Once the current is on, walk beside the rails, not on them.' : o.how === 'dragged' ? 'He watched you climb in. Get out of his sight before you hide.' : f.done.signal ? 'Keep moving. Stairs, platform, train.' : ['Nobody goes up until the All Clear.', 'He cannot see far in the dark. Your torch changes that.', 'Crouch when his lamp is green and he will walk straight past.', 'Running can be heard two rooms away.'][f.deaths % 4]}</p>${b('again', 'Try again')}${b('home', 'Main menu')}`, 'mid black', { again, home }); }
}
// ---------- the end
function board_() { state = 'end'; f.done.ended = 1; const kind = f.done.clear ? 'clear' : 'shift'; W.end = { t: 0, kind, said: 0 }; if (!store.ends.includes(kind)) store.ends.push(kind); delete store.save; keep(); $('#hud').hidden = true; $('#touch').hidden = true; caption(''); snd.chime([you.x, 1.5, 2]); snd.hush(); guard.fury = false; }
function ending(dt) {
  const o = W.end, was = o.t; o.t += dt; const text = ENDINGS[o.kind].text.split('\n\n');
  if (o.t < 5.5) { you.z += (1.6 - you.z) * dt * 2; you.y += (0 - you.y) * dt * 4; const k = Math.PI; you.yaw += Math.atan2(Math.sin(k - you.yaw), Math.cos(k - you.yaw)) * dt * 2; you.pitch *= 1 - dt * 2; if (o.kind === 'shift' && !o.stood) { o.stood = 1; guard.stand(you.x + .6, 6.1, 0); guard.colour = 'red'; } if (W.train) W.train.open = clamp(W.train.open - (o.t > 1.8 ? dt * 1.4 : 0)); W.fade = clamp(5.5 - o.t); snd.mood(o.kind === 'shift' ? .35 : 0, 0, 0, 1); return; }
  if (was < 5.5) { guard.away(); you.x = 45.2; you.z = 26.2; you.y = 0; you.yaw = .12; you.pitch = 0; you.tall = 1.2; W.crowd = []; W.pell = null; W.train = null; snd.rails(.5); if (o.kind === 'clear') snd.play(true); } W.fade = clamp((o.t - 5.5) / 2); if (Math.floor(o.t / 1.3) !== Math.floor(was / 1.3)) snd.clack([45, 0, 25], .35); you.shake = .035;
  const n = Math.floor((o.t - 7) / 6); if (n !== o.said && n >= 0 && n < text.length && o.t > 7) { o.said = n; caption(text[n], 5.6); } if (o.said === 0 && o.t > 7 && !o.one) { o.one = 1; caption(text[0], 5.6); }
  const over = 8 + text.length * 6; if (was < over && o.t >= over) { unlock(); const m = Math.floor(f.played / 60); show(`<h2>${ENDINGS[o.kind].name}</h2><p>${m} minutes, ${f.deaths} ${f.deaths === 1 ? 'time' : 'times'} caught, ${pages()} of 7 pages.${o.kind === 'shift' ? '\n\nThere is another way out of Marrow Lane. He wrote it down.' : '\n\nThank you for telling him.'}</p>${b('home', 'Main menu')}`, 'mid', { home: () => { snd.rails(0); home(); } }); }
}

// ---------- things that move by themselves, menu or not
function alive(dt) {
  time += dt; if (W.cap > 0 && (W.cap -= dt) <= 0) $('#caption').textContent = '';
  for (const o of M.doors) o.open += clamp(o.want - o.open, -dt * 1.7, dt * 1.7);
  const F = gfx.flick, h = n => { const v = Math.sin(n * 127.1) * 43758.5; return v - Math.floor(v); }, slow = Math.floor(time * 11); W.black = Math.max(0, W.black - dt); const cut = W.black > 0 ? (W.black > .3 ? 0 : h(slow) > .5 ? .5 : 0) : 1;
  F[0] = 1; F[1] = h(slow) > .82 || Math.sin(time * .7) > .93 ? .15 : 1; F[2] = Math.sin(time * 2.1) > -.2 ? 1 : .25; F[3] = h(slow + 40) > .3 ? 1 : .05; F[4] = h(slow + 90) > .93 ? .2 : .85 + Math.sin(time * 9) * .1; for (let i = 0; i < 8; i++) F[i] = (F[i] ?? 1) * cut;
  if (W.near > .55 && guard.here) for (let i = 0; i < 8; i++) F[i] *= h(slow + i * 7) > .35 ? 1 : .35; if (W.rise !== undefined) { W.rise += dt; W.main = W.rise < 2.2 ? (h(slow) > .55 ? .8 : .05) : 1; if (W.rise > 2.2) W.rise = undefined; }
  if (state === 'play' && f.done.signal && !f.done.clear) { W.main = h(Math.floor(time * 6)) > .45 ? .5 : .12; }
  you.shake = Math.max(0, you.shake - dt * 1.2); if (W.flash[3] > 0 && state !== 'dead') W.flash[3] = Math.max(0, W.flash[3] - dt * 2.4);
  const t = W.train; if (t) {
    if (t.go === 'come') { const left = 14 - t.x; t.v = clamp(Math.sqrt(Math.max(0, 2 * 4.6 * left)), .12, 24); if (!t.brake && left < 42) { t.brake = 1; snd.squeal([38, 1, 1.5]); } if (left < .06) { t.v = 0; t.go = 'here'; snd.rails(.05); snd.chime([you.x, 1.5, 2]); board('boardHere'); } else snd.rails(clamp(t.v / 22)); } else if (t.go === 'here') t.open = clamp(t.open + dt * .8); else snd.rails(clamp(t.v / 16) * clamp(1.4 - Math.abs(t.x + 20 - you.x) / 90));
    const px = t.x; t.x += t.v * dt; if (Math.floor(px / 7) !== Math.floor(t.x / 7) && t.v > 1) snd.clack([clamp(you.x, t.x, t.x + 42), 0, 1.5], .5 * clamp(t.v / 10)); if (t.go === 'leave' && t.x > 88) { W.train = null; snd.rails(0); } if (t.v > 4) you.shake = Math.max(you.shake, .05 * clamp(1 - Math.abs(t.x + 21 - you.x) / 40)); }
  for (const r of W.rats) { r.t -= dt; const scared = state === 'play' && far(r.x, r.z, you.x, you.z) < 4; if (scared) { r.run = 1.4; r.d = r.x > you.x ? 1 : -1; } if (r.t < 0) { r.t = rand(1, 5); r.run = Math.random() < .6 ? rand(.3, 1) : 0; if (Math.abs(r.x - r.home) > 9) r.d = r.x > r.home ? -1 : 1; else if (Math.random() < .3) r.d *= -1; } if (r.run > 0) { r.run -= dt; const nx = r.x + r.d * dt * (scared ? 4 : 2.2), z = M.zoneAt(nx + r.d * .4, r.z); if (z && !z.wall && Math.abs(z.floor(nx, r.z) - M.floorAt(r.x, r.z)) < .3) r.x = nx; else r.d *= -1; } }
  if ((W.drip -= dt) <= 0) { W.drip = rand(1.2, 6); snd.drip([you.x + rand(-14, 14), you.y + 1, you.z + rand(-12, 12)]); if (state === 'play' && Math.random() < .07) snd.creak([you.x + rand(-20, 20), you.y + 3, you.z + rand(-20, 20)]); if (state === 'play' && f.done.loose && Math.random() < .03) snd.bang([you.x + rand(-18, 18), you.y + 1, you.z + rand(-18, 18)]); }
}

// ---------- drawing
const cam = { eye: [0, 0, 0], yaw: 0, pitch: 0, roll: 0, fov: 1.2 }, NONE = [0, 0, 0], LAMP = { green: [.12, .62, .22], amber: [1.05, .62, .1], red: [1.7, .16, .06], out: [0, 0, 0] };
const glowAt = (x, y, z, more = 0) => { const o = lightAt(x, y, z), k = gfx.flick[o.f]; return [0, 1, 2].map(i => (o.e[i] * W.dim + o.m[i] * W.main) * 1.1 * k + .035 + more); };
function drawMan(x, y, z, yaw, lamp, o = {}) {
  const pt = Math.floor((o.t ?? time) * 14) / 14, w = o.phase ?? 0, go = clamp(o.speed ?? 0), hunt = lamp === 'red' ? 1 : 0, m = models.man, L = glowAt(x, y + 1.4, z), roof = (M.zoneAt(x, z)?.ceil(x, z) ?? 9) - y, k = .97, bow = clamp((2.62 * k - roof + .1) * 1.6, 0, .9) + hunt * .12, base = chain(move(x, y, z), turnY(yaw), size(k)), s = Math.sin(w), c = Math.cos(w), D = (part, ...at) => gfx.draw(m[part], chain(base, ...at), L), dip = Math.abs(c) * .05 * go;
  const hip = 1.28 - dip; for (const [q, sd] of [[s, -1], [-s, 1]]) { const a = q * .55 * go, kn = -Math.max(0, -q * .9 + .15) * go; D('leg', move(sd * .12, hip, 0), turnX(a)); D('shin', move(sd * .12, hip, 0), turnX(a), move(0, -.62, 0), turnX(kn)); }
  D('coat', move(0, hip + .04, 0), turnX(-.04 - s * .05 * go), turnZ(s * .04 * go)); const chest = [move(0, hip + .02, 0), turnX(-bow * .75), turnZ(Math.sin(pt * 1.1) * .02)]; D('chest', ...chest);
  for (const [q, sd] of [[-s, -1], [s, 1]]) { const up = hunt ? 1.15 + Math.sin(pt * 7 + sd) * .12 : q * .4 * go + .06, el = hunt ? .5 : .16 + Math.max(0, q) * .3 * go; const sh = [...chest, move(sd * .34, .58, 0), turnZ(sd * (hunt ? -.07 : .07)), turnX(up)]; D('arm', ...sh); D('fore', ...sh, move(0, -.6, 0), turnX(el)); }
  const tilt = o.tilt ?? Math.sin(pt * .7) * .06 + (h2(Math.floor(pt * 3)) > .94 ? .3 : 0), head = [...chest, move(0, .84, -.03), turnX(bow * .75 - .06), turnZ(tilt), turnY(o.turn ?? Math.sin(pt * .5) * .25 * (1 - hunt))]; D('head', ...head); gfx.draw(m[lamp], chain(base, ...head), [1, 1, 1]);
}
const h2 = n => { const v = Math.sin(n * 91.3) * 43758.5; return v - Math.floor(v); };
function draw() {
  const g = gfx; g.fit([240, 360, 540][S.sharp]); let lampAt = [0, -99, 0], lamp = NONE, torchOn = you.torch && state !== 'end' && (state !== 'dead'), face, torchCol = NONE; const bobK = S.bob ? 1 : 0, sp = clamp((you.speed || 0) / 4);
  if (state === 'menu' || state === 'boot') { // The platform behind the menu, and somebody at the end of it
    const t = time % 34; Object.assign(cam, { eye: [58.2, 1.5 + Math.sin(time * .3) * .03, 5.7], yaw: Math.PI / 2 + .1 + Math.sin(time * .17) * .05, pitch: .04, roll: 0, fov: 1.05 }); you.x = 58; you.z = 5.7; you.y = 0; W.menuMan = t > 9 && t < 17 ? [46.5, 4.6, 'green'] : t > 19 && t < 25 ? [50.5, 4.5, 'amber'] : t > 26.4 && t < 28 ? [55.3, 4.8, 'red'] : null; if ([9, 17, 19, 25, 26.4, 28].some(k => t > k - .25 && t < k)) W.black = .12;
    if (W.menuMan) { lampAt = [W.menuMan[0], 2.3, W.menuMan[1]]; lamp = LAMP[W.menuMan[2]]; }
  } else {
    const at = you.peek || [you.x, you.z], sh = you.shake * .05; Object.assign(cam, { eye: [at[0] + (Math.random() - .5) * sh, you.y + you.tall + (Math.sin(you.phase * 2) * .028 * sp * 1.6 + Math.sin(time * 1.4) * .006) * bobK + (Math.random() - .5) * sh, at[1] + (Math.random() - .5) * sh], yaw: you.yaw + Math.sin(you.phase) * .006 * sp * bobK, pitch: you.pitch, roll: Math.sin(you.phase) * .008 * sp * bobK, fov: 1.2 + (you.speed > 3.6 ? .06 : 0) });
    if (guard.here) { lampAt = [guard.x - Math.sin(guard.yaw) * .4, guard.y + 2.2, guard.z - Math.cos(guard.yaw) * .4]; const k = M.sees(guard.x, guard.z, at[0], at[1]) ? 1 : .3; lamp = LAMP[guard.lamp].map(v => v * k * (.85 + Math.sin(time * 13) * .08)); }
  }
  if (state === 'dead' && W.dead.how !== 'rail') { const d = 1.02, back = [Math.sin(guard.yaw), Math.cos(guard.yaw)]; cam.eye = [guard.x - back[0] * d + rand(-.03, .03), guard.y + 2.02 + rand(-.03, .03), guard.z - back[1] * d + rand(-.03, .03)]; if (!M.zoneAt(cam.eye[0], cam.eye[2])) { cam.eye[0] = you.x; cam.eye[2] = you.z; } cam.yaw = Math.atan2(cam.eye[0] - guard.x, cam.eye[2] - guard.z); cam.pitch = .2; cam.fov = 1.25 - W.dead.t * .25; lampAt = [guard.x - back[0] * .9, guard.y + 2.1, guard.z - back[1] * .9]; lamp = [2.4, .3, .1]; }
  if (state === 'end' && W.end.t > 5.5) { const p = (time * 1.6) % 1; lampAt = [mix(58, 32, p), 1.7, 24.6]; lamp = W.end.kind === 'clear' ? [1.2, .85, .5] : [.8, .85, .7]; if (W.end.kind === 'clear') lampAt = [45, 1.6, 24.4]; }
  const cp = Math.cos(cam.pitch - .02), sway = Math.sin(you.phase) * .02 * sp; face = [-Math.sin(cam.yaw + sway) * cp, Math.sin(cam.pitch - .02), -Math.cos(cam.yaw + sway) * cp]; if (torchOn) { const low = f.battery < .12 ? (h2(Math.floor(time * 12)) > .3 ? .7 : .25) : 1, scare = W.near > .4 && h2(Math.floor(time * 15)) > 1 - W.near * .4 ? .3 : 1, k = 1.35 * low * scare; torchCol = [1.0 * k, .93 * k, .74 * k]; }
  const dawn = state === 'end' && W.end.t > 5.5 && W.end.kind === 'clear' ? clamp((W.end.t - 18) / 8) : 0, base = state === 'end' && W.end.t > 5.5 ? [.2 + dawn * .5, .2 + dawn * .34, .17 + dawn * .2] : [.05 + W.main * .05, .058 + W.main * .05, .06 + W.main * .045], fog = dawn ? [.5 * dawn, .36 * dawn, .24 * dawn] : [.008, .012, .012];
  g.begin(cam, { main: W.main, dim: (state === 'menu' ? 3 : 1.25) * (state === 'end' && W.end.t > 5.5 ? .8 : 1), torch: torchCol, face, cone: .8, lampAt, lamp, fog, thick: .052 - W.main * .012, base }); g.blocks(blocks);
  for (const o of M.doors) { const y = M.floorAt(o.x + (o.d === 'h' ? .5 : .1), o.z + (o.d === 'h' ? .1 : .5)), [mx, mz] = M.doorMiddle(o); if (far(mx, mz, cam.eye[0], cam.eye[2]) > 40) continue; const al = o.d === 'h', m = models.doors[o.id], a = o.open * 1.75, L = glowAt(mx + (al ? 0 : (cam.eye[0] > o.x ? .4 : -.4)), y + 1.2, mz + (al ? (cam.eye[2] > o.z ? .4 : -.4) : 0)), spin = al ? 0 : -Math.PI / 2; gfx.draw(m, chain(move(o.x, y, o.z), turnY(spin), turnY(a)), L); if (o.len > 1) gfx.draw(m, chain(move(al ? o.x + o.len : o.x, y, al ? o.z : o.z + o.len), turnY(spin + Math.PI), turnY(-a)), L); }
  const pulse = .1 + .12 * Math.max(0, Math.sin(time * 3)); for (const i of M.items) { if (has(i.id) || far(i.x, i.z, cam.eye[0], cam.eye[2]) > 18) continue; gfx.draw(models.goods[i.kind], chain(move(i.x, i.y, i.z), turnY(i.x * 3)), glowAt(i.x, i.y + .2, i.z, pulse)); }
  for (const r of W.rats) if (far(r.x, r.z, cam.eye[0], cam.eye[2]) < 20) gfx.draw(models.rat, chain(move(r.x, M.floorAt(r.x, r.z) + (r.run > 0 ? Math.abs(Math.sin(time * 26)) * .03 : 0), r.z), turnY(r.d > 0 ? -Math.PI / 2 : Math.PI / 2)), glowAt(r.x, M.floorAt(r.x, r.z) + .3, r.z));
  for (const o of W.ghosts) gfx.draw(models.person, chain(move(o.x, M.floorAt(o.x, o.z), o.z), turnY(o.yaw + Math.sin(time * .6 + o.x) * .03)), glowAt(o.x, M.floorAt(o.x, o.z) + 1.3, o.z)); for (const o of W.crowd) gfx.draw(models.people[o.i % 3], chain(move(o.x, M.floorAt(o.x, o.z), o.z), turnY(o.yaw)), glowAt(o.x, 1.3, o.z));
  if (W.pell) drawMan(W.pell.x, 0, W.pell.z, W.pell.yaw, 'out', { tilt: 0, turn: 0 });
  if (guard.here) { W.gait = (W.gait || 0) + (guard.speed || 0) * W.dt * (guard.state === 'hunt' ? 2.3 : 3.1); const dead = state === 'dead'; drawMan(guard.x, guard.y, guard.z, dead ? Math.atan2(-(cam.eye[0] - guard.x), -(cam.eye[2] - guard.z)) : guard.yaw, dead ? 'red' : guard.lamp, { phase: Math.floor(W.gait * 5) / 5, speed: guard.speed ? .4 + guard.speed / 4 : 0, ...(dead ? { tilt: Math.sin(time * 40) * .12, turn: 0 } : guard.state === 'stand' ? { turn: 0 } : {}) }); } if (W.menuMan && (state === 'menu' || state === 'boot')) drawMan(W.menuMan[0], 0, W.menuMan[1], -Math.PI / 2, W.menuMan[2], { turn: 0 });
  const t = W.train; if (t) { const L = [.2 + W.main * .3, .19 + W.main * .3, .18 + W.main * .28]; for (let i = 0; i < 3; i++) { const x = t.x + i * 14; if (x < -30 || x > 100) continue; gfx.draw(models.car, move(x, 0, 1.5), L); for (const d of DOORS) for (const s of [-1, 1]) gfx.draw(models.slab, move(x + d + s * (.375 + t.open * .7), 0, 1.5 + 1.33 - (t.open > .02 ? .05 : 0)), L); } gfx.draw(models.nose, move(t.x, 0, 1.5), L); const end = chain(move(t.x + 42, 0, 1.5), turnY(Math.PI)); gfx.draw(models.nose, end, L); if (t.go !== 'leave') gfx.draw(models.beams, move(t.x + 42, 0, 1.5), L); }
  if (torchOn && !you.hidden && state === 'play') { gfx.clearDepth(); const L = glowAt(you.x, you.y + 1.2, you.z, .1), y = Math.sin(you.phase * 2) * .008 * sp; gfx.draw(models.hand, chain(move(.25 + Math.sin(you.phase) * .008 * sp, -.27 + y, -.5), turnY(.12), turnX(.1)), L.map(v => v + .22), g.lens); }
  $('#slits').hidden = !(you.hidden && state !== 'dead'); g.end({ time, fade: W.fade, tear: state === 'play' || state === 'dead' ? W.tear : 0, lids: W.lid, flash: W.flash });
}
function hud() {
  if (state !== 'play') return; const c = $('#cell'); c.style.visibility = has('torch') ? 'visible' : 'hidden'; c.style.setProperty('--v', f.battery.toFixed(2)); c.classList.toggle('low', f.battery < .15); const n = f.cells ? `x${f.cells}` : ''; if (c.lastElementChild.textContent !== n) c.lastElementChild.textContent = n;
  const t = you.hidden ? { text: 'Climb out' } : W.talk || W.climb ? null : reachable(), k = t ? `${touch ? '' : pad.on ? key('a') + ' ' : '[E] '}${t.text}` : ''; if (hud.was !== k) { hud.was = k; $('#prompt').innerHTML = k; $('#dot').classList.toggle('on', !!t); }
}
function turnLook(dx, dy) { if (state !== 'play' && state !== 'intro') return; if (state === 'intro') return; you.yaw -= dx; you.pitch = clamp(you.pitch - dy * (S.invert ? -1 : 1), -1.35, 1.35); }
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (now - prev) / 1000 || 0); prev = now; W.dt = dt; step(dt); draw(); hud();
}
function step(dt) {
  if (state === 'pause' || state === 'read') { return; } if (pad.on && state === 'play') turnLook(pad.rx * Math.abs(pad.rx) ** .4 * dt * (1.2 + S.look / 28), pad.ry * Math.abs(pad.ry) ** .4 * dt * (.8 + S.look / 45));
  alive(dt); if (state === 'intro') intro(dt); else if (state === 'play') play(dt); else if (state === 'dead') dying(dt); else if (state === 'end') ending(dt);
  snd.ear(you.x, you.y + you.tall, you.z, you.yaw); if (state !== 'end') snd.mood(state === 'play' ? W.fear : 0, state === 'play' ? W.near || 0 : 0, W.main, state !== 'menu');
}

// ---------- keys, mouse, fingers, controller
function lock() { if (touch || pad.on || noLock) return; try { const p = view.requestPointerLock?.(); p?.catch?.(() => {}); } catch {} }
function unlock() { if (document.pointerLockElement) { unlock.mine = true; document.exitPointerLock(); } }
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === view; if (!locked && !unlock.mine && (state === 'play' || state === 'intro')) pause(); unlock.mine = false; });
let drag = null; view.addEventListener('mousedown', e => { if (touch) return; if (state === 'intro') return skipIntro(); if (state !== 'play') return; if (!locked && !drag) { lock(); drag = 1; return; } if (e.button === 0) use(); if (e.button === 2) torch(); }); addEventListener('mouseup', () => { drag = null; });
addEventListener('mousemove', e => { if (touch || !(locked || drag)) return; const k = .0006 + S.look / 100 * .0034; turnLook(clamp(e.movementX, -200, 200) * k, clamp(e.movementY, -200, 200) * k); }); addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => {
  if (e.metaKey || e.altKey) return; if (touch) { touch = false; root.classList.remove('touch'); $('#touch').hidden = true; } const c = e.code; if (state === 'play' && /^(Arrow|Space|Tab|Control)/.test(c) || e.ctrlKey && state === 'play' && /^Key[WSDAF]$/.test(c)) e.preventDefault();
  if (state === 'read' && keypad.press && $('.shown') && /^(Digit|Numpad)\d$/.test(c)) return keypad.press(c.at(-1)); if (e.repeat) return;
  if (sheet.innerHTML && ['ArrowDown', 'ArrowUp', 'KeyS', 'KeyW'].includes(c)) { const all = [...sheet.querySelectorAll('button:not(:disabled),a.go,input')], i = all.indexOf(document.activeElement); all[(i + (/Down|S$/.test(c) ? 1 : all.length - 1)) % all.length]?.focus(); if (!/range/.test(document.activeElement.type)) e.preventDefault(); return; }
  if (c === 'Escape' || c === 'KeyP') { if (state === 'pause') { if (sheet.querySelector('[data-do=home]')) return pause.back(); return sheet.querySelector('[data-do=back],[data-do=b],[data-do=ok]')?.click(); } if (state === 'read') return read.back?.(); if (state === 'menu') return sheet.querySelector('[data-do=back]')?.click(); return pause(); }
  if (state === 'read' && c === 'KeyE') return read.back?.(); if (state === 'intro' && ['Space', 'Enter', 'KeyE'].includes(c)) return skipIntro(); if (state !== 'play') return; keys.add(c);
  if (c === 'KeyE') use(); if (c === 'KeyF') torch(); if (c === 'KeyR') swapCell(); if (c === 'KeyN' || c === 'Tab') { pause(); found(() => pause.back()); } if (c === 'KeyG') W.goalFor = 5;
}); addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); if (state === 'play') pause(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) { if (state === 'play') pause(); else snd.c?.suspend?.(); } else if (state !== 'pause') snd.c?.resume?.(); });
const fingers = new Map();
view.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; e.preventDefault(); useTouch(); if (state === 'intro') return skipIntro(); if (state !== 'play') return; view.setPointerCapture?.(e.pointerId); const left = e.clientX < innerWidth * .42 && ![...fingers.values()].some(q => q.left); fingers.set(e.pointerId, { left, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now() }); if (left) { stick.on = true; const s = $('#stick'); s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; s.classList.add('on'); s.firstElementChild.style.transform = ''; } });
view.addEventListener('pointermove', e => { const q = fingers.get(e.pointerId); if (!q) return; if (q.left) { let x = (e.clientX - q.x0) / 52, y = (e.clientY - q.y0) / 52; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = l < .15 ? 0 : x; stick.y = l < .15 ? 0 : y; $('#stick').firstElementChild.style.transform = `translate(${x * 44}px,${y * 44}px)`; } else { const k = .0022 + S.look / 100 * .007; turnLook((e.clientX - q.x) * k, (e.clientY - q.y) * k); } q.x = e.clientX; q.y = e.clientY; });
const lift = e => { const q = fingers.get(e.pointerId); if (!q) return; fingers.delete(e.pointerId); if (q.left) { stick.x = stick.y = 0; stick.on = false; held.run = false; $('#tRun').setAttribute('aria-pressed', false); $('#stick').classList.remove('on'); } }; view.addEventListener('pointerup', lift); view.addEventListener('pointercancel', lift);
function useTouch() { if (!touch) { touch = true; root.classList.add('touch'); } $('#touch').hidden = state !== 'play'; } addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') useTouch(); snd.start(); if (state === 'menu' && snd.c && !snd.beat) snd.play(true); }, true); addEventListener('keydown', () => { if (state === 'menu' && !snd.c) { snd.start(); snd.play(true); } });
const tap = (id, run) => $(id).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); useTouch(); run(e.currentTarget); }); tap('#tUse', use); tap('#tTorch', torch); tap('#tPause', pause); tap('#tRun', el => { held.run = !held.run; held.duck = false; $('#tDuck').setAttribute('aria-pressed', false); el.setAttribute('aria-pressed', held.run); }); tap('#tDuck', el => { held.duck = !held.duck; held.run = false; $('#tRun').setAttribute('aria-pressed', false); el.setAttribute('aria-pressed', held.duck); });
for (const n of ['touchstart', 'gesturestart', 'dblclick']) view.addEventListener(n, e => e.preventDefault(), { passive: false });
const CONTROLS = () => [['stick', 'Walk'], ['look', 'Look around'], ['a', 'Use, pick up, hide'], ['x', 'Torch'], ['y', 'Change the battery'], ['ls', 'Run (hold), or'], ['lt', 'Run'], ['b', 'Crouch'], ['up', 'What you have found'], ['menu', 'Pause']];
padScene({ root: () => sheet.innerHTML ? sheet : null, back: () => state === 'pause' && sheet.querySelector('[data-do=home]') ? pause.back() : state === 'read' ? read.back?.() : sheet.querySelector('[data-do=back],[data-do=b],[data-do=ok]')?.click(), menu: () => state === 'pause' && pause.back(), pause, controls: CONTROLS, use() { snd.start(); },
  play(n) { if (state === 'intro') return skipIntro(); if (n === 'a') use(); if (n === 'x') torch(); if (n === 'y') swapCell(); if (n === 'b') held.duck = !held.duck; if (n === 'menu') pause(); if (n === 'up' && state === 'play') { pause(); found(() => pause.back()); } } });

// ---------- starting up
async function boot() {
  const bar = v => sheet.querySelector('.bar i')?.style.setProperty('--v', v); try { gfx = new Screen(view); } catch { return show('<h2>This device can\'t draw it</h2><p>The game needs WebGL 2, which this browser does not have.</p><a class="go away" href="/tools">Back to All Apps</a>', 'boot'); }
  view.addEventListener('webglcontextlost', e => { e.preventDefault(); state = 'lost'; unlock(); show(`<h2>The picture stopped</h2><p>The device stopped the 3D view. Your game is saved.</p>${b('go', 'Load it again')}`, 'mid black', { go: () => location.reload() }); });
  await Promise.all(['16px "NEO Pixel 8"', '20px "VT323"'].map(q => document.fonts.load(q).catch(() => {}))); gfx.pictures(paint()); bar(.1); const made = await build(v => bar(.1 + v * .88)); blocks = made.map(q => ({ m: gfx.upload(q.mesh), x: q.x, z: q.z }));
  const shape = (make, ...a) => { const o = new Shape(); make(o, ...a); return gfx.upload(o); }, all = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, shape(v)]));
  models = { goods: all(goods), man: all(man), hand: shape(hand), person: shape(person, [.5, .5, .55]), people: [[1.1, .9, .7], [.7, .8, 1.1], [1, 1, .9]].map(c => shape(person, c)), rat: shape(rat), car: shape(carriage), slab: shape(slab), nose: shape(nose), beams: shape(beams), doors: Object.fromEntries(M.doors.map(o => [o.id, shape(leaf, o.len > 1 ? o.len / 2 : 1, o.high, o.look)])) };
  apply(); setup(); W.fade = 1; bar(1); home(); requestAnimationFrame(frame);
}
window.marrow = { begin, M, W, S, store, get you() { return you; }, get f() { return f; }, get guard() { return guard; }, get state() { return state; }, get gfx() { return gfx; }, get blocks() { return blocks; }, keys, step, use, torch, start, load, home, skipIntro, reachable, goalNow, keypad, take, draw, held, stick, die, save, lock: v => { noLock = v; } };
boot();
