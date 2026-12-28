// Models the people of the city, and the hero, and writes game-city/cast.bin.   node game-city-src/cast.mjs
// Each person is a set of soft shapes (muscles, clothes, hair) melted together and turned into a smooth mesh, at three levels of detail.
// Every vertex knows which two bones move it and which colour slot it belongs to; the game dresses people by changing the slots.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url';
const { BODY, J } = await import('data:text/javascript;base64,' + fs.readFileSync(new URL('../game-city/body.js', import.meta.url)).toString('base64'));      // the site has no package.json, so node needs telling it is a module
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../game-city/cast.bin');
export const SLOT = { skin: 0, hair: 1, top: 2, bottom: 3, shoe: 4, dark: 5, extra: 6, white: 7, lips: 8 };

// ---------- shapes: functions of (x, y, z) giving the distance to the surface, minus inside ----------
const len = Math.hypot, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
const melt = (k, ...f) => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k); return d; };
const cone = (a, b, r0, r1, fx = 1) => { const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = e[0] ** 2 + e[1] ** 2 + e[2] ** 2; return (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * e[0] + py * e[1] + pz * e[2]) / l, 0, 1); return len((px - e[0] * t) / fx, py - e[1] * t, pz - e[2] * t) - mix(r0, r1, t); }; };
const egg = (c, r) => (x, y, z) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k = len(a, b, d), g = len(a / r[0], b / r[1], d / r[2]); return g ? k * (k - 1) / g : -Math.min(...r); };
const cut = (f, ...planes) => (x, y, z) => { let d = f(x, y, z); for (const [nx, ny, nz, o] of planes) d = -smin(-d, o - nx * x - ny * y - nz * z, .014); return d; };
const carve = (f, g, k = .01) => (x, y, z) => -smin(-f(x, y, z), g(x, y, z), k);
const both = (f, g) => (x, y, z) => -smin(-f(x, y, z), -g(x, y, z), .006);
const grow = (f, r) => (x, y, z) => f(x, y, z) - r;
const pair = f => { const a = f(-1), b = f(1); return (x, y, z) => Math.min(a(x, y, z), b(x, y, z)); };
// A trunk through cross-sections [height, half depth, half width, forward]
const loft = S => (x, y, z) => { const n = S.length; let i = 0; while (i < n - 2 && y > S[i + 1][0]) i++; let t = clamp((y - S[i][0]) / (S[i + 1][0] - S[i][0]), 0, 1); t = t * t * (3 - 2 * t); const q = S[i], w = S[i + 1], d = mix(q[1], w[1], t), h = mix(q[2], w[2], t), c = mix(q[3], w[3], t), a = Math.abs(x - c) / d, b = Math.abs(z) / h, k = Math.pow(a ** 2.35 + b ** 2.35, 1 / 2.35), s = (k - 1) * Math.min(d, h) * .95, o = Math.max(S[0][0] - y, y - S[n - 1][0]); return o > 0 ? Math.max(s, o) : s; };

