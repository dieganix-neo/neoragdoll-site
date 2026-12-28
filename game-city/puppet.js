// Everybody is two characters. The one you never see is the guide: stiff, animated, worked out fresh every tick (guide, walk, cling, blow, point).
// The one you see is limp: 18 joints pulled down by gravity, held together by bones, and tugged towards the guide by forces that are only just
// strong enough. So he sort of walks, sort of climbs, and flops about on the end of a web. No drawing here, so game-city-src/test-physics.mjs can run it without a screen.
import { J, NJ, REST, GUY } from '/game-city/body.js?v=20261228215037';
import { Rag, INV, APART, SPECS } from '/game-city/physics.js?v=20261228215037';
export const G0 = 9.81, STAND = GUY.stand; const M = Float32Array.from(INV, v => 1 / v), TOTAL = M.reduce((a, b) => a + b, 0), MOST = 1100, clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = t => t * t * (3 - 2 * t);
const { pelvis, chest, head, nose, shL, elL, haL, shR, elR, haR, hipL, knL, anL, toL, hipR, knR, anR, toR } = J, TRUNK = [pelvis, chest, shL, shR, hipL, hipR], ARMS = [elL, haL, elR, haR], LEGS = [knL, anL, toL, knR, anR, toR], SIDES = [[-1, shL, elL, haL, hipL, knL, anL, toL], [1, shR, elR, haR, hipR, knR, anR, toR]];
const TH = Math.hypot(GUY.kn[1] - GUY.hip[1], GUY.kn[2] - GUY.hip[2]), SH = Math.hypot(GUY.an[1] - GUY.kn[1], GUY.an[2] - GUY.kn[2]);
const LIMBS = SPECS[0].bones.filter(([i, j]) => [[pelvis, chest], [chest, head], [head, nose], [chest, shL], [shL, elL], [elL, haL], [chest, shR], [shR, elR], [elR, haR], [pelvis, hipL], [hipL, knL], [knL, anL], [anL, toL], [pelvis, hipR], [hipR, knR], [knR, anR], [anR, toR]].some(([a, b]) => a === i && b === j));
const LIGHT = new Float32Array(NJ).fill(.05); for (const i of [...ARMS, ...LEGS]) LIGHT[i] = .9;      // loose limbs catch the wind: they trail behind when you fall
export class Puppet extends Rag {
  constructor(sex, scale) { super(sex, scale); this.T = new Float32Array(NJ * 3); this.T0 = new Float32Array(NJ * 3); this.w = new Float32Array(NJ); this.was = new Uint8Array(NJ); this.D = new Float32Array(NJ); this.A = new Float32Array(NJ * 3); this.F = [0, 0, 0]; this.V = [0, 0, 0]; this.up = [0, 1, 0]; this.E = [1, 0, 0, 0, 1, 0, 0, 0, 1]; this.feet = [null, null]; this.holds = null; this.limp = 0; this.mu = .15; this.h = 1 / 120; this.rounds = 7; this.eye = [0, -.6, 0, 0]; this.hv = [0, 0, 0]; this.g = [0, 0, 0]; this.gq = [0, 0, 0]; this.gd = [0, -1, 0]; }
  start(joints, vx, vy, vz, heading = 0) { super.start(joints, vx * this.h * 120, vy * this.h * 120, vz * this.h * 120, 'live', heading); this.was.fill(0); this.wall = undefined; this.sideAt = -9; this.still = 0; this.feet = [null, null]; this.holds = null; this.limp = 0; this.up[0] = this.up[2] = 0; this.up[1] = 1; return this; }
  vel(out) { super.vel(out); const k = 1 / (120 * this.h); out[0] *= k; out[1] *= k; out[2] *= k; return out; }
  hit(i, vx, vy, vz, spread) { const k = this.h * 120; super.hit(i, vx * k, vy * k, vz * k, spread); }
  // The same change of speed for the whole body.
  shove(vx, vy, vz) { const d = this.h, q = this.q; for (let i = 0; i < NJ * 3; i += 3) { q[i] -= vx * d; q[i + 1] -= vy * d; q[i + 2] -= vz * d; } }

