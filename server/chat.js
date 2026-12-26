// The Chat tab: what players see in chat, talking as any player, and notifications.
// All of it goes through the /neochat command of the neo-chat mod (neo-chat/ in this repo).
const $ = s => document.querySelector(s);
const FAST_MS = 2000, IDLE_MS = 5000, IDLE_AFTER = 5 * 60 * 1000;
const KEEP = 500;
const NAME_KEY = 'neo-chat-name', LATER_KEY = 'neo-chat-note-later', ON_KEY = 'neo-chat-note';
const WHITE = '#ffffff';

const store = {   // private windows can refuse storage
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} },
};

// Every colour in Minecraft chat has a shadow of a quarter of its brightness.
const shadow = c => '#' + [1, 3, 5].map(i => (parseInt(c.slice(i, i + 2), 16) >> 2).toString(16).padStart(2, '0')).join('');
/** One message as the game writes it. Also used by /world-map-chat.js. */
export function lineOf(m, time) {
  const line = document.createElement('div');
  line.className = 'mcline';
  if (time) {
    const t = document.createElement('time');
    t.textContent = new Date(m.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    line.append(t);
  }
  const words = document.createElement('span');
  for (const p of m.s) {
    const s = document.createElement('span');
    s.textContent = p.t;
    const c = p.c || WHITE;
    s.style.color = c;
    s.style.setProperty('--shadow', shadow(c));
    if (p.b) s.classList.add('b');
    if (p.i) s.classList.add('i');
    if (p.u || p.x) s.style.textDecorationLine = (p.u ? 'underline ' : '') + (p.x ? 'line-through' : '');
    words.append(s);
  }
  line.append(words);
  return line;
}

export function startChat({ rcon, handleErr, toast, headUrl, open, online }) {
  const log = $('#chatLog'), pop = $('#chatPop'), nameIn = $('#chatName'), textIn = $('#chatText');
  let boot = 'new', last = 0, first = true, missing = false;
  let visible = false, running = false, timer = 0, lastNews = Date.now(), unread = 0, namesSig = '';

  /* ---------- messages ---------- */
  const atEnd = () => log.scrollHeight - log.scrollTop - log.clientHeight < 40;
  const toEnd = () => { log.scrollTop = log.scrollHeight; $('#chatNew').hidden = true; };
  function note(text) { log.innerHTML = ''; const d = document.createElement('div'); d.className = 'dim'; d.textContent = text; log.append(d); }

  const command = () => `neochat since ${boot} ${last}`;
  function read(reply) {
    let d;
    try { d = JSON.parse(reply); } catch {
      // Also happens while the server is still running without the mod.
      if (!missing) { missing = true; note('Live chat needs the neo-chat mod on the server. Once it is in the mods folder, restart the server.'); }
      return;
    }
    if (missing || (first && !d.m.length)) note('Nothing said yet since the server started.');
    missing = false;
    if (d.boot !== boot) { boot = d.boot; last = 0; }
    const news = d.m.filter(m => m.i > last);   // two requests can overlap
    last = Math.max(last, d.id);
    if (news.length) {
      const stick = first || atEnd();
      if (log.firstElementChild?.classList.contains('dim')) log.innerHTML = '';
      log.append(...news.map(m => lineOf(m, true)));
      while (log.children.length > KEEP) log.firstChild.remove();
      if (stick) toEnd(); else $('#chatNew').hidden = false;
      lastNews = Date.now();
      if (!first && !visible) { unread += news.length; news.slice(-5).forEach(popUp); }
      badge();
    }
    first = false;
  }
  // On the other tabs new messages float in the corner and fade, like in the game.
  function popUp(m) {
    const line = lineOf(m, false);
    pop.append(line);
    while (pop.children.length > 5) pop.firstChild.remove();
    setTimeout(() => line.classList.add('out'), 7000);
    setTimeout(() => line.remove(), 8000);
  }
  const badge = () => { $('#tabChat').textContent = unread ? (unread > 99 ? '99+' : unread) : ''; };

  async function tick() {
    clearTimeout(timer);
    if (!running || !visible || document.hidden) return;
    if (online() !== false && !missing) {
      try { read((await rcon([command()]))[0]); }
      catch (e) { if (e.message === 'auth' || e.message === 'locked') { handleErr(e); return; } }   // the dashboard's own poll reports the rest
    }
    clearTimeout(timer);
    if (running && visible) timer = setTimeout(tick, Date.now() - lastNews > IDLE_AFTER ? IDLE_MS : FAST_MS);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { lastNews = Date.now(); tick(); } });
  $('#chatNew').onclick = toEnd;
  log.addEventListener('scroll', () => { if (atEnd()) $('#chatNew').hidden = true; });

  /* ---------- speaking ---------- */
  nameIn.value = store.get(NAME_KEY) || 'dieganix';
  let online_ = [];
  function names() {
    const sig = online_.join() + '|' + nameIn.value.toLowerCase();
    if (sig === namesSig) return;
    namesSig = sig;
    $('#chatNames').replaceChildren(...online_.map(n => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (n.toLowerCase() === nameIn.value.trim().toLowerCase() ? ' on' : '');
      const img = new Image(20, 20);
      img.alt = ''; img.className = 'head-img'; img.setAttribute('data-fallback', ''); img.src = headUrl(n, 40);
      b.append(img, n);
      b.onclick = () => { nameIn.value = n; store.set(NAME_KEY, n); names(); textIn.focus(); };
      return b;
    }));
    if (!online_.length) $('#chatNames').textContent = 'nobody is online, but any name works';
  }
  nameIn.addEventListener('input', names);
  let sending = false;
  $('#chatForm').addEventListener('submit', async e => {
    e.preventDefault();
    const name = nameIn.value.trim(), text = textIn.value.trim();
    if (!/^\w{1,16}$/.test(name)) { toast(name ? 'Names only have letters, numbers and _.' : 'Pick who to speak as first.', true); nameIn.focus(); return; }
    if (!text || sending) return;
    sending = true;
    try {
      const out = await rcon([`neochat say ${name} ${text}`, command()]);
      if (out[0] !== 'sent') { toast(missing || /Unknown/.test(out[0]) ? 'The server needs the neo-chat mod for this.' : out[0], true); return; }
      textIn.value = '';
      store.set(NAME_KEY, name);
      lastNews = Date.now();
      read(out[1]);
      toEnd();
    } catch (err) {
      if (err.message === 'offline') toast('The server is offline, so nothing was sent.', true);
      handleErr(err);
    } finally { sending = false; }
  });

  /* ---------- notifications ---------- */
  const canPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const apple = /iPad|iPhone/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const HOME = 'On an iPad or iPhone, first tap Share, then "Add to Home Screen". Open NEO Server from there and allow notifications.';
  const isOn = () => canPush && store.get(ON_KEY) === '1' && Notification.permission === 'granted';
  function noteState() {
    $('#noteBtn').textContent = isOn() ? 'Notifications: on' : 'Notifications: off';
    $('#noteBtn').classList.toggle('fill', isOn());
    const ask = running && !isOn() && !store.get(LATER_KEY) && (canPush ? Notification.permission === 'default' : apple);
    $('#noteAsk').hidden = !ask;
    if (!canPush) { $('#noteAskText').textContent = HOME; $('#noteAllow').hidden = true; }
  }
  const bytes = key => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const base64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  // Signs this browser up with the Minecraft server. Safe to repeat: it fixes itself if either side forgot.
  async function subscribe() {
    const [key] = await rcon(['neochat push key']);
    if (!/^[\w-]{87}$/.test(key)) throw new Error('mod');
    await navigator.serviceWorker.register('/sw.js');
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (sub && base64url(sub.options.applicationServerKey) !== key) { await sub.unsubscribe(); sub = null; }
    sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
    const [out] = await rcon([`neochat push add ${sub.endpoint} ${base64url(sub.getKey('p256dh'))} ${base64url(sub.getKey('auth'))}`]);
    if (out !== 'ok') throw Object.assign(new Error('refused'), { info: { message: out } });
  }
  async function turnOn() {
    if (!canPush) { toast(apple ? HOME : 'This browser can\'t show notifications.', true); return; }
    // Must come straight after the tap, or Safari refuses to ask.
    const answer = await Notification.requestPermission();
    if (answer !== 'granted') {
      if (answer === 'denied') { toast('Notifications are blocked for this site. Allow them in the browser\'s settings.', true); }
      noteState();
      return;
    }
    $('#noteBtn').classList.add('busy'); $('#noteAllow').classList.add('busy');
    try {
      await subscribe();
      store.set(ON_KEY, '1');
    } catch (e) {
      if (e.message === 'mod') toast('Notifications need the neo-chat mod on the server.', true);
      else if (e.message === 'offline') toast('Start the server first, then turn notifications on.', true);
      else if (e.message === 'auth') handleErr(e);
      else toast(e.info?.message || 'This browser could not turn notifications on.', true);
    } finally {
      $('#noteBtn').classList.remove('busy'); $('#noteAllow').classList.remove('busy');
      noteState();
    }
  }
  async function turnOff() {
    store.set(ON_KEY, null); store.set(LATER_KEY, '1');
    noteState();
    try {
      const sub = await (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription();
      if (!sub) return;
      await sub.unsubscribe();   // from here on nothing arrives, even if the server can't be told
      await rcon([`neochat push remove ${sub.endpoint}`]);
    } catch {}
  }
  $('#noteAllow').onclick = turnOn;
  $('#noteBtn').onclick = () => isOn() ? turnOff() : turnOn();
  $('#noteLater').onclick = () => { store.set(LATER_KEY, '1'); noteState(); };
  if (canPush) navigator.serviceWorker.addEventListener('message', e => { if (e.data === 'chat' && running) open(); });

  return {
    command, read,
    start() {
      running = true;
      noteState();
      if (isOn()) subscribe().catch(() => {});
      if (location.hash === '#chat') { history.replaceState(null, '', '/'); open(); }
    },
    stop() {   // locked: leave nothing readable behind
      running = false; clearTimeout(timer);
      log.innerHTML = ''; pop.innerHTML = '';
      boot = 'new'; last = 0; first = true; missing = false; unread = 0; badge();
      $('#noteAsk').hidden = true;
    },
    shown(on) {
      visible = on;
      if (!on) { clearTimeout(timer); return; }
      unread = 0; badge(); pop.innerHTML = '';
      lastNews = Date.now();
      toEnd(); tick();
    },
    players(list) { online_ = list; names(); },
  };
}