// ---------- a person ----------
function person(o) {
  const f = o.sex, B = BODY[f].rest, at = i => [B[i * 3], B[i * 3 + 1], B[i * 3 + 2]], big = o.big || 0, side = s => s < 0 ? ['shL', 'elL', 'haL', 'hipL', 'knL', 'anL', 'toL'].map(k => at(J[k])) : ['shR', 'elR', 'haR', 'hipR', 'knR', 'anR', 'toR'].map(k => at(J[k]));
  const along = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), P = [];
  const trunk = loft(f ? [[.84, .088, .150, -.012], [.93, .106, .168, -.016], [1.0, .100, .158, -.008], [1.10, .080, .122, 0], [1.2, .088, .130, .004], [1.3, .098, .146, .01], [1.39, .088, .150, 0], [1.45, .062, .10, -.008], [1.50, .046, .05, 0]]
    : [[.84, .098, .150, -.006], [.93, .110 + big * .4, .164 + big * .6, -.008 + big * .2], [1.0, .108 + big, .158 + big, big * .5], [1.10, .104 + big * 1.4, .148 + big, .002 + big * .7], [1.2, .110 + big, .156 + big * .7, .006 + big * .4], [1.31, .122 + big * .3, .180 + big * .3, .008], [1.39, .112, .186, 0], [1.455, .074, .125, -.01], [1.50, .054, .06, 0]]);
  const shoulders = pair(s => { const [a] = side(s); return cone([-.008, 1.425, s * .07], [a[0], a[1] - .02, a[2] - s * .012], .05, f ? .044 : .054); });
  const bust = f ? pair(s => egg([.075, 1.29, s * .062], [.058, .058, .058])) : pair(s => egg([.07, 1.335, s * .078], [.06, .056, .085]));
  const torso = melt(.05, trunk, shoulders, bust);
  const armR = f ? [.042, .035, .031, .024] : [.053 + big * .2, .043, .040, .029];
  const upper = (s, g = 0) => { const [a, b] = side(s); return cone(a, b, armR[0] + g, armR[1] + g); }, lower = (s, g = 0, g2 = g) => { const [, b, c] = side(s); return cone(b, c, armR[2] + g + .002, armR[3] + g2); };
  const legR = f ? [.082, .054, .049, .034] : [.084 + big * .3, .058, .053, .040];
  const thigh = (s, g = 0, g2 = g) => { const [, , , h, k] = side(s); return melt(.03, cone([h[0], h[1] - .02, h[2] + s * -.002], k, legR[0] + g, legR[1] + g2), cone([-.045, .9, s * .078], [-.035, .84, s * .082], .075 + g * .5, .07 + g * .5)); }, shin = (s, g = 0, g2 = g) => { const [, , , , k, a] = side(s); return melt(.02, cone(k, a, legR[2] + g, legR[3] + g2), cone([k[0] - .028, k[1] - .09, k[2]], [k[0] - .024, k[1] - .2, k[2]], .036 + g * .7, .028 + g * .6)); };
  // hands: palm, four fingers a little curled, thumb
  const hand = s => { const [, e, w] = side(s), d = along(e, w, 1).map((v, i) => v - e[i]), l = len(...d), u = d.map(v => v / l), k = f ? .88 : 1, q = (t, x, n) => [w[0] + u[0] * t * k + x * k, w[1] + u[1] * t * k - n * .12 * k, w[2] + u[2] * t * k - s * n * k]; const F = []; for (let i = 0; i < 4; i++) { const x = .028 - i * .0185, L = [.076, .086, .08, .064][i]; F.push(melt(.006, cone(q(.078, x, 0), q(.078 + L * .55, x * 1.02, .006), .0088, .0082), cone(q(.078 + L * .55, x * 1.02, .006), q(.078 + L * .96, x, .026), .0082, .0068))); } return melt(.012, cone(q(-.01, 0, 0), q(.03, .002, 0), .026, .027), melt(.02, cone(q(.03, .016, 0), q(.082, .02, 0), .017, .0135), cone(q(.03, -.014, 0), q(.078, -.02, 0), .017, .0125), cone(q(.04, 0, .002), q(.08, 0, 0), .017, .014)), ...F, cone(q(.022, .024, .004), q(.074, .052, .018), .0135, .0095), cone(q(.074, .052, .018), q(.1, .055, .024), .0095, .0078)); };
  // ---------- head ----------
  const m = f ? 0 : 1, H = 1.64, skull = egg([-.012, H + .032, 0], [.099, .104, .077]), face = egg([.03, H - .028, 0], [.064, .084, f ? .056 : .060]), jaw = melt(.03, cone([.012, H - .072, -.042 - m * .004], [.066, H - .1, -.012], .019, .016 + m * .002), cone([.012, H - .072, .042 + m * .004], [.066, H - .1, .012], .019, .016 + m * .002)), chin = egg([.076, H - .102, 0], [.019, .016, .021 + m * .004]);
  const cheeks = pair(s => egg([.058, H - .03, s * .038], [.026, .022, .02])), brow = egg([.074, H + .03, 0], [.017, .012, .05 + m * .003]), nose = melt(.012, cone([.088, H + .016, 0], [.110, H - .024, 0], .0065, .0105), pair(s => egg([.101, H - .029, s * .0105], [.0105, .0075, .0065]))), lipsBase = egg([.084, H - .064, 0], [.016, .017, .026]);
  let headF = melt(.03, skull, face, jaw, chin, cheeks); headF = melt(.014, headF, brow, nose, lipsBase); headF = carve(headF, pair(s => egg([.102, H + .006, s * .031], [.018, .0115, .017])), .012); headF = carve(headF, egg([.104, H - .0655, 0], [.012, .0014, .022]), .004);
  const ears = pair(s => carve(egg([-.004, H - .004, s * (.077)], [.019, .031, .0105]), egg([.002, H - .002, s * .088], [.011, .02, .008]), .006)), neckR = f ? .046 : .058, neck = cone([-.018, 1.44, 0], [-.012, H - .055, 0], neckR + .004, neckR);
  P.push({ s: 'skin', f: melt(.012, melt(.025, headF, neck), ears), box: [-.13, 1.42, -.11, .14, 1.79, .11], fine: 1 });
  for (const s of [-1, 1]) {
    P.push({ s: 'white', f: egg([.0745, H + .006, s * .031], [.0125, .0125, .0145]), box: [.055, H - .012, s * .031 - .018, .095, H + .024, s * .031 + .018], fine: 3, near: 1 });
    P.push({ s: 'dark', f: egg([.0835, H + .006, s * .0305], [.0048, .0068, .0068]), box: [.075, H - .005, s * .0305 - .011, .093, H + .017, s * .0305 + .011], fine: 4, near: 1 });
    P.push({ s: 'skin', f: cut(egg([.0765, H + .0062, s * .031], [.0145, .0138, .0172]), [.35, -1, 0, -(H + .0098) + .35 * .08]), box: [.055, H - .012, s * .031 - .022, .1, H + .028, s * .031 + .022], fine: 3, near: 1 });
    P.push({ s: 'hair', f: melt(.006, cone([.0915, H + .027, s * .013], [.088, H + .0335 - f * -.002, s * .031], .0036 + m * .0012, .0036 + m * .001), cone([.088, H + .0335, s * .031], [.073, H + .028, s * .05], .0036 + m * .001, .002)), box: [.062, H + .015, s * .031 - .03, .102, H + .045, s * .031 + .03], fine: 3, near: 1 });
  }
  P.push({ s: 'lips', f: melt(.004, cone([.0985, H - .0585, -.004], [.086, H - .0635, -.021], .0048, .0022), cone([.0985, H - .0585, .004], [.086, H - .0635, .021], .0048, .0022), cone([.0965, H - .0715, -.006], [.086, H - .0655, -.02], .0062, .0022), cone([.0965, H - .0715, .006], [.086, H - .0655, .02], .0062, .0022)), box: [.074, H - .085, -.032, .11, H - .045, .032], fine: 3, near: 1 });
  // ---------- hair ----------
  const faceGap = egg([.115, H - .018, 0], [.078, .092, .072]), earGap = pair(s => egg([.012, H - .012, s * .085], [.026, .034, .03])), cap = (g, low = H - .035) => cut(carve(carve(grow(skull, g), faceGap, .012), earGap, .01), [0, -1, 0, -low]);
  const hb = [-.2, 1.2, -.16, .14, 1.86, .16], hair = {
    short: () => melt(.02, cap(.011), cut(egg([.022, H + .098, 0], [.075, .045, .064]), [0, -1, 0, -(H + .05)])), fade: () => melt(.018, cap(.004, H - .02), cut(egg([.0, H + .092, 0], [.09, .05, .068]), [0, -1, 0, -(H + .055)])), curly: () => { const c = []; for (let i = 0; i < 46; i++) { const a = i * 2.39996, y = 1 - i / 46 * 1.02, r = Math.sqrt(Math.max(0, 1 - y * y)), q = [-.012 + Math.cos(a) * r * .1, H + .045 + y * .095, Math.sin(a) * r * .083]; if (q[0] > .075 && q[1] < H + .06) continue; c.push(egg(q, [.026, .026, .026])); } return melt(.008, cap(.012), ...c); },
    bald: () => cap(.0022, H - .03), long: () => melt(.03, cap(.014, H - .1), cut(carve(melt(.03, cone([-.05, H + .02, 0], [-.075, H - .24, 0], .084, .055), pair(s => cone([-.01, H + .01, s * .068], [.0, H - .24, s * .088], .03, .02))), neckHole(), .012), [0, -1, 0, -(H - .30)])), bob: () => carve(melt(.03, cap(.02, H - .1), pair(s => cone([-.012, H + .03, s * .07], [.012, H - .085, s * .074], .036, .028)), cone([-.055, H, 0], [-.055, H - .085, 0], .072, .055)), faceGap, .012),
    pony: () => melt(.016, cap(.009, H - .03), egg([-.112, H + .055, 0], [.03, .028, .028]), cone([-.125, H + .05, 0], [-.142, H - .15, 0], .028, .013)), bun: () => melt(.014, cap(.009, H - .03), egg([-.05, H + .15, 0], [.04, .036, .04])),
    cap: () => cap(.006, H - .03),
  }; function neckHole() { return egg([.03, H - .16, 0], [.075, .12, .085]); }
  P.push({ s: 'hair', f: hair[o.hair](), box: hb, fine: o.hair === 'curly' ? 1 : .8 });
  if (o.beard) P.push({ s: 'hair', f: cut(carve(carve(grow(melt(.03, face, jaw, chin), .005), egg([.105, H - .062, 0], [.03, .0135, .027]), .006), egg([.09, H + .03, 0], [.08, .066, .09]), .01), [-1, 0, 0, -.012]), box: [-.02, H - .13, -.09, .12, H, .09], fine: 1 });
  if (o.hat === 'cap') { P.push({ s: 'extra', f: melt(.012, cut(grow(skull, .019), [0, -1, 0, -(H + .045)]), both(egg([.115, H + .05, 0], [.095, .3, .073]), (x, y) => Math.abs(y - (H + .053) + Math.max(0, x - .08) * .22) - .009)), box: [-.14, H + .02, -.12, .2, H + .18, .12], fine: 1 }); }
  if (o.hat === 'police') { P.push({ s: 'extra', f: melt(.008, cut(grow(skull, .016), [0, -1, 0, -(H + .05)], [0, 1, 0, H + .10]), both(egg([-.008, H + .125, 0], [.135, .04, .118]), (x, y) => Math.abs(y - (H + .118) - x * .1) - .022)), box: [-.17, H + .03, -.15, .17, H + .18, .15], fine: 1 }); P.push({ s: 'dark', f: melt(.004, both(egg([.095, H + .05, 0], [.055, .3, .07]), (x, y) => Math.abs(y - (H + .056) + Math.max(0, x - .08) * .5) - .008), both(grow(skull, .0195), (x, y) => Math.abs(y - (H + .068)) - .012)), box: [-.14, H + .0, -.12, .18, H + .11, .12], fine: 1.2 }); }
  if (o.glasses) P.push({ s: 'dark', f: melt(.003, pair(s => egg([.0955, H + .004, s * .032], [.0055, .0165, .0225])), cone([.0985, H + .009, -.012], [.0985, H + .009, .012], .0025, .0025), pair(s => cone([.088, H + .009, s * .054], [.0, H + .012, s * .079], .0028, .0028))), box: [-.02, H - .02, -.09, .115, H + .03, .09], fine: 2, near: 1 });

  // ---------- clothes ----------
  const sleeve = (kind, g) => pair(s => { const [a, b, c] = side(s), d = b.map((v, i) => v - a[i]), l = len(...d), u = d.map(v => v / l); if (kind === 'long') return melt(.025, upper(s, g), lower(s, g + .002, g + .006)); const t = kind === 'cap' ? .3 : .62, e = along(a, b, t); return cut(cone(a, b, armR[0] + g + .004, armR[1] + g + .013), [u[0], u[1], u[2], u[0] * e[0] + u[1] * e[1] + u[2] * e[2]]); });
  const tb = [-.2 - big, .5, -.46, .24 + big * 2, 1.56, .46], G = o.fit || .011, hem = o.hem || .9, neckCut = (r, y) => egg([.045, y, 0], [r * 1.25, r, r]);
  const cuffs = s => { const [, b, c] = side(s), d = c.map((v, i) => v - b[i]), l = len(...d), u = d.map(v => v / l), e = along(b, c, .97); return [u[0], u[1], u[2], u[0] * e[0] + u[1] * e[1] + u[2] * e[2]]; };
  let top;
  if (o.top !== 'dress') {
    let shell = grow(torso, G); if (o.fit > .018) shell = melt(.05, shell, cone([0, 1.0, 0], [0, 1.2, 0], .12 + big, .13 + big, .82));
    top = o.sleeves === 'none' ? shell : melt(.022, shell, sleeve(o.sleeves, G)); top = cut(top, [0, -1, 0, -hem]); top = carve(top, neckCut(o.neck || .075, 1.505), .006); if (o.sleeves === 'long') { const L = cuffs(-1), R = cuffs(1); const q = top; top = (x, y, z) => { const c = z < 0 ? L : R; return Math.abs(z) > .25 ? Math.max(q(x, y, z), c[0] * x + c[1] * y + c[2] * z - c[3]) : q(x, y, z); }; }
    if (o.sleeves === 'none') { const q = top; top = carve(q, pair(s => egg([0, 1.41, s * (B[J.shR * 3 + 2] + .012)], [.075, .07, .045])), .012); }
  } else { top = melt(.05, grow(torso, .009), loft([[o.hem, .16, .2, 0], [.8, .145, .19, -.005], [.97, .112, .168, -.01], [1.1, .084, .128, 0]])); top = cut(top, [0, -1, 0, -o.hem]); top = carve(carve(top, neckCut(.095, 1.49), .008), pair(s => egg([0, 1.43, s * (B[J.shR * 3 + 2] + .01)], [.08, .06, .05])), .012); }
  if (o.open) {                         // an open jacket: the front is parted and the shirt shows
    const gap = both((x, y, z) => Math.abs(z) - (.028 + Math.max(0, y - 1.02) * (o.suit ? .15 : .1)), x => .02 - x); P.push({ s: 'extra', f: cut(carve(grow(torso, .006), neckCut(.07, 1.505), .006), [0, -1, 0, -.93], [-1, 0, 0, 0]), box: [-.02, .9, -.12, .22 + big, 1.52, .12], fine: .8 }); top = carve(top, gap, .005);
    if (o.suit) P.push({ s: 'dark', f: both(grow(torso, .011), (x, y, z) => Math.max(Math.abs(z) - (.011 + (1.45 - y) * .035), .3 * (1.08 - y), y - 1.455, -x)), box: [.0, 1.03, -.05, .2, 1.48, .05], fine: 1.3 });
  }
  if (o.collar) top = melt(.008, top, cut(carve(cone([-.012, 1.46, 0], [-.006, 1.505, 0], neckR + .022, neckR + .02), cone([-.01, 1.42, 0], [.0, 1.56, 0], neckR + .008, neckR + .01), .004), [.45, 1, 0, 1.505]));
  if (o.hoodUp) P.push({ s: 'top', f: melt(.02, carve(carve(grow(melt(.05, skull, egg([-.05, H - .05, 0], [.085, .11, .088])), .026), egg([.13, H - .01, 0], [.105, .125, .078]), .014), grow(skull, .012), .008), carve(cone([-.03, 1.45, 0], [-.03, 1.55, 0], .115, .1), cone([.0, 1.4, 0], [.02, 1.62, 0], .078, .082), .012)), box: [-.2, 1.42, -.15, .13, 1.82, .15], fine: 1 });
  if (o.mask) P.push({ s: 'extra', f: melt(.01, both(grow(melt(.03, face, jaw, chin, egg([.098, H - .035, 0], [.022, .03, .02])), .009), (x, y, z) => Math.max(y - (H - .014 + Math.abs(z) * .12), -.012 - x)), cone([.07, H - .12, 0], [.082, H - .175, 0], .03, .008, .8)), box: [-.03, H - .2, -.09, .15, H + .02, .09], fine: 1.2 });
  if (o.hood) top = melt(.03, top, cut(carve(egg([-.052, 1.485, 0], [.082, .055, .105]), egg([-.03, 1.545, 0], [.072, .055, .08]), .012), [1, 0, 0, .05]));
  P.push({ s: 'top', f: top, box: tb });
  if (o.vest) { P.push({ s: 'dark', f: carve(cut(grow(melt(.06, trunk, bust), .03), [0, -1, 0, -1.04], [0, 1, 0, 1.43]), neckCut(.09, 1.5), .01), box: [-.2, 1.0, -.25, .22, 1.47, .25] }); P.push({ s: 'white', f: both(grow(melt(.06, trunk, bust), .0335), (x, y, z) => Math.max(Math.abs(z) - .085, Math.abs(y - 1.3) - .022, x)), box: [-.22, 1.27, -.1, -.05, 1.33, .1], fine: 1.2 }); }
  if (o.belt || o.vest) P.push({ s: 'dark', f: both(grow(trunk, o.vest ? .024 : .015), (x, y) => Math.abs(y - .985) - (o.vest ? .024 : .016)), box: [-.2 - big, .95, -.27, .22 + big * 2, 1.02, .27] });
  // legs
  const seat = cut(grow(melt(.04, trunk, pair(s => cone([-.045, .92, s * .07], [-.04, .86, s * .08], .076, .07))), .008), [0, 1, 0, 1.0]);
  const knee = o.legs === 'shorts' ? .56 : 0;
  if (o.legs === 'shorts') P.push({ s: 'bottom', f: cut(melt(.03, seat, pair(s => thigh(s, .014, .036))), [0, -1, 0, -knee]), box: [-.22, .5, -.24, .22 + big, 1.02, .24] });
  else if (o.legs !== 'none') { const [a, b, c] = o.legs === 'slim' ? [.006, .008, .012] : o.legs === 'wide' ? [.012, .024, .034] : [.009, .016, .025]; P.push({ s: 'bottom', f: cut(melt(.03, seat, pair(s => melt(.03, thigh(s, a, b), shin(s, b, c)))), [0, -1, 0, -.062]), box: [-.22, .05, -.24, .22 + big, 1.02, .24] }); }
  if (o.legs === 'shorts' || o.legs === 'none') P.push({ s: 'skin', f: pair(s => melt(.025, cut(thigh(s), [0, 1, 0, .72]), shin(s), cone([.0, .11, s * .106], [-.005, .06, s * .106], .036, .04))), box: [-.13, .05, -.2, .13, .74, .2] });
  P.push({ s: 'skin', f: pair(s => { const h = hand(s); return o.sleeves === 'long' ? melt(.012, cut(lower(s), [0, 1, 0, 1.0]), h) : melt(.014, upper(s), lower(s), h); }), box: [-.09, .7, -.47, .12, o.sleeves === 'long' ? 1.02 : o.sleeves === 'none' || o.top === 'dress' ? 1.47 : 1.36, .47], fine: 1.25, limbs: 1 });
  for (const s of [-1, 1]) {
    const [, , , , , a, t] = side(s), z = a[2] + s * .004, z2 = t[2] + s * .002, tall = o.shoe === 'boot' ? .06 : 0; P.push({ s: 'shoe', f: cut(melt(.03, cone([-.045, .048, z], [-.01, .06, z], .043, .046), cone([.0, .055, z], [.135, .038, z2], .046, .037), cone([.06, .036, (z + z2) / 2], [.15, .034, z2], .046, .033), cone([-.018, .07, z], [-.018, .1 + tall, z], .046, .044)), [0, -1, 0, -.012], [0, 1, 0, .115 + tall]), box: [-.12, 0, z - .085, .22, .22, z + .085], fine: 1 });
    P.push({ s: o.shoe === 'trainer' ? 'white' : 'dark', f: cut(grow(melt(.03, cone([-.045, .02, z], [.0, .02, z], .044, .044), cone([.0, .02, z], [.15, .02, z2], .047, .036)), .003), [0, -1, 0, 0], [0, 1, 0, .022]), box: [-.12, -.01, z - .085, .22, .04, z + .085], fine: 1 });
  }
  return { sex: f, parts: P };
}

