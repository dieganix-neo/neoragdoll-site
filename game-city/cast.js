// Draws all the people. Everybody is the same guy (game-city-src/cast.mjs), drawn many times; the bones, colours and patterns of everybody sit in one
// small texture, so a crowd costs a handful of draw calls. His clothes and his face are painted here, in the shader: there are no image files.
import * as THREE from '/vendor/three.js?v=20261228214635';
import { parse } from '/game-city/data.js?v=20261228214635';
import { skin, NB } from '/game-city/body.js?v=20261228214635';
export const MOST = 192;
const W = NB * 3 + 9, FLOAT = 1015, lin = c => { const f = v => Math.pow(v / 255, 2.2); return [f(c >> 16 & 255), f(c >> 8 & 255), f(c & 255)]; };
// What everybody wears: nine colours, and a number in the fourth place of each that picks a pattern or a part of the face.
// 0 head (eyes), 1 second colour (mouth), 2 top (pattern), 3 trousers (pattern), 4 shoes (pattern), 5 pupils x, y (is it the hero?), 6 cap (pattern), 7 third colour (a random number), 8 hands
export const SKINS = [0xf6c9a4, 0xe8ae84, 0xd2966a, 0xb5764a, 0x8f5a38, 0x6b4128, 0x4f2f1e, 0xf2b8a0, 0xffd2b0, 0x7d4c30];
const LOUD = [0xff4f8b, 0xffc21c, 0x25c4f5, 0x7be04a, 0xff7a1f, 0xa45cff, 0x14d3b0, 0xff3b3b, 0xfff3dc, 0x3f59ff, 0xf7a6ff, 0xb6f23c];
// tops: 0 plain 1 stripes 2 dots 3 checks 4 fried eggs 5 cow 6 zigzag 7 hearts 8 smileys 9 bananas 10 suit and tie 11 police 12 magpie 13 the hero
export function outfit(type, seed) {
  const r = (n, k) => { let v = Math.imul(seed + 101 * k + 7, 2654435761) >>> 0; v = Math.imul(v ^ v >>> 15, 2246822519) >>> 0; return ((v ^ v >>> 13) >>> 0) % n; }, c = (h, w) => [...lin(h), w], a = r(12, 1), b = (a + 1 + r(11, 2)) % 12, d = (b + 1 + r(10, 3)) % 12, skin = SKINS[r(10, 4)];
  let L = [skin, LOUD[b], LOUD[a], LOUD[d], LOUD[r(12, 5)], 0, LOUD[r(12, 6)], LOUD[d], skin], W = [r(5, 7), r(5, 8), 1 + r(9, 9), r(7, 10), r(3, 11), 0, r(8, 12), r(97, 13) / 97, 0];
  if (type === 'suit') { L[2] = [0x2b3350, 0x4a3a52, 0x2f4a45][r(3, 3)]; L[3] = LOUD[a]; L[7] = 0xfff7ea; L[1] = LOUD[b]; W[2] = 10; }
  if (type === 'officer') { L = [skin, 0xffd23c, 0x3a8fe0, 0x24407c, 0x1b1d26, 0, 0x24407c, 0xffffff, skin]; W[2] = 11; W[3] = 0; W[4] = 0; W[6] = 9; }
  if (type.startsWith('magpie')) { L = [skin, 0xffffff, 0x17181f, 0x23242e, 0xf4f4ee, 0, 0x17181f, 0x36c7d8, 0xf4f4ee]; W[0] = 5; W[1] = 5; W[2] = 12; W[3] = 1; W[4] = 0; W[6] = 1; }
  if (type === 'hero') { L = [0x6a2fd6, 0x9cff2e, 0x6a2fd6, 0x9cff2e, 0xffc21c, 0, 0x9cff2e, 0xff5fb0, 0xffc21c]; W = [6, 6, 13, 1, 2, 1, 10, .3, 0]; }
  return L.map((h, i) => c(h, W[i]));
}

