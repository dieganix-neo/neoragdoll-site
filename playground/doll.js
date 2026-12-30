// The active ragdoll. Every limb is a real body on real joints. Muscles pull the joints towards a pose, a sense of
// balance keeps it over its feet, and a good knock switches both off for a moment. Then it gets up again.
import { V, clamp, setMotor, jq, jolt, STEP } from '/playground/phys.js?v=20261230020032';
import { Quaternion, Euler } from '/vendor/three.js?v=20261230020032';

const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), PI = Math.PI;
// name: [size, centre when standing, weight]. Built with the arms out to the sides, facing +z; left is +x.
const BODY = {
  hips: [[.3, .22, .2], [0, .8, 0], 8], chest: [[.36, .36, .22], [0, 1.1, 0], 11], head: [[.36, .32, .32], [0, 1.47, .01], 4],
  armL: [[.26, .11, .11], [.32, 1.2, 0], 1.7], handL: [[.28, .1, .1], [.59, 1.2, 0], 1.5], armR: [[.26, .11, .11], [-.32, 1.2, 0], 1.7], handR: [[.28, .1, .1], [-.59, 1.2, 0], 1.5],
  legL: [[.14, .34, .14], [.09, .55, 0], 4], shinL: [[.12, .32, .12], [.09, .23, 0], 2.6], footL: [[.12, .08, .24], [.09, .045, .05], 1.4], legR: [[.14, .34, .14], [-.09, .55, 0], 4], shinR: [[.12, .32, .12], [-.09, .23, 0], 2.6], footR: [[.12, .08, .24], [-.09, .045, .05], 1.4],
};
const NAMES = Object.keys(BODY), TALL = .8;   // the height of the hips over the ground
const JOINTS = [['chest', 'hips', 'chest', [0, .92, 0], 260], ['neck', 'chest', 'head', [0, 1.3, 0], 60],
  ['armL', 'chest', 'armL', [.19, 1.2, 0], 70], ['armR', 'chest', 'armR', [-.19, 1.2, 0], 70], ['elbowL', 'armL', 'handL', [.45, 1.2, 0], 45], ['elbowR', 'armR', 'handR', [-.45, 1.2, 0], 45],
  ['hipL', 'hips', 'legL', [.09, .71, 0], 190], ['hipR', 'hips', 'legR', [-.09, .71, 0], 190], ['kneeL', 'legL', 'shinL', [.09, .39, 0], 150], ['kneeR', 'legR', 'shinR', [-.09, .39, 0], 150], ['ankleL', 'shinL', 'footL', [.09, .08, 0], 40], ['ankleR', 'shinR', 'footR', [-.09, .08, 0], 40]];
const APART = [...JOINTS.map(j => [j[1], j[2]]), ['hips', 'legL'], ['legL', 'legR'], ['shinL', 'shinR'], ['chest', 'handL'], ['chest', 'handR'], ['hips', 'armL'], ['hips', 'armR'], ['head', 'armL'], ['head', 'armR'], ['shinL', 'legR'], ['shinR', 'legL'], ['footL', 'footR'], ['footL', 'legL'], ['footR', 'legR']].map(p => p.map(n => NAMES.indexOf(n)));

