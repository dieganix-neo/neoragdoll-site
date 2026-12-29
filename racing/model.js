// The car, made from cross-sections like a boat's hull: every slice from tail to nose says how wide and high it is there.
import * as T from '/vendor/three-racing.js?v=20261229015651';
import { Pot, dress } from '/racing/world.js?v=20261229015651';

const ease = (a, b, v) => { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); }, mix = (a, b, f) => a + (b - a) * f;
const curve = pts => z => { let i = 0; while (i < pts.length - 2 && z > pts[i + 1][0]) i++; const [a, y1] = pts[i], [b, y2] = pts[i + 1]; return mix(y1, y2, ease(a, b, z)); };
const AXLE = [-1.32, 1.36], R = .345;
const deck = curve([[-2.2, .86], [-1.9, .93], [-1.2, .95], [-.5, .9], [.6, .82], [1.4, .7], [2, .52], [2.24, .42]]);   // top of the body
const half = curve([[-2.2, .84], [-1.75, .97], [-1.3, 1], [-.3, .92], [.6, .92], [1.35, .97], [1.9, .88], [2.24, .66]]);
const crown = curve([[-2.2, .02], [-1.3, .07], [-.4, 0], [.9, .02], [1.36, .09], [1.9, .05], [2.24, .01]]);   // how far the wings rise over the wheels

