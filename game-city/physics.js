// The physical world: what you stand on, what stops you, what a bullet hits; people whose muscles fight to stay up; and cars that can be knocked over.
// No drawing here, so game-city-src/test-physics.mjs can run it without a screen.
import { height } from '/game-city/data.js?v=20261228211146';
import { J, NJ, BODY, frames, toWorld, rise, reach } from '/game-city/body.js?v=20261228211146';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, G = 9.81;

// The height of a solid thing's top above its own base, over the point (f, l) in its own frame: flat, or a pitched roof along its width.
const topAt = (o, f) => o.car ? (Math.abs(f) < 1.1 ? 1.42 : .92) : o.rise ? o.top + o.rise * (1 - Math.min(1, Math.abs(f) / o.hx)) : o.top ?? 99;
// ---------- the city as something solid ----------
export class Space {
  constructor(drive, roads) { this.d = drive; this.roads = roads; this.list = []; }
  // The highest thing to stand on that is not above `y` plus a step: the ground, a flyover or the tunnel road.
  ground(x, z, y = 1e9, step = .75) {
    const h = height(x, z); let best = -1e9; const n = this.roads.nearest(x, z, 1.2); let g = h + (n && n.d < .25 ? 0 : .12) + this.d.hill(x, z) + this.d.shore(x, z), hole = false;
    for (const q of this.roads.decksAt(x, z)) { if (Math.abs(q.lat) > 13.9) continue; const t = h + q.h; if (q.cut && !q.covered) hole = true; if (t <= y + step && t > best) best = t; }
    if (this.d.onPier(x, z)) { const t = this.d.pier.y; if (t <= y + step && t > best) best = t; }
    if (!hole && g <= y + step && g > best) best = g;
    // roofs, and the tops of parked cars, for somebody who says how high they are
    if (y < 1e8) this.d.over(x, z, o => { if (o.dead || !o.roof && !o.car) return; const dx = x - o.x, dz = z - o.z; let f = 0; if (o.t) { if (dx * dx + dz * dz > o.r * o.r) return; } else { f = dx * o.c + dz * o.s; if (Math.abs(f) > o.hx || Math.abs(-dx * o.s + dz * o.c) > o.hz) return; } const t = (o.base ??= height(o.x, o.z)) + topAt(o, f); if (t > best && t <= y + step) best = t; });
    return best > -1e8 ? best : hole ? best = h - 7.4 : g;
  }
  near(x, z, r, fn) { this.d.near(x, z, r, fn); }
  // Keeps a standing body (circle of radius r, feet at y) out of everything. Returns the fixed place in this.px, this.pz and whether it touched.
  clear(x, z, r, y, h = 1.7) {
    let hit = false; this.nx = this.nz = 0;
    for (let k = 0; k < 2; k++) {
      let again = false; this.near(x, z, r, o => {
        if (o.dead) return; const base = o.base ??= height(o.x, o.z); if (y + h < base - 1 || y > base + (o.top ?? 99) + (o.rise || 0) - .25) return; if ((o.rise || o.car) && !o.t && y > base + topAt(o, clamp((x - o.x) * o.c + (z - o.z) * o.s, -o.hx, o.hx)) - .3) return; let nx, nz, D;
        if (o.t) { const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz) || 1e-3; D = r + o.r - d; nx = dx / d; nz = dz / d; }
        else { const dx = x - o.x, dz = z - o.z, f = dx * o.c + dz * o.s, l = -dx * o.s + dz * o.c, cf = clamp(f, -o.hx, o.hx), cl = clamp(l, -o.hz, o.hz); let ex = f - cf, el = l - cl; const d = Math.hypot(ex, el); if (d >= r) return; if (d < 1e-4) { const a = o.hx - Math.abs(f), b = o.hz - Math.abs(l); if (a < b) { ex = Math.sign(f) || 1; el = 0; D = a + r; } else { ex = 0; el = Math.sign(l) || 1; D = b + r; } } else { ex /= d; el /= d; D = r - d; } nx = ex * o.c - el * o.s; nz = ex * o.s + el * o.c; }
        if (D > 0) { x += nx * D; z += nz * D; hit = again = true; this.nx = nx; this.nz = nz; this.what = o; }
      }); if (!again) break;
    }
    for (const q of this.roads.decksAt(x, z)) {
      const on = Math.abs(y - (height(x, z) + q.h)) < 1.2, lx = q.ez, lz = -q.ex, g = Math.sign(q.lat) || 1, a = Math.abs(q.lat); let D = 0;
      if (on && Math.abs(q.h) > .7) { if (a > 13.35 - r && a < 14.4) D = -(a - (13.35 - r)); } else if (!on && (q.cut ? !q.covered : q.h < 5.2) && Math.abs(q.h) > .7 && a < 14.2 + r) D = 14.2 + r - a;
      if (D) { x += lx * g * D; z += lz * g * D; hit = true; this.nx = lx * g * Math.sign(D); this.nz = lz * g * Math.sign(D); this.what = null; }
    }
    const s = this.d.sea(x, z); if (s > 0) { z -= s; hit = true; }
    const E = 3040; x = clamp(x, -E, E); z = clamp(z, -E, E); this.px = x; this.pz = z; return hit;
  }
  // Something fast went from (x0, z0) to (x1, z1) at height y: did it jump through a thin wall? If so, this.px, this.pz is the spot in front of it and this.nx, this.nz the way the wall faces.
  stop(x0, z0, x1, z1, r, y) { const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz); if (l < .01) return false; const d = this.ray(x0, y, z0, dx / l, 0, dz / l, l + r); if (!this.hit || this.hit === 'ground' || Math.abs(this.hn[1]) > .5) return false; const nx = this.hn[0], nz = this.hn[2], k = Math.max(0, d - r); this.nx = nx; this.nz = nz; this.px = x0 + dx / l * k; this.pz = z0 + dz / l * k; this.what = this.hit; return d < l + r * .5; }
  // How far a straight line goes before it meets something solid. Sets this.hit and this.hn (the way the surface faces).
  ray(x, y, z, dx, dy, dz, far) {
    let best = far; this.hit = null; this.hn = [0, 1, 0]; const seen = this.seen ||= new Set(), flat = Math.hypot(dx, dz); seen.clear();
    const test = o => {
      if (o.dead || seen.has(o)) return; seen.add(o); const base = o.base ??= height(o.x, o.z), top = base + (o.top ?? 99); let t0 = 0, t1 = best, nx = 0, nz = 0, ny = 0;
      if (o.t) { const px = x - o.x, pz = z - o.z, a = dx * dx + dz * dz, b = px * dx + pz * dz, c = px * px + pz * pz - o.r * o.r, D = b * b - a * c; if (D < 0 || a < 1e-9) return; t0 = (-b - Math.sqrt(D)) / a; if (t0 < 0) return; nx = (px + dx * t0) / o.r; nz = (pz + dz * t0) / o.r; }
      else for (const [p, d, h, ax, az] of [[(x - o.x) * o.c + (z - o.z) * o.s, dx * o.c + dz * o.s, o.hx, o.c, o.s], [-(x - o.x) * o.s + (z - o.z) * o.c, -dx * o.s + dz * o.c, o.hz, -o.s, o.c]]) { if (Math.abs(d) < 1e-9) { if (Math.abs(p) > h) return; continue; } let a = (-h - p) / d, b = (h - p) / d, s = -1; if (a > b) { const q = a; a = b; b = q; s = 1; } if (a > t0) { t0 = a; nx = ax * s; nz = az * s; } if (b < t1) t1 = b; if (t0 > t1) return; }
      let Y = y + dy * t0; if (Y > top) { if (dy >= 0) return; const t = (top - y) / dy; if (t > t1) return; t0 = t; nx = nz = 0; ny = 1; } else if (Y < base - 1) return;
      if (t0 < best && t0 >= 0) { best = t0; this.hit = o; this.hn = [nx, ny, nz]; }
    };
    for (let s = 0; s < Math.min(far, best) + 8; s += 12) this.near(x + dx * s, z + dz * s, 9 * Math.max(.2, flat) + 1, test);
    let py = y; for (let s = 1.5; s < best + 1.5; s += 1.5) { const t = Math.min(s, best), Y = y + dy * t, g = this.ground(x + dx * t, z + dz * t, py + .1, .3); if (Y < g) { const g0 = y + dy * (t - 1.5) - g, k = clamp(g0 / (g0 - (Y - g)), 0, 1); const T = t - 1.5 + 1.5 * k; if (T < best) { best = Math.max(0, T); this.hit = 'ground'; this.hn = [0, 1, 0]; } break; } py = Y; }
    return best;
  }
}

