import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Typing, wpm, accuracy, consistency } from './engine.js';
import { WORDS, wordMaker } from './words.js';

const run = (words, keys, endless = false) => {
  const t = new Typing(words, endless);
  for (const k of keys) k === '<' ? (t.current ? t.backspace() : t.back()) : t.type(k);
  return t;
};

test('a clean run ends on the last letter', () => {
  const t = run(['the', 'cat'], 'the cat');
  assert.ok(t.done);
  assert.deepEqual(t.counts(), { correct: 6, incorrect: 0, extra: 0, missed: 0, counted: 7, typed: 7 });
  assert.equal(accuracy(t.hits, t.misses), 100);
});
test('wrong words score nothing, and are counted as wrong, extra or missed', () => {
  const t = run(['the', 'cat', 'sat'], 'thx catty s ', false);
  assert.ok(t.done);
  assert.deepEqual(t.counts(), { correct: 6, incorrect: 1, extra: 2, missed: 2, counted: 0, typed: 11 });
});
test('fixing a mistake restores the word but not the accuracy', () => {
  const t = run(['the', 'cat'], 'thx<e cat');
  assert.equal(t.counts().counted, 7);
  assert.equal(t.misses, 1);
});
test('Backspace goes back only into a wrong word', () => {
  assert.equal(run(['the', 'cat'], 'the <').index, 1);
  assert.equal(run(['the', 'cat'], 'thx <').index, 0);
});
test('a half-typed word counts on the clock while it is right', () => {
  assert.equal(run(['the', 'cat'], 'the ca', true).counts().counted, 6);
  assert.equal(run(['the', 'cat'], 'the cx', true).counts().counted, 4);
});
test('Space before typing does nothing', () => assert.equal(run(['the'], '  ').hits, 0));
test('speeds', () => {
  assert.equal(wpm(300, 60), 60);
  assert.equal(consistency([80, 80, 80]), 100);
  assert.ok(consistency([20, 140, 60]) < 60);
});
test('words are plain and never repeat in a row', () => {
  assert.ok(WORDS.length > 400 && WORDS.every(w => /^[a-z]+$/.test(w)));
  const next = wordMaker();
  let last;
  for (let i = 0; i < 2000; i++) { const w = next(); assert.notEqual(w, last); last = w; }
  const fancy = wordMaker({ punctuation: true, numbers: true });
  for (let i = 0; i < 2000; i++) assert.match(fancy(), /^[\x21-\x7e]+$/);
});
