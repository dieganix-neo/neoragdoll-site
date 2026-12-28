// Fly around a part of the city built from 1 metre blocks. How the file is made: city-src/README.md.
import { NAMES, ID, THIN, pictures } from '/city/blocks.js?v=20261228033018';

const $ = id => document.getElementById(id);
const canvas = $('view');
const gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' });
const say = text => { $('note').textContent = text; $('note').hidden = !text; };
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

// The homepage's skies (daylight.js) from the horizon up, with the light that goes with each
const TIMES = {
  Day: { sky: ['#cfe3ee', '#99caf2', '#65a9e8', '#317dd5'], sun: [1.2, 1.12, .97], air: [.46, .54, .67], at: [128, 46], night: 0 },
  Sunset: { sky: ['#fdbd84', '#e3b4a0', '#8a93bd', '#33568f'], sun: [1.7, .92, .5], air: [.46, .46, .62], at: [262, 14], night: .45 },
  Night: { sky: ['#22335f', '#152650', '#0a1536', '#03071a'], sun: [.16, .2, .34], air: [.075, .1, .2], at: [150, 48], night: 1 },
};
// Where to stand and look: x east, y up, z south, turn, tilt
const PLACES = {
  Flyover: [446, 36, 370, -64, -13],
  Underpass: [403, 14.6, 376, -44, 3],
  Church: [134, 32, 468, 32, -16],
  River: [545, 27, 330, -112, -14],
  Above: [384, 235, 622, 0, -46],
};
const TOUR = [[110, 66, 440, 62, -16], [215, 36, 394, 60, -10], [330, 33, 330, 56, -6], [450, 34, 253, 50, -6], [540, 50, 176, 80, -14], [655, 88, 230, 200, -26],
  [600, 64, 370, 262, -20], [482, 40, 428, 306, -10], [400, 37, 372, 316, -5], [300, 50, 285, 306, -12], [170, 92, 230, 230, -26], [70, 100, 360, 120, -28]];