// How each one looks. The cat is his ragdoll: pale ruff, grey-taupe mask, big dark ears, steel-blue eyes.
const SKINS = {
  cat: { fur: 0xf1ebe0, ruff: 0xfffaf0, mask: 0x7d7371, dark: 0x57504f, paw: 0x6d6462, eye: 0x4f8fc4 },
  dummy: { fur: 0xffc23d, ruff: 0xffc23d, mask: 0xffc23d, dark: 0x23252b, paw: 0x23252b, eye: 0x23252b },
};
function parts(name, k, skin) {
  const c = SKINS[skin], cat = skin === 'cat', side = name.endsWith('L') ? 1 : -1, [w, h, d] = BODY[name][0], f = 'fur';
  const pill = (r, l, colour, at = [0, 0, 0], turn = [0, 0, 0]) => ({ g: ['pill', r, l], m: f, c: colour, at, turn }), orb = (r, colour, at, s = [1, 1, 1], m = f) => ({ g: ['ball', r], m, c: colour, at, scale: s });
  const mark = (at, s = 1, turn = [0, 0, 0]) => ({ g: ['mark'], m: 'mark', c: 0xffffff, at, turn, scale: [s, s, s] });
  if (name === 'hips') return [orb(.165, c.fur, [0, .01, 0], [1.04, .95, .82]), ...cat ? [] : [{ g: ['can', .15, .05], m: 'rubber', c: c.dark, at: [0, .06, 0] }]];
  if (name === 'chest') return [{ g: ['pill', .165, .42], m: f, c: c.fur, at: [0, -.01, 0], scale: [1.08, 1, .82] }, ...cat ? [orb(.15, c.ruff, [0, .13, .035], [1.12, .78, .86]), orb(.105, c.ruff, [0, .05, .075], [.95, 1.25, .62])] : [mark([0, .02, .142], .8)]];
  if (name === 'head') return cat ? [orb(.2, c.fur, [0, 0, 0], [1.06, .92, .94]), orb(.15, c.mask, [0, .015, .075], [1.02, .82, .84]), orb(.085, c.ruff, [0, -.065, .135], [1.15, .78, .8]), orb(.05, c.ruff, [0, .1, .145], [.8, 1.1, .6]),
    orb(.022, 0x9aa0a8, [0, -.03, .206], [1.15, .8, .7], 'gloss'), ...[1, -1].flatMap(s => [orb(.047, 0xffffff, [s * .076, .03, .163], [1.05, 1, .6], 'gloss'), orb(.037, c.eye, [s * .076, .03, .176], [1, 1.05, .55], 'gloss'), orb(.019, 0x101319, [s * .074, .03, .193], [.8, 1.25, .5], 'gloss'), { g: ['ear'], m: f, c: c.dark, at: [s * .125, .175, -.005], turn: [-.1, 0, -s * .36] }, { g: ['ear'], m: f, c: 0xd9b7b0, at: [s * .122, .168, .022], turn: [-.02, 0, -s * .36], scale: [.62, .72, .5] },
      ...[-.12, .1].map(a => ({ g: ['can', .0022, .17], m: 'matte', c: 0xffffff, at: [s * .175, -.05 + a * .1, .15], turn: [0, s * .35, PI / 2 + s * a] }))])]
    : [orb(.185, c.fur, [0, 0, 0], [1, 1.02, .96]), mark([.178, 0, 0], .72, [0, PI / 2, 0]), mark([-.178, 0, 0], .72, [0, -PI / 2, 0]), ...[1, -1].map(s => orb(.026, c.eye, [s * .066, .03, .165], [1, 1.3, .5], 'gloss')), { g: ['can', .19, .022], m: 'rubber', c: c.dark, at: [0, .11, 0] }];
  if (name.startsWith('arm')) return [pill(.062, .3, c.fur, [0, 0, 0], [0, 0, PI / 2]), ...cat ? [] : [orb(.07, c.dark, [-side * .12, 0, 0])]];
  if (name.startsWith('hand')) return [pill(.054, .27, c.fur, [-side * .02, 0, 0], [0, 0, PI / 2]), orb(.074, c.paw, [side * .115, 0, 0], [1.1, .82, 1]), ...cat ? [orb(.022, 0xe2a9a4, [side * .125, -.052, 0], [1.2, .5, 1.2])] : []];
  if (name.startsWith('leg')) return [pill(.08, .38, c.fur), ...cat ? [] : [orb(.085, c.dark, [0, .15, 0])]];
  if (name.startsWith('shin')) return [pill(.064, .36, c.fur), ...cat ? [] : [orb(.07, c.dark, [0, .16, 0])]];
  return [orb(.09, c.paw, [0, .012, .015], [.84, .62, 1.42])];
}

const e_ = new Euler(), rot = (x = 0, y = 0, z = 0) => new Quaternion().setFromEuler(e_.set(x, y, z, 'YXZ')), about = (axis, a) => new Quaternion().setFromAxisAngle(axis, a);
// Arms start sideways. down: 0 straight out, 1 hanging. fwd: how far it reaches to the front
const arm = (side, lift, fwd) => about(Y, -side * fwd).multiply(about(Z, side * lift));
const f = V(), g = V(), up = V(), hx = V(), tmp = V(), tmp2 = V(), qa = new Quaternion(), qb = new Quaternion();

