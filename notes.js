// Notes: a list of notes, a page to write one, and places in Minecraft worth remembering.
// Everything is kept on this device (localStorage), and saved as you type. With a sync code the same notes
// are on every device that has the code: they are locked here first, so functions/api/notes.js can't read them.
import { findCoords, readCoords, otherSide, placeKey, say, DIMENSIONS, titleOf, search, snippet, pinsOf, pinId, tidyPin, merge, clean, newCode, tidyCode, keysFor, lock, unlock } from '/notes-core.js?v=20261229163222';

const dialog = document.getElementById('notes-dialog'), app = document.getElementById('notes-root');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const COLORS = ['green', 'blue', 'purple', 'red', 'orange', 'gold', 'pink', 'cyan'];
const DIM_COLOR = { overworld: 'green', nether: 'red', end: 'gold' };

// h('button', { class: 'x', onclick }, 'text', child): text always goes in as text, never as HTML
function h(tag, props = {}, ...inside) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== false && v !== null) n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...inside.flat().filter(i => i !== null && i !== undefined && i !== false));
  return n;
}
function icon(d) {
  const t = document.createElement('template');
  t.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  return t.content.firstChild;
}
const BACK = 'M15 5l-7 7 7 7', PLUS = 'M12 5v14M5 12h14', PIN = 'M8 3h8M10 3v7l-3 4h10l-3-4V3M12 14v7', BIN = 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5';

// ---------- what is stored ----------
const KEY = 'neo-notes', SYNC = 'neo-notes-sync';
const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
let items = clean(read(KEY)?.items), full = false;
// NEO Notes for Windows (neo-notes/) runs this same file and draws the pins over other windows
const outside = window.neoNotes = { pins: () => pinsOf(items), pin: text => pinText(text), sync: () => syncNow(), waiting: () => !!sync && changed(), changed: null };
function store() {
  // Another window may have saved in the meantime: the newer version of each item stays
  for (const [id, i] of Object.entries(clean(read(KEY)?.items))) if (!items[id] || i.t > items[id].t) items[id] = i;
  try { localStorage.setItem(KEY, JSON.stringify({ v: 1, items })); full = false; }
  catch { if (!full) toast('This device is out of room, so that wasn’t saved.'); full = true; }
  outside.changed?.();
}
const every = kind => Object.values(items).filter(i => i.kind === kind && !i.gone);
const newest = (a, b) => b.edited - a.edited || (a.id < b.id ? 1 : -1);
const makeId = () => Date.now().toString(36) + Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(36).padStart(2, '0')).join('');
function put(item) {
  const now = Date.now();
  items[item.id] = { ...item, edited: now, t: Math.max(now, (items[item.id]?.t || 0) + 1) };
  store(); syncSoon();
  return items[item.id];
}
function remove(item) {
  items[item.id] = { id: item.id, kind: item.kind, gone: true, t: Math.max(Date.now(), item.t + 1) };
  store(); syncSoon(2000);
}
function removeWithUndo(item, what) {
  remove(item);
  toast(`${what} deleted`, 'Undo', () => { items[item.id] = { ...item, t: items[item.id].t + 1 }; store(); syncSoon(); refresh(); });
}

// Pins are what NEO Notes shows over a game: any text, or a note or place that the pin then follows
const isPinned = item => { const p = items[pinId(item)]; return !!p && !p.gone; };
const makePin = pin => { put({ kind: 'pin', t: 0, made: Date.now(), text: '', of: '', ...pin }); syncSoon(500); };
function togglePin(item) {
  if (isPinned(item)) { remove(items[pinId(item)]); syncSoon(500); } else makePin({ id: pinId(item), of: item.id });
  return isPinned(item);
}
function pinText(raw) {
  const text = tidyPin(raw);
  if (!text) return false;
  if (!every('pin').some(p => !p.of && p.text === text)) makePin({ id: makeId(), text });
  refresh();
  return true;
}
const pinned = () => toast('Pinned', 'See pins', () => { tab = 'pins'; go(home, false); });

