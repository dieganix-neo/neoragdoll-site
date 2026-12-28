// What a macro is, without any window or Windows in it: turns a recording into
// readable steps, steps into something main.cpp can play, and checks files.
//
// A step is { k, wait, ... }, wait = milliseconds before it starts:
//   key    vk sc ext, act: tap (with hold) | down | up
//   click  button, act: tap (with hold) | down | up, x y (null = wherever the mouse is)
//   move   x y                 path  pts [[ms, x, y], ...]
//   look   pts [[ms, dx, dy]]  the mouse as a game camera sees it
//   wheel  delta side count every, x y        wait   nothing but the wait
const BUTTONS = ['Left', 'Right', 'Middle', 'Back', 'Forward'];
const MODIFIERS = new Set([16, 17, 18, 91, 92, 160, 161, 162, 163, 164, 165]);
const MAX_WAIT = 86400000;
const KEY_NAMES = {
  8: 'Backspace', 9: 'Tab', 12: 'Clear', 13: 'Enter', 16: 'Shift', 17: 'Ctrl', 18: 'Alt', 19: 'Pause', 20: 'Caps Lock', 27: 'Esc', 32: 'Space', 33: 'Page Up', 34: 'Page Down', 35: 'End', 36: 'Home',
  37: 'Left arrow', 38: 'Up arrow', 39: 'Right arrow', 40: 'Down arrow', 44: 'Print Screen', 45: 'Insert', 46: 'Delete', 91: 'Windows', 92: 'Right Windows', 93: 'Menu',
  106: 'Num *', 107: 'Num +', 109: 'Num -', 110: 'Num .', 111: 'Num /', 144: 'Num Lock', 145: 'Scroll Lock', 160: 'Shift', 161: 'Right Shift', 162: 'Ctrl', 163: 'Right Ctrl', 164: 'Alt', 165: 'Right Alt',
  173: 'Mute', 174: 'Volume down', 175: 'Volume up', 176: 'Next track', 177: 'Previous track', 178: 'Stop media', 179: 'Play / Pause', 231: 'Letter',
};
if (globalThis.neoMac) Object.assign(KEY_NAMES, { 8: 'Delete', 13: 'Return', 17: 'Control', 18: 'Option', 46: 'Forward Delete', 91: 'Command', 92: 'Right Command', 93: 'Right Command', 162: 'Control', 163: 'Right Control', 164: 'Option', 165: 'Right Option' });
let layoutKeys = {};         // symbols on this keyboard's layout, from Windows or the Mac
function keyName(vk, ext, sc) {
  if (vk === 231 && sc) return String.fromCharCode(sc);
  if (vk === 13 && ext) return 'Num Enter';
  if (KEY_NAMES[vk]) return KEY_NAMES[vk];
  if ((vk >= 48 && vk <= 57) || (vk >= 65 && vk <= 90)) return String.fromCharCode(vk);
  if (vk >= 96 && vk <= 105) return 'Num ' + (vk - 96);
  if (vk >= 112 && vk <= 135) return 'F' + (vk - 111);
  return layoutKeys[vk] || 'Key ' + vk;
}

// ---------- recording to steps ----------
// Events come as "K,ms,vk,sc,ext,down;B,ms,button,down,x,y;M,ms,x,y;L,ms,dx,dy;W,ms,delta,side,x,y",
// without x,y when only the camera was recorded.
function parseRecording(text) {
  return text.split(';').filter(Boolean).map(line => { const [type, ...n] = line.split(','); return { type, t: +n[0], v: n.slice(1).map(Number) }; });
}
const holdId = e => e.type === 'K' ? 'K' + e.v[0] + '.' + e.v[2] : 'B' + e.v[0];
const isDown = e => e.type === 'K' ? e.v[4 - 1] === 1 : e.v[1] === 1;

function tidy(events, total) {
  const held = new Map(), out = [];
  for (const e of events) {
    if (e.type === 'K' || e.type === 'B') {
      const id = holdId(e);
      if (isDown(e)) { if (held.has(id)) continue; held.set(id, e); }     // Windows repeats a held key; playing makes its own repeats
      else if (!held.delete(id)) continue;                                // was already down when recording started
    }
    out.push(e);
  }
  // Still down at the end: Ctrl of a "Ctrl+F8" stop key doesn't belong in the macro, anything else gets let go.
  for (const e of held.values()) {
    const at = out.indexOf(e), used = out.slice(at + 1).some(o => (o.type === 'K' && !MODIFIERS.has(o.v[0])) || o.type === 'B' || o.type === 'W');
    if (e.type === 'K' && MODIFIERS.has(e.v[0]) && !used) out.splice(at, 1);
    else out.push(e.type === 'K' ? { type: 'K', t: total, v: [e.v[0], e.v[1], e.v[2], 0] } : { type: 'B', t: total, v: [e.v[0], 0, ...(out.findLast(o => o.type === 'M' || (o.type === 'B' && o.v.length > 2))?.v.slice(-2) ?? [])] });
  }
  return out;
}

