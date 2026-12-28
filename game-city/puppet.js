// A body that is always physics: every joint is thrown about by gravity, ropes, walls and fists, and muscles keep pulling it towards the pose it wants.
// Strong muscles walk, punch and land; weak ones flop. No drawing here, so game-city-src/test-puppet.mjs can run it without a screen.
import { J, NJ, BODY } from '/game-city/body.js?v=20261228211146';
import { Rag, INV, APART, SPECS } from '/game-city/physics.js?v=20261228211146';
const G = 9.81, M = Float32Array.from(INV, v => 1 / v), TOTAL = M.reduce((a, b) => a + b, 0), MOST = 1100;
const TRUNK = [J.pelvis, J.chest, J.hipL, J.hipR, J.shL, J.shR], ARMS = [J.elL, J.haL, J.elR, J.haR], LEGS = [J.knL, J.anL, J.toL, J.knR, J.anR, J.toR];

const CHAIN = [[J.pelvis, J.chest], [J.chest, J.head], [J.head, J.nose], [J.chest, J.shL], [J.shL, J.elL], [J.elL, J.haL], [J.chest, J.shR], [J.shR, J.elR], [J.elR, J.haR], [J.pelvis, J.hipL], [J.hipL, J.knL], [J.knL, J.anL], [J.anL, J.toL], [J.pelvis, J.hipR], [J.hipR, J.knR], [J.knR, J.anR], [J.anR, J.toR]], LIMBS = BODY.map(b => CHAIN.map(([i, j]) => [i, j, Math.hypot(...[0, 1, 2].map(k => b.rest[i * 3 + k] - b.rest[j * 3 + k]))]));
export class Puppet extends Rag {
  constructor(sex, scale) { super(sex, scale); this.T = new Float32Array(NJ * 3); this.T0 = new Float32Array(NJ * 3); this.w = new Float32Array(NJ); this.A = new Float32Array(NJ * 3); this.F = [0, 0, 0]; this.limp = 0; this.fresh = true; this.mu = .15; this.V = [0, 0, 0]; }
  start(joints, vx, vy, vz, heading = 0) { super.start(joints, vx, vy, vz, 'live', heading); this.T.set(joints); this.T0.set(joints); this.fresh = true; this.wall = undefined; this.sideAt = -9; return this; }
  // How hard each part of the body pulls, in radians a second: higher follows the pose more closely.
  tone(trunk, head, arms, legs) { const w = this.w; for (const i of TRUNK) w[i] = trunk; w[J.head] = w[J.nose] = head; for (const i of ARMS) w[i] = arms; for (const i of LEGS) w[i] = legs; }
  // The same change of speed for the whole body.
  shove(vx, vy, vz) { const d = 1 / 120, q = this.q; for (let i = 0; i < NJ * 3; i += 3) { q[i] -= vx * d; q[i + 1] -= vy * d; q[i + 2] -= vz * d; } }
  step(dt, space, cars, dead) { this.acc = Math.min(this.acc + dt, .06); while (this.acc > 1 / 120) { this.acc -= 1 / 120; this.tick(1 / 120, space, cars, dead); } }
  // owner.plan(dt) fills T (the wanted pose, in the world), the tones, and F (the push on the whole body); owner.pull(dt) lets ropes act.
  tick(dt, space, cars) {
    const p = this.p, q = this.q, T = this.T, T0 = this.T0, A = this.A, w = this.w, V = this.vel(this.V), S = SPECS[this.sex], s = this.s; this.t += dt;
    if (this.owner) this.owner.plan(dt, V, space);
    if (this.fresh) { T0.set(T); this.fresh = false; }
    // muscles: each joint is pulled to where the pose has it, seen from the hips, and slowed to the pose's own speed
    let mx = 0, my = 0, mz = 0; const k = 1 - this.limp, tx = T[0] - p[0], ty = T[1] - p[1], tz = T[2] - p[2], ux = T[0] - T0[0], uy = T[1] - T0[1], uz = T[2] - T0[2];
    for (let i = 0; i < NJ; i++) {
      const o = i * 3, W = w[i] * k, a = W * W, b = 1.7 * W; let x = (T[o] - tx - p[o]) * a + ((T[o] - T0[o] - ux - p[o] + q[o]) / dt + V[0]) * b, y = (T[o + 1] - ty - p[o + 1]) * a + ((T[o + 1] - T0[o + 1] - uy - p[o + 1] + q[o + 1]) / dt + V[1]) * b, z = (T[o + 2] - tz - p[o + 2]) * a + ((T[o + 2] - T0[o + 2] - uz - p[o + 2] + q[o + 2]) / dt + V[2]) * b;
      const l = Math.hypot(x, y, z); if (l > MOST) { x *= MOST / l; y *= MOST / l; z *= MOST / l; } A[o] = x; A[o + 1] = y; A[o + 2] = z; const m = M[i]; mx += x * m; my += y * m; mz += z * m;
    }
    T0.set(T);
    // muscles alone cannot move the whole body: what is left over is taken back. The owner's push and gravity can.
    const fx = this.F[0] - mx / TOTAL, fy = this.F[1] - my / TOTAL - G, fz = this.F[2] - mz / TOTAL, d2 = dt * dt, air = Math.exp(-dt * .05), top = .46;
    for (let i = 0; i < NJ * 3; i += 3) {
      let vx = (p[i] - q[i]) * air + (A[i] + fx) * d2, vy = (p[i + 1] - q[i + 1]) * air + (A[i + 1] + fy) * d2, vz = (p[i + 2] - q[i + 2]) * air + (A[i + 2] + fz) * d2; const l = Math.hypot(vx, vy, vz); if (l > top) { vx *= top / l; vy *= top / l; vz *= top / l; }
      q[i] = p[i]; q[i + 1] = p[i + 1]; q[i + 2] = p[i + 2]; p[i] += vx; p[i + 1] += vy; p[i + 2] += vz;
    }
    this.owner?.pull?.(dt);
    const rounds = this.limp > .5 ? 14 : 7; for (let n = 0; n < rounds; n++) { for (const [i, j, l] of S.bones) this.link(i, j, l * s, 0); for (const [i, j, a, b] of S.limit) this.link(i, j, a * s, b * s, 1); for (const [i, j, l] of APART) this.link(i, j, l * s, 1e9, 1); if (n % 3 === 0) this.hinges(s); }
    this.contacts(dt, space, cars); this.tidy();
  }
  // A limb caught behind something comes back to the body instead of growing long.
  tidy() { const p = this.p, q = this.q; for (const [i, j, l] of LIMBS[this.sex]) { const u = i * 3, v = j * 3, dx = p[v] - p[u], dy = p[v + 1] - p[u + 1], dz = p[v + 2] - p[u + 2], d = Math.hypot(dx, dy, dz) || 1e-6, L = l * this.s; let k = 0; if (d > L * 1.12) k = L * 1.12 / d - 1; else if (d < L * .88) k = L * .88 / d - 1; if (!k) continue; p[v] += dx * k; p[v + 1] += dy * k; p[v + 2] += dz * k; q[v] += dx * k; q[v + 1] += dy * k; q[v + 2] += dz * k; } }
  // Follow an animation that somebody else moves (people near you): soft enough to wobble and to be pushed.
  follow(joints, dt, others) {
    const p = this.p, q = this.q, T = this.T, T0 = this.T0, w = this.w, S = SPECS[this.sex], n = Math.min(4, Math.max(1, Math.round(dt * 120))), h = dt / n, h2 = h * h, r = this.hs ? h / this.hs : 1; if (this.fresh) { T0.set(joints); this.fresh = false; } this.hs = h;
    for (let k = 1; k <= n; k++) {
      for (let i = 0; i < NJ * 3; i++) { const W = w[i / 3 | 0], goal = T0[i] + (joints[i] - T0[i]) * k / n, gv = (joints[i] - T0[i]) / dt; const v0 = (p[i] - q[i]) * (k === 1 ? r : 1); let a = (goal - p[i]) * W * W + (gv - v0 / h) * 1.5 * W; if (a > MOST) a = MOST; else if (a < -MOST) a = -MOST; q[i] = p[i]; p[i] += v0 + a * h2; }
      for (let c = 0; c < 3; c++) { for (const [i, j, l] of S.bones) this.link(i, j, l * this.s, 0); }
      if (others) for (const o of others) bump(this, o);
    } this.tidy();
    T0.set(joints); return Math.hypot(p[3] - joints[3], p[4] - joints[4], p[5] - joints[5]);
  }
}
// Two bodies cannot be in the same place.
const FAT = [[J.pelvis, .17], [J.chest, .19], [J.head, .15], [J.haL, .08], [J.haR, .08], [J.knL, .09], [J.knR, .09], [J.elL, .08], [J.elR, .08]];
export function bump(a, b) {
  const p = a.p, r = b.p; if (Math.abs(p[0] - r[0]) > 1.6 || Math.abs(p[2] - r[2]) > 1.6 || Math.abs(p[1] - r[1]) > 2) return false; let hit = false;
  for (const [i, ri] of FAT) for (const [j, rj] of FAT) { const u = i * 3, v = j * 3, dx = r[v] - p[u], dy = r[v + 1] - p[u + 1], dz = r[v + 2] - p[u + 2], d = Math.hypot(dx, dy, dz), D = ri + rj - d; if (D <= 0 || d < 1e-5) continue; const wa = INV[i], wb = INV[j], k = Math.min(D, .05) / d / (wa + wb) * .8, x = k * wa, y = k * wb; p[u] -= dx * x; p[u + 1] -= dy * x; p[u + 2] -= dz * x; r[v] += dx * y; r[v + 1] += dy * y; r[v + 2] += dz * y; hit = true; }
  return hit;
}
