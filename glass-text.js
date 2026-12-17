// The NEO heading as live Liquid Glass. A WebGL shader looks through rounded,
// clear glass letters at the real sky canvas behind them, every frame: stars,
// auroras and explosions are bent by the glass. The letters have a domed
// bevel, a bright specular rim lit from two sides, rainbow fringing where the
// glass is steepest and a soft shadow. They wobble gently like liquid, bulge
// and ripple under the pointer, and shudder when a star explodes nearby.
// If WebGL isn't available the normal red heading stays.

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main(){ vUv = aPos * .5 + .5; vUv.y = 1. - vUv.y; gl_Position = vec4(aPos, 0., 1.); }`;

const FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uBg, uShape;
uniform vec2 uSize;          // canvas size in shape pixels
uniform float uR;            // bevel radius in shape pixels
uniform float uTime, uPtrE, uPulseA, uPulseT, uMotion;
uniform vec2 uPtr, uPulseAt, uLight;
uniform vec3 uSkyA, uSkyB;

float height(vec2 uv){
  float h = texture2D(uShape, uv).g;
  vec2 p = uv * uSize;
  float d = distance(p, uPtr);
  float k = 1.;
  // Pointer: a bulge right under it and rings spreading out.
  k += uPtrE * (.32 * exp(-d * d / (2. * uR * uR * 9.)) + .07 * sin(d * .09 - uTime * 7.) * exp(-d / (uR * 9.)));
  // A star exploding nearby sends a ripple through the glass.
  float pt = uTime - uPulseT;
  float pd = distance(p, uPulseAt);
  k += uPulseA * exp(-pt * 1.6) * .16 * sin(pd * .045 - pt * 13.) * step(0., pt);
  // Idle: a slow liquid wobble.
  k += uMotion * .045 * sin(p.x * .021 + uTime * 1.15) * sin(p.y * .03 - uTime * .85 + p.x * .007);
  return h * k;
}

vec3 sky(vec2 uv){
  vec4 t = texture2D(uBg, clamp(uv, vec2(.001), vec2(.999)));
  return mix(mix(uSkyA, uSkyB, clamp(uv.y, 0., 1.)), t.rgb, t.a);
}

void main(){
  vec4 s = texture2D(uShape, vUv);
  float cov = s.r;
  vec2 px = 1. / uSize;
  if (cov < .004) {
    // Outside the letters: a soft shadow a little below them.
    float sh = texture2D(uShape, vUv - vec2(0., uR * .9) * px).b;
    gl_FragColor = vec4(0., 0., 0., sh * .38);
    return;
  }
  vec2 e = px * 1.5;
  float hL = height(vUv - vec2(e.x, 0.)), hR = height(vUv + vec2(e.x, 0.));
  float hU = height(vUv - vec2(0., e.y)), hD = height(vUv + vec2(0., e.y));
  vec3 n = normalize(vec3(-(hR - hL) * uR / 3., -(hD - hU) * uR / 3., 1.));
  float h = height(vUv);

  // Refraction: steep edges bend the view hard, the flat top magnifies a little.
  vec2 bend = n.xy * uR * 2.8 * px;
  vec2 lens = (vUv - .5) * -.04 * h;
  vec3 col;
  col.r = sky(vUv - bend * 1.0 + lens).r;
  col.g = sky(vUv - bend * 1.09 + lens).g;
  col.b = sky(vUv - bend * 1.18 + lens).b;

  // Glass gathers a little light: brighten and lift the darks slightly.
  col = col * 1.1 + vec3(.02, .022, .03);

  // Fresnel: edges reflect a soft, cool environment.
  // Fresnel: edges reflect the surroundings. Upward-facing edges catch the sky's light,
  // downward-facing ones stay clear, which gives the letters their volume.
  float fres = pow(1. - n.z, 3.);
  float up = clamp(-n.y * .8 + .35, 0., 1.);
  vec3 env = mix(vec3(.1, .12, .18), vec3(.95, .97, 1.), up * up);
  col = mix(col, env, fres * (.25 + .5 * up));

  // Two lights, Apple style: a strong key from one side, a weaker kicker from the other.
  vec3 V = vec3(0., 0., 1.);
  vec3 L1 = normalize(vec3(uLight, .85));
  vec3 L2 = normalize(vec3(-uLight * .9, .85));
  float sp1 = pow(max(dot(n, normalize(L1 + V)), 0.), 90.);
  float sp2 = pow(max(dot(n, normalize(L2 + V)), 0.), 60.);
  float broad = pow(max(dot(n, normalize(L1 + V)), 0.), 10.);
  col += vec3(1.) * (sp1 * 1.4 + sp2 * .55) + vec3(.9, .95, 1.) * broad * .08;

  // A thin bright line right on the rim, strongest where it faces the key light.
  float rim = smoothstep(.0, .25, 1. - h) * smoothstep(.02, .3, cov);
  col += rim * (.18 + .5 * max(dot(n.xy, normalize(uLight)), 0.)) * fres;

  gl_FragColor = vec4(col * cov, cov);
}`;

