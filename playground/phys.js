// The physics of Ragdoll Playground: a thin layer over Jolt (vendor/jolt.js). Everything in a world is a "thing":
// one body with its size, weight and the shapes it is drawn with. No page and no drawing in here, so tests run it in Node.
import Jolt from '/vendor/jolt.js?v=20261230020032';
import { Vector3, Quaternion, Euler } from '/vendor/three.js?v=20261230020032';

export const STEP = 1 / 60;
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export { V, clamp };
let J = null, v1, v2, v3, v4, r1, r2, q1;
const tv = V(), tw = V(), tq = new Quaternion();
export const jolt = () => J;

/** Loads the engine once. where: the address of jolt.wasm. */
export async function load(where) {
  if (J) return J;
  J = await Jolt({ locateFile: () => where });
  v1 = new J.Vec3(0, 0, 0); v2 = new J.Vec3(0, 0, 0); v3 = new J.Vec3(0, 0, 0); v4 = new J.Vec3(0, 0, 0); r1 = new J.RVec3(0, 0, 0); r2 = new J.RVec3(0, 0, 0); q1 = new J.Quat(0, 0, 0, 1);
  return J;
}
const a = v => (v1.Set(v.x, v.y, v.z), v1), b = v => (v2.Set(v.x, v.y, v.z), v2), c = v => (v3.Set(v.x, v.y, v.z), v3), d = v => (v4.Set(v.x, v.y, v.z), v4);
const ra = v => (r1.Set(v.x, v.y, v.z), r1), rb = v => (r2.Set(v.x, v.y, v.z), r2), qa = q => (q1.Set(q.x, q.y, q.z, q.w), q1);
const out = (v, j) => v.set(j.GetX(), j.GetY(), j.GetZ()), outq = (q, j) => q.set(j.GetX(), j.GetY(), j.GetZ(), j.GetW());
export const turn = r => Array.isArray(r) ? new Quaternion().setFromEuler(new Euler(...r)) : r || new Quaternion();

/** Shapes, all with full sizes: ['box', w, h, d], ['ball', r], ['can', r, h], ['pill', r, h], ['hull', points], ['mesh', points, triangles], ['many', [[shape, at, turn], ...]], ['low', shape, how far its weight is moved] */
function shapeSettings(s) {
  const [kind, x, y, z] = s;
  if (kind === 'box') return new J.BoxShapeSettings(a(V(x / 2, y / 2, z / 2)), Math.min(x, y, z) * .1);
  if (kind === 'ball') return new J.SphereShapeSettings(x);
  if (kind === 'can') return new J.CylinderShapeSettings(y / 2, x, Math.min(x, y) * .08);
  if (kind === 'pill') return new J.CapsuleShapeSettings(Math.max(.001, y / 2 - x), x);
  if (kind === 'hull') { const h = new J.ConvexHullShapeSettings(); for (const p of x) h.mPoints.push_back(a(V(...p))); h.mMaxConvexRadius = .02; return h; }
  if (kind === 'low') return new J.OffsetCenterOfMassShapeSettings(d(V(...y)), shapeSettings(x));
  if (kind === 'many') { const m = new J.StaticCompoundShapeSettings(); for (const [part, at, r] of x) { const sub = shapeSettings(part); m.AddShapeShapeSettings(b(V(...at)), qa(turn(r)), sub, 0); } return m; }
  if (kind === 'mesh') {
    const list = new J.TriangleList(), t = new J.Triangle(), n = y.length / 3; list.resize(n);
    for (let i = 0; i < n; i++) { const tri = list.at(i); for (let k = 0; k < 3; k++) { const f = tri.get_mV(k), o = y[i * 3 + k] * 3; f.x = x[o]; f.y = x[o + 1]; f.z = x[o + 2]; } }
    J.destroy(t); const m = new J.MeshShapeSettings(list); J.destroy(list); return m;
  }
  throw new Error('shape ' + kind);
}
function makeShape(s) { const set = shapeSettings(s), made = set.Create(); if (made.HasError()) throw new Error(made.GetError().c_str()); const shape = made.Get(); shape.AddRef(); made.Clear(); return shape; }

