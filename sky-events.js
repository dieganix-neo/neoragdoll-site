// Occasional sky events drawn over the starfield: shooting stars, meteor showers
// ending in a fireball, comets, asteroids, satellites that flare, fighter ships
// that shoot, and flying saucers that stop to beam something up.
// Events are deliberately rare: on average one every 40 seconds or so, at most
// three at once, and nothing during the eclipse event in stars.js.

import { sprite } from '/fx.js?v=20261225003453';

const tau = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = p => 1 - (1 - p) ** 3;
let fx = null;

// A straight path that starts just off one edge of the screen and ends just off the other.
function crossing(margin, slope) {
  const w = innerWidth, h = innerHeight;
  const fromLeft = Math.random() < .5;
  const x0 = fromLeft ? -margin : w + margin;
  const x1 = fromLeft ? w + margin : -margin;
  const y0 = rand(h * .05, h * .7);
  const y1 = y0 + (x1 - x0) * slope;
  const angle = Math.atan2(y1 - y0, x1 - x0);
  return { x0, y0, x1, y1, angle, ux: Math.cos(angle), uy: Math.sin(angle) };
}

// Turns the canvas so that a shape drawn nose-first (pointing along +x) flies along the path.
function orient(ctx, path) {
  const dx = path.x1 - path.x0;
  ctx.rotate(dx < 0 ? path.angle - Math.PI : path.angle);
  if (dx < 0) ctx.scale(-1, 1);
}

function glow(ctx, x, y, r, color, core = true) {
  ctx.drawImage(sprite(color.slice(0, 7), core), x - r, y - r, r * 2, r * 2);
}

// Calls `fn` every `gap` seconds of the event's life.
function every(gap) {
  let acc = 0;
  return (dt, fn) => {
    acc += dt;
    while (acc >= gap) {
      acc -= gap;
      fn();
    }
  };
}

// Every maker returns { start, dur, fadeIn, fadeOut, draw(ctx, p, t), tick?(p, t, dt) }.
// p runs 0 to 1 over the event's life, t is the sky clock in seconds.

function shootingStar(now, at = {}) {
  const w = innerWidth, h = innerHeight;
  const bolide = !!at.bolide;
  const dir = at.dir ?? (Math.random() < .5 ? 1 : -1);
  const angle = at.angle ?? rand(.3, .75);
  const len = bolide ? rand(380, 480) : rand(230, 360);
  const x0 = at.x ?? (dir > 0 ? rand(0, w * .7) : rand(w * .3, w));
  const y0 = at.y ?? rand(0, h * .4);
  const ux = Math.cos(angle) * dir, uy = Math.sin(angle);
  const color = bolide ? '#b8ffcf' : pick(['#ffffff', '#cfe6ff', '#ffe9c2', '#c9fff4']);
  const tailMax = bolide ? 230 : rand(120, 170);
  const head = p => [x0 + ux * len * p, y0 + uy * len * p];
  let ended = false;
  const sparks = every(.03);
  return {
    start: now + (at.delay ?? 0),
    dur: bolide ? 1.4 : rand(.7, 1.05),
    fadeIn: .12,
    fadeOut: bolide ? .08 : .5,
    tick(p, t, dt) {
      const [hx, hy] = head(p);
      if (bolide) {
        sparks(dt, () => fx.add({
          kind: 'spark', x: hx, y: hy, vx: -ux * rand(30, 90) + rand(-40, 40), vy: -uy * rand(30, 90) + rand(-40, 40),
          drag: 2.5, life: rand(.3, .6), size: rand(.8, 1.6), color: pick(['#b8ffcf', '#fff6c8', '#ffb36b']),
        }));
      }
      if (!ended && p > (bolide ? .93 : .82)) {
        ended = true;
        if (bolide) {
          // The fireball breaks up at the end of its run.
          fx.burst(hx, hy, '#b8ffcf', 30, 320, { flash: 60, vx: ux * 120, vy: uy * 120 });
          fx.ring({ x: hx, y: hy, r0: 4, r1: 70, life: .6, width: 2, color: '#b8ffcf', fill: .08 });
          for (let i = 0; i < 6; i++) fx.add({ kind: 'ember', x: hx, y: hy, vx: ux * rand(60, 200) + rand(-60, 60), vy: uy * rand(60, 200) + rand(-60, 60), drag: 1.5, life: rand(.8, 1.6), size: rand(4, 8), color: pick(['#b8ffcf', '#ffcf8a']) });
          fx.shake(2);
        } else {
          // A faint glowing train hangs where the meteor burned out.
          fx.add({ kind: 'dot', x: hx, y: hy, life: 1.3, size: 10, color, alpha: .7 });
        }
      }
    },
    draw(ctx, p) {
      const [hx, hy] = head(p);
      const tail = Math.min(tailMax, len * p * 1.5);
      const tx = hx - ux * tail, ty = hy - uy * tail;
      const g = ctx.createLinearGradient(tx, ty, hx, hy);
      g.addColorStop(0, color + '00');
      g.addColorStop(1, color + 'ff');
      const a = ctx.globalAlpha;
      ctx.lineCap = 'round';
      ctx.strokeStyle = g;
      ctx.globalAlpha = a * .25;
      ctx.lineWidth = bolide ? 9 : 5;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.globalAlpha = a;
      ctx.lineWidth = bolide ? 2.6 : 1.5;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
      glow(ctx, hx, hy, bolide ? 16 + 3 * Math.sin(p * 80) : 9, color);
    },
  };
}

