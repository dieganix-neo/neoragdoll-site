// Air: every thing is slowed by the sides it shows to the wind, so flat things glide and tumble and round things roll.
import { V, clamp, STEP } from '/playground/phys.js?v=20261230020032';

const wind = V(), rel = V(), loc = V(), f = V(), q = V(), up = V();
export class Air {
  constructor() { this.thick = 1.2; this.sources = []; this.gusts = []; this.base = V(); this.t = 0; }
  /** How the air moves at p. Sources: { at, dir, reach, wide, speed } a fan, or { twister, at, speed, wide, tall } */
  at(p, to = V()) {
    to.copy(this.base); if (this.base.lengthSq() > .1) to.multiplyScalar(1 + .3 * Math.sin(this.t * 1.7 + p.x * .3) + .2 * Math.sin(this.t * 3.1 + p.z * .4));
    for (const s of this.sources) {
      if (!s.speed) continue;
      if (s.twister) { const x = p.x - s.at.x, z = p.z - s.at.z, r = Math.hypot(x, z) + .01, y = p.y - s.at.y; if (y < -1 || y > s.tall * 1.3) continue; const core = s.wide * (.35 + y / s.tall * .8), k = Math.exp(-((r / (core * 2.4)) ** 2)) * clamp(1.3 - y / s.tall, 0, 1), spin = s.speed * Math.min(1, r / core) * k; to.x += -z / r * spin - x / r * s.speed * .55 * k; to.z += x / r * spin - z / r * s.speed * .55 * k; to.y += s.speed * .72 * k * Math.min(1, 1.3 - r / core * .4); continue; }
      q.copy(p).sub(s.at); const along = q.dot(s.dir); if (along < -.2 || along > s.reach) continue; const wide = s.wide * (1 + Math.max(0, along) * (s.spread ?? .12)), off = Math.sqrt(Math.max(0, q.lengthSq() - along * along)); if (off > wide) continue;
      to.addScaledVector(s.dir, s.speed * (1 - Math.max(0, along) / s.reach * (s.fade ?? .75)) * Math.min(1, (1 - off / wide) * 2.4));
    }
    for (const g of this.gusts) { const l = p.distanceToSquared(g.at) / (g.wide * g.wide); if (l < 1) to.addScaledVector(g.v, (1 - l) * g.k); }
    return to;
  }
  gust(at, v, wide = 3) { this.gusts.push({ at: at.clone(), v: v.clone(), wide, k: 1 }); if (this.gusts.length > 12) this.gusts.shift(); }
  step(world) {
    this.t += STEP; for (const g of this.gusts) { g.k -= STEP * 2.2; g.at.addScaledVector(g.v, STEP * .6); } this.gusts = this.gusts.filter(g => g.k > 0);
    const blowing = this.gusts.length || this.base.lengthSq() > .1 || this.sources.some(s => s.speed), G = -world.g.y;
    for (const t of world.things) {
      if (t.fixed || t.fan) continue; if (t.lift && t.awake !== undefined) { world.pushWake(t, up.copy(world.down(t.com, up)).multiplyScalar(-t.lift / 9.81)); }
      if (!blowing && (!t.awake || t.v.lengthSq() < 4) || t.wet > .5) continue;
      this.at(t.com, wind); rel.copy(t.v).sub(wind); const speed = rel.length(); if (speed < .3) continue;
      if (t.soft) { if (wind.lengthSq() > 1) this.softBlow(t); continue; }
      if (!t.awake) { if (wind.lengthSq() * this.thick * t.size.x * t.size.y < t.mass * 3) continue; world.wakeOne(t); }
      const dens = .5 * this.thick * (t.drag ?? 1.1) * speed;
      if (t.round) { f.copy(rel).multiplyScalar(-Math.min(dens * t.size.x * t.size.y * .5, .5 * t.mass / STEP)); world.push(t, f); if (wind.lengthSq() > 4) world.twist(t, f.cross(up.set(0, t.size.x * .12, 0))); continue; }
      const qi = t.q.clone().invert(); loc.copy(rel).applyQuaternion(qi); const S = t.size, most = .5 * t.mass / STEP;
      f.set(-loc.x * Math.min(dens * S.y * S.z, most), -loc.y * Math.min(dens * S.x * S.z * (t.wing ?? 1), most), -loc.z * Math.min(dens * S.x * S.y * (t.sleek ?? 1), most)).applyQuaternion(t.q);
      if (t.centre) world.push(t, f, world.worldPoint(t, t.centre, q)); else world.push(t, f);
    }
  }
  softBlow(t) { const k = this.thick * .5 * STEP * 1.6; for (let i = 0; i < t.n; i += 1) { if (t.still[i]) continue; q.set(t.pts[i * 3], t.pts[i * 3 + 1], t.pts[i * 3 + 2]); this.at(q, wind); const v = t.verts[i].mVelocity, a = Math.min(.5, k * t.n / t.mass * (t.sail ?? .02) * wind.length()); v.SetX(v.GetX() + (wind.x - v.GetX()) * a); v.SetY(v.GetY() + (wind.y - v.GetY()) * a); v.SetZ(v.GetZ() + (wind.z - v.GetZ()) * a); t.verts[i].mVelocity = v; } }
}
