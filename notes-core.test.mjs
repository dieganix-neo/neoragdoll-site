import test from 'node:test';
import assert from 'node:assert/strict';
import { findCoords, readCoords, otherSide, say, merge, clean, search, snippet, pinsOf, pinId, tidyPin, newCode, tidyCode, keysFor, lock, unlock } from './notes-core.js';

const one = t => { const f = findCoords(t); assert.equal(f.length, 1, `${t} -> ${JSON.stringify(f)}`); return f[0]; };
const is = (t, name, x, y, z, dim = 'overworld') => assert.deepEqual(one(t), { name, x, y, z, dim }, t);

test('finds coordinates as people write them', () => {
  is('Base 120 64 -300', 'Base', 120, 64, -300);
  is('- Base: 120, 64, -300', 'Base', 120, 64, -300);
  is('village is at 1500 / 70 / 200.', 'village', 1500, 70, 200);
  is('X: 120 Y: 64 Z: -300', '', 120, 64, -300);
  is('farm x=120 z=-300', 'farm', 120, null, -300);
  is('Mansion -4000 960', 'Mansion', -4000, null, 960);
  is('Home\n120 64 -300', 'Home', 120, 64, -300);
  is('Base 120 64 −300', 'Base', 120, 64, -300);
  is('/execute in minecraft:the_nether run tp @s 15.50 64.00 -37.50 90.00 0.00', '', 15, 64, -38, 'nether');
});
test('knows the dimension', () => {
  is('Nether fortress 15 64 -38', 'Nether fortress', 15, 64, -38, 'nether');
  is('fortress 15 64 -38 (nether)', 'fortress', 15, 64, -38, 'nether');
  is('Nether portal 120 64 -300', 'Nether portal', 120, 64, -300);
  is('End city 1200 70 900', 'End city', 1200, 70, 900, 'end');
  assert.deepEqual(findCoords('Base 120 64 -300, nether 15 64 -38').map(c => [c.name, c.dim]), [['Base', 'overworld'], ['nether', 'nether']]);
});
test('leaves other numbers alone', () => {
  for (const t of ['Meet at 10:30', '27/12/2026', '2026-12-27', '020 7946 0958', '07700 900123', 'buy 3 apples 2 pears', '£20 30 40', '1 2 3 4 5', '10 20', '5 -3', '192.168.1.1', '100 5000 200', 'v1.21.4 64 12', '50% 20 10%']) assert.deepEqual(findCoords(t), [], t);
});
test('the other side of a portal', () => {
  assert.equal(say(otherSide({ x: 120, y: 64, z: -300, dim: 'overworld' })), '15 64 -38');
  assert.equal(say(otherSide({ x: 15, y: null, z: -38, dim: 'nether' })), '120 -304');
  assert.equal(otherSide({ x: 1, y: 2, z: 3, dim: 'end' }), null);
  assert.equal(say(readCoords('5 7')), '5 7');
  assert.equal(readCoords('hello'), null);
});

