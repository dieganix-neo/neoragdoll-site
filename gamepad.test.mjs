// node --test gamepad.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { identify, layout, still, nearest, NAMES } from './gamepad.js';

test('tells PS5, PS4 and Xbox apart, however the browser writes it', () => {
  for (const [id, kind, name] of [
    ['DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'ps', 'PS5 controller'],
    ['Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'ps', 'PS5 controller'],
    ['DualSense Edge Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0df2)', 'ps', 'PS5 controller'],
    ['054c-0ce6-Wireless Controller', 'ps', 'PS5 controller'], ['DualSense Wireless Controller Extended Gamepad', 'ps', 'PS5 controller'],
    ['Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)', 'ps', 'PS4 controller'], ['DUALSHOCK 4 Wireless Controller Extended Gamepad', 'ps', 'PS4 controller'],
    ['Xbox 360 Controller (XInput STANDARD GAMEPAD)', 'xbox', 'Xbox controller'], ['Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', 'xbox', 'Xbox controller'],
    ['xinput', 'xbox', 'Xbox controller'], ['045e-02ea-Microsoft X-Box One S pad', 'xbox', 'Xbox controller'], ['Xbox Wireless Controller Extended Gamepad', 'xbox', 'Xbox controller'],
    ['8BitDo Pro 2', 'xbox', 'Controller'], ['', 'xbox', 'Controller'],
  ]) assert.deepEqual(identify(id), { kind, name }, id);
});

const b = (n, on = [], value = 1) => Array.from({ length: n }, (_, i) => ({ pressed: on.includes(i), value: on.includes(i) ? value : 0 }));
test('reads the standard layout', () => {
  const { v, sticks } = layout({ id: 'xinput', mapping: 'standard', buttons: b(17, [0, 7], .6), axes: [.1, .2, .3, .4] });
  assert.equal(v.a, .6); assert.equal(v.rt, .6); assert.equal(v.b, 0); assert.deepEqual(sticks, [.1, .2, .3, .4]); assert.equal(Object.keys(v).length, NAMES.length);
});
test('sorts out a PlayStation controller the browser left unsorted', () => {
  const raw = (on, axes) => layout({ id: '054c-0ce6-Wireless Controller', mapping: '', buttons: b(14, on), axes });
  const idle = [0, 0, 0, -1, -1, 0, 0, 0, 0, 9 / 7];
  assert.equal(raw([1], idle).v.a, 1); assert.equal(raw([0], idle).v.x, 1); assert.equal(raw([9], idle).v.menu, 1);
  assert.equal(raw([7], Object.assign([...idle], { 4: 0 })).v.rt, .5);
  assert.equal(raw([], idle).v.rt, 0); assert.ok(['up', 'down', 'left', 'right'].every(n => !raw([], idle).v[n]));
  const hat = v => Object.entries(raw([], Object.assign([...idle], { 9: v })).v).filter(([, on]) => on).map(([n]) => n).sort().join();
  assert.equal(hat(-1), 'up'); assert.equal(hat(-5 / 7), 'right,up'); assert.equal(hat(-3 / 7), 'right'); assert.equal(hat(1 / 7), 'down'); assert.equal(hat(5 / 7), 'left');
  assert.deepEqual(raw([], [.5, 0, .2, -1, -1, .7, 0, 0, 0, 9 / 7]).sticks, [.5, 0, .2, .7]);
});
test('a resting stick is 0 and a full one is 1', () => {
  assert.deepEqual(still(.09, -.08), [0, 0]); assert.equal(still(1, 0)[0], 1); assert.equal(still(0, -.97)[1], -1);
  const [x] = still(.2, 0); assert.ok(x > 0 && x < .1);
});
test('menus: goes to the nearest button that way', () => {
  const box = (left, top, w = 100, h = 40) => ({ left, top, right: left + w, bottom: top + h });
  const all = [box(0, 0), box(110, 0), box(220, 0), box(0, 50, 320), box(0, 100, 320)], from = i => (way) => { const rest = all.filter((_, k) => k !== i), n = nearest(all[i], rest, way); return n < 0 ? -1 : all.indexOf(rest[n]); };
  assert.equal(from(0)('right'), 1); assert.equal(from(2)('left'), 1); assert.equal(from(1)('down'), 3); assert.equal(from(3)('down'), 4); assert.equal(from(4)('up'), 3); assert.equal(from(3)('left'), -1); assert.equal(from(4)('down'), -1);
});
