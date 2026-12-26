// The rules of Kriilion: picks prompts, recognises answers however they are spelt, and says how rare they are.
// Runs on the server, so the answers never reach the browser before they are given.
import { LISTS, RULES, WORDS } from './kriilion-bank.js';

export const PROMPTS = 7;
export const POINTS = [10, 30, 60, 85, 100];   // one point is ten metres
const PLACES = [.4, .6, .8, .97];              // as in kriilion-src/build.py

export const key = s => String(s).normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/&/g, ' and ').replace(/['’‘.]/g, '')
  .replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(?:(?:its|it is) )?(?:the|a|an) (?=.)/, '');
const tight = s => s.replace(/ /g, '');
const single = s => s.replace(/(.)\1+/g, '$1');                       // tomorow, tommorrow and tomorrow are all "tomorow"
const singular = s => s.length > 3 ? s.replace(/ies$/, 'y').replace(/(s|x|z|ch|sh)es$/, '$1').replace(/([^s])s$/, '$1') : s;
const back = w => [...w].reverse().join('');

// Only the everyday words, which is quick to read: the whole list is needed only for questions about words
let everydayWords;
const everyday = w => (everydayWords ||= (() => {
  const some = new Set();
  for (const group of WORDS.split(',', 400)) { const [z, ...list] = group.split(' '); if (z < 250) break; list.forEach(w => some.add(w)); }
  return some;
})()).has(w);
let dictionary;
const words = () => dictionary ||= (() => {
  const all = new Map();
  for (const group of WORDS.split(',')) { const [z, ...list] = group.split(' '); for (const w of list) all.set(w, +z); }
  return all;
})();
// The same rules, by the same names, are in kriilion-src/build.py
const NAMED = {
  palindrome: w => w === back(w),
  sorted: w => w.length > 3 && w === [...w].sort().join(''),
  unique: w => w.length > 7 && new Set(w).size === w.length,
  reversed: w => w !== back(w) && words().has(back(w)),
  beheaded: w => w.length > 4 && words().has(w.slice(1)),
};

const rows = new Map([...LISTS.map(r => [r[0], { list: true, r }]), ...RULES.map(r => [r[0], { list: false, r }])]);
export const LIST_IDS = LISTS.map(r => r[0]), RULE_IDS = RULES.map(r => r[0]);
export const has = id => rows.has(id);
export const text = id => rows.get(id).r[1];

const ready = new Map();
function prompt(id) {
  if (ready.has(id)) return ready.get(id);
  const { list, r } = rows.get(id);
  let p;
  if (list) {
    const answers = r[2].split('|').map(row => {
      const at = row.lastIndexOf(':'), [name, ...also] = row.slice(0, at).split('~');
      return { name, keys: [key(name), ...also] };
    });
    const exact = new Map(), loose = new Map();
    answers.forEach((a, i) => a.keys.forEach(k => { if (!exact.has(k)) exact.set(k, i); }));
    answers.forEach((a, i) => a.keys.forEach(k => { for (const f of [tight(k), singular(tight(k)), single(singular(tight(k)))]) if (!loose.has(f)) loose.set(f, i); }));
    const cuts = PLACES.map((p, t) => Math.max(t + 1, Math.round(answers.length ** p)));
    p = { answers, exact, loose, cuts };
  } else p = { test: NAMED[r[2]] || (rule => w => rule.test(w))(new RegExp(r[2])), size: r[3], cuts: r[4], shown: r.slice(5).map(s => s.split(' ')) };
  ready.set(id, p);
  return p;
}

// How many typing mistakes apart two words are (a swap of two neighbours is one), or more than `most`.
export function apart(a, b, most) {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let before, last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const now = [i]; let best = i;
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(last[j] + 1, now[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, before[j - 2] + 1);
      now[j] = d; if (d < best) best = d;
    }
    if (best > most) return most + 1;
    before = last; last = now;
  }
  return last[b.length];
}
const allowed = n => n < 5 ? 0 : n < 8 ? 1 : n < 13 ? 2 : 3;

