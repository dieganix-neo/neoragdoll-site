// Water on the camera's glass. Every droplet is a little lens drawn in WebGL: it shows
// the scene behind it upside down, as real drops do, with a dark rim and a glint. They
// land at a rate set by the rain, join when they touch, and once heavy enough they run
// down the glass, swallowing others and leaving a trail of beads. When it stops, they dry.

const VERT = `
attribute vec2 aPos, aLocal;
attribute vec4 aDrop;
uniform vec2 uView;
varying vec2 vLocal, vAt;
varying vec4 vDrop;
void main(){
  vLocal = aLocal; vDrop = aDrop; vAt = aPos - aLocal * aDrop.x;
  gl_Position = vec4(aPos.x / uView.x * 2. - 1., 1. - aPos.y / uView.y * 2., 0., 1.);
}`;
// aDrop: radius in CSS pixels, random seed, how much it's stretched by running, opacity
const FRAG = `
precision highp float;
varying vec2 vLocal, vAt;
varying vec4 vDrop;
uniform sampler2D uScene;
uniform vec2 uView;
uniform float uRatio, uLight;
float edge(vec2 p){
  float s = vDrop.z, seed = vDrop.y;
  // A running drop has a round heavy foot and a thin tail above it.
  p.y = p.y > 0. ? p.y : p.y / (1. + s * 1.5);
  p.x *= 1. + s * .75 * smoothstep(.1, -1., p.y);
  float a = atan(p.y, p.x), loose = smoothstep(2., 7., vDrop.x) * (1. - .5 * s);
  float r = 1. + loose * (.075 * sin(a * 2. + seed) + .05 * sin(a * 3. + seed * 2.3) + .025 * sin(a * 5. + seed * 4.1));
  return length(p) / r;
}
void main(){
  float d = edge(vLocal), px = 1. / (vDrop.x * uRatio);
  float cover = 1. - smoothstep(1. - 1.6 * px, 1. + .4 * px, d);
  float shade = (1. - smoothstep(.85, 1.3, edge(vLocal - vec2(0., .13)))) * .22;
  if (cover < .003) { gl_FragColor = vec4(0., 0., 0., shade * vDrop.w); return; }
  vec2 p = vLocal; p.y /= 1. + vDrop.z * .7 * step(p.y, 0.);
  float bulge = .35 + .65 * d * d;
  vec2 see = vAt / uView - p * bulge * vec2(.3, .36);
  vec3 c = texture2D(uScene, clamp(see, vec2(.004), vec2(.996))).rgb;
  float rim = smoothstep(.55, 1., d);
  c *= 1. - rim * (.5 - .22 * p.y);
  // Light gathers in the bottom of the drop and glints off the top.
  c += uLight * .2 * smoothstep(.15, .85, p.y) * (1. - smoothstep(.8, 1., d));
  float size = smoothstep(1.2, 4., vDrop.x);
  vec2 g = (p - vec2(-.32, -.42)) * vec2(1., 1.5);
  c += (.2 + .75 * uLight) * exp(-dot(g, g) * 42.) * size;
  vec2 q = (p - vec2(.36, .5)) * vec2(1., 1.7);
  c += .22 * uLight * exp(-dot(q, q) * 26.) * size;
  gl_FragColor = vec4(c * cover, max(cover, shade)) * vDrop.w;
}`;

const MAX = 900, SIZE = 8;
const rand = (a, b) => a + Math.random() * (b - a);

