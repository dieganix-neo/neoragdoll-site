// 2FA codes for 2fa.neoragdoll.co.uk.
//
// The accounts are encrypted here, in the browser, with a key made from the 2FA password.
// The server (functions/api/2fa.js) never sees the password, the setup keys or the codes.
import { parseKey, codeFor, secondsLeft, spaced } from '/2fa/totp.js?v=20261226032922';

/* ---------- background: drifting motes under a cool light beam ---------- */
(() => {
  const canvas = document.getElementById('motes'), ctx = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const tones = ['214,226,255', '196,181,255', '255,255,255', '150,200,255'];
  const sprites = tones.map(t => Array.from({ length: 8 }, (_, i) => {
    const s = document.createElement('canvas'); s.width = s.height = 48;
    const c = s.getContext('2d'), g = c.createRadialGradient(24, 24, 0, 24, 24, 24), blur = i / 7;
    g.addColorStop(0, `rgba(${t},1)`); g.addColorStop(.2 + .15 * blur, `rgba(${t},${.9 - .5 * blur})`);
    g.addColorStop(.45 + .25 * blur, `rgba(${t},${.12 + .1 * blur})`); g.addColorStop(1, `rgba(${t},0)`);
    c.fillStyle = g; c.fillRect(0, 0, 48, 48); return s;
  }));
  let w, h, motes = [], last = 0, frame;
  function make(y) {
    const z = Math.random() ** 1.6;
    return { x: Math.random(), y: y ?? Math.random(), z, size: 1 + z * 4.2, speed: .004 + z * .013, sway: Math.random() * 6.28,
      tone: Math.random() < .45 ? 0 : Math.random() < .5 ? 1 : Math.random() < .6 ? 2 : 3, blur: Math.min(7, Math.round(Math.abs(z - .55) * 12)) };
  }
  function resize() {
    w = innerWidth; h = innerHeight; const r = Math.min(devicePixelRatio, 2);
    canvas.width = w * r; canvas.height = h * r; ctx.setTransform(r, 0, 0, r, 0, 0);
    const n = Math.round(Math.min(300, Math.max(90, w * h / 6000)));
    while (motes.length < n) motes.push(make()); motes.length = n;
  }
  function draw(now) {
    const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now;
    ctx.clearRect(0, 0, w, h); ctx.globalCompositeOperation = 'lighter';
    const t = now / 1000;
    for (const m of motes) {
      m.y -= m.speed * dt * (1 + .3 * Math.sin(t * .3 + m.sway));
      m.x += Math.sin(t * .25 + m.sway) * .00012 + .00004;
      if (m.y < -.05) Object.assign(m, make(1.05));
      if (m.x > 1.05) m.x = -.05;
      const px = m.x * w, py = m.y * h;
      const inBeam = Math.exp(-((m.x - .78 + m.y * .35) ** 2) * 18) * (1 - m.y);
      const twinkle = .55 + .45 * Math.sin(t * (1 + m.z * 2) + m.sway * 3);
      ctx.globalAlpha = Math.min(1, (.25 + .45 * m.z + .7 * inBeam) * twinkle);
      const s = m.size * (3 + m.blur * .9);
      ctx.drawImage(sprites[m.tone][m.blur], px - s / 2, py - s / 2, s, s);
    }
    if (!still.matches) frame = requestAnimationFrame(draw);
  }
  function restart() { cancelAnimationFrame(frame); last = 0; if (!document.hidden) frame = requestAnimationFrame(draw); }
  addEventListener('resize', resize); document.addEventListener('visibilitychange', restart); still.addEventListener('change', restart);
  resize(); restart();
})();

