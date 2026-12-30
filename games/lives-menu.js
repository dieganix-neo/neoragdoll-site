// The menus of Nine Lives: the main menu, who plays, the online rooms, and the shop between the waves.
import { CATS, head, small } from '/games/tower-art.js?v=20261230031043';
import { CAPES } from '/games/tower-cape.js?v=20261230031043';
import { GUNS, gunPrice, gunAt, TOP_GUN, BUILDS, buildPrice, PERKS, perkPrice, TOP_PERK, lifePrice, TOP_LIVES, VERSION } from '/games/lives-rules.js?v=20261230031043';
import { repairPrice } from '/games/lives-sim.js?v=20261230031043';
import { gun, built, barrel, icon } from '/games/lives-art.js?v=20261230031043';
import { hands as pads, pad } from '/gamepad.js?v=20261230031043';
import { makeNet } from '/rooms-net.js?v=20261230031043';

const urls = new Map(), url = (key, make) => { let u = urls.get(key); if (!u) urls.set(key, u = make()); return u; };
const picture = (src, cls = 'pix') => { const i = new Image(); i.src = src; i.className = cls; i.alt = ''; i.draggable = false; return i; };
const catPicture = (who, look = 'open') => url(who + look, () => { const h = head(look, who), c = document.createElement('canvas'); c.width = 13; c.height = 12; c.getContext('2d').drawImage(h.right, Math.floor((13 - h.w) / 2), 12 - h.h); return c.toDataURL(); });
const gunPicture = (name, level) => url(name + level, () => gun(name, level).art.right.toDataURL());
const buildPicture = kind => url('b' + kind, () => { const b = built({ kind, level: 1 }), c = document.createElement('canvas'); c.width = b.w + (kind === 'sentry' ? 8 : 0); c.height = b.h; const g = c.getContext('2d'); g.drawImage(b.right, 0, 0); if (kind === 'sentry') g.drawImage(barrel(1).art.right, 6, 6); return c.toDataURL(); });
const NAMES = { mouse: 'Keyboard and mouse', wasd: 'WASD keys', arrows: 'Arrow keys', touch: 'Half the screen' };