function fromRecording(text, total) {
  const events = tidy(parseRecording(text), total), steps = [];
  let last = 0;
  const spot = (v, i) => v.length > i + 1 ? { x: v[i], y: v[i + 1] } : { x: null, y: null };
  for (let i = 0; i < events.length; i++) {
    const e = events[i], wait = Math.max(0, e.t - last);
    last = e.t;
    if (e.type === 'M' || e.type === 'L') {
      const pts = [[0, ...e.v]];
      while (events[i + 1]?.type === e.type && events[i + 1].t - last < 150) { const n = events[++i]; pts.push([n.t - last, ...n.v]); last = n.t; }
      if (e.type === 'M' && pts.length === 1) steps.push({ k: 'move', wait, x: e.v[0], y: e.v[1] });
      else steps.push({ k: e.type === 'M' ? 'path' : 'look', wait, pts });
    } else if (e.type === 'K') {
      const [vk, sc, ext, down] = e.v, next = events[i + 1], step = { k: 'key', wait, vk, sc, ext, act: down ? 'down' : 'up', hold: 0 };
      if (down && next?.type === 'K' && holdId(next) === holdId(e)) { step.act = 'tap'; step.hold = next.t - e.t; last = next.t; i++; }
      steps.push(step);
    } else if (e.type === 'B') {
      const [button, down] = e.v, step = { k: 'click', wait, button, act: down ? 'down' : 'up', hold: 0, ...spot(e.v, 2) };
      if (down) {
        // A hand always shakes a little during a click, that doesn't make it a drag.
        let j = i + 1;
        while (events[j]?.type === 'M' && Math.hypot(events[j].v[0] - e.v[2], events[j].v[1] - e.v[3]) <= 3) j++;
        const up = events[j];
        if (up?.type === 'B' && holdId(up) === holdId(e) && (up.v.length < 4 || Math.hypot(up.v[2] - e.v[2], up.v[3] - e.v[3]) <= 3)) { step.act = 'tap'; step.hold = up.t - e.t; last = up.t; i = j; }
      }
      steps.push(step);
    } else if (e.type === 'W') {
      const start = e.t; let count = 1;
      while (events[i + 1]?.type === 'W' && events[i + 1].v[0] === e.v[0] && events[i + 1].v[1] === e.v[1] && events[i + 1].t - last < 400) { last = events[++i].t; count++; }
      steps.push({ k: 'wheel', wait, delta: e.v[0], side: e.v[1], count, every: count > 1 ? Math.round((last - start) / (count - 1)) : 0, ...spot(e.v, 2) });
    }
  }
  if (total - last > 20) steps.push({ k: 'wait', wait: total - last });
  return steps;
}

// ---------- steps to something to play ----------
function stepTime(s) {
  if (s.pts) return s.pts.reduce((n, p) => n + p[0], 0);
  if (s.k === 'wheel') return (s.count - 1) * s.every;
  return s.act === 'tap' ? s.hold : 0;
}
const duration = steps => steps.reduce((n, s) => n + s.wait + stepTime(s), 0);

// skip = keys that must not be pressed: the app's own hotkeys would stop the macro.
function toProgram(steps, { skip = [], repeatDelay = 500, repeatEvery = 33 } = {}) {
  const out = []; let t = 0;
  const at = s => s.x == null ? '' : `,${s.x},${s.y}`;
  for (const s of steps) {
    t += s.wait;
    if (s.k === 'key') {
      const key = down => { if (!skip.includes(s.vk)) out.push({ t, key: s.vk + '.' + s.ext, vk: s.vk, down, text: `K,${s.vk},${s.sc},${s.ext},${down}` }); };
      if (s.act !== 'up') key(1);
      if (s.act === 'tap') t += s.hold;
      if (s.act !== 'down') key(0);
    } else if (s.k === 'click') {
      if (s.act !== 'up') out.push({ t, text: `B,${s.button},1${at(s)}` });
      if (s.act === 'tap') t += s.hold;
      if (s.act !== 'down') out.push({ t, text: `B,${s.button},0${at(s)}` });
    } else if (s.k === 'move') out.push({ t, text: `M,${s.x},${s.y}` });
    else if (s.pts) for (const [ms, x, y] of s.pts) { t += ms; out.push({ t, text: `${s.k === 'path' ? 'M' : 'L'},${x},${y}` }); }
    else if (s.k === 'wheel') for (let i = 0; i < s.count; i++) { if (i) t += s.every; out.push({ t, text: `W,${s.delta},${s.side}${at(s)}` }); }
  }
  out.push({ t, text: 'N' });      // the end, so a wait at the end counts
  // Holding a real key makes Windows repeat it until it is let go or another key goes down. Do the same.
  const repeats = [];
  out.forEach((e, i) => {
    if (!e.down || MODIFIERS.has(e.vk)) return;
    const end = out.slice(i + 1).find(o => o.key && (o.down || o.key === e.key))?.t ?? t;
    for (let r = e.t + repeatDelay; r < end; r += repeatEvery) repeats.push({ t: Math.round(r), text: e.text });
  });
  const all = repeats.length ? [...out, ...repeats].sort((a, b) => a.t - b.t) : out;
  let last = 0;
  return all.map(e => { const line = `${e.t - last},${e.text}`; last = e.t; return line; }).join(';');
}

