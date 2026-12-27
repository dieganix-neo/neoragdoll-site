// The thinking part of Notes: finding coordinates in text, and joining the notes of two devices.
// No page needed, so `node --test notes-core.test.mjs` can check it.

// ---------- coordinates ----------
export const DIMENSIONS = { overworld: 'Overworld', nether: 'Nether', end: 'The End' };
const EDGE = 30000000, LOW = -64, HIGH = 320;
const NUM = '[-+]?\\d{1,8}(?:\\.\\d+)?';
const GAP = '(?:[ \\t]*,[ \\t]*|[ \\t]+\\/[ \\t]+|[ \\t]+)';
// F3 + C in the game, then "X: 1 Y: 2 Z: 3" (Y may be missing), then plain numbers
const COMMAND = new RegExp(`/?execute in (?:minecraft:)?(\\w+) run tp @s (${NUM}) (${NUM}) (${NUM})(?: ${NUM}){0,2}`, 'gi');
const LABELLED = new RegExp(`(?<![\\w])x\\s*[:=]?\\s*(${NUM})[ \\t,;/]*(?:y\\s*[:=]?\\s*(${NUM})[ \\t,;/]*)?z\\s*[:=]?\\s*(${NUM})(?![\\w.])`, 'gi');
const PLAIN = new RegExp(`(?<![\\w.,:;/$£€#%+-])${NUM}(?:${GAP}${NUM})+(?![\\w:%°$£€]|[.,/-]\\d)`, 'g');

const block = v => Math.floor(Number(v)) + 0;   // the block you stand in: -0.5 is block -1, as in the game
const inWorld = c => Math.abs(c.x) <= EDGE && Math.abs(c.z) <= EDGE;

function plain(run) {
  const parts = run.match(new RegExp(NUM, 'g'));
  if (parts.some(p => /^[-+]?0\d/.test(p))) return null;   // 020 7946 is a phone number
  const n = parts.map(Number);
  if (n.length === 3 && n[1] >= LOW && n[1] <= HIGH) return { x: block(n[0]), y: block(n[1]), z: block(n[2]) };
  // Two numbers could be anything, so they have to look like a place: one below zero, one far out
  if (n.length === 2 && n.some(v => v < 0) && n.some(v => Math.abs(v) >= 100)) return { x: block(n[0]), y: null, z: block(n[1]) };
  return null;
}
function dimensionOf(before, after) {
  const says = s => /\b(the )?nether\b(?! portal)/i.test(s) ? 'nether' : /\bthe end\b|\bend (city|ship|island|gateway)/i.test(s) ? 'end' : null;
  return says(before) || says((after.match(/^[\s([,-]*(?:in )?(?:the )?(?:nether|end)\b/i) || [''])[0]) || 'overworld';
}
const nameFrom = s => s.replace(/^[\s\-*•>\d.)\]]*(?=\p{L})/u, '').replace(/[\s:=@,;.([\-–—>|]+$/u, '').replace(/\s+(is )?(at|is)$/i, '').replace(/^[\s,;.)\]]+/, '').trim().slice(-40).trim();

