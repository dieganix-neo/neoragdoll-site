// Racing other people: the list of rooms, the room itself, and what the cars tell each other.
// Every player drives their own car and says where it is a dozen times a second. main.js draws the others.
import { TRACKS } from '/racing/track.js?v=20261229021028';
import { tidy, tell } from '/racing/weather.js?v=20261229021028';
import { tidyLook } from '/racing/garage.js?v=20261229021028';
import { makeNet, awake } from '/racing/net.js?v=20261229021028';

const EVERY = 80, LATE = 60;   // ms between two messages about the car; seconds to finish after the winner
const near = info => ({ track: Object.hasOwn(TRACKS, info?.track) ? info.track : 'pine', laps: [1, 3, 5, 10].includes(info?.laps) ? info.laps : 3, rules: tidy(info?.rules), seed: Number.isInteger(info?.seed) ? Math.abs(info.seed) % 1e4 : 1 });
export function makeOnline(g) {
  const { el, button, seg, line, head, menu, saved, save, note, PAINTS } = g;
  let room = null, rooms = null, list = null, fill = null, joining = '', sent = 0, first = 0, called = false;
  const who = () => ({ name: saved.name || '', look: g.look() });
  const net = makeNet(who, (t, m) => HEAR[t]?.(m));
  const isHost = () => room?.host === net.id, person = id => room?.people.find(p => p.id === id);
  const paint = p => tidyLook(p?.look).hex || PAINTS[p?.look?.paint] || PAINTS[p?.id % PAINTS.length] || PAINTS[0];

  const HEAR = {
    hi() { if (joining) net.send('join', { code: joining }); else if (!room && list) net.send('watch', { on: true }); },
    off() { if (room) note('Connection lost. Trying again...'); fill?.(); list?.(); },
    rooms(m) { rooms = m.rooms; list?.(); },
    no(m) { note(m.why); if (joining) { joining = ''; if (!room) api.lobby(); } },
    out(m) { room = null; back(m.why); },
    room(m) {
      const had = room; room = m.room && { ...m.room, info: near(m.room.info) }; if (room) joining = '';
      if (!room) { if (had) back('Your place in the room is gone.'); else if (!joining && !list) api.lobby(); return; }
      const race = g.race;
      if (race) { for (const c of g.cars) if (c.id !== net.id && !person(c.id) && !c.left) { c.left = c.gone = true; if (!c.done) note(`${c.name} left the race`); } g.refresh(); if (!room.racing && !race.final) { race.final = true; g.finish(); } return; }
      enter(!had || had.code !== room.code);
    },
    go(m) { fill = list = null; first = 0; called = false; sent = 0; g.begin('race', { at: m.at, info: near(m.info), racers: m.racers.map(id => ({ id, name: person(id)?.name || 'Guest', k: paint(person(id)), look: tidyLook(person(id)?.look) })) }); },
    x(m) {
      const c = g.race && g.cars.find(c => c.id === m.f), d = m.d; if (!c || c === g.me || !Array.isArray(d) || d.length !== 12 || !d.every(Number.isFinite) || c.net && d[0] <= c.net.ms) return;
      const [ms, x, z, y, h, vx, vz, spin, steer, far, bits, done] = d; c.net = { ms, x, z, y, h, vx, vz, spin, steer, far, slide: !!(bits & 1), boost: !!(bits & 2), brake: bits & 4 ? 1 : 0, gas: bits & 8 ? 1 : 0, air: !!(bits & 16) };
      if (done > 0 && !c.done) { c.done = done; if (c.name && !g.me.done) note(`${c.name} finished. ${LATE} seconds left!`); g.refresh(); }
    },
  };
  function back(why) { fill = null; joining = ''; g.home(api.lobby).then(() => why && note(why)); }

  // Behind the room you see the track it races on, so that is ready when the race starts
  async function enter(fresh) { if (fill && !fresh && saved.track === room.info.track) return fill(); list = null; if (saved.track !== room.info.track || g.state !== 'menu') { saved.track = room.info.track; fill = null; await g.home(roomBox); } else roomBox(); }
  function nameLine() {
    const i = el('input', 'text'); i.maxLength = 16; i.placeholder = 'Your name'; i.autocomplete = 'nickname'; i.spellcheck = false; i.setAttribute('aria-label', 'Your name'); i.value = saved.name || '';
    i.addEventListener('change', () => { saved.name = i.value.trim(); save(); if (saved.name) net.send('me', { name: saved.name }); }); i.addEventListener('keydown', e => { if (e.key === 'Enter') i.blur(); }); return line('Name', i);
  }
  const quit = () => { net.close(); room = null; rooms = null; list = fill = null; joining = ''; g.home(); };
  const words = i => `${TRACKS[i.track].name}, ${i.laps} lap${i.laps > 1 ? 's' : ''}`, sort = i => tell(i.rules, i.track === 'aurora'), LAPS = [[1, '1'], [3, '3'], [5, '5'], [10, '10']];

  function make() {
    let open = true; const info = { track: saved.track, laps: saved.laps, rules: tidy(saved.rules), seed: Math.floor(Math.random() * 1e4) }, hint = el('p', 'hint'), say = () => { hint.textContent = open ? 'Everyone sees your room in the list and can join.' : 'Your room stays off the list. Only people with your code or link can join.'; }; say(); list = () => {};
    menu('home', head('Make a room', api.lobby), line('Join', seg([[true, 'Anyone'], [false, 'Invite only']], open, v => { open = v; say(); })), hint, line('Track', seg(Object.entries(TRACKS).map(([k, d]) => [k, d.name]), info.track, v => { info.track = v; })), line('Laps', seg(LAPS, info.laps, v => { info.laps = v; })), button('Make the room', 'go', () => net.on ? net.send('make', { open, info }) : note('Still connecting. Try again in a moment.')));
    g.leave(api.lobby);
  }
  const link = () => `${location.hostname === 'localhost' ? location.origin : 'https://neoragdoll.co.uk'}/race/${room.code}`;
  async function copy() { try { await navigator.clipboard.writeText(link()); note('Link copied. Anyone who opens it lands in this room.'); } catch { note(`Couldn’t copy it. Send this: ${link()}`); } }
  async function share() { try { await navigator.share({ title: 'NEO Racing', text: 'Race me on NEO Racing', url: link() }); } catch (e) { if (e.name !== 'AbortError') copy(); } }
  function roomBox() {
    if (!room) return api.lobby(); list = null;
    const top = head('', () => { net.send('leave'); room = null; back(); }), code = el('div', 'code'), people = el('ul', 'people'), rules = el('div', 'fine rules'), foot = el('div', 'fine'), count = el('p', 'hint'); let was = '';
    const url = el('p', 'hint link'); code.append(el('b'), button('Copy link', 'quiet', copy), ...(g.touching && navigator.share ? [button('Share', 'quiet', share)] : [])); top.lastChild.setAttribute('aria-label', 'Leave the room');
    menu('home', top, code, url, count, people, nameLine(), line('Paint', g.paints(() => net.send('me', { look: g.look() }))), rules, foot); g.leave(null);
    fill = () => {
      if (!room || !people.isConnected) return; const host = isHost(), here = room.people.filter(p => !p.away).length;
      g.show(room.info.rules); top.firstChild.textContent = host ? 'Your room' : `${person(room.host)?.name || 'A'}’s room`; code.firstChild.textContent = room.code; url.textContent = link().replace('https://', ''); count.textContent = `${room.open ? 'Anyone can join' : 'Invite only'}, ${room.people.length} of ${room.most} here`;
      people.replaceChildren(...room.people.map(p => { const li = el('li', p.id === net.id ? 'me' : ''); li.style.setProperty('--k', paint(p)); li.append(el('b', '', p.name), el('span', '', p.away ? 'Away' : p.id === room.host ? 'Host' : p.id === net.id ? 'You' : '')); if (host && p.id !== net.id) { const b = button('', 'sq', () => net.send('kick', { id: p.id }), `Take ${p.name} out`); b.innerHTML = g.shut; li.append(b); } return li; }));
      const now = JSON.stringify([host, room.info, room.open, room.racing, here > 1, net.on]); if (now === was) return; was = now;
      const set = (k, v) => net.send('set', { info: { ...room.info, [k]: v } });
      rules.replaceChildren(...(host && !room.racing ? [line('Track', seg(Object.entries(TRACKS).map(([k, d]) => [k, d.name]), room.info.track, v => set('track', v))), line('Laps', seg(LAPS, room.info.laps, v => set('laps', v))), line('Rules', button(sort(room.info), 'quiet', () => g.rulesBox(room.info.rules, r => set('rules', r), roomBox, true))), line('Join', seg([[true, 'Anyone'], [false, 'Invite only']], room.open, v => net.send('set', { open: v })))] : [el('p', 'mid', words(room.info)), el('p', 'mid hint', sort(room.info))]));
      const go = button(here > 1 ? 'Start the race' : 'Waiting for players', 'go', () => { net.send('set', { info: { ...room.info, seed: Math.floor(Math.random() * 1e4) } }); net.send('go', { wait: 5000 }); }); go.disabled = here < 2;
      foot.replaceChildren(!net.on ? el('p', 'mid hint', 'Connecting...') : room.racing ? el('p', 'mid hint', 'A race is on. You’re in the next one.') : host ? go : el('p', 'mid hint', `Waiting for ${person(room.host)?.name || 'the host'} to start`), ...(room.racing && host ? [button('End that race', 'quiet', () => net.send('end'))] : []));
    }; fill();
  }

  const api = {
    up: null, net, get room() { return room; }, isHost,
    // Is the server there? Without it the game doesn't offer online racing.
    async check() { api.up = await awake(); return api.up; },
    start(code) { joining = code; list = null; menu('home', head('Online', quit), el('p', 'mid hint', 'Joining the room...')); g.leave(quit); net.open(); },
    lobby() {
      fill = null; if (room) return roomBox();
      const rows = el('div', 'rows rooms'), form = el('form', 'save'), input = el('input', 'text'), join = el('button', 'quiet', 'Join'); input.maxLength = 5; input.placeholder = 'Code'; input.autocapitalize = 'characters'; input.autocomplete = 'off'; input.spellcheck = false; input.setAttribute('aria-label', 'Room code'); join.type = 'submit'; form.append(input, join);
      form.addEventListener('submit', e => { e.preventDefault(); const c = input.value.trim(); if (c) net.on ? net.send('join', { code: c }) : note('Still connecting. Try again in a moment.'); });
      menu('home', head('Online rooms', quit), nameLine(), rows, line('Have a code?', form), button('Make a room', 'go', make)); g.leave(quit);
      list = () => {
        if (!rows.isConnected) return; if (!net.on || !rooms) return rows.replaceChildren(el('p', 'mid hint', api.up === false ? 'The room server can’t be reached. Check your internet. Still trying...' : 'Connecting...'));
        if (!rooms.length) return rows.replaceChildren(el('p', 'mid hint', 'No open rooms right now. Make one and invite someone.'));
        rows.replaceChildren(...rooms.map(r => { const b = button('', '', () => net.send('join', { code: r.code })), i = near(r.info); b.append(el('b', '', `${r.host}’s room`), el('span', '', `${r.n}/${r.most}`), el('i', '', words(i) + (sort(i) === 'Dry' ? '' : `, ${sort(i).toLowerCase()}`)), el('i', '', r.racing ? 'Racing now' : r.n >= r.most ? 'Full' : 'Waiting')); b.disabled = r.n >= r.most; return b; }));
      }; list(); if (!net.on) api.check().then(() => list?.()); net.open(); net.send('watch', { on: true });
    },
    // Every frame of a race
    tick(ms, now) {
      const c = g.me; if (ms > 0 && now - sent > (c.done ? 250 : EVERY) && net.waiting < 4000) {
        sent = now; const r = (v, k) => Math.round(v * k) / k;
        net.send('x', { d: [Math.round(ms), r(c.x, 100), r(c.z, 100), r(c.y, 100), r(c.h, 1e3), r(c.vx, 100), r(c.vz, 100), r(c.spin, 1e3), r(c.steer, 100), r(c.far, 100), (c.slide ? 1 : 0) | (c.boosting ? 2 : 0) | (c.brake > .1 ? 4 : 0) | (c.gas > .1 ? 8 : 0) | (c.air ? 16 : 0), Math.round(c.done || 0)] });
      }
      const still = g.cars.filter(c => !c.done && !c.left); if (!first && g.cars.some(c => c.done)) first = now;
      if (first && isHost() && !g.race.final && !called && (!still.length || now - first > LATE * 1000)) { called = true; net.send('end'); setTimeout(() => { called = false; }, 3000); }
    },
    stop: quit,
    leave() { net.send('leave'); room = null; back(); }, end() { net.send('end'); },
  };
  return api;
}