export function createLens(before, paintScene, still) {
  let gl = null, canvas = null, texture = null, uniforms = null, failed = false, frame = 0;
  const scene = document.createElement('canvas'), sc = scene.getContext('2d');
  const data = new Float32Array(MAX * 6 * SIZE);
  let drops = [], fresh = true, wet = 0, beadsDue = 0, blobsDue = 0;

  function setup() {
    canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';
    gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!gl) { failed = true; return; }
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn('No lens droplets:', gl.getProgramInfoLog(program));
      failed = true;
      gl = null;
      return;
    }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    for (const [name, count, offset] of [['aPos', 2, 0], ['aLocal', 2, 2], ['aDrop', 4, 4]]) {
      const at = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, count, gl.FLOAT, false, SIZE * 4, offset * 4);
    }
    uniforms = Object.fromEntries(['uView', 'uRatio', 'uLight'].map(n => [n, gl.getUniformLocation(program, n)]));
    texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    before.after(canvas);
    frame = 0;
    // Tablets can take the graphics memory back while the tab is away: start again then.
    const mine = canvas;
    mine.addEventListener('webglcontextlost', () => { mine.remove(); if (canvas === mine) gl = canvas = null; });
  }

  const make = (x, y, r) => ({ x, y, r, seed: rand(0, 40), v: 0, run: 0, age: 0, limit: rand(8, 14), next: 0, gone: false });
  function land(r, x = Math.random() * innerWidth, y = Math.random() * innerHeight) {
    // Falling on a drop that's already there makes that one bigger.
    for (const d of drops) {
      const dx = d.x - x, dy = d.y - y, reach = (d.r + r) * .8;
      if (dx * dx + dy * dy < reach * reach) { if (r > 1.6 || d.r < 4) d.r = Math.cbrt(d.r ** 3 + r ** 3); return; }
    }
    if (drops.length < MAX) drops.push(make(x, y, r));
  }
  const bead = k => rand(.7, 1.5 + 1.7 * k) * rand(.7, 1);
  const blob = k => 2.4 + (1.6 + 9.5 * k) * Math.random() ** 2.2;   // mostly small, now and then a fat one

  function step(k, dt) {
    const area = Math.max(.35, Math.min(1.5, innerWidth * innerHeight / 960000));
    // Room for a scattering in drizzle, a crowded pane in a downpour.
    const room = area * (30 + 560 * k);
    if (fresh && k > .02) for (let i = 0; i < room * .7; i++) land(Math.random() < .13 + .1 * k ? blob(k) : bead(k));
    fresh = false;
    if (k > .02) {
      const space = Math.max(0, 1 - drops.length / room);
      beadsDue += dt * area * (2.5 + 95 * k * k) * (.15 + space);
      blobsDue += dt * area * (.35 + 11 * k * k);
      for (; beadsDue > 1; beadsDue--) land(bead(k));
      for (; blobsDue > 1; blobsDue--) land(blob(k));
    }
    for (const d of drops) {
      d.age += dt;
      d.r -= dt * (k > .02 ? .012 : .1) * (d.r < 2 ? 1 : .6);        // drying
      if (d.r < .45 || d.y > innerHeight + 60) d.gone = true;
      if (!d.run && d.r > d.limit) { d.run = .01; d.next = d.y + d.r * 2; }
      if (!d.run) continue;
      // Water sticks and slips, so the speed wanders on the way down.
      const pull = Math.max(0, d.r - 5.5) * 34 * (.35 + .65 * Math.sin(d.age * 2.3 + d.seed) ** 2);
      d.v += (pull - d.v) * (1 - Math.exp(-dt * 5));
      d.y += d.v * dt;
      d.x += Math.sin(d.y * .035 + d.seed) * d.v * dt * .09;
      d.run = Math.min(1, d.v / 150);
      if (d.y > d.next) {
        d.next = d.y + rand(3, 34);
        const r = .55 + 2 * Math.random() ** 2.5;
        if (drops.length < MAX) drops.push(make(d.x + rand(-.35, .35) * d.r, d.y - d.r * (1.2 + d.run * 1.4), r));
        d.r = Math.cbrt(Math.max(1, d.r ** 3 - r ** 3 * 5));
      }
      for (const o of drops) {
        if (o === d || o.gone || o.y < d.y - d.r * .3) continue;
        const dx = o.x - d.x, dy = o.y - d.y, reach = d.r * .9 + o.r * .8;
        if (dx * dx + dy * dy < reach * reach) { d.r = Math.min(17, Math.cbrt(d.r ** 3 + o.r ** 3)); o.gone = true; }
      }
      if (d.v < 4 && d.r < 6) d.run = 0;
    }
    drops = drops.filter(d => !d.gone);
  }

  return {
    get count() { return drops.length; },
    draw(weather, dt, light) {
      // Snowflakes melt on the glass into a few drops.
      const k = Math.min(1, weather.rain + weather.snow * .1);
      if (still.matches ? fresh || k > .02 && !drops.length : true) step(k, dt);
      wet = Math.min(1, drops.length);
      if (!wet) { if (canvas) canvas.hidden = true; return; }
      if (!gl) { if (failed) return; setup(); if (!gl) return; }
      canvas.hidden = false;
      const w = innerWidth, h = innerHeight, ratio = Math.min(devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
        canvas.width = Math.round(w * ratio);
        canvas.height = Math.round(h * ratio);
      }
      // Drops shrink the whole view into a few pixels, so a small copy of it is plenty.
      if (frame++ % 3 === 0) {
        const sw = Math.round(w / 2.5), sh = Math.round(h / 2.5);
        if (scene.width !== sw || scene.height !== sh) { scene.width = sw; scene.height = sh; }
        sc.setTransform(sw / w, 0, 0, sh / h, 0, 0);
        paintScene(sc, w, h);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scene);
      }
      let n = 0;
      for (const d of drops) {
        const pop = Math.min(1, .55 + d.age * 5), r = d.r * pop, up = 1.35 + d.run * 1.7, side = 1.35;
        for (const [lx, ly] of [[-side, -up], [side, -up], [-side, side], [-side, side], [side, -up], [side, side]]) {
          data.set([d.x + lx * r, d.y + ly * r, lx, ly, r, d.seed, d.run, Math.min(1, d.r / .9)], n);
          n += SIZE;
        }
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(uniforms.uView, w, h);
      gl.uniform1f(uniforms.uRatio, ratio);
      gl.uniform1f(uniforms.uLight, light);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data.subarray(0, n));
      gl.drawArrays(gl.TRIANGLES, 0, n / SIZE);
    },
  };
}