  // ---------- the guide, and how hard it tugs ----------
  loose() { this.w.fill(0); for (const i of TRUNK) this.D[i] = 0; for (const i of ARMS) this.D[i] = 1.6; for (const i of LEGS) this.D[i] = 1.6; this.D[head] = this.D[nose] = 2; this.F[0] = this.F[1] = this.F[2] = 0; }
  // Which way the back should point, turned to smoothly, and the way the body faces.
  aim(a, x, y, z, k) {
    const u = this.up, l = Math.hypot(x, y, z) || 1, m = 1 - Math.exp(-k); u[0] += (x / l - u[0]) * m; u[1] += (y / l - u[1]) * m; u[2] += (z / l - u[2]) * m; let n = Math.hypot(...u); if (n < .05) { u[1] = 1; n = Math.hypot(...u); } u[0] /= n; u[1] /= n; u[2] /= n; this.a = a;
    let fx = Math.cos(a), fy = 0, fz = Math.sin(a); const d = fx * u[0] + fz * u[2]; fx -= u[0] * d; fy -= u[1] * d; fz -= u[2] * d; const f = Math.hypot(fx, fy, fz) || 1, E = this.E; fx /= f; fy /= f; fz /= f; E[0] = fx; E[1] = fy; E[2] = fz; E[3] = u[0]; E[4] = u[1]; E[5] = u[2]; E[6] = fy * u[2] - fz * u[1]; E[7] = fz * u[0] - fx * u[2]; E[8] = fx * u[1] - fy * u[0];
  }
  // The trunk pulls itself straight, k strongly; the head wobbles along.
  trunk(k, neck = k * .5) { const T = this.T, p = this.p, E = this.E, s = this.s; for (const i of [pelvis, chest, shL, shR, hipL, hipR, head, nose]) { const o = i * 3, x = REST[o] * s, y = (REST[o + 1] - REST[1]) * s, z = REST[o + 2] * s; for (let r = 0; r < 3; r++) T[o + r] = p[r] + E[r] * x + E[3 + r] * y + E[6 + r] * z; this.w[i] = i === head || i === nose ? neck : k; } }
  // The guide's arms and legs, hung on the trunk that trunk() has just placed. kind: 'go' (phase 0..1 is two steps, run 0..1), 'swing' (rise -1 down .. 1 up), 'fall', 'dart'.
  guide(kind, t, run, arms, legs) {
    const T = this.T, E = this.E, s = this.s, w = this.w, limb = (a, b, c, l1, l2, side, f1, f2, out) => { let o = a * 3, x = T[o], y = T[o + 1], z = T[o + 2]; for (const [j, l, f] of [[b, l1, f1], [c, l2, f2]]) { const X = Math.sin(f) * Math.cos(out) * l * s, Y = -Math.cos(f) * Math.cos(out) * l * s, Z = Math.sin(out) * side * l * s; x += E[0] * X + E[3] * Y + E[6] * Z; y += E[1] * X + E[4] * Y + E[7] * Z; z += E[2] * X + E[5] * Y + E[8] * Z; o = j * 3; T[o] = x; T[o + 1] = y; T[o + 2] = z; } };
    for (const [side, sh, el, ha, hp, kn, an, to] of SIDES) {
      const q = Math.sin(t * 6.283 + (side < 0 ? 0 : 3.142)); let a, b, o, c, d, u;
      if (kind === 'go') { a = q * (.35 + .8 * run); b = a + .25 + .9 * run; o = .16 + .2 * run; c = d = u = 0; } else if (kind === 'swing') { a = 2.6; b = 2.9; o = .15; c = .25 + run * .95 + q * .15; d = c - .7 + run * .5; u = .12; } else if (kind === 'fall') { a = 1.9 + q * .5; b = a + .4; o = .8; c = q * .6; d = c - .8; u = .4; } else { a = 2.8; b = 2.9; o = .1; c = -.3 + q * .35; d = c - .4; u = .1; }
      if (arms) { limb(sh, el, ha, GUY.ua, GUY.fa, side, a, b, o); w[el] = w[ha] = arms; } if (legs) { limb(hp, kn, an, TH, SH, side, c, d, u); w[kn] = w[an] = legs; w[to] = 0; }
    }
  }
  want(i, x, y, z, k) { const T = this.T, o = i * 3; T[o] = x; T[o + 1] = y; T[o + 2] = z; this.w[i] = k; }
  // A hand goes for a point, as far as the arm is long.
  grab(side, x, y, z, k) { const p = this.p, [, sh, , ha] = SIDES[side], o = sh * 3, r = (GUY.ua + GUY.fa) * this.s * .985; let dx = x - p[o], dy = y - p[o + 1], dz = z - p[o + 2]; const l = Math.hypot(dx, dy, dz) || 1, m = Math.min(1, r / l); this.want(ha, p[o] + dx * m, p[o + 1] + dy * m, p[o + 2] + dz * m, k); }
  // Feet: each one stays where it is put, until the weight has moved off it. Then it is picked up and thrown to where the weight is going.
  walk(dt, V, gy, cx = 0, cz = 0, k = 34) {
    const p = this.p, s = this.s, c = Math.cos(this.a), n = Math.sin(this.a), vx = V[0] - cx, vz = V[2] - cz, sp = Math.hypot(vx, vz), T = clamp(.23 - sp * .022, .1, .23), ahead = Math.min(.17, sp * .05) / (sp || 1), far = .09 + Math.min(.13, sp * .035); this.lean = 0;
    for (let i = 0; i < 2; i++) {
      const [side, , , , , , an, to] = SIDES[i], o = an * 3, hx = p[0] - n * side * GUY.an[2] * s, hz = p[2] + c * side * GUY.an[2] * s, f = this.feet[i] ||= { x: p[o], z: p[o + 2], up: 0, k: 0, x0: 0, z0: 0 }, g = this.feet[1 - i]; f.x += cx * dt; f.z += cz * dt; let y = gy + GUY.an[1] * s;
      if (!f.up && (!g?.up || g.k > .75 && sp > 3) && Math.hypot(f.x - hx - vx * .02, f.z - hz - vz * .02) > far) { f.up = 1; f.k = 0; f.x0 = p[o]; f.z0 = p[o + 2]; }
      if (f.up) { f.k += dt / T; const q = Math.min(1, f.k), e = smooth(q), left = T * (1 - q) * .6; f.x = f.x0 + (hx + vx * (ahead + left) - f.x0) * e; f.z = f.z0 + (hz + vz * (ahead + left) - f.z0) * e; y += Math.sin(q * Math.PI) * Math.min(.17, .08 + sp * .015) * s; this.lean -= side; if (q >= 1) f.up = 0; }
      this.want(an, f.x, y, f.z, k); this.want(to, f.x + c * .1 * s, y - .048 * s, f.z + n * .1 * s, k * .8);
    }
  }
  // Both hands and feet on a wall (nx, nz: the way it faces, d: how far it is). Each holds on until the body has moved on, then finds a new hold.
  cling(dt, V, nx, nz, d, k = 26) {
    const p = this.p, s = this.s, H = this.holds ||= [0, 1, 2, 3].map(() => null), rx = -nz, rz = nx, busy = H.filter(h => h && h.k < 1).length; let n = busy;
    [[haL, -.36, .72], [haR, .36, .72], [anL, -.27, -.36], [anR, .27, -.36]].forEach(([j, l, up], i) => { const w = -l, x = p[0] + rx * w * s + V[0] * .07, y = p[1] + up * s + V[1] * .07, z = p[2] + rz * w * s + V[2] * .07; let h = H[i]; if (!h || h.k >= 1 && n < 2 && Math.hypot(h.x - x, h.y - y, h.z - z) > .2) { h = H[i] = { x, y, z, k: 0 }; n++; } if (h.k < 1) { h.k += dt / .13; h.x = x; h.y = y; h.z = z; } const e = (h.x - p[0]) * nx + (h.z - p[2]) * nz + d - .06 - .1 * Math.max(0, Math.sin(Math.min(1, h.k) * Math.PI)); this.want(j, h.x - nx * e, h.y, h.z - nz * e, k); });
  }
  // A blow: the fist (or the boot) is drawn back and then thrown forward, as hard as the muscles can. k 0..1 is how far along it is.
  blow(move, k, a, pitch = 0) {
    if (k > .55) return; const p = this.p, s = this.s, c = Math.cos(a), n = Math.sin(a), back = k < .2, L = move === 'jab' || move === 'hookL' ? 0 : 1, side = L ? 1 : -1, y0 = p[chest * 3 + 1], X = p[chest * 3], Z = p[chest * 3 + 2], at = (f, l, u, t) => this.grab(L, X + (c * f - n * l * side) * s, y0 + u * s, Z + (n * f + c * l * side) * s, t);
    if (move === 'kick') { const o = pelvis * 3, f = back ? -.3 : .6; this.want(anR, p[o] + (c * f - n * .12) * s, p[o + 1] + (back ? -.4 : .02) * s, p[o + 2] + (n * f + c * .12) * s, 46); this.w[toR] = 0; return; }
    if (move === 'bat') { back ? at(.15, .8, .15, 34) : at(.45, -.6, -.05, 44); return; } const u = move === 'upper' ? back ? -.5 : .6 : back ? 0 : .22 + pitch * .5; back ? at(-.15, .55, u, 34) : at(move[0] === 'h' ? .7 : .9, move[0] === 'h' ? -.1 : .05, u, 54);
  }
  // Holding something that shoots, straight at where it is aimed.
  point(hold, pitch, a, k, kick = 0) { const p = this.p, s = this.s, c = Math.cos(a), n = Math.sin(a), f = Math.cos(pitch), u = Math.sin(pitch), X = p[chest * 3], Y = p[chest * 3 + 1] + .05 * s, Z = p[chest * 3 + 2], at = (i, d, l) => this.grab(i, X + (c * f * d - n * l) * s, Y + u * d * s, Z + (n * f * d + c * l) * s, 40 * k), r = (hold === 'long' ? .42 : .55) - kick * .08; at(1, r, .16); if (hold !== 'bat') at(0, hold === 'long' ? .6 : r, hold === 'long' ? .02 : .04); }

