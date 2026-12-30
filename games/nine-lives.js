// Nine Lives: Neo and Creed against waves of zombies in the park, alone, with two at one screen, or online with up to four.
// This file draws the world and ties the rest together: lives-rules.js (numbers and the park), lives-sim.js (what happens),
// lives-net.js (what goes over the line), lives-hands.js (keys, fingers, controllers), lives-menu.js (menus and the shop),
// lives-art.js (pictures) and lives-sound.js. Neo and Creed are the ones of Caped Cat (tower-art.js, tower-cape.js).
import { box, text, clamp, lerp, INK, GOLD } from '/games/kit.js?v=20261230031525';
import * as T from '/games/tower-art.js?v=20261230031525';
import { makeCape } from '/games/tower-cape.js?v=20261230031525';
import * as A from '/games/lives-art.js?v=20261230031525';
import { S, WIDE, HIGH, PROPS, LAMPS, GUNS, gunAt, BUILDS, buildAt, ZOMBIES, bossOf, GIFTS } from '/games/lives-rules.js?v=20261230031525';
import * as sim from '/games/lives-sim.js?v=20261230031525';
import * as wire from '/games/lives-net.js?v=20261230031525';
import { sound } from '/games/lives-sound.js?v=20261230031525';
import { hands } from '/games/lives-hands.js?v=20261230031525';
import { menus } from '/games/lives-menu.js?v=20261230031525';

const { STEP } = sim, rand = (a, b) => a + Math.random() * (b - a), sign = v => v < 0 ? -1 : 1, near = (v, to, by) => v < to ? Math.min(to, v + by) : Math.max(to, v - by);
const KEY = 'neo-nine-lives', CAPES = ['red', 'teal', 'gold', 'purple'];
const read = () => { try { const d = JSON.parse(localStorage.getItem(KEY)); return d && typeof d === 'object' ? d : {}; } catch { return {}; } };

