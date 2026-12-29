// How the cars drive, bump and think. Also free of three.js. Everything moves in steps of 1/120 s, so a lap
// takes the same time on every screen. Rivals drive the same car as you, through the same step().
import { waterAt, locate, roadHeight, sample, turn, place, mod, GRIP, BRAKE, TOP } from '/racing/track.js?v=20261229163222';

export const DT = 1 / 120, LONG = 4.4, WIDE = 1.95;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// dry and wet: how well a tyre holds. life: how long it lasts next to the medium one, which does about four laps.
export const TYRES = { soft: { name: 'Soft', dry: 1.05, wet: .7, life: .6 }, medium: { name: 'Medium', dry: 1, wet: .74, life: 1 }, hard: { name: 'Hard', dry: .965, wet: .72, life: 1.8 }, wet: { name: 'Wet', dry: .9, wet: .92, life: 1.1 } };
const LASTS = 4.2;   // laps
export const STOCK = { power: 1, top: 1, grip: 1, brake: 1, boost: 1, turn: 1, slide: 1 };
export const fits = (wet, left) => wet > .4 ? 'wet' : left > 4 ? 'hard' : 'medium';   // the sensible tyre
// What is left of the grip: the tyre, how worn it is, a puncture and the weather
export const gripOf = (t, c) => { const y = TYRES[c.tyre], w = t.now.wet; return c.spec.grip * (t.dirt ? .8 : 1) * (y.dry + (y.wet - y.dry) * w) * (1 - .15 * Math.min(1.2, c.wear) ** 1.6) * (c.flat ? .82 : 1); };
export const inPits = (t, c) => c.at > t.pit.from && c.at < t.pit.to && c.lat < -t.wide - .4;

export function makeCar(t, at, lat) {
  const p = place(t, at, lat), i = mod(Math.round(at), t.n);
  return { x: p.x, y: p.y, z: p.z, h: p.h, vx: 0, vz: 0, vy: 0, spin: 0, steer: 0, boost: .35, boosting: false, slide: false, air: false,
    at: i, lat, i, far: at > t.n / 2 ? at - t.n : at, speed: 0, side: 0, rough: 0, hit: 0, skid: 0, gas: 0, brake: 0, slow: 0,
    spec: STOCK, tyre: 'medium', next: 'medium', wear: 0, flat: 0, pit: 0, served: false, wetness: 0 };   // far: samples driven since the line, below 0 on the grid
}