const $ = id => document.getElementById(id);
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = buf => btoa(Array.from(new Uint8Array(buf), b => String.fromCharCode(b)).join(''));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const wait = ms => new Promise(r => setTimeout(r, ms));
const ITER = 600000, LOCK_AFTER = 5 * 60 * 1000;
const svg = (d, size = 18, extra = '') => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
const I = {
  eye: svg('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>'),
  eyeOff: svg('<path d="M3 3l18 18"/><path d="M10.6 5.6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.9 3.7M6.6 6.7C4 8.5 2.5 12 2.5 12S6 18.5 12 18.5c1.7 0 3.2-.5 4.5-1.2"/><path d="M9.9 9.9a2.8 2.8 0 0 0 4.2 4.2"/>'),
  search: svg('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>'),
  lock: svg('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/><circle cx="12" cy="15.5" r="1" fill="currentColor"/>', 20),
  key: svg('<circle cx="8" cy="15" r="3.8"/><path d="M10.7 12.3 19.5 3.5M16.5 6.5l2.5 2.5M14 9l2 2"/>', 20),
  upload: svg('<path d="M12 15.5V4.5M7.5 9 12 4.5 16.5 9"/><path d="M4.5 15v2.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V15"/>', 20),
  plus: svg('<path d="M12 5v14M5 12h14"/>', 18, 'stroke-width="2"'),
  edit: svg('<path d="M14.5 5.5l4 4L8.5 19.5H4.5v-4z"/><path d="M12.5 7.5l4 4"/>', 16),
  vault: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="12" cy="12" r="3.5"/><path d="M12 8.5v1M12 14.5v1M8.5 12h1M14.5 12h1"/>', 40, 'stroke-width="1.4"'),
  camera: svg('<path d="M4 8.5a2 2 0 0 1 2-2h2l1.5-2h5l1.5 2h2a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="12.8" r="3.5"/>'),
  ok: svg('<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.8"/>', 18),
};
document.querySelectorAll('.eye').forEach(b => b.innerHTML = I.eye);
$('change').innerHTML = I.key;
$('lock-btn').innerHTML = I.lock;
$('add').innerHTML = I.plus + 'Add';
$('search').insertAdjacentHTML('afterbegin', I.search);
$('scan').innerHTML = I.camera + 'Scan QR code';
$('picture-text').textContent = 'Choose a picture';
$('picture').insertAdjacentHTML('afterbegin', I.upload);

