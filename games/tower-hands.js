// Two cats on one screen: who plays with what. A player is a controller, a side of the keyboard, or a set of
// buttons on the screen. Everybody joins by pressing a button.
import { hands as controllers, shake } from '/gamepad.js?v=20261230031505';

const LEFT = { KeyA: 'left', KeyD: 'right', KeyS: 'down', KeyW: 'go', Space: 'go', KeyF: 'hit', KeyG: 'shoot', ShiftLeft: 'dash', KeyH: 'dash' };
const RIGHT = { ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'down', ArrowUp: 'go', KeyK: 'hit', KeyL: 'shoot', ShiftRight: 'dash', Semicolon: 'dash' };
const WHOLE = { ...LEFT, ...RIGHT, KeyF: 'hit', KeyJ: 'hit', KeyZ: 'hit', KeyK: 'shoot', KeyX: 'shoot', KeyL: 'dash', KeyC: 'dash' };
const BUTTONS = { a: 'go', x: 'hit', y: 'shoot', rt: 'shoot', b: 'dash', lb: 'dash', rb: 'dash', left: 'left', right: 'right', down: 'down' };
export const KEYS = { left: LEFT, right: RIGHT, whole: WHOLE };
/** What a controller holds right now, as the game's own words. */
export function heldOn(p) {
  const out = new Set(); for (const [b, key] of Object.entries(BUTTONS)) if (p.v[b] > .45) out.add(key);
  if (p.x < -.4) out.add('left'); if (p.x > .4) out.add('right'); if (p.y > .55) out.add('down'); return out;
}
export const sideOf = code => Object.hasOwn(LEFT, code) ? 'left' : Object.hasOwn(RIGHT, code) ? 'right' : null;

export function makeHands(host, press) {
  let slots = [null, null], cats = [], was = new Map(), missing = false;   // a slot: { kind: 'left' | 'right' | 'whole' | 'pad' | 'touch', index }
  const same = (a, b) => a && a.kind === b.kind && a.index === b.index, hold = (h, key) => { h.held.add(key); press(h, key); };
  const pads = () => controllers().map(p => { const old = was.get(p.index), v = Object.fromEntries(Object.entries(p.v).map(([k, n]) => [k, n > .5])); was.set(p.index, v); return { p, fresh: old ? Object.keys(v).filter(k => v[k] && !old[k]) : [] }; });
  const me = {
    get slots() { return slots; }, get full() { return !!slots[0] && !!slots[1]; },
    empty() { slots = [null, null]; was.clear(); }, swap() { slots.reverse(); },
    /** Joins the first free cat, or a chosen one. True if this device is new. */
    join(d, at = slots.indexOf(null)) { if (slots.some(s => same(s, d)) || at < 0) return false; slots[at] = d; return true; },
    leave(d) { slots = slots.map(s => same(s, d) ? null : s); },
    has: d => slots.some(s => same(s, d)),
    /** While joining: the buttons that were pressed on each controller since the last time. */
    news: () => pads().flatMap(({ p, fresh }) => fresh.map(button => ({ device: { kind: 'pad', index: p.index, name: p.name }, button }))),
    begin(heroes) {
      cats = heroes; const keys = slots.filter(s => s?.kind === 'left' || s?.kind === 'right');   // alone on the keyboard: all of it is yours
      heroes.forEach((h, i) => { const s = slots[i]; h.hands = keys.length === 1 && s === keys[0] ? { kind: 'whole' } : s; h.held = new Set(); }); missing = false; pads(); for (const h of heroes) h.before = null;
    },
    end() { cats = []; }, clear() { for (const h of cats) h.held.clear(); for (const h of cats) h.before = null; },
    fingers: () => slots.map((s, i) => s?.kind === 'touch' ? i : -1).filter(i => i >= 0),
    finger(i, key, on) { const h = cats[i]; if (h) on ? hold(h, key) : h.held.delete(key); },
    key(code, on) { for (const h of cats) { const key = KEYS[h.hands?.kind]?.[code]; if (key) on ? hold(h, key) : h.held.delete(key); } },
    poll() {
      const all = controllers(), lost = cats.filter(h => h.hands?.kind === 'pad' && !all.some(p => p.index === h.hands.index));
      for (const h of lost) {   // any controller nobody uses can take over
        const spare = all.find(p => !cats.some(c => c.hands?.kind === 'pad' && c.hands.index === p.index) && heldOn(p).size); if (spare) { h.hands = { kind: 'pad', index: spare.index, name: spare.name }; h.before = null; }
        else { h.held.clear(); if (!missing) { missing = true; host.toast('A controller is gone. Press a button on it, or on another one'); host.pause(); } }
      }
      if (!lost.length) missing = false;
      for (const h of cats) { const p = h.hands?.kind === 'pad' && all.find(q => q.index === h.hands.index); if (!p) continue; const now = heldOn(p); if (!h.before) { h.before = now; continue; } for (const k of now) if (!h.before.has(k)) hold(h, k); for (const k of h.before) if (!now.has(k)) h.held.delete(k); h.before = now; }
    },
    shake(h) { if (h.hands?.kind === 'pad') shake(h.hands.index, .5, .7, 110); else if (h.hands?.kind === 'touch') try { navigator.vibrate?.(15); } catch {} },
  };
  return me;
}
