// The live world map: buttons, lists and names around the 3D view in world-map-view.js.
// Everything live comes from the NEO Map mod (neo-map/) on whichever computer hosts the server.
const dialog = document.getElementById('worldmap-dialog');
const openBtn = document.getElementById('worldmap-open');
const root = document.getElementById('worldmap-root');

const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const API = (LOCAL && new URLSearchParams(location.search).get('api')) || 'https://mcbridge.neoragdoll.co.uk/map';
const FILES = { 'items.webp': '/server/items.webp', 'items.json': '/server/items.json', 'held.json': '/world-map/items.json?v=26.4-3', 'held.png': '/world-map/items.png?v=26.4-3', worker: dialog?.dataset.worker };
const files = name => FILES[name] || `/world-map/${name}?v=26.4-3`;   // change the number when the files change
const DIMS = [['overworld', 'Overworld'], ['the_nether', 'Nether'], ['the_end', 'End']];
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

const icon = d => `<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const HTML = `
<div class="wm-app">
  <aside class="wm-panel" aria-label="Who and what is in the world">
    <section class="panel trim turf"><h3>World</h3>
    <p class="wm-status" role="status"><i></i><span>Connecting…</span></p>
    <div class="seg" role="radiogroup" aria-label="Dimension">${DIMS.map(([id, label]) => `<button role="radio" data-dim="${id}" aria-checked="${id === 'overworld'}">${label}</button>`).join('')}</div>
    <form class="wm-go"><input type="text" aria-label="Go to a player, a mob or coordinates" placeholder="Player, mob or x z" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go"><button class="go">Go</button></form></section>
    <section class="panel" data-c="gold"><h3>Players <output data-count="players"></output></h3>
    <div class="wm-list" data-list="players"></div></section>
    <section class="panel" data-c="pink"><h3>Mobs <output data-count="mobs"></output></h3>
    <div class="wm-list" data-list="mobs"></div></section>
    <section class="panel wm-checks" data-c="cyan"><h3>Show</h3>
      <label><input type="checkbox" data-show="names" checked>Player names</label>
      <label><input type="checkbox" data-show="mobs" checked>Mobs</label>
      <label><input type="checkbox" data-show="items" checked>Dropped items</label>
      <label><input type="checkbox" data-show="day">Always daytime</label>
    </section>
  </aside>
  <div class="wm-stage">
    <canvas class="wm-canvas" tabindex="0" aria-label="The Minecraft world seen from above. Drag to move, scroll or pinch to zoom."></canvas>
    <div class="wm-names" aria-hidden="true"></div>
    <button class="wm-toggle" type="button" aria-expanded="false">${icon('M4 7h16M4 12h16M4 17h10')}<span>Players and mobs</span></button>
    <p class="wm-place"></p>
    <div class="wm-wet" hidden></div>
    <i class="wm-cross" hidden></i>
    <div class="wm-hud" role="img" hidden></div>
    <div class="wm-card" hidden></div>
    <section class="wm-bag" hidden aria-label="Inventory"><header><h3></h3><button class="wm-x" type="button" aria-label="Close inventory">${icon('M6 6l12 12M18 6 6 18')}</button></header><p class="wm-about"></p></section>
    <div class="wm-chat"></div>
    <div class="wm-tools">
      <button type="button" data-do="north" aria-label="Turn back to north"><svg aria-hidden="true" width="30" height="30" viewBox="0 0 30 30"><path d="M15 3l5 12H10z" fill="#ff3346"/><path d="M15 27l-5-12h10z" fill="#fff"/></svg></button>
      <button type="button" data-do="top" aria-label="Look straight down">${icon('M12 3v13M6.5 11 12 16.5 17.5 11M4 21h16')}</button>
      <button type="button" data-do="fly" aria-pressed="false" aria-label="Fly">${icon('M3 11.5 21 4l-6.5 17-3-7.5z')}<span>Fly</span></button>
      <button type="button" data-do="in" aria-label="Zoom in">${icon('M12 5v14M5 12h14')}</button>
      <button type="button" data-do="out" aria-label="Zoom out">${icon('M5 12h14')}</button>
    </div>
    <div class="wm-stick" hidden aria-hidden="true"><i></i></div>
    <div class="wm-lift" hidden><button type="button" data-lift="1" aria-label="Fly up">${icon('M6 15l6-6 6 6')}</button><button type="button" data-lift="-1" aria-label="Fly down">${icon('M6 9l6 6 6-6')}</button></div>
    <div class="wm-message"><div class="wm-spin"></div><p>Loading the world…</p></div>
  </div>
</div>`;

let view, code, $, running = false, opening = 0;
let live = { boot: '', since: 0, tiles: 0 }, info = null, players = [], clock = 0, clockAt = 0, asleep = false, online = false;
let picked = null, following = false, show = { names: true, day: false }, glide = null, pollTimer, pollStop, lastInput = 0, listAt = 0, labels = new Map();
let dim = 'overworld', nextOf = {}, line = null, bag = null, bagOpen = false;
let chat = null;
let full = false, mini = false, wasMini = false, crossing = false;   // the player's view over the whole screen, and its bar made small

// ---------- opening and closing ----------
async function open() {
  if (dialog.open) return;
  dialog.showModal();
  root.innerHTML = HTML;
  $ = s => root.querySelector(s);
  const mine = ++opening;
  wire();
  try {
    const [viewCode, mobCode, hudCode] = await Promise.all([import('/world-map-view.js?v=20270102020456'), import('/world-map-mobs.js?v=20270102020456'), import('/world-map-hud.js?v=20270102020456')]);
    if (mine !== opening) return;
    code = { ...viewCode, ...mobCode, ...hudCode };
    view = new code.WorldView($('.wm-canvas'), API, files);
    view.onlost = () => message('The picture stopped. Close the map and open it again.', false);
    view.onicons = () => { listAt = 0; };
    window.neoWorldMap = { view, link, ride, state: () => ({ players, clock, online, dim, picked, following, bag }) };
    await view.load();
    if (mine !== opening) return;
    controls();
    import('/world-map-chat.js?v=20270102020456').then(c => { if (mine === opening) chat = c.startChat($('.wm-chat'), { players: () => players.map(p => p.name) }); }).catch(() => {});
    running = true;
    requestAnimationFrame(frame);
    const q = new URLSearchParams(location.pathname.startsWith('/tools/world-map') ? location.search : '');
    if (DIMS.some(([id]) => id === q.get('dim'))) dim = q.get('dim'); else dim = 'overworld';
    await enter(q.has('x') && q.has('z') ? { x: +q.get('x') || 0, z: +q.get('z') || 0, zoom: +q.get('zoom') || 0, turn: +q.get('turn') || 0, tilt: +q.get('tilt') || 58 } : null);
    if (mine === opening && q.get('player')) await visit(q.get('player'), q.get('view'));
  } catch (e) {
    if (mine === opening) message(`The map couldn't start: ${e.message}`, false);
  }
}

