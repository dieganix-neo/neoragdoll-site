// The seven worlds. Each one builds itself on a stage and says how it looks: its colours, toys, sliders, buttons and dares.
import { V, clamp, STEP } from '/playground/phys.js?v=20261230020032';
import { Water } from '/playground/water.js?v=20261230020032';
import { Truck, Boat, KINDS } from '/playground/truck.js?v=20261230020032';
import { box, can, ball, brick, crateParts } from '/playground/toys.js?v=20261230020032';
import { Quaternion } from '/vendor/three.js?v=20261230020032';

const PI = Math.PI, UP = V(0, 1, 0), rnd = (a, b) => a + Math.random() * (b - a);
const spinY = a => new Quaternion().setFromAxisAngle(UP, a);
/** A piece of the world that never moves */
const solid = (s, size, at, c, m = 'matte', more = {}) => s.w.add({ shape: ['box', ...size], at, fixed: true, rub: .9, parts: [{ g: ['box', ...size, more.round ?? .06], m, c }], turn: more.turn, scenery: true, ...more });
/** The floating slab everything stands on: a top, and the earth under it */
function slab(s, w, d, top, side, { deep = 2.2, m = 'floor', y = 0 } = {}) { s.w.add({ shape: ['box', w, 1, d], at: V(0, y - .5, 0), fixed: true, rub: .9, ground: true, scenery: true, parts: [{ g: ['box', w, .5, d, .12], m, c: top, at: [0, .25, 0] }, { g: ['box', w - .5, deep, d - .5, .2], m: 'matte', c: side, at: [0, -.1 - deep / 2, 0] }] }); }
const stack = (s, at, size, n, colours, gap = 0) => { const l = []; for (let i = 0; i < n; i++) l.push(brick(s, V(at.x, at.y + size[1] / 2 + i * (size[1] + gap), at.z), ...size, colours[i % colours.length])); return l; };
const near = (a, b, r) => a.distanceTo(b) < r;
// A slider: what it is called, the pictures at its ends, where it starts, and what it does with 0 to 1
const strength = { id: 'strength', name: 'Muscles', ends: ['Noodle', 'Strong'], at: .5, set: (s, v) => { s.strength = v < .04 ? 0 : v < .5 ? .15 + v * 1.7 : 1 + (v - .5) * 3; } };

