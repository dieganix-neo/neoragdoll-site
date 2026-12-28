// Things you hold, and what comes out of them: the weapons, where a shot lands, and every flash, spark and puff of smoke.
import * as THREE from '/vendor/three.js?v=20261228211146';
import { geometry } from '/game-city/material.js?v=20261228211146';
import { Kit, T } from '/game-city/kit.js?v=20261228211146';
import { J, NJ } from '/game-city/body.js?v=20261228211146';
import { roofline } from '/game-city/physics.js?v=20261228211146';
const R = Math.random, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// rate: shots a second. spread in radians. kick: how far the view jumps. tip: from the hand to the muzzle.
export const ARMS = [
  { id: 'fists', name: 'Fists' },
  { id: 'bat', name: 'Rounders bat', hold: 'bat' },
  { id: 'wren', name: 'Wren pistol', hold: 'short', dmg: 26, rate: 5, clip: 14, spare: 140, spread: .009, kick: .016, far: 120, load: 1.2, tip: .2 },
  { id: 'hornet', name: 'Hornet', hold: 'short', auto: true, dmg: 15, rate: 13, clip: 32, spare: 320, spread: .024, kick: .010, far: 90, load: 1.6, tip: .3 },
  { id: 'gatepost', name: 'Gatepost shotgun', hold: 'long', dmg: 13, pellets: 8, rate: 1.25, clip: 6, spare: 60, spread: .055, kick: .055, far: 45, load: 2.1, tip: .62 },
  { id: 'longmere', name: 'Longmere rifle', hold: 'long', auto: true, dmg: 29, rate: 8.5, clip: 30, spare: 240, spread: .007, kick: .013, far: 200, load: 1.9, tip: .66 },
];
const MODEL = {      // x forward, y up, z right, from the right hand
  bat(k) { for (let i = 0; i < 6; i++) { const a = i * .12 - .08, r = [.018, .02, .026, .033, .037, .034][i]; k.box(-r, r, -r, r, a, a + .121, T.wood, i < 2 ? 0x3a3634 : 0xd8b078, 'fblrtd'); } },
  wren(k) { k.box(-.014, .014, -.075, .03, -.035, .02, T.plain, 0x4a3a30, 'fblrtd'); k.box(-.016, .016, .025, .066, -.05, .17, T.metal, 0x59606a, 'fblrtd'); k.box(-.006, .006, .036, .05, .17, .19, T.plain, 0x1a1c20, 'fblrtd'); },
  hornet(k) { k.box(-.014, .014, -.075, .03, -.03, .015, T.plain, 0x26282e, 'fblrtd'); k.box(-.024, .024, .02, .085, -.13, .20, T.metal, 0x50565e, 'fblrtd'); k.box(-.013, .013, -.13, .02, .07, .115, T.plain, 0x2a2c30, 'fblrtd'); k.box(-.011, .011, .04, .062, .2, .29, T.plain, 0x1a1c20, 'fblrtd'); k.box(-.012, .012, .085, .098, -.08, .12, T.plain, 0xd8a33c, 'fblrtd'); },
  gatepost(k) { k.box(-.02, .02, -.05, .05, -.32, .02, T.wood, 0x8a5a38, 'fblrtd'); k.box(-.022, .022, .01, .07, .0, .2, T.metal, 0x4a4e55, 'fblrtd'); k.box(-.013, .013, .038, .064, .2, .62, T.metal, 0x5a5f67, 'fblrtd'); k.box(-.022, .022, .005, .038, .24, .44, T.wood, 0x8a5a38, 'fblrtd'); },
  longmere(k) { k.box(-.018, .018, -.045, .045, -.30, -.04, T.plain, 0x4a5244, 'fblrtd'); k.box(-.013, .013, -.075, .02, -.03, .015, T.plain, 0x26282e, 'fblrtd'); k.box(-.023, .023, .01, .08, -.05, .26, T.plain, 0x4a5244, 'fblrtd'); k.box(-.013, .013, -.13, .01, .08, .13, T.plain, 0x22242a, 'fblrtd'); k.box(-.022, .022, .018, .066, .26, .46, T.plain, 0x3a4038, 'fblrtd'); k.box(-.009, .009, .034, .052, .46, .66, T.metal, 0x3a3e44, 'fblrtd'); k.box(-.011, .011, .09, .12, .02, .14, T.plain, 0x1c1e22, 'fblrtd'); },
};
// Which parts of a body a bullet can strike: bone ends and thickness.
const PARTS = [[J.head, J.head, .125, 2.6], [J.chest, J.head, .09, 1.6], [J.pelvis, J.chest, .17, 1], [J.shL, J.shR, .1, 1], [J.shL, J.elL, .06, .5], [J.elL, J.haL, .05, .4], [J.shR, J.elR, .06, .5], [J.elR, J.haR, .05, .4], [J.hipL, J.knL, .085, .55], [J.knL, J.anL, .065, .45], [J.hipR, J.knR, .085, .55], [J.knR, J.anR, .065, .45]];