export default host => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, saved = read(), snd = sound(host);
  let W = 400, H = 240, w, mode = 'demo', players = [], cam = { x: 0, y: 0 }, looks = new Map(), bits = [], words = [], rings = [], bolts = [], flashes = [], left = 0, time = 0, shake = 0, freeze = 0, flash = 0, flashFor = '#ffffff', banner = null, resting = false, floor = null, stains = null, ended = false, openIn = 0;
  // online
  let net = null, mine = 0, outbox = [], sent = 0, said = '', planned = '', shots = [], heardAt = 0, late = null;
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {} };
  const online = () => mode === 'host' || mode === 'guest', cat = id => w.cats.find(c => c.id === id);

  // ---------- starting and stopping ----------
  function fresh() { bits = []; words = []; rings = []; bolts = []; flashes = []; looks = new Map(); shake = freeze = flash = 0; banner = null; ended = false; left = 0; openIn = 0; const g = A.ground(); floor = g; stains = g.getContext('2d'); }
  function demo() {   // two cats that play by themselves behind the menu
    mode = 'demo'; players = []; w = sim.makeWorld([sim.newCat(1, 'neo'), sim.newCat(2, 'creed', { cape: 'teal' })], { wave: 5 }); for (const [c, g] of [[w.cats[0], 'smg'], [w.cats[1], 'shotgun']]) { c.guns[g] = 3; c.gun = g; c.coins = 0; }
    for (const [k, x, y] of [['sentry', 19, 18], ['sentry', 28, 18], ['zapper', 24, 22], ['post', 18, 17]]) sim.addBuild(w, k, x, y, 1, 2); fresh(); cam = aim(1); snd.music('camp', 0); snd.heat(.8);
  }
  // team: [{ id, who, cape, name, dev }], the cats on this screen first
  function begin(kind, team, old) {
    mode = kind; const world = old && sim.unpack(old);
    if (world) { w = world; w.cats.forEach((c, i) => { if (team[i]) { c.id = team[i].id; c.cape = team[i].cape || c.cape; } }); for (const b of w.builds) if (!cat(b.by)) b.by = w.cats[0].id; } else w = sim.makeWorld(team.map(t => sim.newCat(t.id, t.who, { cape: t.cape, name: t.name || '', remote: !!t.remote })));
    players = team.filter(t => !t.remote).map((t, i) => input.player(t.id, t.dev, i, team.filter(q => !q.remote).length)); fresh(); w.lastWave = w.wave; sim.charted(w); cam = aim(1); openIn = .9; menu.shops(players); said = planned = ''; outbox = []; sent = 0;
    host.start(old?.token); snd.music('deep', 0); snd.heat(.45); store(); host.stats([]);
  }
  function join(id) {   // a guest: an empty world that fills up from the host
    mode = 'guest'; mine = id; w = sim.makeWorld([]); w.copy = true; players = [input.player(id, 'any', 0, 1)]; fresh(); cam = { x: 180, y: 160 }; menu.shops(players); shots = []; heardAt = time; host.start(); snd.music('deep', 0); snd.heat(.45); host.stats([]);
  }
  function store() { if (mode !== 'solo' && mode !== 'local') return; if (w.over || !w.wave) return void (delete saved[mode], keep()); saved[mode] = { ...sim.pack(w), token: host.token(), at: Date.now() }; keep(); }
  function finish(why) {
    if (ended) return; ended = true; const c = players[0] && cat(players[0].id), kills = w.cats.reduce((n, q) => n + q.kills, 0), wave = Math.max(0, w.wave);
    if (mode === 'solo' || mode === 'local') { delete saved[mode]; keep(); } if (mode === 'host') net?.send('end'); menu.closeShops(); snd.music(null); snd.play('lose'); snd.meow('sad');
    host.over({ score: wave, title: why || (w.lives ? 'Game over' : 'No lives left'), say: `${kills.toLocaleString('en-GB')} zombies beaten${w.cats.length > 1 && c ? `, ${c.kills.toLocaleString('en-GB')} by ${T.CATS[c.who].name}` : ''}`, again: online() ? 'Back to the room' : 'Back to the menu', wait: why ? 300 : 1900 });
  }

  // ---------- asking for something: here at once, online by asking the host ----------
  function ask(p, ...what) {
    const c = cat(p.id); if (!c) return;
    if (mode === 'guest') { net.send('x', { d: { k: 'a', a: what } }); if (what[0] === 'shop') c.shopping = !!what[1]; if (what[0] === 'ready') { c.ready = !!what[1]; c.shopping = false; } if (what[0] === 'carry') { c.carry = what[1]; c.shopping = false; } if (what[0] === 'equip' && c.guns[what[1]]) c.gun = what[1]; return; }
    const no = sim.act(w, c, what); if (no) { snd.play('nope'); say(c.x, c.y - 26, no, '#ff8f8a'); return no; } if (['gun', 'perk', 'life', 'mend', 'place', 'fix', 'sell'].includes(what[0]) && w.phase === 'break') store();
  }
  function use(p) {
    const c = cat(p.id); if (!c || !sim.standing(c)) return;
    if (c.carry) { const t = sim.spotFor(c); return void ask(p, 'place', t.tx, t.ty); }
    const b = sim.nearBuild(w, c); if (b && sim.fixOf(b)) return void ask(p, 'fix', b.id); if (w.phase === 'break') shop(p, true);
  }
  function shop(p, open) { const c = cat(p.id); if (!c || ended) return; if (open && w.phase !== 'break') { say(c.x, c.y - 26, 'Shop opens after the wave', '#ffd84d'); return; } if (open && c.carry) ask(p, 'carry', null); p.shop = open; ask(p, 'shop', open ? 1 : 0); menu.showShop(p, open); }
  const does = { use, shop: p => shop(p, !p.shop), ready: p => { const c = cat(p.id); if (w.phase === 'break' && c) { if (p.shop) { p.shop = false; menu.showShop(p, false); } ask(p, 'ready', c.ready ? 0 : 1); } }, sell: p => { const c = cat(p.id), b = c && !c.carry && sim.nearBuild(w, c); if (c?.carry) ask(p, 'carry', null); else if (b) ask(p, 'sell', b.id); } };

  // ---------- effects ----------
  const pan = x => clamp((x - cam.x - W / 2) / W * 1.4, -.8, .8), seen = (x, y, by = 40) => x > cam.x - by && x < cam.x + W + by && y > cam.y - by && y < cam.y + H + by;
  const jolt = v => { if (!calm) shake = Math.min(1, Math.max(shake, v)); };
  const bit = (x, y, z, vx, vy, vz, k, life = .4, size = 2, g = 420) => { if (bits.length < 420) bits.push({ x, y, z, vx, vy, vz, k, life, t: 0, size, g }); };
  const burst = (x, y, z, colours, n, power, size = 2, up = 60) => { for (let i = 0; i < n; i++) { const a = rand(0, 6.28), v = rand(.2, 1) * power; bit(x, y, z, Math.cos(a) * v, Math.sin(a) * v * .7, rand(.2, 1) * up, colours[i % colours.length], rand(.25, .65), i % 3 ? size : size + 1); } };
  const say = (x, y, s, k = INK, big = false) => { if (words.length < 60) words.push({ x: x + (big ? 0 : rand(-5, 5)), y, s: String(s), k, t: 0, big, vx: String(s).length < 5 ? rand(-14, 14) : 0 }); };
  // many small hits on one zombie add up to one number
  const count = (x, y, n, k, big) => { const q = words.find(o => o.n && o.t < .4 && o.born > time - 1.1 && Math.abs(o.ax - x) < 24 && Math.abs(o.ay - y) < 24); if (q) { q.n += n; q.s = String(q.n); q.t = Math.min(q.t, .12); if (big) { q.big = true; q.k = k; } } else if (words.length < 60) words.push({ x: x + rand(-4, 4), y, ax: x, ay: y, n, born: time, s: String(n), k, t: 0, big, vx: rand(-14, 14) }); };
  const ring = (x, y, r, k, life = .3) => rings.push({ x, y, r, k, t: 0, life });
  const light = (x, y, r, life = .08) => { if (flashes.length < 30) flashes.push({ x, y, r, t: 0, life }); };
  const buzz = (id, strong, ms) => { const p = players.find(q => q.id === id); if (p) input.shake(p, strong, ms); };
  function stain(x, y, colours, n, r) { stains.globalAlpha = .5; for (let i = 0; i < n; i++) { stains.fillStyle = colours[i % 2]; const a = rand(0, 6.28), d = rand(0, r), s = 1 + Math.floor(rand(0, 3)); stains.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d * .6), s + 1, s); } stains.globalAlpha = 1; }
  const look = c => { let l = looks.get(c.id); if (!l) looks.set(c.id, l = { cape: makeCape(), tail: Array.from({ length: 7 }, () => ({ x: c.x, y: c.y - 6 })), x: c.x, y: c.y, stride: 0, turn: 1, lean: 0, kick: 0, blink: 2, t: rand(0, 5), moving: 0, vx: 0, vy: 0, fresh: true }); if (l.dyed !== c.cape) l.cape.dye(l.dyed = c.cape); return l; };
  const mouth = c => ({ x: c.x + c.face * 8, y: c.y, z: 9 });

  // ---------- what happened (events of lives-sim.js) ----------
  const HAPPENS = {
    shot(id, gun, level, x, y, aim, seed) { const c = cat(id); if (!c) return; if (mode === 'guest' && id !== mine) sim.fireGun(w, id, gun, level, x, y, aim / 100, seed); const l = look(c), a = aim / 100, g = GUNS[gun], m = mouth(c), long = A.gun(gun).long; l.kick = gun === 'minigun' || gun === 'smg' ? 1.5 : gun === 'flamer' ? .5 : 3.4; const X = m.x + Math.cos(a) * long, Y = m.y + Math.sin(a) * long; if (gun !== 'flamer') { l.muzzle = .05; light(X, Y - 9, 34); if (Math.random() < .8) bit(m.x, m.y, 9, -Math.cos(a) * 30 + rand(-14, 14), rand(-20, 20), rand(50, 90), '#ffd84d', .5, 1); }
      const own = players.some(p => p.id === id); snd.play(gun, pan(x), own ? 1 : .5); if (own) { if (g.every > .5) { jolt(gun === 'rocket' || gun === 'sniper' ? .34 : .26); buzz(id, .7, 90); } else if (gun !== 'flamer') jolt(.09); } },
    chip(x, y) { if (seen(x, y)) { burst(x, y, 7, ['#c3cfe8', '#8a5530'], 3, 40, 1, 40); if (Math.random() < .4) snd.play('tick', pan(x), .7); } },
    clink(x, y) { burst(x, y, 12, ['#d9f4ff', '#ffffff'], 4, 60, 1); snd.play('clink', pan(x), .5); },
    hit(x, y, damage, crit, quiet) { if (!seen(x, y)) return; if (!quiet) { burst(x, y + 10, 10, ['#93c56a', '#63994f'], crit ? 6 : 3, 70); snd.play('splat', pan(x), .7); } if (damage > 3 || crit) count(x, y - 8, damage, crit ? GOLD : quiet ? '#c3cfe8' : INK, !!crit); },
    die(kind, x, y) { const k = ZOMBIES[kind], g = A.GORE[kind], big = k.boss ? 3 : kind === 'brute' ? 2 : 1; stain(x, y, g, 14 * big, 10 * big); if (!seen(x, y)) return; burst(x, y, k.tall / 2, g, 14 * big, 90 + 40 * big, 3, 90); burst(x, y, k.tall / 2, ['#ffffff'], 4, 60, 2); ring(x, y - k.tall / 2, 14 * big, '#ffffff', .2); snd.play('kill', pan(x), .55, k.boss ? .6 : 1.1); if (k.boss) { jolt(1); flash = .5; flashFor = '#ffffff'; freeze = .16; snd.play('bossdown'); banner = { big: k.name + ' beaten', small: '', t: 0 }; for (let i = 0; i < 5; i++) ring(x + rand(-20, 20), y - rand(0, 50), rand(20, 60), '#fff2a8', .5); snd.hum(false); } },
    boom(x, y, r, bad) { stain(x, y, ['#1a1a24', '#24283a'], 30, r * .8); light(x, y, r * 2.4, .22); if (!seen(x, y, r + 40)) return; ring(x, y - 4, r, bad ? '#ff7a80' : '#fff2a8', .3); ring(x, y - 4, r * .6, '#ffffff', .2); burst(x, y, 6, ['#ffffff', '#ffd84d', '#ff9a3d', '#5a5f75'], 26, r * 4.2, 3, 90); jolt(r > 40 ? .55 : .35); snd.play(r > 40 ? 'blast' : 'boom', pan(x), .8); },
    stomp(x, y, r) { ring(x, y, r, '#d9e4ff', .35); ring(x, y, r * .6, '#ffffff', .25); burst(x, y, 1, ['#b8bdd0', '#8088a6'], 20, 130, 3, 40); jolt(.6); snd.play('stomp', pan(x)); },
    roar(x) { snd.play('roar', pan(x)); jolt(.3); }, boss(kind) { banner = { big: ZOMBIES[kind].name, small: 'is coming', t: 0, red: true }; snd.play('roar'); snd.music('boss', 0); snd.heat(1); if (kind === 'vacuum') snd.hum(true); },
    hurt(id, damage) { const c = cat(id); if (!c) return; say(c.x, c.y - 24, '-' + damage, '#ff5a66', true); burst(c.x, c.y, 10, ['#fdf4e6', '#ff3346'], 9, 90); snd.play('hurt', pan(c.x)); snd.meow('ow'); if (players.some(p => p.id === id)) { flash = players.length > 1 ? .06 : .1; flashFor = '#ff3346'; jolt(.5); buzz(id, .8, 160); c.hurt = .25; } },
    down(id) { const c = cat(id); if (!c) return; snd.meow('sad'); jolt(.7); const p = players.find(q => q.id === id); if (p) { p.shop = false; menu.showShop(p, false); } if (w.cats.length > 1) banner = { big: `${nameOf(c)} is down`, small: 'Stand close to help', t: 0, red: true }; },
    rise(id, free) { const c = cat(id); if (!c) return; ring(c.x, c.y, 70, GOLD, .45); burst(c.x, c.y, 8, [GOLD, '#ffffff', '#ff7ab8'], 30, 160, 2, 110); snd.play('life'); jolt(.5); say(c.x, c.y - 30, free ? 'Back up!' : 'One life used', GOLD, true); },
    out(id) { const c = cat(id); if (c) say(c.x, c.y - 26, 'Back after this wave', '#c3cfe8', true); },
    wave(n) { banner = { big: `Wave ${n}`, small: bossOf(n) ? ZOMBIES[bossOf(n)].name : newIn(n), t: 0 }; snd.play('wave'); snd.music('climb', [0, 2, 3, 1][Math.floor(n / 5) % 4]); snd.heat(1); for (const p of players) { p.shop = false; menu.showShop(p, false); } bestSoFar(); },
    clear(n) { banner = { big: `Wave ${n} beaten`, small: `+${40 + 12 * n} coins and full health`, t: 0 }; snd.play('open'); snd.meow('trill'); snd.music('deep', 0); snd.heat(.4); snd.hum(false); openIn = 1.7; store(); for (const c of w.cats) burst(c.x, c.y, 10, [GOLD, '#4fd46b'], 12, 80); },
    dash(id) { const c = cat(id); if (!c) return; snd.play('dash', pan(c.x), .8); burst(c.x, c.y, 1, ['#b8bdd0', '#8088a6'], 7, 50, 2, 20); }, equip() { snd.play('pick'); }, reload(id) { if (players.some(p => p.id === id)) snd.play('reload'); }, loaded(id) { if (players.some(p => p.id === id)) snd.play('loaded'); }, buy(id) { if (players.some(p => p.id === id)) snd.play('buy'); },
    built(tx, ty) { snd.play('place', pan(tx * S)); burst((tx + .5) * S, (ty + 1) * S, 2, ['#b8bdd0', '#ffffff'], 12, 70); }, fixed(x, y, up) { snd.play(up ? 'better' : 'place', pan(x)); ring(x, y - 8, 18, up ? GOLD : '#4fd46b', .3); burst(x, y, 10, up ? [GOLD, '#ffffff'] : ['#4fd46b', '#ffffff'], 10, 60); }, sold(x, y) { snd.play('coin'); burst(x, y, 6, [GOLD], 8, 60); }, broke(kind, x, y) { snd.play('broke', pan(x)); burst(x, y, 8, ['#8a5530', '#8892b2', '#d3dbef'], 16, 110, 3); say(x, y - 20, 'Broken', '#ff8f8a'); },
    pew(x, y, aim) { const a = aim / 100; if (mode === 'guest') sim.sentryShot(w, x, y, a, 0, 0); light(x + Math.cos(a) * 14, y - 12, 20, .05); snd.play('pew', pan(x), .8); }, lob(x, y, X, Y, r) { if (mode === 'guest') sim.lob(w, x, y, X, Y, r); snd.play('lob', pan(x)); burst(x, y, 16, ['#ff7ab8', '#ffffff'], 6, 50); },
    zap(...p) { bolts.push({ p, t: 0 }); light(p[0], p[1], 50, .12); snd.play('zap', pan(p[0]), .5); }, bad(...e) { if (mode === 'guest') sim.badShot(w, ...e); if (Math.random() < .5) snd.play('squish', pan(e[0]), .5); }, gift(kind, x, y) { snd.play('gift'); banner = { big: GIFTS[kind].say, small: '', t: .3, thin: true }; ring(x, y, 26, GOLD, .35); if (kind === 'nuke') { flash = .5; flashFor = '#ffffff'; jolt(.9); snd.play('blast'); } if (kind === 'freeze') { flash = .3; flashFor = '#5fd8ff'; } }, over() { finish(); },
  };
  const OWN = new Set(['shot', 'chip', 'dash', 'equip', 'reload', 'loaded']);   // a guest does these itself
  function happen(events) { for (const [n, ...e] of events) if (Object.hasOwn(HAPPENS, n)) HAPPENS[n](...e); }
  const newIn = n => { const k = Object.values(ZOMBIES).find(z => z.from === n && n > 1); return k ? `New: ${k.name}` : ''; };
  const nameOf = c => c.name || T.CATS[c.who].name;
  const bestSoFar = () => {};

  // ---------- one frame ----------
  function frame(ms, playing) {
    let dt = Math.min(online() ? .25 : .05, ms / 1000); time += dt; drift(dt); if (freeze > 0) { freeze -= dt; if (!online()) return; }
    if (playing && mode === 'demo') playing = false; const inputs = {}; for (const p of players) inputs[p.id] = input.read(p, cat(p.id), !playing || resting || ended, does);
    if (playing || mode === 'demo') {
      left += dt; let n = 0;
      while (left >= STEP) {
        left -= STEP; if (mode === 'demo') { for (const c of w.cats) inputs[c.id] = sim.bot(w, c); if (w.phase === 'break' && w.phaseFor > 1.5) for (const c of w.cats) c.ready = true; w.lives = 3; if (w.wave > 11) { demo(); return; } }
        if (mode === 'guest') guestStep(inputs); else sim.step(w, inputs, STEP, leash());
        if (n++ === 0) for (const k in inputs) Object.assign(inputs[k], { dash: false, reload: false, swap: 0, gun: null });
        if (mode === 'host') outbox.push(...w.events); if (mode === 'demo') { for (const e of w.events) if (e[0] !== 'wave' && e[0] !== 'clear' && e[0] !== 'boss') quietly(e); } else happen(w.events); w.events.length = 0; if (ended && mode !== 'guest') break;
      }
    }
    age(dt); for (const c of w.cats) animate(c, dt); for (const z of w.zombies) { const d = Math.hypot(z.x - (z.lx ?? z.x), z.y - (z.ly ?? z.y)); z.lx = z.x; z.ly = z.y; if (d < 20) z.step = (z.step || 0) + d * (z.k.boss ? .08 : .15) + (z.k.flies ? dt * 9 : 0); if (z.hit > 0 && mode === 'guest') z.hit -= dt; if (z.burn > 0 && Math.random() < dt * 14) bit(z.x + rand(-5, 5), z.y, rand(2, z.k.tall), 0, 0, 40, Math.random() < .5 ? '#ff9a3d' : '#ffd84d', .35, 2, -20); }
    if (online()) talk(dt); menu.live(playing);
    if (playing && openIn > 0 && !ended && (openIn -= dt) <= 0 && w.phase === 'break') for (const p of players) { const c = cat(p.id); if (c && !c.carry && !c.ready && !p.shop) shop(p, true); }
    if (w.phase === 'wave' && Math.random() < dt * .5 && w.zombies.length) { const z = w.zombies[Math.floor(Math.random() * w.zombies.length)]; if (mode !== 'demo') snd.play('moan', pan(z.x), .7); }
  }
  const quietly = e => { const play = snd.play, meow = snd.meow; snd.play = snd.meow = () => {}; const b = banner; happen([e]); banner = b; snd.play = play; snd.meow = meow; };
  function guestStep(inputs) {
    const c = cat(mine); w.time += STEP; for (const o of [...w.cats, ...w.zombies]) if (o !== c) { sim.glide(o, STEP); o.hurt = Math.max(0, (o.hurt || 0) - STEP); }
    if (c) { c.hurt = Math.max(0, c.hurt - STEP); c.safe = Math.max(0, c.safe - STEP); sim.drive(w, c, inputs[mine] || { x: 0, y: 0, aim: null }, STEP); sim.fight(w, c, STEP); }
    sim.moveShots(w, STEP); for (const l of w.loot) l.t += STEP; for (const b of w.builds) { b.t += STEP; b.hit = Math.max(0, b.hit - STEP); }
    for (const e of w.events) if (e[0] === 'shot') shots.push([e[6], e[7]]); w.events = w.events.filter(e => OWN.has(e[0]));
  }
  function drift(dt) {
    shake = Math.max(0, shake - dt * 2.4); flash = Math.max(0, flash - dt); if (banner && (banner.t += dt) > 2.1) banner = null;
    const to = aim(), f = 1 - Math.exp(-dt * 6); cam.x += (to.x - cam.x) * f; cam.y += (to.y - cam.y) * f;
  }
  function age(dt) {
    for (const b of bits) { b.t += dt; b.vz -= b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.vx *= 1 - 2 * dt; b.vy *= 1 - 2 * dt; if (b.z < 0) { b.z = 0; b.vz *= -.35; b.vx *= .6; b.vy *= .6; } } bits = bits.filter(b => b.t < b.life);
    for (const a of [rings, bolts, flashes]) for (const r of a) r.t += dt; rings = rings.filter(r => r.t < r.life); bolts = bolts.filter(r => r.t < .16); flashes = flashes.filter(r => r.t < r.life); for (const q of words) { q.t += dt; q.x += q.vx * dt; q.y -= (q.t < .15 ? 80 : 14) * dt; } words = words.filter(q => q.t < (q.s.length > 6 ? 1.3 : .75));
  }
  function animate(c, dt) {
    const l = look(c); l.t += dt; const dx = c.x - l.x, dy = c.y - l.y, far = Math.hypot(dx, dy) > 60; l.x = c.x; l.y = c.y; if (dt > 0 && !far) { const f = Math.min(1, dt * 14); l.vx += (dx / dt - l.vx) * f; l.vy += (dy / dt - l.vy) * f; }
    const v = Math.hypot(l.vx, l.vy); l.moving = v > 9 && sim.standing(c); if (l.moving) { const s = l.stride; l.stride += v * dt * .17; if (Math.floor(s / Math.PI) !== Math.floor(l.stride / Math.PI) && players.some(p => p.id === c.id) && mode !== 'demo') snd.play('step'); } else l.stride = 0;
    l.kick = Math.max(0, l.kick - dt * 26); l.muzzle = Math.max(0, (l.muzzle || 0) - dt); l.turn = near(l.turn, c.face, 14 * dt) || .01; l.lean = near(l.lean, clamp(l.vx * c.face / 80, -1.4, 1.4), 12 * dt); if ((l.blink -= dt) < -.12) l.blink = rand(1.6, 4.5);
    l.tail.forEach((q, i) => { const curl = Math.sin(l.t * 3.4 - i * .55) * (1 + i * .35), X = c.x - c.face * (12 + Math.min(i, 4) * 1.5), Y = c.y - 8 - i * 1.3 + curl * .6, f = Math.min(1, dt * (30 - i * 2.8)); if (far || l.fresh) { q.x = X; q.y = Y; } q.x += (X - q.x) * f; q.y += (Math.min(Y, c.y - 2) - q.y) * f; });
    const n = { x: c.x + l.turn * (1 + l.lean), y: c.y - (c.down ? 8 : 12), face: l.turn, vx: l.vx, vy: l.vy * .4 }; if (far || l.fresh) l.cape.put(n); l.fresh = false; const wind = { x: Math.sin(time * .8) * 14 - l.vx * .2, y: 0 }; for (let i = Math.min(6, Math.round(dt * 120)); i > 0; i--) l.cape.step(n, wind, () => c.y);
  }
  // Two cats at one screen can't walk out of each other's sight
  const leash = () => players.length > 1 && w.cats.length > 1 ? { x0: cam.x + 12, x1: cam.x + W - 12, y0: cam.y + 26, y1: cam.y + H - 6 } : null;
  function aim(now) {
    const on = players.map(p => cat(p.id)).filter(Boolean), up = on.filter(sim.standing), who = up.length ? up : on.length ? on : null; let x = 24 * S, y = 18.5 * S;
    if (mode === 'demo') { x = 24 * S - (W > H ? W * .16 : 0) + Math.sin(time * .1) * 50; y = 18 * S + (W > H ? 0 : H * .2) + Math.cos(time * .13) * 20; }
    else if (who) { x = who.reduce((n, c) => n + c.x, 0) / who.length; y = who.reduce((n, c) => n + c.y, 0) / who.length - 8; if (who.length === 1 && !now) { const c = who[0], p = players.find(q => q.id === c.id); if (!sim.standing(c)) { const o = w.cats.find(sim.standing); if (o && c.out) { x = o.x; y = o.y; } } else { x += Math.cos(c.aim) * (p?.far ? 34 : 18); y += Math.sin(c.aim) * (p?.far ? 26 : 14); } } }
    const wide = WIDE * S, tall = HIGH * S; return { x: wide < W ? (wide - W) / 2 : clamp(x - W / 2, 0, wide - W), y: tall < H ? (tall - H) / 2 : clamp(y - H / 2, 0, tall - H) };
  }

  // ---------- drawing the park ----------
  const view = document.createElement('canvas'), v = view.getContext('2d'), dark = document.createElement('canvas'), d = dark.getContext('2d');
  const DOTS = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], glows = new Map();
  function glow(r, colour = '#000000') {   // light fades in dots, like old games did
    r = Math.max(2, Math.round(r / 2) * 2); const key = r + colour; let g = glows.get(key); if (g) return g; g = document.createElement('canvas'); g.width = g.height = r * 2; const q = g.getContext('2d'); q.fillStyle = colour;
    for (let y = 0; y < r * 2; y++) for (let x = 0; x < r * 2; x++) { const f = Math.max(0, 1 - Math.hypot(x + .5 - r, y + .5 - r) / r), a = Math.floor(Math.min(1, f * 1.5) * 5 + (DOTS[(y & 3) * 4 + (x & 3)] + .5) / 16) / 5; if (a > 0) { q.globalAlpha = Math.min(1, a); q.fillRect(x, y, 1, 1); } } glows.set(key, g); return g;
  }
  const shadow = (x, y, r) => { v.fillStyle = '#0a101870'; v.fillRect(Math.round(x - r), Math.round(y - 1), r * 2, 2); v.fillRect(Math.round(x - r + 2), Math.round(y - 2), r * 2 - 4, 4); };
  function drawZombie(z, X, Y) {
    const x = z.x - X, y = z.y - Y, k = z.k, jump = z.kind === 'queen' && z.act === 2 ? Math.sin(clamp((z.actFor > 0 ? z.actFor : .35) / .7) * Math.PI) * 26 : 0, lift = k.flies ? 14 + Math.sin(z.t * 5 + z.id) * 2 : jump; shadow(x, y, k.r + 1); const shiver = z.act === 1 && !calm ? Math.round(Math.sin(time * 60) * .7) : 0, still = w.boost.freeze > 0 && !k.boss;
    T.show(v, A.zombie(z.kind, Math.floor(z.step || 0) % 4, z.act, z.look), x + shiver, y + 1 - lift, z.face, { hit: z.hit > .04 && (!k.boss || Math.floor(time * 14) % 4 === 0), wide: z.hit > .05 && !k.boss ? 2 : 0, tall: z.hit > .05 && !k.boss ? -2 : 0 });
    if (still || z.slow > 0) { v.fillStyle = still ? '#b6f4ff' : '#5fd8ff'; for (let i = 0; i < 3; i++) v.fillRect(Math.round(x - 6 + i * 5), Math.round(y - 2 - (i + Math.floor(time * 6)) % 2 - (still ? i * 6 : 0)), 3, 2); }
    if (!k.boss && z.hp < z.full && k.cost > 1.5) { const n = k.r * 2, X0 = Math.round(x - n / 2), Y0 = Math.round(y - k.tall - lift - 5); v.fillStyle = '#14121f'; v.fillRect(X0 - 1, Y0 - 1, n + 2, 4); v.fillStyle = '#ff3346'; v.fillRect(X0, Y0, Math.ceil(n * Math.max(0, z.hp) / z.full), 2); }
  }
  function drawBuild(b, X, Y) {
    const x = b.x - X, y = b.y - Y + 2, k = buildAt(b.kind, b.level), hit = b.hit > 0; if (!BUILDS[b.kind].flat) shadow(x, y - 1, 9);
    T.show(v, A.built(b, b.kind === 'sprinkler' ? b.on ? Math.floor(b.t * 8) % 3 : 0 : b.kind === 'zapper' && b.wait > k.every - .15 ? 1 : 0), x, y, 1, { hit });
    if (b.kind === 'sentry') T.drawWeapon(v, A.barrel(b.level), x, y - 16, Math.cos(b.aim) < 0 ? Math.PI - b.aim : b.aim, Math.cos(b.aim) < 0 ? -1 : 1);
    if (b.kind === 'mortar') T.drawWeapon(v, A.tube, x, y - 13, -.9 + (b.wait > k.every - .15 ? -.2 : 0), Math.cos(b.aim) < 0 ? -1 : 1);
    if (b.kind === 'sprinkler' && b.on) for (let i = 0; i < 5; i++) { const a = b.t * 5 + i * 1.257, u = (b.t * 1.4 + i * .37) % 1; v.fillStyle = i % 2 ? '#8fd0ff' : '#d9f4ff'; v.fillRect(Math.round(x + Math.cos(a) * u * k.range), Math.round(y - 20 + Math.sin(a) * u * k.range * .7 - Math.sin(u * Math.PI) * 14 + u * 20), 2, 2); }
    if (b.kind === 'bed' && w.cats.some(c => Math.hypot(c.x - b.x, c.y - b.y) < k.range && c.hp < sim.healthOf(c))) { const u = b.t % 1; v.fillStyle = '#4fd46b'; const X0 = Math.round(x + Math.sin(b.t * 5) * 6), Y0 = Math.round(y - 12 - u * 18); v.fillRect(X0 - 2, Y0, 5, 1); v.fillRect(X0, Y0 - 2, 1, 5); }
    if (b.hp < k.health * .99 && b.kind !== 'trap') { const n = 16, Y0 = Math.round(y + 2); v.fillStyle = '#14121f'; v.fillRect(Math.round(x) - 9, Y0, n + 2, 4); v.fillStyle = b.hp < k.health * .35 ? '#ff3346' : '#4fd46b'; v.fillRect(Math.round(x) - 8, Y0 + 1, Math.ceil(n * clamp(b.hp / k.health)), 2); }
  }
  function drawCat(c, X, Y) {
    const l = look(c), hit = c.hurt > .12; if (c.out) return; shadow(c.x - c.face * 4 - X, c.y - Y, 11); if (c.asleep) v.globalAlpha = .5; else if (c.safe > 0 && !c.hurt && !(c.dash > 0) && Math.floor(time * 16) % 2) v.globalAlpha = .5;
    if (c.down) { T.drawFallen(v, { x: c.x, y: c.y, face: c.face, who: c.who }, 'none', l.cape, X, Y); v.globalAlpha = 1; return; }
    if (c.dash > 0) { v.globalAlpha = .35; for (const i of [1, 2]) T.show(v, T.shade, c.x - l.vx * .035 * i - X, c.y - l.vy * .035 * i - Y, c.face); v.globalAlpha = 1; }
    T.drawCat(v, { who: c.who, x: c.x, y: c.y, face: c.face, run: l.moving ? l.stride : null, air: false, vy: 0, lean: l.lean, look: hit ? 'hurt' : l.kick > .4 || c.dash > 0 ? 'fierce' : l.blink < 0 ? 'blink' : 'open', squash: 0, reach: 0, tail: l.tail, armour: 'none', hit, t: l.t }, l.cape, X, Y);
    const q = A.gun(c.gun, c.guns[c.gun] || 1), mx = Math.round(c.x - X + c.face * (8 + Math.round(l.lean))), my = Math.round(c.y - Y - 9 - (l.moving ? Math.round(Math.abs(Math.sin(l.stride)) * 1.4) : 0)); let a = c.face < 0 ? Math.PI - c.aim : c.aim; if (c.reload > 0) a += .7;
    if (c.carry) { T.show(v, A.built({ kind: c.carry, level: 1 }), mx + c.face * 6, my + 8, c.face); }
    else { const k = Math.round(l.kick); T.drawWeapon(v, q, mx - Math.cos(c.aim) * k, my - Math.sin(c.aim) * k, a, c.face); if (l.muzzle > 0) { const x = mx + Math.cos(c.aim) * (q.long + 2), y = my + Math.sin(c.aim) * (q.long + 2), big = GUNS[c.gun].every > .5 ? 5 : 3; for (const [r, kk] of [[big, '#ffd84d'], [big - 1, '#ffffff']]) { v.fillStyle = kk; v.fillRect(Math.round(x - r / 2), Math.round(y - r / 2), r, r); v.fillRect(Math.round(x + Math.cos(c.aim) * r - 1), Math.round(y + Math.sin(c.aim) * r - 1), 2, 2); } } }
    T.drawBite(v, mx, my, c.face, hit, c.who); v.globalAlpha = 1;
    if (c.asleep) for (let i = 0; i < 2; i++) { const u = (time * .6 + i * .5) % 1; v.fillStyle = '#b48cff'; const x = Math.round(c.x - X + 8 + u * 6), y = Math.round(c.y - Y - 22 - u * 12); v.fillRect(x, y, 4, 1); v.fillRect(x + 2, y + 1, 1, 1); v.fillRect(x + 1, y + 2, 1, 1); v.fillRect(x, y + 3, 4, 1); }
  }
  function drawShot(q, X, Y) {
    const h = q.high ? 13 : q.bad ? 10 : 9, x = q.x - X, y = q.y - Y - h, l = Math.hypot(q.vx, q.vy) || 1, ux = q.vx / l, uy = q.vy / l;
    if (q.lob) { const u = 1 - q.life / q.all, z = Math.sin(u * Math.PI) * 60; shadow(x, y + h, 4); T.show(v, A.yarn, x, y + 5 - z - 8 * (1 - u)); return; }
    if (q.art === 'flame') { const u = q.t / (q.t + q.life), r = 2 + Math.round(u * 6), k = u < .25 ? '#ffffff' : u < .5 ? '#ffe28a' : u < .78 ? '#ff9a3d' : '#c0382a'; v.globalAlpha = u > .8 ? .6 : 1; v.fillStyle = k; v.fillRect(Math.round(x - r / 2), Math.round(y - r / 2 - u * 5), r, r); v.fillRect(Math.round(x - r / 2) + 1, Math.round(y - r / 2 - u * 5) - 1, Math.max(1, r - 2), r + 2); v.globalAlpha = 1; return; }
    if (q.art === 'rocket') { const s = T.turned('nltin', A.tin, Math.atan2(uy, ux), 7, 4); v.drawImage(s.c, Math.round(x - s.r), Math.round(y - s.r)); if (Math.random() < .7) bit(q.x - ux * 8, q.y - uy * 8, h, rand(-10, 10), rand(-10, 10), rand(-5, 20), Math.random() < .5 ? '#ffb02e' : '#aab3cf', .35, 3, -10); return; }
    if (q.art === 'goo') return T.show(v, A.goo, x, y + 4); if (q.art === 'dust') return T.show(v, T.orb('#8b93ad', Math.floor(q.t * 14) % 2), x, y + 5); if (q.art === 'bone') { const s = T.turned('bone', T.small.bone, q.t * 9, 7, 2.5); v.drawImage(s.c, Math.round(x - s.r), Math.round(y - s.r)); return; }
    const n = q.through > 2 ? 16 : q.high ? 5 : 7; for (let i = 0; i < n; i++) { v.fillStyle = i < 2 ? '#ffffff' : i < n * .6 ? '#ffe28a' : '#ff9a3d'; v.fillRect(Math.round(x - ux * i), Math.round(y - uy * i), i < n * .6 ? 2 : 1, i < n * .6 ? 2 : 1); }
  }
  function draw(c) {
    if (view.width !== W + 2 || view.height !== H + 2) { view.width = dark.width = W + 2; view.height = dark.height = H + 2; }
    v.imageSmoothingEnabled = false; const k = shake * shake * 6, X0 = cam.x + (k ? Math.sin(time * 91) * k : 0), Y0 = cam.y + (k ? Math.cos(time * 83) * k : 0), X = Math.floor(X0), Y = Math.floor(Y0); v.fillStyle = '#0a0c18'; v.fillRect(0, 0, W + 2, H + 2); v.drawImage(floor, -X, -Y);
    for (const b of w.builds) if (b.kind === 'trap' || b.kind === 'bed') drawBuild(b, X, Y);
    // where the thing in your mouth would go
    for (const p of players) { const q = cat(p.id); if (!q?.carry || !sim.standing(q)) continue; const t = sim.spotFor(q), ok = sim.canBuild(w, t.tx, t.ty), r = BUILDS[q.carry].range, x = t.tx * S - X, y = t.ty * S - Y; v.globalAlpha = .35; v.fillStyle = ok ? '#4fd46b' : '#ff3346'; v.fillRect(x, y, S, S); if (r) { const n = Math.ceil(r * 1.6); for (let i = 0; i < n; i++) v.fillRect(Math.round(x + 8 + Math.cos(i / n * 6.283 + time * .3) * r), Math.round(y + 12 + Math.sin(i / n * 6.283 + time * .3) * r), 2, 1); } v.globalAlpha = .75; T.show(v, A.built({ kind: q.carry, level: 1 }), x + 8, y + 15); v.globalAlpha = 1; }
    // everything that stands, from the back to the front
    const list = []; PROPS.forEach((o, i) => list.push([(o.y + o.h) * S, 0, o, i])); for (const [x, y] of LAMPS) list.push([y * S + 14, 1, x, y]); for (const b of w.builds) if (b.kind !== 'trap' && b.kind !== 'bed') list.push([b.y, 2, b]); for (const z of w.zombies) if (seen(z.x, z.y, 60)) list.push([z.y, 3, z]); for (const q of w.cats) list.push([q.y, 4, q]); for (const l of w.loot) list.push([l.y, 5, l]); list.sort((a, b) => a[0] - b[0]);
    for (const [y, what, o, i] of list) {
      if (what === 0) { const s = A.prop(o, i), x = (o.x + o.w / 2) * S; if (x - X < -60 || x - X > W + 60 || y - Y < -10 || y - Y > H + 70) continue; const hides = !o.low && w.cats.some(q => q.y < y && q.y > y - s.h + 4 && Math.abs(q.x - x) < s.w / 2 + 4); T.show(v, s, x - X, y + 1 - Y, 1, { alpha: hides ? .5 : 1 }); if (o.kind === 'fountain') for (let j = 0; j < 8; j++) { const u = (time * .9 + j / 8) % 1, a = j * 2.4; v.fillStyle = j % 2 ? '#d9f4ff' : '#8fd0ff'; v.fillRect(Math.round(x - X + Math.cos(a) * (8 + u * 12)), Math.round(y - Y - 40 - Math.sin(u * 2.4) * 6 + u * u * 26), 2, 2); } }
      else if (what === 1) T.show(v, A.lamp, o * S + 8 - X, y + 1 - Y); else if (what === 2) drawBuild(o, X, Y); else if (what === 3) drawZombie(o, X, Y); else if (what === 4) drawCat(o, X, Y);
      else if (!(o.t > 14 && Math.floor(o.t * 8) % 2)) { shadow(o.x - X, o.y - Y, 5); T.show(v, A.GIFT[o.kind], o.x - X, o.y - Y - 5 - Math.sin(o.t * 4) * 2); }
    }
    for (const q of w.shots) if (seen(q.x, q.y, 80)) drawShot(q, X, Y);
    for (const b of bits) { const z = b.t / b.life > .6 ? Math.max(1, b.size - 1) : b.size; v.fillStyle = b.k; v.fillRect(Math.round(b.x - X - z / 2), Math.round(b.y - b.z - Y - z / 2), z, z); }
    for (const r of rings) { v.fillStyle = r.k; const u = r.t / r.life, R = r.r * (1 - (1 - u) ** 3), n = Math.ceil(R * 6.3); for (let i = 0; i < n; i++) if (u < .5 || i % 3 > (u - .5) * 6) v.fillRect(Math.round(r.x - X + Math.cos(i / n * 6.283) * R), Math.round(r.y - Y + Math.sin(i / n * 6.283) * R * .8), u < .4 ? 2 : 1, u < .4 ? 2 : 1); }
    for (const b of bolts) for (let i = 0; i + 3 < b.p.length; i += 2) { const [x0, y0, x1, y1] = b.p.slice(i, i + 4); let px = x0, py = y0; for (let j = 1; j <= 6; j++) { const x = lerp(x0, x1, j / 6) + (j < 6 ? rand(-5, 5) : 0), y = lerp(y0, y1, j / 6) + (j < 6 ? rand(-5, 5) : 0), n = Math.ceil(Math.hypot(x - px, y - py)); v.fillStyle = j % 2 ? '#e6d8ff' : '#b48cff'; for (let q = 0; q <= n; q++) v.fillRect(Math.round(lerp(px, x, q / (n || 1)) - X), Math.round(lerp(py, y, q / (n || 1)) - Y), 2, 1); px = x; py = y; } }
    // the night, with holes where there is light
    const wave = Math.min(1, w.wave / 12); d.globalCompositeOperation = 'source-over'; d.clearRect(0, 0, W + 2, H + 2); d.fillStyle = '#060a1e'; d.globalAlpha = w.phase === 'break' ? .44 : .52 + wave * .1; d.fillRect(0, 0, W + 2, H + 2); d.globalCompositeOperation = 'destination-out'; d.globalAlpha = .95;
    const lit = (x, y, r) => { if (seen(x, y, r)) { const g = glow(r), n = g.width / 2; d.drawImage(g, Math.round(x - X - n), Math.round(y - Y - n)); } };
    for (const [x, y] of LAMPS) lit(x * S + 8, y * S - 10, 74); for (const q of w.cats) if (!q.out) lit(q.x, q.y - 8, 72); lit(30 * S, 8 * S, 66); lit(8 * S, 8 * S, 34); for (const f of flashes) lit(f.x, f.y, f.r); for (const q of w.shots.slice(0, 40)) if (q.art !== 'bullet') lit(q.x, q.y - 9, q.art === 'flame' ? 22 : 26); for (const b of w.builds) if (b.kind !== 'trap') lit(b.x, b.y - 10, b.kind === 'zapper' ? 36 : 24); for (const z of w.zombies) if (z.k.boss) lit(z.x, z.y - 24, 60); for (const l of w.loot) lit(l.x, l.y - 6, 24);
    d.globalAlpha = 1; v.drawImage(dark, 0, 0); v.globalCompositeOperation = 'lighter'; v.globalAlpha = .13; for (const [x, y] of LAMPS) if (seen(x * S, y * S, 60)) { const g = glow(56, '#ffb84d'); v.drawImage(g, x * S + 8 - X - 56, y * S - 10 - Y - 56); } v.globalAlpha = 1; v.globalCompositeOperation = 'source-over';
    // red eyes in the dark, so nobody is bitten by something unseen
    c.drawImage(view, X - X0, Y - Y0, W + 2, H + 2); if (mode === 'demo') return;
    if (flash > 0) { c.globalAlpha = Math.min(.4, flash * 1.5); box(c, 0, 0, W, H, flashFor); c.globalAlpha = 1; }
    for (const q of words) { const z = q.big && q.s.length < 14 ? 16 : 8, x = clamp(q.x - X0, 8, W - 8), y = q.y - Y0; if (q.t > .55 && q.s.length < 7 && Math.floor(q.t * 30) % 2) continue; text(c, q.s, x + 1, y + 1, '#0a0d18', { size: z }); text(c, q.s, x, y, q.k, { size: z }); }
    overlay(c, X0, Y0);
  }

  // ---------- health, coins and hints on top ----------
  const icons = new Map(), small = (c, s, x, y) => c.drawImage(s.right, x, y);
  function overlay(c, X, Y) {
    const up = 5, two = players.length > 1, narrow = W < 250;
    players.forEach((p, i) => {
      const q = cat(p.id); if (!q) return; const r = i % 2, bw = narrow || two && W < 330 ? 54 : 72, x = r ? W - 5 - bw - 18 : 5, full = sim.healthOf(q), f = clamp(q.hp / full), low = f < .3 && Math.floor(time * 5) % 2;
      box(c, x, up, 16, 15, '#0a0d18c0'); small(c, T.head(q.down ? 'hurt' : 'open', q.who), x + 2, up + 2); p.shown = (p.shown ?? 1) > f ? Math.max(f, p.shown - .006) : f;
      box(c, x + 18, up, bw, 10, '#0a0d18'); box(c, x + 19, up + 1, bw - 2, 8, low ? '#7a1424' : '#2b3147'); box(c, x + 19, up + 1, (bw - 2) * p.shown, 8, '#f0a63c'); box(c, x + 19, up + 1, (bw - 2) * f, 8, '#ff3346'); box(c, x + 19, up + 1, (bw - 2) * f, 2, '#ff8f8a'); shade(c, `${Math.ceil(q.hp)}/${full}`, x + 18 + bw / 2, up + 5, '#ffffff');
      small(c, T.small.coin[0], x + 18, up + 11); shade(c, q.coins.toLocaleString('en-GB'), x + 27, up + 15, GOLD, 'left');
      const g = gunAt(q.gun, q.guns[q.gun] || 1), art = A.gun(q.gun, q.guns[q.gun] || 1).art, y = up + 21, left = q.ammo[q.gun] ?? g.mag; box(c, x, y, bw + 18, 13, '#0a0d18a0'); small(c, art, x + 2, Math.round(y + 6.5 - art.h / 2));
      if (q.reload > 0) { const u = 1 - q.reload / (q.reloadAll || 1); box(c, x + 36, y + 5, bw - 22, 4, '#2b3147'); box(c, x + 36, y + 5, (bw - 22) * u, 4, GOLD); } else shade(c, `${left}`, x + bw + 15, y + 6, left < g.mag * .25 ? '#ff8f8a' : INK, 'right');
    });
    // the others online
    if (!two) w.cats.filter(q => !players.some(p => p.id === q.id)).forEach((q, i) => { const y = up + i * 14, x = W - 72; box(c, x, y, 67, 12, '#0a0d18a0'); c.drawImage(T.head(q.down || q.out ? 'hurt' : 'open', q.who).right, x + 1, y + 1, 11, 10); text(c, nameOf(q).slice(0, 9), x + 14, y + 4, q.asleep ? '#8b93ad' : INK, { align: 'left' }); box(c, x + 14, y + 9, 50, 2, '#2b3147'); box(c, x + 14, y + 9, 50 * clamp(q.hp / sim.healthOf(q)), 2, '#ff3346'); });
    // the middle: the wave, what is left, lives
    const boss = w.zombies.find(z => z.k.boss), mid = W / 2, wide = players.length > 1 || w.cats.length > 1; shade(c, w.phase === 'wave' ? `Wave ${w.wave}` : `Wave ${w.wave + 1} next`, mid, up + 4, INK); const n = Math.min(w.lives, 9); for (let i = 0; i < n; i++) c.drawImage(T.small.heart.right, Math.round(mid - n * 4.5 + i * 9), up + 10, 9, 8); if (!n) shade(c, 'Last life', mid, up + 14, '#ff8f8a');
    if (w.phase === 'wave') { const all = w.zombies.length + w.queue.length; shade(c, all === 1 ? '1 left' : `${all} left`, mid, up + 23, '#c3cfe8'); }
    else { const here = w.cats.filter(q => !q.asleep), yes = here.filter(q => q.ready).length; if (here.length > 1 && yes) shade(c, `${yes} of ${here.length} ready, ${Math.max(0, Math.ceil(40 - w.count))}s`, mid, up + 23, GOLD); }
    let by = up + 31; for (const [k, s] of [['catnip', 'Double damage'], ['coins', 'Double coins'], ['freeze', 'Frozen']]) if (w.boost[k] > 0) { shade(c, `${s} ${Math.ceil(w.boost[k])}`, mid, by, { catnip: '#4fd46b', coins: GOLD, freeze: '#5fd8ff' }[k]); by += 9; }
    if (boss) { const n = Math.min(190, W - 40), x = (W - n) / 2, y = H - 14, f = clamp(boss.hp / boss.full); text(c, boss.k.name, mid + 1, y - 6, '#0a0d18'); text(c, boss.k.name, mid, y - 7, '#ffffff'); boss.shown = Math.max(f, (boss.shown ?? 1) - .004); box(c, x - 1, y - 1, n + 2, 7, '#0a0d18'); box(c, x, y, n * boss.shown, 5, '#ffffff'); box(c, x, y, n * f, 5, '#b48cff'); box(c, x, y, n * f, 1, '#e6d8ff'); }
    // names, help and hints over the cats
    for (const q of w.cats) {
      const x = q.x - X, y = q.y - Y, p = players.find(o => o.id === q.id); if (q.out) continue;
      if (q.down) { box(c, x - 13, y - 22, 26, 5, '#0a0d18'); box(c, x - 12, y - 21, 24 * clamp(q.help || q.down / 12), 3, q.help ? '#4fd46b' : '#ff3346'); if (w.cats.length > 1) shade(c, 'Help!', x, y - 28, '#ff8f8a'); }
      else if (wide && (!p || players.length > 1) && !p?.shop) shade(c, q.asleep ? 'Asleep' : nameOf(q), x, y - 27 - (q !== w.cats[0] && w.cats.some(o => o !== q && Math.abs(o.x - q.x) < 44 && Math.abs(o.y - q.y) < 12) ? 9 * w.cats.indexOf(q) : 0), p ? ['#ff8f8a', '#7fe0d0'][p.index] : '#c3cfe8');
      if (!sim.standing(q) || x > 6 && x < W - 6 && y > 6 && y < H) { } if ((x < 0 || x > W || y < 0 || y > H + 10) && !p) { const a = Math.atan2(y - H / 2, x - mid), ex = clamp(x, 12, W - 12), ey = clamp(y, 40, H - 14); box(c, ex - 7, ey - 7, 14, 14, '#0a0d18c0'); small(c, T.head(q.down ? 'hurt' : 'open', q.who), ex - 5, ey - 5); box(c, ex + Math.cos(a) * 9 - 1, ey + Math.sin(a) * 9 - 1, 3, 3, q.down ? '#ff3346' : GOLD); }
      if (p && sim.standing(q) && !p.shop) { const h = hint(p, q); if (h) shade(c, h, clamp(x, 40, W - 40), y + 9 + p.index * 9, GOLD); }
      if (p && q.reload > 0) { box(c, x - 9, y - 24, 18, 3, '#0a0d18'); box(c, x - 8, y - 23, 16 * (1 - q.reload / (q.reloadAll || 1)), 1, GOLD); }
    }
    // arrows to the last few zombies
    if (w.phase === 'wave' && !w.queue.length && w.zombies.length < 6) for (const z of w.zombies) { const x = z.x - X, y = z.y - Y; if (x > 0 && x < W && y > 0 && y < H + 10) continue; const a = Math.atan2(y - H / 2, x - mid), ex = clamp(x, 8, W - 8), ey = clamp(y, 44, H - 8); for (let i = 0; i < 4; i++) box(c, ex - Math.cos(a) * i * 2 - (i + 1) / 2, ey - Math.sin(a) * i * 2 - (i + 1) / 2, i + 1, i + 1, '#ff3346'); }
    const p = players[0]; if (p?.last === 'mouse' && p.mouse && !p.shop && !resting) { const m = p.mouse, g = p.fire ? 3 : 4; for (const [a, b, e, f] of [[-g - 3, -1, 3, 1], [g, -1, 3, 1], [-1, -g - 3, 1, 3], [-1, g, 1, 3]]) { box(c, m.x + a, m.y + b, e + 1, f + 1, '#0a0d18'); box(c, m.x + a, m.y + b, e, f, '#ffffff'); } }
    if (late) { box(c, 0, H / 2 - 14, W, 28, '#05060dd0'); text(c, late, mid, H / 2, '#ffffff'); }
    if (banner) { const t = banner.t, s = t < .25 ? (1 - t / .25) ** 2 * -W : t > 1.8 ? ((t - 1.8) / .3) ** 2 * W : 0, y = H * .3, h = banner.thin ? 20 : banner.small ? 38 : 28; if (players.every(q => !q.shop)) { c.globalAlpha = .7; box(c, 0, y - 14, W, h, '#05060d'); c.globalAlpha = 1; box(c, 0, y - 15, W, 1, '#ff3346'); box(c, 0, y - 14 + h, W, 1, '#ff3346'); text(c, banner.big, mid + s, y - (banner.thin ? 4 : 1), banner.red ? '#ff8f8a' : '#ffffff', banner.thin ? { size: 16 } : { fit: Math.min(W - 16, banner.big.length < 10 ? 130 : 200) }); if (banner.small) text(c, banner.small, mid - s, y + 16, GOLD); } }
  }
  const shade = (c, s, x, y, k, align = 'center') => { text(c, s, x + 1, y + 1, '#0a0d18', { align }); text(c, s, x, y, k, { align }); };
  function hint(p, q) {
    const key = n => input.name(p, n), coins = n => `${n} coins`; if (q.carry) return p.last === 'touch' ? '' : `${key('use')} put down, ${key('sell')} stop`; const b = sim.nearBuild(w, q);
    if (b) { const f = sim.fixOf(b); p.near = f?.does || null; const can = f && q.coins >= f.price; if (f && (w.phase === 'break' || f.does === 'mend' || can)) return `${p.last === 'touch' ? '' : key('use') + ' '}${f.does === 'mend' ? 'Mend' : 'Upgrade'}: ${coins(f.price)}`; return ''; } p.near = null;
    return w.phase === 'break' && !q.ready && w.phaseFor > 2 && p.last !== 'touch' ? `${key('shop')} shop, ${key('ready')} ready` : q.ready && w.phase === 'break' ? 'Ready' : '';
  }

  // ---------- online ----------
  function talk(dt) {
    if (!net) return; sent -= dt; if (mode === 'host') {
      if (sent > 0) return; sent = Math.max(-.02, sent) + wire.GAP; const now = JSON.stringify(wire.sheet(w).c), map = JSON.stringify(wire.plan(w).b), full = time - (w.told || -9) > 6; if (full) w.told = time;
      if (now !== said || full) { said = now; net.send('x', { d: wire.sheet(w) }); } if (map !== planned || full) { planned = map; net.send('x', { d: wire.plan(w) }); } for (const m of wire.letters(w, outbox)) net.send('x', { d: m }); outbox = [];
      for (const c of w.cats) if (c.remote) c.asleep = time - (c.heard ?? time) > 3;
    } else {
      if (sent <= 0) { sent = Math.max(-.02, sent) + .05; const c = cat(mine); if (c && !ended) net.send('x', { d: wire.guestSays(c, shots) }); shots = []; }
      const quiet = time - heardAt; late = quiet > 2.5 && !ended ? 'Waiting for the host' : null; if (quiet > 25) finish('The host has gone');
    }
  }
  // Something another player's computer said
  function hear(id, m) {
    if (!m || typeof m !== 'object') return;
    if (mode === 'host') { const c = cat(id); if (!c?.remote || ended) return; c.heard = time; if (m.k === 'p') wire.readGuest(w, c, m.d, (q, a, seed) => { const level = q.guns[q.gun] || 1; sim.fireGun(w, q.id, q.gun, level, q.x, q.y, a / 100, seed); w.events.push(['shot', q.id, q.gun, level, Math.round(q.x), Math.round(q.y), Math.round(a), Math.floor(seed)]); }); else if (m.k === 'a' && Array.isArray(m.a)) { const no = sim.act(w, c, m.a.slice(0, 3)); if (no) net.send('x', { d: { k: 'no', to: id, s: no } }); } return; }
    if (mode !== 'guest' || ended) return;
    if (m.k === 'c') wire.readSheet(w, m, mine); else if (m.k === 'b') wire.readPlan(w, m); else if (m.k === 's') { heardAt = time; const was = w.phase; wire.readSnapshot(w, m, mine); if (was !== w.phase) w.phaseFor = 0; if (m.e) told(m.e); } else if (m.k === 'e') told(m.e); else if (m.k === 'no' && m.to === mine) { snd.play('nope'); const c = cat(mine); if (c) say(c.x, c.y - 26, m.s, '#ff8f8a'); }
  }
  const told = events => { if (Array.isArray(events)) happen(events.filter(e => Array.isArray(e) && !(OWN.has(e[0]) && e[1] === mine))); };
  // People came or went while the game runs
  function people(list) {
    if (mode !== 'host' || ended) return; for (const q of list) { const c = cat(q.id); if (!c && w.cats.length < 4) { const o = w.cats[0], rich = Math.round(w.cats.reduce((n, x) => n + x.coins, 0) / w.cats.length); const n = sim.newCat(q.id, q.who, { name: q.name, cape: freeCape(w.cats, q.who), remote: true, coins: Math.max(150, rich + w.wave * 60), x: o.x + 10, y: o.y, heard: time }); w.cats.push(n); say(n.x, n.y - 30, `${n.name} is here`, GOLD, true); snd.meow('trill'); w.told = -9; } else if (c?.remote && q.away) c.asleep = true; }
    for (const c of [...w.cats]) if (c.remote && !list.some(q => q.id === c.id)) { w.cats.splice(w.cats.indexOf(c), 1); say(w.cats[0].x, w.cats[0].y - 30, `${c.name} left`, '#c3cfe8', true); }
  }
  const freeCape = (cats, who) => [who === 'creed' ? 'teal' : 'red', ...CAPES].find(k => !cats.some(c => c.cape === k)) || 'red';

  // ---------- what the frame around the games asks for ----------
  const input = hands(host, () => ({ W, H, cam }), { use: does.use, shop: does.shop, ready: does.ready, sell: does.sell }, p => menu.steer(p), p => cat(p.id), () => w);
  const menu = menus(host, snd, saved, keep, { begin, join, demo, ask, shop, cat, world: () => w, mode: () => mode, hear, people, freeCape, finish, setNet: n => { net = n; }, does, input });
  const game = {
    how: '', leave: 'Leave the game', board: () => mode === 'solo' || mode === 'demo' ? 'nine-lives' : 'nine-lives-team', get online() { return online(); },
    size(a, b) { const q = window.devicePixelRatio || 1, tall = players.length > 1 ? 262 : 236, k = Math.max(1, Math.round(a >= b ? Math.max(b * q / (tall + 30), Math.min(b * q / tall, a * q / 330)) : Math.max(a * q / 250, b * q / 480))); W = Math.min(560, Math.floor(a * q / k)); H = Math.min(480, Math.floor(b * q / k)); return [W, H]; },
    reset() { snd.hum?.(false); late = null; demo(); }, home() { menu.home(); },
    tick(ms) { frame(ms, true); }, hover(ms) { frame(ms, false); }, after(ms) { frame(ms, mode === 'guest' ? false : false); }, draw,
    rest(on) { resting = on; if (!online() || document.hidden || !on) snd.rest(on); }, muted() { snd.mute(); },
    // for the tests: look inside, and set up a moment
    peek: () => ({ w, mode, players, cam, time, net, ended, sound: snd.state() }), menu, begin, does,
  };
  return game;
};
