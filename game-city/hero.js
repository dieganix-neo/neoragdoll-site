// You: a limp body (puppet.js) with webs in both hands. A hidden guide shows how to run, swing, zip and climb, and forces drag you roughly along.
import { J, NJ } from '/game-city/body.js?v=20261228215037';
import { STAND, bump } from '/game-city/puppet.js?v=20261228215037';
import { roofline } from '/game-city/physics.js?v=20261228215037';
import { Person } from '/game-city/crowd.js?v=20261228215037';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), G0 = 9.81, HAND = [J.haL, J.haR];
export const REACH = 95, WEBBED = ['Get it OFF me!', 'What IS this? Why is it warm?', 'I just washed this!', 'Put me down! Gently!'];

export class Hero extends Person {
  constructor(G, x, z, a) { super(G, 'hero', x, z, a, { seed: 1, nerve: 1 }); this.body.face = true; this.webs = [null, null]; this.want = [0, 0]; this.up = [0, 1, 0]; this.crouch = 0; this.limp = 0; this.rk = 1; this.fresh = true; this.grip = null; this.zipT = 0; this.floor = this.y; this.on = true; this.jumpT = 9; this.vel = [0, 0, 0]; this.gait = 0; this.hang = 0; this.fast = 0; this.armT = [0, 0]; }
  get rag() { return this.limp > .5 ? this.body : null; }
  get down() { return this.limp > .5 || this.rk < .8; }
  get speed() { return Math.hypot(...this.vel); }
  get taut() { return this.webs.some(w => w && w.on && w.tight > 0 && w.kind !== 'person' && w.kind !== 'bit'); }
  leave() { }
  // Standing still somewhere, all in one piece.
  reset(x, y, z, a) { Object.assign(this, { x, y, z, a, dir: a, v: 0, limp: 0, rk: 1, crouch: 0, grip: null, zip: null, on: true, floor: y, air: 0, jumpT: 9, hit: null }); this.up = [0, 1, 0]; this.want = [0, 0]; this.webs = [null, null]; this.put(a); this.vel = [0, 0, 0]; this.fresh = false; }
  // ---------- knocked about ----------
  fall(vx, vy, vz, kind = 'fall', power = 1) {
    const b = this.body; if (this.fresh) this.reset(this.x, this.y, this.z, this.a); b.vel(this.vel); const V = this.vel; b.shove(vx - V[0], Math.max(0, vy) - Math.min(0, V[1]) * .3, vz - V[2]); this.limp = Math.max(this.limp, kind === 'fall' ? 1 : .45); this.limpT = kind === 'fall' ? .5 : .12; if (kind === 'fall') { this.drop(0); this.drop(1); this.grip = this.zip = null; this.hit = null; this.rk = 0; } return b;
  }
  damage(n, by) { if (this.dead) return; this.hp -= n; this.hurtT = 0; this.by = by; if (this.hp <= 0) { this.hp = 0; this.dead = true; this.fall(...this.vel); } }
  tumble(k = 1) { this.limp = Math.max(this.limp, k); this.limpT = .45; if (k > .8) { this.rk = 0; this.grip = this.zip = null; this.hit = null; } }

