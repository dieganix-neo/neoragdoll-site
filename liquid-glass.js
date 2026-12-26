// Apple-style Liquid Glass for buttons, pills and dialogs.
//
// In Chromium browsers the element really refracts what's behind it: an SVG
// displacement map, generated for the element's exact size and corner radius,
// bends the backdrop near the edges like a thick convex lens, with a touch of
// colour fringing. Other browsers get a clear, lightly frosted version with the
// same highlights. On top of that: a specular rim that tracks the pointer, a
// soft glare, and a springy squish when pressed.

const supportsRefraction = (() => {
  const brands = navigator.userAgentData?.brands || [];
  return brands.some(b => /Chromium|Google Chrome|Microsoft Edge/.test(b.brand)) && CSS.supports('backdrop-filter', 'url(#a)');
})();

const css = `
.lg{isolation:isolate;background:var(--lg-tint,rgba(255,255,255,.045))!important;border:0!important;
  box-shadow:inset 0 0 0 .5px rgba(255,255,255,.28),inset 0 12px 20px -14px rgba(255,255,255,.45),inset 0 -12px 20px -14px rgba(255,255,255,.22),0 10px 30px rgba(0,0,0,.32),0 1px 2px rgba(0,0,0,.25)!important;
  -webkit-backdrop-filter:blur(var(--lg-blur,3px)) saturate(170%) brightness(1.06);backdrop-filter:blur(var(--lg-blur,3px)) saturate(170%) brightness(1.06);
  transition:scale .5s cubic-bezier(.25,1.9,.45,1),translate .5s cubic-bezier(.25,1.9,.45,1),box-shadow .3s;scale:var(--lg-sx,1) var(--lg-sy,1);translate:var(--lg-x,0) var(--lg-y,0)}
.lg.lg-refract{backdrop-filter:var(--lg-filter)!important;-webkit-backdrop-filter:var(--lg-filter)!important}
.lg.lg-painted{-webkit-backdrop-filter:none;backdrop-filter:none}
.lg::before,.lg::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:-1}
.lg::before{padding:1.2px;background:linear-gradient(var(--lg-a,135deg),rgba(255,255,255,.95),rgba(255,255,255,.18) 28%,rgba(255,255,255,0) 48%,rgba(255,255,255,.12) 72%,rgba(255,255,255,.7));
  -webkit-mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);opacity:.85;transition:opacity .3s}
.lg::after{background:radial-gradient(120% 90% at var(--lg-mx,30%) var(--lg-my,-10%),rgba(255,255,255,.2),rgba(255,255,255,.05) 40%,transparent 65%);opacity:.7;transition:opacity .3s}
.lg:hover::after,.lg.lg-on::after{opacity:1}
.lg.lg-on::before{opacity:1}
.lg.lg-on{box-shadow:inset 0 0 0 .5px rgba(255,255,255,.4),inset 0 12px 22px -12px rgba(255,255,255,.6),inset 0 -12px 22px -14px rgba(255,255,255,.3),0 14px 36px rgba(0,0,0,.36),0 0 24px rgba(255,255,255,.08)!important}
.lg-bare{transition:scale .5s cubic-bezier(.25,1.9,.45,1),translate .5s cubic-bezier(.25,1.9,.45,1);scale:var(--lg-sx,1) var(--lg-sy,1);translate:var(--lg-x,0) var(--lg-y,0)}
.glass-pill{background:transparent!important;border-color:transparent!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
.lg::before{-webkit-mask-composite:xor}
@media(prefers-reduced-motion:reduce){.lg,.lg-bare{transition:none}}
`;
document.head.append(Object.assign(document.createElement('style'), { textContent: css }));

let svg = null;
let nextId = 0;
function svgRoot() {
  if (svg) return svg;
  svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  document.body.append(svg);
  return svg;
}

// A displacement map for a rounded rectangle: zero in the flat middle, and a
// smooth inward pull across a bezel near the edge, strongest right at the rim.
const maps = new Map();   // the Tools cards are all the same size, so they share one map
function displacementMap(w, h, radius, bezel) {
  const key = [w, h, radius, bezel].join();
  if (maps.has(key)) return maps.get(key);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const img = g.createImageData(w, h);
  const hx = w / 2, hy = h / 2, R = Math.min(radius, hx, hy);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + .5 - hx, py = y + .5 - hy;
      const qx = Math.abs(px) - (hx - R), qy = Math.abs(py) - (hy - R);
      let nx, ny, sd;
      if (qx > 0 && qy > 0) {
        const l = Math.hypot(qx, qy) || 1;
        sd = l - R;
        nx = qx / l;
        ny = qy / l;
      } else {
        sd = Math.max(qx, qy) - R;
        if (qx > qy) { nx = 1; ny = 0; } else { nx = 0; ny = 1; }
      }
      nx *= Math.sign(px) || 1;
      ny *= Math.sign(py) || 1;
      const depth = -sd;                              // distance in from the edge
      const t = Math.max(0, Math.min(1, depth / bezel));
      const m = depth < 0 ? 0 : (1 - t) ** 2.2;       // convex lens profile
      const i = (y * w + x) * 4;
      img.data[i] = 128 - nx * m * 127;               // pull samples inward
      img.data[i + 1] = 128 - ny * m * 127;
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const url = c.toDataURL();
  if (maps.size > 20) maps.clear();   // sizes left over from resizing the window
  maps.set(key, url);
  return url;
}

