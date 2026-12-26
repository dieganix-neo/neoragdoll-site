import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIST_IDS, RULE_IDS, POINTS, adjust, apart, check, choose, key, reveal, text } from '../functions/_lib/krillion.js';

const named = t => [...LIST_IDS, ...RULE_IDS].find(id => text(id) === t);
const says = (t, answer) => { const r = check(named(t), answer); return r.ok ? r.name.toLowerCase() : null; };

test('every prompt deals, reveals and accepts its own examples', () => {
  assert.ok(LIST_IDS.length > 100 && RULE_IDS.length > 200);
  for (const id of [...LIST_IDS, ...RULE_IDS]) {
    const r = reveal(id);
    assert.ok(r.common.length && r.rarest.length, id);
    for (const [names, tier] of [[r.common, 0], [r.rare, 3], [r.rarest, 4]]) for (const n of names) {
      const got = check(id, n);
      assert.ok(got.ok, `${id}: ${n}`);
      assert.equal(key(got.name), key(n), id);
      if (tier && names === r.rarest || !tier && n === names[0]) assert.equal(got.tier, tier, `${id}: ${n}`);
      assert.equal(got.points, POINTS[got.tier]);
    }
  }
});
test('misspellings and other names count as the same answer', () => {
  for (const [t, typed, name] of [
    ['Name an animal', 'girafe', 'giraffe'], ['Name an animal', 'Elephants', 'elephant'], ['Name an animal', 'a hippopotamus', 'hippo'], ['Name an animal', 'rhinocerous', 'rhino'],
    ['Name an animal', 'chimpanze', 'chimpanzee'], ['Name an animal', 'octopuses', 'octopus'], ['Name a country', 'phillipines', 'philippines'], ['Name a country', 'UK', 'united kingdom'],
    ['Name a country', 'the usa', 'united states'], ['Name a country', 'Holland', 'netherlands'], ['Name a country', 'Kazakstan', 'kazakhstan'], ['Name a country', 'cote d’ivoire', 'ivory coast'],
    ['Name a fruit', 'brocoli', null], ['Name a vegetable', 'brocoli', 'broccoli'], ['Name a famous footballer', 'CR7', 'cristiano ronaldo'], ['Name a famous footballer', 'mbape', 'kylian mbappe'],
    ['Name a video game', 'minecarft', 'minecraft'], ['Name a video game', 'gta', 'grand theft auto'], ['Name a fast food or restaurant chain', "McDonald's", 'mcdonalds'], ['Name a fast food or restaurant chain', 'mcdonlads', 'mcdonalds'],
    ['Name a word that ends in -tion', 'definately', null], ['Name a word that ends in -tion', 'celebraton', 'celebration'],
  ]) assert.equal(says(t, typed), name, `${t}: ${typed}`);
});
test('wrong answers stay wrong', () => {
  for (const [t, typed] of [['Name an animal', 'house'], ['Name an animal', 'table'], ['Name a country', 'London'], ['Name a fruit', 'chair'], ['Name a word that ends in -tion', 'table'], ['Name a country', 'asdfgh'], ['Name an animal', ''], ['Name an animal', '!!!']]) assert.equal(says(t, typed), null, `${t}: ${typed}`);
  assert.equal(check(named('Name a word that ends in -tion'), 'table').why, 'fit');
});
test('counts typing mistakes', () => {
  assert.equal(apart('minecarft', 'minecraft', 2), 1);
  assert.equal(apart('kitten', 'sitting', 3), 3);
  assert.equal(apart('cat', 'elephant', 2), 3);
});
test('a dive has seven prompts and none come back until all were played', () => {
  let seen = [];
  for (let i = 0; i < 24; i++) {
    const dive = choose(seen);
    assert.equal(new Set(dive).size, 7);
    assert.equal(dive.filter(id => RULE_IDS.includes(id)).length, 2);
    assert.ok(!dive.some(id => seen.includes(id)));
    seen = [...seen, ...dive];
  }
});
test('what players say moves the tiers', () => {
  assert.equal(adjust(4, .5, 10), 4);     // too few plays to say anything
  assert.equal(adjust(4, .2, 50), 0);
  assert.equal(adjust(4, .08, 50), 1);
  assert.equal(adjust(4, .04, 50), 2);
  assert.equal(adjust(0, .001, 1000), 2);
  assert.equal(adjust(4, 0, 50), 4);
});
