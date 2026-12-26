// The homepage's real sky: colours, sun, clouds and land that follow the actual
// height of the sun and the weather where the visitor is. On a clear night it is exactly the sky the
// stars were designed on; everything else is blended from the keyframes below.

import { sunPosition, moonPosition, apparent } from '/sun.js?v=20261226030720';
import { watchPlace, skyNow } from '/place.js?v=20261226030720';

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
// The same sky with a lid of cloud on it.
const OVERCAST = [
  [-16, '#07090f', '#0a0e16', '#0f141d', '#151c28', '#1b2331', '#202a39'],
  [-6, '#19202e', '#222a39', '#2d3646', '#3a4455', '#474f5f', '#505867'],
  [0, '#434d5c', '#525d6c', '#667180', '#7a838e', '#8c9299', '#98999c'],
  [10, '#6a7785', '#7b8895', '#909ca8', '#a4afb8', '#b5bec4', '#bfc6ca'],
  [40, '#7b8997', '#8e9caa', '#a4b0bb', '#b6c0c9', '#c6ced4', '#cfd5d9'],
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
  [-16, '#343d58', '#10152a'],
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
const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
const dim = (c, k) => c.map(v => Math.round(v * k));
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
// A `plump` one is thick in the middle, with room for a label.
function makeCloud(plump = false) {
  const field = noise(Math.random() * 2 ** 31 | 0);
  const puffs = [];
  const n = 9 + Math.floor(Math.random() * 5), lean = plump ? .5 : .35 + Math.random() * .3, swell = plump ? .36 : .27;
  const sizes = Array.from({ length: n }, (_, i) => {
    const bulk = Math.exp(-((((i + .5) / n - lean) / swell) ** 2));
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
// `sharp` above 1 keeps the light to the brightest edges, like moonlight.
function colourCloud(cloud, [lit, shade], sharp = 1) {
  const { width: w, height: h } = cloud.canvas;
  const g = cloud.canvas.getContext('2d'), img = g.createImageData(w, h), px = img.data;
  for (let i = 0; i < w * h; i++) {
    if (!cloud.alpha[i]) continue;
    const k = sharp === 1 ? cloud.light[i] : cloud.light[i] ** sharp;
    for (let c = 0; c < 3; c++) px[i * 4 + c] = shade[c] + (lit[c] - shade[c]) * k;
    px[i * 4 + 3] = cloud.alpha[i];
  }
  g.putImageData(img, 0, 0);
}

// A ragged sheet of cloud that repeats sideways without a seam: the lid on an overcast
// day, and the banks of fog. `soft` sheets fade out at the top as well as the bottom.
const SW = 768, SH = 320;
function makeSheet(soft) {
  const field = noise(Math.random() * 2 ** 31 | 0), blend = 160;
  const canvas = document.createElement('canvas');
  canvas.width = SW;
  canvas.height = SH;
  const alpha = new Uint8ClampedArray(SW * SH), light = new Float32Array(SW * SH);
  const at = (x, y) => field(x / 95, y / 34);
  for (let y = 0; y < SH; y++) {
    const v = y / SH, fade = (1 - smooth(soft ? .5 : .55, 1, v)) * (soft ? smooth(0, .5, v) : 1);
    for (let x = 0; x < SW; x++) {
      const k = clamp((x - (SW - blend)) / blend);
      let n = at(x, y);
      if (k) n += (at(x - SW, y) - n) * k * k * (3 - 2 * k);
      const i = y * SW + x;
      light[i] = smooth(.3, .68, n);
      alpha[i] = 255 * fade * (soft ? smooth(.3, .7, n) : .35 + .65 * smooth(.25, .6, n));
    }
  }
  return { canvas, alpha, light };
}

function createClouds(weather, look) {
  // The Tools button rides on these. They follow each other at just the distance that brings
  // the next one's middle into view as the last one's leaves.
  let riders = [], ride = .42, seat = null;
  function carry(ctx, w, h, unit, dt, push) {
    const cw = clamp(CW * unit * .82, 330, 470), ch = cw * CH / CW, edge = 78;
    const gap = Math.max(120, w - edge * 2), count = Math.ceil((w + cw) / gap) + 1;
    while (riders.length < count) riders.push({ ...makeCloud(true), y: .2 + .2 * Math.random(), flip: Math.random() < .5 });
    ride += dt * push * 7 / gap;
    seat = null;
    for (let i = 0; i < count; i++) {
      const c = riders[i], p = (((ride + i) % count) + count) % count;   // 0 to 1 while its middle is in view
      const at = p > count - 1 - cw / gap / 2 && p > 1 + cw / gap / 2 ? p - count : p;
      const x = edge + at * gap, y = c.y * h;
      if (at >= 0 && at < 1) seat = { cloud: i, x, y: y + ch * .1 };
      if (x < -cw / 2 || x > w + cw / 2) continue;
      ctx.save();
      ctx.translate(x, y);
      if (c.flip) ctx.scale(-1, 1);
      ctx.drawImage(c.canvas, -cw / 2, -ch / 2, cw, ch);
      ctx.restore();
    }
  }
  let list = null, lid = null, bank = null, ink = 'dark', tint = '', bankTint = '', tinted = 0;
  const build = () => {
    const order = [0, 5, 2, 7, 4, 1, 6, 3];   // so a few clouds are spread out, not bunched
    return order.map(i => {
      const far = Math.random();   // farther clouds are smaller, lower and slower
      return { ...makeCloud(), far, x: (i + Math.random() * .7) / 8, y: .05 + .13 * Math.random() + .42 * far, flip: Math.random() < .5 };
    });
  };
  return {
    // Banks of fog in the given colour, for the air in front of the hills.
    fog(colour) {
      bank ||= makeSheet(true);
      const key = colour.map(c => c >> 2).join();
      if (key !== bankTint) { bankTint = key; colourCloud(bank, [colour, colour]); }
      return bank.canvas;
    },
    draw(ctx, dt) {
      const { cloud, rain, thunder, wind } = weather.state;
      const w = innerWidth, h = innerHeight, { altitude, gloom, sky } = look();
      list ||= build();
      if (gloom > .01) lid ||= makeSheet(false);
      // Recolouring takes a moment, so only when the light or weather has visibly changed.
      const now = performance.now();
      const key = [Math.round(altitude * (altitude < 10 ? 4 : .5)), Math.round(gloom * 8), Math.round((rain + thunder) * 5), !!lid, riders.length].join();
      if (key !== tint && (now - tinted > 700 || !tint)) {
        tint = key;
        tinted = now;
        const [lit, shade] = blend(CLOUD, altitude), heavy = 1 - .2 * rain - .12 * thunder;
        const colours = [mix(lit, sky[5], .75 * gloom), dim(mix(shade, sky[1], .75 * gloom), heavy)];
        for (const c of list) colourCloud(c, colours);
        // At night the clouds carrying the button are dark with silver, moonlit edges.
        const night = 1 - smooth(-10, -3, altitude);
        const silver = [mix(colours[0], [186, 200, 226], night), mix(colours[1], [27, 34, 56], night)];
        for (const c of riders) colourCloud(c, silver, 1 + night);
        ink = silver[0].reduce((a, b) => a + b) * .6 + silver[1].reduce((a, b) => a + b) * .4 > 480 && !night ? 'dark' : 'light';
        if (lid) colourCloud(lid, [mix(sky[4], sky[5], .5), dim(sky[0], .82 * heavy)]);
      }
      // Clouds keep moving the way the wind blows, with a slow drift in still air.
      const push = (wind < 0 ? -1 : 1) * (.7 + 5 * Math.abs(wind));
      const unit = clamp(Math.min(w, h) / 800, .55, 1.2);
      list.forEach((c, i) => {
        const cw = CW * unit * (1.05 - .65 * c.far), ch = cw * CH / CW, span = w + cw;
        c.x += dt * push * (7 - 4 * c.far) / w;
        if (c.x * w > span) c.x -= span / w;
        if (c.x < 0) c.x += span / w;
        const shown = smooth(i / 9, (i + 1.2) / 9, cloud * 1.15) * (1 - .45 * gloom);
        if (!shown) return;
        ctx.save();
        ctx.globalAlpha = shown * (.95 - .3 * c.far);
        ctx.translate(c.x * w - cw / 2, c.y * h);
        if (c.flip) ctx.scale(-1, 1);
        ctx.drawImage(c.canvas, -cw / 2, -ch / 2, cw, ch);
        ctx.restore();
      });
      if (lid && gloom > .01) {
        // Two layers sliding at different speeds; the nearer one is bigger, as it's overhead.
        ctx.save();
        for (const [size, tall, speed, a] of [[1.2, .78, 5, .7], [2.1, .5, 11, .75]]) {
          const lw = Math.round(Math.max(w, 700) * size), move = lid['at' + speed] = (lid['at' + speed] ?? Math.random() * lw) + dt * push * speed;
          ctx.globalAlpha = gloom * a;
          // Whole pixels, so the joins between copies never show.
          for (let x = Math.round(((move % lw) + lw) % lw) - lw; x < w; x += lw) ctx.drawImage(lid.canvas, x, -h * .02, lw, h * tall);
        }
        ctx.restore();
      }
      carry(ctx, w, h, unit, dt, push);
    },
    // Where the button should sit just now: { cloud, x, y }.
    get seat() { return seat; },
    get ink() { return ink; },
  };
}

// ---- the sky itself --------------------------------------------------------

export function createDaylight(before, landscape, weather) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none';
  before.before(canvas);
  const ctx = canvas.getContext('2d');
  const themeColor = document.querySelector('meta[name="theme-color"]');
  let sky = blend(SKY, -90), painted = '';
  // How far the cloud has closed over, and how clearly the sky can be seen through it all.
  const gloom = () => smooth(.55, 1, weather.state.cloud);
  const clear = () => (1 - smooth(.45, .95, weather.state.cloud)) * (1 - weather.state.fog) * (1 - .6 * weather.state.rain);
  const clouds = createClouds(weather, () => ({ altitude: sun.altitude, gloom: gloom(), sky }));
  let place = null, sun = { altitude: -90, azimuth: 0 }, moon = { altitude: -90 }, next = 0, landKey = '', reveal = 0;

  // Looking towards the side of the sky the sun crosses: south from the northern half
  // of the world, north from the southern half, where it moves right to left.
  function spotFor(body, r) {
    const w = innerWidth, h = innerHeight;
    const horizon = landscape.horizon();
    const side = place.lat >= 0 ? -1 : 1;
    const alt = apparent(body.altitude) + .27;   // 0 when the top edge touches the horizon
    const x = w * (.5 + side * .42 * Math.cos(body.altitude * tau / 360) * Math.sin(body.azimuth * tau / 360));
    // Low suns are lifted a little, or a winter noon would hide behind the trees.
    const up = Math.sin(alt * tau / 360), lift = Math.sign(up) * Math.abs(up) ** .7;
    return { x, y: horizon + r - (horizon - h * .1) * lift, r, horizon };
  }

  // The real moon, at the right height and phase. Its lit side always faces the sun.
  function paintMoon(size, dull) {
    if (moon.altitude < -1.5) return;
    const show = (.3 + .7 * (1 - smooth(-7, 2, sun.altitude))) * (1 - smooth(.3, .9, dull));
    if (show < .02) return;
    const r = size * .8, { x, y } = spotFor(moon, r), side = (moon.growing ? 1 : -1) * (place.lat >= 0 ? 1 : -1);
    ctx.save();
    ctx.globalAlpha = show;
    const halo = ctx.createRadialGradient(x, y, r * .8, x, y, r * 7);
    halo.addColorStop(0, css([206, 220, 248], .3 * moon.lit));
    halo.addColorStop(.35, css([180, 200, 240], .08 * moon.lit));
    halo.addColorStop(1, css([180, 200, 240], 0));
    ctx.fillStyle = halo;
    ctx.fillRect(x - r * 7, y - r * 7, r * 14, r * 14);
    ctx.translate(x, y);
    ctx.scale(side, 1);
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
    ctx.ellipse(0, 0, r * Math.abs(1 - 2 * moon.lit), r, 0, Math.PI / 2, -Math.PI / 2, moon.lit < .5);
    ctx.fillStyle = '#eef2fb';
    ctx.fill();
    ctx.clip();
    ctx.scale(side, 1);   // the dark seas don't flip with the phase
    ctx.fillStyle = 'rgba(150,164,194,.42)';
    for (const [sx, sy, sr, squash] of [[-.32, -.3, .34, .8], [.18, -.38, .22, 1], [.42, -.08, .2, .8], [-.5, .12, .26, 1.3], [.1, -.05, .16, .7], [-.12, .5, .16, .7]]) {
      ctx.beginPath();
      ctx.ellipse(sx * r, sy * r, sr * r, sr * r * squash, .4, 0, tau);
      ctx.fill();
    }
    ctx.restore();
  }

  function paint() {
    const w = innerWidth, h = innerHeight, ratio = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const alt = sun.altitude, { rain, thunder } = weather.state, dull = gloom();
    const lid = blend(OVERCAST, alt), heavy = 1 - .3 * rain - .16 * thunder;
    sky = blend(SKY, alt).map((c, i) => mix(c, dim(lid[i], heavy), dull));
    const g = ctx.createLinearGradient(0, 0, 0, h);
    sky.forEach((c, i) => g.addColorStop(STOPS[i], css(c)));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const size = clamp(Math.min(w, h) * .042, 18, 40), spot = spotFor(sun, size), colour = blend(SUN, alt)[0];
    // The warm glow hugging the horizon on the sun's side, strongest just after it sets.
    const dusk = smooth(-13, -3, alt) * (1 - smooth(2, 12, alt)) * (1 - .88 * dull);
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
    // Behind thin cloud the sun is a pale disc; behind thick cloud there's none at all.
    const shine = 1 - smooth(.2, .85, dull);
    paintMoon(size, dull);
    if (alt > -2 && shine) {
      ctx.save();
      ctx.globalAlpha = shine;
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
      ctx.restore();
    }
    themeColor?.setAttribute('content', '#' + sky[0].map(c => c.toString(16).padStart(2, '0')).join(''));
    document.documentElement.style.setProperty('--vignette', String(1 - .8 * smooth(-8, 5, alt)));
  }

  function refresh() {
    if (!place) return;
    sun = sunPosition(skyNow(), place.lat, place.lon);
    moon = moonPosition(skyNow(), place.lat, place.lon);
    paint();
    // The land is slower to draw, so it's only redone when its colours have visibly moved.
    const { rain, snow, fog, ground } = weather.state;
    const key = [clamp(Math.round(sun.altitude * 2.5), -35, 63), ...[gloom(), rain, snow, fog, ground].map(v => Math.round(v * 10))].join();
    if (key === landKey) return;
    landKey = key;
    const air = Math.min(1, fog * 1.3 + rain * .5 + snow * .6 + gloom() * .15);
    const light = blend(LAND, sun.altitude), white = mix(sky[4], [255, 255, 255], .5 * daylightNow());
    landscape.colour(light.map((c, i) => {
      const grey = c.reduce((a, b) => a + b) / 3;
      const muted = dim(mix(c, [grey, grey, grey * 1.04], .45 * gloom()), 1 - .22 * gloom());
      const snowy = mix(muted, white, ground * [.75, .6, .5, .22][i]);
      return css(mix(snowy, sky[5], air * [.92, .75, .5, .16][i]));   // farther land fades more
    }));
  }
  // 0 at night, 1 in full day, less under heavy cloud.
  const daylightNow = () => smooth(-9, 6, sun.altitude) * (1 - .25 * gloom());
  watchPlace(found => { place = found; weather.at(found); refresh(); });
  addEventListener('resize', refresh);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });

  return {
    canvas,
    clouds,
    update(now, dt) {
      // The sun moves a quarter of a degree a minute, so a few repaints a minute is plenty.
      // Changing weather is followed more closely, but not on every frame.
      const { cloud, rain, snow, fog, thunder, ground } = weather.state;
      const key = [cloud, rain, snow, fog, thunder, ground].map(v => Math.round(v * 40)).join();
      if (now >= next || (key !== painted && now >= next - 9.8)) { next = now + 10; painted = key; refresh(); }
      if (reveal < 1) {
        reveal = Math.min(1, reveal + dt / .6);
        canvas.style.opacity = landscape.canvas.style.opacity = reveal;
      }
    },
    get reveal() { return reveal; },
    get sun() { return sun; },
    get moon() { return moon; },
    get light() { return daylightNow(); },
    get fogColour() { return mix(sky[4], sky[5], .5); },
    get place() { return place; },
    // How well each thing shows: the brightest stars come out soon after sunset,
    // faint ones and auroras need the sky to be properly dark.
    get brightStars() { return (1 - smooth(-8, -1, sun.altitude)) * clear(); },
    get faintStars() { return (1 - smooth(-14, -5, sun.altitude)) * clear() ** 1.5; },
    get auroras() { return (1 - smooth(-13, -7, sun.altitude)) * clear() ** 1.5; },
    get dark() { return sun.altitude < -7 && clear() > .5; },
  };
}
