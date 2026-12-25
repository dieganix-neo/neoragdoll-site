// Water on the camera's glass, in WebGL. Droplets are drawn into an off-screen map of
// surface slopes, soft at the edges so that neighbours pull together like real water. A
// second pass then looks through that map: each drop is a tiny fisheye that shows the
// whole scene upside down (dark ground at the top, bright sky at the bottom), with a dark
// rim and a curved glint. Between the drops the wet glass throws the view out of focus,
// and drops running down wipe it clear behind them. It all follows how hard it's raining.

const DROP_VERT = `
attribute vec4 aDrop, aMore;
uniform vec2 uView;
uniform float uRatio;
varying vec4 vDrop, vMore;
varying float vPad;
void main(){
  vDrop = aDrop; vMore = aMore;
  vPad = 1.55 * (1. + aMore.x * 1.5);
  gl_Position = vec4(aDrop.x / uView.x * 2. - 1., 1. - aDrop.y / uView.y * 2., 0., 1.);
  gl_PointSize = 2. * aDrop.z * vPad * uRatio;
}`;
// aDrop: x, y, radius, seed. aMore: stretch from running, opacity, how ragged, unused.
const DROP_FRAG = `
precision highp float;
varying vec4 vDrop, vMore;
varying float vPad;
uniform float uWipe;
void main(){
  vec2 p = (gl_PointCoord * 2. - 1.) * vPad;
  if (uWipe > .5) { gl_FragColor = vec4(0., 0., 0., 1. - smoothstep(.55, 1.25, length(p))); return; }
  float s = vMore.x, seed = vDrop.w, up = smoothstep(0., -1.4, p.y);
  if (p.y < 0.) p.y /= 1. + s * 1.7;
  p.x /= 1. - .24 * s * up;
  p.y -= .05;
  float a = atan(p.y, p.x);
  float r = 1. + vMore.z * (1. - .8 * s) * (.085 * sin(a * 2. + seed) + .045 * sin(a * 3. + seed * 2.3) + .016 * sin(a * 5. + seed * 4.1));
  vec2 n = p / r;
  float soft = clamp((1.25 - length(n)) / .5, 0., 1.) * vMore.y;
  if (soft <= 0.) discard;
  gl_FragColor = vec4(clamp(n * .5 + .5, 0., 1.), clamp(vDrop.z / 24., 0., 1.), 1.) * soft;
}`;
const VIEW_VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main(){ vUv = vec2(aPos.x * .5 + .5, .5 - aPos.y * .5); gl_Position = vec4(aPos, 0., 1.); }`;
const VIEW_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uScene, uDrops, uWet;
uniform float uRatio, uLight, uMist;
vec3 scene(vec2 at, float blur){ return texture2D(uScene, clamp(at, vec2(.004), vec2(.996)), blur).rgb; }
void main(){
  vec2 flip = vec2(vUv.x, 1. - vUv.y);
  float mist = uMist * texture2D(uWet, flip).r;
  vec3 far = vec3(0.);
  if (mist > .003) {
    // Out of focus: a ring of samples from a shrunken copy of the view.
    vec2 w = vec2(.009, .0065) * (.35 + .9 * uMist);
    far = scene(vUv, 1.) * 2.;
    far += scene(vUv + w * vec2(1., 0.), 1.) + scene(vUv - w * vec2(1., 0.), 1.) + scene(vUv + w * vec2(0., 1.), 1.) + scene(vUv - w * vec2(0., 1.), 1.);
    far += scene(vUv + w * vec2(.7, .7), 1.) + scene(vUv - w * vec2(.7, .7), 1.) + scene(vUv + w * vec2(-.7, .7), 1.) + scene(vUv - w * vec2(-.7, .7), 1.);
    far = far / 10. + .02 * uLight;
  }
  vec4 m = texture2D(uDrops, flip);
  float size = m.a > .01 ? m.b / m.a : 0., px = size * 24. * uRatio;
  float w = clamp(1.3 / max(px, 1.), .05, .42);
  float cover = smoothstep(.5 - w, .5 + w, m.a);
  if (cover < .004) { gl_FragColor = vec4(far * mist, mist); return; }
  vec2 n = m.rg / m.a * 2. - 1.;
  float d = min(1., length(n)), big = smoothstep(2.2, 7., size * 24.);
  // Steeper towards the edge, so the middle magnifies and the rim packs in the rest.
  float bend = .5 + .5 * d * d;
  vec2 see = vec2(mix(.5, vUv.x, .5), .6) - n * bend * vec2(.46, .64);
  vec3 c = scene(see, mix(1.4, 0., big));
  c = mix(c * 1.7 + vec3(.012, .016, .026), max(vec3(0.), (c - .42) * 1.22 + .45), clamp(uLight * 1.4, 0., 1.));
  // The edge bends light away from the camera altogether: near black on top, thin below.
  float rim = smoothstep(.66, 1., d);
  c *= 1. - rim * mix(.3, .8, smoothstep(.45, -.5, n.y)) * mix(.55, 1., uLight);
  // Sky light pooled inside the lower edge.
  c += uLight * .3 * smoothstep(.35, .85, n.y) * (1. - smoothstep(.8, .98, d)) * (.35 + .65 * big);
  // A curved glint near the top and a faint one opposite.
  float a = atan(n.y, n.x), g = (a + 2.15) / .36, q = (a - .85) / .5;
  float glint = exp(-g * g) * exp(-pow((d - .6) / .085, 2.));
  float echo = exp(-q * q) * exp(-pow((d - .77) / .05, 2.));
  c += (glint * (.34 + .76 * uLight) + echo * (.08 + .24 * uLight)) * (.25 + .75 * big);
  float solid = cover * mix(.72, 1., big);
  gl_FragColor = vec4(mix(far * mist, c, solid), mix(mist, 1., solid));
}`;

