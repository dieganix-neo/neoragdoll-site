// Trucks with an engine, gears, springs on every wheel and tyres that slip. Jolt works out the wheels; this file has the
// sizes, what each one looks like, and how your buttons become throttle, brake and steering.
import { V, clamp, STEP, jolt, jv } from '/playground/phys.js?v=20261230020032';
import { box, can, ball } from '/playground/toys.js?v=20261230020032';
import { Quaternion } from '/vendor/three.js?v=20261230020032';

const PI = Math.PI, p1 = V(), p2 = V();
// axles: [how far forward, steers, driven]. bed: [inside width, length, middle, height of its floor]
export const KINDS = {
  truck: { name: 'Big truck', w: 2.3, len: 6.6, r: .52, tyre: .34, axles: [[2.25, 1, 0], [-1.15, 0, 1], [-2.3, 0, 1]], mass: 4300, torque: 1500, hz: 1.7, drop: [.25, .62], steer: .6, bed: [2.02, 3.9, -1.2, .62], c: 0xff5a2a },
  monster: { name: 'Monster truck', w: 1.9, len: 4.2, r: .98, tyre: .74, axles: [[1.55, 1, 1], [-1.55, -.5, 1]], mass: 2600, torque: 1150, hz: 1.35, drop: [.35, 1.05], steer: .55, bed: [1.5, 1.5, -1.25, .5], up: .55, wide: .55, c: 0x7b3ff2 },
  pickup: { name: 'Pickup', w: 1.95, len: 4.7, r: .42, tyre: .28, axles: [[1.45, 1, 1], [-1.4, 0, 1]], mass: 1650, torque: 480, hz: 1.9, drop: [.2, .5], steer: .62, bed: [1.66, 1.75, -1.3, .42], c: 0x12a5a0 },
};
function look(k, kind) {
  const { w, len, c, bed } = k, [bw, bl, bz, bh] = bed, front = len / 2, cabBack = bz + bl / 2 + .12, cab = front - cabBack, dark = 0x23262f, l = [box(w * .5, .24, len - .3, dark, 'metal', [0, -.02, 0])];
  const cabH = kind === 'truck' ? 1.72 : 1.02, floor = kind === 'truck' ? .12 : .08, hood = kind === 'truck' ? 0 : cab * .42, cl = cab - hood;
  l.push({ g: ['box', w, cabH * (kind === 'truck' ? .56 : .52), cl, .12], m: 'gloss', c, at: [0, floor + cabH * .28, cabBack + cl / 2] }, { g: ['box', w * .93, cabH * .5, cl * .86, .14], m: 'gloss', c, at: [0, floor + cabH * .75, cabBack + cl * .44] });
  const gy = floor + cabH * .75; l.push(box(w * .8, cabH * .33, .04, 0x1b2b3a, 'gloss', [0, gy, cabBack + cl * .87]), ...[1, -1].map(s => box(.04, cabH * .3, cl * .52, 0x1b2b3a, 'gloss', [s * w * .462, gy, cabBack + cl * .5])));
  if (hood) l.push({ g: ['box', w * .96, .44, hood + .1, .1], m: 'gloss', c, at: [0, floor + .24, front - hood / 2] });
  const nose = front + .01; l.push(box(w * .62, .2, .05, dark, 'metal', [0, floor + .2, nose]), box(w * 1.02, .18, .16, 0xc9ced8, 'metal', [0, floor - .06, nose]), ...[1, -1].flatMap(s => [ball(.105, 0xfff3c4, 'glow', [s * w * .39, floor + .2, nose], [1, 1, .4]), box(.24, .1, .05, 0xff2d2d, 'glow', [s * w * .38, bh - .1, -len / 2 - .01])]));
  if (kind === 'truck') l.push(...[1, -1].map(s => can(.075, 1.5, 0xd5dae3, 'metal', [s * (w / 2 - .12), 1.55, cabBack - .06])), ...[-.7, -.35, 0, .35, .7].map(x => ball(.05, 0xffb52e, 'glow', [x, floor + cabH + .02, cabBack + cl * .7])));
  if (kind === 'monster') l.push(...[1, -1].map(s => can(.05, 1, 0xd5dae3, 'metal', [s * .6, .75, cabBack - .1])), can(.05, 1.25, 0xd5dae3, 'metal', [0, 1.25, cabBack - .1], [0, 0, PI / 2]), ...[-.45, -.15, .15, .45].map(x => ball(.1, 0xfff3c4, 'glow', [x, 1.38, cabBack - .06], [1, 1, .5])));
  const wood = kind === 'truck', side = (sw, sh, sd, at) => box(sw, sh, sd, wood ? 0xd59a55 : c, wood ? 'wood' : 'gloss', at), H = wood ? .55 : .42; l.push(side(bw + .14, .1, bl + .14, [0, bh - .05, bz]), side(.08, H, bl + .14, [bw / 2 + .04, bh + H / 2, bz]), side(.08, H, bl + .14, [-bw / 2 - .04, bh + H / 2, bz]), side(bw, H, .08, [0, bh + H / 2, bz + bl / 2 + .04]), side(bw, H, .08, [0, bh + H / 2, bz - bl / 2 - .04]));
  if (wood) for (const z of [-1.5, -.5, .5, 1.5]) for (const s of [1, -1]) l.push(box(.1, H + .16, .1, 0x3a3f4b, 'metal', [s * (bw / 2 + .06), bh + H / 2 - .06, bz + z * 1.15]));
  const shapes = [[['box', w, .5, len], [0, .2, 0]], [['box', w * .95, cabH * .6, cl * .9], [0, floor + cabH * .68, cabBack + cl * .45]], [['box', .08, H, bl], [bw / 2 + .05, bh + H / 2, bz]], [['box', .08, H, bl], [-bw / 2 - .05, bh + H / 2, bz]], [['box', bw, H, .1], [0, bh + H / 2, bz - bl / 2 - .05]], [['box', bw, H, .1], [0, bh + H / 2, bz + bl / 2 + .05]]];
  shapes[0] = [['box', w, bh + .1, len], [0, (bh - .1) / 2, 0]]; return { l, shapes };
}
const wheelParts = (r, w) => [{ g: ['tyre', r, w], m: 'rubber', c: 0x1c1e24 }, { g: ['rim', r * .6, w * 1.02], m: 'metal', c: 0xd9dee8 }];

