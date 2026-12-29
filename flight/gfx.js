// The drawing machine: programs, light by the hour, shadows, and turning light into a picture.
import * as S from '/flight/shaders.js?v=20261229164841';
import { noise as smooth } from '/flight/land.js?v=20261229164841';
import { marks, leaves } from '/flight/pictures.js?v=20261229164841';
export const rad = Math.PI / 180, clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k;
export const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = v => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

// ---------------------------------------------------------------- how good it looks
export const LEVELS = {
  low: { sharpness: 1, smooth: 0, shadows: 0, trees: .2, far: 2200, clouds: .45, detail: 0, grass: 0, bloom: 0, shafts: 0, hills: 512 },
  medium: { sharpness: 1.25, smooth: 2, shadows: 1, trees: .6, far: 3600, clouds: .75, detail: 1, grass: 0, bloom: 1, shafts: 0, hills: 512 },
  high: { sharpness: 1.6, smooth: 4, shadows: 2, trees: 1, far: 5200, clouds: 1, detail: 2, grass: .5, bloom: 1, shafts: 1, hills: 1024 },
  ultra: { sharpness: 2, smooth: 4, shadows: 3, trees: 1.6, far: 7500, clouds: 1.35, detail: 3, grass: 1, bloom: 1, shafts: 1, hills: 1024 },
};
export const ORDER = ['low', 'medium', 'high', 'ultra'], SHADE = [0, 1024, 2048, 4096];

// ---------------------------------------------------------------- light by the height of the sun, in degrees
const HOURS = [ // sun height, top of the sky, horizon, glow round the sun, direct light, light from all round, exposure
  [-18, [.003, .006, .021], [.012, .024, .055], [0, 0, 0], [.075, .10, .17], [.030, .042, .075], 1.35],
  [-9, [.006, .014, .055], [.045, .055, .11], [.05, .03, .03], [.045, .06, .10], [.040, .052, .092], 1.3],
  [-4, [.035, .065, .20], [.36, .20, .17], [.75, .28, .10], [0, 0, 0], [.105, .105, .165], 1.15],
  [0, [.075, .15, .39], [.74, .42, .24], [1.7, .66, .20], [1.0, .36, .11], [.18, .18, .25], 1],
  [6, [.09, .21, .54], [.76, .56, .38], [1.25, .66, .28], [2.3, 1.2, .52], [.22, .25, .35], .9],
  [18, [.085, .23, .64], [.60, .68, .74], [.70, .52, .34], [2.6, 2.05, 1.42], [.25, .31, .43], .84],
  [60, [.06, .20, .62], [.45, .64, .86], [.36, .33, .26], [2.75, 2.5, 2.1], [.27, .35, .48], .82],
];
/** The sun and the light at an hour (0 to 24), as in late April in London. */
export function lightAt(hour) {
  const lat = 51.5 * rad, dec = 14 * rad, H = (hour - 13) * 15 * rad, up = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H), east = -Math.cos(dec) * Math.sin(H), north = Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(H);
  const sun = [east, up, -north], el = Math.asin(up) / rad, moon = unit([-.42, .62, .55]);
  let i = 0; while (i < HOURS.length - 2 && el > HOURS[i + 1][0]) i++; const a = HOURS[i], b = HOURS[i + 1], k = clamp((el - a[0]) / (b[0] - a[0])), at = j => a[j].map((v, n) => mix(v, b[j][n], k));
  const dir = el > -4 ? unit([sun[0], Math.max(sun[1], .035), sun[2]]) : moon;
  return { sun, moon, dir, el, top: at(1), horizon: at(2), glow: at(3), light: at(4), round: at(5), exposure: mix(a[6], b[6], k), night: clamp((3 - el) / 8), dark: clamp((-3 - el) / 7) };
}

