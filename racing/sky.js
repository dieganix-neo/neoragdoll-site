// The light: where the sun and moon are at any hour, the sky they make, and the reflections every surface takes from it.
import { Mesh, SphereGeometry, ShaderMaterial, BackSide, Color, Vector3, Scene, DirectionalLight, FogExp2, PMREMGenerator } from '/vendor/three-racing.js?v=20261229033228';

// hour: [above, horizon, light, how bright the light is, how bright the shade is, exposure, stars]
const HOURS = [
  [0, '#02040d', '#0c1a33', '#a9c4ff', .75, .95, 1.25, 1], [4.6, '#02040d', '#0c1a33', '#a9c4ff', .75, .95, 1.25, 1], [5.5, '#131f4a', '#5a4366', '#ff9a66', .02, .9, 1.15, .45],
  [6.6, '#27488f', '#f0a070', '#ffa564', 1.9, .85, 1, 0], [8.2, '#2c62b4', '#dcd3c4', '#ffd9a6', 3.5, .8, .92, 0], [11, '#1f5cb8', '#a9cbe8', '#fff3e2', 4.3, .8, .86, 0], [15, '#2360b8', '#b4cee4', '#ffeed4', 4.2, .8, .88, 0],
  [17.4, '#2d5aa4', '#f0c493', '#ffc88c', 3.9, .95, 1.05, 0], [18.8, '#263c80', '#f68a50', '#ff8a45', 2.6, 1, 1.15, 0], [19.6, '#141f52', '#b2506a', '#ff6a40', .02, .9, 1.12, .3], [20.8, '#040817', '#13213f', '#a9c4ff', .6, .95, 1.25, .9], [24, '#02040d', '#0c1a33', '#a9c4ff', .75, .95, 1.25, 1],
];
const VERT = `varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }`;
const FRAG = `
uniform vec3 up, low, sunCol, sun, moon, floorCol; uniform float stars, aurora, time, day, cloud, plain; varying vec3 d;
float h1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float no(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0., w = .5; for (int i = 0; i < OCT; i++) { a += w * no(p); p = p * 2.03 + 7.1; w *= .5; } return a; }
void main(){
  vec3 v = normalize(d); float y = max(v.y, 0.), s = max(dot(v, sun), 0.);
  vec3 c = mix(low, up, 1. - pow(1. - y, 3.4));
  c += low * .35 * exp(-y * 9.);
  c += sunCol * day * (.42 * pow(s, 6.) * exp(-y * 2.) * .6 + .5 * pow(s, 48.) + 1.6 * pow(s, 420.));
  if (plain < .5) {
    float disc = smoothstep(.99945, .9996, dot(v, sun)); c += sunCol * disc * 26. * day * step(0., v.y);
    float mo = dot(v, moon); if (mo > .99 && stars > .01) { float m = smoothstep(.99972, .99979, mo); vec2 q = (v.xy - moon.xy) * 90.; c = mix(c, vec3(.92, .95, 1.) * (1.5 + .7 * fbm(q + 3.)), m * stars); c += vec3(.35, .45, .7) * .22 * pow(mo, 900.) * stars; }
    if (stars > .01 && v.y > 0.) { vec2 q = v.xz / (v.y + .55) * 95., i = floor(q); float r = h1(i); if (r > .955) { vec2 o = fract(q) - .5 - (vec2(h1(i + 3.), h1(i + 9.)) - .5) * .7; float w = max(fwidth(q.x) + fwidth(q.y), .02) * .55; c += vec3(.85, .92, 1.) * smoothstep(w + .05, w * .2, length(o)) * stars * (r - .95) * 34. * (.75 + .25 * sin(time * 2. + r * 900.)); } }
    if (aurora > .01 && v.y > .03) {
      vec3 g = vec3(0.); vec2 q = v.xz / (v.y + .22);
      for (int i = 0; i < BANDS; i++) { float f = float(i) / float(BANDS); vec2 p = q * (1. + f * .55); float w = no(p * .9 + time * .02) * 3.2 + no(p * 2.4 - time * .035) * .9; float a = pow(1. - abs(sin(p.x * .9 + p.y * .55 + w)), 9.) * (.45 + .75 * no(vec2(p.x * 9. + w * 2., time * .25))); g += a * mix(vec3(.07, 1., .38), vec3(.5, .13, .95), smoothstep(.12, .85, f)) * (1. - f) * 1.5; }
      c += g * aurora * (9. / float(BANDS)) * .34 * smoothstep(.03, .28, v.y) * smoothstep(1., .6, v.y);
    }
    if (cloud > .01 && v.y > .015) {
      vec2 q = v.xz / (v.y + .12) * 1.15 + time * .004; float n = fbm(q) + .22 * fbm(q * 3.7) - .1, a = smoothstep(1. - cloud, 1.22 - cloud * .8, n), lit = clamp((n - fbm(q + sun.xz * .22)) * 2.6 + .55, 0., 1.);
      vec3 k = mix(mix(low, up, .55) * .75, sunCol * (.22 + .5 * day) + low * .55, lit) + sunCol * day * pow(s, 14.) * (1. - a) * .9;
      c = mix(c, k, a * smoothstep(.015, .2, v.y) * .92);
    }
  }
  c = mix(c, floorCol, smoothstep(0., -.06, v.y) * plain);
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function makeSky(renderer, scene) {
  const U = {}; for (const k of ['up', 'low', 'sunCol', 'floorCol']) U[k] = { value: new Color() }; U.sun = { value: new Vector3() }; U.moon = { value: new Vector3() }; for (const k of ['stars', 'aurora', 'time', 'day', 'cloud', 'plain']) U[k] = { value: 0 };
  const make = plain => new ShaderMaterial({ uniforms: { ...U, plain: { value: plain } }, vertexShader: VERT, fragmentShader: FRAG, side: BackSide, depthWrite: false, defines: { OCT: 4, BANDS: 18 } });
  const mat = make(0), dome = new Mesh(new SphereGeometry(10, 32, 20), mat); dome.frustumCulled = false; dome.renderOrder = 50; scene.add(dome);
  const small = new Scene(); small.add(new Mesh(dome.geometry, make(1)));   // the sky without its small lights, for reflections
  const sun = new DirectionalLight(0xffffff, 1); scene.add(sun, sun.target); scene.fog = new FogExp2(0x8899aa, .0012);
  let pm = null, env = null;
  const mix = (a, b, f) => a + (b - a) * f, A = new Color(), B = new Color();
  const sky = { sun, dome, U, night: 0, dir: new Vector3(), exposure: 1,
    detail(level) { mat.defines.OCT = [2, 3, 4, 5][level]; mat.defines.BANDS = [6, 10, 18, 26][level]; mat.needsUpdate = true; },
    // storm: 0 clear to 1 pouring. mist: 0 to 1
    set(hour, look, storm = 0, mist = 0) {
      hour = ((hour % 24) + 24) % 24; const i = HOURS.findIndex((h, k) => hour <= HOURS[k + 1][0]), a = HOURS[i], b = HOURS[i + 1], f = (hour - a[0]) / (b[0] - a[0]);
      const blend = (k, out) => out.copy(A.set(a[k])).lerp(B.set(b[k]), f), n = k => mix(a[k], b[k], f);
      blend(1, U.up.value); blend(2, U.low.value); blend(3, U.sunCol.value); U.stars.value = n(7);
      const u = (hour - 5.55) / 14, up = Math.sin(u * Math.PI) * .98, round = u * Math.PI + look.turn; U.sun.value.set(Math.cos(round) * Math.cos(up), Math.sin(up), Math.sin(round) * Math.cos(up)).normalize();
      const m = look.turn + 2.2 + (hour > 12 ? hour - 24 : hour) * .06; U.moon.value.set(Math.cos(m) * .8, .55, Math.sin(m) * .8).normalize();
      const isDay = hour > 5.5 && hour < 19.6; U.day.value = isDay ? Math.min(1, n(4) / 2) : Math.max(0, Math.min(1, U.sun.value.y * 8 + 1)) * .4; sky.dir.copy(isDay ? U.sun.value : U.moon.value); if (sky.dir.y < .1) { sky.dir.y = .1; sky.dir.normalize(); }
      const dull = Math.max(storm, mist * .8); let sunny = 1 - dull * .82;
      if (dull) { for (const k of [U.up.value, U.low.value]) { const g = k.r * .3 + k.g * .5 + k.b * .2; k.lerp(A.setRGB(g * .8, g * .86, g * .94), dull * .85).multiplyScalar(1 - .3 * storm); } U.up.value.lerp(U.low.value, dull * .5); U.sunCol.value.lerp(A.setRGB(.75, .8, .88), dull * .7); U.day.value *= 1 - dull * .9; U.stars.value *= 1 - dull; }
      if (look.haze && isDay) { U.low.value.lerp(A.set(look.haze), .35 * (1 - dull)); }
      U.cloud.value = mix(look.cloud, .97, dull); U.aurora.value = (look.aurora || 0) * Math.max(0, U.stars.value - .2) * 1.25;
      sun.color.copy(U.sunCol.value); sun.intensity = n(4) * sunny; sky.night = Math.max(0, Math.min(1, isDay ? 1 - n(4) / 2.4 : 1)); sky.night = Math.max(sky.night, dull * .55); sky.exposure = renderer.toneMappingExposure = n(6);
      U.floorCol.value.set(look.floor).multiplyScalar(.12 + .32 * Math.min(1, n(4) / 3.4)).lerp(U.low.value, .25);
      scene.fog.color.copy(U.low.value).lerp(U.up.value, .12).multiplyScalar(isDay ? .92 : .8); scene.fog.density = look.fog + storm * .0021 + mist * .013;
      scene.environmentIntensity = n(5) * (isDay ? 1 : 1.5);
      pm ||= new PMREMGenerator(renderer); const old = env, tm = renderer.toneMapping; env = pm.fromScene(small, 0, .1, 100); scene.environment = env.texture; old?.dispose();
    } };
  return sky;
}
