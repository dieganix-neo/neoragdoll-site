// node --test flight/flight.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANES, plane, fly, angles, judge, turned, rotate } from './physics.js';
const flat = { height: () => 0 }, run = (a, secs, set = () => {}, easy = true, world = flat) => { for (let t = 0; t < secs && !a.crashed; t += 1 / 60) { set(a, t); fly(a, 1 / 60, world, easy); } return a; };
const start = k => plane(k, [0, -PLANES[k].wheels[1][1] - .08, 0], 0);

test('turned and angles agree', () => { for (const [h, p, b] of [[1, .3, .4], [4, -.5, -1], [0, .1, 0]]) { const a = angles(turned(h, p, b)); assert.ok(Math.abs(a.heading - h) < 1e-9 && Math.abs(a.pitch - p) < 1e-9 && Math.abs(a.bank - b) < 1e-9); } assert.ok(rotate(turned(Math.PI / 2), [0, 0, -1])[0] > .999); });
for (const kind in PLANES) for (const easy of [true, false]) {
  test(`${kind} sits still, ${easy ? 'easy' : 'real'}`, () => { const a = run(start(kind), 4, a => { a.brake = 1; }, easy); assert.equal(a.crashed, null); assert.ok(Math.hypot(...a.v) < .3, 'speed ' + Math.hypot(...a.v)); assert.equal(a.wheels, 3); });
  test(`${kind} takes off and climbs, ${easy ? 'easy' : 'real'}`, () => {
    let off = 0; const a = run(start(kind), 40, a => { a.throttle = 1; const pitch = angles(a.q).pitch; a.stick[1] = a.speed < a.spec.vref * .62 ? 0 : easy ? .45 : Math.max(-1, Math.min(1, (.16 - pitch) * 4 - a.w[0] * 1.2 + .2)); if (!easy) a.stick[0] = -angles(a.q).bank * 2; if (!a.wheels && !off) off = -a.p[2]; }, easy);
    assert.equal(a.crashed, null); assert.ok(a.p[1] > 60, 'height ' + a.p[1]); assert.ok(off > 60 && off < 800, 'run ' + off);
  });
}
for (const kind in PLANES) {
  const up = () => plane(kind, [0, 800, 0], 0, PLANES[kind].vref);
  test(`${kind}: let go and it flies level`, () => { const a = up(); a.throttle = .7; run(a, 8, a => { a.stick = [1, .5]; }); run(a, 14, a => { a.stick = [0, 0]; }); const n = angles(a.q); assert.ok(Math.abs(n.bank) < .04, 'bank ' + n.bank); assert.ok(Math.abs(a.v[1]) < 2, 'climb ' + a.v[1]); });
  test(`${kind}: right stick turns right`, () => { const a = up(); a.throttle = .8; run(a, 6, a => { a.stick = [1, 0]; }); const n = angles(a.q); assert.ok(n.heading > .3 && n.heading < 5, 'heading ' + n.heading); assert.ok(Math.abs(a.p[1] - 800) < 60, 'height ' + a.p[1]); });
  test(`${kind}: easy never stalls with no engine`, () => { const a = up(); let bad = 0; run(a, 40, a => { a.throttle = 0; a.stick = [0, 1]; bad += a.stalled; }); assert.equal(bad, 0); assert.ok(a.p[1] < 800); });
  test(`${kind}: stalls in real mode when pulled hard`, () => { const a = up(); let hit = false; run(a, 25, a => { a.throttle = 0; a.stick = [0, .9]; hit ||= a.stalled; }, false); assert.ok(hit); });
  test(`${kind}: top speed is sane`, () => { const a = up(); run(a, 90, a => { a.throttle = 1; }); const v = a.speed * 1.9438; assert.ok({ sparrow: v > 110 && v < 160, swift: v > 160 && v < 230, kestrel: v > 330 && v < 480 }[kind], 'knots ' + v); });
}
test('swift rolls all the way round in real mode', () => { const a = plane('swift', [0, 900, 0], 0, 75); a.throttle = 1; let seen = false; run(a, 5, a => { a.stick = [1, 0]; seen ||= Math.abs(angles(a.q).bank) > 3; }, false); assert.ok(seen); });
test('swift loops in real mode', () => { const a = plane('swift', [0, 900, 0], 0, 85); a.throttle = 1; let upside = false, back = false; run(a, 14, a => { a.stick = [0, .8]; const u = rotate(a.q, [0, 1, 0])[1]; upside ||= u < -.8; back ||= upside && u > .8; }, false); assert.ok(back); });
export function land(kind, world = flat, from = 1500) {
  const s = PLANES[kind], a = plane(kind, [0, 90, from], 0, s.vref * .8); a.flaps = a.flap = 1; let touch = null;
  run(a, 120, a => {
    const h = a.p[1] + s.wheels[1][1], aim = Math.max(0, (a.p[2] + (kind === 'kestrel' ? 70 : 0)) * Math.tan(.055)); a.throttle = Math.max(0, Math.min(1, .45 + (s.vref * .72 - a.speed) * .12)); 
    const path = a.v[1] / Math.max(a.speed, 1), flare = kind === 'kestrel' ? 13 : 7, want = h > flare ? -.055 + (aim - h) * .003 : -.012 - h * .004; a.stick[1] = Math.max(-1, Math.min(1, Math.max(-.14, want) / .42)); if (h < flare) a.throttle = kind === 'kestrel' ? .3 : .1;
    if (a.touch) touch ||= a.touch; if (a.ground) { a.brake = 1; a.throttle = 0; a.stick[1] = 0; }
  });
  return { a, touch };
}
for (const kind in PLANES) test(`${kind} can land softly and stop`, () => { const { a, touch } = land(kind); assert.equal(a.crashed, null); assert.ok(touch, 'never touched'); assert.ok(touch.sink < (kind === 'kestrel' ? 3 : 2.2), 'sink ' + touch.sink); assert.ok(Math.hypot(...a.v) < 1); const j = judge(touch, { x: 0, z: -500, heading: 0, length: 1000, width: 30 }, a.p); assert.ok(j.on, 'on ' + j.along); assert.ok(j.stayed && touch.p[2] - a.p[2] < 700, 'stops in ' + (touch.p[2] - a.p[2])); assert.ok(j.points > 500, 'points ' + j.points); });
test('falling hard on the wheels is a crash, and so is water', () => { const a = plane('sparrow', [0, 30, 0], 0, 5); run(a, 10); assert.ok(a.crashed); const b = plane('sparrow', [0, 5, 0], 0, 40); run(b, 20, a => { a.throttle = 0; a.stick[1] = -.2; }, true, { height: () => 0, water: () => true }); assert.equal(b.crashed, 'water'); });
test('missions: every ring can be crossed, and only by going through it', async () => { const { COURSES, through, LANDINGS, approach } = await import('./missions.js'), { STRIPS } = await import('./land.js'); for (const c of Object.values(COURSES)) for (const g of c.gates) { const n = [Math.sin(g.turn) * 5, 0, Math.cos(g.turn) * 5], at = (k, up = 0) => g.p.map((v, i) => v + n[i] * k + (i === 1 ? up : 0)); assert.ok(through(g, at(-1), at(1))); assert.ok(!through(g, at(-1, g.r * 1.2), at(1, g.r * 1.2))); assert.ok(!through(g, at(1), at(2))); } for (const l of LANDINGS) { const s = STRIPS.find(q => q.id === l.strip); assert.ok(approach(s, l.from).p[1] > s.y + 100); } });
test('leaderboards refuse flights nobody could make', async () => { const { refuse } = await import('../games/rules.js'); assert.equal(refuse('flight-landing', 2600, 270e3), undefined); assert.ok(refuse('flight-landing', 3001, 900e3)); assert.equal(refuse('flight-islands', 1900, 192e3), undefined); assert.ok(refuse('flight-islands', 1900, 60e3)); });