export class Arms {
  constructor(G, scene) {
    this.G = G; this.now = 0; this.bag = ARMS.map(w => w.clip ? { load: w.clip, left: w.spare } : null); this.wait = 0; this.loading = 0; this.bloom = 0;
    this.mesh = {}; for (const id in MODEL) { const k = new Kit(); MODEL[id](k); const m = new THREE.InstancedMesh(geometry(k.arrays()), G.world.mat, 40); m.setColorAt(0, new THREE.Color(1, 1, 1)); for (let i = 1; i < 40; i++) m.setColorAt(i, new THREE.Color(1, 1, 1)); m.count = 0; m.frustumCulled = false; scene.add(m); this.mesh[id] = m; }
    this.M = new THREE.Matrix4(); this.X = new THREE.Vector3(); this.Y = new THREE.Vector3(); this.Z = new THREE.Vector3();
  }
  get weapon() { return ARMS[this.now]; }
  pick(i) { if (i === this.now || !ARMS[i]) return; this.now = i; this.loading = 0; this.wait = .3; const h = this.G.hero, w = ARMS[i]; h.gun = w.clip ? { ...w } : null; h.club = w.id === 'bat'; this.G.noise.click(); }
  give(id, n) { const i = ARMS.findIndex(w => w.id === id); if (i < 0 || !this.bag[i]) return; this.bag[i].left = Math.min(ARMS[i].spare * 2, this.bag[i].left + n); this.G.play.say('+' + n + ' ' + ARMS[i].name); this.G.noise.click(); }
  refill() { this.bag.forEach((b, i) => { if (b) { b.load = ARMS[i].clip; b.left = Math.max(b.left, ARMS[i].spare); } }); }
  reload() { const w = this.weapon, b = this.bag[this.now]; if (!b || this.loading > 0 || b.load >= w.clip || !b.left) return; this.loading = w.load; this.G.noise.reload(w.load); }
  // ---------- where does this line end? ----------
  trace(x, y, z, dx, dy, dz, far, not, cars = true) {
    const G = this.G; let d = G.space.ray(x, y, z, dx, dy, dz, far), out = { d, what: G.space.hit ? 'wall' : null, n: G.space.hn, o: G.space.hit };
    for (const q of G.crowd.all) { if (q === not || q === G.hero && G.play.inside || q.mode === 'board') continue; const P = q.J, cx = P[0] - x, cy = P[1] - y, cz = P[2] - z, t = cx * dx + cy * dy + cz * dz; if (t < -1.2 || t > out.d + 1.2 || cx * cx + cy * cy + cz * cz - t * t > 1.4) continue; for (const [a, b, r, m] of PARTS) { const h = rod(x, y, z, dx, dy, dz, P, a, b, r * q.scale); if (h >= 0 && h < out.d) out = { d: h, what: 'person', q, joint: R() < .5 ? a : b, k: m, n: [-dx, 0, -dz] }; } }
    if (cars) for (const k of G.crowd.cars || []) {
      if (k === not) continue; const cx = k.x - x, cz = k.z - z; if (cx * dx + cz * dz < -7 || Math.abs(cx * dz - cz * dx) > 7) continue; const c = Math.cos(k.a), s = Math.sin(k.a), px = -(cx * c + cz * s), pz = cx * s - cz * c, vx = dx * c + dz * s, vz = -dx * s + dz * c, H = k.h, W = k.wide || .92; let t0 = 0, t1 = out.d, nn = null;
      for (const [p, v, h, ax, az] of [[px, vx, H, c, s], [pz, vz, W, -s, c]]) { if (Math.abs(v) < 1e-9) { if (Math.abs(p) > h) t1 = -1; continue; } let a = (-h - p) / v, b = (h - p) / v, g = -1; if (a > b) { [a, b] = [b, a]; g = 1; } if (a > t0) { t0 = a; nn = [ax * g, 0, az * g]; } t1 = Math.min(t1, b); } if (t0 > t1 || t1 < 0) continue;
      for (let t = t0; t <= t1; t += .06) { const Y = y + dy * t - k.y; if (Y < .18 || Y > 4.4) continue; if (Y < (k.tip ? 1 : roofline(k, px + vx * t))) { if (t < out.d) out = { d: t, what: 'car', c: k, n: nn && t === t0 ? nn : [0, 1, 0], glass: Y > 1 && k.shape && Y < k.shape.roof - .08 }; break; } }
    }
    out.x = x + dx * out.d; out.y = y + dy * out.d; out.z = z + dz * out.d; return out;
  }
  muzzle(q, w = q.gun) { const h = J.haR * 3, c = Math.cos(q.pitch); return [q.J[h] + Math.cos(q.a) * c * w.tip, q.J[h + 1] + .05 + Math.sin(q.pitch) * w.tip, q.J[h + 2] + Math.sin(q.a) * c * w.tip]; }
  // One pull of the trigger by q, aimed at a point.
  shoot(q, w, tx, ty, tz, loose = 0, from) {
    const G = this.G, [mx, my, mz] = from || this.muzzle(q, w); let dx = tx - mx, dy = ty - my, dz = tz - mz; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; G.fx.flash(mx, my, mz, w.pellets ? 1.5 : 1); G.noise.shot(w.id, mx, mz); q.kick = 1; const not = from ? G.mine : q; if (q === G.hero && !from) q.recoil(w, dx, dy, dz);
    for (let i = 0; i < (w.pellets || 1); i++) {
      const s = q === G.hero && !w.pellets ? 0 : w.spread + loose, a = R() * 6.283, r = Math.sqrt(R()) * s, ux = -dz, uz = dx, ul = Math.hypot(ux, uz) || 1, X = dx + (ux / ul) * Math.cos(a) * r - dy * dx * Math.sin(a) * r, Y = dy + Math.sin(a) * r, Z = dz + (uz / ul) * Math.cos(a) * r - dy * dz * Math.sin(a) * r, m = Math.hypot(X, Y, Z), h = this.trace(mx, my, mz, X / m, Y / m, Z / m, w.far, not); if (i < 3) G.fx.tracer(mx, my, mz, h.x, h.y, h.z); this.strike(q, w, h, X / m, Y / m, Z / m);
    }
    G.crowd.alarm(mx, mz, 46, 'shot'); if (q === G.hero) G.law.crime(4, mx, mz, 'shot');
  }
  strike(q, w, h, dx, dy, dz) {
    const G = this.G; if (h.what === 'person') {
      const o = h.q, dmg = w.dmg * h.k; G.fx.puff(h.x, h.y, h.z); if (o === G.hero) { o.damage(dmg * .32, q); G.play.shake(.3); o.flinch = .2; return; } const was = o.dead; if (o.asleep) o.asleep = false; o.damage(dmg, q); if (o.gang) G.gang.rage(o.gang); if (q === G.hero) { G.play.hit(o.dead && !was); G.law.crime(o.cop ? 30 : o.foul ? 0 : 14, h.x, h.z); }
      const P = clamp(w.dmg * .13, 1.6, 4.5); if (o.dead) { const r = o.fall(0, 0, 0); r.hit(h.joint, dx * P * 1.6, dy * P + .4, dz * P * 1.6, .3); } else if (o.mode === 'rag') o._rag.hit(h.joint, dx * P, dy * P, dz * P); else { const legs = h.joint >= J.hipL; const r = o.fall(dx * P * .3, 0, dz * P * .3, legs || o.hp < 45 ? 'fall' : 'stumble', .8); r.hit(h.joint, dx * P, dy * P * .5, dz * P); }
    } else if (h.what === 'car') { const k = h.c; G.fx.sparks(h.x, h.y, h.z, 5); G.noise.clank(h.x, h.z); let c = k; if (k.health === undefined) { if (k.seg !== undefined) { if (!k.panic) k.panic = 9; k.eager = 1.7; k.shots = (k.shots || 0) + w.dmg * (h.glass ? 2 : 1); if (k.shots > 90 && !k.bus) { c = G.garage.fromTraffic(k); if (c) { c.out = .5; c.angry = true; } } else c = null; } else c = G.garage.fromKerb(k); } if (c) { c.health -= w.dmg * .28; if (c.body && !c.drive) c.body.impulse(dx * 60, 0, dz * 60, h.x, h.y, h.z); if (c === G.mine && G.play.inside && q !== G.hero && R() < .3) { G.hero.damage(w.dmg * .22, q); G.play.shake(.2); } if (h.glass) G.fx.bits(h.x, h.y, h.z, 4); if (c.driver && h.glass && R() < .5) c.driver.hurt = (c.driver.hurt || 0) + w.dmg; } }
    else if (h.what === 'wall') { G.fx.dust(h.x, h.y, h.z, h.n); if (h.o !== 'ground' || h.n[1] > .5) G.fx.mark(h.x, h.y, h.z, h.n); }
  }
  step(dt) { this.wait -= dt; this.bloom = Math.max(0, this.bloom - dt * .09); if (this.loading > 0 && (this.loading -= dt) <= 0) { const w = this.weapon, b = this.bag[this.now], n = Math.min(w.clip - b.load, b.left); b.load += n; b.left -= n; this.loading = 0; } }
  // Can the player fire now? Takes a round if so.
  ready() { const w = this.weapon, b = this.bag[this.now]; if (!b || this.wait > 0 || this.loading > 0) return false; if (b.load <= 0) { if (b.left) this.reload(); else { this.G.noise.click(); this.wait = .3; } return false; } b.load--; this.wait = 1 / w.rate; this.bloom = Math.min(.05, this.bloom + (w.auto ? .006 : .004)); return true; }
  draw(list) {
    const { M, X, Y, Z, G } = this; for (const id in this.mesh) this.mesh[id].count = 0; const put = (id, x, y, z, fx, fy, fz) => { const m = this.mesh[id]; if (!m || m.count >= 40) return; X.set(fx, fy, fz).normalize(); Z.set(-X.z, 0, X.x); if (Z.lengthSq() < .01) Z.set(1, 0, 0); Z.normalize(); Y.crossVectors(Z, X); M.set(X.x, Y.x, Z.x, x, X.y, Y.y, Z.y, y, X.z, Y.z, Z.z, z, 0, 0, 0, 1); m.setMatrixAt(m.count++, M); };
    for (const q of list) { if (q.far > 60) break; const id = q === G.hero ? ARMS[this.now].id : q.gun?.id; if (!id || id === 'fists' || q.rag || q.mode === 'rise' || q.mode === 'board') continue; const h = J.haR * 3, e = J.elR * 3, P = q.J, x = P[h], y = P[h + 1], z = P[h + 2]; if (id === 'bat') { if (q.hit) { const cx = x - P[J.chest * 3], cz = z - P[J.chest * 3 + 2], l = Math.hypot(cx, cz) || 1; put(id, x, y, z, cx / l, .12, cz / l); } else put(id, x, y, z, (x - P[e]) + Math.cos(q.a) * .12, (y - P[e + 1]) * .9, (z - P[e + 2]) + Math.sin(q.a) * .12); } else { const p = q.pitch * q.aim - (1 - q.aim) * .95, c = Math.cos(p); put(id, x, y, z, Math.cos(q.a) * c, Math.sin(p), Math.sin(q.a) * c); } }
    for (const d of G.crowd.drops) put(d.kind, d.x, d.y + .18 + Math.sin(d.t * 2.5) * .05, d.z, Math.cos(d.t * 1.5), 0, Math.sin(d.t * 1.5)); for (const id in this.mesh) { const m = this.mesh[id]; m.visible = m.count > 0; if (m.visible) m.instanceMatrix.needsUpdate = true; }
  }
}
// Straight line against a limb: how far along, or -1.
function rod(x, y, z, dx, dy, dz, P, a, b, r) {
  const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az, wx = x - ax, wy = y - ay, wz = z - az, B = dx * ux + dy * uy + dz * uz, C = ux * ux + uy * uy + uz * uz, D = dx * wx + dy * wy + dz * wz, E = ux * wx + uy * wy + uz * wz, den = C - B * B; let s = C < 1e-6 ? 0 : clamp(den < 1e-7 ? E / C : (E - B * D) / den, 0, 1); const t = B * s - D; if (t < 0) return -1; const ex = wx + dx * t - ux * s, ey = wy + dy * t - uy * s, ez = wz + dz * t - uz * s, q = ex * ex + ey * ey + ez * ez; return q < r * r ? Math.max(0, t - Math.sqrt(r * r - q)) : -1;
}