function findInList(p, typed) {
  const forms = [typed, typed.replace(/^(river|lake|mount|mt|saint|st|city of) /, ''), typed.replace(/ (river|fc|cat|dog|tree|game)$/, '')];
  for (const f of forms) if (p.exact.has(f)) return p.exact.get(f);
  for (const f of forms) for (const k of [tight(f), singular(tight(f)), single(singular(tight(f)))]) if (p.loose.has(k)) return p.loose.get(k);
  // "house" is not a misspelt "horse": a common word that isn't an answer is just wrong
  if (everyday(typed)) return;
  const t = tight(typed), most = allowed(t.length);
  if (!most) return;
  let found, best = most + 1;
  for (const [k, i] of p.loose) {
    if (allowed(k.length) < 1) continue;
    const d = apart(t, k, Math.min(best - 1, allowed(k.length)));
    if (d < best) { best = d; found = i; if (d === 1) break; }   // the map runs from the most common answer down
  }
  return found;
}
function findWord(p, typed) {
  const known = words();
  if (/ /.test(typed) || !/^[a-z]+$/.test(typed)) typed = typed.replace(/[^a-z]/g, '');
  if (known.has(typed)) return p.test(typed) ? { word: typed } : { why: 'fit' };
  if (typed.length < 5) return {};
  let best, most = 0;
  const look = w => { const z = known.get(w); if (z > most && p.test(w)) { most = z; best = w; } };
  for (let i = 0; i <= typed.length; i++) {
    const a = typed.slice(0, i), b = typed.slice(i);
    if (b) look(a + b.slice(1));
    if (b.length > 1) look(a + b[1] + b[0] + b.slice(2));
    for (const c of 'abcdefghijklmnopqrstuvwxyz') { look(a + c + b); if (b) look(a + c + b.slice(1)); }
  }
  return { word: best };
}

// What players really answered moves an answer up or down once a prompt has been played enough:
//   given by 15% of players it is as common as can be, by 7% at most the second tier, by 3% at most the third;
//   and after 100 plays, one that fewer than 1 in 100 give is at least the third.
export function adjust(tier, share, plays) {
  if (plays >= 30) { if (share >= .15) tier = 0; else if (share >= .07) tier = Math.min(tier, 1); else if (share >= .03) tier = Math.min(tier, 2); }
  if (plays >= 100 && share < .01) tier = Math.max(tier, 2);
  return tier;
}

// counts: { n: how often this prompt was played, a: { answer: how often } }
export function check(id, answer, counts) {
  const typed = key(answer);
  if (!typed || typed.length > 60) return { ok: false };
  const p = prompt(id);
  let name, tier, same;
  if (p.answers) {
    const at = findInList(p, typed);
    if (at === undefined) return { ok: false };
    name = p.answers[at].name;
    tier = p.cuts.filter(c => at >= c).length;
    same = p.answers[at].keys.includes(typed);
  } else {
    const { word, why } = findWord(p, typed);
    if (!word) return { ok: false, why };
    name = word;
    const z = words().get(word);
    tier = p.cuts.filter(c => z < c).length;
    same = word === typed;
  }
  const mine = counts?.a[key(name)] || 0;
  if (counts?.n) tier = adjust(tier, mine / counts.n, counts.n);
  return { ok: true, name, tier, points: POINTS[tier], fixed: !same };
}

// Shown once a prompt is over: what most would say, and what almost nobody would
export function reveal(id) {
  const p = prompt(id);
  if (!p.answers) return { common: p.shown[0], rare: p.shown[1], rarest: p.shown[2], size: p.size };
  const names = p.answers.map(a => a.name), c = p.cuts;
  const spread = (from, to) => { const n = to - from; return n <= 3 ? names.slice(from, to) : [0, Math.floor(n / 3), Math.floor(2 * n / 3)].map(i => names[from + i]); };
  return { common: names.slice(0, 3), rare: spread(c[2], c[3]), rarest: spread(c[3], names.length), size: names.length };
}

// Five questions about things and two about words, none of them played lately
export function choose(seen, random = Math.random) {
  const old = new Map(seen.map((id, i) => [id, i]));   // seen runs from oldest to newest
  const some = (ids, n) => {
    const fresh = ids.filter(id => !old.has(id));
    for (let i = fresh.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [fresh[i], fresh[j]] = [fresh[j], fresh[i]]; }
    return [...fresh, ...ids.filter(id => old.has(id)).sort((a, b) => old.get(a) - old.get(b))].slice(0, n);
  };
  const things = some(LIST_IDS, PROMPTS - 2), about = some(RULE_IDS, 2);
  const at = 1 + Math.floor(random() * 2), then = 4 + Math.floor(random() * 2);
  const out = [...things];
  out.splice(at, 0, about[0]); out.splice(then, 0, about[1]);
  return out;
}
