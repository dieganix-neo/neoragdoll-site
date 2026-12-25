// The landscape along the bottom of the homepage: rolling hills,
// a forest of spruce and pine silhouettes in random sizes, spacing and lean,
// and now and then a big mountain behind. A new landscape is generated on
// every visit; resizing redraws the same one.

function rng(seed) {
  // mulberry32: a tiny seeded random generator, so a resize redraws the same scene.
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A spruce: a narrow spire with drooping, ragged branch tiers that widen to the bottom.
function spruce(ctx, r, x, y, h, w, lean) {
  const tiers = Math.max(5, Math.round(h / (r() < .25 ? 6 + r() * 4 : 3.5 + r() * 3)));
  const sx = t => x + lean * h * (1 - t);   // leaning shifts the top more than the bottom
  const right = [], left = [];
  for (let i = 1; i <= tiers; i++) {
    const t = i / tiers;                      // 0 at the tip, 1 at the base
    const ty = y - h * (1 - t);
    const spread = w * (.12 + .88 * t ** 1.15) * (.75 + r() * .5);
    const droop = h / tiers * (.4 + r() * .5);
    const notch = spread * (.35 + r() * .3);
    right.push([sx(t) + spread, ty + droop], [sx(t) + notch * .45, ty]);
    left.push([sx(t) - spread * (.85 + r() * .3), ty + droop * (.8 + r() * .4)], [sx(t) - notch * .45, ty]);
  }
  ctx.beginPath();
  ctx.moveTo(sx(0), y - h - h * .04);
  for (const [px, py] of right) ctx.lineTo(px, py);
  ctx.lineTo(x + w * .06, y + 2);
  ctx.lineTo(x - w * .06, y + 2);
  for (let i = left.length - 1; i >= 0; i--) ctx.lineTo(left[i][0], left[i][1]);
  ctx.closePath();
  ctx.fill();
}

// A dead snag: a bare leaning trunk with a few short broken branches.
function snag(ctx, r, x, y, h, lean, color) {
  const top = [x + lean * h, y - h];
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.2, h * .035);
  ctx.beginPath();
  ctx.moveTo(x, y + 2);
  ctx.lineTo(top[0], top[1]);
  ctx.stroke();
  ctx.lineWidth = Math.max(.8, h * .015);
  for (let i = 0; i < 6; i++) {
    const t = .35 + r() * .6, bx = x + lean * h * t, by = y - h * t;
    const len = h * (.05 + r() * .1) * (1.2 - t), dir = r() < .5 ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + dir * len, by - len * (r() * .6 - .1));
    ctx.stroke();
  }
}

// Midpoint displacement: a natural, jagged ridgeline. Values roughly -1..1.
function fractal(r, levels, rough) {
  const N = 1 << levels, a = new Float32Array(N + 1);
  a[0] = r() * 2 - 1;
  a[N] = r() * 2 - 1;
  for (let step = N, amp = 1; step > 1; step >>= 1, amp *= rough) {
    const half = step >> 1;
    for (let i = half; i < N; i += step) a[i] = (a[i - half] + a[i + half]) / 2 + (r() * 2 - 1) * amp;
  }
  return a;
}
function sample(a, u) {
  const f = Math.max(0, Math.min(1, u)) * (a.length - 1), i = Math.min(a.length - 2, Math.floor(f)), t = f - i;
  return a[i] * (1 - t) + a[i + 1] * t;
}
function fill(ctx, w, h, top, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 2) ctx.lineTo(x, top(x));
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
}

