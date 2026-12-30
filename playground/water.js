// Water that is really there: a sheet of heights that waves travel through. Things push it aside when they go in,
// and it lifts them by how much of them is under it.
import { V, clamp, STEP } from '/playground/phys.js?v=20261230020032';

const n = V(), at = V(), flow = V();
export class Water {
  /** box: { x, z, w, d, level, floor }: the pool, seen from above, and the heights of its surface and floor */
  constructor(box, cells = 84) {
    Object.assign(this, box); this.N = cells; this.dx = this.w / (cells - 1); this.dz = this.d / (cells - 1); this.h = new Float32Array(cells * cells); this.hv = new Float32Array(cells * cells); this.body = new Float32Array(cells * cells); this.was = new Float32Array(cells * cells); this.foam = new Float32Array(cells * cells);
    this.t = 0; this.waves = .12; this.want = this.level; this.whirl = 0; this.whirling = false; this.n = 0;
  }
  inside(x, z, edge = 0) { return Math.abs(x - this.x) < this.w / 2 - edge && Math.abs(z - this.z) < this.d / 2 - edge; }
  swell(x, z) {
    const t = this.t, a = this.waves; let y = a * (.5 * Math.sin(x * .55 + t * 1.5) + .32 * Math.sin(x * .34 - z * .62 + t * 1.15) + .16 * Math.sin(z * 1.25 + x * .5 + t * 2.3) + .08 * Math.sin(x * 2.2 - z * 1.4 + t * 3.1));
    if (this.whirl > .01) { const r = Math.hypot(x - this.x, z - this.z); y -= this.whirl * 2.9 / (1 + r * r * .17); } return y;
  }
  /** The height of the surface at a place */
  height(x, z) {
    const N = this.N, fx = clamp((x - this.x + this.w / 2) / this.dx, 0, N - 1.001), fz = clamp((z - this.z + this.d / 2) / this.dz, 0, N - 1.001), i = fx | 0, k = fz | 0, u = fx - i, v = fz - k, o = k * N + i, h = this.h;
    return this.level + this.swell(x, z) + (h[o] * (1 - u) + h[o + 1] * u) * (1 - v) + (h[o + N] * (1 - u) + h[o + N + 1] * u) * v;
  }
  /** A bump in the water, or a hole */
  poke(x, z, r, much) { const N = this.N; for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) { const l = ((i * this.dx - this.w / 2 + this.x - x) ** 2 + (k * this.dz - this.d / 2 + this.z - z) ** 2) / (r * r); if (l < 4) this.h[k * N + i] += much * Math.exp(-l * 1.6); } }
  /** A wall of water from one side */
  wave(size = 1.5) { const N = this.N; for (let k = 0; k < N; k++) for (let i = 0; i < N * .2; i++) { const s = Math.sin(i / (N * .2) * Math.PI); this.h[k * N + i] += size * s; this.hv[k * N + i] += size * 1.5 * Math.cos(i / (N * .2) * Math.PI); } }

  step(world, gone) {
    this.t += STEP; this.level += clamp(this.want - this.level, -.9 * STEP, .9 * STEP); this.whirl += ((this.whirling ? 1 : 0) - this.whirl) * STEP * .8;
    const { N, h, hv, body, was } = this; body.fill(0); const g = -world.g.y;
    if (g > .4) for (const t of world.things) {
      if (t.fixed || t.soft && !t.floats || !this.inside(t.com.x, t.com.z, -.2)) { t.wet = 0; continue; }
      const x = t.com.x, z = t.com.z, top = this.height(x, z), half = Math.max(t.size.y, Math.min(t.size.x, t.size.z)) * .5, reach = Math.max(t.size.x, t.size.y, t.size.z) * .5;
      if (t.com.y - reach > top) { t.wet = 0; continue; }
      const wasWet = t.wet || 0; t.wet = clamp((top - (t.com.y - half)) / (2 * half), 0, 1);
      if (t.soft) { this.liftSoft(t, g); continue; }
      const e = clamp(reach * .6, .18, 1.3), l = this.height(x - e, z), r = this.height(x + e, z), b = this.height(x, z - e), f = this.height(x, z + e); n.set((l - r) / (2 * e), 1, (b - f) / (2 * e)).normalize(); at.set(x, (l + r + b + f + top * 2) / 6, z);
      const N0 = this.cell(x, z); flow.set(0, clamp(hv[N0] * .8, -3, 3), 0); if (this.whirl > .05) { const dx = x - this.x, dz = z - this.z, rr = Math.hypot(dx, dz) + .3, s = this.whirl * 5.5 * Math.min(1, rr / 1.6) / (1 + rr * .16); flow.x += (-dz / rr * s) - dx / rr * this.whirl * 1.5; flow.z += (dx / rr * s) - dz / rr * this.whirl * 1.5; }
      if (this.waves > .3) flow.x -= this.waves * .55;
      world.float(t, at, n, t.floats ?? (1000 * t.vol / t.mass), t.waterDrag ?? .55, t.waterSpin ?? .12, flow, STEP);
      if (!wasWet && t.wet > 0 && t.v.y < -1.6) this.onSplash?.(t, at.clone(), -t.v.y);
      // It pushes the water aside: a rounded lump as wide as the thing
      const rx = Math.max(this.dx, (Math.abs(t.size.x) + t.size.z) * .25 + .05), under = Math.min(top - (t.com.y - half), 2 * half) * Math.min(1, t.wet * 1.5), ci = Math.round((x - this.x + this.w / 2) / this.dx), ck = Math.round((z - this.z + this.d / 2) / this.dz), span = Math.ceil(rx * 1.3 / this.dx);
      for (let k = Math.max(0, ck - span); k <= Math.min(N - 1, ck + span); k++) for (let i = Math.max(0, ci - span); i <= Math.min(N - 1, ci + span); i++) { const q = ((i - ci) * this.dx) ** 2 + ((k - ck) * this.dz) ** 2; if (q < rx * rx * 1.6) body[k * N + i] += under * (1 - q / (rx * rx * 1.6)); }
    }
    const c = 27 / (this.dx * this.dx), fade = Math.exp(-STEP * .75);
    for (let i = 0; i < N * N; i++) { const d = clamp(body[i] - was[i], -.12, .12); h[i] += d * .42; was[i] = body[i]; }
    let sum = 0; for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) { const o = k * N + i, y = h[o], l = i ? h[o - 1] : y, r = i < N - 1 ? h[o + 1] : y, b = k ? h[o - N] : y, f = k < N - 1 ? h[o + N] : y; hv[o] = (hv[o] + clamp((l + r + b + f - 4 * y) * c, -90, 90) * STEP) * fade; sum += y; }
    const mean = sum / (N * N) * .06; for (let i = 0; i < N * N; i++) { h[i] = clamp(h[i] + hv[i] * STEP - mean, -2.2, 2.6); this.foam[i] = Math.max(this.foam[i] * .982, clamp((Math.abs(hv[i]) - 1.5) * .35, 0, 1)); }
  }
  liftSoft(t, g) { const up = t.floats; for (let i = 0; i < t.n; i++) { const under = this.height(t.pts[i * 3], t.pts[i * 3 + 2]) - t.pts[i * 3 + 1]; if (under <= 0) continue; const v = t.verts[i].mVelocity, k = Math.min(1, under * 5), s = 1 - 1.6 * STEP * k; v.SetX(v.GetX() * s); v.SetY(v.GetY() * s + g * up * k * STEP); v.SetZ(v.GetZ() * s); t.verts[i].mVelocity = v; } }
  cell(x, z) { return clamp(Math.round((z - this.z + this.d / 2) / this.dz), 0, this.N - 1) * this.N + clamp(Math.round((x - this.x + this.w / 2) / this.dx), 0, this.N - 1); }
}
