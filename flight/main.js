// The flight simulator: the loop, the cameras, the controls and the menus. How the pieces fit: README, "Flight Simulator".
import { Gfx, LEVELS, ORDER, lightAt, clamp, mix, unit, cross, rad } from '/flight/gfx.js?v=20261229020150';
import { Quality } from '/flight/quality.js?v=20261229020150';
import { Actors } from '/flight/actors.js?v=20261229020150';
import { islands } from '/flight/islands.js?v=20261229020150';
import { london } from '/flight/london.js?v=20261229020150';
import { PLANES, plane, fly, fail, autopilot, whole, angles, rotate, turned, judge, KNOT, FOOT } from '/flight/physics.js?v=20261229020150';
import { COURSES, LANDINGS, approach, through } from '/flight/missions.js?v=20261229020150';
import { WEATHER, storms, inStorm, lift, windAt, dull, thermal, CELL } from '/flight/weather.js?v=20261229020150';
import { CABINS } from '/flight/cockpit.js?v=20261229020150';
import { Hud } from '/flight/hud.js?v=20261229020150';
import { Sound } from '/flight/sound.js?v=20261229020150';
import { BOARDS, shown, better } from '/games/rules.js?v=20261229020150';

const $ = id => document.getElementById(id), KEY = 'neo-flight', read = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } };
const S = { place: 'islands', mode: 'free', plane: 'sparrow', from: 'neo', hour: 10.5, live: false, weather: 'fair', fps: 0, count: false, easy: true, care: true, surprise: false, lists: true, flip: false, volume: .7, view: 'chase', map: true, best: {}, found: {}, ...read(KEY) };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const touch = matchMedia('(any-pointer: coarse)').matches, coarseKeys = !matchMedia('(any-pointer: fine)').matches;
let gfx, quality, actors, scene, hud, a = null, state = 'load', job = null, time = 0, shake = 0, lastTouch = null, airborne = 0, smoking = false, bigMap = false, pullUp = false, watching = null, toastTimer;
const scenes = {}, sound = new Sound(), cam = { p: [0, 50, 0], dir: [0, 0, -1], up: [0, 1, 0], right: [1, 0, 0], ahead: [0, 0, -1], fov: 1 }, look = { lever: null, yaw: 0, pitch: 0, held: null, at: 0, x: 0, y: 0 };
const keys = new Set(), stick = [0, 0], drag = { stick: null, power: null }; let braking = false;
sound.volume = S.volume; if (!WEATHER[S.weather]) S.weather = 'fair';

// ---------------------------------------------------------------- small helpers
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function toast(text, secs = 3) { const t = $('toast'); t.textContent = text; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, secs * 1000); }
async function api(data, query = '') { let r; try { r = await fetch('/api/games' + query, data && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }); } catch { throw Error('Can’t reach the leaderboard. Check your internet.'); } const out = await r.json().catch(() => ({})); if (!r.ok) throw Error(out.error || 'The leaderboard isn’t working right now.'); return out; }
const hourNow = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
const clock = h => `${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}`;

// ---------------------------------------------------------------- places
async function visit(name) {
  if (scenes[name]) { scene = scenes[name]; } else {
    sheet(`<h2>${name === 'london' ? 'Building East London' : 'Raising the islands'}</h2><p class="dim">${name === 'london' ? 'This is a 13 MB download the first time.' : 'This takes a few seconds.'}</p><div class="bar"><i></i></div>`, 'mid');
    const bar = $('sheet').querySelector('.bar i'); const made = await (name === 'london' ? london : islands)(gfx, k => { bar.style.width = k * 100 + '%'; }); scene = scenes[name] = made; made.actors = k => actors.draw(k); made.actorsOver = () => actors.over();
  }
  S.place = name; $('credit').hidden = !scene.credit; scene.hillKey = ''; scene.gathered = ''; scene.fresh = true; hud.sheetOf = null;
}
const world = {
  height: (x, z) => scene.height(x, z), water: (x, z) => scene.water(x, z), rough: (x, z) => scene.rough(x, z), hit: p => scene.hit(p),
  wind(p) {
    const agl = p[1] - scene.height(p[0], p[2]); if (job && job.side !== undefined) { const q = .75 + .25 * Math.sin(time * .7 + p[0] * .004) + .15 * Math.sin(time * 1.9 + p[2] * .01), low = clamp(agl / 30, .35, 1), h = job.strip.heading; return [Math.cos(h) * job.side * q * low, 0, Math.sin(h) * job.side * q * low]; }
    const w = sky(); if (S.mode !== 'free') return [0, 0, 0]; const v = windAt(w, p, time, agl); if (time !== liftAt) { liftAt = time; lifted = lift(p, { height: world.height, water: world.water, wind: [w.wind * .8, w.wind * .6], day: gfx.light.el > 5 && w.dull < .4 ? clamp(gfx.light.el / 25) : 0, top: gfx.base }); } v[1] = lifted; return v;
  },
  shake(p) { if (S.mode !== 'free') return 0; const s = shook, agl = p[1] - scene.height(p[0], p[2]); return sky().bump * clamp(1.25 - agl / 2500, .35, 1) * (.6 + .4 * Math.sin(time * .31) * Math.sin(time * .17 + 2)) + s * 1.7; },
};

const sky = () => WEATHER[S.mode === 'free' ? S.weather : 'fair'] || WEATHER.fair; let liftAt = -1, lifted = 0, shook = 0, cells = [], bolt = 6;
/** Storms, lightning and ice, once a frame. */
function weather(dt) {
  const w = sky(); cells = storms(w, time); shook = inStorm(cells, a.p); const rainy = w.rain ? Math.min(1.3, w.rain * (.75 + shook * .7)) : 0; actors.weather.set(rainy, w.snow || 0); sound.rain = state === 'fly' ? rainy : 0; actors.weather.flash *= Math.exp(-dt * 9);
  a.iceAir = a.care && w.ice !== undefined && a.p[1] > w.ice ? clamp((a.p[1] - w.ice) / 500, .4, 1.3) : 0; $('heat').hidden = !(a.care && w.ice !== undefined && !a.spec.winch);
  if (cells.length && (bolt -= dt) < 0) { bolt = 2.5 + Math.random() * 7; const c = cells[Math.random() * cells.length | 0], q = Math.random() * 6.28, r = Math.random() * c.r * .6, to = [c.x + Math.cos(q) * r, 0, c.z + Math.sin(q) * r]; to[1] = scene.height(to[0], to[2]); const d = Math.hypot(to[0] - a.p[0], to[2] - a.p[2]); actors.weather.strike(to, gfx.base + 60, clamp(1.3 - d / 9000, .15, 1)); setTimeout(() => state === 'fly' && sound.thunder(clamp(1.2 - d / 9000, .1, 1)), Math.min(d / 340 * 400, 6000)); if (a.care && shook > .7 && !a.ground && Math.random() < .3) { actors.weather.flash = 1.4; shake = 1; a.hurt.engine = Math.min(.9, a.hurt.engine + .25); a.news.push('bolt'); sound.thunder(1); } }
}

