// The way to the runway, drawn in the sky: frames to fly through, a road of arrows under them, a box where the wheels should touch, and a pillar of light over the airfield.
import * as S from '/flight/shaders.js?v=20261230025608';
import { touchAt } from '/flight/guide.js?v=20261230025608';
// at: the place. more: metres to go, across (-1 to 1), along, and what it is: 0 frame, 1 road, 2 box on the ground, 3 pillar
export const wayV = S.HEAD + S.FRAME + `
layout(location=0) in vec4 at; layout(location=1) in vec4 more; uniform float left; out vec4 is; out float away, on;
void main() { vec3 p = at.xyz; if (more.w > 2.5) { vec2 v = normalize(p.xz - eye.xz); float w = max(distance(p.xz, eye.xz) * .0035, 5.); p.xz += vec2(-v.y, v.x) * more.y * w; } is = more; away = distance(eye, p); float gone = left - more.x; on = more.w > 1.5 ? 1. : smoothstep(10., 90., gone) * smoothstep(5600., 2600., gone); gl_Position = view * vec4(p, 1); }`;
export const wayF = S.HEAD + S.FRAME + `
in vec4 is; in float away, on; uniform vec3 paint; out vec4 colour;
void main() {
  float a = 0.; vec3 c = paint;
  if (is.w < .5) { float run = smoothstep(.0, 1., fract(is.x / 1400. + time * .35)); a = .55 + .45 * run * run; c *= .8 + run * .9; }
  else if (is.w < 1.5) { float x = abs(is.y), f = fract((is.x + x * 11.) / 46. + time * .8), e = max(fwidth(f), .02); a = smoothstep(.0, e, f) * smoothstep(.34 + e, .34, f) * smoothstep(1., .92, x) * .5 + smoothstep(.93, .97, x) * .5; }
  else if (is.w < 2.5) { float x = max(abs(is.y), abs(is.z)); a = (smoothstep(.8, .84, x) + .16) * (.7 + .3 * sin(time * 4.)); c = mix(paint, vec3(.2, 1.5, .5), .7); }
  else { a = (1. - is.z) * (1. - is.z) * smoothstep(1., .0, abs(is.y)) * .42 * smoothstep(500., 1600., away); }
  a *= clamp(on, 0., 1.) * smoothstep(6., 40., away); colour = vec4(c * a * mix(1., .55, night), a * (is.w > 2.5 ? .15 : .75));
}`;
S.PROGRAMS.push(['way', wayV, wayF]);
export class Way {
  constructor(gfx) { this.gfx = gfx; this.key = null; }
  build(g) {
    const d = [], s = g.strip, H = g.heading, F = [Math.sin(H), -Math.cos(H)], big = g.big || 1, tri = (...v) => { for (const i of [0, 1, 2, 0, 2, 3]) d.push(...v[i]); };
    let next = g.total - 260; for (let i = 1; i < g.points.length - 1; i++) {
      const q = g.points[i], p = g.points[i - 1]; if (q.left > next || q.left < 120) continue; next = q.left - (q.final ? 200 : q.bend ? 230 : 320); const k = Math.min(1, .5 + q.left / 5000), w = 27 * k * big, h = 17 * k * big, R = [Math.cos(q.h), Math.sin(q.h)], b = 1.5 * k * big, y = q.y + 3 * big * k, at = (u, v) => [q.x + R[0] * u, y + v, q.z + R[1] * u, 0, q.left, 0, 0, 0]; void p;
      for (const [x0, y0, x1, y1] of [[-w, h - b, w, h], [-w, -h, w, -h + b], [-w, -h, -w + b, h], [w - b, -h, w, h]]) tri(at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1));
    }
    for (let i = 1; i < g.points.length; i++) { const a = g.points[i - 1], b = g.points[i]; if (b.left < 90) break; const at = (q, x) => { const w = (5 + 5 * Math.min(1, q.left / 2500)) * big; return [q.x + Math.cos(q.h) * x * w, q.y - (7 + 5 * Math.min(1, q.left / 2500)) * Math.min(1, q.left / 700) * big, q.z + Math.sin(q.h) * x * w, 0, q.left, x, 0, 1]; }; tri(at(a, -1), at(a, 1), at(b, 1), at(b, -1)); }
    { const m = touchAt(s) - s.length / 2, w = s.width * .36, l = s.deck ? 16 : 45, at = (u, v) => [s.x + F[0] * (m + v * l) - F[1] * u * w, s.y + .5, s.z + F[1] * (m + v * l) + F[0] * u * w, 0, 0, u, v, 2]; tri(at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)); }
    { const at = (u, v) => [s.x, s.y + v * 900, s.z, 0, 0, u, v, 3]; tri(at(-1, 0), at(1, 0), at(1, 1), at(-1, 1)); }
    const gl = this.gfx.gl; if (!this.vao) { this.vao = gl.createVertexArray(); this.b = gl.createBuffer(); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.b); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); } gl.bindVertexArray(null); } gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.DYNAMIC_DRAW); this.n = d.length / 8;
  }
  /** Drawn with the other see-through things, light laid over what is behind. */
  draw(g) {
    if (!g?.points || g.stage === 'stop') return; const key = g.version, gl = this.gfx.gl; if (this.of !== g || this.key !== key) { this.of = g; this.key = key; this.build(g); }
    const u = this.gfx.use('way', wayV, wayF), t = this.good = (this.good ?? 1) + ((g.now && g.now.key.match(/good|steady|flare|deck|cut|brake$|stop|settle/) ? 1 : 0) - (this.good ?? 1)) * .06; gl.uniform1f(u.left, g.stage === 'roll' ? 0 : g.far); gl.uniform3f(u.paint, 1.7 - t * .1, .62 + t * .42, .1 + t * .06); gl.disable(gl.CULL_FACE); gl.bindVertexArray(this.vao); gl.drawArrays(gl.TRIANGLES, 0, this.n);
  }
}
