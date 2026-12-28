// The skeleton everybody shares: joints, bones and every pose (walking, running, aiming, punching, getting up ...).
// A pose is just the positions of 18 joints in the person's own frame: x forward, y up, z to the right. The ragdoll moves the same 18 joints,
// so an animation can turn into physics, and back, at any moment. No drawing here.
export const J = { pelvis: 0, chest: 1, head: 2, nose: 3, shL: 4, elL: 5, haL: 6, shR: 7, elR: 8, haR: 9, hipL: 10, knL: 11, anL: 12, toL: 13, hipR: 14, knR: 15, anR: 16, toR: 17 };
export const NJ = 18, NB = 15;
const { pelvis, chest, head, nose, shL, elL, haL, shR, elR, haR, hipL, knL, anL, toL, hipR, knR, anR, toR } = J;

// Standing with the arms a little out: the shape the meshes are modelled in (game-city-src/cast.mjs).
function rest(sw, hw) {
  const p = new Float32Array(NJ * 3), set = (i, x, y, z) => { p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z; };
  set(pelvis, 0, .96, 0); set(chest, 0, 1.42, 0); set(head, .012, 1.64, 0); set(nose, .125, 1.63, 0);
  for (const [s, a, b, c, d, e, f, g] of [[-1, shL, elL, haL, hipL, knL, anL, toL], [1, shR, elR, haR, hipR, knR, anR, toR]]) {
    set(a, -.005, 1.425, s * sw); set(b, -.015, 1.165, s * (sw + .115)); set(c, .02, .935, s * (sw + .205));
    set(d, 0, .93, s * hw); set(e, .012, .5, s * (hw + .008)); set(f, -.015, .085, s * (hw + .014)); set(g, .135, .03, s * (hw + .03));
  }
  return p;
}
const len = (p, a, b) => Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]);
export const BODY = [rest(.182, .092), rest(.158, .094)].map(p => ({ rest: p, ua: len(p, shL, elL), fa: len(p, elL, haL), th: len(p, hipL, knL), sh: len(p, knL, anL), sw: p[shR * 3 + 2], hw: p[hipR * 3 + 2] }));