function buildFilter(id, w, h, radius, opts) {
  const bezel = Math.max(8, Math.min(opts.bezel ?? 22, Math.min(w, h) / 2 - 1));
  const map = displacementMap(w, h, radius, bezel);
  const s = (opts.strength ?? 1) * bezel * 2.1;
  const blur = opts.blur ?? .7;
  let f = svgRoot().querySelector('#' + id);
  if (!f) {
    f = document.createElementNS('http://www.w3.org/2000/svg', 'filter');
    f.id = id;
    svgRoot().append(f);
  }
  f.setAttribute('x', '0');
  f.setAttribute('y', '0');
  f.setAttribute('width', w);
  f.setAttribute('height', h);
  f.setAttribute('filterUnits', 'userSpaceOnUse');
  f.setAttribute('color-interpolation-filters', 'sRGB');
  // One displacement per colour channel at slightly different strengths gives the chromatic edge.
  const chan = (name, scale, matrix) => `
    <feDisplacementMap in="blurred" in2="map" scale="${scale}" xChannelSelector="R" yChannelSelector="G" result="d${name}"/>
    <feColorMatrix in="d${name}" type="matrix" values="${matrix}" result="${name}"/>`;
  f.innerHTML = `
    <feImage href="${map}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>
    <feGaussianBlur in="SourceGraphic" stdDeviation="${blur}" result="blurred"/>
    ${chan('r', s, '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0')}
    ${chan('g', s * 1.05, '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0')}
    ${chan('b', s * 1.1, '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0')}
    <feBlend in="r" in2="g" mode="screen" result="rg"/>
    <feBlend in="rg" in2="b" mode="screen" result="rgb"/>
    <feColorMatrix in="rgb" type="saturate" values="${opts.saturate ?? 1.5}"/>`;
}

export function liquidGlass(el, opts = {}) {
  // bare: the glass itself is drawn elsewhere (in WebGL); only add the springy press behaviour.
  el.classList.add(opts.bare ? 'lg-bare' : 'lg');
  // painted: whatever is behind this glass already draws itself blurred there (motes.js), so there is no
  // backdrop filter, which is slow on many large panels over a moving background.
  if (opts.painted) el.classList.add('lg-painted', ...(supportsRefraction ? ['lg-lens'] : []));
  if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
  if (opts.tint) el.style.setProperty('--lg-tint', opts.tint);
  if (opts.frost != null) el.style.setProperty('--lg-blur', opts.frost + 'px');
  const id = 'lg-' + nextId++;
  let lastKey = '';

  function refresh() {
    if (!supportsRefraction || opts.painted) return;
    const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
    if (!w || !h) return;
    const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    const key = w + 'x' + h + 'r' + radius;
    if (key === lastKey) return;
    lastKey = key;
    buildFilter(id, w, h, radius, opts);
    el.style.setProperty('--lg-filter', `url(#${id})`);
    el.classList.add('lg-refract');
  }
  if (!opts.bare && !opts.painted) {
    refresh();
    new ResizeObserver(refresh).observe(el);
  }

  // Pointer: glare follows the pointer and the rim light turns to face it.
  el.addEventListener('pointermove', e => {
    const r = el.getBoundingClientRect();
    const mx = (e.clientX - r.left) / r.width, my = (e.clientY - r.top) / r.height;
    el.style.setProperty('--lg-mx', mx * 100 + '%');
    el.style.setProperty('--lg-my', my * 100 + '%');
    el.style.setProperty('--lg-a', Math.atan2(my - .5, mx - .5) * 180 / Math.PI + 90 + 'deg');
    if (pressed && opts.press !== false) {
      // Rubber-band: the glass stretches a little after a dragging finger.
      el.style.setProperty('--lg-x', (mx - .5) * Math.min(10, r.width * .03) + 'px');
      el.style.setProperty('--lg-y', (my - .5) * Math.min(6, r.height * .08) + 'px');
    }
  });
  el.addEventListener('pointerenter', () => el.classList.add('lg-on'));
  el.addEventListener('pointerleave', () => {
    el.classList.remove('lg-on');
    el.style.removeProperty('--lg-a');
    release();
  });
  let pressed = false;
  function release() {
    if (!pressed) return;
    pressed = false;
    // Spring back past the resting size and settle (the overshoot is in the easing curve).
    el.style.setProperty('--lg-sx', '1');
    el.style.setProperty('--lg-sy', '1');
    el.style.setProperty('--lg-x', '0px');
    el.style.setProperty('--lg-y', '0px');
  }
  if (opts.press !== false) {
    el.addEventListener('pointerdown', () => {
      pressed = true;
      el.classList.add('lg-on');
      el.style.setProperty('--lg-sx', '1.06');
      el.style.setProperty('--lg-sy', '1.03');
    });
    addEventListener('pointerup', release);
    addEventListener('pointercancel', release);
  }
  return { refresh };
}

export const glassRefracts = supportsRefraction;