function shut() {
  opening++;
  running = false;
  fullScreen(false);
  mini = false;
  chat?.close();
  chat = null;
  clearTimeout(pollTimer);
  pollStop?.abort();
  hangUp();
  removeEventListener('keydown', onKey, true);
  removeEventListener('keyup', onKeyUp, true);
  view?.close();
  view = null;
  picked = null; following = false; bag = null; bagOpen = false; info = null; players = []; live = { boot: '', since: 0, tiles: 0 }; labels.clear(); keys.clear(); online = false;
  delete window.neoWorldMap;
  root.innerHTML = '';
}

function message(text, busy = true) {
  const m = $('.wm-message');
  if (!m) return;   // the map was closed meanwhile
  m.hidden = !text;
  m.querySelector('p').textContent = text || '';
  m.querySelector('.wm-spin').hidden = !busy;
}

function link() {
  const u = new URL('/tools/world-map', location.origin), c = view?.fly || view?.camera;
  const who = view?.ride && players.find(p => p.id === picked);
  if (who) {
    u.searchParams.set('player', who.name);
    u.searchParams.set('view', view.ride);
  } else if (c) {
    if (dim !== 'overworld') u.searchParams.set('dim', dim);
    u.searchParams.set('x', Math.round(c.x));
    u.searchParams.set('z', Math.round(c.z));
    if (!view.fly) {
      u.searchParams.set('zoom', Math.round(c.distance));
      if (Math.round(c.yaw) % 360) u.searchParams.set('turn', Math.round(c.yaw) % 360);
      u.searchParams.set('tilt', Math.round(c.pitch));
    }
  }
  return u.href;
}

