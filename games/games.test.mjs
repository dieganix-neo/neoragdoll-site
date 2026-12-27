import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slide, stuck, field, opens, around, LEVELS, emptyWell, fullRows, fits, turned, cellsOf, PIECES, groundRow, GROUND, WIDE } from './logic.js';
import { BOARDS, refuse, better, shown } from './rules.js';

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
  assert.equal(Object.keys(BOARDS).length, 8);
});
