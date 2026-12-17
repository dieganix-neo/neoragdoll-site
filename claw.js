// The Tools claw machine.
//
// Every tool is a prize capsule in a glass claw machine, along with a few
// bonus plushies. Move the claw, drop it, and if it grabs something it carries
// it to the chute; a capsule that lands in the chute pops open into its tool.
//
// The prizes are rigid bodies in Matter.js (gravity, friction, stacking,
// rolling). The claw hangs from its cable as a real damped pendulum: it sways
// when the carriage speeds up or stops, and swings while it's being reeled in.
// Its hub and fingers are moved into place every physics step as kinematic
// bodies, so they push prizes aside on the way down and squeeze them as they
// close. A good grip holds; a sloppy grip can slip.
(() => {
  const M = window.Matter;
  const canvas = document.getElementById('claw-canvas');
  if (!M || !canvas) return;
  const { Engine, Bodies, Body, Composite, Constraint, Query } = M;
  const ctx = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  // ---------- the world (logical units; the canvas is scaled to fit) ----------
  const W = 420, H = 470, RAIL_Y = 36, FLOOR = 420, CHUTE_R = 116, WALL = 12;
  const CHUTE_X = (WALL + CHUTE_R) / 2 + 2;
  const engine = Engine.create({ positionIterations: 12, velocityIterations: 10, constraintIterations: 4 });
  engine.gravity.y = 1;
  const world = engine.world;
  const statics = [
    Bodies.rectangle(CHUTE_R + 5 + (W - CHUTE_R) / 2, FLOOR + 30, W - CHUTE_R, 60, { isStatic: true, friction: .9 }),   // bin floor
    Bodies.rectangle(CHUTE_R + 4, (205 + FLOOR + 40) / 2, 10, FLOOR + 40 - 205, { isStatic: true, friction: .3, chamfer: { radius: 4 } }),   // tall glass wall around the chute, just below the claw's path
    Bodies.rectangle(WALL / 2, H / 2, WALL, H * 2, { isStatic: true }),
    Bodies.rectangle(W - WALL / 2, H / 2, WALL, H * 2, { isStatic: true }),
  ];
  Composite.add(world, statics);

  const tools = [
    { id: 'letters-open', name: 'Cool Letters', color: '#ff4f6a', icon: 'M3 19 8.5 5h1L15 19M5.2 14h7.6M17 10.5c1.8-1.3 4-.6 4 1.6V19m0-4.2c-2.6-.6-4.6.2-4.6 2.2 0 2.4 3.4 2.4 4.6.4' },
    { id: 'convert', name: 'File Converter', color: '#4f8fff', icon: 'M3 7h17l-4-4m5 14H4l4 4' },
    { id: 'compress-open', name: 'File Compressor', color: '#36c486', icon: 'M3 9h6V3m12 12h-6v6M9 9 3 3m12 12 6 6' },
    { id: 'background-open', name: 'Background Remover', color: '#a073ff', icon: 'M4 4h16v16H4zM4 17l6-7 4 4 2-2 4 5M15 8h1' },
    { id: 'video-open', name: 'Share a Video', color: '#26c9c2', icon: 'M2 5h13v14H2zM15 10l7-4v12l-7-4' },
    { id: 'rank-open', name: 'Rocket League MMR', color: '#ff8a2a', icon: 'M4 3h16v9q0 5-8 10-8-5-8-10zM8 12l4-4 4 4m-8 4 4-4 4 4' },
  ];
  for (const t of tools) t.path = new Path2D(t.icon);
  const extras = [
    { kind: 'star', name: 'Star plush', color: '#ffd23f', r: 21 },
    { kind: 'star', name: 'Star plush', color: '#ffd23f', r: 21 },
    { kind: 'star', name: 'Star plush', color: '#ffd23f', r: 19 },
    { kind: 'cat', name: 'Neo plush', color: '#d8cbb8', r: 28 },
  ];

  const prizes = [];
  function addPrize(info, x, y) {
    const r = info.r || 34;
    const body = Bodies.circle(x, y, r, {
      restitution: .12, friction: .55, frictionStatic: .9, frictionAir: .012, density: .0016, slop: .02,
    });
    body.prize = info;
    Body.setAngle(body, Math.random() * Math.PI * 2);
    prizes.push(body);
    Composite.add(world, body);
    return body;
  }
  // Drop everything in and let it settle into a pile before the first frame.
  const all = [...tools, ...extras].sort(() => Math.random() - .5);
  all.forEach((p, i) => addPrize(p, CHUTE_R + 42 + (i % 4) * 68 + Math.random() * 10, FLOOR - 60 - Math.floor(i / 4) * 74));
  for (let i = 0; i < 600; i++) Engine.update(engine, 1000 / 120);
  // Anything that tumbled into the chute while settling goes back on top of the pile.
  for (const p of [...prizes]) {
    if (p.position.x < CHUTE_R + 6) {
      Body.setPosition(p, { x: CHUTE_R + 80 + Math.random() * 180, y: 60 });
      Body.setVelocity(p, { x: 0, y: 0 });
    }
  }
  for (let i = 0; i < 360; i++) Engine.update(engine, 1000 / 120);

  // ---------- the claw ----------
  const claw = {
    x: CHUTE_X, v: 0, a: 0,           // carriage position, speed and acceleration along the rail
    L: 74, Lmin: 74, Lmax: FLOOR - RAIL_Y - 64,   // cable length
    th: 0, om: 0,                     // pendulum angle and angular speed
    open: .62, target: .62,           // finger opening angle (0 = straight down)
    fingerStop: [false, false],
    state: 'idle', timer: 0, input: 0, grip: null, quality: 0, slipAt: null, auto: null,
  };
  const OPEN = .62, CLOSED = -.12, HINGE_X = 9, HINGE_Y = 9, FINGER = 62;
  const hub = Bodies.circle(0, 0, 15, { isStatic: true, friction: .8 });
  function makeFinger(side) {
    // A shaft pointing straight down from the hinge, with a hooked tip turned inward.
    const shaft = Bodies.rectangle(0, FINGER / 2, 7, FINGER, { chamfer: { radius: 3 } });
    const hook = Bodies.rectangle(-side * 6, FINGER - 2, 15, 6, { angle: side * -.55, chamfer: { radius: 2 } });
    const f = Body.create({ parts: [shaft, hook], isStatic: true, friction: .95 });
    f.hinge = { x: -f.position.x, y: -f.position.y };   // hinge relative to the body's centre at angle 0
    f.side = side;
    return f;
  }
  const fingers = [makeFinger(-1), makeFinger(1)];
  Composite.add(world, [hub, ...fingers]);
  const clawParts = [hub, ...fingers];

  const rot = (p, a) => ({ x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) });
  const hubPos = () => ({ x: claw.x + claw.L * Math.sin(claw.th), y: RAIL_Y + claw.L * Math.cos(claw.th) });
  function placeClaw() {
    const h = hubPos();
    Body.setPosition(hub, h, true);
    for (const f of fingers) {
      // Left finger opens anticlockwise, right finger clockwise; both tilt with the swing.
      const a = (f.side < 0 ? claw.open : -claw.open) + claw.th * .6;
      const hinge = { x: h.x + f.side * HINGE_X, y: h.y + HINGE_Y };
      const off = rot(f.hinge, a);
      Body.setAngle(f, a, true);
      Body.setPosition(f, { x: hinge.x - off.x, y: hinge.y - off.y }, true);
    }
  }
  placeClaw();

  // ---------- controls ----------
  const keys = { left: false, right: false };
  const btnL = document.getElementById('claw-left'), btnR = document.getElementById('claw-right'), btnDrop = document.getElementById('claw-drop');
  const stick = document.getElementById('claw-stick');
  function hold(btn, dir) {
    const on = e => { e.preventDefault(); keys[dir] = true; btn.classList.add('down'); btn.setPointerCapture?.(e.pointerId); };
    const off = () => { keys[dir] = false; btn.classList.remove('down'); };
    btn.addEventListener('pointerdown', on);
    btn.addEventListener('pointerup', off);
    btn.addEventListener('pointercancel', off);
    btn.addEventListener('lostpointercapture', off);
  }
  hold(btnL, 'left');
  hold(btnR, 'right');
  btnDrop.addEventListener('click', drop);
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
    if (e.key === 'ArrowLeft' || e.key === 'a') { keys.left = true; e.preventDefault(); }
    if (e.key === 'ArrowRight' || e.key === 'd') { keys.right = true; e.preventDefault(); }
    if ((e.key === ' ' || e.key === 'ArrowDown' || e.key === 'Enter') && !e.repeat && !e.target.closest?.('button,a')) { e.preventDefault(); drop(); }
  });
  addEventListener('keyup', e => {
    if (e.key === 'ArrowLeft' || e.key === 'a') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd') keys.right = false;
  });
  addEventListener('blur', () => { keys.left = keys.right = false; });

  const status = document.getElementById('claw-status');
  function say(text) { status.textContent = text; }
  function drop() {
    if (claw.state !== 'idle' || busy) return;
    claw.state = 'lower';
    claw.timer = 0;
    claw.contact = 0;
    btnDrop.classList.add('down');
    say('Dropping…');
  }

  // ---------- physics step ----------
  const G = 1500;   // gravity for the pendulum, in logical px/s²
  function step(dt) {
    const prevV = claw.v;
    let want = 0;
    if (claw.state === 'idle') want = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (claw.state === 'carry') {
      const d = CHUTE_X - claw.x;
      want = Math.abs(d) < 1.5 ? 0 : Math.sign(d) * Math.min(1, Math.abs(d) / 40);
    }
    // The carriage accelerates and brakes smoothly, like a motor on a rail.
    // The motor eases in and out of its acceleration (limited jerk), the way real
    // gantry motors do, so the claw sways naturally instead of being yanked.
    const maxV = claw.state === 'carry' ? 130 : 165;
    const targetV = want * maxV;
    const wantA = Math.max(-520, Math.min(520, (targetV - claw.v) * 7));
    claw.a += Math.sign(wantA - claw.a) * Math.min(Math.abs(wantA - claw.a), 3200 * dt);
    claw.v += claw.a * dt;
    if (Math.abs(targetV - claw.v) < .5 && Math.abs(claw.a) < 20) { claw.v = targetV; claw.a = 0; }
    claw.x += claw.v * dt;
    const minX = CHUTE_X, maxX = W - WALL - 58;
    if (claw.x < minX || claw.x > maxX) { claw.x = Math.max(minX, Math.min(maxX, claw.x)); claw.v = 0; claw.a = 0; }
    const a = (claw.v - prevV) / dt;

    // Cable length: lowering, raising.
    let Ldot = 0;
    if (claw.state === 'lower') Ldot = 120;
    if (claw.state === 'raise') Ldot = -110;
    const Lold = claw.L;
    claw.L = Math.max(claw.Lmin, Math.min(claw.Lmax, claw.L + Ldot * dt));
    Ldot = (claw.L - Lold) / dt;

    // Damped pendulum on a moving pivot with a changing length:
    // θ'' = -(g/L)·sinθ - (a/L)·cosθ - 2(L'/L)·θ' - c·θ'
    const load = claw.grip ? 1.25 : 1;
    const alpha = -(G / claw.L) * Math.sin(claw.th) - (a / claw.L) * Math.cos(claw.th) * load - 2 * (Ldot / claw.L) * claw.om - (claw.contact > 0 ? 9 : 1.6) * claw.om;
    claw.om += alpha * dt;
    claw.th += claw.om * dt;
    claw.th = Math.max(-.5, Math.min(.5, claw.th));

    // Fingers open or close smoothly; a finger stops when it meets a prize.
    const speed = 1.9;
    fingers.forEach((f, i) => {
      if (claw.target < claw.open) {
        const touching = Query.collides(f, prizes).some(c => c.depth > 1.2);
        if (touching && claw.state === 'close') claw.fingerStop[i] = true;
      }
    });
    if (claw.target > claw.open) {
      claw.open = Math.min(claw.target, claw.open + speed * 1.4 * dt);
      claw.fingerStop = [false, false];
    } else if (claw.target < claw.open && !(claw.fingerStop[0] && claw.fingerStop[1])) {
      claw.open = Math.max(claw.target, claw.open - speed * dt);
    }
    placeClaw();
    Engine.update(engine, dt * 1000);
  }

  // ---------- the game sequence ----------
  let busy = false;
  function grabCandidate() {
    const h = hubPos();
    let best = null, bestD = Infinity;
    for (const p of prizes) {
      const dx = p.position.x - h.x, dy = p.position.y - h.y;
      if (Math.abs(dx) < 36 && dy > 6 && dy < 96 && Math.abs(dx) < bestD) { best = p; bestD = Math.abs(dx); }
    }
    return best ? { body: best, dx: bestD } : null;
  }
  function attach(body, quality) {
    claw.grip = Constraint.create({
      bodyA: hub, pointA: { x: 0, y: 44 }, bodyB: body, pointB: { x: 0, y: 0 },
      length: 0, stiffness: .05 + .07 * quality, damping: .12,
    });
    Composite.add(world, claw.grip);
    claw.gripped = body;
  }
  function letGo() {
    if (claw.grip) Composite.remove(world, claw.grip);
    claw.grip = null;
    claw.gripped = null;
  }

  function update(dt) {
    claw.timer += dt;
    const h = hubPos();
    switch (claw.state) {
      case 'lower': {
        // Keep sinking a little after first touching something, so the claw nestles into the pile.
        const touching = Query.collides(hub, [...prizes, statics[0]]).length > 0
          || fingers.some(f => Query.collides(f, [statics[0]]).some(c => c.depth > 1));
        if (touching) claw.contact += dt;
        if (claw.contact > .1 || claw.L >= claw.Lmax) {
          claw.state = 'close';
          claw.timer = 0;
          claw.target = CLOSED;
          say('Grabbing…');
        }
        break;
      }
      case 'close':
        if (claw.timer > .75) {
          const c = grabCandidate();
          if (c) {
            claw.quality = Math.max(0, 1 - c.dx / 36);
            attach(c.body, claw.quality);
            // A sloppy grip might slip on the way up.
            claw.slipAt = claw.quality < .55 && Math.random() < (1 - claw.quality) * .9
              ? claw.Lmin + Math.random() * (claw.L - claw.Lmin) * .8 : null;
          }
          claw.state = 'raise';
          claw.contact = 0;
          claw.timer = 0;
          say(c ? `Got ${article(c.body.prize)}…` : 'Missed. Lifting…');
        }
        break;
      case 'raise':
        if (claw.slipAt != null && claw.L <= claw.slipAt && claw.grip) {
          claw.slipAt = null;
          letGo();
          claw.target = CLOSED + .32;   // the grip loosens and it drops
          say('Argh, it slipped!');
        }
        if (claw.L <= claw.Lmin + .5) {
          claw.state = 'carry';
          claw.timer = 0;
        }
        break;
      case 'carry':
        // Wait over the chute until the swing has calmed down, then let go.
        if (Math.abs(claw.x - CHUTE_X) < 2 && ((Math.abs(claw.th) < .04 && Math.abs(claw.om) < .25) || claw.timer > 4.5)) {
          claw.state = 'release';
          claw.timer = 0;
          letGo();
          claw.target = OPEN;
        }
        break;
      case 'release':
        if (claw.timer > .9) {
          claw.state = 'idle';
          claw.timer = 0;
          btnDrop.classList.remove('down');
          if (!busy) say('Move the claw and press Drop');
        }
        break;
    }

    // Anything that falls down the chute is won.
    for (const p of [...prizes]) {
      if (p.position.y > FLOOR + 50 && p.position.x < CHUTE_R + 6) win(p);
      else if (p.position.y > H + 200) respawn(p);
    }
  }

  const article = p => (p.kind ? `a ${p.name.toLowerCase()}` : p.name);

  // ---------- winning ----------
  const overlay = document.getElementById('claw-win');
  const door = document.getElementById('claw-door');
  function remove(p) {
    Composite.remove(world, p);
    prizes.splice(prizes.indexOf(p), 1);
  }
  function respawn(p) {
    if (prizes.includes(p)) remove(p);
    addPrize(p.prize, CHUTE_R + 60 + Math.random() * (W - CHUTE_R - 120), -40);
  }
  function win(p) {
    remove(p);
    busy = true;
    const info = p.prize;
    say(info.kind ? `You won ${article(info)}!` : `You won ${info.name}!`);
    celebrate(info).then(() => {
      if (info.id) {
        const btn = document.getElementById(info.id);
        btn.click();
        const dlg = [...document.querySelectorAll('dialog')].find(d => d.open);
        const done = () => {
          busy = false;
          addPrize(info, CHUTE_R + 60 + Math.random() * (W - CHUTE_R - 120), -40);
          say('Move the claw and press Drop');
        };
        if (dlg) dlg.addEventListener('close', done, { once: true });
        else done();
      } else {
        setTimeout(() => {
          busy = false;
          addPrize(info, CHUTE_R + 60 + Math.random() * (W - CHUTE_R - 120), -40);
          say('Move the claw and press Drop');
        }, 1400);
      }
    });
  }

  // The capsule comes out of the prize door, wobbles, and pops open.
  function celebrate(info) {
    return new Promise(resolve => {
      const r = door.getBoundingClientRect();
      const cap = document.createElement('div');
      cap.className = 'win-capsule' + (info.kind ? ' plush ' + info.kind : '');
      cap.style.setProperty('--c', info.color);
      cap.innerHTML = info.id
        ? `<span class="half top"></span><span class="half bottom"></span><svg class="win-icon" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${info.icon}"/></svg>`
        : `<span class="plush-face">${info.kind === 'cat' ? '🐱' : '⭐'}</span>`;
      overlay.append(cap);
      overlay.classList.add('on');
      const sx = r.left + r.width / 2 - innerWidth / 2, sy = r.top + r.height / 2 - innerHeight / 2;
      if (still.matches) {
        setTimeout(() => { cap.remove(); overlay.classList.remove('on'); resolve(); }, 300);
        return;
      }
      const fly = cap.animate([
        { transform: `translate(${sx}px, ${sy}px) scale(.35)` },
        { transform: `translate(${sx * .3}px, ${sy * .3 - 120}px) scale(.8) rotate(-20deg)`, offset: .55 },
        { transform: 'translate(0, 0) scale(1.15) rotate(8deg)', offset: .85 },
        { transform: 'translate(0, 0) scale(1) rotate(0deg)' },
      ], { duration: 900, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' });
      fly.finished.then(() => cap.animate([
        { transform: 'rotate(0deg)' }, { transform: 'rotate(-14deg) scale(1.04)' }, { transform: 'rotate(12deg) scale(.98)' },
        { transform: 'rotate(-8deg) scale(1.05)' }, { transform: 'rotate(0deg) scale(1.1)' },
      ], { duration: 520, easing: 'ease-in-out', fill: 'forwards' }).finished).then(() => {
        cap.classList.add('pop');
        confetti(info.color);
        setTimeout(() => {
          overlay.classList.remove('on');
          resolve();
          setTimeout(() => cap.remove(), 400);
        }, info.id ? 420 : 1100);
      });
    });
  }
  function confetti(color) {
    const colors = [color, '#ffffff', '#ffd23f', '#ff4f6a', '#4fd1ff'];
    for (let i = 0; i < 46; i++) {
      const s = document.createElement('span');
      s.className = 'confetti';
      s.style.background = colors[i % colors.length];
      overlay.append(s);
      const a = Math.random() * Math.PI * 2, d = 120 + Math.random() * 220;
      s.animate([
        { transform: 'translate(-50%, -50%) rotate(0deg)', opacity: 1 },
        { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d + 160}px)) rotate(${Math.random() * 720 - 360}deg)`, opacity: 0 },
      ], { duration: 900 + Math.random() * 700, easing: 'cubic-bezier(.15,.7,.4,1)', fill: 'forwards' }).finished.then(() => s.remove());
    }
  }

  // ---------- drawing ----------
  let scale = 1, ratio = 1;
  function resize() {
    const cssW = canvas.clientWidth;
    ratio = Math.min(devicePixelRatio || 1, 2);
    scale = cssW / W;
    canvas.width = Math.round(cssW * ratio);
    canvas.height = Math.round(cssW * H / W * ratio);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  const aimLabel = document.getElementById('claw-aim');
  function draw(t) {
    ctx.setTransform(scale * ratio, 0, 0, scale * ratio, 0, 0);
    // Back wall: dark, with a soft light from above and a strip of LEDs.
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1d1640');
    bg.addColorStop(.55, '#120d2a');
    bg.addColorStop(1, '#0a0818');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    const spot = ctx.createRadialGradient(W * .55, 0, 10, W * .55, 40, 380);
    spot.addColorStop(0, 'rgba(255,220,255,.22)');
    spot.addColorStop(1, 'rgba(255,220,255,0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 14; i++) {
      const on = (Math.floor(t * 3) + i) % 3 === 0;
      ctx.fillStyle = on ? '#ff6ad5' : '#5b2a6e';
      ctx.beginPath();
      ctx.arc(24 + i * 27.5, 10, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Chute: a dark hole with hazard stripes around its rim.
    const hole = ctx.createLinearGradient(0, FLOOR - 10, 0, H);
    hole.addColorStop(0, '#05040a');
    hole.addColorStop(1, '#000');
    ctx.fillStyle = hole;
    ctx.fillRect(WALL, FLOOR - 4, CHUTE_R - WALL, H);
    ctx.save();
    ctx.beginPath();
    ctx.rect(WALL, FLOOR - 6, CHUTE_R - WALL, 8);
    ctx.clip();
    for (let x = WALL - 20; x < CHUTE_R + 20; x += 14) {
      ctx.fillStyle = '#ffcf3a';
      ctx.beginPath();
      ctx.moveTo(x, FLOOR + 2);
      ctx.lineTo(x + 7, FLOOR - 6);
      ctx.lineTo(x + 14, FLOOR - 6);
      ctx.lineTo(x + 7, FLOOR + 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(255,207,58,.85)';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PRIZE ▼', (WALL + CHUTE_R) / 2, FLOOR + 26);

    // Bin floor: felt.
    const felt = ctx.createLinearGradient(0, FLOOR, 0, H);
    felt.addColorStop(0, '#3b2a6b');
    felt.addColorStop(1, '#1a1236');
    ctx.fillStyle = felt;
    ctx.fillRect(CHUTE_R + 9, FLOOR, W - CHUTE_R - 9, H - FLOOR);
    ctx.fillStyle = 'rgba(255,255,255,.12)';
    ctx.fillRect(CHUTE_R + 9, FLOOR, W - CHUTE_R - 9, 1.5);

    // Prizes, with a soft contact shadow under each.
    for (const p of prizes) {
      ctx.fillStyle = 'rgba(0,0,0,.28)';
      ctx.beginPath();
      ctx.ellipse(p.position.x, Math.min(FLOOR + 2, p.position.y + p.circleRadius * .95), p.circleRadius * .8, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const p of prizes) drawPrize(p);

    // Glass divider.
    const d = statics[1];
    ctx.fillStyle = 'rgba(180,220,255,.16)';
    ctx.strokeStyle = 'rgba(220,240,255,.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(d.bounds.min.x, d.bounds.min.y, d.bounds.max.x - d.bounds.min.x, FLOOR - d.bounds.min.y + 4, 4);
    ctx.fill();
    ctx.stroke();

    drawClaw(t);

    // Glass: two diagonal reflections and a darker edge.
    const glare = ctx.createLinearGradient(0, 0, W, H);
    glare.addColorStop(.18, 'rgba(255,255,255,0)');
    glare.addColorStop(.24, 'rgba(255,255,255,.07)');
    glare.addColorStop(.3, 'rgba(255,255,255,0)');
    glare.addColorStop(.62, 'rgba(255,255,255,0)');
    glare.addColorStop(.66, 'rgba(255,255,255,.05)');
    glare.addColorStop(.69, 'rgba(255,255,255,0)');
    ctx.fillStyle = glare;
    ctx.fillRect(0, 0, W, H);
    const edge = ctx.createRadialGradient(W / 2, H / 2, H * .35, W / 2, H / 2, H * .75);
    edge.addColorStop(0, 'rgba(0,0,0,0)');
    edge.addColorStop(1, 'rgba(0,0,0,.45)');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, W, H);

    // What's under the claw right now.
    let under = null, best = Infinity;
    const hx = hubPos().x;
    for (const p of prizes) {
      const dx = Math.abs(p.position.x - hx);
      if (dx < p.circleRadius + 6 && p.position.y < best) { best = p.position.y; under = p; }
    }
    const label = under ? under.prize.name : 'Nothing';
    if (aimLabel.dataset.v !== label) {
      aimLabel.dataset.v = label;
      aimLabel.innerHTML = under ? `<i style="background:${under.prize.color}"></i>${label}` : 'Nothing below';
    }
  }

  function drawPrize(p) {
    const info = p.prize, r = p.circleRadius;
    ctx.save();
    ctx.translate(p.position.x, p.position.y);
    ctx.rotate(p.angle);
    if (info.kind === 'star') {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .52 : r * 1.05;
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      const g = ctx.createRadialGradient(-r * .3, -r * .4, 2, 0, 0, r * 1.1);
      g.addColorStop(0, '#fff4b0');
      g.addColorStop(1, '#e8a419');
      ctx.fillStyle = g;
      ctx.lineJoin = 'round';
      ctx.fill();
      ctx.strokeStyle = '#b97a0c';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#3b2405';
      ctx.beginPath();
      ctx.arc(-4, -2, 1.8, 0, 7);
      ctx.arc(4, -2, 1.8, 0, 7);
      ctx.fill();
      ctx.strokeStyle = '#3b2405';
      ctx.beginPath();
      ctx.arc(0, 2, 3, .2, Math.PI - .2);
      ctx.stroke();
    } else if (info.kind === 'cat') {
      // Neo as a plush: cream fur, a dark face mask and ears, blue eyes.
      ctx.fillStyle = '#4a3a33';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * r * .85, -r * .35);
        ctx.lineTo(s * r * .72, -r * 1.15);
        ctx.lineTo(s * r * .2, -r * .78);
        ctx.fill();
      }
      const g = ctx.createRadialGradient(0, r * .1, r * .1, 0, 0, r);
      g.addColorStop(0, '#5b4a42');
      g.addColorStop(.55, '#8c7a6d');
      g.addColorStop(1, '#efe5d6');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7fc4ff';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(s * r * .36, -r * .08, r * .14, r * .1, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#111';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(s * r * .36, -r * .08, r * .05, r * .09, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#e9a0a6';
      ctx.beginPath();
      ctx.moveTo(-r * .1, r * .18);
      ctx.lineTo(r * .1, r * .18);
      ctx.lineTo(0, r * .3);
      ctx.fill();
    } else {
      // A two-tone capsule: tinted top, clear bottom, a seam, and the tool's icon inside.
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.clip();
      const bottom = ctx.createLinearGradient(0, 0, 0, r);
      bottom.addColorStop(0, 'rgba(235,240,255,.55)');
      bottom.addColorStop(1, 'rgba(160,170,200,.35)');
      ctx.fillStyle = bottom;
      ctx.fillRect(-r, 0, r * 2, r);
      const top = ctx.createLinearGradient(0, -r, 0, 0);
      top.addColorStop(0, info.color);
      top.addColorStop(1, shade(info.color, -.35));
      ctx.fillStyle = top;
      ctx.fillRect(-r, -r, r * 2, r);
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      ctx.fillRect(-r, -1.5, r * 2, 3);
      ctx.save();
      ctx.translate(-13, -13);
      ctx.scale(26 / 24, 26 / 24);
      ctx.lineWidth = 2.2;
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,.35)';
      ctx.translate(.4, .6);
      ctx.stroke(info.path);
      ctx.translate(-.4, -.6);
      ctx.strokeStyle = '#fff';
      ctx.stroke(info.path);
      ctx.restore();
    }
    ctx.restore();
    if (!info.kind) {
      // Highlights stay put while the capsule rolls, as real reflections would.
      ctx.save();
      ctx.translate(p.position.x, p.position.y);
      const hl = ctx.createRadialGradient(-r * .38, -r * .45, 1, -r * .38, -r * .45, r * .55);
      hl.addColorStop(0, 'rgba(255,255,255,.75)');
      hl.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = hl;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.35)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }
  }

  function chrome(y0, y1) {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, '#f4f6fb');
    g.addColorStop(.45, '#9aa1b2');
    g.addColorStop(.55, '#6c7385');
    g.addColorStop(1, '#d7dbe6');
    return g;
  }

  function drawClaw(t) {
    const h = hubPos();
    // Rail and carriage.
    ctx.fillStyle = chrome(RAIL_Y - 16, RAIL_Y - 6);
    ctx.fillRect(WALL, RAIL_Y - 16, W - WALL * 2, 8);
    ctx.fillStyle = chrome(RAIL_Y - 22, RAIL_Y);
    ctx.beginPath();
    ctx.roundRect(claw.x - 20, RAIL_Y - 22, 40, 20, 5);
    ctx.fill();
    ctx.fillStyle = '#2a2d38';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(claw.x + s * 11, RAIL_Y - 18, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = claw.state === 'idle' ? '#3dff9a' : '#ff5a5a';
    ctx.beginPath();
    ctx.arc(claw.x, RAIL_Y - 10, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Cable.
    ctx.strokeStyle = '#2b2e38';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(claw.x, RAIL_Y - 4);
    ctx.lineTo(h.x, h.y - 12);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.35)';
    ctx.lineWidth = .8;
    ctx.stroke();

    // Back finger (the third prong, seen behind the hub).
    const tilt = claw.th * .6;
    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.rotate(tilt);
    ctx.strokeStyle = '#5d6373';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.lineTo(0, 10 + FINGER * (.72 + .18 * (1 - claw.open / OPEN)));
    ctx.stroke();
    ctx.restore();

    // Front fingers, drawn from the same hinges and angles as their physics bodies.
    for (const f of fingers) {
      const a = (f.side < 0 ? claw.open : -claw.open) + tilt;
      const hx = h.x + f.side * HINGE_X, hy = h.y + HINGE_Y;
      const dir = { x: -Math.sin(a), y: Math.cos(a) };
      const knee = { x: hx + dir.x * FINGER * .55, y: hy + dir.y * FINGER * .55 };
      const tip = { x: hx + dir.x * FINGER, y: hy + dir.y * FINGER };
      const hookA = a + f.side * -1.05;
      const hook = { x: tip.x + -Math.sin(hookA) * 13 * -f.side * -1, y: tip.y + Math.cos(hookA) * 6 };
      const hookEnd = { x: tip.x - f.side * 11, y: tip.y + 4 };
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.strokeStyle = '#3b3f4c';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(knee.x, knee.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.lineTo(hookEnd.x, hookEnd.y);
      ctx.stroke();
      ctx.strokeStyle = chrome(hy, tip.y);
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.7)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(hx - f.side, hy + 2);
      ctx.lineTo(knee.x - f.side * 1.5, knee.y);
      ctx.stroke();
      void hook;
    }

    // Hub: a chrome dome with a ring.
    const hg = ctx.createRadialGradient(h.x - 5, h.y - 6, 1, h.x, h.y, 17);
    hg.addColorStop(0, '#ffffff');
    hg.addColorStop(.4, '#b8bfcf');
    hg.addColorStop(1, '#4a505f');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(h.x, h.y, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2b2e38';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#ff3346';
    ctx.beginPath();
    ctx.arc(h.x, h.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const c = [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k));
    return `rgb(${c.join(',')})`;
  }

  // ---------- loop: fixed 120 Hz physics, drawn every frame ----------
  let last = performance.now(), acc = 0;
  const STEP = 1 / 120;
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000);
    last = now;
    if (!document.hidden) {
      acc += dt;
      while (acc >= STEP) {
        step(STEP);
        update(STEP);
        acc -= STEP;
      }
      stick.style.setProperty('--tilt', `${((keys.right ? 1 : 0) - (keys.left ? 1 : 0)) * 18}deg`);
      draw(now / 1000);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  say('Move the claw and press Drop');

  // Plain list for when you just want a tool.
  const quick = document.getElementById('quick-tools');
  quick.innerHTML = tools.map(t => `<li><button type="button" data-id="${t.id}"><i style="background:${t.color}"></i>${t.name}</button></li>`).join('');
  quick.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b) document.getElementById(b.dataset.id).click();
  });
  window.__claw = { claw, prizes, hubPos, drop, keys, engine };
})();