// ---------- talking to the server ----------
async function ask(path) {
  pollStop = new AbortController();
  const timer = setTimeout(() => pollStop?.abort(), 15000);
  try {
    const r = await fetch(API + path, { signal: pollStop.signal, cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    return await r.json();
  } finally { clearTimeout(timer); }
}

/** Goes to a dimension, and to a place in it if one is given. */
async function enter(place) {
  const mine = opening, wanted = dim;
  clearTimeout(pollTimer);
  pollStop?.abort();
  hangUp();
  for (const b of root.querySelectorAll('[data-dim]')) b.setAttribute('aria-checked', b.dataset.dim === dim);
  root.dataset.dim = dim;   // the colours follow the dimension
  pick(null);
  live = { boot: '', since: 0, tiles: 0 };
  let first = !info;
  info = null;
  message(first ? 'Loading the world…' : `Going to the ${DIMS.find(d => d[0] === dim)[1]}…`);
  let next;
  try {
    next = await ask(`/info?dim=${dim}`);
  } catch {
    if (mine !== opening || wanted !== dim) return;
    offline();
    pollTimer = setTimeout(() => enter(place), 6000);
    return;
  }
  if (mine !== opening || wanted !== dim) return;
  info = next;
  view.go(dim, info.sky);
  view.canDeep = !!info.eyes;
  view.regions(info.regions);
  live.boot = info.boot;
  const c = view.camera;
  const start = place || (dim === info.spawnDim ? info : middle(info.regions));
  c.x = start.x; c.z = start.z; c.y = dim === 'overworld' ? 70 : dim === 'the_nether' ? 45 : 60;
  if (view.fly) stopFlying();
  c.yaw = place?.turn || 0; c.pitch = clamp(place?.tilt || 58, 12, 89.5);
  c.distance = place?.zoom ? clamp(place.zoom, 8, 6000) : 900;
  glide = place?.zoom ? null : { distance: 190, k: 2.2 };
  if (!info.regions.length) message('Nobody has been here yet, so there is nothing to show.', false);
  else message('');
  if (info.stream) listen(!place && first); else await poll(!place && first);
}

// ---------- the open line: the server tells everything the moment it happens ----------
function hangUp() {
  if (!line) return;
  line.source.close();
  clearInterval(line.timer);
  line = null;
}

function listen(jump) {
  hangUp();
  clearTimeout(pollTimer);
  const f = view.focus || view.camera, wide = view.small ? 288 : 352, began = performance.now();
  const l = line = { id: 0, every: 50, x: Math.round(f.x), z: Math.round(f.z), watch: view.eyes?.id || 0, heard: began, asked: began, quick: Infinity, late: 0, hidden: 0 };
  l.source = new EventSource(`${API}/stream?dim=${dim}&x=${l.x}&z=${l.z}&r=${wide}&watch=${l.watch}`);
  const again = after => {
    if (line !== l) return;
    hangUp();
    pollTimer = setTimeout(() => listen(), after);
  };
  const lost = () => {   // one lost line can be the network: only the second in a row means the server is off
    if (line !== l) return;
    if (++losses > 1) offline();
    again(losses > 1 ? 5000 : 1000);
  };
  l.source.onerror = lost;
  l.source.onmessage = e => {
    if (line !== l) return;
    const m = JSON.parse(e.data), now = performance.now();
    l.heard = now;
    if (m.all) {
      l.id = m.id;
      l.every = view.everyEye = m.every;
      if (m.boot !== live.boot) {   // the server started again, maybe on the other computer: look at everything afresh
        hangUp();
        info = info || {};
        pollTimer = setTimeout(() => enter({ x: view.camera.x, z: view.camera.z }), 0);
        return;
      }
      online = true; misses = losses = 0;
      if (live.tiles && live.tiles !== m.tiles) for (const p of [...view.near.values(), ...view.far.values()]) p.wanted = true;   // missed something meanwhile
    }
    // A connection that can't keep up falls behind more and more: start over from now.
    const trip = Date.now() - m.t;
    l.quick = Math.min(l.quick, trip);
    l.late = trip > l.quick + 1500 ? l.late + 1 : 0;
    if (l.late > 20) return again(200);
    if (m.tiles !== undefined) live.tiles = m.tiles;
    if (m.clock !== undefined) { clock = m.clock; clockAt = now; asleep = m.asleep; status(); }
    if (m.players) players = m.players;
    else for (const [id, x, y, z] of m.moves || []) {
      const p = players.find(p => p.id === id);
      if (p) { p.x = x; p.y = y; p.z = z; }
    }
    view.told(m, l.every * 1.3 + 25, Math.max(l.every, 100) * 1.3 + 25);
    if (m.near?.length || m.far?.length || m.deep?.length) view.changed(m.near || [], m.far || [], m.deep || []);
    if (m.bag && m.bag.id === picked) { bag = m.bag; pockets(); }
    if (m.players) through();
    if (m.all && jump === true && players.length) {
      const p = players.find(p => p.dim === dim);
      if (p) { view.camera.x = p.x; view.camera.z = p.z; pick(p.id, true); }
    }
  };
  l.timer = setInterval(() => {
    const now = performance.now(), f = view.focus || view.camera, x = Math.round(f.x), z = Math.round(f.z);
    l.hidden = document.hidden ? l.hidden + 1 : 0;
    if (l.hidden > 100) {   // nobody looks: let the server rest
      hangUp();
      const back = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', back); if (view && !line) listen(); };
      document.addEventListener('visibilitychange', back);
      return;
    }
    if (now - l.heard > 6000) return lost();
    const watch = view.eyes?.id || 0;
    if (l.id && now > l.asked + 200 && (Math.hypot(x - l.x, z - l.z) > 12 || watch !== l.watch)) {
      l.x = x; l.z = z; l.watch = watch; l.asked = now;
      fetch(`${API}/look?id=${l.id}&x=${x}&z=${z}&r=${wide}&watch=${watch}`, { cache: 'no-store' }).catch(() => {});
    }
  }, 100);
}

function middle(regions) {
  if (!regions.length) return { x: 0, z: 0 };
  if (regions.some(([x, z]) => (x === 0 || x === -1) && (z === 0 || z === -1))) return { x: 0, z: 0 };
  const [x, z] = regions[0];
  return { x: x * 512 + 256, z: z * 512 + 256 };
}

let misses = 0, losses = 0;
function offline() {
  online = false;
  if (++misses === 2 && view) { players = []; pick(null); view.setMobs([], [], [...view.mobs.keys()], []); listAt = 0; }
  status('The Minecraft server is off', 'off');
  if (!info) message('The Minecraft server is off right now. The map opens by itself when it’s back.', true);
}

async function poll(jump) {
  const mine = opening, wanted = dim, f = view.focus || view.camera;
  clearTimeout(pollTimer);
  if (document.hidden) { pollTimer = setTimeout(poll, 1000); return; }
  const began = performance.now();
  try {
    const m = await ask(`/live?dim=${dim}&x=${Math.round(f.x)}&z=${Math.round(f.z)}&r=${view.small ? 288 : 416}&boot=${live.boot}&since=${live.since}&tiles=${live.tiles}`);
    if (mine !== opening || wanted !== dim) return;
    if (m.boot !== live.boot && live.since) {   // the server started again, maybe on the other computer: look at everything afresh
      info = info || {};
      pollTimer = setTimeout(() => enter({ x: view.camera.x, z: view.camera.z }), 0);
      return;
    }
    online = true; misses = 0;
    live = { boot: m.boot, since: m.seq, tiles: m.tiles };
    players = m.players;
    clock = m.clock; clockAt = performance.now();
    asleep = m.asleep;
    view.setMobs(m.all, m.mobs, m.gone, m.players);
    if (m.near.length || m.far.length) view.changed(m.near, m.far);
    status();
    if (jump === true && players.length) {
      const p = players.find(p => p.dim === dim);
      if (p) { view.camera.x = p.x; view.camera.z = p.z; pick(p.id, true); }
    }
  } catch {
    if (mine !== opening || wanted !== dim) return;
    offline();
  }
  pollTimer = setTimeout(poll, online ? Math.max(200, 1000 - (performance.now() - began)) : 5000);
}

function status(text, kind = 'on') {
  if (!text) {
    const t = Math.floor((clock + 6000) % 24000), day = Math.floor(clock / 24000) + 1;
    text = `Live · Day ${day}, ${String(Math.floor(t / 1000)).padStart(2, '0')}:${String(Math.floor(t % 1000 * 0.06)).padStart(2, '0')}`;
  }
  const s = $('.wm-status');
  s.dataset.kind = kind;
  const span = s.querySelector('span');
  if (span.textContent !== text) span.textContent = text;
}

// ---------- lists ----------
function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function portrait(m, size = 30) {
  const c = document.createElement('canvas');
  c.width = c.height = size * 2;
  c.className = 'wm-face';
  const x = c.getContext('2d');
  if (m.player) {
    const own = view.skin(m.player.skin).image, skin = own || view.mobSheet, [ox, oy] = own ? [0, 0] : view.mobData.textures['player/wide/steve'];
    x.imageSmoothingEnabled = false;
    x.drawImage(skin, ox + 8, oy + 8, 8, 8, 4, 4, size * 2 - 8, size * 2 - 8);
    x.drawImage(skin, ox + 40, oy + 8, 8, 8, 0, 0, size * 2, size * 2);
  } else {
    const at = view.icon(m);
    if (at) x.drawImage(view.iconCanvas, at[0] * 1024, at[1] * 1024, 64, 64, 0, 0, size * 2, size * 2);
  }
  return c;
}

function lists() {
  const box = $('[data-list="players"]'), mobsBox = $('[data-list="mobs"]');
  const people = players.map(p => ({ player: p, type: 'player' }));
  $('[data-count="players"]').textContent = players.length || '';
  const rows = people.map(m => {
    const p = m.player, b = el('button', 'wm-row');
    b.type = 'button';
    b.append(portrait(m));
    const t = el('span', 'wm-who', p.name);
    t.append(el('small', '', p.dim === dim ? `${Math.round(p.x)}, ${Math.round(p.y)}, ${Math.round(p.z)}` : `In the ${DIMS.find(d => d[0] === p.dim)?.[1] || p.dim}`));
    b.append(t, hearts(p.hp));
    b.setAttribute('aria-pressed', picked === p.id);
    b.onclick = async () => { closePanel(); await goTo(p); };
    return b;
  });
  if (!rows.length) rows.push(el('p', 'wm-none', online ? 'Nobody is online. Mobs only show up around players, so the world is quiet.' : ''));
  replace(box, rows);

  const kinds = new Map();
  let total = 0;
  for (const m of view.mobs.values()) {
    if (m.player || m.type === 'item') continue;
    if (code.groupOf(m.type) === 'thing') continue;
    total++;
    const k = kinds.get(m.type);
    if (k) k.n++; else kinds.set(m.type, { n: 1, m });
  }
  $('[data-count="mobs"]').textContent = total ? total.toLocaleString() : '';
  const list = [...kinds].sort((a, b) => (code.groupOf(a[0]) === 'hostile') - (code.groupOf(b[0]) === 'hostile') || b[1].n - a[1].n || a[0].localeCompare(b[0]));
  replace(mobsBox, list.map(([type, { n, m }]) => {
    const b = el('button', 'wm-row' + (code.groupOf(type) === 'hostile' ? ' is-hostile' : ''));
    b.type = 'button';
    b.append(portrait({ type, more: m.more }), el('span', 'wm-who', code.nameOf(type)), el('span', 'wm-n', n.toLocaleString()));
    b.title = 'Go to the next one';
    b.onclick = () => { closePanel(); nextMob(type); };
    return b;
  }));
}

/** Only touches the page when something really changed, so a finger on a button never loses it. */
function replace(box, rows) {
  const key = rows.map(r => r.textContent + r.getAttribute('aria-pressed')).join('|') + view.iconCount + [...view.skins.values()].filter(s => s.image).length;
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  const at = [...box.children].indexOf(document.activeElement);
  box.replaceChildren(...rows);
  if (at >= 0) box.children[at]?.focus({ preventScroll: true });
}

function hearts(hp) {
  const h = el('span', 'wm-hp');
  h.innerHTML = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="#ff3346"><path d="M12 21C5 15.5 2 12 2 8a5 5 0 0 1 10-1.5A5 5 0 0 1 22 8c0 4-3 7.5-10 13z"/></svg>';
  h.append(String(Math.ceil(hp / 2 * 2) / 2));
  h.setAttribute('aria-label', `${hp / 2} hearts`);
  return h;
}

async function goTo(p) {
  if (p.dim !== dim) {
    dim = p.dim;
    await enter({ x: p.x, z: p.z });
  }
  pick(p.id, true);
}

function nextMob(type) {
  const f = view.camera, all = [...view.mobs.values()].filter(m => m.type === type).sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z));
  if (!all.length) return false;
  let tried = nextOf[type] ||= new Set(), m = all.find(m => !tried.has(m.id));
  if (!m) { tried.clear(); m = all[0]; }
  tried.add(m.id);
  pick(m.id, true);
  return true;
}