  // ---------- webs ----------
  // side 0 is the left hand. h is what the line from the eye met (Arms.trace), or null for a miss.
  shoot(side, h, miss) {
    this.drop(side); const w = this.webs[side] = { side, t: 0, on: false, tight: 0, reel: 0, kind: 'miss', p: miss, n: [0, 1, 0], len: 0, age: 0 }; this.armT[side] = .5; if (h) {
      w.p = [h.x, h.y, h.z]; w.n = h.n || [0, 1, 0]; w.kind = 'fix'; if (h.what === 'person') { w.kind = 'person'; w.o = h.q; w.j = [J.chest, J.pelvis, J.head].includes(h.joint) ? J.chest : h.joint; } else if (h.what === 'car' || h.o?.car) { const k = h.c || h.o; w.kind = 'car'; w.o = k; const c = Math.cos(k.a), s = Math.sin(k.a), dx = h.x - k.x, dz = h.z - k.z; w.l = [dx * c + dz * s, h.y - (k.y ?? this.G.space.ground(k.x, k.z)), -dx * s + dz * c]; } else if (h.o?.kind && this.G.garage.light(h.o)) { w.kind = 'bit'; w.o = h.o; w.l = [0, h.y - h.o.base, 0]; }
      w.top = h.what === 'wall' && h.o && h.o !== 'ground' && h.o.roof ? h.o.base + (h.o.top ?? 99) : null; }
    const b = this.body.p, i = HAND[side] * 3; w.fly = Math.max(.05, Math.hypot(w.p[0] - b[i], w.p[1] - b[i + 1], w.p[2] - b[i + 2]) / 170); this.G.noise.web?.(this.x, this.z); return w;
  }
  drop(side) { const w = this.webs[side]; if (!w) return; this.webs[side] = null; this.G.webs?.loose(w, this.J, HAND[side]); }
  release() { let n = 0; for (const s of [0, 1]) if (this.webs[s]) { this.drop(s); n++; } return n; }
  // Where the far end is now.
  anchor(w) {
    const o = w.o; if (w.kind === 'person') { if (o.gone || o.mode === 'board' || o.mode === 'seat') return null; const P = o.J; w.p[0] = P[w.j * 3]; w.p[1] = P[w.j * 3 + 1]; w.p[2] = P[w.j * 3 + 2]; }
    else if (w.kind === 'car') { if (o.dead || o.wreck) return null; const b = o.body; if (b && !o.drive && b.at) { const q = b.at([w.l[0], w.l[1] - b.cg, w.l[2]]); w.p[0] = q[0]; w.p[1] = q[1]; w.p[2] = q[2]; } else { const c = Math.cos(o.a), s = Math.sin(o.a); w.p[0] = o.x + c * w.l[0] - s * w.l[2]; w.p[1] = (o.y ?? w.p[1] - w.l[1]) + w.l[1]; w.p[2] = o.z + s * w.l[0] + c * w.l[2]; } }
    else if (w.kind === 'bit' && w.b) { if (w.b.gone) return null; const q = w.b.at([0, w.l[1] - w.b.cg, 0]); w.p[0] = q[0]; w.p[1] = q[1]; w.p[2] = q[2]; } return w.p;
  }
  // The scroll wheel: metres of web to pull in (or let out). Light things come to you, heavy things pull you to them.
  reel(m) {
    for (const w of this.webs) { if (!w || !w.on) continue; if (m < 0) { w.len -= m; w.reel = 0; continue; } w.reel = Math.min(9, w.reel + m); w.far = this.G.play.t;
      if (w.kind === 'person' && w.o.mode !== 'rag') { w.o.by = this; w.o.fall(0, 1.2, 0, 'fall'); this.G.crowd.anger?.(w.o, this); }
      if (w.kind === 'bit' && !w.b) { w.b = this.G.garage.knock(w.o, 0, 0); if (!w.b) { this.drop(w.side); continue; } }
      if (w.kind === 'car' && this.on && !w.o.bus && m > .5) { let k = w.o; if (k.health === undefined) { k = k.seg !== undefined ? this.G.garage.fromTraffic(k) : this.G.garage.fromKerb(k); if (!k) continue; if (w.o.seg !== undefined) { k.out = 1.5; k.angry = true; } w.o = k; this.G.law.crime(5, k.x, k.z); } if (k.drive) continue; const p = w.p, b = this.body.p, i = HAND[w.side] * 3, dx = b[i] - p[0], dy = b[i + 1] - p[1], dz = b[i + 2] - p[2], l = Math.hypot(dx, dy, dz) || 1, f = 2300 * Math.min(1.4, m); k.body.impulse(dx / l * f, dy / l * f + 900, dz / l * f, p[0], p[1], p[2]); w.len = Math.max(2.5, l - 1); w.reel = 0; }
    }
  }
  get reeling() { return this.webs.some(w => w && w.reel > .1); }
  // Ropes, 120 times a second: a rope can pull but never push.
  pull(dt) {
    const b = this.body, p = b.p, V = b.vel(this._v ||= [0, 0, 0]);
    for (const w of this.webs) {
      if (!w || !w.on) continue; const A = this.anchor(w); if (!A) { this.drop(w.side); continue; } const i = HAND[w.side] * 3; let dx = A[0] - p[i], dy = A[1] - p[i + 1], dz = A[2] - p[i + 2]; const d = Math.hypot(dx, dy, dz) || 1e-4; dx /= d; dy /= d; dz /= d;
      if (w.reel > 0) { const r = Math.min(w.reel, 17 * dt); w.reel -= r; w.len = Math.max(1.1, Math.min(w.len, d + .4) - r); }
      if (w.kind === 'fix' && !this.on && !this.grip) { w.len = Math.min(w.len, Math.max(2, d + .25)); if (dy > .25) { const clear = A[1] - this.floor - 4.6; if (w.len > clear && clear > 2) w.len = Math.max(clear, w.len - (V[1] < 4 ? 13 : 6) * dt); } }
      const e = d - w.len; if (e <= 0) { w.tight *= .97; continue; } w.tight = Math.min(1, w.tight + .15);
      if (w.kind === 'person' || w.kind === 'bit') {
        // somebody or something light: it comes along, and pulls back a little
        const mine = w.kind === 'bit' ? .05 : this.on ? .1 : .4, c = Math.min(e, .07); if (w.kind === 'person') { if (w.o.mode !== 'rag') { if (e > .4) { w.o.by = this; w.o.fall(0, .5, 0, 'fall'); } else { w.len = d; } } else { const q = w.o.body?.p || w.o._rag.p; w.o.asleep = false; w.o._rag.still = 0; for (let j = 0; j < NJ * 3; j += 3) { const k = (1 - mine) * c * (j === w.j * 3 ? .9 : .42); q[j] -= dx * k; q[j + 1] -= dy * k - .0006; q[j + 2] -= dz * k; } } }
        else if (w.b) { const m = w.b.mass, f = Math.min(16, e * 14) * m * dt * 6; w.b.wake(); w.b.impulse(-dx * f, -dy * f + m * dt * 6, -dz * f, A[0], A[1], A[2]); } else w.len = d; if (w.kind === 'bit' && !w.b) continue; this.shift(p, i, dx, dy, dz, c * mine); continue;
      }
      if (w.kind === 'car' && w.o.body && !w.o.drive && !w.o.body.asleep) { const f = Math.min(e, .06) * 1500; w.o.body.impulse(-dx * f, -dy * f, -dz * f, A[0], A[1], A[2]); }
      const v = V[0] * dx + V[1] * dy + V[2] * dz, dv = Math.min(17, e * 14) - v; if (dv > 0) this.shift(p, i, dx, dy, dz, Math.min(dv * dt * .55, .075));
    }
  }
  shift(p, i, dx, dy, dz, c) { const el = i - 3; for (let j = 0; j < NJ * 3; j += 3) { const k = c * (j === i ? 1.25 : j === el ? 1.1 : .74); p[j] += dx * k; p[j + 1] += dy * k; p[j + 2] += dz * k; } }
  // A gun going off throws the hand up and shoves the shoulder and chest back. In the air it moves all of you.
  recoil(w, dx, dy, dz) { const b = this.body, k = 2 + w.kick * 270; b.hit(J.haR, -dx * k, k * .75 - dy * k, -dz * k, .28); b.hit(J.shR, -dx * k * .35, 0, -dz * k * .35, .3); const m = this.on ? k * .03 : k * .16; b.shove(-dx * m, -dy * m, -dz * m); }
  // Q: both hands, straight to a point.
  zipTo(h) {
    if (!h) return false; const S = this.G.space; let x = h.x, y = h.y, z = h.z, land = h.n[1] > .5; const o = h.o; if (h.what !== 'wall') return false; if (!land && o && o !== 'ground' && o.roof) { const top = o.base + (o.top ?? 99); if (top - y < 7) { y = top + 1.35; x -= h.n[0] * 1.1; z -= h.n[2] * 1.1; land = true; const g = S.ground(x, z, y + 3, 1); if (g > y - 1) y = g + 1.3; } else { x += h.n[0] * .5; z += h.n[2] * .5; } } else if (land) y += 1.3; else { x += h.n[0] * .5; z += h.n[2] * .5; }
    const d = Math.hypot(x - this.x, y - this.y - STAND, z - this.z); if (d < 3) return false; this.release(); this.grip = null; for (const s of [0, 1]) { const w = this.shoot(s, h); w.fly = .06 + d / 260; w.zip = true; } this.zip = { x, y, z, land, t: 0, n: h.n, far: d }; this.limp = 0; this.rk = 1; return true;
  }