// ---------- small things ----------
let toastTimer = 0;
const toastBox = h('div', { class: 'nt-toast', role: 'status', hidden: true });
function toast(text, action, does) {
  clearTimeout(toastTimer);
  toastBox.replaceChildren(h('span', {}, text), ...(action ? [h('button', { type: 'button', onclick: () => { toastBox.hidden = true; does(); } }, action)] : []));
  toastBox.hidden = false;
  toastTimer = setTimeout(() => { toastBox.hidden = true; }, 6000);
}
async function copy(button, text) {
  try { await navigator.clipboard.writeText(text); } catch { prompt('Copy this', text); return; }
  const label = button.querySelector('b') || button;
  button._was ??= label.textContent;
  button.style.minWidth = button.offsetWidth + 'px';
  label.textContent = 'Copied'; button.classList.add('done');
  clearTimeout(button._t);
  button._t = setTimeout(() => { label.textContent = button._was; button._was = null; button.classList.remove('done'); button.style.minWidth = ''; }, 1200);
}
function when(t) {
  const d = new Date(t), now = new Date(), day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(now) - day(d)) / 864e5);
  if (days <= 0) return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (days === 1) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
}
// Tap to copy: the coordinates, and the same spot on the other side of a portal
const spot = c => h('button', { type: 'button', class: 'nt-spot', 'data-c': DIM_COLOR[c.dim], 'aria-label': `Copy ${DIMENSIONS[c.dim]} ${say(c)}`, onclick: e => copy(e.currentTarget, say(c)) }, h('i', {}, DIMENSIONS[c.dim]), h('b', {}, say(c)));
const spots = c => { const o = otherSide(c); return h('div', { class: 'nt-spots' }, spot(c), o && spot(o)); };

// ---------- the pages ----------
let page = null;   // { name, el, refresh?, leave?, focus? }
function go(next, forward = true) {
  page?.leave?.();   // saves, so the list has to be made after it
  if (typeof next === 'function') next = next();
  page = next;
  app.replaceChildren(next.el, toastBox);
  dialog.scrollTop = 0;
  next.focus?.();
  if (!still.matches) next.el.animate([{ opacity: 0, transform: `translateX(${forward ? 20 : -20}px)` }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'cubic-bezier(.2,.8,.2,1)' });
}
const refresh = () => page?.refresh?.();
const top = (label, back, ...more) => h('div', { class: 'nt-top' }, h('button', { type: 'button', class: 'nt-back', onclick: back }, icon(BACK), label), ...more);

const pinButton = (item, what) => {
  const b = h('button', { type: 'button', class: 'nt-icon', onclick: () => { togglePin(item); show(); if (isPinned(item)) pinned(); } }, icon(PIN));
  const show = () => { const on = isPinned(item); b.setAttribute('aria-pressed', on); b.title = `${on ? 'Unpin' : 'Pin'} this ${what}`; b.setAttribute('aria-label', b.title); };
  show();
  return b;
};

