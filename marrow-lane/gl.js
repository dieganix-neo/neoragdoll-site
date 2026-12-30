// Draws like a 1997 console: few dots, corners that jump, pictures that bend, 5 bits a colour.
export const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
export const ident = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
export const move = (x, y, z) => { const m = ident(); m[12] = x; m[13] = y; m[14] = z; return m; };
export const size = (x, y = x, z = x) => { const m = ident(); m[0] = x; m[5] = y; m[10] = z; return m; };
export const turnX = a => { const m = ident(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; };
export const turnY = a => { const m = ident(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; };
export const turnZ = a => { const m = ident(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; };
export const chain = (...m) => m.reduce(mul);
const lens = (fov, aspect, near, far) => { const f = 1 / Math.tan(fov / 2), m = new Float32Array(16); m[0] = f / aspect; m[5] = f; m[10] = (far + near) / (near - far); m[11] = -1; m[14] = 2 * far * near / (near - far); return m; };

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec2 aUV; layout(location=2) in vec4 aKind; layout(location=3) in vec4 aNormal; layout(location=4) in vec4 aTint; layout(location=5) in vec4 aDim; layout(location=6) in vec4 aMain;
uniform mat4 uView, uModel; uniform vec2 uSnap; uniform float uBend, uMainOn, uDimOn; uniform float uFlick[8]; uniform vec3 uAdd;
out vec3 vUV; out vec3 vAt; out vec3 vLight; out vec3 vTint; flat out vec4 vNormal; flat out float vLayer;
void main() {
  vec4 at = uModel * vec4(aPos, 1.); vec4 p = uView * at; vAt = at.xyz;
  if (uSnap.x > 0. && p.w > .1) { vec2 q = p.xy / p.w; p.xy = floor(q * uSnap + .5) / uSnap * p.w; }
  float k = mix(1., max(p.w, 0.) + 1.2, uBend); vUV = vec3(aUV * k, k);
  float f = uFlick[int(aKind.y * 255. + .5)];
  vLight = uAdd + aDim.rgb * 2. * uDimOn * f + aMain.rgb * 2. * uMainOn * f; vTint = aTint.rgb;
  vNormal = vec4(mat3(uModel) * aNormal.xyz, aTint.a); vLayer = floor(aKind.x * 255. + .5); gl_Position = p;
}`;
const FS = `#version 300 es
precision highp float; precision highp sampler2DArray;
in vec3 vUV; in vec3 vAt; in vec3 vLight; in vec3 vTint; flat in vec4 vNormal; flat in float vLayer;
uniform sampler2DArray uTex; uniform vec3 uEye, uFace, uTorch, uLampAt, uLamp, uFog; uniform float uThick, uCone;
out vec4 colour;
void main() {
  vec4 t = texture(uTex, vec3(vUV.xy / vUV.z, vLayer)); vec3 to = vAt - uEye; float d = length(to); vec3 dir = to / max(d, .001), n = normalize(vNormal.xyz);
  vec3 light = vLight;
  float beam = smoothstep(uCone, mix(uCone, 1., .72), dot(dir, uFace)); light += uTorch * beam * (.45 + .55 * abs(dot(n, dir))) / (1. + d * d * .035);
  vec3 l = uLampAt - vAt; float ld = length(l); light += uLamp * pow(max(0., 1. - ld / 8.5), 2.) * (.4 + .6 * abs(dot(n, l / max(ld, .001))));
  light = mix(light, vec3(1.), vNormal.w); vec3 c = t.rgb * vTint * min(light, vec3(2.));
  colour = vec4(mix(uFog, c, exp(-d * uThick * mix(1., .55, vNormal.w))), 1.);
  if (t.a < .5) discard;
}`;
const POST_VS = `#version 300 es
out vec2 uv; void main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
const POST_FS = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D uSeen; uniform vec2 uRes; uniform float uTime, uFade, uDither, uGrain, uBright, uTear, uLids; uniform vec4 uFlash; out vec4 colour;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 at = uv; float row = floor(at.y * uRes.y); at.x += uTear * (h(vec2(floor(row / 6.), floor(uTime * 14.))) - .5) * .12 * step(.6, h(vec2(floor(row / 11.), floor(uTime * 9.))));
  vec3 c = texture(uSeen, at).rgb; if (uTear > 0.) c.r = mix(c.r, texture(uSeen, at + vec2(.012 * uTear, 0.)).r, .8);
  c = pow(max(c, 0.), vec3(1. / uBright)); float grey = dot(c, vec3(.3, .55, .15)); c = mix(vec3(grey), c, .88) * vec3(.98, 1.02, .95);
  vec2 q = uv - .5; c *= 1. - dot(q, q) * 1.1; vec2 px = floor(gl_FragCoord.xy); c += (h(px + floor(uTime * 20.)) - .5) * .05 * uGrain;
  c = mix(c, uFlash.rgb, uFlash.a) * uFade; float lid = smoothstep(uLids - .06, uLids + .02, abs(q.y) * 2.); if (uLids < 1.) c *= 1. - lid;
  int i = int(mod(px.x, 4.)) + int(mod(px.y, 4.)) * 4; float b[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
  if (uDither > 0.) c = floor(clamp(c, 0., 1.) * 31. + (b[i] + .5) / 16.) / 31.;
  colour = vec4(c, 1.);
}`;
const STRIDE = 40;
/** Collects four-cornered faces and turns them into bytes for the graphics card. */
export class Mesh {
  constructor() { this.q = []; }
  /** p: four corners in a ring, uv: four pairs, n: which way it looks */
  face(p, uv, n, layer, tint = [1, 1, 1], glow = 0, light = null) { this.q.push({ p, uv, n, layer, tint, glow, light }); return this; }
  bytes() {
    const buf = new ArrayBuffer(this.q.length * 6 * STRIDE), f = new Float32Array(buf), b = new Uint8Array(buf), s = new Int8Array(buf); let v = 0; const c = x => Math.max(0, Math.min(255, Math.round(x * 255)));
    for (const q of this.q) for (const i of [0, 1, 2, 0, 2, 3]) {
      const o = v * STRIDE, w = o / 4; f.set(q.p[i], w); f.set(q.uv[i], w + 3); b[o + 20] = q.layer; for (let k = 0; k < 3; k++) { s[o + 24 + k] = Math.round(q.n[k] * 127); b[o + 28 + k] = c(q.tint[k]); }
      b[o + 31] = c(q.glow); const l = q.light?.[i]; if (l) { b[o + 21] = l.f; for (let k = 0; k < 3; k++) { b[o + 32 + k] = c(l.e[k] / 2); b[o + 36 + k] = c(l.m[k] / 2); } } v++;
    }
    return { buf, count: v };
  }
}
export class Screen {
  constructor(canvas) {
    this.canvas = canvas; const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('no-webgl');
    this.world = this.program(VS, FS); this.post = this.program(POST_VS, POST_FS); this.empty = gl.createVertexArray(); this.res = [320, 240]; this.lines = 240; this.flick = new Float32Array(8).fill(1);
    this.look = { snap: 1, bend: 1, dither: 1, grain: 1, bright: 1.15 };
  }
  program(v, f) {
    const gl = this.gl, p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i), k = a.name.replace('[0]', ''); u[k] = gl.getUniformLocation(p, a.name); } return { p, u };
  }
  pictures({ data, size: n, count }) {
    const gl = this.gl, t = this.tex = gl.createTexture(); this.pics = { data, n }; gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, n, n, count, 0, gl.RGBA, gl.UNSIGNED_BYTE, data); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_NEAREST); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAX_LOD, 3);
  }
  /** Shows picture b wherever picture a was. */
  swap(a, b) { const gl = this.gl, { data, n } = this.pics, z = n * n * 4; gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, a, n, n, 1, gl.RGBA, gl.UNSIGNED_BYTE, data.subarray(b * z, (b + 1) * z)); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); }
  upload(mesh) {
    const gl = this.gl, { buf, count } = mesh.bytes(), vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
    [[3, gl.FLOAT, false, 0], [2, gl.FLOAT, false, 12], [4, gl.UNSIGNED_BYTE, true, 20], [4, gl.BYTE, true, 24], [4, gl.UNSIGNED_BYTE, true, 28], [4, gl.UNSIGNED_BYTE, true, 32], [4, gl.UNSIGNED_BYTE, true, 36]].forEach(([n, t, norm, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, norm, STRIDE, o); }); gl.bindVertexArray(null); return { vao, count };
  }
  fit(lines) {
    const c = this.canvas, aspect = Math.max(.45, Math.min(2.4, (c.clientWidth || 4) / (c.clientHeight || 3))), gl = this.gl; const h = aspect < 1 ? Math.round(lines * 1.35) : lines, w = Math.round(h * aspect / 2) * 2; if (this.res[0] === w && this.res[1] === h && this.fbo) return;
    this.res = [w, h]; c.width = w; c.height = h; gl.deleteFramebuffer(this.fbo || null); gl.deleteTexture(this.seen || null); gl.deleteRenderbuffer(this.depth || null); this.seen = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.seen); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.depth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); this.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.seen, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depth); gl.activeTexture(gl.TEXTURE0);
  }
  /** cam: eye [x,y,z], yaw, pitch, roll, fov */
  begin(cam, s) {
    const gl = this.gl, [w, h] = this.res, aspect = w / h, fov = aspect < 1 ? 2 * Math.atan(Math.tan(cam.fov / 2) / Math.max(.62, aspect)) : cam.fov; this.lens = lens(fov, aspect, .06, 90);
    this.view = chain(this.lens, turnZ(-(cam.roll || 0)), turnX(-cam.pitch), turnY(-cam.yaw), move(-cam.eye[0], -cam.eye[1], -cam.eye[2]));
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, w, h); gl.clearColor(...s.fog, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); const { p, u } = this.world; gl.useProgram(p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex); gl.uniform1i(u.uTex, 0);
    gl.uniform2f(u.uSnap, ...(this.look.snap ? [w / 2 / this.look.snap, h / 2 / this.look.snap] : [0, 0])); gl.uniform1f(u.uBend, this.look.bend); gl.uniform1f(u.uMainOn, s.main); gl.uniform1f(u.uDimOn, s.dim); gl.uniform1fv(u.uFlick, this.flick);
    gl.uniform3fv(u.uEye, cam.eye); gl.uniform3fv(u.uFace, s.face); gl.uniform3fv(u.uTorch, s.torch); gl.uniform1f(u.uCone, s.cone ?? .82); gl.uniform3fv(u.uLampAt, s.lampAt); gl.uniform3fv(u.uLamp, s.lamp); gl.uniform3fv(u.uFog, s.fog); gl.uniform1f(u.uThick, s.thick); this.base = s.base; this.eye = cam.eye; this.facing = [-Math.sin(cam.yaw), -Math.cos(cam.yaw)]; this.reach = s.reach ?? 46; gl.uniform3fv(u.uAdd, s.base); gl.uniformMatrix4fv(u.uView, false, this.view); gl.uniformMatrix4fv(u.uModel, false, ident());
  }
  /** The station, in blocks: only those near and in front. */
  blocks(list) { const gl = this.gl, [ex, , ez] = this.eye, [fx, fz] = this.facing; let n = 0; for (const b of list) { const dx = b.x - ex, dz = b.z - ez, d = Math.hypot(dx, dz); if (d > this.reach + 12 || (d > 14 && dx * fx + dz * fz < -12)) continue; gl.bindVertexArray(b.m.vao); gl.drawArrays(gl.TRIANGLES, 0, b.m.count); n++; } return n; }
  draw(m, at, light, view) { const gl = this.gl, u = this.world.u; gl.uniformMatrix4fv(u.uModel, false, at); gl.uniform3fv(u.uAdd, light || this.base); if (view) { gl.uniformMatrix4fv(u.uView, false, view); gl.uniform3f(u.uEye, 0, 0, 0); gl.uniform3f(u.uTorch, 0, 0, 0); } gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, 0, m.count); if (view) gl.uniformMatrix4fv(u.uView, false, this.view); }
  /** The hand with the torch goes in front of everything. */
  clearDepth() { this.gl.clear(this.gl.DEPTH_BUFFER_BIT); }
  end(o) {
    const gl = this.gl, { p, u } = this.post; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, ...this.res); gl.disable(gl.DEPTH_TEST); gl.useProgram(p); gl.bindVertexArray(this.empty); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.seen); gl.uniform1i(u.uSeen, 1); gl.uniform2f(u.uRes, ...this.res); gl.uniform1f(u.uTime, o.time % 100); gl.uniform1f(u.uFade, o.fade ?? 1); gl.uniform1f(u.uDither, this.look.dither); gl.uniform1f(u.uGrain, this.look.grain); gl.uniform1f(u.uBright, this.look.bright); gl.uniform1f(u.uTear, o.tear || 0); gl.uniform1f(u.uLids, o.lids ?? 1); gl.uniform4fv(u.uFlash, o.flash || [0, 0, 0, 0]); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.activeTexture(gl.TEXTURE0);
  }
}