// Four shooting stars in a loose line, then a green fireball that bursts.
function shower(now) {
  const dir = Math.random() < .5 ? 1 : -1;
  const angle = rand(.35, .6);
  const x = dir > 0 ? rand(0, innerWidth * .4) : rand(innerWidth * .6, innerWidth);
  const y = rand(0, innerHeight * .25);
  return [0, 1, 2, 3, 4].map(i => shootingStar(now, {
    dir,
    angle,
    x: x - i * dir * rand(40, 70),
    y: y - i * rand(18, 26),
    delay: i * rand(.2, .28) + (i === 4 ? .5 : 0),
    bolide: i === 4,
  }));
}

function comet(now) {
  const path = crossing(320, rand(.12, .3));
  const { ux, uy } = path;
  const color = pick(['#bff6ff', '#ffe7b0', '#d8c4ff']);
  const L = 240;
  const head = p => [lerp(path.x0, path.x1, p), lerp(path.y0, path.y1, p)];
  const shed = every(.045);
  return {
    start: now,
    dur: rand(10, 14),
    fadeIn: .15,
    fadeOut: .15,
    tick(p, t, dt) {
      const [hx, hy] = head(p);
      // Glittering dust shed from the head drifts off behind it.
      shed(dt, () => fx.add({
        kind: 'dot', x: hx + rand(-4, 4), y: hy + rand(-4, 4),
        vx: -ux * rand(8, 30) + rand(-10, 10), vy: -uy * rand(8, 30) + rand(-10, 10) + 6,
        life: rand(1, 2), size: rand(3, 7), color: Math.random() < .7 ? color : '#ffffff', alpha: .8,
      }));
    },
    draw(ctx, p, t) {
      const [hx, hy] = head(p);
      const a = ctx.globalAlpha;
      ctx.lineCap = 'round';
      // Ion tail: straight, thin and blue.
      const ix = hx - ux * L * 1.35, iy = hy - uy * L * 1.35;
      const ig = ctx.createLinearGradient(hx, hy, ix, iy);
      ig.addColorStop(0, '#8fd8ffb0');
      ig.addColorStop(1, '#8fd8ff00');
      ctx.strokeStyle = ig;
      for (const [width, k] of [[5, .15], [1.1, .8]]) {
        ctx.globalAlpha = a * k;
        ctx.lineWidth = width;
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(ix, iy); ctx.stroke();
      }
      // Dust tail: wider, bowed sideways, in the comet's own colour.
      const tx = hx - ux * L, ty = hy - uy * L;
      const cx = hx - ux * L * .5 - uy * 28, cy = hy - uy * L * .5 + ux * 28;
      const g = ctx.createLinearGradient(hx, hy, tx, ty);
      g.addColorStop(0, color + 'd0');
      g.addColorStop(.4, color + '40');
      g.addColorStop(1, color + '00');
      ctx.strokeStyle = g;
      for (const [width, k] of [[16, .12], [7, .25], [1.6, .9]]) {
        ctx.globalAlpha = a * k;
        ctx.lineWidth = width;
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.quadraticCurveTo(cx, cy, tx, ty); ctx.stroke();
      }
      // Coma: a soft halo that breathes, with a bright nucleus.
      ctx.globalAlpha = a * .5;
      glow(ctx, hx, hy, 30 + 3 * Math.sin(t * 2), color, false);
      ctx.globalAlpha = a;
      glow(ctx, hx, hy, 14, color);
      glow(ctx, hx, hy, 4, '#ffffff');
    },
  };
}