// The main menu: every note by its title, newest first, or the places, or the pins
let tab = 'notes', query = '';
function home() {
  const list = h('div', { class: 'nt-list' }), foot = h('button', { type: 'button', class: 'nt-foot', onclick: () => go(syncPage()) });
  const box = h('input', { type: 'search', class: 'nt-search', placeholder: 'Search', 'aria-label': 'Search', autocomplete: 'off', enterkeyhint: 'search', value: query });
  const add = h('button', { type: 'button', class: 'nt-new', onclick: () => go(tab === 'notes' ? editor() : tab === 'pins' ? pinForm() : placeForm()) });
  const tabs = [['notes', 'Notes'], ['places', 'Places'], ['pins', 'Pins']].map(([id, name]) => h('button', { type: 'button', role: 'tab', 'data-tab': id, onclick: () => { tab = id; draw(); } }, name));
  box.addEventListener('input', () => { query = box.value.trim(); draw(); });
  box.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (query) list.querySelector('.nt-open')?.click(); } });
  function draw() {
    for (const b of tabs) b.setAttribute('aria-selected', b.dataset.tab === tab);
    add.replaceChildren(icon(PLUS), h('span', {}, 'New', h('i', {}, tab === 'notes' ? ' note' : tab === 'pins' ? ' pin' : ' place')));
    add.setAttribute('aria-label', tab === 'notes' ? 'New note' : tab === 'pins' ? 'New pin' : 'New place');
    let rows;
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (tab === 'notes') {
      rows = search(every('note').sort(newest), query).map(n => {
        const why = query && snippet(n, query);
        return h('button', { type: 'button', class: 'nt-row nt-open', onclick: () => go(editor(n)) }, h('span', {}, h('b', {}, titleOf(n)), why && h('small', {}, why)), h('time', {}, when(n.edited)));
      });
    } else if (tab === 'pins') {
      rows = pinsOf(items).filter(p => words.every(w => `${p.title}\n${p.text}`.toLowerCase().includes(w))).map(p => h('div', { class: 'nt-row nt-pin', 'data-c': p.place?.color },
        h('button', { type: 'button', class: 'nt-open', onclick: () => go(p.place ? placeForm(p.of) : p.of ? editor(p.of) : pinForm(items[p.id])) }, p.title && h('b', {}, p.title), p.text && h('span', {}, p.text.slice(0, 400))),
        h('button', { type: 'button', class: 'nt-icon', 'aria-label': 'Unpin', title: 'Unpin', onclick: () => { removeWithUndo(items[p.id], 'Pin'); syncSoon(500); draw(); } }, icon(PIN))));
      if (!window.chrome?.webview) rows.push(h('p', { class: 'nt-get' }, h('a', { href: '/tools/neo-notes' }, 'Get NEO Notes for Windows'), ' to see your pins on top of your games.', sync ? '' : ' Set up sync below so it has them.'));
    } else {
      rows = every('place').sort(newest).filter(p => words.every(w => `${p.name} ${say(p)} ${DIMENSIONS[p.dim]}`.toLowerCase().includes(w)))
        .map(p => h('div', { class: 'nt-row nt-place', 'data-c': p.color }, h('button', { type: 'button', class: 'nt-open', 'aria-label': `Edit ${p.name || 'this place'}`, onclick: () => go(placeForm(p)) }, h('i', { class: 'nt-dot' }), h('b', {}, p.name || 'Unnamed place')), spots(p), pinButton(p, 'place')));
    }
    if (!rows.some(r => r.matches('.nt-row'))) rows.unshift(h('p', { class: 'nt-none' }, query ? `Nothing found for “${query}”.` : tab === 'notes' ? 'No notes yet.' : tab === 'pins' ? 'Nothing pinned yet. Pin any text here, or from a note.' : 'No places yet.'));
    list.replaceChildren(...rows);
    foot.textContent = syncLine();
  }
  draw();
  return { name: 'home', refresh: draw, el: h('div', { class: 'nt-page' }, h('div', { class: 'nt-bar' }, h('div', { class: 'nt-tabs', role: 'tablist' }, tabs), add), box, list, foot) };
}

