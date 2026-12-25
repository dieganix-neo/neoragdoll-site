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
const SCALE = 1.5;   // buffer pixels are 1.5 CSS pixels: sharp rays, still cheap to draw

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
  gr.addColorStop(.25, hsl(top, alphaTop * .3));
  gr.addColorStop(.55, hsl(mid, .38));
  gr.addColorStop(.82, hsl(low, .75));
  gr.addColorStop(.93, `hsla(${low[0]},${low[1]}%,${low[2] + 12}%,.95)`);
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

// Easter egg: now and then an aurora slowly gathers itself into a close-up of
// Neo's face (just the shape, drawn in the aurora's own colours), holds it for
// a few seconds and dissolves back into curtains.
// Two pictures of Neo: a close-up of his eyes and nose, and his face with
// ears. Each cat aurora picks one at random.
const catMasks = ['/aurora-cat.png', '/aurora-cat-2.png'].map(src => {
  const mask = { ready: false, w: 0, h: 0, data: null };
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    mask.data = g.getImageData(0, 0, c.width, c.height).data;
    mask.w = c.width;
    mask.h = c.height;
    mask.ready = true;
  };
  img.src = src;
  return mask;
});
const anyCatReady = () => catMasks.some(m => m.ready);
const CAT_FORM = 12, CAT_HOLD = 9, CAT_FADE = 9;

// The cat in this aurora's colours at buffer size: lower part in the bottom colour, top in the top colour.
function catSprite(catMask, palette, w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const img = g.createImageData(w, h);
  const hsl = ([hh, ss, ll]) => {
    const s1 = ss / 100, l1 = ll / 100, k = n => (n + hh / 30) % 12, a = s1 * Math.min(l1, 1 - l1);
    const f = n => l1 - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return [f(0) * 255, f(8) * 255, f(4) * 255];
  };
  const [low, mid, top] = palette.map(hsl);
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    const col = v < .5
      ? top.map((t, i) => t + (mid[i] - t) * (v / .5))
      : mid.map((m, i) => m + (low[i] - m) * ((v - .5) / .5));
    for (let x = 0; x < w; x++) {
      const mx = Math.min(catMask.w - 1, Math.floor(x / w * catMask.w));
      const my = Math.min(catMask.h - 1, Math.floor(y / h * catMask.h));
      const a = catMask.data[(my * catMask.w + mx) * 4];
      const i = (y * w + x) * 4;
      img.data[i] = col[0];
      img.data[i + 1] = col[1];
      img.data[i + 2] = col[2];
      // Soft lower edge, like the bottom of a curtain.
      img.data[i + 3] = a * Math.min(1, (1 - v) / .14);
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

function makeAurora(now, withCat = false) {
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
      kinks: waves(3, [.002, .008], [7, 16], [.08, .4]),     // small ragged kinks along it
      fold: waves(2, [.005, .022], [.8, 2.5], [.03, .15]),        // sideways folding, makes curtains overlap
      tall: waves(3, [.08, .3], [.6, 4], [.04, .2]),         // height rising and falling along it
      glow: waves(3, [.25, .5], [.5, 2.5], [.05, .25]),      // bright patches that form and fade
      rays: waves(4, [.05, .16], [14, 90], [.2, 1.6]),        // fine ray texture
      flicker: rand(.6, 2.4),
      strength: rand(.55, 1) * (i ? rand(.5, .85) : 1),
    };
  });
  const vp = [rand(.3, .7), -rand(.9, 2.2)];   // where the rays converge, high overhead
  const fadeIn = rand(14, 26), fadeOut = rand(14, 24);
  let hold = rand(35, 90);
  let cat = null;
  if (withCat) {
    hold = Math.max(hold, CAT_FORM + CAT_HOLD + CAT_FADE + 14);
    cat = {
      at: fadeIn + rand(4, hold - (CAT_FORM + CAT_HOLD + CAT_FADE) - 4),   // seconds after the aurora starts
      mask: pick(catMasks.filter(m => m.ready)), cx: rand(.36, .64), top: rand(.04, .08), palette, sprite: null, seed: Array.from({ length: 64 }, () => Math.random()),
    };
  }
  return { start: now, fadeIn, hold, fadeOut, end: now + fadeIn + hold + fadeOut, bands, vp, cat, brightness: rand(.38, .6), low: `hsl(${palette[0][0]},${palette[0][1]}%,45%)` };
}

