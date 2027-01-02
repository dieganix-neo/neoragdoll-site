// The flying school: each lesson is a list of steps, and a step waits until the pilot has done it. No page here, so the tests can fly them.
import { along } from '/flight/ports.js?v=20270102020456';
import { aim } from '/flight/tower.js?v=20270102020456';
const D = Math.PI / 180, KNOT = 1.9438, FOOT = 3.2808, turn = (a, b) => (a - b + 540) % 360 - 180;
// A step: { say, show: the control to light up, ok(i): done?, hold: seconds it must stay true, aim: 'strip' }. i: { kn, ft, up, heading, bank, vs, a, strip, stopped }
const DOWN = [
  { say: 'The runway is ahead. Bring the power down to about 30%.', show: 'power', ok: i => i.a.throttle < .42 },
  { say: 'Press Flaps until they are fully down. You can now fly slowly.', show: 'flaps', ok: i => i.a.flaps === 1 },
  { say: 'Look at the four lights by the runway. Two white and two red is just right. More red: too low, add power.', ok: i => i.up < 45 || i.a.ground, aim: 'strip' },
  { say: 'Power to zero. Just above the ground, pull a little and let it settle.', show: 'power', ok: i => i.a.ground, aim: 'strip' },
  { say: 'You are down! Hold the brake until you stop.', show: 'brake', ok: i => i.stopped },
];
export const LESSONS = [
  { id: 'takeoff', name: 'Take-off', about: 'From the runway into the air.', steps: [
    { say: 'Press Flaps once. Half flaps help you leave the ground sooner.', show: 'flaps', ok: i => i.a.flaps === .5 },
    { say: 'Slide the power all the way up.', show: 'power', ok: i => i.a.throttle > .95 },
    { say: 'Stay on the middle line. Wait for 60 knots.', ok: i => i.kn > 60 },
    { say: 'Now pull the stick towards you, gently.', show: 'stick', ok: i => !i.a.ground && i.up > 8 },
    { say: 'You are flying! Keep climbing to 300 feet above the ground.', ok: i => i.up * FOOT > 300 },
    { say: 'Press Flaps twice to put them away. They only slow you down now.', show: 'flaps', ok: i => i.a.flaps === 0 },
    { say: 'Climb to 700 feet and you have done it.', ok: i => i.up * FOOT > 700 }] },
  { id: 'turning', name: 'Turning', about: 'Turn to a heading and stay level.', air: { up: 420, heading: 0 }, steps: [
    { say: 'You are flying north. Push the stick to the left and hold it. The plane leans and turns.', show: 'stick', ok: i => i.bank < -12 },
    { say: 'Keep turning until the strip at the top shows W, for west. Then let go.', ok: i => Math.abs(turn(i.heading, 270)) < 12 && Math.abs(i.bank) < 9, hold: 1 },
    { say: 'Now a longer one: turn right, all the way to E, for east.', show: 'stick', ok: i => Math.abs(turn(i.heading, 90)) < 12 && Math.abs(i.bank) < 9, hold: 1 },
    { say: 'Last one: turn to S, for south, without going up or down more than 200 feet.', mark: true, ok: i => Math.abs(turn(i.heading, 180)) < 12 && Math.abs(i.bank) < 9 && Math.abs(i.ft - i.marked) < 200, hold: 1 }] },
  { id: 'instruments', name: 'Flying on the dials', about: 'In fog, with only the dials to trust.', weather: 'fog', air: { up: 350, heading: 90 }, view: 'cockpit', steps: [
    { say: 'You can’t see far, so use the dials. The blue and brown one shows if your wings are level. Keep them level.', ok: i => Math.abs(i.bank) < 6, hold: 4 },
    { say: 'The dial marked FEET is your height. Pull gently and climb to 1,800 feet.', show: 'stick', ok: i => i.ft > 1750 && i.ft < 1950 && Math.abs(i.vs) < 700, hold: 1 },
    { say: 'KNOTS is your speed. Use the power to fly between 90 and 110.', show: 'power', ok: i => i.kn > 90 && i.kn < 110, hold: 4 },
    { say: 'The compass shows where you point. Turn to N, for north.', ok: i => Math.abs(turn(i.heading, 0)) < 12 && Math.abs(i.bank) < 9, hold: 2 },
    { say: 'Now go down to 1,200 feet, slowly, with the power low.', ok: i => i.ft < 1260 && i.ft > 1050 && Math.abs(i.bank) < 12, hold: 1 }] },
  { id: 'landing', name: 'Landing', about: 'From the air down to the runway.', approach: 2300, steps: DOWN },
  { id: 'crosswind', name: 'Wind from the side', about: 'Landing when the wind pushes you off the line.', approach: 2300, side: 5, steps: [
    { say: 'The wind blows from the left. Point the nose a little left of the runway, so you fly straight towards it.', ok: i => i.off < 40 && i.out < 1900, aim: 'strip' }, ...DOWN.slice(0, 2),
    { say: 'Keep pointing into the wind. Look where the plane goes, not where the nose points.', ok: i => i.up < 45 || i.a.ground, aim: 'strip' }, DOWN[3], DOWN[4]] },
  { id: 'engine', name: 'Engine out', about: 'The engine stops. Glide to a safe place.', air: { up: 340, heading: 250, x: 2100, z: 1660 }, dead: true, steps: [
    { say: 'The engine has stopped. Don’t worry: a plane without an engine is a glider. Let the nose drop and fly at 75 to 100 knots.', ok: i => i.kn > 70 && i.kn < 105, hold: 4 },
    { say: 'Look for a runway or a flat field. NEO International is marked. Glide to it, or pick any flat place.', ok: i => i.up < 60 || i.a.ground, aim: 'strip' },
    { say: 'Flaps down when you are sure you will get there.', show: 'flaps', ok: i => i.a.flaps > 0 || i.a.ground, aim: 'strip' },
    { say: 'Just above the ground, pull gently and land softly.', ok: i => i.a.ground },
    { say: 'Down safely! Brake until you stop.', show: 'brake', ok: i => i.stopped }] },
  { id: 'licence', name: 'Licence test', about: 'A whole flight with nobody telling you how.', test: true, steps: [
    { say: 'Licence test. Take off and climb to 1,000 feet.', ok: i => i.ft > 1000 && !i.a.ground },
    { say: 'Turn to north and hold it for five seconds.', ok: i => Math.abs(turn(i.heading, 0)) < 15 && Math.abs(i.bank) < 12, hold: 5 },
    { say: 'Climb to 1,500 feet and fly level.', ok: i => i.ft > 1420 && i.ft < 1650 && Math.abs(i.vs) < 500, hold: 2 },
    { say: 'Now go back and land at NEO International. Stop on the runway.', ok: i => i.stopped && i.on, aim: 'strip' }] },
];
/** One lesson while it is flown. The same shape as a Mission. */
export class Lesson {
  constructor(lesson, strip, height, end = 1) { Object.assign(this, { lesson, strip, height, end }); this.step = 0; this.held = 0; this.time = 0; this.done = null; this.pics = []; this.word = ''; this.sink = 0; this.job = lesson; }
  get now() { return this.lesson.steps[this.step]; }
  get to() { return this.now?.aim ? this.strip : null; }
  look(a, up) { const f = [2 * (a.q[0] * a.q[2] + a.q[1] * a.q[3]) * -1, 0, -(1 - 2 * (a.q[0] ** 2 + a.q[1] ** 2))], s = this.strip, [l, r] = along(s, a.p[0], a.p[2]), out = -l * this.end - s.length / 2; const x = a.q, right = 2 * (x[0] * x[1] + x[2] * x[3]), top = 1 - 2 * (x[0] ** 2 + x[2] ** 2); return { a, up, kn: a.speed * KNOT, ft: a.p[1] * FOOT, heading: (Math.atan2(f[0], -f[2]) / D + 360) % 360, bank: Math.atan2(-right, top) / D, vs: a.v[1] * FOOT * 60, off: Math.abs(r), out, on: Math.abs(l) < s.length / 2 + 10 && Math.abs(r) < s.width / 2 + 12, stopped: a.ground && Math.hypot(...a.v) < 1.5, marked: this.marked }; }
  update(dt, a, see) {
    if (this.done) return []; this.time += dt; if (a.touch && a.wheels && a.touch !== this.felt) { this.felt = a.touch; this.sink = Math.max(this.sink, a.touch.sink); } const i = this.look(a, see.up), s = this.now; this.seen = i; if (s.mark && this.marked === undefined) this.marked = i.marked = i.ft;
    if (s.mark && Math.abs(i.ft - this.marked) >= 200) { this.marked = i.ft; this.slips = (this.slips || 0) + 1; } if (!s.ok(i)) { this.held = 0; return []; } this.held += dt; if (this.held < (s.hold || 0)) return []; this.held = 0; this.step++; if (this.now) return [{ sound: 'gate', n: this.step }];
    const feet = Math.round(this.sink * 197), lands = i.stopped, n = lands ? (feet < 260 ? 3 : feet < 480 ? 2 : 1) - (!i.on && !this.lesson.dead && 1 || 0) : this.slips ? 2 : 3; this.done = { stars: Math.max(1, n), lines: [...(lands ? [['Touchdown', `${feet} ft/min`], ['Where', i.on ? 'On the runway' : 'Next to the runway']] : []), ['Time', `${Math.floor(this.time / 60)}:${String(Math.floor(this.time % 60)).padStart(2, '0')}`]] }; return [{ sound: 'done' }];
  }
  target(a) { return !this.done && this.to ? aim(this.strip, this.end, a.p, this.height, this.lesson.dead) : null; }
  get line() { return `${this.lesson.name}   ${Math.min(this.step + 1, this.lesson.steps.length)} of ${this.lesson.steps.length}`; }
}
