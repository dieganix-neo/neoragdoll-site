import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Rooms, cleanName, MOST, KEEP } from './src/rooms.js';

function world() {
  let now = 1e6; const R = new Rooms(() => now);
  const come = (name, key, ip = name) => { const got = [], l = R.connect({ send: s => got.push(JSON.parse(s)), close() { l.shut = true; } }, ip); const say = (t, m) => l.hear(JSON.stringify({ t, ...m })); say('hi', { game: 'racing', name, key }); return { got, say, l, last: t => got.filter(m => m.t === t).at(-1) }; };
  return { R, come, pass: ms => { now += ms; }, get now() { return now; } };
}
test('everyone sees open rooms, and invite only rooms need their code', () => {
  const { come } = world(), a = come('Ann'), b = come('Bob'), c = come('Cat'); c.say('watch', { on: true }); assert.deepEqual(c.last('rooms').rooms, []);
  a.say('make', { open: true, info: { track: 'pine' } }); b.say('make', { open: false, info: { track: 'pine' } });
  const rooms = c.last('rooms').rooms; assert.equal(rooms.length, 1); assert.equal(rooms[0].host, 'Ann');
  const code = b.last('room').room.code; assert.match(code, /^[A-Z]{5}$/); c.say('join', { code: code.toLowerCase() }); assert.equal(c.last('room').room.people.length, 2);
  a.say('join', { code: 'QQQQQ' }); assert.match(a.last('no').why, /No room/);
});
test('only the host starts, changes or kicks; the next player takes over when they leave', () => {
  const w = world(), a = w.come('Ann'), b = w.come('Bob'); a.say('make', { open: true, info: { laps: 3 } }); const { code } = a.last('room').room; b.say('join', { code });
  b.say('set', { info: { laps: 9 } }); b.say('go', {}); b.say('kick', { id: a.last('hi').id }); assert.equal(b.last('room').room.info.laps, 3); assert.equal(b.last('go'), undefined); assert.equal(b.last('room').room.people.length, 2);
  a.say('go', { wait: 5000 }); assert.equal(b.last('go').at, w.now + 5000); assert.equal(b.last('go').racers.length, 2); assert.equal(b.last('room').room.racing, true);
  a.say('x', { d: [1, 2] }); assert.deepEqual(b.last('x'), { t: 'x', f: a.last('hi').id, d: [1, 2] }); assert.equal(a.last('x'), undefined);
  a.say('leave'); assert.equal(b.last('room').room.host, b.last('hi').id); b.say('end'); assert.equal(b.last('room').room.racing, false);
  a.say('join', { code }); b.say('kick', { id: a.last('hi').id }); assert.ok(a.last('out')); b.say('leave'); a.say('join', { code }); assert.match(a.last('no').why, /No room/);
});
test('a dropped player keeps their seat for a while, and the room closes after that', () => {
  const { R, come, pass } = world(), a = come('Ann'); a.say('make', { open: false, info: {} }); const { code } = a.last('room').room, { key, id } = a.last('hi'); a.l.lost();
  pass(60e3); R.sweep(); const back = come('Ann', key); assert.equal(back.last('hi').id, id); assert.equal(back.last('room').room.code, code);
  back.l.lost(); pass(KEEP + 1); R.sweep(); assert.equal(R.rooms.size, 0); assert.equal(R.people.size, 0);
});
test('an absent host hands over, a silent line is dropped, a room fills up', () => {
  const { R, come, pass } = world(), a = come('Ann'); a.say('make', { open: true, info: {} }); const { code } = a.last('room').room, more = Array.from({ length: MOST }, (_, i) => come('P' + i)); more.forEach(p => p.say('join', { code })); assert.match(more.at(-1).last('no').why, /full/);
  pass(15e3); for (const p of more) p.say('ping', { c: 1 }); pass(10e3); R.sweep(); assert.ok(a.l.shut); assert.ok(more[0].last('room').room.people[0].away);
  for (let i = 0; i < 3; i++) { for (const p of more) p.say('ping', { c: 1 }); pass(11e3); } for (const p of more) p.say('ping', { c: 1 }); R.sweep(); assert.equal(more[0].last('room').room.host, more[0].last('hi').id);
});
test('floods, big messages, guessing codes and bad names are stopped', () => {
  const { come } = world(), a = come('Ann'); for (let i = 0; i < 12; i++) a.say('join', { code: 'ZZZZZ' }); assert.match(a.last('no').why, /Too many/); for (let i = 0; i < 100; i++) a.say('ping', {}); assert.ok(a.l.shut);
  const b = come('Bob'); b.say('x', { d: 'y'.repeat(2000) }); assert.ok(b.l.shut); const c = come('sh1t'); c.say('make', { open: true, info: {} }); assert.match(c.last('room').room.people[0].name, /^Guest/); assert.equal(cleanName('<b>'), null);
  const d = come('Dan'); for (const t of ['constructor', '__proto__', 'make', 'set', 'kick', 'go']) d.say(t, {}); d.l.hear('null'); d.l.hear('{'); assert.ok(!d.l.shut);
});
