// Tower of the Caped Cat: climb floor by floor, cut through monsters, get stronger.
// This file is the fight: the cat, the monsters, hits, the camera. The rest is next to it:
// tower-rules.js (numbers and rooms), tower-art.js (pictures), tower-cape.js (the cloth),
// tower-sound.js (sounds and the meow music), tower-camp.js (the shop and the cards), tower-bosses.js.
import { box, text, clamp, lerp, INK, GOLD } from '/games/kit.js?v=20261227211303';
import * as A from '/games/tower-art.js?v=20261227211303';
import { makeCape } from '/games/tower-cape.js?v=20261227211303';
import { WEAPONS, weaponDamage, strengthOf, KINDS, BOSSES, bossOf, placeOf, toughness, fierceness, waves, makeRoom, standing } from '/games/tower-rules.js?v=20261227211303';
import { sound } from '/games/tower-sound.js?v=20261227211303';
import { bossMinds } from '/games/tower-bosses.js?v=20261227211303';
import { camp } from '/games/tower-camp.js?v=20261227211303';

const S = A.S, STEP = 1 / 120, GRAVITY = 800, LEAP = 292;
const sign = v => v < 0 ? -1 : 1, rand = (a, b) => a + Math.random() * (b - a), near = (v, to, by) => v < to ? Math.min(to, v + by) : Math.max(to, v - by);

