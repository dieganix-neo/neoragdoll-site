// Every car that is more than a dot in the traffic: yours, the ones you have hit, stolen or left behind, and the police.
// They bend where they are struck, smoke, burn and blow up. Knocked-over lamp posts and bins live here too.
import * as THREE from '/vendor/three.js?v=20261228215037';
import { geometry } from '/game-city/material.js?v=20261228215037';
import { car, CARS } from '/game-city/models.js?v=20261228215037';
import { Kit, T } from '/game-city/kit.js?v=20261228215037';
import { height } from '/game-city/data.js?v=20261228215037';
import { PAINTS } from '/game-city/world.js?v=20261228215037';
import { Loose, boxOf } from '/game-city/physics.js?v=20261228215037';
import { pose, typeOf, TYPES } from '/game-city/life.js?v=20261228215037';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, MASS = 1350, MOST = 18;
const LOOSE = { lamp: [5.6, .1, 110], bin: [1.1, .3, 25], postbox: [1.6, .25, 160], phone: [2.4, .45, 260], signal: [3.4, .1, 100], beacon: [2.8, .08, 50], cabinet: [1.3, .4, 90], charger: [1.4, .18, 70], bench: [.9, .5, 60], roundsign: [2.4, .2, 40], kiosk: [2.6, 1.2, 420], parasol: [2.3, .15, 14], palm: [7, .2, 300], stall: [2.6, 1.1, 120] };
export const plain = k => ({ x: k.x, y: k.y, z: k.z, a: k.a });

export class Car {
  constructor(G, type, paint, x, y, z, a, o = {}) {
    this.G = G; this.type = type; this.shape = CARS[type === 'police' ? 'saloon' : type]; this.paint = paint; this.police = type === 'police'; Object.assign(this, { x, y, z, a, h: this.shape.L / 2, wide: this.shape.W, v: 0, vx: 0, vz: 0, spin: 0, pitch: 0, roll: 0, health: 100, burn: 0, dead: false, drive: null, driver: null, siren: 0, deck: '', brake: 0, ind: 0, left: 0, dents: 0 }, o);
    this.body = new Loose({ x, y, z, a, pitch: this.pitch, roll: this.roll, h: this.h, wide: this.wide, shape: this.shape, mass: MASS, deck: this.deck }, o.vx || 0, 0, o.vz || 0, 0); if (!o.vx && !o.vz) this.body.asleep = true; this.body.car = this;
  }
  get tip() { return !this.drive && this.body.U[1] < .6; }
  // The person behind the wheel lets go: from now on physics has it. Or takes the wheel again.
  // Somebody else is steering: put the body where they say, moving at v along a.
  put(x, y, z, a, v) { const b = this.body, c = Math.cos(a), s = Math.sin(a); b.F = [c, 0, s]; b.U = [0, 1, 0]; b.R = [-s, 0, c]; b.pos = [x, y + b.cg, z]; b.vel = [c * v, 0, s * v]; b.om = [0, 0, 0]; b.sync(); b.asleep = true; Object.assign(this, { x, y, z, a, v, vx: c * v, vz: s * v }); }
  let(vx, vy, vz, spin = 0) { const d = this.drive, b = this.body = new Loose({ x: this.x, y: this.y, z: this.z, a: this.a, pitch: this.pitch, roll: this.roll, h: this.h, wide: this.wide, shape: this.shape, mass: MASS }, vx, vy, vz, spin); b.car = this; if (d) this.v = d.v; this.drive = null; return b; }
  take(d) { d.half = this.h; d.put(this.x, this.z, this.a); d.y = this.y; d.deck = null; for (const q of d.roads.decksAt(this.x, this.z)) if (Math.abs(this.y - height(this.x, this.z) - q.h) < 1.3 && Math.abs(q.lat) < 14) { d.deck = q.d; d.lift = q.h; } d.settle(1); this.drive = d; d.car = this; return d; }
  sync() {
    const d = this.drive; if (d) { this.x = d.x; this.y = d.y; this.z = d.z; this.a = d.a; this.pitch = d.pitch; this.roll = d.roll; this.v = d.v; this.vx = Math.cos(d.m) * d.v - Math.sin(d.a) * (d.side || 0); this.vz = Math.sin(d.m) * d.v + Math.cos(d.a) * (d.side || 0); this.spin = 0; this.brake = d.brake || 0; this.deck = d.deckName(); }
    else { const b = this.body; this.x = b.x; this.y = b.y; this.z = b.z; this.a = b.a; this.vx = b.vel[0]; this.vz = b.vel[2]; this.v = Math.hypot(this.vx, this.vz) * (Math.cos(b.a) * this.vx + Math.sin(b.a) * this.vz < 0 ? -1 : 1); this.spin = -b.om[1]; this.pitch = Math.asin(clamp(b.F[1], -1, 1)); this.roll = Math.atan2(-b.R[1], b.U[1]); this.brake = 0; const l = this.y - height(this.x, this.z); this.deck = Math.abs(l) > 2.6 && this.G.roads.decksAt(this.x, this.z).find(q => Math.abs(q.h - l) < 1.5)?.s.name || ''; }
  }
  matrix(M) { return this.drive ? pose(M, this.x, this.y, this.z, this.a, this.pitch, this.roll) : this.body.matrix(M); }
}

