// Live Liquid Glass, rendered in WebGL so it works in every browser
// (including Safari on iPhone and iPad, which can't refract page content
// with CSS). One full-screen layer draws all the glass on a page: optional
// glass lettering and any number of rounded "pills" that follow real DOM
// elements (buttons, links). Each frame the page's background is painted into
// a texture by a callback, and the shader bends it through the glass with a
// domed bevel, rainbow fringing, Fresnel reflections and two-light specular
// highlights. The glass wobbles gently, bulges and ripples under the pointer,
// and can be sent a shock wave with pulse().

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main(){ vUv = aPos * .5 + .5; vUv.y = 1. - vUv.y; gl_Position = vec4(aPos, 0., 1.); }`;

const MAX_RECTS = 8;
const FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uBg, uText;
uniform vec2 uView;
uniform vec4 uBgRect;
uniform vec4 uTextRect;
uniform float uTextR, uHasText;
uniform vec4 uRects[${MAX_RECTS}];
uniform vec4 uRectP[${MAX_RECTS}];
uniform int uRectN;
uniform float uTime, uPtrE, uPulseA, uPulseT, uMotion;
uniform vec2 uPtr, uPulseAt, uLight;

float sdRound(vec2 p, vec2 b, float r){
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
}

// x: surface height in px, y: coverage 0..1, z: shadow strength
vec3 shape(vec2 p){
  vec3 o = vec3(0.);
  if (uHasText > .5) {
    vec2 t = (p - uTextRect.xy) / uTextRect.zw;
    if (t.x > 0. && t.y > 0. && t.x < 1. && t.y < 1.) {
      vec4 s = texture2D(uText, t);
      o = vec3(s.g * uTextR, s.r, s.b);
    }
  }
  for (int i = 0; i < ${MAX_RECTS}; i++) {
    if (i >= uRectN) break;
    vec4 R = uRects[i], P = uRectP[i];
    float d = sdRound(p - R.xy, R.zw, P.x);
    float depth = clamp(-d / P.y, 0., 1.);
    float h = sqrt(1. - (1. - depth) * (1. - depth)) * P.y * P.z;
    float cov = clamp(.5 - d, 0., 1.) * P.z;
    float sh = d > 0. ? exp(-d / 9.) * P.z : 0.;
    o = vec3(max(o.x, h), max(o.y, cov), max(o.z, sh));
  }
  return o;
}

float liquid(vec2 p){
  float k = 1.;
  float d = distance(p, uPtr);
  k += uPtrE * (.1 * exp(-d * d / 3200.) + .025 * sin(d * .09 - uTime * 7.) * exp(-d / 120.));
  float pt = uTime - uPulseT;
  float pd = distance(p, uPulseAt);
  k += uPulseA * exp(-pt * 1.6) * .08 * sin(pd * .045 - pt * 13.) * step(0., pt);
  k += uMotion * .012 * sin(p.x * .021 + uTime * 1.15) * sin(p.y * .03 - uTime * .85 + p.x * .007);
  return k;
}
float H(vec2 p){ return shape(p).x * liquid(p); }

vec3 bg(vec2 p){ return texture2D(uBg, clamp((p - uBgRect.xy) / uBgRect.zw, vec2(.0005), vec2(.9995))).rgb; }

void main(){
  vec2 p = vUv * uView;
  vec3 s = shape(p);
  if (s.y < .004) {
    float sh = shape(p - vec2(0., 7.)).z;
    gl_FragColor = vec4(0., 0., 0., sh * .34);
    return;
  }
  float hL = H(p - vec2(1., 0.)), hR = H(p + vec2(1., 0.));
  float hU = H(p - vec2(0., 1.)), hD = H(p + vec2(0., 1.));
  vec3 n = normalize(vec3(-(hR - hL) * .5, -(hD - hU) * .5, 1.));
  float h = clamp(s.x / 20., 0., 1.);

  vec2 bend = n.xy * 33.;
  vec3 col;
  col.r = bg(p - bend).r;
  col.g = bg(p - bend * 1.09).g;
  col.b = bg(p - bend * 1.18).b;
  col = col * 1.12 + vec3(.035, .04, .05) * (.4 + .6 * h);

  float fres = pow(1. - n.z, 2.6);
  vec3 env = mix(vec3(.55, .62, .78), vec3(1.), clamp(-n.y * .6 + .5, 0., 1.));
  col = mix(col, env, fres * .55);

  vec3 V = vec3(0., 0., 1.);
  vec3 L1 = normalize(vec3(uLight, .85));
  vec3 L2 = normalize(vec3(-uLight * .9, .85));
  float sp1 = pow(max(dot(n, normalize(L1 + V)), 0.), 90.);
  float sp2 = pow(max(dot(n, normalize(L2 + V)), 0.), 60.);
  float broad = pow(max(dot(n, normalize(L1 + V)), 0.), 10.);
  col += sp1 * 1.4 + sp2 * .55 + vec3(.9, .95, 1.) * broad * .07;
  float rim = (1. - h) * smoothstep(.02, .3, s.y);
  col += rim * (.15 + .45 * max(dot(n.xy, normalize(uLight)), 0.)) * fres;

  gl_FragColor = vec4(col * s.y, s.y);
}`;