export default host => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 300, H = 176, room, place, scene, cat, me, run, monsters = [], shots = [], bits = [], loot = [], words = [], rings = [], slashes = [], ghosts = [];
  let time = 0, left = 0, freeze = 0, slow = 1, slowFor = 0, shake = 0, flash = 0, stage = 'camp', stageFor = 0, queue = [], wind = { x: 0, y: 0 }, cam = { x: 0, y: 0 }, iris = 0, banner = null, brightness = 0, buffers = {}, attackers = 0, opened = 0;
  const cape = makeCape(), saved = camp.load(host), snd = sound(host);

  // ---------- the world: stones, planks and falling ----------
  const solid = (x, y) => room.at(Math.floor(x / S), Math.floor(y / S)) === '#';
  const floorAt = (x, from) => { for (let y = Math.max(0, Math.floor(from / S)); y < room.h; y++) if ('#='.includes(room.at(Math.floor(x / S), y))) return y * S; return room.ground * S; };
  function move(b, dt) {
    b.wall = 0;
    if (b.vx) {
      b.x += b.vx * dt; const e = b.x + sign(b.vx) * b.w / 2;
      if (!b.walls) for (let y = b.y - 1; y > b.y - b.h; y -= 7) if (solid(e, y)) { b.wall = sign(b.vx); b.x = b.vx > 0 ? Math.floor(e / S) * S - b.w / 2 - .01 : Math.floor(e / S) * S + S + b.w / 2 + .01; b.vx = 0; break; }
      b.x = clamp(b.x, S + b.w / 2, (room.w - 1) * S - b.w / 2);
    }
    const was = b.y; b.y += b.vy * dt; const wasDown = b.ground; b.ground = false;
    if (b.walls) { b.y = clamp(b.y, 3 * S, room.ground * S); return; }
    if (b.vy >= 0) {
      const row = Math.floor(b.y / S), top = row * S;
      for (const x of [b.x - b.w / 2 + 1, b.x, b.x + b.w / 2 - 1]) { const t = room.at(Math.floor(x / S), row); if (t === '#' || t === '=' && was <= top + .6 && !(b.drop > 0)) { b.y = top; if (!wasDown) b.landed = b.vy; b.vy = 0; b.ground = true; b.plank = t === '='; break; } }
    } else for (const x of [b.x - b.w / 2 + 1, b.x + b.w / 2 - 1]) if (solid(x, b.y - b.h)) { b.y = Math.floor((b.y - b.h) / S) * S + S + b.h + .01; b.vy = 0; break; }
  }

  // ---------- things that make a hit feel like a hit ----------
  const jolt = (hold, much) => { freeze = Math.max(freeze, hold); if (!calm) shake = Math.min(1, Math.max(shake, much)); };
  const bit = (x, y, vx, vy, k, life = .4, size = 2, g = 500) => { if (bits.length < 260) bits.push({ x, y, vx, vy, k, life, t: 0, size, g }); };
  const burst = (x, y, colours, n, power, up = 40, size = 2) => { for (let i = 0; i < n; i++) { const a = rand(0, 6.28), v = rand(.3, 1) * power; bit(x, y, Math.cos(a) * v, Math.sin(a) * v - up, colours[i % colours.length], rand(.25, .6), i % 3 ? size : size + 1); } };
  const dust = (x, y, n, dir = 0) => { for (let i = 0; i < n; i++) bit(x + rand(-4, 4), y - 1, rand(-34, 34) - dir * 40, rand(-26, -4), i % 2 ? '#b8bdd0' : '#8088a6', rand(.2, .42), 2 + i % 2, 40); };
  const say = (x, y, s, k = INK, big = false) => words.push({ x: x + rand(-5, 5), y, s, k, t: 0, big, vx: rand(-14, 14) });
  const ring = (x, y, r, k, life = .3) => rings.push({ x, y, r, k, t: 0, life });
  const buzz = () => host.buzz();

  // ---------- floors ----------
  function enter(floor) {
    run.floor = floor; place = A.PLACES[placeOf(floor)]; room = makeRoom(floor); queue = waves(floor);
    scene = { front: A.roomPicture(room, place), back: A.backPicture(Math.ceil(room.w * S * .55) + 420, 250, place, floor) };
    monsters = []; shots = []; bits = []; loot = []; words = []; rings = []; slashes = []; ghosts = [];
    Object.assign(cat, { x: room.start * S, y: room.ground * S, vx: 0, vy: 0, face: room.door * S > room.start * S ? 1 : -1, hold: 0, dash: 0, swing: null, safe: 1.2 });
    cat.tail.forEach(q => { q.x = cat.x; q.y = cat.y - 6; });
    cape.put(neck()); cam = aim(); stage = 'enter'; stageFor = 0; iris = 0; wind.x = 0; opened = 0;
    banner = { big: room.boss ? BOSSES[room.boss].name : `Floor ${floor}`, small: room.boss ? `Floor ${floor}` : (floor - 1) % 5 ? '' : place.name, t: 0 };
    run.saved = { floor, hp: run.hp, powers: { ...run.powers }, coins: run.coins, kills: run.kills, lived: run.lived, token: host.token() }; saved.run = run.saved; camp.save();
    snd.music(room.boss ? 'boss' : ['climb', 'deep', 'climb', 'deep'][placeOf(floor)], placeOf(floor)); snd.heat(.55);
    if (room.boss) snd.play('roar'); board();
  }
  function board() { host.stats([['Floor', run.floor], ['Coins', saved.coins]]); }
  function reckon() { const had = me?.health; me = strengthOf(saved, run.powers, A.ARMOUR[saved.armour].defence); if (had) run.hp = Math.min(me.health, run.hp + Math.max(0, me.health - had)); run.hp = Math.min(run.hp, me.health); }
  const mainWeapon = () => WEAPONS[saved.main], sideWeapon = () => WEAPONS[saved.side], levelOf = n => saved.levels[n] || 1;

  function spawn(kind, x, y, now) {
    const k = KINDS[kind] || BOSSES[kind], t = k.boss ? (run.floor <= 20 ? 1 : toughness(run.floor) / toughness(((run.floor - 1) % 20) + 1)) : toughness(run.floor);
    const m = { kind, k, x, y, vx: 0, vy: 0, w: k.w, h: k.h, hp: k.hp * t, full: k.hp * t, face: sign(cat.x - x), t: rand(0, 2), act: 0, wait: rand(.3, 1), born: now ? 0 : .75, hit: 0, stun: 0, walls: k.walls, ground: false, step: 0, mode: 'walk', modeFor: 0, id: Math.random() };
    monsters.push(m);
    if (!now) { ring(x, y - k.h / 2, k.boss ? 40 : 14, '#b48cff', .7); snd.play('appear', pan(x)); }
    return m;
  }
  const pan = x => clamp((x - cam.x - W / 2) / W * 1.4, -.8, .8);
  function nextWave() {
    const group = queue.shift(), spots = standing(room);
    if (room.boss) { const m = spawn(group[0], room.w * S / 2 + (room.floor % 2 ? 60 : -60), room.ground * S); m.wait = 1.4; return; }
    for (const kind of group) {
      const k = KINDS[kind], far = spots.filter(([x]) => Math.abs(x * S + 8 - cat.x) > 70 && Math.abs(x * S + 8 - cat.x) < 330), [x, y] = (far.length ? far : spots)[Math.floor(Math.random() * (far.length || spots.length))];
      const tall = k.h / S; let Y = (y + 1) * S; if (k.flies) Y = clamp(Y - rand(20, 60), 4 * S + tall, room.ground * S - 10);
      spawn(kind, x * S + 8, Y).born = rand(.6, 1.1);
    }
  }

  // ---------- the cat ----------
  const neck = () => cat.down && cat.ground ? { x: cat.x + cat.face * 2, y: cat.y - 7, face: cat.turn, vx: 0, vy: 0 } : ({ x: cat.x - cat.face * 5 + cat.lean, y: cat.y - 14 + (cat.squash < 0 ? 1 : 0), face: cat.turn, vx: cat.vx, vy: cat.vy });
  const newCat = () => ({ x: 60, y: 192, vx: 0, vy: 0, w: 10, h: 18, face: 1, turn: 1, ground: true, coyote: 0, jumps: 0, dash: 0, dashWait: 0, dashHit: null, swing: null, combo: 0, comboFor: 0, shoot: 0, shootWait: 0, safe: 0, hold: 0, squash: 0, squashV: 0, lean: 0, stride: 0, drop: 0, energy: 5, t: 0, blink: 2, hits: 0, down: 0, hurt: 0, tail: Array.from({ length: 7 }, () => ({ x: 60, y: 186 })), armour: 'none' });
  const wants = key => { if (time - (buffers[key] ?? -9) < .14) { buffers[key] = -9; return true; } return false; };
  const holding = (...keys) => keys.some(k => host.held.has(k));
  const JUMPS = ['go', 'up'], HITS = ['KeyJ', 'KeyZ', 'mouse', 'hit'], SHOTS = ['KeyK', 'KeyX', 'shoot'], DASHES = ['ShiftLeft', 'ShiftRight', 'KeyL', 'KeyC', 'dash'];

  function jump(double) {
    cat.vy = -LEAP * (double ? .92 : 1); cat.ground = false; cat.coyote = 0; cat.squashV = 26; cat.cut = true; snd.play(double ? 'jump2' : 'jump');
    dust(cat.x, cat.y, 5); if (double) ring(cat.x, cat.y, 9, '#d9e4ff', .22); if (Math.random() < .16) snd.meow('mip');
  }
  function control(dt) {
    const dir = (holding('right') ? 1 : 0) - (holding('left') ? 1 : 0), top = 104 * me.speed;
    cat.t += dt; for (const k of ['coyote', 'dashWait', 'safe', 'drop', 'comboFor', 'shootWait', 'hold', 'hurt', 'down']) cat[k] = Math.max(0, cat[k] - dt);
    cat.energy = Math.min(me.energy, cat.energy + me.refill * dt);
    if (cat.ground) { cat.coyote = .09; cat.jumps = run.powers.jump ? 1 : 0; }
    if (cat.dash > 0) {
      cat.dash -= dt; cat.vx = cat.dashDir * 290; cat.vy = 0; if ((cat.trail -= dt) < 0) { cat.trail = .022; ghosts.push({ x: cat.x, y: cat.y, face: cat.face, t: 0 }); }
      if (run.powers.dash) for (const m of monsters) if (!m.born && !cat.dashHit.has(m.id) && Math.abs(m.x - cat.x) < m.w / 2 + 12 && cat.y > m.y - m.h && cat.y - 18 < m.y) { cat.dashHit.add(m.id); strike(m, 9 * run.powers.dash * me.power, cat.dashDir, 60); }
      if (cat.dash <= 0) { cat.vx = cat.dashDir * top * .9; cat.safe = Math.max(cat.safe, .06); }
    } else if (cat.hold <= 0) {
      const slowed = cat.swing && cat.ground ? .72 : 1, pull = cat.ground ? dir ? sign(dir) === sign(cat.vx) || !cat.vx ? 1000 : 1700 : 1150 : dir ? 820 : 260;
      cat.vx = near(cat.vx, dir * top * slowed, pull * dt); if (dir && !(cat.swing && cat.swing.t < cat.swing.time * .7)) { if (dir !== cat.face && cat.ground && Math.abs(cat.vx) > 60) dust(cat.x, cat.y, 3, -dir); cat.face = dir; }
    }
    if (time - (buffers.jump ?? -9) < .14) {   // pressed a moment too early still counts
      let done = true;
      if (holding('down') && cat.ground && cat.plank) { cat.drop = .16; cat.ground = false; cat.coyote = 0; cat.y += 1; }
      else if (cat.ground || cat.coyote > 0) jump(); else if (cat.jumps > 0) { cat.jumps--; jump(true); } else done = false;
      if (done) buffers.jump = -9;
    }
    if (cat.cut && cat.vy < -70 && !holding(...JUMPS)) { cat.vy *= .5; cat.cut = false; }
    if (cat.dash <= 0) {
      const glide = run.powers.glide && cat.vy > 20 && holding(...JUMPS), hang = Math.abs(cat.vy) < 42 && holding(...JUMPS) ? .55 : 1;
      cat.vy = Math.min(cat.swing?.plunge ? 380 : glide ? 46 : 330, cat.vy + GRAVITY * hang * (cat.vy > 0 ? 1.18 : 1) * dt); cat.glide = glide;
    }
    if (cat.dashWait <= 0 && wants('dash')) { cat.dash = .17; cat.dashWait = Math.max(.38, .62 / me.haste); cat.dashDir = dir || cat.face; cat.face = cat.dashDir; cat.safe = Math.max(cat.safe, .21); cat.trail = 0; cat.dashHit = new Set(); cat.swing = null; snd.play('dash'); dust(cat.x, cat.y, 7, cat.dashDir); if (!calm) shake = Math.max(shake, .16); }
    if ((holding(...HITS) || time - (buffers.hit ?? -9) < .16) && (!cat.swing || cat.swing.t > cat.swing.time * .82) && cat.dash <= 0 && !cat.shoot) { buffers.hit = -9; startSwing(dir); }
    if ((holding(...SHOTS) || time - (buffers.shoot ?? -9) < .16) && cat.shootWait <= 0 && !cat.shoot && cat.dash <= 0 && (!cat.swing || cat.swing.t > cat.swing.time * .6)) { buffers.shoot = -9; startShot(); }
    if (cat.swing) swinging(dt);
    if (cat.shoot > 0) { const was = cat.shoot; cat.shoot -= dt; if (was > cat.shootAt && cat.shoot <= cat.shootAt) loose(); if (cat.shoot < 0) cat.shoot = 0; }
    cat.landed = 0; const vy = cat.vy; move(cat, dt);
    if (cat.landed) { if (vy > 90) { cat.squashV = -Math.min(34, vy * .1); dust(cat.x, cat.y, vy > 240 ? 8 : 4); snd.play('land', 0, clamp(vy / 330, .3, 1)); } if (cat.swing?.plunge) { cat.swing = null; ring(cat.x, cat.y, 20, '#ffffff', .2); jolt(.03, .3); area(cat.x, cat.y - 6, 26, blow() * .6, 90); } }
    // spikes bite, and throw you off them
    if (room.at(Math.floor(cat.x / S), Math.floor((cat.y - 2) / S)) === '^' && cat.vy >= 0) { hurt(10, cat.x - cat.face * 4, true); cat.vy = -210; }
    if (cat.ground && Math.abs(cat.vx) > 8) { const s = cat.stride; cat.stride += Math.abs(cat.vx) * dt * .16; if (Math.floor(s / Math.PI) !== Math.floor(cat.stride / Math.PI)) { snd.play('step'); if (Math.random() < .5) dust(cat.x - cat.face * 4, cat.y, 1); } } else if (cat.ground) cat.stride = 0;
    settle(dt);
  }
  // Springs for the squash, the lean, the tail and the cape
  function settle(dt) {
    cat.squashV += (-cat.squash * 420 - cat.squashV * 19) * dt; cat.squash += cat.squashV * dt; cat.squash = clamp(cat.squash, -3, 2);
    cat.lean = near(cat.lean, clamp(cat.vx / 80, -1.4, 1.4) * cat.face * (cat.dash > 0 ? 2 : 1), 14 * dt); cat.turn = near(cat.turn, cat.face, 14 * dt) || .01;
    if ((cat.blink -= dt) < -.12) cat.blink = rand(1.6, 4.5);
    cat.tail.forEach((q, i) => {
      const curl = Math.sin(cat.t * 3.4 - i * .55) * (1 + i * .35), X = cat.x - cat.face * (4 + i * 1.75), Y = cat.y - 5 - Math.max(0, i - 3) * 1.1 + curl * (cat.ground ? .6 : .4) - clamp(cat.vy / 60, -3, 4) * i * .35, f = Math.min(1, dt * (30 - i * 2.8));
      q.x += (X - q.x) * f; q.y += (Math.min(Y, floorAt(cat.x, cat.y - 4) - 3) - q.y) * f;
    });
    const n = neck(); cape.step(n, wind, x => { const y = floorAt(x, cat.y - 8); return Math.abs(y - cat.y) < 40 || y > cat.y ? y : 999; });
  }

  // ---------- fighting ----------
  const blow = () => weaponDamage(saved.main, levelOf(saved.main)) * me.power;
  function startSwing(dir) {
    const w = mainWeapon();
    if (!cat.ground && holding('down')) { cat.swing = { t: 0, time: .8, plunge: true, hit: new Set() }; cat.vy = Math.max(cat.vy, 240); snd.play('swing', 0, 1, .8); return; }
    cat.combo = cat.comboFor > 0 ? (cat.combo + 1) % 3 : 0; const third = cat.combo === 2, time = w.time * (third ? 1.25 : 1) / me.haste;
    cat.swing = { t: 0, time, n: cat.combo, third, hit: new Set(), dir: cat.face, reach: w.reach * me.reach * (third ? 1.18 : 1) }; cat.comboFor = time + .32;
    if (dir) cat.face = cat.swing.dir = dir; if (cat.ground) cat.vx += cat.face * (third ? 95 : 45) * (dir ? 1 : .6); else if (cat.vy > -40) cat.vy = Math.min(cat.vy, -28);
    snd.play('swing', 0, third ? 1 : .8, saved.main === 'axe' ? .62 : saved.main === 'spear' ? 1.25 : 1 + cat.combo * .1); if (third && Math.random() < .5) snd.meow('hya');
  }
  // The angle of the weapon through a swing, facing right. 0 points ahead, negative is up.
  function angleOf(s) {
    if (s.plunge) return 1.57; const u = clamp(s.t / s.time), e = u < .16 ? -.12 * u / .16 : 1 - (1 - (u - .16) / .84) ** 4;
    if (saved.main === 'spear') return s.third ? lerp(-2.4, .5, e) : [-.08, .12][s.n % 2];
    return s.n === 1 ? lerp(1.35, -1.9, e) : s.third ? lerp(-2.7, 1.5, e) : lerp(-2.1, 1.15, e);
  }
  function swinging(dt) {
    const s = cat.swing, w = mainWeapon(); s.t += dt; const u = s.t / s.time;
    if (s.plunge) {
      for (const m of monsters) if (!m.born && !s.hit.has(m.id) && Math.abs(m.x - cat.x) < m.w / 2 + 9 && cat.y > m.y - m.h - 6 && cat.y - 8 < m.y) { s.hit.add(m.id); strike(m, blow() * 1.25, sign(m.x - cat.x), 40, { top: true }); cat.vy = -250; cat.cut = false; cat.swing = null; cat.jumps = run.powers.jump ? 1 : 0; cat.dashWait = 0; return; }
      if (s.t > s.time) cat.swing = null; return;
    }
    if (u > .14 && u < .62) {
      if (!s.slash) { s.slash = true; slashes.push({ s, spear: saved.main === 'spear' && !s.third, t: 0, life: s.time * .62, reach: s.reach, face: s.dir, n: s.n, third: s.third }); if (s.third && levelOf(saved.main) >= 5) shots.push({ x: cat.x + s.dir * 14, y: cat.y - 11, vx: s.dir * 250, vy: 0, mine: true, art: 'wave', damage: blow() * .8, life: .5, through: new Set(), r: 11, g: 0 }); }
      const spear = saved.main === 'spear' && !s.third, x0 = cat.x - s.dir * (s.third ? 14 : 6), x1 = cat.x + s.dir * s.reach, top = cat.y - (spear ? 19 : 33), low = cat.y + (spear ? 1 : 5), [a, b] = [Math.min(x0, x1), Math.max(x0, x1)];
      for (const m of monsters) if (!m.born && !s.hit.has(m.id) && m.x + m.w / 2 > a && m.x - m.w / 2 < b && m.y > top && m.y - m.h < low) { s.hit.add(m.id); strike(m, blow() * (s.third ? 1.6 : 1), s.dir, w.push * (s.third ? 1.6 : 1), { third: s.third }); }
      for (const q of shots) if (!q.mine && q.x > a - 5 && q.x < b + 5 && q.y > top - 4 && q.y < low + 4) {   // send it back
        q.mine = true; q.vx = s.dir * Math.max(210, Math.abs(q.vx) * 1.5); q.vy = -q.vy * .3; q.damage = Math.max(q.damage * 2, blow() * 1.5); q.homing = 0; q.g = 0; q.life = 2; q.through = null; jolt(.05, .25); burst(q.x, q.y, ['#ffffff', '#ffd84d'], 7, 120, 0); ring(q.x, q.y, 10, '#ffffff', .18); snd.play('parry', pan(q.x)); cat.energy = Math.min(me.energy, cat.energy + 1);
      }
    }
    if (u >= 1) cat.swing = null;
  }
  function startShot() {
    const w = sideWeapon();
    if (cat.energy < w.cost) { cat.shootWait = .3; cat.empty = .4; snd.play('nope'); return; }
    cat.energy -= w.cost; cat.shoot = w.time / me.haste; cat.shootAt = cat.shoot * .55; cat.shootWait = cat.shoot + .06; cat.swing = null; if (saved.side === 'bow') snd.play('draw');
  }
  // Aim at the nearest monster ahead, but only a little up or down
  function target() { let best = null, d = 260; for (const m of monsters) { if (m.born) continue; const dx = (m.x - cat.x) * cat.face, dy = m.y - m.h / 2 - (cat.y - 11), far = Math.hypot(dx, dy); if (dx > 6 && Math.abs(dy) < dx * .8 + 10 && far < d) { d = far; best = m; } } return best; }
  function loose() {
    const w = sideWeapon(), many = 1 + (run.powers.arrows || 0) + (saved.side === 'bow' && levelOf('bow') >= 5 ? 1 : 0), m = target(), damage = weaponDamage(saved.side, levelOf(saved.side)) * me.power, x = cat.x + cat.face * 12, y = cat.y - 11;
    const a = m ? clamp(Math.atan2(m.y - m.h / 2 - y, Math.abs(m.x - x)), -.6, .6) : 0;
    for (let i = 0; i < many; i++) { const b = a + (i - (many - 1) / 2) * .13, v = saved.side === 'bow' ? 330 : 175; shots.push({ x, y, vx: Math.cos(b) * v * cat.face, vy: Math.sin(b) * v, mine: true, art: saved.side === 'bow' ? 'arrow' : 'star', damage: w === WEAPONS.staff && i ? damage * .6 : damage, life: 1.6, r: 5, g: saved.side === 'bow' ? 30 : 0, blast: saved.side === 'staff' ? levelOf('staff') >= 5 ? 40 : 28 : 0, homing: saved.side === 'staff' ? 3 : 0 }); }
    cat.vx -= cat.face * 40; if (!cat.ground && cat.vy > 0) cat.vy = Math.min(cat.vy, -30); snd.play(saved.side === 'bow' ? 'shoot' : 'magic'); burst(x, y, saved.side === 'bow' ? ['#ffffff'] : ['#b48cff', '#ffffff'], 4, 60, 0, 1);
  }
  const area = (x, y, r, damage, push) => { for (const m of [...monsters]) if (!m.born && Math.hypot(clamp(x, m.x - m.w / 2, m.x + m.w / 2) - x, clamp(y, m.y - m.h, m.y) - y) < r) strike(m, damage, sign(m.x - x), push, { quiet: true }); };

  function strike(m, damage, dir, push, { third, top, quiet, plain } = {}) {
    if (m.hp <= 0) return; const bx = m.x - dir * m.w / 3, by = clamp(cat.y - 11, m.y - m.h + 3, m.y - 4), y = quiet || top ? m.y - m.h / 2 : by;
    if (m.kind === 'knight' && m.act !== 2 && !m.open && !top && !quiet && dir === -m.face) {   // behind the shield
      if (saved.main === 'axe' || third) { m.open = 3; m.stun = .5; snd.play('crack', pan(m.x)); burst(bx, y, ['#d8a22c', '#fff2a8', '#2f4fae'], 12, 130); say(m.x, m.y - m.h - 4, 'Shield down', GOLD); jolt(.09, .5); }
      else { m.vx = dir * 40; cat.vx = -dir * 110; burst(bx, y, ['#fff2a8', '#ffffff'], 6, 110, 0, 1); snd.play('clink', pan(m.x)); jolt(.04, .2); return; }
    }
    const crit = !plain && Math.random() < me.crit; damage = Math.max(1, Math.round(damage * rand(.92, 1.08) * (crit ? 2 : 1)));
    m.hp -= damage; m.hit = m.k.boss ? .045 : .1; const dead = m.hp <= 0, heavy = m.k.heavy;
    if (!plain) {
      m.vx = dir * push / heavy; if (!m.k.boss) { m.vy = m.k.flies ? -20 : Math.min(m.vy, -(third ? 130 : 62) / heavy); m.stun = Math.max(m.stun, third ? .4 : .24); if (heavy < 1.5 || third) { m.act = 0; m.mode = 'walk'; m.wait = Math.max(m.wait, .3); } }
      if (!quiet) { cat.energy = Math.min(me.energy, cat.energy + .5); cat.vx -= dir * 18; }
      jolt(dead ? .085 : crit || third ? .075 : .045, dead ? .42 : crit || third ? .38 : .2); burst(bx, y, crit ? ['#ffd84d', '#ffffff', '#ff9a3d'] : ['#ffffff', '#d9e4ff', m.k.boss ? '#ff3346' : '#ff8f8a'], crit ? 13 : 8, 150, 20); ring(bx, y, crit ? 13 : 8, crit ? GOLD : '#ffffff', .14);
      snd.play(crit ? 'crit' : 'hit', pan(m.x), third ? 1 : .8, heavy > 1.5 ? .75 : 1);
      if (run.powers.fire) m.burn = 2.2; if (run.powers.frost) m.cold = 2;
      if (run.powers.storm && !quiet && ++cat.hits % 5 === 0) { const near = monsters.filter(o => o !== m && !o.born && o.hp > 0 && Math.hypot(o.x - m.x, o.y - m.y) < 130).slice(0, 1 + run.powers.storm * 2); for (const o of [m, ...near]) { rings.push({ bolt: [m.x, m.y - m.h / 2, o.x, o.y - o.h / 2], t: 0, life: .2, k: '#ffd84d' }); strike(o, 12 * me.power * run.powers.storm, dir, 30, { quiet: true }); } snd.play('zap', pan(m.x)); }
    }
    say(m.x, m.y - m.h - 2, damage, crit ? GOLD : plain ? '#ff9a3d' : INK, crit);
    if (m.hp <= 0 && !m.dead) kill(m, dir);
  }
  function kill(m, dir) {
    m.dead = true; run.kills++; saved.kills++; const cy = m.y - m.h / 2;
    if (run.powers.vampire) heal(2 * run.powers.vampire, true);
    if (m.k.boss) { m.dying = 1.9; m.hp = 0; m.act = 1; slow = .25; slowFor = .7; flash = .5; jolt(.22, 1); snd.play('bossdown'); snd.hum(false); snd.heat(0); shots = shots.filter(s => s.mine); for (const o of monsters) if (o !== m && !o.dead) { o.hp = 0; kill(o, dir); } return; }
    monsters.splice(monsters.indexOf(m), 1); snd.play('kill', pan(m.x)); buzz();
    const colours = { zombie: ['#63994f', '#93c56a', '#744178'], rat: ['#766878', '#d98a94'], skeleton: ['#fbf6e4', '#d8d0b8'], bat: ['#5e3a80', '#8d5fb5'], slime: ['#36c49a', '#8df5c4'], mini: ['#36c49a', '#8df5c4'], ghost: ['#a9bbf0', '#e6edff'], knight: ['#6f7b9e', '#b4c0df', '#d8a22c'], witch: ['#4b2a87', '#7748c8', '#93c56a'] }[m.kind];
    burst(m.x, cy, colours, 18, 170, 60, 3); burst(m.x, cy, ['#ffffff'], 5, 90, 10); ring(m.x, cy, 18, '#ffffff', .22);
    drop(m.x, cy, Math.round(m.k.coins * (1 + run.floor * .04) * (1 + me.luck * .03) + Math.random() * .8)); if (Math.random() < .07 + me.luck * .012) loot.push({ kind: 'heart', x: m.x, y: cy, vx: dir * 30, vy: -130, t: 0 });
    if (m.kind === 'slime') for (const d of [-1, 1]) { const n = spawn('mini', m.x + d * 5, m.y - 3, true); n.vx = d * 80; n.vy = -150; n.stun = .35; }
    if (!queue.length && !monsters.some(o => !o.dead)) { slow = .22; slowFor = .38; jolt(.1, .5); }
  }
  const drop = (x, y, n) => { while (n > 0) { const v = n >= 10 ? 5 : 1; n -= v; loot.push({ kind: 'coin', v, x, y, vx: rand(-70, 70), vy: rand(-190, -80), t: rand(0, 1) }); } };
  function heal(n, quiet) { const was = run.hp; run.hp = Math.min(me.health, run.hp + n); const got = Math.round(run.hp - was); if (got > 0) { say(cat.x, cat.y - 26, '+' + got, '#4fd46b'); if (!quiet) for (let i = 0; i < 8; i++) bit(cat.x + rand(-8, 8), cat.y - rand(2, 18), rand(-10, 10), rand(-50, -20), i % 2 ? '#4fd46b' : '#9df0a4', .6, 2, -20); } }
  function hurt(n, fromX, always) {
    if (cat.safe > 0 || cat.dash > 0 && !always || run.over || stage === 'leave' || stage === 'camp') return false;
    n = Math.max(1, Math.round(n * (1 - me.shield))); run.hp -= n; const dir = sign(cat.x - fromX);
    cat.safe = 1; cat.hold = .2; cat.hurt = .3; cat.vx = dir * 150; cat.vy = -130; cat.swing = null; cat.shoot = 0; flash = .22; jolt(.1, .75); say(cat.x, cat.y - 28, '-' + n, '#ff5a66', true); burst(cat.x, cat.y - 11, ['#fdf4e6', '#ff3346', '#e6dcc0'], 12, 140); snd.play('hurt'); snd.meow('ow'); buzz();
    if (run.hp <= 0) {
      if (run.powers.life && !run.lived) { run.lived = true; run.hp = me.health * .5; cat.safe = 2.5; slow = .2; slowFor = .7; flash = .4; ring(cat.x, cat.y - 10, 70, GOLD, .6); area(cat.x, cat.y - 10, 90, 30 * me.power, 260); snd.play('life'); say(cat.x, cat.y - 40, 'Ninth life!', GOLD, true); return true; }
      run.hp = 0; run.over = true; cat.down = 9; cat.vy = -220; slow = .3; slowFor = 1; snd.music(null); snd.meow('sad'); saved.run = null; saved.best = Math.max(saved.best, run.floor); camp.save();
      host.over({ score: run.floor, title: run.floor > (host.best() || 0) ? '' : 'The tower wins', say: `${run.kills} monsters, ${run.coins} coins`, wait: 1700, again: 'Back to camp' });
    }
    return true;
  }
  const shoot = o => shots.push({ life: 4, r: 4, g: 0, homing: 0, ...o, mine: false });
  const touching = (m, grow = 0) => Math.abs(m.x - cat.x) < m.w / 2 + 4 + grow && cat.y > m.y - m.h - grow && cat.y - 15 < m.y + grow;
  const bite = (m, more = 1) => hurt(m.k.hit * fierceness(run.floor) * more, m.x);

  // ---------- how monsters think ----------
  const world = { S, get cat() { return cat; }, get room() { return room; }, get run() { return run; }, get monsters() { return monsters; }, wind, shoot, bite, touching, spawn, ring, burst, dust, jolt, bit, snd, pan, hurt, sign, rand, clamp, fierce: () => fierceness(run.floor), get loot() { return loot; }, calm };
  const mode = (m, name, secs, act = 0) => { m.mode = name; m.modeFor = secs; m.act = act; };
  function climb(m) {   // up to a plank above, or down through the one under it
    if (!m.ground) return; const up = cat.y < m.y - 20, down = cat.y > m.y + 20;
    if (m.wall) m.vy = -235; else if (up && Math.random() < .012 && [1, 2, 3].some(i => '=#'.includes(room.at(Math.floor(m.x / S), Math.floor(m.y / S) - i)))) m.vy = -300; else if (down && m.plank && Math.random() < .03) m.drop = .25;
    // don't walk onto spikes: jump over them
    if (room.at(Math.floor((m.x + sign(m.vx) * 12) / S), room.ground - 1) === '^' && m.y > (room.ground - .5) * S) m.vy = -250;
  }
  const minds = {
    zombie(m, dt, dx, far) {
      if (m.mode === 'ready') { m.vx = near(m.vx, 0, 400 * dt); if (m.modeFor <= 0) { mode(m, 'lunge', .24, 2); m.vx = m.face * 130; snd.play('swipe', pan(m.x)); } }
      else if (m.mode === 'lunge') { if (touching(m, 5) && sign(cat.x - m.x) === m.face) bite(m); if (m.modeFor <= 0) { mode(m, 'walk', 0); m.wait = rand(.7, 1.3); } }
      else { m.face = sign(dx); m.vx = near(m.vx, m.face * m.k.speed * (1 + m.id * .5), 300 * dt); climb(m); if (far < 26 && Math.abs(cat.y - m.y) < 18 && m.wait <= 0 && attackers < 2) { mode(m, 'ready', .42, 1); snd.play('groan', pan(m.x)); } }
    },
    rat(m, dt, dx, far) {
      if (m.mode === 'ready') { m.vx = near(m.vx, 0, 500 * dt); if (m.modeFor <= 0) { mode(m, 'leap', .6, 2); m.vx = m.face * 175; m.vy = -150; m.ground = false; } }
      else if (m.mode === 'leap') { if (touching(m)) bite(m); if (m.ground && m.modeFor < .5) { mode(m, 'flee', rand(.4, .8)); } }
      else { const away = m.mode === 'flee' ? -1 : 1; if (away > 0 || m.wall) m.face = sign(dx) * away; m.vx = near(m.vx, m.face * m.k.speed, 600 * dt); climb(m); if (m.mode === 'flee' && m.modeFor <= 0) mode(m, 'walk', 0); if (m.mode === 'walk' && far < 52 && Math.abs(cat.y - m.y) < 30 && m.wait <= 0 && attackers < 3) { mode(m, 'ready', .26, 1); snd.play('squeak', pan(m.x)); } }
    },
    skeleton(m, dt, dx, far) {
      if (m.mode === 'ready') { m.vx = near(m.vx, 0, 400 * dt); m.face = sign(dx); if (m.modeFor <= 0) { const v = 185, y = m.y - 13, flight = Math.abs(dx) / v; shoot({ x: m.x + m.face * 12, y, vx: m.face * v, vy: clamp((cat.y - 11 - y) / Math.max(.2, flight), -110, 110) - 12, g: 24, art: 'bone', damage: m.k.hit * fierceness(run.floor) }); mode(m, 'rest', .3, 2); snd.play('shoot', pan(m.x), .6, .8); m.wait = rand(1.2, 2.2); } }
      else { if (m.mode === 'rest' && m.modeFor <= 0) mode(m, 'walk', 0); const to = far < 62 ? -sign(dx) : far > 150 ? sign(dx) : 0; m.face = to && far > 62 ? to : sign(dx); m.vx = near(m.vx, to * m.k.speed, 260 * dt); climb(m); if (far < 200 && m.wait <= 0 && Math.abs(cat.y - m.y) < 80) mode(m, 'ready', .62, 1); }
    },
    bat(m, dt, dx, far) {
      m.face = sign(dx); const Y = cat.y - 46 + Math.sin(m.t * 3 + m.id * 9) * 12;
      if (m.mode === 'swoop') { if (touching(m)) { if (bite(m)) m.modeFor = 0; } if (m.modeFor <= 0) { mode(m, 'walk', 0); m.wait = rand(1.2, 2.4); m.vy = -80; } }
      else if (m.mode === 'ready') { m.vx = near(m.vx, 0, 300 * dt); m.vy = near(m.vy, -14, 200 * dt); if (m.modeFor <= 0) { const dy = cat.y - 9 - m.y + m.h / 2, d = Math.hypot(dx, dy) || 1; mode(m, 'swoop', .65, 1); m.vx = dx / d * 190; m.vy = dy / d * 190; snd.play('flap', pan(m.x)); } }
      else { m.vx = near(m.vx, (far > 40 ? sign(dx) : Math.sin(m.t * 2)) * m.k.speed, 160 * dt); m.vy = near(m.vy, clamp((Y - m.y) * 3, -70, 70), 260 * dt); if (far < 110 && m.wait <= 0 && attackers < 3) { mode(m, 'ready', .34); snd.play('squeak', pan(m.x)); } }
    },
    slime(m, dt, dx) {
      if (touching(m, -2)) bite(m);
      if (m.ground) { m.vx = near(m.vx, 0, 700 * dt); if (m.mode === 'air') { mode(m, 'walk', 0); m.wait = rand(.35, .9); dust(m.x, m.y, 3); snd.play('squish', pan(m.x), .5); } m.act = m.wait < .22 ? 1 : 0; if (m.wait <= 0) { m.face = sign(dx); m.vx = m.face * rand(60, 105); m.vy = -rand(170, 270); m.ground = false; mode(m, 'air', 0, 2); } }
    },
    ghost(m, dt, dx) {
      m.face = sign(dx); const dy = cat.y - 4 - m.y, d = Math.hypot(dx, dy) || 1, v = m.k.speed * (1.1 + Math.sin(m.t * 1.7) * .6); m.act = d < 60 ? 1 : 0; m.vx = near(m.vx, dx / d * v, 90 * dt); m.vy = near(m.vy, dy / d * v + Math.sin(m.t * 3) * 14, 90 * dt); if (touching(m, -3)) { if (bite(m)) { m.vx = -m.face * 120; m.stun = .5; } }
    },
    knight(m, dt, dx, far) {
      if (m.open) m.open = Math.max(0, m.open - dt);
      if (m.mode === 'ready') { m.vx = near(m.vx, 0, 400 * dt); if (m.modeFor <= 0) { mode(m, 'lunge', .34, 2); m.vx = m.face * 210; snd.play('swing', pan(m.x), .9, .55); } }
      else if (m.mode === 'lunge') { if (Math.abs(cat.x - m.x - m.face * 12) < 20 && Math.abs(cat.y - m.y) < 22) bite(m); m.vx = near(m.vx, 0, 420 * dt); if (m.modeFor <= 0) { mode(m, 'tired', .75, 2); } }
      else if (m.mode === 'tired') { m.vx = near(m.vx, 0, 500 * dt); if (m.modeFor <= 0) { mode(m, 'walk', 0); m.wait = rand(.8, 1.5); } }
      else { m.face = sign(dx); m.vx = near(m.vx, m.face * m.k.speed, 200 * dt); climb(m); if (far < 50 && Math.abs(cat.y - m.y) < 22 && m.wait <= 0 && attackers < 2) { mode(m, 'ready', .55, 1); snd.play('warn', pan(m.x)); } }
    },
    witch(m, dt, dx, far) {
      m.face = sign(dx); m.vx = near(m.vx, 0, 300 * dt);
      if (m.mode === 'ready') { if (Math.random() < .3) bit(m.x + m.face * 11, m.y - 20, rand(-20, 20), rand(-30, 10), '#b48cff', .3, 2, 0); if (m.modeFor <= 0) { for (let i = 0; i < 3; i++) shoot({ x: m.x + m.face * 12, y: m.y - 20, vx: m.face * 80, vy: -70 + i * 60, homing: 1.5, art: 'curse', life: 3, damage: m.k.hit * fierceness(run.floor) }); mode(m, 'rest', .4, 0); m.wait = rand(1.6, 2.6); snd.play('magic', pan(m.x), .8, .8); } }
      else if (m.wait <= 0) mode(m, 'ready', .7, 1);
      else if (far < 44 && m.mode === 'walk' && !(m.away > 0) || m.mode === 'rest' && m.modeFor <= 0) { mode(m, 'walk', 0); m.away = 1.6; const spots = standing(room).filter(([x]) => { const d = Math.abs(x * S + 8 - cat.x); return d > 90 && d < 200; }); if (spots.length) { const [x, y] = spots[Math.floor(Math.random() * spots.length)]; burst(m.x, m.y - 13, ['#7748c8', '#b48cff'], 14, 90, 10); m.x = x * S + 8; m.y = (y + 1) * S; burst(m.x, m.y - 13, ['#7748c8', '#b48cff'], 14, 90, 10); snd.play('appear', pan(m.x)); } }
      m.away = Math.max(0, (m.away || 0) - dt);
    },
  };
  minds.mini = minds.slime; Object.assign(minds, bossMinds(world, mode, near));

  function live(m, dt) {
    m.t += dt; m.hit = Math.max(0, m.hit - dt); m.drop = Math.max(0, (m.drop || 0) - dt);
    if (m.dying) { m.dying -= dt; m.x += Math.sin(m.t * 70) * 40 * dt; if ((m.boom = (m.boom || 0) - dt) < 0) { m.boom = .13; const x = m.x + rand(-m.w, m.w) / 2, y = m.y - rand(0, m.h); burst(x, y, ['#ffffff', '#ffd84d', '#ff9a3d', '#ff3346'], 12, 150, 20, 3); ring(x, y, rand(10, 24), '#fff2a8', .25); snd.play('boom', 0, .6); if (!calm) shake = Math.max(shake, .4); }
      if (m.dying <= 0) { monsters.splice(monsters.indexOf(m), 1); burst(m.x, m.y - m.h / 2, ['#ffffff', '#ffd84d', '#ff3346'], 50, 260, 60, 4); ring(m.x, m.y - m.h / 2, 80, '#ffffff', .5); jolt(.12, 1); flash = .5; snd.play('blast'); drop(m.x, m.y - m.h / 2, Math.round(m.k.coins * (1 + me.luck * .03) * (1 + run.floor / 40))); for (let i = 0; i < 2; i++) loot.push({ kind: 'fish', x: m.x + i * 14 - 7, y: m.y - 30, vx: i * 80 - 40, vy: -190, t: 0 }); } return; }
    if (m.born) { m.born -= dt; if (m.born <= 0) { m.born = 0; burst(m.x, m.y - m.h / 2, ['#b48cff', '#5b2f9c'], m.k.boss ? 40 : 10, m.k.boss ? 170 : 90, 20); } return; }
    if (m.burn > 0) { m.burn -= dt; m.tickFor = (m.tickFor || 0) - dt; if (Math.random() < .2) bit(m.x + rand(-m.w, m.w) / 2, m.y - rand(0, m.h), rand(-8, 8), -40, Math.random() < .5 ? '#ff9a3d' : '#ffd84d', .35, 2, -60); if (m.tickFor < 0) { m.tickFor = .45; strike(m, 3 * run.powers.fire * me.power, 0, 0, { plain: true, quiet: true }); if (m.dead) return; } }
    if (m.cold > 0) { m.cold -= dt; dt *= m.k.boss ? .8 : .55; if (Math.random() < .06) bit(m.x + rand(-6, 6), m.y - rand(0, m.h), 0, 10, '#d9f4ff', .5, 1, 10); }
    const dx = cat.x - m.x, far = Math.abs(dx);
    if (m.stun > 0) { m.stun -= dt; m.vx = near(m.vx, 0, (m.ground || m.k.flies ? 330 : 90) * dt); if (m.k.flies) m.vy = near(m.vy, 0, 200 * dt); } else { m.wait -= dt; m.modeFor -= dt; minds[m.kind](m, dt, dx, far); if (Math.abs(m.vx) > 5) m.step += Math.abs(m.vx) * dt * (m.kind === 'rat' ? .14 : m.k.boss ? .07 : .13); else if (m.k.flies) m.step += dt * 9; }
    if (m.k.flies && m.kind !== 'bat') m.step += dt * 5;
    if (!m.k.flies) m.vy = Math.min(330, m.vy + (m.heavyFall || GRAVITY) * dt); move(m, dt);
    // crowds spread out a little
    for (const o of monsters) if (o !== m && !o.born && !m.k.boss && !o.k.boss && Math.abs(o.x - m.x) < 9 && Math.abs(o.y - m.y) < 12) m.x += (m.x < o.x || m.x === o.x && m.id < o.id ? -1 : 1) * 14 * dt;
    if (!m.k.flies && !m.k.boss && room.at(Math.floor(m.x / S), Math.floor((m.y - 2) / S)) === '^' && m.vy >= 0) m.vy = -240;
  }

  // ---------- arrows, coins and everything small ----------
  function fly(q, dt) {
    q.life -= dt; q.t = (q.t || 0) + dt; q.vy += q.g * dt;
    if (q.homing) { const o = q.mine ? target() || monsters.find(m => !m.born && Math.hypot(m.x - q.x, m.y - q.y) < 110) : cat; if (o) { const a = Math.atan2(o.y - (q.mine ? o.h / 2 : 10) - q.y, o.x - q.x), v = Math.hypot(q.vx, q.vy), b = Math.atan2(q.vy, q.vx); let d = a - b; d = Math.atan2(Math.sin(d), Math.cos(d)); const n = b + clamp(d, -q.homing * dt, q.homing * dt); q.vx = Math.cos(n) * v; q.vy = Math.sin(n) * v; } if (Math.random() < .25) bit(q.x, q.y, rand(-8, 8), rand(-8, 8), q.mine ? '#cfb2ff' : '#ff7ab8', .3, 2, 0); }
    q.x += q.vx * dt; q.y += q.vy * dt;
    let end = q.life <= 0;
    if (q.wall !== false && solid(q.x, q.y) && !(q.art === 'rain' && q.y < 40)) { end = true; if (q.art !== 'wave') burst(q.x, q.y, ['#c3cfe8', '#8a5530'], 4, 60, 20, 1); }
    if (!end && q.mine) for (const m of monsters) if (!m.born && !m.dead && !q.through?.has(m.id) && Math.abs(m.x - q.x) < m.w / 2 + q.r && q.y > m.y - m.h - q.r && q.y < m.y + q.r) { if (q.through) { q.through.add(m.id); strike(m, q.damage, sign(q.vx), 120, { quiet: true }); } else { end = true; if (!q.blast) strike(m, q.damage, sign(q.vx), 70, { quiet: m.kind !== 'knight', third: false }); break; } }
    if (!end && !q.mine && Math.abs(cat.x - q.x) < 5 + q.r && q.y > cat.y - 18 - q.r && q.y < cat.y + q.r) { if (hurt(q.damage, q.x - q.vx * .1)) end = !q.stay; }
    if (end && q.blast) { ring(q.x, q.y, q.blast, '#cfb2ff', .28); ring(q.x, q.y, q.blast * .6, '#ffffff', .2); burst(q.x, q.y, ['#b48cff', '#ffffff', '#ffd84d'], 18, 150, 0); snd.play('burst', pan(q.x)); jolt(.04, .32); area(q.x, q.y, q.blast, q.damage, 130); }
    if (end && !q.mine && q.homing) burst(q.x, q.y, ['#ff7ab8', '#ffffff'], 6, 70, 0);
    q.end = end;
  }
  function pickUp(l, dt) {
    l.t += dt; const dx = cat.x - l.x, dy = cat.y - 9 - l.y, d = Math.hypot(dx, dy), pull = stage === 'clear' && l.t > .5 ? 900 : l.kind === 'coin' ? 46 : 20;
    if (l.t > .35 && d < pull) { const v = Math.min(420, 90 + (l.fast = (l.fast || 0) + 900 * dt)); l.x += dx / d * v * dt; l.y += dy / d * v * dt; }
    else { l.vy += 620 * dt; l.x += l.vx * dt; if (solid(l.x, l.y)) { l.x -= l.vx * dt * 2; l.vx *= -.5; } l.y += l.vy * dt; const f = floorAt(l.x, l.y - 6) - 4; if (l.vy > 0 && l.y > f && l.y - f < 10) { l.y = f; l.vy = l.vy > 60 ? -l.vy * .5 : 0; l.vx *= .6; } }
    if (d < 11 && l.t > .25) { l.end = true; if (l.kind === 'coin') { saved.coins += l.v; run.coins += l.v; snd.play('coin'); bit(l.x, l.y, 0, -40, '#fff2a8', .25, 2, 0); board(); } else { heal(l.kind === 'fish' ? me.health * .22 : 14); snd.play('heart'); } }
  }

  // ---------- one small step ----------
  function step(dt) {
    time += dt; stageFor += dt;
    const gusty = placeOf(run.floor) === 3 ? 46 : 12, gust = Math.sin(time * .7) * gusty + Math.sin(time * 1.9 + 1) * gusty * .5 - cat.face * 4; wind.x = near(wind.x, gust + (wind.pull || 0), 300 * dt); wind.pull = 0;
    if (run.over) { cat.vy = Math.min(330, cat.vy + GRAVITY * dt); cat.vx = near(cat.vx, 0, 160 * dt); move(cat, dt); cat.hurt = 1; settle(dt); }
    else if (stage === 'leave') { cat.vx = 0; const X = room.door * S; cat.x = near(cat.x, X, 80 * dt); cat.stride += dt * 9; settle(dt); }
    else control(dt);
    attackers = monsters.filter(m => m.mode === 'ready' || m.mode === 'lunge').length;
    for (const m of [...monsters]) live(m, dt);
    for (const q of shots) fly(q, dt); shots = shots.filter(q => !q.end);
    for (const l of loot) pickUp(l, dt); loot = loot.filter(l => !l.end);
    if (run.over) return;
    if (stage === 'enter' && stageFor > .7) { stage = 'fight'; stageFor = 0; nextWave(); snd.heat(1); }
    if (stage === 'fight' && !monsters.length) { if (queue.length) { nextWave(); stageFor = 0; } else { stage = 'clear'; stageFor = 0; snd.heat(.3); snd.play('open'); snd.meow('trill'); banner = { big: room.boss ? 'Boss beaten!' : 'Floor clear', small: 'To the stairs', t: 0 }; opened = .001; ring(room.door * S, room.ground * S - 18, 34, GOLD, .5); } }
    if (stage === 'clear' && !run.over && stageFor > .4 && Math.abs(cat.x - room.door * S) < 11 && cat.ground && cat.y > (room.ground - 1) * S) { stage = 'leave'; stageFor = 0; for (const l of loot) if (l.kind === 'coin') { saved.coins += l.v; run.coins += l.v; } loot = []; snd.play('stairs'); }
    if (stage === 'leave' && stageFor > .75) { stage = 'cards'; heal(me.health * (room.boss ? .2 : .05), true); host.held.clear(); buffers = {}; saved.best = Math.max(saved.best, run.floor + 1); camp.cards(host, snd, saved, run, me, next); }
  }
  function next(card) { if (card) { run.powers[card] = (run.powers[card] || 0) + 1; if (card === 'snack') { delete run.powers.snack; run.hp = Math.min(me.health, run.hp + me.health * .5); } } reckon(); cat.energy = me.energy; host.play(); enter(run.floor + 1); }
  // Things that keep moving while a hit is frozen, and on the camp screen
  function drift(dt) {
    shake = Math.max(0, shake - dt * 2.3); flash = Math.max(0, flash - dt); if (banner && (banner.t += dt) > 1.7) banner = null;
    iris = stage === 'leave' ? Math.max(0, iris - dt * 1.7) : stage === 'cards' ? 0 : Math.min(1, iris + dt * 1.8); if (opened) opened = Math.min(1, opened + dt * 2);
    const to = aim(), f = 1 - Math.exp(-dt * 7); cam.x += (to.x - cam.x) * f; cam.y += (to.y - cam.y) * (1 - Math.exp(-dt * 5)); cat.empty = Math.max(0, (cat.empty || 0) - dt);
  }
  function age(dt) {
    for (const b of bits) { b.t += dt; b.vy += b.g * dt; b.vx *= 1 - 1.6 * dt; b.x += b.vx * dt; b.y += b.vy * dt; if (b.g > 200 && b.vy > 0 && solid(b.x, b.y)) { b.vy *= -.4; b.vx *= .6; b.y -= 1; } } bits = bits.filter(b => b.t < b.life);
    for (const a of [rings, slashes, ghosts]) for (const r of a) r.t += dt; rings = rings.filter(r => r.t < r.life); slashes = slashes.filter(r => r.t < r.life); ghosts = ghosts.filter(r => r.t < .2);
    for (const w of words) { w.t += dt; w.x += w.vx * dt; w.y -= (w.t < .15 ? 90 : 14) * dt; } words = words.filter(w => w.t < .75);
  }
  const aim = () => {
    const busy = stage === 'camp' ? 0 : cat.face * 22 + clamp(cat.vx * .16, -22, 22), wide = room.w * S, tall = room.h * S;
    if (stage === 'camp') return { x: cat.x - W * (W > H ? .27 : .5), y: cat.y - H * (W > H ? .7 : .3) };
    return { x: wide < W ? (wide - W) / 2 : clamp(cat.x + busy - W / 2, 0, wide - W), y: tall < H ? tall - H : clamp(cat.y - H * .62, 8, tall - H) };
  };

  // ---------- drawing ----------
  const view = document.createElement('canvas'), v = view.getContext('2d'), dark = document.createElement('canvas'), d = dark.getContext('2d');
  // Light fades in dots, like old games did: a grid of thresholds decides which pixels are lit
  const DOTS = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], glows = new Map();
  function glow(r, colour = '#000000') {
    const key = r + colour; let g = glows.get(key); if (g) return g; g = document.createElement('canvas'); g.width = g.height = r * 2; const q = g.getContext('2d'); q.fillStyle = colour;
    for (let y = 0; y < r * 2; y++) for (let x = 0; x < r * 2; x++) { const f = Math.max(0, 1 - Math.hypot(x + .5 - r, y + .5 - r) / r), a = Math.floor(Math.min(1, f * 1.5) * 5 + (DOTS[(y & 3) * 4 + (x & 3)] + .5) / 16) / 5; if (a > 0) { q.globalAlpha = Math.min(1, a); q.fillRect(x, y, 1, 1); } }
    glows.set(key, g); return g;
  }
  function crescent(c, x, y, s) {
    const u = s.t / s.life, R = s.reach + 3, a = s.n === 1 ? [1.35, -1.9] : s.third ? [-2.7, 1.5] : [-2.1, 1.15], a1 = angleOf(s.s), a0 = lerp(a[0], a1, Math.max(0, u * 1.5 - .5)), lo = Math.min(a0, a1), hi = Math.max(a0, a1), dir = sign(a[1] - a[0]);
    const lv = levelOf(saved.main), tones = run.powers.fire ? ['#fff2a8', '#ffb02e', '#d8480f'] : run.powers.frost ? ['#ffffff', '#b6f4ff', '#3fc3d8'] : lv >= 8 ? ['#ffffff', '#ffb3f0', '#b03ac4'] : lv >= 6 ? ['#ffffff', '#ffc27a', '#d8480f'] : lv >= 4 ? ['#ffffff', '#7fe0ff', '#2f7fc4'] : ['#ffffff', '#d9e4ff', '#7d8bb0'];
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const r = Math.hypot(i, j * 1.12); if (r > R || r < R * .35) continue; const q = Math.atan2(j, i); if (q < lo || q > hi) if (!(q - 6.283 >= lo) || q - 6.283 > hi) continue;
      const w = q > hi ? q - 6.283 : q, along = dir > 0 ? (w - lo) / (hi - lo || 1) : (hi - w) / (hi - lo || 1), thick = R * .46 * along ** .8 * (1 - u * .7); if (r < R - thick) continue;
      const k = r > R - thick * .34 ? 0 : r > R - thick * .7 ? 1 : 2; if (k === 2 && (i + j) % 2 && along < .8) continue; c.fillStyle = tones[k]; c.fillRect(Math.round(x + (s.face > 0 ? i : -i)), Math.round(y + j), 1, 1);
    }
  }
  function drawMonster(c, m, X, Y) {
    const x = m.x - X, y = m.y - Y, s = A.monster(m.kind, Math.floor(m.step) % (m.kind === 'bat' ? 3 : 4), m.act);
    if (m.born) { const u = 1 - m.born / .9, w = Math.round(m.k.w * 1.2), h = Math.round(m.k.h * 1.2); for (let i = 0; i < h; i += 2) { const n = Math.round(w * (.4 + .6 * Math.sin(i * .5 + time * 9) ** 2) * Math.min(1, u + .3)); c.fillStyle = i % 4 ? '#7748c8' : '#cfb2ff'; if (i < h * Math.min(1, u * 1.6)) c.fillRect(Math.round(x - n / 2), Math.round(y - i), n, 1); } return; }
    const lift = m.kind === 'bat' ? 3 : 0, shiver = m.mode === 'ready' && !calm ? Math.round(Math.sin(m.t * 60) * .7) : 0;
    A.show(c, s, x + shiver, y + lift + (m.lift || 0), m.face, { hit: m.hit > 0 || m.dying && Math.floor(m.t * 16) % 2, wide: m.hit > .05 ? 2 : 0, tall: m.hit > .05 ? -2 : 0, alpha: m.kind === 'ghost' ? m.act ? .92 : .66 : 1 });
    if (m.open) { c.fillStyle = '#ffd84d'; c.fillRect(Math.round(x - 1), Math.round(y - m.h - 9), 2, 2); }
    if (m.cold > 0) { c.fillStyle = '#b6f4ff'; for (let i = 0; i < 3; i++) c.fillRect(Math.round(x - 6 + i * 5), Math.round(y - 2 - i % 2), 3, 2); }
    if ((m.mode === 'ready') && !m.k.boss) { const h = Math.round(y - m.h - 10); c.fillStyle = '#14121f'; c.fillRect(Math.round(x) - 2, h - 1, 4, 9); c.fillStyle = '#ff3346'; c.fillRect(Math.round(x) - 1, h, 2, 4); c.fillRect(Math.round(x) - 1, h + 5, 2, 2); }
    if (!m.k.boss && m.hp < m.full) { const w = Math.max(12, m.w), X0 = Math.round(x - w / 2), Y0 = Math.round(y - m.h - 5); c.fillStyle = '#14121f'; c.fillRect(X0 - 1, Y0 - 1, w + 2, 4); c.fillStyle = '#ff3346'; c.fillRect(X0, Y0, Math.ceil(w * m.hp / m.full), 2); }
  }
  function drawShot(c, q, X, Y) {
    const x = q.x - X, y = q.y - Y, turn = Math.atan2(q.vy, q.vx);
    if (q.art === 'arrow' || q.art === 'bone' || q.art === 'rain') { const s = A.small[q.art === 'arrow' ? 'arrow' : 'bone'], t = A.turned(q.art === 'arrow' ? 'arrow' : 'bone', s, turn, 8, 2.5); c.drawImage(t.c, Math.round(x - t.r), Math.round(y - t.r)); }
    else if (q.art === 'wave') { const R = 14; for (let j = -R; j <= R; j++) { const w = Math.round(Math.sqrt(R * R - j * j) * .55); for (let i = 0; i < 3; i++) { c.fillStyle = ['#ffffff', '#b6f4ff', '#5fd8ff'][i]; c.fillRect(Math.round(x + sign(q.vx) * (w - i * 2) - 1), Math.round(y + j), 2, 1); } } }
    else if (q.art === 'shock') { for (let i = 0; i < 4; i++) { const h = Math.round((12 - i * 2.5) * (.7 + .3 * Math.sin(q.t * 40 + i))); c.fillStyle = ['#ffffff', '#ffd84d', '#ff9a3d', '#a81c38'][i]; c.fillRect(Math.round(x - sign(q.vx) * i * 3) - 1, Math.round(y + 5 - h), 3, h); } }
    else { const k = { star: '#b48cff', curse: '#ff3f9a', goo: '#ff7ab8', dust: '#8b93ad' }[q.art] || '#ff7ab8', s = A.orb(k, Math.floor(q.t * 14) % 2); A.show(c, s, x, y + 5.5); if (q.art === 'star') { c.fillStyle = '#ffd84d'; const n = Math.floor(q.t * 12) % 2; for (const [a, b] of n ? [[-7, 0], [6, 0], [0, -7], [0, 6]] : [[-5, -5], [5, 5], [-5, 5], [5, -5]]) c.fillRect(Math.round(x + a), Math.round(y + b), 1, 1); } }
  }
  function drawHero(c, X, Y) {
    if (cat.safe > 0 && !cat.dash && stage === 'fight' && !cat.hurt && Math.floor(cat.safe * 16) % 2 && cat.safe < .8) c.globalAlpha = .45;
    for (const g of ghosts) { c.globalAlpha = .4 * (1 - g.t / .2); A.show(c, A.shade, g.x - X, g.y - Y, g.face); c.globalAlpha = 1; }
    if (cat.down && cat.ground) { A.drawFallen(c, cat, saved.armour, cape, X, Y); c.globalAlpha = 1; return; }
    const s = cat.swing, moving = cat.ground && Math.abs(cat.vx) > 8 || stage === 'leave';
    A.drawCat(c, { x: cat.x, y: cat.y, face: cat.face, run: moving ? cat.stride : null, air: !cat.ground && stage !== 'leave' && stage !== 'camp', vy: cat.vy, lean: cat.lean, look: cat.hurt || cat.down ? 'hurt' : s || cat.dash > 0 || cat.shoot ? 'fierce' : cat.blink < 0 ? 'blink' : 'open', squash: cat.squash, tail: cat.tail, armour: saved.armour, hit: cat.hurt > .2 && !run.over, t: cat.t }, cape, X, Y);
    const bob = moving ? Math.abs(Math.sin(cat.stride)) * -1.6 : Math.sin(cat.t * 2.6) * .5, hx = cat.x - X, hy = cat.y - Y - 7 + bob;
    if (cat.down) { c.globalAlpha = 1; return; }
    if (cat.shoot > 0) { const w = A.weapon(saved.side, levelOf(saved.side)), m = target(), a = m ? clamp(Math.atan2(m.y - m.h / 2 - cat.y + 11, Math.abs(m.x - cat.x)), -.6, .6) : 0, kick = cat.shoot < cat.shootAt ? -2 : 0; A.drawWeapon(c, w, hx + cat.face * (9 + kick), hy - 1, saved.side === 'staff' ? a - .3 * (cat.shoot > cat.shootAt ? 1 : 0) : a, cat.face); if (saved.side === 'bow' && cat.shoot > cat.shootAt) A.show(c, A.small.arrow, hx + cat.face * 9, hy + 1.5, cat.face); A.drawPaw(c, hx + cat.face * 7, hy - 1, cat.face); }
    else {
      const w = A.weapon(saved.main, levelOf(saved.main)); let a, r = 6, up = 0;
      if (s) { a = angleOf(s); const spear = saved.main === 'spear' && !s.third && !s.plunge, u = s.t / s.time; r = spear ? 4 + Math.sin(clamp(u * 1.5) * Math.PI) * 17 : 8; if (spear) up = 0; }
      else { a = saved.main === 'spear' ? -1.05 : moving ? 2.65 : cat.ground ? -.62 : -1.2; if (saved.main !== 'spear' && moving) a = -2.72 + Math.sin(cat.stride) * .08; }
      const px = hx + cat.face * (s ? Math.cos(a) * r + 1 : moving && saved.main !== 'spear' ? 3 : r), py = hy + (s ? Math.sin(a) * r * .8 : 0) + up; A.drawWeapon(c, w, px, py, a, cat.face); A.drawPaw(c, px, py, cat.face, cat.hurt > .2);
    }
    c.globalAlpha = 1;
  }
  function draw(c) {
    if (view.width !== W + 2 || view.height !== H + 2) { view.width = dark.width = W + 2; view.height = dark.height = H + 2; }
    v.imageSmoothingEnabled = false; const k = shake * shake * 7, X0 = cam.x + (k ? Math.sin(time * 91 + shake * 40) * k : 0), Y0 = cam.y + (k ? Math.cos(time * 83 + shake * 57) * k : 0), X = Math.floor(X0), Y = Math.floor(Y0);
    const tall = room.h * S;
    v.fillStyle = place.stone[0]; v.fillRect(0, 0, W + 2, H + 2);
    v.drawImage(scene.back, Math.round(-X * .55 - 40), Math.round(-Y * .55 - 6));
    for (const t of room.torches) A.show(v, A.torch(Math.floor(time * 9 + t.x) % 4, place.light), t.x - X, t.y + 9 - Y);
    A.show(v, A.door(stage === 'clear' || stage === 'leave' || stage === 'camp', place), room.door * S - X, room.ground * S - Y);
    v.drawImage(scene.front, -X, -Y);
    if (tall - Y < H + 2) { v.fillStyle = place.stone[0]; v.fillRect(0, tall - Y, W + 2, H); }
    if (stage === 'clear') { const n = Math.floor(time * 4) % 2, x = Math.round(room.door * S - X), y = Math.round(room.ground * S - 52 - Y + n * 2); for (let i = 0; i < 4; i++) { v.fillStyle = '#ffd84d'; v.fillRect(x - 4 + i, y + i, 8 - i * 2, 1); } v.fillRect(x - 1, y - 4, 2, 4); }
    for (const l of loot) { const s = l.kind === 'coin' ? A.small.coin[Math.floor(l.t * 9) % 4] : A.small[l.kind]; A.show(v, s, l.x - X, l.y + 4 - Y); }
    for (const m of monsters) drawMonster(v, m, X, Y);
    drawHero(v, X, Y);
    for (const s of slashes) { if (s.spear) { const u = s.t / s.life, n = Math.round(s.reach * (1 - u * .4)); v.fillStyle = '#ffffff'; const x = Math.round(cat.x - X), y = Math.round(cat.y - 8 - Y); for (let i = 0; i < 3; i++) { v.fillStyle = ['#ffffff', '#d9e4ff', '#7d8bb0'][i]; const l = Math.round(n * (1 - i * .22) * (1 - u)), e = s.reach + 2 - i * 2; v.fillRect(s.face > 0 ? x + e - l : x - e, y + [0, -2, 2][i], l, 1); } } else crescent(v, cat.x - X + s.face * 2, cat.y - 11 - Y, s); }
    for (const q of shots) drawShot(v, q, X, Y);
    for (const b of bits) { const f = b.t / b.life, z = f > .6 ? Math.max(1, b.size - 1) : b.size; v.fillStyle = b.k; v.fillRect(Math.round(b.x - X - z / 2), Math.round(b.y - Y - z / 2), z, z); }
    for (const r of rings) { v.fillStyle = r.k; if (r.bolt) { const [a, b, e, f] = r.bolt; let px = a, py = b; const n = 9; for (let i = 1; i <= n; i++) { const x = lerp(a, e, i / n) + (i < n ? rand(-6, 6) : 0), y = lerp(b, f, i / n) + (i < n ? rand(-6, 6) : 0); const l = Math.ceil(Math.hypot(x - px, y - py)); for (let j = 0; j <= l; j++) v.fillRect(Math.round(lerp(px, x, j / (l || 1)) - X), Math.round(lerp(py, y, j / (l || 1)) - Y), 2, 1); px = x; py = y; } } else { const u = r.t / r.life, R = r.r * (1 - (1 - u) ** 3), n = Math.ceil(R * 6.3); for (let i = 0; i < n; i++) if (u < .5 || i % 3 > (u - .5) * 6) v.fillRect(Math.round(r.x - X + Math.cos(i / n * 6.283) * R), Math.round(r.y - Y + Math.sin(i / n * 6.283) * R), u < .4 ? 2 : 1, u < .4 ? 2 : 1); } }
    // the dark, with holes where there is light
    d.globalCompositeOperation = 'source-over'; d.clearRect(0, 0, W + 2, H + 2); d.fillStyle = '#04060f'; d.globalAlpha = stage === 'camp' ? .4 : .5; d.fillRect(0, 0, W + 2, H + 2); d.globalCompositeOperation = 'destination-out'; d.globalAlpha = .92;
    const light = (x, y, r) => { const g = glow(Math.round(r)); d.drawImage(g, Math.round(x - r), Math.round(y - r)); };
    light(cat.x - X, cat.y - 12 - Y, 96); for (const t of room.torches) light(t.x - X, t.y - 4 - Y, 72 + Math.round(Math.sin(time * 11 + t.x) * 1.4)); for (const q of shots.slice(0, 14)) light(q.x - X, q.y - Y, 26); for (const m of monsters) light(m.x - X, m.y - m.h / 2 - Y, m.k.boss ? 80 : 34); if (opened || stage === 'camp') light(room.door * S - X, room.ground * S - 16 - Y, 52);
    d.globalAlpha = 1; v.drawImage(dark, 0, 0);
    v.globalCompositeOperation = 'lighter'; v.globalAlpha = .2; for (const t of room.torches) v.drawImage(glow(58, place.light), Math.round(t.x - X - 58), Math.round(t.y - 4 - Y - 58)); v.globalAlpha = 1; v.globalCompositeOperation = 'source-over';
    if (iris < 1) { const R = iris ** 2 * Math.hypot(W, H), x = cat.x - X, y = cat.y - 11 - Y; v.fillStyle = '#05060d'; for (let j = 0; j < H + 2; j++) { const q = R * R - (j - y) ** 2, h = q > 0 ? Math.floor(Math.sqrt(q)) : 0; if (!h) v.fillRect(0, j, W + 2, 1); else { v.fillRect(0, j, Math.max(0, Math.round(x - h)), 1); v.fillRect(Math.round(x + h), j, W + 2, 1); } } }
    c.drawImage(view, X - X0, Y - Y0, W + 2, H + 2);
    if (stage === 'camp') return;
    if (flash > 0) { c.globalAlpha = Math.min(.5, flash * 1.6); box(c, 0, 0, W, H, run.hp < me.health * .3 || cat.hurt ? '#ff3346' : '#ffffff'); c.globalAlpha = 1; }
    for (const w of words) { const x = w.x - X0, y = w.y - Y0, z = w.big ? 16 : 8; if (w.t > .55 && Math.floor(w.t * 30) % 2) continue; text(c, w.s, x + 1, y + 1, '#0a0d18', { size: z }); text(c, w.s, x, y, w.k, { size: z }); }
    bars(c);
  }
  // Health, energy, the boss, and the big words
  let shownHp = 1;
  function bars(c) {
    const w = 78, f = clamp(run.hp / me.health); shownHp = shownHp > f ? Math.max(f, shownHp - .006) : f; const low = f < .3 && Math.floor(time * 5) % 2;
    box(c, 5, 5, w + 4, 11, '#0a0d18'); box(c, 6, 6, w + 2, 9, low ? '#7a1424' : '#2b3147'); box(c, 7, 7, w * shownHp, 7, '#ffffff'); box(c, 7, 7, w * f, 7, '#ff3346'); box(c, 7, 7, w * f, 2, '#ff8f8a'); box(c, 7, 12, w * f, 2, '#a81c38'); text(c, `${Math.ceil(run.hp)}/${me.health}`, 7 + w / 2, 10.5, '#ffffff');
    for (let i = 0; i < me.energy; i++) { const x = 5 + i * 8, full = clamp(cat.energy - i); box(c, x, 18, 7, 6, cat.empty && Math.floor(time * 20) % 2 ? '#ff3346' : '#0a0d18'); box(c, x + 1, 19, 5, 4, '#22304a'); if (full > 0) { box(c, x + 1, 19, 5 * full, 4, full === 1 ? '#5fd8ff' : '#2f7fa8'); if (full === 1) box(c, x + 1, 19, 5, 1, '#d9f4ff'); } }
    const boss = monsters.find(m => m.k.boss);
    if (boss && !boss.born) { const n = Math.min(200, W - 40), x = (W - n) / 2, y = 30; text(c, boss.k.name, W / 2 + 1, y - 5, '#0a0d18'); text(c, boss.k.name, W / 2, y - 6, '#ffffff'); box(c, x - 1, y, n + 2, 7, '#0a0d18'); boss.shown = Math.max(boss.hp / boss.full, (boss.shown ?? 1) - .004); box(c, x, y + 1, n * boss.shown, 5, '#ffffff'); box(c, x, y + 1, n * clamp(boss.hp / boss.full), 5, '#b48cff'); box(c, x, y + 1, n * clamp(boss.hp / boss.full), 1, '#e6d8ff'); }
    else if (stage === 'fight') { const n = monsters.length + queue.flat().length; text(c, n === 1 ? '1 left' : n + ' left', W - 5, 10, '#d9e4ff', { align: 'right' }); }
    if (banner) { const u = banner.t, slide = u < .25 ? (1 - u / .25) ** 2 * -W : u > 1.4 ? ((u - 1.4) / .3) ** 2 * W : 0, y = H * .33; c.globalAlpha = .72; box(c, 0, y - 15, W, banner.small ? 36 : 28, '#05060d'); c.globalAlpha = 1; box(c, 0, y - 16, W, 1, '#ff3346'); box(c, 0, y + (banner.small ? 21 : 13), W, 1, '#ff3346'); text(c, banner.big, W / 2 + slide, y - 2, '#ffffff', { fit: Math.min(W - 16, banner.big.length < 12 ? 130 : 190) }); if (banner.small) text(c, banner.small, W / 2 - slide, y + 14, GOLD); }
  }

  // ---------- what the frame around the games asks for ----------
  const isKey = (key, list) => list.includes(key);
  const game = {
    how: '', leave: 'Back to camp', score: 'floor',
    thumbs: { left: [['left', '◀', 'Left'], ['down', '▼', 'Down'], ['right', '▶', 'Right']], right: [['shoot', 'bow', 'Shoot'], ['dash', 'dash', 'Dash'], ['hit', 'sword', 'Attack'], ['go', 'jump', 'Jump']] },
    // As many whole small pixels as fill the space, about 176 tall (or 196 wide on a phone held upright)
    size(w, h) { const q = window.devicePixelRatio || 1, k = Math.max(1, Math.round(w >= h ? Math.min(h * q / 176, Math.max(h * q / 230, w * q / 340)) : w * q / 196)); W = Math.min(440, Math.floor(w * q / k)); H = Math.min(320, Math.floor(h * q / k)); return [W, H]; },
    reset() {
      if (run && !run.over && run.saved) { saved.run = run.saved; camp.save(); }
      cat = newCat(); run = { floor: 1, hp: 100, coins: 0, kills: 0, powers: {} }; reckon(); stage = 'camp'; place = A.PLACES[0]; monsters = []; shots = []; bits = []; loot = []; words = []; rings = []; slashes = []; ghosts = []; slow = 1; slowFor = freeze = shake = flash = 0; banner = null; iris = 1; buffers = {}; wind.x = 0;
      room = makeRoom(1, () => .35); room.rows = room.rows.map((r, y) => y < 2 || y >= room.ground ? r : '#' + '.'.repeat(room.w - 2) + '#'); room.torches = [2, 9, 16].map(x => ({ x: x * S + 8, y: 142 })); room.door = 13;
      scene = { front: A.roomPicture(room, place), back: A.backPicture(700, 250, place, 3) }; cat.x = 7.6 * S; cat.y = room.ground * S; cat.tail.forEach(q => { q.x = cat.x; q.y = cat.y - 6; }); cape.dye(saved.cape); cape.put(neck()); cam = aim(); host.stats([['Coins', saved.coins]]);
    },
    home() { snd.music('camp', 0); snd.heat(1); camp.open(host, snd, saved, { start: begin, dress() { cape.dye(saved.cape); reckon(); host.stats([['Coins', saved.coins]]); }, try() { if (!cat.swing) { buffers.hit = time; } }, shoot() { cat.energy = 9; buffers.shoot = time; } }); },
    press(key) { if (isKey(key, JUMPS)) { buffers.jump = time; } else if (isKey(key, HITS)) buffers.hit = time; else if (isKey(key, SHOTS)) buffers.shoot = time; else if (isKey(key, DASHES)) buffers.dash = time; },
    down(p, e) { if (e.pointerType !== 'mouse') return; const key = e.button === 2 ? 'shoot' : 'mouse'; host.held.add(key); game.press(key); },
    up() { host.held.delete('mouse'); host.held.delete('shoot'); },
    tick(ms) {
      let dt = Math.min(.05, ms / 1000); drift(dt); if (slowFor > 0) { slowFor -= dt; if (slowFor <= 0) slow = 1; dt *= slow; }
      if (freeze > 0) { freeze -= dt; if (freeze > 0) return; }
      left += dt; while (left >= STEP && stage !== 'cards') { left -= STEP; step(STEP); if (freeze > 0) { left = 0; break; } } age(dt);
    },
    // The camp, with the cat by the fire: it breathes, looks around and tries out what you buy
    hover(ms) {
      const dt = Math.min(.05, ms / 1000); if (stage !== 'camp') return drift(dt); left += dt;
      while (left >= STEP) { left -= STEP; time += STEP; wind.x = -14 + Math.sin(time * 1.1) * 26 + Math.sin(time * 2.7) * 12; const held = host.held; host.held = new Set(); control(STEP); host.held = held; cat.x = near(cat.x, 7.6 * S, 30 * STEP); cat.face = 1; for (const q of shots) fly(q, STEP); shots = shots.filter(q => !q.end); } drift(dt); age(dt);
    },
    after(ms) { game.tick(ms); },
    muted() { snd.mute(); }, rest(on) { snd.rest(on); },
    draw,
    // for the tests: look inside, and set up a moment
    peek: () => ({ cat, run, me, room, stage, monsters, shots, loot, saved, cape, cam, queue, time, sound: snd.state() }), jumpTo(floor, powers) { run.powers = powers || run.powers; reckon(); run.hp = me.health; enter(floor); },
  };
  function begin(old) {
    run = old ? { floor: old.floor, hp: old.hp, coins: old.coins, kills: old.kills, lived: old.lived, powers: { ...old.powers } } : { floor: 1, hp: 0, coins: 0, kills: 0, powers: {} };
    me = null; reckon(); if (!old) { run.hp = me.health; saved.runs++; } cat = newCat(); cat.energy = me.energy; cat.armour = saved.armour; host.start(old?.token); enter(run.floor);
  }
  return game;
};