// Two-pass chamfer distance transform: distance from every pixel to the nearest pixel outside `inside`.
function distance(inside, w, h) {
  const INF = 1e9, d = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) d[i] = inside[i] ? INF : 0;
  const A = 1, B = 1.4142;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!d[i]) continue;
    let v = d[i];
    if (x > 0) v = Math.min(v, d[i - 1] + A);
    if (y > 0) {
      v = Math.min(v, d[i - w] + A);
      if (x > 0) v = Math.min(v, d[i - w - 1] + B);
      if (x < w - 1) v = Math.min(v, d[i - w + 1] + B);
    }
    d[i] = v;
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x;
    if (!d[i]) continue;
    let v = d[i];
    if (x < w - 1) v = Math.min(v, d[i + 1] + A);
    if (y < h - 1) {
      v = Math.min(v, d[i + w] + A);
      if (x < w - 1) v = Math.min(v, d[i + w + 1] + B);
      if (x > 0) v = Math.min(v, d[i + w - 1] + B);
    }
    d[i] = v;
  }
  return d;
}

// Repeated box blur (close to a Gaussian), in place.
function smoothField(f, w, h, r, passes) {
  const tmp = new Float32Array(f.length), n = 2 * r + 1;
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let acc = 0;
      for (let x = -r; x <= r; x++) acc += f[row + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) {
        tmp[row + x] = acc / n;
        acc += f[row + Math.min(w - 1, x + r + 1)] - f[row + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) {
        f[y * w + x] = acc / n;
        acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
      }
    }
  }
}

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
}

