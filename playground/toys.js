// The toy box. Each toy: name, and make(stage, at, on): puts it at a place; `on` is the thing it was let go over, for toys that stick.
import { V } from '/playground/phys.js?v=20261230020032';
import { Doll } from '/playground/doll.js?v=20261230020032';
import { Quaternion } from '/vendor/three.js?v=20261230020032';

const PI = Math.PI, UP = V(0, 1, 0);
const box = (w, h, d, c, m = 'matte', at = [0, 0, 0], turn = [0, 0, 0]) => ({ g: ['box', w, h, d], m, c, at, turn }), can = (r, h, c, m = 'matte', at = [0, 0, 0], turn = [0, 0, 0]) => ({ g: ['can', r, h], m, c, at, turn }), ball = (r, c, m = 'matte', at = [0, 0, 0], scale = [1, 1, 1]) => ({ g: ['ball', r], m, c, at, scale });
const pick = list => list[Math.random() * list.length | 0];
export { box, can, ball };

export function crateParts(s, c = 0xd9a05b) { const e = s * .15, o = s / 2 - e / 2 + .006, d = 0xb57a3c, l = []; for (const a of [-1, 1]) for (const b of [-1, 1]) l.push(box(s + .02, e, e, d, 'wood', [0, a * o, b * o]), box(e, s + .02, e, d, 'wood', [a * o, 0, b * o]), box(e, e, s + .02, d, 'wood', [a * o, b * o, 0])); return [box(s - .05, s - .05, s - .05, c, 'wood'), ...l]; }
const DUCK = 0xffd21f;
export const duckParts = (k = 1) => [ball(.42 * k, DUCK, 'gloss', [0, 0, 0], [.86, .66, 1.08]), ball(.25 * k, DUCK, 'gloss', [0, .36 * k, .22 * k]), { g: ['cone', .13 * k, .24 * k], m: 'gloss', c: DUCK, at: [0, .13 * k, -.42 * k], turn: [-.7, 0, 0] }, { g: ['ball', .11 * k], m: 'gloss', c: 0xff7a1a, at: [0, .32 * k, .46 * k], scale: [1.15, .42, 1] }, ...[1, -1].flatMap(s => [ball(.042 * k, 0x15171c, 'gloss', [s * .11 * k, .44 * k, .42 * k]), ball(.2 * k, 0xffc400, 'gloss', [s * .3 * k, .04 * k, -.06 * k], [.38, .62, 1.15])])];

