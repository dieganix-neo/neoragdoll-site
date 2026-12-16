// Occasional sky events drawn over the starfield: shooting stars, meteor showers,
// comets, asteroids, satellites, fighter ships and flying saucers.
// Events are deliberately rare: on average one every 40 seconds or so, never two
// dozen at once, and nothing during the eclipse event in stars.js.

const tau = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
const lerp = (a, b, t) => a + (b - a) * t;

// A straight path that starts just off one edge of the screen and ends just off the other.
function crossing(margin, slope) {
  const w = innerWidth, h = innerHeight;
  const fromLeft = Math.random() < .5;
  const x0 = fromLeft ? -margin : w + margin;
  const x1 = fromLeft ? w + margin : -margin;
  const y0 = rand(h * .05, h * .7);
  const y1 = y0 + (x1 - x0) * slope;
  return { x0, y0, x1, y1, angle: Math.atan2(y1 - y0, x1 - x0) };
}

// Turns the canvas so that a shape drawn nose-first (pointing along +x) flies along the path.
function orient(ctx, path) {
  const dx = path.x1 - path.x0;
  ctx.rotate(dx < 0 ? path.angle - Math.PI : path.angle);
  if (dx < 0) ctx.scale(-1, 1);
}

// A soft round light. `color` is a six-digit hex colour.
function glow(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + '00');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, tau);
  ctx.fill();
}

// Every maker returns { start, dur, fadeIn, fadeOut, draw(ctx, p, t) }.
// p runs 0 to 1 over the event's life, t is the sky clock in seconds.

function shootingStar(now, at = {}) {
  const w = innerWidth, h = innerHeight;
  const dir = at.dir ?? (Math.random() < .5 ? 1 : -1);
  const angle = at.angle ?? rand(.3, .75);
  const len = rand(230, 360);
  const x0 = at.x ?? (dir > 0 ? rand(0, w * .7) : rand(w * .3, w));
  const y0 = at.y ?? rand(0, h * .4);
  const ux = Math.cos(angle) * dir, uy = Math.sin(angle);
  const color = pick(['#ffffff', '#cfe6ff', '#ffe9c2', '#c9fff4']);
  const tailMax = rand(120, 170);
  return {
    start: now + (at.delay ?? 0),
    dur: rand(.7, 1.05),
    fadeIn: .12,
    fadeOut: .5,
    draw(ctx, p) {
      const hx = x0 + ux * len * p, hy = y0 + uy * len * p;
      const tail = Math.min(tailMax, len * p * 1.5);
      const tx = hx - ux * tail, ty = hy - uy * tail;
      const g = ctx.createLinearGradient(tx, ty, hx, hy);
      g.addColorStop(0, color + '00');
      g.addColorStop(1, color + 'ff');
      const a = ctx.globalAlpha;
      ctx.lineCap = 'round';
      ctx.strokeStyle = g;
      ctx.globalAlpha = a * .25;
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.globalAlpha = a;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
      glow(ctx, hx, hy, 9, color);
    },
  };
}

// Four shooting stars in a loose line, a fraction of a second apart.
function shower(now) {
  const dir = Math.random() < .5 ? 1 : -1;
  const angle = rand(.35, .6);
  const x = dir > 0 ? rand(0, innerWidth * .4) : rand(innerWidth * .6, innerWidth);
  const y = rand(0, innerHeight * .25);
  return [0, 1, 2, 3].map(i => shootingStar(now, {
    dir,
    angle,
    x: x - i * dir * rand(40, 70),
    y: y - i * rand(18, 26),
    delay: i * rand(.2, .28),
  }));
}

function comet(now) {
  const path = crossing(320, rand(.12, .3));
  const ux = Math.cos(path.angle), uy = Math.sin(path.angle);
  const color = pick(['#bff6ff', '#ffe7b0', '#d8c4ff']);
  const L = 240;
  return {
    start: now,
    dur: rand(10, 14),
    fadeIn: .15,
    fadeOut: .15,
    draw(ctx, p) {
      const hx = lerp(path.x0, path.x1, p), hy = lerp(path.y0, path.y1, p);
      const tx = hx - ux * L, ty = hy - uy * L;
      // The tail bows sideways a little, like dust pushed back by light pressure.
      const cx = hx - ux * L * .5 - uy * 28, cy = hy - uy * L * .5 + ux * 28;
      const g = ctx.createLinearGradient(hx, hy, tx, ty);
      g.addColorStop(0, color + 'd0');
      g.addColorStop(.4, color + '40');
      g.addColorStop(1, color + '00');
      const a = ctx.globalAlpha;
      ctx.strokeStyle = g;
      ctx.lineCap = 'round';
      for (const [width, k] of [[14, .12], [6, .25], [1.6, .9]]) {
        ctx.globalAlpha = a * k;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.quadraticCurveTo(cx, cy, tx, ty);
        ctx.stroke();
      }
      ctx.globalAlpha = a;
      glow(ctx, hx, hy, 15, color);
      glow(ctx, hx, hy, 4, '#ffffff');
    },
  };
}

