// The rooms themselves. No Cloudflare in here, so the tests run it in Node. It knows nothing about any game:
// "info" (a room's settings), "look" (a player's) and "x" messages are passed on as they are.
//
// They say: hi {game, name, look, key?}  me {name?, look?}  watch {on}  make {open, info}  join {code}  leave
//           set {open?, info?}, go {wait, d?}, end, kick {id}: only the host    x {d}: to the others    ping {c}
// We say:   hi {id, key}  rooms {rooms}  room {room}  out {why}  no {why}  go {at, racers, d}  x {f, d}  pong {c, s}
export const MOST = 8, AWAY = 20e3, HAND = 30e3, KEEP = 180e3;
const PEOPLE = 400, PER_IP = 16, LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';   // no I or O, which look like digits
const SWEARS = /fuck|shit|cunt|nigg|fagg|bitch|whore|slut|rapist|wank|penis|hitler/;
const pick = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const small = (o, most) => o && typeof o === 'object' && !Array.isArray(o) && JSON.stringify(o).length <= most;
export function cleanName(raw) {
  const name = typeof raw === 'string' ? raw.normalize('NFC').replace(/\s+/g, ' ').trim() : '';
  const plain = name.toLowerCase().replace(/[013457]/g, d => ({ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' })[d]).replace(/[^\p{L}]/gu, '');
  return /^[\p{L}\p{N}][\p{L}\p{N} _.-]{0,15}$/u.test(name) && !SWEARS.test(plain) ? name : null;
}

export class Rooms {
  constructor(now = Date.now) { this.now = now; this.people = new Map(); this.rooms = new Map(); this.lines = new Set(); this.tries = new Map(); this.next = 1; this.told = 0; }

  connect(wire, ip = '') {
    if (this.lines.size >= PEOPLE || [...this.lines].filter(l => l.ip === ip).length >= PER_IP) return null;
    const line = { ip, wire, p: null, left: 90, at: this.now(), since: this.now() }; this.lines.add(line);
    line.say = m => wire.send(typeof m === 'string' ? m : JSON.stringify(m));
    line.lost = () => { this.lines.delete(line); if (line.p?.line === line) { line.p.line = null; line.p.gone = this.now(); this.show(line.p.room); } };
    line.drop = () => { line.lost(); wire.close(); };
    line.hear = raw => {
      const now = this.now(); line.left = Math.min(90, line.left + (now - line.at) * .04); line.at = now;   // 40 messages a second
      if (--line.left < 0 || typeof raw !== 'string' || raw.length > 1500) return line.drop();
      let m; try { m = JSON.parse(raw); } catch { return; }
      if (!m || typeof m !== 'object') return;
      if (m.t === 'ping') return line.say({ t: 'pong', c: Number(m.c) || 0, s: now });
      if (m.t === 'hi') return line.p || this.hi(line, m);
      if (line.p && Object.hasOwn(SAYS, m.t)) SAYS[m.t].call(this, line.p, m);
    };
    return line;
  }
  // Someone new, or someone back with the key we gave them, who gets their seat back
  hi(line, m) {
    let p = typeof m.key === 'string' && [...this.people.values()].find(q => q.key === m.key);
    if (p) { const old = p.line; p.line = line; p.gone = 0; if (old) { old.p = null; old.drop(); } }
    else { if (typeof m.game !== 'string' || !/^[a-z]{1,16}$/.test(m.game)) return; p = { id: this.next++, key: crypto.randomUUID(), game: m.game, name: `Guest ${10 + pick(90)}`, look: {}, room: null, watch: false, gone: 0, line }; this.people.set(p.id, p); }
    line.p = p; this.dress(p, m); line.say({ t: 'hi', id: p.id, key: p.key }); if (p.room) this.show(p.room); else line.say({ t: 'room', room: null });
  }
  dress(p, m) { if (m.name !== undefined) p.name = cleanName(m.name) || p.name; if (small(m.look, 200)) p.look = m.look; }
  tell(room, m, not) { const s = JSON.stringify(m); for (const p of room.people) if (p !== not) p.line?.say(s); }
  view(room) { return { code: room.code, open: room.open, info: room.info, host: room.host.id, racing: room.racing, most: MOST, people: room.people.map(p => ({ id: p.id, name: p.name, look: p.look, ...(p.line ? {} : { away: true }) })) }; }
  show(room) { if (!room) return; this.tell(room, { t: 'room', room: this.view(room) }); this.list(room.game); }
  // The open rooms, to everyone looking at the list
  list(game, only) {
    const rooms = [...this.rooms.values()].filter(r => r.game === game && r.open && r.people.some(p => p.line)).sort((a, b) => a.racing - b.racing || b.made - a.made).slice(0, 60).map(r => ({ code: r.code, host: r.host.name, n: r.people.length, most: MOST, info: r.info, racing: r.racing }));
    const s = JSON.stringify({ t: 'rooms', rooms }); if (only) return only.line?.say(s);
    for (const p of this.people.values()) if (p.watch && p.game === game && !p.room) p.line?.say(s);
  }
  enter(p, room) { this.leave(p); room.people.push(p); p.room = room; p.watch = false; this.show(room); }
  leave(p) {
    const room = p.room; if (!room) return; p.room = null; room.people = room.people.filter(q => q !== p);
    if (!room.people.length) { this.rooms.delete(room.code); return this.list(room.game); }
    if (room.host === p) room.host = room.people.find(q => q.line) || room.people[0];
    this.rest(room); this.show(room);
  }
  rest(room) { if (room.racing && !room.people.some(p => room.racers.includes(p.id))) room.racing = false; }
  sweep() {
    const now = this.now(); this.tries.clear();
    for (const l of [...this.lines]) if (now - l.at > AWAY) l.drop();   // the page says something every few seconds
    for (const p of [...this.people.values()]) if (!p.line && now - p.gone > (p.room ? KEEP : AWAY)) { this.leave(p); this.people.delete(p.id); }
    for (const r of this.rooms.values()) if (!r.host.line && now - r.host.gone > HAND) { const q = r.people.find(q => q.line); if (q) { r.host = q; this.show(r); } }
  }
}

const mine = p => p.room?.host === p && p.room;
const SAYS = {
  me(p, m) { this.dress(p, m); this.show(p.room); },
  watch(p, m) { p.watch = !!m.on; if (p.watch) this.list(p.game, p); },
  make(p, m) {
    if (!small(m.info, 300)) return; this.leave(p);
    let code; do code = Array.from({ length: 5 }, () => LETTERS[pick(LETTERS.length)]).join(''); while (this.rooms.has(code) || SWEARS.test(code.toLowerCase()));
    const room = { code, game: p.game, open: m.open === true, info: m.info, host: p, people: [], racing: false, racers: [], made: this.now() }; this.rooms.set(code, room); this.enter(p, room);
  },
  join(p, m) {
    const no = why => p.line.say({ t: 'no', why }), tried = this.tries.get(p.line.ip) || 0; if (tried > 8) return no('Too many tries. Wait a few seconds.');
    const room = this.rooms.get(String(m.code).toUpperCase().replace(/[^A-Z]/g, ''));
    if (!room || room.game !== p.game) { this.tries.set(p.line.ip, tried + 1); return no('No room has that code. It may have closed.'); }
    if (room === p.room) return this.show(room); if (room.people.length >= MOST) return no('That room is full.');
    this.enter(p, room);
  },
  leave(p) { this.leave(p); },
  set(p, m) { const r = mine(p); if (!r || r.racing) return; if (typeof m.open === 'boolean') r.open = m.open; if (small(m.info, 300)) r.info = m.info; this.show(r); },
  go(p, m) {
    const r = mine(p); if (!r || r.racing) return; const who = r.people.filter(q => q.line).map(q => q.id); if (who.length < 2) return;
    for (let i = who.length - 1; i > 0; i--) { const j = pick(i + 1); [who[i], who[j]] = [who[j], who[i]]; }   // the grid is a draw
    r.racing = true; r.racers = who; this.show(r); this.tell(r, { t: 'go', at: this.now() + Math.min(15000, Math.max(1000, Number(m.wait) || 5000)), racers: who, info: r.info });
  },
  end(p) { const r = mine(p); if (r?.racing) { r.racing = false; this.show(r); } },
  kick(p, m) { const r = mine(p), q = r && r.people.find(q => q.id === m.id); if (q && q !== p) { this.leave(q); q.line?.say({ t: 'out', why: 'The host took you out of the room.' }); } },
  x(p, m) { if (p.room) this.tell(p.room, { t: 'x', f: p.id, d: m.d }, p); },
};