// ---------- joints to bones ----------
// Every bone gets a frame (3 axes and an origin) from the joints round it. Column order: x, y, z axis, origin.
const F = new Float32Array(NB * 12);
function frame(o, i, p, at, xx, xy, xz, zx, zy, zz) {    // x axis is kept, z is made square to it
  const l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l; const d = zx * xx + zy * xy + zz * xz; zx -= d * xx; zy -= d * xy; zz -= d * xz; const m = Math.hypot(zx, zy, zz) || 1; zx /= m; zy /= m; zz /= m;
  const k = i * 12; o[k] = xx; o[k + 1] = xy; o[k + 2] = xz; o[k + 3] = zy * xz - zz * xy; o[k + 4] = zz * xx - zx * xz; o[k + 5] = zx * xy - zy * xx; o[k + 6] = zx; o[k + 7] = zy; o[k + 8] = zz; o[k + 9] = p[at * 3]; o[k + 10] = p[at * 3 + 1]; o[k + 11] = p[at * 3 + 2];
}
export function frames(p, o = F) {
  const X = i => p[i * 3], Y = i => p[i * 3 + 1], Z = i => p[i * 3 + 2];
  const ux = X(chest) - X(pelvis), uy = Y(chest) - Y(pelvis), uz = Z(chest) - Z(pelvis);
  for (const [i, at, l, r] of [[0, pelvis, hipL, hipR], [1, chest, shL, shR]]) {
    const rx = X(r) - X(l), ry = Y(r) - Y(l), rz = Z(r) - Z(l); frame(o, i, p, at, uy * rz - uz * ry, uz * rx - ux * rz, ux * ry - uy * rx, rx, ry, rz);
  }
  const fx = X(nose) - X(head), fy = Y(nose) - Y(head), fz = Z(nose) - Z(head), nx = X(head) - X(chest), ny = Y(head) - Y(chest), nz = Z(head) - Z(chest);
  frame(o, 2, p, head, fx, fy, fz, fy * nz - fz * ny, fz * nx - fx * nz, fx * ny - fy * nx);
  // Limbs: the long axis is known, the hinge comes from how the joint is bent, helped by the body when it is straight.
  const limb = (i, a, b, c, s, w) => {
    const ax = X(b) - X(a), ay = Y(b) - Y(a), az = Z(b) - Z(a), bx = X(c) - X(b), by = Y(c) - Y(b), bz = Z(c) - Z(b), h = .012, hx = o[w * 12 + 6], hy = o[w * 12 + 7], hz = o[w * 12 + 8];
    const zx = (ay * bz - az * by) * s + hx * h, zy = (az * bx - ax * bz) * s + hy * h, zz = (ax * by - ay * bx) * s + hz * h;
    for (const [n, at, dx, dy, dz] of [[i, a, ax, ay, az], [i + 1, b, bx, by, bz]]) {   // y axis up the bone, z the hinge
      const l = Math.hypot(dx, dy, dz) || 1, yx = -dx / l, yy = -dy / l, yz = -dz / l; frame(o, n, p, at, yy * zz - yz * zy, yz * zx - yx * zz, yx * zy - yy * zx, zx, zy, zz);
    }
  };
  limb(3, shL, elL, haL, 1, 1); limb(6, shR, elR, haR, 1, 1); limb(9, hipL, knL, anL, -1, 0); limb(12, hipR, knR, anR, -1, 0);
  for (const [n, f, at] of [[5, 4, haL], [8, 7, haR]]) { for (let k = 0; k < 9; k++) o[n * 12 + k] = o[f * 12 + k]; o[n * 12 + 9] = X(at); o[n * 12 + 10] = Y(at); o[n * 12 + 11] = Z(at); }
  for (const [n, a, t, w] of [[11, anL, toL, 10], [14, anR, toR, 13]]) frame(o, n, p, a, X(t) - X(a), Y(t) - Y(a), Z(t) - Z(a), o[w * 12 + 6], o[w * 12 + 7], o[w * 12 + 8]);
  return o;
}
const INV = BODY.map(b => frames(b.rest, new Float32Array(NB * 12)));
// Skinning matrices (3 rows of 4 per bone): from the modelled shape to these joints, which are in the world.
export function skin(p, sex, out, o, scale = 1) {
  frames(p); const R = INV[sex];
  for (let b = 0; b < NB; b++) {
    const k = b * 12, q = o + k; let t0 = F[k + 9], t1 = F[k + 10], t2 = F[k + 11];
    for (let r = 0; r < 3; r++) {
      const a = F[k + r], c = F[k + 3 + r], d = F[k + 6 + r], m0 = (a * R[k] + c * R[k + 3] + d * R[k + 6]) * scale, m1 = (a * R[k + 1] + c * R[k + 4] + d * R[k + 7]) * scale, m2 = (a * R[k + 2] + c * R[k + 5] + d * R[k + 8]) * scale;
      out[q + r * 4] = m0; out[q + r * 4 + 1] = m1; out[q + r * 4 + 2] = m2; out[q + r * 4 + 3] = (r === 0 ? t0 : r === 1 ? t1 : t2) - m0 * R[k + 9] - m1 * R[k + 10] - m2 * R[k + 11];
    }
  }
}
// One bone's frame in the world, for things held in a hand.
export const boneOf = (p, b, out) => { frames(p); for (let i = 0; i < 12; i++) out[i] = F[b * 12 + i]; return out; };