// ---------------------------------------------------------------- starting a flight
function ready(q) { a = q; actors.plane = a; actors.puffs = []; actors.gates = []; actors.next = 0; airborne = a.ground || a.speed < 5 ? 0 : 9; lastTouch = null; time = 0; keys.clear(); stick[0] = stick[1] = 0; braking = false; look.yaw = look.pitch = 0; smoking = false; $('smoke').setAttribute('aria-pressed', 'false'); watching = null; a.care = S.care && S.mode === 'free'; parked = 0; surpriseAt = 40 + Math.random() * 120; if (!a.ground && a.speed > 5) { a.gear = a.spec.folds && S.mode === 'free' ? 0 : 1; a.gearUp = !a.gear; } const f = rotate(a.q, [0, 0, -1]); cam.dir = f; cam.at = null; scene.gathered = ''; actors.cockpit.soft = {}; draws(); }
const hint = s => { const f = touch && !keysSeen; return s.rotor ? (f ? 'Slide the power past half to rise, then push the stick away to go' : 'Hold Shift to rise, then W to go forward') : s.winch ? (f ? 'Slide the power up: the winch pulls. Then pull the stick towards you' : 'Hold Shift: the winch pulls. Then S to climb') : f ? 'Slide the power up, then pull the stick towards you' : 'Hold Shift for power, then S to lift off'; };
const standing = (kind, strip, end = -1) => { const h = strip.heading + (end > 0 ? Math.PI : 0), back = strip.length / 2 - 45; return plane(kind, [strip.x - Math.sin(h) * back, strip.y - PLANES[kind].wheels[1][1] - .08, strip.z + Math.cos(h) * back], h); };
function start() {
  sound.wake(); save(); const L = S.place;
  if (S.mode === 'free') {
    job = null; const s = scene.strips.find(q => q.id === S.from);
    if (s) { ready(standing(S.plane, s)); toast(hint(a.spec), 7); } else { const [x, z, h] = L === 'london' ? [600, 3000, 60] : [-300, 4200, 35]; ready(plane(S.plane, [x, 380, z], h * rad, PLANES[S.plane].vref * 1.1)); a.throttle = a.engine = a.spec.rotor ? .5 : .75; draws(); }
  } else if (S.mode === 'rings') {
    const c = COURSES[L]; job = { kind: 'rings', ...c, time: 0, token: null }; const [x, y, z, h] = c.start; ready(plane(c.plane, [x, y, z], h * rad, 72)); a.throttle = a.engine = 1; actors.gates = c.gates; ask(job); toast('Fly through every ring', 3);
  } else { job = { kind: 'landing', n: 0, total: 0, parts: [], token: null }; ask(job); nextLanding(); }
  state = 'fly'; sheet(''); controls();
}
function ask(j) { const board = j.kind === 'rings' ? j.board : 'flight-landing'; api({ action: 'start', board }).then(r => { j.token = r.token; }, () => {}); }
function nextLanding() { const q = LANDINGS[job.n], s = scene.strips.find(t => t.id === q.strip), at = approach(s, q.from); job.strip = s; job.side = q.side; job.info = q; job.near = at.near; ready(plane('sparrow', at.p, at.heading, 38, -.03)); a.throttle = a.engine = .42; a.flaps = a.flap = .5; draws(); toast(`${q.name}. ${q.about}`, 5); state = 'fly'; sheet(''); controls(); }
function again() { if (S.mode === 'landing' && job && !job.over) { job.parts.length = job.n; job.total = job.parts.reduce((s, p) => s + p, 0); nextLanding(); } else start(); }

