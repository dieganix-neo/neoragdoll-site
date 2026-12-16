// A near-black landscape along the bottom of the homepage: rolling hills,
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

// A smooth wavy line: a few random sine waves added together.
function ridge(r, n, amp, freq) {
  const ws = Array.from({ length: n }, (_, i) => ({ a: amp * (r() * .6 + .4) / (i + 1), f: freq * (i + 1) * (r() * .6 + .7), p: r() * 7 }));
  return x => ws.reduce((v, w) => v + w.a * Math.sin(w.f * x + w.p), 0);
}

// A spruce: a narrow spire with drooping, ragged branch tiers that widen to the bottom.
function spruce(ctx, r, x, y, h, w, lean) {
  const tiers = Math.max(5, Math.round(h / (4 + r() * 3)));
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

// A taller, scraggly pine: a bare trunk with a few clumps of needles up top.
function pine(ctx, r, x, y, h, w, lean) {
  const topX = x + lean * h;
  ctx.lineWidth = Math.max(1, w * .09);
  ctx.strokeStyle = ctx.fillStyle;
  ctx.beginPath();
  ctx.moveTo(x, y + 2);
  ctx.quadraticCurveTo(x + lean * h * .3 + (r() - .5) * w * .3, y - h * .5, topX, y - h);
  ctx.stroke();
  const clumps = 3 + Math.floor(r() * 4);
  for (let i = 0; i < clumps; i++) {
    const t = .45 + .55 * (i / clumps) + r() * .08;
    const cx = x + (topX - x) * t + (r() - .5) * w * .9;
    const cy = y - h * t;
    const cw = w * (.35 + r() * .35) * (1.2 - t * .5);
    // Each clump is a few overlapping tufts, so the canopy edge looks ragged.
    for (let k = 0; k < 5; k++) {
      const tx = cx + (r() - .5) * cw * 1.3, ty = cy + (r() - .5) * cw * .35;
      const tw = cw * (.35 + r() * .35);
      ctx.beginPath();
      ctx.ellipse(tx, ty, tw, tw * (.3 + r() * .25), (r() - .5) * .6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(x + (topX - x) * t, cy + 1);
    ctx.lineTo(cx, cy);
    ctx.stroke();
  }
}

function mountain(ctx, r, w, h, base) {
  const peakX = w * (.15 + r() * .7);
  const peakH = Math.min(h * (.42 + r() * .2), innerHeight * .26);
  const width = Math.max(260, w * (.3 + r() * .25));
  const jag = ridge(r, 5, peakH * .05, 18 / width);
  const pts = [];
  for (let x = peakX - width; x <= peakX + width; x += 3) {
    const d = Math.abs(x - peakX) / width;
    // A sharp summit that eases out into long shoulders, with a jagged edge.
    const y = base(x) - peakH * Math.max(0, (1 - d) ** 1.6) - Math.abs(jag(x)) * (1 - d);
    pts.push([x, y]);
  }
  ctx.fillStyle = '#060813';
  ctx.beginPath();
  ctx.moveTo(pts[0][0], h);
  for (const [x, y] of pts) ctx.lineTo(x, y);
  ctx.lineTo(pts.at(-1)[0], h);
  ctx.closePath();
  ctx.fill();
  // A faint cold light on the snowy upper ridges.
  ctx.save();
  ctx.clip();
  const snow = ctx.createLinearGradient(0, base(peakX) - peakH, 0, base(peakX) - peakH * .55);
  snow.addColorStop(0, 'rgba(170,190,235,.1)');
  snow.addColorStop(1, 'rgba(170,190,235,0)');
  ctx.strokeStyle = snow;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y + 1) : ctx.moveTo(x, y + 1)));
  ctx.stroke();
  ctx.fillStyle = snow;
  ctx.globalAlpha = .5;
  ctx.fillRect(peakX - width, base(peakX) - peakH, width * 2, peakH * .45);
  ctx.restore();
}

export function createLandscape(after) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;left:0;right:0;bottom:0;width:100%;pointer-events:none';
  after.after(canvas);
  const seed = Math.floor(Math.random() * 2 ** 31);
  const hasMountain = location.search.includes('mountain') || (seed % 100) < 22;   // roughly one visit in five

  function draw() {
    const w = innerWidth;
    const scale = Math.min(1.15, Math.max(.6, Math.min(w, innerHeight) / 800));
    const h = Math.round((hasMountain ? 400 : 170) * scale + 20);
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    canvas.style.height = h + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const r = rng(seed);

    // Horizon glow, as if lit faintly by the sky.
    const glow = ctx.createLinearGradient(0, h * .2, 0, h);
    glow.addColorStop(0, 'rgba(40,60,110,0)');
    glow.addColorStop(.7, 'rgba(40,60,110,.2)');
    glow.addColorStop(1, 'rgba(40,60,110,.05)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    const groundY = h - 34 * scale;
    const far = ridge(r, 4, 16 * scale, 3 / w * 2);
    const farBase = x => groundY - 30 * scale + far(x);
    if (hasMountain) mountain(ctx, r, w, h, farBase);

    // Far hills with a fringe of tiny distant trees.
    ctx.fillStyle = '#05070f';
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 4) ctx.lineTo(x, farBase(x));
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    for (let x = r() * 6; x < w; x += 2 + r() * 7) {
      const th = (5 + r() * 12) * scale;
      spruce(ctx, r, x, farBase(x) + 2, th, th * .3, (r() - .5) * .08);
    }

    // Near ground and the main forest, in random clumps and clearings.
    const near = ridge(r, 4, 9 * scale, 4 / w * 2);
    const nearBase = x => groundY + near(x);
    ctx.fillStyle = '#020308';
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 4) ctx.lineTo(x, nearBase(x));
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    const trees = [];
    let x = -20;
    while (x < w + 20) {
      const clearing = r() < .07;
      if (clearing) { x += (40 + r() * 140) * scale; continue; }
      const clump = 2 + Math.floor(r() * 7);
      for (let i = 0; i < clump && x < w + 20; i++) {
        const big = r() < .12;
        const th = (big ? 85 + r() * 55 : 22 + r() * 62) * scale;
        trees.push({ x, th, kind: r() < .14 ? 'pine' : 'spruce', w: th * (.22 + r() * .14), lean: (r() - .5) * .12 });
        x += th * (.12 + r() * .3);
      }
      x += (r() * 30) * scale;
    }
    // Shorter trees first so taller ones overlap them; colour darkens slightly with size.
    trees.sort((a, b) => a.th - b.th);
    for (const t of trees) {
      ctx.fillStyle = t.th > 70 * scale ? '#010104' : '#020308';
      const y = nearBase(t.x) + 3;
      if (t.kind === 'pine') pine(ctx, r, t.x, y, t.th * 1.15, t.w * 1.3, t.lean);
      else spruce(ctx, r, t.x, y, t.th, t.w, t.lean);
    }
    // Low bushes along the ground.
    ctx.fillStyle = '#010104';
    for (let bx = r() * 20; bx < w; bx += 10 + r() * 50) {
      const bw = (6 + r() * 16) * scale;
      ctx.beginPath();
      ctx.ellipse(bx, nearBase(bx) + 4, bw, bw * .45, 0, Math.PI, 0);
      ctx.fill();
    }
    ctx.fillRect(0, groundY + 10 * scale, w, h);
  }

  draw();
  let pending;
  addEventListener('resize', () => {
    clearTimeout(pending);
    pending = setTimeout(draw, 120);
  });
  return { canvas, hasMountain };
}