let nextGroup = 1;
export class World {
  constructor() {
    const set = new J.JoltSettings(), pairs = new J.ObjectLayerPairFilterTable(2), broad = new J.BroadPhaseLayerInterfaceTable(2, 2), l0 = new J.BroadPhaseLayer(0), l1 = new J.BroadPhaseLayer(1);
    pairs.EnableCollision(0, 1); pairs.EnableCollision(1, 1); broad.MapObjectToBroadPhaseLayer(0, l0); broad.MapObjectToBroadPhaseLayer(1, l1); J.destroy(l0); J.destroy(l1);
    set.mObjectLayerPairFilter = pairs; set.mBroadPhaseLayerInterface = broad; set.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(broad, 2, pairs, 2);
    set.mMaxBodies = 3000; set.mMaxBodyPairs = 12000; set.mMaxContactConstraints = 6000;
    this.jolt = new J.JoltInterface(set); J.destroy(set);
    this.sys = this.jolt.GetPhysicsSystem(); this.bi = this.sys.GetBodyInterface();
    this.things = []; this.byId = new Map(); this.joints = []; this.g = V(0, -9.81, 0); this.t = 0; this.shapes = new Map(); this.before = []; this.after = []; this.hits = []; this.pull = null;   // pull(p, out): gravity that differs from place to place
    this.ray_ = new J.RRayCast(); this.raySet = new J.RayCastSettings(); this.rayHit = new J.CastRayClosestHitCollisionCollector(); this.anyLayer = new J.ObjectLayerFilter(); this.anyBroad = new J.BroadPhaseLayerFilter(); this.anyShape = new J.ShapeFilter(); this.skip = new J.IgnoreMultipleBodiesFilter();
    this.gravity(9.81);
  }
  gravity(g) { this.g.set(0, -g, 0); this.sys.SetGravity(a(this.pull ? V() : this.g)); this.wake(); }
  /** Which way is down at p, and how strong. */
  down(p, to = V()) { return this.pull ? this.pull(p, to.set(0, 0, 0)) : to.copy(this.g); }

  /** s: { shape, at, turn, fixed, moved (by hand, not by forces), mass or density, rub, bounce, group, sub, v, spin, sleep, fast, parts, ...anything else stays on the thing } */
  add(s) {
    const { shape, at = V(), turn: r, fixed, moved, mass, density = 400, rub = .6, bounce = .15, group, sub = 0, v, spin, sleep = true, fast, damp = .02, dampTurn = .05, ...rest } = s;
    const key = shape[0] === 'mesh' ? null : JSON.stringify(shape); let sh = key && this.shapes.get(key);
    if (!sh) { sh = makeShape(shape); if (key) this.shapes.set(key, sh); }
    const p = Array.isArray(at) ? V(...at) : at.clone(), q = turn(r).clone(), still = fixed && !moved;
    const set = new J.BodyCreationSettings(sh, ra(p), qa(q), still ? J.EMotionType_Static : moved ? J.EMotionType_Kinematic : J.EMotionType_Dynamic, still ? 0 : 1);
    set.mFriction = rub; set.mRestitution = bounce; set.mLinearDamping = damp; set.mAngularDamping = dampTurn; set.mAllowSleeping = sleep; set.mMaxAngularVelocity = 60; if (fast) set.mMotionQuality = J.EMotionQuality_LinearCast;
    const vol = still ? 0 : sh.GetVolume(), m = mass ?? vol * density;
    if (!still && !moved) { set.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia; set.mMassPropertiesOverride.mMass = m; }
    if (group) { const g = new J.CollisionGroup(group.filter, group.id, sub); set.mCollisionGroup = g; J.destroy(g); }
    const body = this.bi.CreateBody(set); J.destroy(set); body.SetUserData(0); this.bi.AddBody(body.GetID(), J.EActivation_Activate);
    const box = sh.GetLocalBounds(), lo = box.mMin, hi = box.mMax, size = V(hi.GetX() - lo.GetX(), hi.GetY() - lo.GetY(), hi.GetZ() - lo.GetZ());
    const t = { body, id: body.GetID().GetIndexAndSequenceNumber(), fixed: !!(fixed || moved), moved: !!moved, soft: false, mass: m, vol, size, p, q, p0: p.clone(), q0: q.clone(), v: V(), w: V(), v0: V(), com: p.clone(), hit: 0, awake: !still, born: this.t, group, ...rest };
    if (v) { t.v.copy(v); body.SetLinearVelocity(a(v)); } if (spin) { t.w.copy(spin); body.SetAngularVelocity(a(spin)); } t.v0.copy(t.v);
    this.things.push(t); this.byId.set(t.id, t); return t;
  }
  remove(t) {
    if (t.gone) return; t.gone = true;
    for (const j of this.joints.filter(j => j.a === t || j.b === t)) this.unjoin(j);
    t.onGone?.();
    this.things.splice(this.things.indexOf(t), 1); this.byId.delete(t.id); const id = t.body.GetID(); this.bi.RemoveBody(id); this.bi.DestroyBody(id); t.body = null;
  }
  /** Kept until the world ends: Jolt frees a filter when its last body goes, and the hand uses its one again and again. Bodies of one group don't touch each other where `apart` says so: [[0, 1], ...] by sub number. */
  group(n, apart) { const filter = new J.GroupFilterTable(n); for (const [x, y] of apart) filter.DisableCollision(x, y); filter.AddRef(); (this.filters ||= []).push(filter); return { filter, id: nextGroup++ }; }

