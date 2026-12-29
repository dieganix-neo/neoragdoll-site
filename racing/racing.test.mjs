import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
// The game's files import each other by their address on the site
registerHooks({ resolve: (name, about, next) => next(name.startsWith('/racing/') ? new URL('..' + name.split('?')[0], import.meta.url).href : name, about) });
const { buildTrack, TRACKS, SPECIAL } = await import('./track.js');
const { makeCar, step, think, makeDriver, bump, follow, help, packGhost, readGhost, clock, DT, EVERY, TYRES, fits } = await import('./car.js');
const { sky, tidy } = await import('./weather.js');
const { BOARDS, refuse, boardOf } = await import('../games/rules.js');
const G = await import('./garage.js'), C = await import('./career.js'), E = await import('./events.js'), R = await import('./replay.js'), { cleanShare } = await import('./share.js');
const tracks = Object.keys(TRACKS).map(id => buildTrack(id));

function drive(t, skill, laps) {
  const c = makeCar(t, -40, 0), d = makeDriver(skill, 0, 0), times = []; let time = 0, last = 0, lap = -1, hits = 0;
  while (times.length < laps && time < 400000) { step(t, c, think(t, c, d, [])); time += DT * 1000; if (c.hit > .5) hits++; const n = Math.floor(c.far / t.n); if (n > lap) { if (n > 0) times.push(time - last); lap = n; last = time; } }
  return { times, hits, c };
}
test('every track is a loop you can drive: no pinched bends, no bits that touch', () => {
  for (const t of tracks) {
    assert.ok(t.length > 1500 && t.length < 3500);
    for (let i = 0; i < t.n; i++) assert.ok(Math.abs(t.bend[i]) < 1 / (t.edge + 4), `${t.id} at ${i}`);
    for (let i = 0; i < t.n; i += 3) for (let j = i + 40; j < t.n; j += 3) if (t.n - j + i > 40 && Math.abs(t.y[i] - t.y[j]) < 5) assert.ok(Math.hypot(t.x[i] - t.x[j], t.z[i] - t.z[j]) > t.edge * 2 + 2, `${t.id} ${i} ${j}`);
  }
  assert.equal(tracks.find(t => t.id === 'canyon').under.length, 1);
});
test('drivers of every skill get round without hitting anything, the better the quicker', () => {
  for (const t of tracks) { const runs = [.8, .9, 1].map(s => drive(t, s, 2)); for (const r of runs) { assert.equal(r.times.length, 2); assert.equal(r.hits, 0); } assert.ok(runs[0].times[1] > runs[1].times[1] && runs[1].times[1] > runs[2].times[1]); }
});
test('the leaderboard takes the quickest real laps and refuses impossible ones', () => {
  for (const t of tracks) { const b = BOARDS['race-' + t.id], best = drive(t, 1.03, 2).times[1]; assert.equal(b.min, t.fastest); assert.ok(best * .9 > b.min && best * .7 < b.min, `${t.id} ${best}`); assert.equal(refuse('race-' + t.id, Math.round(best), best + 500), undefined); assert.ok(refuse('race-' + t.id, Math.round(best), 9000)); }
});
test('the barrier holds at full speed, and sliding fills the boost', () => {
  const t = tracks[0], c = makeCar(t, 10, 0); let most = 0;
  for (let i = 0; i < 120 * 20; i++) { step(t, c, { steer: Math.sin(i / 90), gas: 1, brake: 0, slide: i % 400 > 200, boost: false }); most = Math.max(most, Math.abs(c.lat)); assert.ok(Number.isFinite(c.x + c.y + c.z + c.h)); }
  assert.ok(most <= t.edge); assert.ok(c.boost > .35);
});
test('steering help keeps a hands-off car off the barrier for longer, and never beats the wheel', () => {
  const t = tracks[0], run = on => { const c = makeCar(t, 30, 0); let n = 0; for (let i = 0; i < 120 * 20; i++) { step(t, c, { steer: on ? help(t, c, 0) : 0, gas: .35, brake: 0 }); n += Math.abs(c.lat) > t.edge - 1.2; } return n; };
  assert.ok(run(true) < run(false)); assert.equal(Math.sign(help(t, Object.assign(makeCar(t, 30, 0), { speed: 40 }), 1)), 1);
});
test('cars that meet are pushed apart, and momentum is shared', () => {
  const t = tracks[0], a = makeCar(t, 20, 0), b = makeCar(t, 21, 0); a.vz = 30; const before = a.vz + b.vz; assert.ok(bump(a, b) > 0); assert.ok(b.vz > 0); assert.ok(Math.abs(a.vz + b.vz - before) < 1e-6);
});
test('a ghost comes back as it was driven', () => {
  const list = []; for (let i = 0; i < 50; i++) list.push(i * 3.1 - 60, -i * 2, Math.sin(i) * 3.1); const g = readGhost(packGhost(list)), o = {}; assert.equal(g.n, 50); g.at(7, o); assert.ok(Math.abs(o.x - list[21]) < .1 && Math.abs(o.h - list[23]) < .001); assert.equal(readGhost('%%%'), null); assert.equal(EVERY * DT, .1);
  assert.equal(clock(61234.9), '1:01.234');
});
test('someone else’s car stays close to where it really is, with messages 80 ms apart that arrive 120 ms late', () => {
  for (const t of tracks) {
    const real = makeCar(t, -3, 0), seen = makeCar(t, -3, 0), d = makeDriver(1, 0, 0), post = []; let net = null, worst = 0, sum = 0, n = 0;
    for (let i = 0; i < 120 * 40; i++) {
      const ms = i * DT * 1000; step(t, real, think(t, real, d, []));
      if (i % 10 === 0) { const { x, z, y, h, vx, vz, spin, steer, far, air } = real; post.push({ ms, x, z, y, h, vx, vz, spin, steer, far, air, slide: false, boost: false, brake: 0, gas: 1 }); }
      while (post.length && post[0].ms <= ms - 120) net = post.shift(); if (!net) continue; follow(t, seen, net, ms);
      if (i > 240) { const e = Math.hypot(real.x - seen.x, real.z - seen.z); worst = Math.max(worst, e); sum += e; n++; assert.ok(Math.abs(real.far - seen.far) < 3); }
    }
    assert.ok(worst < 1.6 && sum / n < .5, `${t.id} ${worst} ${sum / n}`);
  }
});
// A race of one: laps with these conditions, on these tyres
function race(t, laps, now, tyre, skill = .95, spec) {
  Object.assign(t.now, { wet: 0, wear: 0, pits: false, laps }, now); const c = makeCar(t, -20, 0), d = makeDriver(skill, 0, 0); c.tyre = c.next = tyre; if (spec) c.spec = spec; let time = 0, hits = 0, stops = 0, pit = 0;
  while (c.far < laps * t.n && time < 900) { step(t, c, think(t, c, d, [])); time += DT; if (c.hit > .5) hits++; if (c.pit && !pit) stops++; pit = c.pit; }
  Object.assign(t.now, { wet: 0, wear: 0, pits: false, laps: 0 }); return { time, hits, stops, c };
}
test('rain slows everyone, wet tyres help in it, and drivers still stay off the barrier', () => {
  for (const t of tracks) { const dry = race(t, 2, {}, 'medium'), slick = race(t, 2, { wet: 1 }, 'medium'), wet = race(t, 2, { wet: 1 }, 'wet'), silly = race(t, 2, {}, 'wet'); for (const r of [dry, slick, wet, silly]) assert.equal(r.hits, 0, t.id); assert.ok(dry.time < wet.time && wet.time < slick.time - 1 && dry.time < silly.time, `${t.id} ${dry.time} ${wet.time} ${slick.time}`); }
});
test('tyres wear out over a few laps, and drivers stop for new ones and still finish', () => {
  for (const t of tracks) { const r = race(t, 10, { wear: 1, pits: true }, 'medium'); assert.ok(r.stops >= 1 && r.stops <= 3, `${t.id} stops ${r.stops}`); assert.ok(r.time < 700); const short = race(t, 3, { wear: 1, pits: true }, 'medium'); assert.equal(short.stops, 0); assert.ok(short.c.wear > .4 && short.c.wear < .95, `${short.c.wear}`); }
});
test('a puncture slows the car but it gets to the pits, by itself once it turns in', () => {
  const t = tracks[0]; Object.assign(t.now, { wear: 1, pits: true, laps: 5 }); const c = makeCar(t, t.n - 400, 0), d = makeDriver(.95, 0, 0); c.far = t.n - 400; c.flat = 2; let time = 0, most = 0; while (!c.served && time < 90) { step(t, c, think(t, c, d, [])); time += DT; most = Math.max(most, c.speed); } assert.ok(c.served && !c.flat && c.wear < .01, `${time}`); assert.ok(most < 60); Object.assign(t.now, { wear: 0, pits: false });
});
test('changing weather is the same for everyone with the same seed', () => {
  const r = tidy({ weather: 'change', x: 1 }); assert.deepEqual(r, { weather: 'change', hour: 'track', wear: false, own: false }); assert.deepEqual(sky(r, 7, 60, 150), sky(r, 7, 60, 150)); assert.equal(sky(r, 7, 0, 150).rain, 0); assert.equal(sky(r, 7, 150, 150).wet, 1); assert.equal(sky(r, 8, 0, 150).wet, 1); assert.equal(sky(r, 8, 150, 150).rain, 0); assert.equal(fits(1, 3), 'wet'); assert.equal(Object.keys(TYRES).length, 4);
});
test('upgrades cost coins and make the car quicker, and every setup still gets round', () => {
  const g = structuredClone(G.NEW); assert.ok(G.buy(g, 'engine')); assert.equal(g.cash, 100); assert.ok(!G.buy(g, 'engine')); g.cash = 1e6; for (const k of Object.keys(G.PARTS)) while (G.buy(g, k)); assert.equal(G.average(g), 4); assert.equal(G.price(g, 'engine'), undefined);
  assert.ok(G.own(g, 'chrome', 1500) && G.own(g, 'chrome', 1500)); assert.equal(g.owned.length, 1);
  for (const t of tracks) { const plain = race(t, 2, {}, 'medium', 1), best = race(t, 2, {}, 'medium', 1, G.specOf(g)); assert.ok(best.time < plain.time - 2, `${t.id} ${plain.time} ${best.time}`); assert.equal(best.hits, 0); for (const v of [-2, 2]) { const r = race(t, 2, {}, 'medium', 1, G.specOf({ ...g, tune: { gears: v, wing: v, tail: v } })); assert.equal(r.hits, 0); assert.ok(Math.abs(r.time - best.time) < 5); } }
  for (const car of Object.keys(G.CARS)) for (const t of tracks) { const r = race(t, 2, {}, 'medium', 1, G.specOf({ look: { car } })), gt = race(t, 2, {}, 'medium', 1); assert.equal(r.hits, 0, car); assert.ok(Math.abs(r.time / gt.time - 1) < .06, `${car} ${t.id} ${r.time} ${gt.time}`); }
  assert.deepEqual(G.tidyLook({ hex: 'url(x)', finish: 'constructor', stripe: '#12ab9F' }), { car: 'gt', paint: 0, hex: null, finish: 'gloss', stripe: '#12ab9F', rims: null });
});
test('the career counts points, opens the next cup for the top three, and its rivals finish every race', () => {
  const c = C.tidyCareer(), names = ['You', 'Vex', 'Comet', 'Mochi', 'Volt', 'Fern']; assert.ok(!C.open(c, 1)); assert.equal(C.finishRace(c, names), 0); C.finishRace(c, names); assert.equal(C.finishRace(c, names), 1); assert.equal(c.points.You, 30); assert.ok(C.open(c, 1) && !C.open(c, 2)); C.pickCup(c, 1); assert.deepEqual(c.points, {});
  for (const cup of C.CUPS) { assert.equal(cup.before.length, cup.races.length); for (const r of cup.races) { const w = sky(tidy(r.rules), 3, 0, 1).wet, x = race(tracks.find(t => t.id === r.track), r.laps, { wet: w, wear: r.rules.wear ? 1 : 0, pits: r.rules.wear }, fits(w, r.laps), cup.skill, G.rivalSpec(cup.parts)); assert.ok(x.hits < 3 && x.time < 800, `${cup.name} ${r.track} ${x.hits} ${x.time}`); } }
});
test('every day has its own track: drivable, the same for everyone, with goals a good driver can reach', () => {
  const seen = new Set(); for (let k = 0; k < 40; k++) { const day = E.today(Date.UTC(2026, 11, 29 + k * 9)), id = E.daily(day); seen.add(JSON.stringify(SPECIAL[id].points)); assert.equal(E.daily(day), id); if (k > 5) continue;
    const t = buildTrack(id), wet = SPECIAL[id].rules.weather === 'rain' ? 1 : 0, r = race(t, 2, { wet }, fits(wet, 1), 1), goals = E.lapGoals(E.target(t, wet ? .92 : 1)); assert.equal(r.hits, 0, id); assert.ok(r.time / 2 * 1000 < goals[1], `${id} ${r.time / 2} ${goals}`); assert.ok(r.time / 2 * 1000 > SPECIAL[id].fastest * 1.15); }
  assert.equal(seen.size, 40); const now = Date.UTC(2026, 11, 29, 3); assert.ok(boardOf('daily-20261229', now)); assert.ok(!boardOf('daily-20261225', now) && !boardOf('daily-2026122', now) && !boardOf('constructor'));
});
test('dirt tracks have jumps, and drivers get round them', () => {
  for (const id of ['gulch', 'woods']) { const t = buildTrack(id), c = makeCar(t, -3, 0), d = makeDriver(.95, 0, 0); let air = 0, hits = 0; assert.ok(t.jumps.length > 3); for (let i = 0; i < 120 * 150 && c.far < 2 * t.n; i++) { step(t, c, think(t, c, d, [])); air += c.air; hits += c.hit > .5; } assert.ok(c.far >= 2 * t.n && air > 40 && !hits, `${id} ${c.far / t.n} ${air} ${hits}`); }
});
test('drifting: slides score, longer ones more, the barrier takes the run away', () => {
  const d = E.makeDrift(), c = { slide: true, side: 8, speed: 25, lat: 0, hit: 0 }; for (let i = 0; i < 240; i++) E.drift(d, c, 7); const two = d.run; for (let i = 0; i < 240; i++) E.drift(d, c, 7); assert.ok(d.run > two * 2.2); c.slide = false; let kept; for (let i = 0; i < 200; i++) kept = E.drift(d, c, 7) || kept; assert.equal(kept, 'kept'); const total = d.total; assert.ok(total > 1000);
  c.slide = true; for (let i = 0; i < 240; i++) E.drift(d, c, 7); c.hit = .6; assert.equal(E.drift(d, c, 7), 'lost'); assert.equal(d.total, total); assert.equal(E.medal(total, [10, total + 1, 1e6]), 1); assert.equal(E.medal(50, [90, 60, 40]), 2);
});
test('drag: good starts and gear changes win, and each rival is quicker than the last', () => {
  const go = (spec, f) => { const d = E.makeDrag(spec); let ms = 0; while (d.s < E.MILE && ms < 40000) { f(d, ms); ms += DT * 1000; } return ms; }, me = (rpm, at) => go(G.specOf(), (d, ms) => { if (!ms) { d.rpm = rpm; E.launch(d); } E.pull(d, 1, d.rpm > at); });
  assert.ok(me(.7, .9) < me(.4, .9) && me(.7, .9) < me(.99, .9) && me(.7, .9) < me(.7, .7) && me(.7, .9) < me(.7, 1));
  const times = E.STRIP.map(r => { const s = { ...G.rivalSpec(r.parts) }; for (const [q, v] of Object.entries(G.CARS[r.car].add)) s[q] += v; return go(s, (d, ms) => E.rival(d, r.skill, ms)); }); for (let i = 1; i < 4; i++) assert.ok(times[i] < times[i - 1], String(times)); assert.ok(me(.7, .9) < times[1]);
});
test('a replay shows the race as it was, and the film cameras stay above ground', () => {
  const t = tracks[1], c = makeCar(t, -3, 0), d = makeDriver(1, 0, 0), tape = R.makeTape([c]), real = []; for (let i = 0; i < 120 * 50; i++) { if (i % R.RATE === 0) tape.add([c]); real.push([c.x, c.y, c.z, c.h]); step(t, c, think(t, c, d, [])); }
  const crew = R.makeCrew(t, () => 0), kinds = new Set(), o = makeCar(t, 0, 0); let cuts = 0;
  for (let i = 0; i < 120 * 49; i += 7) { tape.pose(t, 0, i / 120, o); const [x, y, z] = real[i]; assert.ok(Math.hypot(o.x - x, o.y - y, o.z - z) < .12, `${i}`); const e = crew.film(o, i / 120, 7 / 120); kinds.add(e.kind); cuts += e.cut; assert.ok(Number.isFinite(e.x + e.y + e.z + e.fov) && e.y > .4 && e.fov > 5 && e.fov < 90); assert.ok(Math.hypot(e.x - o.x, e.z - o.z) < 190); }
  assert.ok(kinds.size >= 5 && cuts > 6 && cuts < 30, `${[...kinds]} ${cuts}`);
});
test('only whole laps and sane tracks can go behind a link', () => {
  const ghost = packGhost(Array.from({ length: 440 * 3 }, (_, i) => i % 50)), g = { kind: 'ghost', track: 'pine', score: 44000, ghost, car: 'i3', paint: '#ffffff', extra: 1 }; assert.deepEqual(Object.keys(cleanShare(g)), ['kind', 'track', 'score', 'ghost', 'car', 'paint']);
  for (const bad of [{ track: '__proto__' }, { score: 20000 }, { ghost: '<b>' }, { kind: 'x' }]) assert.equal(cleanShare({ ...g, ...bad }), null); assert.equal(cleanShare({ ...g, car: 'constructor', paint: 'red' }).car, 'gt');
  const points = Array.from({ length: 8 }, (_, i) => [i * 10.123, i, 5]), t = cleanShare({ kind: 'track', title: '<b>Hi</b>', land: 'moon', points }); assert.equal(t.title, 'bHib'); assert.equal(t.land, 'pine'); assert.equal(cleanShare({ kind: 'track', points: points.map(p => [p[0], NaN, 5]) }), null);
});
test('a drawn loop becomes a track you can drive, with a bridge where it crosses', async () => {
  const D = await import('./editor.js'), loop = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * Math.PI * 2));
  const shapes = { circle: loop(90, a => [300 * Math.sin(a), 300 * Math.cos(a)]), wobbly: loop(140, a => [(330 + 70 * Math.sin(5 * a)) * Math.sin(a), (330 + 70 * Math.sin(5 * a)) * Math.cos(a)]), eight: loop(180, a => [420 * Math.sin(a + .3), 260 * Math.sin(2 * a + .6)]) };
  for (const [name, raw] of Object.entries(shapes)) for (const hills of [0, 2]) {
    const m = D.makePoints(D.tidyLine(raw), hills); assert.equal(m.problem, undefined, `${name} ${hills}: ${m.problem}`); assert.equal(!!m.bridge, name === 'eight');
    const good = cleanShare({ kind: 'track', title: name, land: 'canyon', points: m.points }); assert.ok(good, name); assert.ok(!D.check(good.points, good.wide)); D.define('cTESTING', good); const t = buildTrack('cTESTING'), { times, hits } = drive(t, 1, 1); assert.equal(times.length, 1, name); assert.ok(hits < 3, `${name} hits ${hits}`);
    if (name === 'eight') { const [{ up, low }] = t.under; assert.ok(t.y[up] - t.y[low] > 5.5, `${t.y[up] - t.y[low]}`); }
  }
  delete SPECIAL.cTESTING; assert.ok(D.makePoints(D.tidyLine(loop(60, a => [60 * Math.sin(a), 60 * Math.cos(a)])), 1).problem);
});
