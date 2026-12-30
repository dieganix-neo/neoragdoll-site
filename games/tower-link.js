// Two cats, two screens. The line goes through the rooms server (rooms-server/, game name `capedcat`): a room for
// two with a code of five letters. The one who made the room chose his cat; the other gets the other one.
// About 20 times a second each side sends where his cat is and what happened since (`e`, a list of [name, ...]).
import { makeNet } from '/rooms-net.js?v=20261230032022';

export const MODES = ['walk', 'ready', 'lunge', 'leap', 'flee', 'rest', 'swoop', 'air', 'tired', 'slam', 'aim', 'charge', 'dizzy', 'sweep', 'cast', 'flat', 'spit', 'suck', 'blow'];
const MOST = 1350;   // the server hangs up on a message over 1,500 letters
/** Events in groups that fit in a message; the last group goes together with the state if there is room. */
export function parcels(events, state) {
  const out = []; let now = [], size = 0; for (const e of events) { const n = JSON.stringify(e).length + 1; if (now.length && size + n > MOST) { out.push({ e: now }); now = []; size = 0; } now.push(e); size += n; }
  if (state && JSON.stringify(state).length + size <= MOST) out.push(now.length ? { ...state, e: now } : state); else { if (now.length) out.push({ e: now }); if (state) out.push(state); } return out;
}
export const cleanCode = s => String(s).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);

/** on: { look() what my cat wears, hear(d), change() the room changed, out(why) } */
export function makeLink(on) {
  let room = null, want = null, events = [];
  const net = makeNet(() => ({ look: on.look() }), (t, m) => HEAR[t]?.(m), 'capedcat');
  const ask = () => { if (!want) return; if (want.join) net.send('join', { code: want.join }); else net.send('make', { open: false, info: { cat: want.make } }); };
  const open = w => { want = w; events = []; if (net.on) ask(); else net.open(); };
  const HEAR = {
    hi: ask, off() { on.change(); }, no(m) { link.leave(); on.out(m.why); },
    out() { const full = room && room.people.findIndex(p => p.id === net.id) > 1; link.leave(); on.out(full ? 'That room already has two cats.' : 'The room was closed.'); },
    room({ room: r }) {
      if (!r) { if (room && !want) { link.leave(); on.out('The room has closed.'); } return; }
      if (want && (want.join ? r.code !== want.join : r.host !== net.id)) return; want = null; room = r;
      if (link.boss) for (const p of r.people.filter(p => p.id !== net.id).slice(1)) net.send('kick', { id: p.id });   // two cats, no more
      if (r.people.findIndex(p => p.id === net.id) < 2 || link.boss) on.change();
    },
    x({ f, d }) { if (room && d && typeof d === 'object' && f === link.friend?.id) on.hear(d); },
  };
  const link = {
    get on() { return net.on; }, get room() { return room; }, get busy() { return !!want; }, get boss() { return !!room && room.host === net.id; }, get friend() { return room?.people.find(p => p.id !== net.id) || null; },
    get cat() { if (!room) return null; const first = room.info?.cat === 'creed' ? 'creed' : 'neo'; return link.boss ? first : first === 'neo' ? 'creed' : 'neo'; },
    make: cat => open({ make: cat }), join(code) { open({ join: cleanCode(code) }); }, leave() { if (net.on) net.send('leave'); net.close(); room = null; want = null; events = []; },
    look() { if (room) net.send('me', { look: on.look() }); },
    tell(e) { if (room && events.length < 500) events.push(e); }, flush() { link.send(null); },
    send(state) { if (!net.on || !room) return; if (net.waiting > 6000) state = null; const all = parcels(events, state); events = []; for (const d of all) net.send('x', { d }); },
  };
  return link;
}