// One note. It saves itself; a note with nothing in it is not kept.
function editor(note) {
  let now = note || { id: makeId(), kind: 'note', title: '', body: '', t: 0 }, timer = 0, gone = false, shown = '';
  const title = h('input', { class: 'nt-title', placeholder: 'Title', 'aria-label': 'Title', maxlength: 200, autocomplete: 'off', enterkeyhint: 'next' });
  const body = h('textarea', { class: 'nt-body', placeholder: 'Write something', 'aria-label': 'Note', maxlength: 100000, rows: 3 });
  const mirror = h('div', { class: 'nt-mirror', 'aria-hidden': 'true' }), chips = h('div', { class: 'nt-chips' });
  title.value = now.title; body.value = now.body;
  function save() {
    clearTimeout(timer); timer = 0;
    if (gone || (title.value === now.title && body.value === now.body)) return;
    if (!items[now.id] && !title.value.trim() && !body.value.trim()) return;
    now = put({ ...now, gone: undefined, title: title.value, body: body.value });
  }
  function draw() {
    mirror.textContent = body.value + '\n ';   // as tall as the text, which makes the box behind it grow
    const found = findCoords(body.value), places = new Set(every('place').map(placeKey)), key = JSON.stringify(found) + [...places].join('|');
    if (key === shown) return;
    shown = key;
    chips.replaceChildren(...found.map(c => {
      const kept = places.has(placeKey(c));
      return h('div', { class: 'nt-chip' }, h('span', {}, c.name || title.value.trim() || 'Coordinates'), spots(c),
        h('button', { type: 'button', class: 'nt-keep', disabled: kept, 'aria-label': kept ? 'Saved in Places' : 'Save to Places', title: 'Save to Places', onclick: () => {
          put({ id: makeId(), kind: 'place', name: (c.name || title.value.trim()).slice(0, 60), x: c.x, y: c.y, z: c.z, dim: c.dim, color: DIM_COLOR[c.dim] });
          draw();
        } }, kept ? 'Saved' : 'Save'));
    }));
  }
  const typed = () => { clearTimeout(timer); timer = setTimeout(save, 400); };
  title.addEventListener('input', typed);
  title.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); body.focus(); } });
  body.addEventListener('input', () => { typed(); draw(); });
  draw();
  const back = () => go(home, false);
  // What can be pinned from here: the selected text, else the line being written, and the whole note
  let wrote = false;
  body.addEventListener('focus', () => { wrote = true; });
  const menu = h('div', { class: 'nt-menu', hidden: true });
  const pin = h('button', { type: 'button', class: 'nt-icon', 'aria-label': 'Pin', title: 'Pin', 'aria-expanded': 'false', onclick: () => {
    if (!menu.hidden) { closeMenu(); return; }
    save();
    const text = body.value, a = body.selectionStart, b = body.selectionEnd, picked = text.slice(a, b).trim();
    const line = text.slice(text.lastIndexOf('\n', a - 1) + 1, (text + '\n').indexOf('\n', a)).trim(), note = items[now.id];
    const some = [];
    if (picked) some.push(['Pin the selected text', picked, () => { pinText(picked); pinned(); }]);
    else if (wrote && line && line !== text.trim()) some.push(['Pin this line', line, () => { pinText(line); pinned(); }]);
    if (note && !note.gone) some.push([isPinned(note) ? 'Unpin the whole note' : 'Pin the whole note', isPinned(note) ? '' : 'Follows what you write in it', () => { if (togglePin(note)) pinned(); showPin(); }]);
    if (!some.length) { toast('Write something first, then pin it.'); return; }
    menu.replaceChildren(...some.map(([name, why, does]) => h('button', { type: 'button', onclick: () => { closeMenu(); does(); } }, h('b', {}, name), why && h('small', {}, why.slice(0, 120)))));
    menu.hidden = false; pin.setAttribute('aria-expanded', 'true');
  } }, icon(PIN));
  const closeMenu = () => { menu.hidden = true; pin.setAttribute('aria-expanded', 'false'); };
  const showPin = () => { const n = items[now.id]; pin.classList.toggle('on', !!n && isPinned(n)); };
  showPin();
  const bin = h('button', { type: 'button', class: 'nt-icon', 'aria-label': 'Delete this note', onclick: () => {
    save(); gone = true;
    const old = items[now.id];
    back();
    if (old && !old.gone) { removeWithUndo(old, 'Note'); refresh(); }
  } }, icon(BIN));
  return {
    name: 'note', back, save, focus: () => { if (!note) title.focus({ preventScroll: true }); },
    leave() {
      save();
      if (!gone && items[now.id] && !items[now.id].gone && !title.value.trim() && !body.value.trim()) remove(items[now.id]);
    },
    // The same note was changed somewhere else
    refresh() {
      save();
      const latest = items[now.id];
      if (latest?.gone) { gone = true; back(); toast('That note was deleted on another device.'); return; }
      if (latest && latest.t !== now.t) {
        now = latest;
        if (title.value !== now.title) title.value = now.title;
        if (body.value !== now.body) { const at = body.selectionStart; body.value = now.body; if (document.activeElement === body) body.setSelectionRange(at, at); }
      }
      draw(); showPin();
    },
    el: h('div', { class: 'nt-page', onpointerdown: e => { if (!menu.hidden && !e.target.closest('.nt-menu') && !pin.contains(e.target)) closeMenu(); } }, top(tab === 'pins' ? 'Pins' : 'Notes', back, h('div', { class: 'nt-tools' }, pin, bin), menu), title, h('div', { class: 'nt-paper', onclick: e => { if (e.target === e.currentTarget) body.focus(); } }, h('div', { class: 'nt-grow' }, mirror, body), chips)),
  };
}

