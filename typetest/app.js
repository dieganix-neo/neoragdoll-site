import { wordMaker } from "/typetest/words.js?v=20261226031949";
import { Typing, TIMES, wpm, accuracy, consistency } from "/typetest/engine.js?v=20261226031949";
import { drawChart } from "/typetest/chart.js?v=20261226031949";

const $ = id => document.getElementById(id);
const body = document.body;
const COUNTS = [10, 25, 50, 100];
const THEMES = ['classic', 'neo', 'night', 'matrix', 'paper'];
const touch = matchMedia('(pointer: coarse)').matches;
const icon = path => `<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><path d="${path}"/></svg>`;
const RESTART = 'M4 2h6v2H4zM2 4h2v8H2zM4 12h8v2H4zM12 9h2v3h-2zM10 0h2v2h2v2h-2v2h-2z';
$('restart').innerHTML = icon(RESTART).replaceAll('"16"', '"24"');
$('next').innerHTML = icon('M4 1h2v2h2v2h2v2h2v2h-2v2H8v2H6v2H4z') + 'next test';
$('again').innerHTML = icon(RESTART) + 'same words again';

/* ---------- what this browser remembers ---------- */
const saved = { theme: 'classic', mode: 'time', time: 30, words: 25, punctuation: false, numbers: false, name: '', best: {} };
try { Object.assign(saved, JSON.parse(localStorage.getItem('neo-typetest'))); } catch {}
const remember = () => { try { localStorage.setItem('neo-typetest', JSON.stringify(saved)); } catch {} };

function setTheme(name) {
  saved.theme = THEMES.includes(name) ? name : THEMES[0];
  document.documentElement.dataset.theme = saved.theme;
  $('theme').textContent = `theme: ${saved.theme}`;
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
}
setTheme(saved.theme);
$('theme').onclick = () => { setTheme(THEMES[(THEMES.indexOf(saved.theme) + 1) % THEMES.length]); remember(); wake(); };

/* ---------- a test ---------- */
const input = $('typing'), wordsEl = $('words'), caret = $('caret');
// The field always starts with this space, so a Backspace at the start of a word can be noticed.
const PAD = ' ';
let test, els, maker, started, samples, strokes, clock, token, endTimer, finished;

const limit = () => saved.mode === 'time' ? saved.time : 0;
const setup = () => ({ mode: saved.mode, size: saved[saved.mode], punctuation: saved.punctuation, numbers: saved.numbers });

function newTest(words) {
  clearInterval(clock); clearTimeout(endTimer);
  started = 0; samples = []; strokes = 0; token = null; finished = false;
  maker = wordMaker(saved);
  test = new Typing(words || Array.from({ length: saved.mode === 'words' ? saved.words : 80 }, maker), saved.mode === 'time');
  wordsEl.replaceChildren(caret);
  els = [];
  addWordEls();
  body.classList.remove('typing', 'scrolls');
  $('result').hidden = true;
  $('test').hidden = false;
  $('live-wpm').textContent = '';
  input.value = PAD;
  showClock();
  place();
}
function addWordEls() {
  for (const w of test.words.slice(els.length)) {
    const el = document.createElement('div');
    el.className = 'word';
    for (const ch of w) el.append(letter(ch, ''));
    els.push(el);
    wordsEl.append(el);
  }
}
function letter(ch, cls) {
  const s = document.createElement('span');
  s.textContent = ch; s.className = cls;
  return s;
}
function paint(i) {
  const word = test.words[i], typed = test.typed[i] ?? '', el = els[i];
  while (el.children.length > Math.max(word.length, typed.length)) el.lastChild.remove();
  for (let k = 0; k < Math.max(word.length, typed.length); k++) {
    const s = el.children[k] || el.appendChild(letter('', ''));
    s.textContent = word[k] ?? typed[k];
    s.className = k >= typed.length ? '' : k >= word.length ? 'extra' : typed[k] === word[k] ? 'ok' : 'bad';
  }
  el.classList.toggle('wrong', i < test.index && typed !== word);
}
// Moves the caret, and keeps the line being typed second of the three.
function place() {
  if ($('test').hidden) return;
  const el = els[test.index], n = test.current.length;
  const at = el.children[Math.min(n, el.children.length - 1)];
  const x = at.offsetLeft + (n >= el.children.length ? at.offsetWidth : 0);
  caret.style.transform = `translate(${x}px,${el.offsetTop}px)`;
  wordsEl.style.transform = `translateY(${-Math.max(0, el.offsetTop - parseFloat(getComputedStyle(wordsEl).lineHeight))}px)`;
}
function showClock() {
  $('clock').textContent = saved.mode === 'time'
    ? Math.max(0, Math.ceil(limit() - (started ? seconds() : 0)))
    : `${test.index}/${test.words.length}`;
}
const seconds = () => (performance.now() - started) / 1000;