function asteroid(now) {
  const path = crossing(80, rand(-.12, .12));
  const r = rand(9, 19);
  const spin = rand(.25, .6) * (Math.random() < .5 ? 1 : -1);
  const ph = Math.random() * tau;
  // A lumpy outline: nine points at slightly different distances from the centre.
  const shape = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * tau;
    const k = rand(.8, 1);
    return [Math.cos(a) * r * k, Math.sin(a) * r * k];
  });
  const craters = Array.from({ length: 3 }, () => {
    const a = rand(0, tau), d = rand(0, r * .5);
    return [Math.cos(a) * d, Math.sin(a) * d, rand(r * .1, r * .2)];
  });
  const [lit, mid, dark] = pick([
    ['#c9c4bb', '#7a756d', '#34322f'],
    ['#b4bcd0', '#596073', '#282c3a'],
    ['#d2b093', '#7d6150', '#382a22'],
  ]);
  const ux = Math.cos(path.angle), uy = Math.sin(path.angle);
  return {
    start: now,
    dur: rand(14, 20),
    fadeIn: .08,
    fadeOut: .08,
    draw(ctx, p, t) {
      const x = lerp(path.x0, path.x1, p), y = lerp(path.y0, path.y1, p) + Math.sin(t * .8 + ph) * 1.5;
      const a = ctx.globalAlpha;
      // A few grey specks trailing behind it.
      ctx.fillStyle = mid;
      for (let i = 1; i <= 6; i++) {
        const k = 1 - i / 7;
        ctx.globalAlpha = a * .35 * k;
        ctx.beginPath();
        ctx.arc(x - ux * i * 11 + Math.sin(i * 2.1 + ph) * 2, y - uy * i * 11 + Math.cos(i * 1.7) * 2, r * .14 * k + .4, 0, tau);
        ctx.fill();
      }
      ctx.globalAlpha = a;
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
      ctx.strokeStyle = 'rgba(255,255,255,.22)';
      ctx.lineWidth = .9;
      ctx.stroke();
      ctx.fillStyle = 'rgba(20,18,24,.35)';
      for (const [cx, cy, cr] of craters) {
        ctx.beginPath();
        ctx.arc(cx, cy, cr, 0, tau);
        ctx.fill();
      }
      ctx.restore();
    },
  };
}