// Every place written in a text: [{ name, x, y, z, dim }], y is null when it wasn't given.
export function findCoords(text, most = 60) {
  const found = [];
  let above = '';
  for (const raw of String(text).split('\n')) {
    const line = raw.slice(0, 2000).replace(/[−–](?=\d)/g, '-');
    const hits = [], free = (a, b) => hits.every(h => b <= h.at || a >= h.end);
    const add = (m, c, dim) => { if (c && inWorld(c) && free(m.index, m.index + m[0].length)) hits.push({ ...c, dim, at: m.index, end: m.index + m[0].length }); };
    for (const m of line.matchAll(COMMAND)) add(m, { x: block(m[2]), y: block(m[3]), z: block(m[4]) }, /nether/.test(m[1]) ? 'nether' : /end/.test(m[1]) ? 'end' : 'overworld');
    for (const m of line.matchAll(LABELLED)) add(m, { x: block(m[1]), y: m[2] === undefined ? null : block(m[2]), z: block(m[3]) });
    for (const m of line.matchAll(PLAIN)) add(m, plain(m[0]));
    hits.sort((a, b) => a.at - b.at);
    hits.forEach((h, i) => {
      const before = line.slice(i ? hits[i - 1].end : 0, h.at), after = i === hits.length - 1 ? line.slice(h.end) : '';
      const name = nameFrom(before) || (i ? '' : nameFrom(above));
      found.push({ name, x: h.x, y: h.y, z: h.z, dim: h.dim || dimensionOf(before, after) });
    });
    above = hits.length || line.trim().length > 40 ? '' : line.trim() || above;
    if (found.length >= most) break;
  }
  const seen = new Set();
  return found.filter(c => { const k = placeKey(c) + c.name; return !seen.has(k) && seen.add(k); }).slice(0, most);
}
// One box that only ever holds coordinates can be less careful: "120 -300" is enough.
export function readCoords(text) {
  const [first] = findCoords(text);
  if (first) return first;
  const n = (String(text).replace(/[−–]/g, '-').match(/-?\d+(\.\d+)?/g) || []).map(block);
  const c = n.length === 3 ? { x: n[0], y: n[1], z: n[2] } : n.length === 2 ? { x: n[0], y: null, z: n[1] } : null;
  return c && inWorld(c) ? { name: '', ...c, dim: 'overworld' } : null;
}
export const placeKey = c => [c.dim, c.x, c.y ?? '', c.z].join();
export const say = c => [c.x, ...(c.y === null || c.y === undefined ? [] : [c.y]), c.z].join(' ');
// The same spot through a portal: one block in the Nether is eight in the Overworld. The End has none.
export function otherSide(c) {
  if (c.dim === 'overworld') return { ...c, dim: 'nether', x: block(c.x / 8), z: block(c.z / 8) };
  if (c.dim === 'nether') return { ...c, dim: 'overworld', x: c.x * 8 + 0, z: c.z * 8 + 0 };
  return null;
}

// ---------- notes ----------
// Everything is an item: { id, kind: 'note' | 'place' | 'pin', t: version, edited, ... } or, once deleted, { id, kind, t, gone: true }.
export const titleOf = n => n.title.trim() || n.body.trim().split('\n')[0].trim().slice(0, 80) || 'Untitled';
export function search(notes, q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return notes.filter(n => { const all = `${n.title}\n${n.body}`.toLowerCase(); return words.every(w => all.includes(w)); });
}
// The bit of a note around the first word found in it, when its title doesn't show why it matched
export function snippet(n, q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean), title = titleOf(n).toLowerCase();
  const word = words.find(w => !title.includes(w));
  if (!word) return '';
  const body = n.body.replace(/\s+/g, ' '), at = body.toLowerCase().indexOf(word), from = Math.max(0, at - 24);
  return at < 0 ? '' : (from ? '…' : '') + body.slice(from, at + 60).trim();
}

// ---------- pins ----------
// A pin is text of its own, or follows a note or place (`of` is its id), so changing the note changes the pin.
export const pinId = item => `pin-${item.id}`;   // the same on every device, so pinning a note twice is one pin
// What each pin says, the oldest first: { id, title, text, of?, place? }. Pins of deleted notes stay out.
export function pinsOf(items) {
  return Object.values(items).filter(i => i.kind === 'pin' && !i.gone).sort((a, b) => a.made - b.made || (a.id < b.id ? -1 : 1)).flatMap(p => {
    if (!p.of) return p.text.trim() ? [{ id: p.id, title: '', text: p.text }] : [];
    const of = items[p.of];
    if (!of || of.gone) return [];
    return [of.kind === 'place' ? { id: p.id, of, title: of.name || 'Unnamed place', text: say(of), place: of } : { id: p.id, of, title: of.title.trim(), text: of.body.trim() || (of.title.trim() ? '' : 'Untitled') }];
  });
}
// F3 + C copies a whole teleport command. Only the coordinates are worth reading on a pin.
export const tidyPin = text => String(text).replace(/\r\n?/g, '\n').replace(COMMAND, (m, dim, x, y, z) => `${/nether/.test(dim) ? 'Nether ' : /end/.test(dim) ? 'The End ' : ''}${block(x)} ${block(y)} ${block(z)}`).trim().slice(0, 5000);

