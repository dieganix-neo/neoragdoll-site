// The Tools bookshelf. Every tool is a book on a shelf: drag one off the shelf
// and let go, and it flies out, turns to show its cover, opens, and the tool
// comes up out of the pages. Closing the tool puts the book back.
// Tapping a book makes it peek out; Enter or Space on a focused book opens it.
(() => {
  const books = [
    { open: 'letters-open', title: 'Cool Letters', sub: 'Fancy text to copy & paste', style: 'leather', c1: '#a3203a', c2: '#4f0c18', foil: '#f2cc78', h: 236, w: 62, glyph: '𝒜𝒶',
      icon: 'M3 19 8.5 5h1L15 19M5.2 14h7.6M17 10.5c1.8-1.3 4-.6 4 1.6V19m0-4.2c-2.6-.6-4.6.2-4.6 2.2 0 2.4 3.4 2.4 4.6.4' },
    { open: 'convert', title: 'File Converter', sub: 'Change a file’s format', style: 'cloth', c1: '#25467f', c2: '#0f2148', foil: '#dfe7f5', h: 206, w: 52,
      icon: 'M3 7h17l-4-4m5 14H4l4 4' },
    { open: 'compress-open', title: 'Compressor', sub: 'Shrink a file to a size', style: 'classic', c1: '#24644a', c2: '#0e3324', foil: '#e8d08f', h: 190, w: 46,
      icon: 'M3 9h6V3m12 12h-6v6M9 9 3 3m12 12 6 6' },
    { open: 'background-open', title: 'Background Remover', sub: 'Cut out, save a clear PNG', style: 'modern', c1: '#5b3591', c2: '#2a1550', foil: '#efe6ff', h: 224, w: 56,
      icon: 'M4 4h16v16H4zM4 17l6-7 4 4 2-2 4 5M15 8h1' },
    { open: 'video-open', title: 'Share a Video', sub: 'A link that lasts 7 days', style: 'cloth', c1: '#167077', c2: '#0a3539', foil: '#c9fff6', h: 198, w: 50,
      icon: 'M2 5h13v14H2zM15 10l7-4v12l-7-4' },
    { open: 'rank-open', title: 'Rocket League MMR', sub: 'Wins to your next rank', style: 'racing', c1: '#d0601a', c2: '#5c2208', foil: '#fff1dc', h: 216, w: 54,
      icon: 'M4 3h16v9q0 5-8 10-8-5-8-10zM8 12l4-4 4 4m-8 4 4-4 4 4' },
  ];

  const shelf = document.getElementById('books');
  const hint = document.getElementById('shelf-hint');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const svg = (d, size) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.7"><path d="${d}"/></svg>`;

  // A slightly untidy shelf: small random tilts, and the last book leans on the cat.
  const els = books.map((b, i) => {
    const el = document.createElement('div');
    el.className = `book ${b.style}`;
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', `${b.title}: drag it off the shelf, or press Enter, to open`);
    const tilt = i === books.length - 1 ? 9 : (Math.random() * 2.6 - 1.3);
    // Long titles get smaller lettering so they fit on the spine.
    const fs = Math.min(14, (b.h - 90) / (b.title.length * .62));
    el.style.cssText = `--h:${b.h}px;--w:${b.w}px;--c1:${b.c1};--c2:${b.c2};--foil:${b.foil};--tilt:${tilt.toFixed(2)}deg;--fs:${fs.toFixed(1)}px`;
    if (i === books.length - 1) el.classList.add('leaning');
    el.innerHTML = `<span class="spine-icon">${svg(b.icon, 18)}</span><span class="spine-title">${b.title}</span><span class="spine-foot">NEO</span>`;
    el.dataset.i = i;
    shelf.append(el);
    return el;
  });

  // ---------- dragging ----------
  let drag = null;
  const OPEN_DIST = 90;

  function setHint(on, text) {
    if (text) hint.querySelector('span').textContent = text;
    hint.classList.toggle('show', on);
  }

  shelf.addEventListener('pointerdown', e => {
    const el = e.target.closest('.book');
    if (!el || el.classList.contains('out') || e.button > 0) return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    drag = { el, id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, vx: 0, lastX: e.clientX, lastT: performance.now(), moved: false };
  });
  shelf.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const now = performance.now();
    drag.vx = drag.vx * .7 + ((e.clientX - drag.lastX) / Math.max(1, now - drag.lastT)) * .3;
    drag.lastX = e.clientX;
    drag.lastT = now;
    drag.dx = e.clientX - drag.x0;
    drag.dy = e.clientY - drag.y0;
    if (!drag.moved && Math.hypot(drag.dx, drag.dy) > 6) {
      drag.moved = true;
      drag.el.classList.add('lifting');
    }
    if (drag.moved) {
      // The book swings with the drag, like holding it by the top.
      const swing = Math.max(-22, Math.min(22, drag.vx * 14));
      drag.el.style.transform = `translate(${drag.dx}px, ${Math.min(drag.dy, 30)}px) rotate(${swing}deg) scale(1.06)`;
      const ready = Math.hypot(drag.dx, drag.dy) > OPEN_DIST;
      drag.el.classList.toggle('ready', ready);
      setHint(true, ready ? 'Let go to open' : 'Pull it further off the shelf');
    }
  });
  function endDrag(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const { el, moved, dx, dy } = drag;
    drag = null;
    el.classList.remove('lifting', 'ready');
    if (moved && Math.hypot(dx, dy) > OPEN_DIST) {
      openBook(el);
    } else if (moved) {
      // Not far enough: it springs back into its slot.
      const from = el.style.transform;
      el.style.transform = '';
      if (!still.matches) el.animate([{ transform: from }, { transform: `rotate(var(--tilt))` }], { duration: 520, easing: 'cubic-bezier(.3,1.7,.5,1)' });
      setHint(true, 'Pull a book off the shelf to open it');
    } else {
      // A tap: the book peeks out to show it can be pulled.
      if (!still.matches) el.animate([
        { transform: 'rotate(var(--tilt))' },
        { transform: 'translateY(-22px) rotate(calc(var(--tilt) - 3deg))', offset: .35 },
        { transform: 'rotate(var(--tilt))' },
      ], { duration: 650, easing: 'cubic-bezier(.3,1.5,.5,1)' });
      setHint(true, 'Pull it off the shelf to open it');
    }
  }
  shelf.addEventListener('pointerup', endDrag);
  shelf.addEventListener('pointercancel', endDrag);
  shelf.addEventListener('keydown', e => {
    const el = e.target.closest('.book');
    if (el && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      openBook(el);
    }
  });

  // ---------- the flying, opening book ----------
  let current = null;

  function bookFace(b) {
    return `
      <div class="face cover">
        <div class="cover-art">
          <span class="cover-icon">${svg(b.icon, 46)}</span>
          <strong class="cover-title">${b.title}</strong>
          ${b.glyph ? `<span class="cover-glyph">${b.glyph}</span>` : ''}
          <span class="cover-sub">${b.sub}</span>
          <span class="cover-foot">NEO · TOOLS</span>
        </div>
        <div class="face inside"><span class="bookplate">Ex libris<b>NEO</b></span></div>
      </div>
      <div class="face page"><span class="page-icon">${svg(b.icon, 40)}</span><span class="page-title">${b.title}</span><span class="page-line"></span><span class="page-line short"></span><span class="page-line"></span></div>
      <div class="face spine"><span class="spine-icon">${svg(b.icon, 18)}</span><span class="spine-title">${b.title}</span><span class="spine-foot">NEO</span></div>
      <div class="face edge"></div>
      <div class="face back"></div>`;
  }

  function openBook(el) {
    if (current) return;
    const b = books[+el.dataset.i];
    const target = document.getElementById(b.open);
    setHint(false);
    try { localStorage.setItem('neo-shelf-used', '1'); } catch {}
    if (still.matches) {
      target.click();
      return;
    }
    const r = el.getBoundingClientRect();
    el.classList.add('out');
    el.style.transform = '';

    const W = Math.min(300, innerWidth * .68), H = W * 1.4;
    const D = Math.min(W * .3, r.width * H / r.height);   // spine as thick as the shelf book looks
    const fly = document.createElement('div');
    fly.className = 'fly';
    fly.innerHTML = `<div class="fly-book ${b.style}" style="--W:${W}px;--H:${H}px;--D:${D}px;--c1:${b.c1};--c2:${b.c2};--foil:${b.foil}">${bookFace(b)}</div>`;
    document.body.append(fly);
    const box = fly.firstElementChild, cover = box.querySelector('.cover');
    const tx = r.left + r.width / 2 - innerWidth / 2, ty = r.top + r.height / 2 - innerHeight / 2;
    const s0 = r.height / H;
    current = { el, fly, b };

    // 1. Out of the shelf and into the middle, turning from spine to cover.
    const fly1 = box.animate([
      { transform: `translate(${tx}px, ${ty}px) scale(${s0}) rotateY(90deg)` },
      { transform: `translate(${tx * .45}px, ${ty * .45 - 50}px) scale(${(s0 + 1) / 2}) rotateY(58deg) rotateZ(-7deg)`, offset: .45 },
      { transform: 'translate(0, 0) scale(1) rotateY(-14deg) rotateX(8deg)' },
    ], { duration: 820, easing: 'cubic-bezier(.22,.85,.25,1)', fill: 'forwards' });
    fly.animate([{ backgroundColor: 'rgba(3,6,16,0)' }, { backgroundColor: 'rgba(3,6,16,.55)' }], { duration: 820, fill: 'forwards' });

    fly1.finished.then(() => {
      // 2. The cover swings open on its hinge, the book turns to face us.
      box.animate([
        { transform: 'translate(0, 0) scale(1) rotateY(-14deg) rotateX(8deg)' },
        { transform: `translate(${W * .25}px, 0) scale(1) rotateY(0deg) rotateX(4deg)` },
      ], { duration: 700, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
      const open = cover.animate([
        { transform: 'translateZ(calc(var(--D) / 2)) rotateY(0deg)' },
        { transform: 'translateZ(calc(var(--D) / 2)) rotateY(-12deg)', offset: .15 },
        { transform: 'translateZ(calc(var(--D) / 2)) rotateY(-162deg)' },
      ], { duration: 760, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' });
      fly.classList.add('glowing');
      // 3. Light spills from the pages and the tool rises out of the book.
      setTimeout(() => {
        target.click();
        fly.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.08)' }], { duration: 380, easing: 'ease-in', fill: 'forwards' });
      }, 620);
      return open.finished;
    });
  }

  // When a tool is closed, its book drops back into its place on the shelf.
  for (const d of document.querySelectorAll('dialog')) {
    d.addEventListener('close', () => {
      if (!current) return;
      const { el, fly } = current;
      current = null;
      fly.remove();
      el.classList.remove('out');
      el.animate([
        { transform: 'translateY(-160px) rotate(calc(var(--tilt) - 14deg))', opacity: 0 },
        { transform: 'translateY(6px) rotate(calc(var(--tilt) + 2deg))', opacity: 1, offset: .7 },
        { transform: 'rotate(var(--tilt))', opacity: 1 },
      ], { duration: 640, easing: 'cubic-bezier(.3,1.3,.5,1)' });
    });
  }

  let used = false;
  try { used = localStorage.getItem('neo-shelf-used') === '1'; } catch {}
  if (!used) setTimeout(() => setHint(true, 'Pull a book off the shelf to open it'), 900);
})();
