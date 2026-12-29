// What moves in the air and marks the road: tyre marks, smoke, dust, sparks, snow and the glow round lights.
import * as T from '/vendor/three-racing.js?v=20261229154127';

const dot = () => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); for (let i = 0; i <= 12; i++) g.addColorStop(i / 12, `rgba(255,255,255,${((1 - i / 12) ** 3).toFixed(4)})`); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); };
const points = (n, blending, map) => {
  const g = new T.BufferGeometry(), a = { position: 3, tint: 4, size: 1 }; for (const [k, s] of Object.entries(a)) { const b = new T.BufferAttribute(new Float32Array(n * s), s); b.setUsage(T.DynamicDrawUsage); g.setAttribute(k, b); }
  const m = new T.ShaderMaterial({ uniforms: { map: { value: map }, tall: { value: 800 } }, transparent: true, depthWrite: false, blending, vertexShader: 'attribute vec4 tint; attribute float size; uniform float tall; varying vec4 k; void main(){ k = tint; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = min(size * tall / max(-p.z, .4), tall * .6); }', fragmentShader: `uniform sampler2D map; varying vec4 k; void main(){ gl_FragColor = vec4(k.rgb, k.a * texture2D(map, gl_PointCoord).a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` });
  const o = new T.Points(g, m); o.frustumCulled = false; return o;
};
// Falling rain: points that wrap round the camera, each drawn as a streak along the way it moves on screen
const streaks = n => {
  const g = new T.BufferGeometry(), a = new Float32Array(n * 3).map(() => Math.random()); g.setAttribute('position', new T.BufferAttribute(a, 3));
  const m = new T.ShaderMaterial({ uniforms: { eye: { value: new T.Vector3() }, go: { value: new T.Vector3() }, time: { value: 0 }, tall: { value: 800 }, bright: { value: 1 } }, transparent: true, depthWrite: false,
    vertexShader: `uniform vec3 eye, go; uniform float time, tall; varying vec2 way; varying float a; void main(){
      vec3 box = vec3(36., 18., 36.), p = position * box + vec3(2., -17., 1.) * time * (.85 + .3 * position.x); p = mod(p - eye + box * .5, box) - box * .5 + eye;
      vec4 v = viewMatrix * vec4(p, 1.), q = projectionMatrix * v, r = projectionMatrix * viewMatrix * vec4(p + go * .012, 1.); gl_Position = q; vec2 s = r.xy / max(r.w, .1) - q.xy / max(q.w, .1); s.x *= projectionMatrix[1][1] / projectionMatrix[0][0]; way = normalize(s + vec2(0., -1e-5)); gl_PointSize = clamp(.75 * tall / max(-v.z, .6), 6., 190.); a = smoothstep(.8, 2.5, -v.z) * smoothstep(20., 9., -v.z); }`,
    fragmentShader: `uniform float bright; varying vec2 way; varying float a; void main(){ vec2 c = gl_PointCoord - .5; c.y = -c.y; float along = dot(c, way), off = abs(dot(c, vec2(-way.y, way.x))), w = max(fwidth(off), .008); gl_FragColor = vec4(vec3(.78, .84, .92) * bright, a * .3 * smoothstep(w * 1.6, w * .3, off) * smoothstep(.48, .1, abs(along))); if (gl_FragColor.a < .004) discard;
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
  const o = new T.Points(g, m); o.frustumCulled = false; o.visible = false; o.renderOrder = 63; return o;
};
export function makeFx(scene) {
  const map = dot(), DROPS = 2600, rain = streaks(DROPS), N = 420, smoke = points(N, 1, map), SP = 160, spark = points(SP, T.AdditiveBlending, map), G = 420, halo = points(G, T.AdditiveBlending, map), SN = 700, snow = points(SN, 1, map); scene.add(smoke, spark, halo, snow, rain); smoke.renderOrder = 60; spark.renderOrder = halo.renderOrder = 61; snow.renderOrder = 62; snow.visible = false;
  const puffs = Array.from({ length: N }, () => ({ life: 0 })), bits = Array.from({ length: SP }, () => ({ life: 0 })); let np = 0, nb = 0;
  // Tyre marks: one long list of quads, the oldest replaced first
  const MARKS = 1400, mg = new T.BufferGeometry(), mp = new Float32Array(MARKS * 12), mk = new Float32Array(MARKS * 4), idx = []; for (let i = 0; i < MARKS; i++) idx.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4 + 1, i * 4 + 2, i * 4 + 3);
  mg.setAttribute('position', new T.BufferAttribute(mp, 3)); mg.setAttribute('a', new T.BufferAttribute(mk, 1)); mg.setIndex(idx);
  const marks = new T.Mesh(mg, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: 'attribute float a; varying float v; void main(){ v = a; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float v; void main(){ gl_FragColor = vec4(.012, .012, .014, v); }' })); marks.frustumCulled = false; marks.renderOrder = 55; scene.add(marks); let nm = 0, dirtyMarks = false;
  // A soft dark patch under each car, for when shadows are off and to seat the car when they are on
  const under = new T.CanvasTexture((() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'); x.filter = 'blur(7px)'; x.fillStyle = '#000'; x.fillRect(14, 14, 36, 100); return c; })());
  const flakes = Array.from({ length: SN }, () => [Math.random() * 60, Math.random() * 26, Math.random() * 60, .5 + Math.random()]);
  const last = new Map();
  return {
    // heavy: 0 to 1. many: how much of it this device can draw. v: how the camera moves
    rain(heavy, many, eye, vx, vz, time, bright) { rain.visible = heavy > .02; if (!rain.visible) return; const u = rain.material.uniforms; rain.geometry.setDrawRange(0, Math.floor(DROPS * many * Math.min(1, heavy * 1.3))); u.eye.value.copy(eye); u.go.value.set(2 - vx, -17, 1 - vz); u.time.value = time; u.bright.value = bright * (.35 + .65 * heavy); },
    tall(h) { rain.material.uniforms.tall.value = h; for (const p of [smoke, spark, halo, snow]) p.material.uniforms.tall.value = h; },
    shadow() { const m = new T.Mesh(new T.PlaneGeometry(2.7, 5.3).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: under, transparent: true, opacity: .75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.position.y = .035; m.renderOrder = 56; return m; },
    puff(x, y, z, size, k, a, life = 1, vx = 0, vz = 0) { const p = puffs[np = (np + 1) % N]; Object.assign(p, { x, y, z, size, k, a, life, all: life, vx: vx + (Math.random() - .5) * 1.4, vy: .5 + Math.random() * .8, vz: vz + (Math.random() - .5) * 1.4 }); },
    sparks(x, y, z, vx, vz, n) { while (n-- > 0) { const p = bits[nb = (nb + 1) % SP]; Object.assign(p, { x, y: y + .3 + Math.random() * .5, z, vx: vx * .5 + (Math.random() - .5) * 9, vy: 1 + Math.random() * 5, vz: vz * .5 + (Math.random() - .5) * 9, life: .3 + Math.random() * .5 }); } },
    // One pair of marks behind the back wheels of car id
    mark(id, c, strong) {
      const fx = Math.sin(c.h), fz = Math.cos(c.h), now = [1, -1].map(s => [c.x - fx * 1.32 + fz * s * .84, c.y + .022, c.z - fz * 1.32 - fx * s * .84]), was = last.get(id);
      if (strong <= 0) { last.delete(id); return; }
      if (was && Math.hypot(was[0][0] - now[0][0], was[0][2] - now[0][2]) < .5) return;
      if (was && Math.hypot(was[0][0] - now[0][0], was[0][2] - now[0][2]) < 5) for (let k = 0; k < 2; k++) { const a = was[k], b = now[k], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, nx = (b[2] - a[2]) / l * .12, nz = -(b[0] - a[0]) / l * .12; mp.set([a[0] + nx, a[1], a[2] + nz, a[0] - nx, a[1], a[2] - nz, b[0] + nx, b[1], b[2] + nz, b[0] - nx, b[1], b[2] - nz], nm * 12); mk.set([was.a, was.a, strong, strong], nm * 4); nm = (nm + 1) % MARKS; dirtyMarks = true; }
      now.a = strong; last.set(id, now);
    },
    clear() { mk.fill(0); mg.attributes.a.needsUpdate = true; last.clear(); for (const p of [...puffs, ...bits]) p.life = 0; },
    // lights: { x, y, z, size, r, g, b, a } this frame
    update(dt, eye, lights, snowing, bright, heavy = 0) {
      if (dirtyMarks) { mg.attributes.position.needsUpdate = mg.attributes.a.needsUpdate = true; dirtyMarks = false; }
      const set = (o, i, x, y, z, r, g, b, a, s) => { o.geometry.attributes.position.setXYZ(i, x, y, z); o.geometry.attributes.tint.setXYZW(i, r, g, b, a); o.geometry.attributes.size.setX(i, s); }, done = o => { for (const k of ['position', 'tint', 'size']) o.geometry.attributes[k].needsUpdate = true; };
      let any = false; puffs.forEach((p, i) => { if (p.life <= 0) return set(smoke, i, 0, -99, 0, 0, 0, 0, 0, 0); any = true; p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const f = 1 - p.life / p.all; set(smoke, i, p.x, p.y, p.z, p.k[0] * bright, p.k[1] * bright, p.k[2] * bright, p.a * (1 - f) * Math.min(1, f * 8), p.size * (1 + f * 3.4)); }); smoke.visible = any; if (any) done(smoke);
      any = false; bits.forEach((p, i) => { if (p.life <= 0) return set(spark, i, 0, -99, 0, 0, 0, 0, 0, 0); any = true; p.life -= dt; p.vy -= 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; set(spark, i, p.x, p.y, p.z, 9, 4.6, 1.4, Math.min(1, p.life * 4), .16); }); spark.visible = any; if (any) done(spark);
      const n = Math.min(G, lights.length); halo.geometry.setDrawRange(0, n); halo.visible = n > 0; for (let i = 0; i < n; i++) { const l = lights[i]; set(halo, i, l.x, l.y, l.z, l.r, l.g, l.b, l.a, l.size); } if (n) done(halo);
      snow.visible = snowing; if (snowing) { flakes.forEach((f, i) => { f[1] -= f[3] * (1.6 + heavy * 3) * dt; f[0] += dt * (.8 + heavy * 3); const w = (v, e, s) => ((v - e) % s + s) % s + e - s / 2; set(snow, i, w(f[0], eye.x, 60), w(f[1], eye.y, 26), w(f[2], eye.z, 60), bright, bright, bright * 1.05, .75, Math.hypot(w(f[0], eye.x, 60) - eye.x, w(f[1], eye.y, 26) - eye.y, w(f[2], eye.z, 60) - eye.z) < 2.5 ? 0 : (.07 + heavy * .09) * f[3]); }); done(snow); }
    } };
}