export function createGlassText(heading, sky) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) return null;

  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    return sh;
  }
  let prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  } catch (err) {
    console.warn('Glass heading unavailable:', err);
    return null;
  }
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
  const U = {};
  for (const name of ['uBg', 'uShape', 'uSize', 'uR', 'uTime', 'uPtrE', 'uPulseA', 'uPulseT', 'uMotion', 'uPtr', 'uPulseAt', 'uLight', 'uSkyA', 'uSkyB']) U[name] = gl.getUniformLocation(prog, name);
  const makeTex = unit => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  };
  const bgTex = makeTex(0), shapeTex = makeTex(1);
  gl.uniform1i(U.uBg, 0);
  gl.uniform1i(U.uShape, 1);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const bg = document.createElement('canvas');
  const bgc = bg.getContext('2d');

  heading.append(canvas);
  heading.classList.add('glass-on');
  const pad = .28;   // extra room around the letters, in em, for shadow and bending
  let W = 0, H = 0, ratio = 1, R = 10, font = 100;

  function layout() {
    const cs = getComputedStyle(heading);
    font = parseFloat(cs.fontSize);
    const rect = heading.getBoundingClientRect();
    const cssW = heading.offsetWidth + font * pad * 2, cssH = heading.offsetHeight + font * pad * 2;
    ratio = Math.min(devicePixelRatio || 1, 1.75);
    W = Math.round(cssW * ratio);
    H = Math.round(cssH * ratio);
    canvas.width = W;
    canvas.height = H;
    canvas.style.cssText = `position:absolute;left:${-font * pad}px;top:${-font * pad}px;width:${cssW}px;height:${cssH}px;pointer-events:none`;
    bg.width = W;
    bg.height = H;
    gl.viewport(0, 0, W, H);

    // Draw the letters as a mask, with rounded joins so the glass has soft corners.
    const m = document.createElement('canvas');
    m.width = W;
    m.height = H;
    const g = m.getContext('2d');
    const fs = font * ratio;
    g.font = `700 ${fs}px Arial, Helvetica, sans-serif`;
    g.textBaseline = 'alphabetic';
    const text = heading.textContent.trim() || 'NEO';
    const spacing = fs * .04;
    const widths = [...text].map(ch => g.measureText(ch).width);
    const total = widths.reduce((a, b) => a + b, 0) + spacing * (text.length - 1);
    const metrics = g.measureText(text);
    const asc = metrics.actualBoundingBoxAscent, desc = metrics.actualBoundingBoxDescent;
    let x = (W - total) / 2;
    const y = H / 2 + (asc - desc) / 2;
    g.fillStyle = g.strokeStyle = '#fff';
    g.lineJoin = 'round';
    g.lineWidth = fs * .03;
    [...text].forEach((ch, i) => {
      g.fillText(ch, x, y);
      g.strokeText(ch, x, y);
      x += widths[i] + spacing;
    });
    const a = g.getImageData(0, 0, W, H).data;
    const inside = new Uint8Array(W * H), outside = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) {
      inside[i] = a[i * 4 + 3] > 127 ? 1 : 0;
      outside[i] = 1 - inside[i];
    }
    const dIn = distance(inside, W, H), dOut = distance(outside, W, H);
    R = fs * .075;
    const hf = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) {
      const p = Math.min(1, dIn[i] / R);
      hf[i] = Math.sqrt(Math.max(0, 1 - (1 - p) * (1 - p)));   // round, domed bevel
    }
    // Smooth the surface so it reads as poured liquid rather than cut facets.
    smoothField(hf, W, H, Math.max(1, Math.round(R * .45)), 3);
    const out = new Uint8Array(W * H * 4);
    for (let i = 0; i < W * H; i++) {
      out[i * 4] = a[i * 4 + 3];
      out[i * 4 + 1] = Math.round(Math.min(1, hf[i]) * 255);
      out[i * 4 + 2] = Math.round(Math.exp(-dOut[i] / (fs * .05)) * 255 * (1 - inside[i]));
      out[i * 4 + 3] = 255;
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, shapeTex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, out);
    gl.uniform2f(U.uSize, W, H);
    gl.uniform1f(U.uR, R);
  }

  // The page's sky gradient (it's CSS, not part of the sky canvas) at the top and bottom of the canvas.
  const stops = [[0, '#000000'], [.35, '#01020a'], [.62, '#050b1f'], [.8, '#0d1838'], [.92, '#1a2a56'], [1, '#22335f']];
  function skyAt(f) {
    for (let i = 1; i < stops.length; i++) {
      if (f <= stops[i][0]) {
        const [f0, c0] = stops[i - 1], [f1, c1] = stops[i];
        const t = (f - f0) / (f1 - f0), A = hexRgb(c0), B = hexRgb(c1);
        return A.map((v, k) => v + (B[k] - v) * t);
      }
    }
    return hexRgb(stops.at(-1)[1]);
  }

  let ptr = [-1e4, -1e4], ptrE = 0, light = [-.55, -.7], pulse = { at: [-1e4, -1e4], t: -100, a: 0 };
  let lastPtrMove = -10, clock = 0;
  addEventListener('pointermove', e => {
    const r = canvas.getBoundingClientRect();
    ptr = [(e.clientX - r.left) * ratio, (e.clientY - r.top) * ratio];
    const near = e.clientX > r.left - 40 && e.clientX < r.right + 40 && e.clientY > r.top - 40 && e.clientY < r.bottom + 40;
    if (near) lastPtrMove = clock;
    // The key light swings round to follow the pointer anywhere on the page, like tilting a phone.
    const cx = (e.clientX / innerWidth - .5) * 2, cy = (e.clientY / innerHeight - .5) * 2;
    light = [-.55 + cx * .5, -.7 + cy * .45];
  });

  layout();
  let pending;
  addEventListener('resize', () => {
    clearTimeout(pending);
    pending = setTimeout(layout, 100);
  });
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  return {
    // Ripple the glass from a point on screen (an explosion), with a strength of about 0..2.
    pulse(x, y, strength) {
      const r = canvas.getBoundingClientRect();
      const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
      const a = Math.min(1.6, strength) * Math.max(0, 1 - d / (innerWidth * .9));
      if (a < .05) return;
      pulse = { at: [(x - r.left) * ratio, (y - r.top) * ratio], t: clock, a };
    },
    render(time, dt) {
      clock = time;
      const near = clock - lastPtrMove < .6;
      ptrE += ((near ? 1 : 0) - ptrE) * (1 - Math.exp(-(near ? 6 : 1.5) * dt));
      const r = canvas.getBoundingClientRect();
      const sr = sky.width / innerWidth;
      bgc.clearRect(0, 0, W, H);
      bgc.drawImage(sky, r.left * sr, r.top * sr, r.width * sr, r.height * sr, 0, 0, W, H);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, bgTex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bg);
      gl.uniform3fv(U.uSkyA, skyAt(Math.max(0, r.top / innerHeight)));
      gl.uniform3fv(U.uSkyB, skyAt(Math.min(1, r.bottom / innerHeight)));
      gl.uniform1f(U.uTime, time);
      gl.uniform1f(U.uMotion, still.matches ? 0 : 1);
      gl.uniform1f(U.uPtrE, still.matches ? 0 : ptrE);
      gl.uniform2f(U.uPtr, ptr[0], ptr[1]);
      gl.uniform2f(U.uPulseAt, pulse.at[0], pulse.at[1]);
      gl.uniform1f(U.uPulseT, pulse.t);
      gl.uniform1f(U.uPulseA, still.matches ? 0 : pulse.a);
      const drift = still.matches ? 0 : .12;
      gl.uniform2f(U.uLight, light[0] + Math.sin(time * .3) * drift, light[1] + Math.cos(time * .23) * drift);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}