// ---------- a car as a person meets it ----------
// Height of the bodywork above the road, f metres in front of the middle.
export function roofline(k, f) { const q = k.shape; if (!q) return k.bus ? 4.3 : 1.45; if (f > q.c[0]) return q.hood; if (f > q.c[1]) return q.hood + (q.roof - q.hood) * (q.c[0] - f) / (q.c[0] - q.c[1]); if (f > q.c[2]) return q.roof; if (f > q.c[3]) return q.tail + (q.roof - q.tail) * (f - q.c[3]) / (q.c[2] - q.c[3]); return q.tail; }

// ---------- people as physics ----------
const { pelvis, chest, head, nose, shL, elL, haL, shR, elR, haR, hipL, knL, anL, toL, hipR, knR, anR, toR } = J;
export const INV = new Float32Array(NJ); [[pelvis, .09], [chest, .09], [head, .2], [nose, .9], [shL, .16], [shR, .16], [elL, .42], [elR, .42], [haL, .7], [haR, .7], [hipL, .13], [hipR, .13], [knL, .24], [knR, .24], [anL, .4], [anR, .4], [toL, .9], [toR, .9]].forEach(([i, v]) => INV[i] = v);
const RAD = new Float32Array(NJ).fill(.06); RAD[pelvis] = .12; RAD[chest] = .12; RAD[head] = .11; RAD[nose] = .02; RAD[shL] = RAD[shR] = .075; RAD[hipL] = RAD[hipR] = .095; RAD[haL] = RAD[haR] = .045; RAD[toL] = RAD[toR] = .03; RAD[anL] = RAD[anR] = .055;
const BONES = [[shL, elL], [elL, haL], [shR, elR], [elR, haR], [hipL, knL], [knL, anL], [hipR, knR], [knR, anR], [anL, toL], [anR, toR], [knL, toL], [knR, toR], [chest, head], [head, nose]];
const TRUNK = [[pelvis, chest], [pelvis, hipL], [pelvis, hipR], [hipL, hipR], [chest, shL], [chest, shR], [shL, shR], [pelvis, shL], [pelvis, shR], [chest, hipL], [chest, hipR]];
const LIMIT = [[shL, hipR, .8, 1.1], [shR, hipL, .8, 1.1], [shL, hipL, .78, 1.08], [shR, hipR, .78, 1.08], [nose, chest, .9, 1.28], [nose, shL, .72, 1.4], [nose, shR, .72, 1.4], [head, pelvis, .88, 1.02], [knL, chest, .42, 1.06], [knR, chest, .42, 1.06], [anL, hipL, .38, 1], [anR, hipR, .38, 1], [haL, shL, .3, 1], [haR, shR, .3, 1], [toL, hipL, .4, 1.02], [toR, hipR, .4, 1.02]];
export const APART = [[knL, knR, .13], [anL, anR, .1], [haL, chest, .17], [haR, chest, .17], [haL, pelvis, .16], [haR, pelvis, .16], [elL, chest, .2], [elR, chest, .2], [haL, head, .14], [haR, head, .14], [knL, pelvis, .26], [knR, pelvis, .26]];
export const SPECS = BODY.map(b => { const L = (i, j) => Math.hypot(b.rest[i * 3] - b.rest[j * 3], b.rest[i * 3 + 1] - b.rest[j * 3 + 1], b.rest[i * 3 + 2] - b.rest[j * 3 + 2]); return { bones: [...BONES, ...TRUNK].map(([i, j]) => [i, j, L(i, j)]), limit: LIMIT.map(([i, j, a, c]) => [i, j, L(i, j) * a, L(i, j) * c]) }; });
const T = new Float32Array(NJ * 3), LP = new Float32Array(NJ * 3), FR = new Float32Array(180);