export class Truck {
  constructor(stage, at, kind = 'truck', yaw = 0) {
    this.stage = stage; this.kind = kind; const k = this.k = KINDS[kind], w = stage.w, J = jolt(), { l, shapes } = look(k, kind); this.q0 = new Quaternion().setFromAxisAngle(V(0, 1, 0), yaw); this.home = at.clone();
    this.body = w.add({ shape: ['low', ['many', shapes], [0, -(kind === 'monster' ? 1.1 : .8), 0]], at, turn: this.q0, mass: k.mass, rub: .4, bounce: .05, sleep: false, stuff: 'metal', floats: 1.1, parts: l, truck: this, drag: .25, damp: .02 });
    this.make(this.body, k, true); this.gas = 0; this.turn = 0; this.stuck = 0; this.trailer = null;
  }
  make(body, k, engine) {
    const w = this.stage.w, J = jolt(), set = new J.VehicleConstraintSettings(), wheels = [], y = -.08 - (k.up || 0) * .2;
    for (const [z, steer, drive] of k.axles) for (const s of [1, -1]) {
      const u = new J.WheelSettingsWV(); u.mPosition = jv(V(s * (k.w / 2 - k.tyre * .35 + (k.wide || 0)), y, z)); u.mRadius = k.r; u.mWidth = k.tyre; u.mSuspensionMinLength = k.drop[0] * .5; u.mSuspensionMaxLength = k.drop[1]; u.mSuspensionSpring.mFrequency = k.hz; u.mSuspensionSpring.mDamping = .55; u.mMaxSteerAngle = k.steer * steer; u.mMaxBrakeTorque = k.mass * 2.4; u.mMaxHandBrakeTorque = z < 0 ? k.mass * 4 : 0; u.mInertia = k.r * k.r * 30;
      const lat = u.mLateralFriction; lat.Clear(); lat.AddPoint(0, 0); lat.AddPoint(4, 1.35); lat.AddPoint(22, 1.05); u.mLateralFriction = lat; const lon = u.mLongitudinalFriction; lon.Clear(); lon.AddPoint(0, 0); lon.AddPoint(.07, 1.45); lon.AddPoint(.25, 1.1); u.mLongitudinalFriction = lon;
      set.mWheels.push_back(u); wheels.push({ p: V(), q: new Quaternion(), p0: V(), q0: new Quaternion(), parts: wheelParts(k.r, k.tyre), s, drive });
    }
    const ctl = new J.WheeledVehicleControllerSettings(); set.mController = ctl;
    if (engine) { ctl.mEngine.mMaxTorque = k.torque; ctl.mEngine.mMinRPM = 700; ctl.mEngine.mMaxRPM = 4200; ctl.mTransmission.mShiftUpRPM = 3300; ctl.mTransmission.mShiftDownRPM = 1500; ctl.mTransmission.mClutchStrength = 40; const on = k.axles.map((a, i) => a[2] ? i : -1).filter(i => i >= 0); for (const i of on) { const d = new J.VehicleDifferentialSettings(); d.mLeftWheel = i * 2; d.mRightWheel = i * 2 + 1; d.mEngineTorqueRatio = 1 / on.length; d.mDifferentialRatio = 4.6 * k.r / .5; ctl.mDifferentials.push_back(d); J.destroy(d); } }
    // No anti-roll bars: Jolt's shook these trucks onto their sides on the smallest bump. update() steadies them instead
    const c = new J.VehicleConstraint(body.body, set), test = new J.VehicleCollisionTesterCastCylinder(1, .1); c.SetVehicleCollisionTester(test); J.destroy(set); w.sys.AddConstraint(c); const listen = new J.VehicleConstraintStepListener(c); w.sys.AddStepListener(listen);
    const j = { a: body, b: null, c, bone: true, onGone: () => { w.sys.RemoveStepListener(listen); this.stage.ghosts = this.stage.ghosts.filter(g => !wheels.includes(g)); } }; w.joints.push(j); this.stage.ghosts.push(...wheels);
    const car = { c, wheels, ctl: J.castObject(c.GetController(), J.WheeledVehicleController), body }; this.read(car, true); if (engine) this.car = car; else this.car2 = car; return car;
  }
  hitch() {
    const s = this.stage, k = { w: 2.3, len: 5.6, r: .46, tyre: .32, axles: [[-1.3, 0, 0], [-2.3, 0, 0]], mass: 900, hz: 1.8, drop: [.2, .55], steer: 0 }, back = V(0, .1, -this.k.len / 2 - .55), at = s.w.worldPoint(this.body, V(0, .12, -this.k.len / 2 - .95 - k.len / 2)), H = .5;
    const parts = [box(2.3, .14, 5.6, 0xd59a55, 'wood', [0, .5, 0]), box(.9, .2, 5.4, 0x23262f, 'metal', [0, .34, 0]), box(.14, .12, 1.2, 0x23262f, 'metal', [0, .12, 3.2]), box(.2, .5, .2, 0x23262f, 'metal', [0, .3, 2.7]), ...[1, -1].map(x => box(.09, H, 5.6, 0xd59a55, 'wood', [x * 1.11, .57 + H / 2, 0])), box(2.2, H, .09, 0xd59a55, 'wood', [0, .57 + H / 2, 2.75]), box(2.2, H, .09, 0xd59a55, 'wood', [0, .57 + H / 2, -2.75]), ...[1, -1].map(x => box(.24, .1, .05, 0xff2d2d, 'glow', [x * .9, .45, -2.82]))];
    const t = s.w.add({ shape: ['low', ['many', [[['box', 2.3, .3, 5.6], [0, .42, 0]], [['box', .09, H, 5.6], [1.11, .57 + H / 2, 0]], [['box', .09, H, 5.6], [-1.11, .57 + H / 2, 0]], [['box', 2.1, H, .09], [0, .57 + H / 2, 2.75]], [['box', 2.1, H, .09], [0, .57 + H / 2, -2.75]]]], [0, -.35, 0]], at, turn: this.body.q, mass: k.mass, sleep: false, rub: .4, stuff: 'wood', floats: 2, parts, drag: .2, trailer: true });
    this.make(t, k, false); s.w.pin(this.body, t, s.w.worldPoint(this.body, back), { bone: true }); this.trailer = t; return t;
  }
  read(car, first) {
    const J = jolt(), right = this.r_ ||= new J.Vec3(1, 0, 0), up = this.u_ ||= new J.Vec3(0, 1, 0);
    car.wheels.forEach((w, i) => { w.p0.copy(w.p); w.q0.copy(w.q); const m = car.c.GetWheelWorldTransform(i, right, up), t = m.GetTranslation(); w.p.set(t.GetX(), t.GetY(), t.GetZ()); const q = m.GetQuaternion(); w.q.set(q.GetX(), q.GetY(), q.GetZ(), q.GetW()); if (first) { w.p0.copy(w.p); w.q0.copy(w.q); } w.on = car.c.GetWheel(i).HasContact(); });
  }
  /** drive: { gas -1..1, turn -1..1, brake } */
  update(drive) {
    const w = this.stage.w, b = this.body, fwd = p1.set(0, 0, 1).applyQuaternion(b.q), v = b.v.dot(fwd), want = drive.gas; this.speed = v; let gas = want, brake = 0; if (want && Math.sign(want) !== Math.sign(v) && Math.abs(v) > 1.2) { gas = 0; brake = Math.abs(want); } if (!want) brake = Math.abs(v) < .6 ? 1 : .04;
    this.turn += clamp(drive.turn * clamp(1.15 - Math.abs(v) * .028, .32, 1) - this.turn, -STEP * 3.4, STEP * 3.4); if (want || drive.turn) w.wakeOne(b);
    this.car.ctl.SetDriverInput(gas, this.turn, brake, drive.brake ? 1 : 0); this.rpm = this.car.ctl.GetEngine().GetCurrentRPM(); this.gas = Math.abs(gas);
    this.wheelsOn = this.car.wheels.filter(x => x.on).length; const slip = Math.abs(b.v.dot(p2.set(1, 0, 0).applyQuaternion(b.q))); this.skid = this.wheelsOn ? clamp((slip - 1.6) / 5 + (drive.brake && Math.abs(v) > 3 ? .5 : 0), 0, 1) : 0;
    const up = p2.set(0, 1, 0).applyQuaternion(b.q).y; this.stuck = up < .35 && b.v.lengthSq() < 2 ? this.stuck + STEP : 0; if (this.stuck > 1.6) { this.flip(); this.stuck = 0; }
    // A helping hand against tipping over: it leans in bends, but only a real bump or a hard slide puts it on its side
    if (this.wheelsOn && up > .3) { const u = V(0, 1, 0).applyQuaternion(b.q), f = V(0, 0, 1).applyQuaternion(b.q), roll = u.clone().cross(V(0, 1, 0)).dot(f), M = this.k.mass * this.k.w; w.twist(b, f.multiplyScalar(roll * M * 9 - b.w.dot(f) * M * 1.1)); }
    if (this.wheelsOn === 0 && this.k.r > .9) w.twist(b, p2.set(want * 9000, 0, 0).applyQuaternion(b.q));   // a monster truck leans in the air with the gas
  }
  after() {
    // A wheel that lands on a log or a barrel can be thrown sky high by its spring: never faster up than a real bounce
    const b = this.body, most = Math.max(2.2, b.v0.y + 1.1); if (b.v.y > most && !b.held) { b.v.y = most; this.stage.w.setV(b, b.v, b.w.clampLength(0, 6)); } else if (b.w.lengthSq() > 64) this.stage.w.setV(b, b.v, b.w.clampLength(0, 8));
    this.read(this.car); if (this.car2 && !this.trailer.gone) this.read(this.car2); }
  /** Back on its wheels */
  flip() { const w = this.stage.w, b = this.body, f = V(0, 0, 1).applyQuaternion(b.q); f.y = 0; const q = new Quaternion().setFromUnitVectors(V(0, 0, 1), f.lengthSq() > .01 ? f.normalize() : V(0, 0, 1)); w.put(b, b.p.clone().add(V(0, 1.6 + this.k.r * .4, 0)), q); w.setV(b, V(), V()); this.stage.say('flip', { at: b.p }); }
  onBoard(list) { const inBed = (t, body, bw, bl, bz, bh) => { const l = this.stage.w.local(body, t.com, V()); return Math.abs(l.x) < bw / 2 + .1 && Math.abs(l.z - bz) < bl / 2 + .1 && l.y > bh - .1 && l.y < bh + 2.4; }; return list.filter(t => !t.gone && (inBed(t, this.body, ...this.k.bed) || this.trailer && !this.trailer.gone && inBed(t, this.trailer, 2.2, 5.5, 0, .57))).length; }
}