// input: steer (-1 right to 1 left), gas and brake (0 to 1), slide, boost
export function step(t, c, input) {
  if (t.now.pits) { input = pitStop(t, c, input); if (c.pit > 0) return; }
  const { spec } = c, grip = gripOf(t, c), water = t.now.wet > .05 ? waterAt(t, c.at, c.lat) * t.now.wet : 0, top = TOP * spec.top * (c.flat ? .74 : 1); c.wetness = water;
  const fx = Math.sin(c.h), fz = Math.cos(c.h), sx = fz, sz = -fx;
  let f = c.vx * fx + c.vz * fz, s = c.vx * sx + c.vz * sz;
  const v = Math.abs(f), off = t.now.pits && inPits(t, c) ? 0 : clamp((Math.abs(c.lat) - t.wide - .3) / 1.2, 0, 1), hold = GRIP * grip * (1 - .28 * water * clamp(v / 30, .3, 1)) * (1 - (t.dirt ? .2 : .42) * off) * (1 + v * v * 5e-5);
  c.rough = t.dirt ? Math.max(.45, off) : off; c.gas = input.gas; c.brake = input.brake;
  c.steer += clamp(clamp(input.steer + (c.flat ? (c.flat % 2 ? .1 : -.1) * Math.min(1, v / 20) : 0), -1, 1) - c.steer, -DT * 6 * spec.turn, DT * 6 * spec.turn);

  // Sliding: the back lets go while the button is held, and grips again once the car points where it goes
  if (!c.air && input.slide && f > 11 && Math.abs(c.steer) > .15) c.slide = true;
  else if (c.slide && (!input.slide && Math.abs(s) < 3.5 || f < 7)) c.slide = false;

  if (!c.air) {
    const most = Math.min(v / 5.5, hold * (c.slide ? 1.5 : 1.06) / Math.max(v, 4)), want = c.steer * most * Math.sign(f || 1);
    c.spin += (want - c.spin) * Math.min(1, DT * (c.slide ? 7 : 11));
    const pull = clamp(-s * (c.slide ? 1.9 : 10), -hold, hold); s += pull * DT;
    // Boost comes from sliding, and goes on speed
    c.boosting = !!input.boost && c.boost > 0 && f > 3;
    if (c.boosting) { c.boost = Math.max(0, c.boost - DT / (2.4 * spec.boost)); f += 12 * DT * clamp((top + 16 - f) / 10, 0, 1); }
    else if (c.slide) c.boost = Math.min(1, c.boost + DT * clamp(Math.abs(s) / 16, 0, .55) * spec.slide);
    if (input.gas > 0 && f > -1) f += input.gas * 15.5 * spec.power * Math.min(1, .25 + .8 * grip + f / 90) * (1 - off * .3) * Math.max(0, 1 - Math.max(0, f / top) ** 2.2) * DT;
    if (f > top) f -= (f - top) * .5 * DT;
    f -= f * water * .22 * DT;
    if (input.brake > 0) f = f > .6 ? Math.max(0, f - input.brake * BRAKE * spec.brake * Math.min(1.1, grip) * (1 - water * .3) * (1 - off * .35) * DT) : Math.max(-11, f - input.brake * 9 * DT);
    f -= f * (input.gas > 0 ? .012 : .16) * DT + off * f * (v > 16 ? .5 : .1) * DT;
    const slope = sample(t, t.slope, c.at) * Math.cos(turn(t.h[c.i], c.h)); f -= 6 * slope * DT;
    if (!input.gas && !input.brake && Math.abs(f) < .15) f = 0;
  } else { c.spin *= 1 - DT * .6; c.boosting = false; }
  c.skid = c.air ? 0 : clamp((Math.abs(s) - 3.2) / 6, 0, 1) || (input.brake > .7 && f > 14 && !off ? .25 : 0);
  c.h = turn(0, c.h + c.spin * DT);
  c.vx = fx * f + sx * s; c.vz = fz * f + sz * s; c.x += c.vx * DT; c.z += c.vz * DT; c.speed = f; c.side = s;

  const was = c.at; locate(t, c.x, c.z, c.at, c);
  let d = c.at - was; if (d > t.n / 2) d -= t.n; if (d < -t.n / 2) d += t.n; c.far += d;
  // The barrier
  const wall = t.edge - 1.05; c.hit *= 1 - DT * 6;
  if (Math.abs(c.lat) > wall) {
    const w = Math.sign(c.lat), nx = t.sx[c.i] * w, nz = t.sz[c.i] * w, into = c.vx * nx + c.vz * nz, deep = Math.abs(c.lat) - wall;
    c.x -= nx * deep; c.z -= nz * deep; c.lat = w * wall;
    if (into > 0) {
      c.vx -= nx * into * 1.25; c.vz -= nz * into * 1.25;
      const keep = 1 - clamp(into * .012, 0, .3) - .25 * DT; c.vx *= keep; c.vz *= keep; c.hit = Math.max(c.hit, clamp(into / 12, 0, 1));
      const along = turn(c.h, t.h[c.i]); if (Math.abs(along) < 1.4) c.spin += along * clamp(into * .25, .04, .6);   // it straightens the car out a little
    }
  }
  // Up and down
  const ground = roadHeight(t, c.at, c.lat);
  c.vy -= 20 * DT; const y = c.y + c.vy * DT;
  if (y <= ground + .02) { c.vy = clamp((ground - c.y) / DT, -30, 30); c.y = ground; c.air = false; } else { c.y = y; c.air = y - ground > .25; }
  c.slow = Math.hypot(c.vx, c.vz) < 3 ? c.slow + DT : 0;
  // Tyres wear with the distance, faster when they slide. Worn out, or after a hard knock, one may go flat.
  if (t.now.wear) {
    c.wear += v * DT / (t.length * LASTS * TYRES[c.tyre].life * (c.tyre === 'wet' && t.now.wet < .3 ? .5 : 1)) * (.85 + c.skid * 1.6 + off * .4) * t.now.wear;
    if (!c.flat && (c.wear > .95 && Math.random() < DT * (c.wear - .9) * .5 || c.hit > .75 && !c.knocked && Math.random() < .12)) c.flat = 1 + Math.floor(Math.random() * 4);
    c.knocked = c.hit > .4;
  }
}
// Steer into the strip beside the garages and the car stops by itself, gets its next tyres and goes again
export const needsPit = c => c.flat > 0 || c.wear > .3 || c.next !== c.tyre;
export const PIT = 3.2;
function pitStop(t, c, input) {
  if (c.pit > 0) {
    c.vx = c.vz = c.speed = c.side = c.spin = c.skid = 0; c.slow = 0; c.gas = 0; c.brake = 1; c.boosting = false; c.pit -= DT;
    if (c.pit <= 0) { c.pit = 0; c.tyre = c.next; c.wear = 0; c.flat = 0; c.served = true; c.vx = Math.sin(c.h) * 7; c.vz = Math.cos(c.h) * 7; } return input;
  }
  if (!inPits(t, c)) { if (Math.abs(c.lat) < t.wide) c.served = false; return input; }
  if (c.served || !needsPit(c)) return input;
  if (c.speed < 1.5) { c.pit = PIT; return input; }
  const a = place(t, c.at + 4 + c.speed * .12, t.pit.lat); return { steer: clamp(turn(c.h, Math.atan2(a.x - c.x, a.z - c.z)) * 3.5, -1, 1), gas: 0, brake: 1, slide: false, boost: false };
}

