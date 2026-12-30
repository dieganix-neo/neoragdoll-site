// Everything the graphics card runs. Colours are light, not screen colours, until `finish` turns them into a picture.
export const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
`;
export const FRAME = `
layout(std140) uniform Frame { mat4 view, sunA, sunB; vec4 eye4, sun4, sunCol4, amb4, zen4, hor4, glow4, land, drift, lens, disc, moon; };
#define eye eye4.xyz
#define time eye4.w
#define sunDir sun4.xyz
#define night sun4.w
#define sunCol sunCol4.rgb
#define amb amb4.rgb
#define cover amb4.w
#define base zen4.w
#define haze hor4.w
uniform sampler2D noise;
`;
export const SKY = `
vec3 skyAt(vec3 v) {
  float h = max(v.y, 0.), s = max(dot(v, disc.xyz), 0.), low = exp(-h * 5.5);
  vec3 c = mix(zen4.rgb, hor4.rgb, low * .85 + .15 * exp(-h * 1.6));
  return c + glow4.rgb * (.5 * pow(s, 6.) * (.25 + low) + .9 * pow(s, 90.));
}
vec3 air(vec3 c, vec3 p) {
  vec3 v = p - eye; float d = length(v); v /= d;
  float thin = exp(-max(p.y + eye.y, 0.) / 2600.), k = 1. - exp(-d * haze * (.45 + .55 * thin));
  return mix(c, skyAt(vec3(v.x, max(v.y, 0.) * .6 + .015, v.z)) * .96, k);
}
`;
export const LIGHT = SKY + `
uniform sampler2DShadow shadeA, shadeB; uniform sampler2D sunmap;
float cloudShade(vec3 p) { if (cover > .99) return 1.; vec2 q = p.xz + sunDir.xz / max(sunDir.y, .2) * max(base - p.y, 0.) - drift.xy; return 1. - .62 * smoothstep(cover, cover + .13, textureLod(noise, q / 14000., 0.).b); }
float sunlight(vec3 p, vec3 n) {
  float l = 1.;
  if (land.w > 0.) { float h = textureLod(sunmap, (p.xz - land.xy) / land.z, 0.).r; l = smoothstep(-5., 5., p.y - h + 1.5); if (l <= 0.) return 0.; }
#if SHADE > 0
  vec4 a = sunA * vec4(p + n * .07, 1); vec3 s = a.xyz * .5 + .5;
  if (all(greaterThan(s.xy, vec2(.01))) && all(lessThan(s.xy, vec2(.99)))) {
    float e = 1. / float(textureSize(shadeA, 0).x), z = s.z - .00002;
#if SHADE > 1
    l *= .25 * (texture(shadeA, vec3(s.xy + e * vec2(-.7, -.3), z)) + texture(shadeA, vec3(s.xy + e * vec2(.7, .3), z)) + texture(shadeA, vec3(s.xy + e * vec2(-.3, .7), z)) + texture(shadeA, vec3(s.xy + e * vec2(.3, -.7), z)));
#else
    l *= texture(shadeA, vec3(s.xy, z));
#endif
  } else { a = sunB * vec4(p + n * .6, 1); s = a.xyz * .5 + .5; vec2 o = abs(s.xy - .5); float edge = smoothstep(.42, .495, max(o.x, o.y)); if (edge < 1.) l *= mix(texture(shadeB, vec3(s.xy, s.z - .00012)), 1., edge); }
#endif
  return l * cloudShade(p);
}
vec3 around(vec3 n) { return amb * (.62 + .38 * n.y) + vec3(.10, .09, .06) * sunCol * max(sunDir.y, 0.) * (.5 - .5 * n.y) * .9; }
`;
export const HASH = `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
`;

// The fields of a farm: what grows at p, and how far its edge is. dress.js does the same sum for its hedges.
export const FARM = `
float farm(vec2 p, out vec2 best) {
  vec2 w = p + vec2(textureLod(noise, p / 5200., 0.).b, textureLod(noise, p.yx / 5200. + .4, 0.).b) * 420., id = floor(w / 230.); best = vec2(0); float m1 = 9., m2 = 9.;
  for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) { vec2 o = id + vec2(i, j), k = o + .5 + (hash2(o) - .5) * .72 - w / 230.; float r = max(abs(k.x * .9 + k.y * .3), abs(k.y * .9 - k.x * .3)); if (r < m1) { m2 = m1; m1 = r; best = o; } else m2 = min(m2, r); }
  return m2 - m1;
}
vec3 crop(float kind) { return kind < .3 ? vec3(.33, .245, .095) : kind < .5 ? vec3(.075, .13, .03) : kind < .66 ? vec3(.145, .175, .055) : kind < .8 ? vec3(.135, .09, .055) : kind < .94 ? vec3(.21, .21, .07) : vec3(.20, .15, .27); }
vec3 meadow(float c, float b) { return mix(vec3(.062, .098, .026), vec3(.125, .145, .048), clamp(c * 1.5 - .25 + (b - .5) * .6, 0., 1.)); }
`;
// ---------------------------------------------------------------- land and sea
export const landV = HEAD + FRAME + `
layout(location=0) in vec3 g; uniform vec4 chunk; uniform sampler2D heights; uniform float cell; out vec3 pos;
void main() {
  vec2 w = chunk.xy + g.xy * chunk.z; ivec2 m = textureSize(heights, 0) - 1; float h = texelFetch(heights, clamp(ivec2(floor((w - land.xy) / cell + .5)), ivec2(0), m), 0).r;
  pos = vec3(w.x, max(h, 0.), w.y); gl_Position = view * vec4(pos.x, pos.y - g.z * chunk.w, pos.z, 1);
}`;
export const landF = HEAD + FRAME + LIGHT + HASH + FARM + `
in vec3 pos; out vec4 colour;
uniform sampler2D heights, normals, uses, digits, sides; uniform float cell; uniform vec4 stripA[8], stripB[8]; uniform int strips;
const float D = 6.2831853;
vec3 sea(vec3 p, float h, float lit) {
  vec3 v = p - eye; float d = length(v); v /= d; float near = exp(-d / 900.), mid = exp(-d / 5000.);
  vec2 a = texture(noise, p.xz / 61. + time * vec2(.011, .006)).rg - .5, b = texture(noise, p.zx / 173. - time * vec2(.005, .008)).rg - .5, c = texture(noise, p.xz / 1310. + time * .0016).rg - .5;
  vec2 s = a * .5 * near + b * .42 * mid + c * .22; vec3 n = normalize(vec3(s.x, 1, s.y));
  float f = .02 + .98 * pow(1. - max(-dot(v, normalize(vec3(s.x * .6, 1, s.y * .6))), 0.), 5.); vec3 r = reflect(v, n); r.y = abs(r.y);
  float deep = clamp(-h / 14., 0., 1.); vec3 body = mix(vec3(.10, .34, .30), vec3(.012, .06, .10), sqrt(deep));
  vec3 q = body * (sunCol * max(sunDir.y, 0.) * lit * .55 + amb * .9);
  q = mix(q, skyAt(r) * .9, f);
  float rough = mix(.006, .0012, near), g = max(dot(r, sunDir), 0.); q += sunCol * lit * (pow(g, mix(260., 900., near)) * 9. + pow(g, 40.) * .22) * (.15 + f);
  float shore = smoothstep(-1.5, -.05, h), wave = texture(noise, p.xz / 47. + vec2(0, time * .012)).b; q = mix(q, vec3(.85) * (sunCol * lit * .3 + amb), smoothstep(.62, .75, shore * .55 + wave * .6 * step(.02, shore)) * .8);
#if DETAIL > 0
  // Waves that roll in at the beach, and white tops further out
  if (h > -5.) { float w2 = texture(noise, p.xz / 90.).b, roll = sin(h * 3.1 - time * .9 + w2 * 9.), lace = texture(noise, p.xz / 5.3 + time * .01).b; q = mix(q, vec3(.9) * (sunCol * lit * .3 + amb), smoothstep(.8, .98, roll) * smoothstep(-5., -1., h) * smoothstep(.36, .56, lace) * .85 * exp(-d / 5200.)); }
  else { float far_ = exp(-d / 2600.), k = texture(noise, p.xz / 19. - time * vec2(.018, .01)).b * .6 + texture(noise, p.zx / 143. + time * .004).b * .5; q = mix(q, vec3(.9) * (sunCol * lit * .3 + amb), smoothstep(.71, .84, k) * far_ * .5); }
#endif
  return q;
}
void main() {
  vec2 at = (pos.xz - land.xy) / land.z + .5 * cell / land.z; vec2 d2 = abs(at - .5); bool out_ = max(d2.x, d2.y) > .5;
  float h = out_ ? -60. : texture(heights, at).r, d = distance(eye, pos);
  if (h < 0.) { float l = land.w > 0. ? sunlight(pos, vec3(0, 1, 0)) : cloudShade(pos); colour = vec4(air(sea(pos, h, l), pos), 1); return; }
  vec4 nt = texture(normals, at), use = texture(uses, at);
  vec3 n = vec3(nt.xy * 2. - 1., 0); n = vec3(n.x, sqrt(max(1. - dot(n.xy, n.xy), .02)), n.y); float steep = 1. - n.y;
  vec4 a = texture(noise, pos.xz / 23.), b = texture(noise, pos.xz / 197.), c = texture(noise, pos.zx / 1730.), e = texture(noise, pos.xz / 3.7);
  {                                                      // cliffs are painted from the side, or their pattern would stretch
    float k = smoothstep(.16, .30, steep), w = smoothstep(-.12, .12, abs(n.x) - abs(n.z)); vec4 sa = mix(texture(noise, pos.xy / vec2(34., 52.)), texture(noise, pos.zy / vec2(34., 52.)), w), sb = mix(texture(noise, pos.xy / vec2(240., 310.)), texture(noise, pos.zy / vec2(240., 310.)), w);
    a = mix(a, sa, k); b = mix(b, sb, k);
  }
  float near = exp(-d / 160.), mid = exp(-d / 1400.);
  // Meadow, then farms, woods, sand, rock, snow
  vec3 q = meadow(c.b, b.b); q *= .8 + .4 * mix(.5, a.b, mid) + (e.b - .5) * .5 * near;
  float rough = .35;
#if DETAIL > 0
  // Seen from near: tufts, bare earth, stones. g1 to g3 are finer and finer grain
  float close = exp(-d / 45.), fair = exp(-d / 420.); vec4 g1 = texture(noise, mat2(.82, .57, -.57, .82) * pos.xz / 11.3 + .3), g2 = texture(noise, pos.zx / 1.3), g3 = texture(noise, pos.xz / .41), m = texture(noise, pos.zx / 71. + .7);
  vec3 soil = mix(vec3(.145, .098, .058), vec3(.215, .16, .098), g1.b) * (.72 + .5 * mix(.5, g2.b, fair)), pebble = mix(soil, vec3(.33, .31, .28), smoothstep(.62, .7, g3.b) * close);
  float bare = smoothstep(.64, .74, m.b * .72 + g1.b * .3 + (g2.b - .5) * .22 * fair + steep * .5);
  q *= 1. + ((g1.b - .5) * .55 + (g2.b - .5) * .6 * fair + (g3.b - .5) * .55 * close); q = mix(q, q * vec3(1.5, 1.25, .8), smoothstep(.56, .74, b.b + (g1.b - .5) * .4) * .55); q = mix(q, vec3(.036, .072, .018), smoothstep(.62, .74, g1.a * .0 + a.b * .6 + m.b * .45) * .4);
  q = mix(q, pebble, bare * .85);
#endif
  if (use.a > .02) {
    vec2 best; float gap = farm(pos.xz, best), kind = hash(best), turn = hash(best + 7.) * 3.14, line = dot(pos.xz, vec2(cos(turn), sin(turn)));
    vec3 f = crop(kind);
    f *= .85 + .3 * hash(best + 3.); float rows = .5 + .5 * sin(line * (kind < .3 ? 1.05 : 2.1)); f *= 1. - .3 * rows * exp(-d / (kind < .3 ? 420. : 210.)); f *= .85 + .3 * b.b; f += (e.b - .5) * .1 * near;
    float hedge = smoothstep(.05, .028, gap);
#if DETAIL > 0
    { float lane = abs(fract(line / 26.) - .5) * 26., tram = smoothstep(1.35, 1.1, lane) * smoothstep(.6, .85, lane); f = mix(f, vec3(.13, .088, .05) * (.7 + .6 * e.b), max(tram * .75 * exp(-d / 700.), kind > .66 && kind < .8 ? .5 : 0.)); f *= 1. + (e.b - .5) * .7 * near; f = mix(f, vec3(.17, .125, .075) * (.75 + .5 * a.b), smoothstep(.085, .055, gap) * .75); hedge *= .75; }
#endif
    f = mix(f, vec3(.035, .065, .018), hedge * .85); q = mix(q, f, smoothstep(.35, .6, use.a));
  }
  float wood = smoothstep(.12, .6, use.g + (a.b - .5) * .35); vec3 leaf = mix(vec3(.022, .05, .014), vec3(.05, .095, .025), smoothstep(.3, .75, b.b)) * (.55 + .95 * mix(.5, a.b, mid));
#if DETAIL > 0
  leaf = mix(leaf, mix(vec3(.088, .062, .034), vec3(.05, .07, .022), smoothstep(.42, .62, g1.b)) * (.6 + .8 * mix(.5, g2.b, fair)) * (1. + (g3.b - .5) * .9 * close), exp(-d / 380.) * .9);
#endif
  q = mix(q, leaf, wood * .92);
  float sand = 1. - smoothstep(2.4, 4.2, h + (b.b - .5) * 2.);
  vec3 beach = vec3(.52, .43, .28) * (.8 + .3 * a.b);
#if DETAIL > 0
  { float wet = 1. - smoothstep(.35, 1.3, h + (g1.b - .5) * .8), ripple = sin(h * 34. + m.b * 40. + g1.b * 7.); beach *= 1. + ripple * .05 * fair + (g3.b - .5) * .35 * close + (g2.b - .5) * .18 * fair; beach = mix(beach, vec3(.12, .10, .055), smoothstep(.16, .05, abs(h - 1.55 + (g1.b - .5) * .7)) * smoothstep(.42, .6, g2.b) * fair * .8); beach = mix(beach, vec3(.36, .35, .33) * (.6 + .8 * g3.r), smoothstep(.69, .74, g2.b) * fair * .8); beach = mix(beach, vec3(.245, .195, .125), wet * .85); }
#endif
  q = mix(q, beach, sand);
  {
    float rock = smoothstep(.17, .30, steep + (a.b - .5) * .09 + (b.b - .5) * .08); vec3 stone = mix(vec3(.17, .155, .14), vec3(.30, .28, .25), b.b) * (.62 + .30 * smoothstep(.3, .7, a.b) + .22 * smoothstep(.45, .55, fract((h + dot(pos.xz, vec2(.11, .07))) / 46. + b.b * 1.3 + c.b * 2.4)) + .5 * (c.b - .5));
#if DETAIL > 0
    { vec4 s1 = mix(texture(noise, pos.xz / 7.), mix(texture(noise, pos.xy / vec2(7., 4.6)), texture(noise, pos.zy / vec2(7., 4.6)), smoothstep(-.12, .12, abs(n.x) - abs(n.z))), smoothstep(.12, .3, steep)); float layer = fract(h / 9.5 + b.b * 2.2 + s1.b * .35), crack = smoothstep(.055, .0, abs(s1.b - .5)) * fair + smoothstep(.03, 0., abs(a.b - .5)) * mid * .7;
      stone *= (.86 + .2 * smoothstep(.0, .2, layer) * smoothstep(1., .75, layer)) * (1. + (s1.b - .5) * .8 * mix(.35, 1., fair)); stone = mix(stone, stone * vec3(1.22, .98, .74), smoothstep(.52, .7, c.b + (a.b - .5) * .3) * .6); stone *= 1. - crack * .55; stone = mix(stone, vec3(.085, .105, .034), smoothstep(.55, .68, b.b + (s1.b - .5) * .5) * smoothstep(620., 300., h) * smoothstep(.62, .3, steep) * .7);
      float scree = smoothstep(.10, .17, steep + (g1.b - .5) * .1) * (1. - rock) * smoothstep(90., 190., h); q = mix(q, mix(soil, vec3(.26, .24, .215) * (.55 + .9 * mix(.5, g2.b, fair)), .65), scree * .8); }
#endif
    q = mix(q, stone, rock);
    float cold = 330. * smoothstep(4500., 2500., distance(pos.xz, vec2(-10700., -11100.))), snow = smoothstep(640., 800., h + cold + (b.b - .5) * 190. + n.z * -120.) * (1. - smoothstep(.27, .42, steep + (a.b - .5) * .1)); q = mix(q, vec3(.83, .87, .94), snow); rough = mix(rough, .7, snow);
#if DETAIL > 0
    q *= 1. + snow * ((g1.b - .5) * .10 + (g2.b - .5) * .08 * fair); q += snow * step(.965, hash(floor(pos.xz * 9.))) * close * .5 * sunCol * .2;
#endif
    if (h > 560. && distance(pos.xz, vec2(9300, -8600)) < 700.) q = mix(q, vec3(.09, .06, .05), smoothstep(560., 330., distance(pos.xz, vec2(9300, -8600))));
  }
  vec3 bump = vec3(a.r - .5, 0, a.g - .5) * mid * (.35 + 1.1 * wood) * (1. - min(steep * 2.5, .8)) + vec3(e.r - .5, 0, e.g - .5) * near * .5 + vec3(b.r - .5, 0, b.g - .5) * .3 * (wood + steep) + vec3(c.r - .5, 0, c.g - .5) * steep * 1.2;
#if DETAIL > 0
  bump += (vec3(g1.r - .5, 0, g1.g - .5) * .34 * fair + vec3(g2.g - .5, 0, g2.r - .5) * .9 * exp(-d / 110.) + vec3(g3.r - .5, 0, g3.g - .5) * .8 * close) * (1. - sand * .55);
#endif
  vec3 glow = vec3(0); float gloss = 0., flat_ = 0.;
  // Streets: square blocks of 120 metres
  if (use.b > .02) {
    float t = smoothstep(.45, .55, use.b); vec2 B = vec2(120.), u = pos.xz, g = abs(mod(u + B * .5, B) - B * .5); float r = min(g.x, g.y), w = 9.;
    vec2 cellId = floor(u / B); float park = step(.86, hash(cellId + 4.)); vec3 lot = mix(vec3(.21, .205, .195) * (.85 + .3 * a.b), vec3(.08, .15, .03) * (.8 + .5 * a.b), park);
    float suburb = smoothstep(1330., 1390., distance(u, vec2(3000., -300.))) * (1. - park); vec3 lawn = vec3(.082, .135, .034) * (.6 + .5 * a.b + .35 * e.b);
#if DETAIL > 0
    lawn = mix(lawn, soil, bare * .5) * (1. + (g2.b - .5) * .5 * fair + (g3.b - .5) * .5 * close);
#endif
    lot = mix(lot, lawn, suburb);
    float road = smoothstep(w + .3, w - .3, r), walk = smoothstep(w + 4., w + 3.6, r) * (1. - road); vec3 s = mix(lot, vec3(.27, .265, .25), walk * .8); vec3 tar = vec3(.062, .064, .068) * (.85 + .3 * a.b);
    float run = g.x < g.y ? g.y : g.x;
#if DETAIL > 0
    { float seam = min(abs(fract(run / 1.5) - .5), abs(fract((r - w) / 1.33) - .5)); s *= 1. - walk * (1. - smoothstep(.0, .05, seam)) * .35 * exp(-d / 90.); s = mix(s, vec3(.42, .41, .39), smoothstep(.22, .12, abs(r - w - .18)) * exp(-d / 300.) * .8 * step(14., run));
      tar *= 1. + (g2.b - .5) * .35 * fair; tar = mix(tar, vec3(.03), smoothstep(.016, .0, abs(g1.b - .5)) * exp(-d / 120.) * .6); tar = mix(tar, tar * 1.5, step(.72, hash(floor(vec2(run / 9., r / 4.)))) * .35);
      tar = mix(tar, vec3(.62), step(9.6, run) * step(run, 13.4) * step(.5, fract(r / 1.2)) * step(r, 8.6) * exp(-d / 600.)); tar = mix(tar, vec3(.55), step(14., run) * smoothstep(.12, .05, abs(r - 5.4)) * step(.55, fract(run / 6.2)) * exp(-d / 220.) * .7); tar = mix(tar, vec3(.6), step(14.4, run) * step(run, 14.9) * step(.2, r) * step(r, 5.) * exp(-d / 350.)); }
#endif
    float dash = step(r, .16) * step(14., run) * step(3., mod(run, 7.)) * exp(-d / 350.); tar = mix(tar, vec3(.6), dash); s = mix(s, tar, road); q = mix(q, s, t); bump *= 1. - t; flat_ = t * (1. - max(park, suburb) * step(w + 4., r));
    if (night > .02) { vec2 lp = mod(u, 30.) - 15.; float along = g.x < g.y ? lp.y : lp.x; glow += vec3(1., .55, .2) * t * night * (exp(-(along * along + pow(r - w, 2.)) / 60.) * .5 * smoothstep(26., 10., r) + .035); }
  }
  float road = use.r * 51.; if (road < 15.) road = abs(texture(sides, at).r * 255. - 127.5) / 2.5;
  if (road < 12.) { float w = smoothstep(5.8, 5.2, road); vec3 tar = vec3(.07, .072, .076) * (.85 + .3 * a.b); tar = mix(tar, vec3(.62), smoothstep(.22, .1, road) * exp(-d / 300.) * .8); tar = mix(tar, vec3(.62), smoothstep(.14, .06, abs(road - 4.7)) * exp(-d / 260.) * .8);
#if DETAIL > 0
    tar *= 1. + (g2.b - .5) * .4 * fair; tar *= 1. - .22 * exp(-pow((road - 2.6) / .8, 2.)); tar = mix(tar, vec3(.03), smoothstep(.014, .0, abs(g1.b - .5)) * exp(-d / 120.) * .55);
#endif
     q = mix(mix(q, vec3(.2, .17, .11), smoothstep(8., 6.4, road) * .7), tar, w); bump *= 1. - w; }
  // Runways
  for (int i = 0; i < 8; i++) {
    if (i >= strips) break; vec2 o = pos.xz - stripA[i].xy, f = stripA[i].zw; float l = dot(o, f), x = dot(o, vec2(-f.y, f.x)), L = stripB[i].x, W = stripB[i].y, al = abs(l), ax = abs(x); if (al > L + 200. || ax > W + 190.) continue;
    float aa = max(fwidth(x), .02), edge = L - al; bump *= .25;
    float mow = step(.5, fract(l / 24.)) * .12 + .92; if (ax < W + 60. && al < L + 100.) q = vec3(.072, .115, .032) * mow * (.8 + .4 * a.b);
    // taxiway and apron on the side of the buildings
    float apron = step(al, 170.) * smoothstep(W + 32., W + 32.5, x) * smoothstep(W + 112., W + 111.5, x), taxi = (smoothstep(7.5, 7.2, abs(al - 140.)) * step(W - 2., x) * step(x, W + 40.));
    vec3 con = vec3(.30, .295, .28) * (.88 + .2 * a.b); vec2 sl = abs(fract(vec2(l, x) / 8.) - .5); con *= 1. - .22 * smoothstep(.485, .495, max(sl.x, sl.y)) * exp(-d / 180.); q = mix(q, con, max(apron, taxi)); q = mix(q, vec3(.7, .5, .05), taxi * smoothstep(.16, .1, abs(al - 140.)) * exp(-d / 500.));
    float on = smoothstep(W + aa, W - aa, ax) * smoothstep(L + .5, L - .5, al);
    if (on > 0.) {
      vec3 tar = mix(vec3(.075, .077, .082), vec3(.10, .10, .102), b.b) * (.85 + .3 * a.b + (e.b - .5) * .5 * near + (texture(noise, pos.xz / .9).b - .5) * .5 * exp(-d / 40.)); tar *= 1. - .55 * exp(-pow((ax - 3.2) / 2.6, 2.)) * smoothstep(L * .95, L * .75, al) * smoothstep(L * .3, L * .6, al) * (.6 + .4 * texture(noise, vec2(x / 9., l / 700.)).b);
      float white = smoothstep(.45 + aa, .45 - aa, ax) * step(fract(l / 50.), .6) * step(80., edge);
      white = max(white, smoothstep(.45 + aa, .45 - aa, abs(ax - W + 1.4)));
      if (edge > 6. && edge < 34.) { float s = W / 6.5; white = max(white, smoothstep(.27, .23, abs(fract(ax / s) - .5)) * step(ax, W - 2.4) * step(s * .5, ax + s * .2)); }
      if (edge > 150. && edge < 195.) white = max(white, smoothstep(2., 1.9, abs(ax - W * .42)));
      if (edge > 270. && edge < 292. && L > 700.) white = max(white, smoothstep(1., .9, abs(ax - W * .42)));
      if (edge > 44. && edge < 66.) { float sgn = l > 0. ? -1. : 1., n_ = l > 0. ? stripB[i].w : stripB[i].z, xx = x * sgn; for (int k = 0; k < 2; k++) { float dg = k == 0 ? floor(n_ / 10.) : mod(n_, 10.); vec2 t = vec2((xx - (k == 0 ? -5.4 : .6)) / 4.8, (edge - 46.) / 18.); if (all(greaterThan(t, vec2(0))) && all(lessThan(t, vec2(1)))) white = max(white, textureLod(digits, vec2((dg + t.x) / 10., 1. - t.y), 0.).r); } }
      tar = mix(tar, vec3(.72), white * (.75 + .25 * a.b)); q = mix(q, tar, on); flat_ = max(flat_, on);
      if (night > .02) glow += vec3(1., .75, .45) * night * .16 * exp(-pow((ax - W) / 5., 2.)) * exp(-pow((fract(l / 60. + .5) - .5) * 60. / 6., 2.));
    }
    if (night > .02) glow += vec3(1., .72, .42) * night * apron * .13;
  }
  n = normalize(n - bump * (1. - flat_ * .8)); float lit = max(dot(n, sunDir), 0.); if (lit > 0.) lit *= sunlight(pos, vec3(0, 1, 0));
  vec3 shine = sunCol * lit; float ao = nt.z * 1.15 * (1. - wood * .25);
  q *= shine + around(n) * ao; q += glow * vec3(.5, .45, .4);
  if (flat_ > 0.) { vec3 v = normalize(pos - eye), r = reflect(v, vec3(0, 1, 0)); q += flat_ * .05 * pow(1. - max(-v.y, 0.), 4.) * skyAt(r) + flat_ * sunCol * lit * pow(max(dot(r, sunDir), 0.), 30.) * .06; }
  colour = vec4(air(q, pos), 1);
}`;
// How high the shadow of the hills reaches above each spot
export const hillsF = HEAD + `
uniform sampler2D heights; uniform vec4 land; uniform vec3 to; uniform float reach; in vec2 p; out vec4 colour;
void main() {
  vec2 at = p * .5 + .5, d = to.xz / max(length(to.xz), .0001); float k = to.y / max(length(to.xz), .0001), top = -99., t = 24.;
  for (int i = 0; i < 90; i++) { vec2 q = at + d * t / land.z; if (max(abs(q.x - .5), abs(q.y - .5)) > .5) break; top = max(top, textureLod(heights, q, 0.).r - t * k); t *= 1.065; t += 6.; if (t > reach || t * k > 1700.) break; }
  colour = vec4(top, 0, 0, 1);
}`;

// ---------------------------------------------------------------- the paint of the planes, by the number in PAINT (fleet.js). p and n are the plane's own: x right, y up, -z ahead
const LIVERY = `
uniform sampler2D marks;
float rbox(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
/** The name of a plane on both sides: at z, y, in a box of this size. */
float named(int id, vec3 p, vec2 at, vec2 size) { vec2 u = vec2((at.x - p.z) * sign(p.x), at.y - p.y) / size + .5; if (abs(u.x - .5) > .5 || abs(u.y - .5) > .5) return 0.; return texture(marks, vec2(u.x, (u.y + float(id)) / 16.)).r; }
vec4 gem(vec2 u) { return abs(u.x - .5) > .5 || abs(u.y - .5) > .5 ? vec4(0) : texture(marks, vec2(u.x * .25, .625 + u.y * .25)); }
float seam(float x, float w) { return smoothstep(.006 + w * 1.2, .002 + w * .2, abs(x)) * min(1., .009 / w); }
vec3 livery(int id, bool wing, vec3 p, vec3 n, inout float gloss, inout vec3 glow, inout vec3 N) {
  const vec3 WHITE = vec3(.76, .78, .81), RED = vec3(.68, .008, .014), INK = vec3(.010, .015, .045), GOLD = vec3(.83, .43, .012), PANE = vec3(.012, .022, .032);
  float w = max(length(vec2(fwidth(p.y), fwidth(p.z))), .0008), ax = abs(p.x), wx = max(fwidth(p.x), .0008) + w, big = id > 6 ? 1. : 0.; bool stand = abs(n.x) > .75; vec3 c = WHITE; vec4 t = texture(noise, (wing && !stand ? p.xz : p.zy) / (id > 6 ? 9. : 3.7) + float(id) * .13);
  #define ON(d) (1. - smoothstep(-w, w, d))
  #define ONX(d) (1. - smoothstep(-wx, wx, d))
  #define HOLE(d) if (d < 0.) gone = true; trim = min(trim, d);
  float trim = 9.;                                       // how far to the nearest window
  if (wing) {
    bool fin = stand && ax < 1.6 || id == 4 && stand;
    if (id == 0) { if (fin) { c = mix(RED, WHITE, ON(abs(p.y - .62 - (p.z - 3.6) * .42) - .05)); c = mix(c, INK, ON(p.y - .5 - (p.z - 3.6) * .42 + .0)); } else if (ax > 2.) { c = mix(WHITE, RED, ONX(4.55 + p.z * .35 - ax)); c = mix(c, INK, ONX(abs(ax - 4.42 - p.z * .35) - .04)); } else if (p.z > 3.) c = mix(WHITE, RED, ONX(1.28 - ax)); }
    else if (id == 1) { if (fin) { vec2 k = floor(vec2(p.z, p.y) / .165); c = mix(WHITE, INK, mod(k.x + k.y, 2.)); c = mix(c, RED, ON(.62 - p.y)); } else if (p.z > 2.3) c = mix(RED, WHITE, step(.5, fract(ax / .5))); else if (n.y > 0.) { float a = atan(p.z + 1.5, ax + .1) * 7.; float e = fwidth(a) + .001; c = mix(RED, WHITE, smoothstep(-e, e, sin(a * 3.1416 / 1.05) * .5)); c = mix(c, INK, ONX(3.55 - ax)); } else { vec2 k = floor(p.xz / .42); c = mix(WHITE, INK, mod(k.x + k.y, 2.)); } }
    else if (id == 2) { if (fin) { c = mix(GOLD, WHITE, ON(abs(p.y - 1.28 - (p.z - 4.4) * .3) - .07)); c = mix(c, INK, ON(p.y - 1.13 - (p.z - 4.4) * .3)); } else if (p.z < 3.) { c = mix(GOLD, WHITE, ONX(ax - 6.2)); c = mix(c, INK, ONX(abs(ax - 6.12) - .06)); } else c = mix(GOLD, WHITE, ONX(ax - 1.9)); }
    else if (id == 3) { if (fin) c = mix(WHITE, RED, ON(.55 - p.y)); else c = mix(RED, WHITE, ONX(ax - (p.z > 3. ? 1.05 : 7.5))); }
    else if (id == 4) { c = mix(vec3(.012, .11, .50), WHITE, stand && ax < 1. ? ON(abs(p.y - 1.25 - (p.z - 6.6) * .5) - .1) : 0.); if (!stand) c = WHITE; }
    else if (id == 5) { if (fin) { c = mix(RED, WHITE, ON(abs(p.y - 1.15 - (p.z - 3.8) * .32) - .07)); vec4 g = gem(vec2((p.z - 4.62) * -sign(p.x) + .27, 1.86 - p.y + .08) / .5); c = mix(c, WHITE * (.45 + .55 * g.g), g.r); } else if (p.z < 3.7) { float k = ax * .62 - p.z; c = mix(WHITE, RED, 1. - ONX(ax - 3.35 + p.z * .28)); c = mix(c, INK, ONX(abs(ax - 3.24 + p.z * .28) - .05)); } else c = mix(WHITE, RED, ONX(1.45 - ax)); }
    else if (id == 6) { vec4 s = texture(noise, p.xz / 13. + .37); c = mix(vec3(.27, .30, .345), vec3(.40, .435, .48), smoothstep(.47, .53, s.b)); if (stand) { c = mix(c, RED, ON(abs(p.y - 2.12) - .07)); vec4 g = gem(vec2((p.z - 5.35) * -sign(p.x) + .3, 1.75 - p.y) / .6); c = mix(c, RED * (.4 + .8 * g.g), g.r); } else if (n.y > 0. && p.z < 4.) { vec4 g = gem(vec2(p.x - 3.1 * sign(p.x) + .45, p.z - 2.15 + .45) / .9); c = mix(c, RED * (.4 + .8 * g.g), g.r); } c = mix(c, c * .62, smoothstep(.12, .0, p.z - (.15 + ax * .74) + 1.2) * step(1.2, ax) * step(p.z, 4.)); gloss = .3; }
    else if (id == 7) { c = vec3(.52, .55, .60); if (stand && ax < 1.) { float k = p.y - 1.9 - (p.z - 13.) * .12; c = mix(WHITE, RED, ON(2.3 + sin((p.z - 11.) * .34) * .9 - p.y)); vec4 g = gem(vec2((p.z - 16.15) * -sign(p.x) + 1.15, 6.2 - p.y) / 2.3); c = mix(c, WHITE * (.35 + .65 * g.g), g.r); } else if (stand || ax > 16.4) c = mix(RED, WHITE, 0.); else if (p.z < 10.) { c = mix(c, vec3(.60, .63, .67), smoothstep(.0, .1, sin(ax * 2.1) * .5)); c = mix(c, vec3(.64, .66, .70), smoothstep(.22, .18, abs(p.z + 4.2 - ax * .62 - .0)) * step(2., ax)); } }
    else if (id == 8) { vec4 s = texture(noise, p.xz / 21. + .2); c = mix(vec3(.115, .15, .092), vec3(.19, .205, .125), smoothstep(.47, .52, s.b)); c = mix(c, vec3(.10, .085, .06), smoothstep(.6, .64, texture(noise, p.zx / 27.).b)); if (n.y < -.3) c = vec3(.27, .31, .29); if (stand && ax < 1.) { vec4 g = gem(vec2((p.z - 12.7) * -sign(p.x) + .8, 6.6 - p.y) / 1.6); c = mix(c, vec3(.5) * (.4 + .6 * g.g), g.r); } gloss = .22; }
  } else {
    // Bodies
    if (id == 0) {
      float y = p.y - .34 * smoothstep(1., 4.7, p.z) + .05 * smoothstep(-1., -2.4, p.z); c = mix(WHITE, RED, ON(y + .1)); c = mix(c, INK, ON(abs(y + .06) - .022)); c = mix(c, RED, ON(abs(y - .03) - .014));
      HOLE(max(.5 - p.y + smoothstep(-.7, -1.12, p.z) * .0, rbox(vec2(p.z + .76, p.y - .72 - (p.z + .76) * .62), vec2(.30, .235), .06)))
      if (ax > .3) { HOLE(rbox(vec2(p.z + .02, p.y - .69), vec2(.31, .215), .07)) HOLE(rbox(vec2(p.z - .7, p.y - .67), vec2(.30 , .19), .1)) }
      c = mix(c, INK, named(0, p, vec2(2.75, .22 + .0), vec2(1.3, .24)) * step(.05, ax)); c *= 1. - .5 * seam(rbox(vec2(p.z - .0, p.y - .15), vec2(.42, .74), .1), w) * step(.3, ax);
    } else if (id == 1) {
      c = mix(WHITE, RED, ON(p.y - .1 - (p.z + 1.) * .09)); c = mix(c, RED, ON(p.z + 1.72)); c = mix(c, INK, ON(abs(p.y - .13 - (p.z + 1.) * .09) - .025) * step(-1.7, p.z)); vec2 k = floor(vec2(p.z, p.y) / .13); c = mix(c, mix(WHITE, INK, mod(k.x + k.y, 2.)), ON(abs(p.z + 1.6) - .13)); c = mix(c, INK, ON(p.y + .33)); c = mix(c, WHITE, named(1, p, vec2(2.05, -.02), vec2(1.1, .2))); if (p.y > .2 && length(vec2((p.z - .55) / 1.25, p.x / .33)) < 1.) gone = true;
    } else if (id == 2) {
      float y = p.y - .55 * smoothstep(1.4, 6., p.z); c = mix(WHITE, GOLD, ON(y + .1)); c = mix(c, INK, ON(abs(y - .0) - .09)); c = mix(c, GOLD, ON(abs(y - .15) - .018)); c = mix(c, INK, ON(abs(p.z + 3.55) - .06));
      HOLE(max(.78 - p.y, rbox(vec2(p.z + 1.99, p.y - 1.02 - (p.z + 1.99) * .8), vec2(.3, .29), .06))) if (ax > .35) { HOLE(rbox(vec2(p.z + 1.12, p.y - .88), vec2(.36, .24), .08)) HOLE(rbox(vec2(p.z + .18, p.y - .88), vec2(.36, .24), .08)) HOLE(rbox(vec2(p.z - .78, p.y - .88), vec2(.36, .24), .12)) }
      c = mix(c, INK, named(2, p, vec2(3.4, .72), vec2(1.7, .3))); c *= 1. - .5 * seam(rbox(vec2(p.z + 1.1, p.y - .22), vec2(.46, .9), .1), w) * step(.35, ax);
    } else if (id == 3) { c = mix(WHITE, RED, ON(p.y + .2 - .06 * p.z * step(0., p.z))); c = mix(c, INK, ON(abs(p.y + .185 - .06 * p.z * step(0., p.z)) - .008)); c = mix(c, RED, named(3, p, vec2(1.9, .1), vec2(1.1, .16))); if (p.y > .0 && length(vec2((p.z + 1.4) / 1.22, p.x / .27)) < 1.) gone = true; gloss = .75; }
    else if (id == 4) {
      vec3 BLUE = vec3(.012, .11, .50); float s = p.y + .15 - (p.z + .6) * .34; c = mix(BLUE, WHITE, ON(abs(s) - .13)); c = mix(c, INK, ON(p.y + .62)); c = mix(c, WHITE, ON(abs(s - .24) - .025));
      if (p.y < 1.02) { float post = min(abs(ax - .0), 9.); HOLE(max(max(.045 - ax, -.3 - p.y + ax * .1), p.z + 1.27)) HOLE(max(max(.16 - ax, p.y + .46), rbox(vec2(p.z + 2.3, p.y + .68), vec2(.36, .2), .08))) if (ax > .5) { HOLE(rbox(vec2(p.z + .62, p.y - .3), vec2(.5, .42), .14)) HOLE(rbox(vec2(p.z - .42, p.y - .34), vec2(.34, .34), .12)) } }
      c = mix(c, WHITE, named(4, p, vec2(4.4, .66), vec2(1.5, .24))); c *= 1. - .5 * seam(rbox(vec2(p.z + .62, p.y + .1), vec2(.6, .88), .16), w) * step(.5, ax); c = mix(c, vec3(.02), smoothstep(.5, 0., distance(vec2(p.z, p.y), vec2(2.5, 1.25))) * .5);
    } else if (id == 5) {
      float s = p.y + .06 - (p.z + 1.5) * .045; c = mix(WHITE, RED, ON(s)); c = mix(c, INK, ON(s + .28)); c = mix(c, WHITE, ON(abs(s + .27) - .016)); c = mix(c, INK, ON(max(p.z + 3.8, .3 - p.y - (p.z + 4.) * .1)) * step(-5.3, p.z)); c = mix(c, RED, ON(p.z + 5.35)); c = mix(c, WHITE, ON(abs(p.z + 5.28) - .05));
      c = mix(c, INK, named(5, p, vec2(-4.35, .02), vec2(.8, .22))); if (p.y > .3 && p.z < -.35 && length(vec2((p.z + 1.7) / 1.95, p.x / .4)) < 1.) gone = true; c = mix(c, vec3(.1), smoothstep(4.2, 5.4, p.z) * .6); if (p.z > 4.6) gloss = .3;
    } else if (id == 6) {
      vec4 s = texture(noise, p.xz / 13. + .37); c = mix(vec3(.27, .30, .345), vec3(.40, .435, .48), smoothstep(.47, .53, s.b)); c = mix(c, vec3(.46, .49, .53), smoothstep(-.3, -.5, p.y)); c = mix(c, vec3(.085, .095, .115), ON(p.z + 6.55)); c = mix(c, vec3(.06), ON(max(max(p.z + 4.6, .36 - p.y - (p.z + 4.6) * -.06), -p.z - 6.5))); c = mix(c, RED, ON(abs(p.z + 6.4) - .05)); c = mix(c, vec3(.05), named(6, p, vec2(-5.3, .06), vec2(1.2, .3)));
      { vec4 g = gem(vec2((p.z + 1.7) * -sign(p.x) + .3, .12 - p.y + .1) / .6 + vec2(0., .2)); c = mix(c, RED * (.4 + .8 * g.g), g.r * step(1.1, ax)); } if (p.y > .3 && p.z < -2.05 && length(vec2((p.z + 3.55) / 1.72, p.x / .44)) < 1.) gone = true; c = mix(c, vec3(.16, .15, .15), smoothstep(5.2, 6.4, p.z) * .75); gloss = .3;
    } else if (id == 7) {
      float y = p.y - 1.5 * smoothstep(9., 17., p.z); c = mix(WHITE, RED, ON(y + .78 + .3 * smoothstep(-13., -18., p.z) * 0.)); c = mix(c, INK, ON(y + 1.12)); c = mix(c, vec3(.78, .55, .2), ON(abs(y + .74) - .035)); c = mix(c, RED, ON(12.2 - p.z + (p.y - 1.) * 1.6)); c = mix(c, WHITE, ON(abs(12.0 - p.z + (p.y - 1.) * 1.6) - .16));
      if (ax < 4.) {
        c = mix(c, RED, named(7, p, vec2(-7.2, 1.27), vec2(7.6, .56)) * step(.3, ax));
        float bay = .56, k = (p.z + 11.7) / bay, i = floor(k), door = min(min(abs(p.z + 12.7), abs(p.z - 11.5)), abs(p.z + 1.)); float row = step(0., k) * step(k, 40.) * step(.62, door); vec2 u = vec2((fract(k) - .5) * bay, p.y - .58); float r = rbox(u, vec2(.125, .19), .09) , here = row * step(1.2, ax); c = mix(c, vec3(.55, .57, .6), here * ON(r - .03)); float g = here * ON(r); float shut = step(.72, hash(vec2(i, sign(p.x)))); vec3 in_ = mix(PANE, vec3(.5, .49, .46), shut * step(-.02, u.y)); c = mix(c, in_, g); gloss = mix(gloss, .95, g * (1. - shut)); glow += vec3(1., .72, .42) * g * night * .9 * (1. - shut * .8);
        float d7 = min(rbox(vec2(p.z + 12.7, p.y - .3), vec2(.43, .98), .16), rbox(vec2(p.z - 11.5, p.y - .45), vec2(.4, .9), .16)), e7 = rbox(vec2(p.z + 1., p.y - .55), vec2(.3, .5), .1); c *= 1. - .55 * seam(min(d7, e7), w) * step(1., ax); c = mix(c, PANE, ON(rbox(vec2(p.z + 12.7, p.y - .75), vec2(.1, .14), .06)) * step(1., ax)); gloss = mix(gloss, .3, step(p.y, -1.9));
        // The windscreen: six panes round the nose
        float th = atan(ax, -(p.z + 14.6)), up = p.y - .86 - .0; float ws = max(max(p.y - 1.42 + ax * .12, .74 - p.y + ax * .02), p.z + 14.35 - (1.42 - p.y) * -.25), bar = min(min(abs(ax - .0) - .035, abs(th - .62) * 1.8 - .03), abs(th - 1.12) * 1.8 - .03); c = mix(c, INK, ON(ws - .1)); float pane_= ON(ws) * smoothstep(-w, w, bar); c = mix(c, PANE, pane_); gloss = mix(gloss, .95, pane_); c = mix(c, vec3(.5), ON(abs(p.z + 16.75) - .012) * .5);
      } else { c = mix(WHITE, RED, ON(abs(p.z + 1.55) - .14)); vec4 g = gem(vec2((p.z + 2.55) * -sign(p.x) + .35, -1.62 - p.y) / .7); c = mix(c, RED * (.4 + .8 * g.g), g.r * step(.6, abs(n.x))); }
    } else {
      vec4 s = texture(noise, p.zy / vec2(19., 13.) + .2 + sign(p.x) * .31); c = mix(vec3(.115, .15, .092), vec3(.19, .205, .125), smoothstep(.47, .52, s.b)); c = mix(c, vec3(.10, .085, .06), smoothstep(.6, .64, texture(noise, p.yz / 23. + p.x * .02).b)); c = mix(c, vec3(.27, .31, .29), smoothstep(-.95, -1.15, p.y + (s.b - .5) * .9)); gloss = .22;
      if (ax < 3.) {
        c = mix(c, vec3(.045), ON(p.z + 12.85)); c = mix(c, vec3(.5, .5, .45), named(8, p, vec2(6.2, 1.4), vec2(3.6, .7)) * step(1., ax)); float d8 = min(rbox(vec2(p.z + 8.6, p.y + .55), vec2(.42, 1.0), .12), rbox(vec2(p.z - 4.6, p.y + .5), vec2(.5, 1.1), .12)); c *= 1. - .6 * seam(d8, w) * step(1., ax); float k = (p.z + 6.6) / 2.3, r = length(vec2((fract(k) - .5) * 2.3, p.y - .75)) - .21, g = step(0., k) * step(k, 5.) * step(1.2, ax); c = mix(c, vec3(.05), g * ON(r - .05)); g *= ON(r); c = mix(c, PANE, g); gloss = mix(gloss, .95, g); glow += vec3(1., .72, .42) * g * night * .8; { vec4 q = gem(vec2((p.z - .4) * -sign(p.x) + .6, 2.05 - p.y) / 1.2); c = mix(c, vec3(.42, .43, .38) * (.4 + .6 * q.g), q.r * step(1., ax)); }
        float th = atan(ax, -(p.z + 9.6)), ws = max(max(p.y - 1.98, 1.02 - p.y), p.z + 9.75), low_ = max(max(p.y - .82, .3 - p.y), max(p.z + 11.2, .35 - ax)), bar = min(min(ax - .035, abs(th - .42) * 1.6 - .035), min(abs(th - .85) * 1.7 - .035, abs(th - 1.2) * 1.8 - .035)); c = mix(c, vec3(.04), ON(min(ws, low_) - .07)); float pane_= max(ON(ws) * smoothstep(-w, w, bar), ON(low_) * smoothstep(-w, w, abs(p.z + 11.8) - .035)); c = mix(c, PANE, pane_); gloss = mix(gloss, .95, pane_);
      } else c = mix(c, vec3(.045), smoothstep(-1.2, .8, p.z) * .55 * step(p.y, 2.6));
    }
    if (trim < .03) c = mix(vec3(.03), c, smoothstep(.022 - w, .022 + w, trim));
  }
#if DETAIL > 0
  // Sheets of metal: seams, rivets along them, and a little dirt that runs back
  { float s = 1. + big * 1.1, a = wing && !stand ? p.x : p.z, b = wing && !stand ? p.z - ax * (id > 4 && id < 8 ? .6 : .03) : wing ? p.y : p.y, sa = .74 * s, sb = (wing ? .46 : .37) * s, da = (fract(a / sa + .5) - .5) * sa, db = (fract(b / sb + .3) - .5) * sb, W = max(w, wx * .5); if (id == 3) { da = 9.; db = 9.; }
    float line = max(seam(da, W), seam(db, W) * .8); float near = smoothstep(.012 * s, .003 * s, W), rv = 0.; if (near > .01) { vec2 q = vec2(abs(da) - .035 * s, (fract(b / (.055 * s)) - .5) * .055 * s), q2 = vec2(abs(db) - .035 * s, (fract(a / (.055 * s)) - .5) * .055 * s); rv = max(smoothstep(.010 * s, .005 * s, length(q)), smoothstep(.010 * s, .005 * s, length(q2))) * near; }
    if (gloss < .9) { c *= 1. - .38 * line; c *= 1. - .22 * rv; c *= .93 + .14 * t.b; c *= 1. - .16 * smoothstep(.5, .8, texture(noise, vec2(a / 9., b / 1.1)).b); c *= .96 + .08 * hash(floor(vec2(a / sa + .5, b / sb + .3))); } N = normalize(N + vec3(t.r - .5, 0., t.g - .5) * .05); }
#endif
  return c;
}`;
// ---------------------------------------------------------------- buildings, trees, boats and the planes
// A hole is only noted here (gone) and cut at the very end of main(). Never put the word discard in the middle: Direct3D's compiler can fail on it in a program this size, and Chrome on Windows then loses all 3D.
const surface = plane => 'bool gone = false;\n' + (plane ? LIVERY : '') + `
vec2 facing = vec2(1, 0); // the way a thing is turned: cosine, sine
vec3 surface(vec3 p, vec3 loc, vec3 N, vec3 ln, vec3 tint, int kind, float seed, vec3 size) {
  vec3 v = normalize(p - eye); if (dot(v, N) > 0.) N = -N; float d = distance(eye, p), lit = max(dot(N, sunDir), 0.); if (kind == 2) lit = lit * .75 + .22;
  lit *= sunlight(p, N); vec3 c = tint, glow = vec3(0); float gloss = 0.;
${plane ? '  if (kind < 3) {}\n' : `  if (kind == 1) {                                       // walls with windows: floors of 3.4 metres
    vec3 wall = c; vec3 a = abs(ln); float side = step(a.y, .5), run = a.x > a.z ? loc.z : loc.x, wide = a.x > a.z ? size.z : size.x; vec2 bay = vec2(wide / max(1., floor(wide / 3.6)), 3.4), u = vec2(run + wide * .5, loc.y) / bay, id = floor(u), f = fract(u), w = fwidth(u);
    float style = fract(seed * 7.13), blur = smoothstep(.25, .8, max(w.x, w.y)); vec2 lo = style < .4 ? vec2(.0, .28) : style < .7 ? vec2(.2, .22) : vec2(.08, .12), hi = 1. - lo * vec2(1., .55);
    vec2 s = smoothstep(lo - w, lo + w, f) * smoothstep(hi + w, hi - w, f); float glass = mix(s.x * s.y, (hi.x - lo.x) * (hi.y - lo.y), blur) * side * step(loc.y, size.y - 1.2) * step(1., loc.y + style);
    float r = hash(id + seed * 91.); vec3 pane = vec3(.035, .05, .065) * (.6 + r * .8); c = mix(c * (.9 + .1 * hash(floor(u * 4.))), pane, glass); gloss = glass * .85;
    float on = step(.58, hash(id * 1.7 + seed * 13. + a.x * 5.)); glow = mix(vec3(1., .62, .28), vec3(.8, .85, 1.), step(.8, r)) * mix(on * (.4 + r), .13, blur) * glass * night * 1.2;
#if DETAIL > 0
    if (side > .5) {
      float fine = 1. - smoothstep(.08, .34, max(w.x, w.y)), y = loc.y, x = run + wide * .5, shop = step(1., y) * step(y, 4.4) * step(size.y, 200.); vec4 t1 = texture(noise, vec2(x, y) / vec2(17., 26.) + seed * 9.), t2 = texture(noise, vec2(x, y) / 2.1), t3 = texture(noise, vec2(x / 4.5, y / 60.) + seed);
      // The wall itself: bricks, panels or smooth stone, with streaks of rain
      vec3 stuff = wall * (.82 + .36 * t1.b) * (.92 + .16 * mix(.5, t2.b, fine)); if (wall.r > wall.b * 1.5) { vec2 k = vec2(x / .5 + .5 * mod(floor(y / .16), 2.), y / .16), h2 = fwidth(k); float far_ = clamp(1.2 - max(h2.x, h2.y) * 1.6, 0., 1.); vec2 e = abs(fract(k) - .5); stuff *= mix(1., (.8 + .4 * hash(floor(k))) * (1. - .35 * step(.42, max(e.x, e.y))), far_); }
      else if (style > .4) { vec2 e = abs(fract(vec2(x / bay.x, y / 3.4)) - .5) * vec2(bay.x, 3.4); stuff *= 1. - .3 * (1. - smoothstep(.0, .05 + w.x * 3., min(bay.x * .5 - e.x, 1.7 - e.y))) * fine; } stuff *= 1. - .28 * smoothstep(.5, .8, t3.b) * smoothstep(size.y - 26., size.y, y);
      // Frames round the panes, a bar in the middle, a sill, and the shadow the wall throws into the recess
      vec2 in0 = f - lo, in1 = hi - f, m2 = bay * min(in0, in1); float edge = min(m2.x, m2.y), frame = (1. - smoothstep(.07, .10, edge)) * step(0., edge), bar = style < .4 ? 1. - smoothstep(.035, .05, abs(f.x - .5) * bay.x) : 1. - smoothstep(.03, .045, min(abs(f.x - .5) * bay.x, abs(f.y - mix(lo.y, hi.y, .7)) * bay.y)); float glassy = step(0., edge) * step(y, size.y - 1.2) * step(1., y + style); float drop = smoothstep(.0, .5, in1.y * bay.y) * smoothstep(0., .22, in0.x * bay.x);
      vec3 rim = style < .4 ? vec3(.11, .12, .13) : style < .7 ? vec3(.62, .6, .55) : vec3(.05, .055, .06);
      vec3 back = pane; float lamp = 0.;
#if DETAIL > 1
      // The room behind the glass, found by following the look inwards to its walls
      if (glassy > .5 && fine > .02) {
        vec3 lv = vec3(v.x * facing.x - v.z * facing.y, v.y, v.x * facing.y + v.z * facing.x), dir = a.x > a.z ? vec3(lv.z, lv.y, abs(lv.x)) : vec3(lv.x, lv.y, abs(lv.z)); vec3 room = vec3(bay, 4.6), p0 = vec3(f * bay, 0.), t = (step(vec3(0.), dir) * room - p0) / (dir + vec3(1e-4)); float hitAt = min(t.x, min(t.y, t.z)); vec3 q = p0 + dir * hitAt, k = q / room; float tone = hash(id + seed * 31.), tone2 = hash(id * 3.1 + seed); vec3 paint = mix(vec3(.42, .36, .28), vec3(.30, .35, .40), tone) * (.7 + .5 * tone2);
        back = hitAt == t.y ? (dir.y > 0. ? vec3(.5) : mix(vec3(.16, .10, .06), vec3(.18, .18, .2), step(.5, tone2))) : hitAt == t.z ? paint * (1. - .5 * step(abs(k.x - .3 - tone * .4), .18) * step(k.y, .35 + tone2 * .3)) : paint * .8; back *= .28 * (1. - .62 * k.z); float sofa = step(k.y, .22 + .1 * tone) * step(.45, k.z) * step(abs(k.x - .5), .33); back = mix(back, vec3(.12, .07, .06) * (.3 + tone2), sofa * .8);
        float blind = step(1. - tone * .75, (f.y - lo.y) / (hi.y - lo.y)) * step(.45, tone2); back = mix(back, vec3(.36, .34, .3) * (.8 + .2 * step(.5, fract(y * 9.))), blind); lamp = (hitAt == t.y && dir.y > 0. ? 2.2 : .75) * (1. - .55 * k.z) * mix(1., .45, blind);
      }
#endif
      vec3 rich = mix(stuff, mix(back * (.45 + .55 * drop), rim, max(frame, bar)), glassy); rich = mix(rich, wall * 1.25 + .05, step(lo.x, f.x) * step(f.x, hi.x) * smoothstep(.0, .02, lo.y - f.y) * step((lo.y - f.y) * bay.y, .16) * step(.1, lo.y)); rich *= 1. - .3 * (1. - smoothstep(0., .5, (f.y - hi.y) * bay.y)) * step(hi.y, f.y) * .0;
      float open_ = glassy * (1. - max(frame, bar));
      if (shop > .5 && hash(vec2(floor(x / 7.2), seed * 40.)) < .8) { float n_ = floor(x / 7.2), u7 = fract(x / 7.2), tone = hash(vec2(n_, seed * 17.)); float win = step(.05, u7) * step(u7, .95) * step(1.5, y) * step(y, 3.5) * step(.03, abs(u7 - .68)), sign_ = step(.04, u7) * step(u7, .96) * step(3.62, y) * step(y, 4.3); vec3 bright = .5 + .5 * cos(6.28 * (tone + vec3(0, .33, .67))); rich = mix(stuff * .8, mix(vec3(.07, .06, .05), bright * .16 + .04, step(.55, texture(noise, vec2(x / 3.1, y / 2.4)).b)), win); rich = mix(rich, bright * bright * .6 + .03, sign_); rich = mix(rich, vec3(.85), sign_ * step(.25, u7) * step(u7, .75) * step(abs(y - 3.96), .16) * step(.42, fract(x * 2.3 + tone)) * fine); open_ = win; lamp = .9; glow = (bright * .8 * sign_ + vec3(1., .75, .45) * win * (.12 + .5 * texture(noise, vec2(x / 2.3, y / 1.9) + tone).b)) * night * 1.3; on = 0.; }
      c = mix(c, rich, fine); gloss = mix(gloss, open_ * .8, fine); if (on > 0. || open_ == 0. || fine < 1.) glow = mix(glow, shop > .5 && on == 0. ? glow : mix(vec3(1., .62, .28), vec3(.8, .85, 1.), step(.8, r)) * on * (.35 + r) * open_ * night * 1.3 * mix(1., lamp, step(.01, lamp)), fine);
    }
#endif
    if (a.y > .5 && ln.y > 0.) {
      c = vec3(.2, .2, .2) * (.8 + .3 * hash(floor(loc.xz / 3.)));
#if DETAIL > 0
      vec4 t1 = texture(noise, loc.xz / 21. + seed * 5.), t2 = texture(noise, loc.xz / 1.7); float seam = min(abs(fract(loc.x / 5.) - .5), abs(fract(loc.z / 5.) - .5)); c = mix(vec3(.17, .165, .16), vec3(.34, .325, .30), step(.5, fract(seed * 3.7))) * (.75 + .5 * t1.b) * (.85 + .3 * t2.b); c *= 1. - .35 * (1. - smoothstep(0., .02, abs(seam - .5))); c = mix(c, vec3(.09, .1, .1), smoothstep(.66, .72, t1.b) * .6);
#endif
    }
    c *= .72 + .28 * smoothstep(0., 9., loc.y);
  } else if (kind == 2) {
#if DETAIL > 1
    // Leaves: the edge of each clump is cut ragged, the inside is dark, the sun shines through
    float leafy = 1.; if (d < 160.) {                    // single leaves, each with its own tone and tilt
      vec3 a = abs(ln); vec2 u = (a.y > .6 ? loc.xz : a.x > a.z ? loc.zy : loc.xy) * 3.6 + seed * 20., id = floor(u), at = vec2(0); float m1 = 9., m2 = 9.; for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) { vec2 o = id + vec2(i, j), k = o + .5 + (hash2(o) - .5) * .8 - u; float turn = hash(o) * 6.28; k = vec2(k.x * cos(turn) + k.y * sin(turn), (k.y * cos(turn) - k.x * sin(turn)) * 1.7); float r = dot(k, k); if (r < m1) { m2 = m1; m1 = r; at = o; } else m2 = min(m2, r); }
      float near = smoothstep(160., 60., d), h = hash(at + 3.); leafy = mix(1., (.55 + .8 * h) * (.6 + .4 * smoothstep(.0, .35, m2 - m1)), near); lit *= mix(1., .55 + .9 * hash(at + 11.), near); if (abs(dot(v, N)) < .5 * h * near || (m1 > .42 && h > .45 && near > .5)) gone = true;
    }
    c *= leafy;
    float t = texture(noise, (loc.xy + loc.zx * vec2(.73, .91)) / 3.1 + seed).b, t2 = texture(noise, (loc.zy - loc.yx * vec2(.6, .8)) / .9).b, thin = abs(dot(v, N)); if (d < 420. && thin < (t * .55 + t2 * .55 - .22) * .95) gone = true;
    c *= .42 + .75 * t2 + .5 * (t - .4); c *= .62 + .5 * smoothstep(-.6, .7, ln.y); lit += .3 * pow(max(dot(v, sunDir), 0.), 3.) * sunlight(p, N);
#else
    vec3 q = floor(loc * 2.2); c *= .72 + .56 * hash(q.xz + q.y * 7.);
#endif
  }`}
  else if (kind == 3) glow = tint * night * 2.6;
  else if (kind == 4) { gloss = .62; c *= .74; }                       // paint
  else if (kind == 5) { gloss = .95; }                   // glass
${plane ? `  else if (kind >= 20) { gloss = .62; c = livery(kind >= 40 ? kind - 40 : kind - 20, kind >= 40, loc, ln, gloss, glow, N); kind = gloss > .9 ? 5 : 4; }` : ''}
  else if (kind == 6) gloss = .4;                        // metal, tyres
  else if (kind == 7) glow = tint * 2.4;
${plane ? '' : `  else if (kind == 10) {                                 // roof tiles: rows up the slope, shifted by half a tile
    vec3 a = abs(ln); vec2 u = vec2(a.x > a.z ? loc.z : loc.x, loc.y * 1.35) / vec2(.42, .36), w = fwidth(u); float far_ = clamp(1.3 - max(w.x, w.y) * 1.4, 0., 1.); u.x += .5 * mod(floor(u.y), 2.); vec2 f = fract(u); c *= mix(1., (.72 + .5 * hash(floor(u) + seed)) * (.6 + .4 * smoothstep(0., .3, f.y)) * (.8 + .2 * smoothstep(0., .12, min(f.x, 1. - f.x))), far_);
#if DETAIL > 0
    float moss = texture(noise, loc.xz / 6. + seed).b; c = mix(c, vec3(.07, .08, .03), smoothstep(.62, .74, moss) * .6); c *= .85 + .3 * moss;
#endif
  }
  else if (kind == 11) { vec3 a = abs(ln); vec2 u = a.y > .7 ? loc.xz : a.x > a.z ? loc.zy : loc.xy; float t = texture(noise, u / 1.9 + seed * 3.).b, t2 = texture(noise, u / vec2(.35, .8)).b; c *= (.5 + t) * (.7 + .6 * t2); if (a.y > .6) c = mix(c, vec3(.07, .09, .03), smoothstep(.55, .7, t) * .6); }   // rock and bark
  else if (kind == 8) { vec3 a = abs(ln); float run = a.x > a.z ? loc.z : loc.x, y = loc.y; vec2 u = vec2(run / 2.6, y / 2.8), f = fract(u + .5); float w = step(.3, f.x) * step(f.x, .7) * step(.35, f.y) * step(f.y, .8) * step(a.y, .4) * step(.8, y); float r = hash(floor(u + .5) + seed * 50.); c = mix(c, vec3(.05, .06, .07), w * exp(-d / 700.)); gloss = w * .6 * exp(-d / 700.); glow = vec3(1., .6, .26) * w * step(.45, r) * night * 1.4;
#if DETAIL > 0
    if (a.y < .4) { vec2 h2 = fwidth(u); float fine = 1. - smoothstep(.03, .14, max(h2.x, h2.y)), s = fract(seed * 5.3), t = texture(noise, vec2(run, y) / 5. + seed).b; vec2 g = f - vec2(.5, .575), e = vec2(.2, .225) - abs(g); vec3 wall = tint * (.84 + .32 * t);
      if (s < .4) wall *= 1. - .22 * smoothstep(.75, 1., fract(y / .24)) * clamp(1.4 - fwidth(y / .24) * 2., 0., 1.); else if (s < .7) { vec2 k = vec2(run / .46 + .5 * mod(floor(y / .15), 2.), y / .15), q = abs(fract(k) - .5), w2 = fwidth(k); wall *= mix(1., (.78 + .4 * hash(floor(k))) * (1. - .3 * step(.42, max(q.x, q.y))), clamp(1.3 - max(w2.x, w2.y) * 1.6, 0., 1.)); }
      wall *= .8 + .2 * smoothstep(0., 1.2, y); float edge = min(e.x * 2.6, e.y * 2.8), out_ = step(-.09, edge) * step(.8, y), pane = step(.0, edge) * step(.8, y), bar = step(min(abs(g.x) * 2.6, abs(g.y) * 2.8), .03); vec3 rich = mix(wall, vec3(.8, .79, .75), out_ * (1. - pane)); float shut = step(.2, abs(g.x)) * step(abs(g.x), .3) * step(abs(g.y), .235) * step(.8, y) * step(.35, fract(seed * 9.1)); rich = mix(rich, (.5 + .5 * cos(6.28 * (fract(seed * 11.) + vec3(0, .33, .67)))) * .2 * (.7 + .3 * step(.5, fract(y * 8.))), shut);
      rich = mix(rich, mix(vec3(.05, .06, .07) + vec3(.2, .18, .16) * step(.13, abs(g.x)) * step(.4, r), vec3(.8, .79, .75), bar), pane); c = mix(c, rich, fine); gloss = mix(gloss, pane * (1. - bar) * .7, fine); glow = mix(glow, vec3(1., .6, .26) * pane * (1. - bar) * step(.45, r) * night * 1.4, fine); }
#endif
  }`}
  vec3 q = c * (sunCol * lit + around(N));
  if (gloss > 0.) { vec3 r = reflect(v, N); float f = kind == 5 ? .12 + .8 * pow(1. - abs(dot(v, N)), 4.) : gloss * (.07 + .8 * pow(1. - abs(dot(v, N)), 5.)); vec3 sky = r.y > 0. ? skyAt(r) : mix(skyAt(vec3(r.x, .01, r.z)), amb * vec3(.35, .4, .25), min(-r.y * 6., 1.)); q = mix(q, sky, f); q += sunCol * min(lit, 1.) * pow(max(dot(r, sunDir), 0.), kind == 6 ? 40. : 380.) * gloss * (kind == 6 ? .5 : 5.); }
  return q + glow;
}`;
export const thingV = HEAD + FRAME + `
layout(location=0) in vec3 v; layout(location=1) in vec4 n; layout(location=2) in vec4 c; layout(location=3) in vec4 at; layout(location=4) in vec4 size4; layout(location=5) in vec4 dye;
uniform vec2 band;                                       // drawn only between these distances
out vec3 pos, loc, nor, ln, tint; flat out vec2 turned; flat out int kind; flat out float seed; flat out vec3 size;
void main() {
  size = size4.xyz; seed = size4.w; kind = int(n.w * 127. + .5); vec3 q = v * size; ln = n.xyz; vec3 m = n.xyz / max(size, .001);
  if (kind == 2 || kind == 12) { float s = sin(time * 1.3 + at.x * .05 + at.z * .07) * .012 * q.y; q.x += s; q.z += s * .6; }
  if (kind == 9) { float a = time * 1.6 + seed * 6.; q.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.xy; m.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * m.xy; kind = 4; }
  { float d = distance(eye.xz, at.xz); if (d < band.x || d > band.y) { gl_Position = vec4(2, 2, 2, 1); return; } if (band.y < 9e5 && band.x == 0.) q *= band.y < 260. ? 1. : smoothstep(1., .9, d / band.y); }
  loc = q; float S = sin(at.w), C = cos(at.w); turned = vec2(C, S); pos = at.xyz + vec3(q.x * C + q.z * S, q.y, -q.x * S + q.z * C); nor = normalize(vec3(m.x * C + m.z * S, m.y, -m.x * S + m.z * C)); tint = c.a > .5 ? c.rgb * c.rgb * dye.rgb : c.rgb * c.rgb; if (kind == 9) kind = 4; if (kind == 12) { loc = c.rgb; tint = dye.rgb; }
  gl_Position = view * vec4(pos, 1);
}`;
const LEAF = `uniform sampler2D leaves; vec4 leafAt(vec3 l) { float n = floor(l.z * 255. / 32. + .5); return texture(leaves, (clamp(l.xy, .01, .99) + vec2(mod(n, 4.), floor(n / 4.))) / vec2(4., 2.)); }
`;
export const thingF = HEAD + FRAME + LIGHT + HASH + surface(false) + LEAF + `
in vec3 pos, loc, nor, ln, tint; flat in vec2 turned; flat in int kind; flat in float seed; flat in vec3 size; out vec4 colour;
void main() {
  if (kind == 12) {                                      // a card of leaves: soft light as on a round crown, and the sun shining through
    vec2 px = fwidth(loc.xy) * 256.; vec4 t = leafAt(loc); float lod = max(0., log2(max(px.x, px.y))), a = t.a * (1. + lod * .28), edge = max(fwidth(a), .08); a = (a - .5) / edge + .5;
    vec3 v = normalize(pos - eye), N = normalize(nor); float dark = length(ln), s = dot(N, sunDir), through = pow(max(dot(v, sunDir), 0.), 4.), lit = max(s * .72 + .28, 0.) * mix(.55, 1., dark) + .55 * through * dark; lit *= sunlight(pos, N); vec3 c = t.rgb * t.rgb * tint * (.8 + .3 * seed); c = mix(vec3(dot(c, vec3(.3, .6, .1))), c, .74) * vec3(.78, .68, .66);
    vec3 q = c * (sunCol * lit * mix(vec3(1.), vec3(1.15, 1.1, .6), through) + around(N) * (.35 + .8 * dark)); colour = vec4(air(q, pos), min(a, 1.)); gone = a < .1;
  } else {
  facing = turned; colour = vec4(air(surface(pos, loc, normalize(nor), ln, tint, kind, seed, size), pos), 1); }
  if (gone) discard;
}`;
export const thingBlackF = HEAD + LEAF + `in vec3 loc; flat in int kind; void main() { if (kind == 12 && leafAt(loc).a < .45) discard; }`;
export const planeV = HEAD + FRAME + `
layout(location=0) in vec3 v; layout(location=1) in vec4 n; layout(location=2) in vec4 c; uniform mat4 model; out vec3 pos, loc, nor, ln, tint; flat out int kind;
void main() { loc = v; ln = n.xyz; kind = int(n.w * 127. + .5); pos = (model * vec4(v, 1)).xyz; nor = mat3(model) * n.xyz; tint = c.rgb * c.rgb; gl_Position = view * vec4(pos, 1); }`;
export const planeF = HEAD + FRAME + LIGHT + HASH + surface(true) + `
in vec3 pos, loc, nor, ln, tint; flat in int kind; uniform float fade; out vec4 colour;
void main() { colour = vec4(air(surface(pos, loc, normalize(nor), ln, tint, kind, 0., vec3(1)), pos), 1) * fade; if (gone) discard; }`;
/** Canopies and windows: what they mirror, and a little of their own tone. */
export const glassF = HEAD + FRAME + LIGHT + `
in vec3 pos, loc, nor, ln, tint; flat in int kind; out vec4 colour;
void main() { vec3 v = normalize(pos - eye), N = normalize(nor); if (dot(v, N) > 0.) N = -N; vec3 r = reflect(v, N); float f = .05 + .85 * pow(1. - abs(dot(v, N)), 3.5), l = sunlight(pos, N); vec3 sky = r.y > 0. ? skyAt(r) : mix(skyAt(vec3(r.x, .01, r.z)), amb * vec3(.35, .4, .25), min(-r.y * 6., 1.)); colour = vec4(air(sky, pos) * f + vec3(.02, .035, .04) * amb + sunCol * l * (pow(max(dot(r, sunDir), 0.), 500.) * 5. + pow(max(dot(r, sunDir), 0.), 30.) * .05), min(f + .16, 1.)); }`;
/** Planes that stand about on airfields: the shape of a thing with the paint of a plane. */
export const parkedF = planeF.replace('uniform float fade;', '').replace(' * fade', '');
export const blackF = HEAD + `void main() {}`;

// ---------------------------------------------------------------- grass: tufts of six blades on a net round the eye. Nothing is stored; each blade works out its own place
export const grassV = HEAD + FRAME + HASH + FARM + `
uniform sampler2D heights, uses, sides; uniform vec4 patch_, stripA[8], stripB[8]; uniform int strips; uniform float cell; out vec3 pos, tint; out float tip;
float land_(vec2 w) { vec2 u = (w - land.xy) / cell; ivec2 i = ivec2(floor(u)); vec2 f = fract(u); float p = texelFetch(heights, i, 0).r, q = texelFetch(heights, i + ivec2(1, 0), 0).r, r = texelFetch(heights, i + ivec2(0, 1), 0).r, s = texelFetch(heights, i + 1, 0).r; return f.x + f.y < 1. ? p + (q - p) * f.x + (r - p) * f.y : s + (r - s) * (1. - f.x) + (q - s) * (1. - f.y); }
void main() {
  gl_Position = vec4(2, 2, 2, 1); pos = tint = vec3(0); tip = 0.; int side = int(patch_.y); vec2 id = floor(eye.xz / patch_.x) + vec2(gl_InstanceID % side, gl_InstanceID / side) - floor(patch_.y / 2.), r = hash2(id), w = (id + r) * patch_.x; float away = distance(w, eye.xz), fade = smoothstep(patch_.w, patch_.w * .72, away) * smoothstep(patch_.z - 4., patch_.z + 4., away + step(patch_.z, .1) * 9.); if (fade <= 0.) return;
  vec2 at = (w - land.xy) / land.z + .5 * cell / land.z; if (max(abs(at.x - .5), abs(at.y - .5)) > .49) return; float h = land_(w); if (h < 1.9) return; vec4 use = textureLod(uses, at, 0.); float road = use.r * 51.; if (road < 15.) road = abs(textureLod(sides, at, 0.).r * 255. - 127.5) / 2.5; if (road < 7.5) return;
  float slope = max(abs(land_(w + vec2(4, 0)) - h), abs(land_(w + vec2(0, 4)) - h)) / 4.; if (slope > .62 || h > 560.) return; float a = textureLod(noise, w / 23., 0.).b, b = textureLod(noise, w / 197., 0.).b, c = textureLod(noise, w.yx / 1730., 0.).b, m = textureLod(noise, w.yx / 71. + .7, 0.).b, g1 = textureLod(noise, w / 9.1 + .3, 0.).b, k = hash(id + 9.), tall = .28 + .42 * k * a + .2 * g1; vec3 col = meadow(c, b) * (.8 + .4 * a);
  if (m * .72 + g1 * .3 + slope * .3 > .68) { if (k < .8) return; tall *= .6; } if (h < 5.) { if (k < .72 || a < .52) return; col = vec3(.24, .23, .11); tall *= 1.3; }
  if (use.b > .1) { vec2 B = floor(w / 120.); if (hash(B + 4.) < .86) return; vec2 g = abs(mod(w + 60., vec2(120.)) - 60.); if (min(g.x, g.y) < 14. || length(mod(w, 120.) - 60.) < 12.) return; tall *= .45; }
  if (use.a > .4) { vec2 best; float gap = farm(w, best), kind = hash(best); if (gap > .08) { col = crop(kind) * 1.15; float turn = hash(best + 7.) * 3.14, line = dot(w, vec2(cos(turn), sin(turn))); if (abs(abs(fract(line / 26.) - .5) * 26. - .97) < .45) return; if (kind > .66 && kind < .8) return; tall = kind < .3 ? .75 + .2 * k : kind > .94 ? .55 : tall * .8; } }
  if (use.g > .3) { col = mix(col, vec3(.05, .085, .024), .7); if (k < .35) return; }
  for (int i = 0; i < 8; i++) { if (i >= strips) break; vec2 o = w - stripA[i].xy, f = stripA[i].zw; float l = abs(dot(o, f)), x = dot(o, vec2(-f.y, f.x)), W = stripB[i].y; if (l < stripB[i].x + 100. && abs(x) < W + 60.) { if (l < stripB[i].x + 1. && abs(x) < W + .8) return; tall = .13 + .07 * k; col = vec3(.072, .115, .032) * (step(.5, fract(dot(o, f) / 24.)) * .12 + .92); if (x > 0. && abs(l - 140.) < 8. && x < W + 40.) return; } if (l < 172. && x > W + 31. && x < W + 113.) return; }
  int blade = gl_VertexID / 3, v = gl_VertexID % 3; vec2 br = hash2(id + float(blade) * 17.3), off = (br - .5) * patch_.x * 1.5; float turn = br.x * 6.28 + br.y * 9., wide = (.024 + .016 * br.y) * (1. + away / 20.), H = tall * (.7 + .6 * br.x) * fade; vec2 d = vec2(cos(turn), sin(turn)); vec2 wind = vec2(.8, .6) * (sin(time * 1.7 + w.x * .21 + w.y * .16) * .5 + .5) * (textureLod(noise, w / 90. - time * .02, 0.).b) * .42; tip = v == 2 ? 1. : 0.;
  pos = vec3(w.x + off.x, h - .03, w.y + off.y); if (v == 2) pos += vec3((d.y * .28 + wind.x) * H, H, (d.x * .28 + wind.y) * H); else pos.xz += d * wide * (v == 0 ? -1. : 1.);
  tint = col * mix(.55, 1.55, tip) * (.8 + .4 * br.y); if (use.a < .4 && use.g < .3 && br.x > .994 && tip > .5) tint = mix(vec3(.6, .5, .1), vec3(.6), step(.5, k)); gl_Position = view * vec4(pos, 1);
}`;
export const grassF = HEAD + FRAME + LIGHT + `
in vec3 pos, tint; in float tip; out vec4 colour;
void main() { vec3 n = vec3(0, 1, 0), v = normalize(pos - eye); float l = max(sunDir.y, 0.) * sunlight(pos, n); vec3 q = tint * (sunCol * l * (1. + .5 * tip * pow(max(dot(v, sunDir), 0.), 4.)) + around(n)); colour = vec4(air(q, pos), 1); }`;

// ---------------------------------------------------------------- lamps: always at least a couple of pixels wide
export const lampV = HEAD + FRAME + SKY + `
layout(location=0) in vec4 at; layout(location=1) in vec4 c; out vec4 tint;   // kind in c.a: 0 steady at night, 1 blinks, 2 always, 3 landing guide
void main() {
  gl_Position = view * vec4(at.xyz, 1); float d = distance(eye, at.xyz), k = c.a * 255., on = k > 1.5 ? 1. : night; vec3 col = c.rgb;
  if (k > .5 && k < 1.5) on *= smoothstep(.55, .95, sin(time * 3. + at.x));
  if (k > 2.5) { float a = (eye.y - at.y) / max(distance(eye.xz, at.xz), 1.); col = a > at.w ? vec3(1.) : vec3(1., .04, .02); on = 1.6; gl_PointSize = 1.; }
  float px = (k > 2.5 ? 1.3 : k > 1.5 ? 1.1 : at.w) * lens.z / d, s = max(px, 2.2 * lens.w); tint = vec4(col * on * (k > 1.5 ? 3.2 : 2.1) * min(1., pow(px * 7. / s, .75)) * exp(-d * haze * .7), 0); gl_PointSize = on < .01 || d > 26000. ? 0. : min(s * 2.4, 90.); if (on < .01) gl_Position = vec4(2, 2, 2, 1);
}`;
export const lampF = HEAD + `in vec4 tint; out vec4 colour; void main() { float r = length(gl_PointCoord - .5) * 2.; colour = tint * (smoothstep(.45, .3, r) + .22 * pow(max(1. - r, 0.), 2.)); }`;

// ---------------------------------------------------------------- clouds, sky
export const cloudV = HEAD + FRAME + LIGHT + `
layout(location=0) in vec4 at; layout(location=1) in vec4 more; uniform mat3 turn; uniform float close; out vec2 uv; out vec4 lit; flat out vec3 sunOn; flat out vec2 seed; out vec3 pos;
void main() {                                            // more: height in the cloud, seed, thickness, how much sun gets here
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; uv = q; float d = distance(eye, at.xyz); seed = vec2(more.y, fract(more.y * 17.3));
  float a = more.y * 40., C = cos(a), S = sin(a); vec2 r = q; pos = at.xyz + (turn[0] * r.x + turn[1] * r.y * .82) * at.w; gl_Position = view * vec4(pos, 1);
  sunOn = vec3(dot(turn[0], sunDir), dot(turn[1], sunDir), dot(turn[2], sunDir)); lit = vec4(more.x, more.w, smoothstep(40. * close, 420. * close, d) * smoothstep(21000., 16000., d) * more.z, d);
}`;
export const cloudF = HEAD + FRAME + SKY + `
uniform vec3 dye;                                          // 0 for a cloud; orange smoke has a colour
in vec2 uv; in vec4 lit; flat in vec3 sunOn; flat in vec2 seed; in vec3 pos; out vec4 colour;
void main() {
  float r = length(uv); if (r > 1.) discard; vec4 a = texture(noise, uv * .19 + seed), b = texture(noise, uv * .55 + seed.yx + time * .001);
  float dens = 1. - r + (a.b - .5) * 1.05 + (b.b - .5) * .45, k = smoothstep(.12, .62, dens) * lit.z; if (k < .004) discard;
  vec3 n = normalize(vec3(uv * .8 + (a.rg - .5) * .8 + (b.rg - .5) * .6, sqrt(max(1. - r * r, 0.)) + .6)); float s = dot(n, sunOn) * .5 + .5, up = clamp(lit.x + uv.y * .22, 0., 1.);
  vec3 v = normalize(pos - eye); float back = pow(max(dot(v, disc.xyz), 0.), 10.);
  vec3 c = sunCol * (s * s * .72 + .16) * mix(.62, 1.08, up) * lit.y + amb * mix(.85, 1.25, up); c += sunCol * back * (1. - smoothstep(.1, .8, dens)) * .8;
  c = c * .82 * (1. + dye); colour = vec4(air(c, pos) * k, k);
}`;
export const skyV = `#version 300 es
out vec2 p; void main() { p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(p, 1, 1); }`;
export const skyF = HEAD + FRAME + SKY + HASH + `
uniform mat3 turn; uniform float aurora; in vec2 p; out vec4 colour;
void main() {
  vec3 v = normalize(turn * vec3(p * lens.xy, -1)), c = skyAt(v); float s = dot(v, disc.xyz);
  float low = smoothstep(-.02, .01, v.y); c += glow4.rgb * 30. * smoothstep(.99993, .99997, s) * low * (1. - night);
  if (night > .05 && v.y > 0.) {
    vec3 q = abs(v), w = v / max(q.x, max(q.y, q.z)); vec2 g = (q.y > max(q.x, q.z) ? w.xz : q.x > q.z ? w.yz + 9. : w.xy + 19.) * 90., id = floor(g), o = fract(g) - .5 - (hash2(id) - .5) * .7; float h = hash(id + 3.), sz = .05 + .1 * pow(fract(h * 91.), 6.);
    c += mix(vec3(.7, .8, 1.), vec3(1., .85, .7), fract(h * 37.)) * step(.86, h) * smoothstep(sz, sz * .3, length(o)) * (.25 + 1.6 * pow(fract(h * 53.), 5.)) * night * smoothstep(0., .25, v.y);
    float m = dot(v, moon.xyz); if (m > .9995) { vec3 e = normalize(cross(vec3(0, 1, 0), moon.xyz)), u = cross(moon.xyz, e); vec2 t = vec2(dot(v, e), dot(v, u)) / .021; float r = length(t); if (r < 1.) c = mix(c, vec3(1.25, 1.22, 1.1) * (.55 + .6 * texture(noise, t * .13 + .3).b) * (.35 + .65 * sqrt(1. - r * r)), smoothstep(1., .93, r) * night); } c += vec3(.10, .13, .2) * pow(max(m, 0.), 300.) * night;
    if (aurora > 0.) {                                   // the same northern lights as on the homepage
      vec2 dir = v.xz / (v.y + .16); for (int i = 0; i < 14; i++) { float k = float(i) / 14.; vec2 q2 = dir * (1. + k * .55); float w1 = texture(noise, q2 * .035 + vec2(time * .0011, 0)).b, w2 = texture(noise, q2 * .11 + vec2(-time * .0017, w1 * .6)).b, band = exp(-pow((w1 - .5 + (w2 - .5) * .22) * 24., 2.)); c += mix(vec3(.05, .75, .28), vec3(.42, .08, .6), smoothstep(.1, .9, k)) * band * (1. - k) * .085 * aurora * night * smoothstep(.04, .3, v.y) * smoothstep(1.6, -.4, v.z * 1.4 + .4) * (.55 + .9 * texture(noise, q2 * .9 + k * .02).b); }
    }
  }
  colour = vec4(c, 1);
}`;

// ---------------------------------------------------------------- from light to picture
export const downF = HEAD + `uniform sampler2D from; uniform vec2 px; uniform float first; in vec2 p; out vec4 colour;
void main() { vec2 u = p * .5 + .5; vec3 c = vec3(0); for (int i = 0; i < 4; i++) { vec3 s = min(texture(from, u + (vec2(i & 1, i >> 1) * 2. - 1.) * px).rgb, 40.); if (first > .5) { float l = max(s.r, max(s.g, s.b)); s *= max(l - 1.05, 0.) / max(l, .001); } c += s; } colour = vec4(c * .25, 1); }`;
export const upF = HEAD + `uniform sampler2D from; uniform vec2 px; in vec2 p; out vec4 colour;
void main() { vec2 u = p * .5 + .5; vec3 c = texture(from, u).rgb * 4.; for (int i = 0; i < 4; i++) { vec2 o = (vec2(i & 1, i >> 1) * 2. - 1.) * px; c += texture(from, u + o).rgb + 2. * texture(from, u + vec2(o.x, 0) * float(i & 1) + vec2(0, o.y) * float(1 - (i & 1))).rgb; } colour = vec4(c / 16., 1); }`;
export const finishF = HEAD + HASH + `uniform sampler2D from, bloom; uniform vec2 px; uniform vec4 sunAt; uniform float bloomOn, exposure, sharp, raw; in vec2 p; out vec4 colour;
vec3 film(vec3 x) { x *= exposure; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
vec3 look(vec2 u) { vec3 c = texture(from, u).rgb; return raw > .5 ? c : pow(film(c), vec3(1. / 2.2)); }
void main() {
  vec2 u = p * .5 + .5; vec3 c = texture(from, u).rgb;
  if (bloomOn > .5) {
    c += texture(bloom, u).rgb * .15;
    if (sunAt.z > 0.) { vec2 d = (sunAt.xy - u) / 18.; vec3 s = vec3(0); float w = 1., q = hash(gl_FragCoord.xy); vec2 t = u + d * q; for (int i = 0; i < 16; i++) { s += textureLod(bloom, t, 0.).rgb * w; w *= .93; t += d; } c += s * .013 * sunAt.z; }
  }
  if (raw < .5) c = pow(film(c), vec3(1. / 2.2));
  if (sharp > 0.) { vec3 n = look(u + vec2(0, px.y)), s = look(u - vec2(0, px.y)), e = look(u + vec2(px.x, 0)), w = look(u - vec2(px.x, 0)), me = look(u), lo = min(me, min(min(n, s), min(e, w))), hi = max(me, max(max(n, s), max(e, w))); vec3 k = sqrt(clamp(min(lo, 1. - hi) / max(hi, .001), 0., 1.)) * sharp; c += (me * 4. - n - s - e - w) * k * .22; }
  // The film's colours: calmer greens, cool shadows, warm lights, a little more contrast
  float leafy = max(0., c.g - max(c.r, c.b)); c.g -= leafy * .32; c.r += leafy * .07; float l = dot(c, vec3(.3, .59, .11)); c += mix(vec3(-.016, .001, .024), vec3(.026, .012, -.012), smoothstep(.12, .6, l) * (1. - smoothstep(.7, .98, l))); c = clamp(c, 0., 1.); c = mix(c, c * c * (3. - 2. * c), .24) * 1.03;
  vec2 v = p * vec2(.75, .7); c *= 1. - dot(v, v) * .24; c += (hash(gl_FragCoord.xy + 7.) - .5) / 255.; colour = vec4(c, 1);
}`;

/** The large ones, made ready before they are needed (Gfx.warm). */
export const PROGRAMS = [['land', landV, landF], ['thing', thingV, thingF], ['thingShadow', thingV, thingBlackF], ['plane', planeV, planeF], ['parked', thingV, parkedF], ['glass', planeV, glassF], ['planeShadow', planeV, blackF], ['hills', skyV, hillsF], ['grass', grassV, grassF], ['cloud', cloudV, cloudF], ['sky', skyV, skyF], ['lamp', lampV, lampF], ['down', skyV, downF], ['up', skyV, upF], ['finish', skyV, finishF]];