export const WORLDS = {
  ragdoll: {
    name: 'Ragdoll', colour: '#ff5a3c', sky: ['#ff9d6b', '#ffd9b0', '#ffb489'], light: [0xfff1dc, 2.6, [6, 14, 8]], fill: [0xffe2c8, 0xc9705a, 1.15], start: { look: [0, 1, 1], far: 11, yaw: .5, pitch: .34 },
    toys: ['cat', 'dummy', 'balloon', 'beach', 'bowling', 'trampoline', 'rocket', 'bomb', 'crate', 'plank', 'chute', 'barrel', 'fan', 'jelly', 'anvil', 'duck', 'glass', 'plane'], sliders: [strength],
    buttons: [{ id: 'balls', name: 'Ball rain', act: s => { for (let i = 0; i < 22; i++) s.later(i * .09, () => s.toy(Math.random() < .35 ? 'bowling' : 'beach', V(rnd(-7, 7), rnd(9, 12), rnd(-7, 7)))); } }, { id: 'spin', name: 'Spinner', on: true, act: (s, on) => { s.spinning = on; } }],
    dares: [['ko', 'Knock the dummy out with a punch', s => s.done.punched], ['top', 'Climb to the top of the yellow steps', s => s.hero && near(s.hero.doll.p, V(-8.6, 4, -8), 2.2) && s.hero.doll.grounded], ['fly', 'Fly the cat with balloons', s => s.dolls.some(d => d.skin === 'cat' && d.p.y > 9 && s.w.joints.some(j => j.rope && j.a?.doll === d))]],
    build(s) {
      slab(s, 26, 26, 0xf7c9a0, 0xc8674c);
      s.hero = { kind: 'doll', doll: s.addDoll(V(0, 0, 3), 'cat', { standing: true }) }; for (const [x, z, a] of [[2.6, -.4, 3.4], [-3.4, 1.2, 1.6]]) { const d = s.addDoll(V(x, 0, z), 'dummy', { standing: true, face: V(Math.sin(a), 0, Math.cos(a)) }); d.stays = true; }
      // Steps in the corner, and a slide down
      for (let i = 0; i < 6; i++) solid(s, [2.6, .5 * (i + 1), 1.25], V(-2.2 - i * 1.28 + .6, .25 * (i + 1), -8), [0xffc52e, 0xffb01f][i % 2], 'matte', { turn: spinY(PI / 2), shapeKeep: true }); solid(s, [3.4, 3, 4.2], V(-10.2, 1.5, -8), 0xffc52e);
      solid(s, [2.4, .22, 7.6], V(-10.3, 1.42, -2.55), 0x35b6ff, 'gloss', { turn: new Quaternion().setFromAxisAngle(V(1, 0, 0), .4), rub: .04, slide: true }); for (const x of [-11.55, -9.05]) solid(s, [.14, .5, 7.6], V(x, 1.62, -2.55), 0x1f8fe0, 'gloss', { turn: new Quaternion().setFromAxisAngle(V(1, 0, 0), .4), rub: .04 });
      // The spinner: a padded arm that sweeps round
      const mid = V(7, 0, 5.5); s.spinning = true; let a = 0, speed = 1.5; s.w.add({ shape: ['can', .55, .9], at: V(7, .45, 5.5), fixed: true, scenery: true, parts: [can(.55, .9, 0x2b2f3a, 'matte'), can(.58, .12, 0xff5a3c, 'gloss', [0, .3, 0])] });
      const arm = s.w.add({ shape: ['many', [[['box', 7.6, .36, .36], [0, 0, 0]]]], at: V(7, .78, 5.5), moved: true, rub: .3, bounce: .4, parts: [{ g: ['pill', .19, 7.7], m: 'gloss', c: 0xff3b4e, turn: [0, 0, PI / 2] }, ...[-3, -2, -1, 1, 2, 3].map(x => can(.2, .4, 0xffffff, 'gloss', [x, 0, 0], [0, 0, PI / 2])), can(.4, .5, 0x2b2f3a, 'matte')] });
      s.run.push(() => { speed += ((s.spinning ? 2.0 : 0) - speed) * .02; a += speed * STEP; s.w.moveTo(arm, V(7, .78, 5.5), spinY(a)); });
      // Punch bags on a frame
      for (const x of [3, 9]) solid(s, [.3, 5, .3], V(x, 2.5, -8.5), 0x2b2f3a); solid(s, [6.6, .3, .3], V(6, 5.05, -8.5), 0x2b2f3a);
      for (const [x, c] of [[4.6, 0xff3b4e], [6, 0x35b6ff], [7.4, 0xff3b4e]]) { const b = s.w.add({ shape: ['pill', .34, 1.7], at: V(x, 1.75, -8.5), mass: 24, stuff: 'soft', dampTurn: .4, damp: .1, parts: [{ g: ['pill', .34, 1.7], m: 'gloss', c }, can(.35, .1, 0xffffff, 'matte', [0, .3, 0]), can(.35, .1, 0xffffff, 'matte', [0, -.3, 0])] }); s.w.rope(null, b, V(x, 4.9, -8.5), V(x, 2.6, -8.5), 2.3, { thin: .02, colour: 0x2b2f3a }); }
      s.trampoline(V(-7.5, .21, 6.5), true); s.trampoline(V(-4.8, .21, 8.4), true); solid(s, [3, 2.6, 3], V(-10.4, 1.3, 9.4), 0x7be0c3); solid(s, [2.2, 4.4, 2.2], V(-10.8, 2.2, 5.4), 0x4fcfad);
      // A seesaw
      const post = s.w.add({ shape: ['can', .3, 1.2], at: V(1.2, .3, 8.2), turn: [PI / 2, 0, 0], fixed: true, scenery: true, parts: [can(.3, 1.2, 0x2b2f3a)] }), see = s.w.add({ shape: ['box', 5, .14, 1], at: V(1.2, .68, 8.2), mass: 30, rub: 1, stuff: 'wood', parts: [box(5, .14, 1, 0xc98f4e, 'wood'), box(.3, .16, 1.02, 0xff5a3c, 'matte', [2.3, 0, 0]), box(.3, .16, 1.02, 0xff5a3c, 'matte', [-2.3, 0, 0])] }); s.w.hinge(post, see, V(1.2, .62, 8.2), V(0, 0, 1), { min: -.3, max: .3 });
      const tower = [0xff5a3c, 0xffc52e, 0x35b6ff, 0x7be0c3]; for (let i = 0; i < 4; i++) for (let k = 0; k < 4 - i; k++) s.w.add({ shape: ['box', .72, .72, .72], at: V(8.4 + (k - (3 - i) / 2) * .76, .37 + i * .73, -2.6), mass: 6, stuff: 'soft', floats: 6, parts: [{ g: ['box', .72, .72, .72, .1], m: 'matte', c: tower[(i + k) % 4] }] });
    },
  },

  water: {
    name: 'Water', colour: '#00a5c8', sky: ['#2f9fd8', '#c8f1f2', '#8fdce0'], light: [0xfff6e0, 3, [8, 15, 5]], fill: [0xc8f0ff, 0x2f7f9a, 1.2], start: { look: [0, 3.4, 0], far: 19, yaw: .55, pitch: .33 }, shade: 17,
    toys: ['duck', 'cat', 'crate', 'beach', 'barrel', 'bowling', 'anvil', 'plank', 'balloon', 'bomb', 'rocket', 'dummy', 'trampoline', 'jelly', 'chute', 'plane', 'fan', 'glass'],
    sliders: [{ id: 'waves', name: 'Waves', ends: ['Calm', 'Storm'], at: .16, set: (s, v) => { s.water.waves = v * v * 1.7 + v * .25; } }, { id: 'level', name: 'Water level', ends: ['Empty', 'Full'], at: .72, set: (s, v) => { s.water.want = .06 + v * 4.6; } }],
    buttons: [{ id: 'wave', name: 'Big wave', act: s => { s.water.wave(2.1); s.say('splash', { at: V(-9, s.water.level, 0), v: 9 }); } }, { id: 'whirl', name: 'Whirlpool', act: (s, on) => { s.water.whirling = on; } }],
    dares: [['ride', 'Drive the boat with the cat on board', s => Math.abs(s.hero.boat.speed) > 3 && s.dolls.some(d => d.p.distanceTo(s.hero.boat.body.p) < 1.4 && !d.wet)], ['raft', 'Sink the boat', s => (s.under = s.hero.boat.body.p.y < s.water.level - 1.2 && s.water.level > 2 && !s.hero.boat.body.held ? (s.under || 0) + 1 : 0) > 120], ['spin', 'Get eight things into the whirlpool', s => s.water.whirl > .7 && s.w.things.filter(t => !t.fixed && t.wet > .2 && !t.doll && Math.hypot(t.com.x, t.com.z) < 3.4).length >= 8]],
    build(s) {
      const W = 24, D = 16; s.w.add({ shape: ['box', W + 5, 1, D + 5], at: V(0, -.5, 0), fixed: true, rub: .7, ground: true, scenery: true, parts: [{ g: ['box', W + 5, .5, D + 5, .14], m: 'matte', c: 0xf3e3c0, at: [0, .24, 0] }, { g: ['box', W + 4.4, 2, D + 4.4, .2], m: 'matte', c: 0xd9b98a, at: [0, -1, 0] }, { g: ['tiles', W, D], m: 'tiles', c: 0xffffff, at: [0, .505, 0] }] });
      for (const [w, d, x, z] of [[W + .4, .2, 0, D / 2 + .1], [W + .4, .2, 0, -D / 2 - .1], [.2, D, W / 2 + .1, 0], [.2, D, -W / 2 - .1, 0]]) s.w.add({ shape: ['box', w, 5.6, d], at: V(x, 2.8, z), fixed: true, rub: .1, clear: true, scenery: true, parts: [{ g: ['box', w, 5.6, d, .03], m: 'pane', c: 0xd8f6ff }, { g: ['box', w + .06, .12, d + .08, .04], m: 'matte', c: 0xffffff, at: [0, 2.8, 0] }] });
      s.water = new Water({ x: 0, z: 0, w: W, d: D, level: 3.4, floor: 0 }); s.water.onSplash = (t, at, v) => s.say('splash', { at, v, t });
      // A jetty, rocks and an arch to swim through
      const wood = 0xc98f4e; for (let i = 0; i < 9; i++) solid(s, [2.6, .14, .66], V(9.4, 4.0, -6.9 + i * .72), i % 2 ? wood : 0xbd8142, 'wood', { round: .03 }); for (const [x, z] of [[8.3, -6.6], [10.5, -6.6], [8.3, -3.8], [10.5, -3.8], [8.3, -1.2], [10.5, -1.2]]) s.w.add({ shape: ['can', .16, 4.4], at: V(x, 2.2, z), fixed: true, scenery: true, parts: [can(.16, 4.4, 0x9a6530, 'wood')] });
      const rock = (x, y, z, r, c = 0x8b94a6) => s.w.add({ shape: ['ball', r * .92], at: V(x, y, z), fixed: true, scenery: true, parts: [{ g: ['rock', r], m: 'matte', c, turn: [x, y * 2, z] }] }); rock(-9.4, .4, 5.4, 1.5); rock(-8, .2, 6.6, 1.0, 0x9aa3b4); rock(-10.3, .3, 3.6, .9, 0x9aa3b4); rock(-9.6, 2, 5.7, 1.05); rock(5.8, .1, 6, .8); for (const [x, y, z, r] of [[-5, .5, -5, .9], [-4.4, 1.5, -5, .7], [-3.4, 2.1, -5, .7], [-2.4, 1.6, -5, .7], [-1.8, .6, -5, .9]]) rock(x, y, z, r, 0xf0917e);
      const boat = new Boat(s, V(5.4, 3.6, -3)); s.hero = { kind: 'boat', boat }; s.addDoll(V(9.4, 4.1, -2.4), 'cat', { standing: true, face: V(-1, 0, 0) }).stays = true; s.toy('duck', V(-2, 4.4, 2)); s.toy('crate', V(1, 4.6, 3)); s.toy('beach', V(-4, 4.6, -1)); s.toy('barrel', V(-6, 4.6, 1)); s.toy('crate', V(-3, 4.6, 5));
    },
  },

  air: {
    name: 'Air', colour: '#3f7bff', sky: ['#3d86f0', '#e6f4ff', '#b7dbfb'], light: [0xfff4dc, 2.9, [7, 16, 9]], fill: [0xd8ebff, 0x7da5c9, 1.35], start: { look: [0, 3.6, 0], far: 17, yaw: .4, pitch: .2 }, clouds: true, streaks: true, shade: 15,
    toys: ['balloon', 'plane', 'chute', 'cat', 'beach', 'fan', 'rocket', 'dummy', 'crate', 'plank', 'duck', 'bowling', 'jelly', 'trampoline', 'bomb', 'glass', 'barrel', 'anvil'],
    sliders: [{ id: 'wind', name: 'Wind tunnel', ends: ['Off', 'Hurricane'], at: .62, set: (s, v) => { s.lift.speed = v < .03 ? 0 : 8 + v * 34; } }, { id: 'side', name: 'Side wind', ends: ['Still', 'Gale'], at: 0, set: (s, v) => { s.air.base.set(-v * v * 26, 0, 0); } }],
    buttons: [{ id: 'tornado', name: 'Tornado', act: (s, on) => { s.twist = on; } }, { id: 'planes', name: 'Paper planes', act: s => { for (let i = 0; i < 12; i++) s.later(i * .08, () => s.toys.push(s.paperPlane(V(-9 + rnd(-.6, .6), 6 + rnd(-.8, .8), rnd(-4, 4)), V(rnd(9, 12), 1.5, rnd(-1.5, 1.5)), V(1, .1, 0)))); } }],
    dares: [['sky', 'Keep the cat flying in the wind tunnel for 5 seconds', s => (s.aloft = s.dolls.some(d => d.skin === 'cat' && Math.hypot(d.p.x, d.p.z) < 3 && d.p.y > 2.6 && !d.inHand) ? (s.aloft || 0) + 1 : 0) > 300], ['lift', 'Lift a crate with balloons', s => s.w.joints.some(j => j.rope && j.b.lift && j.a?.mass === 13 && j.a.p.y > 6)], ['storm', 'Put ten things in the tornado', s => s.tw.speed > 10 && s.w.things.filter(t => !t.fixed && (!t.doll || t.limb === 'chest') && t.p.y > 2.5 && Math.hypot(t.p.x - s.tw.at.x, t.p.z - s.tw.at.z) < 6).length >= 10]],
    build(s) {
      slab(s, 26, 20, 0x79bb58, 0xa9764c, { m: 'grass' }); s.air.thick = 3.4;
      // The wind tunnel: a round grating that blows straight up between glass sides
      s.lift = { at: V(0, .2, 0), dir: V(0, 1, 0), reach: 15, wide: 2.5, speed: 21, spread: .012, fade: .62 }; s.air.sources.push(s.lift);
      s.w.add({ shape: ['can', 2.6, .3], at: V(0, .15, 0), fixed: true, scenery: true, parts: [can(2.75, .28, 0xffffff), can(2.45, .31, 0x2b3550, 'metal'), ...[-2, -1.5, -1, -.5, 0, .5, 1, 1.5, 2].map(x => box(.07, .05, Math.sqrt(5.9 - x * x) * 2, 0x8fa3c7, 'metal', [x, .16, 0])), { g: ['ring', 2.65, .13], m: 'gloss', c: 0x3f7bff, at: [0, .15, 0] }] });
      for (let i = 0; i < 16; i++) { if (i === 3 || i === 4 || i === 5) continue; const a = i / 16 * PI * 2; s.w.add({ shape: ['box', 1.12, 5.6, .08], at: V(Math.cos(a) * 2.78, 3, Math.sin(a) * 2.78), turn: spinY(-a + PI / 2), fixed: true, clear: true, rub: .05, scenery: true, parts: [{ g: ['box', 1.11, 5.6, .05, .02], m: 'pane', c: 0xe8f6ff }] }); } s.w.add({ shape: ['ball', .05], at: V(0, -3, 0), fixed: true, parts: [{ g: ['ring', 2.78, .07], m: 'gloss', c: 0xffffff, at: [0, 8.8, 0] }] });
      s.tw = { twister: true, at: V(8, 0, 3), speed: 0, wide: 2.6, tall: 13 }; s.air.sources.push(s.tw); s.run.push(() => { s.tw.speed += ((s.twist ? 30 : 0) - s.tw.speed) * .02; if (s.tw.speed < .3 && !s.twist) s.tw.speed = 0; const t = s.w.t * .33; s.tw.at.set(Math.cos(t) * 7.6, 0, Math.sin(t * 1.4) * 5.6); });
      s.hero = { kind: 'doll', doll: s.addDoll(V(4.6, 0, 1.6), 'cat', { standing: true }) }; s.addDoll(V(0, 3.4, 0), 'dummy').stays = true;
      const mill = V(-9, 0, -5.5); s.w.add({ shape: ['box', 1.7, 6, 1.7], at: V(-9, 3, -5.5), fixed: true, scenery: true, parts: [{ g: ['cyl', .8, 1.25, 6], m: 'matte', c: 0xffffff }, { g: ['cone', 1.05, 1.3], m: 'matte', c: 0xff5a4a, at: [0, 3.6, 0] }, box(.7, 1.4, .3, 0x3a5fae, 'matte', [0, -2.35, 1.16])] });
      const blades = s.w.add({ shape: ['many', [[['box', .8, 7, .12], [0, 0, 0]], [['box', 7, .8, .12], [0, 0, 0]]]], at: V(-9, 5.4, -4.05), mass: 40, dampTurn: .25, drag: 0, parts: [...[0, 1, 2, 3].flatMap(i => { const a = i * PI / 2, r = 1.95; return [{ g: ['box', .12, 3.4, .1, .03], m: 'wood', c: 0x9a6530, at: [-Math.sin(a) * 1.75, Math.cos(a) * 1.75, 0], turn: [0, 0, a] }, { g: ['box', .78, 2.8, .04, .02], m: 'cloth', c: i % 2 ? 0xffffff : 0xff8a7d, at: [-Math.sin(a) * r + Math.cos(a) * .32, Math.cos(a) * r + Math.sin(a) * .32, .03], turn: [0, 0, a] }]; }), can(.24, .5, 0x30343f, 'metal', [0, 0, 0], [PI / 2, 0, 0])] }); s.w.hinge(null, blades, V(-9, 5.4, -4.05), V(0, 0, 1)); s.run.push(() => { s.w.pushWake(blades, V()); s.w.twist(blades, V(0, 0, 150 + s.air.base.length() * 70)); });
      // Flags of real cloth and washing on a line
      for (const [x, z, c] of [[9.8, -7.4, 0xff3b4e], [11, -5, 0xffc52e]]) { s.w.add({ shape: ['can', .07, 5.4], at: V(x, 2.7, z), fixed: true, scenery: true, parts: [can(.06, 5.4, 0xe8ecf4, 'metal'), ball(.12, 0xffc52e, 'metal', [0, 2.75, 0])] }); s.cloth(V(x - 1.12, 4.6, z), 2.1, 1.35, { nx: 13, nz: 9, stand: true, stay: (i, k, nx) => i === nx - 1, c, mass: 1.2, sail: .16 }); }
      for (const p of [[4.5, 5.2, 'beach'], [-4, 5, 'crate'], [-6.4, 2.6, 'crate'], [6.5, -5, 'duck']]) s.toy(p[2], V(p[0], .6, p[1])); s.fan(V(-10.5, .75, 4.5), V(1, 0, 0));
    },
  },

  truck: {
    name: 'Truck', colour: '#f08a00', sky: ['#f7a14e', '#ffe9c4', '#f3b777'], light: [0xffe6bd, 3, [14, 15, 8]], fill: [0xffe8cf, 0x7f8a50, 1.15], start: { look: [0, 2, -42], far: 13, yaw: PI / 2 + .35, pitch: .27 }, shade: 26, fog: [70, 210],
    toys: ['crate', 'cat', 'barrel', 'beach', 'bomb', 'plank', 'duck', 'dummy', 'balloon', 'rocket', 'anvil', 'bowling', 'jelly', 'trampoline', 'glass', 'fan', 'chute', 'plane'],
    sliders: [{ id: 'grip', name: 'Road', ends: ['Ice', 'Sticky'], at: .7, set: (s, v) => { const rub = .03 + v * v * 1.9; s.land.body.SetFriction(rub); s.slip = clamp(.15 + v * 1.3, .15, 1); } }],
    picks: { name: 'Drive', list: Object.entries(KINDS).map(([id, k]) => [id, k.name]), at: 'truck', set: (s, id) => swapTruck(s, id) },
    buttons: [{ id: 'load', name: 'Load crates', act: s => loadUp(s) }, { id: 'trailer', name: 'Trailer', act: (s, on) => { s.withTrailer = on; swapTruck(s, s.hero.truck.kind, true); } }],
    dares: [['lap', 'Drive one lap with every crate still on', s => s.lapDone], ['air', 'Get all wheels off the ground for a whole second', s => (s.flying = s.hero.truck.wheelsOn === 0 && !s.hero.truck.body.held && Math.abs(s.hero.truck.speed) > 4 ? (s.flying || 0) + 1 : 0) > 60], ['jump', 'Cross the shaky bridge', s => { const p = s.hero.truck.body.p; if (p.z < -16 && p.z > -24 && Math.abs(p.x - 9) < 4) s.bridgeA = s.w.t; return s.bridgeA && s.w.t - s.bridgeA < 40 && p.z > 1.5 && Math.abs(p.x - 9) < 4 && p.y > -1; }]],
    status: s => { const n = s.crates?.filter(t => !t.gone).length; return `${Math.abs(s.hero.truck.speed * 2.237) | 0} mph${n ? ` · ${s.hero.truck.onBoard(s.crates)} of ${s.crates.length} crates on` : ''}`; },
    build(s) {
      s.land = land(s); s.hero = { kind: 'truck', truck: null }; s.withTrailer = false; swapTruck(s, 'truck'); loadUp(s);
      s.run.push(() => { const t = s.hero.truck; if (t) { t.update(s.drive || { gas: 0, turn: 0 }); if (t.skid > .3 && t.wheelsOn) s.say('skid', { t }); } }); s.w.after.push(() => s.hero.truck?.after());
      // A lap goes past four places in order, with nothing lost
      const gates = [[45, -8], [6, 15], [-32, 40], [-10, -42]].map(p => V(p[0], 0, p[1])); s.gate = 0; s.run.push(() => { const t = s.hero.truck, g = gates[s.gate], p = t.body.p; if (Math.hypot(p.x - g.x, p.z - g.z) < 11) { s.gate++; if (s.gate === 1) s.lapWith = s.crates?.length && t.onBoard(s.crates) === s.crates.length; if (s.gate === 4) { s.gate = 0; if (s.lapWith && t.onBoard(s.crates) === s.crates.length) s.lapDone = true; } } });
      // The shaky bridge over the gap
      const n = 13, gap = 14.4, first = V(9, 2.04, -16.2), planks = []; for (let i = 0; i < n; i++) { const z = first.z + (i + .5) * gap / n, sag = -.0; planks.push(s.w.add({ shape: ['box', 4.6, .2, gap / n - .08], at: V(9, first.y + sag, z), mass: 420, rub: .9, dampTurn: .8, damp: .25, stuff: 'wood', parts: [box(4.6, .2, gap / n - .08, i % 2 ? 0xc98f4e : 0xb97e3f, 'wood')] })); }
      const link = (a, b, z) => { for (const x of [6.8, 11.2]) s.w.pin(a, b, V(x, first.y, z)); }; link(null, planks[0], first.z); for (let i = 1; i < n; i++) link(planks[i - 1], planks[i], first.z + i * gap / n); link(null, planks[n - 1], first.z + gap);
      for (const [x, z] of [[6.4, -16.6], [11.6, -16.6], [6.4, -1.4], [11.6, -1.4]]) solid(s, [.34, 2.6, .34], V(x, 2.6, z), 0x8a5a2b, 'wood');
      // Things to crash into
      for (let r = 0; r < 4; r++) for (let k = 0; k < 4 - r; k++) s.w.add({ shape: ['can', .3, .86], at: V(-14 + (k - (3 - r) / 2) * .64, .5 + r * .88, -26), mass: 9, stuff: 'metal', floats: 2, parts: [can(.3, .86, 0x2f8cff, 'gloss'), can(.31, .06, 0xffffff, 'matte', [0, .2, 0]), can(.31, .06, 0xffffff, 'matte', [0, -.2, 0])] });
      for (let r = 0; r < 4; r++) for (let k = 0; k < 6; k++) brick(s, V(-26 + (k + (r % 2) * .5) * 1.0, .27 + r * .5 + groundAt(-26, -18), -18), .98, .48, .5, [0xe9e2d2, 0xd96a4a][(r + k) % 2]);
      for (let i = 0; i < 5; i++) s.w.add({ shape: ['can', .36, 5.5], at: V(-1, .37 + (i > 2 ? .64 : 0), -26 + (i % 3) * .74 + (i > 2 ? .37 : 0)), turn: [0, 0, PI / 2], mass: 160, stuff: 'wood', parts: [can(.36, 5.5, 0x8a5a2b, 'wood'), can(.33, 5.52, 0xe6bd84, 'wood')] }); for (const x of [-3, 1]) for (const z of [-26.46, -24.06]) solid(s, [.14, 1.3, .14], V(x, .6, z), 0x5b6170, 'metal');
      s.addDoll(V(-6, groundAt(-6, -36), -36.4), 'cat', { standing: true, face: V(0, 0, -1) }).stays = true; s.addDoll(V(22, groundAt(22, -47), -47.5), 'dummy', { standing: true }).stays = true;
      for (const [x, z] of TREES) { const y = groundAt(x, z), k = .8 + ((x * 7 + z * 3) % 5 + 5) % 5 * .12; s.w.add({ shape: ['can', .28 * k, 4 * k], at: V(x, y + 2 * k, z), fixed: true, scenery: true, parts: [can(.2 * k, 2 * k, 0x7a5230, 'matte', [0, -1.2 * k, 0]), { g: ['cone', 1.5 * k, 2.3 * k], m: 'matte', c: 0x4f8a3c, at: [0, .2 * k, 0] }, { g: ['cone', 1.15 * k, 2 * k], m: 'matte', c: 0x5d9b45, at: [0, 1.4 * k, 0] }, { g: ['cone', .75 * k, 1.5 * k], m: 'matte', c: 0x6cab4f, at: [0, 2.5 * k, 0] }] }); }
    },
  },

  smash: {
    name: 'Smash', colour: '#e8b800', sky: ['#7d8aa3', '#e9e6dc', '#b9bcc4'], light: [0xfff0d6, 2.9, [9, 15, 7]], fill: [0xe6ecf6, 0x8f8672, 1.25], start: { look: [0, 2.4, -1], far: 18, yaw: .38, pitch: .22 }, tool: 'cannon', shade: 16,
    toys: ['bomb', 'barrel', 'bowling', 'rocket', 'anvil', 'cat', 'dummy', 'glass', 'crate', 'balloon', 'plank', 'beach', 'trampoline', 'jelly', 'duck', 'fan', 'chute', 'plane'],
    sliders: [{ id: 'blast', name: 'Explosions', ends: ['Pop', 'Massive'], at: .4, set: (s, v) => { s.blastPower = .35 + v * 1.7; } }],
    buttons: [{ id: 'rebuild', name: 'Build it again', act: (s, _, page) => page?.restart() }, { id: 'air', name: 'Air strike', act: s => { for (let i = 0; i < 7; i++) s.later(i * .28, () => { const b = s.toy('bomb', V(-7 + i * 2.3, 13, rnd(-3, 1))); b.fuse = 1.55; s.w.setV(b, V(2, -3, 0)); }); } }],
    dares: [['flat', 'Flatten the castle', s => s.castle.filter(b => !b.gone && b.p.y > 1.15).length < s.castle.length * .12], ['ball', 'Hit the tower with the wrecking ball', s => s.tower[7].gone || s.tower[7].p.distanceTo(s.tower[7].from) > 1], ['chain', 'Set off three boom barrels at once', s => s.booms?.filter(t => s.w.t - t < 1.2).length >= 3]],
    build(s) {
      slab(s, 30, 24, 0xd9d2c0, 0x8c8371, { m: 'floor' }); s.castle = []; const A = 0xd96a4a, B = 0xe8b06a, C = 0xf0dfc0;
      const wall = (x0, z0, along, n, rows) => { for (let r = 0; r < rows; r++) for (let i = 0; i < n + (r % 2 ? 1 : 0); i++) { const half = r % 2 && (i === 0 || i === n), w = half ? .44 : .9, o = r % 2 ? (i === 0 ? .225 : i === n ? n * .92 - .235 : i * .92) : i * .92 + .46, turn = along ? null : spinY(PI / 2); s.castle.push(brick(s, V(x0 + (along ? o : 0), .235 + r * .465, z0 + (along ? 0 : o)), w, .46, .46, [A, B, A, C][(r * 3 + i) % 4], turn)); } };
      wall(-3.7, .6, true, 3, 5); wall(1.0, .6, true, 3, 5); wall(-3.7, -5.1, true, 8, 5); wall(-3.95, -4.6, false, 5, 5); wall(3.95, -4.6, false, 5, 5);
      s.castle.push(brick(s, V(0, 2.52, .6), 3.2, .3, .6, C)); for (const x of [-3.4, -2.4, -1.4, 1.4, 2.4, 3.4]) s.castle.push(brick(s, V(x, 2.6, .6), .5, .5, .46, C));
      s.addDoll(V(0, 2.7, .6), 'dummy', { standing: true }).stays = true; s.addDoll(V(0, 0, -2.4), 'cat', { standing: true }).stays = true; s.toy('barrel', V(-1.6, .45, -3)); s.toy('barrel', V(1.9, .45, -3.4)); s.toy('barrel', V(2.6, .45, -2.8));
      // A tall tower and the wrecking ball
      s.tower = []; for (let r = 0; r < 13; r++) for (let i = 0; i < 3; i++) { const o = (i - 1) * .56, odd = r % 2; const b = brick(s, V(9 + (odd ? 0 : o), .26 + r * .505, -3 + (odd ? o : 0)), odd ? 1.66 : .54, .5, odd ? .54 : 1.66, [0x4d86c9, 0x7fb0e6, 0xf2f2ee][(r + i) % 3]); b.from = b.p.clone(); s.tower.push(b); }
      solid(s, [.5, 10, .5], V(12.6, 5, 5), 0xffc52e); solid(s, [5.4, .5, .5], V(10.6, 9.8, 5), 0xffc52e, 'matte', { turn: spinY(.75) }); const top = V(9.1, 9.5, 3.6), low = V(9.6, 3.3, 8.4), ballT = s.w.add({ shape: ['ball', .85], at: low, mass: 520, rub: .4, bounce: .05, round: true, stuff: 'metal', fast: true, parts: [ball(.85, 0x3a3f4b, 'metal'), can(.14, .3, 0x23262f, 'metal', [0, .9, 0])] }); s.w.rope(null, ballT, top, V(low.x, low.y + .9, low.z), top.distanceTo(V(low.x, low.y + .9, low.z)), { thin: .035, colour: 0x23262f, stiff: false }); s.w.setV(ballT, V());
      // Dominoes that end at a window
      for (let i = 0; i < 26; i++) { const a = -2.2 + i * .092, r = 8.2; s.w.add({ shape: ['box', .16, 1.05, .56], at: V(-3 + Math.cos(a + 1.35) * r - 3.4, .53, Math.sin(a + 1.35) * r * .9 + 1), turn: spinY(-(a + 1.35) - PI / 2), mass: 7, rub: .5, bounce: .02, stuff: 'wood', piece: true, parts: [{ g: ['box', .16, 1.05, .56, .03], m: 'gloss', c: [0xff5a4a, 0xffc52e, 0x35b6ff, 0x5fd08a][i % 4] }] }); }
      for (const x of [-2.4, -.4, 1.6, 3.6]) { const g = s.glass(V(x, .86, 6.4), 1.9, 1.7, null, [0xbfe8f5, 0xffd9ec, 0xd3f5c8, 0xffeab0][Math.round((x + 2.4) / 2)]); g.stays = true; }
      for (const x of [-3.4, -1.4, .6, 2.6, 4.6]) solid(s, [.12, .5, .5], V(x, .25, 6.4), 0x5b6170);
    },
  },

  space: {
    name: 'Space', colour: '#8f6bff', dark: true, sky: ['#070a1c', '#1a1440', '#0a0a22'], stars: true, light: [0xfff2dc, 3.1, [16, 9, 12]], fill: [0x7f86d8, 0x2a1f58, .85], start: { look: [0, 0, 0], far: 25, yaw: .5, pitch: .3 }, shade: 24, noGravity: true,
    toys: ['cat', 'rocket', 'crate', 'bowling', 'beach', 'dummy', 'bomb', 'duck', 'anvil', 'barrel', 'jelly', 'plank', 'trampoline', 'balloon', 'glass'],
    sliders: [{ id: 'pull', name: 'Planet pull', ends: ['None', 'Heavy'], at: .5, set: (s, v) => { s.pullPower = v * 2; } }],
    buttons: [{ id: 'hole', name: 'Black hole', act: (s, on) => { s.holeOn = on; if (on) s.say('hole', { at: s.hole.at }); } }, { id: 'rocks', name: 'Meteors', act: s => { for (let i = 0; i < 10; i++) s.later(i * .16, () => { const a = rnd(0, 6.28), p = V(Math.cos(a) * 20, rnd(-3, 9), Math.sin(a) * 20), to = V(rnd(-3, 3), rnd(-2, 2), rnd(-3, 3)).sub(p).normalize().multiplyScalar(rnd(9, 14)), r = rnd(.3, .62); s.toys.push(s.w.add({ shape: ['ball', r * .9], at: p, v: to, spin: V(rnd(-3, 3), rnd(-3, 3), rnd(-3, 3)), mass: r ** 3 * 240, round: true, stuff: 'stone', meteor: true, parts: [{ g: ['rock', r], m: 'matte', c: 0x8d7f8f }] })); }); } }],
    dares: [['walk', 'Walk all the way round the big planet', s => { const p = s.hero.doll.p, a = Math.atan2(p.y, p.x); if (p.length() > 9 || s.hero.doll.inHand) { s.round = 0; s.lastA = null; return false; } if (s.lastA != null) { let d = a - s.lastA; if (d > PI) d -= 2 * PI; if (d < -PI) d += 2 * PI; if (Math.hypot(p.x, p.y) > 1.2) s.round = (s.round || 0) + d; } s.lastA = a; return Math.abs(s.round) > 6.1; }], ['hop', 'Get the cat onto another planet', s => s.hero.doll.grounded && s.planets.slice(1).some(q => s.hero.doll.p.distanceTo(q.at) < q.r + 1.3)], ['orbit', 'Put something in orbit for 15 seconds', s => s.w.things.some(t => { if (t.fixed || t.doll || t.moon || t.held) return false; const l = t.p.length(); t.orbit = l > 7 && l < 17 && t.v.length() > 1.5 && !s.holeOn ? (t.orbit || 0) + 1 : 0; return t.orbit > 900; })]],
    build(s) {
      s.planets = [{ at: V(0, 0, 0), r: 4.6, c: 0x5fc9a0, g: 9.81 }, { at: V(-15, 5, -7), r: 2.7, c: 0xff8a5c, g: 8 }, { at: V(14.5, -4.5, -6), r: 3.2, c: 0xffd166, g: 8.5, ring: true }]; s.hole = { at: V(3, 13, 1), size: 0 }; s.pullPower = 1; const d = V();
      s.w.pull = (p, to) => { for (const q of s.planets) { d.copy(q.at).sub(p); const l = d.length(), k = q.g * s.pullPower * Math.min(1, (q.r / Math.max(l, q.r)) ** 2 * 1.35); to.addScaledVector(d, k / Math.max(l, .1)); } if (s.hole.size > .02) { d.copy(s.hole.at).sub(p); const l = Math.max(1, d.length()); to.addScaledVector(d, s.hole.size * Math.min(75, 950 / (l * l)) / l); } return to; }; s.w.gravity(9.81);
      s.planets.forEach((q, i) => { s.w.add({ shape: ['ball', q.r], at: q.at, fixed: true, rub: 1, ground: true, scenery: true, planet: q, parts: [{ g: ['planet', q.r, i], m: 'planet', c: q.c }, ...q.ring ? [{ g: ['saturn', q.r * 1.45, q.r * 2.05], m: 'cloth', c: 0xffe9b8, turn: [PI / 2 - .35, .2, 0] }] : []] }); const n = [9, 5, 6][i]; for (let k = 0; k < n; k++) { const a = k * 2.4 + i, y = 1 - (k + .5) / n * 2, r = Math.sqrt(1 - y * y), up = V(Math.cos(a) * r, y, Math.sin(a) * r); if (i === 0 && up.y > .8) continue; const at = up.clone().multiplyScalar(q.r).add(q.at), h = .7 + (k % 3) * .25, turn = new Quaternion().setFromUnitVectors(UP, up); s.w.add({ shape: ['can', .12, h * 1.6], at: at.clone().addScaledVector(up, h * .7), turn, fixed: true, scenery: true, parts: i === 0 ? [can(.09, h, 0xe9dcc4, 'matte', [0, -.2, 0]), { g: ['ball', h * .55], m: 'matte', c: [0xff7ab0, 0xffa8cc, 0xe85f9d][k % 3], at: [0, h * .5, 0], scale: [1, .8, 1] }] : [{ g: ['cone', .2 * h, h * 1.5], m: 'gloss', c: i === 1 ? 0x7be0ff : 0xb58cff }] }); } });
      s.run.push(() => { s.hole.size += ((s.holeOn ? 1 : 0) - s.hole.size) * .03; if (s.hole.size > .4) for (const t of [...s.w.things]) { if (t.fixed || t.p.distanceTo(s.hole.at) > .9) continue; if (t.doll) { const dl = t.doll; if (dl === s.hero.doll) { dl.moveTo(V(0, 7, 0)); for (const b of dl.all) s.w.setV(b, V(0, -2, 0)); } else s.removeDoll(dl); } else s.w.remove(t); s.say('gulp', { at: s.hole.at }); break; } });
      s.hero = { kind: 'doll', doll: s.addDoll(V(0, 4.62, 0), 'cat', { standing: true }) }; const moon = s.w.add({ shape: ['ball', .7], at: V(8.4, 0, 0), v: V(0, 0, Math.sqrt(9.81 * 1.35 * 4.6 * 4.6 / 8.4)), mass: 60, damp: 0, dampTurn: 0, round: true, drag: 0, moon: true, stuff: 'stone', parts: [{ g: ['rock', .74], m: 'matte', c: 0xcfd3e6 }], keep: t => { s.w.put(t, V(8.4, 0, 0)); s.w.setV(t, V(0, 0, 6.6)); } }); s.air.thick = 0;
      s.addDoll(V(-15, 7.75, -7), 'dummy', { standing: true }).stays = true; s.addDoll(V(14.5, -1.25, -6), 'dummy', { standing: true }).stays = true; for (const [x, y, z, t] of [[2.4, 5.4, 1, 'crate'], [-2.6, 5, 1.6, 'duck'], [0, 9.5, -5, 'crate']]) s.toy(t, V(x, y, z));
    },
  },

  jelly: {
    name: 'Jelly', colour: '#ff4fa0', sky: ['#ff8fc4', '#ffe6f1', '#ffc3dd'], light: [0xfff3ec, 2.7, [7, 14, 8]], fill: [0xffe6f4, 0xb56a9a, 1.3], start: { look: [0, 1.7, 0], far: 14.5, yaw: .5, pitch: .33 }, shade: 14,
    toys: ['jelly', 'bowling', 'cat', 'anvil', 'beach', 'dummy', 'crate', 'duck', 'balloon', 'bomb', 'plank', 'trampoline', 'rocket', 'barrel', 'glass', 'fan', 'chute', 'plane'],
    sliders: [strength], buttons: [{ id: 'rain', name: 'Jelly rain', act: s => { for (let i = 0; i < 7; i++) s.later(i * .22, () => s.toy('jelly', V(rnd(-7, 7), 9, rnd(-6, 6)))); } }, { id: 'drop', name: 'Drop an anvil', act: s => s.toy('anvil', V(rnd(-.5, .5), 11, rnd(-.5, .5))) }],
    dares: [['bounce', 'Bounce the cat higher than the poles', s => s.dolls.some(d => d.p.y > 5.6 && !d.inHand && !s.w.joints.some(j => j.rope && j.a?.doll === d))], ['full', 'Get six things on the big jelly at once', s => s.w.things.filter(t => !t.fixed && !t.soft && (!t.doll || t.limb === 'chest') && Math.hypot(t.p.x, t.p.z) < 2.6 && t.p.y > 1.2 && t.p.y < 5).length >= 6], ['hammock', 'Rest the cat in the hammock', s => s.dolls.some(d => d.p.distanceTo(V(-7.2, 1.7, -5.4)) < 1.5 && d.by.hips.v.length() < .6)]],
    build(s) {
      slab(s, 24, 20, 0xffd3e6, 0xd77fae); s.jelly(V(0, 1.15, 0), 1, 0xff3f86, { n: [12, 5, 12], scale: [4.8, 2, 4.8], soft: 1.2e-4, thick: .12, mass: 60 }).stays = true;
      s.hero = { kind: 'doll', doll: s.addDoll(V(3.8, 0, 3.4), 'cat', { standing: true, face: V(-1, 0, -.6) }) }; for (const [x, z, c] of [[-5, 3.6, 0x3ccf6e], [-3.4, 5.4, 0xff9d2e], [-6.4, 5.8, 0x9b6bff], [5.6, 6, 0x35b6ff]]) s.jelly(V(x, .62, z), 1.05, c);
      // A trampoline of real cloth and a hammock
      const frame = (x, z, w, d, h, c) => { for (const a of [-1, 1]) { for (const b of [-1, 1]) s.w.add({ shape: ['can', .1, h], at: V(x + a * w / 2, h / 2, z + b * d / 2), fixed: true, scenery: true, parts: [can(.1, h, 0x7b4bd6, 'gloss')] }); solid(s, [.2, .2, d + .2], V(x + a * w / 2, h, z), c, 'gloss'); solid(s, [w + .2, .2, .2], V(x, h, z + a * d / 2), c, 'gloss'); } }; frame(6.6, -4.4, 5, 5, 1.5, 0x7b4bd6); const sheet = s.cloth(V(6.6, 1.5, -4.4), 4.8, 4.8, { nx: 15, nz: 15, stay: (i, k, a, b) => !i || !k || i === a - 1 || k === b - 1, c: 0x4338a8, mass: 14, stretch: 2.2e-5, bounce: .95, rub: .8 }); sheet.stretchy = true;
      for (const x of [-9.4, -5]) s.w.add({ shape: ['can', .13, 3.4], at: V(x, 1.7, -5.4), fixed: true, scenery: true, parts: [can(.13, 3.4, 0x7b4bd6, 'gloss'), ball(.22, 0xffc52e, 'gloss', [0, 1.75, 0])] }); s.cloth(V(-7.2, 3.0, -5.4), 4.2, 1.7, { nx: 17, nz: 8, stay: (i, k, a) => i === 0 || i === a - 1, c: 0xffc52e, mass: 8, rub: 1 });
      s.toy('bowling', V(.6, 3.6, .3)); s.toy('beach', V(-1, 4, -.6));
    },
  },
};
export const ORDER = ['ragdoll', 'water', 'air', 'truck', 'smash', 'space', 'jelly'];

