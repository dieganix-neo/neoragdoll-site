// The planes and how they fly. No imports and no page, so flight.test.mjs can fly them too.
// Metres, seconds, kilograms. The world: x east, y up, z south. A plane: x right, y up, -z out of the nose.
export const G = 9.81, KNOT = 1.9438, FOOT = 3.2808;
export const PLANES = {
  sparrow: { name: 'Sparrow', about: 'Calm and slow. Best for learning.', mass: 1100, area: 16, power: 132e3, thrust: 3500, lift: 5, zero: .32, stall: .27, drag: .031, induced: .055, flapLift: .55, flapDrag: .05, vref: 50,
    pitch: 5.2, roll: 5.5, yaw: 2.6, firm: 9, arrow: 3.2, damp: [3.6, 4.2, 2.4], reach: 62, eye: [0, .74, -.15], wheels: [[0, -1.32, -1.75], [-1.3, -1.32, .55], [1.3, -1.32, .55]], hull: [[0, -.2, -2.7], [-5.4, .95, 0], [5.4, .95, 0], [0, .1, 4.9], [0, -.7, 0], [0, 1.2, 0]], cam: 13 },
  swift: { name: 'Swift', about: 'A stunt plane. Quick, loops and rolls.', mass: 720, area: 10.5, power: 235e3, thrust: 5600, lift: 5, zero: .14, stall: .29, drag: .034, induced: .062, flapLift: .3, flapDrag: .05, vref: 62,
    pitch: 9, roll: 16, yaw: 4, firm: 9, arrow: 4, damp: [4, 4.8, 3], reach: 72, eye: [0, .82, .55], wheels: [[0, -1.12, -1.55], [-1.05, -1.12, .5], [1.05, -1.12, .5]], hull: [[0, 0, -2.6], [-3.9, -.1, 0], [3.9, -.1, 0], [0, .2, 3.9], [0, -.55, 0], [0, 1, .5]], cam: 11 },
  kestrel: { name: 'Kestrel', about: 'A jet. Very fast, needs a long runway.', mass: 4300, area: 19, power: 0, thrust: 19500, lift: 4.6, zero: .16, stall: .27, drag: .03, induced: .075, flapLift: .5, flapDrag: .06, vref: 95,
    pitch: 6.5, roll: 10, yaw: 2.6, firm: 9, arrow: 3.6, damp: [3.8, 4.4, 2.6], reach: 66, eye: [0, 1.02, -2.35], wheels: [[0, -1.5, -3.6], [-1.35, -1.5, .9], [1.35, -1.5, .9]], hull: [[0, -.1, -6], [-4.6, -.2, 2], [4.6, -.2, 2], [0, .3, 5.6], [0, -.75, 0], [0, 1.2, -1.5]], cam: 18 },
};
const clamp = (v, a = -1, b = 1) => v < a ? a : v > b ? b : v;
export const rotate = (q, v) => { const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };
export const unrotate = (q, v) => rotate([-q[0], -q[1], -q[2], q[3]], v);
/** Heading in radians from north clockwise, pitch up, bank to the right. */
export function turned(heading, pitch = 0, bank = 0) {
  const h = -heading / 2, p = pitch / 2, b = -bank / 2, mul = (a, c) => [a[3] * c[0] + a[0] * c[3] + a[1] * c[2] - a[2] * c[1], a[3] * c[1] - a[0] * c[2] + a[1] * c[3] + a[2] * c[0], a[3] * c[2] + a[0] * c[1] - a[1] * c[0] + a[2] * c[3], a[3] * c[3] - a[0] * c[0] - a[1] * c[1] - a[2] * c[2]];
  return mul(mul([0, Math.sin(h), 0, Math.cos(h)], [Math.sin(p), 0, 0, Math.cos(p)]), [0, 0, Math.sin(b), Math.cos(b)]);
}
export function angles(q) {
  const f = rotate(q, [0, 0, -1]), r = rotate(q, [1, 0, 0]), u = rotate(q, [0, 1, 0]);
  return { heading: (Math.atan2(f[0], -f[2]) + 2 * Math.PI) % (2 * Math.PI), pitch: Math.asin(clamp(f[1])), bank: Math.atan2(-r[1], u[1]) };
}
export function plane(kind, p, heading, speed = 0, pitch = 0) {
  const s = PLANES[kind], q = turned(heading, pitch), f = rotate(q, [0, 0, -1]);
  return { kind, spec: s, p: [...p], q, v: f.map(v => v * speed), w: [0, 0, 0], throttle: speed ? .6 : 0, engine: speed ? .6 : 0, flaps: 0, flap: 0, stick: [0, 0], rudder: 0, brake: 0, surfaces: [0, 0, 0],
    speed, alpha: 0, beta: 0, load: 1, ground: false, wheels: 0, stalled: false, crashed: null, touch: null, spin: 0, time: 0 };
}