  // ---------- once a frame: what is round the body ----------
  sense(dt) {
    const S = this.G.space, p = this.body.p; this.armT[0] -= dt; this.armT[1] -= dt; for (const w of this.webs) if (w && !w.on) { w.t += dt; if (w.t >= w.fly) { if (w.kind === 'miss') { this.drop(w.side); continue; } w.on = true; const A = this.anchor(w); if (!A) { this.drop(w.side); continue; } const i = HAND[w.side] * 3; w.len = Math.hypot(A[0] - p[i], A[1] - p[i + 1], A[2] - p[i + 2]) * (this.on ? 1 : .97); w.n0 = w.n; this.G.webs?.stick(w); if (w.kind === 'person') { w.o.flinch = .25; w.o.by = this; if (w.o.gang) this.G.gang.rage(w.o.gang); else if (!w.o.cop) this.G.talk?.say(w.o, WEBBED, 1); this.G.crowd.alarm(w.o.x, w.o.z, 8, 'fist', w.o); this.G.law.crime(w.o.cop ? 14 : w.o.foul ? 0 : 3, w.o.x, w.o.z); } } }
    // close to a wall that you are flying along, not at: a little air between you and it
    this.gap = null; const v = Math.hypot(this.vel[0], this.vel[2]); if (!this.on && !this.grip && !this.zip && v > 6) { const fx = this.vel[0] / v, fz = this.vel[2] / v; for (const s of [-1, 1]) { const dx = fx * .5 - fz * s * .866, dz = fz * .5 + fx * s * .866, d = S.ray(p[0], p[1], p[2], dx, 0, dz, 5.5); if (S.hit && S.hit !== 'ground' && Math.abs(S.hn[1]) < .5 && fx * -S.hn[0] + fz * -S.hn[2] < .75) { const k = (5.5 - d) * 6; this.gap ||= [0, 0]; this.gap[0] += S.hn[0] * k; this.gap[1] += S.hn[2] * k; } } }
    const g = this.grip; if (g) { const r = .9, d = S.ray(p[0], p[1], p[2], -g.nx, 0, -g.nz, r); if (S.hit && S.hit !== 'ground' && Math.abs(S.hn[1]) < .5) { g.d = d; g.nx = S.hn[0]; g.nz = S.hn[2]; g.o = S.hit; g.miss = 0; } else g.miss = (g.miss || 0) + dt; }
  }
  // Grab the wall that was just touched.
  cling(nx, nz, o) { this.grip = { nx, nz, d: .4, o, miss: 0 }; this.zip = null; this.release(); this.up = [0, 1, 0]; this.gait = 0; this.G.noise.step(this.x, this.z); }
  leap() {
    const b = this.body, p = this.play; if (this.grip) { const g = this.grip; this.grip = null; this.noGrip = .45; const away = this.want[0] * g.nx + this.want[1] * g.nz; b.shove(g.nx * (5 + Math.max(0, away) * .3), 5.6 - this.vel[1] * .5, g.nz * 5); this.jumpT = 0; return true; }
    if (this.zip) { this.zip = null; this.release(); b.shove(0, 3.5, 0); return true; } if (this.taut && !this.on) { const V = this.vel, s = Math.hypot(V[0], V[2]) || 1, k = Math.min(3.2, s * .14); this.release(); b.shove(V[0] / s * k, 4.4, V[2] / s * k); this.jumpT = 0; this.G.noise.swish(); return true; }
    if (this.on && this.jumpT > .25) { const run = Math.hypot(this.vel[0], this.vel[2]); b.shove(this.want[0] * .12, 5.7 + Math.min(1.4, run * .14) - Math.min(0, this.vel[1]), this.want[1] * .12); this.jumpT = 0; this.on = false; this.crouch = 0; this.G.noise.step(this.x, this.z); return true; } return false;
  }

