// Everything falling or hanging between the camera and the hills: rain, hail, snow
// and fog, plus lightning in the clouds behind them. How much there is, how fast it
// falls and how far it slants all follow the weather's strength.

const tau = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const MAX_RAIN = 620, MAX_SNOW = 460;

export function createAir(before, sheet, still) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none';
  before.after(canvas);
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, area = 1, blank = true, drift = 0;
  function resize() {
    const ratio = Math.min(devicePixelRatio, 2);
    w = innerWidth;
    h = innerHeight;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    area = Math.max(.45, Math.min(1.5, w * h / 960000));
  }
  resize();
  addEventListener('resize', resize);

  // Depth z runs from 0, far off among the hills, to 1, just in front of the lens.
  const rain = Array.from({ length: MAX_RAIN * 1.5 }, () => ({ x: Math.random(), y: Math.random(), z: Math.random() ** 1.7, v: rand(.85, 1.15) }));
  const snow = Array.from({ length: MAX_SNOW * 1.5 }, () => ({ x: Math.random(), y: Math.random(), z: Math.random() ** 2.2, v: rand(.75, 1.25), p: rand(0, tau), s: rand(.5, 1.4) }));
  const flake = document.createElement('canvas');
  flake.width = flake.height = 32;
  const f = flake.getContext('2d'), soft = f.createRadialGradient(16, 16, 0, 16, 16, 16);
  soft.addColorStop(0, '#fff');
  soft.addColorStop(.45, 'rgba(255,255,255,.85)');
  soft.addColorStop(1, 'rgba(255,255,255,0)');
  f.fillStyle = soft;
  f.fillRect(0, 0, 32, 32);

  // Falling drops are drawn from soft streak pictures: faint at both ends and across, as a
  // camera's shutter smears them. Sharp and fine far off, wide and blurred close to the lens.
  function streak(width, soft) {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 128;
    const g = c.getContext('2d'), img = g.createImageData(16, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 16; x++) {
      const v = y / 127, across = Math.abs(x - 7.5) / 7.5;
      const along = Math.min(1, v / .7) ** 1.4 * Math.min(1, (1 - v) / .1);
      const body = Math.max(0, 1 - (across / width) ** 2) ** soft;
      const i = (y * 16 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = 255 * along * body;
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  const fine = streak(.8, 1), blurred = streak(1, 2.2);
  // Beyond the drops you can pick out, rain is a moving texture: tiles of hundreds of tiny ones.
  const TILE = 512;
  const curtain = document.createElement('canvas');
  curtain.width = curtain.height = TILE;
  const cg = curtain.getContext('2d');
  for (let i = 0; i < 620; i++) {
    const x = Math.random() * TILE, y = Math.random() * TILE, len = rand(14, 40);
    cg.globalAlpha = rand(.12, .6) * Math.random() ** .5;
    for (const oy of [0, -TILE]) cg.drawImage(fine, x, y + oy, rand(.8, 1.5), len);
  }
  cg.globalAlpha = 1;
  let fall = 0;
  function drawRain(k, wind, dt, time, light) {
    // Gusts: the rain thickens, thins and leans over a few seconds.
    const gust = .5 + .3 * Math.sin(time * .43) + .2 * Math.sin(time * 1.07 + 2), press = 1 + (gust - .5) * .5 * k;
    const speed = 560 + 900 * k, slant = wind * (.3 + .35 * k) * (.8 + .4 * gust) + .015;
    const angle = Math.atan(slant), dim = .42 + .58 * light;
    fall += speed * dt;
    ctx.save();
    ctx.rotate(angle);
    const reach = Math.abs(slant) * h + 40;
    for (const [size, pace, a] of [[.55, .42, .75], [.95, .75, .7]]) {
      const t = TILE * size, off = (fall * pace) % t;
      ctx.globalAlpha = Math.min(1, a * k ** .8 * press * dim);
      for (let x = -reach; x < w + reach; x += t) for (let y = off - t - reach; y < h + reach; y += t) ctx.drawImage(curtain, x, y, t, t);
    }
    ctx.restore();

    const count = Math.min(rain.length, rain.length * Math.min(1, area / 1.5) * (.07 + .93 * k ** 1.2) * Math.min(1, k * 14) * press);
    const ratio = Math.min(devicePixelRatio, 2), cos = Math.cos(angle) * ratio, sin = Math.sin(angle) * ratio;
    for (let i = 0; i < count; i++) {
      const d = rain[i], z = d.z, v = speed * d.v * (.55 + 1.5 * z);
      d.y += v * dt / h;
      d.x -= v * slant * dt / w;
      if (d.y > 1.25) { d.y = -.05 - Math.random() * .12; d.x = Math.random() * 1.3 - .15; }
      if (d.x > 1.15) d.x -= 1.3;
      if (d.x < -.15) d.x += 1.3;
      // Only the closest few are out of focus: big, fast and barely there.
      const close = Math.max(0, z - .72) / .28;
      const len = v * (.017 + .012 * k), wide = 1.2 + z * (.9 + 1 * k) + close * (3 + 5 * k);
      ctx.setTransform(cos, sin, -sin, cos, d.x * w * ratio, d.y * h * ratio);
      ctx.globalAlpha = (close ? .42 - .22 * close : .34 + .4 * z) * (.6 + .4 * k) * dim * d.v;
      ctx.drawImage(close ? blurred : fine, -wide / 2, -len, wide, len);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.globalAlpha = 1;
  }
  function drawHail(k, dt, light) {
    ctx.fillStyle = `rgba(240,246,255,${.35 + .5 * light})`;
    ctx.beginPath();
    for (let i = 0; i < 70 * area * k; i++) {
      const d = rain[rain.length - 1 - i];
      d.y += 1250 * (.5 + .6 * d.z) * dt / h;
      if (d.y > 1.03) { d.y = -.05; d.x = Math.random(); }
      const r = .9 + 1.8 * d.z;
      ctx.moveTo(d.x * w + r, d.y * h);
      ctx.arc(d.x * w, d.y * h, r, 0, tau);
    }
    ctx.fill();
  }
  function drawSnow(k, wind, dt, time, light) {
    const count = snow.length * Math.min(1, area / 1.5) * (.08 + .92 * k) * Math.min(1, k * 14);
    for (let i = 0; i < count; i++) {
      const d = snow[i], v = (32 + 95 * d.z) * d.v * (1 + .9 * Math.abs(wind));
      d.y += v * dt / h;
      d.x += (wind * (120 + 520 * d.z) + Math.sin(time * d.s + d.p) * (8 + 16 * d.z)) * dt / w;
      if (d.y > 1.03) { d.y = -.04; d.x = Math.random(); }
      if (d.x > 1.04) d.x -= 1.08;
      if (d.x < -.04) d.x += 1.08;
      const size = 2.2 + 8.5 * d.z ** 1.4;
      ctx.globalAlpha = (.5 + .4 * (1 - d.z)) * (.4 + .6 * light);
      ctx.drawImage(flake, d.x * w - size / 2, d.y * h - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }
  function drawFog(k, colour, dt, wind) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    const c = colour.join(',');
    g.addColorStop(0, `rgba(${c},${.5 * k})`);
    g.addColorStop(.55, `rgba(${c},${.72 * k})`);
    g.addColorStop(.86, `rgba(${c},${.95 * k})`);
    g.addColorStop(1, `rgba(${c},${.55 * k})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Banks of thicker fog rolling past the trees.
    drift += dt * (9 + 40 * Math.abs(wind)) * (wind < 0 ? -1 : 1);
    const img = sheet.fog(colour), sw = Math.round(Math.max(w * 1.3, 900)), sh = h * .5;
    for (const [y, speed, a] of [[.52, 1, .5], [.66, -.6, .6]]) {
      let x = Math.round(((drift * speed) % sw + sw) % sw) - sw;
      ctx.globalAlpha = Math.min(1, k * 1.2) * a;
      for (; x < w; x += sw) ctx.drawImage(img, x, h * y, sw, sh);
    }
    ctx.globalAlpha = 1;
  }

  // Lightning: a distant forked bolt and one soft double pulse, never a strobe.
  let strike = null, nextStrike = rand(2, 6);
  function fork(x, y, end, spread, width, out) {
    const pts = [[x, y]];
    while (y < end) {
      y += rand(9, 24);
      x += rand(-1, 1) * spread;
      pts.push([x, y]);
      if (width > .8 && Math.random() < .13) fork(x, y, Math.min(end, y + rand(40, 150)), spread * 1.35, width * .45, out);
    }
    out.push([pts, width]);
    return out;
  }
  return {
    canvas,
    // Drawn with the sky, so it lands behind the hills.
    lightning(sky, time, k, horizon) {
      if (k < .3 || still.matches) { strike = null; nextStrike = time + rand(2, 6); return; }
      if (time >= nextStrike) {
        const x = rand(.1, .9) * w;
        strike = { at: time, x, bolt: Math.random() < .65 ? fork(x, h * rand(.08, .2), horizon + 10, 9, 2.2, []) : null };
        nextStrike = time + rand(7, 20);
      }
      if (!strike) return;
      const t = time - strike.at;
      if (t > 1.1) { strike = null; return; }
      const glow = Math.max(Math.exp(-t * 9), t > .4 ? .7 * Math.exp(-(t - .4) * 6) : 0) * Math.min(1, t * 25 + .3);
      sky.save();
      const g = sky.createRadialGradient(strike.x, h * .2, 0, strike.x, h * .2, Math.max(w, h) * .8);
      g.addColorStop(0, `rgba(214,224,255,${.6 * glow})`);
      g.addColorStop(1, `rgba(150,170,235,${.12 * glow})`);
      sky.fillStyle = g;
      sky.fillRect(0, 0, w, h);
      if (strike.bolt) {
        sky.lineJoin = sky.lineCap = 'round';
        for (const [pts, width] of strike.bolt) {
          sky.beginPath();
          pts.forEach(([x, y], i) => i ? sky.lineTo(x, y) : sky.moveTo(x, y));
          sky.strokeStyle = `rgba(160,180,255,${.3 * glow})`;
          sky.lineWidth = width * 5;
          sky.stroke();
          sky.strokeStyle = `rgba(255,255,255,${glow})`;
          sky.lineWidth = width;
          sky.stroke();
        }
      }
      sky.restore();
    },
    draw(weather, time, dt, light, fogColour) {
      const { rain: r, snow: s, fog, hail, wind } = weather;
      const busy = r > .01 || s > .01 || fog > .01;
      if (!busy && blank) return;
      ctx.clearRect(0, 0, w, h);
      blank = !busy;
      if (!busy) return;
      const veil = Math.min(1, fog + .22 * r * r + .3 * s * s);
      if (veil > .01) drawFog(veil, fogColour, dt, wind);
      if (still.matches) return;   // no falling motion for people who asked for less
      if (r > .01) drawRain(r, -wind, dt, time, light);
      if (hail > .05) drawHail(hail, dt, light);
      if (s > .01) drawSnow(s, wind, dt, time, light);
    },
  };
}
