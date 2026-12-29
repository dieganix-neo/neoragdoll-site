// The game: menus, controls, races, time trials and the camera. track.js and car.js hold the rules,
// world.js, sky.js, model.js and fx.js the picture, gfx.js how good that picture is on this device.
import * as T from '/vendor/three-racing.js?v=20261229155505';
import { TRACKS, defOf, buildTrack, sample, mod, place, locate } from '/racing/track.js?v=20261229155505';
import { DT, makeCar, step, bump, follow, TYRES, fits, needsPit, inPits, PIT, think, makeDriver, help, putBack, packGhost, readGhost, EVERY, clock } from '/racing/car.js?v=20261229155505';
import { buildWorld, shared, LOOKS } from '/racing/world.js?v=20261229155505';
import { makeSky } from '/racing/sky.js?v=20261229155505';
import { makeModel } from '/racing/model.js?v=20261229155505';
import { makeFx } from '/racing/fx.js?v=20261229155505';
import { makeGfx, makePilot, LEVELS, NAMES } from '/racing/gfx.js?v=20261229155505';
import { sound } from '/racing/sound.js?v=20261229155505';
import { WEATHER, TIMES, HOUR, PLAIN, tidy, tell, sky as weatherAt } from '/racing/weather.js?v=20261229155505';
import { CARS, PARTS, TUNES, FINISH, EXTRA, NEW, specOf, rivalSpec, average, price, buy, own, prize, tidyLook } from '/racing/garage.js?v=20261229155505';
import { CUPS, FIELD, tidyCareer, open as cupOpen, table as cupTable, finishRace, pickCup } from '/racing/career.js?v=20261229155505';
import { MEDALS, PAYS, medal, target, lapGoals, today, daily, DRIFT, makeDrift, drift, MILE, GREEN, RIGHT, STRIP, makeDrag, rev, launch, pull, rival } from '/racing/events.js?v=20261229155505';
import { RATE, makeTape, makeCrew } from '/racing/replay.js?v=20261229155505';
import { cleanShare } from '/racing/share.js?v=20261229155505';
import { tidyLine, makePoints, check, define } from '/racing/editor.js?v=20261229155505';
import { makeOnline } from '/racing/online.js?v=20261229155505';
import { pad, say as named, scene as controller } from '/gamepad.js?v=20261229155505';