// ---------------------------------------------------------------- what happens on the way
const WHY = { water: 'You landed in the water', hard: 'That landing was too hard', ground: 'You hit the ground', building: 'You hit a building', house: 'You hit a house', tree: 'You hit a tree', bridge: 'You hit the bridge', balloon: 'You hit a balloon' };
function crash() {
  state = 'down'; sound.crash(); shake = 1; const wet = a.crashed === 'water'; for (let i = 0; i < 26; i++) { const q = Math.random() * 6.28, r = Math.random() * 4; actors.smoke([a.p[0] + Math.cos(q) * r, a.p[1] + Math.random() * 3, a.p[2] + Math.sin(q) * r], { v: [Math.cos(q) * 2, wet ? 3 : 2 + Math.random() * 4, Math.sin(q) * 2], dark: !wet && i % 3 > 0, size: 3 + Math.random() * 3, grow: 2.5, life: 4 + Math.random() * 4 }); }
  a.hidden = true; const landing = S.mode === 'landing'; if (landing) { job.parts[job.n] = 0; } controls();
  setTimeout(() => { if (state !== 'down') return; const last = landing && job.n === LANDINGS.length - 1; sheet(`<h2>${WHY[a.crashed] || `You hit a ${a.crashed}`}</h2>${landing ? '<p class="dim">0 points for this one.</p>' : ''}<div class="row"><button class="go" data-do="${landing ? (last ? 'total' : 'next') : 'again'}">${landing ? (last ? 'See your score' : 'Next landing') : 'Try again'}</button>${landing ? '' : '<button data-do="home">Main menu</button>'}</div>`, 'mid'); }, 1100);
}
function tick(dt) {
  const before = [...a.p], was = a.wheels; input(dt); weather(dt); fly(a, dt, world, S.easy); time += dt; const speed = Math.hypot(...a.v); a.spin += (a.engine * 26 + a.speed * .1 + 1.5) * dt * (a.engine > .01 || a.speed > 3 ? 1 : .0);
  if (a.crashed) return crash();
  if (a.wheels) { if (!was && airborne > 1.5 && a.touch) { sound.chirp(); lastTouch = { ...a.touch, air: airborne }; for (let i = 0; i < 6; i++) actors.smoke([a.p[0] + Math.random() * 2 - 1, a.p[1] - 1, a.p[2] + Math.random() * 2 - 1], { size: .7, grow: 3, life: 1.6, solid: .5 }); if (!job) toast(landed(lastTouch), 4); } if (a.ground) airborne = 0; } else airborne += dt;
  const up = a.p[1] - world.height(a.p[0], a.p[2]); if (a.spec.folds && S.easy && !a.gearHand) { const want = up > 45 && a.speed > a.spec.vref * .62 && a.flaps < .9 && !(up < 160 && a.speed < a.spec.vref && a.v[1] < 0); if (want !== a.gearUp) { a.gearUp = want; draws(); } }
  care(dt, up);
  pullUp = !a.spec.rotor && up < 260 && !a.wheels && a.v[1] < -4 && up / -a.v[1] < (up < 60 ? 2.5 : 4.5) && !(S.mode === 'landing') && nearField() > 700;
  if (smoking && a.speed > 15) { const f = rotate(a.q, [0, -.3, 3.5]); for (let i = 0; i < 2; i++) actors.smoke([0, 1, 2].map(k => a.p[k] + f[k] - a.v[k] * dt * i / 2)); }
  if (job?.kind === 'rings') { job.time += dt; const g = actors.gates[actors.next]; if (g && through(g, before, a.p)) { sound.gate(actors.next); actors.next++; if (actors.next === actors.gates.length) return finish(); } }
  if (job?.kind === 'landing' && lastTouch && speed < 1.5) return scored();
  for (const p of scene.places) if (!job && !S.found[p.name] && Math.hypot(a.p[0] - p.x, a.p[2] - p.z) < p.r * .7) { S.found[p.name] = 1; save(); toast(`${p.name}. Places found: ${scene.places.filter(q => S.found[q.name]).length} of ${scene.places.length}`, 4); sound.gate(4); }
  if (!job) { const f = scene.field, W = f.n * f.cell, m = 6000; if (a.p[0] < f.ox - m || a.p[2] < f.oz - m || a.p[0] > f.ox + W + m || a.p[2] > f.oz + W + m) { toast('That is the edge of the map. Turning you back.', 4); const h = Math.atan2(f.ox + W / 2 - a.p[0], -(f.oz + W / 2 - a.p[2])); a.q = turned(h); a.v = rotate(a.q, [0, 0, -a.speed]); a.w = [0, 0, 0]; } }
}
const NEWS = { winch: 'The winch lets go. Now look for rising air', low: 'Fuel is low. Find an airfield', dry: 'No fuel left. Glide to somewhere flat', hot: 'The engine is too hot. Use less power', fire: 'The engine has failed. Glide to somewhere flat', engine: 'An engine has failed', left: 'You tore the left wing. It pulls that way', right: 'You tore the right wing. It pulls that way', strain: 'Too much g. The wings are bending', speed: 'Too fast. The wings are shaking apart', flaps: 'The flaps are stuck', gear: 'The wheels are damaged. The brakes are weak now', leak: 'The fuel tank is leaking', bolt: 'Lightning hit the plane. The engine is damaged' };
let parked = 0, surpriseAt = 1e9, listShown = null;
/** Fuel, damage, surprises, and the mechanics at every airfield. */
function care(dt, up) {
  for (const n of a.news.splice(0)) { if (NEWS[n]) { toast(NEWS[n], 4.5); if (n !== 'winch') sound.alarm(); } if (n === 'left' || n === 'right') shake = Math.max(shake, .6); } if (!a.care) return;
  const h = a.hurt; if ((h.engine > .5 || h.engine2 > .5) && Math.random() < dt * 14) { const x = a.spec.twin ? (h.engine > h.engine2 ? -a.spec.twin : a.spec.twin) : 0, f = rotate(a.q, [x, 0, a.spec.power ? -1.5 : 3]); actors.smoke(a.p.map((v, i) => v + f[i]), { dark: true, size: .8, grow: 5, life: 3.5, solid: .7 }); }
  for (const [k, i] of [['left', 1], ['right', 2]]) if (h[k] > .25 && a.speed > 15 && Math.random() < dt * 20 * h[k]) { const f = rotate(a.q, a.spec.hull[i].map(v => v * .8)); actors.smoke(a.p.map((v, j) => v + f[j]), { size: .3, grow: 4, life: 1.6, solid: .4 }); }
  if (S.surprise && !a.ground && time > surpriseAt) { surpriseAt = time + 90 + Math.random() * 180; const list = [...(a.spec.winch ? [] : ['engine', 'leak']), ...(a.spec.twin ? ['engine2'] : []), ...(a.spec.rotor ? [] : ['flaps']), ...(a.spec.folds ? ['gear'] : [])], w = list[Math.random() * list.length | 0]; if (w === 'engine' && !a.spec.twin) { h.engine = Math.max(h.engine, .75); a.news.push('engine'); } else fail(a, w); }
  const home = a.ground && Math.hypot(...a.v) < 1 && nearField() < 60, worst = Math.max(...Object.values(h)), was = parked; parked = home ? parked + dt : 0; if (parked > 1.5 && (a.fuel < 1 || worst > 0)) { a.fuel = Math.min(1, a.fuel + dt * .12); for (const k in h) h[k] = Math.max(0, h[k] - dt * .15); if (was <= 1.5) toast('The mechanics are filling and mending the plane', 3); if (a.fuel >= 1 && Math.max(...Object.values(h)) <= 0) { toast('Ready to fly', 2.5); sound.gate(3); } }
}
/** What to check before you leave the ground, and before you come back to it. */
function checks() {
  if (!S.lists || state !== 'fly' || job?.kind === 'rings' || a.spec.rotor) return null; const s = a.spec, up = a.p[1] - world.height(a.p[0], a.p[2]);
  if (a.ground && a.speed < s.vref * .5 && airborne === 0 && !lastTouch) return { name: 'Before take-off', items: [...(a.care && !s.winch ? [['Fuel', a.fuel > .3]] : []), ...(s.winch ? [] : [['Flaps half', a.flap > .3 && a.flap < .7]]), ['Brake off', !a.brake], [s.winch ? 'Winch on' : 'Full power', a.throttle > .9]] };
  if (a.ground || up > 420 || a.v[1] > 1.5 && listShown !== 'land') { listShown = null; return null; } let best = null, d = 1e9; for (const q of scene.strips) { const e = Math.hypot(a.p[0] - q.x, a.p[2] - q.z); if (e < d) { d = e; best = q; } } const to = best && Math.atan2(best.x - a.p[0], a.p[2] - best.z), facing = best && Math.cos(to - angles(a.q).heading) > .6; if (!best || !facing && d > best.length / 2 + 200 || d > best.length / 2 + 3200 || a.speed > s.vref * 1.6) { listShown = null; return null; } listShown = 'land';
  const off = Math.abs(Math.sin(angles(a.q).heading - best.heading)); return { name: 'Before landing', items: [...(s.folds ? [['Wheels down', a.gear > .95]] : []), ['Flaps down', a.flap > .9], [`Under ${Math.round(s.vref * .9 * KNOT / 5) * 5} knots`, a.speed < s.vref * .9], ['In line', off < .2]] };
}
const nearField = () => Math.min(...scene.strips.map(s => Math.hypot(a.p[0] - s.x, a.p[2] - s.z) - s.length / 2));
const landed = t => { const f = Math.round(t.sink * FOOT * 60); return `${f < 150 ? 'Butter! ' : f < 350 ? 'Good landing. ' : 'A bit firm. '}${f} feet a minute`; };
function finish() { state = 'over'; sound.done(); const score = Math.round(job.time * 10); a.throttle = .6; done(job.board, score, `<p class="dim">${job.name}</p><p class="huge">${shown(job.board, score)}</p>`); }
function scored() {
  const r = judge(lastTouch, job.strip, a.p); state = 'over'; if (r.on) sound.done(); job.parts[job.n] = r.points; job.total = job.parts.reduce((s, p) => s + p, 0); const last = job.n === LANDINGS.length - 1, pc = v => Math.round(v * 100) + '%'; controls();
  sheet(`<h2>${job.info.name}</h2><p class="huge">${r.points}</p>${r.on ? `<table><tr><td>Softness</td><td>${pc(r.soft)} (${r.feet} ft/min)</td></tr><tr><td>On the middle line</td><td>${pc(r.middle)}</td></tr><tr><td>Touchdown spot</td><td>${pc(r.spot)}</td></tr><tr><td>Wings level</td><td>${pc(r.level)}</td></tr></table>${r.stayed ? '' : '<p class="dim">You rolled off the runway, so that is 40% less.</p>'}` : '<p class="dim">You came down beside the runway.</p>'}<div class="row"><button class="go" data-do="${last ? 'total' : 'next'}">${last ? 'See your score' : 'Next landing'}</button></div>`, 'mid');
}
function done(board, score, head) {
  const old = S.best[board], best = old === undefined || better(board, score, old); if (best) { S.best[board] = score; S.bestAt = Date.now(); } save(); controls(); if (job) job.over = true;
  const name = S.name || read('neo-games').name || read('neo-speed').name || read('neo-typetest').name || '', low = score < BOARDS[board].min;
  sheet(`<h2>${best ? 'New best!' : 'Finished'}</h2>${head}${best ? '' : `<p class="dim">Your best: ${shown(board, old)}</p>`}${low ? '' : `<form class="save"><input name="name" maxlength="16" placeholder="Your name" aria-label="Your name" autocomplete="nickname" value="${esc(name)}"><button class="go">Save</button></form><p class="dim" id="note"></p>`}<div class="row"><button data-do="fresh">Fly again</button><button data-do="board" data-board="${board}">Leaderboard</button><button data-do="home">Main menu</button></div>`, 'mid');
  const form = $('sheet').querySelector('form'), token = job; form?.addEventListener('submit', async e => { e.preventDefault(); const b = form.querySelector('button'), n = $('note'); S.name = form.name.value.trim(); save(); b.disabled = true; n.textContent = 'Saving...'; form.name.blur(); try { const r = await api({ action: 'save', board, token: token.token, name: S.name, score }); board_(board, r.scores, r.better ? `You are number ${r.rank}.` : `Your best is still ${shown(board, r.best)}.`); } catch (x) { n.textContent = x.message; b.disabled = false; } });
}

