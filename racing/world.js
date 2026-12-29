// Builds a track in 3D: ground, road, kerbs, barriers, trees and everything beside the road. All of it is made
// here from numbers; there are no model or picture files. The shapes always come out the same for a track.
import * as T from '/vendor/three-racing.js?v=20261229163222';
import { mod, roadHeight, place, WET } from '/racing/track.js?v=20261229163222';
import { leafMat, pine, broad, birch, tuft as tufts, shrub, bushy, rock, saguaro, hoodoo, creased } from '/racing/plants.js?v=20261229163222';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
export const mix = (a, b, f) => a + (b - a) * f;
export const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
export const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
export const fbm = (x, y, n = 4) => { let a = 0, w = .5; for (let i = 0; i < n; i++) { a += w * noise(x, y); x = x * 2.03 + 11.3; y = y * 2.03 + 5.7; w *= .5; } return a; };

// turn: where the sun rises. haze: what the horizon leans to. lamp: the light beside the road.
export const LOOKS = {
  pine: { turn: .5, cloud: .56, fog: .00115, haze: '#cfe0ea', floor: '#4a6a35', lamp: '#ffd9a0', aurora: 0, kerb: ['#d8232f', '#f2f2f2'], rail: 'steel' },
  canyon: { turn: 2.5, cloud: .3, fog: .0011, haze: '#ffb27a', floor: '#a8603c', lamp: '#ffb765', aurora: 0, kerb: ['#e8e2d6', '#c5402b'], rail: 'wall' },
  aurora: { turn: 1.2, cloud: .16, fog: .0012, haze: '#c9d8f0', floor: '#8ea3c4', lamp: '#9fd8ff', aurora: 1, kerb: ['#2b7fd6', '#eef4ff'], rail: 'glow' },
};

// Shared by every material here: time, lamps, and what the road shader draws
export const shared = { uTime: { value: 0 }, uLamp: { value: 0 }, uLampCol: { value: new T.Color('#ffd9a0') }, uNoise: { value: null }, uSunDir: { value: new T.Vector3(0, 1, 0) }, uSunGlow: { value: new T.Color(0) }, uWet: { value: 0 } };
function noiseMap() {   // r, g: a slope to roughen the light with; b, a: two sizes of mottling. Joins up at the edges.
  const n = 256, d = new Uint8Array(n * n * 4), at = (x, y, c, o) => { const X = x / n * c, Y = y / n * c, i = Math.floor(X), j = Math.floor(Y), f = X - i, g = Y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), h = (a, b) => hash(mod(a, c) + o, mod(b, c) + o * 3); return mix(mix(h(i, j), h(i + 1, j), u), mix(h(i, j + 1), h(i + 1, j + 1), u), v); };
  const H = new Float32Array(n * n), M = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { H[y * n + x] = at(x, y, 16, 1) * .4 + at(x, y, 32, 7) * .3 + at(x, y, 64, 19) * .2 + at(x, y, 128, 31) * .1; M[y * n + x] = at(x, y, 4, 41) * .5 + at(x, y, 9, 43) * .3 + at(x, y, 20, 47) * .2; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, r = H[y * n + (x + 1) % n] - H[i], u = H[(y + 1) % n * n + x] - H[i]; d.set([clamp(128 + r * 900, 0, 255), clamp(128 + u * 900, 0, 255), clamp((H[i] - .2) * 420, 0, 255), clamp((M[i] - .2) * 420, 0, 255)], i * 4); }
  const t = new T.DataTexture(d, n, n, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

// kind: ground, road, or nothing. Adds the light of the lamps, a haze that is brighter towards the sun, and the detail of the surface.
export function dress(m, kind = '', extra = {}) {
  shared.uNoise.value ||= noiseMap();
  m.customProgramCacheKey = () => kind + (extra.lamp ? 'l' : '') + (extra.water ? 'w' : '') + (extra.stripe ? 's' : '') + (extra.paint ? 'p' : '');
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, extra.uniforms);
    s.vertexShader = 'varying vec3 vW;\n' + (extra.stripe || extra.paint ? 'varying vec3 vO;\n' : '') + (extra.lamp ? 'attribute float lamp; varying float vLamp;\n' : '') + (kind === 'road' ? 'attribute vec3 road; varying vec3 vRoad;\n' : kind === 'ground' ? 'attribute float trap; varying float vTrap;\n' : '') + s.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
      vec4 ww = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        ww = instanceMatrix * ww;
      #endif
      vW = (modelMatrix * ww).xyz;` + (extra.stripe || extra.paint ? 'vO = position;' : '') + (extra.lamp ? 'vLamp = lamp;' : '') + (kind === 'road' ? 'vRoad = road;' : kind === 'ground' ? 'vTrap = trap;' : ''));
    const colour = kind === 'ground' ? `
      vec4 n1 = texture2D(uNoise, vW.xz * .021), n2 = texture2D(uNoise, vW.xz * .19), n3 = texture2D(uNoise, vW.xz * 1.35); float dc = length(vW - cameraPosition), far0 = smoothstep(160., 20., dc), near0 = smoothstep(46., 6., dc);
      float up0 = inverseTransformDirection(normalize(vNormal), viewMatrix).y, cliff = smoothstep(.86, .66, up0 + (n1.b - .5) * .16);
      diffuseColor.rgb *= .62 + .5 * n1.a + .3 * (n1.b - .5) + (n2.b - .5) * .55 * far0;
      if (uKind < .5) {   // grass: warmer and cooler patches, blades close by, tree tops far off
        diffuseColor.rgb *= mix(vec3(1.), mix(vec3(1.16, 1.03, .72), vec3(.8, .98, .92), smoothstep(.3, .7, n1.a)), .75 * (1. - cliff)); diffuseColor.rgb *= 1. + (n3.b - .5) * .8 * near0 * (1. - cliff);
      } else if (uKind < 1.5) {   // sand with ripples, and layers in the rock
        float w1 = n1.b * 1.3 + vW.y, l1 = texture2D(uNoise, vec2(w1 * .043, .37)).b, l2 = texture2D(uNoise, vec2(w1 * .17, .71)).b; diffuseColor.rgb = mix(diffuseColor.rgb * (1. + (n3.b - .5) * .35 * near0), diffuseColor.rgb * mix(vec3(.72, .58, .52), vec3(1.28, 1.18, 1.08), clamp(l1 * .8 + (l2 - .5) * .7 + .1, 0., 1.)), cliff);
      } else diffuseColor.rgb *= mix(vec3(1.) + (n3.b - .5) * .1 * near0, vec3(.74 + .6 * texture2D(uNoise, vec2(vW.y * .06 + n1.b * .5, vW.x * .01)).b), cliff);
      float trap = smoothstep(.25, .75, vTrap + (n2.b - .5) * .7); if (trap > 0.) { float peb = texture2D(uNoise, vW.xz * 2.9).b; diffuseColor.rgb = mix(diffuseColor.rgb, (uKind > 1.5 ? vec3(.36, .42, .52) : vec3(.5, .44, .35)) * (.55 + .6 * n2.b + (peb - .5) * 1.1 * near0), trap); }
      diffuseColor.rgb *= 1. - .3 * uWet;` : kind === 'road' ? `
      vec4 n1 = texture2D(uNoise, vW.xz * .017), n2 = texture2D(uNoise, vW.xz * .33), n3 = texture2D(uNoise, vW.xz * 1.7); float far0 = smoothstep(90., 8., length(vW - cameraPosition));
      float lat = vRoad.x, along = vRoad.y, e = abs(lat), px = fwidth(lat) + .004, pa = fwidth(along) + .004;
      float rub = exp(-pow((lat - vRoad.z) / 1.7, 2.)) * (.75 + .5 * (n1.a - .5));
      diffuseColor.rgb *= (.78 + .4 * n1.a + (n2.b - .5) * .26 + (n3.b - .5) * .5 * far0) * (1. - .4 * rub);
      float seam = smoothstep(px + .02, 0., abs(lat - .4 + (n1.r - .5) * .5)) * .3; diffuseColor.rgb *= 1. - seam * (1. - uDirt);
      float edge = smoothstep(px, 0., abs(e - (uWide - .42)) - .1), start = 0., grid = 0.;
      if (along < 1.65) { vec2 q = vec2(lat, along) / .82; float ch = mod(floor(q.x) + floor(q.y), 2.); start = 1.; diffuseColor.rgb = mix(vec3(.02), vec3(.8), ch); }
      if (along > uLength - 60.) { float back = uLength - along, k = mod(back - 3.4, 8.), row = floor((back - 3.4) / 8.); if (row >= 0. && row < 6.) { float side0 = lat; for (int i = 0; i < 2; i++) { float x0 = i == 0 ? 2.6 : -2.6, off = i == 0 ? 0. : 4., kk = mod(back - 3.4 - off, 8.); float bx = abs(side0 - x0); if (bx < 1.45) grid = max(grid, max(smoothstep(pa, 0., abs(kk - .1) - .09), step(kk, 1.6) * smoothstep(px, 0., abs(bx - 1.36) - .08))); } } }
      if (uDirt > .5) { edge = 0.; grid = 0.; float rut = smoothstep(.55, 0., abs(abs(lat - vRoad.z * .7) - .85)) + .6 * smoothstep(.5, 0., abs(abs(lat + 1.7) - .8)); diffuseColor.rgb *= (.72 + .55 * n2.b) * (1. - .3 * min(rut, 1.)) * (1. - .25 * smoothstep(uWide - 1.6, uWide, e + n1.a * 1.6)); }
      float wear = .72 + .4 * n2.b; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.74), max(edge, grid) * wear * (1. - start));
      float pud = smoothstep(.35, .62, texture2D(uWater, vec2(along / uLength, lat / (2. * uWide) + .5)).r + (n2.b - .5) * .35) * uWet; diffuseColor.rgb *= (1. - .5 * uWet) * (1. - .55 * pud);` : '';
    const rough = kind === 'road' ? 'roughnessFactor = mix(roughnessFactor, .62, rub * .7) + (n2.b - .5) * .16; roughnessFactor = mix(roughnessFactor, .5, max(edge, grid)); roughnessFactor = mix(mix(roughnessFactor, .3 + (n2.b - .5) * .2, uWet), .03, pud);' : '';
    const normal = kind === 'ground' ? 'vec2 g1 = texture2D(uNoise, vW.xz * .05).rg - .5, g2 = texture2D(uNoise, vW.xz * .37).rg - .5; normal = normalize(normal + (viewMatrix * vec4(-(g1.x * .7 + g2.x * .9 * far0), 0., -(g1.y * .7 + g2.y * .9 * far0), 0.)).xyz * uBump);'
      : kind === 'road' ? 'vec2 g1 = texture2D(uNoise, vW.xz * 1.1).rg - .5; normal = normalize(normal + (viewMatrix * vec4(-g1.x, 0., -g1.y, 0.)).xyz * .3 * far0 * (1. - pud * .97) * (1. - uWet * .5)); if (pud > .01) { vec2 g2 = texture2D(uNoise, vW.xz * .9 + vec2(0., uTime * .35)).rg + texture2D(uNoise, vW.zx * 1.3 - vec2(uTime * .4, 0.)).rg - 1.; normal = normalize(normal + (viewMatrix * vec4(-g2.x, 0., -g2.y, 0.)).xyz * .05 * pud * far0); }'
      : extra.water ? 'float wd = length(vW - cameraPosition); vec2 g1 = texture2D(uNoise, vW.xz * .012 + uTime * .006).rg + texture2D(uNoise, vW.zx * .031 - uTime * .011).rg - 1., g2 = texture2D(uNoise, vW.xz * vec2(.13, .1) + uTime * .024).rg + texture2D(uNoise, vW.zx * .19 - uTime * .03).rg - 1.; normal = normalize(normal + (viewMatrix * vec4(-g1.x - g2.x * .8 * smoothstep(220., 20., wd), 0., -g1.y - g2.y * .8 * smoothstep(220., 20., wd), 0.)).xyz * .17);' : '';
    s.fragmentShader = `varying vec3 vW; uniform sampler2D uNoise; uniform float uWet; uniform sampler2D uWater; uniform float uTime, uLamp, uWide, uLength, uBump, uDirt; uniform vec3 uLampCol, uSunDir, uSunGlow;\n` + (extra.stripe || extra.paint ? 'varying vec3 vO; uniform vec3 uStripe, uBonnet; uniform vec4 uDoor;\n' : '') + (extra.lamp ? 'varying float vLamp;\n' : '') + (kind === 'road' ? 'varying vec3 vRoad;\n' : kind === 'ground' ? 'uniform float uKind; varying float vTrap;\n' : '') + s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>' + colour + (extra.stripe ? '\nfloat so = abs(vO.x), sw = fwidth(so) + .002; diffuseColor.rgb = mix(diffuseColor.rgb, uStripe, smoothstep(.09 - sw, .09 + sw, so) * smoothstep(.31 + sw, .31 - sw, so) * step(.03, vColor.g) * step(.45, vO.y));' : '') + (extra.paint ? `
      {   // the gaps round the doors and the bonnet, and the filler cap
        vec3 o = vec3(abs(vO.x), vO.y, vO.z); float fw = max(fwidth(o.z), max(fwidth(o.y), fwidth(o.x))) + .0008, gap = 9., inY = step(uDoor.z, o.y) * step(o.y, uDoor.w + .16), inZ = step(uDoor.x, o.z) * step(o.z, uDoor.y), inB = step(uBonnet.x, o.z) * step(o.z, uBonnet.y);
        if (o.x > .6) { gap = min(gap, mix(9., min(abs(o.z - uDoor.x), abs(o.z - uDoor.y - (o.y - uDoor.z) * .1)), inY)); gap = min(gap, mix(9., abs(o.y - uDoor.z), inZ)); gap = min(gap, abs(length(o.zy - vec2(uDoor.x - .5, uDoor.w - .02)) - .062)); }
        if (o.y > .45) { gap = min(gap, mix(9., abs(o.x - uBonnet.z + (o.z - uBonnet.x) * .1), inB)); gap = min(gap, mix(9., abs(o.z - uBonnet.x), step(o.x, uBonnet.z) * step(o.y, 1.1))); }
        diffuseColor.rgb *= 1. - .82 * smoothstep(.0045 + fw, .0045, gap) * min(1., .012 / fw);
      }` : '')).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + rough).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + normal)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + (kind === 'road' ? 'material.specularColorBlended = max(material.specularColorBlended, vec3(uWet * .09 + pud * .5));' : ''))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (extra.lamp ? 'totalEmissiveRadiance += diffuseColor.rgb * uLampCol * vLamp * uLamp' + (kind === 'road' ? ' * 2.4' : '') + ';' : '') + (kind === 'ground' ? 'if (uKind > 1.5) { float g3 = texture2D(uNoise, vW.xz * 3.7).b * texture2D(uNoise, vW.zx * 5.3 + cameraPosition.xz * .013).b; totalEmissiveRadiance += uSunGlow * smoothstep(.62, .8, g3) * near0 * (1. - cliff) * (1. - trap) * 2.4; }' : ''))
      .replace('#include <fog_fragment>', '').replace('#include <tonemapping_fragment>', `
      #ifdef USE_FOG
        float fd = 1. - exp(-pow(vFogDepth * fogDensity, 1.35)); vec3 fv = normalize(vW - cameraPosition); fd *= exp(-max(0., vW.y - 30.) * .0025);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor + uSunGlow * pow(max(dot(fv, uSunDir), 0.), 7.), fd);
      #endif
      #include <tonemapping_fragment>`)   // three.js puts fog after tone mapping, which greys the haze; here it goes first
    if (!s.uniforms.uWide) Object.assign(s.uniforms, { uWide: { value: 7 }, uLength: { value: 1 } }); if (!s.uniforms.uDirt) s.uniforms.uDirt = { value: 0 }; if (!s.uniforms.uWater) s.uniforms.uWater = shared.uNoise;
    if (!s.uniforms.uBump) s.uniforms.uBump = { value: 1 };
  };
  return m;
}