// Smooth where the surface flows, sharp where it folds
function creased(pos, angle, colours) {
  const n = pos.length / 9, fn = [], at = new Map(), key = i => `${Math.round(pos[i * 3] * 2e3)},${Math.round(pos[i * 3 + 1] * 2e3)},${Math.round(pos[i * 3 + 2] * 2e3)}`, a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  for (let f = 0; f < n; f++) { a.fromArray(pos, f * 9); b.fromArray(pos, f * 9 + 3).sub(a); c.fromArray(pos, f * 9 + 6).sub(a); const v = b.clone().cross(c), l = v.length(); fn.push([v.clone().normalize(), l]); for (let k = 0; k < 3; k++) { const q = key(f * 3 + k); (at.get(q) || at.set(q, []).get(q)).push(f); } }
  const N = new Float32Array(pos.length), lim = Math.cos(angle); for (let f = 0; f < n; f++) for (let k = 0; k < 3; k++) { const s = new T.Vector3(); for (const g of at.get(key(f * 3 + k))) if (fn[g][0].dot(fn[f][0]) > lim) s.addScaledVector(fn[g][0], fn[g][1]); s.normalize().toArray(N, (f * 3 + k) * 3); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); if (colours) g.setAttribute('color', new T.BufferAttribute(new Float32Array(colours), 3)); return g;
}
// slices: [z, [[x, y], ...] for one half from the middle of the top round to the bottom]. Mirrored, and closed at both ends.
function hull(slices, colour) {
  const P = [], K = [], tri = (a, b, c, k) => { P.push(...a, ...b, ...c); if (K) for (let i = 0; i < 3; i++) K.push(...k); };
  const full = slices.map(([z, h]) => [...h.map(([x, y]) => [x, y, z]), ...h.slice().reverse().map(([x, y]) => [-x, y, z])]);
  for (let i = 0; i < full.length - 1; i++) for (let j = 0; j < full[i].length - 1; j++) { const a = full[i][j], b = full[i][j + 1], c = full[i + 1][j + 1], d = full[i + 1][j], k = colour ? colour(j, full[i].length, a[2]) : [1, 1, 1]; tri(a, c, b, k); tri(a, d, c, k); }
  for (const [e, s] of [[full[0], 1], [full.at(-1), -1]]) { const m = e.reduce((q, p) => [q[0] + p[0] / e.length, q[1] + p[1] / e.length, p[2]], [0, 0, 0]); for (let j = 0; j < e.length; j++) { const a = e[j], b = e[(j + 1) % e.length]; s > 0 ? tri(m, a, b, ENDS) : tri(m, b, a, ENDS); } }
  return [P, K];
}
const ENDS = [.018, .02, .026], ONES = () => [1, 1, 1];   // the flat tail and nose are black
let parts;
function build() {
  const slices = [], N = 72;
  for (let q = 0; q <= N; q++) {
    const z = -2.2 + q / N * 4.44, h = deck(z), w = half(z), up = crown(z); let sill = mix(.2, .24, ease(1.6, 2.2, z)) + ease(-1.75, -2.2, z) * .16;
    for (const a of AXLE) { const d = Math.abs(z - a), r = R + .075; if (d < r) sill = Math.max(sill, .345 + Math.sqrt(r * r - d * d)); }
    const top = Math.max(h, sill + .1); const mid = Math.max(sill + .02, top * .62);
    slices.push([z, [[0, top + .015], [w * .34, top + .01], [w * .62, top - .012], [w * .8, top + up], [w * .94, top + up * .62 - .05], [w, Math.max(mid, sill + .03)], [w * .985, Math.max(sill + .015, mid - .2)], [w * .93, sill]]]);
  }
  const [bp, bk] = hull(slices, ONES);
  const body = creased(bp, .62, bk);
  // Glass: from the foot of the windscreen, over the roof, down to the tail
  const roof = curve([[-1.75, .9], [-1.2, 1.06], [-.55, 1.22], [-.05, 1.255], [.3, 1.2], [1.06, .8]]), glass = [], lid = [];
  for (let q = 0; q <= 30; q++) { const z = -1.72 + q / 30 * 2.78, y = roof(z), b = deck(z) - .03, t = Math.max(0, y - b), w = mix(.74, .5, ease(.1, .5, t)) * mix(.72, 1, ease(-1.72, -.7, z)) * mix(.86, 1, ease(1.06, .2, z)), f = .77 * mix(.6, 1, ease(-1.72, -.8, z)) * mix(.88, 1, ease(1.06, .3, z)); glass.push([z, [[0, y], [w * .6, y - .008], [w, y - .045], [mix(w, f, .5) + .02, b + t * .48], [f, b]]]); if (z > -.72 && z < .2) lid.push([z, [[0, y + .012], [w * .6, y + .004], [w * .98, y - .03], [w * .98, y - .06]]]); }
  const cabin = creased(hull(glass)[0], .5), top = creased(...((h) => [h[0], .5, h[1].map(() => 1)])(hull(lid, ONES)));
  // Black parts
  const d = new Pot(), k = '#0d0f14', g = '#23272f';
  d.box(0, .13, 0, 1.62, .1, 3.2, 0, k); d.box(0, .15, 2.08, 1.5, .05, .5, 0, k); for (const s of [1, -1]) { d.box(s * .93, .15, .02, .1, .1, 1.7, 0, k); d.box(s * .8, .16, 2.1, .06, .2, .42, 0, k); d.rod([s * .9, .92, .62], [s * 1.02, .97, .6], .022, k); d.box(s * .58, .98, -1.98, .05, .34, .2, 0, g); d.box(s * .92, 1.24, -2.06, .035, .24, .46, 0, k); d.box(s * .47, .16, -2.1, .035, .24, .4, 0, k); d.box(s * .94, .55, -.62, .06, .2, .42, 0, k); }
  d.box(0, .3, -2.15, 1.5, .24, .1, 0, k); d.box(0, .28, 2.1, .7, .13, .12, 0, k); for (const s of [.16, -.16]) d.rod([s, .4, -2.12], [s, .4, -2.29], .062, '#5a606c', 12, .066);
  d.box(0, .56, -2.225, .46, .13, .03, 0, '#f2c200'); for (const y of [.42, .5, .62, .7]) for (const s of [1, -1]) d.box(s * .53, y, -2.21, .5, .02, .02, 0, g);
  for (let i = 0; i < 4; i++) d.box(0, .985 + i * .024 - .05, -1.34 - i * .11, .7 - i * .05, .03, .05, 0, k);
  const wing = new Pot(); wing.box(0, 1.33, -2.06, 1.84, .035, .4, 0, '#ffffff'); wing.box(0, 1.355, -2.24, 1.84, .05, .04, 0, '#ffffff'); for (const s of [1, -1]) wing.box(s * 1.05, .95, .6, .2, .12, .1, 0, '#ffffff');
  // Lights
  const head = new Pot(), tail = new Pot(); for (const s of [1, -1]) { { const at = (x, z) => [x * s, deck(z) + crown(z) * ease(.5, .8, x / half(z)) + .022, z], q = [at(.4, 2.1), at(.72, 1.98), at(.74, 1.84), at(.42, 2.0)]; head.quad(...(s > 0 ? q : q.reverse()), '#ffffff'); } tail.box(s * .8, .74, -2.21, .1, .1, .06, 0, '#ffffff'); }
  tail.box(0, .775, -2.215, 1.62, .034, .05, 0, '#ffffff');
  const flame = new T.ConeGeometry(.085, .9, 10, 1, true).rotateX(-Math.PI / 2).translate(0, .4, -2.72);
  // Wheels: a tyre turned on a lathe, five double spokes and a brake disc
  const prof = [[.2, -.125], [.3, -.135], [.335, -.11], [.345, -.07], [.345, .07], [.335, .11], [.3, .135], [.2, .125]].map(([r, x]) => new T.Vector2(r, x)), tyre = new T.LatheGeometry(prof, 28).rotateZ(-Math.PI / 2), rim = new Pot();
  for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283, b = (i + 1) / 24 * 6.283, P = (x, r, q) => [x, Math.sin(q) * r, Math.cos(q) * r]; for (const s of [1, -1]) { const Q = [P(s * .13, .255, a), P(s * .13, .255, b), P(s * .1, .225, b), P(s * .1, .225, a)]; s > 0 ? rim.quad(...Q.reverse(), '#c9ced8') : rim.quad(...Q, '#c9ced8'); } rim.quad(P(-.1, .225, a), P(.1, .225, a), P(.1, .225, b), P(-.1, .225, b), '#3b3f48'); }
  for (let i = 0; i < 5; i++) for (const o of [-.16, .16]) { const a = i / 5 * 6.283, b = a + o; for (const s of [1, -1]) rim.rod([s * .085, Math.sin(a) * .05, Math.cos(a) * .05], [s * .118, Math.sin(b) * .235, Math.cos(b) * .235], .02, '#c9ced8', 4, .017); }
  rim.rod([-.1, 0, 0], [.1, 0, 0], .05, '#8b919d', 8); rim.rod([-.015, 0, 0], [.015, 0, 0], .19, '#4c5058', 18);
  return { body, cabin, top, dark: d.geo(), wing: wing.geo(), head: head.geo(), tail: tail.geo(), flame, tyre, rim: rim.geo() };
}
const mats = {};
function common() {
  mats.dark ||= dress(new T.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .3 }), ''); mats.tyre ||= dress(new T.MeshStandardMaterial({ color: '#101114', roughness: .82 }), ''); mats.rim ||= dress(new T.MeshStandardMaterial({ vertexColors: true, roughness: .3, metalness: .85 }), '');
  mats.glass ||= dress(new T.MeshStandardMaterial({ color: '#07090e', roughness: .06, metalness: .4, envMapIntensity: 1.5 }), '');
  return mats;
}
export function makeModel(colour, { ghost = false, shine = 2 } = {}) {
  parts ||= build(); const m = common(), root = new T.Group(), body = new T.Group(); root.add(body);
  const see = ghost && new T.MeshBasicMaterial({ color: '#7fe3ff', transparent: true, opacity: .26, depthWrite: false, fog: false });
  const paint = see || dress(shine > 1 ? new T.MeshPhysicalMaterial({ vertexColors: true, color: colour, roughness: .42, metalness: .55, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.25 }) : new T.MeshStandardMaterial({ vertexColors: true, color: colour, roughness: .25, metalness: .45, envMapIntensity: 1.3 }), '');
  const head = see || new T.MeshBasicMaterial({ color: '#ffffff' }), tail = see || new T.MeshBasicMaterial({ color: '#ff2030' }), flame = new T.MeshBasicMaterial({ color: '#6fc8ff', transparent: true, opacity: .8, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
  const add = (g, mt, to = body, cast = true) => { const x = new T.Mesh(g, mt); x.castShadow = cast && !ghost; x.receiveShadow = !ghost && cast; to.add(x); return x; };
  add(parts.body, paint); add(parts.cabin, see || m.glass); add(parts.top, paint); add(parts.dark, see || m.dark); add(parts.wing, paint); add(parts.head, head, body, false); add(parts.tail, tail, body, false);
  const fire = [.16, -.16].map(x => { const f = add(parts.flame, flame, body, false); f.position.x = x; f.visible = false; return f; });
  const wheels = [[.84, AXLE[1]], [-.84, AXLE[1]], [.84, AXLE[0]], [-.84, AXLE[0]]].map(([x, z]) => { const hub = new T.Group(), spin = new T.Group(); hub.position.set(x, .345, z); hub.add(spin); root.add(hub); add(parts.tyre, see || m.tyre, spin); add(parts.rim, see || m.rim, spin, false); return { hub, spin }; });
  let roll = 0, dive = 0, turned = 0;
  return { root, paint, body,
    // c: the car's state. slope: how the road tilts under it.
    show(c, dt, slope, night, time) {
      root.position.set(c.x, c.y, c.z); root.rotation.set(0, c.h, 0); root.rotateX(-Math.atan(slope));
      roll += (Math.max(-.075, Math.min(.075, (c.spin || 0) * (c.speed || 0) * .0021)) - roll) * Math.min(1, dt * 8); dive += (((c.brake || 0) * .035 - (c.gas || 0) * .012 - (c.boosting ? .02 : 0)) * ((c.speed || 0) > 1) - dive) * Math.min(1, dt * 7); body.rotation.set(dive, 0, roll); body.position.y = (c.rough || 0) * Math.min(1, (c.speed || 0) / 20) * Math.sin(time * 71) * .018;
      turned += (c.speed || 0) * dt / R; for (const [i, w] of wheels.entries()) { w.spin.rotation.x = turned; if (i < 2) w.hub.rotation.y = (c.steer || 0) * .42 / (1 + Math.abs(c.speed || 0) * .012) - Math.max(-.35, Math.min(.35, (c.side || 0) * -.02)) * (c.slide ? 1 : 0); }
      if (!ghost) { head.color.setRGB(1, .97, .9).multiplyScalar(1 + night * 11); tail.color.setRGB(1, .03, .05).multiplyScalar((c.brake > .1 ? 7 : .75 + night * 2.2)); flame.color.setRGB(.35, .75, 1).multiplyScalar(3.4); for (const f of fire) { f.visible = !!c.boosting; f.scale.z = .75 + Math.random() * .5; f.position.z = (f.scale.z - 1) * 2.27; } }
    },
    // The gallery and its shadow light aren't worth more than this for cars far away
    far(on) { for (const w of wheels) w.spin.children[1].visible = !on; },
    dispose() { paint.dispose(); if (!see) { head.dispose(); tail.dispose(); } flame.dispose(); root.removeFromParent(); } };
}