function begin() {
  started = performance.now();
  body.classList.add('typing', 'scrolls');
  clock = setInterval(tick, 100);
  if (limit()) {
    endTimer = setTimeout(tick, limit() * 1000);
    const mine = test;
    api({ action: 'start', time: limit() }).then(r => { if (mine === test) token = r.token; }, () => {});
  }
}
function sample(at, span = 1) {
  const c = test.counts(), missed = samples.reduce((a, s) => a + s.errors, 0);
  samples.push({ at, wpm: wpm(c.counted, at), raw: wpm(strokes, span), errors: test.misses - missed });
  strokes = 0;
}
function tick() {
  if (!started || finished) return;
  const now = seconds();
  while (samples.length + 1 <= Math.min(now, limit() || Infinity)) sample(samples.length + 1);
  if (limit() && now >= limit()) return finish(limit());
  showClock();
  if (samples.length) $('live-wpm').textContent = Math.round(samples.at(-1).wpm);
}

function type(ch) {
  if (finished) return;
  if (started && limit() && seconds() >= limit()) return tick();
  const i = test.index;
  if (!started) { if (ch === ' ') return; begin(); }
  const before = test.hits + test.misses;
  test.type(ch);
  strokes += test.hits + test.misses - before;
  paint(i);
  if (test.index !== i && test.endless && test.words.length - test.index < 50) {
    for (let k = 0; k < 40; k++) test.words.push(maker());
    addWordEls();
  }
  if (test.done) finish(seconds());
}
function afterTyping() {
  if (finished) return;
  const want = PAD + test.current;
  if (input.value !== want) input.value = want;
  if (input.selectionStart !== want.length) input.setSelectionRange(want.length, want.length);
  place();
  if (!limit()) showClock();
}
function goBack(wholeWord) {
  if (!test.back()) return;
  if (wholeWord) while (test.current) test.backspace();
  paint(test.index);
}

/* ---------- keyboard, on-screen or real ---------- */
// Reading the field instead of single keys is what makes on-screen keyboards work.
let wholeWord = false;
input.addEventListener('beforeinput', e => { wholeWord = /^delete(Word|SoftLine|HardLine)/.test(e.inputType); });
input.addEventListener('input', () => {
  if (finished) return;
  const value = input.value.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\u00a0/g, ' ');
  if (!value.startsWith(PAD)) {
    if (test.current) while (test.current) test.backspace();
    else goBack(wholeWord);
    paint(test.index);
    return afterTyping();
  }
  const next = value.slice(PAD.length), now = test.current;
  let same = 0;
  while (same < now.length && now[same] === next[same]) same++;
  for (let k = same; k < now.length; k++) test.backspace();
  paint(test.index);
  for (const ch of next.slice(same)) type(ch);
  afterTyping();
});
for (const name of ['paste', 'drop']) input.addEventListener(name, e => e.preventDefault());
input.addEventListener('keydown', e => {
  if (/^(Arrow|Home|End|Page)/.test(e.key) || e.key === 'Enter') e.preventDefault();
});

let nap;
input.addEventListener('focus', () => { clearTimeout(nap); body.classList.remove('asleep'); afterTyping(); });
input.addEventListener('blur', () => { clearTimeout(nap); nap = setTimeout(() => body.classList.add('asleep'), 600); });
const wake = () => { if (!$('test').hidden) input.focus({ preventScroll: true }); };