// A pot of triangles with a colour each corner; everything that stands still goes into a few of these
export class Pot {
  constructor() { this.p = []; this.c = []; this.l = []; }
  tri(a, b, c, k, lamp = 0) { this.p.push(...a, ...b, ...c); const v = k.isColor ? k : col(k); for (let i = 0; i < 3; i++) { this.c.push(v.r, v.g, v.b); this.l.push(lamp); } }
  quad(a, b, c, d, k, lamp) { this.tri(a, b, c, k, lamp); this.tri(a, c, d, k, lamp); }
  // a box: middle of its foot, size, turned by h, leaning nowhere
  box(x, y, z, w, tall, d, h, k, lamp, shift = 0) {
    const s = Math.sin(h), c = Math.cos(h), P = (a, b, e) => [x + (a + shift) * c * 1 + e * s, y + b, z - (a + shift) * s + e * c], W = w / 2, D = d / 2, v = [P(-W, 0, -D), P(W, 0, -D), P(W, 0, D), P(-W, 0, D), P(-W, tall, -D), P(W, tall, -D), P(W, tall, D), P(-W, tall, D)];
    for (const [a, b, e, f] of [[4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0], [0, 1, 2, 3]]) this.quad(v[a], v[b], v[e], v[f], k, lamp);
  }
  // a tube of n sides from one point to another
  rod(a, b, r, k, n = 6, r2 = r, lamp) {
    const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A).normalize(), u = new T.Vector3(Math.abs(d.y) > .9 ? 1 : 0, Math.abs(d.y) > .9 ? 0 : 1, 0).cross(d).normalize(), v = d.clone().cross(u), at = (P, i, q) => { const t = i / n * Math.PI * 2; return [P.x + (u.x * Math.cos(t) + v.x * Math.sin(t)) * q, P.y + (u.y * Math.cos(t) + v.y * Math.sin(t)) * q, P.z + (u.z * Math.cos(t) + v.z * Math.sin(t)) * q]; };
    for (let i = 0; i < n; i++) { this.quad(at(A, i, r), at(A, i + 1, r), at(B, i + 1, r2), at(B, i, r2), k, lamp); if (r2 > .02) this.tri(at(B, i, r2), at(B, i + 1, r2), b, k, lamp); }
  }
  geo() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(this.c), 3)); g.setAttribute('lamp', new T.BufferAttribute(new Float32Array(this.l), 1)); g.computeVertexNormals(); return g; }
}
const cols = {}; export const col = k => cols[k] ||= new T.Color(k);
const shade = (k, f) => new T.Color(k).multiplyScalar(f);