const OLD = 180 * 864e5;
const same = (a, b) => ['title', 'body', 'name', 'x', 'y', 'z', 'dim', 'color', 'text', 'of', 'gone'].every(k => (a[k] ?? null) === (b[k] ?? null));
// Joins what this device has with what is stored online. `base` holds the version of each item at the last
// sync, so a note changed on both sides since then is noticed, and the older text is kept as a second note.
export function merge(mine, theirs, base = {}, now = Date.now()) {
  const all = { ...mine }, copies = [];
  for (const [id, b] of Object.entries(theirs)) {
    const a = mine[id], known = base[id] || 0;
    if (!a) { all[id] = b; continue; }
    if (a.t === b.t && same(a, b)) continue;
    const [win, lose] = a.t >= b.t ? [a, b] : [b, a];
    if (a.t > known && b.t > known && !same(a, b)) {
      if (win.gone || lose.gone) { all[id] = { ...(win.gone ? lose : win), t: win.t + (win.gone ? 1 : 0) }; continue; }   // written to after it was deleted elsewhere: keep it
      if (win.kind === 'note') copies.push({ ...lose, id: `${id}~${lose.t}`, title: `${titleOf(lose)} (other copy)`.slice(0, 200) });
      all[id] = win;
    } else all[id] = a.t > known && b.t <= known ? a : b.t > known && a.t <= known ? b : win;
  }
  for (const c of copies) all[c.id] ||= c;
  for (const [id, i] of Object.entries(all)) if (i.gone && now - i.t > OLD) delete all[id];
  return all;
}

// Only well-formed items get in, whether from a file, the server or this device
export function clean(items) {
  const good = {}, text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : ''), whole = v => Number.isInteger(v) && Math.abs(v) <= EDGE * 8;
  for (const i of Object.values(items && typeof items === 'object' ? items : {})) {
    if (!i || typeof i.id !== 'string' || !/^[\w~-]{1,120}$/.test(i.id) || i.id === '__proto__' || !Number.isFinite(i.t)) continue;
    const at = { id: i.id, kind: i.kind, t: i.t, edited: Number.isFinite(i.edited) ? i.edited : i.t };
    if (!['note', 'place', 'pin'].includes(i.kind)) continue;
    if (i.gone) good[i.id] = { id: i.id, kind: i.kind, t: i.t, gone: true };
    else if (i.kind === 'note') good[i.id] = { ...at, title: text(i.title, 200), body: text(i.body, 100000) };
    else if (i.kind === 'pin') good[i.id] = { ...at, made: Number.isFinite(i.made) ? i.made : i.t, text: text(i.text, 5000), of: typeof i.of === 'string' && /^[\w~-]{1,110}$/.test(i.of) ? i.of : '' };
    else if (whole(i.x) && whole(i.z) && Object.hasOwn(DIMENSIONS, i.dim)) good[i.id] = { ...at, name: text(i.name, 60), x: i.x, y: whole(i.y) ? i.y : null, z: i.z, dim: i.dim, color: /^[a-z]{3,6}$/.test(i.color) ? i.color : 'green' };
  }
  return good;
}

// ---------- the sync code ----------
// 16 letters and digits, 80 random bits, without the ones that look alike. It makes two things: the address the
// notes are stored under and the key they are locked with. The key never leaves the device.
const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const newCode = () => tidyCode(Array.from(crypto.getRandomValues(new Uint8Array(16)), b => LETTERS[b & 31]).join(''));
export function tidyCode(s) {
  const c = String(s).toUpperCase().replace(/[IL]/g, '1').replace(/O/g, '0').replace(/[^0-9A-Z]/g, '');
  return c.length === 16 && [...c].every(l => LETTERS.includes(l)) ? c.match(/.{4}/g).join('-') : null;
}
export async function keysFor(code) {
  const enc = s => new TextEncoder().encode(s);
  const from = await crypto.subtle.importKey('raw', enc(code), 'HKDF', false, ['deriveKey', 'deriveBits']);
  const how = info => ({ name: 'HKDF', hash: 'SHA-256', salt: enc('neo-notes'), info: enc(info) });
  const id = await crypto.subtle.deriveBits(how('address'), from, 256);
  const key = await crypto.subtle.deriveKey(how('key'), from, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return { id: Array.from(new Uint8Array(id), b => b.toString(16).padStart(2, '0')).join(''), key };
}
const to64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const from64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export async function lock(key, items) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(items)));
  return { iv: to64(iv), ct: to64(new Uint8Array(ct)) };
}
export const unlock = async (key, { iv, ct }) => clean(JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: from64(iv) }, key, from64(ct)))));
