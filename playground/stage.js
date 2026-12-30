// One world with everything in it: the things, the dolls, the air and the water, and what the toys do.
// It draws nothing. What happens is called out with say(), and the page answers with sounds and sparks.
import { World, V, clamp, STEP, jolt } from '/playground/phys.js?v=20261230020032';
import { Doll } from '/playground/doll.js?v=20261230020032';
import { Air } from '/playground/air.js?v=20261230020032';
import { TOYS, box, can, ball, along } from '/playground/toys.js?v=20261230020032';
import { Quaternion } from '/vendor/three.js?v=20261230020032';

const PI = Math.PI, UP = V(0, 1, 0), p1 = V(), p2 = V();
export class Stage {
  constructor(say = () => {}) {
    this.w = new World(); this.say = say; this.air = new Air(); this.water = null; this.dolls = []; this.toys = []; this.ghosts = []; this.ropes = []; this.hero = null; this.run = []; this.strength = 1; this.slip = 1; this.timers = []; this.done = {}; this.kills = 0;
    this.w.before.push(() => this.before()); this.w.after.push(() => this.after());
  }
  later(secs, f) { this.timers.push({ at: this.w.t + secs, f }); }
  addDoll(at, skin = 'cat', more = {}) {
    if (this.dolls.length > 9) { const old = this.dolls.find(d => d !== this.hero?.doll && !d.inHand); if (old) this.removeDoll(old); }
    const d = new Doll(this.w, at.clone().addScaledVector(this.w.down(at).normalize(), more.standing ? 0 : -.8), { skin, strength: this.strength, ...more }); this.dolls.push(d); this.toys.push(d); d.home = at.clone();
    d.onKnock = () => this.say('knock', { at: d.by.head.p, d }); d.onLand = v => v > 2.5 && this.say('land', { at: d.p, v }); d.onPunch = (t, at) => this.say('punch', { at, t, d }); d.onJump = () => this.say('jump', { at: d.p }); d.onGrip = t => this.say('grip', { at: d.p, t }); return d;
  }
  removeDoll(d) { d.remove(); this.dolls.splice(this.dolls.indexOf(d), 1); const i = this.toys.indexOf(d); if (i >= 0) this.toys.splice(i, 1); if (this.hero?.doll === d) this.hero = null; }

  /** A toy from the box. on: the thing under the finger, hit: where. */
  toy(id, at, on, hit) {
    const t = TOYS[id].make(this, at, on, hit); if (!t) return null; if (!(t instanceof Doll)) this.toys.push(t);
    const loose = this.toys.filter(x => !(x instanceof Doll)); if (loose.length > 90) this.drop(loose[0]);
    this.say('spawn', { at, id }); return t instanceof Doll ? t.by.chest : t;
  }
  drop(t) { const i = this.toys.indexOf(t); if (i >= 0) this.toys.splice(i, 1); if (!t.gone) this.w.remove(t); }
  /** Everything that was taken out of the toy box goes back in it */
  tidy() { for (const t of [...this.toys]) { if (t instanceof Doll) { if (t !== this.hero?.doll && !t.stays) this.removeDoll(t); } else if (!t.stays) this.drop(t); } for (const t of [...this.w.things]) if (t.shard) this.w.remove(t); }

