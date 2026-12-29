import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
// The game's files import each other by their address on the site
registerHooks({ resolve: (name, about, next) => next(name.startsWith('/racing/') ? new URL('..' + name.split('?')[0], import.meta.url).href : name, about) });
const { buildTrack, TRACKS } = await import('./track.js');
const { makeCar, step, think, makeDriver, bump, follow, help, packGhost, readGhost, clock, DT, EVERY } = await import('./car.js');
const { BOARDS, refuse } = await import('../games/rules.js');
const tracks = Object.keys(TRACKS).map(buildTrack);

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