/** Smooth noise that repeats: its slope (r, g), itself (b), and a finer one (a). */
function noiseTile(n) {
  const f = (x, y, p) => { let s = 0, a = .5; for (let o = 0; o < 5; o++) { const q = p << o, u = x * q, v = y * q, i = Math.floor(u), j = Math.floor(v), g = (c, d) => { const h = Math.sin(((c % q + q) % q) * 127.1 + ((d % q + q) % q) * 311.7 + q * 7.7) * 43758.5453, t = (h - Math.floor(h)) * 6.2832; return Math.cos(t) * (u - c) + Math.sin(t) * (v - d); }, e = t => t * t * t * (t * (t * 6 - 15) + 10), U = e(u - i), V = e(v - j); s += a * mix(mix(g(i, j), g(i + 1, j), U), mix(g(i, j + 1), g(i + 1, j + 1), U), V); a *= .5; } return s; };
  const a = new Float32Array(n * n), out = new Uint8Array(n * n * 4); let lo = 9, hi = -9;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = a[y * n + x] = f(x / n, y / n, 5); lo = Math.min(lo, v); hi = Math.max(hi, v); }
  for (let i = 0; i < n * n; i++) a[i] = (a[i] - lo) / (hi - lo);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * n + x) * 4, g = (i, j) => a[((y + j + n) % n) * n + (x + i + n) % n]; out[o] = clamp((g(1, 0) - g(-1, 0)) * 5 + .5) * 255; out[o + 1] = clamp((g(0, 1) - g(0, -1)) * 5 + .5) * 255; out[o + 2] = a[y * n + x] * 255; out[o + 3] = Math.random() * 255; }
  return { out, at: (u, v) => { u = (u - Math.floor(u)) * n - .5; v = (v - Math.floor(v)) * n - .5; const i = Math.floor(u), j = Math.floor(v), g = (p, q) => a[((q + n) % n) * n + (p + n) % n]; return mix(mix(g(i, j), g(i + 1, j), u - i), mix(g(i, j + 1), g(i + 1, j + 1), u - i), v - j); } };
}

