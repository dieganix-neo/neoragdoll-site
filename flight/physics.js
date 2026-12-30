// The planes and how they fly. No imports and no page, so flight.test.mjs can fly them too.
// Metres, seconds, kilograms. The world: x east, y up, z south. A plane: x right, y up, -z out of the nose.
export const G = 9.81, KNOT = 1.9438, FOOT = 3.2808;
// The size of each plane, how strong its engines are and how it answers the stick. Optional: folds (wheels that go up), dial (end of the speed dial, knots),
// turn (easy mode: how fast full stick turns it, radians a second), size (how spread out its weight is), climb (steepest path in easy mode), limit (g before the wings suffer), never (top safe speed), minutes (fuel at full power),
// burner (extra thrust), twin (metres from the middle to an engine), floats, rotor, winch.
export const PLANES = {
  sparrow: { name: 'Sparrow', group: 'Small', about: 'Calm and slow. Best for learning.', mass: 1100, area: 16, power: 132e3, thrust: 3500, lift: 5, zero: .32, stall: .27, drag: .031, induced: .055, flapLift: .55, flapDrag: .05, vref: 50,
    pitch: 5.2, roll: 5.5, yaw: 2.6, firm: 9, arrow: 3.2, damp: [3.6, 4.2, 2.4], reach: 62, limit: 4.4, never: 85, minutes: 40, dial: 160, eye: [0, .74, -.15], wheels: [[0, -1.32, -1.75], [-1.3, -1.32, .55], [1.3, -1.32, .55]], hull: [[0, -.2, -2.7], [-5.4, .95, 0], [5.4, .95, 0], [0, .1, 4.9], [0, -.7, 0], [0, 1.2, 0]], cam: 13, turn: .8 },
  swift: { name: 'Swift', group: 'Small', about: 'A stunt plane. Quick, loops and rolls.', mass: 720, area: 10.5, power: 235e3, thrust: 5600, lift: 5, zero: .14, stall: .29, drag: .034, induced: .062, flapLift: .3, flapDrag: .05, vref: 62,
    pitch: 9, roll: 16, yaw: 4, firm: 9, arrow: 4, damp: [4, 4.8, 3], reach: 72, limit: 9.5, never: 135, minutes: 28, dial: 240, eye: [0, .82, .55], wheels: [[0, -1.12, -1.55], [-1.05, -1.12, .5], [1.05, -1.12, .5]], hull: [[0, 0, -2.6], [-3.9, -.1, 0], [3.9, -.1, 0], [0, .2, 3.9], [0, -.55, 0], [0, 1, .5]], cam: 11, turn: .95 },
  heron: { name: 'Heron', group: 'Small', about: 'A seaplane. Lands on any water, and on runways.', mass: 2300, area: 27, power: 430e3, thrust: 11500, lift: 5, zero: .36, stall: .28, drag: .046, induced: .05, flapLift: .6, flapDrag: .05, vref: 54, floats: true,
    pitch: 4.2, roll: 4.2, yaw: 2.2, firm: 8, arrow: 2.8, damp: [3.4, 3.9, 2.2], reach: 58, limit: 4.4, never: 88, minutes: 45, dial: 180, size: 2.6, eye: [0, .95, -1.35], wheels: [[0, -2.02, -2.7], [-1.45, -2.02, .9], [1.45, -2.02, .9]], hull: [[0, -.1, -4.1], [-7.4, 1.45, 0], [7.4, 1.45, 0], [0, .6, 5.6], [0, -.9, 0], [0, 1.6, 0]], cam: 18, turn: .7 },
  kite: { name: 'Kite', group: 'Small', about: 'A glider with no engine. A winch pulls you up; then find rising air under clouds and over hills.', mass: 480, area: 13, power: 0, thrust: 0, winch: 6200, lift: 5.7, zero: .4, stall: .25, drag: .011, induced: .018, flapLift: .3, flapDrag: .03, vref: 34,
    pitch: 4.6, roll: 4, yaw: 2.4, firm: 8, arrow: 2.6, damp: [3.6, 3.6, 2.4], reach: 55, limit: 5.3, never: 72, minutes: 1e6, dial: 140, size: 1.9, climb: .12, eye: [0, .42, -1.2], wheels: [[0, -.68, -1.9], [-.5, -.68, .45], [.5, -.68, .45]], hull: [[0, 0, -3.2], [-8.6, .85, 0], [8.6, .85, 0], [0, .1, 4.4], [0, -.42, 0], [0, .8, -.6]], cam: 17, turn: .75 },
  hummingbird: { name: 'Hummingbird', group: 'Small', about: 'A helicopter. Hovers with the power at half, and lands anywhere flat.', mass: 2200, area: 10, power: 5e5, thrust: 0, rotor: true, vref: 40, drag: .3, stall: .3, lift: 0, zero: 0, induced: 0, flapLift: 0, flapDrag: 0, firm: 0, arrow: 0, damp: [2, 2, 2],
    pitch: 5, roll: 5, yaw: 3, reach: 40, limit: 3.6, never: 88, minutes: 35, dial: 180, size: 1.8, eye: [0, .18, -1.35], wheels: [[0, -1.62, -1.9], [-1.15, -1.62, .9], [1.15, -1.62, .9]], hull: [[0, -.3, -2.9], [-4.6, 1.75, 0], [4.6, 1.75, 0], [0, .9, 6.9], [0, -1, 0], [0, 1.9, 0]], cam: 16 },
  kestrel: { name: 'Kestrel', group: 'Jets', about: 'A training jet. Fast, needs a long runway.', mass: 4300, area: 19, power: 0, thrust: 19500, lift: 4.6, zero: .16, stall: .27, drag: .03, induced: .075, flapLift: .5, flapDrag: .06, vref: 95, folds: true,
    pitch: 6.5, roll: 10, yaw: 2.6, firm: 9, arrow: 3.6, damp: [3.8, 4.4, 2.6], reach: 66, limit: 8, never: 260, minutes: 24, dial: 480, eye: [0, 1.02, -2.35], wheels: [[0, -1.5, -3.6], [-1.35, -1.5, .9], [1.35, -1.5, .9]], hull: [[0, -.1, -6], [-4.6, -.2, 2], [4.6, -.2, 2], [0, .3, 5.6], [0, -.75, 0], [0, 1.2, -1.5]], cam: 18, turn: .68 },
  peregrine: { name: 'Peregrine', group: 'Jets', about: 'A fighter jet. Full power lights the afterburner: enormous push, enormous thirst.', mass: 9800, area: 29, power: 0, thrust: 62000, burner: 1.75, lift: 4, zero: .12, stall: .36, drag: .036, induced: .11, flapLift: .5, flapDrag: .05, vref: 120, folds: true, flares: true,
    pitch: 8, roll: 15, yaw: 3, firm: 8, arrow: 3.8, damp: [4.2, 4.8, 3.2], reach: 74, limit: 10, never: 430, minutes: 20, dial: 900, eye: [0, 1.12, -3.9], wheels: [[0, -1.75, -4], [-1.45, -1.75, 1.3], [1.45, -1.75, 1.3]], hull: [[0, -.1, -7.8], [-5, -.05, 2.6], [5, -.05, 2.6], [0, .2, 7.1], [0, -.95, 0], [0, 1.3, -3]], cam: 24, turn: .75 },
  albatross: { name: 'Albatross', group: 'Big', about: 'An airliner with 150 seats. Heavy and slow to answer: plan ahead, and let the autopilot help.', mass: 58e3, area: 124, power: 0, thrust: 215e3, twin: 5.6, lift: 5.2, zero: .32, stall: .25, drag: .03, induced: .042, flapLift: .95, flapDrag: .06, vref: 108, folds: true,
    pitch: 2.1, roll: 2.6, yaw: 1, firm: 4.2, arrow: 1.7, damp: [2.6, 2.6, 2], reach: 32, limit: 2.8, never: 235, minutes: 70, dial: 480, size: 8, climb: .22, eye: [0, 1.35, -14.3], wheels: [[0, -3.35, -11.5], [-3.6, -3.35, 1.8], [3.6, -3.35, 1.8]], hull: [[0, -.3, -17.4], [-17, .3, 4.5], [17, .3, 4.5], [0, 1.2, 17.6], [0, -2.1, 0], [0, 2.2, 0], [-5.6, -2.5, -1], [5.6, -2.5, -1]], cam: 56, turn: .34 },
  pelican: { name: 'Pelican', group: 'Big', about: 'A cargo plane with four propellers. Carries anything, and lands on short fields.', mass: 34e3, area: 152, power: 10.6e6, thrust: 205e3, twin: 5, lift: 5.2, zero: .36, stall: .27, drag: .036, induced: .042, flapLift: 1, flapDrag: .07, vref: 80, folds: true,
    pitch: 2.4, roll: 2.7, yaw: 1.1, firm: 4.6, arrow: 1.8, damp: [2.7, 2.7, 2], reach: 34, limit: 3, never: 165, minutes: 70, dial: 320, size: 7, climb: .26, eye: [0, 1.7, -9.9], wheels: [[0, -2.75, -9], [-2.2, -2.75, 1.4], [2.2, -2.75, 1.4]], hull: [[0, -.2, -13.2], [-19.5, 2.6, -1], [19.5, 2.6, -1], [0, 2.6, 14.4], [0, -2.1, 0], [0, 2.9, 0]], cam: 52, turn: .38 },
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
/** What can break, from 0 (new) to 1 (gone). engine2 is the right one, where there are two sides. */
export const whole = () => ({ left: 0, right: 0, engine: 0, engine2: 0, gear: 0, flaps: 0 });
export function plane(kind, p, heading, speed = 0, pitch = 0) {
  const s = PLANES[kind], q = turned(heading, pitch), f = rotate(q, [0, 0, -1]);
  return { kind, spec: s, p: [...p], q, v: f.map(v => v * speed), w: [0, 0, 0], throttle: speed ? .6 : 0, engine: speed ? .6 : 0, flaps: 0, flap: 0, stick: [0, 0], rudder: 0, brake: 0, surfaces: [0, 0, 0],
    speed, alpha: 0, beta: 0, load: 1, ground: false, wheels: 0, stalled: false, crashed: null, touch: null, spin: 0, time: 0,
    mass: s.mass, fuel: 1, heat: .4, ice: 0, warm: false, gear: 1, gearUp: false, hurt: whole(), care: false, burning: false, winched: speed > 0, news: [] };
}

const STEP = 1 / 240;
/** The top of what you can stand on at x, z: the ground, or a roof or bridge that y is not far below. */
function floor(a, world, x, y, z) { let h = world.height(x, z); for (const b of a.roofs || []) { const top = b[1] + b[6]; if (top <= h || y < top - 1.6) continue; const u = x - b[0], w = z - b[2]; if (Math.abs(u * b[3] - w * b[4]) < b[5] && Math.abs(u * b[4] + w * b[3]) < b[7]) h = top; } return h; }
/** world: height(x, z), wind(p) -> [x, y, z], hit(p) -> why this point is inside something, or null, and roofs(p) -> flat tops near p that can be landed on. */
export function fly(a, dt, world, easy = true) {
  a.left = Math.min((a.left || 0) + dt, .1); a.roofs = world.roofs?.(a.p);
  while (a.left >= STEP) { a.left -= STEP; if (!a.crashed) step(a, STEP, world, easy); }
}
function step(a, dt, world, easy) {
  const s = a.spec, wind = world.wind ? world.wind(a.p) : [0, 0, 0], big = s.size > 5, hurt = a.hurt; a.time += dt;
  if (hurt.flaps < 1) a.flap += clamp(a.flaps - a.flap, -dt * .6, dt * .6) * (big ? .4 : 1); a.engine += ((a.fuel > 0 ? a.throttle : 0) - a.engine) * dt * (s.rotor ? 3 : big ? .55 : s.power ? 2.5 : .9);
  if (s.folds) a.gear += clamp((a.gearUp ? 0 : 1) - a.gear, -dt * .35, dt * .35);
  const air = unrotate(a.q, [a.v[0] - wind[0], a.v[1] - wind[1], a.v[2] - wind[2]]), V = Math.hypot(...air), u = Math.max(-air[2], .1);
  const m0 = a.mass, alpha = a.alpha = V > 3 ? Math.atan2(-air[1], u) : 0, beta = a.beta = V > 3 ? Math.asin(clamp(air[0] / V)) : 0; a.speed = V;
  const rho = 1.225 * Math.exp(-Math.max(a.p[1], 0) / 9000), qS = .5 * rho * V * V * s.area, k = V / s.vref, k2 = Math.min(k * k, 2.6);
  // Lift grows with the angle of the wing until it stalls, then most of it goes
  const line = s.zero + s.lift * alpha + s.flapLift * a.flap, over = Math.max(0, Math.abs(alpha - .02) - s.stall), gone = 1 - Math.exp(-over * over * 220);
  let CL = line * (1 - gone) + gone * Math.sin(2 * alpha) * .75; const CD = s.drag + s.induced * CL * CL + s.flapDrag * a.flap + gone * 1.1 * Math.sin(alpha) ** 2 + .5 * beta * beta;
  const lost = (hurt.left + hurt.right) / 2; CL *= 1 - .4 * lost - .3 * a.ice;
  let drag = CD + (s.power && !s.rotor && hurt.engine >= 1 ? .02 : 0) + .05 * lost + .035 * a.ice + (s.folds ? .018 * a.gear : 0) + (!a.ground && a.brake ? .055 : 0); if (a.ground && a.wheels > 1 && a.brake && a.throttle < .1) { CL *= .25; drag += s.power ? .03 : .22; }                 // spoilers: the weight goes on the wheels, so they can brake
  a.stalled = !s.rotor && over > 0 && V > 8 && a.wheels < 2;
  const agl = a.p[1] - world.height(a.p[0], a.p[2]); if (agl < 12) CL *= 1 + .1 * (1 - agl / 12);            // the cushion of air near the ground
  const F = [0, 0, 0];
  if (V > .5 && !s.rotor) {
    const d = air.map(v => -v / V), side = Math.hypot(d[1], d[2]) || 1, up = [0, -d[2] / side * -1, d[1] / side * -1];       // up: square to the air, in the plane of symmetry
    if (up[1] < 0) { up[1] *= -1; up[2] *= -1; }
    for (let i = 0; i < 3; i++) F[i] += d[i] * qS * drag + up[i] * qS * CL; F[0] -= qS * 1.1 * beta;
  }
  const thin = rho / 1.225, well = [1 - Math.min(hurt.engine, 1) * (hurt.engine >= 1 ? 1 : .7), 1 - Math.min(hurt.engine2, 1) * (hurt.engine2 >= 1 ? 1 : .7)], both = s.twin ? (well[0] + well[1]) / 2 : well[0]; a.burning = !!s.burner && a.throttle > .97 && a.engine > .85 && a.fuel > 0 && hurt.engine < 1;
  let push = (s.power ? Math.min(s.thrust, s.power * .82 / Math.max(V, 1)) : s.thrust * (1 - .15 * Math.min(V / 200, 1))) * a.engine * thin * (a.burning ? s.burner : 1) * (a.warm ? .93 : 1);
  if (s.winch) { if (!a.winched && a.throttle > .1) { push = s.winch; if (agl > 420) { a.winched = true; a.news.push('winch'); } } a.engine = 0; if (a.ground && V < 2 && a.throttle < .1) a.winched = false; }
  if (!s.rotor) F[2] -= push * both;

  // What the pilot asks for: roll, pitch, yaw, each -1 to 1
  const now = angles(a.q); let roll = a.stick[0], pull = a.stick[1], yaw = a.rudder;
  const flying = a.wheels < 2;
  if (easy) {
    if (flying) {
      const bank = a.stick[0] * s.reach * Math.PI / 180, path = Math.asin(clamp((a.v[1] - (s.winch ? wind[1] : 0)) / Math.max(Math.hypot(...a.v), 1))), slowest = Math.sqrt(2 * a.mass * G / (rho * s.area * (s.zero + s.lift * s.stall * .9 + s.flapLift * a.flap))), want = Math.min(a.stick[1] * (s.climb || (s.power ? .42 : .5)) + (a.trim || 0), Math.max((V / slowest - 1.15) * 1.1, -.22));
      roll = clamp((bank - now.bank) * 1.9 + a.w[2] * .28);
      const curve = G * Math.tan(clamp(now.bank, -1.3, 1.3)) * Math.sin(now.bank) / Math.max(V, 20);
      let rate = clamp((want - path) * 1.5, -.5, .5) * clamp(k, .5, 1.2) + curve;
      const room = s.stall - .07 - alpha; if (room < .1) rate = Math.min(rate, (room - .02) * 5);                 // never lets the wing stall
      const hold = clamp((rate - a.w[0]) * 1.5, -1, 1) + s.firm * alpha / s.pitch / 1; pull = clamp(hold, -1.2, 1.2);
      yaw = clamp(yaw + beta * 2.4);
    } else { yaw = clamp(a.stick[0] + a.rudder); roll = clamp(-now.bank * 3); pull = clamp(a.stick[1] - (V > s.vref * .62 ? -.12 : 0)); }
  } else if (!flying) yaw = clamp(a.rudder + a.stick[0] * .6);
  const ease = Math.min(1, dt * 14); a.surfaces[0] += (clamp(roll) - a.surfaces[0]) * ease; a.surfaces[1] += (clamp(pull, -1.2, 1.2) - a.surfaces[1]) * ease; a.surfaces[2] += (clamp(yaw) - a.surfaces[2]) * ease;
  // Easy mode helps the turn along: full stick swings the whole flight round, and the air brake makes it tighter still
  if (easy && flying && !s.rotor && s.turn) { const lean = Math.abs(now.bank) * 180 / Math.PI / s.reach, much = clamp((Math.min(lean, Math.abs(a.stick[0])) - .3) / .6, 0, 1), want = s.turn * (a.brake ? 1.45 : 1) * clamp(k * 1.4, 0, 1), own = G * Math.tan(clamp(Math.abs(now.bank), 0, 1.3)) / Math.max(V, 20), more = Math.sign(now.bank) * (now.bank * a.stick[0] > 0 ? 1 : 0) * much * Math.max(0, want - own);
    if (more && Math.abs(a.stick[1]) < .1 && a.v[1] < 0 && a.speed > s.vref * .6) a.v[1] *= 1 - Math.min(1, dt * 1.2 * much);      // and holds its height in the turn
    a.swing = (a.swing || 0) + (more - (a.swing || 0)) * Math.min(1, dt * 4); if (Math.abs(a.swing) > 1e-4) { const t = a.swing * dt, c = Math.cos(t), n = Math.sin(t), [vx, , vz] = a.v, [x, y, z, w] = a.q, h = -t / 2, S = Math.sin(h), C = Math.cos(h); a.v[0] = vx * c - vz * n; a.v[2] = vx * n + vz * c; a.q = [C * x + S * z, C * y + S * w, C * z - S * x, C * w - S * y]; } } else a.swing = 0;
  const [ail, ele, rud] = a.surfaces, limp = 1 - gone * .7;
  // Turning: x nose up, y nose left, z left wing down
  const shove = world.shake?.(a.p) || 0, wob = k => Math.sin(a.time * k) + Math.sin(a.time * k * 1.7 + 2) + Math.sin(a.time * k * 2.9 + 4); let M = [
    k2 * (s.pitch * ele - s.firm * alpha) - s.damp[0] * k * a.w[0],
    k2 * (-s.yaw * rud - s.arrow * beta) - s.damp[1] * .6 * k * a.w[1],
    k2 * (-s.roll * ail * limp - .8 * beta) - s.damp[2] * k * a.w[2] - gone * k * Math.sin(a.time * 2.3) * 1.2,
  ];
  M[2] += k2 * s.roll * 1.25 * (hurt.left - hurt.right); if (s.twin && !a.ground) M[1] += (well[1] - well[0]) * push / s.mass * .5 * s.twin / 10;     // a torn wing drops, a dead engine turns you
  if (shove) { const q = shove * Math.min(k, 1.3) / (big ? 3 : 1); M[0] += wob(2.3) * q * .5; M[1] += wob(1.7) * q * .25; M[2] += wob(2.9) * q; F[1] += wob(3.7) * q * m0 * 1.6; }
  if (s.rotor) M = rotor(a, F, air, V, now, dt, easy, well[0], thin, agl);
  // Wheels: springs with grip
  a.wheels = 0; const m = a.mass, size = s.size || (s.power ? 1.9 : 3.2), out = !s.folds || a.gear > .9, ahead = rotate(a.q, [0, 0, -1]), flat = Math.hypot(ahead[0], ahead[2]) || 1; const P = [0, 0, 0];
  for (let i = 0; i < 3 && out; i++) {
    const arm = rotate(a.q, s.wheels[i]), x = a.p[0] + arm[0], z = a.p[2] + arm[2], top = floor(a, world, x, a.p[1] + arm[1], z), wet = top < world.height(x, z) + .3 && !!world.water?.(x, z) && !world.deck?.(x, z), swim = wet && easy && !s.floats ? (s.hull[4][1] - s.wheels[1][1]) * .98 : 0; let deep = top - swim - (a.p[1] + arm[1]);      // easy mode: every plane floats, on its belly
    if (deep <= 0) continue; if (easy && a.throttle < .1) { const slow = 1 - Math.min(1, dt * (wet ? .3 : .16)); a.v[0] *= slow; a.v[2] *= slow; } if (a.belly) { a.p[1] += Math.max(0, deep - .1); deep = Math.min(deep, .1); a.belly = false; } a.wheels++;
    const spin = rotate(a.q, a.w), at = [a.v[0] + spin[1] * arm[2] - spin[2] * arm[1], a.v[1] + spin[2] * arm[0] - spin[0] * arm[2], a.v[2] + spin[0] * arm[1] - spin[1] * arm[0]];
    if (!a.ground && !a.touch) a.touch = { sink: -a.v[1], speed: V, bank: now.bank, pitch: now.pitch, p: [...a.p], heading: now.heading, time: a.time };
    if (wet && !s.floats && !easy) { a.crashed = 'water'; return; } a.afloat = !!wet;
    if (easy && a.v[1] < -4 && (a.v[1] > -13 || a.soft > a.time - 8)) { a.v[1] = -3; a.w[0] *= .3; a.w[2] *= .3; if (a.care && !(a.bumped > a.time - 1)) { a.bumped = a.time; a.news.push('bump'); } continue; }   // easy mode: the legs swallow a hard landing
    if (-at[1] > (easy ? a.soft > a.time - 8 ? 40 : 13 : 6.5)) { a.crashed = 'hard'; return; } if (a.care && !easy && -at[1] > 3.6 && !(a.bumped > a.time - 1)) { a.bumped = a.time; hurt.gear = Math.min(1, hurt.gear + (-at[1] - 3) * .22); a.news.push('gear'); }
    const N = Math.max(0, m * G / 3 * (deep / .11) - at[1] * m * 2.6);
    const steer = i ? 0 : -a.surfaces[2] * .5 / (1 + V / 9), fx = ahead[0] / flat, fz = ahead[2] / flat, c = Math.cos(steer), n = Math.sin(steer), dx = fx * c + fz * n, dz = fz * c - fx * n;
    const along = at[0] * dx + at[2] * dz, across = at[0] * -dz + at[2] * dx, grip = N * (wet ? .3 : .85), slow = clamp(along * m * 3, -1, 1) * N * (wet ? Math.min(.05 + Math.abs(along) * .012, .24) * (V > s.vref * .55 ? .35 : 1) + (i ? a.brake * .1 : 0) : .018 + (i ? a.brake * .5 * (1 - hurt.gear * .7) : 0) + (world.rough?.(x, z) ? .05 : 0)), hold = clamp(across * m * 5, -grip, grip);
    const f = [-slow * dx + hold * dz, N, -slow * dz - hold * dx]; for (let j = 0; j < 3; j++) P[j] += f[j];
    const t = unrotate(a.q, [arm[1] * f[2] - arm[2] * f[1], arm[2] * f[0] - arm[0] * f[2], arm[0] * f[1] - arm[1] * f[0]]), I = m * size * size; M[0] += t[0] / I; M[1] += t[1] / I; M[2] += t[2] / (I * .8);
  }
  if (a.wheels) { M[0] -= a.w[0] * 1.5; M[2] -= a.w[2] * 2; a.ground = true; a.air = 0; } else { a.air = (a.air || 0) + dt; if (a.air > .6) { a.ground = false; a.touch = null; } }

  const W = rotate(a.q, F); a.load = (F[1] + (a.wheels ? P[1] : 0)) / (m * G); if (a.care) wear(a, dt, V, both); else a.fuel = 1;
  for (let i = 0; i < 3; i++) { a.v[i] += (W[i] + P[i]) / m * dt; a.w[i] = clamp(a.w[i] + M[i] * dt, -6, 6); } a.v[1] -= G * dt;
  if (a.wheels > 1 && a.brake && Math.hypot(...a.v) < .25 && a.engine < .15) { a.v[0] = a.v[2] = 0; a.w[1] = 0; }
  for (let i = 0; i < 3; i++) a.p[i] += a.v[i] * dt;
  const [x, y, z, w] = a.q, [p, q, r] = a.w, h = dt / 2; a.q = [x + h * (w * p + y * r - z * q), y + h * (w * q + z * p - x * r), z + h * (w * r + x * q - y * p), w - h * (x * p + y * q + z * r)]; const len = Math.hypot(...a.q); a.q = a.q.map(v => v / len);
  // Anything but a wheel on something solid is the end of the flight
  for (let i = 0; i < s.hull.length; i++) {
    const c = s.hull[i], o = rotate(a.q, c), pt = [a.p[0] + o[0], a.p[1] + o[1], a.p[2] + o[2]], top = floor(a, world, pt[0], pt[1], pt[2]), low = pt[1] < top - .05, why = low ? (world.deck?.(pt[0], pt[2]) ? 'carrier' : top < world.height(pt[0], pt[2]) + .3 && world.water?.(pt[0], pt[2]) ? 'water' : 'ground') : world.hit?.(pt); if (!why) continue;
    if (easy && !(a.care && !low && (i === 1 || i === 2) && !s.rotor && Math.hypot(...a.v) > s.vref * .7 && hurt[i === 1 ? 'left' : 'right'] < .75) && scrape(a, world, pt, low ? top : null, why, dt)) continue;
    // A wing tip that brushes something is torn, and you may still get home
    const side = i === 1 ? 'left' : i === 2 ? 'right' : null; if (a.care && side && !s.rotor && hurt[side] < .75) { if (!(a.brushed > a.time - .7)) { a.brushed = a.time; hurt[side] = Math.min(1, hurt[side] + (why === 'tree' ? .3 : .45)); a.v = a.v.map(v => v * .9); a.w[1] += side === 'left' ? .5 : -.5; a.news.push(side); } continue; }
    a.crashed = why; return;
  }
}
/** Easy mode: a belly, nose or wing that meets the ground slides on it, and slow bumps only stop you. False when it was a real crash. */
function scrape(a, world, pt, top, why, dt) {
  const s = a.spec, v = Math.hypot(...a.v), H = world.height; if (top === null) { if (v > s.vref * 1.1 && !(a.bumped > a.time - .5)) return false; const roof = (a.roofs || []).some(b => { const over = b[1] + b[6] - pt[1], u = pt[0] - b[0], w = pt[2] - b[2]; return over > 0 && over < 6 && Math.abs(u * b[3] - w * b[4]) < b[5] && Math.abs(u * b[4] + w * b[3]) < b[7]; });
    if (roof) { a.p[1] += 9 * dt; a.v[1] = Math.max(a.v[1], 1); a.v[0] *= 1 - dt; a.v[2] *= 1 - dt; return true; }      // just under the edge of a roof: up and over it
    if (!(a.bumped > a.time - .5)) { a.bumped = a.time; a.news.push('bump'); a.v = why === 'tree' && v > 9 ? a.v.map(q => q * .7) : a.v.map((q, i) => i === 1 ? q * .5 : -q * .3); a.w = a.w.map(q => q * .2); } a.soft = a.time; return true; }
  const x = pt[0], z = pt[2], flat = top > H(x, z) + .3, sx = flat ? 0 : (H(x - 4, z) - H(x + 4, z)) / 8, sz = flat ? 0 : (H(x, z - 4) - H(x, z + 4)) / 8, l = Math.hypot(sx, 1, sz), n = [sx / l, 1 / l, sz / l], into = -(a.v[0] * n[0] + a.v[1] * n[1] + a.v[2] * n[2]), now = angles(a.q); if (into > Math.max(14, s.vref * .4) && !(a.soft > a.time - 8) || Math.abs(now.bank) > 1.6) return false;
  if (!(a.bumped > a.time - 1) && into > 3) { a.bumped = a.time; a.news.push('bump'); }
  a.p[1] += Math.min(top - pt[1], .25); if (into > 0) for (let i = 0; i < 3; i++) a.v[i] += n[i] * into; const slow = 1 - Math.min(1, dt * (why === 'water' ? .8 : .5)); a.v[0] *= slow; a.v[2] *= slow; if (v < 2 && a.throttle < .1) a.v[0] = a.v[2] = 0;
  const hold = 1 - Math.min(1, dt * 6); a.w = a.w.map(q => q * hold); a.w[0] += (Math.atan((sx * Math.sin(now.heading) - sz * Math.cos(now.heading)) * -1) + .03 - now.pitch) * dt * 14; a.w[2] += now.bank * dt * 14;
  if (s.folds && a.gear < .95) { a.belly = true; if (a.gearUp) { a.gearUp = false; a.gearHand = false; } } a.slid = a.time; return true;
}
/** A helicopter: the rotor lifts along its own axis, so leaning is moving. */
function rotor(a, F, air, V, now, dt, easy, well, thin, agl) {
  const s = a.spec, m = a.mass, [x, y] = a.surfaces, on = clamp(a.engine * 6, 0, 1) * well; let lift, M; const level = Math.max(.6, Math.cos(now.bank) * Math.cos(now.pitch));
  if (easy) { const want = (a.throttle - .5) * 2 * (a.throttle > .5 ? 9 : 7); lift = a.ground && a.throttle < .35 ? 0 : m * (G + clamp((want - a.v[1]) * 1.6, -5, 6)) / level; } else lift = m * G * 2 * a.engine;
  if (well < .05 || a.fuel <= 0) lift = m * G * clamp(-a.v[1] / 9, 0, .98) / level + (agl < 14 && a.stick[1] > .3 ? m * 7 : 0);                               // no engine: the falling air keeps the blades turning
  else lift *= Math.min(1, on) * (.4 + .6 * well); F[1] += clamp(lift, 0, m * G * 1.9 * thin); for (let i = 0; i < 3; i++) F[i] -= air[i] * m * (.018 + V * .00095) * (i === 1 ? 1.5 : i === 0 ? 1.6 : 1);
  const fast = clamp((V - 6) / 14, 0, 1), rudder = a.surfaces[2]; if (a.ground && a.wheels > 1 && lift < m * G * .8) return [-a.w[0] * 4, -a.w[1] * 4, -a.w[2] * 4];
  if (easy) { const pitch = clamp(y, -1, 1) * .38, bank = clamp(a.stick[0], -1, 1) * .62 * (.25 + .75 * fast), rate = G * Math.tan(clamp(now.bank, -1, 1)) / Math.max(V, 9) * fast + a.stick[0] * .9 * (1 - fast) + a.rudder * .9; M = [(clamp(a.stick[1], -1, 1) * .38 - now.pitch) * 9 - a.w[0] * 5, (-rate - a.w[1]) * 4, -(bank - now.bank) * 9 - a.w[2] * 5]; void pitch; }
  else M = [y * 3.2 - a.w[0] * 1.8, -rudder * 2.5 - a.w[1] * 1.8 - a.beta * fast * 1.5, -x * 3.6 - a.w[2] * 2]; return M;
}
/** Fuel, heat, and what too much speed, weight or heat does to a plane. */
function wear(a, dt, V, well) {
  const s = a.spec, h = a.hurt, e = a.engine; if (s.minutes < 1e5) { const had = a.fuel; a.fuel = Math.max(0, a.fuel - dt * (.1 + .9 * e) * (a.burning ? 3.6 : 1) * (e > .01 ? 1 : 0) * (1 + (h.leak || 0) * 8) / (s.minutes * 60)); if (had > .15 && a.fuel <= .15) a.news.push('low'); if (had > 0 && !a.fuel) a.news.push('dry'); }
  a.mass = s.mass * (1 - .14 * (1 - a.fuel)) + (a.cargo || 0);
  const want = .3 + .5 * e * e + (a.throttle > .97 ? .22 : 0) + (a.burning ? .28 : 0) + (1 - well) * .3 - .12 * Math.min(V / s.vref, 1.4); if (!s.winch) { const was = a.heat; a.heat += (want * (e > .02 ? 1 : .3) - a.heat) * dt / 26; if (was < .92 && a.heat >= .92) a.news.push('hot'); if (a.heat > 1) { const b = h.engine; h.engine = Math.min(1, h.engine + dt * (a.heat - .97) * .16); if (b < 1 && h.engine >= 1) a.news.push('fire'); } }
  const most = s.limit, g = a.load, hard = Math.max(g - most, -.5 * most - g, 0), quick = Math.max(V / s.never - 1, 0); if ((hard > 0 && !a.wheels) || quick) { const d = dt * (hard * .28 + quick * 2.4), side = Math.sin(a.time * 3) > 0 ? 'left' : 'right', was = h[side]; h[side] = Math.min(1, h[side] + d); if (Math.floor(was * 4) !== Math.floor(h[side] * 4)) a.news.push(quick ? 'speed' : 'strain'); }
  const most2 = s.flapMost || s.vref * 1.15; if (!s.rotor && a.flap > .1 && V > most2 && h.flaps < 1) { h.flaps = Math.min(1, h.flaps + dt * (V / most2 - 1) * 1.1); if (h.flaps >= 1) a.news.push('flaps'); }
  if (s.folds && a.gear > .5 && V > s.vref * 1.75 && h.gear < 1) { h.gear = Math.min(1, h.gear + dt * .06); if (h.gear >= 1) a.news.push('gear'); }
  if (a.iceAir) a.ice = Math.min(1, a.ice + dt * a.iceAir * (a.warm ? -.05 : .02)); else a.ice = Math.max(0, a.ice - dt * (a.warm ? .06 : .015)); if (a.ice < 0) a.ice = 0;
}
/** Breaks something on purpose: a test, or a surprise in the air. */
export function fail(a, what) { a.hurt[what] = 1; a.news.push(what === 'engine' || what === 'engine2' ? 'engine' : what); }
/** Holds a heading, height and speed. to: { heading, height, speed }. */
export function autopilot(a, to, dt) {
  const n = angles(a.q), off = ((to.heading - n.heading + 3 * Math.PI) % (2 * Math.PI)) - Math.PI, s = a.spec, ease = (v, w) => v + clamp(w - v, -dt * 1.5, dt * 1.5);
  const path = clamp((to.height - a.p[1]) * .012 / (s.vref / 50) - a.v[1] * .02 / (s.vref / 50), -.7, .8); a.stick[0] = ease(a.stick[0], clamp(off * 1.6, -.8, .8)); a.stick[1] = ease(a.stick[1], path);
  a.push = clamp((a.push ?? a.throttle) + clamp((to.speed - a.speed) * .012, -.2, .2) * dt - clamp(a.speed - (a.sped ?? a.speed), -1, 1) * .05, .02, .95); a.sped = a.speed; a.throttle = a.push; a.rudder = 0; a.brake = 0;
}

/** Points for a landing, 0 to 1000. strip: { x, z, heading, length, width }, aim: metres past the near end to touch down. */
export function judge(touch, strip, stop, aim = 180) {
  const dir = Math.abs(((touch.heading - strip.heading + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) > Math.PI / 2 ? -1 : 1, fx = Math.sin(strip.heading) * dir, fz = -Math.cos(strip.heading) * dir;
  const local = p => [(p[0] - strip.x) * fx + (p[2] - strip.z) * fz + strip.length / 2, (p[0] - strip.x) * -fz + (p[2] - strip.z) * fx], [along, off] = local(touch.p), [end, endOff] = local(stop);
  const on = along > -5 && along < strip.length && Math.abs(off) < strip.width / 2 + 2, stayed = end < strip.length + 10 && Math.abs(endOff) < strip.width / 2 + 4;
  const soft = clamp(1 - Math.max(0, touch.sink - .5) / 4, 0, 1), middle = clamp(1 - Math.abs(off) / (strip.width / 2), 0, 1), spot = clamp(1 - Math.abs(along - aim) / (strip.length * .5), 0, 1), level = clamp(1 - Math.abs(touch.bank) / .25, 0, 1);
  return { on, soft, middle, spot, level, points: !on ? 0 : Math.round((soft * 450 + middle * 250 + spot * 200 + level * 100) * (stayed ? 1 : .6)), stayed, feet: Math.round(touch.sink * FOOT * 60), off, along };
}

/** Speeds in knots: the end of the dial, and the coloured bands on it. */
export function limits(a) { const s = a.spec, never = s.never * KNOT, top = s.dial || (s.power ? (s.vref > 55 ? 240 : 160) : 480), stall = s.rotor ? 0 : Math.sqrt(2 * (a.mass || s.mass) * 9.81 / (1.225 * s.area * 1.55)) * KNOT; const step = [5, 10, 15, 20, 30, 50, 60, 100].find(v => top / v <= 18); return { top, step, stall, bands: [[stall * .86, stall * 1.55, '#ffffffc0'], [stall, Math.min(top, never) * .8, '#4fd46b'], [Math.min(top, never) * .8, Math.min(top, never), '#ffd84d'], [Math.min(top, never), top, '#ff3346']] }; }
