// Everything that grows, and the rocks between it. Leaves, needles and grass are small pictures drawn here once,
// put on cards that stand the way branches do; there are still no picture files.
import * as T from '/vendor/three-racing.js?v=20261229162844';
import { Pot, dress, fbm, hash, mix } from '/racing/world.js?v=20261229162844';

const TAU = Math.PI * 2, seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const SIZE = 1024, CELL = 256;   // the sheet: four by four
export const AT = { pine: [0, 0], snow: [1, 0], leaves: [2, 0], birch: [3, 0], grass: [0, 1], meadow: [1, 1], dry: [2, 1], fern: [3, 1], bark: [0, 2], paper: [1, 2], twigs: [2, 2], yucca: [3, 2], tree1: [0, 3], tree2: [1, 3], tree3: [2, 3], tree4: [3, 3] };
let sheet;
function draw() {
  const c = document.createElement('canvas'); c.width = c.height = SIZE; const x = c.getContext('2d', { willReadFrequently: true }), r = seeded(4711), hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;
  const cell = (name, f) => { const [a, b] = AT[name]; x.save(); x.beginPath(); x.rect(a * CELL, b * CELL, CELL, CELL); x.clip(); x.translate(a * CELL, b * CELL); x.lineCap = 'round'; f(); x.restore(); };
  const line = (a, b, d, e, w, k) => { x.lineWidth = w; x.strokeStyle = k; x.beginPath(); x.moveTo(a, b); x.lineTo(d, e); x.stroke(); };
  // A branch from the left edge to the right, twigs along it and needles along those
  const bough = (h, s, l, snow) => () => {
    line(2, 128, 236, 128, 7, hsl(24, 30, 18)); const twig = (X, Y, a, len) => {
      const u = Math.cos(a), v = Math.sin(a); line(X, Y, X + u * len, Y + v * len, 3, hsl(26, 28, 17));
      for (let q = 0; q < len; q += 2.1) for (const o of [1, -1]) { const n = (11 + r() * 8) * (1 - .45 * q / len), b = a + o * (.75 + r() * .35), g = l + (r() - .5) * 13 + q / len * 9; line(X + u * q, Y + v * q, X + u * q + Math.cos(b) * n, Y + v * q + Math.sin(b) * n, 2.3, hsl(h + r() * 16 - 8, s, g)); }
      if (snow) for (let q = len * .1; q < len; q += 5) { x.fillStyle = hsl(213, 45, 88 + r() * 10); x.beginPath(); x.ellipse(X + u * q, Y + v * q, 7 + r() * 5, 4 + r() * 3.5, a, 0, TAU); x.fill(); } };
    for (let X = 14; X < 226; X += 13) for (const o of [1, -1]) twig(X + r() * 5, 128, o * (.95 - X / 480), 18 + Math.sin(Math.min(1, X / 90) * 1.57) * (84 - X * .3) + r() * 10); twig(196, 128, 0, 50); };
  cell('pine', bough(112, 38, 24, false)); cell('snow', bough(165, 22, 24, true));
  // Leaves: each a small pointed oval, dark ones first
  const cluster = (h, s, l, size, n) => () => { for (let i = 0; i < 9; i++) { const a = r() * TAU; line(128, 128, 128 + Math.cos(a) * 92, 128 + Math.sin(a) * 92, 3, hsl(28, 25, 20)); }
    for (let i = 0; i < n; i++) { const f = i / n, a = r() * TAU, d = Math.sqrt(r()) * 108, X = 128 + Math.cos(a) * d, Y = 128 + Math.sin(a) * d, b = r() * TAU, z = size * (.75 + r() * .5); x.fillStyle = hsl(h + (r() - .5) * 22, s + r() * 10, l * (.55 + f * .7) + r() * 6); x.beginPath(); x.moveTo(X - Math.cos(b) * z, Y - Math.sin(b) * z); x.quadraticCurveTo(X - Math.sin(b) * z * .75, Y + Math.cos(b) * z * .75, X + Math.cos(b) * z, Y + Math.sin(b) * z); x.quadraticCurveTo(X + Math.sin(b) * z * .75, Y - Math.cos(b) * z * .75, X - Math.cos(b) * z, Y - Math.sin(b) * z); x.fill(); } };
  cell('leaves', cluster(92, 42, 32, 15, 330)); cell('birch', cluster(76, 50, 42, 11, 430));
  // Blades from the bottom edge. Light and nearly grey: the ground they stand on gives the colour.
  const blades = (n, tall, wide, h, s, l, more) => () => { for (let i = 0; i < n; i++) { const X = 20 + r() * 216, t = (tall * (.45 + r() * .55)) * (1 - Math.abs(X - 128) / 300), lean = (X - 128) * .35 + (r() - .5) * 60, w = wide * (.6 + r() * .6), g = l * (.6 + .5 * i / n) + r() * 8; const q = x.createLinearGradient(0, 256, 0, 256 - t); q.addColorStop(0, hsl(h, s, g * .55)); q.addColorStop(1, hsl(h + r() * 14 - 4, s, g)); x.fillStyle = q; x.beginPath(); x.moveTo(X - w, 258); x.quadraticCurveTo(X - w * .6 + lean * .3, 256 - t * .6, X + lean, 256 - t); x.quadraticCurveTo(X + w + lean * .3, 256 - t * .55, X + w, 258); x.fill(); } more?.(); };
  cell('grass', blades(95, 225, 4.5, 84, 26, 74)); cell('dry', blades(70, 235, 3, 44, 34, 72, () => { for (let i = 0; i < 12; i++) { const X = 50 + r() * 156, Y = 25 + r() * 70; line(128 + (X - 128) * .3, 256, X, Y, 2, hsl(42, 36, 62)); for (let q = 0; q < 9; q++) line(X, Y + q * 4, X + (q % 2 ? 6 : -6), Y + q * 4 - 7, 2.4, hsl(43, 42, 74)); } }));
  cell('meadow', blades(80, 175, 4.2, 84, 26, 70, () => { for (let i = 0; i < 15; i++) { const X = 30 + r() * 196, Y = 40 + r() * 100, k = [[52, 95, 62], [0, 0, 98], [278, 60, 70], [350, 75, 66]][i % 4]; line(128 + (X - 128) * .7, 256, X, Y, 2.4, hsl(90, 30, 50)); for (let p = 0; p < 6; p++) { const a = p / 6 * TAU; x.fillStyle = hsl(...k); x.beginPath(); x.ellipse(X + Math.cos(a) * 6.5, Y + Math.sin(a) * 5, 5.4, 3.8, a, 0, TAU); x.fill(); } x.fillStyle = hsl(44, 90, 55); x.beginPath(); x.arc(X, Y, 3.6, 0, TAU); x.fill(); } }));
  cell('fern', () => { for (const a of [-1.2, -.75, -.3, .15, .6, 1.05]) { let X = 128, Y = 256, b = a * .55 - 1.57; for (let q = 0; q < 34; q++) { const u = X + Math.cos(b) * 6.8, v = Y + Math.sin(b) * 6.8, z = 25 * Math.sin((1 - q / 36) * 2.2); line(X, Y, u, v, 2.6, hsl(90, 32, 24)); for (const o of [1, -1]) line(u, v, u + Math.cos(b + o * 1.15) * z, v + Math.sin(b + o * 1.15) * z, 4, hsl(98 + r() * 12, 40, 26 + q * .45 + r() * 7)); X = u; Y = v; b += a * .032; } } });
  cell('twigs', () => { const go = (X, Y, a, len, w) => { if (len < 9) return; const u = X + Math.cos(a) * len, v = Y + Math.sin(a) * len; line(X, Y, u, v, w, hsl(32, 26, 28 + r() * 16)); if (len < 30) for (let q = 0; q < 5; q++) { const b = r() * TAU; x.fillStyle = hsl(62 + r() * 14, 26, 36 + r() * 18); x.beginPath(); x.ellipse(u + Math.cos(b) * 6, v + Math.sin(b) * 6, 5, 3, b, 0, TAU); x.fill(); } for (let q = 0; q < 3; q++) go(u, v, a + (r() - .5) * 1.5, len * (.62 + r() * .2), w * .7); }; for (const a of [-2.5, -2, -1.57, -1.1, -.65]) go(128, 256, a, 38, 5); });
  cell('yucca', () => { for (let i = 0; i < 44; i++) { const a = -1.57 + (i % 11 - 5) / 5 * 1.45 + (r() - .5) * .16, len = 150 + r() * 82, w = 6.5, u = Math.cos(a), v = Math.sin(a), g = 30 + i * .5 + r() * 8; x.fillStyle = hsl(82, 22, g); x.beginPath(); x.moveTo(128 - v * w, 254 + u * w); x.lineTo(128 + u * len, 254 + v * len); x.lineTo(128 + v * w, 254 - u * w); x.fill(); line(128 + u * len * .93, 254 + v * len * .93, 128 + u * len, 254 + v * len, 2, hsl(45, 40, 62)); } });
  const bark = (base, mark) => () => { x.fillStyle = base; x.fillRect(0, 0, 256, 256); mark(); };
  cell('bark', bark(hsl(24, 26, 24), () => { for (let i = 0; i < 260; i++) { const X = r() * 256, Y = r() * 256; line(X, Y, X + (r() - .5) * 9, Y + 18 + r() * 40, 1.5 + r() * 4, hsl(24 + r() * 8, 24, r() < .55 ? 12 + r() * 8 : 30 + r() * 12)); } }));
  cell('paper', bark(hsl(40, 12, 80), () => { for (let i = 0; i < 90; i++) { const X = r() * 256, Y = r() * 256; line(X, Y, X + 6 + r() * 34, Y, 1.5 + r() * 4.5, hsl(30, 10, 14 + r() * 26)); } }));
  // Whole trees for the distance, put together from the pictures above
  const from = n => [AT[n][0] * CELL, AT[n][1] * CELL], spray = (n, X, Y, w, h, a, f = 1) => { x.save(); x.translate(X, Y); x.rotate(a); x.filter = `brightness(${f})`; x.drawImage(c, ...from(n), CELL, CELL, 0, -h / 2, w, h); x.restore(); };
  const fir = n => () => { line(128, 256, 128, 40, 9, hsl(24, 28, 16)); for (let q = 0; q < 26; q++) { const f = q / 25, Y = 228 - f * 206, w = (108 * (1 - f) ** .85 + 11) * (.8 + r() * .34); for (const [o, dim] of [[0, .62], [1, .62], [.5, .85], [.24, 1.05], [.76, 1.05]]) { const a = o * Math.PI, u = Math.cos(a); spray(n, 128, Y + (dim > .8 ? 5 : 0), w * (Math.abs(u) * .8 + .3), 46 * (1 - f * .55), u >= 0 ? .24 + r() * .3 : Math.PI - .24 - r() * .3, dim * (.75 + f * .3)); } } };
  const crown = (n, trunk, blobs) => () => { line(128, 256, 128, 120, 11, trunk); line(128, 175, 86, 110, 6, trunk); line(128, 165, 172, 100, 6, trunk); for (const [X, Y, z, f] of blobs) for (let q = 0; q < 5; q++) { x.save(); x.translate(X + (r() - .5) * z * .45, Y + (r() - .5) * z * .4); x.rotate(r() * TAU); x.filter = `brightness(${f * (.8 + q * .08)})`; x.drawImage(c, ...from(n), CELL, CELL, -z / 2, -z / 2, z, z); x.restore(); } };
  cell('tree1', fir('pine')); cell('tree2', fir('snow')); cell('tree3', crown('leaves', hsl(24, 24, 18), [[70, 140, 92, .62], [186, 136, 92, .66], [128, 118, 120, .75], [92, 86, 100, .92], [164, 82, 100, .96], [128, 58, 94, 1.12]]));
  cell('tree4', crown('birch', hsl(40, 10, 74), [[88, 150, 70, .66], [168, 146, 70, .7], [128, 120, 96, .8], [104, 82, 84, .95], [150, 74, 84, 1], [126, 42, 70, 1.12]]));
  // Clear parts take the colour of what is beside them, or every edge would fade to black from far away
  const img = x.getImageData(0, 0, SIZE, SIZE), d = img.data; for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) { const s = [0, 0, 0, 0], go = f => { for (let j = b * CELL; j < (b + 1) * CELL; j++) for (let i = a * CELL; i < (a + 1) * CELL; i++) f((j * SIZE + i) * 4); }; go(o => { if (d[o + 3] > 200) { s[0] += d[o]; s[1] += d[o + 1]; s[2] += d[o + 2]; s[3]++; } }); go(o => { const f = d[o + 3] / 255; for (let k = 0; k < 3; k++) d[o + k] = f < .15 ? s[k] / (s[3] || 1) : d[o + k]; }); }
  const t = new T.DataTexture(new Uint8Array(d.buffer.slice(0)), SIZE, SIZE, T.RGBAFormat); t.colorSpace = T.SRGBColorSpace; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