/** Finds someone by name as soon as the server has told who is there. For links. */
async function visit(name, mode) {
  const mine = opening;
  for (let i = 0; i < 80 && !players.length; i++) await new Promise(done => setTimeout(done, 100));
  const p = mine === opening && players.find(p => p.name.toLowerCase() === name.toLowerCase());
  if (mine !== opening) return;
  if (!p) return hint(`${name} is not online right now.`);
  await goTo(p);
  if (mode === 'first' || mode === 'third') ride(mode);
}

/** Whoever the camera is with went through a portal: go along. */
function through() {
  const p = following && players.find(p => p.id === picked);
  if (!p || p.dim === dim) return;
  const mode = view.ride, open = bagOpen;
  crossing = true;
  goTo(p).finally(() => { crossing = false; if (full && picked !== p.id) fullScreen(false); }).then(() => { if (picked !== p.id) return; if (mode) ride(mode); if (open) { bagOpen = true; pockets(); } });
}

/** Puts the camera with the chosen player: 'first' in their eyes, 'third' behind them, null back to the map. */
function ride(mode) {
  if (!picked || !view.eyes) return;
  if (mode) { following = true; glide = null; if (view.fly) stopFlying(); }
  view.ride = mode;
  if (!mode) { glide = { distance: 34, pitch: 42, k: 3 }; fullScreen(false); mini = false; }
  lastInput = performance.now();
  root.querySelector('.wm-app').classList.toggle('is-riding', !!mode);
  $('.wm-cross').hidden = mode !== 'first';
  card();
  pockets();
}

/** The player's view over the whole screen, in 16:9. Where a page can't have the screen (iPhone) it fills the window. */
function fullScreen(on) {
  if (on === full || on && !view?.ride) return;
  full = on;
  if (on) wasMini = mini;
  mini = on || wasMini;
  const app = root.querySelector('.wm-app');
  app.classList.toggle('is-full', on);
  if (on) {
    const asked = (app.requestFullscreen || app.webkitRequestFullscreen)?.call(app, { navigationUI: 'hide' });
    Promise.resolve(asked).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
    if (innerHeight > innerWidth) hint('Turn your device sideways for a larger picture.');
  } else if (document.fullscreenElement || document.webkitFullscreenElement) {
    Promise.resolve((document.exitFullscreen || document.webkitExitFullscreen).call(document)).catch(() => {});
  }
  if (view) { card(); pockets(); }
}
/** Left with Escape or the browser's own button. */
const onFull = () => { if (full && !(document.fullscreenElement || document.webkitFullscreenElement)) fullScreen(false); };

/** The hotbar and the inventory of the chosen player. */
function pockets() {
  const hud = $('.wm-hud'), box = $('.wm-bag'), m = bag && bag.id === picked && view.mobs.get(picked), stage = $('.wm-stage');
  const bar = $('.wm-card').hidden || mini && view.ride ? 0 : $('.wm-card').offsetHeight + 10;
  stage.style.setProperty('--card', `${bar}px`);
  hud.hidden = !m || bagOpen;
  box.hidden = !(m && bagOpen);
  if (m) {
    const wide = stage.clientWidth;
    code.drawHud(hud, bag, code.fit((wide - 20) / (bag.items.off ? 242 : 182), full ? Math.max(1, stage.clientHeight / 240) : Math.min(view.ride ? 3 : 2, Math.max(1, stage.clientHeight / 160))), view.items, !!m.player?.left);
    if (bagOpen) {
      box.querySelector('h3').textContent = `${m.player.name}’s inventory`;
      code.drawBag(box, bag, code.fit(Math.min((wide - 38) / 176, (stage.clientHeight - bar - 135) / 166), full ? 5 : 3), view.items, () => view.figure(m), view.skin(m.player.skin).image ? 1 : 0);
    }
  }
  stage.style.setProperty('--hud', `${m && !hud.hidden ? hud.offsetHeight + 10 : 0}px`);
}