export class Doll {
  /** more: { skin, strength (0 a noodle, 1 normal, 2 a bodybuilder), face: direction it looks } */
  constructor(world, at, { skin = 'cat', strength = 1, face = V(0, 0, 1), tag } = {}) {
    Object.assign(this, { world, skin, strength, face: face.clone(), go: V(), stun: 0, power: 1, phase: Math.random() * 6, air: 0, grounded: true, wet: 0, wants: {}, swing: 0, grips: [], lying: 0, tag, mood: Math.random() * 10, hurt: 0, jumped: 0, by: {}, joints: {} });
    const grp = world.group(NAMES.length, APART), lean = V(0, 1, 0), way = new Quaternion().setFromUnitVectors(lean, world.down(at).lengthSq() > .01 ? world.down(at).normalize().negate() : Y);
    const place = p => p.clone().applyQuaternion(way).add(at);
    NAMES.forEach((n, i) => { const [size, p, mass] = BODY[n]; this.by[n] = world.add({ shape: n === 'head' ? ['ball', .175] : ['box', ...size], at: V(...p).add(at), mass, rub: n.startsWith('foot') ? .9 : n.startsWith('hand') ? .8 : .5, bounce: .1, group: grp, sub: i, sleep: false, damp: .03, dampTurn: .25, parts: parts(n, i, skin), doll: this, limb: n, stuff: 'soft', drag: 1 }); });
    for (const [key, one, two, p, power] of JOINTS) {
      const a = this.by[one], b = this.by[two], q = V(...p).add(at), side = key.endsWith('L') ? 1 : -1; let j;
      if (key.startsWith('elbow')) j = world.hinge(a, b, q, V(0, -side, 0), { min: 0, max: 2.4, motor: [9, 1, power] });
      else if (key.startsWith('knee')) j = world.hinge(a, b, q, X, { min: 0, max: 2.4, motor: [10, 1, power] });
      else if (key.startsWith('ankle')) j = world.hinge(a, b, q, X, { min: -.7, max: .7, motor: [10, 1, power] });
      else if (key.startsWith('arm')) j = world.ball(a, b, q, V(side, 0, 0), Y, { cone: 1.75, turnMin: -1.2, turnMax: 1.2, motor: [7, 1, power] });
      else if (key.startsWith('hip')) j = world.ball(a, b, q, V(0, -1, 0), X, { cone: 1.7, cone2: 1.2, turnMin: -.5, turnMax: .5, motor: [9, 1, power] });
      else j = world.ball(a, b, q, Y, X, { cone: key === 'neck' ? .7 : .55, turnMin: -.7, turnMax: .7, motor: [8, 1, power] });
      j.hinge = /elbow|knee|ankle/.test(key); j.power = power; j.key = key; j.bone = true; this.joints[key] = j;
    }
    // Turn the whole body to its place, now that the joints know each other
    const faceQ = qa.setFromUnitVectors(Z, this.flat(face, Y)).clone(), all = way.multiply(faceQ);
    for (const n of NAMES) { const t = this.by[n]; world.put(t, place(V(...BODY[n][1]).applyQuaternion(faceQ)), all.clone()); }
    this.mass = NAMES.reduce((s, n) => s + BODY[n][2], 0); this.all = NAMES.map(n => this.by[n]); this.tail = skin === 'cat' ? Array.from({ length: 7 }, (_, i) => ({ p: V(0, .8 - i * .05, -.12 - i * .08).add(at), v: V() })) : null; this.tail0 = this.tail?.map(s => s.p.clone());
    this.limp(false, true);
  }
  get p() { return this.by.hips.p; }
  get gone() { return !!this.by.hips.gone; }
  flat(v, n) { const o = V().copy(v).addScaledVector(n, -v.dot(n)); return o.lengthSq() < 1e-6 ? V(0, 0, 1).addScaledVector(n, -n.z).normalize() : o.normalize(); }
  limp(on, force) {
    if (this.isLimp === on && !force) return; this.isLimp = on; const J = jolt(), st = on ? J.EMotorState_Velocity : J.EMotorState_Position;
    for (const j of Object.values(this.joints)) { if (j.gone) continue; if (j.hinge) j.c.SetMotorState(st); else { j.c.SetSwingMotorState(st); j.c.SetTwistMotorState(st); } }
    this.setPower(on ? .035 : this.power);
  }
  setPower(k) { if (Math.abs((this.k ?? -1) - k) < .01) return; this.k = k; for (const j of Object.values(this.joints)) { if (j.gone) continue; const most = j.power * k, set = m => { m.mMinTorqueLimit = -most; m.mMaxTorqueLimit = most; }; if (j.hinge) set(j.c.GetMotorSettings()); else { set(j.c.GetSwingMotorSettings()); set(j.c.GetTwistMotorSettings()); } } }
  knock(secs) { if (this.stun <= 0) this.onKnock?.(secs); this.stun = Math.max(this.stun, secs); this.letGo(); }
  held(on) { this.inHand = on; if (on) this.stun = Math.max(this.stun, 0); else this.air = Math.max(this.air, .3); }
  pose(key, q) { const j = this.joints[key]; if (!j || j.gone) return; if (j.hinge) j.c.SetTargetAngle(q); else j.c.SetTargetOrientationBS(jq(q)); }

