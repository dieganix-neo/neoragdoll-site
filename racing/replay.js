// A race as it was driven, twenty times a second, and the cameras that film it afterwards. No three.js here.
import { locate, mod, place, turn } from '/racing/track.js?v=20261229025406';
export const RATE = 6, MOST = 20 * 60 * 9;   // ticks between two samples; nine minutes at most
const F = 9, clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, f) => a + (b - a) * f;

export function makeTape(cars) {
  const rows = cars.map(() => []), tape = {
    rows, n: 0, hurt: [],
    add(list) { if (tape.n >= MOST) return; list.forEach((c, i) => rows[i].push(c.x, c.y, c.z, c.h, c.speed, c.side, c.steer, c.far, (c.brake > .1 ? 1 : 0) | (c.boosting ? 2 : 0) | (c.slide ? 4 : 0) | (c.gone ? 8 : 0) | (c.air ? 16 : 0) | (c.gas > 0 ? 32 : 0) | Math.round(clamp(c.skid || 0, 0, 1) * 7) << 6)); tape.n++; },
    get secs() { return Math.max(0, tape.n - 1) * RATE / 120; },
    // Puts the car where it was: a smooth curve through the samples
    pose(t, i, secs, c) {
      const k = clamp(secs * 120 / RATE, 0, tape.n - 1.001), a = Math.floor(k), f = k - a, r = rows[i], g = (o, q) => r[clamp(a + o, 0, tape.n - 1) * F + q], far = Math.hypot(g(1, 0) - g(0, 0), g(1, 2) - g(0, 2)) > 12;
      const curve = q => { if (far) return g(f > .5 ? 1 : 0, q); const p0 = g(-1, q), p1 = g(0, q), p2 = g(1, q), p3 = g(2, q); if (Math.abs(p0 - p1) > 12 || Math.abs(p3 - p2) > 12) return mix(p1, p2, f); return .5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f); };
      c.x = curve(0); c.y = curve(1); c.z = curve(2); const h = g(0, 3); c.spin = turn(h, g(1, 3)) * 120 / RATE; c.h = turn(0, h + turn(h, g(1, 3)) * f); c.speed = mix(g(0, 4), g(1, 4), f); c.side = mix(g(0, 5), g(1, 5), f); c.steer = mix(g(0, 6), g(1, 6), f); c.far = mix(g(0, 7), g(1, 7), f);
      const b = g(0, 8); c.brake = b & 1; c.boosting = !!(b & 2); c.slide = !!(b & 4); c.gone = !!(b & 8); c.air = !!(b & 16); c.gas = b & 32 ? 1 : 0; c.skid = (b >> 6) / 7; c.hit = 0;
      const fx = Math.sin(c.h), fz = Math.cos(c.h); c.vx = fx * c.speed + fz * c.side; c.vz = fz * c.speed - fx * c.side; locate(t, c.x, c.z, mod(c.far, t.n), c, 12); c.rough = t.dirt ? .45 : clamp((Math.abs(c.lat) - t.wide - .3) / 1.2, 0, 1); return c;
    } };
  return tape;
}

// The film crew. Every few seconds another shot: from beside the road, alongside, from the air, at the wheels, ahead.
const PLAN = ['road', 'side', 'road', 'sky', 'road', 'front', 'low', 'road', 'wheel'];
export function makeCrew(t, heightAt) {
  let kind = '', from = -1, no = 0, spot = null, flip = 1; const eye = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, fov: 50, cut: true };
  const above = (x, z, y, clear) => Math.max(y, heightAt(x, z) + clear);
  function next(c, now) {
    kind = PLAN[no++ % PLAN.length]; from = now; flip = -flip; eye.cut = true;
    if (kind === 'road' || kind === 'low') {   // stands beside the road, some way ahead, on the outside of the bend if there is one
      const ahead = clamp(c.speed * (kind === 'low' ? 1.5 : 2.1), 26, 120) / t.gap, i = mod(Math.round(c.far + ahead), t.n), b = t.bend[i], s = Math.abs(b) > 1 / 250 ? -Math.sign(b) : flip, p = place(t, i, s * (t.edge + (kind === 'low' ? -1.2 : 2.6)));
      spot = { x: p.x, z: p.z, y: kind === 'low' ? p.y + .55 : above(p.x, p.z, p.y + 1.6 + (no * 37 % 5), 1.4), far: c.far + ahead };
    }
  }
  return { eye, cut() { from = -1; },
    // c: the car to film. now: seconds into the race
    film(c, now, dt) {
      if (from < 0 || now < from || now - from > (spot && (kind === 'road' || kind === 'low') ? 9 : 5.5) || spot && (kind === 'road' || kind === 'low') && (c.far - spot.far) * t.gap > (kind === 'low' ? 22 : 45)) next(c, now); else eye.cut = false;
      const s = Math.sin(c.h), k = Math.cos(c.h), age = now - from, at = (a, b, up) => [c.x + s * a + k * b, c.y + up, c.z + k * a - s * b]; let p, look = at(.3, 0, .75), fov;
      if (kind === 'road' || kind === 'low') { p = [spot.x, spot.y, spot.z]; const d = Math.hypot(p[0] - c.x, p[2] - c.z); fov = clamp(Math.atan2(kind === 'low' ? 4.6 : 6.5, d) * 114.6, 9, 62); }
      else if (kind === 'side') { p = at(1.6 - age * .5, flip * 6.2, 1.15); fov = 46; }
      else if (kind === 'sky') { const a = c.h + 2.4 + flip * age * .16; p = [c.x + Math.sin(a) * 26, c.y + 21, c.z + Math.cos(a) * 26]; look = at(6, 0, 0); fov = 40; }
      else if (kind === 'front') { p = at(7.2 + age * .35, flip * 1.7, 1.05); fov = 44; }
      else { p = at(-2.9, flip * 1.75, .62); look = at(6, flip * .6, .75); fov = 66; }
      if (kind !== 'road' && kind !== 'low') { const g = above(p[0], p[2], p[1], .5); p[1] = Math.abs(g - p[1]) > 6 ? p[1] : g; }
      const q = eye.cut ? 1 : 1 - Math.exp(-dt * 10); [eye.x, eye.y, eye.z] = p; eye.tx = look[0]; eye.ty = look[1]; eye.tz = look[2]; eye.fov = mix(eye.fov, fov, eye.cut ? 1 : q); eye.kind = kind; return eye;
    } };
}