// ---------- poses ----------
const sin = Math.sin, cos = Math.cos, clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t;
const put = (p, i, x, y, z) => { p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z; };
// Bends a limb from a to reach t; the middle joint goes towards the pole (px, py, pz).
export function reach(p, a, b, c, l1, l2, tx, ty, tz, px, py, pz) {
  const ax = p[a * 3], ay = p[a * 3 + 1], az = p[a * 3 + 2]; let dx = tx - ax, dy = ty - ay, dz = tz - az, d = Math.hypot(dx, dy, dz) || 1e-4; dx /= d; dy /= d; dz /= d; d = clamp(d, Math.abs(l1 - l2) + .02, (l1 + l2) * .998);
  const e = px * dx + py * dy + pz * dz; px -= e * dx; py -= e * dy; pz -= e * dz; const m = Math.hypot(px, py, pz) || 1, k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)) / m;
  put(p, b, ax + dx * k + px * h, ay + dy * k + py * h, az + dz * k + pz * h); put(p, c, ax + dx * d, ay + dy * d, az + dz * d);
}
// Torso from the pelvis up. lean: forward, bend: sideways, twist: chest turned against the hips (plus turns to the right).
function torso(p, B, hx, hy, hz, lean, bend, twist, sway = 0, look = 0, nod = 0) {
  const sl = sin(lean), cl = cos(lean), sb = sin(bend), up = .46; put(p, pelvis, hx, hy, hz);
  const cs = cos(sway), ss = sin(sway); for (const [i, s] of [[hipL, -1], [hipR, 1]]) put(p, i, hx - ss * s * B.hw, hy - .03, hz + cs * s * B.hw);
  const cx = hx + sl * up, cy = hy + cl * up * cos(bend), cz = hz + sb * up; put(p, chest, cx, cy, cz);
  const ct = cos(twist), st = sin(twist); for (const [i, s] of [[shL, -1], [shR, 1]]) put(p, i, cx - st * s * B.sw + sl * .005, cy + .005 - sb * s * B.sw, cz + ct * s * B.sw);
  const n = lean * .45; put(p, head, cx + sin(n) * .22 + .012, cy + cos(n) * .22, cz + sb * .15); const q = look, w = nod; put(p, nose, p[head * 3] + cos(q) * cos(w) * .113, p[head * 3 + 1] - .01 + sin(w) * .113, p[head * 3 + 2] + sin(q) * .113);
}
function foot(p, a, t, pitch, turn = 0) { const c = cos(pitch); put(p, t, p[a * 3] + c * .15 * cos(turn), p[a * 3 + 1] - .055 * c + sin(pitch) * .15, p[a * 3 + 2] + .15 * c * sin(turn)); }
function legTo(p, B, side, x, y, z, pitch = 0, turn = 0) { const [h, k, a, t] = side < 0 ? [hipL, knL, anL, toL] : [hipR, knR, anR, toR]; reach(p, h, k, a, B.th, B.sh, x, y, z, 1, .05, side * .12 + turn * .5); foot(p, a, t, pitch, turn); }
function armTo(p, B, side, x, y, z, px = -.6, py = -1, pz = side * .5) { const [s, e, h] = side < 0 ? [shL, elL, haL] : [shR, elR, haR]; reach(p, s, e, h, B.ua, B.fa, x, y, z, px, py, pz); }