function placeForm(place) {
  let dim = place?.dim || 'overworld', color = place?.color || 'green', picked = !!place;
  const name = h('input', { class: 'nt-title', placeholder: 'Name', 'aria-label': 'Name', maxlength: 60, autocomplete: 'off', enterkeyhint: 'next' });
  const where = h('input', { class: 'box', placeholder: '120 64 -300', 'aria-label': 'Coordinates, X Y Z', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'done' });
  name.value = place?.name || ''; where.value = place ? say(place) : '';
  const dims = Object.entries(DIMENSIONS).map(([id, label]) => h('button', { type: 'button', role: 'radio', 'data-dim': id, onclick: () => setDim(id) }, label));
  const swatches = COLORS.map(c => h('button', { type: 'button', role: 'radio', class: 'nt-swatch', 'data-c': c, 'aria-label': c, onclick: () => { color = c; picked = true; draw(); } }));
  const preview = h('div', { class: 'nt-preview' }), done = h('button', { type: 'button', class: 'go', onclick: save }, 'Save');
  const current = () => { const c = readCoords(where.value); return c && { ...c, dim }; };
  function setDim(id) { dim = id; if (!picked) color = DIM_COLOR[id]; draw(); }
  function draw() {
    for (const b of dims) b.setAttribute('aria-checked', b.dataset.dim === dim);
    for (const b of swatches) b.setAttribute('aria-checked', b.dataset.c === color);
    const c = current();
    done.disabled = !c;
    preview.replaceChildren(...(c ? [spots(c)] : [h('p', {}, where.value.trim() ? 'Type X Y Z, or just X Z.' : 'Type X Y Z, or paste from the game (F3 + C).')]));
  }
  function save() {
    const c = current();
    if (!c) { where.focus(); return; }
    put({ id: place?.id || makeId(), kind: 'place', t: 0, name: name.value.trim(), x: c.x, y: c.y, z: c.z, dim, color });
    back();
  }
  where.addEventListener('input', () => { const c = readCoords(where.value); if (c && c.dim !== 'overworld') setDim(c.dim); else draw(); });
  name.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); where.focus(); } });
  where.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
  const from = tab === 'pins' ? 'pins' : 'places', back = () => { tab = from; go(home, false); };
  draw();
  return {
    name: 'place', back, focus: () => { if (!place) name.focus({ preventScroll: true }); },
    el: h('div', { class: 'nt-page nt-form' }, top(from === 'pins' ? 'Pins' : 'Places', back, place && h('button', { type: 'button', class: 'nt-icon', 'aria-label': 'Delete this place', onclick: () => { const old = items[place.id]; back(); if (old && !old.gone) { removeWithUndo(old, 'Place'); refresh(); } } }, icon(BIN))),
      name, where, h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Dimension' }, dims), h('div', { class: 'nt-swatches', role: 'radiogroup', 'aria-label': 'Colour' }, swatches), preview, done),
  };
}

// A pin with text of its own
function pinForm(pin) {
  const text = h('textarea', { class: 'nt-body nt-pintext', placeholder: 'Any text', 'aria-label': 'Text to pin', maxlength: 5000, rows: 6 });
  const done = h('button', { type: 'button', class: 'go', onclick: save }, pin ? 'Save' : 'Pin it');
  text.value = pin?.text || '';
  const draw = () => { done.disabled = !text.value.trim(); };
  const back = () => { tab = 'pins'; go(home, false); };
  function save() {
    if (!text.value.trim()) return;
    if (pin) { put({ ...items[pin.id], gone: undefined, text: tidyPin(text.value) }); syncSoon(500); } else pinText(text.value);
    back();
  }
  text.addEventListener('input', draw);
  text.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); } });
  draw();
  return { name: 'pin', back, focus: () => text.focus({ preventScroll: true }), el: h('div', { class: 'nt-page nt-form' }, top('Pins', back), text, done) };
}