export function createAuroras() {
  const buffer = document.createElement('canvas');
  const b = buffer.getContext('2d');
  // A smaller copy of the buffer, scaled back up, gives a soft glow around the curtains.
  const haze = document.createElement('canvas');
  const hz = haze.getContext('2d');
  let list = [];
  let nextAt = null;
  let made = 0;
  return {
    update(now, blocked) {
      if (nextAt === null) nextAt = now + rand(20, 60);
      if (now >= nextAt && !blocked && list.length < 2) {
        // Never the first aurora, then roughly one in four.
        list.push(makeAurora(now, made > 0 && anyCatReady() && Math.random() < .25));
        made++;
        // Mostly one at a time; now and then a second joins before the first has gone.
        nextAt = now + (Math.random() < .2 ? rand(40, 80) : rand(110, 240));
      }
      list = list.filter(a => now < a.end);
    },
    draw(ctx, now, w, h, strength = 1) {
      if (!list.length || strength <= 0) return;
      const S = Math.max(SCALE, w / 1100);   // cap the strip count on very wide screens
      const bw = Math.ceil(w / S), bh = Math.ceil(h / S);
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
        // How strongly the cat has formed (0..1), and how far its rays have come down.
        let egg = 0, reveal = 0;
        if (a.cat) {
          const ct = age - a.cat.at;
          reveal = Math.max(0, Math.min(1, ct / CAT_FORM));
          egg = ct < 0 ? 0 : ct < CAT_FORM ? smooth(ct / CAT_FORM) : ct < CAT_FORM + CAT_HOLD ? 1 : smooth(1 - (ct - CAT_FORM - CAT_HOLD) / CAT_FADE);
        }
        const curtains = 1 - .82 * egg;
        for (const band of a.bands) {
          const cols = Math.ceil(bw * (band.x1 - band.x0));
          for (let i = 0; i < cols; i++) {
            const u = i / cols;                       // 0..1 along the curtain
            const x = (band.x0 + (band.x1 - band.x0) * u) * bw + sumWaves(band.fold, u, t) * bw;
            const base = (band.base + band.tilt * (u - .5) + sumWaves(band.shape, u, t) + sumWaves(band.kinks, u, t)) * bh;
            // Fade and taper the curtain's ends, add drifting bright patches and fine flickering rays.
            const ends = smooth(u / .25) * smooth((1 - u) / .25);
            const height = band.height * bh * Math.max(.25, 1 + sumWaves(band.tall, u, t)) * (.35 + .65 * ends);
            const patches = Math.max(0, .55 + sumWaves(band.glow, u, t));
            const rays = Math.max(.25, 1 + sumWaves(band.rays, u, t * band.flicker));
            const alpha = Math.min(1, life * curtains * a.brightness * band.strength * ends * patches * rays);
            if (alpha < .01) continue;
            b.globalAlpha = alpha;
            // Each ray leans towards the vanishing point overhead, so the curtain fans out in perspective.
            const lean = Math.atan2(a.vp[0] * bw - x, base - a.vp[1] * bh);
            b.setTransform(Math.cos(lean), Math.sin(lean), -Math.sin(lean), Math.cos(lean), x, base);
            b.drawImage(band.sprite, -1.2, -height, 2.4, height * 1.08);
          }
        }
        b.setTransform(1, 0, 0, 1, 0, 0);
        if (egg > .005) {
          const cat = a.cat;
          const m = cat.mask;
          const ch = Math.round(Math.min(bh * .36, bw * .55 * m.h / m.w));
          const cw = Math.round(ch * m.w / m.h);
          if (!cat.sprite || cat.sprite.height !== ch) cat.sprite = catSprite(m, cat.palette, cw, ch);
          const x0 = cat.cx * bw - cw / 2, y0 = cat.top * bh;
          // Drawn as vertical rays like the curtains: they drop in from the top,
          // ripple at first and settle into the picture as it forms.
          for (let i = 0; i < cw; i++) {
            const lag = cat.seed[i % 64] * .35;
            const down = Math.max(0, Math.min(1, (reveal - lag) / (1 - lag) * 1.15));
            if (down <= 0) continue;
            const vh = ch * down;
            const dy = (1 - egg) * Math.sin(i * .14 + t * 1.6) * ch * .12;
            const shimmer = Math.max(.2, 1 + .38 * Math.sin(i * 1.7 + t * 2.3) + .2 * Math.sin(i * .37 - t * 1.1));
            b.globalAlpha = Math.min(1, egg * life * a.brightness * shimmer * 1.5);
            b.drawImage(cat.sprite, i, 0, 1, vh, x0 + i, y0 + dy, 1.4, vh);
          }
        }
      }
      const hw = Math.ceil(bw / 6), hh = Math.ceil(bh / 6);
      if (haze.width !== hw || haze.height !== hh) {
        haze.width = hw;
        haze.height = hh;
      }
      hz.clearRect(0, 0, hw, hh);
      hz.drawImage(buffer, 0, 0, hw, hh);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.imageSmoothingEnabled = true;
      ctx.globalAlpha = .5 * strength;
      ctx.drawImage(haze, 0, 0, w, h);
      ctx.globalAlpha = .9 * strength;
      ctx.drawImage(buffer, 0, 0, bw * S, bh * S);
      // The aurora's light spills onto the sky near the horizon, behind the trees.
      for (const a of list) {
        const life = Math.min(smooth((now - a.start) / a.fadeIn), smooth((a.end - now) / a.fadeOut));
        if (life <= 0) continue;
        const g = ctx.createLinearGradient(0, h * .45, 0, h);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, a.low);
        ctx.globalAlpha = .16 * strength * life * a.brightness;
        ctx.fillStyle = g;
        ctx.fillRect(0, h * .45, w, h * .55);
      }
      ctx.restore();
    },
    force(now, quick = false, cat = false) {
      const a = makeAurora(now, cat && anyCatReady());
      if (quick) {
        a.fadeIn = 2;
        if (a.cat) a.cat.at = 2;
        a.end = now + a.fadeIn + a.hold + a.fadeOut;
      }
      list.push(a);
    },
    get active() {
      return list.length;
    },
  };
}