// Walking and running. phase 0..1 is one full stride (two steps); speed in m/s; style makes people move differently.
export function gait(p, B, phase, speed, o = {}) {
  const run = clamp((speed - 2.1) / 1.6, 0, 1), go = clamp(speed / 1.1, 0, 1), w = phase * Math.PI * 2, stride = mix(.33 * go, .52, run) * clamp(speed / mix(1.45, 4.6, run), .55, 1.25), st = o.style || 0;
  const bob = mix(.018 * go, .045, run) * cos(w * 2), hy = mix(.945, .905, run) + bob * (run > .5 ? -1 : -1), hip = sin(w) * mix(.10, .16, run) * go;
  torso(p, B, 0, hy, sin(w) * .018 * go, mix(.02 + .02 * st, .2, run) + (o.lean || 0), sin(w) * -.02 * go + (o.bend || 0), -hip * 1.5 + (o.twist || 0), hip, (o.look || 0), o.nod ?? .02);
  for (const s of [-1, 1]) {
    const q = w + (s < 0 ? 0 : Math.PI), c = cos(q), up = Math.max(0, -sin(q)), lift = mix(.09 * go, .30, run) * up * up, back = c < 0 ? -c : 0;   // the foot goes back on the ground and forward in the air
    const x = c * stride - .01, y = .085 + lift + back * back * mix(.05, .10, run) * go; legTo(p, B, s, x, y, s * mix(B.hw + .012, .05, run), (c > 0 ? .28 * c : .75 * c) * go * mix(1, .8, run) - up * .25 * go, s * .1);
  }
  if (!o.hands) for (const s of [-1, 1]) {
    const c = cos(w + (s < 0 ? Math.PI : 0)) * go, i = s < 0 ? shL : shR, X = p[i * 3], Y = p[i * 3 + 1], Z = p[i * 3 + 2], fx = mix(.03 + c * .22, .16 + c * .26, run), fy = mix(-.485 + Math.abs(c) * .045, -.17 + c * .12, run), fz = mix(s * (.075 + .03 * st), -s * .02, run);
    armTo(p, B, s, X + fx, Y + fy, Z + fz, -1, mix(-.3, -.5, run), s * .45);
  }
  return p;
}
// Standing about: 0 waiting, 1 on the phone, 2 looking at a phone, 3 talking with the hands, 4 arms folded, 5 leaning on a railing or wall
export function stand(p, B, t, kind = 0, seed = 0, o = {}) {
  const b = sin(t * 1.7 + seed), s2 = sin(t * .45 + seed * 2), side = seed & 1 ? 1 : -1, sh = s2 * .035;
  torso(p, B, 0, .935 + b * .003, sh, .02 + b * .008 + (o.lean || 0), -sh * .8, (o.twist || 0) + s2 * .05, 0, (o.look || 0) + (kind === 2 ? 0 : sin(t * .31 + seed) * .35), kind === 2 ? -.5 : (o.nod || 0));
  legTo(p, B, -1, .02 + side * .03, .085, -.115, 0, -.22); legTo(p, B, 1, .02 - side * .03, .085, .115, 0, .22); if (o.hands) return p;
  const L = shL * 3, R = shR * 3, arm = (s, x, y, z, ...r) => armTo(p, B, s, p[s < 0 ? L : R] + x, p[(s < 0 ? L : R) + 1] + y, p[(s < 0 ? L : R) + 2] + z, ...r);
  if (kind === 1) { arm(side, .1, .145, -side * .055, .1, -1, side * .9); arm(-side, .05, -.49, -side * .07); }
  else if (kind === 2) { arm(side, .27, -.2, -side * .11, -.2, -1, side * .5); arm(-side, .25, -.23, side * .1, -.2, -1, -side * .5); }
  else if (kind === 3) { const g = Math.max(0, sin(t * .7 + seed)), h = sin(t * 3.1 + seed); arm(1, mix(.05, .28, g), mix(-.49, -.2 + h * .06, g), mix(.07, .05 + h * .06, g)); arm(-1, mix(.05, .27, g * .8), mix(-.49, -.22 - h * .05, g * .8), -.07 - .04 * g * h); }
  else if (kind === 4) { arm(-1, .2, -.23, .27, -.2, -1, -.7); arm(1, .22, -.27, -.25, -.2, -1, .7); }
  else { arm(-1, .035, -.495, -.07 + sh * .3); arm(1, .035, -.495, .07 + sh * .3); }
  return p;
}
// Sitting on a bench, or in a car
export function sit(p, B, t, seed = 0) { torso(p, B, -.08, .52, 0, -.12, 0, 0, 0, sin(t * .3 + seed) * .4, 0); legTo(p, B, -1, .36, .085, -.14); legTo(p, B, 1, .34, .085, .15); armTo(p, B, -1, .2, .62, -.12); armTo(p, B, 1, .22, .62, .12); return p; }
// Terrified: crouching with the arms over the head
export function cower(p, B, t, seed = 0) { const q = sin(t * 17 + seed) * .006; torso(p, B, -.12, .5 + q, 0, .75, 0, 0, 0, 0, -.7); legTo(p, B, -1, .1, .085, -.13, .0, -.2); legTo(p, B, 1, -.12, .085, .13, -.5, .2); armTo(p, B, -1, .30 + q, 1.0, -.02, .6, -.2, -1); armTo(p, B, 1, .29 - q, 1.02, .03, .6, -.2, 1); return p; }
// Hands up
export function surrender(p, B, t) { stand(p, B, t, 0, 1, { hands: 1 }); for (const s of [-1, 1]) { const i = (s < 0 ? shL : shR) * 3; armTo(p, B, s, p[i] + .1, p[i + 1] + .36 + sin(t * 9) * .006, p[i + 2] + s * .2, 0, -.2, s); } return p; }

