// The planes, the gates and the smoke: everything that moves.
import * as S from '/flight/shaders.js?v=20261229015019';
import { PLANE_SHAPES, ring } from '/flight/models.js?v=20261229015019';
import { corners } from '/flight/scene.js?v=20261229015019';
import { Cockpit } from '/flight/cockpit.js?v=20261229015019';
import { mul, clamp } from '/flight/gfx.js?v=20261229015019';

const move = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
const about = ([x, y, z], a) => { const l = Math.hypot(x, y, z); x /= l; y /= l; z /= l; const c = Math.cos(a), s = Math.sin(a), t = 1 - c; return new Float32Array([t * x * x + c, t * x * y + s * z, t * x * z - s * y, 0, t * x * y - s * z, t * y * y + c, t * y * z + s * x, 0, t * x * z + s * y, t * y * z - s * x, t * z * z + c, 0, 0, 0, 0, 1]); };
export const pose = (p, [x, y, z, w]) => new Float32Array([1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0, 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0, 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0, ...p, 1]);
export class Actors {
  constructor(gfx) { this.gfx = gfx; this.made = {}; this.puffs = []; this.gates = []; this.next = 0; this.inside = false; this.gear = 1; this.ringMesh = this.mesh(ring()); this.cockpit = new Cockpit(this); }
  mesh(shape) { const gl = this.gfx.gl, q = shape.pack(), vao = gl.createVertexArray(); gl.bindVertexArray(vao); this.gfx.buffer(q.data); corners(gl); gl.bindVertexArray(null); return { vao, n: q.count }; }
  model(kind) { if (this.made[kind]) return this.made[kind]; const d = PLANE_SHAPES[kind](); return this.made[kind] = { cabin: this.mesh(d.cabin), parts: d.parts.map(p => ({ ...p, s: this.mesh(p.s) })), prop: d.prop && { blades: this.mesh(d.prop.s), disc: this.mesh(d.prop.disc), at: d.prop.at }, lights: d.lights }; }
  put(u, q, m) { const gl = this.gfx.gl; gl.uniformMatrix4fv(u.model, false, m); gl.bindVertexArray(q.vao); gl.drawArrays(gl.TRIANGLES, 0, q.n); }
  draw(kind) {
    const a = this.plane, { gfx } = this, gl = gfx.gl, shadow = kind !== 'view', u = gfx.use(shadow ? 'planeShadow' : 'plane', S.planeV, shadow ? S.blackF : S.planeF); if (!shadow) gl.uniform1f(u.fade, 1);
    if (a && !a.hidden) {
      const d = this.model(a.kind), M = this.M = pose(a.p, a.q), [ail, ele, rud] = a.surfaces, turn = { left: ail * .35, right: -ail * .35, elevator: -ele * .4, tail: -ele * .2, flap: a.flap * .6, rudder: rud * .4 };
      if (shadow || !this.inside) this.put(u, d.cabin, M); else { this.cockpit.more.gear = this.gear; this.cockpit.draw(M, a, { mul, move, about }); gl.uniform1f(gfx.use('plane', S.planeV, S.planeF).fade, 1); }
      for (const p of d.parts) { if (p.ch === 'gear') { if (this.gear > .03) this.put(u, p.s, mul(M, move(0, (1 - this.gear) * .9, 0))); continue; } const t = turn[p.ch]; this.put(u, p.s, t === undefined ? M : mul(M, mul(mul(move(...p.at), about(p.axis, t)), move(...p.at.map(v => -v))))); }
      if (d.prop) { const s = clamp(1.6 - a.engine * 6 - a.speed / 60, 0, 1); this.spin = mul(M, mul(move(...d.prop.at), about([0, 0, 1], a.spin))); if (s > 0 || shadow) this.put(u, d.prop.blades, this.spin); }
    }
    if (!shadow) this.gates.forEach((g, i) => { const k = i - this.next; if (k < 0 || k > 4) return; const s = g.r, c = Math.cos(g.turn), n = Math.sin(g.turn); gl.vertexAttrib4f(2, 1, 1, 1, 1); this.gate(g, s, c, n, k); });
  }
  gate(g, s, c, n, k) { const gl = this.gfx.gl, u = this.gfx.use('gate', S.planeV, GATE_F); const col = k === 0 ? [1.6, .95, .1] : k === 1 ? [1.0, .12, .16] : [.42, .5, .75], w = k === 0 ? 1 + Math.sin(this.gfx.time * 5) * .012 : 1; gl.uniform3f(u.paint, ...col); this.put(u, this.ringMesh, new Float32Array([c * s * w, 0, -n * s * w, 0, 0, s * w, 0, 0, n * s, 0, c * s, 0, ...g.p, 1])); this.gfx.use('plane', S.planeV, S.planeF); }
  /** See-through parts: the propeller, smoke and the lights on the wings. */
  over() {
    const { gfx } = this, gl = gfx.gl, a = this.plane; gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (a && !a.hidden && this.spin && this.model(a.kind).prop && a.engine > .05) { const u = gfx.use('plane', S.planeV, S.planeF); gl.uniform1f(u.fade, .16); this.put(u, this.model(a.kind).prop.disc, this.spin); this.put(u, this.model(a.kind).prop.blades, this.spin); }
    if (this.puffs.length) {
      const e = gfx.eye, out = new Float32Array(this.puffs.length * 8), list = this.puffs.map(q => [(q.p[0] - e[0]) ** 2 + (q.p[1] - e[1]) ** 2 + (q.p[2] - e[2]) ** 2, q]).sort((a, b) => b[0] - a[0]); list.forEach(([, q], i) => { const k = q.age / q.life; out.set([...q.p, q.size * (1 + k * q.grow), q.dark ? .1 : .7, q.seed, q.solid * (1 - k) ** 1.4 * Math.min(1, q.age * 12), q.dark ? .12 : 1], i * 8); });
      if (!this.puffSet) { const vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(i, 1); } this.puffSet = { vao, b }; }
      gl.bindVertexArray(this.puffSet.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.puffSet.b); gl.bufferData(gl.ARRAY_BUFFER, out, gl.DYNAMIC_DRAW); const u = gfx.use('cloud', S.cloudV, S.cloudF); gl.uniformMatrix3fv(u.turn, false, gfx.turn); gl.uniform1f(u.close, .012); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.puffs.length);
    }
    gl.blendFunc(gl.ONE, gl.ONE); if (a && !a.hidden && !this.inside) { const L = this.model(a.kind).lights, d = new Float32Array(L.length * 8), M = this.M; L.forEach(([x, y, z, r, g, b], i) => { const on = i === 2 ? (gfx.time % 1.2 < .08 ? 1.5 : 0) : .8; d.set([M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14], .25, r * on, g * on, b * on, 0], i * 8); }); this.lamps ||= this.lampSet(); gl.bindBuffer(gl.ARRAY_BUFFER, this.lamps.b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); gfx.use('lamp', S.lampV, S.lampF); gl.bindVertexArray(this.lamps.vao); gl.drawArrays(gl.POINTS, 0, L.length); }
  }
  lampSet() { const gl = this.gfx.gl, vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); } return { vao, b }; }
  smoke(p, o = {}) { this.puffs.push({ p: [...p], age: 0, life: 7, size: 1.1, grow: 5, seed: Math.random(), solid: .8, v: [0, 0, 0], ...o }); if (this.puffs.length > 420) this.puffs.shift(); }
  tick(dt) { for (const q of this.puffs) { q.age += dt; for (let i = 0; i < 3; i++) q.p[i] += q.v[i] * dt; } if (this.puffs.length && this.puffs[0].age > 9) this.puffs = this.puffs.filter(q => q.age < q.life); this.puffs = this.puffs.filter(q => q.age < q.life); }
}
const GATE_F = S.HEAD + S.FRAME + `in vec3 pos, loc, nor, tint; flat in int kind; uniform vec3 paint; out vec4 colour; void main() { vec3 v = normalize(pos - eye); float k = abs(dot(normalize(nor), v)); colour = vec4(paint * (.5 + k * k * 1.1), 1); }`;