// ---------- sync ----------
let sync = read(SYNC), problem = '', busy = false, again = false, timer = 0;   // sync: { code, seen, base, at }
if (!sync || !tidyCode(sync.code)) sync = null;
const keep = () => { try { sync ? localStorage.setItem(SYNC, JSON.stringify(sync)) : localStorage.removeItem(SYNC); } catch {} };
const changed = () => Object.values(items).some(i => sync.base[i.id] !== i.t);
const syncLine = () => (!sync ? 'Only on this device. Set up sync' : problem ? 'Not synced right now' : sync.at ? 'Synced' : 'Syncing…');
async function ask(what) {
  const r = await fetch('/api/notes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(what) });
  const data = await r.json().catch(() => null);
  if (!r.ok || !data) throw Object.assign(new Error(data?.error || 'The server didn’t answer.'), { said: true });
  return data;
}
function syncSoon(wait = 8000) { if (!sync) return; clearTimeout(timer); timer = setTimeout(syncNow, wait); }
// Fetch, join, and send back if this device knows something the server doesn't. The online copy can lag for up
// to a minute (that is how KV works), so one older than what was already seen is ignored. Every device keeps all
// of its notes, so two that save at the same moment put things right on their next sync.
async function syncNow() {
  clearTimeout(timer);
  if (!sync) return;
  if (busy) { again = true; return; }
  busy = true;
  const mine = sync;
  try {
    const { id, key } = await keysFor(mine.code), got = await ask({ action: 'load', id });
    const theirs = got.v && got.v > mine.seen ? await unlock(key, got) : null;
    if (sync !== mine) return;
    page?.save?.();
    if (theirs) {
      items = merge(items, theirs, mine.base); store();
      mine.seen = got.v;
      mine.base = Object.fromEntries(Object.values(theirs).filter(i => items[i.id]?.t === i.t).map(i => [i.id, i.t]));
    }
    if (changed() || (theirs && Object.keys(mine.base).length < Object.keys(items).length)) {
      const sent = { ...items }, { v } = await ask({ action: 'save', id, ...await lock(key, sent) });
      if (sync !== mine) return;
      mine.seen = v; mine.base = Object.fromEntries(Object.values(sent).map(i => [i.id, i.t]));
    }
    mine.at = Date.now(); problem = ''; keep();
  } catch (e) {
    if (sync === mine) problem = e.said ? e.message : navigator.onLine === false ? 'You’re offline. It will sync when you’re back.' : 'Couldn’t reach the server. It will try again.';
  } finally {
    busy = false;
    refresh();
    if (again) { again = false; syncSoon(1000); }
  }
}

function syncPage() {
  const el = h('div', { class: 'nt-page nt-form' });
  let note = '';
  const back = () => go(home, false);
  async function join(raw) {
    const code = tidyCode(raw);
    if (!code) { note = 'A code has 16 letters and numbers.'; draw(raw); return; }
    note = 'Looking…'; draw(raw);
    try {
      const { id } = await keysFor(code);
      if (!(await ask({ action: 'load', id })).v) { note = 'No notes under that code. Check it, or try again in a minute.'; draw(raw); return; }
      sync = { code, seen: 0, base: {}, at: 0 }; note = ''; keep(); draw(); syncNow();
    } catch (e) { note = e.said ? e.message : 'Couldn’t reach the server. Try again.'; draw(raw); }
  }
  function draw(typed = '') {
    if (sync) {
      el.replaceChildren(top('Notes', back), h('h3', {}, 'Your sync code'), h('p', { class: 'nt-code' }, sync.code),
        h('p', {}, 'On your other device, open Notes, tap the line under your list and type this code. Anyone with the code can read your notes.'),
        h('p', { class: 'nt-say', role: 'status' }, problem || (sync.at ? `Synced at ${when(sync.at)}. Changes can take a minute to show up.` : 'Syncing…')),
        h('div', { class: 'nt-two' }, h('button', { type: 'button', class: 'go', onclick: e => copy(e.currentTarget, sync.code) }, 'Copy code'),
          h('button', { type: 'button', class: 'quiet', onclick: () => { sync = null; problem = ''; clearTimeout(timer); keep(); draw(); } }, 'Stop syncing here')), files());
      return;
    }
    const box = h('input', { class: 'box', placeholder: 'XXXX-XXXX-XXXX-XXXX', 'aria-label': 'Code from your other device', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'go' });
    box.value = typed;
    box.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); join(box.value); } });
    el.replaceChildren(top('Notes', back), h('h3', {}, 'Same notes on every device'),
      h('p', {}, 'You get a code to type on your other devices. Notes are locked with it before they leave this one. Safari can clear notes on a site you haven’t opened for a week, and sync protects you from that too.'),
      h('button', { type: 'button', class: 'go', onclick: () => { sync = { code: newCode(), seen: 0, base: {}, at: 0 }; note = ''; keep(); draw(); syncNow(); } }, 'Start syncing'),
      h('h3', {}, 'Already have a code?'), box, h('button', { type: 'button', class: 'quiet', onclick: () => join(box.value) }, 'Use this code'),
      h('p', { class: 'nt-say', role: 'status' }, note), files());
  }
  function files() {
    const pick = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
      let got = {};
      try { got = clean(JSON.parse(await pick.files[0].text()).items); } catch {}
      const n = Object.keys(got).length;
      if (n) { items = merge(items, got, {}); store(); syncSoon(); }
      toast(n ? 'Your backup is back in Notes.' : 'That isn’t a Notes backup.');
    } });
    return h('div', { class: 'nt-files' }, h('h3', {}, 'Backup'), h('div', { class: 'nt-two' }, h('button', { type: 'button', class: 'quiet', onclick: () => {
      const live = Object.fromEntries(Object.entries(items).filter(([, i]) => !i.gone));
      const url = URL.createObjectURL(new Blob([JSON.stringify({ v: 1, items: live }, null, 1)], { type: 'application/json' }));
      h('a', { href: url, download: `neo-notes-${new Date().toISOString().slice(0, 10)}.json` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } }, 'Download'), h('button', { type: 'button', class: 'quiet', onclick: () => pick.click() }, 'Load'), pick), h('p', {}, 'Passwords don’t belong in here. Keep those in Passwords.'));
  }
  draw();
  return { name: 'sync', back, el, refresh: () => { if (sync) draw(); } };
}

