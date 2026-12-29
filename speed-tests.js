// What the reaction time test and the CPS test share: the frame around them (stage, results,
// leaderboard), taps that work with several fingers at once, the graph and the leaderboard form.
import { average } from '/speed-rules.js?v=20261229155505';
import { scene, hints } from '/gamepad.js?v=20261229155505';

export const read = (key, fallback) => { try { return { ...fallback, ...JSON.parse(localStorage.getItem(key)) }; } catch { return { ...fallback }; } };
export const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };

export function make(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  if (tag === 'button') e.type = 'button';
  return e;
}
export function button(text, cls, click) {
  const b = make('button', `sp-btn ${cls || ''}`, text);
  b.addEventListener('click', click);
  return b;
}

async function api(data, query = '') {
  let r;
  try { r = await fetch('/api/speed' + query, data && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }); }
  catch { throw Error('Can’t reach the leaderboard. Check your internet.'); }
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(out.error || 'The leaderboard isn’t working right now.');
  return out;
}

// boards: [{ id, label }]. unit: what a score is in. press(at, x, y): the stage was tapped.
// opened(), left(): the test is on screen, or no longer is (closed, or another part of the tool is showing).
export function speedTool({ dialog, opener, unit, scoreName, boards, press, opened, left }) {
  const app = dialog.querySelector('.sp-app');
  const bar = make('div', 'sp-bar'), stage = make('div', 'sp-stage'), results = make('div', 'sp-results'), board = make('div', 'sp-board');
  const trophy = button('Leaderboard', 'sp-trophy', () => openBoard());
  stage.tabIndex = 0;
  stage.setAttribute('role', 'button');
  bar.append(trophy);
  app.append(bar, stage, results, board);

  let view = '', before = 'play';
  function show(name) {
    if (view === 'play' && name !== 'play') left();
    view = name;
    dialog.dataset.view = name;
    dialog.scrollTop = app.scrollTop = 0;
    if (name === 'play') { opened(); stage.focus({ preventScroll: true }); }
  }

  // ---------- taps ----------
  // Each finger is a pointer of its own, so drumming with several fingers counts every one.
  const when = e => { const now = performance.now(); return e.timeStamp > 0 && e.timeStamp <= now && now - e.timeStamp < 500 ? e.timeStamp : now; };
  stage.addEventListener('pointerdown', e => { if (e.button === 0) press(when(e), e.clientX, e.clientY); });
  stage.addEventListener('keydown', e => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (e.repeat) return;
    const r = stage.getBoundingClientRect();
    press(when(e), r.left + r.width / 2, r.top + r.height / 2);
  });
  // The stage is focused as it opens, so its outline waits until someone is getting around by keyboard.
  dialog.addEventListener('keydown', e => { if (e.key === 'Tab') dialog.dataset.keys = ''; });
  // No zooming, selecting, menus or magnifier while tapping.
  for (const name of ['touchstart', 'touchmove', 'mousedown', 'dblclick', 'contextmenu', 'gesturestart']) stage.addEventListener(name, e => e.preventDefault(), { passive: false });

  // ---------- leaderboard ----------
  let current = boards[0].id;
  const myName = () => read('neo-speed').name || read('neo-typetest').name || '';
  function openBoard(id = current, scores) {
    if (view !== 'board') before = view;
    current = id;
    const list = make('div', 'sp-list');
    const say = text => list.replaceChildren(make('p', 'sp-note', text));
    const tabs = make('div', 'sp-chips');
    tabs.append(...boards.map(b => chip(b.label, b.id === id, () => openBoard(b.id))));
    board.replaceChildren(make('h3', '', 'Leaderboard'), ...(boards.length > 1 ? [tabs] : []), list, button('Back to the test', 'fill', back));
    if (view !== 'board') show('board');
    if (scores) return fill(scores);
    say('Loading...');
    api(null, `?board=${id}`).then(r => fill(r.scores), err => say(err.message));

    function fill(rows) {
      if (!rows.length) return say('No scores yet. Be the first!');
      const table = make('table'), head = table.createTHead().insertRow(), body = table.createTBody(), me = myName().toLowerCase();
      for (const h of ['#', 'Name', scoreName, 'Date']) head.append(make('th', '', h));
      rows.forEach((s, i) => {
        const tr = body.insertRow();
        if (me && s.name.toLowerCase() === me) tr.className = 'me';
        for (const v of [i + 1, s.name, `${s.score} ${unit}`, new Date(s.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })]) tr.append(make('td', '', v));
      });
      list.replaceChildren(table);
    }
  }
  // From the leaderboard, back goes to what was there before it.
  function back() { show(before === 'results' ? 'results' : 'play'); }

  // The server notes when a test starts; without that note a score can't be saved.
  let token = null, test = 0;
  function start(id) {
    const mine = ++test;
    token = null;
    api({ action: 'start', board: id }).then(r => { if (mine === test) token = r.token; }, () => {});
  }
  function saveForm(id, data) {
    const form = make('form', 'sp-save'), name = make('input'), go = make('button', 'sp-btn', 'Save score'), note = make('p', 'sp-note'), row = make('div', 'sp-row');
    go.type = 'submit';
    name.maxLength = 16; name.value = myName(); name.placeholder = 'Your name'; name.autocomplete = 'nickname'; name.spellcheck = false;
    name.setAttribute('aria-label', 'Your name for the leaderboard');
    note.setAttribute('role', 'status');
    row.append(name, go);
    form.append(row, note);
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (!token) { note.textContent = 'The leaderboard couldn’t be reached when this test started, so it can’t be saved.'; return; }
      write('neo-speed', { name: name.value.trim() });
      go.disabled = true; note.textContent = 'Saving...';
      try {
        const r = await api({ action: 'save', board: id, token, name: name.value, data });
        note.textContent = r.better ? `Saved. You’re #${r.rank}.` : `Your best, ${r.best} ${unit}, still stands at #${r.rank}.`;
        row.replaceChildren(button('See the leaderboard', '', () => openBoard(id, r.scores)));
      } catch (err) { note.textContent = err.message; go.disabled = false; }
    });
    return form;
  }

  // ---------- a controller ----------
  // While testing every big button is a tap; the bar above is only reached with the buttons below, so nothing is hit by accident
  const busy = () => /^(run|wait|go)$/.test(dialog.dataset.state), taps = ['a', 'x', 'lt', 'rt'], close = () => dialog.querySelector('.dialog-head form button').click();
  const says = () => [[taps.slice(0, 2), 'Tap'], ['y', 'Leaderboard'], ...(bar.querySelector('.sp-chips') ? [[['lb', 'rb'], 'Seconds']] : []), ['b', 'Close']];
  bar.append(hints(says().slice(0, 1)));
  scene({
    active: () => dialog.open, controls: says,
    root: () => view === 'play' ? null : view === 'board' ? board : [results, bar],
    first: () => view === 'results' ? results.querySelector('.sp-again') : null,
    play(n, again, at) {
      if (taps.includes(n)) { const r = stage.getBoundingClientRect(); return press(at, r.left + r.width / 2, r.top + r.height / 2); }
      if (busy()) return;
      if (n === 'b') close(); else if (n === 'y') openBoard();
      else if (n === 'lb' || n === 'rb') { const all = [...bar.querySelectorAll('.sp-chip')], i = all.findIndex(b => b.getAttribute('aria-pressed') === 'true'); all[i + (n === 'lb' ? -1 : 1)]?.click(); }
    },
    back() { if (view === 'board') back(); else show('play'); },
  });

  // ---------- opening and closing ----------
  opener.addEventListener('click', () => { if (!dialog.open) dialog.showModal(); show('play'); });
  dialog.addEventListener('close', () => { if (view === 'play') left(); view = ''; });
  dialog.querySelector('.dialog-head form').addEventListener('submit', e => { if (view === 'board') { e.preventDefault(); back(); } });
  dialog.addEventListener('cancel', e => { if (view === 'board') { e.preventDefault(); e.stopImmediatePropagation(); back(); } }, true);

  return { app, bar, stage, results, show, start, saveForm, openBoard, setBoard: id => { current = id; } };
}