export function menus(host, snd, saved, keep, game) {
  const { el, button } = host, other = who => who === 'creed' ? 'neo' : 'creed'; let screen = '', net = null, room = null, rooms = [], note = '', live = null, wanted = new URLSearchParams(location.search).get('room'), panels = new Map(), padsWere = '';
  const push = (text, cls, click) => button(text, cls, () => { snd.play('pick'); click(); }), chips = (all, now, set) => { const d = el('div', 'chips nl-chips'); d.append(...all.map(([v, name]) => { const b = push(name, '', () => set(v)); b.setAttribute('aria-pressed', v === now); return b; })); return d; };
  const show = (name, ...parts) => { screen = name; host.menu('nl ' + name, ...parts); };
  const title = () => { const d = el('div', 'nl-title'); d.append(picture(catPicture('neo')), el('h2', '', 'Nine Lives'), picture(catPicture('creed'))); return d; };
  const catButton = (who, on, click, more = '') => { const b = push('', 'nl-cat', click); b.append(picture(catPicture(who)), el('b', '', CATS[who].name), el('span', '', more || CATS[who].about)); b.setAttribute('aria-pressed', on); return b; };

  // ---------- the main menu ----------
  function home() {
    if (net && room) return lobby(); if (wanted) { const code = wanted; wanted = null; history.replaceState(null, '', location.pathname); if (/^[A-Za-z]{5}$/.test(code)) return onlineMenu(code.toUpperCase()); }
    const old = saved.solo?.wave ? 'solo' : null, pair = saved.local?.wave ? 'local' : null;
    show('main', title(), el('p', '', 'Zombies are in the park. Earn coins, buy guns and sentries, and stay alive.'),
      old && push(`Carry on alone, wave ${saved.solo.wave + 1}`, 'fill', () => resume('solo')), pair && push(`Carry on together, wave ${saved.local.wave + 1}`, old ? '' : 'fill', () => together(true)),
      push('One player', old || pair ? '' : 'fill', alone), push('Two players, one screen', '', () => together(false)), push('Play online', '', () => onlineMenu()), push('How to play', '', help));
  }
  function resume(kind, team) { const d = saved[kind]; game.begin(kind, team || d.cats.map(c => ({ id: c.id, cape: c.cape, dev: 'any' })), d); }
  function alone() { const go = who => { saved.who = who; keep(); snd.meow('trill'); game.begin('solo', [{ id: 1, who, cape: who === 'creed' ? 'teal' : 'red', dev: 'any' }]); }, row = el('div', 'nl-cats'); row.append(...['neo', 'creed'].map(w => catButton(w, w === (saved.who || 'neo'), () => go(w)))); show('who', el('h2', '', 'Who do you play?'), row, saved.solo?.wave ? el('p', '', 'This starts again from wave 1.') : null, push('Back', '', home)); }
  function help() {
    const list = (head, ...rows) => { const d = el('div', 'nl-help'); d.append(el('b', '', head), ...rows.map(([k, t]) => { const p = el('p'); p.append(el('em', '', k), ' ' + t); return p; })); return d; }, box = el('div', 'goods');
    box.append(el('p', '', 'Beat every zombie to finish a wave. Then the shop opens: guns, things to build, and upgrades for your cat. The next wave starts when every cat is ready. A boss comes every 5 waves.'), el('p', '', 'A fallen cat costs the team one life, unless a friend stands next to it for 2 seconds. You start with 3 lives and can own 9.'),
      list('Keyboard and mouse', ['WASD', 'walk'], ['Mouse', 'aim and shoot'], ['Space', 'dash through zombies'], ['Q', 'next gun, or 1 to 8'], ['R', 'reload'], ['F', 'shop'], ['E', 'put down, mend, upgrade'], ['X', 'sell'], ['G', 'ready']), list('Second player on the keyboard', ['Arrows', 'walk, shoots by itself'], ['Right Shift or /', 'dash'], ['.', 'put down, mend, upgrade'], [',', 'next gun'], ['Enter', 'shop'], ['Backspace', 'ready']),
      list('Controller', ['Left stick', 'walk'], ['Right stick', 'aim and shoot'], ['Bottom button', 'put down, mend, upgrade'], ['Right button', 'dash'], ['Top button', 'shop'], ['R1 or RB', 'next gun'], ['Arrow up', 'ready']), list('Touch', ['Left thumb', 'walk, shoots by itself'], ['Right thumb', 'aim yourself']));
    show('help', el('h2', '', 'How to play'), box, push('Back', 'fill', home));
  }

  // ---------- two at one screen ----------
  const devices = () => [...host.touch ? [['touch', NAMES.touch]] : [], ['mouse', NAMES.mouse], ['wasd', NAMES.wasd], ['arrows', NAMES.arrows], ...pads().map(p => [`pad:${p.index}`, `${p.name}${pads().length > 1 ? ' ' + (pads().indexOf(p) + 1) : ''}`])];
  const clash = (a, b) => a === b ? a !== 'touch' : a === 'mouse' && b === 'wasd' || a === 'wasd' && b === 'mouse';
  let duo = null;
  function together(old) {
    const all = pads(), touchy = host.touch && !matchMedia('(any-hover: hover)').matches; duo = { old, who: old ? saved.local.cats[0].who : saved.who || 'neo', dev: all.length > 1 ? all.slice(0, 2).map(p => 'pad:' + p.index) : all.length ? [touchy ? 'touch' : 'mouse', 'pad:' + all[0].index] : touchy ? ['touch', 'touch'] : ['wasd', 'arrows'] }; padsWere = String(all.map(p => p.index)); pair();
  }
  function pair() {
    const list = devices(), ok = duo.dev.every(d => list.some(([v]) => v === d)) && !clash(...duo.dev), rows = [0, 1].map(i => { const d = el('div', 'nl-who'), who = i ? other(duo.who) : duo.who; const n = el('div', 'nl-name'); n.append(picture(catPicture(who)), el('b', '', `Player ${i + 1}: ${CATS[who].name}`)); d.append(n, chips(list, duo.dev[i], v => { duo.dev[i] = v; if (clash(...duo.dev)) duo.dev[1 - i] = list.find(([o]) => !clash(o, v) && !(o === 'touch' && v !== 'touch'))?.[0] || duo.dev[1 - i]; pair(); })); return d; });
    const go = push(duo.old ? `Carry on, wave ${saved.local.wave + 1}` : 'Start', 'fill', () => { const whos = [duo.who, other(duo.who)]; saved.who = duo.who; keep(); snd.meow('trill'); const team = whos.map((who, i) => ({ id: i + 1, who, cape: who === 'creed' ? 'teal' : 'red', dev: duo.dev[i] })); if (duo.old) resume('local', team.map(({ id, cape, dev }, i) => ({ id, cape: saved.local.cats[i]?.cape || cape, dev }))); else game.begin('local', team); }); go.disabled = !ok;
    show('pair', el('h2', '', 'Two players'), ...rows, el('p', 'nl-small', duo.dev.some(d => d === 'wasd' || d === 'arrows' || d === 'touch') ? 'With keys or touch, cats aim and shoot by themselves. You walk, dash and build.' : 'More controllers show up here when you press a button on them.'), duo.old ? null : push('Swap cats', '', () => { duo.who = other(duo.who); pair(); }), go, push('Back', '', home));
  }

  // ---------- online ----------
  const look = () => ({ who: saved.who || 'neo' }), nameNow = () => (saved.name || '').trim();
  function connect() {
    if (net) return; net = makeNet(() => ({ name: nameNow() || undefined, look: look() }), heard, 'ninelives'); game.setNet(net); net.open();
  }
  function leave() { room = null; note = ''; net?.close(); net = null; game.setNet(null); }
  function heard(t, m) {
    if (t === 'x') return void ((m.d?.k === 's' || m.d?.k === 'c') && game.mode() !== 'guest' && game.mode() !== 'host' && room && m.f === room.host && screen === 'lobby' ? (game.join(net.id), game.hear(m.f, m.d)) : game.hear(m.f, m.d));
    if (t === 'hi') { net.send('watch', { on: true }); if (live?.code) { net.send('join', { code: live.code }); live.code = null; } if (screen === 'online') draw(); }
    if (t === 'rooms') { rooms = m.rooms; if (screen === 'online') draw(); } if (t === 'no') { note = m.why; if (screen === 'online') draw(); }
    if (t === 'off' && (screen === 'online' || screen === 'lobby') && game.mode() === 'demo') { note = 'Lost the connection. Trying again...'; if (screen === 'lobby') lobby(); else draw(); }
    if (t === 'out') { room = null; note = m.why; if (game.mode() === 'guest') game.finish('You left the room'); else if (screen === 'lobby') onlineMenu(); }
    if (t === 'room') {
      const was = room; room = m.room; if (!room) { net.send('watch', { on: true }); if (screen === 'lobby') onlineMenu(); return; } note = '';
      if (room.info?.v !== VERSION && room.host !== net.id) { note = 'That room uses another version of the game. Reload both pages.'; net.send('leave'); return; }
      if (game.mode() === 'guest') { if (was && was.host !== room.host) game.finish('The host has gone'); } else if (game.mode() === 'host') { if (room.host !== net.id) game.finish('The connection was lost'); else game.people(others()); } else if (screen === 'online' || screen === 'lobby') lobby();
    }
  }
  const others = () => room.people.filter(p => p.id !== net.id).slice(0, 3).map(p => ({ id: p.id, name: p.name, who: p.look?.who === 'creed' ? 'creed' : 'neo', away: p.away }));
  let draw = () => {};
  function onlineMenu(code) {
    live = { code }; connect(); if (code && net.on) { net.send('join', { code }); live.code = null; }
    const name = el('input'), join = el('input'), list = el('div', 'goods nl-rooms'), say = el('p', 'note'), makeOpen = push('Start a room', 'fill', () => make()), row = el('form', 'row'), go = el('button', '', 'Join'), cats = el('div', 'nl-cats small');
    name.maxLength = 16; name.placeholder = 'Your name'; name.value = saved.name || ''; name.setAttribute('aria-label', 'Your name'); name.autocomplete = 'nickname'; name.addEventListener('input', () => { saved.name = name.value; keep(); }); name.addEventListener('change', () => net?.send('me', { name: nameNow() || undefined, look: look() }));
    join.maxLength = 5; join.placeholder = 'Room code'; join.setAttribute('aria-label', 'Room code'); join.autocapitalize = 'characters'; join.autocomplete = 'off'; join.spellcheck = false; go.type = 'submit'; row.append(join, go); say.setAttribute('role', 'status');
    const me = () => net.send('me', { name: nameNow() || undefined, look: look() }); row.addEventListener('submit', e => { e.preventDefault(); if (join.value.trim().length < 5) { say.textContent = 'A code has 5 letters.'; return; } me(); net.send('join', { code: join.value }); });
    function make() { if (!net.on) { say.textContent = 'Still connecting...'; return; } me(); net.send('make', { open: saved.open !== false, info: { v: VERSION } }); }
    const pick = () => cats.replaceChildren(...['neo', 'creed'].map(w => catButton(w, w === (saved.who || 'neo'), () => { saved.who = w; keep(); me(); pick(); }))); pick();
    draw = () => { say.textContent = note || (net?.on ? '' : 'Connecting...'); makeOpen.disabled = go.disabled = !net?.on; list.replaceChildren(...rooms.filter(r => r.info?.v === VERSION).slice(0, 12).map(r => { const b = push('', 'nl-room', () => { me(); net.send('join', { code: r.code }); }); b.append(el('b', '', r.host), el('span', '', `${Math.min(4, r.n)} of 4 cats${r.racing ? ', playing' : ''}`)); b.disabled = r.n >= 4; return b; })); if (!list.children.length) list.append(el('p', '', net?.on ? 'No open rooms right now. Start one and send the code to a friend.' : '')); };
    show('online', el('h2', '', 'Play online'), name, cats, makeOpen, row, say, list, push('Back', '', () => { leave(); home(); })); draw();
  }
  function lobby() {
    if (!room) return onlineMenu(); const boss = room.host === net.id, people = el('div', 'goods nl-people'), first = el('div', 'nl-code'); first.append(el('span', '', 'Room code'), el('b', '', room.code));
    people.append(...room.people.map((p, i) => { const d = el('div', 'nl-person'); d.append(picture(catPicture(p.look?.who === 'creed' ? 'creed' : 'neo', p.away ? 'blink' : 'open')), el('b', '', p.name + (p.id === net.id ? ' (you)' : '')), el('span', '', i > 3 ? 'Watching, the game is full' : p.id === room.host ? 'Host' : p.away ? 'Away' : '')); if (boss && p.id !== net.id) d.append(push('Remove', '', () => net.send('kick', { id: p.id }))); return d; }));
    const link = push('Copy the invite link', '', async () => { const u = `https://neoragdoll.co.uk/tools/games/nine-lives?room=${room.code}`; try { await navigator.clipboard.writeText(u); link.textContent = 'Copied'; } catch { link.textContent = u; } });
    const swap = push(`You are ${CATS[look().who].name}. Change cat`, '', () => { saved.who = other(look().who); keep(); net.send('me', { look: look() }); });
    show('lobby', first, people, swap, link, boss ? chips([[true, 'Anyone can join'], [false, 'Only with the code']], room.open, v => { saved.open = v; keep(); net.send('set', { open: v }); }) : null, note ? el('p', 'note', note) : null, boss ? push('Start', 'fill', startOnline) : el('p', 'gold', room.racing ? 'Joining the game...' : 'Waiting for the host to start'), push('Leave the room', '', () => { net.send('leave'); leave(); home(); }));
  }
  function startOnline() { const team = [{ id: net.id, who: look().who, cape: look().who === 'creed' ? 'teal' : 'red', name: nameNow() || room.people.find(p => p.id === net.id)?.name || 'Host', dev: 'any' }]; for (const p of others()) team.push({ ...p, cape: game.freeCape(team, p.who), remote: true }); snd.meow('trill'); net.send('go', { wait: 1000 }); game.begin('host', team); }

  // ---------- the shop: one panel for each player at this screen ----------
  const TABS = [['guns', 'Guns'], ['build', 'Build'], ['cat', 'Cat']];
  function goods(c, tab, w) {   // [key, picture, name, about, level, top, price, what to ask, state]
    if (tab === 'guns') return Object.entries(GUNS).map(([k, g]) => { const l = c.guns[k] || 0, top = l >= TOP_GUN, next = gunAt(k, Math.min(TOP_GUN, l + 1)), now = gunAt(k, Math.max(1, l)); return { key: k, art: gunPicture(k, Math.max(1, l)), wide: true, name: g.name, about: !l ? g.about : top ? 'The best it can be' : `Damage ${Math.round(now.damage)} to ${Math.round(next.damage)}, ${now.mag} to ${next.mag} shots`, level: l, top: TOP_GUN, price: top ? null : gunPrice(k, l), say: l ? 'Upgrade' : 'Buy', ask: ['gun', k], extra: l && c.gun !== k ? ['Hold', ['equip', k]] : null, held: c.gun === k }; });
    if (tab === 'build') { const broken = w.builds.reduce((n, b) => n + repairPrice(b), 0); return [...Object.entries(BUILDS).map(([k, b]) => ({ key: k, art: buildPicture(k), name: b.name, about: b.about, price: buildPrice(k, 0), say: 'Take', ask: ['carry', k], count: w.builds.filter(q => q.kind === k).length })), { key: 'mend', art: icon('mend').right.toDataURL(), name: 'Mend everything', about: broken ? 'All that was chewed is like new' : 'Nothing is broken', price: broken || null, say: 'Mend', ask: ['mend'], none: 'Fine' }]; }
    return [...Object.entries(PERKS).map(([k, p]) => { const l = c.perks[k] || 0; return { key: k, art: icon(k).right.toDataURL(), name: p.name, about: p.about, level: l, top: TOP_PERK, price: l >= TOP_PERK ? null : perkPrice(k, l), say: 'Buy', ask: ['perk', k] }; }), { key: 'life', art: icon('life').right.toDataURL(), name: 'One more life', about: `For the whole team. You have ${w.lives}`, price: w.lives >= TOP_LIVES ? null : lifePrice(w.bought), say: 'Buy', ask: ['life'], none: 'All nine' }];
  }
  function shops(players) { for (const p of panels.values()) p.box.remove(); panels = new Map(); for (const p of players) { const box = el('div', `glass nl-shop ${players.length > 1 ? p.index ? 'half right' : 'half left' : ''}`); box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Shop'); game.input.layer.append(box); panels.set(p.id, { p, box, tab: 'guns', at: 0, was: '' }); } }
  function showShop(p, open) { const s = panels.get(p.id); if (!s || s.box.hidden === !open) return; s.box.hidden = !open; s.was = ''; if (open) { snd.play('cards'); s.at = 0; paint(s); } else if (pad.on || !host.touch) document.activeElement?.blur?.(); }
  function paint(s) {
    const c = game.cat(s.p.id), w = game.world(); if (!c || s.box.hidden) return; const key = JSON.stringify([s.tab, c.coins, c.guns, c.gun, c.perks, w.lives, w.bought, w.builds.length, w.builds.reduce((n, b) => n + repairPrice(b), 0), s.p.last]); if (key === s.was) return mark(s); s.was = key; const list = s.box.querySelector('.goods'), y = list?.scrollTop || 0;
    const top = el('div', 'nl-top'); top.append(picture(catPicture(c.who)), el('h2', '', `Before wave ${w.wave + 1}`)); const purse = el('p', 'nl-purse'); purse.append(picture(small.coin[0].right.toDataURL(), 'pix tiny'), ' ' + c.coins.toLocaleString('en-GB')); top.append(purse);
    const tabs = el('div', 'chips tabs'); for (const [t, name] of TABS) { const b = button(name, '', () => { snd.play('pick'); s.tab = t; s.at = 0; s.top = 0; paint(s); }); b.setAttribute('aria-pressed', t === s.tab); tabs.append(b); }
    const rows = el('div', 'goods'); s.items = goods(c, s.tab, w); s.rows = s.items.map((g, i) => {
      const d = el('div', 'good' + (g.held ? ' held' : '')), what = el('div', 'what'), acts = el('div', 'acts'); d.append(picture(g.art, 'pix' + (g.wide ? ' gunpic' : ''))); what.append(el('b', '', g.name + (g.count ? ` (${g.count})` : '')), el('span', '', g.about)); if (g.top) { const pips = el('div', 'pips'); for (let j = 0; j < g.top; j++) pips.append(el('i', j < g.level ? 'on' : '')); what.append(pips); }
      if (g.price === null) acts.append(el('span', 'state', g.none || 'Full')); else { const b = button('', 'buy' + (c.coins < g.price ? ' poor' : ''), () => { s.at = i; ask(s, g); }, `${g.say} ${g.name}, ${g.price} coins`); b.append(picture(small.coin[0].right.toDataURL(), 'pix tiny'), g.price.toLocaleString('en-GB')); acts.append(b); }
      if (g.extra) acts.append(button(g.extra[0], 'hold', () => { game.ask(s.p, ...g.extra[1]); s.was = ''; })); d.append(what, acts); d.addEventListener('click', e => { if (!e.target.closest('button')) { s.at = i; if (g.extra) game.ask(s.p, ...g.extra[1]); mark(s); } }); return d;
    });
    rows.append(...s.rows); const foot = el('div', 'go'); foot.append(button('Look around', '', () => game.does.shop(s.p)), s.ready = button('Ready', 'fill', () => game.does.ready(s.p))); s.box.replaceChildren(top, tabs, rows, foot); rows.scrollTop = y; mark(s);
  }
  function mark(s) { const on = !!(s.p.last !== 'touch' && (s.p.dev !== 'any' && s.p.dev !== 'mouse' || s.p.last === 'pad' || s.keyed)); s.rows?.forEach((r, i) => r.classList.toggle('cur', on && i === s.at)); s.ready?.classList.toggle('cur', on && s.at >= s.items.length); }
  function ask(s, g) { const no = game.ask(s.p, ...g.ask); if (g.ask[0] === 'carry' && !no) { s.p.shop = false; showShop(s.p, false); snd.play('pick'); } s.was = ''; paint(s); }
  // Keys and controllers in the shop
  function steer(p) {
    const s = panels.get(p.id); if (!s || !p.steps?.length) return; for (const n of p.steps) { if (s.box.hidden) return; s.keyed = true; const last = s.items.length;
      if (n === 'up' || n === 'down') { s.at = (s.at + (n === 'up' ? last : 1)) % (last + 1); mark(s); (s.rows[s.at] || s.ready).scrollIntoView({ block: 'nearest' }); snd.play('tick'); } else if (n === 'left' || n === 'right' || n === 'back' || n === 'next') { const i = TABS.findIndex(([t]) => t === s.tab); s.tab = TABS[(i + (n === 'left' || n === 'back' ? 2 : 1)) % 3][0]; s.at = 0; snd.play('pick'); paint(s); s.box.querySelector('.goods').scrollTop = 0; }
      else if (n === 'go') { const g = s.items[s.at]; if (!g) game.does.ready(p); else if (g.price !== null) ask(s, g); else if (g.extra) game.ask(p, ...g.extra[1]); } else if (n === 'close') game.does.shop(p); else if (n === 'ready') game.does.ready(p); }
  }

  return {
    home, shops, showShop, steer, closeShops() { for (const s of panels.values()) { s.box.hidden = true; s.p.shop = false; } }, online: () => room,
    live(playing) { for (const s of panels.values()) if (!s.box.hidden) paint(s); if (!playing && screen === 'pair' && host.cover.querySelector('.nl-who')) { const now = String(pads().map(p => p.index)); if (now !== padsWere) { padsWere = now; const all = pads(); if (all.length === 1) duo.dev[1] = 'pad:' + all[0].index; if (all.length > 1) duo.dev = all.slice(0, 2).map(p => 'pad:' + p.index); pair(); } } },
  };
}
export { CAPES };
