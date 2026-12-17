// NEO Passwords: background service.
//
// Holds the unlocked vault. The vault is the same end-to-end encrypted vault
// the website uses: PBKDF2-SHA256 turns the master password into an AES-GCM key
// (first 32 bytes) and a write token (last 32 bytes). The server only ever sees
// ciphertext. While unlocked, the key lives in chrome.storage.session (memory
// only, never written to disk, not readable by web pages or content scripts),
// and the vault locks itself after 15 minutes without use.

const API = 'https://passwords.neoragdoll.co.uk';
const LOCK_MINUTES = 15;
const enc = new TextEncoder(), dec = new TextDecoder();

function b64(buf) {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

// ---------- hosts ----------
function host(site) {
  let s = String(site || '').trim().toLowerCase();
  if (s.startsWith('android://')) { const m = s.match(/@([^/]+)/); return m ? m[1].split('.').reverse().join('.') : s; }
  try { s = new URL(/^[a-z][a-z0-9+.-]*:\/\//.test(s) ? s : 'https://' + s).host || s; } catch {}
  return s.replace(/^www\./, '');
}
// The part of a host that identifies the site, e.g. login.live.com → live.com, signin.ebay.co.uk → ebay.co.uk.
function baseDomain(h) {
  const parts = h.split('.');
  if (parts.length <= 2 || /^\d+(\.\d+)+$/.test(h)) return h;
  const two = parts.slice(-2).join('.');
  return /^(co|com|org|net|gov|ac|edu)\.[a-z]{2}$/.test(two) ? parts.slice(-3).join('.') : two;
}
function matchesFor(pageHost) {
  if (!mem) return [];
  const base = baseDomain(pageHost);
  return mem.data.entries
    .filter(e => e.password && baseDomain(host(e.site)) === base)
    .sort((a, b) => (host(b.site) === pageHost) - (host(a.site) === pageHost) || (b.updated || 0) - (a.updated || 0));
}

// ---------- crypto ----------
async function derive(password, salt, iter) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, 512));
  return { raw: bits.slice(0, 32), auth: b64(bits.slice(32)) };
}
const importKey = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
async function fetchVault() {
  const r = await fetch(API + '/api/vault', { cache: 'no-store' });
  if (!r.ok) throw new Error("Couldn't reach your vault. Check your connection.");
  return r.json();
}
async function decryptVault(v, key) {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(v.iv) }, key, unb64(v.ct));
  const data = JSON.parse(dec.decode(plain));
  data.entries ||= [];
  return data;
}

// ---------- session ----------
let mem = null;   // { key, auth, version, data }
let restoring = null;

async function restore() {
  if (mem) return mem;
  if (!restoring) {
    restoring = (async () => {
      const { neo } = await chrome.storage.session.get('neo');
      if (!neo) return null;
      try {
        const key = await importKey(unb64(neo.raw));
        const v = await fetchVault();
        mem = { key, auth: neo.auth, version: v.version, data: await decryptVault(v, key) };
        return mem;
      } catch {
        return null;
      }
    })().finally(() => { restoring = null; });
  }
  return restoring;
}

async function unlock(password) {
  const v = await fetchVault();
  const { raw, auth } = await derive(password, unb64(v.salt), v.iter);
  const key = await importKey(raw);
  let data;
  try { data = await decryptVault(v, key); } catch { throw new Error('Wrong password. Try again.'); }
  mem = { key, auth, version: v.version, data };
  await chrome.storage.session.set({ neo: { raw: b64(raw), auth } });
  touch();
  refreshBadges();
}

async function lock() {
  mem = null;
  await chrome.storage.session.remove('neo');
  chrome.alarms.clear('neo-lock');
  refreshBadges();
}

function touch() {
  chrome.alarms.create('neo-lock', { delayInMinutes: LOCK_MINUTES });
}
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'neo-lock') lock(); });

// Encrypt and upload. If the vault changed elsewhere, fetch the latest copy,
// re-apply this change on top of it, and try once more.
async function save(change) {
  for (let attempt = 0; attempt < 2; attempt++) {
    change(mem.data);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, mem.key, enc.encode(JSON.stringify(mem.data)));
    const r = await fetch(API + '/api/vault', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ auth: mem.auth, version: mem.version, iv: b64(iv), ct: b64(ct) }),
    });
    const res = await r.json().catch(() => ({}));
    if (r.ok) { mem.version = res.version; refreshBadges(); return; }
    if (r.status !== 409) throw new Error(res.error || "Couldn't save to your vault.");
    const v = await fetchVault();
    mem.data = await decryptVault(v, mem.key);
    mem.version = v.version;
  }
  throw new Error('Your vault was changed somewhere else. Try again.');
}

