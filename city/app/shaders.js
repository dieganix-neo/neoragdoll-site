// The three things that are drawn: the ground, the walls and roofs, and the street furniture. Close up every
// surface is made of 1/32 metre squares; further away the same surface is averaged so that it does not flicker.
export const GROUND = `bab7b0 4a4c53 b3aa9a 6a8c4b 74925a 3a6a78 a3a29d 857d74 c9cdd6 645345 e9e8e2 e3bc36 c23a36 3a72a4 82493d a9503f cfcec8 8a7456 4b8a63 a55a42 5a6f41 a9a297 2a2a2e 74706a c4aa7c 54565e b7b5ae c9ab6c b5b2aa 7d8a55`.split(' ').flatMap(c => [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16)));

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow; precision highp usampler2D; precision highp isampler2D; precision highp sampler2D;
`;
const HASH = `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`;
const AIR = HASH + `
uniform vec3 sky[4], eye, sunDir, sunCol, airCol; uniform float night, time;
uniform sampler2DShadow shadeA, shadeB; uniform mat4 sunA, sunB;
vec3 skyAt(float h) { h = max(h, 0.); return h < .12 ? mix(sky[0], sky[1], h / .12) : h < .4 ? mix(sky[1], sky[2], (h - .12) / .28) : mix(sky[2], sky[3], min((h - .4) / .6, 1.)); }
vec3 show(vec3 c) { return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
float sunlight(vec3 p, vec3 n) {
  float l = max(dot(n, sunDir), 0.); if (l <= 0.) return 0.;
  vec4 a = sunA * vec4(p + n * .06, 1); vec3 s = a.xyz * .5 + .5;
  if (all(greaterThan(s.xy, vec2(.02))) && all(lessThan(s.xy, vec2(.98)))) return l * texture(shadeA, vec3(s.xy, s.z - .0006));
  a = sunB * vec4(p + n * .5, 1); s = a.xyz * .5 + .5;
  if (all(greaterThan(s.xy, vec2(.01))) && all(lessThan(s.xy, vec2(.99)))) return l * texture(shadeB, vec3(s.xy, s.z - .0012));
  return l;
}
vec3 haze(vec3 c, vec3 p) { vec3 v = p - eye; float d = length(v); return mix(c, skyAt(v.y / d * .6), 1. - exp(-pow(d / 2300., 1.5))); }
`;

// ---------------------------------------------------------------- ground
export const groundV = HEAD + `
layout(location=0) in vec3 g;                          // column, row, and 1 for the hem that hides gaps between pieces
uniform mat4 view; uniform vec3 origin; uniform isampler2D heights; uniform int stride; uniform float rise;
out vec3 pos, nor; out vec2 at;
float h(ivec2 p) { ivec2 m = textureSize(heights, 0) - 1; return float(texelFetch(heights, clamp(p, ivec2(0), m), 0).r) / 32.; }
void main() {
  ivec2 p = ivec2(g.xy); float y = h(p), k = float(stride);
  nor = normalize(vec3(h(p - ivec2(1, 0)) - h(p + ivec2(1, 0)), 2. * k, h(p - ivec2(0, 1)) - h(p + ivec2(0, 1))));
  at = g.xy * k; pos = origin + vec3(at.x, y - g.z * 14. - rise, at.y);
  gl_Position = view * vec4(pos, 1);
}`;
export const groundF = HEAD + AIR + `
in vec3 pos, nor; in vec2 at; uniform usampler2D kinds; uniform sampler2D colours, shades; uniform float detail; uniform vec3 paint[30];
out vec4 colour;
uint kind(ivec2 p) { return texelFetch(kinds, clamp(p, ivec2(0), ivec2(2047)), 0).r; }
void main() {
  float fp = max(length(fwidth(at)), .0001), d = distance(eye, pos);
  vec4 broad = texture(colours, at / 256.);
  vec3 c = broad.rgb, n = normalize(nor); float wet = 1. - broad.a, shine = 0.;
  float close = detail * (1. - smoothstep(.25, .7, fp));
  if (close > 0.) {
    vec2 P = floor(at * 32.); vec2 p = (P + .5) / 32.;
    // The picture has 8 squares a metre; corners between them are cut again into 32 a metre
    vec2 t = p * 8. - .5; ivec2 b = ivec2(floor(t)); vec2 f = t - vec2(b);
    uint k0 = kind(b), k1 = kind(b + ivec2(1, 0)), k2 = kind(b + ivec2(0, 1)), k3 = kind(b + ivec2(1, 1)), k = k0;
    if (k0 != k1 || k0 != k2 || k0 != k3) {
      float w0 = (1. - f.x) * (1. - f.y), w1 = f.x * (1. - f.y), w2 = (1. - f.x) * f.y, w3 = f.x * f.y;
      float s0 = w0 + (k1 == k0 ? w1 : 0.) + (k2 == k0 ? w2 : 0.) + (k3 == k0 ? w3 : 0.), s1 = w1 + (k2 == k1 ? w2 : 0.) + (k3 == k1 ? w3 : 0.), s2 = w2 + (k3 == k2 ? w3 : 0.);
      if (s1 > s0) { k = k1; s0 = s1; } if (s2 > s0) { k = k2; s0 = s2; } if (w3 > s0) k = k3;
    }
    if (k == 22u) discard;
    vec3 q = paint[k]; float r = hash(P), m = 1., fine = 1. - smoothstep(.02, .07, fp);
    if (k == 0u || k == 2u && false) {                 // slabs, 600 by 450 mm, laid staggered
      float row = floor(P.y / 14.); vec2 s = vec2(P.x + mod(row, 2.) * 10., P.y); m = (mod(s.x, 20.) < 1. || mod(P.y, 14.) < 1.) ? 1. - .2 * fine : .95 + .1 * hash(vec2(floor(s.x / 20.), row)) + .03 * r * fine;
    } else if (k == 1u || k == 25u || k == 14u) { m = 1. + fine * (r > .93 ? .28 : r * .16 - .1); m *= .96 + .08 * hash(floor(at / 3.)); if (k == 25u) { vec2 s = mod(at, vec2(2.4, 4.8)); if (s.x < .1 && s.y < 4.4) q = mix(q, vec3(.85), .7); } }
    else if (k == 3u || k == 4u || k == 20u || k == 29u) { m = .86 + fine * .26 * r + .12 * hash(floor(at * 4.)); if (k == 29u && r > .8) q = mix(vec3(.85, .3, .45), vec3(.95, .85, .3), hash(P + 3.)); if (k == 20u && r > .82) q = vec3(.42, .33, .22); }
    else if (k == 7u || k == 17u) m = .82 + .36 * hash(floor(P / 2.)) * (fine * .7 + .3);
    else if (k == 8u) m = mod(P.x + P.y, 3.) < 1. ? .85 : 1.1;
    else if (k == 15u || k == 27u) { vec2 s = mod(P, 13.), e = mod(P, 3.); m = s.x < 1. || s.y < 1. ? .75 : (e.x < 1. && e.y < 1. ? 1.18 : .97); m = mix(1., m, fine); }
    else if (k == 16u) m = .98 + .06 * r * fine;
    else if (k == 21u || k == 23u || k == 28u) { float row = floor(P.y / 4.); float s = P.x + mod(row, 2.) * 4.; m = mod(s, 7.) < 1. || mod(P.y, 4.) < 1. ? 1. - .16 * fine : .93 + .14 * hash(vec2(floor(s / 7.), row)); }
    else if (k == 26u) m = mod(P.y, 10.) < 2. ? .72 : 1.;
    else if (k == 6u) m = mod(P.x, 96.) < 1. || mod(P.y, 96.) < 1. ? .84 : .97 + .05 * r * fine;
    else if (k == 10u || k == 11u || k == 12u) m = r > .92 ? .78 : 1.;
    else m = .97 + .06 * r * fine;
    c = mix(c, q * m, close); wet = mix(wet, k == 5u ? 1. : 0., close);
  }
  if (n.y < .62 && wet < .5) { vec2 w = floor(vec2(abs(n.x) > abs(n.z) ? pos.z : pos.x, pos.y) * 32.); bool green = c.g > c.r * 1.1; c = green ? c * .85 : vec3(.6, .59, .56) * (mod(w.y, 32.) < 1. || mod(w.x, 64.) < 1. ? .85 : 1.); }
  c = lin(c);
  vec2 s = detail > .5 ? texture(shades, at / 256.).rg : vec2(.95, 0.);
  vec3 p = pos; if (fp < .03) { p.x = pos.x - at.x + (floor(at.x * 32.) + .5) / 32.; p.z = pos.z - at.y + (floor(at.y * 32.) + .5) / 32.; }
  float lit = sunlight(p, n);
  vec3 light = sunCol * lit + airCol * (.35 + .65 * s.r) * (.6 + .4 * n.y) + vec3(1.35, .86, .42) * s.g * night;
  if (wet > .5) {
    vec3 v = normalize(pos - eye); vec2 w = floor(pos.xz * 8.) / 8.;
    float wave = sin(w.x * 1.7 + time * .9 + hash(w) * 2.) * sin(w.y * 1.3 - time * .7 + hash(w.yx) * 2.) * (1. - smoothstep(.1, .5, fp));
    c = mix(c * light, skyAt(abs(v.y) + wave * .08), .1 + .7 * pow(1. - max(-v.y, 0.), 3.)) + sunCol * step(.93, wave) * lit * .15;
  } else c *= light;
  colour = vec4(show(haze(c, pos)), 1);
}`;

// ---------------------------------------------------------------- walls, roofs, bridges, fences, signs
export const meshV = HEAD + `
layout(location=0) in ivec3 p; layout(location=1) in uvec2 m; layout(location=2) in uvec2 t; layout(location=3) in uvec2 s; layout(location=4) in vec4 n; layout(location=5) in uint q;
uniform mat4 view; uniform vec3 origin; uniform float rise;
out vec3 pos; out vec2 uv; flat out vec2 size; flat out vec3 nor; flat out ivec3 what;
void main() {
  pos = origin + vec3(p) / 32.; pos.y -= rise; uv = vec2(t) / 32.; size = vec2(s) / 32.; nor = n.xyz; what = ivec3(m, q);
  gl_Position = view * vec4(pos, 1);
}`;
const WALLS = `
in vec3 pos; in vec2 uv; flat in vec2 size; flat in vec3 nor; flat in ivec3 what;
uniform sampler2D names;
uniform vec3 palette[40];
float fence(int k, vec2 P, float fp) {                 // how much of a see-through fence is there
  float soft = smoothstep(.03, .1, fp), top = size.y * 32.;
  if (k == 17) { float a = mod(P.x, 4.) < 1. || mod(P.x, 80.) < 3. || P.y > top - 2. && P.y < top || P.y > 4. && P.y < 6. ? 1. : 0.; return mix(a, .4, soft); }
  if (k == 32) { float a = mod(P.x, 5.) < 3. && P.y < top - abs(mod(P.x, 5.) - 1.) * 2. || abs(P.y - top + 12.) < 1.5 || abs(P.y - 10.) < 1.5 ? 1. : 0.; return mix(a, .62, soft); }
  if (k == 19) { float a = mod(P.x, 4.) < 1. || mod(P.y, 4.) < 1. || mod(P.x, 96.) < 3. ? 1. : 0.; return mix(a, .45, soft); }
  if (k == 26) { float a = P.y > top - 11. && mod(P.y - top + 11., 5.) != 4. || mod(P.x, 64.) < 4. ? 1. : 0.; return mix(a, .6, soft); }
  return 1.;
}
`;
export const meshF = HEAD + AIR + WALLS + `
out vec4 colour;
vec3 brick(vec3 c, vec2 P, float fine) {
  float row = floor(P.y / 3.), s = P.x + mod(row, 2.) * 4.;
  vec3 b = c * (.86 + .26 * hash(vec2(floor(s / 8.), row)));
  return mix(c * .98, (mod(P.y, 3.) < 1. || mod(s, 8.) < 1.) ? mix(c, vec3(.72, .69, .63), .45) : b, fine);
}
// Glass set back from the wall: w is the opening (centre, half size), deep how far in. Returns false on bare wall.
bool opening(vec2 at, vec2 c, vec2 h, float deep, vec3 v, out vec2 in_, out float side) {
  vec2 q = at - c; if (abs(q.x) > h.x || abs(q.y) > h.y) return false;
  in_ = q + v.xy / max(v.z, .12) * deep; side = 0.;
  if (abs(in_.x) > h.x || abs(in_.y) > h.y) side = in_.y > h.y ? .45 : in_.y < -h.y ? 1.05 : .7;
  return true;
}
void main() {
  int k = what.x; float seed = float(what.z);
  vec3 N = normalize(nor), base = palette[what.y]; float d = distance(eye, pos), fp = max(length(fwidth(uv)), .0001), fine = 1. - smoothstep(.015, .06, fp), mid = 1. - smoothstep(.1, .3, fp);
  vec2 P = floor(uv * 32. + .001), p = fp < .04 ? (P + .5) / 32. : uv; float r = hash(P + seed);
  vec3 c = base, glow = vec3(0); float gloss = 0., alpha = 1.;
  bool gap = k == 17 || k == 19 || k == 26 || k == 32;
  if (gap) { alpha = fence(k, P, fp); if (alpha < .1) discard; if (dot(N, eye - pos) < 0.) N = -N; }
  if (k >= 1 && k <= 4 || k >= 9 && k <= 10) c = (what.y == 4 || what.y == 5 || what.y >= 7 && what.y <= 13 ) && k != 1 ? base * (.98 + .05 * r * fine) : brick(base, P, fine);
  if (k == 1) c = brick(base, P, fine);
  if (k == 2 || k == 3 || k == 4 || k == 5 || k == 6 || k == 7 || k == 9 || k == 10 || k == 11 || k == 30) {
    // The wall as the eye meets it: along, up and into the building
    vec3 along = normalize(cross(vec3(0, 1, 0), N)), view = normalize(pos - eye);
    vec3 v = vec3(dot(view, along), view.y, max(-dot(view, N), .02));
    float dir = dFdx(uv.x) * dot(dFdx(pos), along) + dFdy(uv.x) * dot(dFdy(pos), along); v.x *= dir < 0. ? -1. : 1.;
    bool shop = k == 9 || k == 10; bool house = k == 2 || k == 3 || k == 9; float ground = shop ? 3.5 : 0.;
    float want = k == 11 ? 99. : k == 7 ? 3.7 : house ? 3.05 : 3.05, storeys = max(1., floor((size.y - ground) / want + .35)), tall = (size.y - ground) / storeys;
    float bay = k == 6 ? 1.5 : k == 7 ? 1.6 : k == 11 ? 4.2 : k == 30 ? 3. : house ? 2.5 : 3.3, bays = max(1., floor(size.x / bay + .3)); bay = size.x / bays;
    float i = floor(uv.x / bay), j = floor((uv.y - ground) / tall); vec2 at = vec2(p.x - (i + .5) * bay, p.y - ground - j * tall);
    float who = hash(vec2(i + seed * 3., j + seed)), who2 = hash(vec2(i + seed, 7.)); vec2 q; float side = 0., hit = 0.; vec2 h = vec2(.5, .7), o = vec2(0., 1.6); float deep = .125; bool door = false, balcony = false;
    if (uv.y < 0. || j >= storeys) hit = -1.;
    else if (shop && uv.y < ground) {                  // shop windows with a stall riser, a fascia above and pillars between
      float unit = max(1., floor(size.x / 4.2)); float ub = size.x / unit; float ui = floor(uv.x / ub); at = vec2(p.x - (ui + .5) * ub, p.y);
      hit = -1.; c = palette[5] * .92;
      if (abs(at.x) > ub * .5 - .16) c = palette[4] * .85; else if (p.y > 2.62 && p.y < 3.42) c = palette[int(9. + floor(hash(vec2(ui, seed)) * 5.))] * .7; else if (p.y < .42) c = palette[9] * 1.2;
      else if (p.y < 2.62 && opening(at, vec2(0., 1.52), vec2(ub * .5 - .16, 1.1), .1875, v, q, side)) {
        float bar = min(abs(q.x), abs(abs(q.x) - ub * .25)); c = side > 0. ? palette[9] * 1.6 * side : bar < .035 || q.y > .72 && q.y < .78 ? palette[9] * 1.3 : vec3(.13, .16, .18) + .16 * hash(floor(q * 3.) + seed + ui) * mid; gloss = side > 0. ? 0. : .5;
        if (side == 0.) glow = vec3(1., .82, .55) * (.45 + .5 * hash(floor(q * 3.) + seed)) * step(.25, hash(vec2(ui + 3., seed)));
      }
    } else if (k == 6) {                               // curtain wall
      hit = -1.; bool line = abs(at.x) > bay * .5 - .035 || at.y < .1; bool band = at.y < .75; c = line ? base * .55 + .2 : band ? base * .7 : base * .45 + .1 * who; gloss = line ? 0. : band ? .35 : .6; if (!line && !band) glow = vec3(.95, .9, .75) * step(.72, who);
      if (fp > .25) { c = mix(c, base * .55, smoothstep(.25, .9, fp)); }
    } else if (k == 7) {                               // office bands
      h = vec2(bay * .5 - .03, .72); o.y = 1.75; hit = 1.;
    } else if (k == 11) {                              // church windows
      c = base * (.86 + .1 * r * fine); float row = floor(P.y / 9.), sx = P.x + mod(row, 2.) * 9.; if (fine > .1 && (mod(P.y, 9.) < 1. || mod(sx, 18.) < 1.)) c *= .85;
      h = vec2(.55, 1.7); o.y = min(3.4, tall * .5); hit = tall > 5. && size.x > 3. ? 1. : -1.; if (abs(at.x) * 1.4 + at.y > o.y + 1.95) hit = -1.;
    } else {
      if (house) { h = vec2(min(.52, bay * .32), .78); o.y = 1.72; }
      else { h = vec2(min(k == 30 ? .95 : .85, bay * .34), k == 30 ? 1.15 : .72); o.y = k == 30 ? 1.35 : 1.62; }
      if (k == 3 && j == 0. && i == floor(hash(vec2(seed, 2.)) * bays) ) { door = true; h = vec2(.46, 1.28); o.y = 1.28; deep = .25; }
      if (!house && k != 5 && size.y > 9. && bays > 1. && hash(vec2(i, seed)) < .36 && j > 0.) { balcony = true; h = vec2(bay * .5 - .12, tall * .5 - .12); o.y = tall * .5 + .02; deep = 1.1; }
      if (size.x < 1.3) hit = -1.; else hit = 1.;
      if (k == 30) { float g = min(abs(at.x) - bay * .5 + .03, 0.); if (fine > .1 && (abs(at.x) > bay * .5 - .02 || at.y < .035)) c = base * .72; else c = base * (.97 + .05 * hash(vec2(i, j) + seed)); if (who2 < .3 && abs(at.x) > bay * .36) c = palette[int(hash(vec2(seed, 5.)) * 3.) == 0 ? 14 : 12] * .9; }
    }
    if (hit > 0.) {
      vec3 wall = c;
      if (opening(at, o, h, deep, v, q, side)) {
        q = fp < .04 ? (floor(q * 32.) + .5) / 32. : q;
        vec3 frame = house || k == 11 ? vec3(.92, .91, .87) : hash(vec2(seed, 1.)) < .5 ? vec3(.24, .26, .29) : vec3(.88);
        vec3 pane = vec3(.15, .19, .22) + .05 * who; float edge = min(h.x - abs(q.x), h.y - abs(q.y));
        if (side > 0.) c = wall * side;
        else if (door) { vec3 dc = palette[int(20. + hash(vec2(seed, 4.)) * 14.)]; c = q.y > .82 ? pane : q.y > .76 ? frame : (abs(abs(q.x) - .2) < .11 && abs(abs(q.y + .25) - .42) < .3) ? dc * .8 : dc; if (abs(q.x + .34) < .035 && abs(q.y + .2) < .04) c = vec3(.8, .68, .3); if (edge < .05) c = frame; gloss = q.y > .82 ? .4 : .05; if (q.y > .82) glow = vec3(1., .75, .4) * .8; }
        else if (balcony) {                            // a recessed balcony: rail, then glass doors at the back
          vec2 f = at - o; if (f.y < -h.y + 1.05 && (f.y > -h.y + .98 || mod(floor(p.x * 32.), 4.) < 1. && fp < .06 || fp >= .06 && hash(P) < .3)) c = frame * .5; else { c = abs(q.x) < h.x * .72 && q.y < h.y - .35 ? (abs(q.x) < .03 || abs(abs(q.x) - h.x * .72) < .04 ? frame * .8 : pane) : wall * .62; gloss = .15; if (abs(q.x) < h.x * .72 && q.y < h.y - .35) glow = vec3(1., .8, .5) * step(.55, who); }
          if (f.y < -h.y + .1) c = vec3(.7);
        } else {
          float bar = house ? min(abs(q.y), k == 11 ? abs(abs(q.x) - .18) : 1.) : k == 7 ? 1. : abs(q.x - (who2 < .5 ? 0. : h.x * .3)); bool fr = edge < (house ? .07 : .055) || bar < .03;
          float dressing = hash(vec2(i + seed, j + 9.)); vec3 cloth = mix(vec3(.82, .79, .72), vec3(.62, .55, .5), hash(vec2(i, j + seed)));
          c = fr ? frame : pane; gloss = fr ? 0. : .5;
          if (!fr && k != 11 && dressing < .45 && abs(q.x) > h.x * (.35 + dressing)) { c = cloth * (.75 + .15 * mod(floor(q.x * 32.), 3.) * .5); gloss = .15; }
          else if (!fr && k != 11 && dressing > .8 && q.y > h.y * (1.8 * dressing - 1.5)) { c = cloth * (mod(floor(q.y * 32.), 3.) < 1. ? .8 : 1.); gloss = .12; }
          if (!fr) glow = mix(vec3(1., .72, .36), vec3(.95, .9, .75), dressing) * step(k == 7 ? .7 : .52, who) * (k == 11 ? .5 : 1.);
        }
        float far = smoothstep(.3, 1.1, fp); c = mix(c, wall * .62, far); gloss *= 1. - far; glow *= mix(1., .45, far);
      } else if (house && k != 11 && mid > .1) {       // stone lintel and sill
        vec2 f = at - o; if (abs(f.x) < h.x + .1 && (f.y > h.y && f.y < h.y + .2 || !door && f.y < -h.y && f.y > -h.y - .1)) c = mix(c, vec3(.83, .8, .72), mid);
      } else if (k == 4 && at.y < .1 && storeys > 3.) c = mix(c, vec3(.75, .73, .69), .7 * mid);
    }
    if (uv.y < .35 && uv.y > -.0 && !shop && k != 6) c *= .82;
  }
  else if (k == 8) { float s = mod(P.x, 8.); c = base * (s < 1. ? .78 : s < 3. ? 1.08 : .98); c = mix(base, c, fine); if (uv.y < 1.) c *= .75; }
  else if (k == 12 || k == 13) { float row = floor(P.y / 6.), s = P.x + mod(row, 2.) * 4.; c = base * mix(1., (mod(P.y, 6.) < 1. ? .7 : mod(s, 8.) < 1. ? .82 : .9 + .22 * hash(vec2(floor(s / 8.), row) + seed)), fine); }
  else if (k == 14) c = base * (.93 + .1 * r * fine) * (mod(uv.x, 6.) < .04 ? .9 : 1.);
  else if (k == 15) c = base * (.8 + .4 * r * fine + .1 * hash(floor(uv)));
  else if (k == 16) c = base * mix(1., mod(P.x, 16.) < 2. ? .82 : 1., fine);
  else if (k == 18) c = base * mix(1., mod(P.x, 5.) < 1. ? .62 : .9 + .2 * hash(vec2(floor(P.x / 5.), 1.)), fine);
  else if (k == 20) c = base * (mod(P.x, 77.) < 1. ? .75 : .96 + .05 * r * fine);
  else if (k == 21) c = base * (.65 + .7 * hash(floor(P / 2.)) * mix(.6, 1., fine));
  else if (k == 22) {                                  // a road on a bridge: along, across
    float w = size.x, x = uv.y, lanes = max(2., floor(w / 3.4)), l = w / lanes; c = vec3(.29, .3, .325) * (.95 + (r > .93 ? .28 : r * .12) * fine);
    float e = min(x, w - x); if (e < .5) c = vec3(.68, .67, .64); else if (e > .72 && e < .82) c = vec3(.87, .86, .82) ; else { float m = abs(mod(x + l * .5, l) - l * .5); if (m < .055 && e > 1.4 && mod(uv.x, 6.) < 2.) c = vec3(.9, .89, .85); }
  } else if (k == 23) { float x = abs(uv.y - size.x * .5); c = vec3(.5, .47, .43) * (.8 + .4 * hash(floor(P / 2.))); if (x < 1.25 && mod(uv.x, .65) < .25) c = vec3(.4, .33, .27); if (abs(x - .72) < .05) c = vec3(.78, .8, .84); }
  else if (k == 24) c = vec3(.7, .67, .62) * (mod(P.x, 20.) < 1. || mod(P.y, 14.) < 1. ? .85 : .96 + .06 * r);
  else if (k == 32 + 0) c = base;
  else if (k == 31) c = vec3(.23, .44, .64) * (.97 + .06 * r);
  else if (k == 27) { float a = texelFetch(names, ivec2(uv * 32.), 0).r; if (a < .5) discard; c = vec3(.96, .95, .9); glow = vec3(.8, .78, .7); }
  else if (k == 28) { c = mod(P.x, 48.) < 2. || mod(P.y, 64.) < 2. ? vec3(.8) : base * .6; gloss = .5; }
  else if (k == 25) c = base * (mod(uv.x, 3.) < .04 || mod(uv.y, 3.) < .04 ? .85 : .96 + .06 * r * fine);
  else if (k == 0 || k == 29) c = base * (.97 + .05 * r * fine);
  c = lin(c);
  vec3 at = pos; float lit = sunlight(at, N);
  float up = N.y > .5 ? 1. : N.y < -.5 ? .42 : .7 + .1 * N.x;
  vec3 light = sunCol * lit + airCol * up;
  if (night > .1) light += vec3(1.1, .68, .32) * night * .5 * (1. - smoothstep(0., 7., uv.y)) * (N.y < .5 && k < 13 ? 1. : 0.);
  c *= light;
  if (gloss > 0.) { vec3 v = reflect(normalize(pos - eye), N); float f = gloss * (.35 + .65 * pow(1. - abs(dot(normalize(pos - eye), N)), 3.)); c = mix(c, skyAt(max(v.y, .06)) * (v.y < 0. ? .55 : .9), f); }
  c = mix(c, glow, night * step(.01, glow.r + glow.g) * min(1., max(glow.r, glow.g) + .2) * .9);
  colour = vec4(show(haze(c, pos)), alpha);
}`;

// ---------------------------------------------------------------- street furniture and trees
export const thingV = HEAD + `
layout(location=0) in vec3 v; layout(location=1) in vec4 n; layout(location=2) in vec4 c; layout(location=3) in ivec3 p; layout(location=4) in uvec2 k; layout(location=5) in uvec2 r;
uniform mat4 view; uniform vec3 origin; uniform float rise;
out vec3 pos, nor, loc; out vec3 tint; flat out int kind;
void main() {
  float a = float(r.x) / 65535. * 6.2831853, s = float(r.y) / 256., S = sin(a), C = cos(a);
  loc = v; vec3 q = v * s; pos = origin + vec3(p) / 32. + vec3(q.x * C + q.z * S, q.y, -q.x * S + q.z * C); pos.y -= rise;
  nor = vec3(n.x * C + n.z * S, n.y, -n.x * S + n.z * C); kind = int(n.w * 127. + .5); tint = c.rgb;
  if (kind == 2) tint *= vec3(.9 + .12 * float(k.y & 1u), .94 + .07 * float(k.y >> 1u & 1u), .9);
  gl_Position = view * vec4(pos, 1);
}`;
export const thingF = HEAD + AIR + `
in vec3 pos, nor, loc; in vec3 tint; flat in int kind; out vec4 colour;
void main() {
  vec3 N = normalize(nor), P = floor(loc * 32. - N * .01), c = lin(tint); float fp = length(fwidth(loc)), fine = 1. - smoothstep(.02, .08, fp);
  float r = hash(P.xy + P.z * 17.), lit = sunlight(pos, N), a = 1.;
  if (kind == 2) { vec3 Q = floor(loc * 32. / 3. - N * .01); float q = hash(Q.xy + Q.z * 31.); c *= mix(1., q > .75 ? 1.55 : q > .35 ? 1. : .6, 1. - smoothstep(.06, .25, fp)); lit *= .85; } else c *= 1. + (r * .1 - .05) * fine;
  vec3 light = sunCol * lit + airCol * (N.y > .5 ? 1. : N.y < -.5 ? .4 : .72); c *= light;
  if (kind == 1) c = mix(c, lin(tint) * 1.25, max(night, .25));
  if (kind == 3) { vec3 v = reflect(normalize(pos - eye), N); c = skyAt(max(v.y, .1)); a = .35; }
  colour = vec4(show(haze(c, pos)), a);
}`;

export const skyV = `#version 300 es
out vec2 p; void main() { p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(p, 1, 1); }`;
export const skyF = HEAD + HASH + `
uniform vec3 sky[4], eye, sunDir, sunCol; uniform float night, time; uniform mat3 turn; uniform vec2 lens; in vec2 p; out vec4 colour;
vec3 skyAt(float h) { h = max(h, 0.); return h < .12 ? mix(sky[0], sky[1], h / .12) : h < .4 ? mix(sky[1], sky[2], (h - .12) / .28) : mix(sky[2], sky[3], min((h - .4) / .6, 1.)); }
void main() {
  vec3 v = normalize(turn * vec3(p * lens, -1)), c = skyAt(v.y); float s = dot(v, sunDir);
  c += (night > .9 ? vec3(.8, .85, 1.) : sunCol) * (step(night > .9 ? .9994 : .9988, s) * .9 + pow(max(s, 0.), 60.) * .12 * (1. - night * .6));
  if (night > .9 && v.y > .02) { vec2 g = vec2(atan(v.x, -v.z), asin(v.y)) * 110., id = floor(g), o = abs(fract(g) - .5); float h = hash(id); if (h > .985 && max(o.x, o.y) < .09 + h * .04) c += vec3(.8, .85, 1.) * hash(id + 9.) * smoothstep(.02, .3, v.y); }
  if (v.y > .03) { vec2 w = floor((eye.xz + v.xz * (700. - eye.y) / v.y) / 34. + vec2(time * .04, 0.)); float n = hash(floor(w / 7.)) * .5 + hash(floor(w / 3.)) * .38 + hash(w) * .12, k = step(.66, n) * smoothstep(.03, .16, v.y); c = mix(c, night > .9 ? sky[0] * 1.3 : mix(vec3(1), sunCol / 1.7, night), k * .62); }
  colour = vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)), 1);
}`;
export const depthF = HEAD + `void main() {}`;
export const depthMeshF = HEAD + WALLS + `void main() { int k = what.x; if (k == 27 || (k == 17 || k == 19 || k == 26 || k == 32) && fence(k, floor(uv * 32.), .01) < .5) discard; }`;