export function createLandscape(after) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;left:0;right:0;bottom:0;width:100%;pointer-events:none';
  after.after(canvas);
  const seed = Math.floor(Math.random() * 2 ** 31);
  const hasMountain = location.search.includes('mountain') || (seed % 100) < 22;   // roughly one visit in five

  // Mountain, far hills, middle hills and near forest: night colours until told otherwise.
  let colors = ['#070c1e', '#050a19', '#02050e', '#000'];
  const scaleNow = () => Math.min(1.15, Math.max(.6, Math.min(innerWidth, innerHeight) / 800));

  function draw() {
    const [mountain, farHills, midHills, forest] = colors;
    const w = innerWidth, H = innerHeight;
    const scale = scaleNow();
    const h = Math.round(H * .62);
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    canvas.style.height = h + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const r = rng(seed);
    const horizon = h - 70 * scale;   // where distant land meets the sky

    // A big mountain range, now and then: a dominant jagged peak with lower
    // shoulders, faded by distance to just a shade darker than the sky.
    if (hasMountain) {
      const peakU = .18 + r() * .64, peakH = Math.min(H * .3, h * (.45 + r() * .2));
      const spread = Math.max(.18 + r() * .14, 300 / w);
      const peaks = [[peakU, 1, spread], [peakU + (r() < .5 ? -1 : 1) * (.15 + r() * .15), .45 + r() * .2, spread * .8], [r(), .3 + r() * .15, spread * 1.3]];
      const broad = fractal(r, 6, .5), detail = fractal(r, 10, .63);
      // Concave slopes with long shoulders, roughened at two scales so no side is straight.
      const env = u => Math.max(...peaks.map(([c, k, s]) => {
        const d = Math.abs(u - c + .04 * sample(broad, u)) / s;
        return k * Math.max(0, 1 - d) ** 2.1;
      }));
      fill(ctx, w, h, x => {
        const u = x / w, e = env(u);
        const fold = Math.abs((u * 3 + 1) % 2 - 1);   // back and forth, so the ridge has no steps
        return horizon - 18 * scale - peakH * (e * (1 + .3 * sample(broad, fold)) + .07 * Math.sqrt(e) * sample(detail, u));
      }, mountain);
    }

    // Two layers of distant hills, each darker as they come closer.
    const far = fractal(r, 8, .55), mid = fractal(r, 8, .58);
    const farTop = x => horizon - 14 * scale - 16 * scale * sample(far, x / w);
    const midTop = x => horizon + 4 * scale - 12 * scale * sample(mid, x / w);
    fill(ctx, w, h, farTop, farHills);
    for (let x = r() * 4; x < w; x += 2 + r() * 6) {
      const th = (4 + r() * 9) * scale;
      ctx.fillStyle = farHills;
      spruce(ctx, r, x, farTop(x) + 2, th, th * .32, (r() - .5) * .06);
    }
    fill(ctx, w, h, midTop, midHills);
    for (let x = r() * 6; x < w; x += 3 + r() * 9) {
      if (r() < .05) { x += 40 * scale * r(); continue; }
      const th = (9 + r() * 20) * scale;
      ctx.fillStyle = midHills;
      spruce(ctx, r, x, midTop(x) + 2, th, th * .3, (r() - .5) * .08);
    }

    // The near forest, pure black at night. We're standing in a clearing, so the trees
    // near the sides of the view rise much taller than the ones straight ahead.
    const ground = fractal(r, 7, .5);
    const groundTop = x => h - 26 * scale - 8 * scale * sample(ground, x / w);
    const sideL = .8 + r() * 1.2, sideR = .8 + r() * 1.2;
    const trees = [];
    let x = -30;
    while (x < w + 30) {
      if (r() < .06) { x += (30 + r() * 120) * scale; continue; }
      const u = x / w;
      const side = u < .5 ? sideL : sideR;
      const frame = 1 + side * Math.max(0, Math.abs(u - .5) * 2 - .35) ** 2 * 3.2;
      const th = (20 + r() * 50 + (r() < .1 ? 40 : 0)) * scale * frame;
      trees.push({ x, th, kind: r() < .04 ? 'snag' : 'spruce', w: th * (.2 + r() * .13), lean: (r() - .5) * .1 });
      x += Math.max(6, th * (.1 + r() * .22));
    }
    trees.sort((a, b) => a.th - b.th);
    fill(ctx, w, h, groundTop, forest);
    for (const t of trees) {
      ctx.fillStyle = forest;
      const y = groundTop(t.x) + 3;
      if (t.kind === 'snag') snag(ctx, r, t.x, y, t.th * .9, t.lean, forest);
      else spruce(ctx, r, t.x, y, t.th, t.w, t.lean);
    }
  }

  draw();
  let pending;
  addEventListener('resize', () => {
    clearTimeout(pending);
    pending = setTimeout(draw, 120);
  });
  return {
    canvas,
    hasMountain,
    colour(next) {
      colors = next;
      draw();
    },
    // Where the sky meets the farthest hills, in page pixels.
    horizon: () => innerHeight - 86 * scaleNow(),
  };
}