const note = (id, t, body, more) => ({ id, kind: 'note', t, edited: t, title: '', body, ...more });
test('joins two devices', () => {
  const now = 1e12, m = (a, b, base) => merge(a, b, base, now);
  assert.equal(m({ a: note('a', 2, 'new') }, { a: note('a', 1, 'old') }, { a: 1 }).a.body, 'new');
  assert.equal(m({ a: note('a', 1, 'old') }, { a: note('a', 2, 'new') }, { a: 1 }).a.body, 'new');
  assert.deepEqual(Object.keys(m({ a: note('a', 1, '') }, { b: note('b', 1, '') })).sort(), ['a', 'b']);
  // changed on both: nothing is lost, and doing it again adds nothing
  const both = m({ a: note('a', 5, 'mine') }, { a: note('a', 6, 'theirs') }, { a: 1 });
  assert.equal(both.a.body, 'theirs'); assert.equal(both['a~5'].body, 'mine');
  assert.deepEqual(m({ a: note('a', 5, 'mine') }, both, { a: 1 }), both);
  // deletes travel, unless the note was written to elsewhere
  const gone = t => ({ id: 'a', kind: 'note', t, gone: true });
  assert.ok(m({ a: note('a', now - 9, 'x') }, { a: gone(now) }, { a: now - 9 }).a.gone);
  assert.equal(m({ a: note('a', now - 5, 'x') }, { a: gone(now) }, { a: now - 9 }).a.body, 'x');
  assert.equal(m({ a: gone(5) }, {}).a, undefined);
});
test('only takes in well-formed items', () => {
  const got = clean({ a: note('a', 1, 'x'), b: { id: '<b>', kind: 'note', t: 1 }, c: { id: 'c', kind: 'place', t: 1, x: 1, y: 'no', z: 2, dim: 'nether', color: '"><' }, d: null, e: { id: 'e', kind: 'place', t: 1, x: 1, z: 1, dim: 'constructor' } });
  assert.deepEqual(Object.keys(got), ['a', 'c']); assert.equal(got.c.y, null); assert.equal(got.c.color, 'green');
});
test('search', () => {
  const n = [note('a', 1, 'the villager trades bread', { title: 'Shop' }), note('b', 2, '', { title: 'Farm' })];
  assert.deepEqual(search(n, 'bread shop').map(i => i.id), ['a']);
  assert.match(snippet(n[0], 'bread'), /trades bread/); assert.equal(snippet(n[0], 'shop'), '');
});
test('the sync code locks and unlocks', async () => {
  const code = newCode();
  assert.match(code, /^([0-9A-Z]{4}-){3}[0-9A-Z]{4}$/);
  assert.equal(tidyCode(code.toLowerCase().replaceAll('-', ' ')), code);
  assert.equal(tidyCode('nope'), null);
  const { id, key } = await keysFor(code), items = { a: note('a', 1, 'héllo 😀') };
  assert.match(id, /^[0-9a-f]{64}$/);
  assert.deepEqual(await unlock(key, await lock(key, items)), items);
  await assert.rejects(unlock((await keysFor(newCode())).key, await lock(key, items)));
});
test('pins', () => {
  const place = { id: 'p', kind: 'place', t: 1, edited: 1, name: 'Base', x: 120, y: 64, z: -300, dim: 'overworld', color: 'blue' };
  const pin = (id, made, more) => ({ id, kind: 'pin', t: made, edited: made, made, text: '', of: '', ...more });
  const n = note('a', 1, 'wheat\nbread', { title: 'Shop' });
  const all = clean({ a: n, p: place, x: pin('x', 3, { text: 'any text' }), [pinId(n)]: pin(pinId(n), 1, { of: 'a' }), [pinId(place)]: pin(pinId(place), 2, { of: 'p' }), lost: pin('lost', 4, { of: 'nope' }), bad: pin('bad', 5, { text: 7, of: '<b>' }) });
  assert.deepEqual(pinsOf(all).map(p => [p.title, p.text]), [['Shop', 'wheat\nbread'], ['Base', '120 64 -300'], ['', 'any text']]);
  // follows its note, and goes when the note goes
  assert.equal(pinsOf({ ...all, a: { ...n, body: 'carrots' } })[0].text, 'carrots');
  assert.equal(pinsOf({ ...all, a: { id: 'a', kind: 'note', t: 9, gone: true } }).length, 2);
  // an unpin travels to the other device
  const off = merge(all, { x: { id: 'x', kind: 'pin', t: 9, gone: true } }, { x: 3 }, 100);
  assert.equal(pinsOf(off).length, 2);
  assert.equal(tidyPin('/execute in minecraft:the_nether run tp @s 15.50 64.00 -37.50 90.00 0.00'), 'Nether 15 64 -38');
  assert.equal(tidyPin(' buy 3 apples\r\n'), 'buy 3 apples');
});
