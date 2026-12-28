// Everybody is a limp ragdoll and nothing else: 18 joints pulled down by gravity and held together by bones. There are no poses, steps or animations.
// Three forces move him: F pushes the whole body, H is an invisible string at his shoulders that holds him up and drags him along, and fling throws a fist.
// Everything his arms, legs and head do follows from that. No drawing here, so game-city-src/test-physics.mjs can run it without a screen.
import { J, NJ, REST } from '/game-city/body.js?v=20261228220334';
import { Rag, INV, APART, SPECS } from '/game-city/physics.js?v=20261228220334';
export const G0 = 9.81, STAND = REST[1], HANG = 1.03;      // STAND: how high the hips are, HANG: how high the string holds the chest, a little low so that his legs trail
const M = Float32Array.from(INV, v => 1 / v), TOTAL = M.reduce((a, b) => a + b, 0), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const { pelvis, chest, head, nose, shL, elL, haL, shR, elR, haR, hipL, knL, anL, toL, hipR, knR, anR, toR } = J, STRING = [chest, shL, shR], PULL = TOTAL / STRING.reduce((a, i) => a + M[i], 0);
const LIMBS = SPECS[0].bones.filter(([i, j]) => [[pelvis, chest], [chest, head], [head, nose], [chest, shL], [shL, elL], [elL, haL], [chest, shR], [shR, elR], [elR, haR], [pelvis, hipL], [hipL, knL], [knL, anL], [anL, toL], [pelvis, hipR], [hipR, knR], [knR, anR], [anR, toR]].some(([a, b]) => a === i && b === j));
const LIMB = new Set([elL, haL, elR, haR, knL, anL, toL, knR, anR, toR]);      // loose limbs catch the wind: they trail behind when you fall
export class Puppet extends Rag {
  constructor(sex, scale) { super(sex, scale); this.F = [0, 0, 0]; this.H = [0, 0, 0]; this.V = [0, 0, 0]; this.face = null; this.punch = null; this.limp = 0; this.mu = .15; this.h = 1 / 120; this.rounds = 7; this.g = [0, 0, 0]; this.gq = [0, 0, 0]; this.gd = [0, -1, 0]; }
  start(joints, vx, vy, vz, heading = 0) { super.start(joints, vx * this.h * 120, vy * this.h * 120, vz * this.h * 120, 'live', heading); this.wall = undefined; this.sideAt = -9; this.still = 0; this.limp = 0; return this; }
  vel(out) { super.vel(out); const k = 1 / (120 * this.h); out[0] *= k; out[1] *= k; out[2] *= k; return out; }
  hit(i, vx, vy, vz, spread) { const k = this.h * 120; super.hit(i, vx * k, vy * k, vz * k, spread); }
  // The same change of speed for the whole body.
  shove(vx, vy, vz) { const d = this.h, q = this.q; for (let i = 0; i < NJ * 3; i += 3) { q[i] -= vx * d; q[i + 1] -= vy * d; q[i + 2] -= vz * d; } }

  // ---------- the forces ----------
  loose() { const F = this.F, H = this.H; F[0] = F[1] = F[2] = H[0] = H[1] = H[2] = 0; this.face = this.punch = null; }
  // The string: holds the chest at height y, and turns the shoulders to face a. x, z: the drag along the ground.
  hang(y, x, z, a, k = 1) { const p = this.p, o = chest * 3 + 1, v = (p[o] - this.q[o]) / this.h, H = this.H; H[0] = clamp(x, -30, 30); H[1] = clamp((G0 + (y - p[o]) * 90 - v * 12) * k, 0, 34); H[2] = clamp(z, -30, 30); this.face = a; }
  // A blow: for a moment the fist (or the foot) is thrown at whatever is in front.
  fling(move, k, a) { if (k < .16 || k > .4) return; const c = Math.cos(a), n = Math.sin(a), left = move === 'jab' || move === 'hookL', side = move === 'bat' ? -.7 : move[0] === 'h' ? left ? .5 : -.5 : 0, up = move === 'upper' ? 1 : move === 'kick' ? .5 : .45, f = 330; this.punch = [move === 'kick' ? anR : left ? haL : haR, (c - n * side) * f, up * f, (n + c * side) * f]; }