const FLAT_FRAG = 'precision mediump float; uniform float uValue; void main(){ gl_FragColor = vec4(uValue); }';

const MAX = 2000, SIZE = 8, SCENE = 512;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = v => Math.max(0, Math.min(1, v));

export function createLens(before, paintScene, still) {
  let gl = null, canvas = null, kit = null, failed = false, frame = 0;
  const scene = document.createElement('canvas'), sc = scene.getContext('2d');
  scene.width = scene.height = SCENE;   // a power of two, so WebGL can shrink it into blurrier copies
  const data = new Float32Array(MAX * SIZE), wipes = new Float32Array(240 * SIZE);
  let drops = [], fresh = true, beadsDue = 0, blobsDue = 0, mist = 0, regrow = 0, pace = 1 / 60, quality = 1, settled = 0;

  function program(vert, frag, names) {
    const p = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'shader');
      gl.attachShader(p, shader);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
    return { p, at: Object.fromEntries(names.map(n => [n, gl.getUniformLocation(p, n)])) };
  }
  function texture(unit, mips) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  function target(unit) {
    const t = texture(unit), f = gl.createFramebuffer();
    return {
      f, w: 0, h: 0,
      size(w, h, fill) {
        if (this.w === w && this.h === h) return;
        this.w = w;
        this.h = h;
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        gl.clearColor(fill, fill, fill, fill);
        gl.clear(gl.COLOR_BUFFER_BIT);
      },
    };
  }
  function setup() {
    canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';
    gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!gl) { failed = true; return; }
    try {
      kit = {
        drop: program(DROP_VERT, DROP_FRAG, ['uView', 'uRatio', 'uWipe']),
        view: program(VIEW_VERT, VIEW_FRAG, ['uScene', 'uDrops', 'uWet', 'uRatio', 'uLight', 'uMist']),
        flat: program(VIEW_VERT, FLAT_FRAG, ['uValue']),
        points: gl.createBuffer(), quad: gl.createBuffer(), scene: texture(0, true), drops: target(1), wet: target(2),
      };
    } catch (err) {
      console.warn('No water on the lens:', err);
      failed = true;
      gl = null;
      return;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, kit.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, kit.points);
    gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    gl.enable(gl.BLEND);
    before.after(canvas);
    frame = 0;
    // Tablets can take the graphics memory back while the tab is away: start again then.
    const mine = canvas;
    mine.addEventListener('webglcontextlost', () => { mine.remove(); if (canvas === mine) gl = canvas = null; });
  }

  // ---- how the water behaves

  const make = (x, y, r, o) => ({ x, y, r, seed: rand(0, 40), v: 0, run: 0, age: 9, splash: 0, smear: 0, limit: rand(9.5, 16), next: 0, was: y, gone: false, ...o });
  const add = d => { if (drops.length < MAX) drops.push(d); };
  function land(r, first) {
    let x = Math.random() * innerWidth, y = Math.random() * innerHeight;
    // Real spatter comes in clumps, so specks often land around something already there.
    if (r < 2.5 && drops.length && Math.random() < .5) {
      const near = drops[Math.random() * drops.length | 0], a = rand(0, 6.28), far = near.r + rand(2, 34) * Math.random();
      x = near.x + Math.cos(a) * far;
      y = near.y + Math.sin(a) * far;
    }
    // A fat drop bursts as it hits, throwing a ring of specks around it.
    if (!first && r > 4.5) {
      for (let i = 0, n = 4 + r * .7; i < n; i++) {
        const a = rand(0, 6.28), far = r * rand(1.5, 3.6);
        add(make(x + Math.cos(a) * far, y + Math.sin(a) * far * .9, rand(.5, .7 + r * .13), { age: rand(-.06, 0) }));
      }
    }
    // Landing on a drop that's already there makes that one bigger.
    for (const d of drops) {
      const dx = d.x - x, dy = d.y - y, reach = (d.r + r) * .75;
      if (dx * dx + dy * dy < reach * reach && (d.r > r || d.r > 2.5)) {
        d.r = Math.cbrt(d.r ** 3 + r ** 3);
        if (!first) d.splash = Math.min(1, r / d.r);
        return;
      }
    }
    add(make(x, y, r, first ? {} : { age: 0, splash: 1 }));
  }
  const bead = k => rand(.55, 1.2 + 1.1 * k) * rand(.75, 1);
  const blob = k => 2.2 + (1.6 + 15 * k) * Math.random() ** 2.6;   // mostly small, now and then a fat one

  function step(k, dt) {
    const area = Math.max(.35, Math.min(1.5, innerWidth * innerHeight / 960000));
    // Room for a scattering in drizzle, a crowded pane in a downpour.
    const room = area * (16 + 1150 * k ** 1.35);
    if (fresh && k > .02) for (let i = 0; i < room * .8; i++) land(Math.random() < .1 + .08 * k ? blob(k) : bead(k), true);
    fresh = false;
    if (k > .02) {
      const space = Math.max(0, 1 - drops.length / room);
      beadsDue += dt * area * (1.5 + 170 * k * k) * (.12 + space);
      blobsDue += dt * area * (.25 + 8 * k ** 1.8);
      for (; beadsDue > 1; beadsDue--) land(bead(k));
      for (; blobsDue > 1; blobsDue--) land(blob(k));
    }
    const wide = innerWidth;
    for (const d of drops) {
      d.age += dt;
      d.splash *= Math.exp(-dt * 7);
      d.smear *= Math.exp(-dt * 1.6);
      d.r -= dt * (k > .02 ? .014 : .1) * (d.r < 2 ? 1 : .6);        // drying
      if (d.r < .4 || d.y > innerHeight + 90) d.gone = true;
      if (!d.run && d.r > d.limit) { d.run = .01; d.next = d.y + d.r; }
      if (!d.run) continue;
      // Water sticks and slips, so the speed wanders on the way down.
      const hold = .12 + .88 * Math.max(0, Math.sin(d.age * 1.7 + d.seed) * .6 + Math.sin(d.age * 4.1 + d.seed * 3) * .4);
      const pull = Math.max(0, d.r - 6) * 30 * hold;
      d.v += (pull - d.v) * (1 - Math.exp(-dt * 4));
      d.y += d.v * dt;
      d.x += (Math.sin(d.y * .021 + d.seed) + .6 * Math.sin(d.y * .067 + d.seed * 2)) * d.v * dt * .13;
      d.run = Math.max(.01, Math.min(1, d.v / 190));
      if (d.y > d.next) {
        // What it leaves behind starts as a smear and draws up into beads.
        const r = d.r * rand(.1, .16 + .26 * Math.random() ** 2);
        d.next = d.y + r * rand(1.6, 7);
        add(make(d.x + rand(-.22, .22) * d.r, d.y - d.r * (1.15 + d.run * 1.75), r, { smear: 1, limit: 20 }));
        d.r = Math.cbrt(Math.max(1, d.r ** 3 - r ** 3 * 2.2));
      }
      for (const o of drops) {
        if (o === d || o.gone || o.y < d.y - d.r * .2 || o.y > d.y + d.r * 2 || o.smear > .3) continue;
        const dx = o.x - d.x, dy = o.y - d.y, reach = d.r * .95 + o.r * .8;
        if (dx * dx + dy * dy < reach * reach) {
          d.x += (o.x - d.x) * Math.min(.5, (o.r / d.r) ** 2 * .5);     // pulled towards what it swallows
          d.r = Math.min(24, Math.cbrt(d.r ** 3 + o.r ** 3));
          o.gone = true;
        }
      }
      if (d.v < 3 && d.r < 7) d.run = 0;
      if (d.x < -40 || d.x > wide + 40) d.gone = true;
    }
    drops = drops.filter(d => !d.gone);
  }

  // ---- drawing

  // Runs a program over the whole target.
  function cover(p) {
    gl.bindBuffer(gl.ARRAY_BUFFER, kit.quad);
    const loc = gl.getAttribLocation(p, 'aPos');
    // The droplets use two attributes and this one, so leave only what's needed switched on.
    for (let i = 0; i < 2; i++) i === loc ? gl.enableVertexAttribArray(i) : gl.disableVertexAttribArray(i);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function points(array, n, wipe) {
    const { p, at } = kit.drop;
    gl.useProgram(p);
    gl.uniform1f(at.uWipe, wipe ? 1 : 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, kit.points);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, array.subarray(0, n * SIZE));
    for (const [name, offset] of [['aDrop', 0], ['aMore', 4]]) {
      const loc = gl.getAttribLocation(p, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, SIZE * 4, offset * 4);
    }
    gl.drawArrays(gl.POINTS, 0, n);
  }

  return {
    get count() { return drops.length; },
    draw(weather, dt, light) {
      // Snowflakes melt on the glass into a few drops.
      const k = Math.min(1, weather.rain + weather.snow * .1);
      if (still.matches ? fresh || (k > .02 && !drops.length) : true) step(k, dt);
      // Only proper rain wets the glass enough to blur the view.
      const goal = .68 * clamp((weather.rain - .25) / .7);
      mist = frame ? mist + (goal - mist) * (1 - Math.exp(-dt / 5)) : goal;
      if (!drops.length && mist < .01) { if (canvas) canvas.hidden = true; return; }
      if (!gl) { if (failed) return; setup(); if (!gl) return; }
      canvas.hidden = false;
      // On a device that can't keep up, draw the water a little less finely.
      pace += (dt - pace) * .04;
      settled += dt;
      if (pace > .03 && settled > 2.5 && quality > .5) { quality *= .8; settled = 0; pace = 1 / 60; }
      const w = innerWidth, h = innerHeight, ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(4200000 / (w * h))) * quality;
      const cw = Math.round(w * ratio), ch = Math.round(h * ratio);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      kit.drops.size(cw, ch, 0);
      kit.wet.size(Math.round(w / 2), Math.round(h / 2), 1);

      if (frame++ % 2 === 0) {
        sc.setTransform(SCENE / w, 0, 0, SCENE / h, 0, 0);
        paintScene(sc, w, h);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, kit.scene);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scene);
        gl.generateMipmap(gl.TEXTURE_2D);
      }

      let n = 0, wiped = 0;
      const put = (array, i, d, r, stretch, rough) => array.set([d.x, d.y, r, d.seed, stretch, 1, rough, 0], i * SIZE);
      // Small ones first, so the big drops lie over them.
      for (const large of [false, true]) for (const d of drops) {
        if (d.r > 3 !== large || d.age < 0) continue;
        // On impact a drop spreads flat and ragged, then springs back into a bead.
        const spread = 1 + d.splash * .55 * Math.cos((1 - d.splash) * 9), land = Math.min(1, .5 + d.age * 9);
        put(data, n++, d, d.r * spread * land, Math.max(d.run, d.smear * .8), Math.min(2.4, .3 + d.r * .075 + d.splash * 1.6));
        if ((d.v > 6 || d.splash > .5) && d.r > 4 && wiped < 240) {
          // Joined up along the way it came, even if a frame was slow.
          for (let y = d.y; y >= d.was && wiped < 240; y -= d.r * .5) put(wipes, wiped++, { x: d.x, y, seed: 0 }, d.r * 1.1, 0, 0);
        }
        d.was = d.y;
      }
      gl.useProgram(kit.drop.p);
      gl.uniform2f(kit.drop.at.uView, w, h);
      // The film of water creeps back over the wiped streaks in about ten seconds.
      gl.bindFramebuffer(gl.FRAMEBUFFER, kit.wet.f);
      gl.viewport(0, 0, kit.wet.w, kit.wet.h);
      regrow += dt * 25;
      if (regrow >= 1) {
        const grow = Math.floor(regrow);
        regrow -= grow;
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.useProgram(kit.flat.p);
        gl.uniform1f(kit.flat.at.uValue, grow / 255);
        cover(kit.flat.p);
      }
      if (wiped) {
        gl.useProgram(kit.drop.p);
        gl.uniform1f(kit.drop.at.uRatio, .5);
        gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
        points(wipes, wiped, true);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, kit.drops.f);
      gl.viewport(0, 0, cw, ch);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(kit.drop.p);
      gl.uniform1f(kit.drop.at.uRatio, ratio);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (n) points(data, n, false);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const { p, at } = kit.view;
      gl.useProgram(p);
      gl.uniform1i(at.uScene, 0);
      gl.uniform1i(at.uDrops, 1);
      gl.uniform1i(at.uWet, 2);
      gl.uniform1f(at.uRatio, ratio);
      gl.uniform1f(at.uLight, light);
      gl.uniform1f(at.uMist, mist);
      cover(p);
    },
  };
}