  // ---------- joints ----------
  join(set, one, two, more = {}) {
    const cons = set.Create(one ? one.body : J.Body.prototype.sFixedToWorld ? J.Body.prototype.sFixedToWorld() : this.jolt.sGetFixedToWorldBody(), two.body), j = { a: one, b: two, c: J.castObject(cons, more.as || J.TwoBodyConstraint), ...more };
    this.sys.AddConstraint(cons); J.destroy(set); this.joints.push(j); this.wakeOne(two); if (one) this.wakeOne(one); return j;
  }
  unjoin(j) { const i = this.joints.indexOf(j); if (i < 0) return; this.joints.splice(i, 1); this.sys.RemoveConstraint(j.c); j.gone = true; j.onGone?.(); for (const t of [j.a, j.b]) if (t?.body) this.wakeOne(t); }
  pin(one, two, at, more) { const s = new J.PointConstraintSettings(); s.mPoint1 = s.mPoint2 = ra(at); return this.join(s, one, two, more); }
  weld(one, two, more) { const s = new J.FixedConstraintSettings(); s.mAutoDetectPoint = true; return this.join(s, one, two, more); }
  /** A rope from a point on one (or the world) to a point on two. */
  rope(one, two, from, to, length, more = {}) { const s = new J.DistanceConstraintSettings(); s.mPoint1 = ra(from); s.mPoint2 = rb(to); s.mMinDistance = more.stiff ? length : 0; s.mMaxDistance = length; if (more.hz) { s.mLimitsSpringSettings.mFrequency = more.hz; s.mLimitsSpringSettings.mDamping = more.damp ?? .4; } return this.join(s, one, two, { rope: true, l1: one ? this.local(one, from) : from.clone(), l2: this.local(two, to), length, as: J.DistanceConstraint, ...more }); }
  hinge(one, two, at, axis, { min = -Math.PI, max = Math.PI, motor, ...more } = {}) {
    const s = new J.HingeConstraintSettings(), n = Math.abs(axis.y) > .9 ? V(1, 0, 0) : V(0, 1, 0).cross(axis).normalize(); s.mPoint1 = s.mPoint2 = ra(at); s.mHingeAxis1 = s.mHingeAxis2 = a(axis); s.mNormalAxis1 = s.mNormalAxis2 = b(n); s.mLimitsMin = min; s.mLimitsMax = max; if (motor) motorOf(s.mMotorSettings, motor); return this.join(s, one, two, { as: J.HingeConstraint, ...more });
  }
  /** Shoulder, hip, neck: swings in a cone and twists. twist: the direction of the bone, side: any direction across it. */
  ball(one, two, at, twist, side, { cone = 1, cone2 = cone, turnMin = -.5, turnMax = .5, motor, ...more }) {
    const s = new J.SwingTwistConstraintSettings(); s.mPosition1 = s.mPosition2 = ra(at); s.mTwistAxis1 = s.mTwistAxis2 = a(twist); s.mPlaneAxis1 = s.mPlaneAxis2 = b(side); s.mNormalHalfConeAngle = cone; s.mPlaneHalfConeAngle = cone2; s.mTwistMinAngle = turnMin; s.mTwistMaxAngle = turnMax; motorOf(s.mSwingMotorSettings, motor); motorOf(s.mTwistMotorSettings, motor); return this.join(s, one, two, { as: J.SwingTwistConstraint, ...more });
  }