// Leaves are lit from both sides, glow a little against the sun and move in the wind
const BOTH = T.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0');
export function leafMat(fade = 0) {
  const m = dress(new T.MeshStandardMaterial({ map: sheet ||= draw(), vertexColors: true, roughness: .82, metalness: 0, side: T.DoubleSide, alphaTest: .42, alphaToCoverage: true, envMapIntensity: .8 }), ''), first = m.onBeforeCompile, uFade = { value: fade };
  m.customProgramCacheKey = () => 'leaf' + (fade ? 'f' : ''); m.fade = uFade;
  m.onBeforeCompile = s => {
    first(s); s.uniforms.uFade = uFade;
    s.vertexShader = 'uniform float uTime, uFade;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 root = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz; float hi = position.y, gust = .6 + .4 * sin(uTime * .37 + root.x * .02);
        transformed.xz += vec2(sin(uTime * 1.25 + root.x * .21 + root.z * .13), cos(uTime * 1.05 + root.z * .19)) * (hi > 1.5 ? hi * .008 : hi * hi * .07) * gust;
        transformed.y += sin(uTime * 3.1 + position.x * 2.3 + root.z + position.z * 1.9) * .022 * gust * step(1., length(position.xz));
        ${fade ? 'transformed *= smoothstep(uFade, uFade * .72, distance(root, cameraPosition));' : ''}
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nvec2 mq = fwidth(vMapUv) * 1024.; diffuseColor.a *= 1. + .28 * max(0., log2(max(mq.x, mq.y)));').replace('#include <normal_fragment_begin>', BOTH)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat back = pow(max(dot(normalize(vW - cameraPosition), uSunDir), 0.), 5.); totalEmissiveRadiance += diffuseColor.rgb * uSunGlow * back * 1.1;');
  };
  return m;
}

