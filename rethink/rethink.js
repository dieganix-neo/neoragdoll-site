// Mockups only. /rethink/?d=1, 2 or 3. Nothing on the real site links here.
(() => {
  if (window.top !== window) return;
  const art = window.neoCards, root = document.documentElement, ui = document.getElementById('ui'), q = new URLSearchParams(location.search);
  const el = h => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, small = matchMedia('(max-width:700px)');
  const C = { g: '#4fd46b', r: '#ff5a4a', b: '#5fb4ff', p: '#c08bff', y: '#ffd84d', o: '#ffae4d', k: '#ff7ab8', c: '#5fd8ff', l: '#8fd14f' };
  const apps = [
    ['chess', 'Chess', 'chess', 'l', 'puzzles coach stockfish'], ['games/caped-cat', 'Caped Cat', 'game-caped-cat', 'r', 'game tower dungeon'], ['games/nine-lives', 'Nine Lives', 'game-nine-lives', 'g', 'game zombies'],
    ['/typetest/', 'Typing test', 'type', 'y', 'wpm keyboard'], ['world-map', 'Live World Map', 'world', 'g', 'minecraft server'], ['/krillion/', 'Krillion', 'krillion', 'r', 'game quiz'],
    ['marrow-lane', 'Marrow Lane', 'marrow', 'r', 'game horror'], ['ragdoll-lab', 'Ragdoll Lab', 'ragdoll', 'g', 'game physics'], ['flight-simulator', 'Flight Simulator', 'flight', 'b', 'game plane'],
    ['notes', 'Notes', 'notes', 'y', 'write text'], ['games/flappy-cat', 'Flappy Cat', 'game-flappy-cat', 'k', 'game'], ['seed-map', 'Seed Map', 'seed', 'g', 'minecraft biomes'], ['nether-calculator', 'Nether calculator', 'nether', 'p', 'minecraft portal'],
    ['xray-pack', 'Xray Pack Maker', 'xray', 'c', 'minecraft ores'], ['rocket-league', 'Rocket League Tracker', 'rank', 'b', 'mmr'], ['background-remover', 'Background remover', 'background', 'r', 'photo image'],
    ['file-converter', 'File converter', 'convert', 'c', 'png mp4'], ['file-compressor', 'File compressor', 'compress', 'o', 'smaller'], ['unit-converter', 'Unit converter', 'units', 'y', 'kg lb miles'], ['share-a-video', 'Share a video', 'video', 'r', 'upload link'],
    ['reaction-test', 'Reaction time', 'reaction', 'y', 'speed'], ['cps-test', 'CPS test', 'cps', 'c', 'clicks'],
    ['', 'Clips', 'clips', 'r', 'windows mac download record'], ['', 'Auto Clicker', 'clicker', 'y', 'windows mac download'], ['', 'Launcher', 'launcher', 'g', 'minecraft windows mac download'], ['', 'Macro Recorder', 'macro', 'c', 'windows mac download'], ['', 'Timer', 'timer', 'c', 'windows mac download'], ['', 'Pin', 'pin', 'r', 'windows mac download'],
  ].map(([at, name, icon, c, words]) => ({ name, icon, c: C[c], note: art.note(icon), words: (name + ' ' + words).toLowerCase(), page: at && (at[0] === '/' ? at : '/tools/' + at) })).filter(a => art.has(a.icon));
  const usual = ['Chess', 'Caped Cat', 'Typing test', 'Notes', 'Live World Map'].map(n => apps.find(a => a.name === n));
  const pic = (a, s) => a.icon === 'clips' ? `<svg width="${s}" height="${s}" viewBox="0 0 24 24" style="flex:none" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="#a9c4f6" stroke-width="2.4"/><circle cx="12" cy="12" r="3.7" fill="#ff3346"/></svg>` : `<img class="px" src="${art.icon(a.icon)}" width="${s}" height="${s}" alt="" style="flex:none">`;
  const lens = `<img class="px" src="${art.icon('find')}" width="24" height="24" alt="">`;

  // The moving pictures: only the ones on screen are drawn
  const seen = new Set(), eye = new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)));
  const live = (canvas, a, i = 0) => { canvas.app = a; canvas.shift = i * 1.7; eye.observe(canvas); };
  let hold = false;
  requestAnimationFrame(function loop(now) { if (!hold) for (const c of seen) c.isConnected ? art.paint(c, c.app.icon, calm ? 0 : now, c.shift) : seen.delete(c); requestAnimationFrame(loop); });

  // ---------- opening an app: what was pressed grows into the app, and shrinks back into it ----------
  let open = null;
  function launch(a, from, windowed) {
    if (open) return;
    const src = from.matches('.view') ? from : from.querySelector('canvas,img,svg') || from, s = src.getBoundingClientRect(), W = innerWidth, H = innerHeight;
    const inWin = windowed && !small.matches, bar = windowed ? 56 : 0, w = inWin ? Math.min(1040, W - 80) : W, h = inWin ? Math.min(720, H - bar - 48) : H - bar;
    const at = { x: inWin ? (W - w) / 2 : 0, y: inWin ? (H - bar - h) / 2 : 0, w, h };
    const box = el(`<section class="app ${inWin ? 'win' : ''}" role="dialog" aria-label="${a.name}" style="--c:${a.c};left:${at.x}px;top:${at.y}px;width:${w}px;height:${h}px"><canvas class="art"></canvas><div class="bar"><button class="back" aria-label="Back"><svg width="16" height="16" viewBox="0 0 16 16"><path fill="none" stroke="#fff" stroke-width="2" d="M10 2 4 8l6 6"/></svg></button>${pic(a, 24)}<span>${a.name}</span></div></section>`);
    const c = box.querySelector('canvas'); c.style.width = '480px'; c.style.height = '270px';
    ui.append(box); art.paint(c, a.icon, performance.now(), 0);
    root.classList.add('busy'); hold = true;
    const cover = r => { const k = Math.max(r.width / 480, r.height / 270); return `translate(${r.left - at.x + (r.width - 480 * k) / 2}px,${r.top - at.y + (r.height - 270 * k) / 2}px) scale(${k})`; };
    const full = { left: at.x, top: at.y, width: w, height: h };
    const cut = (r, round) => `inset(${r.top - at.y}px ${at.x + w - r.left - r.width}px ${at.y + h - r.top - r.height}px ${r.left - at.x}px round ${round}px)`;
    const o = { duration: calm ? 1 : 480, easing: 'cubic-bezier(.3,.9,.25,1)', fill: 'both' };
    const move = [box.animate([{ clipPath: cut(s, 8) }, { clipPath: cut(full, inWin ? 12 : 0) }], o), c.animate([{ transform: cover(s) }, { transform: cover(full) }], o),
      box.querySelector('.bar').animate([{ opacity: 0, transform: 'translateY(-56px)' }, { opacity: 0, transform: 'translateY(-56px)', offset: .5 }, { opacity: 1, transform: 'none' }], o)];
    src.style.visibility = 'hidden';
    let inside;
    move[0].finished.then(() => {
      hold = false; if (!inWin) root.classList.add('sky-rest');
      if (!open) return;
      inside = a.page ? el(`<iframe name="neo-os" title="${a.name}" src="${a.page}"></iframe>`) : el(`<div class="stub">${pic(a, 96)}<span>A download for Windows and Mac.</span></div>`);
      box.append(inside);
      if (a.page) inside.onload = () => setTimeout(() => inside.classList.add('ready'), 120); else requestAnimationFrame(() => inside.classList.add('ready'));
    });
    const close = () => {
      if (!open) return; open = null; root.classList.remove('sky-rest'); if (inside) { inside.style.transitionDuration = '.12s'; inside.classList.remove('ready'); } hold = true;
      setTimeout(() => { move.forEach(m => { m.updatePlaybackRate(-1.25); m.play(); });
        move[0].finished.then(() => { src.style.visibility = ''; box.remove(); hold = false; root.classList.remove('busy'); onclose?.(); from.focus?.({ preventScroll: true }); }); }, inside && !calm ? 110 : 0);
    };
    let onclose; open = { close, a, then: f => onclose = f };
    box.querySelector('.back').onclick = close;
    return open;
  }
  addEventListener('keydown', e => { if (e.key === 'Escape') open ? open.close() : root.classList.remove('sheeted'); });

  const card = (a, i, windowed) => { const b = el(`<button class="card" style="--c:${a.c}"><canvas class="art"></canvas><span>${pic(a, 36)}<i><b>${a.name}</b><small>${a.note}</small></i></span></button>`); live(b.firstChild, a, i); b.onclick = () => start(a, b, windowed); b.app = a; return b; };
  const ico = (a, windowed) => { const b = el(`<button class="ico">${pic(a, 48)}<span>${a.name}</span></button>`); b.onclick = () => start(a, b, windowed); return b; };
  let start = launch;
  function search(box, grid) {   // typing leaves only what fits, the rest closes up
    const none = el('<p class="none" hidden>No app called that.</p>'); grid.after(none);
    box.oninput = () => { const t = box.value.trim().toLowerCase(); let n = 0; for (const c of grid.children) { c.hidden = !t.split(/\s+/).every(w => c.app.words.includes(w)); c.style.display = c.hidden ? 'none' : ''; n += !c.hidden; } none.hidden = !!n; };
    box.onkeydown = e => { if (e.key === 'Enter') [...grid.children].find(c => !c.hidden)?.click(); };
  }

  const looks = {
    // 1. The desktop stays. All Apps is not a page any more: it slides up over the same sky.
    1() {
      const desk = el('<nav class="desk" aria-label="Desktop"></nav>'), sheet = el(`<section class="sheet" aria-label="All Apps"><label class="find">${lens}<input type="search" placeholder="Search apps" aria-label="Search apps"></label><div class="grid"></div></section>`);
      const bar = el(`<div class="task"><button class="all" aria-expanded="false"><svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true"><path fill="#ff6b78" d="M9 2h14l-4 8h-6z"/><path fill="#ff3346" d="M23 2l7 7-7 4-4-3z"/><path fill="#ff97a0" d="M9 2 2 9l7 4 4-3z"/><path fill="#d9142c" d="M2 9v14l7-4v-6zM30 9v14l-7-4v-6z"/><path fill="#ff3346" d="M9 13l4-3h6l4 3v6l-4 3h-6l-4-3z"/><path fill="#a80c20" d="M9 19l-7 4 7 7h14l7-7-7-4-4 3h-6z"/></svg>All Apps</button><time></time></div>`);
      const all = bar.querySelector('.all'), sheeted = on => { root.classList.toggle('sheeted', on); all.setAttribute('aria-expanded', on); };
      start = (a, from) => { if (open) return; const o = launch(a, from, true), t = el(`<button class="open" style="--c:${a.c}" aria-label="${a.name}">${pic(a, 24)}</button>`); bar.querySelector('time').before(t); t.onclick = () => open?.close(); o.then(() => t.remove()); };
      usual.forEach(a => desk.append(ico(a)));
      apps.forEach((a, i) => sheet.querySelector('.grid').append(card(a, i)));
      search(sheet.querySelector('input'), sheet.querySelector('.grid'));
      all.onclick = () => { if (open) { open.then(() => sheeted(true)); open.close(); } else sheeted(!root.classList.contains('sheeted')); };
      const tick = () => bar.querySelector('time').textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); tick(); setInterval(tick, 5000);
      ui.append(desk, sheet, bar);
    },
    // 2. No desktop, no windows, no second page: the sky on top, every app under the ground.
    2() {
      const page = el(`<main class="page"><section class="top"><label class="find">${lens}<input type="search" placeholder="Search apps" aria-label="Search apps"></label><div class="few"></div><button class="down">All Apps<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path fill="none" stroke="#fff" stroke-width="2" d="M2 5l6 6 6-6"/></svg></button></section><section class="under"><h2>All Apps</h2><div class="grid"></div></section></main>`);
      const box = page.querySelector('input'), grid = page.querySelector('.grid'), under = page.querySelector('.under'), go = () => page.scrollTo({ top: under.offsetTop - 84, behavior: calm ? 'auto' : 'smooth' });
      usual.forEach(a => page.querySelector('.few').append(ico(a)));
      const rise = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('rise'); rise.unobserve(e.target); } }));
      apps.forEach((a, i) => { const c = card(a, i); grid.append(c); rise.observe(c); });
      search(box, grid); const typed = box.oninput; box.oninput = () => { typed(); if (box.value) go(); };
      page.querySelector('.down').onclick = go;
      page.onscroll = () => root.style.setProperty('--up', Math.min(page.scrollTop, innerHeight));
      // The search box stays in reach while you scroll
      const find = page.querySelector('.find'); ui.append(page);
      const hole = el('<div></div>'); const stick = () => { if (hole.isConnected) return; const r = find.getBoundingClientRect(); hole.style.cssText = `width:${r.width}px;height:${r.height}px`; find.before(hole); find.style.cssText = `position:fixed;z-index:5;width:${r.width}px;left:${r.left}px`; page.append(find); place(); };
      const place = () => { const r = hole.getBoundingClientRect(); find.style.left = r.left + 'px'; find.style.top = Math.max(12, r.top) + 'px'; find.style.background = r.top < 12 ? '#0a1022' : ''; };
      const more = page.onscroll; page.onscroll = () => { more(); place(); }; requestAnimationFrame(stick);
      addEventListener('resize', () => { hole.style.width = 'min(560px,100%)'; find.style.width = hole.getBoundingClientRect().width + 'px'; place(); });
    },
    // 3. One app at a time, like a console's home screen. Arrow keys, swipes or taps.
    3() {
      const show = el(`<main class="show"><section class="stage"><div class="words"><h2></h2><p></p><button class="go">Open</button></div><div class="view"><canvas class="art"></canvas></div></section><nav class="reel" aria-label="Apps"></nav></main>`);
      const view = show.querySelector('.view'), c = view.firstChild, reel = show.querySelector('.reel'), words = show.querySelector('.words'); let at = -1;
      const fit = () => { const r = view.clientWidth / 320; c.style.transform = `scale(${r})`; };
      const pick = (i, quick) => {
        i = (i + apps.length) % apps.length; if (i === at) return; const way = Math.sign(i - at) || 1; reel.children[at]?.classList.remove('on'); at = i; const a = apps[i], b = reel.children[i]; b.classList.add('on');
        words.querySelector('h2').textContent = a.name; words.querySelector('p').textContent = a.note; show.style.setProperty('--c', a.c); c.app = a;
        reel.scrollTo({ left: b.offsetLeft - (reel.clientWidth - b.clientWidth) / 2, behavior: quick || calm ? 'auto' : 'smooth' });
        if (!quick && !calm) { view.animate([{ transform: `translateX(${way * 48}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' }); words.animate([{ transform: `translateX(${way * 24}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
      };
      apps.forEach((a, i) => { const b = el(`<button aria-label="${a.name}">${pic(a, 48)}</button>`); b.onclick = () => i === at ? go() : pick(i); reel.append(b); });
      const go = () => launch(apps[at], view); show.querySelector('.go').onclick = go; view.onclick = go;
      addEventListener('keydown', e => { if (open) return; if (e.key === 'ArrowRight') pick(at + 1); else if (e.key === 'ArrowLeft') pick(at - 1); else if (e.key === 'Enter' && !e.target.closest?.('button')) go(); });
      let x = null; view.addEventListener('touchstart', e => x = e.touches[0].clientX, { passive: true }); view.addEventListener('touchend', e => { const d = e.changedTouches[0].clientX - x; if (Math.abs(d) > 40) { e.preventDefault(); pick(at + (d < 0 ? 1 : -1)); } });
      ui.append(show); live(c, apps[0]); pick(0, true); fit(); new ResizeObserver(fit).observe(view);
    },
  };
  const d = looks[q.get('d')] ? q.get('d') : '1';
  const pick = el(`<nav class="pick" aria-label="Ideas">${[1, 2, 3].map(n => `<button class="${n == d ? 'on' : ''}" aria-label="Idea ${n}">${n}</button>`).join('')}</nav>`);
  [...pick.children].forEach((b, i) => b.onclick = () => location.search = '?d=' + (i + 1));
  root.classList.toggle('clean', q.has('clean')); document.body.append(pick);
  looks[d]();
})();