/* ripple on every .rip */
document.addEventListener('pointerdown', e => {
  const el = e.target.closest('.rip, .item'); if (!el || el.disabled) return;
  const r = el.getBoundingClientRect(), size = Math.max(r.width, r.height) * 2.2;
  const s = document.createElement('span'); s.className = 'ripple';
  s.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px`;
  el.append(s); s.addEventListener('animationend', () => s.remove());
});

/* show / hide toggles */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-toggle]'); if (!t) return;
  const input = $(t.dataset.toggle), show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  t.innerHTML = show ? I.eyeOff : I.eye;
  t.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
});

/* dialogs with close animation */
function closeDialog(d) {
  if (!d.open || d.classList.contains('closing')) return;
  d.classList.add('closing');
  setTimeout(() => { d.classList.remove('closing'); d.close(); }, 190);
}
document.querySelectorAll('dialog').forEach(d => {
  d.addEventListener('cancel', e => { e.preventDefault(); closeDialog(d); });
  d.addEventListener('click', e => { if (e.target === d) closeDialog(d); });
  d.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => closeDialog(d)));
});

/* ---------- crypto and storage ---------- */
async function derive(password, salt, iter) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, 512));
  const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { key, auth: b64(bits.slice(32)) };
}
async function encrypt(key, list) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv: b64(iv), ct: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify({ accounts: list })))) };
}
async function api(body) {
  let r;
  try {
    r = await fetch('/api/2fa', body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
  } catch { throw new Error("Couldn't connect. Check your internet and try again."); }
  const res = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(res.error || 'Something went wrong. Try again.');
  return res;
}
// Cloudflare can serve a copy up to a minute old. Saving on top of one would drop the newest
// account, so this device remembers the last version it saw and refuses anything older.
const seen = {
  get version() { try { return +localStorage.getItem('neo-2fa-version') || 0; } catch { return 0; } },
  set version(v) { try { localStorage.setItem('neo-2fa-version', v); } catch {} },
};
const STALE = 'Your last change is still being saved. Try again in a minute.';

let session = null, accounts = [];   // session: { key, auth, version }
async function save(list, extra = {}) {
  const body = { action: 'save', auth: session.auth, version: session.version, ...await encrypt(extra.key || session.key, list) };
  if (extra.key) Object.assign(body, { newAuth: extra.auth, salt: extra.salt, iter: ITER });
  const { version } = await api(body);
  seen.version = version;
  if (!session) return;   // locked while saving
  session.version = version;
  if (extra.key) Object.assign(session, { key: extra.key, auth: extra.auth });
  accounts = list;
}
async function newPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { ...await derive(password, salt, ITER), salt: b64(salt) };
}
function busy(btn, text) {
  const before = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<span class="spin"></span>${text}`;
  return () => { btn.disabled = false; btn.innerHTML = before; };
}

/* ---------- unlock, first visit, lock ---------- */
async function start() {
  $('lock').hidden = false;
  try {
    const { ready } = await api();
    if (!ready && !seen.version) { $('lock').hidden = true; $('setup').hidden = false; $('s-vault').focus(); }
  } catch (ex) { $('unlock-error').textContent = ex.message; }
}
function open() {
  $('lock').hidden = $('setup').hidden = true;
  $('app').hidden = false;
  $('q').value = '';
  renderList(); armTimer();
}
$('unlock-form').addEventListener('submit', async e => {
  e.preventDefault();
  const err = $('unlock-error'), done = busy($('unlock-btn'), 'Unlocking');
  err.textContent = '';
  try {
    const info = await api();
    if (!info.ready) throw new Error(seen.version ? STALE : 'Not set up yet. Reload the page.');
    const { key, auth } = await derive($('master').value, unb64(info.salt), info.iter);
    const v = await api({ action: 'open', auth });
    if (v.version < seen.version) throw new Error(STALE);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(v.iv) }, key, unb64(v.ct));
    accounts = JSON.parse(dec.decode(plain)).accounts;
    session = { key, auth, version: v.version };
    seen.version = v.version;
    $('master').value = '';
    $('lock-icon').classList.add('open');
    await wait(380);
    $('lock').classList.add('leaving');
    await wait(420);
    $('lock').classList.remove('leaving'); $('lock-icon').classList.remove('open');
    open();
  } catch (ex) {
    err.textContent = ex.message;
    const w = $('master-wrap'); w.classList.remove('shake'); void w.offsetWidth; w.classList.add('shake');
    $('master').select();
  } finally { done(); }
});
$('setup-form').addEventListener('submit', async e => {
  e.preventDefault();
  const err = $('s-error'), password = $('s-new').value;
  err.textContent = '';
  if (password !== $('s-new2').value) { err.textContent = "The new passwords don't match."; return; }
  if (password === $('s-vault').value) { err.textContent = 'Pick a different password from your vault, so one leak can never open both.'; return; }
  const done = busy($('s-save'), 'Setting up');
  try {
    const info = await api();
    if (info.ready) throw new Error('This is already set up. Reload the page.');
    const [vault, next] = await Promise.all([derive($('s-vault').value, unb64(info.salt), info.iter), newPassword(password)]);
    const { version } = await api({ action: 'setup', vaultAuth: vault.auth, newAuth: next.auth, salt: next.salt, iter: ITER, ...await encrypt(next.key, []) });
    seen.version = version;
    session = { key: next.key, auth: next.auth, version };
    accounts = [];
    $('setup-form').reset();
    open();
  } catch (ex) { err.textContent = ex.message; }
  finally { done(); }
});
function lock() {
  session = null; accounts = [];
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  document.querySelectorAll('form').forEach(f => f.reset());
  $('live-code').textContent = '';
  $('list').innerHTML = '';
  $('app').hidden = true; $('lock').hidden = false;
  $('unlock-error').textContent = '';
  $('master').focus();
}
$('lock-btn').onclick = lock;
let timer, hiddenAt = 0;
function armTimer() { clearTimeout(timer); if (session) timer = setTimeout(lock, LOCK_AFTER); }
['pointerdown', 'keydown', 'scroll'].forEach(ev => addEventListener(ev, armTimer, { passive: true }));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); stopCamera(); }
  else if (session && Date.now() - hiddenAt > LOCK_AFTER) lock();
});

let toastTimer;
function toast(msg) {
  const t = $('toast'); t.innerHTML = I.ok + esc(msg); t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 1900);
}

