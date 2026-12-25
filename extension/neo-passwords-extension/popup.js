// NEO Passwords: toolbar popup.
const $ = id => document.getElementById(id);
const ask = msg => chrome.runtime.sendMessage(msg).then(r => { if (r?.error) throw new Error(r.error); return r; });
const API = 'https://passwords.neoragdoll.co.uk';

function host(site) {
  let s = String(site || '').trim().toLowerCase();
  if (s.startsWith('android://')) { const m = s.match(/@([^/]+)/); return m ? m[1].split('.').reverse().join('.') : s; }
  try { s = new URL(/^[a-z][a-z0-9+.-]*:\/\//.test(s) ? s : 'https://' + s).host || s; } catch {}
  return s.replace(/^www\./, '');
}
function baseDomain(h) {
  const p = h.split('.');
  if (p.length <= 2 || /^\d+(\.\d+)+$/.test(h)) return h;
  const two = p.slice(-2).join('.');
  return /^(co|com|org|net|gov|ac|edu)\.[a-z]{2}$/.test(two) ? p.slice(-3).join('.') : two;
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const palette = ['#f28b82', '#fbbc04', '#fff475', '#ccff90', '#a7ffeb', '#cbf0f8', '#aecbfa', '#d7aefb', '#fdcfe8', '#e6c9a8'];
const iconHost = { 'gmail.com': 'mail.google.com', 'idmsa.apple.com': 'icloud.com', 'login.live.com': 'microsoft.com', 'account.live.com': 'microsoft.com' };
function avatar(h) {
  let n = 0;
  for (const c of h) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  const d = iconHost[h] || h;
  const img = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d) && !/^\d+(\.\d+)+$/.test(d) ? `<img src="${API}/api/icon?d=${encodeURIComponent(d)}" alt="">` : '';
  return `<span class="av" style="background:${palette[n % palette.length]}">${esc((h[0] || '?').toUpperCase())}${img}</span>`;
}
function wireImages(el) {
  el.querySelectorAll('.av img').forEach(i => { i.onload = () => i.classList.add('ok'); i.onerror = () => i.remove(); });
}
function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { t.hidden = true; }, 1600);
}
async function copy(text, what) {
  await navigator.clipboard.writeText(text);
  toast(`${what} copied`);
}

// Text sizes where every pixel of the font covers whole screen pixels, also when Windows scales the screen.
function sharpText() {
  const r = devicePixelRatio, fit = r < 1 ? Math.round : Math.floor;
  for (const n of [2, 3]) document.documentElement.style.setProperty(`--f${n * 8}`, `${8 * Math.max(1, fit(n * r)) / r}px`);
}
sharpText();
addEventListener('resize', sharpText);

let tab = null, pageHost = '', entries = [];

async function start() {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try { pageHost = /^https?:/.test(tab?.url || '') ? host(new URL(tab.url).host) : ''; } catch { pageHost = ''; }
  const s = await ask({ type: 'state' });
  if (s.unlocked) showApp(); else showLock();
}

function showLock() {
  $('app').hidden = true;
  $('lock').hidden = false;
  $('master').focus();
}
$('unlock-form').addEventListener('submit', async e => {
  e.preventDefault();
  const pw = $('master').value;
  if (!pw) return;
  const btn = $('unlock-btn');
  btn.disabled = true;
  btn.textContent = 'Unlocking…';
  $('err').textContent = '';
  try {
    await ask({ type: 'unlock', password: pw });
    $('master').value = '';
    showApp();
  } catch (ex) {
    $('err').textContent = ex.message;
    const w = $('pw-wrap');
    w.classList.remove('shake'); void w.offsetWidth; w.classList.add('shake');
    $('master').select();
  } finally {
    btn.disabled = false;
    btn.textContent = 'Unlock';
  }
});

const isWeak = pw => pw.length < 10 || !(/[A-Z]/.test(pw) && /[a-z]/.test(pw) && /\d/.test(pw)) || /^[a-z]+\d+[^a-zA-Z0-9]?$/i.test(pw);