// Where the hands go, on top of any stance. pitch: up is plus. All of these keep the legs that gait() or stand() made.
export function holdGun(p, B, kind, pitch, kick = 0, low = 0) {
  const cx = (p[shL * 3] + p[shR * 3]) / 2, cy = p[shR * 3 + 1], cz = (p[shL * 3 + 2] + p[shR * 3 + 2]) / 2, a = pitch - low * .95, c = cos(a), s = sin(a), far = (kind === 'long' ? .3 : .47) - kick * .07, side = kind === 'long' ? .1 : .035, dy = kind === 'long' ? -.05 : .035;
  const hx = cx + c * far - s * dy, hy = cy + s * far + c * dy, hz = cz + side; armTo(p, B, 1, hx, hy, hz, -.3, -1, .8);
  if (kind === 'long') armTo(p, B, -1, cx + c * (.56 - kick * .06) - s * (dy + .015), cy + s * (.56 - kick * .06) + c * (dy + .015), cz + .055, -.1, -1, -.7); else armTo(p, B, -1, hx + c * .015 + s * .03, hy - c * .035, hz - .055, -.3, -1, -.8);
  const k = 1 - low; put(p, nose, p[head * 3] + cos(a * k) * .113, p[head * 3 + 1] + sin(a * k) * .113 - .01, p[head * 3 + 2]); return p;
}
export function guard(p, B, t = 0) { const b = sin(t * 7) * .012; const y = p[shR * 3 + 1], x = p[chest * 3]; armTo(p, B, -1, x + .33, y + .02 + b, -.1, 0, -1, -.6); armTo(p, B, 1, x + .23, y - .02 - b, .11, 0, -1, .6); return p; }
// Punches and swings: k goes 0..1 through the move. Returns true while the blow can land.
const ease = t => t * t * (3 - 2 * t), hitCurve = k => k < .22 ? -ease(k / .22) * .35 : k < .42 ? mix(-.35, 1, ease((k - .22) / .2)) : Math.max(0, 1 - ease(clamp((k - .5) / .5, 0, 1)));
export function strike(p, B, move, k, pitch = 0) {
  const h = hitCurve(k), y = p[shR * 3 + 1], x = p[chest * 3], turn = (m, a) => { const c = cos(a), s = sin(a); for (const i of [shL, shR]) { const dx = p[i * 3] - x, dz = p[i * 3 + 2]; p[i * 3] = x + dx * c - dz * s; p[i * 3 + 2] = dx * s + dz * c; } };
  if (move === 'kick') { torso(p, B, -.02 * h, .93, 0, -.28 * Math.max(0, h), 0, 0, 0, 0, .1); legTo(p, B, -1, -.02, .085, -.09, 0, -.4); const f = Math.max(0, h); legTo(p, B, 1, mix(-.1, .72, f), mix(.16, .82, f), .1, mix(-.4, .9, f)); return guard(p, B); }
  if (move === 'bat') { const g = clamp(h, -.35, 1), a = mix(1.25, -1.15, (g + .35) / 1.35); turn(0, a * .55); const X = x + cos(a) * .42, Z = sin(a) * .42; armTo(p, B, 1, X, y - .12, Z, -.4, -1, .8); armTo(p, B, -1, X - .02, y - .17, Z - .06, -.4, -1, -.8); return p; }
  const s = move === 'jab' || move === 'hookL' ? -1 : 1, m = Math.max(0, h), w = Math.min(0, h); guard(p, B); turn(0, -s * h * .55); const i = (s < 0 ? shL : shR) * 3;
  if (move[0] === 'h') { const a = mix(1.35, -.55, m) * s; armTo(p, B, s, x + cos(a) * .44, y + .06 + pitch * .3, sin(a) * .44, -.2, -.1, s); }
  else if (move === 'upper') armTo(p, B, s, x + mix(.16, .4, m), y + mix(-.34, .2, m), s * .06, -.4, -1, s * .5);
  else armTo(p, B, s, mix(p[i] + .2 + w * .2, x + .6, m), y + mix(-.02, .09 + pitch * .5, m), mix(s * .12, 0, m), -.2, -.9, s * .6);
  return p;
}
export const landing = k => k > .26 && k < .5;
// Reaching for the door handle and swinging into the seat; k 0..1
export function boarding(p, B, k, side) { const a = ease(clamp(k * 2.2, 0, 1)), b = ease(clamp((k - .45) / .55, 0, 1)); torso(p, B, 0, mix(.93, .5, b), side * b * .5, mix(.05, .3, a) - b * .3, side * b * -.3, 0, 0, side * .4, 0); legTo(p, B, side, mix(0, .3, b), mix(.085, .35, b), side * mix(.1, .55, b)); legTo(p, B, -side, 0, .085, -side * .1); const i = (side < 0 ? shL : shR) * 3; armTo(p, B, side, p[i] + .3, p[i + 1] - .28, p[i + 2] + side * .15); const j = (side < 0 ? shR : shL) * 3; armTo(p, B, -side, p[j] + .1, p[j + 1] - .45, p[j + 2]); return p; }
export function jump(p, B, k) { torso(p, B, 0, .93, 0, .15, 0, 0, 0, 0, .05); legTo(p, B, -1, .28, .34, -.11, -.3); legTo(p, B, 1, -.16, .2, .11, -.8); for (const s of [-1, 1]) { const i = (s < 0 ? shL : shR) * 3; armTo(p, B, s, p[i] + (s < 0 ? -.05 : .2), p[i + 1] - .22 + k * .1, p[i + 2] + s * .3); } return p; }
// Getting off the floor: crouched on one knee, hand on the ground (k 0) to standing (k 1)
export function rise(p, B, k) { const e = ease(k); torso(p, B, mix(-.1, 0, e), mix(.42, .935, e), 0, mix(1.0, .03, e), 0, 0, 0, 0, mix(.1, 0, e)); legTo(p, B, 1, mix(.24, .02, e), .085, .13, 0, .15); legTo(p, B, -1, mix(-.26, 0, e), mix(.1, .085, e), -.13, mix(-.9, 0, e), -.15); armTo(p, B, 1, mix(.4, .04, e), mix(.1, .93, e), mix(.24, .26, e)); armTo(p, B, -1, mix(.3, .04, e), mix(.52, .93, e), mix(-.12, -.26, e)); return p; }