/* ---------- the codes ---------- */
const palette = ['#f28b82','#fbbc04','#fff475','#ccff90','#a7ffeb','#cbf0f8','#aecbfa','#d7aefb','#fdcfe8','#e6c9a8'];
function avatar(name) {
  let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `<span class="avatar" style="background:${palette[h % palette.length]}" aria-hidden="true">${esc([...name][0].toUpperCase())}</span>`;
}
function renderList() {
  const q = $('q').value.trim().toLowerCase();
  const list = accounts.filter(a => (a.name + ' ' + a.account).toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name));
  $('search').hidden = accounts.length < 6;
  $('list').innerHTML = `<div class="list">${list.map(a => `<div class="code-row" data-id="${esc(a.id)}">
    <button class="item" data-copy aria-label="Copy the code for ${esc(a.name)}">${avatar(a.name)}<span class="who"><span>${esc(a.name)}</span>${a.account ? `<span class="acc">${esc(a.account)}</span>` : ''}</span>
      <span class="code">${'•'.repeat(a.otp.digits)}</span><svg class="timer" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.9"/><circle class="on" cx="18" cy="18" r="15.9"/></svg></button>
    <button class="icon-btn rip" data-edit aria-label="Edit ${esc(a.name)}">${I.edit}</button></div>`).join('')
    || `<div class="empty">${accounts.length ? 'No matches' : `${I.vault}<span>No codes yet.</span><span>Select <b>Add</b> to set up your first one.</span>`}</div>`}</div>`;
  tick();
}
$('q').oninput = renderList;
$('list').onclick = async e => {
  const a = accounts.find(x => x.id === e.target.closest('.code-row')?.dataset.id);
  if (!a) return;
  if (e.target.closest('[data-edit]')) return openEditor(a);
  // Safari only allows copying right after the tap, so the code on screen is copied, not a new one.
  const shown = e.target.closest('.code-row').querySelector('.code').textContent.replace(/\s/g, '');
  if (!/^\d+$/.test(shown)) return;
  try { await navigator.clipboard.writeText(shown); toast(`${a.name} code copied`); } catch { toast("Couldn't copy"); }
};
async function tick() {
  const now = Date.now();
  for (const row of document.querySelectorAll('.code-row')) {
    const a = accounts.find(x => x.id === row.dataset.id);
    if (!a) continue;
    const code = row.querySelector('.code'), ring = row.querySelector('.timer'), left = secondsLeft(a.otp, now);
    code.classList.toggle('late', left <= 5);
    ring.classList.toggle('late', left <= 5);
    ring.querySelector('.on').style.strokeDashoffset = 100 * (1 - left / a.otp.period);
    const step = String(Math.floor(now / 1000 / a.otp.period));
    if (code.dataset.step !== step) { code.dataset.step = step; codeFor(a.otp, now).then(c => { if (code.dataset.step === step) code.textContent = spaced(c); }); }
  }
  showLive(now);
}
setInterval(() => { if (session) tick(); }, 500);

/* ---------- add and edit ---------- */
let editing = null, key = null;   // key: what parseKey made of the setup key
function openEditor(a = null) {
  editing = a; key = null;
  $('edit-form').reset();
  $('edit-title').textContent = a ? 'Edit' : 'Add a 2FA code';
  $('key-part').hidden = $('keep').hidden = !!a;
  $('delete').hidden = !a;
  $('key-error').textContent = '';
  if (a) { $('f-name').value = a.name; $('f-account').value = a.account; }
  readKey();
  $('editor').showModal();
}
$('add').onclick = () => openEditor();
function readKey() {
  const text = $('f-key').value.trim();
  key = null; $('key-error').textContent = '';
  if (text) {
    try { key = parseKey(text); } catch (ex) { $('key-error').textContent = ex.message; }
  }
  if (key?.account && !$('f-account').value) $('f-account').value = key.account;
  if (key?.issuer && !$('f-name').value) $('f-name').value = key.issuer;
  $('live').hidden = !key;
  showLive(); validate();
}
async function showLive(now = Date.now()) {
  const k = key;
  if (!k) return;
  const c = await codeFor(k.otp, now);
  if (key === k) $('live-code').textContent = spaced(c);
}
function validate() { $('edit-save').disabled = !$('f-name').value.trim() || (!editing && !key); }
$('f-key').addEventListener('input', readKey);
$('f-name').addEventListener('input', validate);

$('edit-form').addEventListener('submit', async e => {
  e.preventDefault();
  const name = $('f-name').value.trim(), account = $('f-account').value.trim();
  const twin = !editing && accounts.find(a => a.otp.secret === key.otp.secret);
  if (twin) { $('key-error').textContent = `You already have this key saved as ${twin.name}.`; return; }
  const done = busy($('edit-save'), 'Saving');
  try {
    await save(editing ? accounts.map(a => a.id === editing.id ? { ...a, name, account } : a)
      : [...accounts, { id: crypto.randomUUID(), name, account, otp: key.otp, created: Date.now() }]);
    if (!session) return;
    closeDialog($('editor')); renderList(); toast('Saved');
  } catch (ex) { toast(ex.message); }
  finally { done(); validate(); }
});
$('delete').onclick = () => {
  $('confirm-text').textContent = `Turn off 2FA on ${editing.name} first, or you could be locked out of ${editing.account || 'your account'}. You can't undo this.`;
  $('confirm').showModal();
};
$('confirm-form').addEventListener('submit', async e => {
  e.preventDefault();
  const done = busy($('confirm-yes'), 'Deleting');
  try {
    await save(accounts.filter(a => a.id !== editing.id));
    if (!session) return;
    closeDialog($('confirm')); closeDialog($('editor')); renderList(); toast('Deleted');
  } catch (ex) { toast(ex.message); }
  finally { done(); }
});