// ---------------------------------------------------------------- controls
let keysSeen = false; const on = (...k) => k.some(q => keys.has(q)) ? 1 : 0;
function input(dt) {
  if (window.neoFlight.force) { const q = window.neoFlight.force; a.stick = [q.x, q.y]; a.brake = a.ground && a.throttle < .05 ? 1 : 0; return; }   // the test pilot (flight/README part of the repo's README)
  const rate = dt * 3.2, to = (v, w, r) => v + clamp(w - v, -r, r), kx = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), ky = (on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp')) * (S.flip ? -1 : 1);
  if (a.auto) { const x = drag.stick !== null ? stick[0] : kx, y = drag.stick !== null ? stick[1] * (S.flip ? -1 : 1) : ky, t = on('ShiftLeft', 'ShiftRight') - on('Space'); a.auto.heading = (a.auto.heading + x * dt * .5 + 2 * Math.PI) % (2 * Math.PI); a.auto.height = clamp(a.auto.height + y * dt * 40, 40, 6000); a.auto.speed = clamp(a.auto.speed + t * dt * 12, a.spec.vref * .75, a.spec.never * .85); autopilot(a, a.auto, dt); draws(); if (a.ground) auto(); return; }
  a.stick[0] = drag.stick !== null ? stick[0] : to(a.stick[0], kx, kx ? rate : rate * 1.6); a.stick[1] = drag.stick !== null ? stick[1] * (S.flip ? -1 : 1) : to(a.stick[1], ky, ky ? rate : rate * 1.6); a.rudder = to(a.rudder, on('KeyE') - on('KeyQ'), rate);
  const t = on('ShiftLeft', 'ShiftRight') - on('Space'); if (t) { a.throttle = clamp(a.throttle + t * dt * .7); draws(); } a.brake = braking || on('KeyB') || (on('Space') && a.throttle < .02) ? 1 : 0;
}
let drawn = ''; function draws() { if (!a) return; const k = [Math.round(a.throttle * 100), a.flaps, braking, a.gearUp, !!a.auto, a.kind, a.warm].join(); if (k === drawn) return; drawn = k; const p = Math.round(a.throttle * 100), b = $('power'); b.children[0].style.height = p + '%'; b.children[1].textContent = p + '%'; b.setAttribute('aria-valuenow', p); $('flaps').textContent = a.flaps ? `Flaps ${a.flaps === 1 ? 2 : 1}` : 'Flaps'; $('flaps').setAttribute('aria-pressed', a.flaps > 0); $('brake').setAttribute('aria-pressed', braking); $('gear').setAttribute('aria-pressed', !a.gearUp); $('auto').setAttribute('aria-pressed', !!a.auto); $('heat').setAttribute('aria-pressed', a.warm); }
const flaps = () => { a.flaps = a.flaps === 0 ? .5 : a.flaps === .5 ? 1 : 0; sound.tap(); draws(); toast(['Flaps up', 'Flaps half down', 'Flaps fully down'][a.flaps * 2], 1.5); };
const views = ['chase', 'cockpit', 'tower'], nextView = () => { S.view = views[(views.indexOf(S.view) + 1) % 3]; watching = null; look.yaw = look.pitch = 0; save(); sound.tap(); toast({ chase: 'Behind the plane', cockpit: 'From the cockpit', tower: 'Watching it fly past' }[S.view], 1.5); };
const gears = () => { if (!a.spec.folds) return; if (a.ground) return toast('Not while you are on the ground', 1.5); a.gearUp = !a.gearUp; a.gearHand = true; sound.tap(); draws(); toast(a.gearUp ? 'Wheels up' : 'Wheels down', 1.5); };
const auto = () => { if (a.auto) { a.auto = null; a.stick = [0, 0]; toast('Autopilot off', 1.5); } else if (a.spec.rotor || a.spec.winch) return toast('This one has no autopilot', 1.5); else if (a.ground) return toast('Take off first', 1.5); else { a.auto = { heading: angles(a.q).heading, height: a.p[1], speed: clamp(a.speed, a.spec.vref * .8, a.spec.never * .8) }; a.push = a.throttle; a.sped = a.speed; toast('Autopilot on. The stick now sets the heading and height', 3.5); } sound.tap(); draws(); };
let flaredAt = -9; const flares = () => { if (!a.spec.flares || Math.abs(time - flaredAt) < 1.2) return; flaredAt = time; for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, v = rotate(a.q, [s * (12 + i * 5), -10 - i * 2, 6]); actors.flare(a.p, a.v.map((q, k) => q * .82 + v[k]), i * .09); } sound.burst(1800, .5, .7); };
const heats = () => { a.warm = !a.warm; sound.tap(); draws(); toast(a.warm ? 'Wing heat on. It takes a little power' : 'Wing heat off', 2); };
const smokes = () => { smoking = !smoking; $('smoke').setAttribute('aria-pressed', smoking); sound.tap(); };
function controls() { const f = state === 'fly'; $('touch').hidden = !(f && touch); $('corner').hidden = !f; if (a) { const s = a.spec; $('gear').hidden = !s.folds; $('auto').hidden = !!(s.rotor || s.winch) || S.mode !== 'free'; $('flare').hidden = !s.flares; $('flaps').hidden = !!s.rotor; $('extras').classList.toggle('two', $('extras').querySelectorAll('button:not([hidden])').length > 3); } $('smoke').hidden = !a; $('mapzone').hidden = !(f && S.map); if (!f) $('score').hidden = true; }
const pad = $('stick'), knob = pad.firstElementChild, push = e => { const b = pad.getBoundingClientRect(), R = b.width / 2, x = (e.clientX - b.x - R) / (R * .72), y = (e.clientY - b.y - R) / (R * .72), l = Math.max(1, Math.hypot(x, y)), soft = v => Math.sign(v) * (Math.abs(v) < .06 ? 0 : (Math.abs(v) - .06) / .94) ** 1; stick[0] = soft(x / l); stick[1] = soft(y / l); knob.style.transform = `translate(${x / l * R * .55}px,${y / l * R * .55}px)`; };
pad.addEventListener('pointerdown', e => { e.preventDefault(); drag.stick = e.pointerId; pad.setPointerCapture(e.pointerId); push(e); }); pad.addEventListener('pointermove', e => { if (e.pointerId === drag.stick) push(e); });
for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(k, e => { if (e.pointerId === drag.stick) { drag.stick = null; stick[0] = stick[1] = 0; knob.style.transform = ''; } });
const power = $('power'), lever = e => { const b = power.getBoundingClientRect(); let v = clamp(1 - (e.clientY - b.y - 12) / (b.height - 24)); if (v < .04) v = 0; if (v > .97) v = 1; if (a) { a.throttle = v; draws(); } };
power.addEventListener('pointerdown', e => { e.preventDefault(); drag.power = e.pointerId; power.setPointerCapture(e.pointerId); lever(e); }); power.addEventListener('pointermove', e => { if (e.pointerId === drag.power) lever(e); }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) power.addEventListener(k, e => { if (e.pointerId === drag.power) drag.power = null; });
$('flaps').onclick = flaps; $('gear').onclick = gears; $('auto').onclick = auto; $('flare').onclick = flares; $('heat').onclick = heats; $('look').onclick = nextView; $('smoke').onclick = smokes; $('menu').onclick = () => pause(); $('mapzone').onclick = () => chart();
const brakes = () => { braking = !braking; sound.tap(); draws(); }; $('brake').addEventListener('pointerdown', e => { e.preventDefault(); brakes(); }); $('brake').addEventListener('keydown', e => { if (e.code === 'Enter') { braking = !braking; draws(); } });
/** In the cockpit a finger on a lever pulls it: the power slides, the others switch. */
function lookAt(e) {
  const f = innerHeight / 2 / Math.tan(cam.fov / 2); let best = 44, hit = null; for (const q of actors.cockpit.handles(a)) { const p = rotate(a.q, q.p).map((v, i) => v + a.p[i] - cam.p[i]), dot = d => p[0] * d[0] + p[1] * d[1] + p[2] * d[2], z = dot(cam.ahead); if (z < .05) continue; const d = Math.hypot(innerWidth / 2 + dot(cam.right) / z * f - e.clientX, innerHeight / 2 - dot(cam.up) / z * f - e.clientY); if (d < best) { best = d; hit = q.id; } }
  if (hit === 'power') look.lever = 'power'; else if (hit) ({ flaps, brake: brakes, gear: gears })[hit]?.();
}
const view = $('view'); view.addEventListener('pointerdown', e => { if (look.held !== null) return; sound.wake(); look.held = e.pointerId; look.x = e.clientX; look.y = e.clientY; view.setPointerCapture(e.pointerId); if (S.view === 'cockpit' && state === 'fly') lookAt(e); });
view.addEventListener('pointermove', e => { if (e.pointerId !== look.held) return; if (look.lever) { a.throttle = clamp(a.throttle - (e.clientY - look.y) / Math.max(90, innerHeight * .2)); if (a.throttle < .02) a.throttle = 0; look.y = e.clientY; draws(); return; } look.yaw += (e.clientX - look.x) * .005 * (S.view === 'cockpit' ? -1 : 1); look.pitch = clamp(look.pitch + (e.clientY - look.y) * .004, -1.2, 1.2); look.x = e.clientX; look.y = e.clientY; look.at = performance.now(); }); for (const k of ['pointerup', 'pointercancel']) view.addEventListener(k, e => { if (e.pointerId === look.held) look.held = look.lever = null; });
addEventListener('contextmenu', e => { if (!e.target.closest('input')) e.preventDefault(); }); document.addEventListener('gesturestart', e => e.preventDefault());
const USED = /^(Key[WASDQEFVBMTRPGOXI]|Arrow|Shift|Space|Escape)/;
addEventListener('keydown', e => {
  if (e.target.closest?.('input') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (state === 'pause' && (e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) { e.preventDefault(); resume(); return; }
  if (state !== 'fly' || !USED.test(e.code)) return; e.preventDefault(); if (!keysSeen) { keysSeen = true; if (coarseKeys) { $('touch').hidden = true; } } if (e.repeat) return; sound.wake(); keys.add(e.code);
  ({ KeyF: flaps, KeyG: gears, KeyO: auto, KeyI: heats, KeyX: flares, KeyV: nextView, KeyT: smokes, KeyM: () => { S.map = !S.map; save(); controls(); }, KeyR: again, KeyP: pause, Escape: pause })[e.code]?.();
});
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'fly') pause(); });

