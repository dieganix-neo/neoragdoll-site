// node --import ./marrow-lane/test-paths.mjs --test marrow-lane/marrow-lane.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '/marrow-lane/map.js';
import { Guard } from '/marrow-lane/guard.js';
const near = (far, x, z) => Math.min(...[-1, 0, 1].flatMap(a => [-1, 0, 1].map(b => far[M.cellOf(x + a, z + b)] ?? Infinity)));
const unlock = (...ids) => { M.resetDoors(); for (const o of M.doors) { if (ids.includes(o.id)) o.locked = false; o.open = o.want = o.locked ? 0 : 1; } };
const get = (far, id) => id === 'fuse2' ? far[M.cellOf(64.5, 25.5)] < Infinity : near(far, ...(({ x, z }) => [x, z])([...M.items, ...M.uses].find(i => i.id === id))) < Infinity;

test('nothing you need is behind the door it opens', () => {
  unlock(); let far = M.reach(M.START.x, M.START.z, 'you'); for (const id of ['torch', 'phone', 'staffKey', 'memo', 'shutter']) assert.ok(get(far, id), id); for (const id of ['cabKey', 'fuse1', 'fuse2', 'fuse3', 'fusebox']) assert.ok(!get(far, id), id + ' too early');
  unlock('staff'); far = M.reach(M.START.x, M.START.z, 'you'); for (const id of ['cabKey', 'fuse1', 'plaque', 'fusebox']) assert.ok(get(far, id), id); assert.ok(!get(far, 'fuse3')); assert.ok(!get(far, 'fuse2'));
  unlock('staff', 'cab', 'lost'); far = M.reach(M.START.x, M.START.z, 'you'); for (const i of [...M.items, ...M.uses]) assert.ok(get(far, i.id), i.id);
});
test('hiding places can be walked to, and his round has no dead ends', () => { unlock('staff', 'cab', 'lost'); const far = M.reach(M.START.x, M.START.z); for (const t of M.things.filter(t => t.hide)) { const d = (t.turn % 2 ? t.sx : t.sz) / 2 + .75, [a, b] = [[0, 1], [-1, 0], [0, -1], [1, 0]][t.turn]; assert.ok(far[M.cellOf(t.x + a * d, t.z + b * d)] < Infinity, `${t.kind} ${t.x},${t.z}`); } for (const p of M.beat) assert.ok(far[M.cellOf(...p)] < Infinity, String(p)); });
test('walls hold, whichever way you run at them', () => { unlock('staff', 'cab', 'lost'); let a = 1; const r = () => { a = a * 16807 % 2147483647; return a / 2147483647; }; for (let n = 0; n < 60; n++) { const p = { x: M.beat[n % M.beat.length][0], z: M.beat[n % M.beat.length][1] }; for (let i = 0; i < 400; i++) { const w = r() * 6.3; for (let k = 0; k < 6; k++) M.slide(p, Math.cos(w) * .15, Math.sin(w) * .15); assert.ok(M.zoneAt(p.x, p.z) && !M.zoneAt(p.x, p.z).wall, `out at ${p.x},${p.z}`); } } });
const watch = (g, you, secs) => { const all = []; for (let t = 0; t < secs; t += 1 / 30) { for (const o of M.doors) o.open = o.want; for (const n of g.update(1 / 30, you)) { all.push(n); if (n === 'caught' || n === 'dragged') return all; } } return all; };
const still = { light: 0, noise: 0, hidden: null, hiddenFor: 9 };
test('he sees a torch from far off, and not somebody still in the dark', () => { unlock(); const g = new Guard('normal'); g.begin(23, 4.5); g.yaw = -Math.PI / 2; g.aim(60, 4.5); g.wait = 0; assert.ok(watch(g, { ...still, x: 38, z: 4.5, light: .8 }, 12).includes('caught')); const h = new Guard('normal'); h.begin(23, 4.5); h.yaw = Math.PI / 2; h.aim(12.5, 4.5); assert.ok(!watch(h, { ...still, x: 38, z: 6.2 }, 5).length); });
test('running brings him, walking further off does not', () => { unlock(); const a = new Guard('normal'); a.begin(38, 13.5); a.wait = 99; assert.ok(watch(a, { ...still, x: 44, z: 4.5, noise: 20 }, .5).includes('heard')); const b = new Guard('normal'); b.begin(38, 13.5); b.wait = 99; assert.ok(!watch(b, { ...still, x: 47, z: 4.5, noise: 5 }, .5).length); });
test('a cupboard is safe unless he watched you climb in', () => { unlock(); const t = M.things.find(t => t.kind === 'cupboard' && t.z < 7), at = { x: t.x, z: t.z - .6 }; for (const seen of [true, false]) { const g = new Guard('normal'); g.begin(42, 4.6); const you = { ...still, ...at, light: .8 }; if (seen) { g.hunt(you); watch(g, you, 1.2); } const all = [], hid = { ...you, hidden: t, hiddenFor: 0, light: 0 }; for (let i = 0; i < (seen ? 80 : 200) && !all.includes('dragged'); i++) { hid.hiddenFor += .1; all.push(...watch(g, hid, .09)); } assert.equal(all.includes('dragged'), seen, `${seen} ${all} ${g.state} ${g.x},${g.z}`); } });
