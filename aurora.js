// Northern lights for the homepage sky. Every so often an aurora slowly fades
// in, ripples, folds and drifts for a minute or two, then fades away. Each one
// is generated from scratch: its palette, number of curtains, height, folds,
// ray texture and how fast it shifts are all random, so no two look the same.
// They're drawn at quarter resolution and scaled up, which keeps them soft
// and cheap.

const tau = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
const smooth = p => p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p);
const SCALE = 4;

// Colour families as hue ranges: [lower edge, middle, top]. Classic green
// aurora is the most common; rarer ones are red, violet and gold.
const families = [
  [[118, 140], [150, 170], [285, 320], 5],   // green into magenta
  [[150, 175], [180, 200], [255, 285], 3],   // teal into violet
  [[110, 130], [125, 145], [350, 370], 2],   // green into deep red
  [[195, 215], [225, 245], [300, 330], 2],   // blue into pink
  [[340, 360], [345, 365], [320, 340], 1],   // all-red storm aurora
  [[48, 62], [95, 120], [160, 185], 1],      // gold into green
];

function choosePalette() {
  const total = families.reduce((sum, f) => sum + f[3], 0);
  let n = Math.random() * total, fam = families[0];
  for (const f of families) {
    n -= f[3];
    if (n < 0) { fam = f; break; }
  }
  return fam.slice(0, 3).map(([a, b], i) => {
    const h = rand(a, b) % 360;
    const sat = rand(75, 100);
    const light = [rand(58, 72), rand(48, 62), rand(45, 60)][i];
    return [h, sat, light];
  });
}

// One vertical strip of curtain: a sharp bright lower edge fading up into the top colour.
function curtainSprite([low, mid, top], alphaTop) {
  const c = document.createElement('canvas');
  c.width = 1;
  c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256);
  const hsl = ([h, s, l], a) => `hsla(${h},${s}%,${l}%,${a})`;
  gr.addColorStop(0, hsl(top, 0));
  gr.addColorStop(.3, hsl(top, alphaTop * .55));
  gr.addColorStop(.62, hsl(mid, .55));
  gr.addColorStop(.88, hsl(low, .95));
  gr.addColorStop(.95, `hsla(${low[0]},${low[1]}%,88%,1)`);
  gr.addColorStop(1, hsl(low, 0));
  g.fillStyle = gr;
  g.fillRect(0, 0, 1, 256);
  return c;
}

// A sum of a few drifting sine waves: smooth random motion that never repeats exactly.
function waves(n, ampRange, freqRange, speedRange) {
  return Array.from({ length: n }, () => ({
    a: rand(...ampRange), f: rand(...freqRange) * tau, s: rand(...speedRange) * (Math.random() < .5 ? -1 : 1), p: rand(0, tau),
  }));
}
const sumWaves = (ws, x, t) => ws.reduce((v, w) => v + w.a * Math.sin(w.f * x + w.s * t + w.p), 0);

function makeAurora(now) {
  const palette = choosePalette();
  const bands = Array.from({ length: pick([1, 1, 2, 2, 3]) }, (_, i) => {
    // Neighbouring curtains shift hue slightly so layered bands don't look copied.
    const shift = i * rand(-14, 14);
    const pal = palette.map(([h, s, l]) => [(h + shift + 360) % 360, s, l]);
    return {
      sprite: curtainSprite(pal, rand(.35, .9)),
      base: rand(.16, .4) + i * rand(.04, .09),    // lower edge, as a fraction of screen height
      tilt: rand(-.18, .18),
      height: rand(.14, .3),
      x0: rand(-.2, .15), x1: rand(.85, 1.2),
      shape: waves(4, [.01, .06], [.4, 3], [.02, .12]),      // the big folds of the lower edge
      fold: waves(2, [.005, .022], [.8, 2.5], [.03, .15]),        // sideways folding, makes curtains overlap
      tall: waves(3, [.08, .3], [.6, 4], [.04, .2]),         // height rising and falling along it
      glow: waves(3, [.25, .5], [.5, 2.5], [.05, .25]),      // bright patches that form and fade
      rays: waves(3, [.15, .4], [18, 70], [.2, 1.4]),        // fine vertical ray texture
      flicker: rand(.6, 2.4),
      strength: rand(.55, 1) * (i ? rand(.5, .85) : 1),
    };
  });
  const fadeIn = rand(14, 26), hold = rand(35, 90), fadeOut = rand(14, 24);
  return { start: now, fadeIn, hold, fadeOut, end: now + fadeIn + hold + fadeOut, bands, brightness: rand(.32, .55) };
}

export function createAuroras() {
  const buffer = document.createElement('canvas');
  const b = buffer.getContext('2d');
  let list = [];
  let nextAt = null;
  return {
    update(now, blocked) {
      if (nextAt === null) nextAt = now + rand(20, 60);
      if (now >= nextAt && !blocked && list.length < 2) {
        list.push(makeAurora(now));
        // Mostly one at a time; now and then a second joins before the first has gone.
        nextAt = now + (Math.random() < .2 ? rand(40, 80) : rand(110, 240));
      }
      list = list.filter(a => now < a.end);
    },
    draw(ctx, now, w, h) {
      if (!list.length) return;
      const bw = Math.ceil(w / SCALE), bh = Math.ceil(h / SCALE);
      if (buffer.width !== bw || buffer.height !== bh) {
        buffer.width = bw;
        buffer.height = bh;
      } else {
        b.clearRect(0, 0, bw, bh);
      }
      b.globalCompositeOperation = 'lighter';
      for (const a of list) {
        const age = now - a.start;
        const life = Math.min(smooth(age / a.fadeIn), smooth((a.end - now) / a.fadeOut));
        if (life <= 0) continue;
        const t = age;
        for (const band of a.bands) {
          const cols = Math.ceil(bw * (band.x1 - band.x0));
          for (let i = 0; i < cols; i++) {
            const u = i / cols;                       // 0..1 along the curtain
            const x = (band.x0 + (band.x1 - band.x0) * u) * bw + sumWaves(band.fold, u, t) * bw;
            const base = (band.base + band.tilt * (u - .5) + sumWaves(band.shape, u, t)) * bh;
            // Fade and taper the curtain's ends, add drifting bright patches and fine flickering rays.
            const ends = smooth(u / .25) * smooth((1 - u) / .25);
            const height = band.height * bh * Math.max(.25, 1 + sumWaves(band.tall, u, t)) * (.35 + .65 * ends);
            const patches = Math.max(0, .55 + sumWaves(band.glow, u, t));
            const rays = Math.max(.25, 1 + sumWaves(band.rays, u, t * band.flicker));
            const alpha = Math.min(1, life * a.brightness * band.strength * ends * patches * rays);
            if (alpha < .01) continue;
            b.globalAlpha = alpha;
            b.drawImage(band.sprite, x, base - height, 2.2, height * 1.08);
          }
        }
      }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(buffer, 0, 0, bw * SCALE, bh * SCALE);
      ctx.restore();
    },
    force(now, quick = false) {
      const a = makeAurora(now);
      if (quick) {
        a.fadeIn = 2;
        a.end = now + a.fadeIn + a.hold + a.fadeOut;
      }
      list.push(a);
    },
    get active() {
      return list.length;
    },
  };
}