const VERT = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in uvec2 q;
uniform mat4 view; uniform vec3 origin, eye, sunDir; uniform float shadowPass, rise;
out vec3 pos; out vec2 uv; out float ao; flat out int block; flat out int side;
void main() {
  int s = int(q.x >> 19u & 7u), a = s >> 1, b = int(q.y >> 6u & 255u);
  vec3 p = vec3(q.x & 63u, q.x >> 12u & 127u, q.x >> 6u & 63u);
  vec2 size = vec2((q.x >> 22u & 63u) + 1u, (q.y & 63u) + 1u);
  uint sh = q.y >> 14u;
  float c0 = float(sh & 3u), c1 = float(sh >> 2u & 3u), c2 = float(sh >> 4u & 3u), c3 = float(sh >> 6u & 3u);
  // The rectangle is cut along whichever diagonal keeps the corner shade even
  int k = gl_VertexID; bool flip = c0 + c3 > c1 + c2;
  ivec2 t = flip ? ivec2[](ivec2(1,0), ivec2(0,0), ivec2(1,1), ivec2(0,1))[k] : ivec2[](ivec2(0,0), ivec2(1,0), ivec2(0,1), ivec2(1,1))[k];
  vec2 c = vec2(t);
  ao = t.y == 0 ? (t.x == 0 ? c0 : c1) : (t.x == 0 ? c2 : c3);
  vec3 n = vec3(0); n[a] = (s & 1) == 1 ? -1. : 1.;
  p[a] += max(n[a], 0.);
  int u = a == 0 ? 2 : 0, v = a == 1 ? 2 : 1;
  p[u] += c.x * size.x; p[v] += c.y * size.y;
  uv = c * size;
  if ((b == ${ID.pole} || b == ${ID.signal}) && a != 1) p -= n * .36;
  if (b == ${ID.water}) p.y -= .3;
  pos = p + origin; pos.y -= rise;
  block = b; side = s;
  // Rectangles that face away are folded up here
  float facing = shadowPass > .5 ? dot(n, sunDir) : dot(n, eye - pos);
  gl_Position = facing <= 0. ? vec4(2, 2, 2, 1) : view * vec4(pos, 1);
}`;
const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler2DShadow;
uniform vec3 sky[4]; uniform vec3 eye, sunDir, sunCol, airCol; uniform float night, time;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 skyAt(float h) { h = max(h, 0.); return h < .12 ? mix(sky[0], sky[1], h / .12) : h < .4 ? mix(sky[1], sky[2], (h - .12) / .28) : mix(sky[2], sky[3], min((h - .4) / .6, 1.)); }
vec3 show(vec3 c) { return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
`;
const FRAG = COMMON + `
in vec3 pos; in vec2 uv; in float ao; flat in int block; flat in int side;
uniform sampler2DArray art; uniform sampler2DShadow shade; uniform sampler2D lamps; uniform mat4 sunView; uniform vec2 citySize;
out vec4 colour;
void main() {
  int a = side >> 1; vec3 n = vec3(0); n[a] = (side & 1) == 1 ? -1. : 1.;
  bool thin = block == ${ID.pole} || block == ${ID.signal} || block == ${ID.barrier};
  if ((block == ${ID.pole} || block == ${ID.signal}) && abs(fract(uv.x) - .5) > .14) { if (a != 1) discard; }
  if ((block == ${ID.pole} || block == ${ID.signal}) && a == 1 && abs(fract(uv.y) - .5) > .14) discard;
  vec4 t = texture(art, vec3(uv, float(block * 2 + (a == 1 ? 1 : 0))));
  if (thin && t.a < .5) discard;
  vec3 cell = floor(pos - n * .5);
  vec3 c = pow(t.rgb, vec3(2.2)) * (.95 + .1 * hash(cell.xz + cell.y * 7.));
  float d = distance(eye, pos);
  // Shadows land on whole pixels close by
  vec3 at = pos + n * .12;
  float fine = max(fwidth(pos.x), max(fwidth(pos.y), fwidth(pos.z)));
  if (fine < .06) at = (floor(at * 16.) + .5) / 16. + n * .04;
  vec4 s = sunView * vec4(at, 1); s.xyz = s.xyz * .5 + .5;
  float lit = max(dot(n, sunDir), 0.);
  if (lit > 0.) lit *= texture(shade, vec3(s.xy, s.z - .0012));
  float corner = .46 + .18 * ao;
  float up = n.y > .5 ? 1. : n.y < -.5 ? .5 : (a == 0 ? .8 : .72);
  vec3 light = sunCol * lit + airCol * up * corner;
  vec2 lamp = texture(lamps, (floor(at.xz * 2.) + .5) / 2. / citySize).rg;
  float reach = 1. - smoothstep(5., 11., abs(at.y - lamp.g * 255.));
  light += vec3(1.5, .95, .45) * lamp.r * lamp.r * reach * night * (.4 + .2 * ao) * max(up, .5);
  if (block == ${ID.water}) {
    vec3 v = normalize(pos - eye);
    vec2 w = floor(pos.xz * 4.) / 4.;
    float wave = sin(w.x * 1.7 + time * .9 + hash(w) * 3.) * sin(w.y * 1.3 - time * .7 + hash(w.yx) * 3.);
    float f = .12 + .68 * pow(1. - max(-v.y, 0.), 3.);
    c = mix(c * light, skyAt(abs(v.y) + wave * .06), f);
    c += sunCol * step(.93, wave) * lit * .18;
  } else {
    float glow = thin ? 0. : t.a, on = 0.;
    if (glow > .1) {
      float who = hash(cell.xz * 1.3 + floor(cell.y / 3.) * 17.);
      on = block == ${ID.lamp} || block == ${ID.shop} ? 1. : step(.56, who);
      vec3 warm = block == ${ID.lamp} ? vec3(1.6, 1.2, .7) : mix(vec3(1.25, .72, .28), vec3(1., .88, .62), hash(cell.zx));
      if (n.y == 0. && night < 1.) c = mix(c, skyAt(.25) * .7, .25 * glow);
      c = mix(c * light, warm, glow * on * smoothstep(.2, 1., night));
    } else c *= light;
    if (block == ${ID.signal} && a != 1 && fract(uv.y) > .68) c += vec3(.8, .06, .03);
  }
  vec3 v = (pos - eye) / d;
  float haze = 1. - exp(-pow(d / 1150., 1.6));
  colour = vec4(show(mix(c, skyAt(v.y * .6), haze)), 1);
}`;
const SKYV = `#version 300 es
out vec2 p; void main() { p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(p, 1, 1); }`;
const SKYF = COMMON + `
in vec2 p; uniform mat3 turn; uniform vec2 lens; out vec4 colour;
void main() {
  vec3 v = normalize(turn * vec3(p * lens, -1));
  vec3 c = skyAt(v.y);
  float s = dot(v, sunDir);
  vec3 disc = night > .9 ? vec3(.8, .85, 1.) : sunCol;
  c += disc * (step(night > .9 ? .9994 : .9988, s) * .9 + pow(max(s, 0.), 60.) * .12 * (1. - night * .6));
  if (night > .9 && v.y > .02) {
    vec2 g = vec2(atan(v.x, -v.z), asin(v.y)) * 110.; vec2 id = floor(g); float h = hash(id);
    vec2 o = abs(fract(g) - .5); if (h > .985 && max(o.x, o.y) < .09 + h * .04) c += vec3(.8, .85, 1.) * hash(id + 9.) * smoothstep(.02, .3, v.y);
  }
  if (v.y > .03) {                                 // square clouds, high up
    vec2 w = floor((eye.xz + v.xz * (520. - eye.y) / v.y) / 34. + vec2(time * .04, 0.));
    float n = hash(floor(w / 7.)) * .5 + hash(floor(w / 3.)) * .38 + hash(w) * .12;
    float k = step(.66, n) * smoothstep(.03, .16, v.y);
    c = mix(c, night > .9 ? sky[0] * 1.3 : mix(vec3(1), sunCol / 1.7, night), k * .62);
  }
  colour = vec4(show(c), 1);
}`;
const DEPTHF = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray;
in vec3 pos; in vec2 uv; in float ao; flat in int block; flat in int side; uniform sampler2DArray art;
void main() {
  bool post = block == ${ID.pole} || block == ${ID.signal};
  if (post && abs(fract(uv.x) - .5) > .14) discard;
  if (block == ${ID.barrier} && texture(art, vec3(uv, float(block * 2 + (side >> 1 == 1 ? 1 : 0)))).a < .5) discard;
}`;

function program(v, f) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
  }
  gl.linkProgram(p);
  const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const { name } = gl.getActiveUniform(p, i); u[name.replace('[0]', '')] = gl.getUniformLocation(p, name); }
  return { p, u };
}
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const linear = c => [1, 3, 5].map(i => (parseInt(c.slice(i, i + 2), 16) / 255) ** 2.2);
const rad = Math.PI / 180;

let size = [768, 640, 128], vox, chunks = [], now = 'Day', shadowDirty = true, lastShadow = 0, loaded = false;
const cam = { p: PLACES.Flyover.slice(0, 3), yaw: -64 * rad, pitch: -13 * rad };
let trip = null, tour = null;
let P_city, P_sky, P_depth, shadowTex, shadowFb, sunView, sunDir, artTex, lampTex;
const SHADOW = Math.min(4096, gl?.getParameter(gl.MAX_TEXTURE_SIZE) || 0);

function setup() {
  P_city = program(VERT, FRAG); P_sky = program(SKYV, SKYF); P_depth = program(VERT, DEPTHF);
  artTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, artTex);
  gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, 16, 16, NAMES.length * 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, pictures());
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
  if (sharp) gl.texParameterf(gl.TEXTURE_2D_ARRAY, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  shadowTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, shadowTex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW, SHADOW);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  shadowFb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowTex, 0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  lampTex = gl.createTexture(); lampMap(new Uint8Array(2), 1, 1);
}
function lampMap(data, w, h) {
  gl.bindTexture(gl.TEXTURE_2D, lampTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, w, h, 0, gl.RG, gl.UNSIGNED_BYTE, data);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
}
// A pool of light on the ground around every street lamp, and in the tunnels
function findLamps() {
  const [W, D, H] = size, out = new Uint8Array(W * D * 2), R = 11;
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) for (let y = 0; y < 40; y++) if (blockAt(x, y, z) === ID.lamp) {
    let g = y - 1; while (g > 0 && [ID.air, ID.pole].includes(blockAt(x, g, z))) g--;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const u = x + i, v = z + j, k = (v * W + u) * 2, l = 255 * (1 - Math.hypot(i, j) / R);
      if (u >= 0 && v >= 0 && u < W && v < D && l > out[k]) { out[k] = l; out[k + 1] = g + 1; }
    }
  }
  lampMap(out, W, D);
}
const blockAt = (x, y, z) => { const [W, D, H] = size; return !vox || x < 0 || y < 0 || z < 0 || x >= W || y >= H || z >= D ? 0 : vox[1 + y + (H + 2) * (x + 1 + (W + 2) * (z + 1))]; };

function drawChunks(prog, m, shadow) {
  gl.useProgram(prog.p);
  gl.uniformMatrix4fv(prog.u.view, false, m); gl.uniform1f(prog.u.shadowPass, shadow ? 1 : 0);
  gl.uniform3fv(prog.u.sunDir, sunDir); gl.uniform3fv(prog.u.eye, cam.p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, artTex); gl.uniform1i(prog.u.art, 0);
  let n = 0;
  for (const c of chunks) {
    if (!shadow && !visible(m, c)) continue;
    gl.uniform3f(prog.u.origin, c.x, 0, c.z); gl.uniform1f(prog.u.rise, shadow ? 0 : c.rise);
    gl.bindVertexArray(c.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, c.n); n += c.n;
  }
  return n;
}
function visible(m, c) {
  let l = 1, r = 1, b = 1, t = 1, w0 = 1;
  for (let i = 0; i < 8; i++) {
    const x = c.x + (i & 1) * 64, y = (i >> 1 & 1) * c.top, z = c.z + (i >> 2) * 64;
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], w = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cx > -w) l = 0; if (cx < w) r = 0; if (cy > -w) b = 0; if (cy < w) t = 0; if (w > 0) w0 = 0;
  }
  return !(l || r || b || t || w0);
}
function drawShadow() {
  const [az, el] = TIMES[now].at.map(v => v * rad);
  sunDir = [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)];
  // Look along the light at the middle of the map
  const f = sunDir, r = [Math.cos(az), 0, Math.sin(az)], u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
  if (u[1] < 0) for (let i = 0; i < 3; i++) u[i] *= -1;
  const [W, D] = size, mid = [W / 2, 30, D / 2]; let R = 0, T = 0;
  for (let i = 0; i < 8; i++) { const q = [(i & 1) * W - mid[0], (i >> 1 & 1) * 120 - mid[1], (i >> 2) * D - mid[2]]; R = Math.max(R, Math.abs(q[0] * r[0] + q[2] * r[2])); T = Math.max(T, Math.abs(q[0] * u[0] + q[1] * u[1] + q[2] * u[2])); }
  const Z = 700, dot = a => -(a[0] * mid[0] + a[1] * mid[1] + a[2] * mid[2]);
  sunView = new Float32Array([r[0] / R, u[0] / T, -f[0] / Z, 0, 0, u[1] / T, -f[1] / Z, 0, r[2] / R, u[2] / T, -f[2] / Z, 0, dot(r) / R, dot(u) / T, -dot(f) / Z, 1]);
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFb); gl.viewport(0, 0, SHADOW, SHADOW);
  gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
  drawChunks(P_depth, sunView, true);
  gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}
let scale = Math.min(devicePixelRatio || 1, 2);
function draw(t) {
  const w = Math.max(1, Math.round(innerWidth * scale)), h = Math.max(1, Math.round(innerHeight * scale));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  if (shadowDirty && (loaded || !sunDir || t - lastShadow > 400)) { drawShadow(); lastShadow = t; shadowDirty = false; }
  gl.viewport(0, 0, w, h);
  const T = TIMES[now], f = 1 / Math.tan((w > h ? 58 : 74) * rad / 2), near = .3, far = 2200, aspect = w / h;
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const R = [cy, 0, sy], F = [sy * cp, sp, -cy * cp], U = [-sy * sp, cp, cy * sp], e = cam.p, dot = a => -(a[0] * e[0] + a[1] * e[1] + a[2] * e[2]);
  const V = [R[0], U[0], -F[0], 0, R[1], U[1], -F[1], 0, R[2], U[2], -F[2], 0, dot(R), dot(U), -dot(F), 1];
  const m = mul([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0], V);
  const shared = u => {
    gl.uniform3fv(u.sky, T.sky.flatMap(linear)); gl.uniform3fv(u.eye, e); gl.uniform3fv(u.sunDir, sunDir);
    gl.uniform3fv(u.sunCol, T.sun); gl.uniform3fv(u.airCol, T.air); gl.uniform1f(u.night, T.night); gl.uniform1f(u.time, still ? 0 : t / 1000 % 3600);
  };
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
  gl.useProgram(P_city.p); shared(P_city.u);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, shadowTex); gl.uniform1i(P_city.u.shade, 1);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, lampTex); gl.uniform1i(P_city.u.lamps, 2);
  gl.uniformMatrix4fv(P_city.u.sunView, false, sunView); gl.uniform2f(P_city.u.citySize, size[0], size[1]);
  chunks.sort((a, b) => Math.hypot(a.x + 32 - e[0], a.z + 32 - e[2]) - Math.hypot(b.x + 32 - e[0], b.z + 32 - e[2]));
  const n = drawChunks(P_city, m, false);
  gl.useProgram(P_sky.p); shared(P_sky.u); gl.bindVertexArray(null);
  gl.uniformMatrix3fv(P_sky.u.turn, false, [...R, ...U, -F[0], -F[1], -F[2]]); gl.uniform2f(P_sky.u.lens, aspect / f, 1 / f);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  return n;
}

// --- Moving
const keys = new Set(), stick = [0, 0], lift = { up: 0, down: 0 };
const blocked = p => {                               // invisible walls: the edge of the model, and anything solid
  const [W, D] = size;
  if (p[0] < 1 || p[2] < 1 || p[0] > W - 1 || p[2] > D - 1 || p[1] < 1 || p[1] > 300) return true;
  for (const dx of [-.6, .6]) for (const dy of [-.6, .6]) for (const dz of [-.6, .6]) if (!THIN.includes(blockAt(Math.floor(p[0] + dx), Math.floor(p[1] + dy), Math.floor(p[2] + dz)))) return true;
  return false;
};
const turnTo = (a, b, k) => a + (((b - a) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI) * k;
function stop() { trip = tour = null; $('tour').setAttribute('aria-pressed', 'false'); }
function move(dt) {
  if (trip) {
    trip.k = Math.min(1, trip.k + dt / trip.time);
    const k = trip.k * trip.k * (3 - 2 * trip.k), arc = Math.sin(trip.k * Math.PI) * trip.arc;
    cam.p = trip.from.p.map((v, i) => v + (trip.to[i] - v) * k + (i === 1 ? arc : 0));
    cam.yaw = turnTo(trip.from.yaw, trip.to[3] * rad, k); cam.pitch = trip.from.pitch + (trip.to[4] * rad - trip.from.pitch) * k;
    if (trip.k === 1) trip = null;
    return;
  }
  if (tour) {
    tour.s += dt / 7.5;
    const n = TOUR.length, i = Math.floor(tour.s), k = tour.s - i, at = j => TOUR[((i + j) % n + n) % n];
    const curve = c => { const [a, b, d, e] = [-1, 0, 1, 2].map(j => at(j)[c]); return .5 * (2 * b + (d - a) * k + (2 * a - 5 * b + 4 * d - e) * k * k + (3 * b - a - 3 * d + e) * k * k * k); };
    cam.p = [curve(0), curve(1), curve(2)];
    cam.yaw = turnTo(at(0)[3] * rad, at(1)[3] * rad, k * k * (3 - 2 * k)); cam.pitch = curve(4) * rad;
    return;
  }
  const on = (...k) => k.some(x => keys.has(x)) ? 1 : 0;
  let r = stick[0] + on('KeyD') - on('KeyA'), f = -stick[1] + on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown'), u = lift.up - lift.down + on('Space', 'KeyE') - on('ShiftLeft', 'KeyQ');
  cam.yaw += (on('ArrowRight') - on('ArrowLeft')) * dt * 1.5;
  if (!r && !f && !u) return;
  const speed = (16 + Math.min(cam.p[1], 150) * .35) * dt, sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const go = [(f * sy * cp + r * cy) * speed, (f * sp + u) * speed, (-f * cy * cp + r * sy) * speed];
  const inside = blocked(cam.p);                     // already in something: let them out
  const steps = Math.ceil(Math.hypot(...go) / .5);
  for (let s = 0; s < steps; s++) for (let i = 0; i < 3; i++) { const p = [...cam.p]; p[i] += go[i] / steps; if (!blocked(p) || (inside && !outside(p))) cam.p = p; }
}
const outside = p => p[0] < 1 || p[2] < 1 || p[0] > size[0] - 1 || p[2] > size[1] - 1 || p[1] < 1 || p[1] > 300;
function flyTo(to) {
  stop();
  const d = Math.hypot(to[0] - cam.p[0], to[2] - cam.p[2]);
  if (still) { cam.p = to.slice(0, 3); cam.yaw = to[3] * rad; cam.pitch = to[4] * rad; return; }
  trip = { from: { p: [...cam.p], yaw: cam.yaw, pitch: cam.pitch }, to, k: 0, time: 1.2 + d / 260, arc: Math.min(d * .22, 70) };
}
let looking = null;
canvas.addEventListener('pointerdown', e => { if (looking !== null) return; looking = e.pointerId; canvas.setPointerCapture(e.pointerId); last = [e.clientX, e.clientY]; stop(); $('hint').hidden = true; });
let last = [0, 0];
canvas.addEventListener('pointermove', e => {
  if (e.pointerId !== looking) return;
  cam.yaw -= (e.clientX - last[0]) * .0042; cam.pitch = Math.max(-1.5, Math.min(1.5, cam.pitch + (e.clientY - last[1]) * .0042));
  last = [e.clientX, e.clientY];
});
for (const k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, e => { if (e.pointerId === looking) looking = null; });
canvas.addEventListener('wheel', e => { e.preventDefault(); stop(); const p = [...cam.p], k = -Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 100) * .12; p[0] += Math.sin(cam.yaw) * Math.cos(cam.pitch) * k; p[1] += Math.sin(cam.pitch) * k; p[2] -= Math.cos(cam.yaw) * Math.cos(cam.pitch) * k; if (!blocked(p)) cam.p = p; }, { passive: false });
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || !/^(Key[WASDQE]|Arrow|Space|ShiftLeft)/.test(e.code) || (e.code === 'Space' && e.target.closest?.('button,a'))) return;
  e.preventDefault(); keys.add(e.code); if (trip || tour) stop();
});
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());

const pad = $('stick'), knob = pad.firstElementChild; let held = null;
const push = e => { const b = pad.getBoundingClientRect(), R = b.width / 2, x = (e.clientX - b.x - R) / (R - 16), y = (e.clientY - b.y - R) / (R - 16), l = Math.max(1, Math.hypot(x, y)); stick[0] = x / l; stick[1] = y / l; knob.style.transform = `translate(${stick[0] * (R - 32)}px,${stick[1] * (R - 32)}px)`; };
pad.addEventListener('pointerdown', e => { held = e.pointerId; pad.setPointerCapture(held); stop(); $('hint').hidden = true; push(e); });
pad.addEventListener('pointermove', e => { if (e.pointerId === held) push(e); });
for (const k of ['pointerup', 'pointercancel']) pad.addEventListener(k, e => { if (e.pointerId === held) { held = null; stick[0] = stick[1] = 0; knob.style.transform = ''; } });
for (const k of ['up', 'down']) {
  $(k).addEventListener('pointerdown', e => { $(k).setPointerCapture(e.pointerId); stop(); lift[k] = 1; });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) $(k).addEventListener(n, () => { lift[k] = 0; });
}
addEventListener('contextmenu', e => { if (e.target.closest('#view,#stick,#up,#down')) e.preventDefault(); });

for (const [name, to] of Object.entries(PLACES)) { const b = document.createElement('button'); b.textContent = name; b.onclick = () => flyTo(to); $('places').append(b); }
const times = Object.keys(TIMES);
$('time').onclick = () => { now = times[(times.indexOf(now) + 1) % times.length]; $('time').textContent = now; shadowDirty = true; lastShadow = -1e9; };
$('tour').onclick = () => { const was = tour; stop(); if (!was) startTour(); };
function startTour() { tour = { s: 0 }; $('tour').setAttribute('aria-pressed', 'true'); }

// --- Start
let before = 0, slow = 0, frames = 0;
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min((t - before) / 1000, .1); before = t;
  if (gl.isContextLost()) return;
  move(dt);
  for (const c of chunks) if (c.rise) c.rise = c.rise < .05 ? 0 : c.rise * Math.exp(-dt * 5);
  // Sharpness gives way before smoothness does
  if (loaded && document.visibilityState === 'visible' && ++frames > 60) { slow = slow * .95 + (dt > .024 ? .05 : 0); if (slow > .6 && scale > 1) { scale = Math.max(1, scale - .25); slow = 0; } }
  draw(t);
}
function load() {
  say('Loading the map');
  const worker = new Worker('/city/mesh-worker.js?v=20261228033018', { type: 'module' });
  const fail = text => { say('The city did not load: ' + text + '. Try reloading the page.'); worker.terminate(); };
  worker.onerror = e => fail(e.message || 'the builder stopped');
  worker.onmessage = ({ data }) => {
    if (data.error) return fail(data.error);
    if (data.size) { size = data.size; say('Building'); return; }
    if (data.quads) {
      const vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data.quads, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribIPointer(0, 2, gl.UNSIGNED_INT, 0, 0); gl.vertexAttribDivisor(0, 1); gl.bindVertexArray(null);
      chunks.push({ x: data.cx, z: data.cz, top: data.top, n: data.quads.length / 2, vao, rise: still ? 0 : 40 }); shadowDirty = true;
      return;
    }
    vox = data.vox; loaded = true; shadowDirty = true; findLamps(); say(''); worker.terminate();
    canvas.dataset.quads = data.total;
  };
  worker.postMessage({ url: '/city/bow.bin?v=1', near: [384, 320] });
}
if (!gl) say('This browser cannot draw 3D here (it needs WebGL 2).');
else {
  setup(); load();
  const ask = new URLSearchParams(location.search);
  const time = times.find(t => t.toLowerCase() === ask.get('time')); if (time) { now = time; $('time').textContent = now; }
  const place = Object.keys(PLACES).find(p => p.toLowerCase() === ask.get('place'));
  if (place) { const to = PLACES[place]; cam.p = to.slice(0, 3); cam.yaw = to[3] * rad; cam.pitch = to[4] * rad; } else if (!still) startTour();
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); say('The 3D view was stopped by the device. Reload the page to start it again.'); });
  requestAnimationFrame(frame);
  window.city = { cam, draw, stop, blockAt, chunks, get scale() { return scale; } };
}