// ---------------------------------------------------------------- cameras
const head = { g: 0 };
function aim(dt) {
  const q = a.q, f = rotate(q, [0, 0, -1]), up = rotate(q, [0, 1, 0]); let p, dir, top; cam.near = .5; actors.inside = false;
  if (look.held === null && performance.now() - look.at > 1200 && S.view !== 'orbit') { look.yaw *= Math.exp(-dt * 3); look.pitch *= Math.exp(-dt * 3); } look.yaw = ((look.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  if (state === 'home') { const s = PLANES[a.kind].cam, t = performance.now() / 1000 * .12 + 2.3 + look.yaw, y = .24 + look.pitch * .4; p = [a.p[0] + Math.cos(t) * s * .82, a.p[1] + s * clamp(y, .02, 1), a.p[2] + Math.sin(t) * s * .82]; p[1] = Math.max(p[1], scene.height(p[0], p[2]) + .7); const wide = gfx.W / gfx.H > 1.1; dir = unit([a.p[0] - p[0], a.p[1] + (wide ? .2 : -2.4) - p[1], a.p[2] - p[2]]); if (wide) { const r = unit(cross(dir, [0, 1, 0])); dir = unit(dir.map((v, i) => v - r[i] * .24)); } top = [0, 1, 0]; cam.fov = .95; }
  else if (S.view === 'cockpit' && !a.hidden) { const r = rotate(q, [1, 0, 0]), y = clamp(-look.yaw, -2.4, 2.4), t = clamp(-look.pitch, -1, 1.2); p = rotate(q, a.spec.eye).map((v, i) => v + a.p[i]); const c = Math.cos(y), s = Math.sin(y), h = f.map((v, i) => v * c + r[i] * s); dir = unit(h.map((v, i) => v * Math.cos(t) + up[i] * Math.sin(t))); dir = unit(dir.map((v, i) => v - up[i] * .15)); head.g += (clamp(a.load - 1, -2, 6) - head.g) * Math.min(1, dt * 5); const bump = a.wheels ? Math.min(a.speed / 40, 1) * .0025 : a.stalled ? .006 : 0; p = p.map((v, i) => v - up[i] * (head.g * .008 + (Math.random() - .5) * bump)); top = up; cam.near = .06; actors.inside = true; cam.fov = 1.12; }
  else if (S.view === 'tower' && !a.hidden) {
    const far = watching && Math.hypot(a.p[0] - watching[0], a.p[1] - watching[1], a.p[2] - watching[2]); if (!watching || far > 520) { const v = Math.max(a.speed * 3.4, 45), r = unit([a.v[2], 0, -a.v[0]]), s = a.speed < 5 ? unit([f[2], 0, -f[0]]) : r; watching = [a.p[0] + a.v[0] / Math.max(a.speed, 1) * v + s[0] * 24, a.p[1] + a.v[1] * 3 + 3, a.p[2] + a.v[2] / Math.max(a.speed, 1) * v + s[2] * 24]; watching[1] = Math.max(watching[1], scene.height(watching[0], watching[2]) + 2.2); }
    p = watching; const d = [a.p[0] - p[0], a.p[1] - p[1], a.p[2] - p[2]]; dir = unit(d); top = [0, 1, 0]; cam.fov = clamp(26 / Math.hypot(...d), .16, 1.05);
  } else {
    const k = 1 - Math.exp(-dt * 4.5), go = a.speed > 12 ? unit(a.v) : f, want = unit(f.map((v, i) => v * .6 + go[i] * .4)); cam.dir = unit(cam.dir.map((v, i) => v + (want[i] - v) * k)); const steep = clamp((Math.abs(cam.dir[1]) - .55) / .35), w = .2 + .8 * steep * steep; cam.top = unit((cam.top || [0, 1, 0]).map((v, i) => v + ([0, 1, 0][i] * (1 - w) + up[i] * w - v) * k));
    let r = unit(cross(cam.dir, cam.top)), u = cross(r, cam.dir), c = Math.cos(look.yaw), s = Math.sin(look.yaw), t = clamp(look.pitch * .9, -.9, 1.2); dir = unit(cam.dir.map((v, i) => (v * c - r[i] * s) * Math.cos(t) - u[i] * Math.sin(t))); r = unit(cross(dir, cam.top)); u = cross(r, dir);
    const far = a.spec.cam * (1 + clamp(a.speed / a.spec.vref - 1, 0, .8) * .12); p = a.p.map((v, i) => v - dir[i] * far + u[i] * far * .27); const g = scene.height(p[0], p[2]) + 1.4; if (p[1] < g) p[1] = g; dir = unit(a.p.map((v, i) => v + u[i] * far * .07 + dir[i] * far - p[i])); top = u; cam.fov = mix(.98, 1.1, clamp(a.speed / a.spec.vref - .8));
  }
  if (gfx.W < gfx.H) cam.fov = Math.min(cam.fov * 1.35, 1.6); if (shake > .01) { shake *= Math.exp(-dt * 3); p = p.map(v => v + (Math.random() - .5) * shake * .5); }
  cam.p = p; cam.ahead = dir; cam.right = unit(cross(dir, top)); cam.up = cross(cam.right, dir);
}

// ---------------------------------------------------------------- the loop
let last = 0, carry = 0, fpsText = '', fpsAt = 0, frames = 0, litAt = -1;
function light() { const h = S.live ? hourNow() : S.hour; const w = sky(), f = actors.weather.flash > .02 ? actors.weather.flash : 0; if (Math.abs(h - litAt) > .004) { litAt = h; clean = lightAt(h); scene.fresh = true; litBy = ''; } const by = S.weather + S.mode + f; if (by !== litBy) { litBy = by; gfx.light = dull(clean, w.dull, f); } }
let clean = null, litBy = '';
function drawing(dt) {
  gfx.size(innerWidth, innerHeight); const wx = sky(); gfx.cover = wx.cover; gfx.base = wx.base ? wx.base + (S.place === 'london' ? -100 : 0) : S.place === 'london' ? 1100 : 1500; gfx.haze = Math.max(wx.see ? 3 / wx.see : 0, S.place === 'london' ? 1 / 16000 : 1 / 42000); gfx.aurora = wx.dull > .3 ? 0 : S.place === 'london' ? .5 : 1; gfx.time += dt; const w = wx.wind * .5 + 3; gfx.drift[0] += w * .8 * dt; gfx.drift[1] += w * .6 * dt; light(); aim(dt); actors.tick(dt); gfx.eye = cam.p; scene.hills(); scene.gather();
  gfx.render(cam, scene, { p: a.p, size: S.view === 'cockpit' ? 70 : clamp(26 + (a.p[1] - scene.height(a.p[0], a.p[2])) * .25, 26, 80) });
}
function frame(t) {
  requestAnimationFrame(frame); if (!scene || !a || gfx.gl.isContextLost()) return; const cap = S.fps ? 1000 / S.fps : 0; if (cap && t - last < cap - 3) return; const ms = t - last; last = t; const dt = Math.min(ms / 1000, .1);
  if (state === 'load') return; if (state === 'fly') tick(dt); else if (state === 'over' && !a.crashed) { if (job?.kind === 'rings') { a.stick = [.25, .1]; fly(a, dt, world, true); a.crashed = null; a.spin += 20 * dt; } }
  if (state === 'pause' && still) { hudding(dt); return; } drawing(state === 'pause' ? 0 : dt); if (state === 'pause') still = true; hudding(dt);
  sound.tick({ plane: a, on: state === 'fly' || state === 'over' && job?.kind === 'rings', inside: actors.inside, warn: a.stalled });
  if (state === 'fly' || state === 'home') quality.watch(ms, cap || 1000 / 60) && save(); frames++; if (t - fpsAt > 500) { fpsText = `${Math.round(frames * 1000 / (t - fpsAt))} fps, ${quality.name}, ${gfx.W} x ${gfx.H}`; frames = 0; fpsAt = t; const l = $('level'); if (l) l.textContent = levelText(); }
}
let still = false; const box = { x: 0, y: 0, w: 0, h: 0 };
function hudding() {
  const w = innerWidth, h = innerHeight, small = w < 700 || h < 480; hud.size(w, h); box.w = small ? 110 : 176; box.h = small ? 90 : 144; box.x = w - box.w - 16; box.y = 12; const z = $('mapzone').style; z.left = box.x + 'px'; z.top = box.y + 'px'; z.width = box.w + 'px'; z.height = box.h + 'px';
  let target = null; if (state === 'fly' && job) { if (job.kind === 'rings') { const g = actors.gates[actors.next]; if (g) target = { p: g.p, gates: actors.gates, next: actors.next }; $('score').textContent = `Ring ${actors.next + 1} of ${actors.gates.length}   ${job.time.toFixed(1)}s`; } else { target = lastTouch ? null : { p: job.near, word: 'Runway' }; $('score').textContent = `Landing ${job.n + 1} of 3   ${job.total} points`; } $('score').hidden = false; }
  if (actors.inside) Object.assign(actors.cockpit.more, { scene, pullUp, clock: clock(S.live ? hourNow() : S.hour), extra: target ? { gates: target.gates, next: target.next } : {} });
  const wx = sky(), extra = {}; if (cells.length) extra.storms = cells; if (a?.spec.winch && gfx.light.el > 5) { extra.thermals = []; const i = Math.floor(a.p[0] / CELL), j = Math.floor(a.p[2] / CELL); for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) { const t = thermal(i + u, j + v); if (!scene.water(t.x, t.z)) extra.thermals.push(t); } } if (actors.inside) Object.assign(actors.cockpit.more.extra, extra);
  hud.draw({ extra, wind: S.mode === 'free' && wx.wind > 3 ? `WIND FROM ${String(Math.round((Math.atan2(-.8, .6) / rad + 360) % 360)).padStart(3, '0')}  ${Math.round(wx.wind * KNOT)} KN` : '', list: checks(), glass: actors.inside && CABINS[a?.kind]?.glass === 'jet', a: state === 'fly' || state === 'pause' ? a : null, scene, view: S.view, cam, target, touch: !$('touch').hidden, map: S.map, box, time: performance.now() / 1000, pullUp }); if (S.count && state !== 'load') { hud.x.textAlign = 'left'; hud.text(fpsText, 16, state === 'home' ? 16 : 84, 8, '#4fd46b'); }
}

// ---------------------------------------------------------------- menus
function sheet(html, how = '') { const s = $('sheet'); s.className = html ? 'on ' + how : ''; s.innerHTML = html ? `<div class="card${how.includes('wide') ? ' wide' : ''}">${html}</div>` : ''; if (html) { still = false; s.querySelector('.card').scrollTop = 0; } }
const pick = (key, list, cls = '') => `<div class="picks ${cls}" role="group">${list.map(([v, t]) => `<button data-set="${key}" data-value="${v}" aria-pressed="${String(S[key]) === String(v)}">${t}</button>`).join('')}</div>`;
async function home() {
  state = 'load'; job = null; controls(); if (S.place === 'london' && S.mode === 'landing') S.mode = 'free'; try { await visit(S.place); } catch (e) { console.error(e); if (S.place === 'london') { S.place = 'islands'; await visit('islands'); toast('East London did not load. Check your internet.', 5); } else throw e; }
  if (S.from !== 'air' && !scene.strips.some(s => s.id === S.from)) S.from = scene.strips[0].id; const kind = S.mode === 'rings' ? COURSES[S.place].plane : S.mode === 'landing' ? 'sparrow' : S.plane; ready(standing(kind, scene.strips[0])); a.p[1] += .08; look.yaw = 0; scene.eager = true; light(); drawing(0); if (!quality.measured) { quality.measure(() => drawing(0)); save(); drawing(0); } scene.eager = false; state = 'home'; menu();
}
function menu() {
  const rings = COURSES[S.place], best = b => S.best[b] !== undefined ? ` Your best: ${shown(b, S.best[b])}.` : ''; S.modeText = undefined;
  sheet(`<div class="head"><a class="back home" href="/tools" aria-label="Back to All Apps">◀</a><h1>Flight Simulator</h1></div>
    ${pick('place', [['islands', 'Ragdoll Islands'], ['london', 'East London']], 'two')}
    ${pick('mode', S.place === 'islands' ? [['free', 'Free flight'], ['rings', 'Rings'], ['landing', 'Landings']] : [['free', 'Free flight'], ['rings', 'Rings']], S.place === 'islands' ? '' : 'two')}
    ${S.mode === 'free' ? `<button data-do="hangar" class="plane"><span>${PLANES[S.plane].name}</span><span class="gold">Change plane</span></button><p class="dim">${PLANES[S.plane].about}</p><button data-do="where" class="plane"><span>${S.from === 'air' ? 'In the air' : scene.strips.find(s => s.id === S.from).name}</span><span class="gold">Change start</span></button><button data-do="skies" class="plane"><span>${WEATHER[S.weather].name}, ${S.live ? 'real time' : clock(S.hour)}</span><span class="gold">Change weather</span></button>` : S.mode === 'rings' ? `<h3>${rings.name}</h3><p class="dim">${rings.about} You fly the Swift.${best(rings.board)}</p>` : `<h3>Three landings, each harder</h3><p class="dim">Touch down softly, on the line and near the start of the runway. You fly the Sparrow.${best('flight-landing')}</p>`}
    <button class="go" data-do="start">Fly</button><div class="row"><button data-do="settings">Settings</button><button data-do="help">How to fly</button>${S.mode === 'free' ? '' : `<button data-do="board" data-board="${S.mode === 'rings' ? rings.board : 'flight-landing'}">Leaderboard</button>`}</div>`);
}
const NEED = { kestrel: 900, peregrine: 1100, albatross: 1500, pelican: 800, swift: 350, sparrow: 350, heron: 450, kite: 300 };
function where() { const short = scene.strips.find(s => s.id === S.from)?.length < NEED[S.plane]; sheet(`<div class="head"><h2>Start from</h2><button data-do="back">Done</button></div>${pick('from', [...scene.strips.map(s => [s.id, `${s.name}<br><span class="dim">${s.length} m</span>`]), ['air', 'In the air']], 'two')}<p class="${short ? 'gold' : 'dim'}">${short ? `This runway is too short for the ${PLANES[S.plane].name}.` : `The ${PLANES[S.plane].name} needs ${NEED[S.plane] ? NEED[S.plane] + ' m' : 'no runway'}.`}</p>`); }
function skies() { sheet(`<div class="head"><h2>Weather</h2><button data-do="back">Done</button></div>${pick('weather', Object.entries(WEATHER).map(([k, w]) => [k, w.name]))}<p class="dim">${WEATHER[S.weather].about}</p><h3>Time</h3><div class="picks">${HOURS.map(([t, h]) => `<button data-hour="${h}" aria-pressed="${!S.live && Math.abs(S.hour - h) < .03}">${t}</button>`).join('')}<button data-hour="live" aria-pressed="${S.live}">Real time</button></div>`); }
function hangar() {
  const s = PLANES[S.plane], n = NEED[S.plane];
  sheet(`<div class="head"><h2>Hangar</h2><button data-do="back">Done</button></div>${['Small', 'Jets', 'Big'].map(g => `<h3>${{ Small: 'Small planes', Jets: 'Jets', Big: 'Big planes' }[g]}</h3>${pick('plane', Object.entries(PLANES).filter(([, p]) => p.group === g).map(([k, p]) => [k, p.name]), g === 'Small' ? '' : 'two')}`).join('')}
    <p>${s.about}</p><table><tr><td>Top safe speed</td><td>${Math.round(s.never * KNOT / 5) * 5} knots</td></tr><tr><td>Runway it needs</td><td>${s.rotor ? 'None' : s.floats ? `${n} m, or water` : `${n} m`}</td></tr><tr><td>Fuel at full power</td><td>${s.winch ? 'No engine' : s.minutes + ' min'}</td></tr></table>`); }
function pause() { if (state !== 'fly') return; state = 'pause'; still = false; controls(); sound.tick({ plane: a, on: false }); paused(); }
function paused() { sheet(`<h2>Paused</h2><button class="go" data-do="resume">Keep flying</button><div class="row"><button data-do="fresh">${job ? 'Start over' : 'Restart'}</button><button data-do="chart">Map</button></div><div class="row"><button data-do="settings">Settings</button><button data-do="help">How to fly</button></div><button data-do="home">Main menu</button>`, 'mid'); }
function resume() { bigMap = false; sheet(''); state = 'fly'; last = performance.now(); controls(); sound.wake(); }
const levelText = () => `Now: ${quality.name === 'custom' ? 'your own' : quality.name}, ${gfx.W} by ${gfx.H}, ${Math.round(1000 / Math.max(quality.ms, 1))} frames a second`;
const range = (id, label, min, max, step, value, text) => `<div class="set"><label for="${id}"><span>${label}</span><output>${text}</output></label><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}"></div>`;
const words = { shadows: ['Off', 'Low', 'Good', 'Best'] };
function settings(at = 0) {
  const L = gfx.level, own = S.quality; const tune = (k, list) => `<div class="picks" style="grid-template-columns:repeat(${list.length},minmax(0,1fr))">${list.map(([v, t]) => `<button data-tune="${k}" data-value="${v}" aria-pressed="${Math.abs(L[k] - v) < .01}">${t}</button>`).join('')}</div>`;
  sheet(`<div class="head"><h2>Settings</h2><button data-do="back">Done</button></div>
    <h3>Graphics</h3>${pick('quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra'], ['custom', 'Custom']])}<p class="dim">${own === 'auto' ? 'Auto fits the picture to how powerful your device is.' : own === 'custom' ? 'Your own mix.' : 'Fixed. Choose Auto to let it adjust.'} <span id="level">${levelText()}</span></p>
    <h3>Fine tune</h3>${range('sharpness', 'Resolution', .6, 2.5, .05, L.sharpness, Math.round(L.sharpness / Math.min(devicePixelRatio || 1, 2.5) * 100) + '%')}
    ${range('trees', 'Trees', .1, 2, .05, L.trees, Math.round(L.trees * 100) + '%')}${range('far', 'How far you see detail', 1500, 9000, 100, L.far, (L.far / 1000).toFixed(1) + ' km')}${range('puffs', 'Cloud detail', .3, 2, .05, L.clouds, Math.round(L.clouds * 100) + '%')}
    <p>Shadows</p>${tune('shadows', words.shadows.map((t, i) => [i, t]))}<p>Smooth edges</p>${tune('smooth', [[0, 'Off'], [2, '2x'], [4, '4x']])}<p>Glow</p>${tune('bloom', [[0, 'Off'], [1, 'On']])}<p>Sun rays</p>${tune('shafts', [[0, 'Off'], [1, 'On']])}
    <p>Most frames a second</p>${pick('fps', [[30, '30'], [60, '60'], [0, 'No limit']])}<p>Show frame rate</p>${pick('count', [[true, 'On'], [false, 'Off']], 'two')}
    <h3>Sky</h3>${range('hour', 'Time of day', 0, 23.95, .05, S.live ? hourNow() : S.hour, S.live ? 'Real time' : clock(S.hour))}<div class="picks">${HOURS.map(([t, h]) => `<button data-hour="${h}" aria-pressed="${!S.live && Math.abs(S.hour - h) < .03}">${t}</button>`).join('')}<button data-hour="live" aria-pressed="${S.live}">Real time</button></div>
    <h3>Weather</h3>${pick('weather', Object.entries(WEATHER).map(([k, w]) => [k, w.name]))}<p class="dim">${WEATHER[S.weather].about}</p>
    <h3>Flying</h3>${pick('easy', [[true, 'Easy'], [false, 'Real']], 'two')}<p class="dim">${S.easy ? 'Let go of the stick and the plane flies level by itself.' : 'Nothing helps you: it can stall, spin, roll and loop.'}</p><p>Fuel and damage</p>${pick('care', [[true, 'On'], [false, 'Off']], 'two')}<p>Surprise failures</p>${pick('surprise', [[true, 'On'], [false, 'Off']], 'two')}<p>Checklists</p>${pick('lists', [[true, 'On'], [false, 'Off']], 'two')}<p>Stick towards you</p>${pick('flip', [[false, 'Nose up'], [true, 'Nose down']], 'two')}
    ${range('volume', 'Sound', 0, 1, .05, S.volume, Math.round(S.volume * 100) + '%')}`, (state === 'home' ? '' : 'mid ') + 'wide'); $('sheet').querySelector('.card').scrollTop = at;
}
const HOURS = [['Sunrise', 5.8], ['Day', 11], ['Golden', 18.9], ['Sunset', 20.2], ['Night', 23]];
const refresh = () => $('sheet').querySelector('h2')?.textContent === 'Weather' ? skies() : settings($('sheet').querySelector('.card').scrollTop);
function setTune(k, v) { if (S.quality !== 'custom') { const l = gfx.level; S.tune = {}; for (const q of ['sharpness', 'smooth', 'shadows', 'trees', 'far', 'clouds', 'bloom', 'shafts']) S.tune[q] = l[q]; S.tune.sharpness = +gfx.scale.toFixed(2); S.base = quality.name; S.quality = 'custom'; } S.tune[k] = v; quality.apply(); still = false; save(); }
function help() {
  sheet(`<div class="head"><h2>How to fly</h2><button data-do="back">Done</button></div>${touch ? `<h3>Touch</h3><table class="keys"><tr><td>Take off</td><td>Slide the power to the top. At about ${Math.round(PLANES[S.plane].vref * .62 * KNOT)} knots, pull the stick towards you.</td></tr><tr><td>Turn</td><td>Push the stick left or right. Let go to fly level.</td></tr><tr><td>Land</td><td>Flaps down, power low, aim for the start of the runway. Pull gently just above it, then brake.</td></tr><tr><td>Look</td><td>Drag anywhere on the view.</td></tr></table>` : ''}
    <h3>Keyboard</h3><table class="keys"><tr><td>W S, up down</td><td>Nose down and up</td></tr><tr><td>A D, left right</td><td>Roll</td></tr><tr><td>Q E</td><td>Rudder</td></tr><tr><td>Shift</td><td>More power</td></tr><tr><td>Space</td><td>Less power, then brakes</td></tr><tr><td>F, G, B</td><td>Flaps, wheels, brakes</td></tr><tr><td>O, I</td><td>Autopilot, wing heat</td></tr><tr><td>X</td><td>Flares (Peregrine)</td></tr><tr><td>V, T, M</td><td>View, smoke, map</td></tr><tr><td>R, P</td><td>Restart, pause</td></tr></table><p class="dim">The lights by the runway: two white and two red means you are coming down just right. More red means too low.</p>`, (state === 'home' ? '' : 'mid ') + 'wide');
}
async function board_(board, scores, words_) {
  sheet(`<div class="head"><h2>${BOARDS[board].label}</h2><button data-do="back">Done</button></div>${words_ ? `<p class="gold">${words_}</p>` : ''}<div id="rows" class="dim">Loading...</div>`, state === 'home' ? '' : 'mid'); try { scores ||= (await api(null, '?board=' + board)).scores; } catch (e) { if ($('rows')) $('rows').textContent = e.message; return; }
  const r = $('rows'); if (!r) return; if (!scores.length) { r.textContent = 'Nobody yet. Be the first.'; return; } r.className = ''; r.innerHTML = `<table>${scores.map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s.name)}</td><td>${esc(shown(board, s.score))}</td></tr>`).join('')}</table>`;
}
function chart() {                                       // the whole map; tap an airfield to fly from there
  if (state === 'fly') { state = 'pause'; still = false; controls(); sound.tick({ plane: a, on: false }); }
  sheet(`<div class="head"><h2>${scene.name}</h2><button data-do="resume">Keep flying</button></div><canvas id="chart"></canvas><p class="dim">${job ? 'The gold square is where to go next.' : 'Tap an airfield to start from its runway.'}</p>`, 'mid wide'); const c = $('chart'), w = c.clientWidth, h = c.clientHeight, k = Math.min(devicePixelRatio || 1, 2), old = [hud.x]; c.width = w * k; c.height = h * k; const x = c.getContext('2d'); x.scale(k, k); hud.x = x; const spot = hud.map(scene, a, 0, 0, w, h, scene.place ? 13000 : 33000, { names: true, middle: scene.place ? [2300, 0, 2900] : [-300, 0, 0], gates: actors.gates, next: actors.next }); hud.x = old[0];
  c.onclick = e => { if (job) return; const b = c.getBoundingClientRect(); for (const s of scene.strips) { const [u, v] = spot(s.x, s.z); if (Math.hypot(e.clientX - b.x - u, e.clientY - b.y - v) < 40) { S.from = s.id; start(); return; } } };
}
let backTo = null; const leave = () => { if (state === 'home') menu(); else if (state === 'pause') paused(); else home(); };
$('sheet').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset; if (b.type === 'submit' && b.closest('form')) return; sound.wake(); sound.tap();
  if (d.set) { let v = d.value; v = v === 'true' ? true : v === 'false' ? false : v !== '' && !isNaN(v) ? +v : v; const k = d.set; if (k === 'quality') { if (v === 'custom') setTune('trees', gfx.level.trees); S.quality = v; quality.fit = 1; quality.fails = 0; quality.apply(); still = false; save(); return refresh(); } S[k] = v; save(); if (k === 'place') return home(); if (k === 'mode' || k === 'plane') { ready(standing(S.mode === 'rings' ? 'swift' : S.mode === 'landing' ? 'sparrow' : S.plane, scene.strips[0])); return k === 'plane' ? hangar() : menu(); } if (k === 'care' && a) { a.care = v && S.mode === 'free'; a.hurt = whole(); a.fuel = 1; a.heat = .4; } if (k === 'from') return where(); still = false; return refresh(); }
  if (d.tune) { setTune(d.tune, +d.value); return refresh(); } if (d.hour) { if (d.hour === 'live') S.live = !S.live; else { S.live = false; S.hour = +d.hour; } save(); still = false; return refresh(); }
  ({ start, resume, fresh: () => { if (job) job.over = true; start(); }, again, home, hangar, where, skies, settings: () => settings(), help, back: leave, board: () => board_(d.board), chart, next: () => { job.n++; nextLanding(); }, total: () => done('flight-landing', job.total, `<p class="dim">Three landings</p><p class="huge">${job.total} <span class="dim">of 3,000</span></p>`) })[d.do]?.();
});
$('sheet').addEventListener('input', e => { const t = e.target, v = +t.value, out = t.closest('.set')?.querySelector('output'); if (!out) return; if (t.id === 'hour') { S.live = false; S.hour = v; out.textContent = clock(v); for (const b of document.querySelectorAll('[data-hour]')) b.setAttribute('aria-pressed', 'false'); } else if (t.id === 'volume') { S.volume = sound.volume = v; out.textContent = Math.round(v * 100) + '%'; } else { setTune({ puffs: 'clouds' }[t.id] || t.id, v); out.textContent = t.id === 'far' ? (v / 1000).toFixed(1) + ' km' : t.id === 'sharpness' ? Math.round(v / Math.min(devicePixelRatio || 1, 2.5) * 100) + '%' : Math.round(v * 100) + '%'; for (const b of document.querySelectorAll('[data-set=quality]')) b.setAttribute('aria-pressed', b.dataset.value === 'custom'); } still = false; save(); });
addEventListener('resize', () => { still = false; });

// ---------------------------------------------------------------- begin
const q = new URLSearchParams(location.search); if (q.get('place') === 'london' || q.get('place') === 'islands') S.place = q.get('place'); if (['free', 'rings', 'landing'].includes(q.get('mode'))) S.mode = q.get('mode');
const sorry = e => { console.error(e); state = 'load'; sheet(`<h2>${e?.message === 'no-webgl' ? 'This browser can’t draw 3D' : 'Something went wrong'}</h2><p class="dim">${e?.message === 'no-webgl' ? 'The flight simulator needs WebGL 2. Try an up to date Chrome, Edge, Firefox or Safari.' : esc(String(e?.message || e).slice(0, 200))}</p><div class="row"><button onclick="location.reload()">Reload</button></div>`, 'mid'); };
(async () => {
  try { hud = new Hud($('hud')); gfx = new Gfx(view); quality = new Quality(gfx, S); actors = new Actors(gfx); document.fonts?.load('16px "NEO Pixel 8"'); view.addEventListener('webglcontextlost', e => { e.preventDefault(); sorry(new Error('The device stopped the 3D view.')); }); await home(); requestAnimationFrame(t => { last = t; frame(t); }); } catch (e) { sorry(e); }
})();
window.neoFlight = { S, look, force: null, go: () => nextLanding(), get a() { return a; }, get job() { return job; }, get state() { return state; }, get scene() { return scene; }, get actors() { return actors; }, gfx: () => gfx, quality: () => quality, start, tick, drawing, home, world, cam, LEVELS, ORDER, set stateTo(v) { state = v; } };
