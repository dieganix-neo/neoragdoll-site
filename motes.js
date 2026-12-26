// Background for the Tools page: drifting motes under a cool light beam,
// the same look as the passwords site.
//
// The tool cards are glass, but a real backdrop blur on every card has to be worked out again each
// time the sky moves, which made the page lag. So this draws what the glass shows: behind the cards the
// canvas holds a small copy of the sky in deeper colours, with the motes blurred (or, in Chromium, whose
// glass is clear, bent at the rim).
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

  // ---------- the beam ----------
  // The same picture and movement as #sky:before, which is only there until this has drawn. Moving it on
  // the page made the browser put the whole screen together again for every frame, so it is drawn on
  // a half size canvas behind the motes, ten times a second: it is soft, and moves a pixel at a time.
  const sky = canvas.parentElement, beam = document.createElement('canvas');
  const shown = document.createElement('canvas'), bctx = shown.getContext('2d');
  shown.id = 'beam'; sky.prepend(shown);
  let ready = false, beamAt = -1e9;
  function paintBeam() {
    const c = beam.getContext('2d');
    if (!c.createConicGradient) return;   // older browsers keep the CSS one
    const W = beam.width = Math.round(w * 1.2), H = beam.height = Math.round(h * 1.2);
    const glow = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    glow.addColorStop(0, '#e6ecff55'); glow.addColorStop(.7, '#e6ecff00');
    c.setTransform(W * .26, 0, 0, H * .34, W * .84, 0); c.fillStyle = glow; c.fillRect(-1, -1, 2, 2);
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'destination-over';
    const rays = c.createConicGradient((198 - 90) * Math.PI / 180, W * .84, H * -.03);
    for (const [deg, colour] of [[0, '#9fb5ff00'], [10, '#9fb5ff1c'], [19, '#c4b5ff40'], [27, '#f1ecff38'], [35, '#b7c8ff30'], [45, '#8fb8ff1a'], [60, '#8fb8ff00'], [360, '#8fb8ff00']]) rays.addColorStop(deg / 360, colour);
    c.fillStyle = rays; c.fillRect(0, 0, W, H);
    const fade = c.createLinearGradient(0, 0, 0, H);
    fade.addColorStop(.05, '#000'); fade.addColorStop(.85, '#0000');
    c.globalCompositeOperation = 'destination-in'; c.fillStyle = fade; c.fillRect(0, 0, W, H);
    shown.width = Math.ceil(w / 2); shown.height = Math.ceil(h / 2);
    ready = true; beamAt = -1e9;
  }
  const ease = x => {   // CSS ease-in-out, cubic-bezier(.42, 0, .58, 1)
    let a = 0, b = 1, u = x;
    for (let i = 0; i < 20; i++) { u = (a + b) / 2; if (3 * u * (1 - u) ** 2 * .42 + 3 * u * u * (1 - u) * .58 + u ** 3 < x) a = u; else b = u; }
    return 3 * u * u * (1 - u) + u ** 3;
  };
  // Draws the beam on a context where the page is `wide` by `tall`, as it is at this moment.
  function drawBeam(c, now, wide, tall) {
    const turn = now / 18000 % 2, p = ease(turn > 1 ? 2 - turn : turn), ox = w * .86, oy = h * -.1;   // it turns around 80% of its own width, at its top edge
    c.save(); c.scale(wide / w, tall / h);
    if (!still.matches) { c.globalAlpha = .75 + .25 * p; c.translate(ox, oy); c.rotate((-3 + 7 * p) * Math.PI / 180); c.scale(1 + .06 * p, 1 + .06 * p); c.translate(-ox, -oy); }
    c.drawImage(beam, w * -.1, h * -.1, w * 1.2, h * 1.2);
    c.restore();
  }

  // ---------- the sky seen through the glass, small because everything in it is soft ----------
  const SMALL = 4, small = document.createElement('canvas'), base = document.createElement('canvas'), deep = document.createElement('canvas');
  const sc = small.getContext('2d'), bc = base.getContext('2d'), dc = deep.getContext('2d', { willReadFrequently: true });
  let deepAt = -1e9;
  const saturation = () => lens ? 1.5 : 1.35;   // as in the glass's backdrop filters
  function paintBase() {   // the background of #sky
    const W = Math.ceil(w / SMALL), H = Math.ceil(h / SMALL);
    small.width = W; small.height = H; base.width = deep.width = W >> 1; base.height = deep.height = H >> 1;
    bc.fillStyle = '#000'; bc.fillRect(0, 0, base.width, base.height);
    for (const [rx, ry, x, y, stops] of [[.6, .45, .08, 1, [[0, '#141a33'], [.7, '#141a3300']]], [.75, .65, .84, 0, [[0, '#1e2645'], [.45, '#0b0f1d'], [.75, '#0b0f1d00']]]]) {
      const g = bc.createRadialGradient(0, 0, 0, 0, 0, 1);
      for (const [at, colour] of stops) g.addColorStop(at, colour);
      bc.setTransform(base.width * rx, 0, 0, base.height * ry, base.width * x, base.height * y);
      bc.fillStyle = g; bc.fillRect(-9, -9, 18, 18); bc.setTransform(1, 0, 0, 1, 0, 0);
    }
    deepAt = -1e9;
  }
  function paintDeep(now) {   // the beam moves slowly, so five times a second is enough
    if (now - deepAt < 200) return;
    deepAt = now;
    const W = deep.width, H = deep.height;
    dc.drawImage(base, 0, 0); drawBeam(dc, now, W, H);
    const img = dc.getImageData(0, 0, W, H), d = img.data, k = saturation();
    for (let i = 0; i < d.length; i += 4) {
      const grey = (.213 * d[i] + .715 * d[i + 1] + .072 * d[i + 2]) * (1 - k);
      d[i] = grey + d[i] * k; d[i + 1] = grey + d[i + 1] * k; d[i + 2] = grey + d[i + 2] * k;
    }
    dc.putImageData(img, 0, 0);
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
    lens = !!document.querySelector('.lg-lens');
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
    paintBeam(); paintBase(); measure();
  }
  const outline = (x, y, wide, tall, round) => ctx.roundRect ? ctx.roundRect(x, y, wide, tall, round) : ctx.rect(x, y, wide, tall);
  function draw(now) {
    // 30 frames a second is plenty for a slow drift, and every frame makes the glass cards above blur again.
    if (last && now - last < 30) { frame = requestAnimationFrame(draw); return; }
    const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now;
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.clearRect(0, 0, w, h);
    if (ready && now - beamAt > 95) {
      beamAt = now; bctx.clearRect(0, 0, shown.width, shown.height); drawBeam(bctx, now, shown.width, shown.height);
      sky.classList.add('painted');
    }
    const t = now / 1000, scroll = scrollY, spread = gap();
    const seen = document.querySelector('dialog[open]') ? [] : cards.filter(k => k.y - scroll < h && k.y + k.h > scroll);
    const glass = seen.length > 0 && ready;
    if (glass) {
      paintDeep(now);
      sc.globalCompositeOperation = 'copy'; sc.globalAlpha = 1; sc.drawImage(deep, 0, 0, small.width, small.height);
      sc.globalCompositeOperation = 'lighter';
    }
    ctx.globalCompositeOperation = 'lighter';
    const bent = [];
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
      const half = s / 2, reach = half + spread, Y = py + scroll;
      const over = seen.filter(k => px + reach > k.x && px - reach < k.x + k.w && Y + reach > k.y && Y - reach < k.y + k.h);
      if (over.some(k => px - reach > k.sx && px + reach < k.sr && Y - reach > k.sy && Y + reach < k.sb)) continue;   // hidden by a card's screen
      const inside = over.some(k => px - half > k.x + k.round && px + half < k.x + k.w - k.round && Y - half > k.y && Y + half < k.y + k.h);
      if (!inside) ctx.drawImage(sprites[m.tone][m.blur], px - half, py - half, s, s);   // the glass goes over any part behind a card
      if (!over.length || !glass) continue;
      if (lens) bent.push([m, px, py, ctx.globalAlpha, over]);
      else { const { s: haze, size } = softSprite(m); sc.globalAlpha = ctx.globalAlpha; sc.drawImage(haze, (px - size / 2) / SMALL, (py - size / 2) / SMALL, size / SMALL, size / SMALL); }
    }
    if (glass) {
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      ctx.save(); ctx.beginPath();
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
  addEventListener('resize', () => { resize(); restart(); }); document.addEventListener('visibilitychange', restart); still.addEventListener('change', restart);
  resize(); restart();
  addEventListener('DOMContentLoaded', () => new ResizeObserver(() => { measure(); if (still.matches) restart(); }).observe(document.body));
})();