const STEP = 1 / 240;
/** world: height(x, z), wind(p) -> [x, y, z], and hit(p) -> why this point is inside something, or null. */
export function fly(a, dt, world, easy = true) {
  a.left = Math.min((a.left || 0) + dt, .1);
  while (a.left >= STEP) { a.left -= STEP; if (!a.crashed) step(a, STEP, world, easy); }
}
function step(a, dt, world, easy) {
  const s = a.spec, wind = world.wind ? world.wind(a.p) : [0, 0, 0]; a.time += dt;
  a.flap += clamp(a.flaps - a.flap, -dt * .6, dt * .6); a.engine += (a.throttle - a.engine) * dt * (s.power ? 2.5 : .9);
  const air = unrotate(a.q, [a.v[0] - wind[0], a.v[1] - wind[1], a.v[2] - wind[2]]), V = Math.hypot(...air), u = Math.max(-air[2], .1);
  const alpha = a.alpha = V > 3 ? Math.atan2(-air[1], u) : 0, beta = a.beta = V > 3 ? Math.asin(clamp(air[0] / V)) : 0; a.speed = V;
  const rho = 1.225 * Math.exp(-Math.max(a.p[1], 0) / 9000), qS = .5 * rho * V * V * s.area, k = V / s.vref, k2 = Math.min(k * k, 2.6);
  // Lift grows with the angle of the wing until it stalls, then most of it goes
  const line = s.zero + s.lift * alpha + s.flapLift * a.flap, over = Math.max(0, Math.abs(alpha - .02) - s.stall), gone = 1 - Math.exp(-over * over * 220);
  let CL = line * (1 - gone) + gone * Math.sin(2 * alpha) * .75; const CD = s.drag + s.induced * CL * CL + s.flapDrag * a.flap + gone * 1.1 * Math.sin(alpha) ** 2 + .5 * beta * beta;
  let drag = CD; if (a.ground && a.wheels > 1 && a.brake && a.throttle < .1) { CL *= .25; drag += s.power ? .03 : .22; }                 // spoilers: the weight goes on the wheels, so they can brake
  a.stalled = over > 0 && V > 8 && a.wheels < 2;
  const agl = a.p[1] - world.height(a.p[0], a.p[2]); if (agl < 12) CL *= 1 + .1 * (1 - agl / 12);            // the cushion of air near the ground
  const F = [0, 0, 0];
  if (V > .5) {
    const d = air.map(v => -v / V), side = Math.hypot(d[1], d[2]) || 1, up = [0, -d[2] / side * -1, d[1] / side * -1];       // up: square to the air, in the plane of symmetry
    if (up[1] < 0) { up[1] *= -1; up[2] *= -1; }
    for (let i = 0; i < 3; i++) F[i] += d[i] * qS * drag + up[i] * qS * CL; F[0] -= qS * 1.1 * beta;
  }
  const push = s.power ? Math.min(s.thrust, s.power * .82 / Math.max(V, 1)) : s.thrust * (1 - .15 * Math.min(V / 200, 1)); F[2] -= push * a.engine * (rho / 1.225);

  // What the pilot asks for: roll, pitch, yaw, each -1 to 1
  const now = angles(a.q); let roll = a.stick[0], pull = a.stick[1], yaw = a.rudder;
  const flying = a.wheels < 2;
  if (easy) {
    if (flying) {
      const bank = a.stick[0] * s.reach * Math.PI / 180, path = Math.asin(clamp(a.v[1] / Math.max(Math.hypot(...a.v), 1))), want = a.stick[1] * (s.power ? .42 : .5);
      roll = clamp((bank - now.bank) * 1.9 + a.w[2] * .28);
      const curve = G * Math.tan(clamp(now.bank, -1.3, 1.3)) * Math.sin(now.bank) / Math.max(V, 20);
      let rate = clamp((want - path) * 1.5, -.5, .5) * clamp(k, .5, 1.2) + curve;
      const room = s.stall - .07 - alpha; if (room < .1) rate = Math.min(rate, (room - .02) * 5);                 // never lets the wing stall
      const hold = clamp((rate - a.w[0]) * 1.5, -1, 1) + s.firm * alpha / s.pitch / 1; pull = clamp(hold, -1.2, 1.2);
      yaw = clamp(yaw + beta * 2.4);
    } else { yaw = clamp(a.stick[0] + a.rudder); roll = clamp(-now.bank * 3); pull = clamp(a.stick[1] - (V > s.vref * .62 ? -.12 : 0)); }
  } else if (!flying) yaw = clamp(a.rudder + a.stick[0] * .6);
  const ease = Math.min(1, dt * 14); a.surfaces[0] += (clamp(roll) - a.surfaces[0]) * ease; a.surfaces[1] += (clamp(pull, -1.2, 1.2) - a.surfaces[1]) * ease; a.surfaces[2] += (clamp(yaw) - a.surfaces[2]) * ease;
  const [ail, ele, rud] = a.surfaces, limp = 1 - gone * .7;
  // Turning: x nose up, y nose left, z left wing down
  const M = [
    k2 * (s.pitch * ele - s.firm * alpha) - s.damp[0] * k * a.w[0],
    k2 * (-s.yaw * rud - s.arrow * beta) - s.damp[1] * .6 * k * a.w[1],
    k2 * (-s.roll * ail * limp - .8 * beta) - s.damp[2] * k * a.w[2] - gone * k * Math.sin(a.time * 2.3) * 1.2,
  ];
  // Wheels: springs with grip
  a.wheels = 0; const m = s.mass, size = s.power ? 1.9 : 3.2, ahead = rotate(a.q, [0, 0, -1]), flat = Math.hypot(ahead[0], ahead[2]) || 1; const P = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const arm = rotate(a.q, s.wheels[i]), x = a.p[0] + arm[0], z = a.p[2] + arm[2], deep = world.height(x, z) - (a.p[1] + arm[1]);
    if (deep <= 0) continue; a.wheels++;
    const spin = rotate(a.q, a.w), at = [a.v[0] + spin[1] * arm[2] - spin[2] * arm[1], a.v[1] + spin[2] * arm[0] - spin[0] * arm[2], a.v[2] + spin[0] * arm[1] - spin[1] * arm[0]];
    if (!a.ground && !a.touch) a.touch = { sink: -a.v[1], speed: V, bank: now.bank, pitch: now.pitch, p: [...a.p], heading: now.heading, time: a.time };
    if (world.water?.(x, z)) { a.crashed = 'water'; return; }
    if (-at[1] > 6.5) { a.crashed = 'hard'; return; }
    const N = Math.max(0, m * G / 3 * (deep / .11) - at[1] * m * 2.6);
    const steer = i ? 0 : -a.surfaces[2] * .5 / (1 + V / 9), fx = ahead[0] / flat, fz = ahead[2] / flat, c = Math.cos(steer), n = Math.sin(steer), dx = fx * c + fz * n, dz = fz * c - fx * n;
    const along = at[0] * dx + at[2] * dz, across = at[0] * -dz + at[2] * dx, grip = N * .85, slow = clamp(along * m * 3, -1, 1) * N * (.018 + (i ? a.brake * .5 : 0) + (world.rough?.(x, z) ? .05 : 0)), hold = clamp(across * m * 5, -grip, grip);
    const f = [-slow * dx + hold * dz, N, -slow * dz - hold * dx]; for (let j = 0; j < 3; j++) P[j] += f[j];
    const t = unrotate(a.q, [arm[1] * f[2] - arm[2] * f[1], arm[2] * f[0] - arm[0] * f[2], arm[0] * f[1] - arm[1] * f[0]]), I = m * size * size; M[0] += t[0] / I; M[1] += t[1] / I; M[2] += t[2] / (I * .8);
  }
  if (a.wheels) { M[0] -= a.w[0] * 1.5; M[2] -= a.w[2] * 2; a.ground = true; a.air = 0; } else { a.air = (a.air || 0) + dt; if (a.air > .6) { a.ground = false; a.touch = null; } }

  const W = rotate(a.q, F); a.load = (F[1] + (a.wheels ? P[1] : 0)) / (m * G);
  for (let i = 0; i < 3; i++) { a.v[i] += (W[i] + P[i]) / m * dt; a.w[i] = clamp(a.w[i] + M[i] * dt, -6, 6); } a.v[1] -= G * dt;
  if (a.wheels > 1 && a.brake && Math.hypot(...a.v) < .25 && a.engine < .15) { a.v[0] = a.v[2] = 0; a.w[1] = 0; }
  for (let i = 0; i < 3; i++) a.p[i] += a.v[i] * dt;
  const [x, y, z, w] = a.q, [p, q, r] = a.w, h = dt / 2; a.q = [x + h * (w * p + y * r - z * q), y + h * (w * q + z * p - x * r), z + h * (w * r + x * q - y * p), w - h * (x * p + y * q + z * r)]; const len = Math.hypot(...a.q); a.q = a.q.map(v => v / len);
  // Anything but a wheel on something solid is the end of the flight
  for (const c of s.hull) { const o = rotate(a.q, c), pt = [a.p[0] + o[0], a.p[1] + o[1], a.p[2] + o[2]]; if (pt[1] < world.height(pt[0], pt[2]) - .05) { a.crashed = world.water?.(pt[0], pt[2]) ? 'water' : 'ground'; return; } const why = world.hit?.(pt); if (why) { a.crashed = why; return; } }
}

