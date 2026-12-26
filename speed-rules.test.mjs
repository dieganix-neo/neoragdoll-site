import { test } from 'node:test';
import assert from 'node:assert/strict';
import { judge, slices, peak, robotic, shortest, better } from './speed-rules.js';

const hand = (n, gap) => Array.from({ length: n }, (_, i) => Math.round(i * gap + (i % 3) * gap * .2));

test('a reaction test scores its average', () => {
  assert.deepEqual(judge('reaction', [200, 210, 220, 230, 240]), { score: 220 });
  assert.ok(judge('reaction', [200, 210]).error);
  assert.ok(judge('reaction', [99, 210, 220, 230, 240]).error);
  assert.ok(judge('reaction', [101, 102, 103, 104, 105]).error);
  assert.equal(shortest('reaction', [200, 200, 200, 200, 200]), 8500);
});
test('a CPS test scores its taps, however many fingers made them', () => {
  assert.deepEqual(judge('cps-5', hand(40, 120)), { score: 8 });
  assert.deepEqual(judge('cps-1', [0, 0, 100, 100, 230]), { score: 5 });
});
test('impossible and robotic tests are refused', () => {
  assert.ok(judge('cps-5', hand(200, 20)).error);
  assert.match(judge('cps-10', Array.from({ length: 100 }, (_, i) => i * 100)).error, /auto clicker/);
  assert.ok(judge('cps-5', [0, 5001]).error);
  assert.ok(judge('cps-5', [100, 50]).error);
  assert.ok(judge('cps-5', []).error);
  assert.equal(robotic(hand(50, 100)), false);
});
test('slices and the best second', () => {
  assert.deepEqual(slices([0, 100, 250, 990], 1).map(s => s.value), [10, 5, 0, 0, 5]);
  assert.equal(slices([], 60).length, 30);
  assert.equal(peak([0, 500, 999, 1000, 1100]), 4);
});
test('lower is better only for reactions', () => {
  assert.ok(better('reaction', 200, 210)); assert.ok(better('cps-5', 9, 8));
});
