// Background for the Tools page: drifting motes under a cool light beam,
// the same look as the passwords site.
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
    // 30 frames a second is plenty for a slow drift, and every frame makes the glass cards above blur again.
    if (last && now - last < 30) { frame = requestAnimationFrame(draw); return; }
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