export class Rag {
  constructor(sex, scale = 1) { this.sex = sex; this.s = scale; this.p = new Float32Array(NJ * 3); this.q = new Float32Array(NJ * 3); this.state = 'off'; this.t = 0; this.touch = new Uint8Array(NJ); this.snap = new Float32Array(NJ * 3); }
  // Hand the body over to physics, exactly where the animation had it. kind 'stumble' tries to stay on its feet, 'fall' goes down.
  start(joints, vx, vy, vz, kind, heading, strength = 1) {
    this.p.set(joints); const d = 1 / 120; for (let i = 0; i < NJ; i++) { this.q[i * 3] = joints[i * 3] - vx * d; this.q[i * 3 + 1] = joints[i * 3 + 1] - vy * d; this.q[i * 3 + 2] = joints[i * 3 + 2] - vz * d; }
    this.state = kind; this.t = 0; this.still = 0; this.a = heading; this.power = strength; this.acc = 0; this.hitCar = 0; this.down = 0; this.steps = [null, null]; this.limp = 0; this.impact = 0; return this;
  }
  // A blow: metres per second given to one joint, and less to its neighbours.
  hit(i, vx, vy, vz, spread = .35) { const d = 1 / 120, ix = i * 3; for (let j = 0; j < NJ; j++) { const o = j * 3, r = Math.hypot(this.p[o] - this.p[ix], this.p[o + 1] - this.p[ix + 1], this.p[o + 2] - this.p[ix + 2]), k = j === i ? 1 : spread * Math.exp(-r * 2.2); this.q[o] -= vx * d * k; this.q[o + 1] -= vy * d * k; this.q[o + 2] -= vz * d * k; } }
  fall() { if (this.state === 'stumble') { this.state = 'fall'; this.t = 0; } }
  vel(out) { let x = 0, y = 0, z = 0, m = 0; for (const i of [pelvis, chest, hipL, hipR, shL, shR]) { const w = 1 / INV[i]; x += (this.p[i * 3] - this.q[i * 3]) * w; y += (this.p[i * 3 + 1] - this.q[i * 3 + 1]) * w; z += (this.p[i * 3 + 2] - this.q[i * 3 + 2]) * w; m += w; } out[0] = x / m * 120; out[1] = y / m * 120; out[2] = z / m * 120; return out; }
  step(dt, space, cars, dead) { this.acc = Math.min(this.acc + dt, .06); while (this.acc > 1 / 120) { this.acc -= 1 / 120; this.tick(1 / 120, space, cars, dead); } }
  tick(dt, space, cars, dead) {
    const p = this.p, q = this.q, B = BODY[this.sex], S = SPECS[this.sex], s = this.s; this.t += dt; if (dead) this.limp = Math.min(1, this.limp + dt * 2.5);
    const V = this._v ||= [0, 0, 0]; this.vel(V); const speed = Math.hypot(V[0], V[2]);
    // 1. move on, pulled down
    const air = Math.exp(-dt * .12); for (let i = 0; i < NJ; i++) { const o = i * 3; let vx = (p[o] - q[o]) * air, vy = (p[o + 1] - q[o + 1]) * air - G * dt * dt, vz = (p[o + 2] - q[o + 2]) * air; const l = Math.hypot(vx, vy, vz); if (l > .3) { vx *= .3 / l; vy *= .3 / l; vz *= .3 / l; } q[o] = p[o]; q[o + 1] = p[o + 1]; q[o + 2] = p[o + 2]; p[o] += vx; p[o + 1] += vy; p[o + 2] += vz; }
    // 2. muscles
    if (this.state === 'stumble') this.balance(dt, space, V, speed, B, s); else this.brace(dt, V, B, s, dead);
    // 3. the body holds together, and bends only the way bodies do
    const n = 7; for (let k = 0; k < n; k++) {
      for (const [i, j, l] of S.bones) this.link(i, j, l * s, 0); for (const [i, j, a, b] of S.limit) this.link(i, j, a * s, b * s, 1); for (const [i, j, l] of APART) this.link(i, j, l * s, 1e9, 1);
      if (k % 3 === 0) this.hinges(s);
    }
    // 4. the ground, walls and cars
    this.contacts(dt, space, cars);
    // 5. is it over?
    if (this.state !== 'stumble') { const low = p[1] - this.gy < .6; if (low) this.down += dt; this.still = low && speed < .5 && Math.abs(V[1]) < .6 ? this.still + dt : 0; }
  }
  link(i, j, a, b, range) { const p = this.p, u = i * 3, v = j * 3; let dx = p[v] - p[u], dy = p[v + 1] - p[u + 1], dz = p[v + 2] - p[u + 2]; const d = Math.hypot(dx, dy, dz) || 1e-6, want = range ? (d < a ? a : d > b ? b : d) : a; if (want === d) return; const w = INV[i] + INV[j], k = (d - want) / d / w, x = k * INV[i], y = k * INV[j]; p[u] += dx * x; p[u + 1] += dy * x; p[u + 2] += dz * x; p[v] -= dx * y; p[v + 1] -= dy * y; p[v + 2] -= dz * y; }
  hinges(s) {      // knees only bend back, elbows only forward, seen from the hips and the shoulders
    const p = this.p; frames(p, FR); for (const [a, b, c, f, dir] of [[hipL, knL, anL, 0, 1], [hipR, knR, anR, 0, 1], [shL, elL, haL, 12, -1], [shR, elR, haR, 12, -1]]) {
      const fx = FR[f], fy = FR[f + 1], fz = FR[f + 2], mx = (p[a * 3] + p[c * 3]) / 2, my = (p[a * 3 + 1] + p[c * 3 + 1]) / 2, mz = (p[a * 3 + 2] + p[c * 3 + 2]) / 2, d = ((p[b * 3] - mx) * fx + (p[b * 3 + 1] - my) * fy + (p[b * 3 + 2] - mz) * fz) * dir; if (d >= .004) continue; const k = (.004 - d) * dir * .5; p[b * 3] += fx * k; p[b * 3 + 1] += fy * k; p[b * 3 + 2] += fz * k; for (const e of [a, c]) { p[e * 3] -= fx * k * .5; p[e * 3 + 1] -= fy * k * .5; p[e * 3 + 2] -= fz * k * .5; } }
  }
  // Staying up: hold the body over the feet, and throw a foot out where it is falling to.
  balance(dt, space, V, speed, B, s) {
    const p = this.p, q = this.q, gy = this.gy = space.ground(p[0], p[2], p[1], .2), c = Math.cos(this.a), n = Math.sin(this.a), pw = this.power * Math.max(.25, 1 - this.t * .22);
    const pull = (i, x, y, z, k) => { const o = i * 3, w = 1 - Math.exp(-dt * k); p[o] += (x - p[o]) * w; p[o + 1] += (y - p[o + 1]) * w; p[o + 2] += (z - p[o + 2]) * w; };
    const lx = clamp(-V[0] * .018, -.16, .16), lz = clamp(-V[2] * .018, -.16, .16), X = p[0], Z = p[2], sway = Math.sin(this.t * 9) * .02;
    pull(pelvis, X, gy + (.90 - Math.min(.16, speed * .035)) * s, Z, 26 * pw); pull(chest, X + lx, p[1] + .455 * s, Z + lz, 17 * pw); pull(head, p[chest * 3] + c * .02, p[chest * 3 + 1] + .22 * s, p[chest * 3 + 2] + n * .02, 9 * pw); pull(nose, p[head * 3] + c * .113, p[head * 3 + 1], p[head * 3 + 2] + n * .113, 8 * pw);
    for (const [L, R, w] of [[shL, shR, B.sw], [hipL, hipR, B.hw]]) { const at = L === shL ? chest : pelvis; pull(L, p[at * 3] + n * w * s, p[L * 3 + 1], p[at * 3 + 2] - c * w * s, 7 * pw); pull(R, p[at * 3] - n * w * s, p[R * 3 + 1], p[at * 3 + 2] + c * w * s, 7 * pw); }
    // arms out for balance
    for (const [h, e, sh, side] of [[haL, elL, shL, -1], [haR, elR, shR, 1]]) { const o = sh * 3, wave = Math.sin(this.t * 8 + side) * .12, out = .3 + Math.min(.2, speed * .06); pull(h, p[o] - n * side * out + c * (.22 + wave), p[o + 1] - .18 + wave * side, p[o + 2] + c * side * out + n * (.22 + wave), 9 * pw); }
    // feet: one swings while the other holds
    const foot = [[anL, toL, -1], [anR, toR, 1]]; let busy = this.steps[0]?.up || this.steps[1]?.up;
    foot.forEach(([an, to, side], i) => {
      let f = this.steps[i]; if (!f) { f = this.steps[i] = { x: p[an * 3], z: p[an * 3 + 2], up: 0, k: 0 }; } const wx = X + V[0] * .24 - n * side * .13 * s, wz = Z + V[2] * .24 + c * side * .13 * s, far = Math.hypot(f.x - wx, f.z - wz);
      if (!f.up && !busy && far > .22 + (this.t < .1 ? 0 : .02)) { f.up = 1; f.k = 0; f.x0 = f.x; f.z0 = f.z; busy = true; } let y = gy + .085 * s;
      if (f.up) { f.k += dt / clamp(.26 - speed * .02, .13, .26); const k = Math.min(1, f.k), e = k * k * (3 - 2 * k), tx = X + V[0] * .27 - n * side * .13 * s, tz = Z + V[2] * .27 + c * side * .13 * s; f.x = f.x0 + (tx - f.x0) * e; f.z = f.z0 + (tz - f.z0) * e; y += Math.sin(k * Math.PI) * .14; if (k >= 1) f.up = 0; }
      pull(an, f.x, y, f.z, 60); pull(to, f.x + c * .15, y - .05, f.z + n * .15, 40);
      // a planted foot takes speed out of the body
      if (!f.up) { const k = 1 - Math.exp(-dt * 2.7 * pw); for (let j = 0; j < 12; j++) if (j < 10) { q[j * 3] += (p[j * 3] - q[j * 3]) * k * .5; q[j * 3 + 2] += (p[j * 3 + 2] - q[j * 3 + 2]) * k * .5; } }
    });
    const tilt = (p[chest * 3 + 1] - p[1]) / (.46 * s); if (speed > 4.6 || tilt < .62 || p[1] - gy < .55 * s || p[1] - gy > 1.35 || this.t > 1.2 && speed > 2.2) { this.state = 'fall'; this.t = 0; } else if (this.t > .45 && speed < .55) this.state = 'ok';
  }
  // Falling and lying: arms go out to break the fall, legs kick in the air, then everything lets go.
  brace(dt, V, B, s, dead) {
    const p = this.p, k0 = (1 - this.limp) * (this.down < .25 ? 1 : Math.max(.12, 1 - (this.down - .25) * .9)) * this.power; if (k0 < .02) return; frames(p, FR); const up = FR[4], fdown = FR[1], air = this.touch[pelvis] ? 0 : 1, w = this.t * 11;
    const t = LP, set = (i, x, y, z) => { t[i * 3] = x; t[i * 3 + 1] = y; t[i * 3 + 2] = z; }, L = B.ua + B.fa; let sx = 0, sy = 0, sz = 0, m = 0; const mv = [];
    for (const [side, h, e, kn, an, to, sh, hp] of [[-1, haL, elL, knL, anL, toL, shL, hipL], [1, haR, elR, knR, anR, toR, shR, hipR]]) {
      const c = Math.sin(w + side * 1.5) * .3 * air, belly = fdown < -.15; set(h, belly ? .34 : -.16 + c, belly ? .16 : -.12 + c * .5, side * (belly ? .16 : .40)); set(e, belly ? .16 : -.04, -.1, side * .3); mv.push([h, sh, 9], [e, sh, 5]);
      const g = Math.sin(w * .8 + side * 1.57) * .28 * air; set(kn, .26 + g * .6, -.33, side * .05); set(an, -.02 + g, -.70 + Math.abs(g) * .2, side * .07); mv.push([kn, hp, 6], [an, hp, 6]);
    }
    for (const [i, base, k] of mv) { const b = i === haL || i === haR || i === elL || i === elR ? 12 : 0, X = t[i * 3] * s, Y = t[i * 3 + 1] * s, Z = t[i * 3 + 2] * s, o = i * 3, f = 1 - Math.exp(-dt * k * k0), dx = (p[base * 3] + FR[b] * X + FR[b + 3] * Y + FR[b + 6] * Z - p[o]) * f, dy = (p[base * 3 + 1] + FR[b + 1] * X + FR[b + 4] * Y + FR[b + 7] * Z - p[o + 1]) * f, dz = (p[base * 3 + 2] + FR[b + 2] * X + FR[b + 5] * Y + FR[b + 8] * Z - p[o + 2]) * f; p[o] += dx; p[o + 1] += dy; p[o + 2] += dz; const M = 1 / INV[i]; sx += dx * M; sy += dy * M; sz += dz * M; }
    // muscles cannot push the whole person through the air: what the limbs gain the trunk gives back
    for (const i of [pelvis, chest, hipL, hipR, shL, shR]) m += 1 / INV[i]; for (const i of [pelvis, chest, hipL, hipR, shL, shR]) { p[i * 3] -= sx / m; p[i * 3 + 1] -= sy / m; p[i * 3 + 2] -= sz / m; }
    // the back stays fairly straight and the head comes along
    const nk = 1 - Math.exp(-dt * 10 * k0), hx = p[3] + (FR[15] * .22 + FR[12] * .03) * s, hy = p[4] + (FR[16] * .22 + FR[13] * .03) * s, hz = p[5] + (FR[17] * .22 + FR[14] * .03) * s; p[6] += (hx - p[6]) * nk; p[7] += (hy - p[7]) * nk; p[8] += (hz - p[8]) * nk; p[9] += (p[6] + FR[12] * .113 - p[9]) * nk; p[10] += (p[7] + FR[13] * .113 - p[10]) * nk; p[11] += (p[8] + FR[14] * .113 - p[11]) * nk;
  }
  push(i, nx, ny, nz, D, vx, vy, vz, mu) {        // out of something moving at (vx, vy, vz) metres per tick
    const p = this.p, q = this.q, o = i * 3; p[o] += nx * D; p[o + 1] += ny * D; p[o + 2] += nz * D; let rx = p[o] - q[o] - vx, ry = p[o + 1] - q[o + 1] - vy, rz = p[o + 2] - q[o + 2] - vz; const n = rx * nx + ry * ny + rz * nz; let tx = rx - n * nx, ty = ry - n * ny, tz = rz - n * nz; const l = Math.hypot(tx, ty, tz), k = l > 1e-7 ? Math.max(0, 1 - mu * (Math.abs(n) + .0009) / l) : 0; const out = Math.max(0, Math.min(n, .012)) * .35; q[o] = p[o] - vx - tx * k - nx * out; q[o + 1] = p[o + 1] - vy - ty * k - ny * out; q[o + 2] = p[o + 2] - vz - tz * k - nz * out; return -n * 120;
  }
  contacts(dt, space, cars) {
    const p = this.p, s = this.s, q0 = this.q; this.touch.fill(0); const gy0 = this.gy = space.ground(p[0], p[2], p[1] + .3, .3), flat = Math.abs(space.ground(p[0] + .8, p[2], p[1] + .3) - gy0) + Math.abs(space.ground(p[0], p[2] + .8, p[1] + .3) - gy0) < .02 && Math.abs(space.ground(p[0] - .8, p[2] - .8, p[1] + .3) - gy0) < .02;
    for (let i = 0; i < NJ; i++) {
      const o = i * 3, r = RAD[i] * s, g = flat ? gy0 : space.ground(p[o], p[o + 2], p[o + 1] + .3, .3), D = g + r - p[o + 1]; if (D > 0) { const v = this.push(i, 0, 1, 0, Math.min(D, .25), 0, 0, 0, this.mu ?? (this.state === 'stumble' ? .3 : .75)); this.touch[i] = 1; if (v > this.impact) this.impact = v; }
    }
    if (this.wall !== undefined) for (const i of [pelvis, chest, head]) { const o = i * 3, vx = p[o] - q0[o], vz = p[o + 2] - q0[o + 2]; if (vx * vx + vz * vz > .0036 && space.stop(q0[o], q0[o + 2], p[o], p[o + 2], RAD[i] * s, p[o + 1])) { const dx = space.px - p[o], dz = space.pz - p[o + 2], n = Math.abs(dx * space.nx + dz * space.nz); const v = this.push(i, space.nx, 0, space.nz, n + .004, 0, 0, 0, .4); if (v > this.impact) this.impact = v; } }
    if (this.wall === undefined || (this.wt = (this.wt || 0) + 1) % 2 === 0) for (const i of [pelvis, chest, head, haL, haR, knL, knR, anL, anR]) { const o = i * 3, x = p[o], z = p[o + 2]; if (space.clear(x, z, RAD[i] * s, p[o + 1] - .05, .1)) { const dx = space.px - x, dz = space.pz - z, d = Math.hypot(dx, dz); if (d > 1e-5 && d < 1.2) { const v = this.push(i, dx / d, 0, dz / d, d, 0, 0, 0, .4); if (v > this.impact) this.impact = v; this.sideAt = this.t; this.sx = dx / d; this.sz = dz / d; this.side = space.what; } } this.wall = 1; }
    for (const k of cars) {
      if (Math.abs(k.x - p[0]) > 7.5 || Math.abs(k.z - p[2]) > 7.5) continue; const c = Math.cos(k.a), n = Math.sin(k.a), W = k.wide || .92, vx = (k.vx ?? c * k.v) * dt, vz = (k.vz ?? n * k.v) * dt, up = k.tip ? .9 : 0;
      for (let i = 0; i < NJ; i++) {
        const o = i * 3, dx = p[o] - k.x, dz = p[o + 2] - k.z, f = dx * c + dz * n, l = -dx * n + dz * c, r = RAD[i] * s; if (Math.abs(f) > k.h + r || Math.abs(l) > W + r) continue; const y = p[o + 1] - k.y, top = (up || roofline(k, f)); if (y < .16 || y > top + r) continue;
        const wy = (k.spin || 0) * dt, cx = vx - dz * wy, cz = vz + dx * wy, ends = k.h + r - Math.abs(f), sides = W + r - Math.abs(l), above = top + r - y; let v;
        if (above < .42 && above < Math.min(ends, sides) * 1.6 || i === head && above < .6 && f < k.h - .5) { const sl = up ? 0 : clamp((roofline(k, f + .1) - roofline(k, f - .1)) / .2, -1.2, 1.2), m = Math.hypot(1, sl); v = this.push(i, -sl / m * c, 1 / m, -sl / m * n, above / m, cx, 0, cz, .22); }
        else if (ends < sides) { const d = Math.sign(f) || 1; v = this.push(i, c * d, .12, n * d, ends, cx, 0, cz, .25); } else { const d = Math.sign(l) || 1; v = this.push(i, -n * d, .05, c * d, sides, cx, 0, cz, .2); }
        this.touch[i] = 1; if (v > 1.5) { this.hitCar = Math.max(this.hitCar, v); this.car = k; }
      }
    }
  }
  // Getting up again: from wherever the body lies to standing. Returns true when done.
  getUp(dt, x, y, z, out) {
    if (this.state !== 'rise') { this.state = 'rise'; this.t = 0; this.snap.set(this.p); const p = this.p, dx = p[chest * 3] - p[0], dz = p[chest * 3 + 2] - p[2]; this.a = Math.hypot(dx, dz) > .1 ? Math.atan2(dz, dx) : this.a; this.rx = p[0]; this.rz = p[2]; }
    this.t += dt; const k = clamp(this.t / .55, 0, 1), e = k * k * (3 - 2 * k), r = clamp((this.t - .45) / .65, 0, 1); rise(LP, BODY[this.sex], r); toWorld(LP, this.rx, y, this.rz, this.a, this.s, T); for (let i = 0; i < NJ * 3; i++) out[i] = this.snap[i] + (T[i] - this.snap[i]) * e; for (let i = 0; i < NJ; i++) out[i * 3 + 1] += Math.sin(k * Math.PI) * .05; this.p.set(out); return r >= 1;
  }
}