  /** Hold on to whatever the hands touch, until letGo. */
  reach(on) { this.wants.grab = on; if (!on) this.letGo(); }
  letGo() { for (const j of this.grips) { const o = j.a === this.by.handL || j.a === this.by.handR ? j.b : j.a; this.world.unjoin(j); if (this.wants.throw_ && o && !o.fixed && !o.gone) { this.world.kick(o, tmp.copy(this.face).multiplyScalar(6).addScaledVector(up.copy(this.world.down(o.com)).normalize(), -3.4).multiplyScalar(Math.min(o.mass, 14))); } } this.grips.length = 0; }
  tryGrip() {
    for (const n of ['handL', 'handR']) {
      const h = this.by[n]; if (this.grips.some(j => !j.gone && (j.a === h || j.b === h))) continue; const side = n === 'handL' ? 1 : -1, tip = this.world.worldPoint(h, tmp.set(side * .1, 0, 0), V());
      for (const dir of [this.face, V(side, 0, 0).applyQuaternion(h.q), this.world.down(tip).normalize()]) { const hit = this.world.ray(tip, dir.clone().multiplyScalar(.2), this.all); if (!hit || hit.t.soft) continue; this.grips.push(this.world.pin(h, hit.t, tip.lerp(hit.at, .5), { grip: true })); this.onGrip?.(hit.t); break; }
    }
    this.grips = this.grips.filter(j => !j.gone);
  }
  jump() { if (this.stun > 0) return; if (this.grounded || this.wet > .3 || this.grips.length) this.wants.jump = .12; }
  punch() { if (this.stun > 0 || this.swing > .1) return; this.swing = .34; this.hand = this.hand === 'R' ? 'L' : 'R'; }