function asteroid(now) {
  const path = crossing(80, rand(-.12, .12));
  const r = rand(9, 19);
  const spin = rand(.25, .6) * (Math.random() < .5 ? 1 : -1);
  const ph = Math.random() * tau;
  // A lumpy outline: eleven points at slightly different distances from the centre.
  const shape = Array.from({ length: 11 }, (_, i) => {
    const a = (i / 11) * tau, k = rand(.78, 1);
    return [Math.cos(a) * r * k, Math.sin(a) * r * k];
  });
  const craters = Array.from({ length: 4 }, () => {
    const a = rand(0, tau), d = rand(0, r * .55);
    return [Math.cos(a) * d, Math.sin(a) * d, rand(r * .09, r * .2)];
  });
  // Two pebbles tumbling along with it.
  const pebbles = Array.from({ length: 2 }, () => ({ d: rand(r * 1.8, r * 2.6), a: rand(0, tau), s: rand(.6, 1.2) * (Math.random() < .5 ? 1 : -1), r: rand(1.6, 3) }));
  const [lit, mid, dark] = pick([
    ['#c9c4bb', '#7a756d', '#34322f'],
    ['#b4bcd0', '#596073', '#282c3a'],
    ['#d2b093', '#7d6150', '#382a22'],
  ]);
  const { ux, uy } = path;
  const pos = (p, t) => [lerp(path.x0, path.x1, p), lerp(path.y0, path.y1, p) + Math.sin(t * .8 + ph) * 1.5];
  const dust = every(.09);
  return {
    start: now,
    dur: rand(14, 20),
    fadeIn: .08,
    fadeOut: .08,
    tick(p, t, dt) {
      const [x, y] = pos(p, t);
      dust(dt, () => fx.add({
        kind: 'dot', x: x - ux * r * .8 + rand(-r, r) * .4, y: y - uy * r * .8 + rand(-r, r) * .4,
        vx: -ux * rand(5, 18) + rand(-6, 6), vy: -uy * rand(5, 18) + rand(-6, 6),
        life: rand(1.2, 2.2), size: rand(4, 9), color: mid, alpha: .35,
      }));
    },
    draw(ctx, p, t) {
      const [x, y] = pos(p, t);
      ctx.fillStyle = mid;
      for (const pb of pebbles) {
        const a = pb.a + t * pb.s;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * pb.d, y + Math.sin(a) * pb.d * .5, pb.r, 0, tau);
        ctx.fill();
      }
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * spin + ph);
      ctx.beginPath();
      shape.forEach(([sx, sy], i) => (i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy)));
      ctx.closePath();
      const g = ctx.createLinearGradient(-r, -r, r, r);
      g.addColorStop(0, lit);
      g.addColorStop(.55, mid);
      g.addColorStop(1, dark);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.fillStyle = 'rgba(20,18,24,.35)';
      for (const [cx, cy, cr] of craters) {
        ctx.beginPath();
        ctx.arc(cx, cy, cr, 0, tau);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.18)';
        ctx.lineWidth = .6;
        ctx.beginPath();
        ctx.arc(cx, cy, cr, Math.PI * .9, Math.PI * 1.6);
        ctx.stroke();
      }
      ctx.restore();
      // Rim light from the upper left, fixed in screen space while the rock turns.
      const a = ctx.globalAlpha;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a * .5;
      ctx.strokeStyle = '#fff3dc';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x, y, r * .9, Math.PI * 1.05, Math.PI * 1.6);
      ctx.stroke();
      ctx.restore();
    },
  };
}