export function buildWorld(t, sceneryLevel = 2) {
  const look = LOOKS[t.land], group = new T.Group(), rnd = seeded(77 + t.id.length * 13), own = [], glows = [], lit = [];
  shared.uLampCol.value.set(look.lamp);
  const add = (g, m, o = {}) => { const mesh = new T.Mesh(g, m); mesh.receiveShadow = o.get !== false; mesh.castShadow = !!o.cast; mesh.matrixAutoUpdate = false; group.add(mesh); own.push(g, m); return mesh; };

  // ---------- lamps beside the road ----------
  const every = 22, lamps = []; for (let i = 6; i < t.n - 4; i += every) if (!t.under.some(({ low }) => Math.min(Math.abs(i - low), t.n - Math.abs(i - low)) < 14)) lamps.push({ i, side: Math.floor(i / every) % 2 ? 1 : -1 });
  const lampAt = (i, lat) => { let a = 0; for (const l of lamps) { let d = Math.abs(i - l.i); d = Math.min(d, t.n - d); if (d > 24) continue; const x = d * t.gap, y = lat - l.side * (t.edge - 3.2); a += 1 / (1 + (x * x + y * y) / 62) ** 2; } return a * .55; };
  const near = (x, z) => {   // how far a spot is from the road, and the road's height there
    let best = 1e9, bi = 0, sw = 0, sy = 0; for (let i = 0; i < t.n; i += 4) { if (t.bridge[i]) continue; const d = (t.x[i] - x) ** 2 + (t.z[i] - z) ** 2, w = 1 / (d * d + 40); sw += w; sy += t.y[i] * w; if (d < best) { best = d; bi = i; } }
    for (let k = -3; k <= 3; k++) { const i = mod(bi + k, t.n); if (t.bridge[i]) continue; const d = (t.x[i] - x) ** 2 + (t.z[i] - z) ** 2; if (d < best) { best = d; bi = i; } }
    return { d: Math.sqrt(best), i: bi, y: sy / sw, low: t.y[bi] };
  };

  // ---------- the shape of the land ----------
  const LAKE = { x: -128, z: -70, rx: 92, rz: 190, y: 3.1 }, shore = (x, z) => t.id === 'pine' ? Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) + (fbm(x * .02, z * .02) - .5) * .35 : 9;   // shore: under 1 is water
  const wild = (x, z, far) => {
    if (t.land === 'pine') { const h = 4 + fbm(x * .0052 + 3, z * .0052 + 8) * 46 - 14 + ease(330, 1400, far) * (90 + 330 * fbm(x * .0016, z * .0016 + 4) ** 1.5); return h; }
    if (t.land === 'canyon') { const n = fbm(x * .0042 + 9, z * .0042 + 2, 5) + ease(200, 900, far) * .22, m = clamp((n - .47) * 6.5, 0, 2.99), k = Math.floor(m), f = m - k; return 3 + fbm(x * .02, z * .02) * 7 + (k + ease(.0, .3, f) * 1) * 27 * ease(.47, .52, n) + fbm(x * .05, z * .05) * 3; }
    const r = 1 - Math.abs(fbm(x * .0036 + 5, z * .0036 + 1, 5) * 2 - 1); return 8 + r * r * 74 + fbm(x * .02, z * .02) * 6 - 16 + ease(260, 1200, far) * (120 + 340 * r * r);
  };
  const landAt = (x, z) => {
    const q = near(x, z), far = Math.max(0, q.d - 60); let h = wild(x, z, q.d); const w = ease(t.edge + 3, t.edge + (t.land === 'canyon' ? 62 : 84), q.d);
    if (t.land === 'canyon') h = Math.max(h, 2);
    h = mix(q.d < t.edge + 8 ? Math.min(q.y, q.low) - .95 : q.y - .6, h, w); void far;
    { const e = shore(x, z); if (e < 2) h = mix(Math.min(h, LAKE.y + 1.7), h, ease(1.25, 2, e)); if (e < 1.35) h = mix(LAKE.y - 7, h, ease(.72, 1.35, e)); }   // low banks, so the water shows from the road
    return [h, q];
  };
  const axis = (lo, hi) => { const a = [], cell = 8; for (let v = lo - 70; v <= hi + 70; v += cell) a.push(v); let s = cell, v = a[0]; const pre = []; while (v > lo - 2700) { s *= 1.17; v -= s; pre.unshift(v); } s = cell; v = a.at(-1); while (v < hi + 2700) { s *= 1.17; v += s; a.push(v); } return [...pre, ...a]; };
  const AX = axis(Math.min(...t.x), Math.max(...t.x)), AZ = axis(Math.min(...t.z), Math.max(...t.z)), W = AX.length, H = AZ.length;
  const pos = new Float32Array(W * H * 3), kol = new Float32Array(W * H * 3), lam = new Float32Array(W * H), dist = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i, [h, q] = landAt(AX[i], AZ[j]); pos.set([AX[i], h, AZ[j]], k * 3); dist[k] = q.d; if (q.d < 60) { const lat = (AX[i] - t.x[q.i]) * t.sx[q.i] + (AZ[j] - t.z[q.i]) * t.sz[q.i]; lam[k] = lampAt(q.i, lat) * .8; } }
  const land = new T.BufferGeometry(); land.setAttribute('position', new T.BufferAttribute(pos, 3)); land.setAttribute('color', new T.BufferAttribute(kol, 3)); land.setAttribute('lamp', new T.BufferAttribute(lam, 1));
  const all = []; for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i; if ((i + j) % 2) all.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); else all.push(a, a + W, a + W + 1, a, a + W + 1, a + 1); }
  land.setIndex(all); land.computeVertexNormals(); const nor = land.attributes.normal.array;
  const C = (h) => new T.Color(h), P = t.land === 'pine' ? [C('#5c8a35'), C('#41702b'), C('#7d7a68'), C('#a8a596'), C('#b3a272')] : t.land === 'canyon' ? [C('#d3a06d'), C('#bf7d50'), C('#b05c38'), C('#dca878'), C('#96482d')] : [C('#e9f1fb'), C('#d3e0f2'), C('#6d7687'), C('#aab6c9'), C('#ffffff')], tmp = new T.Color();
  const paint = (x, y, z, ny, out) => {
    const n = fbm(x * .03, z * .03, 3);
    if (t.land === 'canyon') { const band = noise(y * .42 + n * 1.2, 3.3); out.copy(P[0]).lerp(P[1], ease(.35, .7, n)); const cliff = ease(.86, .62, ny); if (cliff > 0) out.lerp(tmp.copy(P[2]).lerp(P[3], ease(.45, .75, band)).lerp(P[4], ease(.35, .15, band)), cliff); }
    else if (t.land === 'pine') { out.copy(P[0]).lerp(P[1], ease(.35, .65, n)); out.lerp(tmp.copy(P[2]).lerp(P[3], n), Math.max(ease(.84, .68, ny), ease(150, 230, y + n * 60))); if (t.id === 'pine' && y < LAKE.y + 1.4 && shore(x, z) < 1.6) out.lerp(P[4], ease(LAKE.y + 1.4, LAKE.y + .4, y)); if (y > 235) out.lerp(P[3], 0).lerp(tmp.set('#f4f8ff'), ease(235, 290, y + n * 50) * ease(.5, .8, ny)); }
    else { out.copy(P[0]).lerp(P[1], ease(.3, .7, n)); out.lerp(tmp.copy(P[2]).lerp(P[3], n), ease(.8, .6, ny)); }
    return out;
  };
  const kc = new T.Color(); for (let k = 0; k < W * H; k++) { paint(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2], nor[k * 3 + 1], kc); kol.set([kc.r, kc.g, kc.b], k * 3); }
  const bump = { uKind: { value: { pine: 0, canyon: 1, aurora: 2 }[t.land] }, uBump: { value: t.land === 'aurora' ? .45 : .8 } }, groundMat = dress(new T.MeshStandardMaterial({ vertexColors: true, roughness: t.land === 'aurora' ? .72 : .96, metalness: 0 }), 'ground', { lamp: true, uniforms: bump });
  // in tiles, so what is behind you isn't drawn
  const TI = 24; for (let j = 0; j < H - 1; j += TI) for (let i = 0; i < W - 1; i += TI) {
    const idx = [], b = new T.Sphere(), pts = []; for (let y = j; y < Math.min(j + TI, H - 1); y++) for (let x = i; x < Math.min(i + TI, W - 1); x++) { const q = (y * (W - 1) + x) * 6; for (let k = 0; k < 6; k++) idx.push(all[q + k]); }
    for (const v of idx) pts.push(new T.Vector3(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2])); b.setFromPoints(pts);
    const g = new T.BufferGeometry(); for (const n of ['position', 'normal', 'color', 'lamp']) g.setAttribute(n, land.attributes[n]); g.setIndex(idx); g.boundingSphere = b; add(g, groundMat);
  }
  const heightAt = (x, z) => { let i = AX.findIndex(v => v > x) - 1, j = AZ.findIndex(v => v > z) - 1; if (i < 0 || j < 0) return 0; const f = (x - AX[i]) / (AX[i + 1] - AX[i]), g = (z - AZ[j]) / (AZ[j + 1] - AZ[j]), y = (a, b) => pos[(b * W + a) * 3 + 1]; return mix(mix(y(i, j), y(i + 1, j), f), mix(y(i, j + 1), y(i + 1, j + 1), f), g); };
  const steep = (x, z) => { let i = Math.max(0, AX.findIndex(v => v > x) - 1), j = Math.max(0, AZ.findIndex(v => v > z) - 1); return nor[(j * W + i) * 3 + 1]; };

  // ---------- road and verges: strips along the track ----------
  // cols(i): [lat, height above the road's own shape, colour] from left to right
  const strip = (cols, m, more = {}) => {
    const n = t.n, c0 = cols(0).length, P3 = new Float32Array((n + 1) * c0 * 3), K = new Float32Array((n + 1) * c0 * 3), L = new Float32Array((n + 1) * c0), R = more.road && new Float32Array((n + 1) * c0 * 3), G = more.trap && new Float32Array((n + 1) * c0), idx = [];
    for (let r = 0; r <= n; r++) { const i = r % n; cols(i).forEach(([lat, up, k], q) => { const o = r * c0 + q; P3.set([t.x[i] + t.sx[i] * lat, roadHeight(t, i, lat) + up, t.z[i] + t.sz[i] * lat], o * 3); const v = k.isColor ? k : col(k); K.set([v.r, v.g, v.b], o * 3); L[o] = lampAt(i, lat); if (G) G[o] = more.trap(i, Math.abs(lat)); if (R) R.set([lat, r * t.gap, t.line[i]], o * 3); if (r < n && q < c0 - 1) idx.push(o, o + 1, o + c0, o + 1, o + c0 + 1, o + c0); }); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P3, 3)); g.setAttribute('color', new T.BufferAttribute(K, 3)); g.setAttribute('lamp', new T.BufferAttribute(L, 1)); if (G) g.setAttribute('trap', new T.BufferAttribute(G, 1)); if (R) g.setAttribute('road', new T.BufferAttribute(R, 3)); g.setIndex(idx); g.computeVertexNormals();
    { const N = g.attributes.normal; for (let q = 0; q < c0; q++) { const a = q, b = n * c0 + q, v = new T.Vector3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); } }
    return add(g, m, more);
  };
  const w = t.wide, e = t.edge, tar = t.dirt ? (t.land === 'pine' ? '#7d5f42' : '#b57a4e') : t.land === 'canyon' ? '#6f665f' : t.land === 'pine' ? '#65676c' : '#5a606c';
  const wetMap = new T.DataTexture(Uint8Array.from({ length: t.n * WET * 4 }, (_, i) => clamp(t.water[Math.floor(Math.floor(i / 4) % t.n) * WET + Math.floor(i / 4 / t.n)] * 200, 0, 255)), t.n, WET, T.RGBAFormat); wetMap.wrapS = T.RepeatWrapping; wetMap.magFilter = wetMap.minFilter = T.LinearFilter; wetMap.needsUpdate = true; own.push(wetMap);
  const roadMat = dress(new T.MeshStandardMaterial({ vertexColors: true, roughness: t.land === 'aurora' ? .74 : .86, metalness: 0 }), 'road', { lamp: true, uniforms: { uWide: { value: w }, uLength: { value: t.n * t.gap }, uDirt: { value: t.dirt ? 1 : 0 }, uWater: { value: wetMap } } });
  strip(() => [w, w / 2, 0, -w / 2, -w].map(l => [l, 0, tar]), roadMat, { road: true });
  const vc = new T.Color(), concrete = col('#8d8a84'), verge = (i, lat, dark) => t.bridge[i] ? concrete : paint(t.x[i] + t.sx[i] * lat, 60, t.z[i] + t.sz[i] * lat, 1, new T.Color()).multiplyScalar(dark);
  // Gravel where you would run wide: outside every real bend, with soft ends
  const trap = [new Float32Array(t.n), new Float32Array(t.n)]; if (!t.dirt) for (let i = 0; i < t.n; i++) if (Math.abs(t.bend[i]) > 1 / 95) for (let k = -10; k <= 22; k++) { const j = mod(i + k, t.n), f = Math.min(1, (k + 11) / 6, (23 - k) / 7); if (!t.bridge[j] && !(j < 56)) trap[t.bend[i] > 0 ? 1 : 0][j] = Math.max(trap[t.bend[i] > 0 ? 1 : 0][j], f); }
  for (const s of [1, -1]) strip(i => { const b = t.bridge[i], a = [[w, 0, verge(i, w * s, .74)], [w + 1.4, .0, verge(i, (w + 1.4) * s, .9)], [e, 0, verge(i, e * s, 1)], [e + (b ? .5 : 1.5), b ? .0 : -.05, verge(i, (e + 1.5) * s, 1)], [e + (b ? .52 : 9), b ? -1.7 : -2.6, verge(i, (e + 9) * s, 1)]].map(([l, u, k]) => [l * s, u, k]); return s > 0 ? a.reverse() : a; }, groundMat, { trap: (i, l) => l > w + 1 && l < e + 1 ? trap[s > 0 ? 0 : 1][i] : 0 }); void vc;
  const paintMat = dress(new T.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: 0 }), '', { lamp: true }), metalMat = dress(new T.MeshStandardMaterial({ vertexColors: true, roughness: .38, metalness: .75 }), '', { lamp: true }), glowMat = dress(new T.MeshBasicMaterial({ vertexColors: true }), '');

  const solid = new Pot(), glow = new Pot(), metal = new Pot(), at = (i, lat, up = 0) => { i = mod(Math.round(i), t.n); return [t.x[i] + t.sx[i] * lat, roadHeight(t, i, lat) + up, t.z[i] + t.sz[i] * lat]; }, bright = (k, f) => new T.Color(k).multiplyScalar(f);
  // Kerbs, on the inside of a bend and where you run wide out of it
  const kerbed = [new Uint8Array(t.n), new Uint8Array(t.n)];
  if (!t.dirt) for (let i = 0; i < t.n; i++) if (Math.abs(t.bend[i]) > 1 / 130) { const inside = t.bend[i] > 0 ? 0 : 1; for (let k = -6; k <= 6; k++) kerbed[inside][mod(i + k, t.n)] = 1; for (let k = 4; k < 16; k++) kerbed[1 - inside][mod(i + k, t.n)] = 1; }
  for (const s of [0, 1]) for (let i = 0; i < t.n; i++) if (kerbed[s][i]) { const g = s ? -1 : 1, k = look.kerb[i % 2], a = w - .06, b = w + .55, c = w + 1.15, j = i + 1, l = lampAt(i, w * g), q = (A, B, D, E) => g > 0 ? solid.quad(A, B, D, E, k, l) : solid.quad(E, D, B, A, k, l); q(at(i, a * g, .015), at(j, a * g, .015), at(j, b * g, .1), at(i, b * g, .1)); q(at(i, b * g, .1), at(j, b * g, .1), at(j, c * g, .05), at(i, c * g, .05)); }
  // Barriers
  const shape = look.rail === 'steel' ? [[0, .3], [.09, .4], [.01, .52], [.09, .64], [0, .76], [-.03, .76]] : [[.28, 0], [.16, .3], [.06, .92], [-.12, .92]];
  for (const s of [1, -1]) for (let i = 0; i < t.n; i++) {
    const j = i + 1, corner = Math.abs(t.bend[i]) > 1 / 120 && Math.sign(t.bend[i]) !== s, l = lampAt(i, e * s), pot = look.rail === 'steel' ? metal : solid;
    const k = look.rail === 'steel' ? '#b9bec6' : look.rail === 'wall' ? (corner && Math.floor(i / 2) % 2 ? '#c5402b' : '#d9d0c2') : '#3a4358';
    for (let q = 0; q < shape.length - 1; q++) { const [a, u] = shape[q], [b, v] = shape[q + 1], A = at(i, (e - a) * s, u), B = at(j, (e - a) * s, u), D = at(j, (e - b) * s, v), E = at(i, (e - b) * s, v); s > 0 ? pot.quad(A, B, D, E, k, l) : pot.quad(E, D, B, A, k, l); }
    if (look.rail === 'steel' && i % 2 === 0) { const p = at(i, (e + .12) * s, -.2); solid.box(...p, .12, 1, .12, t.h[i], '#6b6f76', l); }
    if (look.rail === 'glow') { const g = corner ? bright('#ff3a55', 5) : bright('#38c8ff', 3.2), A = at(i, (e - .02) * s, .93), B = at(j, (e - .02) * s, .93), D = at(j, (e - .02) * s, 1), E = at(i, (e - .02) * s, 1); s > 0 ? glow.quad(A, B, D, E, g) : glow.quad(E, D, B, A, g); }
  }
  // Signs with arrows on the outside of tight bends, and tyres in front of them
  const tyres = [];
  for (let i = 0; i < t.n; i++) if (Math.abs(t.bend[i]) > 1 / 75) {
    const s = t.bend[i] > 0 ? -1 : 1;
    if (i % 6 === 0) { const p = at(i, (e + 1.1) * s, .2), h = t.h[i] + (s < 0 ? -.5 : .5), l = lampAt(i, e * s) + .25; solid.box(...p, .1, 1, .1, h, '#444', l); p[1] += .9; solid.box(...p, 2.3, 1.2, .08, h, '#14161c', l);
      const sn = Math.sin(h), cs = Math.cos(h), d = s < 0 ? 1 : -1, Q = (x, y) => [p[0] + x * d * cs - sn * .055, p[1] + .6 + y, p[2] - x * d * sn - cs * .055];
      for (const o of [-.62, .12]) for (const v of [1, -1]) { const a = Q(o, v * .42), b = Q(o + .3, v * .42), c = Q(o + .72, 0), f = Q(o + .42, 0), k = shared.arrow ||= new T.Color('#ffd21f').multiplyScalar(1.15); (v * d > 0) ? glow.quad(a, b, c, f, k) : glow.quad(f, c, b, a, k); } }
    if (i % 1 === 0) for (const o of [0, .5]) tyres.push([mod(i + o, t.n), (e - .55) * s, tyres.length % 4 < 2 ? 1 : 0]);
  }
  // Lamp posts
  for (const l of lamps) { if (t.bridge[l.i]) continue; const p = at(l.i, (e + 1.2) * l.side, -.3), top = at(l.i, (e + 1.2) * l.side, 7.6), arm = at(l.i, (e - 2.6) * l.side, 8.2); metal.rod(p, top, .1, '#5c626e', 6, .07, .2); metal.rod(top, arm, .06, '#5c626e', 5, .05, .4); const q = at(l.i, (e - 2.9) * l.side, 8.08); solid.box(...q, 1, .12, .34, t.h[l.i], '#3c414c', .4); q[1] -= .05; lit.push([q, t.h[l.i]]); glows.push({ x: q[0], y: q[1] - .1, z: q[2], size: 3.4, k: look.lamp }); }

  // ---------- start line ----------
  { const h = t.h[0], c = '#1a1d27', red = '#ff3346', L = at(2, w + 2.2), R = at(2, -w - 2.2); for (const p of [L, R]) { solid.box(p[0], p[1] - .5, p[2], .9, 8.1, .9, h, c, .9); solid.box(p[0], p[1] + 1, p[2], .96, .5, .96, h, red, .9); }
    const m = [(L[0] + R[0]) / 2, Math.max(L[1], R[1]) + 6.4, (L[2] + R[2]) / 2], wide = 2 * w + 5.4; solid.box(...m, wide, 1.7, 1, h, c, .8); solid.box(m[0], m[1] + 1.7, m[2], wide, .16, 1.1, h, red, .9);
    group.userData.sign = { x: m[0], y: m[1] + .85, z: m[2], h, wide: wide - 1 };
    // Stands with people, on the left of the straight; the pits on the right
    const crowd = []; for (let b = 0; b < 3; b++) for (let r = 0; r < 9; r++) { const i = 12 + b * 17, back = e + 5 + r * 1.05, y = 1 + r * .62, lat = back, p = at(i, lat, 0); p[1] = t.y[i] + y - 1.6; solid.box(p[0], p[1] - y, p[2], 1.05, 1 + y, 30, t.h[i], r % 2 ? '#9aa1ad' : '#878e9b', .35); for (let q = 0; q < 34; q++) if (rnd() < .8) crowd.push([at(i + (q - 16.5) * .43 / t.gap * 2, lat, 0), p[1] + 1, t.h[i]]); }
    for (let b = 0; b < 3; b++) { const i = 12 + b * 17, p = at(i, e + 9.5, 0); p[1] = t.y[i] + 9.4; solid.box(...p, 12, .25, 31, t.h[i], '#e9edf5', .3); for (const o of [-7, 0, 7]) { const f = at(i + o, e + 14.6, 0); f[1] = t.y[i] - 2; metal.rod(f, [f[0], p[1], f[2]], .16, '#6c7380', 6, .16, .3); } }
    group.userData.crowd = crowd;
    // The pit strip, with a box in front of every garage
    { const q = (i, j, a, b, up, k) => solid.quad(at(j, b, up), at(j, a, up), at(i, a, up), at(i, b, up), k, .35), A = -w - .9, B = -e + .9; for (let i = 1; i < 50; i++) { q(i, i + 1, A, B, .02, i % 2 ? '#4b4e55' : '#484b52'); q(i, i + 1, A - .1, A - .28, .035, '#e9edf5'); } for (let b = 0; b < 7; b++) { const i = 6 + b * 6, k = ['#ff3346', '#ffd84d', '#5fd8ff', '#4fd46b'][b % 4]; for (const [i0, i1, a, c] of [[i - 2, i + 2, A - .7, A - .9], [i - 2, i + 2, B + .2, B], [i - 2, i - 1.9, A - .7, B]]) { if (i1 - i0 < 1) { const p = at(i0, 0, .035), f = [Math.sin(t.h[i0]) * .22, Math.cos(t.h[i0]) * .22], L1 = at(i0, a, .035), R1 = at(i0, c, .035); void p; solid.quad([R1[0] + f[0], R1[1], R1[2] + f[1]], [L1[0] + f[0], L1[1], L1[2] + f[1]], L1, R1, k, .35); } else for (let j = i0; j < i1; j++) q(j, j + 1, a, c, .035, k); } } }
    for (let b = 0; b < 7; b++) { const i = 6 + b * 6, p = at(i, -e - 7, 0); p[1] = t.y[i] - 1.5; solid.box(...p, 9, 6, 11.6, t.h[i], b % 2 ? '#dfe3ea' : '#cfd4dd', .3); solid.box(p[0], p[1] + 6, p[2], 9.6, .4, 12, t.h[i], '#232733', .3); const f = at(i, -e - 2.44, 0); solid.box(f[0], p[1] + 1, f[2], .1, 3.1, 9, t.h[i], '#1b1e28', .4); { const g = at(i, -e - 2.36, 0); for (let y = 0; y < 6; y++) solid.box(g[0], p[1] + 1.35 + y * .46, g[2], .05, .05, 8.8, t.h[i], '#3a3f4c', .5); metal.box(f[0], p[1] + 4.62, f[2], .14, 1.1, 10.4, t.h[i], '#1d2a3c', .3); for (let z = -2; z < 3; z++) { const m = at(i, -e - 2.3, 0); solid.box(m[0] + Math.sin(t.h[i]) * z * 2.4, p[1] + 4.6, m[2] + Math.cos(t.h[i]) * z * 2.4, .1, 1.15, .1, t.h[i], '#e9edf5', .3); } const u2 = at(i, -e - 2.9, 0); for (let z = -2; z < 3; z++) metal.box(u2[0] + Math.sin(t.h[i]) * z * 2.7, p[1] + 6.4, u2[2] + Math.cos(t.h[i]) * z * 2.7, .06, .9, .06, t.h[i], '#aeb6c4', .2); metal.box(u2[0], p[1] + 7.3, u2[2], .06, .06, 11, t.h[i], '#aeb6c4', .2); metal.box(u2[0], p[1] + 6.85, u2[2], .04, .04, 11, t.h[i], '#aeb6c4', .2); } const u = at(i, -e - 2.4, 0); glow.quad(...[[-4.2, 5], [-4.2, 5.35], [4.2, 5.35], [4.2, 5]].map(([z, y]) => [u[0] + Math.sin(t.h[i]) * z, p[1] + y, u[2] + Math.cos(t.h[i]) * z]).reverse(), bright(['#ff3346', '#ffd84d', '#5fd8ff', '#4fd46b'][b % 4], 1.6)); }
  }
  if (t.finish) {   // the end of the drag strip: a chequered line, a beam and lights beside both lanes
    const i = t.finish, L = at(i, w + 1.6), R = at(i, -w - 1.6), h = t.h[i], y = Math.max(L[1], R[1]); for (const p of [L, R]) solid.box(p[0], p[1] - .5, p[2], .6, 7, .6, h, '#1a1d27', .9); solid.box((L[0] + R[0]) / 2, y + 5.6, (L[2] + R[2]) / 2, 2 * w + 3.6, 1, .5, h, '#1a1d27', .9);
    const n = 14, f = [Math.sin(h), Math.cos(h)]; for (let q = 0; q < n * 2; q++) for (let k = 0; k < 2; k++) { const s = 2 * w / (n * 2), a = at(i, w - q * s, .02), b = at(i, w - (q + 1) * s, .02), z = k * .5, P = (p, v) => [p[0] + f[0] * v, p[1], p[2] + f[1] * v]; solid.quad(P(b, z + .5), P(a, z + .5), P(a, z), P(b, z), (q + k) % 2 ? '#f2f2f2' : '#14161c', .4); if (k === 0 && q % 2 === 0) { const m = at(i, w - q * s, 6), g = P(m, -.27); solid.box(g[0], g[1], g[2], .42, .42, .04, h, q % 4 ? '#14161c' : '#f2f2f2', .9); } }
    for (let q = 10; q < i; q += 10) for (const s of [e - .1, -e + .1]) { const p = at(q, s, 1.05); glow.box(...p, .12, .16, .7, t.h[q], bright(q % 50 ? '#5fd8ff' : '#ff8a2b', 2.6)); }
  }
  // Boards along the road, painted in main (canvas text)
  const boards = []; for (let i = 90; i < t.n - 60; i += 74) if (!t.bridge[i] && Math.abs(t.bend[i]) < 1 / 160) boards.push({ i, side: i % 4 ? 1 : -1 });
  group.userData.boards = boards.map(b => { const p = at(b.i, (e + 2.6) * b.side, 0); for (const o of [-3.4, 3.4]) { const f = at(b.i + o / t.gap, (e + 2.7) * b.side, -.6); metal.rod(f, [f[0], p[1] + 3.6, f[2]], .09, '#5c626e', 6, .09, .3); } return { x: p[0], y: p[1] + 2.5, z: p[2], h: t.h[b.i] + (b.side > 0 ? Math.PI / 2 : -Math.PI / 2) + (b.side > 0 ? .35 : -.35), n: b.i }; });

  // ---------- the bridge ----------
  for (const { up, low } of t.under) {
    for (let k = -22; k < 22; k++) { const i = up + k, a = at(i, e + .5, -1.4), b = at(i, -e - .5, -1.4), c = at(i + 1, -e - .5, -1.4), d = at(i + 1, e + .5, -1.4); solid.quad(a, d, c, b, '#77736c', .15); }
    for (const k of [-21, -10.5, 10.5, 21]) { const i = Math.round(up + k); if (Math.abs(k) < 5) continue; for (const l of [e - 2, -e + 2]) { const p = at(i, l, -1.5), foot = Math.min(p[1] - 1, heightAt(p[0], p[2]) - 2); solid.box(p[0], foot, p[2], 1.7, p[1] - foot, 1.7, t.h[mod(i, t.n)], '#9b968d', .25); } }
    void low;
  }
  // ---------- one big thing for every track ----------
  if (t.id === 'canyon') {   // a stone arch over the road, in layers like the cliffs
    const i = 930 % t.n, seg = 56, round = 18, p = new Pot(), rings = []; for (let q = 0; q <= seg; q++) { const a = q / seg * Math.PI, ca = Math.cos(a), foot = Math.abs(ca) ** 3, r = 19 + (fbm(q * .16, 4, 3) - .45) * 5, th = 4.6 + fbm(q * .21, 9, 3) * 3.6 + 6 * foot; rings.push(Array.from({ length: round }, (_, k) => { const b = k / round * Math.PI * 2, rough = .8 + .5 * fbm(Math.cos(b) * 1.6 + q * .22, Math.sin(b) * 1.6 + 7, 3), rr = r + (Math.cos(b) * .55 + .5) * th * rough, off = Math.sin(b) * th * .8 * rough, m = mod(i, t.n), lat = ca * rr; return [t.x[m] + t.sx[m] * lat + Math.sin(t.h[m]) * off, t.y[m] - 6 + Math.sin(a) * rr * 1.05, t.z[m] + t.sz[m] * lat + Math.cos(t.h[m]) * off]; })); }
    const stone = (y, q, k) => { const v = noise(y * .62 + fbm(q * .1, k * .2, 2) * 1.2, 3); return shade(v > .68 ? '#e0a874' : v > .42 ? '#c97a48' : v > .22 ? '#b4582f' : '#94442a', .82 + hash(q, k) * .2); };
    for (let q = 0; q < seg; q++) for (let k = 0; k < round; k++) { const n = (k + 1) % round, A = rings[q][k], B = rings[q][n], c = rings[q + 1][n], d = rings[q + 1][k]; p.quad(A, B, c, d, stone((A[1] + c[1]) / 2, q, k)); }
    add(creased(p, .9), dress(new T.MeshStandardMaterial({ vertexColors: true, roughness: .92 }), ''), { cast: true });
  }
  if (t.id === 'aurora') {   // a gallery that keeps the snow off the road, with a light in every bay
    const from = 1010, bays = 22; for (let b = 0; b <= bays; b++) { const i = from + b * 3, L = at(i, e + .6, -1), R = at(i, -e - .6, -1), y = t.y[mod(i, t.n)] + 6.6, h = t.h[mod(i, t.n)]; solid.box(...L, 1, y - L[1], .9, h, '#6f7a90', .5); solid.box(...R, 1, y - R[1], .9, h, '#6f7a90', .5); solid.box(t.x[mod(i, t.n)], y - .7, t.z[mod(i, t.n)], 2 * e + 2, .7, .9, h, '#616b80', .7);
      if (b < bays) for (let k = 0; k < 3; k++) { const j = i + k, a = at(j, e + 1.4), c = at(j, -e - 1.4), d = at(j + 1, -e - 1.4), f = at(j + 1, e + 1.4); const Y = t.y[mod(j, t.n)] + 6.6, Z = t.y[mod(j + 1, t.n)] + 6.6; a[1] = c[1] = Y; d[1] = f[1] = Z; solid.quad(a, f, d, c, '#525b70', .5); a[1] = c[1] = Y + 1.3; d[1] = f[1] = Z + 1.3; solid.quad(c, d, f, a, '#eef4ff', 0); solid.quad([a[0], Y, a[2]], [a[0], Y + 1.3, a[2]], [f[0], Z + 1.3, f[2]], [f[0], Z, f[2]], '#dfe8f6', 0); solid.quad([d[0], Z, d[2]], [d[0], Z + 1.3, d[2]], [c[0], Y + 1.3, c[2]], [c[0], Y, c[2]], '#dfe8f6', 0); }
      if (b < bays) { const m = at(i + 1.5 | 0, 0, 6.45); glow.quad(...[[-2.4, -.16], [2.4, -.16], [2.4, .16], [-2.4, .16]].map(([a, d]) => [m[0] + Math.cos(h) * a + Math.sin(h) * d, m[1] - .02, m[2] - Math.sin(h) * a + Math.cos(h) * d]), bright('#bfe6ff', 4)); } }
  }

  // ---------- trees, rocks and small things ----------
  // In squares of land. Near squares show the full shapes, far ones a simple version. how: [what, how often, size, how much it varies]
  const L = { pine: { trees: [['fir', .5, 1, .7], ['spruce', .74, 1.05, .8], ['oak', .9, 1, .7], ['birch', 1, .85, .5]], low: [['bush', .4, .8, .9], ['fern', 1, .8, .7]], small: [['grass', .86], ['meadow', 1]], stone: ['stone1', 'stone2'] },
    canyon: { trees: [['cactus1', .3, .8, .5], ['cactus2', .55, .75, .5], ['hoodoo1', .6, .7, 1.1], ['hoodoo2', .65, .7, 1.2], ['yucca', 1, .9, .8]], low: [['twigs', .6, .8, .8], ['yucca', .75, .7, .5], ['bush', 1, .6, .6]], small: [['dry', 1]], stone: ['stone1', 'stone2'] },
    aurora: { trees: [['fir', .5, 1, .7], ['spruce', 1, .95, .9]], low: [['twigs', .5, .7, .6], ['spruce', 1, .16, .14]], small: [['dry', 1]], stone: ['stone1', 'stone2'] } }[t.land];
  const make = { fir: () => t.land === 'aurora' ? pine('snow', 'tree2', 3, 9.6, 2.5) : pine('pine', 'tree1', 3, 9.8, 2.8), spruce: () => t.land === 'aurora' ? pine('snow', 'tree2', 8, 12, 2.2) : pine('pine', 'tree1', 8, 13, 2.5), oak: () => broad(), birch, bush: bushy, fern: () => shrub('fern', 1.9, 1.15), twigs: () => shrub('twigs', 2, 1.6), yucca: () => shrub('yucca', 1.9, 1.35),
    cactus1: () => saguaro(1), cactus2: () => saguaro(5), hoodoo1: () => hoodoo(1), hoodoo2: () => hoodoo(4), stone1: () => rock(t.land, 1), stone2: () => rock(t.land, 4), grass: () => tufts('grass'), meadow: () => tufts('meadow', .95, .62), dry: () => tufts('dry', .8, .62), reeds: () => shrub('dry', 1.5, 1.7) };
  const HARD = /cactus|hoodoo|stone/, SMALL = /^(grass|meadow|dry)$/, shapes = {}, plant = dress(new T.MeshStandardMaterial({ vertexColors: true, roughness: .92, metalness: 0 }), ''), leaf = leafMat(), blade = leafMat(95), squares = new Map(), size = 175;
  const many = [.35, .6, 1, 1.35][sceneryLevel], M = new T.Matrix4(), q4 = new T.Quaternion(), UP = new T.Vector3(0, 1, 0), S = new T.Vector3(), V = new T.Vector3(), tint = new T.Color();
  const put = (kind, x, y, z, s, sy = s, k = null) => { const key = Math.floor(x / size) + ',' + Math.floor(z / size); if (!squares.has(key)) squares.set(key, {}); (squares.get(key)[kind] ||= []).push([x, y, z, s, sy, rnd() * 6.283, k]); }, pick = (list, v) => list.find(q => v < q[1]) || list.at(-1);
  const x0 = Math.min(...t.x) - 210, x1 = Math.max(...t.x) + 210, z0 = Math.min(...t.z) - 210, z1 = Math.max(...t.z) + 210, tries = (t.land === 'canyon' ? 3000 : 8600) * many, over = []; for (let i = 0; i < t.n; i += 4) if (t.bridge[i]) over.push([t.x[i], t.z[i]]);
  const wet = y => t.id === 'pine' && y < LAKE.y + .8, busy = (q, room = 34) => (q.i < 60 || q.i > t.n - 8) && q.d < room, clear = (x, z) => over.every(b => Math.hypot(b[0] - x, b[1] - z) > e + 5);   // busy: the stands and the pits
  for (let k = 0; k < tries; k++) {
    const x = mix(x0, x1, rnd()), z = mix(z0, z1, rnd()), r1 = rnd(), r2 = rnd(), r3 = rnd(), q = near(x, z); if (q.d < e + 4.5 || q.d > 260 || busy(q) || !clear(x, z)) continue;
    const y = heightAt(x, z), [kind, , big, more] = pick(L.trees, (r1 + fbm(x * .011 + 9, z * .011, 2) * 1.4) % 1); if (wet(y) || steep(x, z) < (t.land === 'canyon' ? .9 : .72) || /hoodoo/.test(kind) && q.d < e + 14 || shore(x, z) < 1.85 && rnd() < .9) continue;
    if (fbm(x * .014 + 40, z * .014, 3) < (t.land === 'canyon' ? .3 : .4) - .12 * (q.d < 40)) continue;
    const s = big * .85 + r2 * more; put(kind, x, y - .15, z, s, s * (.85 + r3 * .35));
  }
  if (t.id === 'pine') for (let k = 0; k < 2600 * many; k++) { const a = rnd() * 6.283, f = .8 + rnd() * .55, x = LAKE.x + Math.cos(a) * LAKE.rx * f, z = LAKE.z + Math.sin(a) * LAKE.rz * f, y = heightAt(x, z); if (y > LAKE.y - .5 && y < LAKE.y + .25 && fbm(x * .06, z * .06, 2) > .4) put('reeds', x, y - .1, z, .8 + rnd() * .7); }
  // Undergrowth, thicker near the road and at the foot of the trees
  for (let k = 0; k < tries * .55; k++) { const i = Math.floor(rnd() * t.n), side = rnd() < .5 ? 1 : -1, lat = (e + 2.6 + rnd() ** 2 * 34) * side, x = t.x[i] + t.sx[i] * lat, z = t.z[i] + t.sz[i] * lat, q = near(x, z); if (q.d < e + 2.4 || busy(q, 40) || !clear(x, z) || fbm(x * .05 + 4, z * .05, 2) < .36) continue; const y = heightAt(x, z), [kind, , big, more] = pick(L.low, rnd()), s = big + rnd() * more; if (!wet(y)) put(kind, x, y - .06, z, s, s * (.8 + rnd() * .4)); }
  for (let k = 0; k < 900 * many; k++) { const x = mix(x0, x1, rnd()), z = mix(z0, z1, rnd()), s = .35 + rnd() ** 3 * (t.land === 'canyon' ? 5 : 3), q = near(x, z); if (q.d < e + 3 + s * 2 || busy(q) || !clear(x, z)) continue; put(L.stone[k % 2], x, heightAt(x, z) - .12 * s, z, s, s * (.7 + rnd() * .5)); }
  // Grass: in the colour of the ground it stands on, never on the gravel
  for (let i = 0; i < t.n; i++) if (!t.bridge[i]) for (let k = 0; k < [1, 4, 9, 15][sceneryLevel] * { pine: 1, canyon: .22, aurora: .12 }[t.land]; k++) {
    const s = rnd() < .5 ? 1 : -1, lat = (w + 1.6 + rnd() ** 1.25 * (t.room + 5)) * s, p = at(i + rnd(), lat); if (Math.abs(Math.abs(lat) - e) < .35 || s < 0 && i < 52 && lat > -e || trap[s > 0 ? 0 : 1][i] > .3 && Math.abs(lat) < e + .4) continue; const out = Math.abs(lat) > e; if (out) p[1] = Math.max(p[1] - 1.2, heightAt(p[0], p[2])) - .03; if (out && fbm(p[0] * .2, p[2] * .2, 2) < .3) continue;
    const c = paint(p[0], 60, p[2], 1, new T.Color()), f = t.land === 'pine' ? 2.1 : 1.25; put(pick(L.small, rnd())[0], p[0], p[1] - .02, p[2], (out ? .8 : .42) + rnd() * .55, undefined, [c.r * f, c.g * f, c.b * f]); }
  const cells = [];
  for (const [key, set] of squares) {
    const [cx, cz] = key.split(',').map(v => (Number(v) + .5) * size), cell = { x: cx, z: cz, near: [], far: [], grass: [] }; cells.push(cell);
    for (const [kind, list] of Object.entries(set)) {
      const small = SMALL.test(kind), hard = HARD.test(kind), shape = shapes[kind] ||= make[kind]();
      const grow = (g, m) => { const im = new T.InstancedMesh(g, m, list.length); list.forEach(([x, y, z, s, sy, r, k], n) => { M.compose(V.set(x, y, z), q4.setFromAxisAngle(UP, r), S.set(s, sy, s)); im.setMatrixAt(n, M); const f = .8 + hash(Math.round(x * 9), Math.round(z * 9)) * .4, warm = hash(n, 5) * .16; im.setColorAt(n, k ? tint.setRGB(k[0] * f, k[1] * f, k[2] * f) : tint.setRGB(f * (.93 + warm), f, f * (1 - warm * .8))); }); im.computeBoundingSphere(); im.matrixAutoUpdate = false; group.add(im); return im; };
      if (small) { const m = grow(shape.near, blade); m.receiveShadow = true; cell.grass.push(m); }
      else { const a = grow(shape.near, hard ? plant : leaf), b = grow(shape.far, hard ? plant : leaf); a.castShadow = a.receiveShadow = true; cell.near.push(a); cell.far.push(b); }
    }
  }
  // The woods beyond, as plain pictures
  if (t.land !== 'canyon' && sceneryLevel) { const sets = [[], [], [], []]; for (let k = 0; k < 5200 * many; k++) { const a = rnd() * 6.283, d = 330 + rnd() ** .8 * 620, x = (x0 + x1) / 2 + Math.cos(a) * d, z = (z0 + z1) / 2 + Math.sin(a) * d; if (fbm(x * .009 + 40, z * .009, 3) < .4 || steep(x, z) < .66 || near(x, z).d < 235) continue; const y = heightAt(x, z); if (!wet(y) && y < 190) sets[(x > (x0 + x1) / 2) * 2 + (z > (z0 + z1) / 2)].push([x, y, z, .9 + rnd() * .8, rnd() * 6.283]); }
    for (const list of sets) if (list.length) { const im = new T.InstancedMesh((shapes.fir ||= make.fir()).far, leaf, list.length); list.forEach(([x, y, z, s, r], n) => { im.setMatrixAt(n, M.compose(V.set(x, y - .3, z), q4.setFromAxisAngle(UP, r), S.set(s * 1.15, s, s * 1.15))); const f = .62 + hash(n, 3) * .3; im.setColorAt(n, tint.setRGB(f * .95, f, f)); }); im.computeBoundingSphere(); im.matrixAutoUpdate = false; group.add(im); } }
  for (const s of Object.values(shapes)) own.push(s.near, s.far); own.push(plant, leaf, blade);

  // Tyre stacks and the crowd
  const many2 = (g, m, list, each) => { const im = new T.InstancedMesh(g, m, list.length); list.forEach((v, n) => each(v, n, im)); im.computeBoundingSphere(); im.receiveShadow = true; group.add(im); own.push(g, m); return im; };
  // Tyres in groups of about 100 m, so that the ones out of sight cost nothing
  const ring = new T.TorusGeometry(.3, .16, sceneryLevel ? 6 : 5, sceneryLevel ? 10 : 8).rotateX(Math.PI / 2), rubber = dress(new T.MeshStandardMaterial({ roughness: .85 }), ''), walls = {}; for (const a of tyres) (walls[Math.floor(a[0] * t.gap / 100)] ||= []).push(a);
  for (const wall of Object.values(walls)) many2(ring, rubber, wall.flatMap(a => [0, 1, 2].map(k => [...a, k])), ([i, lat, red, k], n, im) => { const p = at(Math.floor(i), lat, .16 + k * .3), f = i % 1 * t.gap, j = Math.floor(i); im.setMatrixAt(n, M.makeTranslation(p[0] + Math.sin(t.h[j]) * f, p[1], p[2] + Math.cos(t.h[j]) * f)); im.setColorAt(n, tint.set(red ? look.kerb[0] === '#e8e2d6' ? '#c5402b' : look.kerb[0] : '#e6e6e6')); }).castShadow = true;
  const people = []; { const b = new Pot(); if (!sceneryLevel) { b.box(0, 0, 0, .42, .62, .3, 0, '#ffffff'); b.box(0, .64, 0, .26, .28, .26, 0, '#d9a784'); } else { b.rod([0, -.25, 0], [0, .38, 0], .17, '#ffffff', 6, .22); b.rod([0, .38, 0], [0, .56, 0], .22, '#ffffff', 6, .08); b.rod([0, .56, 0], [0, .72, 0], .1, '#d9a784', 6, .135); b.rod([0, .72, 0], [0, .86, 0], .14, '#4a3326', 6, .05); for (const s of [1, -1]) { b.rod([s * .2, .44, 0], [s * .34, .3, .14], .06, '#ffffff', 4, .05); b.rod([s * .34, .3, .14], [s * .26, .68, .22], .045, '#d9a784', 4, .04); } } const shirts = ['#ff3346', '#f4f6ff', '#4f86ff', '#ffd84d', '#4fd46b', '#ff7ab8', '#22262f', '#ff9a3d']; const im = many2(b.geo(), dress(new T.MeshStandardMaterial({ vertexColors: true, roughness: .9 }), '', { lamp: true }), group.userData.crowd, ([p, y, h], n, im) => { im.setMatrixAt(n, M.compose(V.set(p[0], y, p[2]), q4.setFromAxisAngle(UP, h), S.set(1, .9 + rnd() * .2, 1))); im.setColorAt(n, tint.set(shirts[Math.floor(rnd() * 8)])); people.push([p[0], y, p[2], h, rnd() * 6]); }); group.userData.cheer = im; }

  // Catch fences behind the barrier where cars could fly off, and by the stands
  if (!t.dirt) {
    const n = 32, d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = Math.min((x + y) % n, n - (x + y) % n), b = Math.min((x - y + n) % n, n - (x - y + n) % n), v = Math.min(a, b); d.set([172, 180, 192, v < 1.1 ? 255 : v < 2 ? 120 : 0], (y * n + x) * 4); }
    const map = new T.DataTexture(d, n, n, T.RGBAFormat); map.wrapS = map.wrapT = T.RepeatWrapping; map.colorSpace = T.SRGBColorSpace; map.magFilter = T.LinearFilter; map.minFilter = T.LinearMipmapLinearFilter; map.generateMipmaps = true; map.anisotropy = 4; map.needsUpdate = true;
    const P3 = [], U = [], has = (i, s) => !t.bridge[i] && (s > 0 && i < 56 || Math.abs(t.bend[i]) > 1 / 110 && Math.sign(t.bend[i]) !== s) && !t.under.some(({ low }) => Math.abs(i - low) < 16), on = (i, s) => { for (let k = -8; k <= 8; k++) if (has(mod(i + k, t.n), s)) return !t.bridge[i]; return false; };
    for (const s of [1, -1]) for (let i = 0; i < t.n; i++) if (on(i, s) && on(mod(i + 1, t.n), s) && (t.id !== 'aurora' || i < 1000 || i > 1085)) { const l = (e + .5) * s, a = at(i, l, .7), b = at(i + 1, l, .7), c = at(i + 1, l - s * .25, 3.6), f = at(i, l - s * .25, 3.6), u = i * t.gap / .34, v = (i + 1) * t.gap / .34; P3.push(...a, ...b, ...c, ...a, ...c, ...f); U.push(u, 0, v, 0, v, 8.5, u, 0, v, 8.5, u, 8.5); if (i % 3 === 0) metal.rod(at(i, l, -.4), at(i, l - s * .25, 3.65), .045, '#7b838f', 5, .04, .2); metal.rod(f, c, .02, '#8c95a3', 3, .02, .2); }
    if (P3.length) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P3), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(U), 2)); g.computeVertexNormals(); const f = add(g, dress(new T.MeshStandardMaterial({ map, transparent: true, opacity: .8, depthWrite: false, side: T.DoubleSide, roughness: .5, metalness: .4 }), ''), { get: false }); f.renderOrder = 57; own.push(map); }
  }
  // Flags on poles behind the stands and at the pits
  { const g = new T.PlaneGeometry(2.6, 1.5, 10, 2).translate(1.3, 0, 0), m = dress(new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: .8 }), ''), first = m.onBeforeCompile; m.customProgramCacheKey = () => 'flag'; m.onBeforeCompile = s => { first(s); s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat fw = uTime * 5.2 - position.x * 2.4 + instanceMatrix[3].x; transformed.z += sin(fw) * .16 * position.x; transformed.y -= position.x * position.x * .035 + sin(fw * .7) * .03 * position.x;'); };
    const list = []; for (let b = 0; b < 8; b++) { const i = 4 + b * 7, p = at(i, e + 16.4, 0), y = t.y[i] + 13; metal.rod([p[0], t.y[i] - 2, p[2]], [p[0], y + .9, p[2]], .07, '#d5dae3', 6, .045, .3); list.push([p[0], y, p[2], b]); } for (let b = 0; b < 4; b++) { const i = 8 + b * 11, p = at(i, -e - 13.6, 0), y = t.y[i] + 9.4; metal.rod([p[0], t.y[i] - 2, p[2]], [p[0], y + .9, p[2]], .07, '#d5dae3', 6, .045, .3); list.push([p[0], y, p[2], b + 2]); }
    many2(g, m, list, ([x, y, z, b], n, im) => { im.setMatrixAt(n, M.compose(V.set(x, y, z), q4.setFromAxisAngle(UP, .7 + hash(n, 1) * .25), S.set(1, 1, 1))); im.setColorAt(n, tint.set(['#ff3346', '#ffd84d', '#5fd8ff', '#f4f6ff', '#4fd46b', '#ff8a2b'][b % 6])); }); }

  // The lamps' own light: bright only at night
  const bulb = new Pot(); for (const [q, h] of lit) bulb.box(q[0], q[1] - .03, q[2], .8, .05, .24, h, '#ffffff'); const bulbMat = new T.MeshBasicMaterial({ color: look.lamp, fog: false }); add(bulb.geo(), bulbMat, { get: false });
  add(solid.geo(), paintMat, { cast: true }); add(metal.geo(), metalMat, { cast: true }); add(glow.geo(), glowMat, { get: false });
  if (t.id === 'pine') {   // the lake: green over the shallows, dark where it is deep
    const m = dress(new T.MeshStandardMaterial({ vertexColors: true, roughness: .07, metalness: .3, envMapIntensity: 1.5 }), '', { water: true }), g = new T.PlaneGeometry(LAKE.rx * 2.9, LAKE.rz * 2.9, 54, 90).rotateX(-Math.PI / 2).translate(LAKE.x, LAKE.y, LAKE.z), Q = g.attributes.position, c = new Float32Array(Q.count * 3), a = col('#4f8f78'), b = col('#0f3440');
    for (let i = 0; i < Q.count; i++) { tint.copy(a).lerp(b, ease(0, 3.6, LAKE.y - heightAt(Q.getX(i), Q.getZ(i)))).toArray(c, i * 3); } g.setAttribute('color', new T.BufferAttribute(c, 3)); add(g, m);
  }
  if (t.land === 'pine') for (let k = 0; k < 5; k++) balloon(group, own, [-260 + k * 130, 85 + (k * 37 % 50), 380 - (k * 211 % 700)], ['#ff3346', '#ffd84d', '#4f86ff', '#ff9a3d', '#b48cff'][k]);

  const levels = { view: [[50, 330, 0], [85, 520, 60], [140, 760, 95], [240, 1200, 140]][sceneryLevel] };
  return { t, look, group, glows, people, heightAt,
    view(level) { levels.view = [[50, 330, 0], [85, 520, 60], [140, 760, 95], [240, 1200, 140]][level]; },
    // Choose near or simple shapes by distance, and light the lamps for the hour
    update(eye, night, time) {
      shared.uTime.value = time; const on = ease(.3, .75, night); shared.uLamp.value = on * 2.1; bulbMat.color.set(look.lamp).multiplyScalar(.5 + on * 9);
      const [a, b, c] = levels.view; for (const s of cells) { const d = Math.max(0, Math.hypot(s.x - eye.x, s.z - eye.z) - size * .5); for (const m of s.near) m.visible = d < a; for (const m of s.far) m.visible = d >= a && d < b; for (const m of s.grass) m.visible = d < c; } blade.fade.value = Math.max(1, c + size * .1);
    },
    lampAt: (i, lat) => lampAt(mod(Math.round(i), t.n), lat),
    dispose() { for (const o of own) o?.dispose?.(); group.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); group.removeFromParent(); } };
}

// ---------- what grows and lies about ----------
function balloon(group, own, [x, y, z], k) { const p = new Pot(), n = 14, prof = [[0, 1.3], [2, 3.6], [5, 6.4], [9, 8], [13, 7.6], [16, 5.4], [18, 2.4], [18.6, 0]]; for (let q = 0; q < prof.length - 1; q++) for (let i = 0; i < n; i++) { const a = i / n * 6.283, b = (i + 1) / n * 6.283, [y1, r1] = prof[q], [y2, r2] = prof[q + 1]; p.quad([Math.cos(a) * r1, y1, Math.sin(a) * r1], [Math.cos(a) * r2, y2, Math.sin(a) * r2], [Math.cos(b) * r2, y2, Math.sin(b) * r2], [Math.cos(b) * r1, y1, Math.sin(b) * r1], i % 2 ? k : '#f4f6ff'); } p.box(0, -4, 0, 2, 1.5, 2, 0, '#7a5230'); const m = new T.Mesh(p.geo(), dress(new T.MeshStandardMaterial({ vertexColors: true, roughness: .7 }), '')); m.position.set(x, y, z); m.userData.balloon = y; own.push(m.geometry, m.material); group.add(m); (group.userData.balloons ||= []).push(m); }
export { place };
