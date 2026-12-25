// NEO Passwords: in-page helper.
//
// Puts a small NEO badge in login fields. Clicking it (or focusing a login
// field when there's a saved login) opens a menu to fill a saved account, or
// on sign-up and change-password forms, to fill a freshly generated strong
// password. After a form is submitted, offers to save or update the login.
// All of its UI lives in a closed shadow root, so pages can't restyle or read it.
(() => {
  if (window.top !== window || window.__neoPasswords) return;
  window.__neoPasswords = true;

  // On the vault's own site, just say hello so it stops suggesting the extension.
  if (location.hostname === 'passwords.neoragdoll.co.uk') {
    document.documentElement.dataset.neoExtension = chrome.runtime.getManifest().version;
    return;
  }

  const ask = msg => new Promise(resolve => {
    try {
      chrome.runtime.sendMessage(msg, res => resolve(chrome.runtime.lastError ? { error: chrome.runtime.lastError.message } : res || {}));
    } catch { resolve({ error: 'disconnected' }); }
  });
  const ICON = chrome.runtime.getURL('icons/icon-32.png');
  const FONT = 'NEO Passwords Pixel';   // its own name, so a page that has NEO Pixel 8 can't clash with it

  // ---------- one shadow root for everything we draw ----------
  const hostEl = document.createElement('neo-passwords');
  hostEl.style.cssText = 'all:initial;position:absolute;top:0;left:0;width:0;height:0;z-index:2147483647';
  const root = hostEl.attachShadow({ mode: 'closed' });
  root.innerHTML = `<style>
    *{box-sizing:border-box;font:var(--f16,16px)/1.25 "${FONT}",system-ui,sans-serif;font-synthesis:none}
    .badge{position:absolute;width:22px;height:22px;border-radius:50%;border:0;padding:0;cursor:pointer;background:#000 url(${ICON}) center/cover;box-shadow:0 0 0 1.5px #ff3346,0 2px 8px #0006;opacity:.92;transition:transform .15s,opacity .15s}
    .badge:hover{transform:scale(1.12);opacity:1}
    .menu{position:absolute;width:max-content;min-width:320px;max-width:min(440px,calc(100vw - 16px));background:rgba(22,22,26,.97);color:#e8e8ea;border:1px solid #ffffff1f;border-radius:14px;box-shadow:0 18px 50px #000a,0 0 0 1px #0006;padding:6px;backdrop-filter:blur(16px);animation:pop .16s cubic-bezier(.2,.8,.2,1)}
    @keyframes pop{from{opacity:0;transform:translateY(-4px) scale(.98)}}
    .head{display:flex;align-items:center;gap:8px;padding:8px 10px 6px;color:#9aa0a6;text-transform:uppercase}
    .head img{width:16px;height:16px;border-radius:50%}
    .row{display:flex;align-items:center;gap:10px;width:100%;border:0;background:none;color:inherit;text-align:left;padding:9px 10px;border-radius:9px;cursor:pointer}
    .row:hover,.row:focus-visible{background:#ffffff12;outline:none}
    .av{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;background:#a8c7fa;color:#062e6f;flex:none}
    .av.gen{background:linear-gradient(135deg,#ff3346,#a073ff);color:#fff}
    .who{display:grid;min-width:0}.who b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.who span{color:#9aa0a6;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .note{padding:8px 10px 10px;color:#9aa0a6}
    .sep{height:1px;background:#ffffff14;margin:4px 6px}
    .bar{position:fixed;top:16px;right:16px;width:420px;max-width:calc(100vw - 32px);background:rgba(22,22,26,.97);color:#e8e8ea;border:1px solid #ffffff1f;border-radius:16px;box-shadow:0 20px 60px #000b;padding:14px;backdrop-filter:blur(16px);animation:slide .35s cubic-bezier(.2,.9,.25,1)}
    @keyframes slide{from{opacity:0;transform:translateY(-14px)}}
    .bar.out{transition:opacity .2s,transform .2s;opacity:0;transform:translateY(-10px)}
    .bar-top{display:flex;gap:10px;align-items:center;margin-bottom:10px}
    .bar-top img{width:30px;height:30px;border-radius:50%;box-shadow:0 0 0 1.5px #ff3346}
    .bar-top b{display:block}
    .bar-top span{color:#9aa0a6}
    .cred{background:#ffffff0d;border:1px solid #ffffff14;border-radius:10px;padding:8px 10px;display:grid;gap:2px;margin-bottom:12px}
    .cred span{color:#9aa0a6}
    .acts{display:flex;gap:8px;justify-content:flex-end}
    .btn{border-radius:100px;padding:7px 16px;border:1px solid #0b57d0;background:none;color:#a8c7fa;cursor:pointer}
    .btn.fill{background:#a8c7fa;color:#062e6f;border-color:#a8c7fa}
    .btn:hover{filter:brightness(1.12)}
    .toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:rgba(22,22,26,.97);color:#e8e8ea;border:1px solid #ffffff1f;border-radius:100px;padding:10px 16px 10px 12px;display:flex;gap:8px;align-items:center;box-shadow:0 12px 40px #000a;animation:slide .3s cubic-bezier(.2,.9,.25,1)}
    .toast img{width:18px;height:18px;border-radius:50%}
  </style>`;
  // A font can't be declared inside a shadow root, so it is added to the page, once there is something to show.
  let fontAdded = false;
  function addFont() {
    if (fontAdded) return;
    fontAdded = true;
    const font = new FontFace(FONT, `url(${chrome.runtime.getURL('neo-pixel-8.woff2')})`);
    document.fonts.add(font);
    font.load().catch(() => {});   // the system font is used instead
    sharpText();
    addEventListener('resize', sharpText);
  }
  // A size where every pixel of the font covers whole screen pixels, also on scaled screens and zoomed pages.
  function sharpText() {
    const r = devicePixelRatio, fit = r < 1 ? Math.round : Math.floor;
    hostEl.style.setProperty('--f16', `${8 * Math.max(1, fit(2 * r)) / r}px`);
  }
  const mount = () => { addFont(); if (!hostEl.isConnected) document.documentElement.append(hostEl); };

  // ---------- finding login fields ----------
  const visible = el => {
    if (!el.isConnected || el.disabled || el.readOnly) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 40 || r.height < 14) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > .05;
  };
  const scopeOf = el => el.form || el.closest('form, [role=dialog], main, section, div[class*=login i], div[class*=signin i]') || document.body;
  const passwordsIn = scope => [...scope.querySelectorAll('input[type=password]')].filter(visible);
  function usernameFor(pw) {
    const scope = scopeOf(pw);
    const inputs = [...scope.querySelectorAll('input')].filter(i => visible(i) && /^(text|email|tel|)$/.test(i.type) && !/search|captcha|code|otp/i.test(i.name + i.id + i.autocomplete));
    const before = inputs.filter(i => i.compareDocumentPosition(pw) & Node.DOCUMENT_POSITION_FOLLOWING);
    return inputs.find(i => /username|email/.test(i.autocomplete)) || before.at(-1) || null;
  }
  // Which password fields want a brand new password (sign-up or change-password forms)?
  function newPasswordFields(pw) {
    const all = passwordsIn(scopeOf(pw));
    const explicit = all.filter(i => i.autocomplete === 'new-password');
    if (explicit.length) return explicit;
    if (all.length >= 3) return all.slice(1);            // current, new, confirm
    if (all.length === 2) return all[0].autocomplete === 'current-password' ? all.slice(1) : all;
    return /sign.?up|register|create|join|change|reset|new.?password/i.test(location.pathname + ' ' + (pw.name || '') + ' ' + (pw.id || '')) ? all : [];
  }
  function currentPasswordField(pw) {
    const all = passwordsIn(scopeOf(pw));
    const fresh = newPasswordFields(pw);
    return all.find(i => !fresh.includes(i)) || null;
  }

  // ---------- filling ----------
  let quietUntil = 0;   // don't pop the menu open again because we just moved focus while filling
  function setValue(input, value) {
    quietUntil = Date.now() + 1200;
    const proto = Object.getPrototypeOf(input);
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set || Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    input.focus();
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    const old = input.style.boxShadow;
    input.style.transition = 'box-shadow .3s';
    input.style.boxShadow = '0 0 0 2px #6dd58c';
    setTimeout(() => { input.style.boxShadow = old; }, 900);
  }
  async function fillAccount(id, anchor) {
    const res = await ask({ type: 'fill', id });
    if (!res.password) return;
    const pw = anchor.type === 'password' ? anchor : passwordsIn(scopeOf(anchor))[0];
    const user = pw ? usernameFor(pw) : anchor;
    if (user && res.username) setValue(user, res.username);
    const target = pw && (currentPasswordField(pw) || pw);
    if (target) setValue(target, res.password);
    closeMenu();
  }
  let generated = null;
  async function fillGenerated(pw) {
    const { password } = await ask({ type: 'generate', length: 20 });
    if (!password) return;
    generated = password;
    for (const f of newPasswordFields(pw)) setValue(f, password);
    // On a change-password form, fill the current password too when there's exactly one saved login.
    const cur = currentPasswordField(pw);
    if (cur && !cur.value) {
      const m = await ask({ type: 'matches' });
      if (m.accounts?.length === 1) {
        const old = await ask({ type: 'fill', id: m.accounts[0].id });
        if (old.password) setValue(cur, old.password);
      }
    }
    closeMenu();
    toast('Strong password filled. NEO will offer to save it when you submit.');
  }

  // ---------- badges ----------
  const badges = new Map();   // input -> badge element
  function place(input, badge) {
    const r = input.getBoundingClientRect();
    badge.style.left = `${r.right + scrollX - 30}px`;
    badge.style.top = `${r.top + scrollY + (r.height - 22) / 2}px`;
    badge.style.display = visible(input) ? '' : 'none';
  }
  function addBadge(input) {
    if (badges.has(input)) return;
    mount();
    const b = document.createElement('button');
    b.className = 'badge';
    b.type = 'button';
    b.title = 'NEO Passwords';
    b.setAttribute('aria-label', 'NEO Passwords');
    b.addEventListener('mousedown', e => e.preventDefault());
    b.addEventListener('click', e => { e.stopPropagation(); openMenu(input, true); });
    root.append(b);
    badges.set(input, b);
    place(input, b);
    input.addEventListener('focus', () => openMenu(input, false));
  }
  let scanQueued = false;
  function scan() {
    scanQueued = false;
    for (const pw of document.querySelectorAll('input[type=password]')) {
      if (!visible(pw)) continue;
      addBadge(pw);
      const u = usernameFor(pw);
      if (u) addBadge(u);
    }
    for (const [input, b] of badges) {
      if (!input.isConnected) { b.remove(); badges.delete(input); } else place(input, b);
    }
  }
  const queueScan = () => { if (!scanQueued) { scanQueued = true; setTimeout(scan, 250); } };
  new MutationObserver(queueScan).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['type', 'style', 'class', 'hidden'] });
  addEventListener('resize', () => { for (const [i, b] of badges) place(i, b); }, { passive: true });
  addEventListener('scroll', () => { for (const [i, b] of badges) place(i, b); positionMenu(); }, { passive: true, capture: true });

  // ---------- the menu ----------
  let menu = null, menuFor = null, autoShown = new WeakSet();
  function closeMenu() { menu?.remove(); menu = null; menuFor = null; }
  function positionMenu() {
    if (!menu || !menuFor) return;
    const r = menuFor.getBoundingClientRect();
    menu.style.left = `${Math.max(8, Math.min(r.left + scrollX, scrollX + innerWidth - menu.offsetWidth - 10))}px`;
    menu.style.top = `${r.bottom + scrollY + 6}px`;
  }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  async function openMenu(input, clicked) {
    if (menuFor === input) return;
    if (!clicked && (autoShown.has(input) || Date.now() < quietUntil)) return;
    const res = await ask({ type: 'matches' });
    if (res.error) return;
    const pw = input.type === 'password' ? input : passwordsIn(scopeOf(input))[0];
    const fresh = pw ? newPasswordFields(pw) : [];
    const wantsNew = fresh.includes(input) || (input === pw && fresh.length > 0);
    // Only pop up on its own when there's something useful to offer.
    if (!clicked && (!res.unlocked || (!res.accounts?.length && !wantsNew))) return;
    autoShown.add(input);
    closeMenu();
    mount();
    menu = document.createElement('div');
    menu.className = 'menu';
    let html = `<div class="head"><img src="${ICON}" alt="">NEO Passwords</div>`;
    if (!res.unlocked) {
      html += `<div class="note">NEO is locked. Click the NEO icon in your toolbar and enter your master password.</div>`;
    } else {
      if (wantsNew) {
        html += `<button class="row" data-gen><span class="av gen">✦</span><span class="who"><b>Use a strong password</b><span>20 random characters, saved to NEO when you submit</span></span></button>`;
        if (res.accounts.length) html += '<div class="sep"></div>';
      }
      for (const a of res.accounts) {
        html += `<button class="row" data-id="${esc(a.id)}"><span class="av">${esc((a.username || a.site)[0] || '?').toUpperCase()}</span><span class="who"><b>${esc(a.username || 'No username')}</b><span>••••••••••  ${esc(a.site)}</span></span></button>`;
      }
      if (!res.accounts.length && !wantsNew) html += `<div class="note">No saved logins for this site yet. Sign in and NEO will offer to save it.</div>`;
    }
    menu.innerHTML = html;
    menu.addEventListener('mousedown', e => e.preventDefault());
    menu.querySelectorAll('[data-id]').forEach(b => b.addEventListener('click', () => fillAccount(b.dataset.id, input)));
    menu.querySelector('[data-gen]')?.addEventListener('click', () => fillGenerated(pw));
    root.append(menu);
    menuFor = input;
    positionMenu();
  }
  document.addEventListener('mousedown', e => { if (menu && e.target !== menuFor && !e.composedPath().includes(hostEl)) closeMenu(); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); }, true);
  // Typing means the user is doing it themselves: get out of the way.
  document.addEventListener('input', e => { if (e.isTrusted && menu) closeMenu(); }, true);

  // ---------- catching submitted logins ----------
  let lastSent = '';
  function capture(fromEl) {
    const pw = (fromEl?.type === 'password' && fromEl) || passwordsIn(scopeOf(fromEl || document.body)).find(i => i.value) || [...document.querySelectorAll('input[type=password]')].find(i => i.value);
    if (!pw) return;
    const fresh = newPasswordFields(pw).filter(i => i.value);
    const password = (fresh[0] || pw).value;
    if (!password) return;
    const user = usernameFor(pw);
    const username = (user?.value || '').trim();
    const key = username + '\u0000' + password;
    if (key === lastSent) return;
    lastSent = key;
    ask({ type: 'captured', username, password });
    // Single-page sites often don't reload after signing in, so check back shortly.
    setTimeout(checkPending, 1800);
  }
  document.addEventListener('submit', e => capture(e.target.querySelector?.('input[type=password]') || e.target), true);
  document.addEventListener('click', e => {
    const b = e.target.closest?.('button, input[type=submit], [role=button]');
    if (!b) return;
    const scope = b.form || scopeOf(b);
    if (passwordsIn(scope).some(i => i.value) && /log|sign|submit|continue|next|save|change|update|create|register|join/i.test((b.textContent || b.value || '') + ' ' + (b.type || ''))) capture(passwordsIn(scope)[0]);
  }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target?.type === 'password') capture(e.target); }, true);

  // ---------- the save bar ----------
  let bar = null;
  async function checkPending() {
    if (bar) return;
    const res = await ask({ type: 'pending' });
    if (!res.action) return;
    mount();
    bar = document.createElement('div');
    bar.className = 'bar';
    bar.setAttribute('role', 'dialog');
    const locked = res.action === 'locked';
    const title = locked ? 'Save this login to NEO?' : res.action === 'update' ? 'Update password?' : 'Save password?';
    bar.innerHTML = `<div class="bar-top"><img src="${ICON}" alt=""><div><b>${title}</b><span>${esc(res.host || location.hostname)}</span></div></div>
      ${locked ? '<div class="note" style="padding:0 0 12px">NEO is locked. Click the NEO icon in your toolbar to unlock it, then come back to this tab.</div>'
        : `<div class="cred"><b>${esc(res.username || 'No username')}</b><span>••••••••••••</span></div>`}
      <div class="acts"><button class="btn" data-no>Not now</button>${locked ? '<button class="btn fill" data-unlock>Unlock NEO</button>' : `<button class="btn fill" data-yes>${res.action === 'update' ? 'Update' : 'Save'}</button>`}</div>`;
    root.append(bar);
    const hide = () => { bar.classList.add('out'); const b = bar; bar = null; setTimeout(() => b.remove(), 220); };
    bar.querySelector('[data-no]').onclick = () => { ask({ type: 'dismissPending' }); hide(); };
    bar.querySelector('[data-yes]')?.addEventListener('click', async () => {
      const r = await ask({ type: 'confirmSave' });
      hide();
      toast(r.ok ? (res.action === 'update' ? 'Password updated in NEO' : 'Saved to NEO') : (r.error || "Couldn't save"));
    });
    bar.querySelector('[data-unlock]')?.addEventListener('click', async () => {
      const r = await ask({ type: 'openPopup' });
      hide();
      if (!r.ok) toast('Click the NEO icon in your toolbar to unlock');
    });
  }
  function toast(text) {
    mount();
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = `<img src="${ICON}" alt=""><span></span>`;
    t.querySelector('span').textContent = text;
    root.append(t);
    setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 300); }, 2600);
  }

  // Messages from the popup (fill this login on the page).
  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg.type === 'doFill') {
      const pw = [...document.querySelectorAll('input[type=password]')].find(visible);
      const user = pw ? usernameFor(pw) : document.querySelector('input[type=email], input[autocomplete=username]');
      if (user && msg.username) setValue(user, msg.username);
      if (pw) setValue(pw, msg.password);
      reply({ ok: !!(pw || user) });
    }
  });

  ask({ type: 'hello' });
  scan();
  setTimeout(checkPending, 600);
  addEventListener('focus', () => setTimeout(checkPending, 300));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkPending(); });
})();
