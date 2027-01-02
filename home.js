// The homepage: one app at a time, like a console. apps.js has the apps, tools-cards.js draws their moving pictures.
// Opening an app grows its picture until it is the whole screen, and then goes to the app's own page. Coming back
// from an app, its picture shrinks into place again. /?apps opens with All Apps showing.
(() => {
  const apps = window.neoList, art = window.neoCards, root = document.documentElement;
  const el = h => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const session = { get(k) { try { return sessionStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch {} } };

  const CLIPS = '<svg class="ico" width="SIZE" height="SIZE" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.09 13.55A9 9 0 1 0 6.84 4.93" fill="none" stroke="#a9c4f6" stroke-width="2.4" stroke-linecap="round"/><path d="M5.48 1.87L8.98 7.47 2.9 9.25z" fill="#d9e6ff"/><circle cx="12" cy="12.3" r="3.7" fill="#ff3346"/></svg>';
  const pic = (a, s) => a.icon === 'clips' ? CLIPS.replaceAll('SIZE', s) : `<img class="px" src="${art.icon(a.icon)}" width="${s}" height="${s}" alt="" draggable="false">`;
  const line = a => art.live(a.icon).text || a.does || art.note(a.icon);
  const WIDE = 160;   // every picture is this many of its own pixels wide, and 90 high

  const home = el(`<main class="home"><header class="head"><a class="me" href="/" aria-label="NEO"><img src="/icons/icon-192.png" alt="" width="44" height="44"></a><button class="all">${pic({ icon: 'find' }, 24)}All Apps</button></header>
    <section class="stage" aria-live="polite"><div class="words"><h2></h2><p></p><a class="go">Open</a></div><div class="frame"><a class="view" tabindex="-1" aria-hidden="true"><canvas></canvas></a></div></section><nav class="reel" aria-label="Apps"></nav></main>`);
  const sheet = el(`<section class="sheet" role="dialog" aria-label="All Apps"><div class="top"><label class="find">${pic({ icon: 'find' }, 24)}<input type="search" placeholder="Search apps" aria-label="Search apps" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go"></label><button class="shut" aria-label="Close All Apps"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path fill="none" stroke="#fff" stroke-width="2" d="M2 2l12 12M14 2 2 14"/></svg></button></div><div class="grid"></div><p class="none" hidden>No app called that.</p></section>`);
  const $ = s => home.querySelector(s), view = $('.view'), screen = view.firstChild, reel = $('.reel'), words = $('.words'), go = $('.go'), all = $('.all'), box = sheet.querySelector('input'), grid = sheet.querySelector('.grid');
  document.querySelector('h1').after(home, sheet);

  // ---------- the moving pictures: only the ones that can be seen are drawn ----------
  const seen = new Map();
  const eye = new IntersectionObserver(list => { for (const e of list) e.isIntersecting ? seen.set(e.target, e.target.app) : seen.delete(e.target); });
  let hold = false, grown = null;
  const draw = now => {
    if (grown) { if (!hold) art.paint(grown.canvas, grown.app.icon, now, 0, WIDE); return; }
    if (hold) return;
    const sheeted = root.classList.contains('sheeted');
    if (!sheeted) return art.paint(screen, apps[at].icon, now, 0, WIDE);
    for (const [c, a] of seen) art.paint(c, a.icon, now, c.shift, WIDE);
  };
  const again = () => { if (still.matches) requestAnimationFrame(draw); };   // without motion, a picture is drawn when something changes
  function loop(now) { if (still.matches) return; if (!document.hidden) draw(now); requestAnimationFrame(loop); }

  // ---------- choosing ----------
  let at = -1;
  function pick(i, quiet) {
    i = (i + apps.length) % apps.length; if (i === at) return;
    const way = i > at ? 1 : -1, a = apps[i], b = reel.children[i];
    reel.children[at]?.classList.remove('on'); reel.children[at]?.removeAttribute('aria-current'); at = i; b.classList.add('on'); b.setAttribute('aria-current', 'true');
    words.querySelector('h2').textContent = a.name; tell(); go.href = view.href = a.page; home.style.setProperty('--c', a.c);
    reel.scrollTo({ left: b.offsetLeft - (reel.clientWidth - b.clientWidth) / 2, behavior: quiet || still.matches ? 'auto' : 'smooth' });
    session.set('neo-at', a.id);
    if (!quiet && !still.matches) {
      const o = { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' };
      view.animate([{ transform: `translateX(${way * 48}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], o);
      words.animate([{ transform: `translateX(${way * 24}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], o);
    }
    again();
  }
  const tell = () => { const p = words.querySelector('p'), t = at < 0 ? '' : line(apps[at]); if (p.textContent !== t) p.textContent = t; for (const c of grid.children) { const s = c.querySelector('small'), t = line(c.app); if (s.textContent !== t) s.textContent = t; } };

  // ---------- growing into an app, and shrinking back ----------
  function grow(a, from, backwards) {
    const r = from.getBoundingClientRect(), W = innerWidth, H = innerHeight, k = Math.max(W / 16, H / 9), w = Math.ceil(k * 16), h = Math.ceil(k * 9);
    const cover = el('<div class="grow" aria-hidden="true"><canvas></canvas></div>'), c = cover.firstChild;
    c.style.width = w + 'px'; c.style.height = h + 'px'; document.body.append(cover); art.paint(c, a.icon, performance.now(), 0, WIDE);
    grown = { app: a, canvas: c, cover }; hold = true;
    const o = { duration: still.matches ? 1 : backwards ? 420 : 460, easing: 'cubic-bezier(.3,.9,.25,1)', fill: 'both' }, s = Math.max(r.width / w, r.height / h);
    const small = [{ clipPath: `inset(${r.top}px ${W - r.right}px ${H - r.bottom}px ${r.left}px round 14px)` }, { transform: `translate(${r.left + (r.width - w * s) / 2}px,${r.top + (r.height - h * s) / 2}px) scale(${s})` }];
    const big = [{ clipPath: 'inset(0px 0px 0px 0px round 0px)' }, { transform: `translate(${(W - w) / 2}px,${(H - h) / 2}px) scale(1)` }];
    const run = [cover, c].map((e, i) => e.animate(backwards ? [big[i], small[i]] : [small[i], big[i]], o));
    return Promise.all(run.map(m => m.finished)).then(() => { hold = false; }, () => {});
  }
  const clear = () => { grown?.cover.remove(); grown = null; hold = false; root.classList.remove('sky-rest'); };
  async function open(a, from) {
    if (grown) return;
    window.neoRecent.add(a.id); session.set('neo-into', a.id);
    await grow(a, from);
    if (!grown) return;
    root.classList.add('sky-rest'); location.href = a.page;
  }
  async function home_from(id) {   // back from an app
    const i = apps.findIndex(a => a.id === id); session.set('neo-into'); clear(); if (i < 0) return;
    root.classList.remove('sheeted'); pick(i, true); await grow(apps[i], view, true); clear(); again();
  }
  // A new tab, a download or a middle click is the browser's own business
  const plain = e => !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button);
  const start = (a, from) => e => { if (!plain(e)) return; e.preventDefault(); open(a(), from); };

  // ---------- All Apps ----------
  let wide = null;
  function sheeted(on, letter = '') {
    if (on && !grid.firstChild) {
      apps.forEach((a, i) => { const c = el(`<a class="card" href="${a.page}" style="--c:${a.c}"><canvas></canvas><span>${pic(a, 36)}<i><b>${a.name}</b><small>${line(a)}</small></i></span></a>`), s = c.firstChild; c.app = s.app = a; s.shift = i * 1.7; c.onclick = start(() => a, s); grid.append(c); eye.observe(s); });
    }
    root.classList.toggle('sheeted', on); home.inert = on; sheet.inert = !on;
    if (on) { wide = document.activeElement; box.value = letter; filter(); sheet.scrollTop = 0; if (letter || matchMedia('(hover:hover)').matches) box.focus({ preventScroll: true }); } else if (wide?.isConnected) wide.focus({ preventScroll: true });
    again(); setTimeout(again, 500);
  }
  function filter() { const t = box.value.trim().toLowerCase().split(/\s+/); let n = 0; for (const c of grid.children) { c.hidden = !t.every(w => c.app.words.includes(w)); n += !c.hidden; } sheet.querySelector('.none').hidden = !!n; setTimeout(again, 50); }
  box.oninput = filter; box.onkeydown = e => { if (e.key === 'Enter') { const c = [...grid.children].find(c => !c.hidden); if (c) open(c.app, c.firstChild); } };
  sheet.inert = true; all.onclick = () => sheeted(true); sheet.querySelector('.shut').onclick = () => sheeted(false);

  // ---------- keys, fingers, wheel ----------
  addEventListener('keydown', e => {
    if (grown || e.metaKey || e.ctrlKey || e.altKey) return;
    if (root.classList.contains('sheeted')) { if (e.key === 'Escape') { e.preventDefault(); sheeted(false); } else if (e.key.length === 1 && e.target !== box) box.focus({ preventScroll: true }); return; }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); const way = e.key === 'ArrowRight' ? 1 : -1, held = reel.contains(document.activeElement); pick(at + way); if (held) reel.children[at].focus({ preventScroll: true }); }
    else if (e.key === 'Enter' && !e.target.closest('a,button')) open(apps[at], view);
    else if (e.key === '/' || /^[a-z0-9]$/i.test(e.key)) { e.preventDefault(); sheeted(true, e.key === '/' ? '' : e.key); }
  });
  let touch = null;
  const stage = $('.stage');
  stage.addEventListener('touchstart', e => { touch = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  stage.addEventListener('touchend', e => { if (!touch) return; const x = e.changedTouches[0].clientX - touch[0], y = e.changedTouches[0].clientY - touch[1]; touch = null; if (Math.abs(x) > 40 && Math.abs(x) > Math.abs(y)) { e.preventDefault(); pick(at + (x < 0 ? 1 : -1)); } else if (y < -60) sheeted(true); });
  reel.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { reel.scrollLeft += e.deltaY; } }, { passive: true });

  apps.forEach((a, i) => {
    const b = el(`<a href="${a.page}" aria-label="${a.name}" title="${a.name}" draggable="false">${pic(a, 48)}</a>`);
    b.onclick = e => { if (!plain(e)) return; e.preventDefault(); if (grown) return; i === at ? open(a, view) : pick(i); }; reel.append(b);
  });
  go.onclick = view.onclick = start(() => apps[at], view);

  // ---------- where to start ----------
  const q = new URLSearchParams(location.search), asked = apps.find(a => a.id === q.get('app'));   // /?app=chess used to open a window
  if (asked) location.replace(asked.page);
  const how = performance.getEntriesByType('navigation')[0]?.type;
  const from = (() => {   // the app somebody comes back from, if any
    if (how === 'reload') return null;
    if (how === 'back_forward') return session.get('neo-into');
    try { const r = new URL(document.referrer), path = r.pathname.replace(/\/$/, ''); return apps.find(a => a.site === r.origin || r.origin === location.origin && path && a.page.replace(/\/$/, '') === path)?.id; } catch { return null; }
  })();
  pick(Math.max(0, apps.findIndex(a => a.id === (session.get('neo-at') || window.neoRecent.list()[0]))), true);
  if (q.has('apps')) { history.replaceState(null, '', '/'); sheeted(true); } else if (from) home_from(from);
  addEventListener('pageshow', e => { if (e.persisted) { const id = session.get('neo-into'); if (id) home_from(id); else clear(); } });
  addEventListener('resize', () => { pick_again(); again(); });
  const pick_again = () => { const b = reel.children[at]; reel.scrollLeft = b.offsetLeft - (reel.clientWidth - b.clientWidth) / 2; };
  art.watch(() => { tell(); again(); });
  document.fonts?.load('8px "NEO Pixel 8"').then(again).catch(() => {});
  requestAnimationFrame(loop); again();
  window.neoHome = { step: way => pick(at + way), open: () => open(apps[at], view), sheet: () => root.classList.contains('sheeted') ? sheet : null, sheeted, busy: () => !!grown };
})();
