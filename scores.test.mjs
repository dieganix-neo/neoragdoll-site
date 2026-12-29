import test from 'node:test';
import assert from 'node:assert/strict';
import { board, keep } from './functions/_lib/scores.js';

// KV as a leaderboard sees it. lag: list() still shows how things were when it was set.
function fakeKV() {
  const live = new Map(); let old = null;
  return {
    live, set lag(on) { old = on ? new Map(live) : null; },
    async list({ prefix }) { return { list_complete: true, keys: [...(old || live)].filter(([k]) => k.startsWith(prefix)).map(([name, metadata]) => ({ name, metadata })) }; },
    async put(k, v, { metadata }) { live.set(k, metadata); }, async delete(k) { live.delete(k); },
  };
}
const P = 'x:score:60:', high = (a, b) => b.n - a.n || a.at - b.at, low = (a, b) => a.n - b.n || a.at - b.at;
let clock = 1;
const save = async (kv, order, name, n) => { const r = await keep(kv, P, order, { name, n, at: clock++ }, n); for (const k of r.beaten) await kv.delete(k); return r; };
const top = async (kv, order = high) => (await board(kv, P, order)).map(s => [s.name, s.n]);

test('a lower score never replaces a higher one, whatever the case of the name', async () => {
  const kv = fakeKV(); await save(kv, high, 'Neo', 100);
  const r = await save(kv, high, 'NEO', 20);
  assert.equal(r.better, false); assert.equal(r.best.n, 100); assert.deepEqual(await top(kv), [['Neo', 100]]);
});
test('nor when the list has not caught up yet', async () => {
  const kv = fakeKV(); kv.lag = true;
  await save(kv, high, 'Neo', 100); await save(kv, high, 'Neo', 20); kv.lag = false;
  assert.deepEqual(await top(kv), [['Neo', 100]]);
  await save(kv, high, 'Neo', 50); assert.deepEqual(await top(kv), [['Neo', 100]]);
});
test('nor when both are saved at the same moment', async () => {
  const kv = fakeKV(); await Promise.all([100, 20, 60].map(n => save(kv, high, 'Neo', n)));
  assert.deepEqual(await top(kv), [['Neo', 100]]);
});
test('a better score takes over and the old key goes', async () => {
  const kv = fakeKV(); await save(kv, high, 'Neo', 50); await save(kv, high, 'Neo', 70);
  assert.deepEqual(await top(kv), [['Neo', 70]]); assert.equal(kv.live.size, 1);
});
test('for times, the lower one is the better one', async () => {
  const kv = fakeKV(); kv.lag = true; await save(kv, low, 'Neo', 200); await save(kv, low, 'Neo', 900); kv.lag = false;
  assert.deepEqual(await top(kv, low), [['Neo', 200]]);
});
test('scores saved before this count and can only be beaten', async () => {
  const kv = fakeKV(); kv.live.set(P + 'neo%20k', { name: 'Neo K', n: 90, at: 0 });
  await save(kv, high, 'neo k', 10); assert.deepEqual(await top(kv), [['Neo K', 90]]);
  await save(kv, high, 'neo k', 95); assert.deepEqual(await top(kv), [['neo k', 95]]); assert.equal(kv.live.size, 1);
});
test('names that start alike are different people', async () => {
  const kv = fakeKV(); await save(kv, high, 'Neo', 90); await save(kv, high, 'Neo2', 10);
  assert.equal((await top(kv)).length, 2);
});
test('a full board drops its lowest', async () => {
  const kv = fakeKV(); for (let i = 1; i <= 201; i++) await save(kv, high, 'p' + i, i);
  const all = await top(kv); assert.equal(all.length, 200); assert.deepEqual(all.at(-1), ['p2', 2]);
  assert.equal((await save(kv, high, 'late', 1)).rank, 0); assert.equal(kv.live.size, 200);
});