// ---------- passwords ----------
function generate(length = 20, symbols = true) {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789'];
  if (symbols) sets.push('!@#$%^&*-_=+?');
  const all = sets.join('');
  const pick = set => set[crypto.getRandomValues(new Uint32Array(1))[0] % set.length];
  const out = sets.map(pick);   // at least one of each kind
  while (out.length < length) out.push(pick(all));
  for (let i = out.length - 1; i > 0; i--) {   // shuffle
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.join('');
}

// Logins typed into pages, waiting for the user to save them (per tab).
const pending = new Map();

function pendingAction(p) {
  if (!mem) return 'locked';
  const same = mem.data.entries.find(e => baseDomain(host(e.site)) === baseDomain(p.host) && (e.username || '') === (p.username || ''));
  if (same && same.password === p.password) return null;
  return same ? 'update' : 'save';
}

// ---------- badge: how many logins are saved for the site in each tab ----------
const tabHosts = new Map();
function setBadge(tabId) {
  const h = tabHosts.get(tabId);
  const n = h && mem ? matchesFor(h).length : 0;
  chrome.action.setBadgeText({ tabId, text: n ? String(n) : '' }).catch(() => {});
  chrome.action.setBadgeBackgroundColor({ tabId, color: '#ff3346' }).catch(() => {});
}
function refreshBadges() { for (const id of tabHosts.keys()) setBadge(id); }
chrome.tabs?.onRemoved?.addListener(id => { tabHosts.delete(id); pending.delete(id); });

// ---------- messages ----------
// Only the extension's own pages (the popup) come from the extension's address; content scripts report the web page's.
const fromPopup = sender => sender.id === chrome.runtime.id && (sender.origin || new URL(sender.url || 'about:blank').origin) === `chrome-extension://${chrome.runtime.id}`;
const senderHost = sender => { try { return host(new URL(sender.url || sender.tab?.url || '').host); } catch { return ''; } };

async function handle(msg, sender) {
  await restore();
  if (mem) touch();
  const tabId = sender.tab?.id;
  switch (msg.type) {
    case 'state':
      return { unlocked: !!mem, count: mem ? mem.data.entries.length : 0 };
    case 'unlock':
      if (!fromPopup(sender)) throw new Error('Not allowed');
      await unlock(msg.password);
      return { ok: true };
    case 'lock':
      if (!fromPopup(sender)) throw new Error('Not allowed');
      await lock();
      return { ok: true };
    case 'entries':
      // The full vault only ever goes to the extension's own popup.
      if (!fromPopup(sender)) throw new Error('Not allowed');
      return mem ? { entries: mem.data.entries } : { locked: true };
    case 'hello': {
      const h = senderHost(sender);
      if (tabId != null) { tabHosts.set(tabId, h); setBadge(tabId); }
      return { unlocked: !!mem };
    }
    case 'matches': {
      // Pages only learn usernames for their own site, never passwords, until the user picks one.
      const h = senderHost(sender);
      return mem ? { unlocked: true, accounts: matchesFor(h).map(e => ({ id: e.id, username: e.username || '', site: host(e.site) })) } : { unlocked: false };
    }
    case 'fill': {
      if (!mem) return { locked: true };
      const e = mem.data.entries.find(x => x.id === msg.id);
      if (!e || baseDomain(host(e.site)) !== baseDomain(senderHost(sender))) throw new Error('No such login for this site');
      return { username: e.username || '', password: e.password };
    }
    case 'generate':
      return { password: generate(msg.length || 20, msg.symbols !== false) };
    case 'captured': {
      if (tabId == null || !msg.password) return {};
      const h = senderHost(sender);
      pending.set(tabId, { host: h, username: msg.username || '', password: msg.password, at: Date.now() });
      return {};
    }
    case 'pending': {
      const p = tabId != null && pending.get(tabId);
      if (!p || Date.now() - p.at > 3 * 60 * 1000 || baseDomain(p.host) !== baseDomain(senderHost(sender))) return { action: null };
      const action = pendingAction(p);
      if (action === null) { pending.delete(tabId); return { action: null }; }
      return { action, host: p.host, username: p.username };
    }
    case 'confirmSave': {
      const p = tabId != null && pending.get(tabId);
      if (!p) return { ok: false };
      if (!mem) return { locked: true };
      const now = Date.now();
      await save(data => {
        const same = data.entries.find(e => baseDomain(host(e.site)) === baseDomain(p.host) && (e.username || '') === (p.username || ''));
        if (same) Object.assign(same, { password: p.password, updated: now });
        else data.entries.push({ id: crypto.randomUUID(), site: p.host, username: p.username, password: p.password, note: '', created: now, updated: now });
      });
      pending.delete(tabId);
      return { ok: true };
    }
    case 'dismissPending':
      if (tabId != null) pending.delete(tabId);
      return {};
    case 'openPopup':
      try { await chrome.action.openPopup(); return { ok: true }; } catch { return { ok: false }; }
    default:
      throw new Error('Unknown request');
  }
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  handle(msg, sender).then(reply, err => reply({ error: err.message || String(err) }));
  return true;
});
