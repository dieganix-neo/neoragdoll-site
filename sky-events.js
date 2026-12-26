// Occasional things in the night sky: shooting stars, now and then a meteor shower
// ending in a fireball, and satellites passing over. They're rare, one every 40 seconds
// or so, and only come out when the sky is dark and clear.

import { sprite } from '/fx.js?v=20261226032141';

const tau = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
let fx = null;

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

// A satellite as it really looks: a steady point of light gliding over, which can
// catch the sun and brighten for a moment.
function satellite(now) {
  const w = innerWidth, h = innerHeight, side = Math.random() < .5 ? 1 : -1;
  const y0 = rand(h * .05, h * .4), y1 = y0 + rand(-.15, .2) * h;
  const dur = rand(18, 28), flareAt = Math.random() < .5 ? rand(.3, .7) : 9;
  return {
    start: now,
    dur,
    fadeIn: .1,
    fadeOut: .2,
    draw(ctx, p) {
      const x = side > 0 ? -10 + (w + 20) * p : w + 10 - (w + 20) * p, y = y0 + (y1 - y0) * p;
      glow(ctx, x, y, 3.2 + 9 * Math.exp(-(((p - flareAt) * dur / 1.1) ** 2)), '#fff4dc');
    },
  };
}

const kinds = [
  [shootingStar, 46],
  [satellite, 12],
  [shower, 3],
];
function chooseKind() {
  let n = Math.random() * kinds.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [make, weight] of kinds) {
    n -= weight;
    if (n < 0) return make;
  }
  return shootingStar;
}

export function createSkyEvents(effects) {
  fx = effects;
  let active = [];
  let nextAt = null;
  let spawned = 0;
  return {
    update(now, blocked, dt = 0) {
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
      const make = { shootingStar, satellite, shower }[name];
      const made = make(now);
      active.push(...(Array.isArray(made) ? made : [made]));
    },
    get spawned() {
      return spawned;
    },
  };
}