// ---------- the truck's island ----------
const ROAD = [[-6, -42, 0], [16, -42, 0], [36, -39, 0], [47, -27, .6], [47, -8, 3], [42, 9, 6.4], [26, 18, 8], [8, 14, 6], [-4, 20, 4], [-14, 34, 4.4], [-30, 43, 4], [-45, 34, 3], [-49, 14, 1.4], [-40, 0, .4], [-47, -16, 0], [-42, -33, 0], [-26, -42, 0]];
export const TREES = [[-20, 8], [-26, 14], [-30, 22], [-22, 24], [-34, 12], [-10, 6], [30, 34], [38, 30], [44, 40], [24, 40], [12, 36], [4, 44], [18, 30], [34, 46], [-54, 48], [-14, 48], [-56, -4], [-56, 24], [56, 14], [56, -16], [56, -36], [30, -52], [-10, -54], [-36, -54], [-55, -48], [26, 4], [32, -2], [-4, 34], [2, 30], [50, 52], [-34, -24], [-22, -6]];
const SIZE = 124; let path = null;
export function road() {   // a smooth loop through the points
  if (path) return path; path = []; const n = ROAD.length, cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < n; i++) { const p = [-1, 0, 1, 2].map(k => ROAD[(i + k + n) % n]); for (let t = 0; t < 1; t += 1 / 14) path.push([0, 1, 2].map(k => cr(p[0][k], p[1][k], p[2][k], p[3][k], t))); } return path;
}
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function groundAt(x, z) {
  // The nearest place on the road, between two of its points, so its slope is smooth and not a staircase
  const R = road(), n = R.length; let least = 1e9, h = 0; for (let i = 0; i < n; i++) { const p = R[i], o = R[(i + 1) % n], ex = o[0] - p[0], ez = o[1] - p[1], u = clamp(((x - p[0]) * ex + (z - p[1]) * ez) / (ex * ex + ez * ez || 1), 0, 1), d = (p[0] + ex * u - x) ** 2 + (p[1] + ez * u - z) ** 2; if (d < least) { least = d; h = p[2] + (o[2] - p[2]) * u; } } const off = Math.sqrt(least);
  let y = 2.6 * Math.sin(x * .07 + 1) * Math.cos(z * .062) + 1.6 * Math.sin(x * .13 - z * .11) + 1.6 + (z > 0 ? z * .045 : 0); y = Math.max(y, 0);
  // Flat ground in the middle south for crashing about, with the bridge's two banks and the gap between them
  const play = smooth(20, 13, Math.abs(x + 4) - 14) * smooth(9, 4, Math.abs(z + 23)); y = y * (1 - play);
  let out = h + (y - h) * smooth(5, 15, off);
  const bank = smooth(5.5, 3, Math.abs(x - 9)); if (z > -30 && z < 12) { const rampS = smooth(-29, -18, z) * 2.1, rampN = 2.1 + smooth(0, 12, z) * 4.2; out = out * (1 - bank) + (z < -9 ? rampS : rampN) * bank; const gap = smooth(9.2, 5.4, Math.abs(z + 9)) * smooth(15, 9, Math.abs(x - 9)); out -= gap * 6; }
  // Bumps on the first straight, and a jump
  if (off < 5) { if (x > 8 && x < 24 && z < -36) out += .07 * (1 + Math.cos((x - 8) / 16 * PI * 12 + PI)) * smooth(5, 3.4, off); if (z < -36 && x < -14 && x > -23) out += smooth(-14, -21, x) * 1.35 * smooth(-23, -22.2, x) * smooth(4.2, 3, off); }
  return out - smooth(54, 62, Math.max(Math.abs(x), Math.abs(z))) * .0;
}
function land(s) {
  const N = 125, step = SIZE / (N - 1), pos = [], uv = [], idx = [], H = []; for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) { const x = i * step - SIZE / 2, z = k * step - SIZE / 2, y = groundAt(x, z); H.push(y); pos.push(x, y, z); uv.push(i / (N - 1), k / (N - 1)); }
  for (let k = 0; k < N - 1; k++) for (let i = 0; i < N - 1; i++) { const a = k * N + i; idx.push(a, a + N, a + 1, a + 1, a + N, a + N + 1); }
  // The cut earth round the edge
  const sideP = [], sideI = [], edge = [...Array(N).keys()].map(i => i).concat([...Array(N).keys()].map(k => k * N + N - 1), [...Array(N).keys()].map(i => (N - 1) * N + N - 1 - i), [...Array(N).keys()].map(k => (N - 1 - k) * N)); edge.forEach((o, i) => { sideP.push(pos[o * 3], pos[o * 3 + 1], pos[o * 3 + 2], pos[o * 3] * .97, -7, pos[o * 3 + 2] * .97); if (i) { const a = (i - 1) * 2; sideI.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } });
  const paint = (c, S) => {   // from above, S pixels wide
    const at = v => (v / SIZE + .5) * S, k = S / SIZE; c.fillStyle = '#93b455'; c.fillRect(0, 0, S, S); for (let i = 0; i < 5200; i++) { const x = Math.random() * S, y = Math.random() * S; c.fillStyle = ['#a3c163', '#86a84b', '#9cbb5a', '#b3c96d'][i & 3]; c.globalAlpha = .4; c.beginPath(); c.ellipse(x, y, rnd(.4, 2.2) * k, rnd(.3, 1.4) * k, rnd(0, 3), 0, 7); c.fill(); } c.globalAlpha = 1;
    const im = c.getImageData(0, 0, S, S); c.putImageData(im, 0, 0); for (let i = 0; i < N * N; i++) { const x = i % N, z = i / N | 0, sl = x && z && x < N - 1 && z < N - 1 ? Math.hypot(H[i + 1] - H[i - 1], H[i + N] - H[i - N]) / (2 * step) : 0; if (sl > .62) { c.fillStyle = '#b98a58'; c.globalAlpha = clamp((sl - .62) * 2.2, 0, .95); c.beginPath(); c.arc(x / (N - 1) * S, z / (N - 1) * S, k * 1.1, 0, 7); c.fill(); } } c.globalAlpha = 1;
    const dirt = (x, z, w, d, col) => { c.fillStyle = col; c.beginPath(); c.roundRect(at(x - w / 2), at(z - d / 2), w * k, d * k, 3 * k); c.fill(); }; dirt(-4, -24, 46, 13, '#d9b27c'); c.lineCap = c.lineJoin = 'round'; c.strokeStyle = '#d9b27c'; c.lineWidth = 5.4 * k; for (const [a, b] of [[[9, -38], [9, -16.5]], [[9, -1.5], [9, 14]]]) { c.beginPath(); c.moveTo(at(a[0]), at(a[1])); c.lineTo(at(b[0]), at(b[1])); c.stroke(); }
    const line = (w, col, dash) => { c.strokeStyle = col; c.lineWidth = w * k; c.setLineDash(dash ? dash.map(v => v * k) : []); c.beginPath(); road().forEach((p, i) => i ? c.lineTo(at(p[0]), at(p[1])) : c.moveTo(at(p[0]), at(p[1]))); c.closePath(); c.stroke(); }; line(8.6, '#d7bd8b'); line(7.4, '#4b4f5a'); line(6.7, '#f6f1e4'); line(6.3, '#555a66'); c.lineCap = 'butt'; line(.2, '#ffd24a', [2.2, 2.6]); c.setLineDash([]);
    for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) { c.fillStyle = (i + r) % 2 ? '#fff' : '#22252d'; c.fillRect(at(-3 + r * .7), at(-42 - 3.1 + i * .69), .7 * k, .69 * k); }
  };
  const t = s.w.add({ shape: ['mesh', pos, idx], at: V(), fixed: true, rub: .95, ground: true, scenery: true, parts: [], mesh: { pos, idx, uv, paint, side: [sideP, sideI, 0xb98a58] } }); return t;
}
function swapTruck(s, kind, keepLoad) {
  const old = s.hero.truck, w = s.w; let at = V(-4, groundAt(-4, -42) + (kind === 'monster' ? 2.6 : 1.7), -42), yaw = PI / 2; if (old) { const f = V(0, 0, 1).applyQuaternion(old.body.q); yaw = Math.atan2(f.x, f.z); at = old.body.p.clone(); at.y = groundAt(at.x, at.z) + (kind === 'monster' ? 2.6 : 1.7); if (Math.max(Math.abs(at.x), Math.abs(at.z)) > 58) { at.set(-4, 2, -42); yaw = PI / 2; } if (old.trailer && !old.trailer.gone) w.remove(old.trailer); w.remove(old.body); }
  const t = s.hero.truck = new Truck(s, at, kind, yaw); if (s.withTrailer) t.hitch(); t.body.keep = b => { w.put(b, V(-4, 3, -42), spinY(PI / 2)); w.setV(b, V(), V()); if (t.trailer && !t.trailer.gone) { w.remove(t.trailer); s.later(0, () => t.body.gone || t.hitch()); } loadUp(s); }; if (old) loadUp(s);
}
function loadUp(s) {
  for (const c of s.crates || []) s.drop(c); s.crates = []; const t = s.hero.truck, [bw, bl, bz, bh] = t.k.bed, z = .7, cols = Math.max(1, Math.floor(bw / (z + .06))), rows = Math.max(1, Math.floor(bl / (z + .06)));
  const put = (body, x, y, zz) => { const c = s.w.add({ shape: ['box', z, z, z], at: s.w.worldPoint(body, V(x, y, zz)), turn: body.q, v: body.v.clone(), mass: 22, floats: 2.3, rub: .65, bounce: .03, stuff: 'wood', cargo: true, parts: crateParts(z) }); s.toys.push(c); c.stays = true; s.crates.push(c); };
  for (let i = 0; i < Math.min(rows, 4); i++) for (let k = 0; k < cols; k++) put(t.body, (k - (cols - 1) / 2) * (z + .05), bh + z / 2 + .03, bz + (i - (Math.min(rows, 4) - 1) / 2) * (z + .05)); if (t.trailer && !t.trailer.gone) for (let i = 0; i < 6; i++) put(t.trailer, i % 2 ? .4 : -.4, .57 + z / 2 + .03, 1.9 - (i >> 1) * 1.5); s.lapWith = false; s.gate = 0;
}