  // ---------- pushes ----------
  push(t, f, at) { if (at) t.body.AddForce(a(f), ra(at)); else t.body.AddForce(a(f)); }
  pushWake(t, f, at) { if (!t.body.IsActive()) this.wakeOne(t); this.push(t, f, at); }
  twist(t, f) { t.body.AddTorque(a(f)); }
  kick(t, i, at) { if (t.soft) return this.softKick(t, i, at); this.wakeOne(t); if (at) t.body.AddImpulse(a(i), ra(at)); else t.body.AddImpulse(a(i)); }
  setV(t, v, w) { this.wakeOne(t); t.body.SetLinearVelocity(a(v)); t.v.copy(v); t.v0.copy(v); if (w) { t.body.SetAngularVelocity(a(w)); t.w.copy(w); } }
  put(t, p, q = t.q) { this.bi.SetPositionAndRotation(t.body.GetID(), ra(p), qa(q), J.EActivation_Activate); t.com.add(tv.copy(p).sub(t.p)); t.p.copy(p); t.p0.copy(p); if (q !== t.q) t.q.copy(q); t.q0.copy(t.q); }
  moveTo(t, p, q) { this.bi.MoveKinematic(t.body.GetID(), ra(p), qa(q), STEP); }
  wakeOne(t) { if (t.body && !t.fixed) this.bi.ActivateBody(t.body.GetID()); }
  wake() { for (const t of this.things) this.wakeOne(t); }
  float(t, at, up, power, drag, spin, flow, dt) { return t.body.ApplyBuoyancyImpulse(ra(at), a(up), power, drag, spin, b(flow), c(this.g), dt); }
  local(t, p, to = V()) { return to.copy(p).sub(t.p).applyQuaternion(tq.copy(t.q).invert()); }
  worldPoint(t, l, to = V()) { return to.copy(l).applyQuaternion(t.q).add(t.p); }
  /** The same, smoothed between two steps for drawing. */
  drawnPoint(t, l, k, to = V()) { return to.copy(l).applyQuaternion(tq.copy(t.q0).slerp(t.q, k)).add(tw.copy(t.p0).lerp(t.p, k)); }
  speedAt(t, p, to = V()) { return to.copy(t.w).cross(tw.copy(p).sub(t.com)).add(t.v); }

