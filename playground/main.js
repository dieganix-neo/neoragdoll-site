// The page of Ragdoll Playground: fingers, mouse, keys and controllers, the camera, the toy tray and the loop.
import { load, V, clamp, STEP } from '/playground/phys.js?v=20261230020032';
import { Stage, TOYS } from '/playground/stage.js?v=20261230020032';
import { WORLDS, ORDER } from '/playground/worlds.js?v=20261230020032';
import { View } from '/playground/view.js?v=20261230020032';
import { sound } from '/playground/sound.js?v=20261230020032';
import { Quaternion } from '/vendor/three.js?v=20261230020032';
import { pad, scene } from '/gamepad.js?v=20261230020032';

const $ = id => document.getElementById(id), body = document.body, canvas = $('view'), PI = Math.PI, UP = V(0, 1, 0);
const saved = (() => { try { return { sound: true, done: {}, ...JSON.parse(localStorage.getItem('neo-playground')) }; } catch { return { sound: true, done: {} }; } })(), save = () => { try { localStorage.setItem('neo-playground', JSON.stringify(saved)); } catch {} };
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`, TICK = svg('<path d="M5 13l5 5 9-11"/>'), STAR = svg('<path d="M12 5v14M5 12h14"/>');
const ICONS = {
  ragdoll: '<circle cx="12" cy="5" r="2.6"/><path d="M12 8v6M12 10L6 8M12 10l5 3M12 14l-4 6M12 14l5 4"/>', water: '<path d="M3 9c3-3 6 3 9 0s6 3 9 0M3 15c3-3 6 3 9 0s6 3 9 0"/>', air: '<path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7"/>', truck: '<path d="M2 6h11v10H2zM13 9h5l3 4v3h-8z"/><circle cx="7" cy="17.5" r="2"/><circle cx="17" cy="17.5" r="2"/>',
  smash: '<path d="M12 2l2.4 5.4L20 5l-1.8 5.6L22 14l-5.6.8L15 21l-3.4-4.4L6 20l.6-5.8L2 11.6l5-2L6 4l4.4 2.6z"/>', space: '<circle cx="12" cy="12" r="5"/><path d="M6.5 14.5C3.6 16.500 2 18.400 2.700 19.300c1.300 1.600 7.300-1.300 12.300-5.400s7.700-8.400 6.400-10c-.7-.9-3-.3-6 1.300"/>', jelly: '<path d="M5 19c-1-6 1-13 7-13s8 7 7 13c-2 1.500-12 1.500-14 0z"/><path d="M9 13c.5-1.500 1.500-2.500 3-2.500"/>',
  hand: '<path d="M8 12V6.500a1.500 1.500 0 0 1 3 0V11m0-.5v-6a1.500 1.500 0 0 1 3 0V11m0-.5V6a1.500 1.500 0 0 1 3 0v8a6.500 6.500 0 0 1-12 3l-2.200-4a1.600 1.600 0 0 1 2.700-1.700L8 13.500"/>', cannon: '<circle cx="8" cy="17" r="3"/><path d="M5 14L16 5l4 5-9 7"/><path d="M20 4l1-1"/>', wind: '<path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3"/>',
};
$('sound').innerHTML = svg('<path d="M4 10v4h4l5 4V6L8 10z"/><path class="wave" d="M16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11"/><path class="off" d="M17 10l4 4M21 10l-4 4"/>');
const TOGGLES = new Set(['spin', 'whirl', 'tornado', 'trailer', 'hole']), touch = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 1 && !matchMedia('(hover:hover)').matches;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

let view, stage, world, id, speed = 1, gravity = 1, tool = 'hand', photos = {}, left = 0, shake = 0, lastThing = null, quiet = 0, driven = 0, looked = -9, now = 0, paused = false, wetness = 0;
const cam = { yaw: 0, pitch: .3, far: 12, wantFar: 12, at: V(), up: new Quaternion(), follow: false }, keys = new Set(), stick = { x: 0, y: 0 }, held = new Set();
const right = V(), ahead = V(), upNow = V(0, 1, 0), dir = V(), tmp = V(), tmp2 = V(), q = new Quaternion();

// ---------- a world begins ----------
function open(next, keep) {
  const was = keep && stage ? { ...stage.set } : {}, old = stage; hold.end(); id = next; world = WORLDS[id]; stage = new Stage(said); stage.set = {}; stage.id = id; world.build(stage); for (const s of world.sliders) { stage.set[s.id] = was[s.id] ?? s.at; s.set(stage, stage.set[s.id]); }
  stage.w.gravity(9.81 * gravityOf()); stage.run.push(() => { if (stage.w.t > 1) for (const [key, text, test] of world.dares) if (!saved.done[id + key] && test(stage)) won(key, text); });
  view.dress(world, stage); old?.end(); lastThing = null; left = 0; const s = world.start; cam.at.set(...s.look); const tall = innerWidth < innerHeight; if (tall && stage.hero && stage.hero.kind !== 'truck' && !world.noGravity) cam.at.lerp(heroAt(0, tmp), .55); cam.yaw = s.yaw; cam.pitch = s.pitch; cam.far = cam.wantFar = s.far * (tall ? 1.35 : 1); cam.up.identity(); cam.follow = stage.hero?.kind === 'truck'; driven = 0; looked = -9;
  const root = document.documentElement.style; root.setProperty('--c', world.colour); root.setProperty('--on', bright(world.colour) ? '#1a1d26' : '#fff'); document.querySelector('meta[name=theme-color]').content = world.sky[1]; saved.world = id; save(); setTool(world.tool || 'hand', true); chrome(); for (let i = 0; i < 20; i++) stage.w.step();
}
const bright = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return r * .3 + g * .59 + b * .11 > 158; };
const gravityOf = () => gravity;
const restart = () => { const c = { yaw: cam.yaw, pitch: cam.pitch, far: cam.far }; open(id, true); if (stage.hero?.kind !== 'truck') Object.assign(cam, c, { wantFar: c.far }); };
const page = { restart };

// ---------- what happens, seen and heard ----------
const far = at => at ? view.cam.position.distanceTo(at) : 0;
function said(what, o) {
  if (!view || !stage) return;
  if (what === 'boom') { const d = far(o.at), k = Math.min(1.7, o.power / 230); view.burst({ at: o.at, n: 34, colours: [0xffe08a, 0xffa02e, 0xff5a1f, 0xfff6d8], speed: 9 * k, size: .34 * k, life: .5, fall: 0, m: 'glow' }); view.burst({ at: o.at, n: 22, colours: [0x5b5550, 0x837b73, 0x3f3b38], speed: 5 * k, size: .55 * k, life: 1.5, fall: -1.4, m: 'smoke', grow: 1.6 }); view.burst({ at: o.at, n: 20, colours: [0x3a3632], speed: 12, size: .07, life: 1, fall: 14, up: 3 }); sound.boom(k, d); if (!calm) shake = Math.max(shake, clamp(1.1 - d / 40, 0, 1) * .5 * k); pad.rumble(.9, .6, 260); (stage.booms ||= []).push(stage.w.t); }
  else if (what === 'splash') { view.burst({ at: o.at, n: Math.min(40, 6 + o.v * 4) | 0, colours: [0xffffff, 0xd9f7ff, 0xa8e8f5], speed: 1.2 + o.v * .34, size: .09, life: .8, fall: 9.8, up: o.v * .42, spread: Math.min(1.4, o.t?.size.x || .8) }); sound.splash(o.v, far(o.at)); }
  else if (what === 'glass') { sound.glass(far(o.at)); pad.rumble(.3, .6, 120); } else if (what === 'knock') { view.burst({ at: o.at, n: 7, colours: [0xffd84d, 0xffffff], speed: 2.6, size: .07, life: .7, fall: 1, m: 'glow' }); } else if (what === 'punch') { sound.hit('soft', .8, far(o.at)); view.burst({ at: o.at, n: 8, colours: [0xffffff, 0xffd84d], speed: 4, size: .06, life: .35, fall: 0, m: 'glow' }); pad.rumble(.5, .5, 90); if (o.t?.doll && o.t.doll.skin === 'dummy') stage.done.punched = true; }
  else if (what === 'boing') { sound.boing(far(o.at)); } else if (what === 'pop') { sound.pop(far(o.at)); view.burst({ at: o.at, n: 14, colours: [o.c], speed: 5, size: .07, life: .5, fall: 8 }); } else if (what === 'jump') sound.whoosh(.12); else if (what === 'land') sound.hit('soft', clamp(o.v / 9, .1, 1), far(o.at)); else if (what === 'grip') { sound.hit('soft', .3, far(o.at)); pad.rumble(.2, .3, 60); }
  else if (what === 'flame') { quiet = 1; const p = stage.w.worldPoint(o.t, V(0, -.45, 0)), back = V(0, -5, 0).applyQuaternion(o.t.q).add(o.t.v.clone().multiplyScalar(.5)); view.burst({ at: p, n: 2, colours: [0xffd24a, 0xff7a1f, 0xfff3c4], speed: .8, size: .17, life: .22, fall: 0, m: 'glow', v: back, spread: .06 }); if (Math.random() < .4) view.burst({ at: p, n: 1, colours: [0xf2f2f2], speed: .5, size: .22, life: .9, fall: -.4, m: 'smoke', v: back.multiplyScalar(.3), grow: 1.4 }); }
  else if (what === 'spark') { if (Math.random() < .6) view.burst({ at: stage.w.worldPoint(o.t, V(.05, .48, 0)), n: 1, colours: [0xffe9a0, 0xff9d2e], speed: 1.8, size: .05, life: .3, fall: 5, m: 'glow' }); } else if (what === 'skid') { sound.skidding = o.t.skid; if (Math.random() < .5) { const w = o.t.car.wheels[2 + (Math.random() * 2 | 0)]; view.burst({ at: w.p.clone().add(V(0, -.3, 0)), n: 1, colours: [0xe8dcc2, 0xcdbb97], speed: .8, size: .4, life: .8, fall: -.5, m: 'smoke', grow: 1.8 }); } }
  else if (what === 'gulp') { sound.gulp(); view.burst({ at: o.at, n: 12, colours: [0xffd9a0, 0xb14bff], speed: 5, size: .1, life: .5, fall: 0, m: 'glow' }); } else if (what === 'back' || what === 'flip') sound.whoosh(.3); else if (what === 'hole') sound.gulp(); else if (what === 'spawn') sound.pop(18);
}
let toastTimer = 0; function toast(text, ms = 2600) { const t = $('toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), ms); }
function won(key, text) { saved.done[id + key] = 1; save(); sound.win(); toast(`Done! ${text}`, 3800); view.burst({ at: tmp.copy(cam.at).addScaledVector(upNow, 1.6).clone(), n: 90, colours: [0xff3b4e, 0xffc52e, 0x2f8cff, 0x33c46b, 0xb061ff], speed: 7, size: .1, life: 1.6, fall: 6, up: 4 }); drawDares(); $('dare').classList.remove('done-now'); void $('dare').offsetWidth; $('dare').classList.add('done-now'); }

// ---------- the pieces around the edge ----------
function drawDares() {
  const l = world.dares, next = l.find(d => !saved.done[id + d[0]]); $('dare').innerHTML = next ? `<i>${STAR}</i><span>${next[1]}</span>` : `<i>${TICK}</i><span>You did everything here</span>`; $('dare').setAttribute('aria-label', next ? 'Try this: ' + next[1] : 'All done');
  $('dares').innerHTML = l.map(d => `<p class="${saved.done[id + d[0]] ? '' : 'todo'}"><i>${TICK}</i><span>${d[1]}</span></p>`).join('');
}
const slider = (key, name, ends, at, set) => { const l = document.createElement('label'); l.className = 'slide'; l.innerHTML = `<b>${name}</b><input type="range" min="0" max="100" value="${Math.round(at * 100)}" aria-label="${name}" data-key="${key}"><span><i style="font-style:normal">${ends[0]}</i><i style="font-style:normal">${ends[1]}</i></span>`; const i = l.querySelector('input'), fill = () => i.style.setProperty('--at', i.value + '%'); fill(); i.addEventListener('input', () => { fill(); set(i.value / 100); }); return l; };
function chrome() {
  for (const b of $('worlds').children) b.setAttribute('aria-current', b.dataset.id === id); $('worlds').querySelector('[aria-current=true]').scrollIntoView({ block: 'nearest', inline: 'center' });
  const p = $('panel'); p.replaceChildren(); const press = document.createElement('div'); press.className = 'press';
  for (const b of world.buttons) { const e = document.createElement('button'), flip = TOGGLES.has(b.id); e.textContent = b.name; e.dataset.id = b.id; if (flip) { e.className = 'flip'; e.setAttribute('aria-pressed', !!b.on); } e.addEventListener('click', () => { sound.wake(); const on = flip && e.getAttribute('aria-pressed') !== 'true'; if (flip) e.setAttribute('aria-pressed', on); b.act(stage, on, page); sound.tick(); }); press.append(e); } p.append(press);
  if (world.picks) { const d = document.createElement('div'), k = world.picks; d.className = 'pick'; d.setAttribute('role', 'radiogroup'); d.setAttribute('aria-label', k.name); for (const [v, name] of k.list) { const b = document.createElement('button'); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', v === k.at); b.textContent = name; b.addEventListener('click', () => { for (const o of d.children) o.setAttribute('aria-checked', o === b); hold.end(); k.set(stage, v); cam.follow = true; }); d.append(b); } p.append(d); }
  for (const s of world.sliders) p.append(slider(s.id, s.name, s.ends, stage.set[s.id], v => { stage.set[s.id] = v; s.set(stage, v); }));
  if (!world.noGravity) p.append(slider('gravity', 'Gravity', ['Floaty', 'Heavy'], gravity <= 1 ? gravity * .5 : .5 + (gravity - 1) / 3, v => { gravity = Math.abs(v - .5) < .04 ? 1 : v < .5 ? v * 2 : 1 + (v - .5) * 3; if (v < .02) gravity = 0; stage.w.gravity(9.81 * gravity); }));
  p.append(slider('speed', 'Time', ['Slow', 'Normal'], (speed - .08) / .92, v => { speed = .08 + v * .92; }));
  const clear = document.createElement('button'); clear.textContent = 'Put my toys away'; clear.addEventListener('click', () => { hold.end(); stage.tidy(); sound.whoosh(.3); }); const box = document.createElement('div'); box.className = 'press'; box.append(clear); clear.style.cssText = 'background:#1a1d2612;color:var(--ink)'; p.append(box);
  $('tray').replaceChildren(...world.toys.map(t => { const b = document.createElement('button'); b.dataset.toy = t; b.innerHTML = `<img alt="" draggable="false" src="${photos[t] || ''}">${TOYS[t].name}`; return b; })); $('tray').scrollLeft = 0;
  for (const b of $('tools').children) b.hidden = b.dataset.tool === 'wind' && world.noGravity; drawDares(); $('dares').hidden = true; $('dare').setAttribute('aria-expanded', false); acts();
}
const ACTS = { doll: [['punch', 'Punch', 'F'], ['jump', 'Jump', 'Space', 1], ['flop', 'Flop', 'X'], ['grab', 'Grab', 'E']], truck: [['flip', 'Flip', 'X'], ['horn', 'Horn', 'H'], ['brake', 'Brake', 'Space', 1]], boat: [['flip', 'Flip', 'X']] };
function acts() {
  const kind = stage.hero?.kind; $('stick').hidden = !kind || !touch; $('acts').hidden = !kind || !touch; $('keys').hidden = !kind || touch || (saved.drove || 0) > 6;
  $('acts').replaceChildren(...(ACTS[kind] || []).map(([a, name, , main]) => { const b = document.createElement('button'); b.textContent = name; b.dataset.act = a; if (main) b.className = 'main'; b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('on'); act(a, true); }); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => { b.classList.remove('on'); act(a, false); }); return b; }));
  $('keys').innerHTML = `<span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> ${kind === 'doll' ? 'Walk the cat' : 'Drive'}</span>` + (ACTS[kind] || []).map(([, name, k]) => `<span><kbd>${k}</kbd> ${name}</span>`).join('');
}
function act(a, on) {
  const h = stage?.hero; if (!h) return; sound.wake(); if (on) { held.add(a); follow(); } else held.delete(a);
  if (h.kind === 'doll') { const d = h.doll; if (a === 'jump' && on) d.jump(); if (a === 'punch' && on) d.punch(); if (a === 'grab') { d.wants.throw_ = !on; d.reach(on); d.wants.throw_ = false; } if (a === 'flop' && on) { d.flop = !d.flop; if (d.flop) { d.letGo(); sound.hit('soft', .4); } } }
  else if (a === 'flip' && on) (h.truck || h.boat).flip(); else if (a === 'horn') sound.horn(on);
}
function follow() { if (!cam.follow) { cam.follow = true; if (stage.hero.kind !== 'truck') cam.wantFar = Math.min(cam.wantFar, stage.hero.kind === 'boat' ? 13 : 8.5); } if (!driven) { driven = 1; saved.drove = (saved.drove || 0) + 1; save(); } }
function setTool(t, silent) { tool = t; for (const b of $('tools').children) b.setAttribute('aria-checked', b.dataset.tool === t); body.classList.toggle('aim', t !== 'hand'); if (!silent) { sound.tick(); } }

// ---------- where a finger points ----------
const ray = { from: V(), dir: V() };
function aim(x, y) { const c = view.cam; ray.from.copy(c.position); ray.dir.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2, .5).unproject(c).sub(ray.from).normalize(); return ray; }
const pick = (x, y) => { aim(x, y); let from = ray.from.clone(), but = []; for (let i = 0; i < 6; i++) { const h = stage.w.ray(from, tmp.copy(ray.dir).multiplyScalar(170), but); if (!h) return null; if (h.t.clear || h.t.hidden) { but.push(h.t); continue; } return h; } return null; };
const hold = {
  on: null, depth: 8,
  begin(t, at, pid) { const h = stage.w.hold(t, at); if (!h) return false; this.on = pid; this.depth = tmp.copy(at).sub(view.cam.position).dot(forward()); lastThing = t; canvas.classList.add('holding'); if (t.doll) { sound.hit('soft', .25, far(at)); } else sound.hit(t.stuff || 'soft', .18, far(at)); return true; },
  move(x, y) { this.x = x; this.y = y; }, update() { const h = stage?.w.hand; if (this.on == null) return; if (!h) { this.end(); return; } aim(this.x, this.y); h.to.copy(ray.from).addScaledVector(ray.dir, this.depth / Math.max(.2, ray.dir.dot(forward()))); },
  end() { if (this.on == null) return; this.on = null; stage?.w.drop(); canvas.classList.remove('holding'); },
};
const fwd = V(), forward = () => view.cam.getWorldDirection(fwd);
const fingers = new Map(); let pinch = null;
function shoot(x, y) { aim(x, y); const at = ray.from.clone().addScaledVector(ray.dir, 1.2), b = stage.w.add({ shape: ['ball', .24], at, v: ray.dir.clone().multiplyScalar(34).addScaledVector(upNow, 1.6), mass: 16, round: true, fast: true, bounce: .2, floats: .5, stuff: 'metal', drag: .1, dies: stage.w.t + 14, parts: [{ g: ['ball', .24], m: 'gloss', c: 0x23262f }] }); stage.toys.push(b); sound.shot(); pad.rumble(.5, .3, 90); }
let blowAt = 0; function blow(x, y) { const h = pick(x, y), at = h ? h.at : aim(x, y).from.clone().addScaledVector(ray.dir, cam.far); if (now - blowAt < 55) return; blowAt = now; const d = ray.dir.clone(); d.y = Math.max(d.y, -.15) + .12; d.normalize(); const thin = Math.sqrt(1.2 / Math.max(.4, stage.air.thick)); stage.air.gust(at.clone().addScaledVector(ray.dir, -.6), d.clone().multiplyScalar(42 * thin), 2.6); view.burst({ at: at.clone().addScaledVector(ray.dir, -2.2), n: 5, colours: [0xffffff], speed: 1.2, size: .06, life: .5, fall: 0, m: 'glow', v: d.multiplyScalar(15), spread: 1.8 }); if (stage.water?.inside(at.x, at.z) && Math.random() < .5) stage.water.poke(at.x + d.x, at.z + d.z, .8, -.16); sound.blowing = 1; }

canvas.addEventListener('pointerdown', e => {
  sound.wake(); if (!stage) return; try { canvas.setPointerCapture(e.pointerId); } catch {} const f = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, turn: e.button === 2 || e.button === 1, pan: e.button === 1 || e.shiftKey, far: 0 }; fingers.set(e.pointerId, f); $('dares').hidden = true;
  const free = [...fingers.values()].filter(g => !g.holds); if (free.length === 2 && !f.turn) { const [a, b] = free; pinch = { l: Math.hypot(a.x - b.x, a.y - b.y), far: cam.wantFar, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; for (const g of free) { g.turn = true; g.pinched = true; } return; }
  if (f.turn || fingers.size > 1 && hold.on != null) { f.turn = true; return; }
  if (tool === 'hand') { const h = pick(f.x, f.y); hold.move(f.x, f.y); if (h && !h.t.fixed && hold.begin(h.t, h.at, e.pointerId)) f.holds = true; else f.turn = true; } else if (tool === 'wind') { f.blows = true; } else f.shoots = true;
});
addEventListener('pointermove', e => {
  const f = fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; f.far += Math.abs(dx) + Math.abs(dy);
  if (f.holds) return hold.move(f.x, f.y); if (f.blows) return; if (f.shoots && f.far > 14) { f.shoots = false; f.turn = true; }
  if (f.pinched && pinch) { const two = [...fingers.values()].filter(g => g.pinched); if (two.length > 1) { const [a, b] = two, l = Math.hypot(a.x - b.x, a.y - b.y), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; cam.wantFar = clamp(pinch.far * pinch.l / Math.max(20, l), 3, 70); move(x - pinch.x, y - pinch.y); pinch.x = x; pinch.y = y; } return; }
  if (f.turn && !f.pinched) { if (f.pan) move(dx, dy); else { cam.yaw -= dx * .0062; cam.pitch = clamp(cam.pitch + dy * .005, -.35, 1.45); looked = now; } }
});
function move(dx, dy) { cam.follow = false; const k = cam.far * .0016; cam.at.addScaledVector(right, -dx * k).addScaledVector(tmp.copy(view.cam.up), dy * k); }
function lift(e) { const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); if (f.holds) hold.end(); if (f.shoots && e.type === 'pointerup') shoot(f.x, f.y); if (f.pinched) pinch = null; }
addEventListener('pointerup', lift); addEventListener('pointercancel', lift); canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('wheel', e => { e.preventDefault(); const k = Math.exp(clamp(e.deltaY, -90, 90) * .0016); if (hold.on != null) hold.depth = clamp(hold.depth / k, 2, 60); else cam.wantFar = clamp(cam.wantFar * k, 3, 70); }, { passive: false });

// ---------- the toy tray ----------
let drag = null; const tray = $('tray');
function place(x, y, away = .5) { const h = pick(x, y); if (h && h.far * 170 < 90) { const u = tmp2.copy(stage.w.down(h.at)).normalize().negate(); if (!u.lengthSq()) u.copy(upNow); return { h, at: h.at.clone().addScaledVector(u, away) }; } return { h: null, at: ray.from.clone().addScaledVector(ray.dir, cam.far) }; }
tray.addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (!b || e.button) return; sound.wake(); drag = { toy: b.dataset.toy, pid: e.pointerId, x: e.clientX, y: e.clientY, out: false, mouse: e.pointerType === 'mouse', scroll: tray.scrollLeft }; });
addEventListener('pointermove', e => {
  if (!drag || drag.pid !== e.pointerId) return; const { clientX: x, clientY: y } = e; if (!drag.out) { if (drag.mouse && Math.abs(x - drag.x) > 6 && y > tray.getBoundingClientRect().top) { tray.scrollLeft = drag.scroll - (x - drag.x); drag.moved = true; } if (y > tray.getBoundingClientRect().top - 6) return; drag.out = drag.moved = true; if (TOYS[drag.toy].sticks) { const g = $('ghost'); g.src = photos[drag.toy]; g.hidden = false; if (!saved['stuck' + drag.toy]) toast(TOYS[drag.toy].sticks, 3200); } else { const { at } = place(x, y); const t = stage.toy(drag.toy, at); hold.move(x, y); if (t) hold.begin(t, t.com.clone(), e.pointerId); } }
  if (TOYS[drag.toy].sticks) $('ghost').style.transform = `translate(${x}px,${y}px)`; else hold.move(x, y);
});
function letGo(e) {
  if (!drag || drag.pid !== e.pointerId) return; const d = drag; drag = null; $('ghost').hidden = true; if (hold.on === e.pointerId) hold.end(); if (e.type === 'pointercancel') { dropped = performance.now(); return; } if (d.moved) dropped = performance.now();
  if (d.out && TOYS[d.toy].sticks) { const { h, at } = place(e.clientX, e.clientY, 1); stage.toy(d.toy, at, h?.t, h?.at); saved['stuck' + d.toy] = 1; save(); }
}
let dropped = -1e3; addEventListener('pointerup', letGo); addEventListener('pointercancel', letGo);
// A tap drops the toy in front of you. A balloon, rocket or parachute goes on whatever you touched last
tray.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || performance.now() - dropped < 60) return; const t = b.dataset.toy; sound.wake();
  if (TOYS[t].sticks) { const h = stage.hero, on = lastThing && !lastThing.gone && !lastThing.fixed ? lastThing : h?.doll ? h.doll.by.chest : h?.truck?.body || h?.boat?.body, top = on && stage.w.ray(on.com.clone().addScaledVector(upNow, 6), upNow.clone().multiplyScalar(-9)); const hit = on && !on.soft ? top?.t === on ? top.at : on.com.clone() : null; stage.toy(t, hit || cam.at.clone().addScaledVector(upNow, 2), hit ? on : null, hit); return; }
  const at = cam.at.clone().addScaledVector(upNow, 3.4).addScaledVector(right, (Math.random() - .5) * 2.4).addScaledVector(ahead, (Math.random() - .5) * 2 + (cam.follow ? 2.6 : .5)); stage.toy(t, at);
});
tray.addEventListener('wheel', e => { tray.scrollLeft += e.deltaY + e.deltaX; }, { passive: true });

// ---------- buttons, stick, keys ----------
$('worlds').replaceChildren(...ORDER.map(k => { const b = document.createElement('button'); b.dataset.id = k; b.setAttribute('aria-label', WORLDS[k].name); b.innerHTML = svg(ICONS[k]) + `<span>${WORLDS[k].name}</span>`; b.addEventListener('click', () => { if (k !== id) { sound.wake(); sound.whoosh(.25); open(k); } }); return b; }));
$('tools').replaceChildren(...[['hand', 'Hand'], ['cannon', 'Cannon'], ['wind', 'Blow']].map(([k, n]) => { const b = document.createElement('button'); b.dataset.tool = k; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', n); b.innerHTML = svg(ICONS[k]) + `<span>${n}</span>`; b.addEventListener('click', () => setTool(k)); return b; }));
$('sound').addEventListener('click', () => { saved.sound = sound.on = !sound.on; save(); $('sound').setAttribute('aria-pressed', sound.on); sound.wake(); }); sound.on = saved.sound; $('sound').setAttribute('aria-pressed', saved.sound);
$('again').addEventListener('click', () => { sound.whoosh(.3); restart(); });
const shut = v => { $('panel').toggleAttribute('data-shut', v); $('more').setAttribute('aria-expanded', !v); body.classList.toggle('shows-panel', !v); }; $('more').addEventListener('click', () => shut(!$('panel').hasAttribute('data-shut'))); shut(innerWidth < 900 || innerHeight < 560);
$('dare').addEventListener('click', () => { const h = $('dares').hidden; $('dares').hidden = !h; $('dare').setAttribute('aria-expanded', h); });
const st = $('stick'); let stickId = null; const nudge = e => { const r = st.getBoundingClientRect(), R = r.width / 2, x = (e.clientX - r.left - R) / (R * .72), y = (e.clientY - r.top - R) / (R * .72), l = Math.max(1, Math.hypot(x, y)); stick.x = x / l; stick.y = y / l; st.firstElementChild.style.transform = `translate(${stick.x * R * .5}px,${stick.y * R * .5}px)`; };
st.addEventListener('pointerdown', e => { e.preventDefault(); sound.wake(); stickId = e.pointerId; st.setPointerCapture(stickId); nudge(e); }); st.addEventListener('pointermove', e => e.pointerId === stickId && nudge(e)); for (const n of ['pointerup', 'pointercancel']) st.addEventListener(n, () => { stickId = null; stick.x = stick.y = 0; st.firstElementChild.style.transform = ''; });
const KEYS = { Space: { doll: 'jump', truck: 'brake' }, KeyE: { doll: 'grab' }, KeyF: { doll: 'punch' }, KeyX: { doll: 'flop', truck: 'flip', boat: 'flip' }, KeyH: { truck: 'horn' } }, WALK = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || !stage) return; const at = document.activeElement, onSlider = at?.type === 'range' && e.code.startsWith('Arrow'); if (onSlider) return; if (e.code === 'Space' && at?.tagName === 'BUTTON' && at.matches(':focus-visible')) return;
  if (WALK.includes(e.code)) { e.preventDefault(); keys.add(e.code); sound.wake(); return; } const a = KEYS[e.code]?.[stage.hero?.kind]; if (a) { e.preventDefault(); if (!e.repeat) act(a, true); return; } if (e.repeat) return;
  if (/^Digit[1-7]$/.test(e.code)) { const k = ORDER[e.code.slice(5) - 1]; if (k !== id) open(k); } else if (e.code === 'KeyR') restart(); else if (e.code === 'KeyQ') slow(); else if (e.code === 'KeyT') cycleTool(); else if (e.code === 'KeyM') $('sound').click();
});
addEventListener('keyup', e => { keys.delete(e.code); const a = KEYS[e.code]?.[stage?.hero?.kind]; if (a) act(a, false); }); addEventListener('blur', () => { keys.clear(); for (const a of [...held]) act(a, false); });
function slow() { speed = speed > .3 ? .2 : 1; const i = document.querySelector('[data-key=speed]'); if (i) { i.value = (speed - .08) / .92 * 100; i.style.setProperty('--at', i.value + '%'); } toast(speed < 1 ? 'Slow motion' : 'Normal speed', 1100); }
function cycleTool() { const l = ['hand', 'cannon', ...world.noGravity ? [] : ['wind']]; setTool(l[(l.indexOf(tool) + 1) % l.length]); }

// ---------- a controller ----------
let menu = false; const PAD = { doll: { a: 'jump', b: 'flop', x: 'punch', rt: 'grab', rb: 'grab' }, truck: { a: 'brake', x: 'horn', y: 'flip' }, boat: { y: 'flip' } };
scene({
  root: () => menu ? [$('panel'), $('top'), $('tray'), $('tools')] : null, first: () => $('panel').querySelector('button'), back() { menu = false; shut(innerWidth < 900); }, menu() { this.back(); },
  play(n) { sound.wake(); const a = PAD[stage?.hero?.kind]?.[n]; if (a) return act(a, true); if (n === 'menu') { menu = true; shut(false); } else if (n === 'left' || n === 'right') open(ORDER[(ORDER.indexOf(id) + (n === 'left' ? 6 : 1)) % 7]); else if (n === 'up') slow(); else if (n === 'down') restart(); else if (n === 'lb' || n === 'rb') shoot(innerWidth / 2, innerHeight * .46); },
  release(n) { const a = PAD[stage?.hero?.kind]?.[n]; if (a) act(a, false); },
  controls: () => [...{ doll: [['stick', 'Walk'], ['a', 'Jump'], ['x', 'Punch'], ['b', 'Flop'], ['rt', 'Grab, let go to throw']], truck: [['rt', 'Go'], ['lt', 'Brake and reverse'], ['stick', 'Steer'], ['a', 'Handbrake'], ['x', 'Horn'], ['y', 'Flip']], boat: [['stick', 'Steer and go'], ['y', 'Flip']] }[stage?.hero?.kind] || [], ['look', 'Look round'], ['lb', 'Fire the cannon'], ['up', 'Slow motion'], ['down', 'Start again'], [['left', 'right'], 'Another world'], ['menu', 'Toys and controls']],
});

// ---------- the loop ----------
function drive(dt) {
  const k = (...c) => c.some(x => keys.has(x)) ? 1 : 0; let x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + stick.x + pad.x, y = k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp') + stick.y + pad.y; x = clamp(x, -1, 1); y = clamp(y, -1, 1); const h = stage.hero; if (pad.rx || pad.ry) { cam.yaw -= pad.rx * dt * 2.6; cam.pitch = clamp(cam.pitch + pad.ry * dt * 1.7, -.35, 1.45); looked = now; } if (!h) return; const gas = clamp(-y + (h.kind === 'truck' ? pad.rt - pad.lt : 0), -1, 1);
  if (Math.hypot(x, y) > .15 || pad.rt || pad.lt) follow();
  if (h.kind === 'doll') { h.doll.go.copy(right).multiplyScalar(Math.abs(x) > .1 ? x : 0).addScaledVector(ahead, Math.abs(y) > .1 ? -y : 0); if (h.doll.flop && h.doll.go.lengthSq() > .1 && !held.has('flop')) h.doll.flop = false; h.doll.lift = clamp((.34 - cam.pitch) * 1.5, -.7, 1.1); }
  else if (h.kind === 'truck') stage.drive = { gas, turn: x, brake: held.has('brake') }; else h.boat.drive = { gas: clamp(-y, -1, 1), turn: x };
  // Dolls nobody steers look at what you are holding
  const t = stage.w.hand?.t; for (const d of stage.dolls) d.look = d === h.doll && cam.follow ? null : t && t.doll !== d ? t.com : null;
}
function heroAt(k, to) { const h = stage.hero, b = h.doll ? h.doll.by.hips : (h.truck || h.boat).body; to.copy(b.p0).lerp(b.p, k); return to.addScaledVector(upNow, h.kind === 'doll' ? .55 : .9); }
function look(dt, k) {
  // Up is away from the planet you are on
  const h = stage.hero, base = cam.follow && h ? heroAt(k, tmp) : cam.at, down = tmp2.copy(stage.w.pull ? stage.w.down(base) : UP).normalize(), want = stage.w.pull && cam.follow && down.lengthSq() > .5 ? down.negate() : UP; upNow.set(0, 1, 0).applyQuaternion(cam.up); q.setFromUnitVectors(upNow, want); cam.up.premultiply(new Quaternion().slerp(q, Math.min(1, dt * 5))).normalize(); upNow.set(0, 1, 0).applyQuaternion(cam.up);
  if (cam.follow && h) { cam.at.lerp(heroAt(k, tmp), 1 - Math.exp(-dt * (h.kind === 'truck' ? 14 : 9))); const v = h.truck || h.boat; if (v && now - looked > 1500 && Math.abs(v.speed) > 1.2) { const f = V(0, 0, 1).applyQuaternion(v.body.q), back = v.speed < -2 && h.truck ? 1 : -1, to = Math.atan2(f.x * back, f.z * back); let d = (to - cam.yaw) % (2 * PI); if (d > PI) d -= 2 * PI; if (d < -PI) d += 2 * PI; cam.yaw += d * Math.min(1, dt * 2.4); if (h.truck) cam.pitch += (.26 - cam.pitch) * dt * 1.2; } }
  cam.far += (cam.wantFar - cam.far) * Math.min(1, dt * 7); const c = Math.cos(cam.pitch); dir.set(Math.sin(cam.yaw) * c, Math.sin(cam.pitch), Math.cos(cam.yaw) * c).applyQuaternion(cam.up); let reach = cam.far;
  if (cam.follow) { const hit = stage.w.ray(cam.at, tmp.copy(dir).multiplyScalar(cam.far)); if (hit?.t.fixed && !hit.t.clear) reach = Math.max(2.2, hit.far * cam.far - .3); } cam.reach = (cam.reach || reach) + (reach - (cam.reach || reach)) * Math.min(1, dt * (reach < cam.reach ? 20 : 4));
  const C = view.cam; C.position.copy(cam.at).addScaledVector(dir, cam.reach); if (!stage.w.pull && id !== 'truck' && C.position.y < .25) C.position.y = .25; if (shake > .003) { C.position.add(tmp.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(shake)); shake *= Math.exp(-dt * 7); } C.up.copy(upNow); C.lookAt(cam.at); C.updateMatrixWorld(); view.focus = cam.at;
  right.set(1, 0, 0).applyQuaternion(C.quaternion); ahead.copy(upNow).cross(right).normalize();
}
let then = 0, slowFrames = 0, frames = 0, sum = 0, statusAt = 0;
function frame(time) {
  requestAnimationFrame(frame); now = time; const raw = (time - then) / 1000, dt = clamp(raw, .001, .05); then = time; if (!stage || paused) return; drive(dt); left = Math.min(left + dt * speed, STEP * 4); let hits = 0;
  while (left >= STEP) { left -= STEP; hold.update(); if (stage.hero?.boat) stage.hero.boat.update(stage.hero.boat.drive || { gas: 0, turn: 0 }); stage.w.step(); for (const t of stage.w.hits) { if (t.hit < 1.2 || t.doll && t.hit < 2.4 || hits++ > 7) continue; const big = clamp(Math.cbrt(t.mass / 14), .5, 2.4); sound.hit(t.stuff || 'soft', clamp((t.hit - .9) / 8, 0, 1) * clamp(big, .6, 1.4), far(t.p), big); if (t.squeak && t.hit > 2) sound.squeak(far(t.p)); if (t === stage.hero?.truck?.body && t.hit > 3) pad.rumble(clamp(t.hit / 14, 0, 1), .3, 110); } for (const t of stage.w.hits.slice(0, 0)); }
  for (const f of fingers.values()) if (f.blows) blow(f.x, f.y);
  const k = left / STEP; look(dt, k); view.draw(k, dt, stage.w.hand?.t); noises();
  if (world.status && time - statusAt > 120) { statusAt = time; const s = world.status(stage), e = $('status'); if (e.textContent !== s) e.textContent = s; e.hidden = !cam.follow; } else if (!world.status) $('status').hidden = true;
  // Too slow for this device: a little less sharp, step by step
  if (raw < .2) { sum += raw; if (++frames >= 50) { const ms = sum / frames * 1000; slowFrames = ms > 23 ? slowFrames + 1 : 0; if (slowFrames > 1 && view.level < 3) { view.detail(view.level + 1); slowFrames = -1; } frames = sum = 0; } }
}
function noises() {
  const h = stage.hero, t = h?.truck, w = stage.air; let wind = stage.tw?.speed ? clamp(stage.tw.speed / 25, 0, 1) * clamp(1.3 - far(stage.tw.at) / 26, .2, 1) : 0; wind = Math.max(wind, w.base.length() / 34, stage.lift ? stage.lift.speed / 33 * clamp(1.1 - far(stage.lift.at) / 34, .12, .6) : 0, sound.blowing ? .5 : 0, stage.w.things.some(x => x.fan) ? .16 : 0); if (h?.doll && cam.follow) wind = Math.max(wind, clamp((h.doll.by.chest.v.length() - 9) / 24, 0, .6)); sound.blowing = Math.max(0, (sound.blowing || 0) - .06); quiet = Math.max(0, quiet - .05); sound.skidding = (sound.skidding || 0) * .85;
  sound.keep({ engine: t && cam.follow ? { rpm: t.rpm || 700, gas: t.gas } : null, boat: h?.boat && cam.follow && h.boat.gas > .1 ? { rpm: 1500 + Math.abs(h.boat.speed) * 300, gas: .5 } : null, wind: wind * (speed < .5 ? .5 : 1), skid: sound.skidding, water: stage.water ? clamp(stage.water.waves * .6 + stage.water.whirl * .6, .05, 1) : 0, fizz: quiet });
}
const size = () => view?.size(innerWidth, innerHeight); addEventListener('resize', size); document.addEventListener('visibilitychange', () => { paused = document.hidden; sound.rest(paused); keys.clear(); then = performance.now(); });
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); boot('Your device stopped the 3D view.', true); });
function boot(text, retry) { body.classList.add('loading'); $('boot').innerHTML = `<b>Ragdoll Playground</b><span>${text}</span>${retry ? '<a href="">Load it again</a>' : ''}`; }

// ---------- start ----------
const bar = v => $('boot').querySelector('i')?.style.setProperty('--at', v + '%');
(async () => {
  try { view = new View(canvas); } catch { return boot('This needs 3D graphics (WebGL 2), and this browser has them turned off.'); }
  bar(25); try { await load('/vendor/jolt.wasm'); } catch (e) { console.error(e); return boot('The physics could not load.', true); } bar(65); await new Promise(r => setTimeout(r));
  try {
    // One stage at a time: each takes a good bite of the engine's memory
    const shoot1 = t => { const s = new Stage(), doll = t === 'cat' || t === 'dummy'; if (doll) s.w.add({ shape: ['box', 9, 1, 9], at: V(0, -.5, 0), fixed: true }); s.toy(t, V(0, 0, 0)); if (doll) { s.dolls[0].face.set(.45, 0, 1).normalize(); for (let i = 0; i < 70; i++) s.w.step(); } return s; }; photos = view.photos(Object.keys(TOYS), shoot1);
    bar(90); size(); const asked = new URLSearchParams(location.search).get('world'); $('ui').inert = false; open(WORLDS[asked] ? asked : WORLDS[saved.world] ? saved.world : 'ragdoll'); bar(100); then = performance.now(); requestAnimationFrame(frame); setTimeout(() => body.classList.remove('loading'), 60);
  } catch (e) { console.error(e); boot('Something broke while starting.', true); }
})();
window.neoPlayground = { get stage() { return stage; }, get view() { return view; }, cam, open, act, keys, saved, set speed(v) { speed = v; }, get id() { return id; }, setTool, frame: () => frame(performance.now()) };
