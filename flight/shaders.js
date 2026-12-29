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

// ---------------------------------------------------------------- land and sea
export const landV = HEAD + FRAME + `
layout(location=0) in vec3 g; uniform vec4 chunk; uniform sampler2D heights; uniform float cell; out vec3 pos;
void main() {
  vec2 w = chunk.xy + g.xy * chunk.z; ivec2 m = textureSize(heights, 0) - 1; float h = texelFetch(heights, clamp(ivec2(floor((w - land.xy) / cell + .5)), ivec2(0), m), 0).r;
  pos = vec3(w.x, max(h, 0.), w.y); gl_Position = view * vec4(pos.x, pos.y - g.z * chunk.w, pos.z, 1);
}`;
export const landF = HEAD + FRAME + LIGHT + HASH + `
in vec3 pos; out vec4 colour;
uniform sampler2D heights, normals, uses, digits, sides; uniform float cell; uniform vec4 stripA[6], stripB[6]; uniform int strips, place;
const float D = 6.2831853;
vec3 sea(vec3 p, float h, float lit) {
  vec3 v = p - eye; float d = length(v); v /= d; float near = exp(-d / 900.), mid = exp(-d / 5000.);
  vec2 a = texture(noise, p.xz / 61. + time * vec2(.011, .006)).rg - .5, b = texture(noise, p.zx / 173. - time * vec2(.005, .008)).rg - .5, c = texture(noise, p.xz / 1310. + time * .0016).rg - .5;
  vec2 s = a * .5 * near + b * .42 * mid + c * .22; vec3 n = normalize(vec3(s.x, 1, s.y));
  float f = .02 + .98 * pow(1. - max(-dot(v, normalize(vec3(s.x * .6, 1, s.y * .6))), 0.), 5.); vec3 r = reflect(v, n); r.y = abs(r.y);
  float deep = clamp(-h / 14., 0., 1.); vec3 body = mix(vec3(.10, .34, .30), vec3(.012, .06, .10), sqrt(deep)); if (place == 1) body = vec3(.07, .085, .06);
  vec3 q = body * (sunCol * max(sunDir.y, 0.) * lit * .55 + amb * .9);
  q = mix(q, skyAt(r) * .9, f);
  float rough = mix(.006, .0012, near), g = max(dot(r, sunDir), 0.); q += sunCol * lit * (pow(g, mix(260., 900., near)) * 9. + pow(g, 40.) * .22) * (.15 + f);
  float shore = smoothstep(-1.5, -.05, h), wave = texture(noise, p.xz / 47. + vec2(0, time * .012)).b; q = mix(q, vec3(.85) * (sunCol * lit * .3 + amb), smoothstep(.62, .75, shore * .55 + wave * .6 * step(.02, shore)) * .8 * (place == 1 ? .2 : 1.));
  return q;
}
void main() {
  vec2 at = (pos.xz - land.xy) / land.z + .5 * cell / land.z; vec2 d2 = abs(at - .5); bool out_ = max(d2.x, d2.y) > .5;
  float h = out_ ? -60. : texture(heights, at).r, d = distance(eye, pos);
  if (h < 0.) { float l = land.w > 0. ? sunlight(pos, vec3(0, 1, 0)) : cloudShade(pos); colour = vec4(air(sea(pos, h, l), pos), 1); return; }
  vec4 nt = texture(normals, at), use = texture(uses, at);
  vec3 n = vec3(nt.xy * 2. - 1., 0); n = vec3(n.x, sqrt(max(1. - dot(n.xy, n.xy), .02)), n.y); float steep = 1. - n.y;
  vec4 a = texture(noise, pos.xz / 23.), b = texture(noise, pos.xz / 197.), c = texture(noise, pos.zx / 1730.), e = texture(noise, pos.xz / 3.7);
  if (place == 0) {                                      // cliffs are painted from the side, or their pattern would stretch
    float k = smoothstep(.16, .30, steep), w = smoothstep(-.12, .12, abs(n.x) - abs(n.z)); vec4 sa = mix(texture(noise, pos.xy / vec2(34., 52.)), texture(noise, pos.zy / vec2(34., 52.)), w), sb = mix(texture(noise, pos.xy / vec2(240., 310.)), texture(noise, pos.zy / vec2(240., 310.)), w);
    a = mix(a, sa, k); b = mix(b, sb, k);
  }
  float near = exp(-d / 160.), mid = exp(-d / 1400.);
  // Meadow, then farms, woods, sand, rock, snow
  vec3 q = mix(vec3(.062, .098, .026), vec3(.125, .145, .048), clamp(c.b * 1.5 - .25 + (b.b - .5) * .6, 0., 1.)); q *= .8 + .4 * mix(.5, a.b, mid) + (e.b - .5) * .5 * near;
  float rough = .35;
  if (use.a > .02 && place == 0) {
    vec2 w = pos.xz + vec2(texture(noise, pos.xz / 5200.).b, texture(noise, pos.zx / 5200. + .4).b) * 420., id = floor(w / 230.), best = vec2(0); float m1 = 9., m2 = 9.;
    for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) { vec2 o = id + vec2(i, j), k = o + .5 + (hash2(o) - .5) * .72 - w / 230.; float r = max(abs(k.x * .9 + k.y * .3), abs(k.y * .9 - k.x * .3)); if (r < m1) { m2 = m1; m1 = r; best = o; } else m2 = min(m2, r); }
    float kind = hash(best), turn = hash(best + 7.) * 3.14, line = dot(pos.xz, vec2(cos(turn), sin(turn)));
    vec3 f = kind < .3 ? vec3(.33, .245, .095) : kind < .5 ? vec3(.075, .13, .03) : kind < .66 ? vec3(.145, .175, .055) : kind < .8 ? vec3(.135, .09, .055) : kind < .94 ? vec3(.21, .21, .07) : vec3(.20, .15, .27);
    f *= .85 + .3 * hash(best + 3.); float rows = .5 + .5 * sin(line * (kind < .3 ? 1.05 : 2.1)); f *= 1. - .3 * rows * exp(-d / (kind < .3 ? 420. : 210.)); f *= .85 + .3 * b.b; f += (e.b - .5) * .1 * near;
    float hedge = smoothstep(.05, .028, m2 - m1); f = mix(f, vec3(.035, .065, .018), hedge * .85); q = mix(q, f, smoothstep(.35, .6, use.a));
  }
  float wood = smoothstep(.12, .6, use.g + (a.b - .5) * .35); vec3 leaf = mix(vec3(.022, .05, .014), vec3(.05, .095, .025), smoothstep(.3, .75, b.b)) * (.55 + .95 * mix(.5, a.b, mid)); q = mix(q, leaf, wood * .92);
  float sand = 1. - smoothstep(2.4, 4.2, h + (b.b - .5) * 2.); if (place == 0) q = mix(q, vec3(.52, .43, .28) * (.8 + .3 * a.b), sand);
  if (place == 0) {
    float rock = smoothstep(.17, .30, steep + (a.b - .5) * .09 + (b.b - .5) * .08); vec3 stone = mix(vec3(.17, .155, .14), vec3(.30, .28, .25), b.b) * (.62 + .30 * smoothstep(.3, .7, a.b) + .22 * smoothstep(.45, .55, fract(h / 46. + b.b * 1.3)) + .5 * (c.b - .5)); q = mix(q, stone, rock);
    float snow = smoothstep(640., 800., h + (b.b - .5) * 190. + n.z * -120.) * (1. - smoothstep(.27, .42, steep + (a.b - .5) * .1)); q = mix(q, vec3(.83, .87, .94), snow); rough = mix(rough, .7, snow);
    if (h > 560. && distance(pos.xz, vec2(9300, -8600)) < 700.) q = mix(q, vec3(.09, .06, .05), smoothstep(560., 330., distance(pos.xz, vec2(9300, -8600))));
  }
  vec3 bump = vec3(a.r - .5, 0, a.g - .5) * mid * (.35 + 1.1 * wood) * (1. - min(steep * 2.5, .8)) + vec3(e.r - .5, 0, e.g - .5) * near * .5 + vec3(b.r - .5, 0, b.g - .5) * .3 * (wood + steep) + vec3(c.r - .5, 0, c.g - .5) * steep * 1.2; vec3 glow = vec3(0); float gloss = 0., flat_ = 0.;
  // Streets: the city has square blocks, the suburbs of London long ones
  if (use.b > .02) {
    float t = smoothstep(.45, .55, use.b); vec2 B = place == 1 ? vec2(64., 150.) : vec2(120.), u = pos.xz, g = abs(mod(u + B * .5, B) - B * .5); float r = min(g.x, g.y), w = place == 1 ? 4. : 9.;
    vec2 cellId = floor(u / B); float park = step(.86, hash(cellId + 4.)); vec3 lot = place == 1 ? mix(vec3(.075, .115, .035), vec3(.14, .13, .10), b.b) * (.7 + .5 * a.b) : mix(vec3(.21, .205, .195) * (.85 + .3 * a.b), vec3(.08, .15, .03) * (.8 + .5 * a.b), park);
    if (place == 1) { vec2 l = mod(u, B); float k = min(l.x, B.x - l.x), roof = smoothstep(8.5, 9., k) * smoothstep(19., 18.5, k) * smoothstep(9., 10., min(l.y, B.y - l.y)); vec2 id = floor(vec2(u.x / B.x * 2., u.y / 6.)); lot = mix(lot, mix(vec3(.2, .1, .07), vec3(.15, .14, .14), hash(id)) * (l.x < B.x * .5 == k < 13.7 ? 1.25 : .75), roof * (1. - park)); if (park > .5) lot = vec3(.085, .14, .035) * (.7 + .6 * a.b); }
    float road = smoothstep(w + .3, w - .3, r), walk = smoothstep(w + 4., w + 3.6, r) * (1. - road); vec3 s = mix(lot, vec3(.27, .265, .25), walk * .8); vec3 tar = vec3(.062, .064, .068) * (.85 + .3 * a.b);
    float dash = step(r, .16) * step(3., mod(g.x < g.y ? u.y : u.x, 7.)) * exp(-d / 350.); tar = mix(tar, vec3(.6), dash); s = mix(s, tar, road); q = mix(q, s, t); bump *= 1. - t; flat_ = t * (1. - park);
    if (night > .02) { vec2 lp = mod(u, 30.) - 15.; float along = g.x < g.y ? lp.y : lp.x; glow += vec3(1., .55, .2) * t * night * (exp(-(along * along + pow(r - w, 2.)) / 60.) * .5 * smoothstep(26., 10., r) + .035); }
  }
  float road = use.r * 51.; if (road < 15.) road = abs(texture(sides, at).r * 255. - 127.5) / 2.5;
  if (road < 12. && place == 0) { float w = smoothstep(5.8, 5.2, road); vec3 tar = vec3(.07, .072, .076) * (.85 + .3 * a.b); tar = mix(tar, vec3(.62), smoothstep(.22, .1, road) * exp(-d / 300.) * .8); tar = mix(tar, vec3(.62), smoothstep(.14, .06, abs(road - 4.7)) * exp(-d / 260.) * .8); q = mix(mix(q, vec3(.2, .17, .11), smoothstep(8., 6.4, road) * .7), tar, w); bump *= 1. - w; }
  // Runways
  for (int i = 0; i < 6; i++) {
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

// ---------------------------------------------------------------- buildings, trees, boats and the planes
const SURFACE = `
vec3 surface(vec3 p, vec3 loc, vec3 N, vec3 ln, vec3 tint, int kind, float seed, vec3 size) {
  vec3 v = normalize(p - eye); if (dot(v, N) > 0.) N = -N; float d = distance(eye, p), lit = max(dot(N, sunDir), 0.); if (kind == 2) lit = lit * .75 + .22;
  lit *= sunlight(p, N); vec3 c = tint, glow = vec3(0); float gloss = 0.;
  if (kind == 1) {                                       // walls with windows: floors of 3.4 metres
    vec3 a = abs(ln); float side = step(a.y, .5), run = a.x > a.z ? loc.z : loc.x, wide = a.x > a.z ? size.z : size.x; vec2 bay = vec2(wide / max(1., floor(wide / 3.6)), 3.4), u = vec2(run + wide * .5, loc.y) / bay, id = floor(u), f = fract(u), w = fwidth(u);
    float style = fract(seed * 7.13), blur = smoothstep(.25, .8, max(w.x, w.y)); vec2 lo = style < .4 ? vec2(.0, .28) : style < .7 ? vec2(.2, .22) : vec2(.08, .12), hi = 1. - lo * vec2(1., .55);
    vec2 s = smoothstep(lo - w, lo + w, f) * smoothstep(hi + w, hi - w, f); float glass = mix(s.x * s.y, (hi.x - lo.x) * (hi.y - lo.y), blur) * side * step(loc.y, size.y - 1.2) * step(1., loc.y + style);
    float r = hash(id + seed * 91.); vec3 pane = vec3(.035, .05, .065) * (.6 + r * .8); c = mix(c * (.9 + .1 * hash(floor(u * 4.))), pane, glass); gloss = glass * .85;
    float on = step(.58, hash(id * 1.7 + seed * 13. + a.x * 5.)); glow = mix(vec3(1., .62, .28), vec3(.8, .85, 1.), step(.8, r)) * mix(on * (.4 + r), .13, blur) * glass * night * 1.2;
    if (a.y > .5 && ln.y > 0.) c = vec3(.2, .2, .2) * (.8 + .3 * hash(floor(loc.xz / 3.))); c *= .72 + .28 * smoothstep(0., 9., loc.y);
  } else if (kind == 2) { vec3 q = floor(loc * 2.2); c *= .72 + .56 * hash(q.xz + q.y * 7.); }
  else if (kind == 3) glow = tint * night * 2.6;
  else if (kind == 4) { gloss = .62; c *= .74; }                       // paint
  else if (kind == 5) { gloss = .95; }                   // glass
  else if (kind == 6) gloss = .4;                        // metal, tyres
  else if (kind == 7) glow = tint * 2.4;
  else if (kind == 8) { vec3 a = abs(ln); float run = a.x > a.z ? loc.z : loc.x, y = loc.y; vec2 u = vec2(run / 2.6, y / 2.8), f = fract(u + .5); float w = step(.3, f.x) * step(f.x, .7) * step(.35, f.y) * step(f.y, .8) * step(a.y, .4) * step(.8, y); float r = hash(floor(u + .5) + seed * 50.); c = mix(c, vec3(.05, .06, .07), w * exp(-d / 700.)); gloss = w * .6 * exp(-d / 700.); glow = vec3(1., .6, .26) * w * step(.45, r) * night * 1.4; }
  vec3 q = c * (sunCol * lit + around(N));
  if (gloss > 0.) { vec3 r = reflect(v, N); float f = kind == 5 ? .12 + .8 * pow(1. - abs(dot(v, N)), 4.) : gloss * (.07 + .8 * pow(1. - abs(dot(v, N)), 5.)); vec3 sky = r.y > 0. ? skyAt(r) : mix(skyAt(vec3(r.x, .01, r.z)), amb * vec3(.35, .4, .25), min(-r.y * 6., 1.)); q = mix(q, sky, f); q += sunCol * min(lit, 1.) * pow(max(dot(r, sunDir), 0.), kind == 6 ? 40. : 380.) * gloss * (kind == 6 ? .5 : 5.); }
  return q + glow;
}`;
export const thingV = HEAD + FRAME + `
layout(location=0) in vec3 v; layout(location=1) in vec4 n; layout(location=2) in vec4 c; layout(location=3) in vec4 at; layout(location=4) in vec4 size4; layout(location=5) in vec4 dye;
out vec3 pos, loc, nor, ln, tint; flat out int kind; flat out float seed; flat out vec3 size;
void main() {
  size = size4.xyz; seed = size4.w; kind = int(n.w * 127. + .5); vec3 q = v * size; ln = n.xyz; vec3 m = n.xyz / max(size, .001);
  if (kind == 2) { float s = sin(time * 1.3 + at.x * .05 + at.z * .07) * .012 * q.y; q.x += s; q.z += s * .6; }
  if (kind == 9) { float a = time * 1.6 + seed * 6.; q.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.xy; m.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * m.xy; kind = 4; }
  loc = q; float S = sin(at.w), C = cos(at.w); pos = at.xyz + vec3(q.x * C + q.z * S, q.y, -q.x * S + q.z * C); nor = normalize(vec3(m.x * C + m.z * S, m.y, -m.x * S + m.z * C)); tint = c.a > .5 ? c.rgb * c.rgb * dye.rgb : c.rgb * c.rgb; if (kind == 9) kind = 4;
  gl_Position = view * vec4(pos, 1);
}`;
export const thingF = HEAD + FRAME + LIGHT + HASH + SURFACE + `
in vec3 pos, loc, nor, ln, tint; flat in int kind; flat in float seed; flat in vec3 size; out vec4 colour;
void main() { colour = vec4(air(surface(pos, loc, normalize(nor), ln, tint, kind, seed, size), pos), 1); }`;
export const planeV = HEAD + FRAME + `
layout(location=0) in vec3 v; layout(location=1) in vec4 n; layout(location=2) in vec4 c; uniform mat4 model; out vec3 pos, loc, nor, tint; flat out int kind;
void main() { loc = v; kind = int(n.w * 127. + .5); pos = (model * vec4(v, 1)).xyz; nor = mat3(model) * n.xyz; tint = c.rgb * c.rgb; gl_Position = view * vec4(pos, 1); }`;
export const planeF = HEAD + FRAME + LIGHT + HASH + SURFACE + `
in vec3 pos, loc, nor, tint; flat in int kind; uniform float fade; out vec4 colour;
void main() { colour = vec4(air(surface(pos, loc, normalize(nor), vec3(0), tint, kind, 0., vec3(1)), pos), 1) * fade; }`;
export const blackF = HEAD + `void main() {}`;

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
  vec3 n = normalize(vec3(uv + (a.rg - .5) * 1.1 + (b.rg - .5) * .7, sqrt(max(1. - r * r, 0.)) + .25)); float s = dot(n, sunOn) * .5 + .5, up = clamp(lit.x + uv.y * .22, 0., 1.);
  vec3 v = normalize(pos - eye); float back = pow(max(dot(v, disc.xyz), 0.), 10.);
  vec3 c = sunCol * (s * s * .55 + .12) * mix(.3, 1.05, up) * lit.y + amb * mix(.75, 1.25, up); c += sunCol * back * (1. - smoothstep(.1, .8, dens)) * .8;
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
    c += texture(bloom, u).rgb * .11;
    if (sunAt.z > 0.) { vec2 d = (sunAt.xy - u) / 18.; vec3 s = vec3(0); float w = 1., q = hash(gl_FragCoord.xy); vec2 t = u + d * q; for (int i = 0; i < 16; i++) { s += textureLod(bloom, t, 0.).rgb * w; w *= .93; t += d; } c += s * .013 * sunAt.z; }
  }
  if (raw < .5) c = pow(film(c), vec3(1. / 2.2));
  if (sharp > 0.) { vec3 n = look(u + vec2(0, px.y)), s = look(u - vec2(0, px.y)), e = look(u + vec2(px.x, 0)), w = look(u - vec2(px.x, 0)), me = look(u), lo = min(me, min(min(n, s), min(e, w))), hi = max(me, max(max(n, s), max(e, w))); vec3 k = sqrt(clamp(min(lo, 1. - hi) / max(hi, .001), 0., 1.)) * sharp; c += (me * 4. - n - s - e - w) * k * .22; }
  vec2 v = p * vec2(.75, .7); c *= 1. - dot(v, v) * .13; c += (hash(gl_FragCoord.xy + 7.) - .5) / 255.; colour = vec4(c, 1);
}`;