const $ = s => document.querySelector(s), root = document.documentElement, clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, f) => a + (b - a) * f;
const read = key => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } };
const saved = { track: 'pine', mode: 'race', rivals: 1, laps: 3, paint: 0, best: {}, ghost: {}, wins: {}, chase: 'mine', cam: 0, sound: true, help: null, pedal: false, units: 'mph', hour: 'track', level: 'auto', fine: {}, cap: 0, fps: false, ...read('neo-racing') };
const save = () => { try { localStorage.setItem('neo-racing', JSON.stringify(saved)); } catch {} };
if (!TRACKS[saved.track]) saved.track = 'pine';
saved.medals ||= {}; for (const k of ['best', 'ghost', 'medals']) for (const id in saved[k]) if (/^d\d{8}$/.test(id) && id !== 'd' + today()) delete saved[k][id];   // yesterday's daily track
saved.garage = { ...structuredClone(NEW), ...saved.garage }; saved.career = tidyCareer(saved.career);
const mine = () => tidyLook({ ...saved.garage.look, paint: saved.paint }), myPaint = () => saved.garage.look.hex || PAINTS[saved.paint] || PAINTS[0];
saved.rules = { tyre: 'auto', ...saved.rules, ...tidy(saved.rules) };
const el = (tag, cls = '', text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; };
const button = (text, cls, click, label) => { const b = el('button', cls, text); if (label) b.setAttribute('aria-label', label); b.addEventListener('click', click); return b; };
const DRIVES = { Comet: 'gt', Mochi: 'hopper', Volt: 'i3', Fern: 'brute', Dusk: 'arrow' };
const PAINTS = ['#e01f2d', '#ff8a1f', '#f2c200', '#12a150', '#1f6bff', '#7a3cff', '#eef1f6', '#15181f'], RIVALS = [['Comet', '#2f7bff'], ['Mochi', '#ff6fae'], ['Volt', '#f7d21a'], ['Fern', '#2fae5c'], ['Dusk', '#8a4dff']];
const LEVEL = [{ skill: .8, wait: .0011 }, { skill: .9, wait: .0008 }, { skill: 1, wait: .0003 }];
const svg = d => `<svg viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON = { stop: svg('M2 1h3v10H2zM7 1h3v10H7z'), cam: svg('M4 2h4v1h1v1h2v6H1V4h2V3h1zM5 5v1H4v2h1v1h2V8h1V6H7V5z'), gear: svg('M5 0h2v2h1v1h1V2h1v1h-.0v1H9v1h1v0h2v2h-2v1H9v1h1v1H9v0H8v1H7v1H5v-1H4V9H3v1H2V9h1V8H2V7H0V5h2V4h1V3H2V2h1v1h1V2h1zM5 4v1H4v2h1v1h2V7h1V5H7V4z'), cup: svg('M3 1h6v1h2v3h-1v1H9v1H8v1H7v1h1v1h1v1H3v-1h1V9h1V8H4V7H3V6H2V5H1V2h2zM2 3v2h1V3zm7 0v2h1V3z'), back: svg('M7 2h2v2H7v2H5v0H7v2h2v2H7V9H6V8H5V7H4V5h1V4h1V3h1z'), shut: svg('M2 1h2v1h1v1h2V2h1V1h2v2H9v1H8v1H7v2h1v1h1v1h1v2H8v-1H7V9H5v1H4v1H2V9h1V8h1V7h1V5H4V4H3V3H2z') };

// ---------- the picture ----------
const view = $('#view'); let gfx;
const HELP = 'If this stays, close the browser completely and open it again, or turn on graphics acceleration in its settings.', say3d = text => { $('#load').classList.remove('off'); $('#load span').textContent = text; }, again = () => { if (!$('#load button')) $('#load').append(button('Try again', 'go', () => location.reload())); };
// After a crash, also in another game here, browsers hold back 3D for up to two minutes. So keep asking.
for (let i = 0; !gfx; i++) {
  try { gfx = makeGfx(view); } catch (e) { console.error(e); } if (gfx) break;
  if (i === 1) { say3d('The browser is holding back 3D for a moment. This can take two minutes. ' + HELP); again(); } if (i > 45) { say3d('This browser won’t draw 3D right now. ' + HELP); $('#load div').hidden = true; throw new Error('No WebGL'); }
  await new Promise(r => setTimeout(r, i ? 3000 : 500));
}
$('#load button')?.remove(); $('#load span').textContent = 'Building the track';
// When the device stops the picture, or the page died while it was starting: one level lighter from now on
function lighter() { const at = Math.max(0, Math.min(3, saved.level === 'auto' ? saved.auto ?? Math.min(2, gfx.best) : NAMES.indexOf(saved.level === 'custom' ? saved.from || 'medium' : saved.level)) - 1); saved.level = 'auto'; saved.auto = saved.most = at; const old = saved.stops; saved.stops = { n: old && Date.now() - old.at < 6e5 ? old.n + 1 : 1, at: Date.now() }; delete saved.starting; save(); return saved.stops.n; }
if (saved.starting && Date.now() - saved.starting < 6e5) lighter(); saved.starting = Date.now(); save(); let lost = false; addEventListener('pagehide', () => { delete saved.starting; save(); });
view.addEventListener('webglcontextlost', e => {
  e.preventDefault(); if (lost) return; lost = true; sound.drive({}, false); const n = lighter(); say3d(n > 4 ? 'Your device keeps stopping the 3D picture. ' + HELP : 'Your device stopped the 3D picture. It’s coming back with lighter graphics.'); again(); if (n > 4) return;
  const go = () => location.reload(); view.addEventListener('webglcontextrestored', () => setTimeout(go, 300)); setTimeout(go, 3500);
});
const scene = new T.Scene(), camera = new T.PerspectiveCamera(62, 1, .25, 5200), sky = makeSky(gfx.renderer, scene), fx = makeFx(scene), pilot = makePilot(gfx);
const beam = new T.SpotLight('#fff1d6', 0, 110, .54, 1, .75); scene.add(beam, beam.target);
sky.sun.shadow.bias = -.0004; sky.sun.shadow.normalBias = .05;
let auto = typeof saved.auto === 'number' ? clamp(saved.auto, 0, 3) : Math.min(2, gfx.best), set = null;
const index = () => saved.level === 'auto' ? auto : saved.level === 'custom' ? NAMES.indexOf(saved.from || 'medium') : NAMES.indexOf(saved.level);
const wanted = () => ({ ...LEVELS[NAMES[Math.max(0, index())]], ...(saved.level === 'custom' ? saved.fine : {}) });
function applyGfx() {
  const old = set; set = wanted();
  const s = sky.sun; s.castShadow = set.shadows > 0; gfx.renderer.shadowMap.enabled = true;
  if (!old || old.shadows !== set.shadows) { const px = [512, 1024, 2048, 4096][set.shadows], r = [40, 46, 62, 74][set.shadows]; s.shadow.mapSize.set(px, px); s.shadow.map?.dispose(); s.shadow.map = null; Object.assign(s.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 420 }); s.shadow.camera.updateProjectionMatrix(); }
  if (!old || old.view !== set.view) { sky.detail(set.view); world?.view(set.view); }
  fit();
}
function fit() { const w = innerWidth, h = innerHeight; gfx.size(w, h, set); camera.aspect = w / h; camera.updateProjectionMatrix(); fx.tall(view.height / (2 * Math.tan(camera.fov * Math.PI / 360)) * 1.15); }
addEventListener('resize', () => set && fit());

// ---------- the track and its hour ----------
let t = null, world = null, built = null, hourNow = 12, minuteTimer = 0;
let rules = PLAIN, seed = 1, cond = { rain: 0, wet: 0, mist: 0 }, shownSky = '';
let course = null; const where = () => course || saved.track;   // course: the track of an event, which isn't the one picked in the menu
const snowy = id => defOf(id)?.land === 'aurora' || id === 'aurora', hourFor = () => HOUR[rules.hour] ?? hourSet(), hourSet = () => saved.hour === 'track' ? defOf(where()).hour : saved.hour === 'live' ? new Date().getHours() + new Date().getMinutes() / 60 : Number(saved.hour);
// The weather this moment. The sky is only redrawn when it has changed enough to see, as its reflections take a moment.
function weather(dt = 0) {
  const at = state === 'menu' ? (rules.weather === 'change' ? 0 : 1) : time / 1000; cond = weatherAt(rules, state === 'menu' ? 1 : seed, at, laps * t.length / 46);
  t.now.wet = cond.wet; shared.uWet.value = cond.wet; const key = Math.round(cond.rain * 7) + '/' + cond.mist; if (key !== shownSky) light(); void dt;
}
function light() { hourNow = hourFor(); shownSky = Math.round(cond.rain * 7) + '/' + cond.mist; sky.set(hourNow, world.look, Math.round(cond.rain * 7) / 7, cond.mist); shared.uSunDir.value.copy(sky.dir); shared.uSunGlow.value.copy(sky.U.sunCol.value).multiplyScalar(sky.U.day.value * .55); beam.intensity = sky.night > .35 ? 180 * (1 + cond.wet * .6) * sky.night * (hourNow > 7 && hourNow < 18.5 ? .4 : 1) : 0; }
const rest = () => new Promise(r => setTimeout(r, 30));
let loading = Promise.resolve(); const loadTrack = () => loading = loading.catch(() => {}).then(loadNow);   // one at a time
async function loadNow() {
  const key = where() + set.scenery; if (built === key) { light(); return; }
  $('#load').classList.remove('off'); const bar = v => { $('#load i').style.transform = `scaleX(${v})`; }; bar(.1); await rest();
  if (world) { world.dispose(); for (const m of signs) { m.geometry.dispose(); m.material.map.dispose(); m.material.dispose(); } signs = []; }
  t = buildTrack(where()); bar(.3); await rest();
  world = buildWorld(t, set.scenery); world.view(set.view); scene.add(world.group); bar(.75); await rest();
  paintSigns(); light(); drawMap(); built = key; fx.clear(); bar(.9); await rest();
  await gfx.warm(scene, camera, v => bar(.75 + v * .25)); if (lost) return new Promise(() => {});
  bar(1); await rest(); pilot.pause(); $('#load').classList.add('off');
}
// Boards beside the road and over the line, written in the site's own font
let signs = [];
function paintSigns() {
  const board = (words, w, h, back, ink, wide, tall) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = back; x.fillRect(0, 0, w, h); x.fillStyle = '#ffffff18'; x.beginPath(); x.moveTo(0, 0); x.lineTo(w * .4, 0); x.lineTo(w * .22, h); x.lineTo(0, h); x.fill(); x.fillStyle = ink; let px = Math.floor(h * .62 / 8) * 8; x.textAlign = 'center'; x.textBaseline = 'middle'; do x.font = `${px}px "NEO Pixel 8"`; while (x.measureText(words).width > w * .92 && (px -= 8) > 8); x.fillText(words, w / 2, h / 2 + px * .04);
    const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; const m = new T.Mesh(new T.PlaneGeometry(wide, tall), new T.MeshStandardMaterial({ map, roughness: .5, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: .12, side: T.FrontSide })); signs.push(m); world.group.add(m); return m; };
  const s = world.group.userData.sign; for (const f of [1, -1]) { const m = board(f > 0 ? 'NEO RACING' : 'NEORAGDOLL.CO.UK', 1024, 96, '#14161f', '#ffffff', s.wide, 1.45); m.position.set(s.x - Math.sin(s.h) * .53 * f, s.y, s.z - Math.cos(s.h) * .53 * f); m.rotation.y = s.h + (f > 0 ? Math.PI : 0); }
  const ads = [['NEO', '#ff3346', '#fff'], ['CAPED CAT', '#2a1a44', '#ffd84d'], ['KRILLION', '#0c2f52', '#ff7a7a'], ['NEO CLIPS', '#111522', '#ff5a4a'], ['DEEP MINER', '#3b2a1c', '#7fe3ff'], ['NEO LAUNCHER', '#1c4a24', '#fff']];
  world.group.userData.boards.forEach((b, i) => { const [w, back, ink] = ads[i % ads.length], m = board(w, 512, 128, back, ink, 8.4, 2.1); m.position.set(b.x, b.y, b.z); const to = place(t, b.n - 22, 0); m.rotation.y = Math.atan2(to.x - b.x, to.z - b.z) * 1; const k = board('', 16, 16, '#22252e', '#fff', 8.4, 2.1); k.position.copy(m.position); k.rotation.y = m.rotation.y + Math.PI; });
}

// ---------- cars ----------
let cars = [], models = [], shadows = [], drivers = [], me = null, ghost = null, ghostModel = null, ghostData = null;
function clearCars() { for (const m of models) m.dispose(); shadows.forEach(s => { s.geometry.dispose(); s.material.dispose(); s.removeFromParent(); }); ghostModel?.dispose(); models = []; shadows = []; cars = []; drivers = []; ghostModel = null; $('#tags').replaceChildren(); }
function addCar(at, lat, paint, look) { const c = makeCar(t, at, lat), m = makeModel(paint, { shine: set.shine, look }), s = fx.shadow(); c.electric = look?.car === 'i3'; c.was = { x: c.x, y: c.y, z: c.z, h: c.h }; m.root.add(s); scene.add(m.root); cars.push(c); models.push(m); shadows.push(s); return c; }

// ---------- a race ----------
let state = 'load', mode = 'race', time = 0, count = 0, laps = 3, lapStart = 0, lapTimes = [], lapNo = 0, finish = [], record = [], ticks = 0, lapTicks = 0, token = null, chase = null, given = 0, wrong = 0, fresh = null, over = 0, clean = true, race = null, cup = null, ev = null, slip = null, strip = null, tape = null, paid = 0;   // cup: a race of the career. race: an online one, { at, info, racers }
const board = () => mode === 'drift' ? 'drift-' + t.id : /^d\d/.test(t.id) ? 'daily-' + t.id.slice(1) : 'race-' + t.id;
async function api(data, query = '') {
  let r; try { r = await fetch('/api/games' + query, data && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }); } catch { throw Error('Can’t reach the leaderboard. Check your internet.'); }
  const out = await r.json().catch(() => ({})); if (!r.ok) throw Error(out.error || 'The leaderboard isn’t working right now.'); return out;
}
// How long the ghost took to reach each bit of road, for the gap on screen
function studyGhost(text, ms) { const g = text && readGhost(text); if (!g) return null; const reach = new Float32Array(t.n + 1).fill(-1), p = {}, w = { at: 0 }; let near = -1, far = 0; for (let k = 0; k < g.n; k++) { g.at(k, p); locate(t, p.x, p.z, near, w, 20); let d = near < 0 ? 0 : w.at - near; if (d > t.n / 2) d -= t.n; if (d < -t.n / 2) d += t.n; near = w.at; far += d; const i = Math.round(far); if (i >= 0 && i <= t.n && reach[i] < 0) reach[i] = k * EVERY * DT * 1000; } let last = 0; for (let i = 0; i <= t.n; i++) { if (reach[i] < 0) { let j = i; while (j <= t.n && reach[j] < 0) j++; reach[i] = j <= t.n ? mix(last, reach[j], 1 / (j - i + 1)) : ms; } last = reach[i]; } return { g, reach, ms }; }
async function begin(kind = saved.mode, online = null, event = null) {
  mode = kind; race = online; cup = event?.kind ? null : event; ev = event?.kind ? event : null; paid = 0; course = event?.track || null; if (race) saved.track = race.info.track; slip = mode === 'drift' ? makeDrift() : null; strip = null; root.classList.toggle('drag', mode === 'drag'); state = 'load'; menu(); sound.wake(); await loadTrack(); if (race !== online) return; clearCars(); fx.clear();
  rules = ev ? tidy(ev.rules) : mode === 'trial' ? PLAIN : tidy(race ? race.info.rules : cup ? cup.rules : saved.rules); seed = race ? race.info.seed : ev?.seed ?? Math.floor(Math.random() * 1e4); time = 0; lapTimes = []; lapNo = 0; finish = []; ticks = 0; record = []; lapTicks = 0; token = null; ghostData = null; chase = null; fresh = null; wrong = 0; over = 0; laps = race ? race.info.laps : event ? event.laps : saved.laps; for (const k in held) held[k] = 0; wheel = 0; clean = true;
  if (race) {
    race.racers.forEach((p, i) => { const c = addCar(-3 - i * 4, i % 2 ? -2.6 : 2.6, p.k, p.look); drivers.push(makeDriver(.92, 0, 0)); Object.assign(c, p); if (p.id === rooms.net.id) me = c; else { c.tag = el('div', '', p.name); c.tag.style.setProperty('--k', p.k); $('#tags').append(c.tag); } });
  } else if (mode === 'race') {
    const L = cup ? { skill: CUPS[saved.career.cup].skill, wait: .0003 } : LEVEL[saved.rivals], F = cup ? FIELD : RIVALS, theirs = rivalSpec(cup ? CUPS[saved.career.cup].parts : average(saved.garage) * .75);
    F.forEach(([, k], i) => { addCar(-3 - i * 4, i % 2 ? -2.6 : 2.6, k, cup && !i ? { car: 'arrow', finish: 'matte', stripe: '#111318', rims: '#b7ff2a' } : { car: DRIVES[F[i][0]] }).spec = theirs; drivers.push(makeDriver(L.skill * (1.012 - i * .014), [(-.9), .8, 0, -.4, .5][i], L.wait)); });
    me = addCar(-3 - 5 * 4, -2.6, myPaint(), mine()); drivers.push(makeDriver(.92, 0, 0)); cars.forEach((c, i) => { c.name = F[i]?.[0] || 'You'; c.k = F[i]?.[1] || myPaint(); });
  } else if (mode === 'drag') {
    const R = STRIP[ev.round], theirs = { ...rivalSpec(Math.min(4, R.parts + average(saved.garage) * .5)) }; for (const [q, v] of Object.entries(CARS[R.car].add)) theirs[q] += v;
    const him = addCar(-1, 2.8, R.k, { car: R.car, ...(R.name === 'Vex' && { finish: 'matte', stripe: '#111318', rims: '#b7ff2a' }) }); him.name = R.name; him.k = R.k; me = addCar(-1, -2.8, myPaint(), mine()); me.name = 'You'; me.k = myPaint(); drivers.push(null, null);
    strip = { him, theirs: makeDrag(theirs), mine: makeDrag(specOf(saved.garage)), round: ev.round, skill: R.skill };
  } else if (mode === 'drift') {
    me = addCar(-3, 0, myPaint(), mine()); me.k = myPaint(); me.name = 'You'; drivers.push(makeDriver(.92, 0, 0)); api({ action: 'start', board: board() }).then(r => { token = r.token; }, () => {});
  } else {
    me = addCar(-48, 0, myPaint(), mine()); me.k = myPaint(); me.name = 'You'; me.boost = .35; drivers.push(makeDriver(.92, 0, 0));
    if (!/^[mc]/.test(t.id) || TRACKS[t.id]) api({ action: 'start', board: board() }).then(r => { token = r.token; }, () => {});
    const duel = ev?.duel, own1 = saved.ghost[t.id] && studyGhost(saved.ghost[t.id], saved.best[t.id]); if (duel) ghostData = studyGhost(duel.ghost, duel.score); else if (saved.chase === "mine") ghostData = own1;
    if (!duel && saved.chase === 'top') api(null, `?board=${board()}&ghost=1`).then(r => { if (state !== 'menu' && r.ghost) { ghostData = studyGhost(r.ghost, r.score); note(`Chasing ${r.name}, ${clock(r.score)}`); } else note('Nobody has a ghost here yet. Be the first!'); }, e => note(e.message));
    ghostModel = makeModel('#fff', { ghost: true, look: duel ? { car: duel.car } : mine() }); ghostModel.root.visible = false; scene.add(ghostModel.root);
  }
  if (mode === 'race' && (!race || rules.own)) me.spec = specOf(saved.garage);   // time trials and equal rooms: the standard car for everyone
  t.now = { wet: 0, wear: rules.wear ? 1 : 0, pits: mode === 'race' && (rules.wear || rules.weather === 'change'), laps }; state = 'count'; weather();
  if (mode === 'trial' && ev?.kind === 'daily') ev.goals = lapGoals(target(t, rules.weather === 'rain' ? .92 : 1));
  for (const c of cars) c.tyre = c.next = c === me && !race && !cup && !ev && saved.rules.tyre !== 'auto' ? saved.rules.tyre : mode === 'trial' && !ev ? 'medium' : fits(cond.wet, rules.wear ? laps : 1);
  $('#tyre').hidden = !t.now.pits; for (const k of ['warned', 'soaked']) me[k] = 0;
  root.classList.toggle('pedal', !!saved.pedal); $('#hud').hidden = false; $('#order').hidden = $('#place').hidden = mode !== 'race'; $('#lap').hidden = !!strip; $('#revs').hidden = !strip; placeCam(true); state = 'count'; count = race ? (race.at - rooms.net.now()) / 1000 : 3.6; given = 4; last = 0; pilot.pause(); view.focus?.(); hud(true);
  tape = makeTape(cars);
  if (mode === 'drag') note(pad.on ? `Hold ${named('rt')} so the needle sits in the green, then press ${named('a')} each time it turns green` : touching ? 'Hold Go so the needle sits in the green, then tap Shift each time it turns green' : 'Hold Up so the needle sits in the green, then press Space each time it turns green');
  else if (mode === 'drift') note(pad.on ? `Steer into a bend and hold ${named('a')}. Long slides score more, the barrier costs you the run` : touching ? 'Steer into a bend and hold Slide. Long slides score more, the barrier costs you the run' : 'Steer into a bend and hold Space. Long slides score more, the barrier costs you the run');
  else if (!saved.taught) { saved.taught = 1; save(); note(pad.on ? `${named('rt')} to go, ${named('lt')} to brake. Hold ${named('a')} in a bend to slide and fill your boost, ${named('b')} to use it.` : touching ? 'Left thumb steers. Hold Slide in a bend to fill your boost.' : 'Arrows or WASD to drive. Hold Space in a bend to slide and fill your boost, Shift to use it.'); }
}
const rolling = () => Math.min(42, sample(t, t.pace, mod(me.at, t.n)));   // a time trial starts on the move
function crossed(c) {   // over the line: a lap done
  const ms = time - lapStart;
  if (lapNo > 0) {
    lapTimes.push(ms);
    if (mode === 'trial') {
      const old = saved.best[t.id], best = ms >= defOf(t.id).fastest && (!old || ms < old);
      if (best && record.length > 30) { const g = packGhost(record); saved.best[t.id] = Math.round(ms); saved.ghost[t.id] = g; saved.bestAt = Date.now(); save(); fresh = { score: Math.round(ms), ghost: g }; if (!ev?.duel && (saved.chase === 'mine' || !ghostData)) ghostData = studyGhost(g, ms); if (ev?.duel && ms < ev.duel.score) ev.beat = Math.min(ev.beat || 1e9, ms); big(clock(ms), old ? 'New best lap' : 'Your first time'); sound.tune([660, 880, 1175]); } else { big(clock(ms), `Best ${clock(saved.best[t.id] || ms)}`); sound.beep(520, .15); }
    } else if (lapNo < laps) { sound.beep(660, .15); if (lapNo === laps - 1) big('Last lap'); }
  }
  lapNo++; lapStart = time; record = []; lapTicks = 0; void c;
}
function tick() {
  if (state !== 'count' && ticks % RATE === 0) tape.add(cars);
  for (const c of cars) Object.assign(c.was, { x: c.x, y: c.y, z: c.z, h: c.h });
  if (state === 'count') { if (strip) { steer(); held.shift = 0; rev(strip.mine, hands.gas); } return; }
  if (strip) return dragTick();
  if (ticks % 30 === 0) weather();
  time += DT * 1000; ticks++; if (state !== 'done') steer();
  if (mode === 'trial' && lapNo > 0) { if (lapTicks % EVERY === 0 && record.length < 5400) record.push(me.x, me.z, me.h); lapTicks++; }
  cars.forEach((c, i) => {
    if (race && c !== me) { if (c.net) { follow(t, c, c.net, time); c.gone = c.left || time - c.net.ms > 3000; } if (c.done && !finish.includes(c)) finish.push(c); return; }
    const before = c.far, ahead = (c.far - me.far) * t.gap, input = c === me && !c.done && !demo ? hands : think(t, c, drivers[i], cars, c === me ? 0 : ahead); if (c === me && typeof demo === 'function') demo(input, c, t);
    if (c.done && c !== me) input.gas = Math.min(input.gas, .55); step(t, c, input);
    const lap = Math.floor(c.far / t.n); if (c.lap === undefined) c.lap = -1;
    if (lap > c.lap) { c.lap = lap; void before; if (c === me) { if (!c.done) crossed(c); } if ((mode === 'race' || slip) && lap === laps && !c.done) { c.done = time; finish.push(c); if (c === me) ended(); } }
  });
  if (slip && !me.done) { const how = drift(slip, me, t.wide); if (how === 'kept') { const run = slip.best; void run; sound.beep(780, .12); } else if (how === 'lost') big('Lost it', 'You hit the barrier'); }
  for (let a = 0; a < cars.length; a++) for (let b = a + 1; b < cars.length; b++) {
    if (race && cars[a] !== me && cars[b] !== me || cars[a].gone || cars[b].gone) continue;   // online, everyone works out only their own bumps
    const o = race && (cars[a] === me ? cars[b] : cars[a]), kept = o && { x: o.x, z: o.z, vx: o.vx, vz: o.vz, spin: o.spin }, hard = bump(cars[a], cars[b]); if (o) Object.assign(o, kept);
    if (hard > 1.5 && (cars[a] === me || cars[b] === me)) { sound.bang(clamp(hard / 10, .2, 1)); fx.sparks((cars[a].x + cars[b].x) / 2, me.y, (cars[a].z + cars[b].z) / 2, me.vx, me.vz, 6); } }
}
// The drag strip: both cars keep their lane, all you do is go and change gear
function dragTick() {
  const { mine: a, theirs: b, him } = strip; if (ticks % 30 === 0) weather(); time += DT * 1000; ticks++; steer(); const tap = held.shift; held.shift = 0;   // a tap counts even if it came and went between two frames
  if (!a.off) { a.off = true; const how = launch(a); strip.said = how; strip.saidAt = time; big(how, ''); if (how === 'Wheelspin') me.spun = .9; }
  const how = me.done ? '' : pull(a, demo ? 1 : hands.gas, demo ? a.rpm > .9 : tap); if (how) { strip.said = how; strip.saidAt = time; sound.beep(how === 'Perfect' ? 990 : how === 'Good' ? 700 : 300, .1); if (how === 'Perfect') me.flash = .35; }
  if (!him.done) rival(b, strip.skill, time);
  for (const [c, d] of [[me, a], [him, b]]) {
    if (c.done) { d.v = Math.max(0, d.v - 15 * DT); d.s += d.v * DT; d.rpm = Math.max(.12, d.rpm - DT); } c.flash = Math.max(0, (c.flash || 0) - DT); c.spun = Math.max(0, (c.spun || 0) - DT);
    c.far = -1 + d.s / t.gap; const p = place(t, c.far, c.lat), at = c.far - Math.round(c.far); c.x = p.x + Math.sin(p.h) * at * t.gap; c.z = p.z + Math.cos(p.h) * at * t.gap; c.y = p.y; c.h = p.h; c.at = mod(c.far, t.n); c.i = mod(Math.round(c.far), t.n); c.speed = d.v; c.vx = Math.sin(p.h) * d.v; c.vz = Math.cos(p.h) * d.v; c.gas = c.done ? 0 : 1; c.brake = c.done && d.v > 0 ? 1 : 0; c.boosting = c.flash > 0; c.skid = c.spun > 0 ? 1 : 0;
    if (!c.done && d.s >= MILE) { c.done = time; c.trap = d.v; finish.push(c); if (c === me) ended(); }
  }
}
const NTH = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
function ended() { if (slip) { if (slip.run) { slip.total += Math.round(slip.run); slip.run = 0; } big(slip.total.toLocaleString('en-GB'), 'points'); sound.tune([523, 659, 784]); over = 2.6; return; } const at = ranks().indexOf(me) + 1; big(NTH[at - 1], at === 1 ? 'You win!' : 'Finished'); sound.tune(at === 1 ? [523, 659, 784, 1046] : [523, 659]); if (at === 1 && !race && !cup && !ev) { const k = t.id + saved.rivals; saved.wins[k] = (saved.wins[k] || 0) + 1; save(); } over = 3.2; }
const ranks = () => [...cars].sort((a, b) => (a.done || (a.left ? 2e12 : 1e12)) - (b.done || (b.left ? 2e12 : 1e12)) || b.far - a.far);

// ---------- hands on the wheel ----------
const held = {}, hands = { steer: 0, gas: 0, brake: 0, slide: false, boost: false }; let wheel = 0, touching = matchMedia('(pointer: coarse)').matches, demo = false;
root.classList.toggle('touching', touching);
const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', Space: 'slide', ShiftLeft: 'boost', ShiftRight: 'boost', KeyE: 'boost' };
function steer() {
  let s = (held.left ? 1 : 0) - (held.right ? 1 : 0) + wheel, gas = held.gas ? 1 : 0, brake = held.brake ? 1 : 0, slide = !!held.slide, boost = !!held.boost;
  if (pad.on) { s -= Math.sign(pad.x) * Math.abs(pad.x) ** 1.4 + (pad.has('right') ? 1 : 0) - (pad.has('left') ? 1 : 0); gas = Math.max(gas, pad.rt); brake = Math.max(brake, pad.lt); slide ||= pad.has('a') || pad.has('rb'); boost ||= pad.has('b') || pad.has('x'); shake(); }
  if (touching && !saved.pedal && !brake) gas = 1;
  if (strip && touching) gas = held.gas ? 1 : 0; hands.steer = clamp(s, -1, 1); if (saved.help ?? touching) hands.steer = help(t, me, hands.steer); hands.gas = gas; hands.brake = brake; hands.slide = slide; hands.boost = boost;
}
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input')) return; sound.wake();
  if (e.code === 'Escape' || e.code === 'KeyP') { if (race && leave) leave(); else if (state === 'race' || state === 'count') pause(); else if (leave) leave(); else if (state === 'pause') carryOn(); return; }
  if (e.code === 'KeyM' && !e.repeat) { saved.sound = !saved.sound; save(); sound.set(saved.sound); note(saved.sound ? 'Sound on' : 'Sound off'); return; }
  if (state !== 'race' && state !== 'count') return;
  if (touching && KEYS[e.code]) { touching = false; root.classList.remove('touching'); }
  if (KEYS[e.code]) { if (!strip || e.code !== 'Space') held[KEYS[e.code]] = 1; else if (!e.repeat) held.shift = 1; e.preventDefault(); }
  if (e.repeat) return; if (e.code === 'KeyR' && !strip && state === 'race' && !me.done) putBack(t, me); if (e.code === 'KeyC') nextCam(); if (e.code === 'KeyT') nextTyre();
});
addEventListener('keyup', e => { if (KEYS[e.code]) held[KEYS[e.code]] = 0; });
// A controller (gamepad.js reads it and walks through the menus). steer() above has the wheel and the pedals.
let shook = 0; function shake() { const now = performance.now(), c = me; if (now - shook < 90 || !c || state !== 'race') return; const bang = Math.min(1, c.hit * 1.4 || 0), hum = c.boosting ? .35 : c.rough > .2 && c.speed > 6 ? .3 : c.skid > .4 ? .18 : 0; if (bang < .15 && !hum) return; shook = now; pad.rumble(bang > .15 ? bang : hum * .6, Math.max(bang * .6, hum), bang > .15 ? 180 : 110); }
const reel = () => { const f = $('#film'); return f && !f.hidden && f.getClientRects().length ? f : null; };   // the buttons under a replay
controller({
  root: () => $('#over').classList.contains('on') ? $('#over') : reel(), back() { if (reel() && !$('#over').classList.contains('on')) [...reel().querySelectorAll('button')].find(b => /done|close/i.test(b.getAttribute('aria-label') || b.textContent))?.click(); else if (leave) leave(); else if (state === 'pause') carryOn(); }, pause: () => pause(),
  use() { sound.wake(); if (touching) { touching = false; root.classList.remove('touching'); } },
  play(n) { if (n === 'menu') { if (state === 'race' || state === 'count') pause(); } else if (n === 'a' && strip) held.shift = 1; else if (n === 'y') nextCam(); else if (n === 'lb') nextTyre(); else if (n === 'up' && !strip && state === 'race' && !me.done) putBack(t, me); },
  controls: () => strip ? [['rt', 'Go'], ['a', 'Next gear'], ['menu', 'Pause']] : [['stick', 'Steer'], ['rt', 'Go'], ['lt', 'Brake, reverse'], [['a', 'rb'], 'Slide'], [['b', 'x'], 'Boost'], ['y', 'Camera'], ['lb', 'Next tyres'], ['up', 'Back on the road'], ['menu', 'Pause']],
});
{ // The steering bar: how far the thumb is from where it landed. It follows the thumb if that runs past the end.
  const bar = $('#wheel'), knob = $('#wheel i'); let id = null, from = 0; const show = () => { knob.style.transform = `translateX(${-wheel * 84}px)`; };
  bar.addEventListener('pointerdown', e => { if (id !== null) return; e.preventDefault(); sound.wake(); id = e.pointerId; from = e.clientX; try { bar.setPointerCapture(id); } catch {} });
  bar.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const reach = 62; let d = e.clientX - from; if (Math.abs(d) > reach) { from = e.clientX - Math.sign(d) * reach; d = Math.sign(d) * reach; } const v = d / reach; wheel = -Math.sign(v) * Math.abs(v) ** 1.25; show(); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) bar.addEventListener(n, e => { if (e.pointerId === id) { id = null; wheel = 0; show(); } });
  for (const b of document.querySelectorAll('#pedals div')) { const k = b.dataset.k; b.addEventListener('pointerdown', e => { e.preventDefault(); sound.wake(); try { b.setPointerCapture(e.pointerId); } catch {} held[k] = 1; b.classList.add('on'); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => { if (k !== 'shift') held[k] = 0; b.classList.remove('on'); }); }
  for (const n of ['touchstart', 'touchmove', 'contextmenu', 'gesturestart', 'dblclick']) $('#hud').addEventListener(n, e => { if (!e.target.closest('button')) e.preventDefault(); }, { passive: false });
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !touching) { touching = true; root.classList.add('touching'); } sound.wake(); }, true);
  view.addEventListener('contextmenu', e => e.preventDefault());
}
$('#stop').innerHTML = ICON.stop; $('#cam').innerHTML = ICON.cam; $('#stop').addEventListener('click', () => pause()); $('#cam').addEventListener('click', nextCam);
$('#tyre').addEventListener('click', nextTyre);
function nextTyre() { if (!t.now.pits || me.pit) return; const k = Object.keys(TYRES); me.next = k[(k.indexOf(me.next) + 1) % k.length]; hud(true); }
function nextCam() { saved.cam = (saved.cam + 1) % 3; save(); placeCam(true); }
addEventListener('blur', () => { for (const k in held) held[k] = 0; if (state === 'race' && !race) pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (!race && (state === 'race' || state === 'count')) pause(); sound.drive({}, false); } });
addEventListener('neo-rest', () => { if (state === 'race' && !race) pause(); });

// ---------- the camera ----------
const cam = { x: 0, y: 0, z: 0, h: 0, fov: 62, shake: 0, lift: 0 };
function placeCam(now) { if (now) cam.snap = true; }
function moveCam(c, dt) {
  const kind = saved.cam, back = [6.5, 9, 0][kind], up = [2.4, 3.6, 0][kind], v = Math.max(0, c.speed);
  const drift = v > 8 ? clamp(Math.atan2(c.side, v), -.5, .5) * .5 : 0, want = c.h + drift; let d = (want - cam.h) % 6.28318; if (d > Math.PI) d -= 6.28318; if (d < -Math.PI) d += 6.28318;
  cam.h = cam.snap ? want : cam.h + d * (1 - Math.exp(-dt * 7.5)); const slope = c.tilt || 0; cam.lift = cam.snap ? slope : mix(cam.lift, slope, 1 - Math.exp(-dt * 5)); cam.snap = false; cam.shake = Math.max(c.hit * .5, cam.shake * Math.exp(-dt * 8)); const sh = cam.shake * .12 + (c.boosting ? .012 : 0) + c.rough * Math.min(1, v / 30) * .02, r = () => (Math.random() - .5) * sh * 2;
  const fx0 = Math.sin(cam.h), fz0 = Math.cos(cam.h);
  if (kind === 2) { camera.position.set(c.x + Math.sin(c.h) * .55, c.y + 1.12, c.z + Math.cos(c.h) * .55); camera.lookAt(c.x + Math.sin(c.h) * 20 + r(), c.y + .9 + cam.lift * 20 + r(), c.z + Math.cos(c.h) * 20); }
  else { const b = back + v * .012; camera.position.set(c.x - fx0 * b + r(), c.y + up - cam.lift * b * .8 + r(), c.z - fz0 * b + r()); const g = world.heightAt(camera.position.x, camera.position.z) + .5; if (camera.position.y < g && Math.abs(c.lat) > 0 && !t.bridge[c.i]) camera.position.y = Math.max(camera.position.y, Math.min(g, c.y + 5)); camera.lookAt(c.x + fx0 * 5, c.y + 1.05 + cam.lift * 5, c.z + fz0 * 5); }
  const f = (kind === 2 ? 74 : 60) + v * .17 + (c.boosting ? 9 : 0), tall = innerHeight > innerWidth ? 14 : 0; cam.fov = mix(cam.fov, f + tall, 1 - Math.exp(-dt * 4)); if (Math.abs(camera.fov - cam.fov) > .02) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
}
// Behind the menu: the camera goes round your car on the grid
function showroom(now, c) { const a = now * .00016 + 2.5, wide = innerWidth > innerHeight; camera.position.set(c.x + Math.sin(c.h + a) * 7.4, c.y + 1.45 + Math.sin(now * .0003) * .35, c.z + Math.cos(c.h + a) * 7.4); const side = wide ? 1.75 : 0, dx = camera.position.x - c.x, dz = camera.position.z - c.z, l = Math.hypot(dx, dz); camera.lookAt(c.x - dz / l * side, c.y + (wide ? .55 : -1), c.z + dx / l * side); if (camera.fov !== 50) { camera.fov = 50; camera.updateProjectionMatrix(); } }

// ---------- every frame ----------
let last = 0, acc = 0, lastDraw = 0, drawn = { h: 0 }; const lights = [], P = new T.Vector3();
function frame(now) {
  requestAnimationFrame(frame);
  if (lost || state === 'load' || !world || document.hidden) { last = 0; return; }
  const cap = Number(saved.cap); if (cap && now - lastDraw < 1000 / cap - 3) return;
  const raw = last ? now - last : 16.7, dt = Math.min(.1, raw / 1000); last = now; lastDraw = now;
  const ask = pilot.frame(raw, saved.level === 'auto', cap || (pilot.fps > 75 ? 60 : 0)); if (ask && saved.level === 'auto') tune(ask);
  const live = state === 'race' || state === 'count' || !!race && state === 'done';   // others race on behind your result
  if (state === 'replay') { play(dt); draw(now, dt * (film.on ? film.pace : 0), true); return; }
  if (live) {
    if (race) { const ms = rooms.net.now() - race.at; if (state === 'count') count = -ms / 1000 + dt; else time = ms - (acc + dt) * 1000; }
    if (state === 'count') { count -= dt; const n = Math.ceil(count); if (n < given && n <= 3) { given = n; if (n > 0) { big(String(n)); sound.beep(440, .18); } else { big('Go!'); sound.beep(880, .4); state = 'race'; if (mode === 'trial') { const v = rolling(); me.vx = Math.sin(me.h) * v; me.vz = Math.cos(me.h) * v; } } } }
    acc += dt; while (acc >= DT) { tick(); acc -= DT; }
    if (race && state !== 'count') rooms.tick(time, now);
    if (over > 0 && (over -= dt) <= 0) results();
  }
  draw(now, dt, live);
}
function tune(ask) {
  if (ask === 'less' && auto > 0) { pilot.fail(auto - 1); saved.most = auto - 1; auto--; gfx.setScale(1); }
  else if (ask === 'more' && auto < Math.min(3, pilot.ceiling, saved.most ?? 3) && state !== 'race' && auto <= gfx.best) auto++; else return;   // going up only between races, as it takes a moment
  saved.auto = auto; save(); applyGfx(); pilot.pause();
}
function draw(now, dt, live) {
  const f = live && state !== 'count' ? acc / DT : 1, night = sky.night, time = now / 1000; lights.length = 0;
  cars.forEach((c, i) => {
    const w = c.was, o = models[i]; let dh = c.h - w.h; if (dh > Math.PI) dh -= 6.28318; if (dh < -Math.PI) dh += 6.28318;
    const s = Object.assign(c.see ||= {}, c, { x: mix(w.x, c.x, f), y: mix(w.y, c.y, f), z: mix(w.z, c.z, f), h: w.h + dh * f, see: null, was: null }); s.tilt = c.air ? (c.tilt || 0) * .98 : sample(t, t.slope, c.at) * Math.cos(c.h - t.h[c.i]); c.tilt = s.tilt;
    o.show(s, live || state === 'menu' ? dt : 0, s.tilt, night, time); o.root.visible = !c.gone && !(c === me && saved.cam === 2 && state !== 'menu' && state !== 'replay');
    const L = world.lampAt(c.at, c.lat) * night; o.paint.emissive.set(c.k || myPaint()).multiplyScalar(L * .16);
    shadows[i].material.opacity = clamp(.8 - (c.y - s.y) * .3, 0, .8) * (set.shadows ? .55 : 1);
    if (live && !c.gone) {
      const fx0 = Math.sin(s.h), fz0 = Math.cos(s.h); fx.mark(i, s, c.rough > .5 || c.air ? 0 : c.skid > .15 ? .25 + c.skid * .45 : 0);
      if ((state === 'race' || state === 'replay') && Math.random() < dt * 60 * .7) { const x = s.x - fx0 * 1.5 + fz0 * (Math.random() - .5) * 1.7, z = s.z - fz0 * 1.5 - fx0 * (Math.random() - .5) * 1.7; if (c.skid > .3) fx.puff(x, s.y + .15, z, .55, [.85, .87, .9], .2 * c.skid + .06, 1.1, c.vx * .25, c.vz * .25); if (c.rough > .4 && c.speed > 9) fx.puff(x, s.y + .15, z, .5, t.land === 'pine' ? t.dirt ? [.45, .35, .25] : [.42, .38, .24] : t.land === 'canyon' ? [.72, .45, .28] : [.95, .97, 1], .3, .9, c.vx * .2, c.vz * .2); }
      if (cond.wet > .15 && c.speed > 12 && !snowy(t.id) && Math.abs(c.far - me.far) * t.gap < 200 && Math.random() < dt * 60 * (.35 + c.wetness)) { const x = s.x - fx0 * 2 + fz0 * (Math.random() - .5) * 1.9, z = s.z - fz0 * 2 - fx0 * (Math.random() - .5) * 1.9; fx.puff(x, s.y + .3, z, .6 + c.wetness * .5, [.72, .77, .82], (.07 + c.wetness * .16) * Math.min(1, c.speed / 40) * cond.wet, .7, c.vx * .45, c.vz * .45); }
      if (c.hit > .25 && !c.rang) { c.rang = 1; const n = Math.sign(c.lat); fx.sparks(s.x + t.sx[c.i] * n, s.y, s.z + t.sz[c.i] * n, c.vx, c.vz, 4 + c.hit * 14 | 0); if (c === me) sound.bang(c.hit); } else if (c.hit < .1) c.rang = 0;
    }
    const near = !c.gone && Math.abs(c.far - me.far) * t.gap < 420; if (near && c !== me || c === me && (saved.cam !== 2 || state === 'replay')) {
      const fx0 = Math.sin(s.h), fz0 = Math.cos(s.h), spot = (a, b, h, size, r, g, bl, al) => lights.push({ x: s.x + fx0 * a + fz0 * b, y: s.y + h + s.tilt * a, z: s.z + fz0 * a - fx0 * b, size, r, g, b: bl, a: al * (set.glow ? .45 : 1) }), br = c.brake > .1 ? 1 : 0, facing = (camera.position.x - s.x) * fx0 + (camera.position.z - s.z) * fz0;
      if (facing > 0 ? night > .3 : night > .3 || br) for (const b of [.72, -.72]) facing > 0 ? spot(2.2, b, .56, 2.2, 1.6, 1.5, 1.3, night * .5) : spot(-2.32, b, .77, br ? 1.5 : 1, 2.4, .12, .14, .22 + br * .42);
      if (c.boosting) spot(-2.7, 0, .4, 1.9, .5, 1.3, 2.4, .55);
    }
  });
  const c = state === 'replay' ? cars[film.who].see : me?.see || me;
  if (c) {
    if (state === 'menu') showroom(now, c); else if (state === 'replay') filmCam(dt); else moveCam(c, dt);
    if (ghostModel) { const g = ghostData, on = g && lapNo > 0 && state !== 'menu' && state !== 'replay'; ghostModel.root.visible = !!on; if (on) { const p = g.g.at((time0() / 1000 / DT) / EVERY, drawn), i = Math.round(sampleAt(p.x, p.z)); drawn.y = t.y[mod(i, t.n)]; drawn.speed = 40; if (drawn.done || Math.hypot(p.x - c.x, p.z - c.z) < 1.5) ghostModel.root.visible = false; ghostModel.show(drawn, dt, t.slope[mod(i, t.n)], night, time); } }
    const s = sky.sun, r = [40, 46, 62, 74][set.shadows], ahead = state === 'menu' ? 0 : r * .62, texel = r * 2 / s.shadow.mapSize.x; P.set(c.x + Math.sin(c.h) * ahead, c.y, c.z + Math.cos(c.h) * ahead);
    // moved in whole shadow pixels, so edges don't shimmer
    s.target.position.copy(P); s.position.copy(P).addScaledVector(sky.dir, 200); s.updateMatrixWorld(); s.target.updateMatrixWorld(); s.shadow.camera.position.copy(s.position); s.shadow.camera.lookAt(P); s.shadow.camera.updateMatrixWorld(); { const q = P.clone().applyMatrix4(new T.Matrix4().copy(s.shadow.camera.matrixWorld).setPosition(0, 0, 0).invert()), d = new T.Vector3(Math.round(q.x / texel) * texel - q.x, Math.round(q.y / texel) * texel - q.y, 0).applyMatrix4(new T.Matrix4().copy(s.shadow.camera.matrixWorld).setPosition(0, 0, 0)); s.position.add(d); s.target.position.add(d); }
    if (beam.intensity) { beam.position.set(c.x + Math.sin(c.h) * 1.9, c.y + .85, c.z + Math.cos(c.h) * 1.9); beam.target.position.set(c.x + Math.sin(c.h) * 24, c.y + .1 + (c.tilt || 0) * 24, c.z + Math.cos(c.h) * 24); }
  }
  if (race) nameTags();
  if (night > .3) for (const g of world.glows) { const d = Math.hypot(g.x - camera.position.x, g.z - camera.position.z); if (d < 380) lights.push({ x: g.x, y: g.y, z: g.z, size: g.size, r: shared.uLampCol.value.r * 2, g: shared.uLampCol.value.g * 2, b: shared.uLampCol.value.b * 2, a: night * .42 }); }
  for (const b of world.group.userData.balloons || []) b.position.y = b.userData.balloon + Math.sin(time * .3 + b.position.x) * 2;
  if (saved.hour === 'live' && now - minuteTimer > 60000) { minuteTimer = now; light(); }
  sky.dome.position.copy(camera.position); sky.U.time.value = time; world.update(camera.position, night, time);
  fx.rain(snowy(t.id) ? 0 : cond.rain, [.35, .55, .8, 1][set.scenery], camera.position, ...(live && state !== 'count' && me ? [me.vx, me.vz] : [0, 0]), time, mix(1, .3, night)); sound.rain(live && !snowy(t.id) ? cond.rain : 0);
  fx.update(live || state === 'menu' ? dt : 0, camera.position, lights, t.land === 'aurora' && (set.scenery > 0 || cond.rain > .1), mix(.95, .3, night), snowy(t.id) ? cond.rain : 0);
  gfx.render(scene, camera, state === 'race' && me ? clamp((me.speed - 48) / 30, 0, 1) + (me.boosting ? .7 : 0) : 0);
  if (me) sound.drive(state === 'replay' ? { ...cars[film.who], speed: cars[film.who].speed * film.pace } : me, saved.sound && live && state !== 'done'); if (live && state !== 'replay') hud();
  if (saved.fps) { const x = $('#fps'), s = `${pilot.fps} fps, ${set === null ? '' : NAMES[Math.max(0, index())]}, ${view.width} x ${view.height}`; x.hidden = false; if (x.textContent !== s) x.textContent = s; } else $('#fps').hidden = true;
}
// Names over the other cars, smaller the further they are
function nameTags() {
  camera.updateMatrixWorld(); for (const c of cars) if (c.tag) { const s = c.see, d = Math.hypot(s.x - camera.position.x, s.z - camera.position.z), on = !c.gone && d < 160 && P.set(s.x, s.y + 1.75, s.z).project(camera).z < 1 && Math.abs(P.x) < 1.1; c.tag.hidden = !on; if (on) { c.tag.style.transform = `translate(${((P.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - P.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`; c.tag.style.opacity = clamp(1.6 - d / 100, .25, 1).toFixed(2); } }
}
const time0 = () => time - lapStart + (state === 'race' ? acc * 1000 : 0), ghostSpot = { at: 0, i: 0 }; let ghostNear = -1;
function sampleAt(x, z) { locate(t, x, z, ghostNear, ghostSpot, 30); ghostNear = ghostSpot.at; if ((t.x[ghostSpot.i] - x) ** 2 + (t.z[ghostSpot.i] - z) ** 2 > 900) ghostNear = -1; return ghostSpot.at; }

// ---------- the replay ----------
const film = { at: 0, on: true, pace: 1, who: 0, view: 'film', crew: null, kept: null };
function replay() {
  film.kept = { time, cars: cars.map(c => ({ ...c })) }; Object.assign(film, { at: 0, on: true, pace: 1, who: cars.indexOf(me), view: 'film', crew: makeCrew(t, world.heightAt) }); state = 'replay'; fx.clear(); root.classList.add('film'); $('#hud').hidden = true; $('#big').classList.remove('pop');
  const bar = $('#film'), range = el('input'), b = (text, f, label) => { const x = button(text, 'quiet', () => f(x), label); return x; }, names = { film: 'Film', chase: 'Chase', car: 'Bonnet' };
  range.type = 'range'; range.min = 0; range.max = tape.secs; range.step = .05; range.value = 0; range.setAttribute('aria-label', 'Where in the race'); range.addEventListener('input', () => { film.at = Number(range.value); film.crew.cut(); fx.clear(); cam.snap = true; film.moved = true; }); film.range = range;
  const go = b('Pause', () => { if (film.at >= tape.secs) film.at = 0; film.on = !film.on; go.textContent = film.on ? 'Pause' : 'Play'; }); film.go = go;
  const who = b(cars[film.who].name, x => { do film.who = (film.who + 1) % cars.length; while (cars[film.who].gone); x.textContent = cars[film.who].name; film.crew.cut(); cam.snap = true; }, 'Follow another car');
  bar.replaceChildren(range, go, b('Speed 1x', x => { film.pace = { 1: .5, .5: .25, .25: 2, 2: 1 }[film.pace]; x.textContent = `Speed ${film.pace}x`; }), b('Film', x => { film.view = { film: 'chase', chase: 'car', car: 'film' }[film.view]; x.textContent = names[film.view]; film.crew.cut(); cam.snap = true; }, 'Change the camera'), ...(cars.length > 1 ? [who] : []), b('Done', endReplay)); bar.hidden = false; menu(); leave = endReplay; last = 0; pilot.pause();
}
function endReplay() { $('#film').hidden = true; root.classList.remove('film'); film.kept.cars.forEach((c, i) => Object.assign(cars[i], c)); time = film.kept.time; fx.clear(); $('#hud').hidden = false; cam.snap = true; results(); }
function play(dt) {
  if (film.on) film.at += dt * film.pace; if (film.at >= tape.secs && film.on) { film.at = tape.secs; film.on = false; film.go.textContent = 'Again'; }
  cars.forEach((c, i) => { const w = tape.pose(t, i, film.at, c); w.was.x = c.x; w.was.y = c.y; w.was.z = c.z; w.was.h = c.h; }); if (film.on) film.range.value = film.at; acc = 0;
  if (Math.abs(time - film.at * 1000) > 250) { time = film.at * 1000; weather(); }
}
function filmCam(dt) {
  const c = cars[film.who].see; if (film.view !== 'film') { const was = saved.cam; saved.cam = film.view === 'car' ? 2 : 0; models[film.who].root.visible = film.view !== 'car'; moveCam(c, dt); saved.cam = was; return; }
  const e = film.crew.film(c, film.at, dt); camera.position.set(e.x, e.y, e.z); camera.lookAt(e.tx, e.ty, e.tz); const f = innerHeight > innerWidth ? Math.min(80, e.fov * 1.4) : e.fov; if (Math.abs(camera.fov - f) > .02) { camera.fov = f; camera.updateProjectionMatrix(); }
}

// ---------- links to share ----------
const linkTo = code => `${location.hostname === 'localhost' ? location.origin : 'https://neoragdoll.co.uk'}/race/${code}`;
async function sendLink(thing, words, b) {   // keeps it on the server, then opens the share sheet or copies the link
  b.disabled = true; const old = b.textContent; b.textContent = 'Making a link...'; let url;
  try { const r = await fetch('/api/race', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...thing, name: saved.name || '' }) }), out = await r.json().catch(() => ({})); if (!r.ok) throw Error(out.error || 'Sharing isn’t working right now.'); url = linkTo(out.code); } catch (e) { note(e instanceof TypeError ? 'Can’t reach the server. Check your internet.' : e.message); b.disabled = false; b.textContent = old; return; }
  b.disabled = false; b.textContent = 'Share the link'; const row = el('p', 'mid hint link', url.replace('https://', '')); if (!b.nextSibling?.classList?.contains('link')) b.after(row); else b.nextSibling.textContent = row.textContent;
  const copy = async () => { try { await navigator.clipboard.writeText(url); note('Link copied'); } catch { note('Hold the link below the button to copy it'); } };
  const fresh1 = b.cloneNode(true); b.replaceWith(fresh1); fresh1.addEventListener('click', async () => { if (touching && navigator.share) { try { await navigator.share({ title: 'NEO Racing', text: words, url }); } catch (e) { if (e.name !== 'AbortError') copy(); } } else copy(); }); copy(); return url;
}
const challenge = () => { const g = saved.ghost[t.id], ms = saved.best[t.id]; if (!g || !ms) return null; if (t.id[0] === 'm') return el('p', 'mid hint', 'Share the track first, then you can challenge friends on it.'); const b = button('Challenge a friend', 'quiet', () => sendLink({ kind: 'ghost', track: t.id, score: ms, ghost: g, car: mine().car, paint: myPaint() }, `Beat my ${clock(ms)} on ${defOf(t.id).name} in NEO Racing`, b)); return b; };
async function opened(code) {   // somebody's link
  let d; try { const r = await fetch('/api/race?code=' + encodeURIComponent(code)); d = await r.json(); if (!r.ok) throw Error(d.error); const good = cleanShare(d); if (!good) throw Error('That link isn’t right.'); d = { ...good, name: String(d.name || 'A friend').slice(0, 16), code }; } catch (e) { note(e instanceof TypeError ? 'Can’t reach the server. Check your internet.' : e.message); return; }
  if (d.kind === 'ghost') return duelBox(d);
  if (check(d.points, d.wide)) return note('That track can’t be driven.'); trackBox({ ...d, id: define('c' + d.code, d), theirs: true });
}
async function duelBox(d) {
  if (d.track[0] === 'c' && d.track.length === 8 && !defOf(d.track)) try { const x = await (await fetch('/api/race?code=' + d.track.slice(1))).json(), good = cleanShare(x); if (good?.kind === 'track' && !check(good.points, good.wide)) define(d.track, { ...good, name: x.name }); } catch {}
  if (/^d\d/.test(d.track)) daily(d.track.slice(1)); const D = defOf(d.track); if (!D) return note('That track isn’t here any more.'); if (where() !== d.track) { course = d.track; return home(() => duelBox(d)); }
  const pic = el('canvas', 'pic'); outline(pic, d.track, 200, 150, 5, '#ffffff', '#0000');
  menu('home', head(`${d.name} challenges you`, homeBox), pic, el('p', 'mid', D.name), el('p', 'sum', clock(d.score)), el('p', 'mid hint', 'Race against the ghost of this lap. Lap after lap, until you beat it.'), button('Race the ghost', 'go', () => begin('trial', null, { kind: 'duel', track: d.track, laps: 0, rules: D.rules || PLAIN, seed: D.seed, duel: d }))); leave = homeBox;
}
// ---------- your own tracks ----------
saved.tracks = (Array.isArray(saved.tracks) ? saved.tracks : []).filter(d => { const good = cleanShare({ ...d, kind: 'track' }); return good && /^[mc]\w+$/.test(d.id) && !check(good.points, good.wide); }); for (const d of saved.tracks) define(d.id, d);
function myTracks() {
  const list = el('div', 'rows mine'); for (const d of saved.tracks) { const b = button('', '', () => trackBox(d)), c = el('canvas'); outline(c, d.id, 88, 72, 4, '#ffffff', '#0000'); b.append(c, el('b', '', d.title), el('span', '', `${{ pine: 'Pine', canyon: 'Canyon', aurora: 'Snow' }[d.land]}, ${d.dirt ? 'dirt' : 'tarmac'}${d.name && d.id[0] === 'c' ? `, by ${d.name}` : ''}`)); list.append(b); }
  menu('home', head('Your tracks', homeBox), saved.tracks.length ? list : el('p', 'hint', 'Draw a loop with your finger and drive it a moment later. You can send it to friends as a link.'), button('Draw a new track', 'go', () => editor())); leave = homeBox;
}
function trackBox(d) {
  if (where() !== d.id || built !== d.id + set.scenery) { course = d.id; return void home(() => trackBox(d)); }
  const kept = saved.tracks.some(x => x.id === d.id), back = () => { course = null; void home(kept ? () => myTracks() : homeBox); }, pic = el('canvas', 'pic'), row = el('div', 'row'), row2 = el('div', 'row'); outline(pic, d.id, 200, 150, 5, '#ffffff', '#0000');
  const go = kind => begin(kind, null, { kind: 'own', track: d.id, laps: saved.laps, rules: kind === 'race' ? saved.rules : PLAIN, own: d });
  const share = button('Share the track', 'quiet', async () => { const url = await sendLink({ ...d, kind: 'track' }, `Drive my track ${d.title} in NEO Racing`, share); if (!url || !kept || d.theirs || d.id[0] === 'c') return; const old = d.id; d.id = 'c' + url.split('/').pop(); d.name ||= saved.name || ''; define(d.id, d); for (const k of ['best', 'ghost']) if (saved[k][old]) { saved[k][d.id] = saved[k][old]; delete saved[k][old]; } course = d.id; t.id = d.id; built = d.id + set.scenery; save(); });
  row.append(button('Race', 'go', () => go('race')), button('Time trial', 'go net', () => go('trial'))); row.className = 'row two';
  if (kept) row2.append(button('Change it', 'quiet', () => editor(d)), button('Delete', 'quiet', () => { if (!confirm(`Delete ${d.title}?`)) return; saved.tracks = saved.tracks.filter(x => x !== d); save(); back(); }));
  else row2.append(button('Keep this track', 'quiet', () => { const { theirs, code, ...keep } = d; void theirs; void code; saved.tracks.unshift(keep); save(); note('It’s in Tracks now'); trackBox(keep); }));
  menu('home', head(d.title, back), pic, el('p', 'mid', `${(t.length / 1000).toFixed(1)} km of ${d.dirt ? 'dirt' : 'tarmac'}${t.under.length ? ', with a bridge' : ''}${d.theirs && d.name ? `, by ${d.name}` : ''}`), el('p', 'mid hint', saved.best[d.id] ? `Your best ${clock(saved.best[d.id])}` : `Races are ${saved.laps} lap${saved.laps > 1 ? 's' : ''}, as set on the first screen`), row, share, row2); leave = back;
}
// The drawing board. raw: the loop as metres, tidied after every stroke.
function editor(d) {
  const c = el('canvas', 'board'), x = c.getContext('2d'), SIZE = 1250, say = el('p', 'hint'), now = { line: d ? d.points.map(p => [p[0], p[1]]) : null, land: d?.land || 'pine', dirt: !!d?.dirt, hills: d?.hills ?? 1, tool: d ? 'move' : 'draw', got: null }, undo = []; let stroke = null, grab = null;
  const at = e => { const b = c.getBoundingClientRect(); return [SIZE / 2 - (e.clientX - b.left) / b.width * SIZE, SIZE / 2 - (e.clientY - b.top) / b.height * SIZE]; }, px = p => [(SIZE / 2 - p[0]) / SIZE * c.width, (SIZE / 2 - p[1]) / SIZE * c.width];   // the same way round as the little maps
  const path = (pts, w, k, close) => { x.lineWidth = w / SIZE * c.width; x.strokeStyle = k; x.beginPath(); for (const p of pts) x.lineTo(...px(p)); if (close) x.closePath(); x.stroke(); };
  function paint() {
    const k = Math.min(3, devicePixelRatio || 1), w = Math.round((c.clientWidth || 480) * k); if (c.width !== w) c.width = c.height = w; x.fillStyle = { pine: '#3f6a35', canyon: '#b9764a', aurora: '#c9d8ee' }[now.land]; x.fillRect(0, 0, w, w); x.strokeStyle = '#0002'; x.lineWidth = 1; x.beginPath(); for (let g = 0; g <= SIZE; g += 125) { const q = g / SIZE * w; x.moveTo(q, 0); x.lineTo(q, w); x.moveTo(0, q); x.lineTo(w, q); } x.stroke(); x.lineJoin = x.lineCap = 'round';
    if (now.line) { const bad = now.got?.problem; path(now.line, 27, bad ? '#ff4a4a' : '#ffffff', true); path(now.line, 19, now.dirt ? '#7d5f42' : '#3a3d45', true); const p = now.got?.points; if (p && !stroke && !grab) { const a = px(now.shown[0]), b = px(now.shown[1]), h = Math.atan2(b[1] - a[1], b[0] - a[0]); x.save(); x.translate(...a); x.rotate(h); const s = w / SIZE; x.fillStyle = '#ff8a2b'; x.fillRect(-5 * s, -20 * s, 10 * s, 40 * s); x.beginPath(); x.moveTo(62 * s, 0); x.lineTo(24 * s, -20 * s); x.lineTo(24 * s, 20 * s); x.fill(); x.restore(); } }
    if (stroke) path(stroke, 16, '#fff', false); if (!now.line && !stroke) { x.fillStyle = now.land === 'aurora' ? '#0b1020' : '#fff'; x.font = `${16 * k}px "NEO Pixel 8"`; x.textAlign = 'center'; x.fillText('Draw a loop here', w / 2, w / 2); }
  }
  function build() {   // tidies, checks and says how it went
    if (now.line) { now.got = makePoints(now.line, now.hills); if (!now.got.problem) { const p = now.got.line, mx = (Math.min(...p.map(q => q[0])) + Math.max(...p.map(q => q[0]))) / 2, mz = (Math.min(...p.map(q => q[1])) + Math.max(...p.map(q => q[1]))) / 2; now.line = p; now.shown = now.got.points.map(q => [q[0] + mx, q[1] + mz]); } }
    say.textContent = !now.line ? 'One line, all the way round. The start goes on the straightest bit.' : now.got.problem || `${(now.got.long / 1000).toFixed(1)} km${now.got.bridge ? ', with a bridge' : ''}. Ready to drive.`; say.className = now.got?.problem ? 'hint bad' : 'hint'; done.disabled = !now.got?.points; back1.disabled = !undo.length; paint();
  }
  const push = () => { undo.push(now.line); if (undo.length > 30) undo.shift(); };
  c.addEventListener('pointerdown', e => { e.preventDefault(); if (stroke || grab) return; c.setPointerCapture?.(e.pointerId); const p = at(e); if (now.tool === 'draw' || !now.line) stroke = [p]; else { let best = 90, i = -1; now.line.forEach((q, k) => { const v = Math.hypot(q[0] - p[0], q[1] - p[1]); if (v < best) { best = v; i = k; } }); if (i >= 0) { push(); grab = { i, from: p, was: now.line }; } } });
  c.addEventListener('pointermove', e => { const p = at(e); if (stroke) { const l = stroke.at(-1); if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 8) stroke.push(p); paint(); } else if (grab) { const n = grab.was.length, dx = p[0] - grab.from[0], dz = p[1] - grab.from[1], wide = Math.max(4, Math.round(n / 14)); now.line = grab.was.map((q, k) => { const o = Math.min(mod(k - grab.i, n), mod(grab.i - k, n)); if (o > wide) return q; const f = (1 + Math.cos(o / wide * Math.PI)) / 2; return [q[0] + dx * f, q[1] + dz * f]; }); paint(); } });
  const end = () => { if (stroke) { const s = stroke; stroke = null; let long = 0; for (let i = 1; i < s.length; i++) long += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); if (long > 500) { push(); now.line = tidyLine(s); move.setTool('move'); } else note('Draw a bigger loop, in one line'); } else if (grab) { grab = null; now.line = tidyLine(now.line); } else return; build(); };
  c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end); for (const n of ['touchstart', 'touchmove']) c.addEventListener(n, e => e.preventDefault(), { passive: false });
  const tools = el('div'), move = { setTool(v) { now.tool = v; tools.replaceChildren(seg([['draw', 'Draw'], ['move', 'Bend it']], v, w => { now.tool = w; })); } }; move.setTool(now.tool);
  const name = el('input', 'text'); name.maxLength = 20; name.value = d?.title || ''; name.placeholder = 'My track'; name.setAttribute('aria-label', 'The name of the track');
  const back1 = button('Undo', 'quiet', () => { now.line = undo.pop(); build(); }), turn = button('Turn round', 'quiet', () => { if (now.line) { push(); now.line = now.line.slice().reverse(); build(); } });
  const done = button('Save and drive', 'go', () => {
    const good = cleanShare({ kind: 'track', title: name.value, land: now.land, dirt: now.dirt, points: now.got.points }); if (!good) return note('This one can’t be saved.'); const { kind, ...keep } = good; void kind; keep.hills = now.hills; let n = 1; while (saved.tracks.some(q => q.id === 'm' + n) || saved.best['m' + n]) n++; keep.id = 'm' + n; define(keep.id, keep); delete outline[keep.id];
    if (d) { delete saved.best[d.id]; delete saved.ghost[d.id]; saved.tracks[saved.tracks.indexOf(d)] = keep; } else saved.tracks.unshift(keep); if (saved.tracks.length > 30) saved.tracks.pop(); save(); trackBox(keep);
  });
  const side = el('div', 'fine'), two = el('div', 'row'), both = el('div', 'desk'); two.append(back1, turn); side.append(say, line('Tool', tools), line('Land', seg([['pine', 'Pine'], ['canyon', 'Canyon'], ['aurora', 'Snow']], now.land, v => { now.land = v; paint(); })), line('Road', seg([[false, 'Tarmac'], [true, 'Dirt, jumps']], now.dirt, v => { now.dirt = v; paint(); })), line('Hills', seg([[0, 'Flat'], [1, 'Some'], [2, 'Big']], now.hills, v => { now.hills = v; build(); })), line('Name', name), two, done); both.append(c, side);
  const out = () => { if (now.line && undo.length && !confirm('Leave without saving?')) return; d ? trackBox(d) : myTracks(); }; menu('dim', head(d ? 'Change the track' : 'Draw a track', out), both); $('.box').classList.add('wide', 'editor'); leave = out; build();
}
function duelResults() {
  const d = ev.duel, best = lapTimes.length ? Math.min(...lapTimes) : 0, won = best && best < d.score, gap = Math.abs(best - d.score) / 1000, row = el('div', 'row'), back = won && challenge(); if (back) back.textContent = 'Send yours back'; row.append(button('Main menu', 'quiet', () => home()));
  menu('dim', head(won ? `You beat ${d.name}!` : `${d.name} is still ahead`), el('p', 'sum', best ? clock(best) : 'No lap yet'), el('p', 'mid hint', best ? `${gap.toFixed(3)}s ${won ? 'quicker than' : 'behind'} ${d.name}’s ${clock(d.score)}` : `${d.name}’s lap is ${clock(d.score)}`), won ? earned(150) : null, back || null, button('Drive again', 'go', () => begin('trial', null, ev)), row);
}

// ---------- what the screen says ----------
const said = {}; const say = (sel, v) => { if (said[sel] !== v) { said[sel] = v; $(sel).textContent = v; } };
let hudAt = 0, orderKey = '';
function hud(now) {
  const n = performance.now(); say('#speed b', String(Math.round(Math.abs(me.speed) * (saved.units === 'mph' ? 2.237 : 3.6)))); $('#tank i').style.transform = `scaleX(${me.boost.toFixed(3)})`; $('#tank').classList.toggle('full', me.boosting);
  if (strip) { const d = strip.mine, x = $('#revs'), go = state === 'count' ? GREEN : RIGHT, ok = d.rpm >= go[0] && d.rpm <= go[1]; x.style.setProperty('--v', d.rpm.toFixed(3)); x.style.setProperty('--a', go[0]); x.style.setProperty('--z', go[1]); x.classList.toggle('ok', ok && d.gear < 4); say('#revs b', state === 'count' ? 'N' : String(d.gear + 1)); say('#revs span', state === 'count' ? 'Hold it in the green' : strip.said && time - strip.saidAt < 900 ? strip.said : ''); }
  say('#clock b', slip ? Math.round(slip.total).toLocaleString('en-GB') : clock(state === 'count' || mode === 'trial' && !lapNo ? 0 : mode === 'trial' ? time - lapStart : me.done || time));
  if (!now && n - hudAt < 90) return; hudAt = n; say('#speed span', saved.units);
  say('#lap b', mode === 'race' || slip ? `${clamp(lapNo, 1, laps)}/${laps}` : String(Math.max(1, lapNo)));
  if (t.now.pits) {
    const left = Math.max(0, Math.round((1 - me.wear) * 100)), next = TYRES[me.next].name; say('#tyre b', me.pit ? 'In the pits' : me.flat ? 'Puncture!' : TYRES[me.tyre].name + (rules.wear ? ` ${left}%` : '')); say('#tyre span', me.pit ? `${next} going on` : `Next: ${next}`); $('#tyre i').style.transform = `scaleX(${me.pit ? 1 - me.pit / PIT : rules.wear ? left / 100 : 1})`; $('#tyre').className = me.flat || rules.wear && left < 20 ? 'bad' : '';
    const warn = me.flat ? 3 : rules.wear && me.wear > .72 ? 1 : 0; if (warn > (me.warned || 0) && !me.done && state === 'race') { note(warn === 3 ? 'Puncture! Turn right into the pits after the line' : 'Tyres are nearly done. The pits are on the right, just after the line'); me.warned = warn; } if (!warn) me.warned = 0;
    const wrong = cond.wet > .5 && me.tyre !== 'wet' ? 1 : cond.wet < .3 && me.tyre === 'wet' ? 2 : 0; if (wrong && wrong !== me.soaked && me.next === me.tyre) { note(wrong === 1 ? 'It’s wet! Tap the tyre to pick Wet, then turn right into the pits' : 'It’s drying out. Tap the tyre to pick another, then use the pits'); } me.soaked = wrong;
  }
  const gap = $('#clock span'); let words = '', cls = '';
  if (mode === 'race') { const all = ranks(), at = all.indexOf(me); say('#place b', String(at + 1)); say('#place span', '/' + all.length); const key = all.map(c => c.name).join(); if (key !== orderKey || now) { orderKey = key; $('#order').replaceChildren(...all.map((c, i) => { const li = el('li', c === me ? 'me' : '', `${i + 1} ${c.name}`); li.style.setProperty('--k', c.k); return li; })); } }
  else if (slip) { if (slip.run > 1) { words = `+${Math.round(slip.run).toLocaleString('en-GB')}${slip.times > 1 ? ` x${slip.times}` : ''}`; cls = 'up'; } }
  else if (ghostData && lapNo > 0) { const i = clamp(me.far - (lapNo - 1) * t.n, 0, t.n), d = (time - lapStart - ghostData.reach[Math.floor(i)]) / 1000; if (i > 20 && Math.abs(d) < 60) { words = (d < 0 ? '-' : '+') + Math.abs(d).toFixed(2); cls = d < 0 ? 'up' : 'down'; } }
  if (gap.textContent !== words) gap.textContent = words; if (gap.className !== cls) gap.className = cls;
  const back = Math.cos(me.h - t.h[me.i]) < -.3 && me.speed > 4; wrong = back ? wrong + 1 : 0; if (wrong === 12) { big('Wrong way'); wrong = -20; } if (me.slow > 4 && state === 'race' && !me.done && me.rough) { me.slow = 0; note(touching ? 'Stuck? Pause, then Back on the road' : 'Stuck? Press R'); }
  const x = map.c, k = map.k, spot = (c, col, r) => { x.fillStyle = '#0b1020'; x.beginPath(); x.arc(...map.at(c.x, c.z), r + 2 * k, 0, 7); x.fill(); x.fillStyle = col; x.beginPath(); x.arc(...map.at(c.x, c.z), r, 0, 7); x.fill(); };
  x.clearRect(0, 0, map.w, map.w); x.drawImage(map.base, 0, 0); if (ghostModel?.root.visible) spot(drawn, '#7fe3ff', 4 * k); for (const c of cars) if (c !== me && !c.gone) spot(c, c.k, 4 * k); spot(me, '#ffffff', 5.5 * k);
}
const map = {};
function outline(c, id, w, h, thick, ink, back) { const tr = id === t?.id ? t : outline[id] ||= buildTrack(id), x = c.getContext('2d'), k = Math.min(3, devicePixelRatio || 1); c.width = w * k; c.height = h * k; const x0 = Math.min(...tr.x), x1 = Math.max(...tr.x), z0 = Math.min(...tr.z), z1 = Math.max(...tr.z), s = Math.min((w - thick * 2 - 4) / (x1 - x0), (h - thick * 2 - 4) / (z1 - z0)) * k, at = (a, b) => [w * k / 2 - (a - (x0 + x1) / 2) * s, h * k / 2 - (b - (z0 + z1) / 2) * s]; x.lineJoin = 'round'; const go = (lw, col) => { x.lineWidth = lw * k; x.strokeStyle = col; x.beginPath(); for (let i = 0; i < tr.n; i += 3) x.lineTo(...at(tr.x[i], tr.z[i])); x.closePath(); x.stroke(); }; go(thick + 4, back); go(thick, ink); x.fillStyle = '#ff8a2b'; const [a, b] = at(tr.x[0], tr.z[0]); x.fillRect(a - 3 * k, b - 3 * k, 6 * k, 6 * k); return { at, k }; }
function drawMap() { const base = document.createElement('canvas'), o = outline(base, t.id, 176, 176, 5, '#ffffff', '#0b1020c0'), c = $('#map'); c.width = c.height = base.width; Object.assign(map, { base, c: c.getContext('2d'), w: base.width, k: o.k, at: o.at }); }
function big(text, small) { const b = $('#big'); b.replaceChildren(text); if (small) b.append(el('small', '', small)); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); b.style.animationDuration = small ? '2.4s' : ''; }
function note(text) { const b = $('#note'); b.textContent = text; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); }

// ---------- menus ----------
let leave = null;
function menu(cls, ...parts) { const o = $('#over'); leave = null; if (!cls) { o.className = ''; o.replaceChildren(); return; } o.className = 'on ' + cls; const box = el('div', 'box'); box.append(...parts.filter(Boolean)); o.replaceChildren(box); o.scrollTop = 0; return box; }
const seg = (list, now, pick, label) => { const d = el('div', 'seg'); d.setAttribute('role', 'group'); if (label) d.setAttribute('aria-label', label); for (const [v, name] of list) { const b = button(name, '', () => { for (const x of d.children) x.setAttribute('aria-pressed', x === b); pick(v); }); b.setAttribute('aria-pressed', v === now); d.append(b); } return d; };
const line = (name, thing) => { const d = el('div', 'line'); d.append(el('span', '', name), thing); return d; };
const head = (text, close) => { const d = el('div', 'top'); d.append(el('h2', '', text)); if (close) { const b = button('', 'sq', close, 'Close'); b.innerHTML = ICON.shut; d.append(b); } return d; };
async function home(box = homeBox) {
  if (typeof box !== 'function') box = homeBox;
  race = cup = ev = slip = strip = null; root.classList.remove('drag'); if (box === homeBox || box === rooms.lobby) course = null; state = 'load'; menu(); $('#hud').hidden = true; $('#big').classList.remove('pop'); sound.drive({}, false); await loadTrack(); if (race) return; clearCars(); fx.clear(); me = addCar(4, 0, myPaint(), mine()); state = 'menu'; last = 0; pilot.pause(); box();
}
function paintRow(done) { const paints = el('div', 'paints'); PAINTS.forEach((k, i) => { const b = button('', '', () => { saved.paint = i; saved.garage.look.hex = null; save(); for (const x of paints.children) x.setAttribute('aria-pressed', x === b); models[0]?.paint.color.set(k); done?.(); }, ['Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple', 'White', 'Black'][i]); b.style.setProperty('--k', k); b.setAttribute('aria-pressed', i === saved.paint && !saved.garage.look.hex); paints.append(b); }); return paints; }
function homeBox() {
  if (course) return void home();   // back from an event's track
  const drive = () => saved.mode === 'trial' ? 'trial' : 'race';
  const two = el('div', 'row two'), side = el('div', 'row'), top = el('div', 'top'), back = el('a', 'sq'); back.href = '/tools'; back.setAttribute('aria-label', 'Back to All Apps'); back.innerHTML = ICON.back; const gear = button('', 'sq', () => settings(homeBox), 'Settings'), cup = button('', 'sq', () => scores(homeBox), 'Leaderboard'); gear.innerHTML = ICON.gear; cup.innerHTML = ICON.cup; top.append(back, el('h1', '', 'NEO Racing'), cup, gear);
  const tracks = el('div', 'tracks'); for (const [id, d] of Object.entries(TRACKS)) { const b = button('', '', async () => { if (saved.track === id) return; saved.track = id; save(); await home(); }, `${d.name}. ${d.about}`), c = el('canvas'); outline(c, id, 104, 88, 4, '#ffffff', '#0000'); b.setAttribute('aria-pressed', id === saved.track); b.append(c, el('b', '', d.name), el('span', '', saved.best[id] ? clock(saved.best[id]) : 'No time yet')); tracks.append(b); }
  rules = drive() === 'race' ? tidy(saved.rules) : PLAIN; weather(); light();
  const more = el('div', 'fine'), go = button('Start', 'go', () => begin(drive())), fill = () => { more.replaceChildren(...(drive() === 'race' ? [line('Rivals', seg([[0, 'Easy'], [1, 'Medium'], [2, 'Hard']], saved.rivals, v => { saved.rivals = v; save(); })), line('Laps', seg([[1, '1'], [3, '3'], [5, '5'], [10, '10']], saved.laps, v => { saved.laps = v; save(); })), line('Rules', button(tell(saved.rules, snowy(saved.track)), 'quiet', () => rulesBox(saved.rules, r => { Object.assign(saved.rules, r); save(); }, homeBox)))] : [line('Chase', seg([['mine', 'My best'], ['top', 'The record'], ['none', 'Nobody']], saved.chase, v => { saved.chase = v; save(); })), el('p', 'hint', 'Lap after lap, alone. Your best lap can go on the leaderboard.')])); };
  side.append(button('Garage', 'quiet', () => garage()), button('Career', 'quiet', () => career()), button('Events', 'quiet', () => events()), button('Tracks', 'quiet', () => myTracks()));
  two.append(go, button('Race online', 'go net', () => rooms.lobby())); fill(); menu('home', top, tracks, el('p', 'tell', TRACKS[saved.track].about), line('Drive', seg([['race', 'Race'], ['trial', 'Time trial']], drive(), v => { saved.mode = v; save(); fill(); rules = v === 'race' ? tidy(saved.rules) : PLAIN; weather(); light(); })), more, side, two);
}
// ---------- events ----------
const chip = n => { const c = el('i', 'medal', MEDALS[n] || 'No medal'); c.dataset.n = n; return c; };
function award(key, n, small) { const old = saved.medals[key] || 0; let c = small; if (n > old) { c += PAYS[n] - PAYS[old]; saved.medals[key] = n; } return earned(c); }
function events() {
  const day = daily(), D = defOf(day), left = 24 - new Date().getUTCHours(), round = Math.min(saved.drag || 0, STRIP.length - 1), rows = el('div', 'fine events'), dt = TRACKS[saved.slide] ? saved.slide : 'pine';
  const add = (key, name, about, go, extra) => { const r = el('div', 'event'), b = button('Go', 'quiet', go, `Start: ${name}`); r.append(el('b', '', name), chip(saved.medals[key] || 0), el('span', '', about), b); if (extra) r.append(extra); rows.append(r); return r; };
  const pic = el('canvas'); outline(pic, day, 88, 72, 4, '#ffffff', '#0000'); add(day, 'Daily track', `${TRACKS[D.land].name.split(' ')[0]} country, ${tell(D.rules, D.land === 'aurora').toLowerCase()}. ${saved.best[day] ? `Your best ${clock(saved.best[day])}. ` : ''}New one in ${left} hour${left > 1 ? 's' : ''}`, () => begin('trial', null, { kind: 'daily', track: day, laps: 0, rules: D.rules, seed: D.seed })).prepend(pic); rows.firstChild.classList.add('pic');
  add('drift-' + dt, 'Drift', `Slide for points, two laps${saved.slid?.[dt] ? `. Your best ${saved.slid[dt].toLocaleString('en-GB')}` : ''}`, () => begin('drift', null, { kind: 'drift', track: dt, laps: 2, rules: PLAIN }), seg(Object.entries(TRACKS).map(([k, d]) => [k, d.name]), dt, v => { saved.slide = v; save(); events(); }));
  add('drag', 'Drag race', `Round ${round + 1} of ${STRIP.length}, against ${STRIP[round].name}${saved.quick ? `. Your best ${(saved.quick / 1000).toFixed(2)}s` : ''}`, () => begin('drag', null, { kind: 'drag', track: 'strip', laps: 1, rules: PLAIN, round }));
  for (const id of ['gulch', 'woods']) add(id, defOf(id).name, `${defOf(id).about}. Three laps, five rivals`, () => begin('race', null, { kind: 'rally', track: id, laps: 3, rules: PLAIN }));
  menu('home', head('Events', homeBox), rows); leave = homeBox;
}
function eventResults() {
  const row = el('div', 'row'), again = () => begin(mode, null, ev), out = () => home(events), all = ranks(), at = all.indexOf(me) + 1, goals = (g, f) => { const d = el('div', 'goals'); g.forEach((v, i) => { const c = chip(i + 1); c.textContent = `${MEDALS[i + 1]} ${f(v)}`; d.append(c); }); return d; }; row.append(button('Events', 'quiet', out), button('Leaderboard', 'quiet', () => scores(results, board())));
  const table = el('table'), list = (rows, mine) => rows.forEach((r, i) => { const tr = table.insertRow(); if (i === mine) tr.className = 'me'; for (const v of r) tr.append(el('td', '', String(v))); });
  if (ev.kind === 'drift') {
    const total = Math.round(slip.total), n = medal(total, DRIFT[t.id]), old = saved.slid?.[t.id] || 0; if (total > old) { (saved.slid ||= {})[t.id] = total; fresh = { score: total }; save(); } const pay = award('drift-' + t.id, n, Math.min(300, Math.round(total / 1000) * 10));
    menu('dim', head(n ? `${MEDALS[n]} medal` : 'Drift'), el('p', 'sum', total.toLocaleString('en-GB')), el('p', 'mid hint', `Best slide ${slip.best.toLocaleString('en-GB')}`), goals(DRIFT[t.id], v => v.toLocaleString('en-GB')), pay, fresh && total >= 100 ? saveForm() : null, button('Again', 'go', again), row); return;
  }
  if (ev.kind === 'daily') {
    const best = lapTimes.length ? Math.min(...lapTimes) : 0, n = best ? medal(best, ev.goals) : 0, pay = award(t.id, n, 0);
    menu('dim', head(n ? `${MEDALS[n]} medal` : 'Daily track'), el('p', 'sum', best ? clock(best) : 'No lap yet'), goals(ev.goals, clock), pay, fresh ? saveForm() : saved.best[t.id] ? el('p', 'mid hint', `Your best is ${clock(saved.best[t.id])}`) : null, challenge(), button('Drive again', 'go', again), row); return;
  }
  row.lastChild.remove();
  if (ev.kind === 'own') { const { own } = ev; row.firstChild.replaceWith(button('Back to the track', 'quiet', () => home(() => trackBox(own)))); if (mode === 'trial') { const best = lapTimes.length ? Math.min(...lapTimes) : 0; list(lapTimes.slice(-6).map((ms, i) => [i + 1, 'Lap', clock(ms)]), -1); menu('dim', head(ev.own.title), el('p', 'sum', best ? clock(best) : 'No lap yet'), saved.best[t.id] ? el('p', 'mid hint', `Your best is ${clock(saved.best[t.id])}`) : null, table, best ? challenge() : null, button('Drive again', 'go', again), row); return; } }
  if (ev.kind === 'drag') {
    const won = at === 1, R = STRIP[strip.round], last = strip.round === STRIP.length - 1; if (!ev.counted) { ev.counted = true; saved.quick = Math.min(saved.quick || 1e9, Math.round(me.done)); if (won) saved.drag = last ? 0 : strip.round + 1; save(); }
    const pay = won ? award('drag', strip.round, 100 + strip.round * 80) : earned(40); list(all.map((c, i) => [i + 1, c.name, c.done ? `${(c.done / 1000).toFixed(2)}s` : 'Still going']), at - 1);
    menu('dim', head(won ? (last ? 'Strip champion!' : 'You win!') : `${R.name} wins`), table, el('p', 'mid hint', `You crossed the line at ${Math.round(me.trap * (saved.units === 'mph' ? 2.237 : 3.6))} ${saved.units}`), pay, button(won && !last ? `Next: ${STRIP[strip.round + 1].name}` : 'Again', 'go', () => begin('drag', null, { ...ev, counted: false, round: won ? (last ? 0 : strip.round + 1) : strip.round })), row); return;
  }
  const pay = ev.kind === 'own' ? earned(Math.round(prize(at, laps, saved.rivals) * Math.min(1, t.length / 2000) / 10) * 10) : award(t.id, Math.max(0, 4 - at), prize(at, laps, saved.rivals)); let last0 = 0; list(all.map((c, i) => { const ms = c.done || Math.max(last0 + 300, time + (laps * t.n - c.far) * t.gap / 42 * 1000); last0 = ms; return [i + 1, c.name, clock(ms)]; }), at - 1);
  menu('dim', head(at === 1 ? 'You win!' : `You came ${NTH[at - 1]}`), table, pay, button('Race again', 'go', again), row);
}
// ---------- the garage and the career ----------
const coins = (n = saved.garage.cash) => `${n.toLocaleString('en-GB')} coins`;
function earned(n) { if (!paid && n) { paid = n; saved.garage.cash += n; save(); } return paid ? el('p', 'mid pay', `+${coins(paid)}`) : null; }   // once a race, however often the result is shown
function newLook() { const old = me; clearCars(); me = addCar(4, 0, myPaint(), mine()); me.h = old.h; }
function garage(tab = 'Cars', back = homeBox) {
  const g = saved.garage, body = el('div', 'fine'), redo = () => { save(); garage(tab, back); }, poor = () => note('Not enough coins yet. Races and the career earn them.');
  if (tab === 'Cars') { for (const [k, c] of Object.entries(CARS)) {
    const on = (g.look.car || 'gt') === k, got = !c.cost || g.owned.includes(k), row = el('div', 'part car'), b = button(on ? 'Driving' : got ? 'Drive' : c.cost.toLocaleString('en-GB'), 'quiet', () => { if (!own(g, k, c.cost)) return poor(); g.look.car = k; if (!got) sound.tune([523, 784]); newLook(); redo(); }, on ? `${c.name}, the one you drive` : got ? `Drive the ${c.name}` : `Buy the ${c.name} for ${c.cost} coins`); b.setAttribute('aria-pressed', on); if (!got && c.cost > g.cash) b.classList.add('dear'); row.append(el('b', '', c.name), el('span', '', c.about), b); body.append(row); }
  } else if (tab === 'Upgrades') for (const [k, p] of Object.entries(PARTS)) {
    const now = g.parts[k] || 0, cost = price(g, k), row = el('div', 'part'), pips = el('i'); pips.style.setProperty('--n', now); const b = button(cost ? cost.toLocaleString('en-GB') : 'Best', 'quiet', () => { if (!buy(g, k)) return poor(); sound.tune([523, 784]); redo(); }, cost ? `Upgrade ${p.name} for ${cost} coins` : `${p.name} is at its best`); b.disabled = !cost; if (cost > g.cash) b.classList.add('dear'); row.append(el('b', '', p.name), pips, el('span', '', p.about), b); body.append(row);
  } else if (tab === 'Tuning') {
    for (const [k, p] of Object.entries(TUNES)) { const r = el('input'); r.type = 'range'; r.min = -2; r.max = 2; r.step = 1; r.value = g.tune[k] || 0; r.setAttribute('aria-label', `${p.name}: from ${p.low} to ${p.high}`); r.addEventListener('input', () => { g.tune[k] = Number(r.value); save(); }); const ends = el('div', 'ends'); ends.append(el('span', '', p.low), el('span', '', p.high)); body.append(el('h3', '', p.name), r, ends); }
    body.append(el('p', 'hint', 'Free to change before every race. The middle is a bit of both.'));
  } else {
    const look = g.look, pick = (label, now, set) => { const i = el('input'); i.type = 'color'; i.value = now || '#ffffff'; i.setAttribute('aria-label', label); i.addEventListener('change', () => set(i.value)); return i; }, put = (id, cost, f) => { if (!own(g, id, cost)) return poor(); f(); newLook(); redo(); };
    const mix = el('div', 'mix'); mix.append(paintRow(), pick('Any colour', look.hex || PAINTS[saved.paint], v => { look.hex = v; newLook(); redo(); }));
    const extra = (name, key) => { const w = el('div', 'mix'), s = seg([[false, 'None'], [true, look[key] || g.owned.includes(key) ? 'On' : `On, ${EXTRA[key]}`]], !!look[key], v => v ? put(key, EXTRA[key], () => { look[key] = '#ffffff'; }) : put(key, 0, () => { look[key] = null; })); w.append(s); if (look[key]) w.append(pick(`${name} colour`, look[key], v => { look[key] = v; newLook(); redo(); })); return line(name, w); };
    body.append(line('Paint', mix), line('Finish', seg(Object.entries(FINISH).map(([k, [n, c]]) => [k, !c || g.owned.includes(k) ? n : `${n} ${c}`]), look.finish, v => { put(v, FINISH[v][1], () => { look.finish = v; }); if (look.finish !== v) redo(); })), extra('Stripes', 'stripe'), extra('Wheels', 'rims'), el('p', 'hint', 'Tap the big square to mix your own colour.'));
  }
  menu('home', head('Garage', back), el('p', 'pay', coins()), seg(['Cars', 'Upgrades', 'Tuning', 'Paint'].map(x => [x, x]), tab, v => garage(v, back)), body, button('Done', 'go', back)); leave = back;
}
const VEX = '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><path fill="#14161c" d="M4 1h8v1h2v2h1v8h-1v2h-2v1H5v-1H3v-1H2v-2H1V4h1V2h2z"/><path fill="#b7ff2a" d="M7 1h2v4H7zM2 11h12v1H2zM3 13h3v1H3z"/><path fill="#2b3c55" d="M4 5h10v5H4z"/><path fill="#8fd0ff" d="M5 6h4v1H5zM5 7h2v1H5z"/></svg>';
function vex(words) { const d = el('div', 'vex'), p = el('p'); d.innerHTML = VEX; p.append(el('b', '', 'Vex'), el('span', '', words)); d.append(p); return d; }
const cupRows = c => { const x = el('table'); cupTable(c).forEach(([n, p], i) => { const tr = x.insertRow(); if (n === 'You') tr.className = 'me'; for (const v of [i + 1, n, `${p} points`]) tr.append(el('td', '', String(v))); }); return x; };
function career() {
  const c = saved.career, def = CUPS[c.cup], next = def.races[c.race], cups = el('div', 'cups');
  CUPS.forEach((d, k) => { const ok = cupOpen(c, k), b = button('', '', () => { if (k === c.cup) return; if (c.race && !confirm(`Leave the ${def.name}? Its points are lost.`)) return; pickCup(c, k); save(); career(); }); b.disabled = !ok; b.setAttribute('aria-pressed', k === c.cup); b.append(el('b', '', d.name), el('span', '', !ok ? 'Locked' : c.best[k] ? NTH[c.best[k] - 1] : k === c.cup ? 'Now' : 'Open')); cups.append(b); });
  if (!next) { pickCup(c, c.cup); save(); return career(); }
  menu('home', head('Career', homeBox), cups, vex(def.before[c.race]), el('p', 'mid', `Race ${c.race + 1} of ${def.races.length}: ${TRACKS[next.track].name}, ${next.laps} laps`), el('p', 'mid hint', tell(next.rules, snowy(next.track))), c.race ? cupRows(c) : el('p', 'mid hint', 'Points for every place. Come in the top three to open the next cup.'), button('Race', 'go', () => begin('race', null, next)), button('Garage', 'quiet', () => garage('Cars', career))); leave = homeBox;
}
function cupResults() {
  const c = saved.career, def = CUPS[c.cup], all = ranks(), at = all.indexOf(me) + 1, place = cup.place ??= finishRace(c, all.map(x => x.name)) || -1, over = place > 0, won = over && place <= 3; if (!paid) { const n = prize(at, laps, 1) + (over ? Math.round(def.prize * [1, .6, .4, .15, .1, .05][place - 1] / 10) * 10 : 0); earned(n); }
  const x = el('table'); all.forEach((q, i) => { const tr = x.insertRow(); if (q === me) tr.className = 'me'; for (const v of [i + 1, q.name, `+${[10, 7, 5, 3, 2, 1][i]}`]) tr.append(el('td', '', String(v))); });
  const on = () => { if (over) { pickCup(c, won && c.cup < CUPS.length - 1 ? c.cup + 1 : c.cup); save(); } home(career); }; save();
  menu('dim', head(over ? `${def.name}: ${NTH[place - 1]}` : `You came ${NTH[at - 1]}`), over ? cupRows(c) : x, earned(0), vex(over ? (place === 1 ? def.win : won ? 'You’re through. I’ll be waiting.' : def.lose) : at < all.findIndex(q => q.name === 'Vex') + 1 ? 'You got me this time.' : 'Behind me again. The view must be nice.'), button('Carry on', 'go', on));
}
// Weather, hour and tyres, for a race of your own or an online room
function rulesBox(r, change, back, online) {
  const snow = snowy(saved.track), hint = el('p', 'hint'), say = () => { hint.textContent = { dry: '', rain: snow ? 'Heavy snow and a slippery road. ' : 'A slippery road with puddles. Wet tyres hold best. ', fog: 'You can’t see far. ', change: 'It starts or stops raining on the way. Change tyres in the pits. ' }[r.weather] + (r.wear ? 'Tyres last about four laps, hard ones longer. Worn ones can puncture. Turn right into the pits after the line: the car stops by itself.' : ''); };
  const S = (name, key, list) => line(name, seg(list, r[key], v => { r = { ...r, [key]: v }; change(r); rules = tidy(r); weather(); light(); say(); })); say(); rules = tidy(r); weather();
  menu('home', head('Weather and tyres', back), S('Weather', 'weather', Object.entries(WEATHER).map(([k, v]) => [k, snow && k === 'rain' ? 'Snow' : v])), S('Time', 'hour', Object.entries(TIMES)), S('Tyre wear', 'wear', [[false, 'Off'], [true, 'On, with pits']]), online ? S('Cars', 'own', [[false, 'Equal'], [true, 'From the garage']]) : S('Start on', 'tyre', [['auto', 'Auto'], ...Object.entries(TYRES).map(([k, v]) => [k, v.name])]), hint, button('Done', 'go', back)); leave = back;
}
function pause() {
  if (state !== 'race' && state !== 'count' || over > 0) return;
  if (race) {   // the others don't wait
    const on = () => { menu(); view.focus?.(); };
    menu('dim', head('Still racing', on), el('p', 'hint', 'An online race can’t be paused.'), button('Keep driving', 'go', on), button('Back on the road', 'quiet', () => { if (!me.done) putBack(t, me); placeCam(true); on(); }), button('Settings', 'quiet', () => settings(pause)), rooms.isHost() ? button('End the race for everyone', 'quiet', () => { rooms.end(); on(); }) : null, button('Leave the room', 'quiet', rooms.leave)); leave = on; return;
  }
  const was = state; state = 'pause'; sound.drive({}, false); pauseBox(was);
}
let before = 'race';
function pauseBox(was = before) {
  before = was; const row = el('div', 'row'); row.append(button('Start again', 'quiet', () => begin(mode, null, cup || ev)), button('Settings', 'quiet', () => settings(() => pauseBox())));
  menu('dim', head('Paused'), button('Carry on', 'go', carryOn), was === 'race' && !strip ? button('Back on the road', 'quiet', () => { putBack(t, me); placeCam(true); carryOn(); }) : null, row, mode === 'trial' && lapTimes.length ? button('Finish and see my laps', 'quiet', results) : null, button('Main menu', 'quiet', home)); leave = carryOn;
}
function carryOn() { menu(); state = before; last = 0; acc = 0; pilot.pause(); for (const k in held) held[k] = 0; }
let table1 = null;
function onlineRows() { if (!table1?.isConnected || !race) return; table1.replaceChildren(); ranks().forEach((c, i) => { const tr = table1.insertRow(); if (c === me) tr.className = 'me'; for (const v of [i + 1, c.name, c.done ? clock(c.done) : c.left ? 'Left' : race.final ? 'Not finished' : 'Racing']) tr.append(el('td', '', String(v))); }); }
function onlineResults() {
  const at = ranks().indexOf(me) + 1; table1 = el('table'); menu('dim', head(!me.done ? 'Time’s up' : at === 1 ? 'You win!' : `You came ${NTH[at - 1]}`), table1, lapTimes.length ? el('p', 'mid hint', `Your best lap ${clock(Math.min(...lapTimes))}`) : null, earned(me.done ? 100 + 60 * ranks().slice(at).filter(c => !c.left).length : 0), button('Back to the room', 'go', () => home(rooms.lobby))); onlineRows();
}
function results() {
  shownResults(); const box = $('.box'), n = box.querySelector('.go'); if (tape && tape.secs > 4 && (!race || race.final)) { const b = button('Watch the replay', 'quiet', replay); if (n) n.after(b); else box.append(b); }
}
function shownResults() {
  state = 'done'; over = 0; if (race) return onlineResults(); over = 0; sound.drive({}, false); const row = el('div', 'row'); row.append(button('Main menu', 'quiet', home));
  if (cup) return cupResults();
  if (ev?.duel) return duelResults();
  if (ev) return eventResults();
  if (mode === 'race') {
    row.prepend(button('Leaderboard', 'quiet', () => scores(results, board()))); const all = ranks(), at = all.indexOf(me) + 1, table = el('table'); let last0 = 0; all.forEach((c, i) => { const tr = table.insertRow(); if (c === me) tr.className = 'me'; const ms = c.done || Math.max(last0 + 300, time + (laps * t.n - c.far) * t.gap / 42 * 1000); last0 = ms; for (const v of [i + 1, c.name, clock(ms)]) tr.append(el('td', '', String(v))); });
    menu('dim', head(at === 1 ? 'You win!' : `You came ${['1st', '2nd', '3rd', '4th', '5th', '6th'][at - 1]}`), table, el('p', 'mid hint', `Your best lap ${clock(Math.min(...lapTimes))}`), earned(prize(at, laps, saved.rivals)), button('Race again', 'go', () => begin('race')), row); return;
  }
  const best = lapTimes.length ? Math.min(...lapTimes) : 0, table = el('table'); lapTimes.slice(-8).forEach((ms, i) => { const tr = table.insertRow(); if (ms === best) tr.className = 'me'; for (const v of [Math.max(0, lapTimes.length - 8) + i + 1, 'Lap', clock(ms)]) tr.append(el('td', '', String(v))); });
  row.prepend(button('Leaderboard', 'quiet', () => scores(results, board()))); const rows = el('div', 'rows'); rows.append(table);
  menu('dim', head(TRACKS[t.id].name), el('p', 'sum', clock(best)), fresh ? saveForm() : el('p', 'mid hint', `Your best is ${clock(saved.best[t.id] || best)}`), rows, challenge(), button('Drive again', 'go', () => begin('trial')), row);
}
function saveForm() {
  const box = el('div', 'fine'), form = el('form', 'save'), name = el('input'), go = el('button', 'quiet', mode === 'drift' ? 'Save score' : 'Save time'), say = el('p', 'mid hint', 'A new best. Put it on the leaderboard?'), mine = fresh, pass = token, on = board(); go.type = 'submit'; name.maxLength = 16; name.placeholder = 'Your name'; name.autocomplete = 'nickname'; name.spellcheck = false; name.setAttribute('aria-label', 'Your name for the leaderboard'); name.value = saved.name || read('neo-games').name || read('neo-speed').name || ''; say.setAttribute('role', 'status'); form.append(name, go); box.append(say, form);
  form.addEventListener('submit', async e => {
    e.preventDefault(); if (!pass) { say.textContent = 'The leaderboard couldn’t be reached when you started, so this can’t be saved.'; return; }
    saved.name = name.value.trim(); save(); go.disabled = true; say.textContent = 'Saving...';
    try { const r = await api({ action: 'save', board: on, token: pass, name: name.value, score: mine.score, ...(mine.ghost?.length < 11000 && { ghost: mine.ghost }) }); fresh = null; say.textContent = r.better ? `Saved. You’re #${r.rank}.` : `Your best, ${on.startsWith('drift') ? r.best.toLocaleString('en-GB') : clock(r.best)}, still stands at #${r.rank}.`; form.replaceChildren(button('See the leaderboard', 'quiet', () => scores(results, on, r.scores))); form.firstChild.style.flex = 1; } catch (err) { say.textContent = err.message; go.disabled = false; }
  }); return box;
}
function scores(back, id = 'race-' + saved.track, rows) {
  const box = el('div', 'rows'), tell = s => box.replaceChildren(el('p', 'mid hint', s)), [kind, on] = id.split('-'), show = v => kind === 'drift' ? v.toLocaleString('en-GB') : clock(v);
  menu('dim', head('Leaderboard', back), seg([['race', 'Time trial'], ['drift', 'Drift'], ['daily', 'Daily track']], kind, v => scores(back, v === 'daily' ? 'daily-' + today() : `${v}-${TRACKS[on] ? on : saved.track}`)), kind === 'daily' ? null : seg(Object.entries(TRACKS).map(([k, d]) => [k, d.name]), on, v => scores(back, `${kind}-${v}`)), box, el('p', 'mid hint', { race: 'Best laps from time trials', drift: 'Most points in two laps', daily: 'Best laps on today’s track' }[kind]), button('Back', 'go', back)); leave = back;
  const fill = list => { if (!list.length) return tell('Nobody yet. Be the first!'); const table = el('table'), who = (saved.name || '').toLowerCase(); list.forEach((s, i) => { const tr = table.insertRow(); if (who && s.name.toLowerCase() === who) tr.className = 'me'; for (const v of [i + 1, s.name, show(s.score)]) tr.append(el('td', '', String(v))); }); box.replaceChildren(table); };
  if (rows) return fill(rows); tell('Loading...'); api(null, '?board=' + id).then(r => { if (box.isConnected) fill(r.scores); }, e => tell(e.message));
}
function settings(back, tab = 'Graphics') {
  const close = async () => { if (state === 'menu' && built !== where() + set.scenery) await home(); else back(); }, body = el('div', 'fine'), redo = () => settings(back, tab), S = (name, key, list) => line(name, seg(list, saved[key], v => { saved[key] = v; save(); if (key === 'sound') sound.set(v); }));
  if (tab === 'Graphics') {
    const now = wanted(), one = (name, key, list) => line(name, seg(list, now[key], v => { if (saved.level !== 'custom') { saved.from = NAMES[Math.max(0, index())]; saved.fine = {}; saved.level = 'custom'; } saved.fine[key] = v; save(); gfx.setScale(1); applyGfx(); redo(); }));
    const what = { auto: `Matches your device and keeps it smooth. Now on ${NAMES[auto]}${gfx.scale < 1 ? `, ${Math.round(gfx.scale * 100)}% sharp` : ''}.`, custom: 'Your own mix. Auto puts it back.' }[saved.level] || 'Stays on this level, whatever the frame rate.';
    body.append(line('Quality', seg([['auto', 'Auto'], ['low', 'Low'], ['medium', 'Mid'], ['high', 'High'], ['ultra', 'Ultra']], saved.level, v => { saved.level = v; if (v !== 'auto') delete saved.most; save(); gfx.setScale(1); applyGfx(); pilot.pause(); redo(); })), el('p', 'hint', what), el('h3', '', 'Fine tune'),
      one('Sharpness', 'sharp', [[.75, 'Soft'], [1, '1x'], [1.25, '1.25x'], [1.75, '1.75x'], [3, 'Full']]), one('Shadows', 'shadows', [[0, 'Off'], [1, 'Low'], [2, 'High'], [3, 'Ultra']]), one('Glow', 'glow', [[0, 'Off'], [1, 'On']]), one('Paint shine', 'shine', [[0, 'Simple'], [2, 'Glossy']]), one('Scenery', 'scenery', [[0, 'Few'], [1, 'Some'], [2, 'Many'], [3, 'Most']]), one('Distance', 'view', [[0, 'Near'], [1, 'Mid'], [2, 'Far'], [3, 'Furthest']]), one('Smooth edges', 'smooth', [[0, 'Off'], [1, 'On']]),
      S('Frame rate', 'cap', [[30, '30'], [60, '60'], [0, 'No limit']]), S('Show fps', 'fps', [[false, 'Off'], [true, 'On']]), state !== 'menu' && built !== where() + set.scenery ? el('p', 'hint', 'Scenery changes from the next race.') : '');
  } else if (tab === 'Light') {
    const fixed = typeof saved.hour === 'number', r = el('input'), at = el('p', 'mid'), show = () => { const h = hourFor(); at.textContent = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}`; r.value = h; }; r.type = 'range'; r.min = 0; r.max = 23.75; r.step = .25; r.setAttribute('aria-label', 'Hour'); let due = 0;
    r.addEventListener('input', () => { saved.hour = Number(r.value); show(); for (const b of modes.children) b.setAttribute('aria-pressed', b.textContent === 'Pick'); cancelAnimationFrame(due); due = requestAnimationFrame(light); }); r.addEventListener('change', save);
    const modes = seg([['track', 'The track’s'], ['live', 'Real time'], ['pick', 'Pick']], fixed ? 'pick' : saved.hour, v => { saved.hour = v === 'pick' ? hourNow : v; save(); light(); show(); }); body.append(line('Time of day', modes), at, r); show();
  } else {
    body.append(S('Sound', 'sound', [[true, 'On'], [false, 'Off']]), S('Speed in', 'units', [['mph', 'mph'], ['km/h', 'km/h']]), line('Steering help', seg([[true, 'On'], [false, 'Off']], saved.help ?? touching, v => { saved.help = v; save(); })), line('Go pedal', seg([[false, 'Automatic'], [true, 'My thumb']], saved.pedal, v => { saved.pedal = v; save(); root.classList.toggle('pedal', v); })), line('Camera', seg([[0, 'Close'], [1, 'Far'], [2, 'Bonnet']], saved.cam, v => { saved.cam = v; save(); placeCam(true); })));
    if (!touching) { const k = el('div', 'keys'); for (const [a, b] of [['Arrows, WASD', 'Drive'], ['Space', 'Slide, which fills your boost'], ['Shift', 'Boost'], ['R', 'Back on the road'], ['C', 'Camera'], ['T', 'Next tyres'], ['Esc', 'Pause']]) k.append(el('b', '', a), el('span', '', b)); body.append(el('h3', '', 'Keys'), k, el('p', 'hint', 'A game controller works too.')); } else body.append(el('p', 'hint', 'Left thumb steers. Hold Slide in a bend to fill your boost, then hold Boost.'));
  }
  menu(state === 'menu' ? 'home' : 'dim', head('Settings', close), seg(['Graphics', 'Light', 'Driving'].map(x => [x, x]), tab, v => settings(back, v)), body, button('Done', 'go', close)); $('.box').classList.add('wide'); leave = close;
}

const rooms = makeOnline({ el, button, seg, line, head, menu, saved, save, note, PAINTS, home, begin, rulesBox, look: mine, show(r) { rules = tidy(r); weather(); }, paints: paintRow, shut: ICON.shut, get touching() { return touching; }, get race() { return race; }, get cars() { return cars; }, get me() { return me; }, get state() { return state; }, leave(f) { leave = f; }, refresh: onlineRows, finish() { if (me.done && over > 0) return; if (state === 'done') onlineRows(); else results(); } });
sound.set(saved.sound); applyGfx();
// For the tests: look inside, drive by itself, pick a moment
window.neoRacing = { rooms, get cond() { return cond; }, get rules() { return rules; }, set clock(v) { time = v; weather(); }, get state() { return state; }, get me() { return me; }, get cars() { return cars; }, get set() { return set; }, get laps() { return lapTimes; }, replay, film, get tape() { return tape; }, get slip() { return slip; }, get strip() { return strip; }, get track() { return t; }, get info() { return gfx.renderer.info.render; }, saved, begin, home, demo(v) { demo = v; }, warp(sec) { const n = Math.round(sec / DT); if (state === 'count') { state = 'race'; if (mode === 'trial') { me.vx = Math.sin(me.h) * rolling(); me.vz = Math.cos(me.h) * rolling(); } } for (let i = 0; i < n && state === 'race'; i++) tick(); }, results, pause, still(x, y, z, a, b, c) { camera.position.set(x, y, z); camera.lookAt(a, b, c); }, light, gfx, pilot, scene, camera, T };
document.fonts.load('16px "NEO Pixel 8"').catch(() => {}).then(() => home()).then(() => {
  requestAnimationFrame(frame); setTimeout(() => { if (!lost) { delete saved.starting; save(); } }, 5000);
  // An invite link, or a page that was reloaded while in a room
  const link = new URLSearchParams(location.search), code = (link.get('room') || '').toUpperCase(), gift = link.get('share'); if (code || gift) { link.delete('room'); link.delete('share'); history.replaceState(null, '', location.pathname + (String(link) && '?' + link)); }
  if (gift) opened(gift); else if (code || rooms.net.seat) rooms.start(code);
  rooms.check().then(up => { if (!up && code) { rooms.stop(); note('Online rooms can’t be reached right now.'); } });
}).catch(e => { console.error(e); $('#load span').textContent = 'Something went wrong while building the track. Try reloading.'; });