/** Points for a landing, 0 to 1000. strip: { x, z, heading, length, width }, aim: metres past the near end to touch down. */
export function judge(touch, strip, stop, aim = 180) {
  const dir = Math.abs(((touch.heading - strip.heading + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) > Math.PI / 2 ? -1 : 1, fx = Math.sin(strip.heading) * dir, fz = -Math.cos(strip.heading) * dir;
  const local = p => [(p[0] - strip.x) * fx + (p[2] - strip.z) * fz + strip.length / 2, (p[0] - strip.x) * -fz + (p[2] - strip.z) * fx], [along, off] = local(touch.p), [end, endOff] = local(stop);
  const on = along > -5 && along < strip.length && Math.abs(off) < strip.width / 2 + 2, stayed = end < strip.length + 10 && Math.abs(endOff) < strip.width / 2 + 4;
  const soft = clamp(1 - Math.max(0, touch.sink - .5) / 4, 0, 1), middle = clamp(1 - Math.abs(off) / (strip.width / 2), 0, 1), spot = clamp(1 - Math.abs(along - aim) / (strip.length * .5), 0, 1), level = clamp(1 - Math.abs(touch.bank) / .25, 0, 1);
  return { on, soft, middle, spot, level, points: !on ? 0 : Math.round((soft * 450 + middle * 250 + spot * 200 + level * 100) * (stayed ? 1 : .6)), stayed, feet: Math.round(touch.sink * FOOT * 60), off, along };
}
