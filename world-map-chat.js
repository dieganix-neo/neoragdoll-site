// The chat box on the live world map: read what players say and answer them, also while looking along with one.
// Goes through the /neochat command of the neo-chat mod like the dashboard's Chat tab, so it needs the server password.
import { lineOf } from '/server/chat.js?v=20261229150949';

const FAST = 1500, SLOW = 5000, KEEP = 200, FLOAT = 10000;
const PASS = 'neo-mc-pw', NAME = 'neo-chat-name';
const store = {   // private windows can refuse storage
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* fine */ } },
};

const HTML = `
  <div class="wm-floats" aria-hidden="true"></div>
  <button class="wm-chatbtn" type="button" aria-expanded="false" title="Chat (T)"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v11H11l-5 4v-4H4z"/></svg><span>Chat</span><b hidden></b></button>
  <section class="wm-chatbox" aria-label="Minecraft chat" hidden>
    <header><h3>Chat</h3><button class="wm-x" type="button" aria-label="Close chat"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></header>
    <div class="wm-chatlog" role="log" tabindex="0"></div>
    <p class="wm-chatnote" role="status" hidden></p>
    <form class="wm-say">
      <label>Speak as <input class="wm-as" maxlength="16" list="wm-online" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></label><datalist id="wm-online"></datalist>
      <div><input class="wm-text" maxlength="256" placeholder="Message" aria-label="Message" autocomplete="off" enterkeyhint="send"><button>Send</button></div>
    </form>
    <form class="wm-pass" hidden>
      <label for="wm-pw">Enter the server password once to chat from here. It’s the one you use on the dashboard.</label>
      <input class="wm-user" name="username" value="server" autocomplete="username" hidden>
      <div><input id="wm-pw" type="password" autocomplete="current-password"><button>Turn on</button></div>
      <label class="wm-keep"><input type="checkbox" checked>Remember on this device</label>
    </form>
  </section>`;

export function startChat(box, { players }) {
  box.innerHTML = HTML;
  const $ = s => box.querySelector(s), log = $('.wm-chatlog'), text = $('.wm-text'), as = $('.wm-as'), button = $('.wm-chatbtn'), panel = $('.wm-chatbox');
  let password = store.get(PASS) || '', boot = 'new', last = 0, first = true, timer, closed = false, open = false, unread = 0, lastNews = Date.now(), sending = false;
  as.value = store.get(NAME) || 'dieganix';

  async function rcon(cmds, key = password) {
    const r = await fetch('/api/mc/rcon', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'neo-dashboard' }, body: JSON.stringify({ password: key, cmds }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.ok) throw new Error(d.error || 'failed');
    return d.out;
  }
  function note(words = '') {
    $('.wm-chatnote').textContent = words;
    $('.wm-chatnote').hidden = !words;
  }
  function signedIn() {
    $('.wm-say').hidden = log.hidden = !password;
    $('.wm-pass').hidden = !!password;
  }
  function trouble(e) {
    if (e.message === 'auth') {
      password = '';
      store.set(PASS, null);
      signedIn();
      note('That password is not right.');
    } else note(e.message === 'locked' ? 'Too many wrong passwords. Try again in 15 minutes.' : e.message === 'offline' ? 'The server is offline.' : 'The chat can’t be reached right now.');
  }

  const command = () => `neochat since ${boot} ${last}`;
  function read(reply) {
    let d;
    try { d = JSON.parse(reply); } catch { return note('The server needs the neo-chat mod for this.'); }
    note();
    if (d.boot !== boot) { boot = d.boot; last = 0; }
    const news = d.m.filter(m => m.i > last);   // two requests can overlap
    last = Math.max(last, d.id);
    if (news.length) {
      const stick = first || log.scrollHeight - log.scrollTop - log.clientHeight < 40;
      log.append(...news.map(m => lineOf(m, true)));
      while (log.children.length > KEEP) log.firstChild.remove();
      if (stick) log.scrollTop = log.scrollHeight;
      lastNews = Date.now();
      if (!first && !open) {
        unread += news.length;
        for (const m of news.slice(-5)) float(m);
      }
      badge();
    }
    first = false;
  }
  /** While the box is closed new messages show up over the picture and fade, like in the game. */
  function float(m) {
    const line = lineOf(m, false), floats = $('.wm-floats');
    floats.append(line);
    while (floats.children.length > 5) floats.firstChild.remove();
    setTimeout(() => line.classList.add('is-out'), FLOAT);
    setTimeout(() => line.remove(), FLOAT + 1000);
  }
  function badge() {
    const b = button.querySelector('b');
    b.hidden = !unread;
    b.textContent = unread > 99 ? '99+' : unread;
  }

  async function tick() {
    clearTimeout(timer);
    if (closed || !password) return;
    if (!document.hidden) {
      try { const [reply] = await rcon([command()]); if (!closed) read(reply); } catch (e) { if (!closed) trouble(e); }
    }
    clearTimeout(timer);
    if (!closed) timer = setTimeout(tick, Date.now() - lastNews > 300000 ? SLOW : FAST);
  }

  function show(on) {
    open = on;
    panel.hidden = !on;
    button.hidden = on;
    button.setAttribute('aria-expanded', on);
    if (on) {
      unread = 0;
      badge();
      $('.wm-floats').replaceChildren();
      $('#wm-online').replaceChildren(...[...new Set(['dieganix', ...players()])].map(name => Object.assign(document.createElement('option'), { value: name })));
      log.scrollTop = log.scrollHeight;
      (password ? text : $('#wm-pw')).focus({ preventScroll: true });
    } else button.focus({ preventScroll: true });
  }
  button.onclick = () => show(true);
  $('.wm-x').onclick = () => show(false);
  panel.addEventListener('keydown', e => {
    e.stopPropagation();   // letters are for the message, not for the map
    if (e.key === 'Escape') { e.preventDefault(); show(false); }
  });

  $('.wm-say').onsubmit = async e => {
    e.preventDefault();
    const name = as.value.trim() || 'dieganix', words = text.value.trim();
    if (!/^\w{1,16}$/.test(name)) { note('Names only have letters, numbers and _.'); return as.focus(); }
    if (!words || sending) return;
    sending = true;
    try {
      const out = await rcon([`neochat say ${name} ${words}`, command()]);
      if (out[0] !== 'sent') return note(/Unknown/.test(out[0]) ? 'The server needs the neo-chat mod for this.' : out[0]);
      text.value = '';
      as.value = name;
      store.set(NAME, name);
      read(out[1]);
      log.scrollTop = log.scrollHeight;
    } catch (err) { trouble(err); } finally { sending = false; }
  };
  $('.wm-pass').onsubmit = async e => {
    e.preventDefault();
    const field = $('#wm-pw'), key = field.value;
    if (!key || sending) return;
    sending = true;
    note('Checking…');
    try {
      const [reply] = await rcon([command()], key);
      password = key;
      field.value = '';
      if ($('.wm-keep input').checked) store.set(PASS, key);
      signedIn();
      read(reply);
      text.focus({ preventScroll: true });
      tick();
    } catch (err) { trouble(err); } finally { sending = false; }
  };

  signedIn();
  tick();
  return { show, get open() { return open; }, close() { closed = true; clearTimeout(timer); } };
}