const UNITS = { shadeA: 0, shadeB: 1, noise: 2, sunmap: 3, heights: 4, normals: 5, uses: 6, digits: 7, from: 8, bloom: 9, sides: 10, marks: 11, leaves: 12 };
export class Gfx {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' }) || canvas.getContext('webgl2'); if (!gl) throw new Error('no-webgl');
    this.canvas = canvas; this.float = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear'); this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.level = { ...LEVELS.medium }; this.scale = 1; this.empty = gl.createVertexArray(); this.light = lightAt(11); this.drift = [0, 0]; this.cover = .56; this.base = 1500; this.haze = 1 / 42000; this.time = 0;
    this.frames = [0, 1, 2].map(() => { const b = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, b); gl.bufferData(gl.UNIFORM_BUFFER, 96 * 4, gl.DYNAMIC_DRAW); return b; }); this.data = new Float32Array(96);
    const t = this.tile = noiseTile(256); this.noiseTex = this.texture({ data: t.out, w: 256, h: 256, mips: true, wrap: gl.REPEAT }); this.one = this.texture({ data: new Uint8Array([255, 255, 255, 255]), w: 1, h: 1 });
    this.programs = {}; this.begun = {}; this.quick = gl.getExtension('KHR_parallel_shader_compile'); this.shade = [{ half: 70, step: 0 }, { half: 850, step: 120 }]; this.land = [0, 0, 1, 0];
  }
  texture({ data = null, w, h, inside = this.gl.RGBA8, format = this.gl.RGBA, type = this.gl.UNSIGNED_BYTE, mips = false, wrap = this.gl.CLAMP_TO_EDGE, filter = this.gl.LINEAR }) {
    const gl = this.gl, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, inside, w, h, 0, format, type, data);
    if (mips) { gl.generateMipmap(gl.TEXTURE_2D); if (this.aniso) gl.texParameteri(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); return t;
  }
  buffer(data, target = this.gl.ARRAY_BUFFER, how = this.gl.STATIC_DRAW) { const gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, how); return b; }
  /** A program, made the first time it is needed at this shadow quality. */
  program(name, v, f) {
    const key = name + this.level.shadows + (this.level.detail | 0), had = this.programs[key]; if (had) return had;
    const gl = this.gl, { p, parts } = this.begin(key, v, f, this.level); delete this.begun[key]; for (const s of parts) if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(name + ': ' + gl.getShaderInfoLog(s));
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(name + ': ' + gl.getProgramInfoLog(p));
    const u = {}; gl.useProgram(p); for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const q = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[q] = gl.getUniformLocation(p, q); if (q in UNITS && u[q]) gl.uniform1i(u[q], UNITS[q]); }
    const at = gl.getUniformBlockIndex(p, 'Frame'); if (at < 1e6) gl.uniformBlockBinding(p, at, 0); return this.programs[key] = { p, u };
  }
  /** Hands a program to the graphics driver without waiting for it. */
  begin(key, v, f, L) {
    if (this.begun[key]) return this.begun[key]; const gl = this.gl, p = gl.createProgram(), cut = s => s.replace('precision highp float;', `#define SHADE ${L.shadows}\n#define DETAIL ${L.detail | 0}\nprecision highp float;`), parts = [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].map(([type, src]) => { const s = gl.createShader(type); gl.shaderSource(s, cut(src)); gl.compileShader(s); gl.attachShader(p, s); return s; });
    gl.linkProgram(p); return this.begun[key] = { p, parts };
  }
  has(L) { return S.PROGRAMS.every(([name]) => this.programs[name + L.shadows + (L.detail | 0)] || this.begun[name + L.shadows + (L.detail | 0)]?.done); }
  /** Gets every program of a level ready, one after the other and with the page still running. All at once can hang a graphics driver for so long that the browser stops it. */
  async warm(L = this.level) {
    const gl = this.gl, rest = ms => new Promise(r => setTimeout(r, ms)); for (const [name, v, f] of S.PROGRAMS) {
      const key = name + L.shadows + (L.detail | 0); if (this.programs[key] || gl.isContextLost()) continue; const q = this.begin(key, v, f, L);
      if (this.quick) { const from = performance.now(); while (!gl.isContextLost() && !gl.getProgramParameter(q.p, this.quick.COMPLETION_STATUS_KHR) && performance.now() - from < 20000) await rest(8); } else { gl.getProgramParameter(q.p, gl.LINK_STATUS); await rest(0); } q.done = true;
    }
  }
  use(name, v, f) { const q = this.program(name, v, f); this.gl.useProgram(q.p); return q.u; }
  bind(name, tex) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + UNITS[name]); gl.bindTexture(gl.TEXTURE_2D, tex); }

  // ---------- the canvas and the pictures behind it ----------
  size(w, h) {
    const gl = this.gl, L = this.level, W = Math.max(16, Math.round(w * this.scale)), H = Math.max(16, Math.round(h * this.scale)), dpr = Math.min(devicePixelRatio || 1, 2.5), CW = Math.round(w * dpr), CH = Math.round(h * dpr), key = [W, H, CW, CH, L.smooth, L.bloom, L.shadows].join();
    if (key === this.key) return; this.key = key; if (this.canvas.width !== CW || this.canvas.height !== CH) { this.canvas.width = CW; this.canvas.height = CH; }
    for (const d of this.made || []) d(); this.made = []; const made = this.made, keep = (o, kind) => { made.push(() => gl['delete' + kind](o)); return o; }; this.W = W; this.H = H;
    this.kind ??= this.float ? 0 : 2; const inside = [gl.R11F_G11F_B10F, gl.RGBA16F, gl.RGBA8][this.kind], worse = () => { this.kind++; this.float = this.kind < 2; this.key = ''; return this.size(w, h); }, target = (w, h) => { const tex = keep(this.texture(this.float ? { w, h, inside, format: this.kind ? gl.RGBA : gl.RGB, type: gl.HALF_FLOAT } : { w, h }), 'Texture'), fb = keep(gl.createFramebuffer(), 'Framebuffer'); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); return { tex, fb, w, h }; };
    this.flat = target(W, H); let ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; if (!ok && this.kind < 2) return worse();
    const n = L.smooth ? Math.min(L.smooth, (gl.getInternalformatParameter(gl.RENDERBUFFER, inside, gl.SAMPLES) || [0])[0] || 0) : 0;
    this.main = keep(gl.createFramebuffer(), 'Framebuffer'); gl.bindFramebuffer(gl.FRAMEBUFFER, this.main); this.multi = n > 0;
    const part = (format, spot) => { const r = keep(gl.createRenderbuffer(), 'Renderbuffer'); gl.bindRenderbuffer(gl.RENDERBUFFER, r); if (n) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, format, W, H); else gl.renderbufferStorage(gl.RENDERBUFFER, format, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, spot, gl.RENDERBUFFER, r); };
    if (n) part(inside, gl.COLOR_ATTACHMENT0); else gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.flat.tex, 0); part(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && this.kind < 2) return worse();
    this.chain = []; if (L.bloom && this.float) for (let i = 0, a = W, b = H; i < 5; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.chain.push(target(a, b)); }
    const size = SHADE[L.shadows]; this.shade.forEach((s, i) => { if (s.tex) { gl.deleteTexture(s.tex); gl.deleteFramebuffer(s.fb); } s.size = Math.max(1, i && size > 2048 ? 2048 : size); s.tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, s.tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, s.size, s.size);
      for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      s.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, s.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, s.tex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); s.m = new Float32Array(16); s.c = null; });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // ---------- one frame ----------
  /** cam: { p, right, up, ahead, fov }. scene.draw(kind, view) draws, kind 'view', 'near' or 'far' (shadows). focus: where shadows matter most. */
  render(cam, scene, focus) {
    const gl = this.gl, L = this.light, { W, H } = this; if (gl.isContextLost() || !W) return;
    this.bind('noise', this.noiseTex); this.bind('marks', this.marks ||= marks(this)); this.bind('leaves', this.leaves ||= leaves(this)); this.bind('sunmap', scene.sunmap || this.one);
    const { p: e, right: R, up: U, ahead: F } = cam, f = 1 / Math.tan(cam.fov / 2), aspect = W / H, near = cam.near || .5, far = 90000, d = a => -dot(a, e), tall = aspect < 1 ? f : f * 1; this.lens = [aspect / tall, 1 / tall];
    const view = this.view = mul([tall / aspect, 0, 0, 0, 0, tall, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0], [R[0], U[0], -F[0], 0, R[1], U[1], -F[1], 0, R[2], U[2], -F[2], 0, d(R), d(U), -d(F), 1]);
    this.turn = new Float32Array([...R, ...U, -F[0], -F[1], -F[2]]); this.eye = e; const turn = this.turn;
    // Shadows, looking from the sun: a sharp square round the plane and a wide one ahead of it
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.depthMask(true);
    if (this.level.shadows) this.shade.forEach((s, i) => {
      const D = L.dir, r = unit(cross([0, 1, 0], D)), u = cross(D, r), fwd = i ? s.half * .7 : 0, len = Math.hypot(F[0], F[2]) || 1; s.half = i ? 850 : focus.size; const c = i ? [e[0] + F[0] / len * fwd, 0, e[2] + F[2] / len * fwd] : focus.p;
      if (i) { const g = scene.height(c[0], c[2]); c[1] = g; if (s.c && s.sun === L.dir.join() && Math.hypot(c[0] - s.c[0], c[2] - s.c[2]) < s.step && this.time - s.t < 3 && !scene.fresh) return; s.c = c; s.t = this.time; s.sun = L.dir.join(); }
      const cell = 2 * s.half / s.size, snap = v => Math.round(v / cell) * cell, Q = s.half, Z = 6000, dr = snap(dot(r, c)), du = snap(dot(u, c)), df = dot(D, c);
      s.m = new Float32Array([r[0] / Q, u[0] / Q, -D[0] / Z, 0, r[1] / Q, u[1] / Q, -D[1] / Z, 0, r[2] / Q, u[2] / Q, -D[2] / Z, 0, -dr / Q, -du / Q, df / Z, 1]);
      this.bind('shadeA', null); this.bind('shadeB', null); this.frame(i + 1, s.m); gl.bindFramebuffer(gl.FRAMEBUFFER, s.fb); gl.viewport(0, 0, s.size, s.size); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4); scene.draw(i ? 'far' : 'near', s.m); gl.disable(gl.POLYGON_OFFSET_FILL);
    });
    scene.fresh = false; this.bind('shadeA', this.shade[0].tex); this.bind('shadeB', this.shade[1].tex);
    this.frame(0, view); gl.bindFramebuffer(gl.FRAMEBUFFER, this.main); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    scene.draw('view', view);
    { const u = this.use('sky', S.skyV, S.skyF); gl.bindVertexArray(this.empty); gl.uniformMatrix3fv(u.turn, false, turn); gl.uniform1f(u.aurora, this.aurora ?? 1); gl.depthMask(false); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); scene.over(view, turn); gl.disable(gl.BLEND); gl.depthMask(true);
    // Picture
    if (this.multi) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.main); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.flat.fb); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); }
    gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.empty);
    if (this.chain.length) {
      let u = this.use('down', S.skyV, S.downF), from = this.flat; this.chain.forEach((t, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, t.w, t.h); this.bind('from', from.tex); gl.uniform2f(u.px, .5 / from.w * 1.5, .5 / from.h * 1.5); gl.uniform1f(u.first, i ? 0 : 1); gl.drawArrays(gl.TRIANGLES, 0, 3); from = t; });
      u = this.use('up', S.skyV, S.upF); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = this.chain.length - 1; i > 0; i--) { const a = this.chain[i], b = this.chain[i - 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb); gl.viewport(0, 0, b.w, b.h); this.bind('from', a.tex); gl.uniform2f(u.px, 1 / a.w, 1 / a.h); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.disable(gl.BLEND);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); const u = this.use('finish', S.skyV, S.finishF); this.bind('from', this.flat.tex); this.bind('bloom', this.chain[0]?.tex || this.one);
    const s = L.sun, x = dot(s, R), y = dot(s, U), z = dot(s, F); gl.uniform4f(u.sunAt, z > .05 ? x / z / this.lens[0] * .5 + .5 : 0, z > .05 ? y / z / this.lens[1] * .5 + .5 : 0, this.level.shafts && s[1] > -.02 ? clamp((z - .45) * 2.2) * clamp((L.el + 1.5) / 3) : 0, 0);
    gl.uniform2f(u.px, 1 / W, 1 / H); gl.uniform1f(u.bloomOn, this.chain.length ? 1 : 0); gl.uniform1f(u.exposure, L.exposure * 1.05); gl.uniform1f(u.sharp, this.level.crisp ?? 1); gl.uniform1f(u.raw, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); this.bind('from', this.one); this.bind('bloom', this.one);
  }
  frame(i, view) {
    const d = this.data, L = this.light, gl = this.gl, v = (at, a, w) => { d[at * 4] = a[0]; d[at * 4 + 1] = a[1]; d[at * 4 + 2] = a[2]; d[at * 4 + 3] = w; };
    d.set(view, 0); d.set(this.shade[0].m || view, 16); d.set(this.shade[1].m || view, 32); v(12, this.eye, this.time); v(13, L.dir, L.night); v(14, L.light, 0); v(15, L.round, this.cover); v(16, L.top, this.base); v(17, L.horizon, this.haze); v(18, L.glow, 0);
    d.set(this.land, 76); d.set([this.drift[0], this.drift[1], 0, 0], 80); d.set([this.lens[0], this.lens[1], this.H / 2 / this.lens[1], this.scale], 84); v(22, L.sun, 0); v(23, L.moon, 0);
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.frames[i]); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, d); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.frames[i]);
  }
}
export { smooth };
