// Liquid glass for the Tools page. The glass can only refract what it can
// see, so the page's atmosphere (a light shaft and mist that used to be CSS
// gradients) is painted into a canvas here, matching the CSS, and the tool
// buttons become real refracting glass drawn by the WebGL glass layer.
// Dialogs and their close buttons use the CSS glass material. If anything
// isn't supported, everything falls back to the CSS glass.

import { createGlassLayer } from '/glass-layer.js?v=20261217001736';
import { liquidGlass } from '/liquid-glass.js?v=20261217001736';

const atmosphere = document.querySelector('#atmosphere');
const dust = document.querySelector('#dust');
const buttons = [...document.querySelectorAll('.tools-actions button')];

for (const d of document.querySelectorAll('dialog')) liquidGlass(d, { bezel: 28, press: false, blur: 7, frost: 16, tint: 'rgba(8,13,24,.58)', strength: .8 });
for (const b of document.querySelectorAll('.dialog-head button')) liquidGlass(b, { bezel: 14 });

const SCALE = .5;
const sky = document.createElement('canvas');
const ctx = sky.getContext('2d');
const canConic = typeof ctx.createConicGradient === 'function';

// CSS linear-gradient(angle) as a canvas gradient over a w*h box.
function cssLinear(c, deg, w, h, stops) {
  const a = deg * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a);
  const len = Math.abs(w * dx) + Math.abs(h * dy);
  const g = c.createLinearGradient(w / 2 - dx * len / 2, h / 2 - dy * len / 2, w / 2 + dx * len / 2, h / 2 + dy * len / 2);
  for (const [f, col] of stops) g.addColorStop(f, col);
  return g;
}
// CSS radial-gradient(ellipse rx ry at cx cy) filled over a w*h box.
function cssEllipse(c, w, h, cx, cy, rx, ry, stops) {
  c.save();
  c.translate(cx, cy);
  c.scale(1, ry / rx);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
  for (const [f, col] of stops) g.addColorStop(f, col);
  c.fillStyle = g;
  c.fillRect(-cx, -cy * rx / ry, w, h * rx / ry);
  c.restore();
}
const ease = p => p < .5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
const swing = (t, period) => ease(1 - Math.abs((t / period) % 2 - 1));   // CSS "ease-in-out infinite alternate"

const layer = document.createElement('canvas');
const lc = layer.getContext('2d');

function paintAtmosphere(t) {
  const w = sky.width, h = sky.height;
  // Base: a cool glow at the left over a dark diagonal gradient.
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = cssLinear(ctx, 120, w, h, [[0, '#131520'], [.8, '#050711'], [1, '#050711']]);
  ctx.fillRect(0, 0, w, h);
  cssEllipse(ctx, w, h, w * .21, h * .47, w * .76, h * .85, [[0, '#293446'], [.8, 'rgba(41,52,70,0)'], [1, 'rgba(41,52,70,0)']]);

  // The light shaft (the CSS ::before): a box 8% bigger on every side, slowly
  // turning and growing about a point near the top left, faded out downwards.
  const p = swing(t, 15);
  const bw = w * 1.16, bh = h * 1.16, ox = -w * .08, oy = -h * .08;
  layer.width = w;
  layer.height = h;
  lc.save();
  const px = ox + bw * .23, py = oy;
  lc.translate(px, py);
  lc.rotate(6 * p * Math.PI / 180);
  lc.scale(1 + .08 * p, 1 + .08 * p);
  lc.translate(-px + ox, -py + oy);
  cssEllipse(lc, bw, bh, bw * .23, bh * .04, bw * .24, bh * .52, [[0, 'rgba(255,246,236,.93)'], [.34, 'rgba(245,220,215,.33)'], [.85, 'rgba(245,220,215,0)'], [1, 'rgba(245,220,215,0)']]);
  const cg = lc.createConicGradient(0, bw * .22, bh * .01);
  for (const [deg, col] of [[0, 'rgba(0,0,0,0)'], [22, 'rgba(0,0,0,0)'], [32, 'rgba(231,221,255,.08)'], [40, 'rgba(221,215,255,.25)'], [53, 'rgba(248,239,255,.21)'], [70, 'rgba(255,250,250,.28)'], [81, 'rgba(255,229,219,.21)'], [98, 'rgba(233,223,247,.07)'], [115, 'rgba(0,0,0,0)'], [360, 'rgba(0,0,0,0)']]) cg.addColorStop(deg / 360, col);
  lc.fillStyle = cg;
  lc.fillRect(0, 0, bw, bh);
  // mask-image: linear-gradient(black 10%, transparent 91%)
  lc.globalCompositeOperation = 'destination-in';
  const m = lc.createLinearGradient(0, 0, 0, bh);
  m.addColorStop(.1, '#000');
  m.addColorStop(.91, 'rgba(0,0,0,0)');
  lc.fillStyle = m;
  lc.fillRect(0, 0, bw, bh);
  lc.restore();
  ctx.globalAlpha = 1 - .28 * p;
  ctx.drawImage(layer, 0, 0);

  // Mist along the bottom (the CSS ::after), drifting.
  const q = swing(t, 12);
  ctx.globalAlpha = 1 - .45 * q;
  const mx = -w * .08, my = -h * .08, mw = w * 1.16, mh = h * 1.16;
  const ox2 = mx + mw * .23, oy2 = my;   // transform-origin: 23% 0
  ctx.save();
  ctx.translate(ox2 + mw * .06 * q, oy2 - mh * .04 * q);
  ctx.scale(1 + .06 * q, 1 + .06 * q);
  ctx.translate(-ox2 + mx, -oy2 + my);
  cssEllipse(ctx, mw, mh, mw * .2, mh * .82, mw * .48, mh * .12, [[0, 'rgba(150,203,255,.27)'], [.9, 'rgba(150,203,255,0)'], [1, 'rgba(150,203,255,0)']]);
  cssEllipse(ctx, mw, mh, mw * .22, mh * .87, mw * .61, mh * .38, [[0, 'rgba(68,119,173,.27)'], [1, 'rgba(68,119,173,0)']]);
  ctx.restore();
  ctx.globalAlpha = 1;
}

let glass = null;
if (canConic && atmosphere && dust) {
  try {
    glass = createGlassLayer({
      pills: buttons.map(el => ({ el, bezel: 22 })),
      paintBackground(c, w, h) {
        c.drawImage(sky, 0, 0, w, h);
        c.drawImage(dust, 0, 0, w, h);
      },
    });
  } catch (err) {
    console.warn(err);
    glass = null;
  }
}

if (glass) {
  sky.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
  atmosphere.prepend(sky);
  atmosphere.classList.add('painted');
  atmosphere.after(glass.canvas);
  for (const b of buttons) liquidGlass(b, { bare: true });
  const size = () => {
    sky.width = Math.max(1, Math.round(innerWidth * SCALE));
    sky.height = Math.max(1, Math.round(innerHeight * SCALE));
  };
  size();
  addEventListener('resize', size);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let last = performance.now();
  const frame = now => {
    const t = now / 1000, dt = Math.min(.1, (now - last) / 1000);
    last = now;
    if (!document.hidden) {
      paintAtmosphere(still.matches ? 0 : t);
      glass.render(t, dt);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
} else {
  for (const b of buttons) liquidGlass(b, { bezel: 24 });
}