/** Chooses a mob or player, and follows it if asked. */
function pick(id, follow = false) {
  if (id !== picked) {
    if (view.ride) { view.ride = null; if (id === null) glide = { distance: 34, pitch: 42, k: 3 }; }
    root.querySelector('.wm-app').classList.remove('is-riding');
    $('.wm-cross').hidden = true;
    bag = null;
    bagOpen = false;
    if (!crossing) { fullScreen(false); mini = false; }
  }
  picked = id;
  view.closely(players.some(p => p.id === id) ? id : null);
  following = !!id && follow;
  if (following) {
    if (view.fly) stopFlying();
    if (view.camera.distance > 60) glide = { distance: 34, pitch: 42, k: 3 };
  }
  listAt = 0;
  card();
  pockets();
}

function card() {
  const box = $('.wm-card'), m = picked && view.mobs.get(picked);
  if (picked && !m && !players.some(p => p.id === picked && (p.dim === dim || following))) return pick(null);
  box.hidden = !m;
  if (!m) { box.dataset.id = ''; return; }
  const more = m.more || {}, p = m.player, key = `${m.id}|${following}|${p && view.skin(p.skin).image ? 1 : 0}|${view.ride}|${bagOpen}|${!!bag}|${mini}|${full}`;
  if (box.dataset.id !== key) {
    box.dataset.id = key;
    const text = el('div', 'wm-cardtext');
    text.append(el('strong', '', p ? p.name : more.name || code.nameOf(m.type === 'item' ? more.kind : m.type)), el('span', 'wm-facts'), el('span', 'wm-at'));
    const x = el('button', 'wm-x'), ways = el('div', 'wm-ways');
    const way = (label, on, go) => { const b = el('button', on ? 'is-on' : ''); b.innerHTML = label; b.type = 'button'; b.setAttribute('aria-pressed', on); b.onclick = go; ways.append(b); };
    x.type = 'button';
    if (p) {
      way('Follow', following && !view.ride, () => { if (view.ride) ride(null); else pick(m.id, !following); });
      way('<b>Third person</b><b aria-label="Third person">3rd</b>', view.ride === 'third', () => ride(view.ride === 'third' ? null : 'third'));
      way('<b>First person</b><b aria-label="First person">1st</b>', view.ride === 'first', () => ride(view.ride === 'first' ? null : 'first'));
      if (bag) way('Inventory', bagOpen, () => showBag(!bagOpen));
    } else way(following ? 'Stop following' : 'Follow', true, () => pick(m.id, !following));
    box.classList.toggle('is-player', !!p);
    const small = mini && !!view.ride, tool = (label, path, go) => { const b = el('button', 'wm-x'); b.type = 'button'; b.innerHTML = icon(path); b.title = label; b.setAttribute('aria-label', label); b.onclick = go; return b; };
    const screenful = view.ride && tool(full ? 'Leave full screen (F)' : 'Full screen (F)', full ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', () => fullScreen(!full));
    const fold = on => { mini = on; card(); pockets(); };
    box.classList.toggle('is-mini', small);
    x.innerHTML = icon('M6 6l12 12M18 6 6 18');
    x.setAttribute('aria-label', 'Close');
    x.onclick = () => pick(null);
    const focus = [...box.querySelectorAll('button')].indexOf(document.activeElement);
    if (small) {
      const more = tool(`Show the buttons for ${p?.name || 'this view'}`, 'M6 9l6 6 6-6', () => fold(false));
      more.classList.add('wm-more');
      more.prepend(portrait(m, 40));
      text.hidden = true;
      box.replaceChildren(text, more, screenful);
    } else box.replaceChildren(portrait(m, 40), text, ways, ...(view.ride ? [screenful, tool('Make this small', 'M6 15l6-6 6 6', () => fold(true))] : []), x);
    const buttons = box.querySelectorAll('button');
    if (focus >= 0) (buttons[focus] || buttons[0]).focus({ preventScroll: true });
  }
  const words = v => String(v).replace(/_/g, ' ');
  const facts = p ? `${p.hp / 2} hearts · food ${p.food / 2} · level ${p.level}${p.gear?.main ? ` · holding ${words(p.gear.main.i)}` : ''}`
    : [more.name && code.nameOf(m.type), more.baby && 'Baby', m.type === 'item' ? (more.n > 1 ? `${more.n} of them` : '') : more.kind && words(more.kind.split('/').reverse().filter(k => k !== 'none').join(', ')), more.fire && 'On fire'].filter(Boolean).join(' · ');
  box.querySelector('.wm-facts').textContent = facts;
  box.querySelector('.wm-at').textContent = `${Math.round(m.x)}, ${Math.round(m.y)}, ${Math.round(m.z)}`;
}

function showBag(on) {
  bagOpen = on;
  card();
  pockets();
}

// ---------- names over players ----------
function names() {
  const box = $('.wm-names'), used = new Set();
  for (const m of view.mobs.values()) {
    const p = m.player, s = m.screen;
    if (!s || view.ride && m.id === picked || !(p && show.names || m.id === picked || (m.more?.name && s.scale > 14))) continue;
    used.add(m.id);
    let l = labels.get(m.id);
    if (!l) {
      l = el('div', 'wm-name');
      l.append(portrait(m, 14), el('span', '', p ? p.name : m.more?.name || code.nameOf(m.type === 'item' ? m.more.kind : m.type)));
      labels.set(m.id, l);
      box.append(l);
      if (p?.skin && !view.skin(p.skin).image) l.dataset.wait = 1;
    } else if (l.dataset.wait && p?.skin && view.skin(p.skin).image) {
      delete l.dataset.wait;
      l.firstChild.replaceWith(portrait(m, 14));
    }
    const above = view.project(m.now.x, m.now.y + (p ? 2.15 : (view.mobData.shapes[m.looks?.parts[0]?.shape]?.[2] || 1) * (m.looks?.scale || 1) + 0.25), m.now.z) || s;
    l.style.transform = `translate(${Math.round(above.x)}px,${Math.round(Math.min(above.y, s.y - 12))}px) translate(-50%,-100%)`;
    l.classList.toggle('is-picked', m.id === picked);
  }
  for (const [id, l] of labels) if (!used.has(id)) { l.remove(); labels.delete(id); }
}

// ---------- moving around ----------
const keys = new Set();
let stick = { x: 0, y: 0 }, lift = 0;

function startFlying() {
  const e = view.eye;
  view.fly = { x: e.x, y: e.y, z: e.z, yaw: e.yaw, pitch: e.pitch };
  if (e.above > 160) glide = { fly: true, y: (view.height(e.x, e.z) ?? 64) + 70, pitch: 22, k: 2.4 };
  pick(null);
  flyLook(true);
}
function stopFlying() {
  const f = view.fly, c = view.camera;
  if (!f) return;
  const hit = view.onLand(view.size.w / 2, view.size.h / 2);
  c.yaw = f.yaw;
  c.pitch = clamp(f.pitch, 25, 89);
  c.distance = clamp(hit ? Math.hypot(hit.x - f.x, hit.y - f.y, hit.z - f.z) : 160, 30, 500);
  const a = f.yaw * Math.PI / 180, flat = Math.cos(c.pitch * Math.PI / 180) * c.distance;
  c.x = hit ? hit.x : f.x + Math.sin(a) * flat;
  c.z = hit ? hit.z : f.z - Math.cos(a) * flat;
  view.fly = null;
  glide = null;
  flyLook(false);
}
function flyLook(on) {
  const b = $('[data-do="fly"]');
  b.setAttribute('aria-pressed', on);
  b.querySelector('span').textContent = on ? 'Map' : 'Fly';
  $('.wm-stick').hidden = $('.wm-lift').hidden = !(on && view.small);
  root.querySelector('.wm-app').classList.toggle('is-flying', on);
  if (on && !view.small) hint('Move with W A S D, up with Space, down with Shift. Drag to look around.');
}
let hintTimer;
function hint(text) {
  let h = $('.wm-hint');
  if (!h) $('.wm-stage').append(h = el('p', 'wm-hint'));
  h.textContent = text;
  h.classList.add('is-on');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => h.classList.remove('is-on'), 5000);
}