function satellite(now) {
  const path = crossing(70, rand(-.08, .08));
  const s = rand(1.35, 1.7);
  const ph = Math.random() * tau;
  const flareAt = rand(.3, .7);
  const pos = p => [lerp(path.x0, path.x1, p), lerp(path.y0, path.y1, p)];
  let flared = false;
  const dur = rand(16, 24);
  return {
    start: now,
    dur,
    fadeIn: .1,
    fadeOut: .1,
    tick(p) {
      // Sunlight catching the panels: a sudden flare, like a real satellite glint.
      if (!flared && p >= flareAt) {
        flared = true;
        const [x, y] = pos(p);
        fx.flash({ x, y, r: 55, life: 1.1, color: '#fff1c9', rays: 140, angle: rand(-.3, .3) });
        fx.flash({ x, y, r: 26, life: .5, color: '#ffffff' });
      }
    },
    draw(ctx, p, t) {
      const [x, y] = pos(p);
      // A soft brightening either side of the flare.
      const near = Math.max(0, 1 - Math.abs(p - flareAt) * dur / 1.2);
      if (near > 0) {
        const a = ctx.globalAlpha;
        ctx.globalAlpha = a * near * .8;
        glow(ctx, x, y, 22 * near + 6, '#fff1c9');
        ctx.globalAlpha = a;
      }
      ctx.translate(x, y);
      orient(ctx, path);
      ctx.scale(s, s);
      for (const side of [-1, 1]) {
        const px = side > 0 ? 5 : -14;
        const pg = ctx.createLinearGradient(px, -3, px + 9, 3);
        pg.addColorStop(0, '#2b4c8f');
        pg.addColorStop(.5, near > .3 ? '#d9e6ff' : '#1d3566');
        pg.addColorStop(1, '#16284f');
        ctx.fillStyle = pg;
        ctx.fillRect(px, -3, 9, 6);
        ctx.strokeStyle = 'rgba(140,185,255,.6)';
        ctx.lineWidth = .35;
        ctx.beginPath();
        for (let i = 1; i < 4; i++) {
          ctx.moveTo(px + i * 2.25, -3);
          ctx.lineTo(px + i * 2.25, 3);
        }
        ctx.moveTo(px, 0);
        ctx.lineTo(px + 9, 0);
        ctx.stroke();
        ctx.strokeStyle = '#b8c4d6';
        ctx.lineWidth = .8;
        ctx.beginPath();
        ctx.moveTo(side * 2.5, 0);
        ctx.lineTo(side * 5, 0);
        ctx.stroke();
      }
      ctx.fillStyle = '#d8b86a';
      ctx.fillRect(-2.6, -2.2, 5.2, 4.4);
      ctx.strokeStyle = '#fff3c4';
      ctx.lineWidth = .4;
      ctx.strokeRect(-2.6, -2.2, 5.2, 4.4);
      ctx.strokeStyle = '#c8d0e0';
      ctx.lineWidth = .5;
      ctx.beginPath();
      ctx.moveTo(0, -2.2);
      ctx.lineTo(0, -6.5);
      ctx.stroke();
      const blink = ((t + ph) % 1.6) < .12;
      glow(ctx, 0, -6.5, blink ? 4 : 1.2, blink ? '#ff4d6d' : '#7a2338');
    },
  };
}

// A small fighter: engine exhaust, wing lights, and a few laser shots on the way past.
function fighter(now) {
  const path = crossing(70, rand(-.05, .05));
  const s = rand(1.5, 1.85);
  const ph = Math.random() * tau;
  const { ux, uy } = path;
  const pos = (p, t) => [lerp(path.x0, path.x1, p), lerp(path.y0, path.y1, p) + Math.sin(t * 2.4 + ph) * 2.5];
  const dur = rand(3.5, 5.5);
  const speed = Math.hypot(path.x1 - path.x0, path.y1 - path.y0) / dur;
  // Two or three shots in a quick volley somewhere in the middle of the pass.
  const volley = rand(.25, .6);
  const shots = Array.from({ length: Math.random() < .5 ? 2 : 3 }, (_, i) => volley + i * (.13 / dur));
  const exhaust = every(.018);
  const laser = pick(['#ff3b5c', '#4dffb8']);
  return {
    start: now,
    dur,
    fadeIn: .06,
    fadeOut: .08,
    tick(p, t, dt) {
      const [x, y] = pos(p, t);
      exhaust(dt, () => fx.add({
        kind: 'spark', x: x - ux * 9 * s, y: y - uy * 9 * s,
        vx: ux * speed * .55 + rand(-25, 25), vy: uy * speed * .55 + rand(-25, 25),
        drag: 6, life: rand(.18, .35), size: rand(.8, 1.6), color: pick(['#70eaff', '#d8fbff', '#3fa9ff']),
      }));
      while (shots.length && p >= shots[0]) {
        shots.shift();
        const nx = x + ux * 13 * s, ny = y + uy * 13 * s;
        fx.add({ kind: 'bolt', x: nx, y: ny, vx: ux * (speed + 1300), vy: uy * (speed + 1300), life: 1.3, size: 2.2, color: laser });
        fx.flash({ x: nx, y: ny, r: 16, life: .14, color: laser });
      }
    },
    draw(ctx, p, t) {
      const [x, y] = pos(p, t);
      ctx.translate(x, y);
      orient(ctx, path);
      ctx.scale(s, s);
      const flame = 10 + 3 * Math.sin(t * 40 + ph);
      const fg = ctx.createLinearGradient(-8, 0, -8 - flame, 0);
      fg.addColorStop(0, '#d8fbff');
      fg.addColorStop(.3, '#70eaff');
      fg.addColorStop(1, '#70eaff00');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-7, -1.7);
      ctx.lineTo(-8 - flame, 0);
      ctx.lineTo(-7, 1.7);
      ctx.closePath();
      ctx.fill();
      glow(ctx, -8, 0, 6, '#70eaff');
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(3, -2.6);
      ctx.lineTo(-4, -3);
      ctx.lineTo(-7, -8.5);
      ctx.lineTo(-9.5, -8.5);
      ctx.lineTo(-6.5, -1.6);
      ctx.lineTo(-8, 0);
      ctx.lineTo(-6.5, 1.6);
      ctx.lineTo(-9.5, 8.5);
      ctx.lineTo(-7, 8.5);
      ctx.lineTo(-4, 3);
      ctx.lineTo(3, 2.6);
      ctx.closePath();
      const hull = ctx.createLinearGradient(0, -8, 0, 8);
      hull.addColorStop(0, '#3a4766');
      hull.addColorStop(.5, '#222a40');
      hull.addColorStop(1, '#161b2b');
      ctx.fillStyle = hull;
      ctx.fill();
      ctx.strokeStyle = '#7d8bbd';
      ctx.lineWidth = .6;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-6, 0);
      ctx.strokeStyle = '#3e4a6e';
      ctx.lineWidth = .5;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(3.5, 0, 3, 1.5, 0, 0, tau);
      ctx.fillStyle = '#9ff4ff';
      ctx.fill();
      glow(ctx, -9.5, -8.5, 3.5, '#ff4d6d');
      glow(ctx, -9.5, 8.5, 3.5, '#5dff9a');
      if (((t + ph) % 1.3) < .12) glow(ctx, -9, 0, 6, '#ffffff');
    },
  };
}