/* ---------- QR codes ---------- */
// Pictures and camera frames are read on this device and never uploaded.
let reader;
const loadReader = () => reader ||= import('/vendor/jsqr.js?v=20261226032922').then(m => m.default).catch(ex => { reader = null; throw ex; });
const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
function readQR(jsQR, source, w, h, size) {
  const scale = Math.min(1, size / Math.max(w, h));
  canvas.width = Math.max(1, Math.round(w * scale)); canvas.height = Math.max(1, Math.round(h * scale));
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);   // see-through pictures
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const text = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data;
  canvas.width = canvas.height = 1;
  return text;
}
function useQR(text) {
  $('f-key').value = text;
  readKey();
  if (key) { $('f-name').value.trim() ? $('f-account').focus() : $('f-name').focus(); }
}
async function readPicture(file) {
  $('key-error').textContent = '';
  const url = URL.createObjectURL(file);
  try {
    const jsQR = await loadReader(), img = new Image();
    img.src = url;
    await img.decode().catch(() => { throw new Error("That picture couldn't be opened."); });
    let text;
    for (const size of [2400, 1200, 700, 350]) if ((text = readQR(jsQR, img, img.naturalWidth, img.naturalHeight, size))) break;
    if (!text) throw new Error('No QR code found in that picture. Try a closer, sharper one.');
    useQR(text);
  } catch (ex) { $('key-error').textContent = ex.message; }
  finally { URL.revokeObjectURL(url); }
}
$('file').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) readPicture(f); });
addEventListener('paste', e => {
  const file = [...e.clipboardData.files].find(f => f.type.startsWith('image/'));
  if (file && $('editor').open && !editing) { e.preventDefault(); readPicture(file); }
});

let stream = null, scanning = 0;
function stopCamera() {
  scanning++;
  stream?.getTracks().forEach(t => t.stop());
  stream = null;
  $('video').srcObject = null;
  $('camera').hidden = true; $('pick').hidden = false;
}
$('editor').addEventListener('close', () => { stopCamera(); key = null; $('f-key').value = ''; });
$('scan').onclick = async () => {
  const run = ++scanning, video = $('video');
  $('key-error').textContent = '';
  try {
    if (!navigator.mediaDevices) throw new Error();
    const [jsQR, s] = await Promise.all([loadReader(), navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } })]);
    if (run !== scanning) { s.getTracks().forEach(t => t.stop()); return; }   // closed while the camera was starting
    stream = s; video.srcObject = s;
    $('camera').hidden = false; $('pick').hidden = true;
    await video.play();
    while (run === scanning) {
      const text = video.videoWidth && readQR(jsQR, video, video.videoWidth, video.videoHeight, 800);
      if (text) { stopCamera(); useQR(text); return; }
      armTimer();
      await wait(150);
    }
  } catch (ex) {
    if (run !== scanning) return;
    stopCamera();
    $('key-error').textContent = ex.name === 'NotAllowedError' ? 'The camera is blocked. Allow it for this site, or choose a picture.' : "The camera couldn't be opened. Choose a picture instead.";
  }
};

/* ---------- change password ---------- */
$('change').onclick = () => { $('password-form').reset(); $('p-error').textContent = ''; $('password').showModal(); };
$('password-form').addEventListener('submit', async e => {
  e.preventDefault();
  const err = $('p-error'), done = busy($('p-save'), 'Changing');
  err.textContent = '';
  try {
    if ($('p-new').value !== $('p-new2').value) throw new Error("The new passwords don't match.");
    const info = await api();
    const [old, next] = await Promise.all([derive($('p-old').value, unb64(info.salt), info.iter), newPassword($('p-new').value)]);
    if (old.auth !== session?.auth) throw new Error('The current password is wrong.');
    await save(accounts, next);
    closeDialog($('password')); toast('Password changed');
  } catch (ex) { err.textContent = ex.message; }
  finally { done(); }
});

start();