/** A small motor boat for the water. */
export class Boat {
  constructor(stage, at) {
    this.stage = stage; this.home = at.clone(); const w = stage.w, c = 0xff3b4e, hull = [[-.62, .42, -1.5], [.62, .42, -1.5], [-.42, -.2, -1.5], [.42, -.2, -1.5], [-.66, .42, .5], [.66, .42, .5], [0, -.22, .7], [-.3, -.2, .5], [.3, -.2, .5], [0, .52, 1.85]];
    this.body = w.add({ shape: ['low', ['many', [[['hull', hull.map(p => [p[0], Math.min(p[1], .12), p[2]])], [0, 0, 0]], [['box', .1, .36, 2.2], [.62, .3, -.4]], [['box', .1, .36, 2.2], [-.62, .3, -.4]], [['box', 1.2, .36, .1], [0, .3, -1.48]], [['hull', [[-.6, .12, .7], [.6, .12, .7], [-.6, .5, .7], [.6, .5, .7], [0, .55, 1.85], [0, .3, 1.6]]], [0, 0, 0]]]], [0, -.25, 0]], at, mass: 130, floats: 2.7, waterDrag: .13, waterSpin: .35, bounce: .2, sleep: false, stuff: 'wood', drag: .3, boat: true, parts: [{ g: ['boat'], m: 'gloss', c: 0xffffff }, { g: ['lid'], m: 'lid', c: 0xffffff }, box(1.1, .06, .34, 0xc98f4e, 'wood', [0, .3, -.35]), box(1.0, .06, .3, 0xc98f4e, 'wood', [0, .3, .45]), { g: ['box', .3, .42, .26, .06], m: 'gloss', c: 0x23262f, at: [0, .56, -1.56] }, can(.04, .8, 0x8a93a5, 'metal', [0, .05, -1.62])] });
  }
  update(d) { const w = this.stage.w, b = this.body, up = V(0, 1, 0).applyQuaternion(b.q), f = V(0, 0, 1).applyQuaternion(b.q); this.gas = Math.abs(d.gas); this.speed = b.v.dot(f); if ((b.wet || 0) > .05 && up.y > .1) { f.y *= .3; w.push(b, f.multiplyScalar(d.gas * (d.gas > 0 ? 1700 : 800)), w.worldPoint(b, V(0, -.3, -1.0))); w.twist(b, V(0, -d.turn * 330 * clamp(.5 + Math.abs(this.speed) * .2, 0, 1.4), 0)); const side = V(1, 0, 0).applyQuaternion(b.q); w.push(b, side.multiplyScalar(-b.v.dot(side) * 190)); } if (up.y < .2) { this.over = (this.over || 0) + STEP; if (this.over > 2.2) { w.put(b, b.p.clone().add(V(0, 1, 0)), new Quaternion()); w.setV(b, V(), V()); this.over = 0; } } else this.over = 0; }
  flip() { this.over = 9; }
}
