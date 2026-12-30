import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slide, stuck, field, opens, around, LEVELS, emptyWell, fullRows, fits, turned, cellsOf, PIECES, groundRow, GROUND, WIDE } from './logic.js';
import { makeRoom, roomOf, waves, deal, strengthOf, CARDS, KINDS, BOSSES, JUMP } from './tower-rules.js';
import { SONGS, hz, meow, RATE } from './tower-meow.js';
import { BOARDS, refuse, better, shown } from './rules.js';
import * as lives from './lives-sim.js';
import * as wire from './lives-net.js';
import { ZOMBIES, GATES } from './lives-rules.js';

const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const line = (...v) => v.flatMap((n, x) => n ? [{ x, y: 0, v: n }] : []);
const after = r => { const row = [0, 0, 0, 0]; for (const m of r.moves) if (!m.gone) row[m.x] = m.tile.v; for (const m of r.made) row[m.x] = m.v; return row; };

test('2048: tiles slide and join once', () => {
  assert.deepEqual(after(slide(line(2, 2, 2, 2), 'left')), [4, 4, 0, 0]);
  assert.deepEqual(after(slide(line(2, 2, 4, 0), 'left')), [4, 4, 0, 0]);
  assert.deepEqual(after(slide(line(2, 0, 2, 2), 'right')), [0, 0, 2, 4]);
  assert.equal(slide(line(2, 2, 2, 2), 'left').gained, 8);
  assert.equal(slide(line(2, 4, 0, 0), 'left').moved, false);
  assert.deepEqual(slide([{ x: 1, y: 0, v: 2 }, { x: 1, y: 3, v: 2 }], 'down').made, [{ y: 3, x: 1, v: 4 }]);
});
test('2048: stuck only when nothing can move', () => {
  const grid = f => Array.from({ length: 16 }, (_, i) => ({ x: i % 4, y: i >> 2, v: f(i) }));
  assert.equal(stuck(grid(i => (i + (i >> 2)) % 2 ? 2 : 4)), true);
  assert.equal(stuck(grid(() => 2)), false);
});
test('Minesweeper: right number of mines, a safe start, true counts', () => {
  for (const [w, h, n] of Object.values(LEVELS)) for (let s = 1; s < 40; s++) {
    const first = (s * 37) % (w * h), cells = field(w, h, n, first, seeded(s));
    assert.equal(cells.filter(c => c < 0).length, n);
    assert.equal(cells[first], 0);
    cells.forEach((c, i) => { if (c >= 0) assert.equal(c, around(i, w, h).filter(k => cells[k] < 0).length); });
    const seen = opens(cells, w, h, first, () => true);
    assert.equal(new Set(seen).size, seen.length);
    assert.ok(seen.every(i => cells[i] >= 0));
  }
});
test('Blocks: four turns bring a piece back, walls push it, full rows are found', () => {
  const well = emptyWell();
  for (const type of Object.keys(PIECES)) {
    let p = { type, turn: 0, x: 4, y: 8 };
    for (let i = 0; i < 4; i++) p = turned(well, p, 1);
    assert.deepEqual(cellsOf(p), cellsOf({ type, turn: 0, x: 4, y: 8 }));
    assert.equal(turned(well, turned(well, p, 1), -1).x, p.x);
  }
  const wall = { type: 'I', turn: 1, x: -2, y: 5 };   // standing against the left wall
  assert.ok(fits(well, wall));
  assert.ok(fits(well, turned(well, wall, 1)));
  well[19].fill('I'); well[18].fill('I', 0, 9);
  assert.deepEqual(fullRows(well), [19]);
});
test('Deep Miner: there is always a way down', () => {
  for (let s = 1; s < 60; s++) {
    const rand = seeded(s * 7919); let above = groundRow(-1), reach = new Set(above.keys());
    for (let y = 0; y < 400; y++) {
      const row = groundRow(y, above, rand), next = new Set();
      assert.equal(row.length, WIDE);
      for (const x of reach) if (!GROUND[row[x]]?.never) next.add(x);
      for (const x of [...next]) for (const d of [-1, 1]) for (let i = x + d; i >= 0 && i < WIDE && !GROUND[row[i]]?.never; i += d) next.add(i);
      assert.ok(next.size, `stuck at ${y} with seed ${s}`);
      reach = next; above = row;
    }
  }
});
test('scores: impossible ones are refused, times go the other way', () => {
  assert.equal(refuse('snake', 40, 60000), undefined);
  assert.ok(refuse('snake', 400, 60000)); assert.ok(refuse('snake', 0, 60000)); assert.ok(refuse('snake', 1.5, 60000));
  assert.equal(refuse('mines-easy', 200, 20500), undefined);
  assert.ok(refuse('mines-easy', 200, 40000) === undefined && refuse('mines-easy', 200, 5000));
  assert.ok(better('mines-easy', 90, 100) && better('snake', 11, 10));
  assert.equal(shown('mines-easy', 123), '12.3s');
  assert.equal(Object.keys(BOARDS).length, 14);
});

