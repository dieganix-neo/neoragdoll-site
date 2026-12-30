// The menus around the climb: the main menu, two players (one screen or online), the shop between floors and the
// screens for waiting. What they do is in `act` (caped-cat.js); this file only shows and asks.
import { camp, img, icon, catPicture } from '/games/tower-camp.js?v=20261230031525';
import { CATS } from '/games/tower-art.js?v=20261230031525';
import { sideOf } from '/games/tower-hands.js?v=20261230031525';
import { cleanCode } from '/games/tower-link.js?v=20261230031525';
import { hints } from '/gamepad.js?v=20261230031525';

export function menus(host, snd, saved, act) {
  const { el, button } = host, { hands, link } = act; let now = '', every = null, message = null;
  const invite = cleanCode(new URLSearchParams(location.search).get('join') || ''); let invited = invite.length === 5 ? invite : '';
  const show = (name, cls, ...parts) => { now = name; every = null; host.menu(cls, ...parts); }, stairs = f => () => { snd.play('stairs'); f(); };
  const heading = (t, p) => { const d = el('div', 'title'); d.append(el('h2', '', t)); if (p) d.append(el('p', '', p)); return d; }, stack = (...all) => { const d = el('div', 'stack'); d.append(...all.filter(Boolean)); return d; }, side = (...all) => { const d = el('div', 'go'); d.append(...all.filter(Boolean)); return d; };
  const back = (to, text = 'Back') => { const go = () => { snd.play('pick'); to(); }; host.back(go); return button(text, '', go); };

  // ---------- the main menu ----------
  function title() {
    if (link.room) return lobby(); act.scene();
    const logo = el('h2', 'logo'), pick = el('div', 'who'), old = saved.run; logo.append(el('small', '', 'Tower of the'), ' ', el('span', '', 'Caped Cat'));
    for (const [id, k] of Object.entries(CATS)) { const b = button('', '', () => { act.pick(id); snd.play('pick'); snd.meow('mip'); for (const c of pick.children) c.setAttribute('aria-pressed', c === b); }, `Play as ${k.name}`); b.append(img(catPicture(id), 'pix face'), el('span', '', k.name)); b.setAttribute('aria-pressed', saved.who === id); pick.append(b); }
    const best = [saved.best > 1 && `Best floor: ${saved.best}`, saved.duoBest > 1 && `with two cats: ${saved.duoBest}`].filter(Boolean).join(', ');
    const play = button(old ? 'New climb' : 'Play', old ? '' : 'fill', stairs(() => { saved.run = null; act.begin(null); })), on = old && button(`Carry on: floor ${old.floor}`, 'fill', stairs(() => act.begin(old)));
    show('title', 'camp title-screen', logo, pick, stack(on, play, button('Two players', '', two), button('Upgrades', '', () => shop()), side(button('Controls', '', controls), button('Scores', '', () => host.scores()))), best ? el('p', 'note', best) : null); host.enter(on || play);
  }
  const bothCats = { pick: who => act.pick(who), says: ['Playing', 'Play'] };
  function shop() {
    snd.play('pick'); if (link.room) return camp.shop(host, snd, saved, act.actor, { who: link.cat, heading: 'Upgrades', about: `For ${CATS[link.cat].name}`, go: [back(lobby, 'Back to the room')] }), now = 'shop';
    const old = saved.run; now = 'shop'; every = null;
    camp.shop(host, snd, saved, act.actor, { who: saved.who, ...bothCats, heading: 'Upgrades', about: 'Coins and levels are for both cats', go: [button(old ? `Carry on: floor ${old.floor}` : 'Play', 'fill', stairs(() => act.begin(old || null))), back(title, 'Main menu')] });
  }
  function controls() {
    snd.play('pick'); const table = el('div', 'keys-list'), list = host.touch ? [['◀ ▶', 'Move'], ['▼', 'Down through planks'], ['Arrow up', 'Jump'], ['Sword', 'Attack'], ['Bow', 'Shoot'], ['Fast arrow', 'Dash']] : [['A D or ◀ ▶', 'Move'], ['Space, W or ▲', 'Jump'], ['J or click', 'Attack'], ['K or right click', 'Shoot'], ['Shift', 'Dash'], ['S or ▼', 'Down through planks'], ['P', 'Pause']];
    for (const [k, t] of list) table.append(el('b', '', k), el('span', '', t));
    show('controls', 'camp', heading('Controls'), table, el('p', '', 'In the air, hold down and attack to dive onto a monster. Hit an arrow or a bone to send it back.'), hints([[['stick'], 'Move'], ['a', 'Jump'], ['x', 'Attack'], [['y', 'rt'], 'Shoot'], ['b', 'Dash']]), el('p', '', 'Two cats: stand next to a friend who is down to get him up again.'), side(back(title)));
  }

  // ---------- two players ----------
  function two() { snd.play('pick'); act.scene(); show('two', 'camp', heading('Two players', 'Neo and Creed climb together'), stack(button('On this screen', 'fill', join), button('Online with a friend', '', online)), el('p', 'note', 'More monsters, and each cat picks his own cards. If one falls, the other can get him up.'), side(back(title))); }

  // On this screen: everybody presses a button on what he wants to play with
  function join() {
    snd.play('pick'); hands.empty(); const slots = el('div', 'slots'), go = el('div', 'go'), canTouch = host.touch; let began = performance.now();
    const names = { left: 'A S D W', right: 'Arrow keys', touch: 'On the screen' }, enoughRoom = () => innerWidth >= 800 && innerWidth > innerHeight * .6;
    const start = old => stairs(() => { if (hands.full) act.begin(old, true); });
    function draw() {
      slots.replaceChildren(...Object.entries(CATS).map(([id, k], i) => {
        const s = hands.slots[i], d = el('div', 'slot' + (s ? ' on' : '')); d.append(img(catPicture(id), 'pix face'), el('b', '', k.name), el('span', '', s ? names[s.kind] || s.name : 'Press a button to join'));
        if (s?.kind === 'left') d.append(el('span', 'small', 'F attack, G shoot, Shift dash')); if (s?.kind === 'right') d.append(el('span', 'small', 'K attack, L shoot, right Shift dash'));
        if (s) d.append(button('Leave', '', () => { hands.leave(s); draw(); })); else if (canTouch && (enoughRoom() || !hands.slots.some(q => q?.kind === 'touch'))) d.append(button('Use the screen', '', () => { hands.join({ kind: 'touch', index: i }, i); snd.play('buy'); draw(); })); return d;
      }));
      const old = saved.duo, ok = hands.full, a = old && button(`Carry on: floor ${old.floor}`, 'fill', start(old)), b = button(old ? 'New climb' : 'Start', old ? '' : 'fill', start(null)); if (a) a.disabled = !ok; b.disabled = !ok;
      go.replaceChildren(...[a, b, button('Swap', '', () => { hands.swap(); draw(); }, 'Swap the cats'), leave].filter(Boolean));
    }
    const leave = button('Back', '', () => { hands.empty(); two(); });
    host.back(() => leave.click()); show('join', 'camp', heading('Who plays with what?'), slots, el('p', 'note', 'Controllers: press any button. One keyboard for two: A S D W with F and G, and the arrow keys with K and L.'), go); draw();
    const enter = device => { if (hands.has(device)) { if (hands.full && performance.now() - began > 500) (saved.duo ? start(saved.duo) : start(null))(); return; } if (hands.join(device)) { began = performance.now(); snd.play('buy'); snd.meow('mip'); draw(); } };
    host.listen(code => { if (code === 'Escape') return leave.click(); if (code === 'Enter' && hands.full) return go.querySelector('.fill').click(); const kind = sideOf(code); if (kind) enter({ kind }); });
    every = () => { for (const { device, button: b } of hands.news()) if (b === 'b') { if (hands.has(device)) { hands.leave(device); draw(); } else return leave.click(); } else if (b !== 'view') enter(device); };
  }

  // Online: a room with a code
  function online(problem = '') {
    if (typeof problem !== 'string') problem = ''; snd.play('pick'); act.scene(); const form = el('form', 'save'), row = el('div', 'row'), code = el('input', 'code'), go = el('button', '', 'Join'), say = el('p', 'note', problem); go.type = 'submit'; say.setAttribute('role', 'status');
    Object.assign(code, { maxLength: 5, placeholder: 'Code', autocomplete: 'off', spellcheck: false, autocapitalize: 'characters' }); code.setAttribute('aria-label', 'The code of the room'); row.append(code, go); form.append(row);
    form.addEventListener('submit', e => { e.preventDefault(); const c = cleanCode(code.value); if (c.length < 5) { say.textContent = 'A code has five letters.'; return; } connect('Looking for the room...', () => link.join(c)); });
    show('online', 'camp', heading('Online', 'Play with a friend anywhere'), stack(button(`Make a room as ${CATS[saved.who].name}`, 'fill', () => connect('Making a room...', () => link.make(saved.who)))), el('p', 'note', 'Or type the code your friend sent you. You get the other cat.'), form, say, side(back(two)));
  }
  function connect(text, how) { show('connect', 'camp', heading('Online', text), side(back(() => { link.leave(); online(); }, 'Cancel'))); const mine = performance.now(); connect.at = mine; how(); setTimeout(() => { if (now === 'connect' && connect.at === mine) { link.leave(); online('The server can’t be reached. Check your internet and try again.'); } }, 12000); }
  const address = () => `${location.origin}${location.pathname}?join=${link.room.code}`;
  function lobby() {
    act.scene(); const friend = link.friend, mine = link.cat, other = mine === 'neo' ? 'creed' : 'neo', slots = el('div', 'slots');
    for (const [id, text, on] of [[mine, 'You', true], [other, friend ? friend.away ? 'Lost the connection' : 'Your friend is here' : 'Waiting for your friend', !!friend]]) { const d = el('div', 'slot' + (on ? ' on' : '')); d.append(img(catPicture(id), 'pix face'), el('b', '', CATS[id].name), el('span', '', text)); slots.append(d); }
    const code = el('p', 'big code', link.room.code), copy = button('Copy the link', '', async () => { try { await navigator.clipboard.writeText(address()); host.toast('Copied. Send it to your friend'); } catch { host.toast(address()); } }), share = host.touch && navigator.share ? button('Send the link', '', () => navigator.share({ title: 'Caped Cat', text: 'Climb the tower with me', url: address() }).catch(() => {})) : null;
    const start = link.boss ? button('Start', 'fill', stairs(() => { if (link.friend && !link.friend.away) act.startOnline(); })) : null; if (start) start.disabled = !friend || friend.away;
    show('lobby', 'camp', heading('Your room', friend ? link.boss ? 'Everyone is here' : `${CATS[other].name} starts the climb` : 'Send your friend this code or the link'), code, friend ? null : side(share, copy), slots, stack(start, button('Upgrades', '', () => shop())), side(back(() => { link.leave(); title(); }, 'Leave the room'))); if (start && !start.disabled) host.enter(start);
  }

  // ---------- in a climb ----------
  function between(floor) {
    const here = act.team() === 'here', on = act.team() === 'online', who = act.me().who; let whose = who; now = 'between'; every = null;
    camp.shop(host, snd, saved, act.actor, { who: whose, ...here ? { pick() {}, says: ['Chosen', 'Choose'] } : {}, heading: 'Upgrades', about: here ? 'Weapons, capes and armour: choose a cat first' : `Before floor ${floor}`, go: [button(on ? 'Ready' : `Up to floor ${floor}`, 'fill', stairs(act.ready))] });
  }
  function waitFor() { show('wait', '', el('h2', '', 'Ready'), el('p', '', 'Waiting for your friend to pick and buy...'), side(button('Main menu', '', () => { link.leave(); host.again(); }))); }
  function halt(text, alone) { message = el('p', '', text); show('halt', '', el('h2', '', 'Just a moment'), message, stack(button('Go on alone', 'fill', alone), button('Main menu', '', () => { link.leave(); host.again(); }))); }

  return {
    title, between, waitFor, halt, say(text) { if (now === 'halt' && message.textContent !== text) message.textContent = text; },
    /** Something changed in the room. */
    changed() { if (now === 'shop' || now === 'over') return; if (link.room) { if (['connect', 'lobby', 'title', 'online', 'two'].includes(now)) lobby(); } },
    home(after) {
      if (link.room) return lobby(); if (invited) { const c = invited; invited = ''; history.replaceState(null, '', location.pathname); act.scene(); return connect('Looking for the room...', () => link.join(c)); }
      if (after === 'solo') return shop(); if (after === 'here' && hands.full) return shop(); title();
    },
    tick() { every?.(); },
  };
}
