// How the four bosses think. Each has a few moves, always shown before they land, and gets faster when it is hurt.
export function bossMinds(w, mode, near) {
  const { S, sign, rand, clamp, snd } = w;
  const angry = m => m.hp < m.full * .5, ground = () => w.room.ground * S, middle = () => w.room.w * S / 2;
  // take the moves in turn, but not always in the same order
  const pick = (m, list) => { const open = list.filter(x => x !== m.last); return m.last = open[Math.floor(Math.random() * open.length)]; };
  const shocks = (m, x, more = 1) => { for (const d of [-1, 1]) w.shoot({ x: x + d * 14, y: ground() - 5, vx: d * 150, vy: 0, art: 'shock', damage: m.k.hit * w.fierce() * .7 * more, life: 1.7, r: 5, stay: true }); };
  const stomp = (m, much = .7) => { w.jolt(.05, much); w.dust(m.x - 14, m.y, 8); w.dust(m.x + 14, m.y, 8); w.ring(m.x, m.y, 34, '#fff2a8', .3); snd.play('stomp', w.pan(m.x)); };
  const calls = (m, kind, n) => { if (w.monsters.length < 5) for (let i = 0; i < n; i++) w.spawn(kind, clamp(m.x + (i % 2 ? 1 : -1) * rand(50, 110), 40, w.room.w * S - 40), w.room.ground * S - (kind === 'bat' ? 60 : 0)); };
  return {
    king(m, dt, dx, far) {
      if (m.mode !== 'charge' && w.touching(m, -5)) w.bite(m, .7);
      if (m.mode === 'ready') { m.vx = near(m.vx, 0, 400 * dt); if (m.modeFor <= 0) { mode(m, 'slam', .55, 2); stomp(m); shocks(m, m.x + m.face * 24); if (Math.abs(w.cat.x - m.x - m.face * 26) < 28 && w.cat.y > m.y - 40) w.bite(m); } }
      else if (m.mode === 'aim') { m.vx = near(m.vx, -m.face * 20, 200 * dt); if (m.modeFor <= 0) { mode(m, 'charge', 1.5, 2); snd.play('roar', w.pan(m.x)); } }
      else if (m.mode === 'charge') { m.vx = near(m.vx, m.face * (angry(m) ? 235 : 195), 700 * dt); if (Math.random() < .3) w.dust(m.x - m.face * 14, m.y, 1); if (w.touching(m)) w.bite(m); if (m.wall) { stomp(m, .9); mode(m, 'dizzy', 1.5, 0); m.vx = -m.wall * 60; for (let i = 0; i < 5; i++) w.shoot({ x: rand(60, w.room.w * S - 60), y: 36, vx: 0, vy: rand(20, 70), g: 260, art: 'rain', damage: 9 * w.fierce(), life: 3 }); } else if (m.modeFor <= 0) { mode(m, 'walk', 0); m.wait = .8; } }
      else if (m.mode === 'dizzy' || m.mode === 'slam') { m.vx = near(m.vx, 0, 300 * dt); if (m.mode === 'dizzy' && Math.random() < .1) w.bit(m.x + rand(-12, 12), m.y - 54, rand(-20, 20), -10, '#ffd84d', .5, 2, 0); if (m.modeFor <= 0) { mode(m, 'walk', 0); m.wait = angry(m) ? .5 : 1; } }
      else {
        m.face = sign(dx); m.vx = near(m.vx, far > 34 ? m.face * m.k.speed * (angry(m) ? 1.5 : 1) : 0, 200 * dt); m.act = 0;
        if (m.wait <= 0) { const move = far < 56 && Math.random() < .7 ? 'slam' : pick(m, ['slam', 'charge', 'call']); if (move === 'slam') { mode(m, 'ready', angry(m) ? .5 : .7, 1); snd.play('warn', w.pan(m.x)); } else if (move === 'charge') { mode(m, 'aim', angry(m) ? .5 : .75, 1); snd.play('warn', w.pan(m.x), 1, .7); } else { calls(m, 'zombie', angry(m) ? 2 : 1); mode(m, 'slam', .7, 1); snd.play('roar', w.pan(m.x), .6, 1.2); } }
      }
    },
    bones(m, dt, dx, far) {
      const home = ground() - 14 + Math.sin(m.t * 2.2) * 5; m.face = sign(dx); if (w.touching(m, -6)) w.bite(m, .7);
      if (m.mode !== 'sweep') m.vy = near(m.vy, clamp((home - m.y) * 4, -90, 90), 300 * dt);
      if (m.mode === 'ready') {   // bones fall where the marks are
        m.vx = near(m.vx, 0, 200 * dt); if (m.marks && Math.random() < .5) for (const x of m.marks) w.bit(x + rand(-3, 3), ground() - rand(0, 26), 0, -30, '#5fd8ff', .25, 1, 0);
        if (m.modeFor <= 0) { m.marks.forEach((x, i) => w.shoot({ x, y: 34 - i * 5, vx: 0, vy: 90, g: 320, art: 'rain', damage: m.k.hit * w.fierce() * .8, life: 3, r: 4 })); snd.play('boom', 0, .5, 1.4); mode(m, 'rest', .6, 2); }
      } else if (m.mode === 'aim') { m.vx = near(m.vx, -m.face * 46, 200 * dt); if (m.modeFor <= 0) { mode(m, 'sweep', .75, 2); m.vx = sign(w.cat.x - m.x) * 280; m.vy = clamp((w.cat.y - m.y) * 1.6, -120, 90); snd.play('swing', 0, 1, .5); } }
      else if (m.mode === 'sweep') { if (w.touching(m, 6)) w.bite(m); m.vx = near(m.vx, 0, 260 * dt); if (Math.random() < .4) w.bit(m.x + rand(-14, 14), m.y - rand(10, 50), 0, 0, '#3f6aa0', .4, 3, 0); if (m.modeFor <= 0) { mode(m, 'walk', 0); m.wait = .7; } }
      else if (m.mode === 'cast') { m.vx = near(m.vx, 0, 200 * dt); m.gap = (m.gap || 0) - dt; if (m.gap <= 0 && m.left > 0) { m.gap = .16; m.left--; const n = angry(m) ? 2 : 1; for (let i = 0; i < n; i++) { const a = m.left * .62 + i * Math.PI; w.shoot({ x: m.x, y: m.y - 34, vx: Math.cos(a) * 125, vy: Math.sin(a) * 125, art: 'bone', damage: m.k.hit * w.fierce() * .6, life: 3 }); } snd.play('shoot', 0, .4, .7); } if (m.modeFor <= 0) { mode(m, 'walk', 0); m.wait = .9; } }
      else {
        if (m.mode === 'rest' && m.modeFor <= 0) mode(m, 'walk', 0); const to = far < 70 ? -sign(dx) : far > 130 ? sign(dx) : Math.sin(m.t) > 0 ? 1 : -1; m.vx = near(m.vx, to * m.k.speed, 120 * dt); if (m.mode === 'walk') m.act = 0;
        if (m.wait <= 0) { const move = pick(m, ['rain', 'sweep', 'cast', 'call']); m.wait = angry(m) ? 1 : 1.6; if (move === 'rain') { const n = angry(m) ? 7 : 5; m.marks = Array.from({ length: n }, (_, i) => clamp(w.cat.x + (i - (n - 1) / 2) * 30 + rand(-5, 5), 24, w.room.w * S - 24)); mode(m, 'ready', .85, 1); snd.play('warn'); } else if (move === 'sweep') { mode(m, 'aim', .6, 1); snd.play('roar', w.pan(m.x), .7, 1.3); } else if (move === 'cast') { m.left = 10; m.gap = .4; mode(m, 'cast', 2.2, 1); snd.play('warn', 0, 1, 1.3); } else { calls(m, 'skeleton', 1); mode(m, 'rest', .8, 1); } }
      }
    },
    queen(m, dt, dx) {
      if (w.touching(m, -6)) w.bite(m, .8);
      if (m.mode === 'ready') { m.act = 1; m.vx = near(m.vx, 0, 600 * dt); if (m.modeFor <= 0) { m.big = m.next === 'leap'; m.vy = m.big ? -390 : -235; m.vx = m.big ? clamp(dx / .95, -190, 190) : sign(dx) * 95; m.ground = false; m.face = sign(dx); mode(m, 'air', 0, 2); snd.play('squish', w.pan(m.x), 1, m.big ? .6 : .8); w.dust(m.x, m.y, 8); } }
      else if (m.mode === 'air') { if (m.big && m.vy > -40) m.vx = near(m.vx, clamp(dx * 2, -70, 70), 300 * dt); if (m.ground) { stomp(m, m.big ? .9 : .45); if (m.big) { shocks(m, m.x); if (w.monsters.length < 5) for (const d of [-1, 1]) { const n = w.spawn('mini', m.x + d * 20, m.y - 14, true); n.vx = d * 130; n.vy = -190; n.stun = .5; } } mode(m, 'flat', .3, 1); } }
      else if (m.mode === 'spit') { m.vx = near(m.vx, 0, 500 * dt); m.gap = (m.gap || 0) - dt; if (m.gap <= 0 && m.left > 0) { m.gap = .22; m.left--; const t = 1.05, x = m.x + m.face * 18, y = m.y - 26; w.shoot({ x, y, vx: clamp((w.cat.x + rand(-34, 34) - x) / t, -220, 220), vy: -230, g: 430, art: 'goo', damage: m.k.hit * w.fierce() * .6, r: 5, life: 3 }); snd.play('squish', w.pan(m.x), .6, 1.5); } if (m.modeFor <= 0) { mode(m, 'walk', 0); m.wait = .5; } }
      else { m.vx = near(m.vx, 0, 600 * dt); if (m.mode === 'flat' && m.modeFor <= 0) mode(m, 'walk', 0); if (m.mode === 'walk') { m.act = 0; m.face = sign(dx); } if (m.wait <= 0 && m.mode === 'walk') { m.wait = angry(m) ? .35 : .75; m.next = pick(m, ['hop', 'leap', 'spit', 'hop2']); if (m.next === 'spit') { m.left = angry(m) ? 6 : 4; m.gap = .35; mode(m, 'spit', 1.7, 2); snd.play('warn'); } else { mode(m, 'ready', m.next === 'leap' ? .6 : .3, 1); if (m.next === 'leap') snd.play('warn', 0, 1, .8); } } }
    },
    vacuum(m, dt, dx, far) {
      const nose = () => m.x + m.face * 30;
      if (m.mode === 'suck') {   // everything loose flies to the nozzle, the cape first
        const d = w.cat.x - nose(), pull = clamp(1.35 - Math.abs(d) / 330, .35, 1) * (angry(m) ? 440 : 370); if (sign(d) === m.face || Math.abs(d) < 20) { w.wind.pull = -m.face * 330; if (!(w.cat.dash > 0)) { w.cat.x -= m.face * pull * .17 * dt; w.cat.vx -= m.face * pull * 1.15 * dt; } }
        for (let i = 0; i < 2; i++) { const far = rand(30, 190); if (Math.random() < .5) w.bit(nose() + m.face * far, m.y - rand(2, 50), -m.face * far * 3.2, rand(-6, 14), Math.random() < .5 ? '#8b93ad' : '#c3cfe8', .3, 2, 0); } for (const l of w.loot) l.x -= m.face * 60 * dt;
        m.vx = near(m.vx, 0, 300 * dt); if (Math.abs(d) < 15 && w.cat.y > m.y - 34) { if (w.bite(m)) { w.cat.vx = m.face * 300; m.modeFor = Math.min(m.modeFor, .2); } } if (m.modeFor <= 0) { snd.hum(false); mode(m, 'blow', 1.1, 1); m.left = angry(m) ? 7 : 5; m.gap = .3; }
      } else if (m.mode === 'blow') { m.gap -= dt; if (m.gap <= 0 && m.left > 0) { m.gap = .13; m.left--; w.shoot({ x: nose(), y: m.y - 30, vx: m.face * rand(100, 240), vy: rand(-190, -60), g: 330, art: 'dust', damage: m.k.hit * w.fierce() * .55, r: 5, life: 3 }); w.burst(nose(), m.y - 30, ['#8b93ad', '#c3cfe8'], 5, 90, 10); snd.play('puff', w.pan(m.x)); } if (m.modeFor <= 0) { mode(m, 'walk', 0); m.wait = .7; } }
      else if (m.mode === 'aim') { m.vx = near(m.vx, -m.face * 26, 200 * dt); if (m.modeFor <= 0) { mode(m, 'charge', 1.9, 2); snd.play('roar', 0, .8, 1.6); } }
      else if (m.mode === 'charge') { m.vx = near(m.vx, m.face * (angry(m) ? 270 : 225), 520 * dt); w.dust(m.x - m.face * 18, m.y, 1); if (w.touching(m, 2)) w.bite(m); if (m.wall) { stomp(m, 1); mode(m, 'dizzy', angry(m) ? 1.1 : 1.6, 0); m.vx = -m.wall * 80; m.face = -m.wall; for (let i = 0; i < 2; i++) w.spawn('rat', rand(80, w.room.w * S - 80), ground()); } else if (m.modeFor <= 0) mode(m, 'walk', 0); }
      else if (m.mode === 'ready') { m.vx = near(m.vx, 0, 300 * dt); m.face = sign(dx); if (m.modeFor <= 0) { mode(m, 'suck', angry(m) ? 2.6 : 2.1, 2); snd.hum(true); } }
      else { if (w.touching(m, -4)) w.bite(m, .7); if (m.mode === 'dizzy') { m.vx = near(m.vx, 0, 200 * dt); w.burst(m.x, m.y - 40, ['#ffd84d'], Math.random() < .1 ? 3 : 0, 60); if (m.modeFor <= 0) { mode(m, 'walk', 0); m.wait = .4; } return; } m.act = 0; m.face = sign(dx); m.vx = near(m.vx, far > 90 ? m.face * m.k.speed : 0, 160 * dt); if (m.wait <= 0) { m.wait = 1; if (pick(m, ['suck', 'charge', 'suck2']) === 'charge') { mode(m, 'aim', .7, 1); snd.play('warn'); } else { mode(m, 'ready', .55, 1); snd.play('warn', 0, 1, .6); } } }
    },
  };
}
