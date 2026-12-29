// Background for the Tools page: drifting motes under a cool light beam,
// the same look as the passwords site.
//
// The tool cards are glass, but a real backdrop blur on every card has to be worked out again each
// time the sky moves, which made the page lag. So this draws what the glass shows: behind the cards the
// canvas holds a small copy of the sky in deeper colours, with the motes blurred (or, in Chromium, whose
// glass is clear, bent at the rim). Everything moves on every frame. A canvas inside each card would be
// simpler, but turns every card into a pile of layers, which is slow in Safari.
(() => {
  if (document.documentElement.classList.contains('in-os')) return;   // a window of NEO OS has no sky of its own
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

  // ---------- the beam ----------
  // The same picture and movement as #sky:before, which is only there until this has drawn. Moving it on
  // the page, mask and all, was slow, so it is painted once and then turned on a half size canvas.
  const sky = canvas.parentElement, beam = document.createElement('canvas');
  const shown = document.createElement('canvas'), bctx = shown.getContext('2d');
  shown.id = 'beam'; sky.prepend(shown);
  let ready = false;
  // The glass deepens colours. That is the same as painting with deeper colours to begin with, so there
  // are two beams: the real one and, for the glass, a deeper one. A colour too strong to show gets more alpha.
  function deepen(colour) {
    const [r, g, b, a = 255] = colour.match(/[0-9a-f]{2}/g).map(v => parseInt(v, 16)), k = saturation(), grey = (.213 * r + .715 * g + .072 * b) * (1 - k);
    const deep = [r, g, b].map(v => Math.max(0, grey + v * k)), over = Math.max(1, Math.max(...deep) / 255);
    return `rgba(${deep.map(v => v / over).join()},${a / 255 * over})`;
  }
  function paintBeam(on, scale, tint) {
    const c = on.getContext('2d'), W = on.width = Math.round(w * 1.2 * scale), H = on.height = Math.round(h * 1.2 * scale);
    const glow = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    glow.addColorStop(0, tint('#e6ecff55')); glow.addColorStop(.7, tint('#e6ecff00'));
    c.setTransform(W * .26, 0, 0, H * .34, W * .84, 0); c.fillStyle = glow; c.fillRect(-1, -1, 2, 2);
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'destination-over';
    const rays = c.createConicGradient((198 - 90) * Math.PI / 180, W * .84, H * -.03);
    for (const [deg, colour] of [[0, '#9fb5ff00'], [10, '#9fb5ff1c'], [19, '#c4b5ff40'], [27, '#f1ecff38'], [35, '#b7c8ff30'], [45, '#8fb8ff1a'], [60, '#8fb8ff00'], [360, '#8fb8ff00']]) rays.addColorStop(deg / 360, tint(colour));
    c.fillStyle = rays; c.fillRect(0, 0, W, H);
    const fade = c.createLinearGradient(0, 0, 0, H);
    fade.addColorStop(.05, '#000'); fade.addColorStop(.85, '#0000');
    c.globalCompositeOperation = 'destination-in'; c.fillStyle = fade; c.fillRect(0, 0, W, H);
  }
  function paintSky() {
    if (!ctx.createConicGradient) return;   // older browsers keep the CSS beam, and plain cards
    paintBeam(beam, 1, colour => colour); paintBeam(deepBeam, .5, deepen); paintBase();
    shown.width = Math.ceil(w / 2); shown.height = Math.ceil(h / 2);
    ready = true;
  }
  const ease = x => {   // CSS ease-in-out, cubic-bezier(.42, 0, .58, 1)
    let a = 0, b = 1, u = x;
    for (let i = 0; i < 20; i++) { u = (a + b) / 2; if (3 * u * (1 - u) ** 2 * .42 + 3 * u * u * (1 - u) * .58 + u ** 3 < x) a = u; else b = u; }
    return 3 * u * u * (1 - u) + u ** 3;
  };
  // Draws the beam on a context where the page is `wide` by `tall`, as it is at this moment.
  function drawBeam(c, now, wide, tall, picture = beam) {
    const turn = now / 18000 % 2, p = ease(turn > 1 ? 2 - turn : turn), ox = w * .86, oy = h * -.1;   // it turns around 80% of its own width, at its top edge
    c.save(); c.scale(wide / w, tall / h);
    if (!still.matches) { c.globalAlpha = .75 + .25 * p; c.translate(ox, oy); c.rotate((-3 + 7 * p) * Math.PI / 180); c.scale(1 + .06 * p, 1 + .06 * p); c.translate(-ox, -oy); }
    c.drawImage(picture, w * -.1, h * -.1, w * 1.2, h * 1.2);
    c.restore();
  }

  // ---------- the sky seen through the glass, small because everything in it is soft ----------
  const SMALL = 4, small = document.createElement('canvas'), sc = small.getContext('2d');
  const base = document.createElement('canvas'), deepBeam = document.createElement('canvas');
  const saturation = () => lens ? 1.5 : 1.35;   // as in the glass's backdrop filters
  function paintBase() {   // the background of #sky
    const W = small.width = base.width = Math.ceil(w / SMALL), H = small.height = base.height = Math.ceil(h / SMALL);
    const spot = (c, rx, ry, x, y, stops) => {
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      for (const [at, colour] of stops) g.addColorStop(at, colour);
      c.setTransform(W * rx, 0, 0, H * ry, W * x, H * y); c.fillStyle = g; c.fillRect(-9, -9, 18, 18); c.setTransform(1, 0, 0, 1, 0, 0);
    };
    const c = base.getContext('2d');
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
    spot(c, .6, .45, .08, 1, [[0, deepen('#141a33')], [.7, deepen('#141a3300')]]);
    spot(c, .75, .65, .84, 0, [[0, deepen('#1e2645')], [.45, deepen('#0b0f1d')], [.75, deepen('#0b0f1d00')]]);
  }

  // ---------- motes seen through the glass ----------
  const list = document.getElementsByClassName('card-screen');
  let cards = [], lens = false;
  function measure() {
    cards = [...list].map(screen => {
      const card = screen.parentElement;
      let x = 0, y = 0;
      for (let e = card; e; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
      const sx = x + card.clientLeft + screen.offsetLeft, sy = y + card.clientTop + screen.offsetTop;
      return { x, y, w: card.offsetWidth, h: card.offsetHeight, round: parseFloat(getComputedStyle(card).borderTopLeftRadius) || 0,
        sx, sy, sr: sx + screen.offsetWidth, sb: sy + screen.offsetHeight };
    });
    const clear = !!document.querySelector('.lg-lens');
    if (clear !== lens) { lens = clear; if (ready) paintSky(); }
  }
  const BLUR = 13;   // the frosted glass. Chromium's clear glass (lens) only softens by .7 and bends instead
  const gap = () => lens ? 2 : BLUR * 2.5;   // how far a blurred mote spreads past its edge
  const soft = new Map();
  // A mote after the glass has blurred it and deepened its colour. Motes of about the same depth share one.
  // `only` keeps one of its three colours, for the coloured fringe of the lens.
  function softSprite(m, only = -1) {
    const step = Math.round(m.z * 32), key = `${step},${m.tone},${lens},${only}`;
    if (soft.has(key)) return soft.get(key);
    const z = step / 32, blur = Math.min(7, Math.round(Math.abs(z - .55) * 12)), size = (1 + z * 4.2) * (3 + blur * .9);
    const sigma = lens ? .7 : BLUR, k = lens ? 2 : .5, n = Math.ceil((size / 2 + gap()) / 2) * 4 * k, mid = n / 2, reach = Math.ceil(sigma * k * 3);
    const b = blur / 7, stops = [[0, 1], [.2 + .15 * b, .9 - .5 * b], [.45 + .25 * b, .12 + .1 * b], [1, 0]];
    const at = r => { for (let i = 1; i < 4; i++) if (r < stops[i][0]) { const [a, p] = stops[i - 1], [c, q] = stops[i]; return p + (q - p) * (r - a) / (c - a); } return 0; };
    let from = new Float32Array(n * n), to = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) from[y * n + x] = at(Math.hypot(x + .5 - mid, y + .5 - mid) / (size / 2 * k));
    const bell = Array.from({ length: reach * 2 + 1 }, (_, i) => Math.exp(-((i - reach) ** 2) / (2 * (sigma * k) ** 2))), sum = bell.reduce((a, v) => a + v);
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        let v = 0;
        for (let i = -reach; i <= reach; i++) { const X = x + i * dx, Y = y + i * dy; if (X >= 0 && Y >= 0 && X < n && Y < n) v += from[Y * n + X] * bell[i + reach]; }
        to[y * n + x] = v / sum;
      }
      [from, to] = [to, from];
    }
    const [r, g, bl] = tones[m.tone].split(',').map(Number), grey = .213 * r + .715 * g + .072 * bl, more = saturation();
    const rgb = [r, g, bl].map((v, i) => only >= 0 && i !== only ? 0 : Math.max(0, Math.min(255, grey + (v - grey) * more)));
    const s = document.createElement('canvas'); s.width = s.height = n;
    const c = s.getContext('2d'), img = c.createImageData(n, n);
    for (let i = 0; i < n * n; i++) { img.data.set(rgb, i * 4); img.data[i * 4 + 3] = from[i] * 255; }
    c.putImageData(img, 0, 0);
    const made = { s, k, size: n / k };
    soft.set(key, made); return made;
  }
  // Draws the part of a mote that is behind a card of clear glass, in that card's clip. x and y are the mote's middle.
  const RIM = 24, bend = (d, colour) => d + RIM * 1.05 * (1 + colour * .05) * (1 - d / RIM) ** 2.2;   // the lens in liquid-glass.js: at depth d you see what is at bend(d)
  function behind(m, card, x, y, top) {
    const { s, k, size } = softSprite(m), left = x - size / 2, up = y - size / 2;
    const x0 = card.x, x1 = x0 + card.w, y0 = top, y1 = top + card.h;
    ctx.save(); ctx.beginPath(); ctx.rect(x0 + RIM, y0 + RIM, card.w - RIM * 2, card.h - RIM * 2); ctx.clip();
    ctx.drawImage(s, left, up, size, size); ctx.restore();
    const across = Math.min(x - x0, x1 - x) < Math.min(y - y0, y1 - y), near = across ? x - x0 < x1 - x : y - y0 < y1 - y;
    if (Math.min(x - x0, x1 - x, y - y0, y1 - y) > RIM + size / 2) return;
    // One thin slice of the mote for every pixel of the rim, for red, green and blue apart
    for (let colour = 0; colour < 3; colour++) for (let d = 0; d < RIM; d++) {
      const see = bend(d + .5, colour), row = across ? (near ? x0 + see : x1 - see) - left : (near ? y0 + see : y1 - see) - up;
      if (row < .5 || row > size - .5) continue;
      const { s } = softSprite(m, colour);
      if (across) ctx.drawImage(s, (row - .5) * k, 0, k, size * k, near ? x0 + d : x1 - d - 1, up, 1, size);
      else ctx.drawImage(s, 0, (row - .5) * k, size * k, k, left, near ? y0 + d : y1 - d - 1, size, 1);
    }
  }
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
    paintSky(); measure();
  }
  const outline = (x, y, wide, tall, round) => ctx.roundRect ? ctx.roundRect(x, y, wide, tall, round) : ctx.rect(x, y, wide, tall);
  function draw(now) {
    const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now;
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.clearRect(0, 0, w, h);
    if (ready) {
      bctx.clearRect(0, 0, shown.width, shown.height); drawBeam(bctx, now, shown.width, shown.height);
      sky.classList.add('painted');
    }
    const t = now / 1000, scroll = scrollY, spread = gap();
    const seen = document.querySelector('dialog[open]') ? [] : cards.filter(k => k.y - scroll < h && k.y + k.h > scroll);
    const glass = seen.length > 0 && ready;
    if (glass) {
      sc.globalCompositeOperation = 'source-over'; sc.globalAlpha = 1;
      sc.drawImage(base, 0, 0); drawBeam(sc, now, small.width, small.height, deepBeam);
      sc.globalCompositeOperation = 'lighter';
    }
    ctx.globalCompositeOperation = 'lighter';
    const bent = [];
    for (const m of motes) {
      m.y -= m.speed * dt * (1 + .3 * Math.sin(t * .3 + m.sway));
      m.x += Math.sin(t * .25 + m.sway) * .0036 * dt + .0012 * dt;
      if (m.y < -.05) Object.assign(m, make(1.05));
      if (m.x > 1.05) m.x = -.05;
      const px = m.x * w, py = m.y * h;
      const inBeam = Math.exp(-((m.x - .78 + m.y * .35) ** 2) * 18) * (1 - m.y);
      const twinkle = .55 + .45 * Math.sin(t * (1 + m.z * 2) + m.sway * 3);
      ctx.globalAlpha = Math.min(1, (.25 + .45 * m.z + .7 * inBeam) * twinkle);
      const s = m.size * (3 + m.blur * .9);
      const half = s / 2, reach = half + spread, Y = py + scroll;
      const over = seen.filter(k => px + reach > k.x && px - reach < k.x + k.w && Y + reach > k.y && Y - reach < k.y + k.h);
      if (over.some(k => px - reach > k.sx && px + reach < k.sr && Y - reach > k.sy && Y + reach < k.sb)) continue;   // hidden by a card's screen
      ctx.drawImage(sprites[m.tone][m.blur], px - half, py - half, s, s);   // the glass goes over any part behind a card
      if (!over.length || !glass) continue;
      if (lens) bent.push([m, px, py, ctx.globalAlpha, over]);
      else { const { s: haze, size } = softSprite(m); sc.globalAlpha = ctx.globalAlpha; sc.drawImage(haze, (px - size / 2) / SMALL, (py - size / 2) / SMALL, size / SMALL, size / SMALL); }
    }
    if (glass) {
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      ctx.save(); ctx.beginPath();   // the cards, without their screens
      for (const k of seen) { outline(k.x, k.y - scroll, k.w, k.h, k.round); outline(k.sx, k.sy - scroll, k.sr - k.sx, k.sb - k.sy, 12); }
      ctx.clip('evenodd'); ctx.drawImage(small, 0, 0, w, h); ctx.restore();
      ctx.globalCompositeOperation = 'lighter';
      for (const [m, x, y, alpha, over] of bent) for (const k of over) {
        ctx.save(); ctx.beginPath(); outline(k.x, k.y - scroll, k.w, k.h, k.round); ctx.clip();
        ctx.globalAlpha = alpha; behind(m, k, x, y, k.y - scroll);
        ctx.restore();
      }
    }
    if (!still.matches) frame = requestAnimationFrame(draw);
  }
  function restart() { cancelAnimationFrame(frame); last = 0; if (!document.hidden) frame = requestAnimationFrame(draw); }
  let settle;
  addEventListener('resize', () => {
    clearTimeout(settle);
    // On a phone the address bar slides away while scrolling: wait for that to end instead of painting it all again mid-scroll.
    const again = () => { resize(); restart(); };
    if (innerWidth === w && Math.abs(innerHeight - h) < 160) settle = setTimeout(again, 250); else again();
  });
  document.addEventListener('visibilitychange', restart); still.addEventListener('change', restart);
  resize(); restart();
  addEventListener('neo-cards', () => { measure(); if (still.matches) restart(); });   // searching moves the cards
  addEventListener('DOMContentLoaded', () => new ResizeObserver(() => { measure(); if (still.matches) restart(); }).observe(document.body));
})();