// ---------- a smooth surface from the shape (surface nets), with normals from the shape itself ----------
function surface(part, step) {
  const f = part.f, [x0, y0, z0, x1, y1, z1] = part.box, n = [x1 - x0, y1 - y0, z1 - z0].map(v => Math.ceil(v / step) + 2), sx = 1, sy = n[0], sz = n[0] * n[1], D = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) D[i + j * sy + k * sz] = f(x0 + (i - .5) * step, y0 + (j - .5) * step, z0 + (k - .5) * step);
  const V = [], N = [], I = [], id = new Int32Array(D.length).fill(-1), E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]], off = c => (c & 1) + (c >> 1 & 1) * sy + (c >> 2 & 1) * sz;
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const c = i + j * sy + k * sz; let m = 0; for (let q = 0; q < 8; q++) if (D[c + off(q)] < 0) m |= 1 << q; if (!m || m === 255) continue;
    let a = 0, b = 0, d = 0, e = 0; for (const [p, q] of E) { if ((m >> p & 1) === (m >> q & 1)) continue; const u = D[c + off(p)], w = D[c + off(q)], t = u / (u - w); a += mix(p & 1, q & 1, t); b += mix(p >> 1 & 1, q >> 1 & 1, t); d += mix(p >> 2 & 1, q >> 2 & 1, t); e++; }
    let X = x0 + (i - .5 + a / e) * step, Y = y0 + (j - .5 + b / e) * step, Z = z0 + (k - .5 + d / e) * step; const h = step * .3; let g;
    for (let r = 0; r < 3; r++) { g = [f(X + h, Y, Z) - f(X - h, Y, Z), f(X, Y + h, Z) - f(X, Y - h, Z), f(X, Y, Z + h) - f(X, Y, Z - h)]; const l = len(...g) || 1; g = g.map(v => v / l); const v = clamp(f(X, Y, Z), -step * .4, step * .4) * .8; X -= g[0] * v; Y -= g[1] * v; Z -= g[2] * v; }
    id[c] = V.length; V.push([X, Y, Z]); N.push(g);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? I.push(a, c, b, a, d, c) : I.push(a, b, c, a, c, d); };
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) { const c = i + j * sy + k * sz, s = D[c] < 0; if (s !== D[c + sx] < 0) quad(id[c - sy - sz], id[c - sz], id[c], id[c - sy], !s); if (s !== D[c + sy] < 0) quad(id[c - sx - sz], id[c - sx], id[c], id[c - sz], !s); if (s !== D[c + sz] < 0) quad(id[c - sx - sy], id[c - sy], id[c], id[c - sx], !s); }
  return { V, N, I };
}
// ---------- which bones move a point ----------
function weights(sex, limbs, x, y, z, slot) {
  const B = BODY[sex].rest, at = i => [B[i * 3], B[i * 3 + 1], B[i * 3 + 2]], s = z < 0 ? -1 : 1, st = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const S = at(s < 0 ? J.shL : J.shR), E = at(s < 0 ? J.elL : J.elR), W = at(s < 0 ? J.haL : J.haR), p = [x, y, z], ua = sub(E, S), L = len(...ua), t = dot(sub(p, S), ua) / L, q = S.map((v, i) => v + ua[i] / L * t), dist = len(...sub(p, q)), a = s < 0 ? 3 : 6;
  const fa = sub(W, E), M = len(...fa), t2 = dot(sub(p, E), fa) / M;
  const armish = limbs || y > .7 && y < 1.52 && Math.abs(z) > (y > 1.25 ? Math.abs(S[2]) - .055 : Math.abs(S[2]) + (1.25 - y) * .1 + .015) && (t > -.07) && (t > L * .5 || dist < .1);
  if (armish) { if (t2 > M - .03) { const k = st(M - .03, M + .02, t2); return [a + 1, a + 2, 1 - k]; } if (t > L - .06) { const k = st(L - .05, L + .05, t < L ? t : L + Math.max(0, t2)); return [a, a + 1, 1 - k]; } const k = st(-.06, .07, t + (y - 1.38) * .15); return [a, 1, k]; }
  if (y > 1.44) { const k = st(1.455, 1.56, y + (x > .03 ? -.02 : 0)); return [2, 1, k]; }
  if (y > .97) { const k = st(1.0, 1.3, y); return [1, 0, k]; }
  const l = s < 0 ? 9 : 12, C = st(0, .05, Math.abs(z)); if (y > .56) { const k = st(.99, .8, y) * mix(.5, 1, C); return [l, 0, k]; } if (y > .16) { const k = st(.445, .555, y); return [l, l + 1, k]; } const k = st(.06, .14, y); return [l + 1, l + 2, slot === SLOT.shoe ? 0 : k];
}