  /** The first thing along a line, or null: { t, at, far }. but: things to look through. */
  ray(from, dir, but) {
    this.ray_.mOrigin = ra(from); this.ray_.mDirection = a(dir); this.skip.Clear(); if (but) for (const t of but) if (t.body) this.skip.IgnoreBody(t.body.GetID());
    this.rayHit.Reset(); this.sys.GetNarrowPhaseQuery().CastRay(this.ray_, this.raySet, this.rayHit, this.anyBroad, this.anyLayer, this.skip, this.anyShape); if (!this.rayHit.HadHit()) return null;
    const h = this.rayHit.mHit, t = this.byId.get(h.mBodyID.GetIndexAndSequenceNumber()); return t ? { t, far: h.mFraction, at: V().copy(dir).multiplyScalar(h.mFraction).add(from) } : null;
  }
  /** Pushes everything away from a point. Returns how many things felt it. */
  blast(at, power, reach) {
    let n = 0;
    for (const t of [...this.things]) {
      if (t.fixed) continue; const away = V().copy(t.com).sub(at), l = away.length(); if (l > reach + Math.max(t.size.x, t.size.y, t.size.z) / 2) continue; n++;
      const k = power * (1 - Math.min(.95, l / reach)); if (l > .01) away.divideScalar(l); away.addScaledVector(tv.copy(this.down(t.com)).normalize(), -.45).normalize();
      if (t.soft) { this.softKick(t, away.multiplyScalar(k * .5), at, true); continue; }
      const speed = Math.min(26, k / Math.pow(Math.max(t.mass, .5), .55)); this.kick(t, away.multiplyScalar(speed * t.mass)); t.body.AddAngularImpulse(a(V(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(speed * t.mass * .12 * Math.max(t.size.x, t.size.y, t.size.z)))); t.blasted = Math.max(t.blasted || 0, speed);
    }
    return n;
  }

  // ---------- your hand: hold a thing by a point and pull ----------
  hold(t, at) {
    if (!t || t.fixed && !t.soft) return null;
    if (t.soft) { const h = this.softHold(t, at); return this.hand = h; }
    // A chain of bodies (a ragdoll, a truck and its trailer) needs the strength of its whole weight
    const all = new Set([t]), queue = [t]; while (queue.length) { const x = queue.pop(); for (const j of this.joints) { const o = j.a === x ? j.b : j.b === x ? j.a : null; if (o && !o.fixed && !all.has(o)) { all.add(o); queue.push(o); } } }
    let m = 0; for (const x of all) m += x.mass;
    const grip = this.add({ shape: ['ball', .02], at, moved: true, hidden: true, sleep: false, group: this.none ||= this.group(1, [[0, 0]]) }); this.bi.SetIsSensor(grip.body.GetID(), true);
    const s = new J.DistanceConstraintSettings(); s.mPoint1 = s.mPoint2 = ra(at); s.mMinDistance = s.mMaxDistance = 0; const sp = s.mLimitsSpringSettings; sp.mMode = J.ESpringMode_StiffnessAndDamping; sp.mStiffness = m * 170; sp.mDamping = m * 17;
    const j = this.join(s, grip, t, { hand: true }); t.held = true; t.doll?.held?.(true);
    return this.hand = { t, grip, j, m, to: at.clone(), l: this.local(t, at) };
  }
  drop() { const h = this.hand; if (!h) return; this.hand = null; if (h.soft) return; h.t.held = false; h.t.doll?.held?.(false); if (h.grip.body) this.remove(h.grip); }

  // ---------- soft things ----------
  /** points: [[x, y, z, fixed?], ...], faces: triangles, tets: for solid jelly. */
  addSoft({ points, faces, tets, at = V(), mass = 10, stretch = 1e-4, bend = 1e-3, squash = 1e-5, pressure = 0, radius = .04, damp = .1, rub = .6, bounce = .3, rounds = 6, ...rest }) {
    const set = new J.SoftBodySharedSettings(), vert = new J.SoftBodySharedSettingsVertex(), each = points.length / mass;
    for (const [x, y, z, stay] of points) { const p = vert.mPosition; p.x = x; p.y = y; p.z = z; vert.mPosition = p; vert.mInvMass = stay ? 0 : each; set.mVertices.push_back(vert); } J.destroy(vert);
    for (const [x, y, z] of faces) { const f = new J.SoftBodySharedSettingsFace(x, y, z, 0); set.AddFace(f); J.destroy(f); }
    const attr = new J.SoftBodySharedSettingsVertexAttributes(); attr.mCompliance = attr.mShearCompliance = stretch; attr.mBendCompliance = bend; set.CreateConstraints(attr, 1, bend < 0 ? J.SoftBodySharedSettings_EBendType_None : J.SoftBodySharedSettings_EBendType_Distance); J.destroy(attr);
    if (tets) { const seen = new Set(faces.flatMap(f => [[f[0], f[1]], [f[1], f[2]], [f[2], f[0]]].map(e => Math.min(...e) * 1e4 + Math.max(...e)))); for (const t of tets) { const v = new J.SoftBodySharedSettingsVolume(...t, squash); set.mVolumeConstraints.push_back(v); J.destroy(v); for (let i = 0; i < 4; i++) for (let k = i + 1; k < 4; k++) { const id = Math.min(t[i], t[k]) * 1e4 + Math.max(t[i], t[k]); if (seen.has(id)) continue; seen.add(id); const e = new J.SoftBodySharedSettingsEdge(t[i], t[k], stretch); set.mEdgeConstraints.push_back(e); J.destroy(e); } } set.CalculateEdgeLengths(); set.CalculateVolumeConstraintVolumes(); }
    set.Optimize();
    const cs = new J.SoftBodyCreationSettings(set, ra(at), qa(new Quaternion()), 1); cs.mPressure = pressure; cs.mVertexRadius = radius; cs.mLinearDamping = damp; cs.mFriction = rub; cs.mRestitution = bounce; cs.mNumIterations = rounds; cs.mFacesDoubleSided = !tets && !pressure; cs.mAllowSleeping = false;
    const body = this.bi.CreateSoftBody(cs); J.destroy(cs); this.bi.AddBody(body.GetID(), J.EActivation_Activate);
    const mp = J.castObject(body.GetMotionProperties(), J.SoftBodyMotionProperties), verts = points.map((_, i) => mp.GetVertex(i)), n = points.length, xs = points.map(p => p[0]), ys = points.map(p => p[1]), zs = points.map(p => p[2]), span = l => Math.max(...l) - Math.min(...l);
    const t = { body, id: body.GetID().GetIndexAndSequenceNumber(), soft: true, fixed: false, mass, vol: 0, size: V(span(xs), span(ys), span(zs)), p: at.clone(), q: new Quaternion(), p0: at.clone(), q0: new Quaternion(), v: V(), w: V(), v0: V(), com: at.clone(), hit: 0, awake: true, born: this.t, mp, verts, n, faces, pts: new Float32Array(n * 3), pts0: new Float32Array(n * 3), still: points.map(p => !!p[3]), ...rest };
    this.readSoft(t); t.pts0.set(t.pts); this.things.push(t); this.byId.set(t.id, t); return t;
  }
  readSoft(t) {
    const o = t.body.GetCenterOfMassPosition(), x = o.GetX(), y = o.GetY(), z = o.GetZ(), F = J.HEAPF32; t.pts0.set(t.pts);
    for (let i = 0; i < t.n; i++) { const at = (t.at ||= t.verts.map(v => J.getPointer(v.mPosition) >> 2))[i]; t.pts[i * 3] = F[at] + x; t.pts[i * 3 + 1] = F[at + 1] + y; t.pts[i * 3 + 2] = F[at + 2] + z; }
    let mx = 0, my = 0, mz = 0; for (let i = 0; i < t.n; i++) { mx += t.pts[i * 3]; my += t.pts[i * 3 + 1]; mz += t.pts[i * 3 + 2]; } t.p0.copy(t.p); t.p.set(mx / t.n, my / t.n, mz / t.n); t.com.copy(t.p); t.v0.copy(t.v); t.v.copy(t.p).sub(t.p0).divideScalar(STEP);
  }
  softNear(t, at) { let best = 0, least = Infinity; for (let i = 0; i < t.n; i++) { const l = (t.pts[i * 3] - at.x) ** 2 + (t.pts[i * 3 + 1] - at.y) ** 2 + (t.pts[i * 3 + 2] - at.z) ** 2; if (l < least && !t.still[i]) { least = l; best = i; } } return best; }
  softHold(t, at) { const near = this.softNear(t, at), o = V(t.pts[near * 3], t.pts[near * 3 + 1], t.pts[near * 3 + 2]), some = []; const reach = Math.max(.12, Math.max(t.size.x, t.size.y, t.size.z) * .2); for (let i = 0; i < t.n; i++) { const p = V(t.pts[i * 3], t.pts[i * 3 + 1], t.pts[i * 3 + 2]); if (!t.still[i] && p.distanceTo(o) < reach) some.push([i, p.sub(at)]); } return { soft: true, t, some, to: at.clone(), l: V() }; }
  softKick(t, i, at, all) { this.wakeOne(t); for (let k = 0; k < t.n; k++) { if (t.still[k]) continue; const f = all ? 1 : Math.max(0, 1 - Math.hypot(t.pts[k * 3] - at.x, t.pts[k * 3 + 1] - at.y, t.pts[k * 3 + 2] - at.z) / .8); if (!f) continue; const v = t.verts[k].mVelocity; t.verts[k].mVelocity = a(V(v.GetX() + i.x * f, v.GetY() + i.y * f, v.GetZ() + i.z * f)); } }

  // ---------- one step ----------
  step() {
    const h = this.hand; if (h && h.t.gone) this.drop();
    if (this.hand) { const h = this.hand; if (h.soft) { this.wakeOne(h.t); for (const [i, off] of h.some) { const o = i * 3; tv.set(h.to.x + off.x - h.t.pts[o], h.to.y + off.y - h.t.pts[o + 1], h.to.z + off.z - h.t.pts[o + 2]).multiplyScalar(14); if (tv.length() > 14) tv.setLength(14); h.t.verts[i].mVelocity = a(tv); } } else { tv.copy(h.to).sub(h.grip.p); const far = tv.length(), most = 26 * STEP; if (far > most) tv.multiplyScalar(most / far); this.moveTo(h.grip, tv.add(h.grip.p), h.grip.q); this.wakeOne(h.t); } }
    if (this.pull) for (const t of this.things) { if (t.fixed || !t.awake) continue; this.pull(t.com, tv.set(0, 0, 0)); if (t.soft) { for (const v of t.verts) { const o = v.mVelocity; v.mVelocity = a(tw.set(o.GetX(), o.GetY(), o.GetZ()).addScaledVector(tv, STEP)); } } else this.push(t, tv.multiplyScalar(t.mass)); }
    for (const f of this.before) f(STEP);
    this.jolt.Step(STEP, 1); this.t += STEP; this.hits.length = 0;
    for (const t of this.things) {
      if (t.soft) { this.readSoft(t); continue; }
      if (t.fixed && !t.moved) continue;
      const on = t.body.IsActive(); if (!on && !t.awake) continue;
      t.p0.copy(t.p); t.q0.copy(t.q); t.v0.copy(t.v); out(t.p, t.body.GetPosition()); outq(t.q, t.body.GetRotation()); out(t.v, t.body.GetLinearVelocity()); out(t.w, t.body.GetAngularVelocity()); out(t.com, t.body.GetCenterOfMassPosition());
      if (!on) { t.p0.copy(t.p); t.q0.copy(t.q); } t.awake = on; t.hit = tv.copy(t.v).sub(t.v0).addScaledVector(this.down(t.com, tw), -STEP).length(); if (t.hit > .9 && !t.moved) this.hits.push(t);
    }
    for (const f of this.after) f(STEP);
    for (const t of [...this.things]) if (!t.fixed && (t.p.y < -40 || t.p.lengthSq() > 9e4 || !Number.isFinite(t.p.x))) { if (t.doll) t.doll.lost = true; else if (t.keep) t.keep(t); else this.remove(t); }
  }
  end() {
    this.drop(); for (const j of [...this.joints]) this.unjoin(j); this.before.length = this.after.length = 0;
    this.closing?.(); for (const t of [...this.things]) this.remove(t);
    for (const s of this.shapes.values()) s.Release(); this.shapes.clear(); for (const f of this.filters || []) f.Release(); this.filters = [];
    for (const o of [this.ray_, this.raySet, this.rayHit, this.anyLayer, this.anyBroad, this.anyShape, this.skip, this.jolt]) J.destroy(o); this.ended = true;
  }
}
/** motor: [how quick in Hz, how damped, most torque] */
function motorOf(m, [hz, damp, most]) { m.mSpringSettings.mFrequency = hz; m.mSpringSettings.mDamping = damp; m.mMinTorqueLimit = -most; m.mMaxTorqueLimit = most; }
export const setMotor = motorOf;
export const jq = q => qa(q), jv = v => d(v);