// ---------- shapes made of cards ----------
class Cards {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  // four corners (left low, right low, right high, left high) of a piece of the sheet, a normal for each or for all, and how light it is
  card(v, name, n, k, part = [0, 0, 1, 1], k2 = k) {
    const [a, b] = AT[name], e = .006, U = (s, t) => [(a + mix(e, 1 - e, s)) / 4, (b + mix(e, 1 - e, t)) / 4], [u0, v0, u1, v1] = part, uv = [U(u0, v1), U(u1, v1), U(u1, v0), U(u0, v0)], N = Array.isArray(n[0]) ? n : [n, n, n, n], K = [k, k, k2, k2];
    for (const i of [0, 1, 2, 0, 2, 3]) { this.p.push(...v[i]); this.n.push(...N[i]); this.u.push(...uv[i]); const q = K[i]; this.c.push(...(Array.isArray(q) ? q : [q, q, q])); }
  }
  trunk(name, a, b, r0, r1, n = 6, k = 1) { for (let i = 0; i < n; i++) { const P = (q, C, r) => [C[0] + Math.cos(q / n * TAU) * r, C[1], C[2] + Math.sin(q / n * TAU) * r], N = q => [Math.cos(q / n * TAU), .1, Math.sin(q / n * TAU)]; this.card([P(i + 1, a, r0), P(i, a, r0), P(i, b, r1), P(i + 1, b, r1)], name, [N(i + 1), N(i), N(i), N(i + 1)], k, [i / n * .5, 0, (i + 1) / n * .5, 1]); } }
  // the same picture standing crosswise n times
  cross(name, n, w, h, y = 0, k = .55, k2 = 1, up = .9) { for (let i = 0; i < n; i++) { const a = i / n * Math.PI + .3, c = Math.cos(a) * w / 2, s = Math.sin(a) * w / 2, l = Math.sqrt(1 - up * up), N = o => [Math.cos(a) * o * l, up, Math.sin(a) * o * l]; this.card([[-c, y, -s], [c, y, s], [c, y + h, s], [-c, y + h, -s]], name, [N(-1), N(1), N(1), N(-1)], k, undefined, k2); } }
  geo() { const g = new T.BufferGeometry(); for (const [k, v, n] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new T.BufferAttribute(new Float32Array(v), n)); return g; }
}
const unit = v => { const l = Math.hypot(...v) || 1; return v.map(q => q / l); };
// Rings of boughs, each folded along its stem like a roof, hanging lower towards the ground
export function pine(name = 'pine', tree = 'tree1', seed = 3, tall = 9.6, wide = 2.6) {
  const g = new Cards(), r = seeded(seed * 7919); g.trunk('bark', [0, -.6, 0], [0, tall * .55, 0], .25, .13); const rows = 12;
  for (let q = 0; q < rows; q++) {
    const f = q / (rows - 1), y = tall * (.13 + .8 * f), len = wide * (1 - f) ** .8 + .42, n = Math.round(6.4 - f * 2.6), turn = r() * TAU;
    for (let i = 0; i < n; i++) {
      const a = turn + (i + (r() - .5) * .35) / n * TAU, L = len * (.85 + r() * .3), c = Math.cos(a), s = Math.sin(a), hang = mix(-.42, .5, f) - .06 + (r() - .5) * .3, W = L * .46 + .16, fold = W * (.62 + r() * .3), P = (o, side) => [c * o * L - s * side * W, y + hang * o * L - Math.abs(side) * fold + (o > .5 ? .1 * L : 0), s * o * L + c * side * W], N = (o, side) => unit([c * (.3 + o) - s * side * .8, .75, s * (.3 + o) + c * side * .8]), dark = .42 + f * .28, light = .95 + f * .22;
      for (const side of [1, -1]) { const K = [dark, light, light, dark]; const v = [P(.02, side), P(1, side), P(1, 0), P(.02, 0)], nn = [N(0, side), N(1, side), N(1, 0), N(0, 0)]; const [A, B] = AT[name], U = [[0, side > 0 ? 1 : 0], [1, side > 0 ? 1 : 0], [1, .5], [0, .5]].map(([p, t]) => [(A + mix(.006, .994, p)) / 4, (B + mix(.006, .994, t)) / 4]); for (const k of [0, 1, 2, 0, 2, 3]) { g.p.push(...v[k]); g.n.push(...nn[k]); g.u.push(...U[k]); g.c.push(K[k], K[k], K[k]); } }
    }
  }
  g.cross(tree, 2, wide * 1.85, tall * .98, -.05, .5, .8, .75);   // a darker, smaller picture of the whole tree inside, so you can't see through
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI, c = Math.cos(a) * .34, s = Math.sin(a) * .34, y = tall * .88; g.card([[-c, y, -s], [-c, y + tall * .13, -s], [c, y + tall * .13, s], [c, y, s]], name, [0, 1, 0], 1.1); }
  const b = new Cards(); b.cross(tree, 2, wide * 2.3, tall * 1.06, -.25, .85, 1.1, .75); return { near: g.geo(), far: b.geo() };
}
// A crown of leaf clusters over a few round shapes, all lit as one round thing
export function broad(name = 'leaves', tree = 'tree3', { seed = 5, tall = 7, blobs = [[0, 4.6, 0, 2.1], [1.2, 3.9, .7, 1.35], [-1.3, 4.1, -.4, 1.4], [.2, 5.9, -.5, 1.45], [-.3, 3.9, 1.3, 1.2]], bark = 'bark', thick = .27, size = 1.75, n = 13 } = {}) {
  const g = new Cards(), r = seeded(seed * 104729), mid = blobs[0][1]; g.trunk(bark, [0, -.6, 0], [0, mid, 0], thick, thick * .45); for (const [x, y, z] of blobs.slice(1, 4)) g.trunk(bark, [0, mid * .45, 0], [x, y, z], thick * .5, thick * .2, 4, .8);
  for (const [X, Y, Z, R] of blobs) for (let i = 0, m = Math.round(n * R / 1.6); i < m; i++) {
    const v = 1 - 2 * (i + .5) / m, a = i * 2.39996 + r(), q = Math.sqrt(1 - v * v), D = [Math.cos(a) * q, v * .85, Math.sin(a) * q], C = [X + D[0] * R * .78, Y + D[1] * R * .78, Z + D[2] * R * .78], N = unit([C[0] * .5 + D[0], (C[1] - mid + 1.2) * .5 + D[1] + .25, C[2] * .5 + D[2]]), s = size * (.8 + r() * .45) / 2;
    // half facing out, half standing, so there is no angle from which it is thin
    const F = unit([D[0] + (r() - .5) * 1.2, D[1] * .7 + (r() - .5) * .9, D[2] + (r() - .5) * 1.2]), A = unit([F[2], 0, -F[0]]), B = [F[1] * A[2], F[2] * A[0] - F[0] * A[2], -F[1] * A[0]], w = r() * TAU, cs = Math.cos(w) * s, sn = Math.sin(w) * s, P = (o, u) => [0, 1, 2].map(k => C[k] + A[k] * (o * cs - u * sn) + B[k] * (o * sn + u * cs)), f = Math.max(0, Math.min(1, (C[1] - 2.4) / (tall - 2.4))), k = .5 + f * .6;
    g.card([P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)], name, N, k);
  }
  const W = Math.max(...blobs.map(b => Math.hypot(b[0], b[2]) + b[3])) * 2.2, b = new Cards(); b.cross(tree, 2, W, tall * 1.1, -.2, .82, 1.1, .7); return { near: g.geo(), far: b.geo() };
}
export const birch = () => broad('birch', 'tree4', { seed: 11, tall: 9, bark: 'paper', thick: .16, size: 1.45, n: 12, blobs: [[0, 5.4, 0, 1.6], [.5, 7, .2, 1.25], [-.7, 4.2, .4, 1.1], [.7, 4.3, -.6, 1.05], [-.1, 8, -.1, .8]] });
export const tuft = (name, w = .95, h = .6, n = 3, k = [.62, 1.12]) => { const g = new Cards(); g.cross(name, n, w, h, -.02, k[0], k[1], .97); const q = g.geo(); return { near: q, far: q }; };
export const shrub = (name, w, h) => { const g = new Cards(); g.cross(name, 4, w, h, -.05, .6, 1.1, .8); const f = new Cards(); f.cross(name, 2, w, h, -.05, .6, 1.1, .8); return { near: g.geo(), far: f.geo() }; };
export function bushy() { const o = broad('leaves', 'tree3', { seed: 17, tall: 2, blobs: [[0, .55, 0, .85], [.75, .4, .3, .55], [-.7, .42, -.2, .6]], thick: .05, size: 1.15, n: 13 }), f = new Cards(); f.cross('leaves', 2, 2.5, 1.5, -.25, .75, 1, .8); return { near: o.near, far: f.geo() }; }