const PAINT = `
float edge(float d){ float w = fwidth(d) + 1e-5; return smoothstep(w, -w, d); }
float seg(vec2 p, vec2 a, vec2 b){ vec2 e = b - a, w = p - a; return length(w - e * clamp(dot(w, e) / dot(e, e), 0., 1.)); }
float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// c: how big one cell is. All of them come out even all the way round him.
vec3 pattern(int k, vec2 u, float c, vec3 a, vec3 b, vec3 d){
  if (k == 0) return a; if (k == 1) return mix(a, b, edge(abs(fract(u.y / c) - .5) - .25)); if (k == 6) return mix(a, b, edge(abs(fract(u.y / c + abs(fract(u.x / c) - .5) * .8) - .5) - .24));
  if (k == 3) { vec2 q = step(.5, fract(u / c)); return mix(mix(a, b, .5 * (q.x + q.y)), d, edge(min(abs(fract(u.x / c) - .25), abs(fract(u.y / c) - .25)) - .02)); }
  float big = k == 2 ? c : c * 1.5; if (k == 4 || k == 8 || k == 9) big = c * 2.; vec2 g = u / big; g.x += .5 * mod(floor(g.y), 2.) ; vec2 id = floor(g), q = (fract(g) - .5) * big;
  if (k == 2) return mix(a, b, edge(length(q) - c * .3));
  if (k == 4) { float w = length(q + vec2(sin(q.y * 60.), cos(q.x * 70.)) * .008) - c * .72; vec3 o = mix(a, vec3(.95, .93, .86), edge(w)); return mix(o, vec3(1., .55, .02), edge(length(q - vec2(.008, .006)) - c * .32)); }
  if (k == 5) { float w = length(q * vec2(1., 1.25) + vec2(sin(q.y * 45. + id.x), cos(q.x * 50. + id.y)) * .02) - c * .5 * (.7 + .5 * rnd(id)); return mix(vec3(.92, .90, .86), vec3(.02, .018, .02), edge(w)); }
  if (k == 7) { vec2 h = vec2(abs(q.x), q.y - .01) / (c * .55); float w = length(h - vec2(.42, .28)) - .5; w = min(w, max(abs(h.x) + abs(h.y + .02) - .92, h.y - .4)); return mix(a, b, edge(w)); }
  if (k == 8) { float o = length(q), R = c * .74; vec3 s = mix(a, vec3(1., .72, .03), edge(o - R)); float m = min(min(length(vec2(abs(q.x) - R * .36, q.y - R * .28)) - R * .13, max(abs(o - R * .58) - R * .07, q.y + R * .12)), abs(o - R) - R * .05); return mix(s, vec3(.03, .02, .02), edge(m)); }
  if (k == 9) { float e = max(abs(length(q - vec2(0., c * .5)) - c * .75) - c * .17 * smoothstep(c * .95, c * .1, abs(q.x)), q.y - c * .3); vec3 s = mix(a, vec3(1., .78, .05), edge(e)); return mix(s, vec3(.12, .06, .02), edge(max(e, c * .52 - abs(q.x)))); }
  return a;
}
// a wonky cobweb round a point
float web(vec2 q, float n, float gap, float w){ float a = atan(q.y, q.x) / 6.2832 * n, r = length(q), f = abs(fract(a) - .5); float spoke = (.5 - f) / n * 6.2832 * r - w, ring = abs(fract(r / gap * (1. + .10 * cos(f * 6.2832)) ) - .5) * gap - w; return min(spoke, ring); }
vec3 top(int k, vec3 p, vec3 a, vec3 b, vec3 d){
  float z = abs(p.z); bool arm = z > .29; float t = atan(p.z, p.x); vec2 u = arm ? vec2(p.z, atan(p.y - 1.10, p.x + .045) * .0667) : vec2(t * .2, p.y);
  vec2 f = vec2(-p.z * sign(p.x), p.y); bool front = p.x > .0;
  if (k == 10) { vec3 c = pattern(1, vec2(u.y, u.x), .0349, a, a * 1.35, d); if (!arm && front) { c = mix(c, d, edge(max(z - .015 - max(0., p.y - .74) * .33, .74 - p.y))); c = mix(c, b, edge(max(z - .018 - (1.1 - p.y) * .075, .60 - p.y - (.06 - z)))); c = mix(c, vec3(1.), edge(length(vec2(z, mod(p.y, .07) - .035)) - .010)); c = mix(c, vec3(.9, .75, .1), edge(length(vec2(z, mod(p.y, .09) - .045)) - .012) * step(p.y, .72) * step(.59, p.y)); } return c; }
  if (k == 11) { vec3 c = a; if (!arm) { c = mix(c, d, edge(abs(p.y - .84) - .055)); vec2 q = vec2(t * .2, p.y - .84); vec2 h = step(.5, fract(q / .0698)); c = mix(c, vec3(.01, .03, .25), edge(abs(p.y - .84) - .035) * abs(h.x - h.y)); if (front) { vec2 s = f - vec2(.11, 1.0); float an = atan(s.y, s.x), R = .040 + .012 * cos(an * 5. - 1.57); c = mix(c, b, edge(length(s) - R)); c = mix(c, vec3(.05), edge(max(length(s) - .012, 0.) - .001)); } } return c; }
  if (k == 12) { vec3 c = a; c = mix(c, vec3(.95), edge(z < .29 ? length(vec2(z * .9, (p.y - .74) * .8)) - .15 : 1.)); if (arm) c = mix(c, d, edge(abs(fract(p.z / .11) - .5) - .16)); return front || arm ? c : a; }
  if (k == 13) {
    vec3 c = pattern(1, vec2(0., p.y + (arm ? 0. : .012 * sin(t * 12.))), .15, a, a * .55, d); if (arm) { c = mix(a, b, edge(abs(fract(z / .16) - .5) - .22)); return c; }
    // shoulders with a wonky web, and on the belly a round N with eight noodle legs
    float W = web(vec2(p.z, p.y - 1.17) * (front ? 1. : .8), 12., .075, .0035); c = mix(c, b, edge(max(W, .965 + .02 * cos(t * 8.) - p.y)));
    vec2 q = (f - vec2(0., .79)) / (front ? 1. : 1.15); float leg = 9.; for (int i = 0; i < 4; i++) { float h = (float(i) - 1.5) * .052; vec2 m = vec2(abs(q.x), q.y); vec2 k1 = vec2(.135, h * 1.5 + .035), k2 = vec2(.175 - abs(h) * .25, h * 1.9 - .045); leg = min(leg, min(seg(m, vec2(.05, h * .7), k1), seg(m, k1, k2)) - .0085); }
    c = mix(c, vec3(.03, .01, .06), edge(leg - .004)); c = mix(c, d, edge(leg)); float body = length(q) - .088; c = mix(c, vec3(.03, .01, .06), edge(body - .008)); c = mix(c, vec3(1., .55, .02), edge(body)); float n = min(seg(vec2(abs(q.x), q.y), vec2(.036, -.042), vec2(.036, .042)), seg(q, vec2(-.036, .042), vec2(.036, -.042))) - .012; return mix(c, vec3(.03, .01, .06), edge(n));
  }
  return pattern(k, u, .1047, a, b, d);
}
// The face: x to his left, y up. Eyes are googly: the pupils are where the physics left them.
void eye(inout vec3 c, vec2 q, vec2 at, float r, vec2 pup){ vec2 e = q - at; float l = length(e); c = mix(c, vec3(.03, .02, .03), edge(l - r - .006)); c = mix(c, vec3(.96), edge(l - r)); vec2 s = e - pup * r * .5; c = mix(c, vec3(.01), edge(length(s) - r * .46)); c = mix(c, vec3(1.), edge(length(s - r * vec2(.14, .16)) - r * .12)); }
vec3 face(vec3 p, vec3 c, vec2 pup, int eyes, int mouth, float seed){
  if (p.x < .02) return eyes == 6 ? mix(c, c * .55, edge(abs(fract(p.y / .15) - .5) - .25)) : c; vec2 q = vec2(p.z, p.y); vec3 dark = vec3(.03, .015, .02), red = vec3(.45, .02, .03), pink = vec3(1., .22, .30);
  if (eyes != 6 && eyes != 5) c = mix(c, mix(c, pink, .5), edge(length((vec2(abs(q.x), q.y) - vec2(.135, 1.365)) * vec2(1., 1.3)) - .030));
  if (eyes == 5) { float b = max(abs(q.y - 1.44 - sin(q.x * 9.) * .01) - .055, -1.); c = mix(c, vec3(.95), edge(1.385 - q.y > 0. ? q.y - 1.385 : 1.)); c = mix(c, dark, edge(b)); eye(c, q, vec2(-.065, 1.44), .045, pup); eye(c, q, vec2(.065, 1.44), .038, pup); float m = abs(q.y - 1.31 - .018 * sin(q.x * 40.)) - .007; return mix(c, dark, edge(max(m, abs(q.x) - .09))); }
  // mouth
  vec2 m = q - vec2(0., 1.335);
  if (mouth == 0) { float o = max(length(m * vec2(1., 1.15)) - .085, m.y - .0); c = mix(c, dark, edge(o - .006)); c = mix(c, red, edge(o)); c = mix(c, vec3(.97), edge(max(o, -.022 - m.y))); c = mix(c, dark, edge(max(max(o, -.022 - m.y), abs(fract(m.x / .034) - .5) * .034 - .0018))); }
  else if (mouth == 1) { float o = length(m * vec2(1.25, 1.)) - .062; c = mix(c, dark, edge(o - .006)); c = mix(c, red * .5, edge(o)); c = mix(c, pink, edge(max(o, length(m + vec2(0., .055)) - .045))); }
  else if (mouth == 2) c = mix(c, dark, edge(max(abs(m.y - .013 * sin(m.x * 55.)) - .008, abs(m.x) - .085)));
  else if (mouth == 3) { float o = max(abs(length(m - vec2(0., .05)) - .085) - .008, m.y + .0); c = mix(c, dark, edge(o)); float th = max(abs(abs(m.x) - .021) - .018, abs(m.y + .058) - .026); c = mix(c, dark, edge(th - .004)); c = mix(c, vec3(1., .98, .9), edge(th)); }
  else if (mouth == 4) { c = mix(c, dark, edge(max(abs(length(m - vec2(0., .03)) - .07) - .007, m.y + .0))); vec2 h = vec2(abs(m.x) - .055, m.y - .035 - .025 * abs(m.x) / .1); c = mix(c, vec3(.10, .04, .02), edge(length(h * vec2(1., 2.2)) - .058)); }
  else if (mouth == 6) { float o = max(length(m * vec2(.85, 1.2)) - .095, m.y - .012); c = mix(c, dark, edge(o - .008)); c = mix(c, red, edge(o)); float zig = abs(fract(m.x / .038) - .5) * .044; c = mix(c, vec3(1., .98, .9), edge(max(o, -.006 - zig - m.y + .0))); vec2 t = m - vec2(.03, -.085); float to = max(length(t * vec2(1.1, .75)) - .034, t.y - .03); c = mix(c, dark, edge(to - .005)); c = mix(c, pink, edge(to)); }
  // eyes
  float y = 1.445; if (eyes == 0) { eye(c, q, vec2(-.068, y), .055, pup); eye(c, q, vec2(.068, y), .055, pup); } else if (eyes == 1) { eye(c, q, vec2(-.06, y), .072, pup); eye(c, q, vec2(.085, y - .015), .033, pup); } else if (eyes == 2) { eye(c, q, vec2(0., y), .078, pup); }
  else if (eyes == 3) { eye(c, q, vec2(-.05, y + .01), .054, vec2(pup.x + .4, pup.y)); eye(c, q, vec2(.05, y - .005), .054, vec2(pup.x - .4, pup.y)); } else if (eyes == 4) { eye(c, q, vec2(-.10, y - .02), .038, pup); eye(c, q, vec2(0., y + .01), .046, pup); eye(c, q, vec2(.10, y - .02), .038, pup); }
  else { eye(c, q, vec2(-.115, 1.475), .024, pup); eye(c, q, vec2(.115, 1.475), .024, pup); eye(c, q, vec2(-.142, 1.42), .020, pup); eye(c, q, vec2(.142, 1.42), .020, pup); eye(c, q, vec2(-.112, 1.375), .016, pup); eye(c, q, vec2(.112, 1.375), .016, pup); eye(c, q, vec2(-.048, 1.44), .050, pup); eye(c, q, vec2(.052, 1.435), .042, pup); }
  if (eyes < 4) { float s = seed * 2. - 1.; vec2 b = vec2(abs(q.x) - .068, q.y - 1.527); c = mix(c, vec3(.08, .04, .03), edge(max(abs(b.y - b.x * s * .5) - .009, abs(b.x) - .045))); }
  return c;
}
vec3 paint(int slot, vec3 p, vec3 c, vec3 b, vec3 d, ivec4 k, vec2 pup, float seed, int mouth){
  if (slot == 0) return p.y < 1.2 ? c : face(p, c, pup, k.x, mouth, seed); if (slot == 2) return top(k.y, p, c, b, d);
  if (slot == 3) { float s = abs(p.z) - .22; return pattern(k.z, vec2(atan(s, p.x) * .0667, p.y), .1047 * .6, c, d, b); }
  if (slot == 4) { vec3 o = k.w == 1 ? mix(c, b, edge(abs(fract(p.y / .04) - .5) - .25)) : k.w == 2 ? mix(c, d, edge(abs(p.y - .125) - .014)) : c; return mix(o, vec3(.95), edge(p.y - .022)); }
  return c;
}
vec3 cap(int k, vec3 p, vec3 a, vec3 b, vec3 d){
  float t = atan(p.z, p.x), r = length(vec2(p.x - .0, p.z)); vec3 c = a; if (p.x > .23) return mix(b, a, edge(abs(fract(p.z / .06) - .5) - (k == 1 ? .25 : -1.)));
  if (k == 10) { c = mix(a, vec3(.03, .01, .06), edge(web(vec2(p.x, p.z), 10., .07, .004))); return mix(c, d, edge(length(vec2(p.x, p.z)) - .03)); }
  if (k == 9) { c = mix(a, vec3(1.), edge(abs(p.y - 1.57) - .022)); vec2 h = step(.5, fract(vec2(t * .2, p.y - 1.57) / vec2(.0698, .044))); c = mix(c, vec3(.01, .02, .2), edge(abs(p.y - 1.57) - .022) * abs(h.x - h.y)); return mix(c, b, edge(length(vec2(p.z, p.y - 1.66)) - .035) * step(0., p.x)); }
  if (k == 1 || k == 3) c = mix(a, b, step(.5, fract(t / 6.2832 * 4.))); else if (k == 2 || k > 3) c = pattern(k, vec2(p.z, k == 2 ? p.x : p.y + p.x * .3), .1047 * .75, a, b, d); return mix(c, b, edge(r - .022));
}
`;
export class Cast {
  static async load(url) { let b = await (await fetch(url)).arrayBuffer(); const h = new Uint8Array(b, 0, 2); if (h[0] === 31 && h[1] === 139) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); return b; }
  constructor(scene, buf) {
    const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n, T = { i2: Int16Array, i1: Int8Array, u1: Uint8Array, u2: Uint16Array, u4: Uint32Array }, get = a => new T[a[0]](buf, o + a[1], a[2]);
    this.names = head.names; this.sex = head.sex; this.data = new Float32Array(W * MOST * 4); this.used = 0;
    this.tex = new THREE.Texture({ data: this.data, width: W, height: MOST }); Object.assign(this.tex, { isDataTexture: true, format: THREE.RGBAFormat, type: FLOAT, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, flipY: false, unpackAlignment: 1, colorSpace: THREE.NoColorSpace });
    this.mat = new THREE.MeshLambertMaterial({ side: THREE.FrontSide }); this.hurt = { value: 0 };
    this.mat.onBeforeCompile = s => {
      s.uniforms.uBones = { value: this.tex }; const vary = 'varying vec4 vA; varying vec4 vB; varying vec4 vD; varying vec3 vK; varying vec3 vWp; varying vec3 vRest; varying float vSlot;\n';
      s.vertexShader = 'uniform highp sampler2D uBones; attribute vec4 bone; attribute vec4 nrm; attribute float row; ' + vary + 'mat4 boneAt(int b, int r){ vec4 x = texelFetch(uBones, ivec2(b*3, r), 0), y = texelFetch(uBones, ivec2(b*3+1, r), 0), z = texelFetch(uBones, ivec2(b*3+2, r), 0); return mat4(x.x,y.x,z.x,0., x.y,y.y,z.y,0., x.z,y.z,z.z,0., x.w,y.w,z.w,1.); }\nmat4 sk;\n' + s.vertexShader
        .replace('#include <beginnormal_vertex>', `int rw = int(row + .5); sk = boneAt(int(bone.x + .5), rw) * bone.z / 255. + boneAt(int(bone.y + .5), rw) * (1. - bone.z / 255.);
          vec3 objectNormal = normalize(mat3(sk) * nrm.xyz); int slot = int(nrm.w * 127. + .5); vSlot = float(slot); vA = texelFetch(uBones, ivec2(${NB * 3} + slot, rw), 0); vB = texelFetch(uBones, ivec2(${NB * 3 + 1}, rw), 0); vD = texelFetch(uBones, ivec2(${NB * 3 + 7}, rw), 0); vK = texelFetch(uBones, ivec2(${NB * 3 + 5}, rw), 0).xyw; vRest = position * 2.0479375;`)
        .replace('#include <begin_vertex>', 'vec3 transformed = (sk * vec4(position * 2.0479375, 1.)).xyz; vWp = transformed;');
      s.fragmentShader = vary + PAINT + s.fragmentShader.replace('#include <map_fragment>', `{ int w = int(vA.a + .5), sl = int(vSlot + .5); diffuseColor.rgb = sl == 6 ? cap(w, vRest, vA.rgb, vB.rgb, vD.rgb) : paint(sl, vRest, vA.rgb, vB.rgb, vD.rgb, ivec4(w), vK.xy, vD.a, int(vB.a + .5)); }`)
        .replace('#include <opaque_fragment>', '{ vec3 V = normalize(cameraPosition - vWp); float f = pow(1. - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.), 3.); outgoingLight += outgoingLight * f * .55 + vec3(.035) * f; }\n#include <opaque_fragment>');
    };
    this.meshes = head.names.map((_, i) => head.lods[i].map(l => {
      const g = new THREE.BufferGeometry(), nor = new THREE.BufferAttribute(get(l.nor), 4, true); g.setAttribute('position', new THREE.BufferAttribute(get(l.pos), 3, true)); g.setAttribute('normal', nor); g.setAttribute('nrm', nor); g.setAttribute('bone', new THREE.BufferAttribute(get(l.bone), 4)); g.setIndex(new THREE.BufferAttribute(get(l.idx), 1));
      const row = new THREE.InstancedBufferAttribute(new Float32Array(MOST), 1); row.setUsage(THREE.DynamicDrawUsage); g.setAttribute('row', row); const m = new THREE.InstancedMesh(g, this.mat, MOST), I = new THREE.Matrix4(); for (let k = 0; k < MOST; k++) m.setMatrixAt(k, I); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; m.visible = false; m.row = row; scene.add(m); return m;
    }));
  }
  begin() { this.used = 0; for (const t of this.meshes) for (const m of t) m.count = 0; }
  // joints: 18 world positions. Returns false if there is no room left.
  // eye: where the pupils have rolled to, -1 to 1 both ways.
  put(type, joints, look, detail, scale = 1, eye = null) {
    const r = this.used; if (r >= MOST) return false; this.used++; const o = r * W * 4, D = this.data; skin(joints, D, o, scale); for (let i = 0; i < 9; i++) D.set(look[i], o + (NB * 3 + i) * 4); const e = o + (NB * 3 + 5) * 4; D[e] = eye ? eye[0] : 0; D[e + 1] = eye ? eye[1] : 0;
    const m = this.meshes[type][detail]; m.row.array[m.count++] = r; return true;
  }
  end() { this.tex.needsUpdate = true; for (const t of this.meshes) for (const m of t) { m.visible = m.count > 0; if (m.visible) m.row.needsUpdate = true; } }
}