function onKey(e) {
  if (!view || e.target.matches?.('input[type=text],.wm-chatbox *') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'Escape' && (picked || view.fly)) {
    e.preventDefault(); e.stopPropagation();
    if (bagOpen) showBag(false); else if (full) fullScreen(false); else if (view.ride) ride(null); else if (picked) pick(null); else stopFlying();
    return;
  }
  if (e.code === 'KeyT' && chat && !chat.open) { e.preventDefault(); return chat.show(true); }
  if (e.target.matches?.('button,input') && ['Space', 'Enter'].includes(e.code)) return;
  if (view.ride) {
    if (e.code === 'KeyE' && bag && !e.repeat) { e.preventDefault(); showBag(!bagOpen); }
    if (e.code === 'KeyF' && !e.repeat) { e.preventDefault(); fullScreen(!full); }
    return;
  }
  if (/^(Key[WASDQEF]|Arrow|Space|Shift|Equal|Minus)/.test(e.code)) {
    if (e.code === 'KeyF' && !e.repeat) view.fly ? stopFlying() : startFlying();
    keys.add(e.code);
    lastInput = performance.now();
    if (e.code !== 'ShiftLeft' && e.code !== 'ShiftRight') e.preventDefault();
  }
}
const onKeyUp = e => { keys.delete(e.code); };

function move(dt) {
  const down = (...k) => k.some(c => keys.has(c)) ? 1 : 0;
  const ahead = down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown') - stick.y, side = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft') + stick.x;
  const c = view.camera;
  if (view.ride) {
    const s = view.seen(performance.now());
    if (s) { c.x = s.x; c.y = s.y + 1; c.z = s.z; }
    $('.wm-wet').hidden = !(s?.wet && view.ride === 'first');
    return;
  }
  $('.wm-wet').hidden = true;
  if (view.fly) {
    const f = view.fly, a = f.yaw * Math.PI / 180, up = down('Space', 'KeyE') - down('ShiftLeft', 'ShiftRight', 'KeyQ') + lift;
    const speed = clamp((view.eye?.above || 30) * 0.9, 14, 260) * dt;
    if (ahead || side || up) { lastInput = performance.now(); if (glide?.fly) glide = null; }
    f.x += (Math.sin(a) * ahead + Math.cos(a) * side) * speed;
    f.z += (-Math.cos(a) * ahead + Math.sin(a) * side) * speed;
    f.y = clamp(f.y + up * speed * 0.8, -80, 1500);
    if (glide?.fly) {
      const k = 1 - Math.exp(-glide.k * dt);
      f.y += (glide.y - f.y) * k; f.pitch += (glide.pitch - f.pitch) * k;
      if (Math.abs(glide.y - f.y) < 0.5) glide = null;
      lastInput = performance.now();
    }
    return;
  }
  if (ahead || side) {
    const a = c.yaw * Math.PI / 180, speed = c.distance * 0.9 * dt;
    c.x += (Math.sin(a) * ahead + Math.cos(a) * side) * speed;
    c.z += (-Math.cos(a) * ahead + Math.sin(a) * side) * speed;
    following = false;
    lastInput = performance.now();
  }
  c.yaw += (down('KeyE') - down('KeyQ')) * 80 * dt;
  const zoom = down('Minus') - down('Equal');
  if (zoom) c.distance = clamp(c.distance * Math.exp(zoom * 1.6 * dt), 8, 6000);
  if (glide) {
    const k = 1 - Math.exp(-glide.k * dt);
    c.distance *= Math.exp(Math.log(glide.distance / c.distance) * k);
    if (glide.pitch) c.pitch += (glide.pitch - c.pitch) * k;
    lastInput = performance.now();
    if (Math.abs(Math.log(glide.distance / c.distance)) < 0.01) glide = null;
  }
  const m = following && view.mobs.get(picked);
  if (m) {
    const w = view.where(m, performance.now()), k = 1 - Math.exp(-12 * dt);
    c.x += (w.x - c.x) * k; c.z += (w.z - c.z) * k; c.y += (w.y + 1 - c.y) * k;
  } else {
    const h = view.height(c.x, c.z);
    if (h !== null) c.y += (h - c.y) * (1 - Math.exp(-5 * dt));
  }
}