function distance(inside, w, h) {
  const INF = 1e9, d = new Float32Array(w * h), A = 1, B = 1.4142;
  for (let i = 0; i < w * h; i++) d[i] = inside[i] ? INF : 0;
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

// Builds the lettering texture: R coverage, G domed height (0..1), B outer glow for the shadow.
function textTexture(el, pad, scale) {
  const font = parseFloat(getComputedStyle(el).fontSize);
  const cssW = el.offsetWidth + font * pad * 2, cssH = el.offsetHeight + font * pad * 2;
  const W = Math.max(2, Math.round(cssW * scale)), Hh = Math.max(2, Math.round(cssH * scale));
  const m = document.createElement('canvas');
  m.width = W;
  m.height = Hh;
  const g = m.getContext('2d');
  const fs = font * scale;
  g.font = `${fs}px ${getComputedStyle(el).fontFamily}`;
  const text = el.textContent.trim();
  const chars = [...text];
  const widths = chars.map(ch => g.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0);
  const mt = g.measureText(text);
  const asc = mt.actualBoundingBoxAscent || fs * .72, desc = mt.actualBoundingBoxDescent || 0;
  let x = (W - total) / 2;
  const y = Hh / 2 + (asc - desc) / 2;
  g.fillStyle = '#fff';
  chars.forEach((ch, i) => {
    g.fillText(ch, x, y);
    x += widths[i];
  });
  const a = g.getImageData(0, 0, W, Hh).data;
  const inside = new Uint8Array(W * Hh), outside = new Uint8Array(W * Hh);
  for (let i = 0; i < W * Hh; i++) {
    inside[i] = a[i * 4 + 3] > 127 ? 1 : 0;
    outside[i] = 1 - inside[i];
  }
  const dIn = distance(inside, W, Hh), dOut = distance(outside, W, Hh);
  const R = fs * .06;   // just under half a pixel block, so every block keeps its bevel
  const hf = new Float32Array(W * Hh);
  for (let i = 0; i < W * Hh; i++) {
    const p = Math.min(1, dIn[i] / R);
    hf[i] = Math.sqrt(Math.max(0, 1 - (1 - p) * (1 - p)));
  }
  // Only a whisper of smoothing: it removes banding on curves but keeps the crisp, cut-crystal bevel.
  smoothField(hf, W, Hh, Math.max(1, Math.round(R * .1)), 2);
  const out = new Uint8Array(W * Hh * 4);
  for (let i = 0; i < W * Hh; i++) {
    out[i * 4] = a[i * 4 + 3];
    out[i * 4 + 1] = Math.round(Math.min(1, hf[i]) * 255);
    out[i * 4 + 2] = Math.round(Math.exp(-dOut[i] / (fs * .05)) * 255 * (1 - inside[i]));
    out[i * 4 + 3] = 255;
  }
  return { data: out, W, H: Hh, padPx: font * pad, R: R / scale, cssW, cssH };
}

// opts: { paintBackground(ctx, w, h), text: element or null, pills: [{ el, bezel }], zIndex }
export function createGlassLayer(opts) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = `position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:${opts.zIndex ?? 0}`;
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false })
    || canvas.getContext('experimental-webgl', { premultipliedAlpha: true, alpha: true });
  if (!gl) return null;
  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    return sh;
  };
  let prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  } catch (err) {
    console.warn('Liquid glass unavailable:', err);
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
  for (const n of ['uBg', 'uBgRect', 'uText', 'uView', 'uTextRect', 'uTextR', 'uHasText', 'uRects', 'uRectP', 'uRectN', 'uTime', 'uPtrE', 'uPulseA', 'uPulseT', 'uMotion', 'uPtr', 'uPulseAt', 'uLight']) U[n] = gl.getUniformLocation(prog, n);
  const tex = unit => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const bgTex = tex(0), textTex = tex(1);
  gl.uniform1i(U.uBg, 0);
  gl.uniform1i(U.uText, 1);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.enable(gl.SCISSOR_TEST);

  const bgCanvas = document.createElement('canvas');
  const bgc = bgCanvas.getContext('2d');
  let ratio = 1, bgScale = 1, text = null, fontReady = false;
  const pills = (opts.pills || []).slice(0, MAX_RECTS);

  function layout() {
    // Full screen resolution (up to 2x) so the glass and what it shows stay sharp.
    ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(innerWidth * ratio);
    canvas.height = Math.round(innerHeight * ratio);
    bgScale = ratio;
    if (opts.text && fontReady) {
      text = textTexture(opts.text, .28, ratio);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, textTex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, text.W, text.H, 0, gl.RGBA, gl.UNSIGNED_BYTE, text.data);
    }
  }

  let ptr = [-1e4, -1e4], ptrE = 0, light = [-.55, -.7], lastNear = -10, clock = 0;
  let pulse = { at: [-1e4, -1e4], t: -100, a: 0 };
  let boxes = [];
  addEventListener('pointermove', e => {
    ptr = [e.clientX, e.clientY];
    if (boxes.some(b => e.clientX > b[0] - 40 && e.clientX < b[2] + 40 && e.clientY > b[1] - 40 && e.clientY < b[3] + 40)) lastNear = clock;
    light = [-.55 + (e.clientX / innerWidth - .5), -.7 + (e.clientY / innerHeight - .5) * .9];
  });
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  layout();
  // The lettering is drawn once the page's font has arrived (or failed to).
  if (opts.text) {
    document.fonts.load(`16px ${getComputedStyle(opts.text).fontFamily}`).catch(() => {}).then(() => { fontReady = true; layout(); });
  }
  let pending;
  addEventListener('resize', () => {
    clearTimeout(pending);
    pending = setTimeout(layout, 100);
  });
  if (opts.text) opts.text.classList.add('glass-on');
  for (const p of pills) p.el.classList.add('glass-pill');

  const rects = new Float32Array(MAX_RECTS * 4), params = new Float32Array(MAX_RECTS * 4);

  return {
    canvas,
    pulse(x, y, strength) {
      pulse = { at: [x, y], t: clock, a: Math.min(1.6, strength) };
    },
    render(time, dt) {
      clock = time;
      const near = time - lastNear < .6;
      ptrE += ((near ? 1 : 0) - ptrE) * (1 - Math.exp(-(near ? 6 : 1.5) * dt));
      boxes = [];

      // Where is all the glass this frame?
      let n = 0;
      for (const p of pills) {
        const r = p.el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const cs = getComputedStyle(p.el);
        const alpha = parseFloat(cs.opacity);
        if (alpha < .01) continue;
        const radius = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, r.width / 2, r.height / 2);
        rects.set([r.left + r.width / 2, r.top + r.height / 2, r.width / 2, r.height / 2], n * 4);
        params.set([radius, Math.min(p.bezel ?? 18, r.height / 2, r.width / 2), alpha, 0], n * 4);
        boxes.push([r.left, r.top, r.right, r.bottom]);
        n++;
      }
      if (text) {
        const r = opts.text.getBoundingClientRect();
        const sx = r.width / opts.text.offsetWidth || 1, sy = r.height / opts.text.offsetHeight || 1;
        const x = r.left - text.padPx * sx, y = r.top - text.padPx * sy;
        gl.uniform4f(U.uTextRect, x, y, text.cssW * sx, text.cssH * sy);
        gl.uniform1f(U.uTextR, text.R * sx);
        boxes.push([x, y, x + text.cssW * sx, y + text.cssH * sy]);
      }
      gl.uniform1f(U.uHasText, text ? 1 : 0);
      gl.uniform4fv(U.uRects, rects);
      gl.uniform4fv(U.uRectP, params);
      gl.uniform1i(U.uRectN, n);

      gl.clearColor(0, 0, 0, 0);
      gl.disable(gl.SCISSOR_TEST);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (!boxes.length) return;

      // Copy only the patch of background behind the glass (plus room for the
      // bending), at full resolution, then only shade the area around the glass.
      let ux0 = Infinity, uy0 = Infinity, ux1 = -Infinity, uy1 = -Infinity;
      for (const [l, t, r, b] of boxes) {
        ux0 = Math.min(ux0, l); uy0 = Math.min(uy0, t); ux1 = Math.max(ux1, r); uy1 = Math.max(uy1, b);
      }
      ux0 = Math.max(0, Math.floor(ux0 - 80)); uy0 = Math.max(0, Math.floor(uy0 - 80));
      ux1 = Math.min(innerWidth, Math.ceil(ux1 + 80)); uy1 = Math.min(innerHeight, Math.ceil(uy1 + 80));
      if (ux1 <= ux0 || uy1 <= uy0) return;
      // Round the size up so the canvas isn't reallocated every time the glass moves a pixel.
      const bwNeed = Math.ceil((ux1 - ux0) * bgScale / 64) * 64, bhNeed = Math.ceil((uy1 - uy0) * bgScale / 64) * 64;
      if (bgCanvas.width !== bwNeed || bgCanvas.height !== bhNeed) {
        bgCanvas.width = bwNeed;
        bgCanvas.height = bhNeed;
      }
      bgc.setTransform(bgScale, 0, 0, bgScale, -ux0 * bgScale, -uy0 * bgScale);
      opts.paintBackground(bgc, innerWidth, innerHeight);
      gl.uniform4f(U.uBgRect, ux0, uy0, bgCanvas.width / bgScale, bgCanvas.height / bgScale);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, bgTex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bgCanvas);

      gl.uniform2f(U.uView, innerWidth, innerHeight);
      gl.uniform1f(U.uTime, time);
      gl.uniform1f(U.uMotion, still.matches ? 0 : 1);
      gl.uniform1f(U.uPtrE, still.matches ? 0 : ptrE);
      gl.uniform2f(U.uPtr, ptr[0], ptr[1]);
      gl.uniform2f(U.uPulseAt, pulse.at[0], pulse.at[1]);
      gl.uniform1f(U.uPulseT, pulse.t);
      gl.uniform1f(U.uPulseA, still.matches ? 0 : pulse.a);
      const drift = still.matches ? 0 : .12;
      gl.uniform2f(U.uLight, light[0] + Math.sin(time * .3) * drift, light[1] + Math.cos(time * .23) * drift);
      gl.enable(gl.SCISSOR_TEST);
      // Merge overlapping areas so no pixel is shaded (and blended) twice.
      const areas = boxes.map(([l, t, r, b]) => [l - 30, t - 30, r + 30, b + 30]);
      for (let i = 0; i < areas.length; i++) for (let j = i + 1; j < areas.length; j++) {
        const A = areas[i], B = areas[j];
        if (A[0] < B[2] && B[0] < A[2] && A[1] < B[3] && B[1] < A[3]) {
          areas[i] = [Math.min(A[0], B[0]), Math.min(A[1], B[1]), Math.max(A[2], B[2]), Math.max(A[3], B[3])];
          areas.splice(j, 1);
          i = -1;
          break;
        }
      }
      for (const [l, t, r, b] of areas) {
        const x0 = Math.max(0, Math.floor(l * ratio)), y1 = Math.min(canvas.height, Math.ceil(b * ratio));
        const x1 = Math.min(canvas.width, Math.ceil(r * ratio)), y0 = Math.max(0, Math.floor(t * ratio));
        if (x1 <= x0 || y1 <= y0) continue;
        gl.scissor(x0, canvas.height - y1, x1 - x0, y1 - y0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    },
  };
}
