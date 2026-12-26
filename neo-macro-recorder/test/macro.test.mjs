// Checks ui/macro.js on its own:  node --test test/macro.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../ui/macro.js', import.meta.url), 'utf8');
const m = new Function(source + ';return { fromRecording, toProgram, duration, withoutMovement, cleanMacro, cleanName, freeName, describe }')();
const kinds = steps => steps.map(s => s.act ? `${s.k}-${s.act}` : s.k).join(' ');

test('a tap and a click become one step each, with their timing', () => {
  const s = m.fromRecording('K,100,65,30,0,1;K,180,65,30,0,0;B,500,0,1,10,20;M,510,11,21;B,560,0,0,11,21', 1000);
  assert.equal(kinds(s), 'key-tap click-tap wait');
  assert.deepEqual([s[0].wait, s[0].hold, s[1].wait, s[1].hold, s[1].x, s[2].wait], [100, 80, 320, 60, 10, 440]);
  assert.equal(m.duration(s), 1000);
});
test('drags and keys held during other things stay apart', () => {
  assert.equal(kinds(m.fromRecording('B,0,0,1,10,10;M,10,30,30;M,20,60,60;B,30,0,0,60,60', 30)), 'click-down path click-up');
  assert.equal(kinds(m.fromRecording('K,0,87,17,0,1;B,50,0,1,5,5;B,90,0,0,5,5;K,200,87,17,0,0', 200)), 'key-down click-tap key-up');
});
test('leftovers of the hotkey are dropped, other held keys are let go', () => {
  assert.equal(m.fromRecording('K,5,162,29,0,0;K,900,162,29,0,1', 950).filter(s => s.k === 'key').length, 0);
  assert.equal(kinds(m.fromRecording('K,0,87,17,0,1;K,400,87,17,0,1;K,430,87,17,0,1', 500)), 'key-tap');
  assert.equal(kinds(m.fromRecording('B,0,0,1,10,10;M,10,99,99', 500)), 'click-down move click-up');
});
test('scrolling folds into one step and plays back in full', () => {
  const s = m.fromRecording('W,0,-120,0,5,6;W,50,-120,0,5,6;W,100,-120,0,5,6', 100);
  assert.equal(s.length, 1); assert.equal(s[0].count, 3); assert.equal(m.describe(s[0]).title, 'Scroll down');
  assert.equal(m.toProgram(s), '0,W,-120,0,5,6;50,W,-120,0,5,6;50,W,-120,0,5,6;0,N');
});
test('what is played equals what was recorded', () => {
  const s = m.fromRecording('M,10,1,1;M,18,2,2;K,30,65,30,0,1;K,90,66,48,0,1;K,120,65,30,0,0;K,150,66,48,0,0', 200);
  assert.equal(m.toProgram(s), '10,M,1,1;8,M,2,2;12,K,65,30,0,1;60,K,66,48,0,1;30,K,65,30,0,0;30,K,66,48,0,0;50,N');
});
test('a held key repeats like on a real keyboard, Shift does not', () => {
  const held = vk => m.toProgram([{ k: 'key', wait: 0, vk, sc: 1, ext: 0, act: 'tap', hold: 600 }], { repeatDelay: 500, repeatEvery: 50 }).split(';').filter(l => l.endsWith(',1')).length;
  assert.equal(held(65), 3); assert.equal(held(160), 1);
});
test('the app\'s own hotkeys are never pressed', () => assert.equal(m.toProgram([{ k: 'key', wait: 5, vk: 120, sc: 1, ext: 0, act: 'tap', hold: 5 }], { skip: [120] }), '10,N'));
test('removing movement keeps the timing', () => {
  const s = m.fromRecording('M,10,1,1;M,18,2,2;B,60,0,1,2,2;B,90,0,0,2,2;M,200,9,9', 300), w = m.withoutMovement(s);
  assert.equal(kinds(w), 'click-tap wait'); assert.equal(m.duration(w), m.duration(s));
});
test('broken files do no harm', () => {
  assert.deepEqual(m.cleanMacro(null), { loops: 1, times: 1, speed: 1, gap: 0, steps: [] });
  const c = m.cleanMacro({ loops: -5, speed: 1e9, steps: [null, { k: 'x' }, { k: 'key' }, { k: 'path', pts: 'no' }, { k: 'click', button: 99, wait: 'x' }] });
  assert.equal(c.steps.length, 1); assert.equal(c.steps[0].button, 4); assert.equal(c.speed, 100); assert.equal(c.loops, 0);
  assert.equal(m.cleanName('..\\a/b|c. '), 'abc'); assert.equal(m.cleanName('CON'), 'CON_');
  assert.equal(m.freeName('', ['macro 1']), 'Macro 2'); assert.equal(m.freeName('Farm', ['farm']), 'Farm 2');
});