// ---------- solid things ----------
const shade = (k, f) => new T.Color(k).multiplyScalar(f);
// Rounded where it is round, sharp at real edges
export function creased(pot, angle = .7) {
  const P = pot.p, n = P.length / 9, F = [], at = new Map(), key = i => `${Math.round(P[i] * 500)},${Math.round(P[i + 1] * 500)},${Math.round(P[i + 2] * 500)}`;
  for (let f = 0; f < n; f++) { const o = f * 9, a = [P[o + 3] - P[o], P[o + 4] - P[o + 1], P[o + 5] - P[o + 2]], b = [P[o + 6] - P[o], P[o + 7] - P[o + 1], P[o + 8] - P[o + 2]], v = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; F.push([unit(v), v]); for (let k = 0; k < 3; k++) { const q = key(o + k * 3); (at.get(q) || at.set(q, []).get(q)).push(f); } }
  const g = pot.geo(), N = g.attributes.normal.array, lim = Math.cos(angle); for (let f = 0; f < n; f++) for (let k = 0; k < 3; k++) { const o = f * 9 + k * 3, s = [0, 0, 0], m = F[f][0]; for (const q of at.get(key(o))) { const [u, v] = F[q]; if (u[0] * m[0] + u[1] * m[1] + u[2] * m[2] > lim) { s[0] += v[0]; s[1] += v[1]; s[2] += v[2]; } } N.set(unit(s), o); } return g;
}
export function rock(kind, seed, detail = 3) {
  const make = d => { const g = new T.IcosahedronGeometry(1, d), Q = g.attributes.position, p = new Pot(), v = i => { const x = Q.getX(i), y = Q.getY(i), z = Q.getZ(i), n = fbm(x * 1.4 + seed * 9 + z * .7, y * 1.4 + z * 1.3 + seed, 3); let f = .62 + n * .85; if (kind === 'canyon') f *= 1 + .07 * Math.sign(Math.sin(y * 9 + seed)); return [x * f, Math.max(-.35, y * f * .78) + .2, z * f * (.8 + seed % 3 * .12)]; };
    for (let i = 0; i < Q.count; i += 3) { const a = v(i), b = v(i + 1), c = v(i + 2), m = (a[1] + b[1] + c[1]) / 3, ny = unit([(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), 0])[1], h = hash(Math.round((a[0] + c[0]) * 90), Math.round((a[2] + b[1]) * 90)), low = .55 + Math.min(1, Math.max(0, m + .2)) * .5;
      const k = kind === 'canyon' ? shade(fbm(m * 6 + seed, 2) > .5 ? '#b8623a' : '#d08a58', low * (.86 + h * .24)) : kind === 'aurora' ? ny > .42 ? shade('#e8f0fc', .92 + h * .08) : shade('#5f6a80', low * (.8 + h * .3)) : ny > .55 && h > .25 ? shade('#6f8042', low * (.85 + h * .25)) : shade(h > .5 ? '#8b8a83' : '#76756f', low * (.85 + h * .25)); p.tri(a, b, c, k); }
    g.dispose(); return creased(p, .75); };
  return { near: make(detail), far: make(1) };
}
// A tube through points with ridges round it, round at the end
function ribbed(p, pts, r, ribs, n, k) {
  const ring = (c, d, R) => { const D = unit(d), U = unit(Math.abs(D[1]) > .9 ? [1, 0, 0] : [-D[2], 0, D[0]]), V = [D[1] * U[2] - D[2] * U[1], D[2] * U[0] - D[0] * U[2], D[0] * U[1] - D[1] * U[0]]; return Array.from({ length: n }, (_, i) => { const a = i / n * TAU, w = ribs && i % 2 ? .8 : 1; return [0, 1, 2].map(j => c[j] + (U[j] * Math.cos(a) + V[j] * Math.sin(a)) * R * w); }); };
  const rows = pts.map((c, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], end = pts.length - 1 - i; return ring(c, [b[0] - a[0], b[1] - a[1], b[2] - a[2]], r * (end === 0 ? .3 : end === 1 ? .78 : 1)); });
  for (let q = 0; q < rows.length - 1; q++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, c = ribs ? shade(k, i % 2 ? .78 : 1.08) : shade(k, 1); p.quad(rows[q][i], rows[q + 1][i], rows[q + 1][j], rows[q][j], c); } const e = rows.at(-1), t = pts.at(-1).map((v, j) => v + (j === 1 ? r * .12 : 0)); for (let i = 0; i < n; i++) p.tri(e[i], t, e[(i + 1) % n], shade(k, 1.1));
}
export function saguaro(seed = 1) {
  const make = (n, st) => { const p = new Pot(), k = '#5f8048', r = seeded(seed * 5003), up = (x, z, a, b, s) => Array.from({ length: s + 1 }, (_, i) => [x, mix(a, b, i / s), z]), H = 4.2 + r() * 1.2; ribbed(p, up(0, 0, -.4, H, st + 1), .34, n > 6, n, k);
    for (const [q, s] of [[0, 1], [1, -1], [2, 1]].slice(0, 1 + seed % 3)) { const a = q === 2 ? 1.4 : (r() - .5) * .9, c = Math.cos(a) * s, d = Math.sin(a) * s, y = 1.5 + r() * 1.1, R = .75 + r() * .25, top = y + 1.2 + r() * 1; const pts = [[c * .2, y, d * .2]]; for (let i = 1; i <= st; i++) { const b = i / st * 1.57; pts.push([c * (.2 + Math.sin(b) * R), y + (1 - Math.cos(b)) * .55, d * (.2 + Math.sin(b) * R)]); } pts.push([c * (.2 + R), (y + top) / 2 + .3, d * (.2 + R)], [c * (.2 + R), top - .1, d * (.2 + R)], [c * (.2 + R), top, d * (.2 + R)]); ribbed(p, pts, .21, n > 6, n, k); } return creased(p, .5); };
  return { near: make(14, 4), far: make(5, 2) };
}
// A pillar left standing by the wind: thin where the stone is soft, with a wide cap
export function hoodoo(seed) {
  const make = (n, m) => { const p = new Pot(), rows = []; for (let q = 0; q <= m; q++) { const f = q / m, y = -1 + f * 11, s = noiseAt(y * .55 + seed * 7), R = (2.2 - f * 1.1) * (.72 + s * .55) + (f > .8 && f < .97 ? .75 : 0) - (q === m ? .9 : 0); rows.push(Array.from({ length: n }, (_, i) => { const a = i / n * TAU, w = R * (.84 + .36 * fbm(Math.cos(a) * 1.3 + seed, Math.sin(a) * 1.3 + y * .25, 2)); return [Math.cos(a) * w + f * .5, y, Math.sin(a) * w]; })); }
    for (let q = 0; q < m; q++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, y = rows[q][0][1], s = noiseAt(y * .55 + seed * 7); p.quad(rows[q][i], rows[q + 1][i], rows[q + 1][j], rows[q][j], shade(s > .6 ? '#d99a66' : s > .38 ? '#c4703f' : '#a54e2e', .8 + fbm(i, q, 1) * .4)); } const e = rows[m]; for (let i = 0; i < n; i++) p.tri(e[i], [.5, 10.15, 0], e[(i + 1) % n], shade('#dca070', 1)); return creased(p, .6); };
  return { near: make(14, 26), far: make(6, 8) };
}
const noiseAt = v => fbm(v, 3.7, 2) * 1.33;