// ---------- flashes, smoke, sparks ----------
const MOST = 520;
export class Effects {
  constructor(G, scene) {
    this.G = G; this.p = []; this.next = 0; const g = this.geo = new THREE.BufferGeometry(); this.pos = new Float32Array(MOST * 3); this.col = new Float32Array(MOST * 4); this.siz = new Float32Array(MOST * 2); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('tone', new THREE.BufferAttribute(this.col, 4)); g.setAttribute('siz', new THREE.BufferAttribute(this.siz, 2)); g.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH: { value: 800 } }, vertexShader: 'attribute vec4 tone; attribute vec2 siz; uniform float uH; varying vec4 vC; varying float vH; void main(){ vC = tone; vH = siz.y; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = min(700., siz.x * uH * projectionMatrix[1][1] * .5 / max(.3, -p.z)); }', fragmentShader: 'varying vec4 vC; varying float vH; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float r = dot(q, q); if (r > 1.) discard; float a = mix(pow(1. - r, 1.6), smoothstep(1., .7, r), vH); gl_FragColor = vec4(vC.rgb, vC.a * a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 6; scene.add(this.points);
    const box = new THREE.PlaneGeometry(1, 1); this.lines = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 48); this.lines.count = 0; this.lines.frustumCulled = false; scene.add(this.lines); this.trace = [];
    this.marks = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ color: 0x14120f, transparent: true, opacity: .8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, depthWrite: false }), 80); this.marks.count = 0; this.marks.frustumCulled = false; scene.add(this.marks); this.mk = 0; this.M = new THREE.Matrix4(); this.a = new THREE.Vector3(); this.b = new THREE.Vector3(); this.c = new THREE.Vector3();
  }
  // one speck: place, speed, how long, size then and later, colour, how solid, pull of gravity, hard edge
  add(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, o, grav = 0, hard = 0) { const q = { x, y, z, vx, vy, vz, t: 0, life, s0, s1, r, g, b, o, grav, hard }; if (this.p.length < MOST) this.p.push(q); else this.p[this.next = (this.next + 1) % MOST] = q; }
  smoke(x, y, z, s, v) { this.add(x, y, z, (R() - .5) * .6 + .3, 1.3 + R(), (R() - .5) * .6, 2.2 + R(), s * .5, s * 2.6, v, v, v, .42); }
  fire(x, y, z) { this.add(x + (R() - .5) * .7, y, z + (R() - .5) * .7, 0, 1.6 + R() * 1.4, 0, .4 + R() * .25, .75, .12, 1.7, .52, .06, .75); }
  sparks(x, y, z, n) { for (let i = 0; i < n; i++) this.add(x, y, z, (R() - .5) * 7, R() * 4.5, (R() - .5) * 7, .25 + R() * .35, .05, .02, 4, 2.4, .8, 1, 9.8, 1); }
  bits(x, y, z, n) { for (let i = 0; i < n; i++) this.add(x, y, z, (R() - .5) * 5, 1 + R() * 3.5, (R() - .5) * 5, .8 + R() * .5, .05, .05, .55, .75, .8, .8, 9.8, 1); }
  puff(x, y, z) { for (let i = 0; i < 4; i++) this.add(x, y, z, (R() - .5) * 1.4, R() * .8, (R() - .5) * 1.4, .35 + R() * .2, .08, .3, .5, .42, .38, .4); }
  dust(x, y, z, n) { for (let i = 0; i < 5; i++) this.add(x + n[0] * .04, y + n[1] * .04, z + n[2] * .04, n[0] * (1 + R()) + (R() - .5), n[1] * (1 + R()) + R() * .7, n[2] * (1 + R()) + (R() - .5), .5 + R() * .3, .07, .4, .6, .56, .5, .5, 1); this.sparks(x + n[0] * .05, y + n[1] * .05, z + n[2] * .05, 2); }
  flash(x, y, z, s) { this.add(x, y, z, 0, 0, 0, .05, .5 * s, .3 * s, 5, 3.2, 1.2, .95); this.add(x, y, z, 0, .4, 0, .4, .1, .45 * s, .6, .6, .6, .25); }
  tyre(x, y, z) { this.add(x, y + .1, z, (R() - .5), .5, (R() - .5), .9, .4, 1.8, .75, .75, .76, .2); }
  blast(x, y, z) { this.add(x, y, z, 0, 0, 0, .14, 7, 11, 4, 2.6, 1.1, .8); for (let i = 0; i < 44; i++) { const a = R() * 6.28, u = R(); this.add(x, y, z, Math.cos(a) * 7 * R(), 2 + u * 7, Math.sin(a) * 7 * R(), .4 + R() * .5, .9, 2.2 + R(), 1.9, .5 + R() * .35, .06, .8, 2); } for (let i = 0; i < 18; i++) this.add(x + (R() - .5) * 2, y + R() * 1.5, z + (R() - .5) * 2, (R() - .5) * 3, 2 + R() * 3, (R() - .5) * 3, 2.4 + R() * 2, 1.6, 6, .07, .07, .07, .62); this.sparks(x, y, z, 30); this.G.play.shake(Math.min(1, 14 / Math.hypot(this.G.eye.x - x, this.G.eye.z - z, 5))); }
  tracer(x, y, z, X, Y, Z) { this.trace.push({ x, y, z, X, Y, Z, t: 0 }); if (this.trace.length > 40) this.trace.shift(); }
  mark(x, y, z, n) { const { M, a, b, c } = this, i = this.mk++ % 80; c.set(n[0], n[1], n[2]).normalize(); a.set(-c.z, 0, c.x); if (a.lengthSq() < .01) a.set(1, 0, 0); a.normalize(); b.crossVectors(c, a); const s = .055; M.set(a.x * s, b.x * s, c.x, x + c.x * .012, a.y * s, b.y * s, c.y, y + c.y * .012, a.z * s, b.z * s, c.z, z + c.z * .012, 0, 0, 0, 1); this.marks.setMatrixAt(i, M); this.marks.count = Math.min(80, this.mk); this.marks.instanceMatrix.needsUpdate = true; }
  draw(dt, cam, h) {
    const e = cam.position, p = this.p; for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; q.t += dt; if (q.t >= q.life) { p[i] = p[p.length - 1]; p.pop(); continue; } q.vy -= q.grav * dt; const k = q.grav > 5 ? 1 : Math.exp(-dt * 1.6); q.vx *= k; q.vz *= k; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.d = (q.x - e.x) ** 2 + (q.y - e.y) ** 2 + (q.z - e.z) ** 2; } const L = p.slice().sort((a, b) => b.d - a.d), night = this.G.sky.night; L.forEach((q, i) => { const k = q.t / q.life, dim = q.r > 1.2 ? 1 : 1 - night * .75; this.pos[i * 3] = q.x; this.pos[i * 3 + 1] = q.y; this.pos[i * 3 + 2] = q.z; this.col[i * 4] = q.r * dim; this.col[i * 4 + 1] = q.g * dim; this.col[i * 4 + 2] = q.b * dim; this.col[i * 4 + 3] = q.o * (1 - k) * Math.min(1, k * 14 + (q.life < .3 ? 1 : .2)); this.siz[i * 2] = q.s0 + (q.s1 - q.s0) * k; this.siz[i * 2 + 1] = q.hard; }); this.geo.setDrawRange(0, L.length); for (const a of ['position', 'tone', 'siz']) this.geo.attributes[a].needsUpdate = L.length > 0; this.points.visible = L.length > 0; this.mat.uniforms.uH.value = h;
    const { M, a, b, c } = this; let n = 0; for (let i = this.trace.length - 1; i >= 0; i--) { const t = this.trace[i], l = Math.hypot(t.X - t.x, t.Y - t.y, t.Z - t.z); t.t += dt * 260; if (t.t > l + 6) { this.trace.splice(i, 1); continue; } const f0 = Math.max(0, t.t - 7) / l, f1 = Math.min(1, t.t / l); if (f1 <= f0) continue; const mx = t.x + (t.X - t.x) * (f0 + f1) / 2, my = t.y + (t.Y - t.y) * (f0 + f1) / 2, mz = t.z + (t.Z - t.z) * (f0 + f1) / 2, len = (f1 - f0) * l; a.set(t.X - t.x, t.Y - t.y, t.Z - t.z).normalize(); c.set(e.x - mx, e.y - my, e.z - mz).normalize(); b.crossVectors(c, a).normalize(); c.crossVectors(a, b); const w = .018 + Math.hypot(e.x - mx, e.z - mz) * .0011; M.set(a.x * len, b.x * w, c.x, mx, a.y * len, b.y * w, c.y, my, a.z * len, b.z * w, c.z, mz, 0, 0, 0, 1); this.lines.setMatrixAt(n++, M); } this.lines.count = n; this.lines.visible = n > 0; if (n) this.lines.instanceMatrix.needsUpdate = true;
  }
}