  // ---------- what the guide does, and the push on the whole body, 120 times a second ----------
  will(dt, V, space) {
    const b = this.body, p = b.p, s = this.scale, F = b.F, stands = STAND * s; this.vel[0] = V[0]; this.vel[1] = V[1]; this.vel[2] = V[2]; this.t += dt; this.jumpT += dt; this.noGrip = (this.noGrip || 0) - dt; const flat = Math.hypot(V[0], V[2]), limp = this.limp; b.loose();
    if (this.mode === 'board') { const c = this.G.play.into || this, k = clamp(this.k * 2, .3, 1); this.on = false; b.limp = 0; b.aim(this.a, 0, 1, 0, dt * 8); b.trunk(6); [c.x, c.y + .75, c.z].forEach((v, i) => { F[i] = clamp((v - p[i]) * 90 - V[i] * 11, -90, 90) * k; }); F[1] += G0; b.grab(this.side < 0 ? 1 : 0, c.x, c.y + 1.1, c.z, 14); return; }      // in through the door, headlong
    // the floor: streets, roofs, and the tops of cars, which carry you along
    let g = space.ground(p[0], p[2], p[1] - .3, .3), cx = 0, cz = 0; this.rides = null; for (const k of this.cars || []) { const dx = p[0] - k.x, dz = p[2] - k.z; if (Math.abs(dx) > 6 || Math.abs(dz) > 6) continue; const c = Math.cos(k.a), n = Math.sin(k.a), f = dx * c + dz * n, l = -dx * n + dz * c; if (Math.abs(f) > k.h || Math.abs(l) > (k.wide || .92)) continue; const y = (k.y ?? 0) + (k.tip ? .9 : roofline(k, f)); if (y > g && y < p[1] - .2) { g = y; cx = k.vx ?? c * (k.v || 0); cz = k.vz ?? n * (k.v || 0); this.rides = k; } } this.floor = g; b.gy = g;
    const high = p[1] - g, armed = this.aim > .02 && this.gun;
    if (this.dead) { this.limp = Math.min(1, limp + dt * 4); b.limp = this.limp; b.mu = .7; this.on = false; return; }
    if (limp > 0) { this.limpT -= dt; const calm = flat < 1.6 && Math.abs(V[1]) < 1.5 || limp < .6; if (this.limpT < 0 && calm) this.limp = Math.max(0, limp - dt * (limp > .5 ? 2.6 : 3.4)); }
    b.limp = clamp(this.limp * 1.02, 0, 1);
    if (this.limp > .5) { b.mu = .65; this.on = false; this.zip = this.grip = null; const u = b.up; for (let i = 0; i < 3; i++) u[i] = p[3 + i] - p[i]; return; }
    b.mu = .12; const w = this.want, wl = Math.hypot(w[0], w[1]);
    // ---- dragged along by both hands ----
    if (this.zip) {
      const z = this.zip; z.t += dt; const dx = z.x - p[0], dy = z.y - p[1], dz = z.z - p[2], d = Math.hypot(dx, dy, dz) || 1; if (z.t > .08) { const top = clamp(16 + z.t * 60, 16, 44), sp = Math.min(top, 8 + d * 5); for (let i = 0; i < 3; i++) F[i] = clamp(([dx, dy, dz][i] / d * sp - V[i]) * 14, -160, 160); F[1] += G0; }
      for (const q of this.webs) if (q) q.len = 1e9; if (d < 1.5 || z.t > 3.2 || z.t > .4 && b.t - b.sideAt < .03 && d > 2 && !z.land) { const wall = !z.land && Math.abs(z.n[1]) < .5; this.zip = null; this.release(); if (wall && d < 3) this.cling(z.n[0], z.n[2], null); else if (z.land) { b.shove(-V[0] * .72, 2.2 - V[1], -V[2] * .72); } else if (b.t - b.sideAt < .05) this.cling(b.sx, b.sz, b.side); }
      b.aim(Math.atan2(dz, dx), dx / d, dy / d + .35, dz / d, dt * 10); b.trunk(8); b.guide('dart', this.t * 1.6, 0, 0, 4); for (const i of [0, 1]) b.grab(i, z.x, z.y, z.z, 16); this.on = false; this.air += dt; return;
    }
    // ---- on a wall ----
    if (this.grip) {
      const q = this.grip, into = -(w[0] * q.nx + w[1] * q.nz), rx = -q.nz, rz = q.nx, side = w[0] * rx + w[1] * rz, quick = wl > 4 ? 2.1 : 1; let vy = 0, vs = 0; if (wl > .3) { const f = this.steerUp ?? into / wl; vy = clamp(f, -1, 1) * 3.4 * quick; vs = (this.steerSide ?? side / wl) * 3 * quick; }
      const top = q.o && q.o !== 'ground' ? (q.o.base ?? 0) + (q.o.top ?? 99) : 1e9, off = clamp((q.d - .36) * 90, -30, 30);
      if (p[1] > top - .2 && vy > 0 || q.miss > .12) { this.grip = null; this.noGrip = .35; if (q.miss < .5) b.shove(-q.nx * 3.4 - V[0], 5.2 - V[1], -q.nz * 3.4 - V[2]); }
      F[0] = (rx * vs - V[0]) * 14 - q.nx * off; F[1] = G0 + (vy - V[1]) * 14; F[2] = (rz * vs - V[2]) * 14 - q.nz * off; if (vy < 0 && high < stands + .1) { this.grip = null; this.noGrip = .4; } this.a = this.dir = Math.atan2(-q.nz, -q.nx); b.aim(this.a, 0, 1, 0, dt * 10); b.trunk(9); b.cling(dt, V, q.nx, q.nz, q.d); this.on = false; this.air = 0; this.arms(armed); return;
    } b.holds = null;
    const taut = this.taut, hangs = taut && high > stands + .12, was = this.on; this.on = this.jumpT > .16 && !hangs && high < stands + (was ? .3 : .06) && V[1] < 2.6;
    if (this.on && !was) { const hard = -V[1]; if (hard > 3) { this.G.noise.step(p[0], p[2], 1); if (hard > 9) { this.G.play.shake(hard / 45); this.G.fx?.land?.(p[0], g, p[2], hard); } if (hard > 25 && !taut) { this.tumble(1); this.damage((hard - 25) * 4); } else if (flat > 17) { this.tumble(.55); } } this.air = 0; }
    if (this.on) {
      // a garden wall or a hedge in the way: over it, if there is room behind
      if (wl > .3 && this.rk >= 1 && !this.hit && this.jumpT > .5 && b.side && !b.side.car && !b.side.house && b.t - b.sideAt < .03) { const o = b.side, wx = w[0] / wl, wz = w[1] / wl, up = (o.base ?? g) + (o.top ?? 99) - g, S = this.G.space; if (up > .3 && up < 1.45 && -(wx * b.sx + wz * b.sz) > .7 && !S.clear(p[0] + wx * .5, p[2] + wz * .5, .2, g + up + .3) && !S.clear(p[0] + wx * 1.5, p[2] + wz * 1.5, .25, g + .1)) { b.shove(wx * Math.max(0, 3.4 - (V[0] * wx + V[2] * wz)), 3.4 + up * 1.5 - Math.min(0, V[1]), wz * Math.max(0, 3.4 - (V[0] * wx + V[2] * wz))); this.jumpT = 0; this.on = false; return; } }
      this.air = 0; this.hang = 0; if (this.rk < 1) this.rk = Math.min(1, this.rk + dt / 1.1); const e = this.rk, rx = V[0] - cx, rz = V[2] - cz, raw = Math.hypot(rx, rz), sp = this.sp = (this.sp ?? raw) + (raw - (this.sp ?? raw)) * .16, go = wl > .1 || sp > .7, slow = e < 1 ? 0 : 1, run = clamp((sp - 1.5) / 4, 0, 1);
      F[1] = clamp(G0 + (g + stands * (.45 + .55 * e) - p[1]) * 170 - V[1] * 17, 0, 260); const hold = taut ? 12 : 30, k = sp > 9.5 ? 3 : 13; F[0] = clamp((w[0] * slow - rx) * k, -hold, hold); F[2] = clamp((w[1] * slow - rz) * k, -hold, hold);
      if (armed || this.hit) this.a += turn(this.a, this.look0 ?? this.a) * Math.min(1, dt * 18); else if (go) this.a += turn(this.a, Math.atan2(rz, rx)) * Math.min(1, dt * 11); if (go) this.dir = Math.atan2(rz, rx);
      const c = Math.cos(this.a), n = Math.sin(this.a), tip = (b.lean || 0) * .13 * Math.min(1, sp * .6), lx = clamp((w[0] * slow - rx) * .05 + rx * .025, -.3, .3), lz = clamp((w[1] * slow - rz) * .05 + rz * .025, -.3, .3); this.gait = (this.gait + dt * (.6 + sp * .42)) % 1;
      b.aim(this.a, lx - n * tip, 1, lz + c * tip, dt * (e < 1 ? 4 : 12)); b.trunk(6 + 7 * e, 5); if (go) b.guide('go', this.gait, run, 5, 0); if (e > .25) b.walk(dt, V, g, cx, cz, 12 + 16 * e);
    } else {
      this.air += dt; if (this.rk < 1) this.rk = 1; b.feet[0] = b.feet[1] = null; const D = Math.atan2(V[2], V[0]);
      if (hangs) {
        // on the end of a web: limp, with the guide only nudging. The keys push along the arc.
        let ax = 0, ay = 0, az = 0; for (const q of this.webs) if (q?.on && q.tight > .1 && q.kind !== 'person' && q.kind !== 'bit') { const dx = q.p[0] - p[0], dy = q.p[1] - p[1], dz = q.p[2] - p[2], l = Math.hypot(dx, dy, dz) || 1; ax += dx / l; ay += dy / l; az += dz / l; } const l = Math.hypot(ax, ay, az) || 1; ax /= l; ay /= l; az /= l; this.hang += dt;
        const sp = this.speed, room = clamp((31 - sp) / 10, 0, 1); if (wl > .1) { let x = w[0] / wl, y = 0, z = w[1] / wl; const e = x * ax + z * az; x -= ax * e; y -= ay * e; z -= az * e; const on = (V[0] * w[0] + V[2] * w[1]) / wl, f = (on < 14 ? 13 : 8.5) * room; F[0] = x * f; F[1] = y * f; F[2] = z * f; if (V[1] < 0 && on > 0) F[1] -= 5 * room; const sx = -w[1] / wl, sz = w[0] / wl, v = V[0] * sx + V[2] * sz; F[0] -= sx * v * 1.5; F[2] -= sz * v * 1.5; } if (this.gap) { F[0] += this.gap[0]; F[2] += this.gap[1]; }
        b.aim(this.a, ax, Math.max(.15, ay) + .15, az, dt * 6); b.trunk(4, 2.5); b.guide('swing', this.t * .5, clamp(V[1] * .12, -1, 1), 3, 4.5);
      } else {
        const fast = clamp((-V[1] - 6) / 18, 0, 1), lean = fast * Math.min(1, flat * .08); if (wl > .1) { const on = (V[0] * w[0] + V[2] * w[1]) / wl, f = on < 9 ? 11 : 0; F[0] = w[0] / wl * f; F[2] = w[1] / wl * f; if (f === 0) { const sx = -w[1] / wl, sz = w[0] / wl, v = V[0] * sx + V[2] * sz; F[0] = -sx * v * .9; F[2] = -sz * v * .9; } if (this.gap) { F[0] += this.gap[0]; F[2] += this.gap[1]; } } if (V[1] < -42) F[1] = G0;
        b.aim(this.a, Math.cos(D) * lean, 1, Math.sin(D) * lean, dt * 6); b.trunk(5.5, 3); b.guide('fall', this.t * 1.3, 0, 3 + 2 * fast, 4);
      }
      if (armed || this.hit) this.a += turn(this.a, this.look0 ?? this.a) * Math.min(1, dt * 12); else if (flat > 2) this.a += turn(this.a, D) * Math.min(1, dt * 6); if (flat > .5) this.dir = D;
      // a wall in the way: hold on to it
      if (b.t - b.sideAt < .02 && this.noGrip < 0 && this.air > .12 && b.side && !b.side.car && (b.side.house || (b.side.top ?? 99) > 6)) { const into = -(V[0] * b.sx + V[2] * b.sz), push = -(w[0] * b.sx + w[1] * b.sz); const square = wl > .1 ? push / wl : 0; if (square > .72 || into > 8 && square > .4 || into > 12) { if (into > 21) { this.tumble(1); this.damage((into - 21) * 2); } else { b.shove(-V[0] * .9, -V[1] * .6, -V[2] * .9); this.cling(b.sx, b.sz, b.side); this.G.play.shake(into / 40); } } }
    }
    this.arms(armed);
  }
  // On top of that: a hand flung out after a web, one that drags a gun roughly at the target, a punch on its way.
  arms(armed) {
    const b = this.body; if (this.hit) b.blow(this.hit.move, this.hit.k, this.look0 ?? this.a, clamp(this.pitch, -.6, .6)); else if (armed) b.point(this.gun.hold, this.pitch, this.look0 ?? this.a, this.aim * .4);
    for (const s of [0, 1]) { const w = this.webs[s]; if (w && !(this.hit && s === 1 && !w.on)) b.grab(s, w.p[0], w.p[1], w.p[2], w.on ? w.tight > .3 ? 7 : 12 : 30); }
  }