test('Caped Cat: every plank can be reached, spikes can be jumped, and the way to the stairs is open', () => {
  for (let floor = 1; floor < 61; floor++) for (let s = 1; s < 12; s++) {
    const room = makeRoom(floor, seeded(s * 7919 + floor)), { w, h, ground } = room, stand = (x, y) => '#='.includes(room.at(x, y)) && room.at(x, y - 1) === '.';
    const start = Math.floor(room.start); assert.ok(stand(start, ground) && stand(room.door, ground), `floor ${floor}`);
    // walk and jump: up to three tiles up, and three across
    const seen = new Set([`${start},${ground}`]), todo = [[start, ground]];
    while (todo.length) { const [x, y] = todo.pop(); for (let b = 2; b < h; b++) for (let a = Math.max(1, x - 4); a <= Math.min(w - 2, x + 4); a++) if (b >= y - JUMP && stand(a, b) && !seen.has(`${a},${b}`)) { seen.add(`${a},${b}`); todo.push([a, b]); } }
    assert.ok(seen.has(`${room.door},${ground}`));
    for (let y = 2; y <= ground; y++) for (let x = 1; x < w - 1; x++) if (stand(x, y)) assert.ok(seen.has(`${x},${y}`), `floor ${floor} seed ${s}: ${x},${y} is out of reach`);
    assert.ok(room.rows.every(r => !r.includes('^^^^')));
    for (const kind of waves(floor, seeded(s)).flat()) assert.ok(BOSSES[kind] ? floor % 5 === 0 : KINDS[kind].from <= floor);
  }
});
test('Caped Cat: three different cards, never one you have enough of, and defence never reaches everything', () => {
  for (let s = 1; s < 200; s++) { const hand = deal({ jump: 1, frost: 1 }, s, s % 30, seeded(s)); assert.equal(new Set(hand).size, 3); assert.ok(!hand.includes('jump') && !hand.includes('frost') && !hand.includes('snack')); }
  const all = Object.fromEntries(Object.entries(CARDS).map(([k, c]) => [k, c.most])), best = strengthOf({ stats: { strength: 10, speed: 10, health: 10, defence: 10, luck: 10 } }, all, 26);
  assert.ok(best.shield < .75 && best.speed < 2);
});
test('Caped Cat: every bar of every song is full, and the meows are in tune', () => {
  for (const [name, song] of Object.entries(SONGS)) { assert.equal(song.bars.length, song.chords.length); song.bars.forEach((bar, i) => assert.equal(bar.reduce((n, [, long]) => n + long, 0), 16, `${name}, bar ${i + 1}`)); }
  for (const note of ['A4', 'D5', 'A5']) {
    const f = hz(note), m = meow(f, .6, { wobble: 0 }), from = Math.floor(m.length * .35), n = 6000, power = q => { let a = 0, b = 0; for (let i = 0; i < n; i++) { a += m[from + i] * Math.cos(6.28319 * q * i / RATE); b += m[from + i] * Math.sin(6.28319 * q * i / RATE); } return Math.hypot(a, b); };
    assert.ok(power(f) > power(f * 1.03) * 2 && power(f) > power(f * .97) * 2, note);
  }
});
test('Caped Cat with two: more monsters, the same rules, and the friend gets the same room', () => {
  for (let floor = 1; floor < 41; floor++) {
    const one = waves(floor, seeded(floor)).flat(), two = waves(floor, seeded(floor), 2).flat(); if (floor % 5) assert.ok(two.length > one.length && two.length <= 23, `floor ${floor}`); else assert.deepEqual(two, one);
    const room = makeRoom(floor, seeded(floor)), sent = JSON.stringify({ rows: room.rows, start: room.start, door: room.door, boss: room.boss, torches: room.torches.map(t => [t.x, t.y]) }), there = roomOf(JSON.parse(sent));
    for (let y = -1; y <= room.h; y++) for (let x = -1; x <= room.w; x++) assert.equal(there.at(x, y), room.at(x, y));
    assert.deepEqual([there.w, there.h, there.start, there.door, there.ground], [room.w, room.h, room.start, room.door, room.ground]);
  }
});

test('Nine Lives: every gate leads to the fountain, and a bot gets through the first waves', () => {
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, cat = lives.newCat(1), w = lives.makeWorld([cat], { rnd }), field = lives.charted(w);
  for (const g of GATES) { const x = Math.min(47, Math.max(0, g.x + (g.w >> 1))), y = Math.min(33, Math.max(0, g.y + (g.h >> 1))); assert.ok(field[y * 48 + x] < 9999, `gate ${g.x},${g.y}`); }
  while (w.wave < 4 && !w.over && w.time < 600) { if (w.phase === 'break' && !cat.ready) { lives.botShop(w, cat); lives.act(w, cat, ['ready', 1]); } lives.step(w, { 1: lives.bot(w, cat) }); w.events.length = 0; }
  assert.equal(w.wave, 4); const back = lives.unpack(JSON.parse(JSON.stringify(lives.pack(w)))); assert.ok(back);
});

test('Nine Lives online: a full park fits in a message, and arrives where it was', () => {
  const cats = [1, 2, 3, 4].map(i => lives.newCat(i, i % 2 ? 'neo' : 'creed', { name: 'WWWWWWWWWWWW' })), w = lives.makeWorld(cats), kinds = Object.keys(ZOMBIES); w.wave = 50;
  for (let i = 0; i < 75; i++) lives.spawn(w, kinds[i % kinds.length], 40 + i * 9, 80 + i * 5);
  for (let i = 0; i < 34; i++) lives.addBuild(w, 'sentry', 3 + i, 28, 1, 4);
  for (const m of [wire.snapshot(w), wire.sheet(w), wire.plan(w), ...wire.letters(w, w.events)].flat()) assert.ok(JSON.stringify(m).length < 1450, `${m.k}: ${JSON.stringify(m).length}`);
  const far = lives.makeWorld([lives.newCat(2, 'creed')]); wire.readSheet(far, JSON.parse(JSON.stringify(wire.sheet(w))), 2); wire.readPlan(far, wire.plan(w)); wire.readSnapshot(far, JSON.parse(JSON.stringify([wire.snapshot(w)].flat()[0])), 2);
  assert.equal(far.cats.length, 4); assert.equal(far.builds.length, 34); assert.ok(far.zombies.length > 40);
});