function controls() {
  const canvas = $('.wm-canvas'), c = view.camera, points = new Map();
  let started = null, far = 0, told = false;
  /** Nearer than the shoulder is through the eyes, and the other way round. */
  const nearer = by => {
    if (view.ride === 'first') { if (by > 1.02) { view.behind = 2; ride('third'); } return; }
    view.behind = clamp(view.behind * by, 1.5, 12);
    if (view.behind < 1.6 && by < 1) { view.behind = 4; ride('first'); }
  };
  const at = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const touch = () => { lastInput = performance.now(); if (glide && !glide.fly) glide = null; };

  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    canvas.focus({ preventScroll: true });
    const p = at(e);
    points.set(e.pointerId, { ...p, button: e.button, turn: e.button === 2 || e.button === 1 || e.shiftKey || e.ctrlKey });
    if (points.size === 1) { started = { ...p, t: performance.now(), type: e.pointerType }; far = 0; }
    else started = null;
    touch();
    closePanel();
  });
  canvas.addEventListener('pointermove', e => {
    const old = points.get(e.pointerId);
    if (!old) return;
    const p = at(e), dx = p.x - old.x, dy = p.y - old.y;
    far += Math.hypot(dx, dy);
    touch();
    if (view.ride) {
      if (far > 60 && !told) { told = true; hint('You are looking along with this player. Choose Follow to look around yourself.'); }
      if (points.size === 2) {
        const other = points.get([...points.keys()].find(k => k !== e.pointerId));
        nearer(Math.hypot(old.x - other.x, old.y - other.y) / Math.max(20, Math.hypot(p.x - other.x, p.y - other.y)));
      }
    } else if (view.fly) {
      if (points.size === 1) {
        glide = null;
        const k = view.eye.tan * 2 / view.size.h * 57.3;
        view.fly.yaw -= dx * k * 1.3;   // like dragging the picture
        view.fly.pitch = clamp(view.fly.pitch - dy * k * 1.3, -89, 89);
      }
    } else if (points.size === 1) {
      if (old.turn) turn(dx, dy);
      else if (far > 4) pan(old, p);
    } else if (points.size === 2) {
      const [a, b] = [...points.keys()], other = points.get(a === e.pointerId ? b : a);
      const was = { d: Math.hypot(old.x - other.x, old.y - other.y), a: Math.atan2(old.y - other.y, old.x - other.x) };
      const is = { d: Math.hypot(p.x - other.x, p.y - other.y), a: Math.atan2(p.y - other.y, p.x - other.x) };
      zoom(was.d / Math.max(20, is.d), { x: (p.x + other.x) / 2, y: (p.y + other.y) / 2 });
      let spin = (is.a - was.a) * 57.3;
      if (Math.abs(spin) > 180) spin -= Math.sign(spin) * 360;
      c.yaw -= spin;
      // Two fingers sliding up or down together tilt
      old.dy = dy;
      if (other.dy !== undefined && Math.sign(other.dy) === Math.sign(dy) && Math.abs(is.d - was.d) < Math.abs(dy)) c.pitch = clamp(c.pitch - dy * 0.22, 12, 89.5);
    }
    Object.assign(old, p);
  });
  const end = e => {
    const p = points.get(e.pointerId);
    points.delete(e.pointerId);
    if (!p || e.type === 'pointercancel') return;
    if (started && far < 8 && performance.now() - started.t < 500 && p.button !== 2 && !view.ride) tap(started, started.type === 'touch' ? 34 : 20);
    started = null;
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    touch();
    const by = Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * (e.ctrlKey ? 0.009 : 0.0016));
    if (view.ride) nearer(by); else if (view.fly) { const f = view.fly; f.y = clamp(f.y + (by - 1) * 40, -80, 1500); } else zoom(by, at(e));
  }, { passive: false });
  canvas.addEventListener('dblclick', e => { if (!view.fly && !view.ride) glide = { distance: Math.max(20, c.distance * 0.45), k: 5 }; e.preventDefault(); });

  function pan(from, to) {
    following = false;
    // The land under the finger stays under the finger
    const a = view.onPlane(from.x, from.y, c.y), b = view.onPlane(to.x, to.y, c.y);
    const most = c.distance * 0.25;
    let mx, mz;
    if (a && b && Math.hypot(a.x - b.x, a.z - b.z) < most) { mx = a.x - b.x; mz = a.z - b.z; }
    else {
      const k = c.distance * view.eye.tan * 2 / view.size.h, r = c.yaw * Math.PI / 180, dx = (from.x - to.x) * k, dy = (from.y - to.y) * k * 1.4;
      mx = Math.cos(r) * dx - Math.sin(r) * dy; mz = Math.sin(r) * dx + Math.cos(r) * dy;
    }
    c.x += mx; c.z += mz;
    view.aim();
  }
  function turn(dx, dy) {
    c.yaw += dx * 0.3;
    c.pitch = clamp(c.pitch + dy * 0.25, 12, 89.5);
  }
  function zoom(by, p) {
    const before = !following && view.onPlane(p.x, p.y, c.y), old = c.distance;
    c.distance = clamp(c.distance * by, 8, 6000);
    if (!before || c.distance === old) return;
    view.aim();
    const after = view.onPlane(p.x, p.y, c.y);
    if (after && Math.hypot(after.x - before.x, after.z - before.z) < old) { c.x += before.x - after.x; c.z += before.z - after.z; }
    view.aim();
  }
  function tap(p, reach) {
    let best = null, near = reach;
    for (const m of view.onScreen || []) {
      const s = m.screen, d = Math.hypot(s.x - p.x, s.y - p.y) - clamp(s.scale * 0.6, 0, 40) - (m.player ? 8 : 0);
      if (d < near) { near = d; best = m; }
    }
    pick(best ? best.id : null, false);
  }

  for (const b of root.querySelectorAll('[data-do]')) b.onclick = () => {
    lastInput = performance.now();
    const what = b.dataset.do;
    if (what === 'fly') return view.fly ? stopFlying() : startFlying();
    if (view.fly) {
      const f = view.fly;
      if (what === 'north') f.yaw = 0;
      if (what === 'top') { stopFlying(); glide = { distance: view.camera.distance, pitch: 89.5, k: 5 }; }
      if (what === 'in' || what === 'out') glide = { fly: true, y: Math.max((view.height(f.x, f.z) ?? 60) + 4, f.y + (what === 'in' ? -0.4 : 0.6) * Math.max(20, view.eye.above)), pitch: f.pitch, k: 5 };
      return;
    }
    if (what === 'north') { c.yaw = ((c.yaw % 360) + 540) % 360 - 180; spinHome(); }
    if (what === 'top') glide = { distance: c.distance * 1.02, pitch: c.pitch > 85 ? 45 : 89.5, k: 5 };
    if (what === 'in' || what === 'out') glide = { distance: clamp((glide?.distance || c.distance) * (what === 'in' ? 0.5 : 2), 8, 6000), k: 6 };
  };
  function spinHome() {
    c.yaw *= 0.8;
    lastInput = performance.now();
    if (Math.abs(c.yaw) < 0.3) c.yaw = 0; else if (running) requestAnimationFrame(spinHome);
  }

  const pad = $('.wm-stick'), knob = pad.firstElementChild;
  let finger = null;
  const steer = e => {
    const r = pad.getBoundingClientRect(), R = r.width / 2;
    let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    stick = { x, y };
    knob.style.transform = `translate(${x * R * 0.6}px,${y * R * 0.6}px)`;
  };
  pad.addEventListener('pointerdown', e => { finger = e.pointerId; pad.setPointerCapture(finger); steer(e); e.preventDefault(); });
  pad.addEventListener('pointermove', e => { if (e.pointerId === finger) steer(e); });
  const letGo = e => { if (e.pointerId !== finger) return; finger = null; stick = { x: 0, y: 0 }; knob.style.transform = ''; };
  pad.addEventListener('pointerup', letGo);
  pad.addEventListener('pointercancel', letGo);
  for (const b of root.querySelectorAll('[data-lift]')) {
    b.addEventListener('pointerdown', e => { lift = +b.dataset.lift; b.setPointerCapture(e.pointerId); e.preventDefault(); });
    for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => { lift = 0; });
  }
}