const BALLOONS = [0xff3b4e, 0x2f8cff, 0xffc52e, 0x33c46b, 0xb061ff, 0xff7ac0];
export const TOYS = {
  cat: { name: 'Cat', make: (s, at) => s.addDoll(at, 'cat') },
  dummy: { name: 'Dummy', make: (s, at) => s.addDoll(at, 'dummy') },
  crate: { name: 'Crate', make: (s, at) => s.w.add({ shape: ['box', .7, .7, .7], at, mass: 13, floats: 2.3, stuff: 'wood', parts: crateParts(.7) }) },
  beach: { name: 'Beach ball', make: (s, at) => s.w.add({ shape: ['ball', .4], at, mass: 1.6, bounce: .82, rub: .5, floats: 7, round: true, stuff: 'rubber', drag: .8, parts: [{ g: ['beach', .4], m: 'gloss', c: 0xffffff }] }) },
  bowling: { name: 'Bowling ball', make: (s, at) => s.w.add({ shape: ['ball', .22], at, mass: 11, bounce: .08, rub: .25, floats: .7, round: true, fast: true, stuff: 'stone', parts: [ball(.22, 0x2b2f7e, 'gloss'), ...[[.05, .04], [-.05, .04], [0, -.05]].map(([x, y]) => ball(.026, 0x0a0b16, 'matte', [x, y, .205]))] }) },
  duck: { name: 'Big duck', make: (s, at) => s.w.add({ shape: ['many', [[['ball', .32], [0, -.02, .08]], [['ball', .31], [0, -.02, -.14]], [['ball', .24], [0, .36, .22]]]], at, mass: 5, floats: 3.4, bounce: .55, stuff: 'rubber', squeak: true, parts: duckParts() }) },
  plank: { name: 'Plank', make: (s, at) => s.w.add({ shape: ['box', 2.6, .09, .42], at, mass: 8, floats: 1.8, stuff: 'wood', parts: [box(2.6, .09, .42, 0xc98f4e, 'wood'), box(.06, .1, .43, 0x9a6530, 'wood', [1.05, 0, 0]), box(.06, .1, .43, 0x9a6530, 'wood', [-1.05, 0, 0])] }) },
  barrel: { name: 'Boom barrel', make: (s, at) => s.w.add({ shape: ['can', .3, .86], at, mass: 14, floats: 1.9, stuff: 'metal', fragile: 7.5, onBreak: t => s.boom(t.com.clone(), 200, 5.5, t), parts: [can(.3, .84, 0xe2372f, 'gloss'), ...[-.41, -.14, .14, .41].map(y => can(.315, .035, 0xb3231d, 'metal', [0, y, 0])), can(.303, .2, 0xffd23e, 'matte', [0, 0, 0])] }) },
  balloon: { name: 'Balloon', sticks: 'Let go on something to tie it on', make: (s, at, on, hit) => s.balloon(at, on, hit, pick(BALLOONS)) },
  rocket: { name: 'Rocket', sticks: 'Let go on something to strap it on', make: (s, at, on, hit) => s.rocket(at, on, hit) },
  chute: { name: 'Parachute', sticks: 'Let go on something to strap it on', make: (s, at, on, hit) => s.chute(at, on, hit) },
  bomb: { name: 'Bomb', make: (s, at) => s.w.add({ shape: ['ball', .27], at, mass: 9, floats: .9, round: true, stuff: 'metal', fuse: 2.8, parts: [ball(.27, 0x23262f, 'gloss'), can(.09, .1, 0x3a3f4b, 'metal', [0, .27, 0]), can(.018, .2, 0xe8d8b0, 'matte', [.02, .38, 0], [0, 0, -.3])] }) },
  jelly: { name: 'Jelly', make: (s, at) => s.jelly(at, .95, pick([0xff4f7b, 0x3ccf6e, 0xff9d2e, 0x9b6bff])) },
  glass: { name: 'Glass', make: (s, at) => s.glass(at, 1.7, 1.7) },
  trampoline: { name: 'Trampoline', make: (s, at) => s.trampoline(at) },
  fan: { name: 'Fan', make: (s, at) => s.fan(at) },
  plane: { name: 'Paper plane', make: (s, at) => s.paperPlane(at) },
  anvil: { name: 'Anvil', make: (s, at) => s.w.add({ shape: ['many', [[['box', .95, .22, .36], [.05, .2, 0]], [['box', .3, .26, .24], [0, 0, 0]], [['box', .62, .14, .4], [0, -.18, 0]]]], at, mass: 95, floats: .13, bounce: .02, fast: true, stuff: 'metal', parts: [box(.78, .22, .36, 0x4a505e, 'metal', [-.03, .2, 0]), { g: ['cone', .11, .34], m: 'metal', c: 0x4a505e, at: [.52, .22, 0], turn: [0, 0, -PI / 2] }, box(.3, .3, .24, 0x3f444f, 'metal'), box(.62, .14, .4, 0x4a505e, 'metal', [0, -.18, 0])] }) },
};
export const brick = (s, at, w, h, d, c, turn, m = 'brick') => s.w.add({ shape: ['box', w, h, d], at, turn, mass: w * h * d * 260, floats: .6, rub: .7, bounce: .02, stuff: 'stone', piece: true, parts: [box(w - .006, h - .006, d - .006, c, m)] });
export const along = (from, to) => { const d = V().copy(to).sub(from), l = d.length(); return { l, mid: V().copy(from).addScaledVector(d, .5), q: new Quaternion().setFromUnitVectors(UP, d.divideScalar(l || 1)) }; };
