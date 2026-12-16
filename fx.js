// A small effects engine for the homepage sky: sparks, embers, glowing dots,
// nebula smoke, tumbling debris, laser bolts, shockwave rings, flashes, a
// screen tint and camera shake. Glows are pre-rendered sprites, so even a big
// explosion of a few hundred particles stays cheap to draw.

const tau = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
const easeOut = p => 1 - (1 - p) ** 3;
const MAX_PARTS = 1600;

const cache = new Map();
function rgb(hex) {
  const n = parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// A 64px round glow in `color`. With `core` it has a white-hot centre.
export function sprite(color, core = true) {
  const key = color + core;
  let c = cache.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  const [r, gg, b] = rgb(color);
  const col = a => `rgba(${r},${gg},${b},${a})`;
  if (core) {
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(.16, col(.95));
    gr.addColorStop(.42, col(.32));
    gr.addColorStop(1, col(0));
  } else {
    gr.addColorStop(0, col(.85));
    gr.addColorStop(.3, col(.45));
    gr.addColorStop(.65, col(.12));
    gr.addColorStop(1, col(0));
  }
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  cache.set(key, c);
  return c;
}

function blit(ctx, img, x, y, size) {
  ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
}

export function createFx() {
  let parts = [];
  let rings = [];
  let flashes = [];
  let amp = 0;
  let tint = null;

  const fx = {
    reduced: false,

    add(p) {
      if (parts.length >= MAX_PARTS) parts.shift();
      parts.push({
        x: 0, y: 0, vx: 0, vy: 0, drag: 0, age: 0, life: 1, size: 2,
        color: '#ffffff', kind: 'dot', spin: 0, rot: 0, grow: 0, alpha: 1,
        seed: Math.random() * 100, ...p,
      });
    },
    ring(o) {
      rings.push({ age: 0, delay: 0, life: .8, r0: 4, r1: 150, width: 3, color: '#ffffff', fill: .12, ...o });
    },
    flash(o) {
      flashes.push({ age: 0, delay: 0, life: .4, r: 80, color: '#ffffff', rays: 0, angle: 0, ...o });
    },
    shake(a) {
      if (!fx.reduced) amp = Math.max(amp, a);
    },
    tint(color, a) {
      tint = { color, a, age: 0, life: .4 };
    },

    // A small burst of sparks, for bumps, laser hits and meteor ends.
    burst(x, y, color, n = 12, speed = 260, o = {}) {
      for (let i = 0; i < n; i++) {
        const a = rand(0, tau), sp = speed * rand(.3, 1);
        fx.add({
          kind: 'spark', x, y, vx: Math.cos(a) * sp + (o.vx || 0), vy: Math.sin(a) * sp + (o.vy || 0),
          drag: 3, life: rand(.25, .6), size: rand(.8, 1.7), color: Math.random() < .4 ? '#fff6e0' : color,
        });
      }
      fx.flash({ x, y, r: o.flash ?? 26, life: .25, color });
    },

    // The big one: a star blown apart.
    explode(x, y, o) {
      const power = Math.min(2, o.power ?? 1);
      const S = Math.min(2.3, (.75 + o.r / 5) * (.8 + .35 * power));
      const c = o.color;
      const accent = o.accent || c;
      const hot = '#fff4d6';
      const bx = (o.vx || 0) * .22, by = (o.vy || 0) * .22;

      // Flash: a white-hot pop with a lens-flare cross, then a coloured bloom.
      fx.flash({ x, y, r: 70 * S, life: .3, color: '#ffffff', rays: 300 * S, angle: rand(0, tau) });
      fx.flash({ x, y, r: 160 * S, life: 1, color: c });
      fx.flash({ x, y, r: 90 * S, life: .6, color: accent, delay: .05 });

      // Shockwaves: a bright fast front, a coloured bubble and a faint far ripple.
      fx.ring({ x, y, r0: o.r, r1: 140 * S, life: .45, width: 2.4, color: '#ffffff', fill: 0 });
      fx.ring({ x, y, r0: o.r * 2, r1: 220 * S, life: .8, width: 6 * S, color: c, delay: .03 });
      fx.ring({ x, y, r0: 20, r1: 340 * S, life: 1.5, width: 1.3, color: accent, delay: .12, fill: .05 });

      // Sparks: fast streaks that cool from white to the star's colour to orange.
      const sparks = Math.round(55 * S + 25);
      for (let i = 0; i < sparks; i++) {
        const a = rand(0, tau), sp = rand(.2, 1) ** .55 * 950 * S;
        fx.add({
          kind: 'spark', x, y, vx: Math.cos(a) * sp + bx, vy: Math.sin(a) * sp + by,
          drag: rand(1.8, 3.2), life: rand(.45, 1.15), size: rand(1, 2.5), color: pick([c, c, accent, hot, '#ffb36b']),
        });
      }
      // Embers: slower glowing blobs that flicker and linger.
      const embers = Math.round(18 * S + 6);
      for (let i = 0; i < embers; i++) {
        const a = rand(0, tau), sp = rand(30, 280) * S;
        fx.add({
          kind: 'ember', x, y, vx: Math.cos(a) * sp + bx, vy: Math.sin(a) * sp + by,
          drag: 1.3, life: rand(1.2, 2.8), size: rand(5, 12), color: pick([c, accent, '#ffcf8a']),
        });
      }
      // Smoke: soft puffs that spread into a little nebula and fade out.
      for (let i = 0; i < 14; i++) {
        const a = rand(0, tau), sp = rand(8, 75) * S;
        fx.add({
          kind: 'smoke', x: x + rand(-6, 6), y: y + rand(-6, 6), vx: Math.cos(a) * sp + bx * .3, vy: Math.sin(a) * sp + by * .3,
          drag: .7, life: rand(2.4, 4.6), size: rand(28, 60) * S, grow: rand(1.2, 2.2), alpha: .17,
          color: pick([c, accent, '#ff7a4d', '#7b5cff']),
        });
      }
      // Crackles: hidden charges that pop into tiny bursts a moment later.
      for (let i = 0; i < Math.round(3 + 3 * S); i++) {
        const a = rand(0, tau), sp = rand(120, 380) * S;
        fx.add({
          kind: 'crackle', x, y, vx: Math.cos(a) * sp + bx, vy: Math.sin(a) * sp + by,
          drag: 2.4, life: rand(.35, .9), color: pick([c, hot, accent]),
        });
      }
      // Debris: the star's own planets, flung out still glowing hot.
      for (const color of o.planets || []) {
        const a = rand(0, tau), sp = rand(160, 430) * S;
        fx.add({
          kind: 'chunk', x, y, vx: Math.cos(a) * sp + bx, vy: Math.sin(a) * sp + by,
          drag: .9, life: rand(2, 3.2), size: rand(2.8, 4.6), color, spin: rand(-9, 9), emit: 0,
        });
      }
      for (let i = 0; i < 4; i++) {
        const a = rand(0, tau), sp = rand(120, 360) * S;
        fx.add({
          kind: 'chunk', x, y, vx: Math.cos(a) * sp + bx, vy: Math.sin(a) * sp + by,
          drag: 1.1, life: rand(1.2, 2.2), size: rand(1.4, 2.4), color: '#8f8a9a', spin: rand(-12, 12), emit: 0,
        });
      }

      fx.shake(Math.min(18, (5 + 6 * S) * (.6 + .4 * power)));
      fx.tint(c, Math.min(.08, .03 + .025 * S * power));
    },

    update(dt) {
      if (!dt) return;
      amp *= Math.exp(-8 * dt);
      if (amp < .05) amp = 0;
      if (tint && (tint.age += dt) >= tint.life) tint = null;
      const born = [];
      for (const p of parts) {
        p.age += dt;
        const f = Math.exp(-p.drag * dt);
        p.vx *= f;
        p.vy *= f;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.spin * dt;
        if (p.kind === 'chunk' && (p.emit -= dt) <= 0 && p.age < p.life * .7) {
          p.emit = .028;
          born.push({
            kind: 'spark', x: p.x, y: p.y, vx: p.vx * .1 + rand(-20, 20), vy: p.vy * .1 + rand(-20, 20),
            drag: 2, life: rand(.25, .5), size: rand(.7, 1.3), color: pick(['#ffb36b', '#ffd9a0', '#ff7a4d']),
          });
        }
        if (p.kind === 'crackle' && p.age >= p.life) {
          for (let i = 0; i < 9; i++) {
            const a = rand(0, tau), sp = rand(60, 220);
            born.push({
              kind: 'spark', x: p.x, y: p.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
              drag: 3.5, life: rand(.2, .45), size: rand(.7, 1.4), color: Math.random() < .5 ? '#ffffff' : p.color,
            });
          }
          flashes.push({ x: p.x, y: p.y, r: 22, life: .22, color: p.color, rays: 34, angle: rand(0, tau), age: 0, delay: 0 });
        }
      }
      parts = parts.filter(p => p.age < p.life);
      for (const p of born) fx.add(p);
      for (const r of rings) r.age += dt;
      rings = rings.filter(r => r.age < r.delay + r.life);
      for (const f of flashes) f.age += dt;
      flashes = flashes.filter(f => f.age < f.delay + f.life);
    },

    draw(ctx) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';

      for (const p of parts) {
        if (p.kind !== 'smoke') continue;
        const k = p.age / p.life;
        ctx.globalAlpha = p.alpha * (k < .12 ? k / .12 : (1 - k) / .88);
        blit(ctx, sprite(p.color, false), p.x, p.y, p.size * (1 + p.grow * easeOut(k)));
      }

      for (const r of rings) {
        const t = r.age - r.delay;
        if (t < 0) continue;
        const k = t / r.life, rad = r.r0 + (r.r1 - r.r0) * easeOut(k), a = (1 - k) ** 1.6;
        if (r.fill) {
          const g = ctx.createRadialGradient(r.x, r.y, rad * .55, r.x, r.y, rad);
          const [cr, cg, cb] = rgb(r.color);
          g.addColorStop(0, `rgba(${cr},${cg},${cb},0)`);
          g.addColorStop(1, `rgba(${cr},${cg},${cb},${r.fill * a})`);
          ctx.globalAlpha = 1;
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(r.x, r.y, rad, 0, tau);
          ctx.fill();
        }
        ctx.globalAlpha = a;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = r.width * (1 - k * .8) + .4;
        ctx.beginPath();
        ctx.arc(r.x, r.y, rad, 0, tau);
        ctx.stroke();
      }

      for (const p of parts) {
        const k = p.age / p.life;
        if (p.kind === 'spark' || p.kind === 'bolt') {
          const tail = p.kind === 'bolt' ? .03 : .035;
          ctx.globalAlpha = p.alpha * (p.kind === 'bolt' ? Math.min(1, (1 - k) * 3) : (1 - k) ** 1.3);
          ctx.strokeStyle = k < .18 && p.kind === 'spark' ? '#fff6e0' : p.color;
          ctx.lineWidth = p.size * (1 - k * .55);
          ctx.beginPath();
          ctx.moveTo(p.x - p.vx * tail, p.y - p.vy * tail);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          if (p.kind === 'bolt') {
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = p.size * .45;
            ctx.stroke();
            blit(ctx, sprite(p.color), p.x, p.y, p.size * 7);
          }
        } else if (p.kind === 'ember') {
          ctx.globalAlpha = p.alpha * (1 - k) * (.6 + .4 * Math.sin(p.age * 28 + p.seed));
          blit(ctx, sprite(p.color), p.x, p.y, p.size * (1 - k * .5));
        } else if (p.kind === 'dot') {
          ctx.globalAlpha = p.alpha * (k < .1 ? k / .1 : (1 - k) / .9);
          blit(ctx, sprite(p.color), p.x, p.y, p.size);
        } else if (p.kind === 'chunk') {
          ctx.globalAlpha = (1 - k) * .9;
          blit(ctx, sprite('#ff8a4d'), p.x, p.y, p.size * 6 * (1 - k * .7));
        }
      }

      for (const f of flashes) {
        const t = f.age - f.delay;
        if (t < 0) continue;
        const k = t / f.life, a = (1 - k) ** 2;
        ctx.globalAlpha = a;
        blit(ctx, sprite(f.color), f.x, f.y, f.r * 2 * (.55 + .6 * easeOut(k)));
        if (f.rays) {
          ctx.save();
          ctx.translate(f.x, f.y);
          ctx.rotate(f.angle);
          for (let i = 0; i < 2; i++) {
            const len = f.rays * (i ? .6 : 1) * (1 - k * .4);
            const g = ctx.createLinearGradient(-len, 0, len, 0);
            g.addColorStop(0, 'rgba(255,255,255,0)');
            g.addColorStop(.5, 'rgba(255,255,255,.9)');
            g.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = g;
            ctx.fillRect(-len, -1, len * 2, 2);
            ctx.rotate(Math.PI / 2);
          }
          ctx.restore();
        }
      }

      // Debris is solid rock, so it is drawn normally on top of the glow.
      ctx.globalCompositeOperation = 'source-over';
      for (const p of parts) {
        if (p.kind !== 'chunk') continue;
        const k = p.age / p.life;
        ctx.globalAlpha = Math.min(1, (1 - k) * 2.5);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        const g = ctx.createRadialGradient(-p.size * .4, -p.size * .4, 0, 0, 0, p.size);
        g.addColorStop(0, '#fff');
        g.addColorStop(.35, p.color);
        g.addColorStop(1, '#14141c');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(p.size, 0);
        ctx.lineTo(p.size * .3, p.size * .9);
        ctx.lineTo(-p.size * .8, p.size * .5);
        ctx.lineTo(-p.size * .7, -p.size * .6);
        ctx.lineTo(p.size * .2, -p.size);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    },

    // A full-screen coloured wash right after a big hit.
    drawTint(ctx, w, h) {
      if (!tint) return;
      const k = tint.age / tint.life;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = tint.a * (1 - k) ** 2;
      ctx.fillStyle = tint.color;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    },

    offset() {
      if (!amp) return [0, 0];
      return [(Math.random() * 2 - 1) * amp, (Math.random() * 2 - 1) * amp];
    },

    get count() {
      return parts.length + rings.length + flashes.length;
    },
  };
  return fx;
}