// Two cars that touch push each other apart. Each is two circles, front and back.
export function bump(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z; if (dx * dx + dz * dz > 30 || Math.abs(a.y - b.y) > 2.5) return 0;
  let hard = 0;
  for (const p of [1.15, -1.15]) for (const q of [1.15, -1.15]) {
    const ax = a.x + Math.sin(a.h) * p, az = a.z + Math.cos(a.h) * p, bx = b.x + Math.sin(b.h) * q, bz = b.z + Math.cos(b.h) * q, x = bx - ax, z = bz - az, l = Math.hypot(x, z) || .01, deep = 2.05 - l;
    if (deep <= 0) continue;
    const nx = x / l, nz = z / l, k = deep * .25; a.x -= nx * k; a.z -= nz * k; b.x += nx * k; b.z += nz * k;
    const into = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz; if (into <= 0) continue;
    const j = into * .6; a.vx -= nx * j; a.vz -= nz * j; b.vx += nx * j; b.vz += nz * j; hard = Math.max(hard, into);
    a.spin += (p > 0 ? 1 : -1) * (nz * Math.sin(a.h) - nx * Math.cos(a.h)) * into * .02; b.spin -= (q > 0 ? 1 : -1) * (nz * Math.sin(b.h) - nx * Math.cos(b.h)) * into * .02;
  }
  return hard;
}

// Someone else's car in an online race. n: what they last said, ms: the race's clock now. It carries on from there
// the way it was turning, and slides over to where that says it is, so a late message is hard to see.
export function follow(t, c, n, ms) {
  const lag = clamp((ms - n.ms) / 1000, 0, .5), arc = (a, x, z) => [x * Math.cos(a) + z * Math.sin(a), z * Math.cos(a) - x * Math.sin(a)], a = clamp(n.spin * lag, -.6, .6);
  const [mx, mz] = arc(a / 2, n.vx, n.vz), x = n.x + mx * lag, z = n.z + mz * lag, h = n.h + a, k = 1 - Math.exp(-DT * 9);
  [c.vx, c.vz] = ms - n.ms > 1000 ? [0, 0] : arc(a, n.vx, n.vz); c.x += c.vx * DT; c.z += c.vz * DT;
  const far = Math.hypot(x - c.x, z - c.z) > 12; if (far) { c.x = x; c.z = z; c.h = h; } else { c.x += (x - c.x) * k; c.z += (z - c.z) * k; c.h = turn(0, c.h + n.spin * DT + turn(c.h, h) * k); }
  const fx = Math.sin(c.h), fz = Math.cos(c.h); c.speed = c.vx * fx + c.vz * fz; c.side = c.vx * fz - c.vz * fx; c.spin = n.spin; c.steer += (n.steer - c.steer) * k; c.far = n.far + Math.hypot(mx, mz) * lag / t.gap;
  locate(t, c.x, c.z, far ? mod(n.far, t.n) : c.at, c); const ground = roadHeight(t, c.at, c.lat); c.air = n.air; c.y = n.air ? Math.max(ground, c.y + (n.y - c.y) * k) : ground;
  c.slide = n.slide; c.boosting = n.boost; c.brake = n.brake; c.gas = n.gas; c.rough = clamp((Math.abs(c.lat) - t.wide - .3) / 1.2, 0, 1); c.skid = c.air ? 0 : clamp((Math.abs(c.side) - 3.2) / 6, 0, 1); c.hit = 0;
}