// Moves go, the time they took stays.
function withoutMovement(steps) {
  const out = []; let carry = 0;
  for (const s of steps) {
    if (s.k === 'move' || s.pts) carry += s.wait + stepTime(s);
    else { out.push(carry ? { ...s, wait: s.wait + carry } : s); carry = 0; }
  }
  if (carry) out.push({ k: 'wait', wait: carry });
  return out;
}

// ---------- text ----------
const showTime = ms => ms < 1000 ? `${Math.round(ms)} ms` : ms < 60000 ? `${(ms / 1000).toFixed(ms < 10000 ? 2 : 1)} s` : `${Math.floor(ms / 60000)}m ${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}s`;
function describe(s) {
  const at = s.x == null ? '' : `X ${s.x} Y ${s.y}`;
  switch (s.k) {
    case 'key': return { icon: 'key', title: { tap: 'Press ', down: 'Hold down ', up: 'Let go of ' }[s.act] + keyName(s.vk, s.ext, s.sc), detail: s.act === 'tap' && s.hold >= 250 ? `for ${showTime(s.hold)}` : '' };
    case 'click': return { icon: 'click', title: `${BUTTONS[s.button]} ${{ tap: 'click', down: 'button down', up: 'button up' }[s.act]}`, detail: at };
    case 'move': return { icon: 'move', title: 'Move mouse', detail: at };
    case 'path': { const [, x, y] = s.pts.at(-1); return { icon: 'move', title: 'Move mouse', detail: `to X ${x} Y ${y}` }; }
    case 'look': return { icon: 'look', title: 'Turn camera', detail: `for ${showTime(stepTime(s))}` };
    case 'wheel': { const n = Math.max(1, Math.round(Math.abs(s.delta) * s.count / 120)); return { icon: 'wheel', title: `Scroll ${s.side ? (s.delta > 0 ? 'right' : 'left') : s.delta > 0 ? 'up' : 'down'}`, detail: `${n} notch${n > 1 ? 'es' : ''}` }; }
    default: return { icon: 'wait', title: 'Wait', detail: showTime(s.wait) };
  }
}

// ---------- files ----------
const int = (v, min, max, or = min) => Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : or;
const coordinate = v => int(v, -99999, 99999, 0);
function cleanStep(s) {
  if (!s || typeof s !== 'object') return null;
  const wait = int(s.wait, 0, MAX_WAIT), act = ['tap', 'down', 'up'].includes(s.act) ? s.act : 'tap', hold = int(s.hold, 0, MAX_WAIT);
  const spot = Number.isFinite(s.x) && Number.isFinite(s.y) ? { x: coordinate(s.x), y: coordinate(s.y) } : { x: null, y: null };
  switch (s.k) {
    case 'key': { const vk = int(s.vk, 0, 254); return vk ? { k: 'key', wait, vk, sc: int(s.sc, 0, 65535), ext: s.ext ? 1 : 0, act, hold } : null; }
    case 'click': return { k: 'click', wait, button: int(s.button, 0, 4), act, hold, ...spot };
    case 'move': return { k: 'move', wait, x: spot.x ?? 0, y: spot.y ?? 0 };
    case 'path': case 'look': { const pts = (Array.isArray(s.pts) ? s.pts : []).filter(p => Array.isArray(p) && p.length === 3).map(p => [int(p[0], 0, MAX_WAIT), coordinate(p[1]), coordinate(p[2])]); return pts.length ? { k: s.k, wait, pts } : null; }
    case 'wheel': return { k: 'wheel', wait, delta: int(s.delta, -12000, 12000, 120) || 120, side: s.side ? 1 : 0, count: int(s.count, 1, 1000), every: int(s.every, 0, 60000), ...spot };
    case 'wait': return { k: 'wait', wait };
  }
  return null;
}
function cleanMacro(raw) {
  const loops = int(raw?.loops, 0, 999999999, 1);  // 0 = until stopped
  return {
    loops, times: loops || int(raw?.times, 1, 999999999, 1),   // times = what the box shows, also while it repeats forever
    speed: Number.isFinite(raw?.speed) ? Math.min(100, Math.max(.05, Math.round(raw.speed * 100) / 100)) : 1,
    gap: int(raw?.gap, 0, MAX_WAIT, 0),
    steps: (Array.isArray(raw?.steps) ? raw.steps : []).map(cleanStep).filter(Boolean),
  };
}
// The name is also the file's name.
function cleanName(name) {
  let n = String(name).replace(/[\\/:*?"<>|\x00-\x1f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40).replace(/[. ]+$/, '').replace(/^\.+/, '');
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(n)) n += '_';
  return n;
}
function freeName(name, taken) {
  const used = new Set(taken.map(n => n.toLowerCase()));
  if (name && !used.has(name.toLowerCase())) return name;
  const base = (name || 'Macro').replace(/ \d+$/, '');
  for (let i = name ? 2 : 1; ; i++) if (!used.has(`${base} ${i}`.toLowerCase())) return `${base} ${i}`;
}