  // ---------- time ----------
  // slow: for people far away, half the steps and fewer rounds
  step(dt, space, cars, slow) { const h = slow ? 1 / 60 : 1 / 120; if (h !== this.h) { const k = h / this.h, p = this.p, q = this.q; for (let i = 0; i < NJ * 3; i++) q[i] = p[i] - (p[i] - q[i]) * k; this.h = h; } this.rounds = slow ? 4 : this.limp > .5 ? 12 : 7; this.acc = Math.min(this.acc + dt, .06); while (this.acc >= h) { this.acc -= h; this.tick(h, space, cars); } if (this.face) this.googly(dt); }
  // owner.will(dt, V) says what the muscles want and F, the push on the whole body; owner.pull(dt) lets ropes act.
  tick(dt, space, cars) {
    const p = this.p, q = this.q, T = this.T, T0 = this.T0, A = this.A, w = this.w, D = this.D, was = this.was, V = this.vel(this.V), S = SPECS[0], s = this.s; this.t += dt; this.owner?.will(dt, V, space);
    // each joint with a wish is pulled to it and slowed to the wish's own speed; the others only rub a little against the body
    let mx = 0, my = 0, mz = 0; const k = 1 - this.limp;
    for (let i = 0; i < NJ; i++) {
      const o = i * 3, W = w[i] * k, a = W * W, b = 1.7 * W, d = D[i]; let x = 0, y = 0, z = 0; const vx = (p[o] - q[o]) / dt, vy = (p[o + 1] - q[o + 1]) / dt, vz = (p[o + 2] - q[o + 2]) / dt;
      if (W > .01) { const n = was[i]; x = (T[o] - p[o]) * a + ((n ? (T[o] - T0[o]) / dt : V[0]) - vx) * b; y = (T[o + 1] - p[o + 1]) * a + ((n ? (T[o + 1] - T0[o + 1]) / dt : V[1]) - vy) * b; z = (T[o + 2] - p[o + 2]) * a + ((n ? (T[o + 2] - T0[o + 2]) / dt : V[2]) - vz) * b; const l = Math.hypot(x, y, z); if (l > MOST) { x *= MOST / l; y *= MOST / l; z *= MOST / l; } was[i] = 1; T0[o] = T[o]; T0[o + 1] = T[o + 1]; T0[o + 2] = T[o + 2]; } else { was[i] = 0; x = (V[0] - vx) * d; y = (V[1] - vy) * d; z = (V[2] - vz) * d; }
      A[o] = x; A[o + 1] = y; A[o + 2] = z; const m = M[i]; mx += x * m; my += y * m; mz += z * m;
    }
    // muscles alone cannot move the whole body: what is left over is taken back. The push and gravity can.
    const fx = this.F[0] - mx / TOTAL, fy = this.F[1] - my / TOTAL - G0, fz = this.F[2] - mz / TOTAL, d2 = dt * dt, top = 55 * dt;
    for (let j = 0; j < NJ; j++) {
      const i = j * 3, air = 1 - dt * (w[j] ? .05 : LIGHT[j]); let vx = (p[i] - q[i]) * air + (A[i] + fx) * d2, vy = (p[i + 1] - q[i + 1]) * air + (A[i + 1] + fy) * d2, vz = (p[i + 2] - q[i + 2]) * air + (A[i + 2] + fz) * d2; const l = Math.hypot(vx, vy, vz); if (l > top) { vx *= top / l; vy *= top / l; vz *= top / l; }
      q[i] = p[i]; q[i + 1] = p[i + 1]; q[i + 2] = p[i + 2]; p[i] += vx; p[i + 1] += vy; p[i + 2] += vz;
    }
    this.owner?.pull?.(dt);
    for (let n = 0; n < this.rounds; n++) { for (const [i, j, l] of S.bones) this.link(i, j, l * s, 0); for (const [i, j, a, b] of S.limit) this.link(i, j, a * s, b * s, 1); for (const [i, j, l] of APART) this.link(i, j, l * s, 1e9, 1); if (n % 3 === 0 && (n === 0 || this.rounds > 4)) this.hinges(s); }
    if (this.flat !== undefined && this.limp < .5) this.floor(this.flat); else this.contacts(dt, space, cars); this.tidy();
    if (this.limp > .5) { const low = p[1] - (this.gy ?? p[1]) < .42 * s; if (low) this.down += dt; this.still = low && Math.hypot(V[0], V[2]) < .5 && Math.abs(V[1]) < .6 ? this.still + dt : 0; } else this.still = this.down = 0;
  }
  // The pavement under somebody who is only walking along it.
  floor(y) { const p = this.p, q = this.q, s = this.s; this.gy = y; for (const [i, r] of [[anL, .08], [anR, .08], [toL, .03], [toR, .03], [knL, .07], [knR, .07], [haL, .07], [haR, .07]]) { const o = i * 3 + 1, d = y + r * s - p[o]; if (d > 0) { p[o] += d; q[o] = Math.max(q[o], p[o]); } } }
  // A limb caught behind something comes back to the body instead of growing long.
  tidy() { const p = this.p, q = this.q; for (const [i, j, l] of LIMBS) { const u = i * 3, v = j * 3, dx = p[v] - p[u], dy = p[v + 1] - p[u + 1], dz = p[v + 2] - p[u + 2], d = Math.hypot(dx, dy, dz) || 1e-6, L = l * this.s; let k = 0; if (d > L * 1.12) k = L * 1.12 / d - 1; else if (d < L * .88) k = L * .88 / d - 1; if (!k) continue; p[v] += dx * k; p[v + 1] += dy * k; p[v + 2] += dz * k; q[v] += dx * k; q[v + 1] += dy * k; q[v + 2] += dz * k; } }
  // Whatever he holds hangs by its grip from his right hand, and flops about. gd: which way it points.
  dangle(dt, tug) {
    const p = this.p, o = haR * 3, g = this.g, v = this.gq, L = .32, h = Math.min(dt, .04) / 3, d = this.gd; if (Math.hypot(g[0] - p[o], g[1] - p[o + 1], g[2] - p[o + 2]) > 1.5) { for (let r = 0; r < 3; r++) { g[r] = p[o + r] - (r === 1 ? L : 0); v[r] = 0; } }
    for (let n = 0; n < 3 && h > 0; n++) { const b = [g[0], g[1], g[2]]; v[1] -= G0 * h; for (let r = 0; r < 3; r++) { v[r] = v[r] * Math.exp(-h * 1.6) + (tug ? (p[o + r] + tug[r] * L - g[r]) * 420 * h - v[r] * 9 * h : 0); g[r] += v[r] * h; } const x = g[0] - p[o], y = g[1] - p[o + 1], z = g[2] - p[o + 2], l = Math.hypot(x, y, z) || 1; g[0] = p[o] + x / l * L; g[1] = p[o + 1] + y / l * L; g[2] = p[o + 2] + z / l * L; for (let r = 0; r < 3; r++) v[r] = clamp((g[r] - b[r]) / h, -30, 30); }
    for (let r = 0; r < 3; r++) d[r] = (g[r] - p[o + r]) / L;
  }
  // His pupils are loose discs in a dish: they drop to the bottom and rattle about when his head moves.
  googly(dt) {
    if (dt <= 0) return; const p = this.p, q = this.q, e = this.eye, h = this.hv, o = head * 3, n = nose * 3, c = chest * 3, g = [0, -9.81, 0]; for (let r = 0; r < 3; r++) { const v = (p[o + r] - q[o + r]) / this.h; g[r] -= clamp((v - h[r]) / Math.max(dt, .008), -60, 60) * .5; h[r] = v; }
    let fx = p[n] - p[o], fy = p[n + 1] - p[o + 1], fz = p[n + 2] - p[o + 2], l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l; let ux = p[o] - p[c], uy = p[o + 1] - p[c + 1], uz = p[o + 2] - p[c + 2]; const d = ux * fx + uy * fy + uz * fz; ux -= fx * d; uy -= fy * d; uz -= fz * d; l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l; const rx = fy * uz - fz * uy, ry = fz * ux - fx * uz, rz = fx * uy - fy * ux, t = Math.min(dt, .033);
    e[2] = (e[2] + (g[0] * rx + g[1] * ry + g[2] * rz) * t * 2.4) * Math.exp(-t * 2.2); e[3] = (e[3] + (g[0] * ux + g[1] * uy + g[2] * uz) * t * 2.4) * Math.exp(-t * 2.2); e[0] += e[2] * t; e[1] += e[3] * t; const m = Math.hypot(e[0], e[1]); if (m > 1) { e[0] /= m; e[1] /= m; const v = e[2] * e[0] + e[3] * e[1]; if (v > 0) { e[2] -= e[0] * v * 1.45; e[3] -= e[1] * v * 1.45; } }
  }
}
// Two bodies cannot be in the same place.
const FAT = [[pelvis, .2], [chest, .19], [head, .2], [haL, .07], [haR, .07], [knL, .08], [knR, .08], [elL, .07], [elR, .07]];
export function bump(a, b) {
  const p = a.p, r = b.p; if (Math.abs(p[0] - r[0]) > 1.6 || Math.abs(p[2] - r[2]) > 1.6 || Math.abs(p[1] - r[1]) > 2) return false; let hit = false;
  for (const [i, ri] of FAT) for (const [j, rj] of FAT) { const u = i * 3, v = j * 3, dx = r[v] - p[u], dy = r[v + 1] - p[u + 1], dz = r[v + 2] - p[u + 2], d = Math.hypot(dx, dy, dz), D = ri + rj - d; if (D <= 0 || d < 1e-5) continue; const wa = INV[i], wb = INV[j], k = Math.min(D, .05) / d / (wa + wb) * .8, x = k * wa, y = k * wb; p[u] -= dx * x; p[u + 1] -= dy * x; p[u + 2] -= dz * x; r[v] += dx * y; r[v + 1] += dy * y; r[v + 2] += dz * y; hit = true; }
  return hit;
}
