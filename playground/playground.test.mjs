// The physics of every world, without a screen: node --test playground/playground.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { wasm } from './test-paths.mjs';
const { load, V } = await import('/playground/phys.js'), { Stage, TOYS } = await import('/playground/stage.js'), { WORLDS, ORDER, road } = await import('/playground/worlds.js');
await load(wasm);
const make = id => { const s = new Stage(() => {}), W = WORLDS[id]; W.build(s); for (const c of W.sliders) c.set(s, c.at); return s; };
const go = (s, secs) => { for (let i = 0; i < secs * 60; i++) { s.hero?.boat?.update(s.drive || { gas: 0, turn: 0 }); s.w.step(); } };
const sound = s => s.w.things.every(t => [t.p.x, t.p.y, t.p.z].every(Number.isFinite));

for (const id of ORDER) test(`${id}: settles, takes every toy and button, and nothing is won by waiting`, () => {
  const s = make(id), W = WORLDS[id], won = new Set(); go(s, 1);
  for (let i = 0; i < 240; i++) { go(s, 1 / 60); for (const d of W.dares) if (d[2](s)) won.add(d[0]); }
  assert.deepEqual([...won], []); assert.ok(sound(s)); assert.ok(s.dolls.filter(d => d.skin === 'cat').every(d => !(d.stun > 0)), 'the cat is awake');
  for (const [i, t] of W.toys.entries()) { assert.ok(TOYS[t], t); s.toy(t, V((i % 5) * 1.2 - 2.4, 7 + (i % 3), (i % 4) - 1.5)); }
  for (const b of W.buttons) b.act(s, true, null); go(s, 5); assert.ok(sound(s)); s.tidy(); go(s, .5); s.end();
});

test('the cat stands, walks, and gets up after a fall', () => {
  const s = make('ragdoll'), d = s.hero.doll; s.spinning = false; go(s, 1); assert.ok(d.p.y > .7); const from = d.p.clone(); d.go.set(-1, 0, 0); go(s, 1.2); d.go.set(0, 0, 0); assert.ok(d.p.distanceTo(from) > 2, 'walked');
  d.flop = true; go(s, 1.5); assert.ok(d.p.y < .5, 'fell'); d.flop = false; go(s, 4); assert.ok(d.p.y > .7, 'stands again'); s.end();
});

test('holding a second thing after letting go of the first', () => {
  const s = make('ragdoll'); for (let n = 0; n < 6; n++) { const t = n % 2 ? s.toy('beach', V(2, 1, 3)) : s.dolls[0].by.chest; assert.ok(s.w.hold(t, t.com.clone())); s.w.hand.to.y += 2; go(s, 1); assert.ok(t.com.y > 1.8); s.w.drop(); go(s, .2); } s.end();
});

for (const kind of ['truck', 'pickup']) test(`${kind}: a careful lap keeps every crate`, () => {
  const s = make('truck'); if (kind !== 'truck') WORLDS.truck.picks.set(s, kind); const P = road(), t = s.hero.truck, f = V(), up = V(); let i = 4, k = 0, low = 1;
  for (; k < 60 * 70 && !s.lapDone; k++) { const b = t.body.p; while (Math.hypot(P[i % P.length][0] - b.x, P[i % P.length][1] - b.z) < 7) i++; const q = P[i % P.length], to = V(q[0] - b.x, 0, q[1] - b.z).normalize(); f.set(0, 0, 1).applyQuaternion(t.body.q); s.drive = { gas: t.speed < 8 ? .8 : 0, turn: Math.max(-1, Math.min(1, (f.x * to.z - f.z * to.x) * 3)) }; s.w.step(); low = Math.min(low, up.set(0, 1, 0).applyQuaternion(t.body.q).y); }
  assert.ok(s.lapDone, 'the lap counts'); assert.ok(low > .6, 'never tips over: ' + low); s.end();
});

test('a duck floats, an anvil sinks, and an anvil rests on jelly', () => {
  const s = make('water'); go(s, 1); const duck = s.toy('duck', V(0, 5, 4)), anvil = s.toy('anvil', V(3, 5, 4)); go(s, 4); assert.ok(duck.p.y > 2.6); assert.ok(anvil.p.y < 1); s.end();
  const j = make('jelly'); go(j, 1); const a = j.toy('anvil', V(.2, 7, .1)); go(j, 4); assert.ok(a.p.y > 1.2, 'at ' + a.p.y); j.end();
});