// A driver: follows the fast line at a share of the fast speed, and goes round whoever is in front.
// skill 1 is as quick as the line allows. shy: how far it keeps to one side. gap: samples ahead of you.
export function think(t, c, d, cars, gap = 0) {
  const f = Math.max(c.speed, 0), ahead = 5 + f * .2, line = sample(t, t.line, c.at + ahead);
  let want = 0;
  for (const o of cars) if (o !== c) {
    let g = (o.far - c.far) * t.gap; const close = f - o.speed;
    if (g > 0 && g < 9 + Math.max(0, close) * 1.4 && close > -2 && Math.abs(o.lat - c.lat) < 2.7) want = (c.lat >= o.lat ? 1 : -1) * (Math.abs(o.lat + (c.lat >= o.lat ? 2.9 : -2.9)) > t.wide - .8 ? -1 : 1) * 3 + o.lat - line;
    else if (Math.abs(g) < 5 && Math.abs(o.lat - c.lat) < 2.6) want = c.lat - line + (c.lat >= o.lat ? .8 : -.8);
  }
  d.move = (d.move || 0) + (want - (d.move || 0)) * DT * 3;
  // Into the pits when the tyres are done or wrong for the weather, unless it is the last lap
  const { now, pit, n } = t; if (now.pits) {
    const left = now.laps - Math.floor(c.far / n) - 1; if (c.at > n - 170 && c.at < n - 80 && c.far > 0 && !d.box && left > 0) { c.next = fits(now.wet, left); d.box = !!c.flat || c.wear > .72 || c.wear > .5 && left > 2 && d.skill > .95 || (c.next === 'wet') !== (c.tyre === 'wet'); if (!d.box) c.next = c.tyre; } if (c.served) d.box = false; }
  const boxing = d.box && (c.at > n - 75 || c.at < pit.to), lat = boxing ? (c.at > n - 30 || c.at < pit.to ? pit.lat : -t.wide + 1.5) : clamp(line + d.shy + d.move, -t.wide + 1, t.wide - 1), a = place(t, c.at + ahead, lat);
  const off = turn(c.h, Math.atan2(a.x - c.x, a.z - c.z)), i = Math.round(c.at + f * .06);
  const pace = Math.min(boxing ? 27 : 99, t.pace[mod(i, t.n)] * (t.pace[mod(i, t.n)] < 60 || c.flat ? Math.sqrt(Math.min(1.15, gripOf(t, c))) : 1)) * d.skill * (1 - clamp(gap * d.wait, -.05, .07)), over = f - pace;
  d.in.steer = clamp(off * 4.2 - c.spin * .12, -1, 1); d.in.gas = over < 0 ? 1 : over < 1 ? .4 : 0; d.in.brake = over > 1.5 ? clamp(over / 6, .2, 1) : 0;
  if (c.slow > 2.5) { d.in.gas = 1; d.in.brake = 0; if (c.slow > 5) putBack(t, c); }
  return d.in;
}
export const makeDriver = (skill, shy, wait = .0004) => ({ skill, shy, wait, in: { steer: 0, gas: 0, brake: 0, slide: false, boost: false } });

// Steering help: with no hand on the wheel the car follows the road, and it never fights you.
export function help(t, c, steer) {
  if (c.speed < 8) return steer;
  const a = place(t, c.at + 5 + c.speed * .16, c.lat * .6), off = turn(c.h, Math.atan2(a.x - c.x, a.z - c.z)); if (Math.abs(off) > 1.1) return steer;
  return clamp(steer + clamp(off * 3, -.75, .75) * (1 - Math.abs(steer) * .75), -1, 1);
}
export function putBack(t, c) { const lat = clamp(c.lat, -t.wide + 2, t.wide - 2), p = place(t, c.at, lat); Object.assign(c, { x: p.x, y: p.y, z: p.z, h: p.h, lat, vx: 0, vz: 0, vy: 0, spin: 0, steer: 0, slide: false, slow: 0, air: false }); }

// ---------- ghosts: where a car was, ten times a second, as text ----------
// Three 16-bit numbers a sample: x and z in sixteenths of a metre, heading in ten-thousandths of a radian.
export const EVERY = 12;
export function packGhost(list) { const a = Int16Array.from(list, (v, i) => Math.round(v * (i % 3 === 2 ? 1e4 : 16))), b = new Uint8Array(a.buffer); let s = ''; for (const v of b) s += String.fromCharCode(v); return btoa(s); }
export function readGhost(text) {
  try { const s = atob(text), b = Uint8Array.from(s, ch => ch.charCodeAt(0)); if (!b.length || b.length % 6) return null; const a = new Int16Array(b.buffer), n = a.length / 3; return { n, at(k, out) { const i = Math.min(n - 1, Math.floor(k)), j = Math.min(n - 1, i + 1), f = Math.min(1, k - i), g = (q, o) => a[q * 3 + o]; out.x = (g(i, 0) + (g(j, 0) - g(i, 0)) * f) / 16; out.z = (g(i, 1) + (g(j, 1) - g(i, 1)) * f) / 16; out.h = g(i, 2) / 1e4 + turn(g(i, 2) / 1e4, g(j, 2) / 1e4) * f; out.done = k >= n - 1; return out; } }; } catch { return null; }
}
export const clock = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(Math.floor(ms % 1000)).padStart(3, '0')}`;