const closePanel = () => { root.querySelector('.wm-app').classList.remove('is-open'); $('.wm-toggle').setAttribute('aria-expanded', false); };

function wire() {
  addEventListener('keydown', onKey, true);
  addEventListener('keyup', onKeyUp, true);
  $('.wm-bag .wm-x').onclick = () => showBag(false);
  $('.wm-toggle').onclick = () => {
    const on = root.querySelector('.wm-app').classList.toggle('is-open');
    $('.wm-toggle').setAttribute('aria-expanded', on);
  };
  for (const b of root.querySelectorAll('[data-dim]')) b.onclick = () => { if (view && dim !== b.dataset.dim) { dim = b.dataset.dim; enter(); } };
  show = { names: true, day: false };
  for (const c of root.querySelectorAll('[data-show]')) c.onchange = () => {
    if (c.dataset.show in show) show[c.dataset.show] = c.checked;
    else if (view) view.show[c.dataset.show] = c.checked;
    lastInput = performance.now();
  };
  $('.wm-go').onsubmit = e => {
    e.preventDefault();
    const input = $('.wm-go input'), text = input.value.trim();
    if (!text || !view || !info) return;
    const n = text.match(/^(-?\d+)[\s,;/]+(?:(-?\d+)[\s,;/]+)?(-?\d+)$/);
    if (n) {
      if (view.fly) stopFlying();
      pick(null);
      view.camera.x = clamp(+n[1], -3e7, 3e7); view.camera.z = clamp(+n[3], -3e7, 3e7);
      glide = { distance: 120, k: 4 };
    } else {
      const word = text.toLowerCase(), who = players.find(p => p.name.toLowerCase() === word) || players.find(p => p.name.toLowerCase().includes(word));
      const types = [...new Set([...view.mobs.values()].filter(m => !m.player && m.type !== 'item').map(m => m.type))];
      const type = types.find(t => t === word.replace(/ /g, '_')) || types.find(t => t.includes(word.replace(/s$/, '').replace(/ /g, '_')));
      if (who) goTo(who); else if (!type || !nextMob(type)) { hint(`Can't find “${text}” here right now.`); return; }
    }
    input.blur();
    closePanel();
  };
}

// ---------- every picture ----------
let last = 0, wasBusy = false, pace = 16, since = 0, tries = 0;

/** Draws less on a device that can't keep up, and everything again once it can. */
function adapt(now, busy) {
  const gap = now - last, steady = busy && wasBusy && !view.loading && gap < 250;   // longer gaps are a page in the background
  wasBusy = busy;
  if (!steady) { since = now; return; }
  pace = pace * 0.95 + gap * 0.05;
  if (now - since < 1500) return;
  if (pace > 40) {
    if (view.cut < 3) view.cut++;
    else if (pace > 60 && view.quality === 1 && devicePixelRatio >= 2) view.quality = 0.75;   // the last way out: it makes the picture softer
    else return;
  } else if (pace < 20 && tries < 3 && now - since > 4000) {
    if (view.quality < 1) view.quality = 1; else if (view.cut) view.cut--; else return;
    if (view.quality === 1 && !view.cut) tries++;
  } else return;
  pace = 25;
  since = now;
}

function frame(now) {
  if (!running || !view) return;
  requestAnimationFrame(frame);
  // Nothing moving: a few pictures a second are enough, and the battery lasts
  const busy = now - lastInput < 1500 || view.loading || keys.size || stick.x || stick.y || lift || following || view.onScreen?.some(m => m.now?.moving || m.flags) || view.redrawnAt > now - 300;
  if (!busy && now - last < 180) return;
  const dt = Math.min(0.1, (now - last) / 1000 || 0.016);
  adapt(now, busy);
  last = now;
  const t = (clock + (online && !asleep ? (now - clockAt) * 0.02 : 0)) % 24000;
  view.day = show.day ? 1 : clamp(Math.cos((t - 6000) / 24000 * Math.PI * 2) * 2 + 0.55, 0, 1);
  if (!view.eye) view.resize(), view.aim();
  move(dt);
  view.frame(now);
  names();
  if (now - listAt > 1000) {
    listAt = now;
    lists();
    card();
    pockets();
    const c = view.fly || view.camera;
    $('.wm-place').textContent = `x ${Math.round(c.x)}  z ${Math.round(c.z)}`;
  }
  $('[data-do="north"] svg').style.transform = `rotate(${-(view.eye.yaw)}deg)`;
}

if (dialog && openBtn) {
  openBtn.addEventListener('click', open);
  dialog.addEventListener('close', shut);
  for (const t of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(t, onFull);
  addEventListener('resize', () => { if (view?.ride) pockets(); });
}