// A flying saucer: glides in, stops to beam something up, then zips away.
function saucer(now) {
  const path = crossing(70, rand(-.04, .04));
  const s = rand(1.05, 1.35);
  const ph = Math.random() * tau;
  const rim = ['#ffe56a', '#70eaff', '#ff73c8'];
  const hover = rand(.35, .62);
  const ARRIVE = .3, LEAVE = .72;
  const along = p => p < ARRIVE ? hover * easeOut(p / ARRIVE)
    : p < LEAVE ? hover
      : hover + (1 - hover) * ((p - LEAVE) / (1 - LEAVE)) ** 2.4;
  const pos = (p, t) => {
    const u = along(p);
    return [lerp(path.x0, path.x1, u), lerp(path.y0, path.y1, u) + Math.sin(t * 1.3 + ph) * 4];
  };
  // How strongly the beam is on: it fades up after arriving and cuts before leaving.
  const beamOn = p => Math.max(0, Math.min(1, (p - ARRIVE - .03) / .06, (LEAVE - .02 - p) / .03));
  const lift = every(.11);
  let warped = false;
  return {
    start: now,
    dur: rand(12, 15),
    fadeIn: .06,
    fadeOut: .05,
    tick(p, t, dt) {
      const [x, y] = pos(p, t);
      if (beamOn(p) > .5) {
        // Little lights drift up the beam into the saucer.
        lift(dt, () => {
          const bx = x + rand(-15, 15) * s;
          fx.add({ kind: 'dot', x: bx, y: y + 40 * s, vx: (x - bx) * .6, vy: -rand(28, 40) * s, life: 1.1, size: rand(4, 7), color: pick(['#8cffc8', '#ffffff', '#ffe56a']), alpha: .9 });
        });
      }
      if (!warped && p >= LEAVE) {
        warped = true;
        fx.flash({ x, y, r: 40, life: .4, color: '#8cffc8', rays: 70 });
        fx.ring({ x, y, r0: 6, r1: 60, life: .5, width: 1.6, color: '#8cffc8', fill: .06 });
      }
    },
    draw(ctx, p, t) {
      const [x, y] = pos(p, t);
      const a = ctx.globalAlpha;
      // When it zips off, leave a short motion streak behind it.
      if (p > LEAVE) {
        const k = (p - LEAVE) / (1 - LEAVE);
        const [bx, by] = pos(Math.max(LEAVE, p - .035), t);
        const g = ctx.createLinearGradient(bx, by, x, y);
        g.addColorStop(0, 'rgba(140,255,200,0)');
        g.addColorStop(1, `rgba(140,255,200,${.5 * Math.min(1, k * 4)})`);
        ctx.strokeStyle = g;
        ctx.lineWidth = 6 * s;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(x, y); ctx.stroke();
      }
      const bob = Math.sin(t * 1.3 + ph);
      ctx.translate(x, y);
      ctx.rotate(bob * .05 + (p < ARRIVE ? (1 - p / ARRIVE) * .12 * Math.sign(path.ux) : 0));
      ctx.scale(s, s);
      const on = beamOn(p);
      const beamA = .07 + .05 * Math.sin(t * 2.2 + ph) + .22 * on;
      const bg = ctx.createLinearGradient(0, 4, 0, 42);
      bg.addColorStop(0, `rgba(140,255,200,${beamA})`);
      bg.addColorStop(1, 'rgba(140,255,200,0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(-5, 3);
      ctx.lineTo(5, 3);
      ctx.lineTo(16 + 4 * on, 42);
      ctx.lineTo(-16 - 4 * on, 42);
      ctx.closePath();
      ctx.fill();
      if (on > 0) {
        ctx.globalAlpha = a * on * .5;
        ctx.drawImage(sprite('#8cffc8', false), -22, 30, 44, 18);
        ctx.globalAlpha = a;
      }
      const disc = ctx.createLinearGradient(0, -3, 0, 5);
      disc.addColorStop(0, '#dfe8f7');
      disc.addColorStop(.5, '#6f7896');
      disc.addColorStop(1, '#2a3045');
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.ellipse(0, 0, 14, 4.2, 0, 0, tau);
      ctx.fill();
      const dome = ctx.createRadialGradient(-2, -3, .5, 0, -1, 7);
      dome.addColorStop(0, '#f2fdff');
      dome.addColorStop(.6, '#7fdcf2');
      dome.addColorStop(1, '#1e4f6e');
      ctx.fillStyle = dome;
      ctx.beginPath();
      ctx.ellipse(0, -1, 6.5, 5, 0, Math.PI, tau);
      ctx.fill();
      // Rim lights chase round, faster while it's leaving.
      const step = Math.floor(t * (p > LEAVE ? 18 : 6));
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * tau;
        const lx = Math.cos(ang) * 11.5, ly = Math.sin(ang) * 3.3 + .6;
        if ((i + step) % 4 === 0) glow(ctx, lx, ly, 3.2, rim[i % 3]);
        else glow(ctx, lx, ly, .9, '#3a4260');
      }
    },
  };
}