export class Garage {
  constructor(G, scene) {
    this.G = G; this.scene = scene; this.cars = []; this.debris = []; this.base = {}; this.spare = {}; this.M = new THREE.Matrix4(); this.black = new THREE.Color(.05, .05, .05);
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); const box = geometry((() => { const k = new Kit(); k.box(-.24, .24, 0, .12, -.09, .09, T.plain, 0xffffff, 'fblrt', 1); return k; })().arrays());
    this.bars = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial(), 24); this.bars.count = 0; this.bars.frustumCulled = false; this.bars.setColorAt(0, new THREE.Color()); scene.add(this.bars); this.on = new THREE.Color(.3, 1.6, 4); this.off = new THREE.Color(.03, .10, .25); this.white = new THREE.Color(3, 3.2, 3.4);
  }
  // Each car has its own skin, so that it can be dented.
  mesh(type) {
    const free = this.spare[type]?.pop(); if (free) return free; let b = this.base[type]; if (!b) { const k = car(type === 'police' ? 'saloon' : type, false); if (type === 'police') { const W = CARS.saloon.W + .008; for (const s of [-1, 1]) { k.side(-1.5, .85, .52, .68, s * W, T.plain, 0x0f5c3c, s); k.side(-1.5, .85, .70, .76, s * W, T.plain, 0xffd23f, s); } k.box(-.52, .52, 1.43, 1.47, -.16, .12, T.plain, 0x16181c, 'fblrt'); } b = this.base[type] = k.arrays(); }
    const g = new THREE.BufferGeometry(), nor = new THREE.BufferAttribute(b.nor, 4, true); g.setAttribute('position', new THREE.BufferAttribute(b.pos.slice(), 3)); g.setAttribute('normal', nor); g.setAttribute('nrm', nor); g.setAttribute('uv', new THREE.BufferAttribute(b.uv, 2)); g.setAttribute('tint', new THREE.BufferAttribute(b.col.slice(), 4, true)); g.setIndex(new THREE.BufferAttribute(b.idx, 1));
    const m = new THREE.InstancedMesh(g, this.G.world.mat, 1); m.setColorAt(0, PAINTS[0]); m.frustumCulled = false; m.receiveShadow = true; this.scene.add(m); m.type_ = type; return m;
  }
  add(type, paint, x, y, z, a, o) { const c = new Car(this.G, type, paint, x, y, z, a, o); c.mesh = this.mesh(type); c.mesh.setColorAt(0, paint); c.mesh.instanceColor.needsUpdate = true; this.trim(); this.cars.push(c); return c; }
  remove(c) { c.dead = true; const i = this.cars.indexOf(c); if (i >= 0) this.cars.splice(i, 1); const m = c.mesh, b = this.base[c.type]; m.visible = false; if (c.dents) { m.geometry.attributes.position.array.set(b.pos); m.geometry.attributes.position.needsUpdate = true; m.geometry.attributes.tint.array.set(b.col); m.geometry.attributes.tint.needsUpdate = true; } (this.spare[c.type] ||= []).push(m); }
  // Too many, or too far away to matter.
  trim() { const h = this.G.eye, far = c => Math.hypot(c.x - h.x, c.z - h.z); for (const c of [...this.cars]) if (c !== this.G.mine && !c.driver && far(c) > (c === this.G.last ? 420 : 230)) this.remove(c); while (this.cars.length > MOST) { let w = null, d = 35; for (const c of this.cars) if (c !== this.G.mine && c !== this.G.last && !c.driver && far(c) > d) { d = far(c); w = c; } if (!w) break; this.remove(w); } }
  // A car out of the traffic, or from the kerb, becomes a real one.
  fromTraffic(k) { const T = this.G.life.traffic; if (k.bus) return null; T.remove(k); k.dead = true; const t = typeOf(k.seed); return this.add(TYPES[t], t === 4 ? PAINTS[3] : PAINTS[(k.seed >> 5) % PAINTS.length], k.x, k.y, k.z, k.a, { pitch: k.pitch, vx: Math.cos(k.a) * k.v, vz: Math.sin(k.a) * k.v, deck: k.deck }); }
  fromKerb(o) { this.G.world.take(o); return this.add(['hatch', 'hatch', 'hatch', 'saloon', 'saloon', 'suv', 'suv', 'van'][o.seed & 7], PAINTS[(o.seed >> 3) % PAINTS.length], o.x, o.y ?? height(o.x, o.z), o.z, o.a); }

  // What happens when a driven car d meets something. Returns how much of its speed into it is lost (0: goes straight through).
  meet(d, o, nx, nz, px, pz) {
    const vx = Math.cos(d.m) * d.v, vz = Math.sin(d.m) * d.v, vn = -(vx * nx + vz * nz);
    if (o.t === 1 && o.kind && LOOSE[o.kind] && vn > 5.5) { this.knock(o, vx, vz); d.v *= 1 - Math.min(.35, LOOSE[o.kind][2] / 1500); d.bump = Math.max(d.bump, .5); this.hurt(d.car, vn * .8, px, pz, nx, nz); this.G.noise.crash(px, pz, vn * .5); if (d === this.G.me) this.G.law.crime(3, px, pz); return 0; }
    let c = null; if (o instanceof Car) c = o; else if (o.car && o.key && vn > 2) c = this.fromKerb(o); else if (o.bus !== undefined && o.seg !== undefined) { const rel = vn + (Math.cos(o.a) * nx + Math.sin(o.a) * nz) * o.v; if (rel < 2.2) { o.v = Math.min(o.v, Math.max(0, d.v)); return 1; } if (o.bus) { o.v = 0; o.shock = 3; return 1; } c = this.fromTraffic(o); if (c) this.G.crowd.crashed(c, rel, d); } else if (o.key?.[0] === 'e' && vn > 2) c = this.fromKerb(o);
    if (!c) return 1; if (c.drive) { const rel = vn + c.vx * nx + c.vz * nz; if (rel > .5) { const j = rel * MASS * .55; c.drive.shoved(-nx * j, -nz * j, px, pz, rel); } return .55; }
    const b = c.body, cx = px - nx * .8, cz = pz - nz * .8, rel = vn + b.vel[0] * nx + b.vel[2] * nz; if (rel <= 0) return .2; const j = rel * MASS * .56; b.impulse(-nx * j, Math.min(j * .06, 900), -nz * j, cx, c.y + .42, cz); this.hurt(c, rel, cx, cz, -nx, -nz); c.left = 0; return .52;
  }
  // The other cars something can bump into, for drivers and for loose bodies.
  near(x, z, r, me) { const out = []; for (const c of this.cars) if (c !== me && Math.abs(c.x - x) < r && Math.abs(c.z - z) < r) out.push(c); for (const c of this.G.life.traffic.cars) if (Math.abs(c.x - x) < r && Math.abs(c.z - z) < r) out.push(c); for (const c of this.G.world.driveway || []) if (!c.dead && Math.abs(c.x - x) < r && Math.abs(c.z - z) < r) out.push(c); return out; }
  others(c) { return this.near(c.x, c.z, 12, c).map(o => { if (o instanceof Car) return o.drive || o.body; if (o.seg !== undefined && !o.bus) o.shoved = (jx, jz, px, pz, hard) => { if (hard < 2.2) { o.v *= .5; return; } const n = this.fromTraffic(o); if (n) { n.body.impulse(jx, 0, jz, px, n.y + .5, pz); this.hurt(n, hard, px, pz, 0, 0); this.G.crowd.crashed(n, hard, null); } }; return o; }); }
  step(dt) {
    const S = this.G.space; for (const c of [...this.cars]) {
      if (!c.drive && !c.body.asleep) { const b = c.body, was = Math.hypot(...b.vel); b.step(dt, S, this.others(c)); if (b.crash > 3) { const [x, y, z] = b.crashAt; const l = Math.hypot(x - b.pos[0], z - b.pos[2]) || 1; this.hurt(c, b.crash * .8, x, z, (b.pos[0] - x) / l, (b.pos[2] - z) / l, y); if (b.into?.kind && LOOSE[b.into.kind] && was > 5) this.knock(b.into, b.vel[0], b.vel[2]); else if (b.into?.car && b.into.key && !b.into.dead && was > 3) { const o = this.fromKerb(b.into); o.body.impulse(b.vel[0] * 500, 0, b.vel[2] * 500, x, y, z); } b.into = null; this.G.noise.crash(x, z, b.crash); } }
      c.sync(); if (c.health < 40 && !c.wreck) { if (Math.random() < dt * (c.burn > 0 ? 60 : 12)) { const q = this.spot(c, c.h * .72, c.shape.hood, (Math.random() - .5)); this.G.fx.smoke(q[0], q[1], q[2], c.burn > 0 ? 1.2 : .7, c.health < 15 ? .12 : .45); if (c.burn > 0) this.G.fx.fire(q[0], q[1], q[2]); } if (c.health <= 0) { c.burn += dt; if (c.burn > 5.5) this.explode(c); } }
      else if (c.wreck > 0) { c.wreck -= dt; if (Math.random() < dt * 9) { const q = this.spot(c, .5, .9, Math.random() - .5); this.G.fx.smoke(q[0], q[1], q[2], 1.1, .08); if (c.wreck > 8) this.G.fx.fire(q[0], q[1], q[2]); } }
    }
    for (let i = this.debris.length - 1; i >= 0; i--) { const d = this.debris[i]; d.t += dt; d.body.step(dt, S, []); if (d.t > 45 && Math.hypot(d.body.x - this.G.eye.x, d.body.z - this.G.eye.z) > 40 || this.debris.length > 26) { this.scene.remove(d.mesh); d.mesh.dispose(); this.debris.splice(i, 1); } }
    if ((this.tidy = (this.tidy || 0) + dt) > 1.5) { this.tidy = 0; this.trim(); }
  }
  spot(c, f, u, r) { const e = c.matrix(this.M).elements; return [e[12] + e[0] * f + e[4] * u + e[8] * r, e[13] + e[1] * f + e[5] * u + e[9] * r, e[14] + e[2] * f + e[6] * u + e[10] * r]; }
  // ---------- damage ----------
  hurt(c, hard, x, z, nx, nz, y) {
    if (!c || hard < 2.2) return; const own = c === this.G.mine ? .55 : 1; if (!c.wreck) c.health = Math.max(c.health > 25 && hard < 12 ? 20 : 0, c.health - (hard - 1.5) * 1.6 * own); this.dent(c, hard, x, y ?? c.y + .55, z, nx, nz); this.G.fx.sparks(x, (y ?? c.y + .5), z, Math.min(14, hard * 1.2)); if (hard > 6) this.G.fx.bits(x, c.y + .5, z, Math.min(12, hard));
  }
  dent(c, hard, x, y, z, nx, nz) {
    const m = c.matrix(this.M).elements, dx = x - m[12], dy = y - m[13], dz = z - m[14], px = clamp(dx * m[0] + dy * m[1] + dz * m[2], -c.h, c.h), py = clamp(dx * m[4] + dy * m[5] + dz * m[6], .3, 1.4), pz = clamp(dx * m[8] + dy * m[9] + dz * m[10], -c.wide, c.wide); let ix = nx * m[0] + nz * m[2], iz = nx * m[8] + nz * m[10]; const l = Math.hypot(ix, iz); if (l < .1) { ix = -Math.sign(px) * .8; iz = -Math.sign(pz) * .3; } else { ix /= l; iz /= l; }
    const A = c.mesh.geometry.attributes, P = A.position.array, B = this.base[c.type].pos, R = .55 + Math.min(.6, hard * .035), D = Math.min(.42, hard * .02), C = A.tint.array; c.dents++;
    for (let i = 0; i < P.length; i += 3) { const ex = P[i] - px, ey = (P[i + 1] - py) * .8, ez = P[i + 2] - pz, d = Math.hypot(ex, ey, ez); if (d > R) continue; const k = 1 - d / R, w = D * k * (.72 + .28 * Math.sin(B[i] * 17 + B[i + 1] * 23 + B[i + 2] * 13)); let qx = P[i] + ix * w - B[i], qy = P[i + 1] - w * .18 - B[i + 1], qz = P[i + 2] + iz * w - B[i + 2]; const q = Math.hypot(qx, qy, qz), most = .46; if (q > most) { qx *= most / q; qy *= most / q; qz *= most / q; } P[i] = B[i] + qx; P[i + 1] = B[i + 1] + qy; P[i + 2] = B[i + 2] + qz; if (k > .35) { const o = i / 3 * 4; for (let j = 0; j < 3; j++) C[o + j] *= .93; } }
    A.position.needsUpdate = A.tint.needsUpdate = true;
  }
  explode(c) {
    if (c.wreck) return; c.wreck = 22; c.health = 0; c.burn = 0; c.siren = 0; const G = this.G; G.fx.blast(c.x, c.y + .8, c.z); G.noise.boom(c.x, c.z); c.mesh.setColorAt(0, this.black); c.mesh.instanceColor.needsUpdate = true; const t = c.mesh.geometry.attributes.tint; for (let i = 0; i < t.array.length; i++) if (i % 4 < 3) t.array[i] *= .22; t.needsUpdate = true; c.dents++; for (let i = 0; i < 5; i++) this.dent(c, 20, c.x + (Math.random() - .5) * 4, c.y + 1, c.z + (Math.random() - .5) * 4, Math.random() - .5, Math.random() - .5);
    const inside = c === G.mine; if (inside) G.play.thrown(); c.driver = null; if (c.drive) c.let(c.vx, 0, c.vz); c.body.impulse((Math.random() - .5) * 2500, MASS * 6.2, (Math.random() - .5) * 2500, c.x + (Math.random() - .5) * 1.6, c.y, c.z + (Math.random() - .5) * 1.2); this.shock(c.x, c.y, c.z, 9, c); G.crowd.alarm(c.x, c.z, 60, 'blast'); G.law.crime(30, c.x, c.z);
  }
  shock(x, y, z, R, not) { const G = this.G; for (const o of this.near(x, z, R)) { if (o === not) continue; const d = Math.hypot(o.x - x, o.z - z); if (d > R) continue; const k = 1 - d / R, nx = (o.x - x) / (d || 1), nz = (o.z - z) / (d || 1); let c = o; if (o.seg !== undefined) c = o.bus ? null : this.fromTraffic(o); else if (o.key) c = this.fromKerb(o); if (!c || !(c instanceof Car)) continue; this.hurt(c, 26 * k, x + nx * (d - 1.6), z + nz * (d - 1.6), nx, nz); if (k > .45) c.health = Math.min(c.health, 0); if (c.drive) c.drive.shoved(nx * 9000 * k, nz * 9000 * k, x, z, 12 * k); else c.body.impulse(nx * 9000 * k, 5200 * k, nz * 9000 * k, c.x - nx, c.y + .3, c.z - nz); } G.crowd.shock(x, y, z, R); }

  // ---------- street furniture ----------
  // Somebody throws one of those things.
  toss(kind, x, y, z, vx, vy, vz) { const src = this.G.world.inst[kind]?.near, [H, r, mass] = LOOSE[kind]; if (!src) return null; const b = new Loose({ x, y, z, a: 0, h: r, wide: r, mass }, vx, vy, vz, 2); b.cg = H * .42; b.pos = [x, y, z]; const lo = -b.cg + .02, hi = H - b.cg, q = Math.max(r, .06); b.pts = [lo, hi].flatMap(y => [[q, y, q, 0], [q, y, -q, 0], [-q, y, -q, 0], [-q, y, q, 0]]); b.I = [mass * (H * H + r * r) / 11, mass * r * r * .6 + .5, mass * (H * H + r * r) / 11]; b.om = [3, 1, 3]; b.kind = kind; const m = new THREE.InstancedMesh(src.geometry, this.G.world.mat, 1); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.frustumCulled = false; m.receiveShadow = true; this.scene.add(m); this.debris.push({ body: b, mesh: m, t: 0 }); return b; }
  // Street things light enough to be pulled off their feet by a web.
  light(o) { return ['bin', 'bench', 'roundsign', 'parasol', 'beacon', 'charger', 'cabinet', 'phone'].includes(o.kind) && !o.dead; }
  knock(o, vx, vz) {
    if (o.dead) return; const [H, r, mass] = LOOSE[o.kind], src = this.G.world.inst[o.kind]?.near; this.G.world.take(o); if (!src) return; const v = Math.hypot(vx, vz), b = new Loose({ x: o.x, y: height(o.x, o.z) + .12, z: o.z, a: o.a, h: r, wide: r, mass }, vx * .62, Math.min(4, v * .16), vz * .62, (Math.random() - .5) * 3); b.cg = H * .42; b.pos = [b.x, b.y + b.cg, b.z]; const lo = -b.cg + .02, hi = H - b.cg, q = Math.max(r, .06); b.pts = [lo, hi].flatMap(y => [[q, y, q, 0], [q, y, -q, 0], [-q, y, -q, 0], [-q, y, q, 0]]); b.I = [mass * (H * H + r * r) / 11, mass * r * r * .6 + .5, mass * (H * H + r * r) / 11]; const n = [vz / (v || 1), 0, -vx / (v || 1)], w = Math.min(4.5, v * .28); b.om = [n[0] * w, (Math.random() - .5) * 2, n[2] * w];
    const m = new THREE.InstancedMesh(src.geometry, this.G.world.mat, 1); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; this.scene.add(m); this.debris.push({ body: b, mesh: m, t: 0 }); b.kind = o.kind; this.G.fx.sparks(o.x, height(o.x, o.z) + .5, o.z, 8); return b;
  }
  draw(time) {
    const M = this.M; let n = 0; for (const c of this.cars) { const m = c.mesh; m.visible = !c.hide; if (m.visible || c.police) { c.matrix(M); m.setMatrixAt(0, M); m.instanceMatrix.needsUpdate = true; } if (c.police && n < 23) { const e = M.elements, w = time * 2.6 % 1; for (const s of [-1, 1]) { const T2 = this._t ||= new THREE.Matrix4(); T2.copy(M); const E = T2.elements, f = -.02, u = 1.47, r = s * .27; E[12] = e[12] + e[0] * f + e[4] * u + e[8] * r; E[13] = e[13] + e[1] * f + e[5] * u + e[9] * r; E[14] = e[14] + e[2] * f + e[6] * u + e[10] * r; this.bars.setMatrixAt(n, T2); this.bars.setColorAt(n, c.siren && (s > 0 ? w < .5 : w >= .5) && (w * 8 % 1 < .7) ? (w * 4 % 1 < .25 ? this.white : this.on) : this.off); n++; } } }
    this.bars.count = n; this.bars.visible = n > 0; this.bars.instanceMatrix.needsUpdate = true; this.bars.instanceColor.needsUpdate = true; for (const d of this.debris) { d.body.matrix(M); d.mesh.setMatrixAt(0, M); d.mesh.instanceMatrix.needsUpdate = true; }
  }
}
export { boxOf };