// ---------- cars as loose bodies: knocked, spun, rolled over ----------
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export class Loose {
  // k: { x, y, z, a, pitch, roll, h, wide, shape, mass }
  constructor(k, vx = 0, vy = 0, vz = 0, spin = 0) {
    Object.assign(this, { h: 2.28, wide: .92, mass: 1350, pitch: 0, roll: 0, deck: '' }, k); this.cg = this.bus ? 1.1 : .52; this.vel = [vx, vy, vz]; this.om = [0, -spin, 0]; this.asleep = false; this.rest = 0; this.t = 0; this.crash = 0; this.air = 0; this.v = Math.hypot(vx, vz); this.free = false;
    const c = Math.cos(this.a), s = Math.sin(this.a), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), cr = Math.cos(this.roll), sr = Math.sin(this.roll), ux = [-c * sp, cp, -s * sp], rx = [-s, 0, c];
    this.F = [c * cp, sp, s * cp]; this.U = ux.map((v, i) => v * cr + rx[i] * sr); this.R = rx.map((v, i) => v * cr - ux[i] * sr); this.pos = [this.x + this.U[0] * this.cg, this.y + this.U[1] * this.cg, this.z + this.U[2] * this.cg];
    const q = this.shape, H = this.h, W = this.wide, w = (this.bus ? 3.3 : 1.32), top = this.bus ? 4.2 : q ? q.roof : 1.45, hd = this.bus ? 4.2 : q ? q.hood : .9, cb = q ? q.c : [1, .4, -1.2, -1.9], g = this.cg;
    this.pts = [[w, -g, -W + .12, 1], [w, -g, W - .12, 1], [-w, -g, -W + .12, 1], [-w, -g, W - .12, 1], ...[-W, W].flatMap(l => [[H, .32 - g, l, 0], [-H, .32 - g, l, 0], [H - .1, hd - g - .1, l * .9, 0], [-H + .1, (q ? q.tail : hd) - g - .1, l * .9, 0], [cb[1], top - g, l * .72, 0], [cb[2], top - g, l * .72, 0], [0, .35 - g, l, 0]])];
    const m = this.mass, hh = top; this.I = [m * (W * W * 4 + hh * hh) / 12 * 1.1, m * (H * H * 4 + W * W * 4) / 12, m * (H * H * 4 + hh * hh) / 12]; this.sync();
  }
  invI(v) { const { F, U, R, I } = this, a = (v[0] * F[0] + v[1] * F[1] + v[2] * F[2]) / I[0], b = (v[0] * U[0] + v[1] * U[1] + v[2] * U[2]) / I[1], c = (v[0] * R[0] + v[1] * R[1] + v[2] * R[2]) / I[2]; return [F[0] * a + U[0] * b + R[0] * c, F[1] * a + U[1] * b + R[1] * c, F[2] * a + U[2] * b + R[2] * c]; }
  wake() { this.asleep = false; this.rest = 0; }
  // momentum in kg m/s at a point in the world
  impulse(jx, jy, jz, x, y, z) { this.wake(); const r = [x - this.pos[0], y - this.pos[1], z - this.pos[2]], w = this.invI(cross(r, [jx, jy, jz])); this.vel[0] += jx / this.mass; this.vel[1] += jy / this.mass; this.vel[2] += jz / this.mass; for (let i = 0; i < 3; i++) this.om[i] += w[i]; this.cap(); }
  cap() { const l = Math.hypot(...this.om); if (l > 9) this.om = this.om.map(v => v * 9 / l); const v = Math.hypot(...this.vel); if (v > 55) this.vel = this.vel.map(q => q * 55 / v); }
  at(q) { const { F, U, R, pos } = this; return [pos[0] + F[0] * q[0] + U[0] * q[1] + R[0] * q[2], pos[1] + F[1] * q[0] + U[1] * q[1] + R[1] * q[2], pos[2] + F[2] * q[0] + U[2] * q[1] + R[2] * q[2]]; }
  touch(P, n, depth, mu, dt, wheel) {
    const r = [P[0] - this.pos[0], P[1] - this.pos[1], P[2] - this.pos[2]], v = cross(this.om, r).map((q, i) => q + this.vel[i]), vn = v[0] * n[0] + v[1] * n[1] + v[2] * n[2], rn = cross(r, n), K = 1 / this.mass + (q => q[0] * n[0] + q[1] * n[1] + q[2] * n[2])(cross(this.invI(rn), r)), e = !wheel && vn < -3 ? .18 : 0, want = -(1 + e) * vn + Math.min(3, Math.max(0, depth - .01) * (wheel ? 9 : 7)); const j = Math.max(0, want / K); if (!j) return 0;
    let t = [v[0] - vn * n[0], v[1] - vn * n[1], v[2] - vn * n[2]]; if (wheel && this.U[1] > .3) { const f = t[0] * this.F[0] + t[1] * this.F[1] + t[2] * this.F[2], roll = this.brake === 0 ? .97 : .45; t = t.map((q, i) => q - this.F[i] * f * roll); } const l = Math.hypot(...t); let J = n.map(q => q * j); if (l > 1e-4) { const d = t.map(q => q / l), rt = cross(r, d), Kt = 1 / this.mass + (q => q[0] * d[0] + q[1] * d[1] + q[2] * d[2])(cross(this.invI(rt), r)), f = Math.min(l / Kt, mu * Math.max(j, this.mass * G * dt * .25)); J = J.map((q, i) => q - d[i] * f); }
    this.vel = this.vel.map((q, i) => q + J[i] / this.mass); const w = this.invI(cross(r, J)); this.om = this.om.map((q, i) => q + w[i]); return -vn;
  }
  step(dt, space, others = []) {
    this.t += dt; if (this.asleep) return; const n = Math.max(1, Math.ceil(dt / .009)), d = dt / n; this.crash = 0; for (let s = 0; s < n; s++) this.tick(d, space, others); this.sync();
    const sp = Math.hypot(...this.vel), w = Math.hypot(...this.om); this.rest = sp < .28 && w < .28 ? this.rest + dt : 0; if (this.rest > .5) { this.asleep = true; this.vel = [0, 0, 0]; this.om = [0, 0, 0]; this.vx = this.vz = this.v = this.spin = 0; }
  }
  tick(dt, space, others) {
    this.vel[1] -= G * dt; const damp = Math.exp(-dt * .25); this.om = this.om.map(v => v * damp); for (let i = 0; i < 3; i++) this.pos[i] += this.vel[i] * dt; const [ox, oy, oz] = this.om; for (const A of [this.F, this.U]) { const x = A[0], y = A[1], z = A[2]; A[0] += (oy * z - oz * y) * dt; A[1] += (oz * x - ox * z) * dt; A[2] += (ox * y - oy * x) * dt; }
    { const F = this.F, U = this.U, l = Math.hypot(...F); for (let i = 0; i < 3; i++) F[i] /= l; const q = F[0] * U[0] + F[1] * U[1] + F[2] * U[2]; for (let i = 0; i < 3; i++) U[i] -= q * F[i]; const m = Math.hypot(...U); for (let i = 0; i < 3; i++) U[i] /= m; this.R = cross(F, U); }
    if (Math.hypot(this.vel[0], this.vel[2]) > 12) { const x0 = this.pos[0] - this.vel[0] * dt, z0 = this.pos[2] - this.vel[2] * dt; if (space.stop(x0, z0, this.pos[0], this.pos[2], .7, this.pos[1])) { this.pos[0] = space.px; this.pos[2] = space.pz; const P = [this.pos[0] - space.nx * .7, this.pos[1], this.pos[2] - space.nz * .7], o = space.what, v = this.touch(P, [space.nx, 0, space.nz], 0, .3, dt); if (v > this.crash) { this.crash = v; this.crashAt = P; this.into = o; } } }
    let hits = 0; for (const q of this.pts) { const P = this.at(q), g = space.ground(P[0], P[2], P[1] + 1, .5), D = g - P[1]; if (D > -.005) { hits++; const v = this.touch(P, [0, 1, 0], D, q[3] ? .85 : .42, dt, q[3]); if (!q[3] && v > this.crash) { this.crash = v; this.crashAt = P; } if (D > .25) this.pos[1] += (D - .25) * .5; } }
    this.air = hits ? 0 : this.air + dt;
    for (const i of [4, 5, 11, 12, 10, 17, 8, 15]) { const q = this.pts[i]; if (!q) continue; const P = this.at(q), g = P[1]; if (space.clear(P[0], P[2], .06, g - .1, .2)) { const dx = space.px - P[0], dz = space.pz - P[2], D = Math.hypot(dx, dz); if (D > 1e-4 && D < 2.5) { const k = .5; this.pos[0] += dx * k; this.pos[2] += dz * k; const o = space.what, v = this.touch(P, [dx / D, 0, dz / D], 0, .3, dt); if (v > this.crash) { this.crash = v; this.crashAt = P; this.into = o; } } } }
    for (const o of others) if (o !== this && Math.abs(o.x - this.pos[0]) < 9 && Math.abs(o.z - this.pos[2]) < 9) this.bump(o, dt);
  }
  // against another car: the deepest corner decides
  bump(o, dt) {
    const m = meet(this.box(), o.box ? o.box() : boxOf(o)); if (!m) return; const y = Math.min(this.pos[1], (o.pos ? o.pos[1] : o.y + .5)); if (Math.abs((o.pos ? o.pos[1] : o.y + .5) - this.pos[1]) > 1.5) return; const [nx, nz, D, px, pz] = m, M = o.mass || 1350, share = o instanceof Loose ? M / (M + this.mass) : 1; this.pos[0] += nx * D * share; this.pos[2] += nz * D * share; if (o instanceof Loose) { o.pos[0] -= nx * D * (1 - share); o.pos[2] -= nz * D * (1 - share); }
    const r = [px - this.pos[0], 0, pz - this.pos[2]], v = cross(this.om, r).map((q, i) => q + this.vel[i]), ov = o instanceof Loose ? cross(o.om, [px - o.pos[0], 0, pz - o.pos[2]]).map((q, i) => q + o.vel[i]) : [o.vx ?? Math.cos(o.a) * o.v, 0, o.vz ?? Math.sin(o.a) * o.v], vn = (v[0] - ov[0]) * nx + (v[2] - ov[2]) * nz; if (vn >= 0) return; const j = -1.12 * vn / (1 / this.mass + 1 / M) * .8; this.impulse(nx * j, 0, nz * j, px, y, pz); if (-vn > this.crash) { this.crash = -vn; this.crashAt = [px, y, pz]; } if (o instanceof Loose) { o.impulse(-nx * j, 0, -nz * j, px, y, pz); o.crash = Math.max(o.crash, -vn); o.crashAt = [px, y, pz]; } else o.shoved?.(-nx * j, -nz * j, px, pz, -vn);
  }
  box() { return boxOf(this); }
  sync() { const { F, U, R, pos } = this; this.x = pos[0] - U[0] * this.cg; this.y = pos[1] - U[1] * this.cg; this.z = pos[2] - U[2] * this.cg; this.a = Math.atan2(F[2], F[0]); this.vx = this.vel[0]; this.vz = this.vel[2]; this.v = this.vx * Math.cos(this.a) + this.vz * Math.sin(this.a); this.spin = -this.om[1]; this.tip = U[1] < .55; if (this.tip) { this.x = pos[0]; this.z = pos[2]; } this.up = U[1]; }
  // position and turn as a matrix for drawing
  matrix(M) { const { F, U, R, pos, cg } = this; return M.set(F[0], U[0], R[0], pos[0] - U[0] * cg, F[1], U[1], R[1], pos[1] - U[1] * cg, F[2], U[2], R[2], pos[2] - U[2] * cg, 0, 0, 0, 1); }
}
export const boxOf = k => { const c = Math.cos(k.a), s = Math.sin(k.a); return { x: k.x, z: k.z, c, s, hx: k.h, hz: k.wide || (k.bus ? 1.24 : .92) }; };
// Two flat boxes: which way and how far to push A so that they part, and where they touch. null when they are apart.
export function meet(A, B) {
  const dx = A.x - B.x, dz = A.z - B.z; let best = 1e9, nx = 0, nz = 0; for (const [ax, az] of [[A.c, A.s], [-A.s, A.c], [B.c, B.s], [-B.s, B.c]]) { const ra = A.hx * Math.abs(A.c * ax + A.s * az) + A.hz * Math.abs(-A.s * ax + A.c * az), rb = B.hx * Math.abs(B.c * ax + B.s * az) + B.hz * Math.abs(-B.s * ax + B.c * az), d = dx * ax + dz * az, o = ra + rb - Math.abs(d); if (o <= 0) return null; if (o < best) { best = o; const s = d < 0 ? -1 : 1; nx = ax * s; nz = az * s; } }
  let px = 0, pz = 0, n = 0; for (const [P, Q] of [[A, B], [B, A]]) for (const f of [-1, 1]) for (const l of [-1, 1]) { const x = P.x + P.c * f * P.hx - P.s * l * P.hz, z = P.z + P.s * f * P.hx + P.c * l * P.hz, u = (x - Q.x) * Q.c + (z - Q.z) * Q.s, w = -(x - Q.x) * Q.s + (z - Q.z) * Q.c; if (Math.abs(u) <= Q.hx + .01 && Math.abs(w) <= Q.hz + .01) { px += x; pz += z; n++; } } if (n) { px /= n; pz /= n; } else { px = (A.x + B.x) / 2; pz = (A.z + B.z) / 2; } return [nx, nz, best, px, pz];
}