document.addEventListener('keydown', e => {
  if (e.getModifierState) $('caps').hidden = !e.getModifierState('CapsLock');
  if ($('board').open || e.isComposing) return;
  if (e.key === 'Escape') { e.preventDefault(); newTest(); return wake(); }
  const onControl = e.target.closest?.('button,a,input');
  if (e.key === 'Tab' && !e.shiftKey && !onControl && finished) { e.preventDefault(); return $('next').focus(); }
  // Still typing when the clock ran out: don't let Space scroll the results away.
  if (finished) { if (e.key === ' ' && !onControl) e.preventDefault(); return; }
  if (e.target === input || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
  if (e.key === ' ' && onControl) return;
  e.preventDefault();
  wake(); type(e.key); afterTyping();
});

/* ---------- choosing a test ---------- */
function showConfig() {
  for (const b of document.querySelectorAll('[data-toggle]')) b.setAttribute('aria-pressed', saved[b.dataset.toggle]);
  for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', saved.mode === b.dataset.mode);
  $('sizes').replaceChildren(...(saved.mode === 'time' ? TIMES : COUNTS).map(n => choice(n, saved[saved.mode] === n, () => change({ [saved.mode]: n }))));
}
function choice(label, on, click) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = label; b.onclick = click;
  b.setAttribute('aria-pressed', on);
  return b;
}
function change(what) { Object.assign(saved, what); remember(); showConfig(); newTest(); wake(); }
for (const b of document.querySelectorAll('[data-toggle]')) b.onclick = () => change({ [b.dataset.toggle]: !saved[b.dataset.toggle] });
for (const b of document.querySelectorAll('[data-mode]')) b.onclick = () => change({ mode: b.dataset.mode });
$('restart').onclick = $('next').onclick = () => { newTest(); wake(); };
$('again').onclick = () => { newTest(test.words.slice()); wake(); };

/* ---------- the result ---------- */
let result;
function finish(time) {
  finished = true;
  clearInterval(clock); clearTimeout(endTimer);
  const rest = time - samples.length;
  if (rest >= 0.5 || !samples.length) sample(time, rest);
  else if (strokes) samples.at(-1).errors += test.misses - samples.reduce((a, s) => a + s.errors, 0);
  const c = test.counts(), was = setup();
  result = { ...was, time, wpm: wpm(c.counted, time), raw: wpm(c.typed, time), acc: accuracy(test.hits, test.misses), con: consistency(samples.map(s => s.raw)), counted: c.counted, typed: c.typed, hits: test.hits, misses: test.misses };
  body.classList.remove('typing', 'asleep');
  input.blur(); clearTimeout(nap);
  $('test').hidden = true;
  $('result').hidden = false;
  $('r-wpm').textContent = Math.round(result.wpm);
  $('r-acc').textContent = `${Math.floor(result.acc)}%`;
  $('r-raw').textContent = Math.round(result.raw);
  $('r-con').textContent = `${Math.round(result.con)}%`;
  $('r-chars').textContent = [c.correct, c.incorrect, c.extra, c.missed].join('/');
  $('r-time').textContent = `${Math.round(time * 10) / 10}s`;
  $('r-test').textContent = [`${was.mode} ${was.size}`, was.punctuation && 'punctuation', was.numbers && 'numbers'].filter(Boolean).join(', ');
  const key = Object.values(was).join(' '), old = saved.best[key] || 0;
  const real = result.acc >= 75 && result.wpm >= 1;
  $('r-best').hidden = !(real && result.wpm > old);
  if (real && result.wpm > old) { saved.best[key] = saved.bestWpm = result.wpm; saved.bestAt = Date.now(); remember(); }   // the Tools page card shows these
  $('save').hidden = was.mode !== 'time' || !real;
  $('save-btn').disabled = false;
  $('name').value = saved.name;
  note(!real ? 'Scores under 75% accuracy don’t count.' : was.mode !== 'time' ? 'Timed tests can go on the leaderboard.' : '');
  drawChart($('chart'), samples);
  scrollTo(0, 0);
  $('result').focus({ preventScroll: true });
}
function note(text, bad) {
  $('save-note').textContent = text;
  $('save-note').classList.toggle('bad', !!bad);
}

