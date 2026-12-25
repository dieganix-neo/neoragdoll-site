// The homepage's real sky: colours, sun, clouds and land that follow the actual
// height of the sun where the visitor is. At full night it is exactly the sky the
// stars were designed on; everything else is blended from the keyframes below.

import { sunPosition, apparent } from '/sun.js?v=20261225013107';
import { watchPlace, skyNow } from '/place.js?v=20261225013107';

const tau = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const p = clamp((v - a) / (b - a)); return p * p * (3 - 2 * p); };

// Sun altitude in degrees, then the sky from the top of the screen to the horizon.
// -18, -12, -6 and 0 are where astronomical, nautical and civil twilight and the day begin.
const STOPS = [0, .35, .62, .8, .92, 1];
const SKY = [
  [-18, '#000000', '#01020a', '#050b1f', '#0d1838', '#1a2a56', '#22335f'],
  [-12, '#02040f', '#060d24', '#0e1b40', '#1d3063', '#35477c', '#4d5683'],
  [-6, '#0a1638', '#15295c', '#2c4580', '#5b6596', '#a57a88', '#d68d70'],
  [-2, '#1c3667', '#33568f', '#657fab', '#b3989f', '#e9a577', '#f69f56'],
  [1, '#2a528f', '#4a78b2', '#8aa6c4', '#d6bca7', '#f8be80', '#ffae5e'],
  [6, '#2c69b2', '#4b8ace', '#80b2dd', '#b7d0de', '#ecdbba', '#fbdba4'],
  [15, '#2163b6', '#3b82d3', '#6face5', '#a5cdee', '#cfe3ee', '#e2eaea'],
  [40, '#185ab6', '#317dd5', '#65a9e8', '#99caf2', '#c3e0f6', '#d6eaf6'],
];
// Mountain, far hills, middle hills, near forest.
const LAND = [
  [-14, '#070c1e', '#050a19', '#02050e', '#000000'],
  [-6, '#1d2648', '#161f3d', '#0b1225', '#03050b'],
  [0, '#5c6283', '#414c66', '#212e3a', '#0b131a'],
  [8, '#7f97b4', '#5c7f86', '#37594f', '#152b22'],
  [25, '#7fa3c4', '#5d8c86', '#37694f', '#173824'],
];
// Sunlit and shaded sides of a cloud.
const CLOUD = [
  [-10, '#3a4268', '#232a4c'],
  [-4, '#c58a96', '#4b5480'],
  [1, '#ffd2a4', '#9486a8'],
  [8, '#fff4e0', '#afbdd3'],
  [25, '#ffffff', '#b3c9e0'],
];
const SUN = [[-1, '#ff7a3c'], [3, '#ffb35c'], [10, '#ffe6ac'], [25, '#fff6dc']];

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
function blend(table, altitude) {
  let i = 1;
  while (i < table.length - 1 && table[i][0] < altitude) i++;
  const a = table[i - 1], b = table[i], k = clamp((altitude - a[0]) / (b[0] - a[0]));
  return a.slice(1).map((from, n) => {
    const p = rgb(from), q = rgb(b[n + 1]);
    return p.map((v, c) => Math.round(v + (q[c] - v) * k));
  });
}
const css = (c, alpha = 1) => `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;

// ---- clouds ----------------------------------------------------------------

// Smooth value noise, layered into the lumpy outline of a cloud.
function noise(seed) {
  const hash = (x, y) => {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + seed | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const at = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y), u = x - ix, v = y - iy;
    const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
    const top = hash(ix, iy) + (hash(ix + 1, iy) - hash(ix, iy)) * su;
    const low = hash(ix, iy + 1) + (hash(ix + 1, iy + 1) - hash(ix, iy + 1)) * su;
    return top + (low - top) * sv;
  };
  return (x, y) => {
    let sum = 0, amp = .5;
    for (let o = 0; o < 6; o++) { sum += at(x, y) * amp; x = x * 2.03 + 17; y = y * 2.03 + 31; amp *= .5; }
    return sum;
  };
}

const CW = 560, CH = 240;
// A cumulus: a pile of round puffs on a flat base, roughened by noise and lit from above.
// Keeps opacity and light separately so it can be recoloured as the sun moves.
function makeCloud() {
  const field = noise(Math.random() * 2 ** 31 | 0);
  const puffs = [];
  const n = 9 + Math.floor(Math.random() * 5), lean = .35 + Math.random() * .3;
  const sizes = Array.from({ length: n }, (_, i) => {
    const bulk = Math.exp(-((((i + .5) / n - lean) / .27) ** 2));
    return [20 + 50 * bulk * (.75 + Math.random() * .5), bulk];
  });
  // Spaced by their size, so the small ones at the ends stay joined on.
  const total = sizes.reduce((sum, [r]) => sum + r, 0), stretch = Math.min(1.05, (CW - 130) / total);
  let x0 = (CW - total * stretch) / 2;
  for (const [r, bulk] of sizes) {
    x0 += r * stretch / 2;
    puffs.push([x0, CH * .76 - r * (.3 + .35 * bulk * Math.random()), r]);
    x0 += r * stretch / 2;
  }
  const depth = new Float32Array(CW * CH);
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    let d = 0;
    for (const [px, py, r] of puffs) {
      const q = 1 - ((x - px) ** 2 + (y - py) ** 2) / (r * r * 1.7);
      if (q > 0) d += q * q * 1.25;
    }
    if (d <= 0) continue;
    const ragged = (field(x / 46, y / 38) - .49) * 2.3;
    const base = 1 - smooth(CH * .74, CH * .86, y + ragged * 9);
    depth[y * CW + x] = Math.max(0, (Math.min(1.3, d) + ragged * .8 - .3) * base);
  }
  const alpha = new Uint8ClampedArray(CW * CH), light = new Float32Array(CW * CH);
  for (let x = 0; x < CW; x++) {
    let above = 0;   // how much cloud the light has come through
    for (let y = 0; y < CH; y++) {
      const i = y * CW + x, d = depth[i];
      above = above * .982 + d * .03;
      alpha[i] = 255 * smooth(.02, .42, d);
      const slope = d - (depth[i - CW * 5 - 4] || 0);
      light[i] = clamp(1.06 - above * .8 + slope * .85);
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = CW;
  canvas.height = CH;
  return { canvas, alpha, light };
}
function colourCloud(cloud, [lit, shade]) {
  const g = cloud.canvas.getContext('2d'), img = g.createImageData(CW, CH), px = img.data;
  for (let i = 0; i < CW * CH; i++) {
    if (!cloud.alpha[i]) continue;
    const k = cloud.light[i];
    for (let c = 0; c < 3; c++) px[i * 4 + c] = shade[c] + (lit[c] - shade[c]) * k;
    px[i * 4 + 3] = cloud.alpha[i];
  }
  g.putImageData(img, 0, 0);
}

function createClouds() {
  let list = null, tint = null;
  const count = Math.round(clamp(innerWidth / 210, 4, 8));
  const build = () => Array.from({ length: count }, (_, i) => {
    const far = Math.random();   // farther clouds are smaller, lower and slower
    return { ...makeCloud(), far, x: (i + Math.random() * .7) / count, y: .05 + .13 * Math.random() + .42 * far, flip: Math.random() < .5 };
  });
  return {
    draw(ctx, altitude, dt) {
      const strength = smooth(-10, -1, altitude);
      if (!strength) return;
      list ||= build();
      // Colours change slowest when the sun is high, so only redo them when it shows.
      if (tint === null || Math.abs(altitude - tint) > (altitude < 10 ? .25 : 2)) {
        tint = altitude;
        const colours = blend(CLOUD, altitude);
        for (const c of list) colourCloud(c, colours);
      }
      const unit = clamp(Math.min(innerWidth, innerHeight) / 800, .55, 1.2);
      for (const c of list) {
        const w = CW * unit * (1.05 - .65 * c.far), h = w * CH / CW;
        c.x += dt * (7 - 4 * c.far) / innerWidth;
        const span = innerWidth + w;
        if (c.x * innerWidth > span) c.x -= span / innerWidth;
        ctx.save();
        ctx.globalAlpha = strength * (.95 - .3 * c.far);
        ctx.translate(c.x * innerWidth - w / 2, c.y * innerHeight);
        if (c.flip) ctx.scale(-1, 1);
        ctx.drawImage(c.canvas, -w / 2, -h / 2, w, h);
        ctx.restore();
      }
    },
  };
}

// ---- the sky itself --------------------------------------------------------

export function createDaylight(before, landscape) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none';
  before.before(canvas);
  const ctx = canvas.getContext('2d');
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const clouds = createClouds();
  let place = null, sun = { altitude: -90, azimuth: 0 }, next = 0, landAt = null, reveal = 0;

  // Looking towards the side of the sky the sun crosses: south from the northern half
  // of the world, north from the southern half, where it moves right to left.
  function sunSpot() {
    const w = innerWidth, h = innerHeight;
    const r = clamp(Math.min(w, h) * .042, 18, 40);
    const horizon = landscape.horizon();
    const side = place.lat >= 0 ? -1 : 1;
    const alt = apparent(sun.altitude) + .27;   // 0 when the top edge touches the horizon
    const x = w * (.5 + side * .42 * Math.cos(sun.altitude * tau / 360) * Math.sin(sun.azimuth * tau / 360));
    // Low suns are lifted a little, or a winter noon would hide behind the trees.
    const up = Math.sin(alt * tau / 360), lift = Math.sign(up) * Math.abs(up) ** .7;
    return { x, y: horizon + r - (horizon - h * .1) * lift, r, horizon };
  }

  function paint() {
    const w = innerWidth, h = innerHeight, ratio = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const alt = sun.altitude, sky = blend(SKY, alt);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    sky.forEach((c, i) => g.addColorStop(STOPS[i], css(c)));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const spot = sunSpot(), colour = blend(SUN, alt)[0];
    // The warm glow hugging the horizon on the sun's side, strongest just after it sets.
    const dusk = smooth(-13, -3, alt) * (1 - smooth(2, 12, alt));
    if (dusk) {
      ctx.save();
      ctx.translate(spot.x, spot.horizon);
      ctx.scale(1, .5);
      const reach = Math.max(w * .75, h * .5);
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, reach);
      glow.addColorStop(0, css([255, 150, 74], .75 * dusk));
      glow.addColorStop(.3, css([255, 122, 84], .36 * dusk));
      glow.addColorStop(.65, css([228, 104, 120], .11 * dusk));
      glow.addColorStop(1, css([228, 104, 120], 0));
      ctx.fillStyle = glow;
      ctx.fillRect(-w, -h * 2, w * 2 + reach, h * 4);
      ctx.restore();
    }
    if (alt > -2) {
      const reach = spot.r * 9;
      const halo = ctx.createRadialGradient(spot.x, spot.y, spot.r * .9, spot.x, spot.y, reach);
      halo.addColorStop(0, css(colour, .62));
      halo.addColorStop(.14, css(colour, .3));
      halo.addColorStop(.45, css(colour, .09));
      halo.addColorStop(1, css(colour, 0));
      ctx.fillStyle = halo;
      ctx.fillRect(spot.x - reach, spot.y - reach, reach * 2, reach * 2);
      const disc = ctx.createRadialGradient(spot.x, spot.y, 0, spot.x, spot.y, spot.r);
      disc.addColorStop(0, '#fffdf5');
      disc.addColorStop(.62, css(colour.map(c => Math.round(c + (255 - c) * .7))));
      disc.addColorStop(1, css(colour.map(c => Math.round(c + (255 - c) * .25))));
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(spot.x, spot.y, spot.r, 0, tau);
      ctx.fill();
    }
    themeColor?.setAttribute('content', '#' + sky[0].map(c => c.toString(16).padStart(2, '0')).join(''));
    document.documentElement.style.setProperty('--vignette', String(1 - .8 * smooth(-8, 5, alt)));
  }

  function refresh() {
    if (!place) return;
    sun = sunPosition(skyNow(), place.lat, place.lon);
    paint();
    // The land is slower to draw, so it's only redone when its colours have visibly moved.
    if (landAt === null || Math.abs(sun.altitude - landAt) > .4) {
      const was = landAt;
      landAt = sun.altitude;
      const settled = alt => alt <= -14 ? -14 : alt >= 25 ? 25 : alt;
      if (was === null || settled(was) !== settled(landAt)) landscape.colour(blend(LAND, landAt).map(c => css(c)));
    }
  }
  watchPlace(found => { place = found; refresh(); });
  addEventListener('resize', refresh);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });

  return {
    canvas,
    clouds,
    update(now, dt) {
      // The sun moves a quarter of a degree a minute, so a few repaints a minute is plenty.
      if (now >= next) { next = now + 10; refresh(); }
      if (reveal < 1) {
        reveal = Math.min(1, reveal + dt / .6);
        canvas.style.opacity = landscape.canvas.style.opacity = reveal;
      }
    },
    get reveal() { return reveal; },
    get sun() { return sun; },
    get place() { return place; },
    // How well each thing shows: the brightest stars come out soon after sunset,
    // faint ones and auroras need the sky to be properly dark.
    get brightStars() { return 1 - smooth(-8, -1, sun.altitude); },
    get faintStars() { return 1 - smooth(-14, -5, sun.altitude); },
    get auroras() { return 1 - smooth(-13, -7, sun.altitude); },
    get dark() { return sun.altitude < -7; },
  };
}