// The hero is a soft, chunky figure in a suit from head to toe. The pattern of the suit is painted by cast.js, from the place on the body.
function suit() {
  const B = BODY[0].rest, at = i => [B[i * 3], B[i * 3 + 1], B[i * 3 + 2]], both2 = f => pair(f), J2 = (s, a, b) => at(J[s < 0 ? a : b]);
  const trunk = loft([[.80, .10, .13, -.004], [.88, .138, .185, -.004], [.98, .140, .190, 0], [1.10, .134, .182, .006], [1.24, .138, .196, .008], [1.36, .128, .200, .002], [1.46, .096, .150, -.004], [1.54, .07, .09, 0]]);
  const arm = both2(s => { const a = J2(s, 'shL', 'shR'), b = J2(s, 'elL', 'elR'), c = J2(s, 'haL', 'haR'); return melt(.05, cone([-.002, 1.41, s * .10], a, .088, .080), cone(a, b, .078, .066), cone(b, c, .066, .060)); });
  const leg = both2(s => { const h = J2(s, 'hipL', 'hipR'), k = J2(s, 'knL', 'knR'), a = J2(s, 'anL', 'anR'); return melt(.05, cone([h[0], h[1] - .02, h[2] * 1.05], k, .104, .074), cone(k, [a[0], a[1] + .03, a[2]], .074, .068)); });
  const mitten = s => { const e = J2(s, 'elL', 'elR'), w = J2(s, 'haL', 'haR'), d = w.map((v, i) => v - e[i]), l = len(...d), u = d.map(v => v / l), q = (t, x, n) => [w[0] + u[0] * t + x, w[1] + u[1] * t - n * .12, w[2] + u[2] * t - s * n]; return melt(.03, cone(q(-.01, 0, 0), q(.02, 0, 0), .064, .066), cone(q(.045, .004, 0), q(.085, .002, .006), .070, .056, .95), cone(q(.03, .045, .012), q(.075, .078, .024), .031, .027)); };
  const boot = s => { const a = J2(s, 'anL', 'anR'), t = J2(s, 'toL', 'toR'); return cut(melt(.04, cone([a[0] - .035, .062, a[2]], [a[0] + .05, .066, a[2]], .070, .072), cone([a[0] + .03, .06, a[2]], [t[0] + .028, .052, t[2]], .070, .056), cone([a[0], .09, a[2]], [a[0], .155, a[2]], .078, .080)), [0, -1, 0, 0]); };
  const head = melt(.05, egg([.004, 1.70, 0], [.166, .160, .158]), egg([.034, 1.645, 0], [.134, .104, .128]), cone([-.004, 1.42, 0], [0, 1.6, 0], .125, .118)), fin = (z, h) => both(egg([-.05, 1.785, z], [.145, .098 + h, .10]), (x, y, zz) => Math.abs(zz - z * (1 - x * 2)) - .017 - Math.max(0, .04 - x) * .05);
  return { sex: 0, parts: [{ s: 'top', f: melt(.05, trunk, arm, leg, head), box: [-.2, .06, -.47, .22, 1.9, .47], fine: 1.25 }, { s: 'extra', f: melt(.016, fin(0, .012), fin(-.058, -.012), fin(.058, -.012)), box: [-.22, 1.72, -.14, .13, 1.95, .14], fine: 1.8 },
    ...[-1, 1].flatMap(s => [{ s: 'bottom', f: mitten(s), box: [-.09, .74, s < 0 ? -.52 : .28, .15, 1.02, s < 0 ? -.28 : .52], fine: 1.35, limbs: 1 }, { s: 'shoe', f: boot(s), box: [-.14, -.01, s < 0 ? -.22 : .0, .24, .26, s < 0 ? 0 : .22], fine: 1.2 }])] };
}
const CAST = {
  hero: { suit: 1, neo: 1 },
  tee: { sex: 0, hair: 'short', top: 'tee', sleeves: 'short', legs: 'regular', shoe: 'trainer' },
  hoodie: { sex: 0, hair: 'curly', top: 'hoodie', sleeves: 'long', fit: .021, hem: .89, hood: 1, legs: 'wide', shoe: 'trainer' },
  shorts: { sex: 0, big: .035, hair: 'bald', beard: 1, hat: 'cap', top: 'tee', sleeves: 'short', fit: .016, hem: .87, legs: 'shorts', shoe: 'trainer' },
  suit: { sex: 0, hair: 'short', top: 'jacket', sleeves: 'long', fit: .017, hem: .84, open: 1, suit: 1, collar: 1, legs: 'regular', shoe: 'smart', glasses: 1 },
  woman: { sex: 1, hair: 'long', top: 'tee', sleeves: 'cap', fit: .008, hem: .96, legs: 'slim', shoe: 'trainer', neck: .085 },
  dress: { sex: 1, hair: 'bob', top: 'dress', sleeves: 'none', hem: .56, legs: 'none', shoe: 'smart' },
  jacket: { sex: 1, hair: 'pony', top: 'jacket', sleeves: 'long', fit: .015, hem: .95, open: 1, collar: 1, legs: 'slim', shoe: 'boot' },
  runner: { sex: 1, hair: 'bun', top: 'vest', sleeves: 'none', fit: .007, hem: 1.0, legs: 'shorts', shoe: 'trainer', glasses: 1 },
  magpie: { sex: 0, hair: 'fade', top: 'hoodie', sleeves: 'long', fit: .024, hem: .87, hoodUp: 1, mask: 1, legs: 'wide', shoe: 'trainer' },
  magpie2: { sex: 1, hair: 'pony', hat: 'cap', mask: 1, top: 'jacket', sleeves: 'long', fit: .018, hem: .93, open: 1, collar: 1, legs: 'slim', shoe: 'boot' },
  officer: { sex: 0, hair: 'cap', hat: 'police', top: 'shirt', sleeves: 'short', fit: .012, hem: .93, collar: 1, vest: 1, legs: 'regular', shoe: 'boot' },
};
const STEP = [.0185, .031, .054], names = Object.keys(CAST), head = { names, sex: [], lods: [] }, chunks = []; let offset = 0;
const add = (a, t) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4; const r = [t, offset, a.length]; chunks.push(b, Buffer.alloc(pad)); offset += b.length + pad; return r; };
for (const n of names) {
  const who = CAST[n].neo ? suit() : person(CAST[n]), lods = []; head.sex.push(who.sex);
  STEP.forEach((step, L) => {
    const pos = [], nor = [], bone = [], idx = [];
    for (const p of who.parts) {
      if (p.near && L) continue; const s = SLOT[p.s], h = L ? step / Math.min(1.6, p.fine || 1) : step / (p.fine || 1), m = surface(p, h), o = pos.length / 3;
      m.V.forEach((v, i) => { const [a, b, w] = weights(who.sex, p.limbs, ...v, s); pos.push(...v.map(q => Math.round(q * 16000))); nor.push(...m.N[i].map(q => Math.round(q * 127)), s); bone.push(a, b, Math.round(w * 255), 0); }); for (const i of m.I) idx.push(i + o);
    }
    lods.push({ pos: add(Int16Array.from(pos), 'i2'), nor: add(Int8Array.from(nor), 'i1'), bone: add(Uint8Array.from(bone), 'u1'), idx: add(pos.length / 3 < 65536 ? Uint16Array.from(idx) : Uint32Array.from(idx), pos.length / 3 < 65536 ? 'u2' : 'u4') }); console.log(n, 'detail', L, 'points', pos.length / 3, 'triangles', idx.length / 3);
  });
  head.lods.push(lods);
}
let h = Buffer.from(JSON.stringify(head)); h = Buffer.concat([h, Buffer.alloc((4 - h.length % 4) % 4, 32)]); const n4 = Buffer.alloc(4); n4.writeUInt32LE(h.length); const z = zlib.gzipSync(Buffer.concat([n4, h, ...chunks]), { level: 9 }); fs.writeFileSync(OUT, z); console.log('cast.bin', Math.round(z.length / 1024), 'KB');