  update(dt) {
    const w = this.world, B = this.by, hips = B.hips, chest = B.chest, down = w.down(hips.com, g), G = down.length(); up.copy(down).multiplyScalar(G > .01 ? -1 / G : 0); if (G <= .3) up.set(0, 1, 0).applyQuaternion(chest.q);
    this.mood += dt; this.hurt = Math.max(0, this.hurt - dt);
    // A hard knock on the head or body puts it out for a moment
    const headHit = B.head.hit, bodyHit = Math.max(chest.hit, hips.hit), hold = this.inHand ? 3 : 1, tough = .55 + this.strength * .45;
    if (w.t - (this.since ??= w.t) > .4 && !this.jumped && (headHit > 5.2 * hold * tough || bodyHit > 4.6 * hold * tough)) { this.knock(clamp(.7 + (headHit + bodyHit) * .07, .8, 2.6)); this.hurt = 1; }
    for (const t of this.all) if (t.blasted) { this.knock(1.4 + Math.min(1.6, t.blasted * .1)); t.blasted = 0; }
    // What is under it
    const reach = TALL + .55, hit = G > .3 ? w.ray(hips.com, tmp.copy(up).multiplyScalar(-reach), this.all) : null, high = hit ? hit.far * reach : 9; this.jumped = Math.max(0, this.jumped - dt);
    const ground = hit && !(hit.t.soft && hit.t.light), wasUp = !this.grounded; this.grounded = !!ground && high < TALL + .16 && !this.jumped; this.under = this.grounded ? hit.t : null; this.high = high;
    this.air = this.grounded ? 0 : this.air + dt; if (this.grounded && wasUp) this.onLand?.(clamp(-hips.v0.dot(up), 0, 12));
    const tilt = up.dot(tmp.set(0, 1, 0).applyQuaternion(chest.q)); if (tilt < .35 && this.grounded && !this.inHand) this.lying += dt; else this.lying = 0;
    const out = this.stun > 0 || this.flop || this.strength < .06; if (this.stun > 0) this.stun -= dt;
    // Strength comes back over a second, which is what getting up looks like
    this.power = out ? 0 : Math.min(1, this.power + dt * (this.air > .4 ? 2.5 : 1.15)); this.limp(out); if (out) { this.go.set(0, 0, 0); this.wants.jump = 0; this.after(dt); return; }
    const s = clamp(this.strength, .12, 2.5), k = this.power; this.setPower(Math.max(.12, k) * Math.min(s, 1.6));

    // ---------- the pose ----------
    const vel = tmp2.copy(hips.v); if (this.under && !this.under.fixed) vel.sub(w.speedAt(this.under, hit.at, V())); const flatV = V().copy(vel).addScaledVector(up, -vel.dot(up)), speed = flatV.length(), wantsGo = this.go.lengthSq() > .01, swim = this.wet > .55;
    if (wantsGo) { const to = this.flat(this.go, up); this.face.lerp(to, Math.min(1, dt * 9)); if (this.face.lengthSq() < .05) this.face.set(-to.z, to.y, to.x); } else if (this.look && !swim) { const to = tmp.copy(this.look).sub(hips.p); to.addScaledVector(up, -to.dot(up)); if (to.lengthSq() > .3) this.face.lerp(to.normalize(), Math.min(1, dt * 2.5)); }
    this.face.copy(this.flat(this.face, up)); const side = hx.copy(up).cross(this.face), ahead = flatV.dot(this.face), across = flatV.dot(side);
    const pace = clamp(speed, 0, 6), walking = this.grounded && pace > .35; this.phase += dt * (walking ? 5 + pace * 2.1 : swim ? 6 : 1.6);
    const S = Math.sin(this.phase), C = Math.cos(this.phase), way = ahead < -.2 ? -1 : 1, crouch = (1 - k) * 1.1 + (this.wants.jump > 0 ? .6 : 0), P = {};
    if (swim) { P.hipL = rot(-.25 + S * .5); P.hipR = rot(-.25 - S * .5); P.kneeL = .5 + .3 * C; P.kneeR = .5 - .3 * C; P.ankleL = P.ankleR = .5; P.armL = arm(1, -.1 + C * .5, .5 + S * .7); P.armR = arm(-1, -.1 - C * .5, .5 - S * .7); P.elbowL = .5 + S * .4; P.elbowR = .5 - S * .4; P.chest = rot(.12); P.neck = rot(-.3); }
    else if (!this.grounded && this.air > .28 && !this.grips.length) {   // in the air: spread out like a skydiver, wriggle in your hand
      const q = this.inHand ? Math.sin(this.mood * 13) : Math.sin(this.mood * 5) * .4, wide = Math.min(1, (this.air - .28) * 2);
      P.hipL = rot(-.3 + q * .45, 0, .45 * wide); P.hipR = rot(-.3 - q * .45, 0, -.45 * wide); P.kneeL = .8 + q * .4; P.kneeR = .8 - q * .4; P.ankleL = P.ankleR = .3; P.armL = arm(1, .3 * wide + q * .35, .15); P.armR = arm(-1, .3 * wide - q * .35, .15); P.elbowL = P.elbowR = .5 + q * .3; P.chest = rot(-.18); P.neck = rot(-.25);
    } else {
      const amp = walking ? clamp(.28 + pace * .13, 0, .95) : 0, lift = walking ? .5 + pace * .16 : 0, breath = Math.sin(this.mood * 1.9) * .03;
      P.hipL = rot(-S * amp * way - crouch * .9 - (walking ? .12 : 0), 0, walking ? 0 : .06); P.hipR = rot(S * amp * way - crouch * .9 - (walking ? .12 : 0), 0, walking ? 0 : -.06); P.kneeL = Math.max(0, C * way) * lift + .06 + crouch * 1.6; P.kneeR = Math.max(0, -C * way) * lift + .06 + crouch * 1.6; P.ankleL = P.ankleR = -crouch * .6;
      const a = walking ? amp * .9 : 0; P.armL = arm(1, -1.28 + breath, .15).premultiply(rot(S * a)); P.armR = arm(-1, -1.28 + breath, .15).premultiply(rot(-S * a)); P.elbowL = P.elbowR = walking ? .5 + pace * .14 : .22; P.chest = rot(.04 + (walking ? clamp(ahead * .035, -.1, .22) : breath), S * a * .18); P.neck = rot(-.04 - (walking ? .1 : 0), this.glance || 0);
      const wobble = !walking && tilt < .93 ? 1 : 0; if (wobble) { P.armL = arm(1, -.2 + Math.sin(this.mood * 15) * .5, .1); P.armR = arm(-1, -.2 - Math.sin(this.mood * 15) * .5, .1); }
    }
    if (this.wants.grab) { const l = this.lift || 0; P.armL = arm(1, l, 1.42); P.armR = arm(-1, l, 1.42); P.elbowL = P.elbowR = this.grips.length ? .35 : .08; this.tryGrip(); }
    if (this.swing > 0) { this.swing -= dt; const h = this.hand, sd = h === 'L' ? 1 : -1, back = this.swing > .24; P['arm' + h] = arm(sd, .02, back ? .5 : 1.52); P['elbow' + h] = back ? 1.9 : 0; P.chest = rot(.05, back ? sd * .4 : -sd * .5); if (!back && !this.struck) { this.struck = true; const b = this.by['hand' + h]; w.kick(b, V().copy(this.face).multiplyScalar(17 * Math.sqrt(s)).addScaledVector(up, 3)); w.kick(chest, V().copy(this.face).multiplyScalar(18)); const t = w.ray(V().copy(chest.com), V().copy(this.face).multiplyScalar(.95), this.all); if (t && !t.t.fixed) { w.kick(t.t, V().copy(this.face).multiplyScalar(5.5).addScaledVector(up, 2.2).multiplyScalar(Math.min(t.t.mass, 16) * s), t.at); if (t.t.doll) t.t.doll.knock(1.2); this.onPunch?.(t.t, t.at); } } if (this.swing <= 0) this.struck = false; }
    for (const key in P) this.pose(key, P[key]);

    // ---------- balance ----------
    const M = this.mass;
    if (this.grounded) {
      const want = TALL + .015 - crouch * .24 - (walking ? .015 + Math.abs(C) * .02 : 0), rise = clamp((want - high) * 130 - vel.dot(up) * 17, -G * .75, G * 2.4), lift = M * (G + rise) * k * Math.min(1, s * 1.4) * .86;
      f.copy(up).multiplyScalar(lift); w.push(hips, V().copy(f).multiplyScalar(.6)); w.push(chest, V().copy(f).multiplyScalar(.4)); if (!hit.t.fixed && !hit.t.soft) w.pushWake(hit.t, V().copy(f).negate(), hit.at);
    } else if (G <= .3) { /* floating in space: only the muscles */ }
    // Walking is a push against the ground, no better than its grip
    const top = this.fast ? 5.6 : 3.7, move = V().copy(this.go); move.addScaledVector(up, -move.dot(up)); if (move.length() > 1) move.normalize(); move.multiplyScalar(swim ? 2.3 : top * clamp(.55 + s * .45, .3, 1.35));
    if (this.grounded || swim || this.grips.length || wantsGo) { const hold2 = this.grounded ? 9 : swim ? 3 : 2.2, most = M * (this.grounded ? 11 * Math.min(1, (this.slip ?? 1)) : swim ? 6 : 5) * k; f.copy(move).sub(flatV).multiplyScalar(M * hold2); if (!wantsGo && !this.grounded) f.multiplyScalar(swim ? .4 : 0); if (f.length() > most) f.setLength(most); w.push(hips, V().copy(f).multiplyScalar(.65)); w.push(chest, V().copy(f).multiplyScalar(.35)); if (this.grounded && !hit.t.fixed && !hit.t.soft) w.push(hit.t, f.negate(), hit.at); }
    if (swim && G > .3) w.push(chest, V().copy(up).multiplyScalar(M * G * .16 + (this.wants.jump > 0 ? M * 9 : 0)));
    if (this.grips.length && this.wants.jump > 0) w.push(chest, V().copy(up).multiplyScalar(M * G * 2.2));
    // Stand upright and face the way it wants
    const strong = this.inHand ? .06 : this.grounded ? 1 : swim ? .45 : this.air > .3 ? .1 : .5;
    if (G > .3) for (const [t, q, inert] of [[hips, 1, 1.5], [chest, .9, 2.2]]) {
      const lean = V().copy(up).addScaledVector(this.face, this.grounded && walking ? clamp(ahead * .02, -.05, .12) : swim ? .35 : 0).normalize(), my = V(0, 1, 0).applyQuaternion(t.q), mz = V(0, 0, 1).applyQuaternion(t.q), err = V().copy(my).cross(lean); if (my.dot(lean) < 0) err.normalize();
      const turn = V().copy(mz).addScaledVector(up, -mz.dot(up)).normalize().cross(this.face).dot(up), facing = mz.dot(this.face) < 0 ? Math.sign(turn || 1) : turn;
      f.copy(err).multiplyScalar(150 * q).addScaledVector(up, facing * 70).multiplyScalar(inert * strong * k * Math.min(s, 1.5)).addScaledVector(t.w, -6.5 * strong * k); if (f.length() > 420) f.setLength(420); w.twist(t, f);
    }
    if (this.wants.jump > 0) { this.wants.jump -= dt; if (this.wants.jump <= 0 && this.grounded) { const v = 4.7 * Math.sqrt(clamp(s, .4, 1.8)) * Math.sqrt(clamp(G / 9.81, .12, 1.3)); for (const t of this.all) w.kick(t, V().copy(up).multiplyScalar(v * t.mass)); if (!hit.t.fixed && !hit.t.soft) w.kick(hit.t, V().copy(up).multiplyScalar(-v * M * .8), hit.at); this.jumped = .22; this.grounded = false; this.onJump?.(); } }
    this.after(dt);
  }
  /** The tail is only for looks: a little chain that trails behind. */
  after(dt) {
    if (!this.tail) return; const w = this.world, hips = this.by.hips, root = w.worldPoint(hips, tmp.set(0, -.02, -.13), V()), back = V(0, .25, -1).applyQuaternion(hips.q).normalize(), down = w.down(hips.com, V()), curl = this.isLimp ? 0 : 1; let last = root;
    this.tail.forEach((s, i) => { this.tail0[i].copy(s.p); s.v.addScaledVector(down, dt * (curl ? .25 : 1)); if (curl) { const to = V().copy(last).addScaledVector(back, .09).addScaledVector(up, i * .016).addScaledVector(hx, Math.sin(this.mood * 2.3 - i * .6) * .02 * i / 2); s.v.addScaledVector(to.sub(s.p), dt * 190); } s.v.multiplyScalar(1 - dt * 9); const old = s.p.clone(); s.p.addScaledVector(s.v, dt); const d = s.p.clone().sub(last), l = d.length() || 1; s.p.copy(last).addScaledVector(d, .09 / l); s.v.copy(s.p).sub(old).divideScalar(dt); if (s.v.length() > 30) s.v.setLength(30); last = s.p; });
  }
  moveTo(at) { const by = at.clone().sub(this.by.hips.p).addScaledVector(Y, TALL); for (const t of this.all) { this.world.put(t, t.p.clone().add(by)); this.world.setV(t, V(), V()); } this.tail?.forEach(s => s.p.add(by)); this.lost = false; this.stun = 0; this.since = this.world.t; }
  remove() { this.letGo(); for (const t of [...this.all]) this.world.remove(t); }
}
