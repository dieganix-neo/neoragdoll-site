// Rain, snow and lightning, drawn round the eye.
import { HEAD, FRAME } from '/flight/shaders.js?v=20261230020032';
const fallV = HEAD + FRAME + `uniform vec3 fall, rel; uniform float size, far; out float k;
float h1(float n) { return fract(sin(n * 91.345) * 47453.545); }
void main() { float i = float(gl_VertexID / 6); int c = gl_VertexID % 6; vec3 s = vec3(h1(i), h1(i + .37), h1(i + .71)); vec3 p = (fract(s + (fall - eye) / size) - .5) * size; float d = length(p); vec3 a = p + eye, b = a - rel * far; vec3 side = normalize(cross(b - a, p)) * (size * .0003 + d * .0006); vec2 q = vec2(c == 1 || c == 2 || c == 4, c == 2 || c >= 4); if (c == 3) q = vec2(0, 0); if (c == 5) q = vec2(0, 1);
  vec3 w = mix(a, b, q.y) + side * (q.x * 2. - 1.); k = smoothstep(size * .5, size * .3, d) * smoothstep(2.5, 6., d) * (1. - q.y * .7); gl_Position = view * vec4(w, 1); }`;
const fallF = HEAD + FRAME + `uniform vec3 paint; in float k; out vec4 colour; void main() { vec3 c = (amb * 1.5 + sunCol * .25) * paint; colour = vec4(c * k, k * .75) * .5; }`;
const boltV = HEAD + FRAME + `layout(location=0) in vec4 at; void main() { gl_Position = view * vec4(at.xyz, 1); }`;
const boltF = HEAD + `uniform float glow; out vec4 colour; void main() { colour = vec4(vec3(2.4, 2.7, 4.) * glow, 0); }`;
export class Weather {
  constructor(gfx) { this.gfx = gfx; this.rain = this.snow = this.flash = 0; this.drop = [0, 0, 0]; this.at = 0; }
  set(rain, snow) { this.rain = rain; this.snow = snow; }
  /** A bolt from a cloud to the ground at `to`. */
  strike(to, top, k) {
    this.flash = Math.max(this.flash, k); this.life = .28; const e = this.gfx.eye, pts = [], d = [to[0] - e[0], to[2] - e[2]], l = Math.hypot(...d) || 1, side = [-d[1] / l, d[0] / l], wide = Math.max(2.5, l * .0016), limb = (x, y, z, X, Y, Z, n, w, deep) => { let p = [x, y, z]; for (let i = 1; i <= n; i++) { const t = i / n, j = (1 - t) * 90 * (deep ? .6 : 1), q = [x + (X - x) * t + (Math.random() - .5) * j, y + (Y - y) * t, z + (Z - z) * t + (Math.random() - .5) * j], a = s => [p[0] + side[0] * w * s, p[1], p[2] + side[1] * w * s, 1], b = s => [q[0] + side[0] * w * s, q[1], q[2] + side[1] * w * s, 1]; pts.push(...a(-1), ...a(1), ...b(1), ...a(-1), ...b(1), ...b(-1)); if (!deep && Math.random() < .28) limb(...q, q[0] + (Math.random() - .5) * 420, q[1] - 120 - Math.random() * 260, q[2] + (Math.random() - .5) * 420, 5, w * .45, true); p = q; } };
    limb(to[0] + (Math.random() - .5) * 500, top, to[2] + (Math.random() - .5) * 500, ...to, 16, wide, false); this.pts = new Float32Array(pts);
  }
  draw(a) {
    const { gfx } = this, gl = gfx.gl, dt = Math.min(Math.max(gfx.time - this.at, 0), .1); this.at = gfx.time; const v = a?.v || [0, 0, 0];
    for (const [k, speed, size, long, paint, most] of [[this.rain, 11, 38, .034, [1, 1.05, 1.15], 5200], [this.snow, 1.6, 34, .012, [1.7, 1.75, 1.85], 6000]]) {
      if (!k) continue; const i = speed > 5 ? 0 : 1, sway = i ? Math.sin(gfx.time * .8) * .8 : 0; (this.drop[i] ||= [0, 0, 0]); const f = [3 + sway, -speed, 2]; this.drop[i] = this.drop[i].map((q, n) => (q + f[n] * dt) % size); const rel = f.map((q, n) => q - v[n]), len = Math.hypot(...rel); if (i && len < 12) { const s = 12 / len; rel.forEach((q, n) => { rel[n] = q * s; }); }
      const u = gfx.use('fall', fallV, fallF); gl.uniform3f(u.fall, ...this.drop[i]); gl.uniform3f(u.rel, ...rel); gl.uniform1f(u.size, size); gl.uniform1f(u.far, long * Math.min(1, 90 / len)); gl.uniform3f(u.paint, ...paint); gl.bindVertexArray(gfx.empty); gl.drawArrays(gl.TRIANGLES, 0, Math.round(most * Math.min(k, 1.2) * Math.min(1, gfx.level.clouds)) * 6);
    }
    if (this.life > 0) { this.life -= dt; gl.blendFunc(gl.ONE, gl.ONE); if (!this.vao) { this.vao = gl.createVertexArray(); this.buf = gl.createBuffer(); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0); } gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferData(gl.ARRAY_BUFFER, this.pts, gl.DYNAMIC_DRAW); const u = gfx.use('bolt', boltV, boltF); gl.uniform1f(u.glow, Math.max(0, this.life / .28) * (Math.random() < .3 ? .4 : 1)); gl.drawArrays(gl.TRIANGLES, 0, this.pts.length / 4); }
  }
}