// The true ones only show against a dark sky; the rest turn up by day too.
const nightOnly = new Set([shootingStar, satellite, comet, shower]);
const kinds = [
  [shootingStar, 46],
  [fighter, 12],
  [saucer, 7],
  [asteroid, 12],
  [satellite, 10],
  [comet, 7],
  [shower, 3],
];

function chooseKind(dark) {
  const list = dark ? kinds : kinds.filter(([make]) => !nightOnly.has(make));
  let n = Math.random() * list.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [make, weight] of list) {
    n -= weight;
    if (n < 0) return make;
  }
  return list[0][0];
}

// The sky clock `now` is the stars' own clock, so events pause with the tab and during the eclipse.
export function createSkyEvents(effects) {
  fx = effects;
  let active = [];
  let nextAt = null;
  let spawned = 0;
  return {
    update(now, blocked, dt = 0, dark = true) {
      if (nextAt === null) nextAt = now + rand(6, 14);
      if (now >= nextAt) {
        if (blocked || active.length >= 3) {
          nextAt = now + 3;
        } else {
          const made = chooseKind(dark)(now);
          active.push(...(Array.isArray(made) ? made : [made]));
          spawned++;
          nextAt = now + rand(25, 60);
        }
      }
      for (const e of active) {
        if (e.tick && now >= e.start && dt > 0) e.tick((now - e.start) / e.dur, now, dt);
      }
      active = active.filter(e => now < e.start + e.dur);
    },
    draw(ctx, now) {
      for (const e of active) {
        if (now < e.start) continue;
        const p = (now - e.start) / e.dur;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, p / e.fadeIn, (1 - p) / e.fadeOut));
        e.draw(ctx, p, now);
        ctx.restore();
      }
    },
    // For testing: start a specific event now.
    force(name, now) {
      const make = { shootingStar, fighter, saucer, asteroid, satellite, comet, shower }[name];
      const made = make(now);
      active.push(...(Array.isArray(made) ? made : [made]));
    },
    get spawned() {
      return spawned;
    },
  };
}