  // ---------- once a frame ----------
  live(dt, cars) {
    if (this.fresh) this.reset(this.x, this.y, this.z, this.a); const b = this.body, S = this.G.space; this.cars = cars; this.sense(dt); b.hitCar = 0; b.impact = 0; if (this.flinch > 0) this.flinch -= dt; this.rested = this.limp > .5; b.step(dt, S, this.mode === 'board' ? [] : cars);
    if (b.hitCar > 4 && b.car !== this.rides && (this.lastCar !== b.car || this.t - this.carT > 1.5)) { this.lastCar = b.car; this.carT = this.t; if (b.hitCar > 5) { this.damage((b.hitCar - 5) * 2.4, null); this.tumble(1); this.G.noise.thud(this.x, this.z, b.hitCar); this.G.play.shake(.4); } }
    if (this.limp > .5 && b.impact > 13) this.damage((b.impact - 13) * 1.6, this.by);
    for (const q of this.G.crowd.all) if (q !== this && Math.abs(q.x - this.x) < 2 && Math.abs(q.z - this.z) < 2) { const o = q.mode === 'rag' ? q._rag : null; if (o && o.p) bump(b, o); }
    const p = b.p, k = b.acc * 120, q = b.q; for (let i = 0; i < NJ * 3; i++) this.J[i] = p[i] + (p[i] - q[i]) * k; if (this.gun || this.club) { const c = Math.cos(this.pitch), a = this.look0 ?? this.a; b.dangle(dt, this.aim > .7 ? [Math.cos(a) * c, Math.sin(this.pitch), Math.sin(a) * c] : null); } this.x = p[0]; this.z = p[2]; const y = this.on ? this.floor : p[1] - STAND * this.scale; this.y = this.on && Math.abs(y - this.y) < 1 ? this.y + (y - this.y) * Math.min(1, dt * 18) : y; this.v = Math.hypot(this.vel[0], this.vel[2]); if (this.mode !== 'board') this.mode = 'free'; for (let i = 0; i < NJ * 3; i++) if (!isFinite(p[i])) { this.reset(this.sx ?? 0, this.sy ?? 0, this.sz ?? 0, this.a); break; } if (this.on) { this.sx = this.x; this.sy = this.y; this.sz = this.z; }
  }
}