// ---------- high above the street ----------
// Hanging from a web. t: seconds, rise: -1 on the way down to 1 on the way up. The arms that hold a web are set by the game.
export function dangle(p, B, t, rise, hands) { const k = clamp(rise, -1, 1), up = Math.max(0, k), dn = Math.max(0, -k), q = sin(t * 3) * .04; torso(p, B, 0, .95, 0, mix(.05, -.28, up) + dn * .25, 0, 0, sin(t * 2) * .1, 0, .1); legTo(p, B, -1, mix(-.18, .52, up) - dn * .3, mix(.2, .42, up) + dn * .2, -.1 + q, -.5 - dn * .5); legTo(p, B, 1, mix(.12, .30, up) - dn * .1, mix(.42, .22, up) + dn * .12, .11 - q, -.6); for (const s of [-1, 1]) if (hands[s < 0 ? 0 : 1]) { const i = (s < 0 ? shL : shR) * 3; armTo(p, B, s, p[i] - .1 - up * .1, p[i + 1] - .16 + q, p[i + 2] + s * .42); } return p; }
// Falling: arms and legs spread, everything flutters more the faster it goes.
export function plunge(p, B, t, fast) { const w = i => sin(t * (9 + i) + i * 2) * .07 * (.4 + fast); torso(p, B, 0, .95, 0, .15 + .25 * fast, w(1) * .5, 0, 0, 0, -.1); legTo(p, B, -1, -.16 + w(2), .30, -.24, -.7); legTo(p, B, 1, .14 + w(3), .36, .24, -.7); for (const s of [-1, 1]) { const i = (s < 0 ? shL : shR) * 3; armTo(p, B, s, p[i] + .12 + w(4) * s, p[i + 1] + .1 + .2 * fast + w(5 + s), p[i + 2] + s * .44, -1, -.2, s); } return p; }
// Flying along two webs: arms stretched ahead, legs trailing.
export function dart(p, B, t) { torso(p, B, 0, .95, 0, 0, 0, 0, sin(t * 14) * .05, 0, .5); legTo(p, B, -1, -.05 + sin(t * 13) * .05, .13, -.09, -1.2); legTo(p, B, 1, .06, .26, .09, -1.2); for (const s of [-1, 1]) { const i = (s < 0 ? shL : shR) * 3; armTo(p, B, s, p[i] + .08, p[i + 1] + .5, p[i + 2] - s * .04, .2, 0, s); } return p; }
// On a wall, facing it. phase moves the hands and feet up it in turn.
export function climb(p, B, phase) { const w = phase * Math.PI * 2; torso(p, B, 0, .95, sin(w) * .03, .06, 0, sin(w) * .12, 0, 0, .5); for (const s of [-1, 1]) { const k = sin(w + (s < 0 ? 0 : Math.PI)); legTo(p, B, s, .26, .46 + k * .15, s * .3, -.4, s * .9); const i = (s < 0 ? shL : shR) * 3; armTo(p, B, s, p[i] + .30, p[i + 1] + .28 - k * .15, p[i + 2] + s * .1, -.3, -.6, s); } return p; }
// Straightens one arm from the shoulder in a direction given in the body's own frame.
export function pointArm(p, B, side, x, y, z, bend = .985) { const i = (side < 0 ? shL : shR) * 3, l = Math.hypot(x, y, z) || 1, r = (B.ua + B.fa) * bend; armTo(p, B, side, p[i] + x / l * r, p[i + 1] + y / l * r, p[i + 2] + z / l * r, -.4, -1, side * .6); return p; }

// ---------- between a person's own frame and the world ----------
export function toWorld(q, x, y, z, a, s, out) { const c = cos(a), n = sin(a); for (let i = 0; i < NJ * 3; i += 3) { const u = q[i] * s, w = q[i + 2] * s; out[i] = x + u * c - w * n; out[i + 1] = y + q[i + 1] * s; out[i + 2] = z + u * n + w * c; } return out; }
export const blend = (a, b, t, out) => { for (let i = 0; i < NJ * 3; i++) out[i] = a[i] + (b[i] - a[i]) * t; return out; };