async function showApp() {
  $('lock').hidden = true;
  $('app').hidden = false;
  const res = await ask({ type: 'entries' });
  if (res.locked) return showLock();
  entries = res.entries;
  $('count').textContent = `${entries.length} saved`;
  $('here-host').textContent = pageHost || 'NEO Passwords';
  const mine = pageHost ? entries.filter(e => e.password && baseDomain(host(e.site)) === baseDomain(pageHost)) : [];
  $('here-sub').textContent = pageHost ? (mine.length ? `${mine.length} saved login${mine.length > 1 ? 's' : ''}` : 'Nothing saved for this site') : 'Open a website to fill logins';
  $('site-section').hidden = !pageHost;
  renderRows($('site-list'), mine, true);

  // A nudge when this site's password is reused or weak.
  const uses = new Map();
  for (const e of entries) if (e.password) uses.set(e.password, (uses.get(e.password) || 0) + 1);
  const risky = mine.find(e => uses.get(e.password) > 1) || mine.find(e => isWeak(e.password));
  const tip = $('tip');
  if (risky) {
    const reused = uses.get(risky.password) > 1;
    tip.className = 'tip' + (reused ? ' bad' : '');
    tip.innerHTML = `<span>${reused ? `This password is also used on ${uses.get(risky.password) - 1} other site${uses.get(risky.password) > 2 ? 's' : ''}.` : 'This password is weak.'} Swap it for a strong one.</span><button class="btn" id="change-it">Change it</button>`;
    tip.hidden = false;
    $('change-it').onclick = () => {
      chrome.tabs.update(tab.id, { url: `https://${pageHost}/.well-known/change-password` });
      window.close();
    };
  } else tip.hidden = true;
  newPassword();
}

function renderRows(el, list, canFill) {
  if (!list.length) {
    el.innerHTML = `<div class="empty">${canFill ? 'Sign in on this site and NEO will offer to save it.' : 'No matches'}</div>`;
    return;
  }
  el.innerHTML = list.slice(0, 50).map((e, i) => {
    const h = host(e.site);
    return `<div class="row" style="animation-delay:${i * 25}ms">${avatar(h)}<div class="who"><b>${esc(e.username || h)}</b><span>${esc(e.username ? h : (e.password ? 'No username' : 'Note'))}</span></div>
      ${e.username ? `<button class="icon" data-act="user" data-id="${esc(e.id)}" title="Copy username"><svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.5"/><path d="M5 19.5c1.3-3.3 3.9-5 7-5s5.7 1.7 7 5"/></svg></button>` : ''}
      ${e.password ? `<button class="icon" data-act="pass" data-id="${esc(e.id)}" title="Copy password"><svg viewBox="0 0 24 24"><circle cx="8" cy="15" r="3.8"/><path d="M10.7 12.3 19.5 3.5M16.5 6.5l2.5 2.5M14 9l2 2"/></svg></button>` : ''}
      ${canFill && e.password ? `<button class="fill-btn" data-act="fill" data-id="${esc(e.id)}">Fill</button>` : ''}</div>`;
  }).join('');
  wireImages(el);
  el.querySelectorAll('[data-act]').forEach(b => b.onclick = async () => {
    const e = entries.find(x => x.id === b.dataset.id);
    if (b.dataset.act === 'user') copy(e.username, 'Username');
    if (b.dataset.act === 'pass') copy(e.password, 'Password');
    if (b.dataset.act === 'fill') {
      try {
        const r = await chrome.tabs.sendMessage(tab.id, { type: 'doFill', username: e.username, password: e.password });
        if (r?.ok) window.close(); else toast('No login form found on this page');
      } catch { toast('Reload the page, then try again'); }
    }
  });
}

$('q').addEventListener('input', () => {
  const q = $('q').value.trim().toLowerCase();
  const list = $('all-list');
  list.hidden = !q;
  if (!q) return;
  renderRows(list, entries.filter(e => host(e.site).includes(q) || (e.username || '').toLowerCase().includes(q) || (e.note || '').toLowerCase().includes(q)), false);
});

async function newPassword() {
  const { password } = await ask({ type: 'generate', length: +$('len').value, symbols: $('sym').checked });
  $('gen-out').textContent = password;
}
$('gen-new').onclick = newPassword;
$('gen-copy').onclick = () => copy($('gen-out').textContent, 'Password');
$('len').oninput = () => { $('len-val').textContent = $('len').value; newPassword(); };
$('sym').onchange = newPassword;
$('lock-btn').onclick = async () => { await ask({ type: 'lock' }); showLock(); };

start();