/* ---------- leaderboard ---------- */
async function api(data, query = '') {
  let r;
  try { r = await fetch('/api/typetest' + query, data && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }); }
  catch { throw Error('Can’t reach the leaderboard. Check your internet.'); }
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(out.error || 'The leaderboard isn’t working right now.');
  return out;
}
$('save').addEventListener('submit', async e => {
  e.preventDefault();
  const name = $('name').value.trim(), mine = result;
  if (!token) return note('The leaderboard couldn’t be reached when this test started, so it can’t be saved.', true);
  saved.name = name; remember();
  $('save-btn').disabled = true;
  note('Saving...');
  try {
    const { counted, typed, hits, misses, con } = result;
    const r = await api({ action: 'save', token, name, counted, typed, hits, misses, consistency: con });
    if (mine !== result || !finished) return;
    $('save').hidden = true;
    note(r.better ? `You’re #${r.rank} for ${result.size} seconds. ` : `Your best, ${Math.round(r.best)} wpm, still stands at #${r.rank}. `);
    const see = document.createElement('button');
    see.type = 'button'; see.textContent = 'See the leaderboard';
    see.onclick = () => openBoard(result.size, r.scores);
    $('save-note').append(see);
  } catch (err) {
    if (mine !== result || !finished) return;
    $('save-btn').disabled = false;
    note(err.message, true);
  }
});

let boardTime;
function openBoard(time, scores) {
  boardTime = time;
  $('board-times').replaceChildren(...TIMES.map(n => choice(`${n}s`, n === time, () => openBoard(n))));
  if (!$('board').open) $('board').showModal();
  if (scores) return showScores(scores);
  $('board-list').innerHTML = '<p class="empty">Loading...</p>';
  api(null, `?time=${time}`).then(r => { if (boardTime === time) showScores(r.scores); }, err => {
    if (boardTime !== time) return;
    $('board-list').innerHTML = '<p class="empty"></p>';
    $('board-list').firstChild.textContent = err.message;
  });
}
function showScores(scores) {
  if (!scores.length) { $('board-list').innerHTML = '<p class="empty">No scores yet. Be the first!</p>'; return; }
  $('board-list').innerHTML = '<table><thead><tr><th>#</th><th>name</th><th>wpm</th><th>acc</th><th class="wide">raw</th><th class="wide">date</th></tr></thead><tbody></tbody></table>';
  const me = saved.name.toLowerCase();
  $('board-list').querySelector('tbody').append(...scores.map((s, i) => {
    const tr = document.createElement('tr');
    if (me && s.name.toLowerCase() === me) tr.className = 'me';
    const date = new Date(s.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    [i + 1, s.name, s.wpm.toFixed(1), `${Math.floor(s.acc)}%`, Math.round(s.raw), date].forEach((v, k) => {
      const td = document.createElement('td');
      td.textContent = v;
      if (k > 3) td.className = 'wide';
      tr.append(td);
    });
    return tr;
  }));
}
$('open-board').onclick = () => openBoard(saved.time);
$('close-board').onclick = () => $('board').close();
$('board').addEventListener('click', e => { if (e.target === $('board')) $('board').close(); });
$('board').addEventListener('close', () => { if (!touch) wake(); });

/* ---------- screen ---------- */
// iPads and phones don't shrink the page for the keyboard, so measure what is left above it.
const view = window.visualViewport;
function fit() {
  if (view && view.scale > 1.01) return;   // zoomed in by hand
  const height = view ? view.height : innerHeight;
  document.documentElement.style.setProperty('--screen', `${Math.floor(height)}px`);
  body.classList.toggle('keyboard', touch && height < 560);
  if (document.activeElement === input) scrollTo(0, 0);
}
view?.addEventListener('resize', fit);
let width = innerWidth;
addEventListener('resize', () => {
  fit(); place();
  if (finished && innerWidth !== width) drawChart($('chart'), samples);
  width = innerWidth;
});
fit();
showConfig();
newTest();
document.fonts?.ready.then(place);
// Touch screens only open their keyboard after a tap, so there the page waits for one.
if (touch) body.classList.add('asleep'); else wake();