  // ---------- toys that do something ----------
  topOf(t, at) { return hitTop(t, at); }
  balloon(at, on, hit, c = 0xff3b4e, long = 1.5) {
    const tie = on && (!on.fixed || on.soft) && !on.soft ? hit : null, p = (tie || at).clone(); if (tie) p.y += long + .4;
    const b = this.w.add({ shape: ['ball', .34], at: p, mass: .25, damp: .3, dampTurn: 2, bounce: .6, round: true, drag: .6, lift: 128, floats: 60, stuff: 'rubber', pops: true, parts: [{ g: ['ball', .34], m: 'gloss', c, scale: [1, 1.16, 1] }, { g: ['cone', .05, .08], m: 'gloss', c, at: [0, -.41, 0] }] });
    const low = V(0, -.42, 0);
    if (tie) this.w.rope(on, b, tie, this.w.worldPoint(b, low), long, { thin: .008, colour: 0xf4f0e6 }); else { const tag = this.w.add({ shape: ['ball', .05], at: p.clone().add(V(0, -.42 - long * .7, 0)), mass: .5, round: true, parts: [ball(.05, 0xf4f0e6)], stuff: 'soft' }); this.w.rope(tag, b, tag.p, this.w.worldPoint(b, low), long * .7, { thin: .008, colour: 0xf4f0e6 }); b.onGone = () => tag.gone || this.later(0, () => tag.gone || this.w.remove(tag)); b.lift = 9.81 * .75 + 1.5; }
    return b;
  }
  rocket(at, on, hit) {
    const q = new Quaternion(), p = (hit || at).clone(); if (on && !on.soft && hit) { const out = p1.copy(hit).sub(on.com); out.y *= .3; if (out.lengthSq() < .01) out.set(0, 0, -1); p.addScaledVector(out.normalize(), .17); }
    const r = this.w.add({ shape: ['can', .13, .8], at: p, turn: q, mass: 3, drag: .4, stuff: 'metal', floats: 1.4, burn: 4.2, rocket: true, parts: [can(.13, .62, 0xf5f5f0, 'gloss'), { g: ['cone', .13, .28], m: 'gloss', c: 0xff3b30, at: [0, .45, 0] }, can(.135, .1, 0xff3b30, 'gloss', [0, .1, 0]), can(.09, .1, 0x3a3f4b, 'metal', [0, -.35, 0]), ...[0, 1, 2].map(i => ({ g: ['box', .02, .24, .16], m: 'gloss', c: 0xff3b30, at: [Math.sin(i * 2.094) * .18, -.24, Math.cos(i * 2.094) * .18], turn: [0, i * 2.094, 0] }))] });
    if (on && !on.soft && !on.fixed && hit) this.w.weld(on, r); this.say('fizz', { t: r }); return r;
  }
  chute(at, on, hit) {
    const tie = on && !on.fixed && !on.soft ? hit : null, base = (tie || at).clone(), top = base.clone().add(V(0, 1.75, 0)), n = 8, hull = [[0, .42, 0]]; for (let i = 0; i < n; i++) { const a = i / n * PI * 2; hull.push([Math.cos(a) * .95, 0, Math.sin(a) * .95], [Math.cos(a) * .6, .33, Math.sin(a) * .6]); }
    const c = this.w.add({ shape: ['hull', hull], at: top, mass: 1.6, drag: 7, damp: .1, dampTurn: 2.5, floats: 2, centre: V(0, .3, 0), stuff: 'soft', canopy: true, parts: [{ g: ['canopy', 1.02], m: 'cloth', c: 0xffffff }] });
    const load = tie ? on : this.w.add({ shape: ['box', .4, .4, .4], at: base, mass: 6, stuff: 'wood', floats: 2, parts: [box(.4, .4, .4, 0xd9a05b, 'wood'), box(.41, .08, .41, 0xff3b4e, 'matte')] });
    for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2 + PI / 4, e = top.clone().add(V(Math.cos(a) * .9, .02, Math.sin(a) * .9)); this.w.rope(load, c, tie || base, e, e.distanceTo(tie || base), { thin: .007, colour: 0xf4f0e6 }); }
    if (!tie) c.onGone = () => this.later(0, () => load.gone || this.w.remove(load)); return c;
  }
  boom(at, power = 230, reach = 6, but) { if (but && !but.gone) this.drop(but); this.w.blast(at, power * (this.blastPower ?? 1), reach * Math.sqrt(this.blastPower ?? 1)); this.air.gust(at, V(0, 6, 0), reach); if (this.water?.inside(at.x, at.z) && at.y < this.water.level + 2) this.water.poke(at.x, at.z, 1.7, -1.5); this.say('boom', { at, power: power * (this.blastPower ?? 1) }); }
  glass(at, w = 1.7, h = 1.7, turn, tint = 0xbfe8f5) { const t = this.w.add({ shape: ['box', w, h, .06], at, turn, mass: 9, floats: .5, stuff: 'glass', fragile: 5, rub: .4, wide: w, tall: h, parts: [box(w, h, .06, tint, 'glass')] }); t.onBreak = () => this.shatter(t); return t; }
  shatter(t) {
    const { wide: w, tall: h } = t, N = 3, pt = (i, k) => [(i / N - .5) * w + (i % N ? Math.sin(i * 7.1 + k * 3.7) * w * .1 : 0), (k / N - .5) * h + (k % N ? Math.cos(i * 5.3 + k * 9.1) * h * .1 : 0)]; this.say('glass', { at: t.com.clone() }); const q = t.q.clone(), p = t.p.clone(), v = t.v.clone(), spin = t.w.clone(); this.drop(t);
    for (let i = 0; i < N; i++) for (let k = 0; k < N; k++) for (const tri of (i + k) % 2 ? [[[i, k], [i + 1, k], [i, k + 1]], [[i + 1, k], [i + 1, k + 1], [i, k + 1]]] : [[[i, k], [i + 1, k], [i + 1, k + 1]], [[i, k], [i + 1, k + 1], [i, k + 1]]]) {
      const c2 = tri.map(c => pt(...c)), cx = (c2[0][0] + c2[1][0] + c2[2][0]) / 3, cy = (c2[0][1] + c2[1][1] + c2[2][1]) / 3, flat = c2.map(([x, y]) => [(x - cx) * .97, (y - cy) * .97]).map(a => a.map(n => +n.toFixed(3))), mid = V(cx, cy, 0).applyQuaternion(q);
      this.w.add({ shape: ['hull', flat.flatMap(([x, y]) => [[x, y, .025], [x, y, -.025]])], at: mid.clone().add(p), turn: q, mass: .7, v: v.clone().multiplyScalar(.7).add(mid.multiplyScalar(1.2)).add(V((Math.random() - .5) * 2, Math.random() * 2, (Math.random() - .5) * 2)), spin: spin.clone().add(V(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3)), stuff: 'glass', floats: .5, shard: true, dies: this.w.t + 9 + Math.random() * 4, parts: [{ g: ['prism', flat.map(a => a.join()).join(' '), .05], m: 'glass', c: 0xbfe8f5 }] });
    }
  }
  trampoline(at, fixed = false) {
    const legs = [0, 1, 2, 3, 4, 5].map(i => can(.035, .34, 0x6f7890, 'metal', [Math.cos(i * PI / 3) * 1.05, -.13, Math.sin(i * PI / 3) * 1.05]));
    return this.w.add({ shape: ['can', 1.12, .42], at, fixed, mass: 60, rub: 1, floats: 1.6, bounce: 0, stuff: 'rubber', springy: true, parts: [{ g: ['ring', 1.06, .085], m: 'gloss', c: 0x2f8cff, at: [0, .16, 0] }, can(1.0, .03, 0x20242f, 'rubber', [0, .17, 0]), ...legs] });
  }
  fan(at, dir = V(0, 0, 1), more = {}) {
    const t = this.w.add({ shape: ['many', [[['can', .72, .34], [0, .15, 0], [PI / 2, 0, 0]], [['box', 1.0, .12, .7], [0, -.68, 0]]]], at, turn: new Quaternion().setFromUnitVectors(V(0, 0, 1), dir), mass: 55, rub: 1, floats: .6, stuff: 'metal', fan: true, parts: [{ g: ['ring', .7, .07], m: 'gloss', c: 0xffc52e, at: [0, .15, .13], turn: [PI / 2, 0, 0] }, { g: ['ring', .7, .07], m: 'gloss', c: 0xffc52e, at: [0, .15, -.13], turn: [PI / 2, 0, 0] }, { g: ['tube', .72, .28], m: 'gloss', c: 0xffb300, at: [0, .15, 0], turn: [PI / 2, 0, 0] }, can(.12, .3, 0x30343f, 'metal', [0, .15, 0], [PI / 2, 0, 0]), box(1, .12, .7, 0x30343f, 'metal', [0, -.68, 0]), box(.14, .3, .14, 0x30343f, 'metal', [0, -.55, 0]), ...[0, 1, 2, 3].map(i => ({ g: ['box', .2, 1.16, .025], m: 'gloss', c: 0xffffff, at: [0, .15, 0], turn: [0, .5, i * PI / 4], blade: true }))], ...more });
    t.source = { at: V(), dir: V(0, 0, 1), reach: 11, wide: .8, speed: 17 }; this.air.sources.push(t.source); t.onGone = () => this.air.sources.splice(this.air.sources.indexOf(t.source), 1); return t;
  }
  paperPlane(at, v = null, dir = null) {
    const c = [0x9fd2ff, 0xfff3b0, 0xbfe6ff, 0xffc9d8][at.lengthSq() ? Math.random() * 4 | 0 : 0], q = dir && new Quaternion().setFromUnitVectors(V(0, 0, 1), dir.clone().normalize());
    return this.w.add({ shape: ['hull', [[0, -.09, .5], [0, .03, .5], [.36, .05, -.34], [-.36, .05, -.34], [0, -.11, -.34]]], at, turn: q, v, mass: .22, damp: .01, dampTurn: 1.4, drag: 1.3, sleek: .12, wing: 1.5, floats: 3, centre: V(0, .02, -.07), stuff: 'soft', paper: true, parts: [{ g: ['dart'], m: 'paper', c }] });
  }
  jelly(at, size = .95, c = 0xff4f7b, more = {}) {
    const [A, B, D] = more.n || [4, 4, 4], points = [], faces = [], tets = [], id = (x, y, z) => (x * B + y) * D + z;
    for (let x = 0; x < A; x++) for (let y = 0; y < B; y++) for (let z = 0; z < D; z++) { const f = (i, n) => (i / (n - 1) - .5), q = [f(x, A), f(y, B), f(z, D)], far = Math.hypot(...q), edge = Math.max(...q.map(Math.abs)), k = far > 0 ? 1 - .22 * (far / edge - 1) : 1; points.push(q.map((a, i) => a * size * k * (more.scale?.[i] ?? 1))); }
    for (let x = 0; x < A - 1; x++) for (let y = 0; y < B - 1; y++) for (let z = 0; z < D - 1; z++) { const c = [id(x, y, z), id(x + 1, y, z), id(x, y + 1, z), id(x + 1, y + 1, z), id(x, y, z + 1), id(x + 1, y, z + 1), id(x, y + 1, z + 1), id(x + 1, y + 1, z + 1)]; for (const t of (x + y + z) % 2 ? [[1, 0, 3, 5], [2, 3, 0, 6], [4, 5, 6, 0], [7, 6, 5, 3], [0, 3, 6, 5]] : [[0, 1, 2, 4], [3, 2, 1, 7], [5, 4, 7, 1], [6, 7, 4, 2], [1, 2, 4, 7]]) tets.push(t.map(i => c[i])); }
    // The skin: triangles that belong to one tet only, wound to face outwards
    const seen = new Map(); for (const t of tets) for (const [i, k, l, o] of [[0, 1, 2, 3], [0, 1, 3, 2], [0, 2, 3, 1], [1, 2, 3, 0]]) { const f = [t[i], t[k], t[l]], key = [...f].sort((a, b) => a - b).join(); if (seen.has(key)) seen.set(key, null); else seen.set(key, [f, t[o]]); }
    for (const e of seen.values()) { if (!e) continue; const [f, inside] = e, [a, b, d] = f.map(i => V(...points[i])), nrm = b.clone().sub(a).cross(d.clone().sub(a)); if (nrm.dot(V(...points[inside]).sub(a)) > 0) f.reverse(); faces.push(f); }
    for (const t of tets) { const [a, b, c2, d] = t.map(i => V(...points[i])); if (b.sub(a).cross(c2.sub(a)).dot(d.sub(a)) < 0) [t[0], t[1]] = [t[1], t[0]]; }
    return this.w.addSoft({ points, faces, tets, at, mass: more.mass ?? 12 * size ** 3, stretch: more.soft ?? 9e-5, squash: 1e-6, bend: -1, radius: more.thick ?? .07, damp: .12, rub: .55, bounce: .5, floats: 1.7, stuff: 'jelly', look: 'jelly', c, rounds: 5, sail: .02 });
  }
  /** A sheet of cloth between two corners, some points nailed down. stay(i, k): is this point nailed */
  cloth(at, w, d, { nx = 14, nz = 14, stay = () => false, stand = false, c = 0x2f8cff, mass = 5, stretch = 2e-5, look = 'cloth', ...more } = {}) {
    const points = [], faces = [], id = (i, k) => k * nx + i; for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const x = (i / (nx - 1) - .5) * w, y = (k / (nz - 1) - .5) * d; points.push([x, stand ? -y : 0, stand ? 0 : y, stay(i, k, nx, nz)]); }
    for (let k = 0; k < nz - 1; k++) for (let i = 0; i < nx - 1; i++) { const a = id(i, k), b = id(i + 1, k), e = id(i, k + 1), f = id(i + 1, k + 1); if ((i + k) % 2) faces.push([a, e, b], [b, e, f]); else faces.push([a, e, f], [a, f, b]); }
    return this.w.addSoft({ points, faces, at, mass, stretch, bend: 1e-2, radius: .11, damp: .15, look, c, light: true, stuff: 'soft', ...more });
  }

  // ---------- every step ----------
  before() {
    const w = this.w; if (this.timers.length) for (const t of this.timers.filter(t => t.at <= w.t)) { this.timers.splice(this.timers.indexOf(t), 1); t.f(); }
    // Heavy things press a dent into a jelly and are pushed back up: its thin skin alone could not carry an anvil
    for (const j of w.things) { if (j.look !== 'jelly') continue; let top = -1e9, low = 1e9; for (let i = 1; i < j.pts.length; i += 3) { const y = j.pts[i]; if (y > top) top = y; if (y < low) low = y; } for (const t of w.things) { if (t.fixed || t.soft || t.doll || t.mass < 30 || t.held || t.truck || Math.abs(t.com.x - j.p.x) > j.size.x * .47 || Math.abs(t.com.z - j.p.z) > j.size.z * .47) continue; const deep = top - (t.com.y - t.size.y * .5), full = Math.max(.3, (top - low) * .36); if (deep < 0 || t.com.y < low + .1) continue; const f = w.down(t.com, p1).multiplyScalar(-t.mass * Math.min(6, (deep / full) ** 2)); w.push(t, f); w.push(t, p1.copy(t.v).multiplyScalar(-t.mass * 1.6)); } }
    for (const t of w.things) {
      if (t.fan && t.source) { t.source.at.copy(w.worldPoint(t, p1.set(0, .15, .1))); t.source.dir.set(0, 0, 1).applyQuaternion(t.q); t.spun = (t.spun || 0) + STEP * 24; }
      if (t.rocket && t.burn > 0) { t.burn -= STEP; w.pushWake(t, p1.set(0, 1, 0).applyQuaternion(t.q).multiplyScalar(760 * clamp(1.05 - t.v.length() / 26, 0, 1))); this.say('flame', { t }); if (t.burn <= 0) this.later(1.5, () => t.gone || this.drop(t)); }
      if (t.fuse > 0) { t.fuse -= STEP; this.say('spark', { t }); if (t.fuse <= 0) this.later(0, () => t.gone || this.boom(t.com.clone(), 230, 6, t)); }
      if (t.wing && t.awake) { const sp = p1.set(0, 0, 1).applyQuaternion(t.q).dot(t.v); if (sp > 1) { w.twist(t, p2.set(-1, 0, 0).applyQuaternion(t.q).multiplyScalar(Math.min(sp * sp, 200) * .00155)); const right = p2.set(1, 0, 0).applyQuaternion(t.q); w.twist(t, p1.set(0, 0, 1).applyQuaternion(t.q).multiplyScalar(-right.y * .12)); } }
    }
    this.water?.step(w); this.air.step(w);
    for (const d of this.dolls) { d.slip = this.slip; if (d.strength !== this.strength) d.strength = this.strength; d.wet = this.water ? Math.max(d.by.chest.wet || 0, (d.by.hips.wet || 0) * .8) : 0; d.update(STEP); }
    for (const f of this.run) f(STEP);
  }
  after() {
    const w = this.w, pads = w.things.filter(t => t.springy);
    for (const pad of pads) {
      const up = p1.set(0, 1, 0).applyQuaternion(pad.q); for (const t of w.things) {
        if (t === pad || t.fixed && !t.soft || t.soft) continue; const rel = p2.copy(t.com).sub(pad.p), y = rel.dot(up); if (y < 0 || y > Math.max(t.size.y, .3) * .75 + .32 || rel.addScaledVector(up, -y).lengthSq() > 1) continue; const into = -t.v0.dot(up); if (into < 1.1 || t.v.dot(up) > into * .5) continue;
        const v = clamp(into * 1.04, 6.4, 13), who = t.doll ? t.doll.all : [t]; for (const b of who) w.setV(b, b.v.clone().addScaledVector(up, v - b.v.dot(up))); if (t.doll) { t.doll.jumped = .25; t.doll.grounded = false; } this.say('boing', { at: pad.p, v });
      }
    }
    for (const t of [...w.hits]) { if (t.gone) continue; if (t.fragile && t.hit > t.fragile) { t.fragile = 0; this.later(0, () => t.gone || t.onBreak(t)); } if (t.pops && t.hit > 9 && t.v0.lengthSq() > 30) this.later(0, () => this.pop(t)); }
    for (const t of [...w.things]) { if (t.dies && w.t > t.dies) w.remove(t); else if (t.lift && t.p.y > 42) this.pop(t); }
    for (const d of [...this.dolls]) if (d.lost) { if (d === this.hero?.doll || d.stays) { d.moveTo(d.home.clone().add(V(0, 2.5, 0))); this.say('back', { at: d.home }); } else this.removeDoll(d); }
    this.toys = this.toys.filter(t => !t.gone);
  }
  pop(t) { if (t.gone) return; this.say('pop', { at: t.p.clone(), c: t.parts[0].c }); this.drop(t); }
  end() { this.dolls.length = 0; this.w.end(); }
}
export { TOYS, V, clamp, UP, along, jolt };