export function chip(text, on, click) {
  const b = make('button', 'sp-chip', text);
  b.setAttribute('aria-pressed', on);
  b.addEventListener('click', click);
  return b;
}

// Results: one big number, a line about it, and a row of smaller ones.
export function headline(value, unit, line, fresh) {
  const top = make('div', 'sp-hero'), n = make('p', 'sp-big', value);
  n.append(make('small', '', unit));
  if (fresh) top.append(make('span', 'sp-new', 'New best!'));
  top.append(n, make('p', 'sp-line', line));
  return top;
}
export function stats(list) {
  const row = make('dl', 'sp-stats');
  for (const [name, value] of list) { const d = make('div'); d.append(make('dt', '', name), make('dd', '', value)); row.append(d); }
  return row;
}

// ---------- the graph: one bar per round or slice of time, with the average across it ----------
const NS = 'http://www.w3.org/2000/svg';
// bars: [{ label, value, tip }]. mean: where the average line goes. values: write each value at the foot of its bar.
export function barChart({ title, bars, mean = average(bars.map(b => b.value)), meanText, values = false }) {
  const box = make('figure', 'sp-chart'), tip = make('div', 'sp-tip');
  box.append(make('figcaption', '', title));
  const hold = make('div', 'sp-plot');
  box.append(hold);
  const draw = () => {
    const W = Math.floor(hold.clientWidth), H = 208;
    if (!W) return;
    const svg = document.createElementNS(NS, 'svg');
    const add = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text !== undefined) e.textContent = text; return svg.appendChild(e); };
    svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `${title}. ${bars.map(b => b.tip).join(', ')}. ${meanText}.`);
    const top = 12, bottom = 30, left = 56, high = Math.max(...bars.map(b => b.value), 1);
    const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find(n => high / n <= 4) || 1000, max = Math.ceil(high / step) * step;
    const y = v => Math.round(top + (1 - v / max) * (H - top - bottom)), slot = (W - left) / bars.length, wide = Math.min(64, Math.max(3, Math.floor(slot) - (slot > 16 ? 6 : 2)));
    for (let v = 0; v <= max; v += step) {
      add('rect', { x: left, y: y(v), width: W - left, height: 1, class: 'grid' });
      add('text', { x: left - 10, y: y(v) + 5, 'text-anchor': 'end' }, v);
    }
    const every = Math.ceil(bars.length / Math.max(1, Math.floor((W - left) / 48)));
    bars.forEach((b, i) => {
      const x = Math.round(left + slot * i + (slot - wide) / 2), mid = x + wide / 2;
      const bar = add('rect', { x, y: y(b.value), width: wide, height: y(0) - y(b.value), class: 'bar' });
      if (values) add('text', { x: mid, y: y(0) - 12, 'text-anchor': 'middle', class: 'value' }, Math.round(b.value));
      if (b.label && i % every === 0) add('text', { x: mid, y: H - 6, 'text-anchor': 'middle' }, b.label);
      const hit = add('rect', { x: left + slot * i, y: 0, width: slot, height: H - bottom, fill: 'transparent' });
      const on = () => {
        svg.querySelector('.on')?.classList.remove('on'); bar.classList.add('on');
        tip.textContent = b.tip; tip.hidden = false;
        tip.style.left = `${Math.max(0, Math.min(W - tip.offsetWidth, mid - tip.offsetWidth / 2))}px`;
      };
      hit.addEventListener('pointerenter', on); hit.addEventListener('pointerdown', on);
    });
    svg.addEventListener('pointerleave', () => { tip.hidden = true; svg.querySelector('.on')?.classList.remove('on'); });
    add('line', { x1: left, x2: W, y1: y(mean) + .5, y2: y(mean) + .5, class: 'mean' });
    tip.hidden = true;
    hold.replaceChildren(svg, tip);
  };
  new ResizeObserver(draw).observe(hold);
  const key = make('p', 'sp-key', meanText);
  box.append(key);
  return box;
}