function satellite(now) {
  const path = crossing(70, rand(-.08, .08));
  const s = rand(1.35, 1.7);
  const ph = Math.random() * tau;
  return {
    start: now,
    dur: rand(16, 24),
    fadeIn: .1,
    fadeOut: .1,
    draw(ctx, p, t) {
      ctx.translate(lerp(path.x0, path.x1, p), lerp(path.y0, path.y1, p));
      orient(ctx, path);
      ctx.scale(s, s);
      // Solar panels with a faint cell grid, joined to the body by arms.
      for (const side of [-1, 1]) {
        ctx.fillStyle = '#1d3566';
        ctx.fillRect(side > 0 ? 5 : -14, -3, 9, 6);
        ctx.strokeStyle = 'rgba(140,185,255,.6)';
        ctx.lineWidth = .35;
        ctx.beginPath();
        for (let i = 1; i < 4; i++) {
          const gx = side > 0 ? 5 + i * 2.25 : -14 + i * 2.25;
          ctx.moveTo(gx, -3);
          ctx.lineTo(gx, 3);
        }
        ctx.moveTo(side > 0 ? 5 : -14, 0);
        ctx.lineTo(side > 0 ? 14 : -5, 0);
        ctx.stroke();
        ctx.strokeStyle = '#b8c4d6';
        ctx.lineWidth = .8;
        ctx.beginPath();
        ctx.moveTo(side * 2.5, 0);
        ctx.lineTo(side * 5, 0);
        ctx.stroke();
      }
      // Gold foil body, antenna and a red light that blinks now and then.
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

// A small fighter with a flickering engine, red and green wing lights and a white strobe.
function fighter(now) {
  const path = crossing(70, rand(-.05, .05));
  const s = rand(1.5, 1.85);
  const ph = Math.random() * tau;
  return {
    start: now,
    dur: rand(3.5, 5.5),
    fadeIn: .06,
    fadeOut: .08,
    draw(ctx, p, t) {
      ctx.translate(lerp(path.x0, path.x1, p), lerp(path.y0, path.y1, p) + Math.sin(t * 2.4 + ph) * 2.5);
      orient(ctx, path);
      ctx.scale(s, s);
      // Engine flame, flickering.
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
      // Hull.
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
      ctx.fillStyle = '#222a40';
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
      // Cockpit canopy.
      ctx.beginPath();
      ctx.ellipse(3.5, 0, 3, 1.5, 0, 0, tau);
      ctx.fillStyle = '#9ff4ff';
      ctx.fill();
      // Wing lights and the strobe.
      glow(ctx, -9.5, -8.5, 3.5, '#ff4d6d');
      glow(ctx, -9.5, 8.5, 3.5, '#5dff9a');
      if (((t + ph) % 1.3) < .12) glow(ctx, -9, 0, 6, '#ffffff');
    },
  };
}

// A slow flying saucer with a chasing ring of lights and a faint tractor beam.
function saucer(now) {
  const path = crossing(70, rand(-.04, .04));
  const s = rand(1, 1.35);
  const ph = Math.random() * tau;
  const rim = ['#ffe56a', '#70eaff', '#ff73c8'];
  return {
    start: now,
    dur: rand(9, 13),
    fadeIn: .1,
    fadeOut: .1,
    draw(ctx, p, t) {
      const bob = Math.sin(t * 1.3 + ph);
      ctx.translate(lerp(path.x0, path.x1, p), lerp(path.y0, path.y1, p) + bob * 4);
      ctx.rotate(bob * .05);
      ctx.scale(s, s);
      // Tractor beam, pulsing gently.
      const beamA = .09 + .06 * Math.sin(t * 2.2 + ph);
      const bg = ctx.createLinearGradient(0, 4, 0, 40);
      bg.addColorStop(0, `rgba(140,255,200,${beamA})`);
      bg.addColorStop(1, 'rgba(140,255,200,0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(-5, 3);
      ctx.lineTo(5, 3);
      ctx.lineTo(16, 40);
      ctx.lineTo(-16, 40);
      ctx.closePath();
      ctx.fill();
      // Disc.
      const disc = ctx.createLinearGradient(0, -3, 0, 5);
      disc.addColorStop(0, '#dfe8f7');
      disc.addColorStop(.5, '#6f7896');
      disc.addColorStop(1, '#2a3045');
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.ellipse(0, 0, 14, 4.2, 0, 0, tau);
      ctx.fill();
      // Glass dome on top.
      const dome = ctx.createRadialGradient(-2, -3, .5, 0, -1, 7);
      dome.addColorStop(0, '#f2fdff');
      dome.addColorStop(.6, '#7fdcf2');
      dome.addColorStop(1, '#1e4f6e');
      ctx.fillStyle = dome;
      ctx.beginPath();
      ctx.ellipse(0, -1, 6.5, 5, 0, Math.PI, tau);
      ctx.fill();
      // Lights around the rim, chasing round.
      const step = Math.floor(t * 6);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * tau;
        const x = Math.cos(a) * 11.5, y = Math.sin(a) * 3.3 + .6;
        if ((i + step) % 4 === 0) glow(ctx, x, y, 3.2, rim[i % 3]);
        else glow(ctx, x, y, .9, '#3a4260');
      }
    },
  };
}

const kinds = [
  [shootingStar, 46],
  [fighter, 12],
  [saucer, 7],
  [asteroid, 12],
  [satellite, 10],
  [comet, 7],
  [shower, 3],
];
const totalWeight = kinds.reduce((sum, [, weight]) => sum + weight, 0);

function chooseKind() {
  let n = Math.random() * totalWeight;
  for (const [make, weight] of kinds) {
    n -= weight;
    if (n < 0) return make;
  }
  return shootingStar;
}

// The sky clock `now` is the stars' own clock, so events pause with the tab and during the eclipse.
export function createSkyEvents() {
  let active = [];
  let nextAt = null;
  let spawned = 0;
  return {
    update(now, blocked) {
      if (nextAt === null) nextAt = now + rand(6, 14);
      if (now >= nextAt) {
        if (blocked || active.length >= 3) {
          nextAt = now + 3;
        } else {
          const made = chooseKind()(now);
          active.push(...(Array.isArray(made) ? made : [made]));
          spawned++;
          nextAt = now + rand(25, 60);
        }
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
    get spawned() {
      return spawned;
    },
  };
}