// ---------- opening, closing, and other windows ----------
const flush = () => { page?.save?.(); if (sync && changed()) syncNow(); };
addEventListener('storage', e => {
  if (e.key === KEY) { for (const [id, i] of Object.entries(clean(read(KEY)?.items))) if (!items[id] || i.t > items[id].t) items[id] = i; refresh(); }
  if (e.key === SYNC) { const s = read(SYNC); if (s?.code === sync?.code && s) Object.assign(sync, s); else sync = s; refresh(); }
});
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); else if (dialog.open) syncNow(); });
addEventListener('online', () => { if (dialog.open) syncNow(); });
setInterval(() => { if (dialog.open && !document.hidden) syncNow(); }, 60000);

document.getElementById('notes-open').onclick = () => {
  tab = 'notes'; query = '';
  go(home);
  dialog.showModal(); dialog.focus();
  navigator.storage?.persist?.().catch(() => {});
  syncNow();
};
// Escape steps back to the list first
dialog.addEventListener('cancel', e => { if (page?.back) { e.preventDefault(); page.back(); } });
dialog.addEventListener('close', () => { page?.leave?.(); page = null; flush(); });
dialog.querySelector('.dismiss').onclick = () => { dialog.classList.add('closing'); setTimeout(() => { dialog.close(); dialog.classList.remove('closing'); }, 180); };