  // ---------- time ----------
  // slow: for people far away, half the steps and fewer rounds
  step(dt, space, cars, slow) { const h = slow ? 1 / 60 : 1 / 120; if (h !== this.h) { const k = h / this.h, p = this.p, q = this.q; for (let i = 0; i < NJ * 3; i++) q[i] = p[i] - (p[i] - q[i]) * k; this.h = h; } this.rounds = slow ? 5 : 10; this.acc = Math.min(this.acc + dt, .06); while (this.acc >= h) { this.acc -= h; this.tick(h, space, cars); } }
  // owner.will(dt, V) sets the forces; owner.pull(dt) lets ropes act.
  tick(dt, space, cars) {
    const p = this.p, q = this.q, V = this.vel(this.V), S = SPECS[0], s = this.s, F = this.F, H = this.H; this.t += dt; this.owner?.will(dt, V, space); const d2 = dt * dt, top = 55 * dt, punch = this.punch, rest = this.limp > .5 && this.touch[pelvis] && Math.hypot(V[0], V[1], V[2]) < .8 ? .97 : 1; let tx = 0, tz = 0;      // rest: lying still means lying still
    if (this.face !== null) { const l = shL * 3, r = shR * 3, dx = p[r] - p[l], dz = p[r + 2] - p[l + 2], w = Math.hypot(dx, dz) || 1, now = Math.atan2(-dx, dz), e = Math.atan2(Math.sin(this.face - now), Math.cos(this.face - now)), vx = (dx - q[r] + q[l]) / dt, vz = (dz - q[r + 2] + q[l + 2]) / dt, om = (-vx * dz + vz * dx) / (w * w), k = clamp(e * 45 - om * 7, -60, 60); tx = -dz / w * k; tz = dx / w * k; }
    for (let j = 0; j < NJ; j++) {
      const i = j * 3, on = j === chest || j === shL || j === shR ? PULL : 0, turn = j === shR ? 1 : j === shL ? -1 : 0, air = 1 - dt * (LIMB.has(j) ? .9 : .05), rub = LIMB.has(j) || j === head || j === nose ? 1.6 : 0; let ax = F[0] + H[0] * on + tx * turn, ay = F[1] + H[1] * on - G0, az = F[2] + H[2] * on + tz * turn; if (punch && j === punch[0]) { ax += punch[1]; ay += punch[2]; az += punch[3]; }
      let vx = p[i] - q[i], vy = p[i + 1] - q[i + 1], vz = p[i + 2] - q[i + 2]; vx = vx * air + (ax + (V[0] - vx / dt) * rub) * d2; vy = vy * air + (ay + (V[1] - vy / dt) * rub) * d2; vz = vz * air + (az + (V[2] - vz / dt) * rub) * d2; vx *= rest; vy *= rest; vz *= rest; const l = Math.hypot(vx, vy, vz); if (l > top) { vx *= top / l; vy *= top / l; vz *= top / l; }
      q[i] = p[i]; q[i + 1] = p[i + 1]; q[i + 2] = p[i + 2]; p[i] += vx; p[i + 1] += vy; p[i + 2] += vz;
    }
    this.owner?.pull?.(dt);
    for (let n = 0; n < this.rounds; n++) { for (const [i, j, l] of S.bones) this.link(i, j, l * s, 0); for (const [i, j, a, b] of S.limit) this.link(i, j, a * s, b * s, 1); for (const [i, j, l] of APART) this.link(i, j, l * s, 1e9, 1); if (n % 3 === 0 && (n === 0 || this.rounds > 5)) this.hinges(s); }
    if (this.flat !== undefined && this.limp < .5) this.floor(this.flat); else this.contacts(dt, space, cars); this.tidy();
    if (this.limp > .5) { const low = p[1] - (this.gy ?? p[1]) < .42 * s; if (low) this.down += dt; this.still = low && Math.hypot(V[0], V[2]) < .5 && Math.abs(V[1]) < .6 ? this.still + dt : 0; } else this.still = this.down = 0;
  }
  // The pavement under somebody who is only walking along it.
  floor(y) { const p = this.p, q = this.q, s = this.s; this.gy = y; for (const [i, r] of [[pelvis, .18], [chest, .17], [head, .2], [hipL, .1], [hipR, .1], [anL, .08], [anR, .08], [toL, .03], [toR, .03], [knL, .07], [knR, .07], [haL, .07], [haR, .07]]) { const o = i * 3 + 1, d = y + r * s - p[o]; if (d > 0) { p[o] += d; q[o] = Math.max(q[o], p[o]); } } }
  // A limb caught behind something comes back to the body instead of growing long.
  tidy() { const p = this.p, q = this.q; for (const [i, j, l] of LIMBS) { const u = i * 3, v = j * 3, dx = p[v] - p[u], dy = p[v + 1] - p[u + 1], dz = p[v + 2] - p[u + 2], d = Math.hypot(dx, dy, dz) || 1e-6, L = l * this.s; let k = 0; if (d > L * 1.12) k = L * 1.12 / d - 1; else if (d < L * .88) k = L * .88 / d - 1; if (!k) continue; p[v] += dx * k; p[v + 1] += dy * k; p[v + 2] += dz * k; q[v] += dx * k; q[v + 1] += dy * k; q[v + 2] += dz * k; } }
  // Whatever he holds hangs by its grip from his right hand, and flops about. gd: which way it points.
  dangle(dt) {
    const p = this.p, o = haR * 3, g = this.g, v = this.gq, L = .32, h = Math.min(dt, .04) / 3, d = this.gd; if (Math.hypot(g[0] - p[o], g[1] - p[o + 1], g[2] - p[o + 2]) > 1.5) { for (let r = 0; r < 3; r++) { g[r] = p[o + r] - (r === 1 ? L : 0); v[r] = 0; } }
    for (let n = 0; n < 3 && h > 0; n++) { const b = [g[0], g[1], g[2]]; v[1] -= G0 * h; for (let r = 0; r < 3; r++) { v[r] *= Math.exp(-h * 1.6); g[r] += v[r] * h; } const x = g[0] - p[o], y = g[1] - p[o + 1], z = g[2] - p[o + 2], l = Math.hypot(x, y, z) || 1; g[0] = p[o] + x / l * L; g[1] = p[o + 1] + y / l * L; g[2] = p[o + 2] + z / l * L; for (let r = 0; r < 3; r++) v[r] = clamp((g[r] - b[r]) / h, -30, 30); }
    for (let r = 0; r < 3; r++) d[r] = (g[r] - p[o + r]) / L;
  }
}
// Two bodies cannot be in the same place.
const FAT = [[pelvis, .2], [chest, .19], [head, .2], [haL, .07], [haR, .07], [knL, .08], [knR, .08], [elL, .07], [elR, .07]];
export function bump(a, b) {
  const p = a.p, r = b.p; if (Math.abs(p[0] - r[0]) > 1.6 || Math.abs(p[2] - r[2]) > 1.6 || Math.abs(p[1] - r[1]) > 2) return false; let hit = false;
  for (const [i, ri] of FAT) for (const [j, rj] of FAT) { const u = i * 3, v = j * 3, dx = r[v] - p[u], dy = r[v + 1] - p[u + 1], dz = r[v + 2] - p[u + 2], d = Math.hypot(dx, dy, dz), D = ri + rj - d; if (D <= 0 || d < 1e-5) continue; const wa = INV[i], wb = INV[j], k = Math.min(D, .05) / d / (wa + wb) * .8, x = k * wa, y = k * wb; p[u] -= dx * x; p[u + 1] -= dy * x; p[u + 2] -= dz * x; r[v] += dx * y; r[v + 1] += dy * y; r[v + 2] += dz * y; hit = true; }
  return hit;
}
