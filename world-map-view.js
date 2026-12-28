// The live world map's 3D view: draws the land, the sky and every mob with WebGL.
// world-map.js holds the buttons and lists around it.
import { looksOf } from '/world-map-mobs.js?v=20261228010429';
import { DOES, asBlock, gearOf, inHand, onGround, onHead, poseOf, rgb, thick, trimPicture } from '/world-map-gear.js?v=20261228010429';
import { Eyes, armPicture, armShape, hand, lens } from '/world-map-eyes.js?v=20261228010429';

const NEAR = 64, FAR_SIDE = 512, NOTHING = -32768;
const TERRAIN_VERTEX = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in ivec4 aPos; layout(location=1) in uvec4 aTex; layout(location=2) in vec4 aTint;
uniform mat4 uView; uniform vec3 uOffset; uniform float uDay;
out vec3 vUv; out vec3 vColour; out float vFog; flat out int vFlags;
uniform float uFogFrom, uFogTo;
float curve(float l){ return l / (4.0 - 3.0 * l); }
void main(){
  vec3 p = vec3(aPos.xyz) / 64.0 + uOffset;
  gl_Position = uView * vec4(p, 1.0);
  vUv = vec3(vec2(aTex.xy) / 128.0, float(aPos.w));
  float sky = curve(float(aTex.z >> 4u) / 15.0), torch = curve(float(aTex.z & 15u) / 15.0);
  vec3 light = mix(vec3(0.36, 0.42, 0.62), vec3(1.0), uDay) * sky * mix(0.62, 1.0, uDay) + vec3(1.0, 0.82, 0.58) * torch * (1.0 - 0.75 * uDay * sky);
  light = max(light, vec3(0.17, 0.17, 0.2));
  vColour = aTint.rgb * min(light, vec3(1.06)) * float(aTex.w) / 255.0;
  vFlags = int(aTint.a * 255.0 + 0.5);
  vFog = smoothstep(uFogFrom, uFogTo, length(p));
}`;
const TERRAIN_FRAGMENT = `#version 300 es
precision highp float; precision mediump sampler2DArray;
in vec3 vUv; in vec3 vColour; in float vFog; flat in int vFlags;
uniform sampler2DArray uTex; uniform vec3 uFog; uniform bool uClear; uniform float uAppear;
out vec4 colour;
void main(){
  // Picked by hand: left to itself the graphics card takes a smaller, blurrier copy as soon as the land is seen at an angle.
  vec2 dx = dFdx(vUv.xy) * 16.0, dy = dFdy(vUv.xy) * 16.0;
  float across = length(dx), along = length(dy), few = min(across, along), many = max(across, along);
  vec4 t = textureLod(uTex, vUv, max(0.0, log2(max(few, many * 0.3)) - 0.6));
  float a = t.a;
  if (vFlags == 1) { t.rgb = mix(vec3(0.2), t.rgb, smoothstep(0.1, 0.6, a)); a = 1.0; }
  else if (vFlags == 2) { a = 0.78; t.rgb *= 0.95; }
  else if (!uClear) { if (a < 0.4) discard; a = 1.0; }
  else if (a < 0.02) discard;
  colour = vec4(mix(t.rgb * vColour, uFog, vFog), a * uAppear);
}`;
const FAR_VERTEX = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in ivec4 aPos;
uniform mat4 uView; uniform vec3 uOffset; uniform float uFogFrom, uFogTo;
out vec2 vAt; out float vFog;
void main(){
  vec3 p = vec3(aPos.xyz) + vec3(0.0, 1.0, 0.0) + uOffset;
  gl_Position = uView * vec4(p, 1.0);
  vAt = vec2(aPos.xz); vFog = smoothstep(uFogFrom, uFogTo, length(p));
}`;
const FAR_FRAGMENT = `#version 300 es
precision highp float; precision highp int;
in vec2 vAt; in float vFog;
uniform sampler2D uTex; uniform vec3 uFog; uniform float uDay; uniform uvec2 uHidden; uniform float uAppear;
out vec4 colour;
void main(){
  ivec2 t = clamp(ivec2(vAt / 64.0), 0, 7);
  uint bit = 1u << uint((t.y & 3) * 8 + t.x);
  if (((t.y < 4 ? uHidden.x : uHidden.y) & bit) != 0u) discard;
  vec3 c = texture(uTex, vAt / 512.0, -0.7).rgb * mix(vec3(0.3, 0.35, 0.5), vec3(1.0), uDay);
  colour = vec4(mix(c, uFog, vFog), uAppear);
}`;
const MOB_VERTEX = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in ivec3 aPos; layout(location=1) in ivec3 aPivot; layout(location=2) in ivec2 aUv; layout(location=3) in int aKind;
layout(location=4) in vec4 iPos; layout(location=5) in vec4 iPose; layout(location=6) in vec4 iTint; layout(location=7) in vec4 iArms; layout(location=8) in vec4 iBody;
uniform mat4 uView; uniform vec4 uRect; uniform vec2 uAtlas;
out vec2 vUv; out vec3 vAt; out vec4 vTint;
vec2 turn(vec2 v, float a){ float c = cos(a), s = sin(a); return vec2(v.x * c - v.y * s, v.x * s + v.y * c); }
void main(){
  vec3 p = vec3(aPos) / 1024.0, o = vec3(aPivot) / 1024.0;
  if (aKind == 1) { p -= o; p.yz = turn(p.yz, iPose.w); p.xz = turn(p.xz, iPose.y); p += o; }
  else if (aKind == 2 || aKind == 3) {
    p -= o;
    p.yz = turn(p.yz, iTint.w > 0.5 ? -1.41 : (aKind == 2 ? 1.0 : -1.0) * iPose.z);
    if (iTint.w > 0.5) p.xz = turn(p.xz, o.x < 0.0 ? 0.31 : -0.31);
    p += o;
  } else if (aKind > 3) { p -= o; p.yz = turn(p.yz, aKind == 4 ? iArms.x : iArms.y); p.xz = turn(p.xz, aKind == 4 ? iArms.z : iArms.w); p += o; }
  if (iBody.x > 0.5) {   // crouching
    if (aKind == 1) p.y -= 0.2625;
    else if (aKind == 0) { p.y -= 1.501; p.yz = turn(p.yz, 0.5); p.y += 1.301; }
    else if (aKind > 3) p.y -= 0.2;
    else { p.y -= 0.0125; p.z -= 0.25; }
  }
  if (iBody.y != 0.0) { p.yz = turn(p.yz, iBody.y); p.y += iBody.z; p.z += iBody.w; }   // lying down
  p.xz = turn(p.xz, iPose.x);
  p = p * iPos.w + iPos.xyz;
  gl_Position = uView * vec4(p, 1.0);
  vUv = (uRect.xy + vec2(aUv) / 8192.0 * uRect.zw) / uAtlas; vAt = p; vTint = iTint;
}`;
const MOB_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv; in vec3 vAt; in vec4 vTint;
uniform sampler2D uTex; uniform float uClear, uShine; uniform vec2 uAtlas;
out vec4 colour;
/** The moving shine of an enchantment. */
vec3 shine(vec2 at, float now){
  float a = sin(at.x * 0.55 + at.y * 0.3 + now * 1.7), b = sin(at.x * 0.23 - at.y * 0.41 - now * 1.1);
  return vec3(0.5, 0.25, 0.8) * (smoothstep(0.35, 1.0, a) + smoothstep(0.5, 1.0, b)) * 0.55;
}
void main(){
  vec4 t = texture(uTex, vUv);
  if (t.a < 0.1) discard;
  vec3 n = normalize(cross(dFdx(vAt), dFdy(vAt)));
  float shade = n.y > 0.0 ? mix(0.0, 1.0, n.y * n.y) : 0.5 * n.y * n.y;
  shade += n.x * n.x * 0.7 + n.z * n.z * 0.85;
  if (uShine > 0.0) t.rgb += shine(floor(vUv * uAtlas), uShine);
  colour = vec4(t.rgb * vTint.rgb * shade, uClear > 0.0 ? uClear : 1.0);
}`;
const HELD_VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aTex; layout(location=2) in float aTint;
uniform mat4 uView, uPlace; uniform vec3 uTints[4];
out vec3 vTex, vAt, vTint;
void main(){
  vec4 p = uPlace * vec4(aPos, 1.0);
  gl_Position = uView * vec4(p.xyz, 1.0);
  vTex = aTex; vAt = p.xyz; vTint = uTints[int(aTint + 0.5)];
}`;
const HELD_FRAGMENT = `#version 300 es
precision highp float; precision mediump sampler2DArray;
in vec3 vTex, vAt, vTint;
uniform sampler2DArray uTex; uniform vec3 uLight; uniform float uShine; uniform bool uCracks;
out vec4 colour;
/** The moving shine of an enchantment. */
vec3 shine(vec2 at, float now){
  float a = sin(at.x * 0.55 + at.y * 0.3 + now * 1.7), b = sin(at.x * 0.23 - at.y * 0.41 - now * 1.1);
  return vec3(0.5, 0.25, 0.8) * (smoothstep(0.35, 1.0, a) + smoothstep(0.5, 1.0, b)) * 0.55;
}
void main(){
  vec4 t = textureLod(uTex, vTex, 0.0);
  if (t.a < 0.1) discard;
  if (uCracks) { colour = vec4(t.rgb, 1.0); return; }
  vec3 n = normalize(cross(dFdx(vAt), dFdy(vAt)));
  float shade = n.y > 0.0 ? n.y * n.y : 0.5 * n.y * n.y;
  shade += n.x * n.x * 0.7 + n.z * n.z * 0.85;
  if (uShine > 0.0) t.rgb += shine(floor(vTex.xy * 16.0), uShine);
  colour = vec4(t.rgb * vTint * uLight * shade, 1.0);
}`;
const ICON_VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner; layout(location=1) in vec4 iPos; layout(location=2) in vec4 iRect;
uniform mat4 uView; uniform vec2 uScreen;
out vec2 vUv; out float vFade;
void main(){
  gl_Position = uView * vec4(iPos.xyz, 1.0);
  gl_Position.xy += aCorner * iPos.w / uScreen * gl_Position.w;
  gl_Position.z -= 0.0004 * gl_Position.w;
  vUv = iRect.xy + (aCorner * vec2(0.5, -0.5) + 0.5) * iRect.zw;
}`;
const ICON_FRAGMENT = `#version 300 es
precision mediump float;
in vec2 vUv; uniform sampler2D uTex; out vec4 colour;
void main(){ colour = texture(uTex, vUv); if (colour.a < 0.05) discard; }`;
const SKY_VERTEX = `#version 300 es
precision highp float;
out vec2 vAt; void main(){ vAt = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); gl_Position = vec4(vAt, 1.0, 1.0); }`;
const SKY_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt; uniform vec3 uTop, uFog; uniform float uPitch, uFov, uStars; out vec4 colour;
void main(){
  float up = sin(clamp(uPitch + atan(vAt.y * uFov), -1.57, 1.57));
  colour = vec4(mix(uFog, uTop, smoothstep(0.0, 0.55, up)), 1.0);
}`;

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const mix = (a, b, k) => a + (b - a) * k;
const RAD = Math.PI / 180;

async function picture(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

export class WorldView {
  /** @param api address of the server's map
   *  @param files function that gives the address of a file in /world-map/ */
  constructor(canvas, api, files) {
    this.canvas = canvas;
    this.api = api;
    this.files = files;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('This browser can\'t show 3D pictures (WebGL 2).');
    this.small = matchMedia('(pointer:coarse)').matches;
    this.camera = { x: 0, y: 70, z: 0, distance: 220, yaw: 0, pitch: 62 };
    this.fly = null;            // { x, y, z, yaw, pitch } while flying
    this.eyes = null;           // of the player someone looks at closely, see Eyes
    this.ride = null;           // 'first' or 'third' while the camera is with that player
    this.behind = 4;            // how far behind them in third person
    this.near = new Map();      // "x,z" -> close-up piece
    this.far = new Map();       // "x,z" -> far-away piece
    this.mobs = new Map();      // id -> mob or player
    this.day = 1;
    this.quality = 1;
    this.cut = 0;                // how many rings of close-ups to leave out on a slow device
    this.jobs = new Map();
    this.nextJob = 1;
    this.busy = 0;
    this.fails = 0;
    this.generation = 0;
    this.dim = 'overworld';
    this.sky = true;
    this.show = { mobs: true, items: true, others: true };
    this.iconFor = new Map();
    this.skins = new Map();
    this.trims = new Map();
    this.held = new Map();       // item -> its shape, once made
    this.cracks = new Map();     // who breaks it -> { x, y, z, stage }
    this.moved = true;
    this.sizes = new ResizeObserver(([e]) => {
      const d = e.devicePixelContentBoxSize?.[0];
      this.dots = d && { w: d.inlineSize, h: d.blockSize };
    });
    try { this.sizes.observe(canvas, { box: 'device-pixel-content-box' }); } catch { /* Safari: worked out from the size on the page */ }
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; this.onlost?.(); });
  }

  async load() {
    const gl = this.gl;
    const [data, blocks, mobs, mobSheet, mobShapes] = await Promise.all([
      fetch(this.files('blocks.json')).then(r => r.json()), picture(this.files('blocks.png')),
      fetch(this.files('mobs.json')).then(r => r.json()), picture(this.files('mobs.png')), fetch(this.files('mobs.bin')).then(r => r.arrayBuffer())]);
    this.mobData = mobs;
    this.mobSheet = mobSheet;
    this.programs = {
      terrain: this.program(TERRAIN_VERTEX, TERRAIN_FRAGMENT), far: this.program(FAR_VERTEX, FAR_FRAGMENT),
      mob: this.program(MOB_VERTEX, MOB_FRAGMENT), held: this.program(HELD_VERTEX, HELD_FRAGMENT), icon: this.program(ICON_VERTEX, ICON_FRAGMENT), sky: this.program(SKY_VERTEX, SKY_FRAGMENT),
    };
    this.blockLayers(data, blocks);
    this.mobTexture = this.texture(mobSheet, false);

    this.mobVertices = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.mobVertices);
    gl.bufferData(gl.ARRAY_BUFFER, mobShapes, gl.STATIC_DRAW);
    this.instances = gl.createBuffer();
    this.quads = gl.createBuffer();   // one list of corners for every mesh: 0 1 2, 0 2 3
    const list = new Uint32Array(300000 * 6);
    for (let i = 0, v = 0; i < list.length; v += 4) for (const c of [0, 1, 2, 0, 2, 3]) list[i++] = v + c;
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.quads);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, list, gl.STATIC_DRAW);
    this.mobArray = gl.createVertexArray();
    this.iconArray = gl.createVertexArray();
    this.corner = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corner);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.empty = gl.createVertexArray();
    this.iconSheet();
    this.itemPictures().catch(() => {});   // without them hands stay empty
  }

  program(vertex, fragment) {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('shader: ' + gl.getProgramInfoLog(p) + gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join(''));
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const name = gl.getActiveUniform(p, i).name;
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }

  texture(image, smooth) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, smooth ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, smooth ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  /** One layer per block picture, each with its own smaller copies, so nothing bleeds or shimmers from afar. */
  blockLayers(data, sheet) {
    const gl = this.gl, n = data.layers, across = data.across;
    const c = new OffscreenCanvas(sheet.width, sheet.height), x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(sheet, 0, 0);
    const all = x.getImageData(0, 0, sheet.width, sheet.height).data;
    const average = [], seeThrough = [], soft = [];
    this.crackLayers = Array.from({ length: 10 }, (_, i) => data.named[`destroy_stage_${i}`]);
    this.blockTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.blockTexture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 5, gl.RGBA8, 16, 16, n);
    let levels = Array.from({ length: 5 }, (_, l) => new Uint8Array((16 >> l) ** 2 * 4 * n));
    for (let i = 0; i < n; i++) {
      const ox = (i % across) * 16, oy = Math.floor(i / across) * 16;
      let from = levels[0], sum = [0, 0, 0, 0], holes = 0, partly = 0;
      for (let py = 0; py < 16; py++) for (let px = 0; px < 16; px++) {
        const s = ((oy + py) * sheet.width + ox + px) * 4, d = (i * 256 + py * 16 + px) * 4, a = all[s + 3];
        for (let k = 0; k < 4; k++) from[d + k] = all[s + k];
        for (let k = 0; k < 3; k++) sum[k] += all[s + k] * a;
        sum[3] += a;
        if (a < 250) holes++;
        if (a > 25 && a < 250) partly++;
      }
      average.push(sum[3] ? [sum[0] / sum[3], sum[1] / sum[3], sum[2] / sum[3]] : [120, 120, 120]);
      seeThrough.push(holes > 0);
      soft.push(partly > 20);
      // Give the empty pixels the picture's own colour, so edges don't turn dark when smaller
      for (let d = i * 1024; d < i * 1024 + 1024; d += 4) if (from[d + 3] === 0) for (let k = 0; k < 3; k++) from[d + k] = average[i][k];
      for (let l = 1; l < 5; l++) {
        const size = 16 >> l, big = levels[l - 1], little = levels[l], bo = i * (size * 2) ** 2, lo = i * size ** 2;
        for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) for (let k = 0; k < 4; k++) {
          const at = (a, b) => big[(bo + (py * 2 + b) * size * 2 + px * 2 + a) * 4 + k], v = [at(0, 0), at(1, 0), at(0, 1), at(1, 1)];
          little[(lo + py * size + px) * 4 + k] = k === 3 && !soft[i] ? (Math.max(...v) + (v[0] + v[1] + v[2] + v[3]) / 4) / 2 : (v[0] + v[1] + v[2] + v[3]) / 4;
        }
      }
    }
    levels.forEach((pixels, l) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, l, 0, 0, 0, 16 >> l, 16 >> l, n, gl.RGBA, gl.UNSIGNED_BYTE, pixels));
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR);
    this.workers = Array.from({ length: clamp((navigator.hardwareConcurrency || 4) - 1, 1, 3) }, () => {
      const w = new Worker(this.files('worker'));
      w.postMessage({ kind: 'setup', data, average, seeThrough, soft });
      w.onmessage = ({ data: m }) => {
        if (m.piece) return this.redrawn(m);
        const done = this.jobs.get(m.id);
        this.jobs.delete(m.id);
        this.busy--;
        done?.(m);
      };
      return w;
    });
  }

  /** Lets go of everything, for when the map is closed. */
  close() {
    this.closed = true;
    this.sizes.disconnect();
    for (const w of this.workers || []) w.terminate();
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  // ---------- the land ----------
  go(dim, sky) {
    this.dim = dim;
    this.sky = sky && dim !== 'the_end';
    this.generation++;
    for (const p of [...this.near.values(), ...this.far.values()]) this.drop(p);
    this.near.clear();
    this.far.clear();
    this.mobs.clear();
    this.cracks.clear();
    for (const w of this.workers) w.postMessage({ kind: 'forget' });
    this.moved = true;
  }

  /** Which far-away pieces exist: [[x, z], ...]. */
  regions(list) {
    for (const [x, z] of list) if (!this.far.has(`${x},${z}`)) this.far.set(`${x},${z}`, { x, z, wanted: true, tries: 0 });
    this.moved = true;
  }

  changed(near, far, deep = []) {
    for (const [x, z, version] of far) {
      const p = this.far.get(`${x},${z}`);
      if (p) { p.wanted = true; p.version = version; }
      else this.far.set(`${x},${z}`, { x, z, version, wanted: true, tries: 0 });
    }
    for (const [list, isDeep] of [[near, false], [deep, true]]) for (const [x, z, version] of list) {
      const p = this.near.get(`${x},${z}`);
      if (p && !!p.deep === isDeep) { p.wanted = true; p.version = version; }
    }
    this.moved = true;
  }

  pieceName(p) {
    return `${this.generation}|${p.x},${p.z}`;
  }
  workerFor(p) {
    return this.workers[Math.abs(p.x * 7 + p.z * 3) % this.workers.length];
  }

  /** Blocks that changed just now: [[x, y, z, line ...], ...], see BlockPatches.java. at: the server's time */
  blocks(list, at) {
    const pieces = new Map();
    for (const [x, y, z, ...lines] of list) {
      const p = this.near.get(`${Math.floor(x / NEAR)},${Math.floor(z / NEAR)}`);
      if (!p || !(p.ready || p.waiting)) continue;
      if (!pieces.has(p)) pieces.set(p, []);
      pieces.get(p).push([(y + 512) * 4096 + (z & 63) * 64 + (x & 63), lines]);
      if (!lines.length) for (const [id, c] of this.cracks) if (c.x === x && c.y === y && c.z === z) this.cracks.delete(id);
    }
    for (const [p, cells] of pieces) this.workerFor(p).postMessage({ kind: 'change', piece: this.pieceName(p), at, cells });
  }

  redrawn(m) {
    const [generation, at] = m.piece.split('|'), p = this.near.get(at);
    if (this.closed || +generation !== this.generation || !p?.ready) return;
    this.drop(p);
    this.nearReady(p, m);
    p.ready = true;
    this.moved = true;
    this.redrawnAt = performance.now();
  }

  drop(p) {
    const gl = this.gl;
    for (const b of p.buffers || []) gl.deleteBuffer(b);
    for (const a of p.arrays || []) gl.deleteVertexArray(a);
    if (p.texture) gl.deleteTexture(p.texture);
    p.buffers = p.arrays = p.texture = null;
    p.ready = false;
  }

  ask(kind, p) {
    const id = this.nextJob++, generation = this.generation;
    p.wanted = false;
    p.waiting = true;
    this.busy++;
    const deep = kind === 'near' && this.isDeep(p);
    if (kind === 'near' && !!p.deep !== deep) { p.deep = deep; p.version = p.tag = null; }
    // A copy on the way here can be a few seconds old. The number of a new piece asks for exactly that one,
    // and one that came without a number is looked at once more.
    const exact = p.version ? `?v=${p.version}` : '';
    p.checkAt = exact || p.checked ? 0 : performance.now() + 7000;
    p.checked = true;
    this.workerFor(p).postMessage({ id, kind, piece: kind === 'near' ? this.pieceName(p) : undefined, url: `${this.api}/${deep ? 'deep' : kind}/${this.dim}/${p.x}.${p.z}.bin${exact}`, tag: p.ready ? p.tag : null });
    this.jobs.set(id, m => {
      if (this.closed || generation !== this.generation) return;
      p.waiting = false;
      if (m.error) {
        this.fails++;
        p.retryAt = performance.now() + Math.min(60000, 2000 * 2 ** (p.tries = (p.tries || 0) + 1));
        p.wanted = true;
        return;
      }
      this.fails = 0;
      p.tries = 0;
      if (m.nothing) {
        p.nothing = true;
        // The server may still be making it: a change notice brings it, or this second look.
        p.wanted = true;
        p.retryAt = performance.now() + 15000;
        return;
      }
      if (m.same) return;
      p.tag = m.tag;
      p.nothing = false;
      const first = !p.ready;
      this.drop(p);
      (kind === 'near' ? this.nearReady : this.farReady).call(this, p, m);
      p.ready = true;
      if (first) p.since = performance.now();
      this.moved = true;
    });
  }

  /** With the dark caves? Only around someone who is down there, and only while looking through their eyes. */
  isDeep(p) {
    return this.down && Math.hypot(p.x * NEAR + 32 - this.eye.x, p.z * NEAR + 32 - this.eye.z) < 105;
  }

  array(p, data, bind) {
    const gl = this.gl, a = gl.createVertexArray(), b = gl.createBuffer();
    gl.bindVertexArray(a);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    bind(gl);
    gl.bindVertexArray(null);
    (p.buffers ||= []).push(b);
    (p.arrays ||= []).push(a);
    return a;
  }

  nearReady(p, m) {
    const mesh = data => {
      const quads = Math.min(300000, data.byteLength / 64);
      if (!quads) return null;
      return { count: quads * 6, array: this.array(p, data, gl => {
        gl.enableVertexAttribArray(0); gl.vertexAttribIPointer(0, 4, gl.SHORT, 16, 0);
        gl.enableVertexAttribArray(1); gl.vertexAttribIPointer(1, 4, gl.UNSIGNED_BYTE, 16, 8);
        gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 16, 12);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.quads);
      }) };
    };
    p.opaque = mesh(m.opaque);
    p.clear = mesh(m.clear);
    p.low = m.low;
    p.high = m.high;
  }

  farReady(p, m) {
    const gl = this.gl;
    p.array = this.array(p, m.points, gl => { gl.enableVertexAttribArray(0); gl.vertexAttribIPointer(0, 4, gl.SHORT, 8, 0); });
    const list = gl.createBuffer();
    gl.bindVertexArray(p.array);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, list);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.triangles, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    p.buffers.push(list);
    p.count = m.triangles.byteLength / 2;
    p.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, p.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(m.pixels));
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    p.heights = new Int16Array(m.heights);
    p.low = m.low;
    p.high = m.high;
  }

  /** The height of the ground, or null where the map is empty or not loaded yet. */
  height(x, z) {
    const p = this.far.get(`${Math.floor(x / 512)},${Math.floor(z / 512)}`);
    if (!p?.heights) return null;
    const h = p.heights[(Math.floor(z / 2) & 255) * 256 + (Math.floor(x / 2) & 255)];
    return h === NOTHING ? null : h + 1;
  }

  /** How far around the middle close-up pieces are shown, in pieces. */
  reach() {
    const full = (this.small ? 4 : 5) - this.cut;
    return this.eye.above > (this.small ? 420 : 620) ? 0 : full;
  }

  /** Asks for what is missing, the nearest first, and forgets what is far behind. */
  collect() {
    const now = performance.now(), c = this.focus, reach = this.reach();
    const most = this.workers.length * 2;
    if (this.busy < most) {
      const far = [...this.far.values()].filter(p => p.wanted && !p.waiting && now > (p.retryAt || 0));
      far.sort((a, b) => Math.hypot(a.x * 512 + 256 - c.x, a.z * 512 + 256 - c.z) - Math.hypot(b.x * 512 + 256 - c.x, b.z * 512 + 256 - c.z));
      const cx = Math.floor(c.x / NEAR), cz = Math.floor(c.z / NEAR), list = [];
      for (let z = -reach; z <= reach; z++) for (let x = -reach; x <= reach; x++) {
        const d = Math.hypot(cx + x + 0.5 - c.x / NEAR, cz + z + 0.5 - c.z / NEAR);
        if (!reach || d > reach + 0.2 || !this.far.has(`${(cx + x) >> 3},${(cz + z) >> 3}`)) continue;
        const key = `${cx + x},${cz + z}`;
        let p = this.near.get(key);
        if (!p) this.near.set(key, p = { x: cx + x, z: cz + z, wanted: true });
        if (p.ready && !!p.deep !== !!this.isDeep(p)) p.wanted = true;
        if (p.checkAt && now > p.checkAt && !p.waiting) { p.checkAt = 0; p.wanted = true; }
        if (p.wanted && !p.waiting && now > (p.retryAt || 0)) list.push([d, p]);
      }
      list.sort((a, b) => a[0] - b[0]);
      // The far-away piece under the camera first, then close-ups, then the rest
      for (const p of far.splice(0, 1)) this.ask('far', p);
      while (this.busy < most && list.length) this.ask('near', list.shift()[1]);
      while (this.busy < most && far.length) this.ask('far', far.shift());
    }
    const keep = (reach || (this.small ? 4 : 5)) + 2;
    for (const [key, p] of this.near) if (!p.waiting && Math.hypot(p.x + 0.5 - c.x / NEAR, p.z + 0.5 - c.z / NEAR) > keep) {
      this.drop(p);
      this.near.delete(key);
      this.workerFor(p).postMessage({ kind: 'forget', piece: this.pieceName(p) });
    }
  }

  // ---------- where the camera is ----------
  aim() {
    const c = this.camera, w = this.canvas.width, h = this.canvas.height;
    let x, y, z, yaw, pitch;
    const seen = this.ride && this.seen(performance.now());
    this.dark = 0;
    if (seen) {
      yaw = seen.yaw + 180; pitch = clamp(seen.pitch, -89.9, 89.9);
      x = seen.x; y = seen.y + seen.tall; z = seen.z;
      if (this.ride === 'third') {
        const back = Math.max(0.3, Math.min(this.behind, seen.room - 0.1)), p = pitch * RAD, a = yaw * RAD;
        x -= Math.sin(a) * Math.cos(p) * back; z += Math.cos(a) * Math.cos(p) * back; y += Math.sin(p) * back;
      }
      if (this.sky && this.canDeep) {
        if (seen.sky < 12) this.downAt = performance.now();
        this.down = performance.now() < (this.downAt || -1e9) + 20000;
        this.dark = clamp(1 - seen.sky / 4, 0, 1);
      }
    } else if (this.fly) ({ x, y, z, yaw, pitch } = this.fly);
    else {
      yaw = c.yaw; pitch = c.pitch;
      const p = pitch * RAD, a = yaw * RAD, flat = Math.cos(p) * c.distance;
      // yaw 0 looks north, 90 looks east
      x = c.x - Math.sin(a) * flat; z = c.z + Math.cos(a) * flat; y = c.y + Math.sin(p) * c.distance;
    }
    const ground = this.height(x, z) ?? (this.sky ? 63 : 40);
    if (!seen) this.down = false;
    if (!this.fly && !seen && y < ground + 2) y = ground + 2;
    const fov = seen ? 0.7 : 0.62, tan = fov * Math.max(1, Math.min(1.35, h / w));
    this.eye = { x, y, z, yaw, pitch, tan, above: seen ? 1 : y - ground };
    const p = pitch * RAD, a = yaw * RAD;
    const f = [Math.sin(a) * Math.cos(p), -Math.sin(p), -Math.cos(a) * Math.cos(p)], r = [Math.cos(a), 0, Math.sin(a)];
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const n = clamp(this.eye.above * 0.05, 0.08, 20), far = 20000, s = 1 / tan;
    this.forward = f; this.right = r; this.up = u;
    const A = (far + n) / (n - far), B = 2 * far * n / (n - far), wide = s * h / w;
    // The camera is always at 0,0,0 and the world moves around it, so numbers stay small far from spawn.
    this.matrix = new Float32Array([
      r[0] * wide, u[0] * s, -f[0] * A, f[0], r[1] * wide, u[1] * s, -f[1] * A, f[1], r[2] * wide, u[2] * s, -f[2] * A, f[2], 0, 0, B, 0]);
    // The middle of what is close and in view
    if (this.fly || seen) {
      const ahead = seen ? 50 : this.small ? 90 : 130;
      this.focus = { x: x + Math.sin(a) * ahead * Math.cos(p), z: z - Math.cos(a) * ahead * Math.cos(p) };
    } else {
      const k = clamp(1 - c.distance / 700, 0, 0.5);
      this.focus = { x: mix(c.x, x, k), z: mix(c.z, z, k) };
    }
  }

  /** Where a place in the world is on the screen, in CSS pixels. */
  project(x, y, z) {
    const m = this.matrix, e = this.eye, a = x - e.x, b = y - e.y, c = z - e.z, w = a * m[3] + b * m[7] + c * m[11];
    if (w < 0.05) return null;
    const box = this.size;
    return { x: ((a * m[0] + b * m[4] + c * m[8]) / w * 0.5 + 0.5) * box.w, y: (0.5 - (a * m[1] + b * m[5] + c * m[9]) / w * 0.5) * box.h, away: w,
      scale: box.h / (2 * w * e.tan) };
  }

  ray(sx, sy) {
    const e = this.eye, nx = (sx / this.size.w * 2 - 1) * e.tan * this.size.w / this.size.h, ny = (1 - sy / this.size.h * 2) * e.tan;
    const d = [0, 1, 2].map(i => this.forward[i] + this.right[i] * nx + this.up[i] * ny), l = Math.hypot(...d);
    return d.map(v => v / l);
  }

  /** The place on a flat plane at some height under a point of the screen. */
  onPlane(sx, sy, y) {
    const d = this.ray(sx, sy), e = this.eye;
    if (d[1] > -0.02) return null;
    const t = (y - e.y) / d[1];
    return { x: e.x + d[0] * t, z: e.z + d[2] * t };
  }

  /** The spot of land under a point of the screen. */
  onLand(sx, sy) {
    const d = this.ray(sx, sy), e = this.eye;
    let t = 0;
    for (let i = 0; i < 500 && t < 9000; i++) {
      const x = e.x + d[0] * t, y = e.y + d[1] * t, z = e.z + d[2] * t, h = this.height(x, z);
      if (h !== null && y <= h) return { x, y: h, z };
      if (h === null && y < -70) return null;
      t += Math.max(0.5, Math.min(60, (y - (h ?? 60)) * 0.4));
    }
    return null;
  }

  // ---------- mobs and players ----------
  /** One look of the server at one of them. It glides there in the time until the next look, so nothing jumps and little is late. */
  put(id, type, x, y, z, body, head, glide, now) {
    let m = this.mobs.get(id);
    if (!m || Math.hypot(m.x - x, m.z - z) > 40) {
      const old = m;
      this.mobs.set(id, m = { id, type, fx: x, fy: y, fz: z, x, y, z, body, head, look: 0, flags: 0, fbody: body, fhead: head, flook: 0, walk: 0, at: now, glide, far: 0 });
      if (old?.type === type) { m.more = old.more; m.player = old.player; m.flags = old.flags; }
      if (type !== 'item' && this.mobData) m.arms = this.mobData.shapes[type === 'mannequin' ? 'player' : type]?.[4];
      return m;
    }
    const shown = this.where(m, now);
    m.fx = shown.x; m.fy = shown.y; m.fz = shown.z; m.fbody = shown.body; m.fhead = shown.head; m.flook = shown.look;
    m.far = Math.hypot(x - shown.x, z - shown.z);
    m.walk = shown.walk;
    return Object.assign(m, { x, y, z, body, head, at: now, glide });
  }

  dress(m, more, player) {
    const same = m.wears === (m.wears = JSON.stringify([more, player?.gear, player?.skin]));
    m.more = more || {};
    m.player = player || null;
    if (!same) m.looks = null;
  }

  /** What an older server told when asked, see LiveState.answer. */
  setMobs(all, list, gone, players) {
    this.told({ all, mobs: list, gone, players }, 1150, 1150);
  }

  /** News from the server, see LiveState.next. glide: how long until the next, for players and for mobs, in milliseconds */
  told(news, glide, mobGlide) {
    const now = performance.now(), seen = new Set();
    for (const id of news.gone || []) this.mobs.delete(id);
    for (const [id, type, x, y, z, body, head, more] of news.mobs || []) {
      seen.add(id);
      this.dress(this.put(id, type, x, y, z, body, head, mobGlide, now), more);
    }
    if (news.players) {
      const online = new Set();
      for (const p of news.players) {
        if (p.dim !== this.dim) continue;
        online.add(p.id);
        const m = this.put(p.id, 'player', p.x, p.y, p.z, p.body, p.head, glide, now);
        m.look = p.look || 0;
        m.flags = p.flags ?? ((p.sneak ? DOES.sneak : 0) | (p.sleep ? DOES.sleep : 0));
        this.dress(m, { fire: p.fire }, p);
      }
      for (const [id, m] of this.mobs) if (m.player && !online.has(id)) this.mobs.delete(id);
    }
    if (news.all) for (const [id, m] of this.mobs) if (!m.player && !seen.has(id)) this.mobs.delete(id);
    for (const [rows, slow] of [[news.moves, false], [news.slow, true]]) for (const [id, x, y, z, body, head, look, flags] of rows || []) {
      let m = this.mobs.get(id);
      if (!m) continue;
      const time = slow ? 1100 : m.player ? glide : mobGlide;
      if (seen.has(id)) m.glide = time; else m = this.put(id, m.type, x, y, z, body, head, time, now);
      if ((m.flags ^ flags) & DOES.glide) m.looks = null;
      m.look = look;
      m.flags = flags;
    }
    if (news.eye && this.eyes) { this.eyes.every = this.everyEye || 50; this.eyes.tell(news.eye, news.t, now); }
    for (const [id, x, y, z, stage] of news.cracks || []) if (stage < 0) this.cracks.delete(id); else this.cracks.set(id, { x, y, z, stage, at: now });
    if (news.blocks) this.blocks(news.blocks, news.t);
  }

  /** Between two looks of the server a mob glides on. */
  where(m, now) {
    if (m.id === this.eyes?.id) {   // the camera is with this one: it has to move exactly along
      const s = this.eyes.now(now);
      if (s) {
        if (m.stepAt) m.steps = (m.steps || 0) + s.speed * Math.min(0.1, (now - m.stepAt) / 1000) * 2.2;
        m.stepAt = now;
        const slow = clamp(s.speed * 0.7, 0, 1), k = clamp((now - m.at) / m.glide, 0, 1), body = m.fbody + (((m.body - m.fbody) % 360 + 540) % 360 - 180) * k;
        return { x: s.x, y: s.y, z: s.z, body, head: s.yaw, look: s.pitch, walk: m.steps || 0, moving: slow };
      }
    }
    const past = now - m.at, k = clamp(past / m.glide, 0, 1), turn = (a, b) => a + (((b - a) % 360 + 540) % 360 - 180) * Math.min(1, m.glide > 500 ? k * 2 : k);
    const speed = m.far / m.glide * 1000;
    return { x: mix(m.fx, m.x, k), y: mix(m.fy, m.y, k), z: mix(m.fz, m.z, k), body: turn(m.fbody, m.body), head: turn(m.fhead, m.head), look: mix(m.flook, m.look, k),
      walk: m.walk + m.far * k * 2.2, moving: clamp(speed * 0.7, 0, 1) * clamp(1 - (past - m.glide) / 150, 0, 1) };
  }

  /** What the player the camera is with sees. With an older server, only as well as it is told. */
  seen(now) {
    const s = this.eyes?.now(now), m = this.mobs.get(this.eyes?.id);
    if (s || !m) return s;
    const w = this.where(m, now);
    return { x: w.x, y: w.y, z: w.z, tall: m.flags & DOES.sneak ? 1.27 : m.flags & (DOES.swim | DOES.glide) ? 0.4 : 1.62, yaw: w.head, pitch: w.look, room: 4, sky: 15, torch: 0, wet: 0 };
  }

  /** Looks at one player closely, or at nobody. */
  closely(id) {
    if (this.eyes?.id === id) return;
    this.eyes = id ? new Eyes(id) : null;
    if (!id) this.ride = null;
  }

  hidden(m) {
    if (m.player) return m.id === this.eyes?.id && this.ride === 'first';
    if (m.type === 'item') return !this.show.items;
    return !this.show.mobs;
  }

  /** Skins are loaded once and kept as their own little textures. */
  skin(id) {
    if (!id) return {};
    let s = this.skins.get(id);
    if (!s) {
      this.skins.set(id, s = {});
      picture(`${this.api}/skin/${id}.png`).then(img => {
        // Very old skins are half as tall: the left arm and leg use the right ones.
        if (img.height === 32) {
          const c = new OffscreenCanvas(64, 64), x = c.getContext('2d', { willReadFrequently: true });
          x.drawImage(img, 0, 0);
          x.drawImage(img, 0, 16, 16, 16, 16, 48, 16, 16);
          x.drawImage(img, 40, 16, 16, 16, 32, 48, 16, 16);
          img = c;
        }
        s.image = img;
        s.texture = this.texture(img, false);
      }).catch(() => setTimeout(() => this.skins.delete(id), 30000));
    }
    return s;
  }

  /** A trim in the colours of its metal, made once. */
  trim(part) {
    const name = part.picture + part.trim;
    let t = this.trims.get(name);
    if (!t) {
      const image = trimPicture(this.mobSheet, this.mobData.textures[part.picture], part.trim);
      this.trims.set(name, t = { texture: this.texture(image, false), size: [image.width, image.height] });
    }
    return t;
  }

  // ---------- things in hands ----------
  async itemPictures() {
    const [list, sheet] = await Promise.all([fetch(this.files('held.json')).then(r => r.json()), picture(this.files('held.png'))]);
    const c = new OffscreenCanvas(sheet.width, sheet.height), pen = c.getContext('2d', { willReadFrequently: true }), n = list.layers, gl = this.gl;
    pen.drawImage(sheet, 0, 0);
    const pixels = new Uint8Array(n * 1024);
    for (let i = 0; i < n; i++) pixels.set(pen.getImageData(i % list.across * 16, Math.floor(i / list.across) * 16, 16, 16).data, i * 1024);
    this.heldTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.heldTexture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, 16, 16, n);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, 16, 16, n, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, gl.NEAREST);
    this.heldList = list;
    this.heldPixels = pixels;
  }

  heldArray(data) {
    return { count: data.length / 28 * 6, array: this.array({}, data, gl => {
      for (const [i, n, at] of [[0, 3, 0], [1, 3, 12], [2, 1, 24]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, at); }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.quads);
    }) };
  }

  /** The shape of an item, or null while it is being made or if there is none. */
  item(name, using) {
    let look = this.heldList?.items[name];
    if (!look) return null;
    if (using && look.u) look = look.u;
    const key = `${name}|${using && this.heldList.items[name].u ? 1 : 0}`;
    let h = this.held.get(key);
    if (!h) {
      this.held.set(key, h = { display: this.heldList.displays[look.d], tints: look.t, skull: /_(head|skull)$/.test(name) });
      if (look.l) Object.assign(h, this.heldArray(thick(look.l, this.heldPixels)), { flat: true });
      else {
        const id = this.nextJob++;
        this.busy++;
        this.jobs.set(id, m => {
          if (this.closed || !m.mesh?.byteLength) return;
          if (m.dye) h.tints = [m.dye[0] << 16 | m.dye[1] << 8 | m.dye[2]];
          Object.assign(h, this.heldArray(new Float32Array(m.mesh)));
        });
        this.workers[0].postMessage({ kind: 'item', id, name, look });
      }
    }
    return h.array ? h : null;
  }

  /** What someone sees of themselves. */
  drawHands(m, now) {
    const gl = this.gl, gear = gearOf(m) || {}, lefty = !!m.player.left, s = this.seen(now), list = [];
    if (!s || m.flags & (DOES.sleep | DOES.dead)) return;
    m.now = this.where(m, now);
    poseOf(m, m.now, now);   // keeps the time of a hit
    const curve = l => l / (4 - 3 * l), sun = curve(s.sky / 15) * mix(0.25, 1, this.sky ? this.day : 0.7), torch = curve(s.torch / 15), light = [1, 0.95, 0.88].map((t, i) => clamp(sun + torch * t, 0.2, 1) * (m.flags & DOES.hurt && i ? 0.6 : 1));
    for (const [slot, isLeft, bit] of [['main', lefty, DOES.use], ['off', !lefty, DOES.useOff]]) {
      const g = gear[slot], h = g && this.item(g.i, !!(m.flags & bit));
      if (g && !h) continue;
      const place = hand(m, slot, isLeft, g && { name: g.i, display: h.display }, now);
      if (place) list.push([h || this.arm(m, isLeft), place, light, g?.d, g?.g]);
    }
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const world = this.matrix, cracks = this.cracks;
    this.matrix = lens(this.canvas.width / this.canvas.height);
    this.cracks = new Map();
    this.drawHeld(list, now);
    this.matrix = world;
    this.cracks = cracks;
  }

  arm(m, isLeft) {
    const skin = this.skin(m.player.skin), own = skin.image, key = own ? `arm${isLeft ? 1 : 0}` : 'arm', kept = own ? skin : this.steve ||= {};
    if (kept[key]) return kept[key];
    const gl = this.gl, [x, y] = own ? [0, 0] : this.mobData.textures['player/wide/steve'], pixels = armPicture(own || this.mobSheet, isLeft, x, y), t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, 16, 16, 2);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, 16, 16, 2, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, gl.NEAREST);
    return kept[key] = { ...this.heldArray(armShape(own && m.player.slim, isLeft)), texture: t };
  }

  drawHeld(list, now) {
    if (!list.length && !this.cracks.size) return;
    const gl = this.gl, { p, u } = this.programs.held;
    gl.useProgram(p);
    gl.uniformMatrix4fv(u.uView, false, this.matrix);
    gl.activeTexture(gl.TEXTURE0);
    gl.disable(gl.CULL_FACE);
    gl.uniform1i(u.uCracks, 0);
    for (const [h, place, light, dye, shine] of list) {
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, h.texture || (h.flat ? this.heldTexture : this.blockTexture));
      gl.uniformMatrix4fv(u.uPlace, false, place);
      const tints = [1, 1, 1];
      for (let i = 0; i < 3; i++) { const t = h.tints?.[i]; tints.push(...t === undefined ? [1, 1, 1] : rgb(Array.isArray(t) ? dye ?? t[0] : t)); }
      gl.uniform3fv(u['uTints[0]'], tints);
      gl.uniform3f(u.uLight, ...light);
      gl.uniform1f(u.uShine, shine ? now / 1000 % 1000 + 1 : 0);
      gl.bindVertexArray(h.array);
      gl.drawElements(gl.TRIANGLES, h.count, gl.UNSIGNED_INT, 0);
    }
    if (this.cracks.size) {   // darkens and lightens what is under it, like in the game
      gl.uniform1i(u.uCracks, 1);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.blockTexture);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.DST_COLOR, gl.SRC_COLOR);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(-1, -10);
      gl.depthMask(false);
      gl.enable(gl.CULL_FACE);
      const e = this.eye;
      for (const [id, c] of this.cracks) {
        if (now - c.at > 20000) { this.cracks.delete(id); continue; }
        const h = this.crackShape(c.stage);
        gl.uniformMatrix4fv(u.uPlace, false, asBlock([c.x + 0.5 - e.x, c.y - e.y, c.z + 0.5 - e.z]));
        gl.bindVertexArray(h.array);
        gl.drawElements(gl.TRIANGLES, h.count, gl.UNSIGNED_INT, 0);
      }
      gl.disable(gl.CULL_FACE);
      gl.depthMask(true);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.disable(gl.BLEND);
    }
  }

  crackShape(stage) {
    const name = `cracks ${stage}`;
    if (!this.held.has(name)) {
      const layer = this.crackLayers[stage], out = [], a = -0.02, b = 16.02;
      for (const side of [[[a, b, b], [a, a, b], [b, a, b], [b, b, b]], [[b, b, a], [b, a, a], [a, a, a], [a, b, a]], [[a, b, a], [a, a, a], [a, a, b], [a, b, b]],
        [[b, b, b], [b, a, b], [b, a, a], [b, b, a]], [[a, b, a], [a, b, b], [b, b, b], [b, b, a]], [[a, a, b], [a, a, a], [b, a, a], [b, a, b]]])
        side.forEach((c, i) => out.push(...c, i > 1 ? 1 : 0, i === 1 || i === 2 ? 1 : 0, layer, 0));
      this.held.set(name, this.heldArray(new Float32Array(out)));
    }
    return this.held.get(name);
  }

  light() {
    const d = this.sky ? this.day : 0.75;
    return [mix(0.42, 1, d), mix(0.46, 1, d), mix(0.62, 1, d)];
  }

  drawMobs(now) {
    const gl = this.gl, groups = new Map(), icons = [], held = [], e = this.eye, light = this.light();
    this.onScreen = [];
    for (const m of this.mobs.values()) {
      if (this.hidden(m)) { m.screen = null; continue; }
      const w = this.where(m, now), s = this.project(w.x, w.y + 0.9, w.z);
      m.screen = s;
      m.now = w;
      if (!s || s.x < -80 || s.y < -80 || s.x > this.size.w + 80 || s.y > this.size.h + 80) { m.screen = null; continue; }
      this.onScreen.push(m);
      const big = s.scale > 9 && s.away < 420;
      if (!m.looks) m.looks = looksOf(m, this.mobData);
      const hot = m.flags & DOES.hurt || m.flags & DOES.dead ? [1.35, 0.5, 0.5] : m.more.fire ? [1.2, 0.8, 0.6] : [1, 1, 1], lit = light.map((l, i) => l * hot[i]), at = [w.x - e.x, w.y - e.y, w.z - e.z];
      if (s.scale > 12 && (m.type === 'item' || m.type === 'falling_block' || m.type === 'tnt')) {
        const h = this.item(m.type === 'tnt' ? 'tnt' : m.more.kind);
        if (h) {
          held.push([h, m.type === 'item' ? onGround(at, h.display, now / 1000 + m.id, Math.sin(now / 500 + m.id) * 0.1 + 0.1) : asBlock(at, 0.98), lit, undefined, m.more.g]);
          continue;
        }
      }
      if ((!big || !m.looks.parts.length) && !m.player) {
        const icon = this.icon(m);
        if (icon) icons.push(w.x - e.x, w.y + (m.type === 'item' ? 0.35 : 0.9) - e.y, w.z - e.z, m.type === 'item' ? clamp(s.scale * 0.35, 6, 40) * this.ratio : clamp(s.scale * 0.9, 9, 17) * this.ratio, ...icon);
        if (!big || !m.looks.parts.length) continue;
      }
      const body = w.body * RAD, turned = clamp((((w.head - w.body) % 360 + 540) % 360) - 180, -75, 75), pose = poseOf(m, { ...w, head: turned }, now), size = m.looks.scale;
      const gear = big || m.player ? gearOf(m) : null;
      if (gear && m.arms && s.scale > 9) {
        const lefty = !!(m.player || m.more).left;
        for (const [slot, isLeft, bit] of [['main', lefty, DOES.use], ['off', !lefty, DOES.useOff]]) {
          const g = gear[slot], h = g && this.item(g.i, !!(m.flags & bit)), place = h && inHand(at, size, body, pose, m.arms, isLeft, h.display, m.player?.slim);
          if (place) held.push([h, place, lit, g.d, g.g]);
        }
        const g = gear.head, h = g && !g.a && this.item(g.i), place = h && onHead(at, size, body, pose, m.arms, turned * RAD, h.display, h.skull);
        if (place) held.push([h, place, lit, g.d, g.g]);
      }
      for (let part of m.looks.parts) {
        const shape = this.mobData.shapes[part.shape];
        let skin = part.skin && this.skin(part.skin);
        if (!shape) continue;
        if (skin && !skin.texture) {   // still loading, or it could not be fetched
          part = { ...part, skin: null, picture: 'player/wide/steve' };
          skin = null;
        }
        if (part.trim) skin = this.trim(part);
        const key = `${part.shape}|${part.skin || part.picture}|${part.clear || 0}|${part.trim || ''}|${part.shine ? 1 : 0}`;
        let g = groups.get(key);
        if (!g) groups.set(key, g = { shape, part, texture: skin?.texture, size: skin?.size, list: [] });
        const tint = part.tint || [1, 1, 1];
        g.list.push(at[0], at[1] + (part.lift || 0), at[2], size * (part.scale || 1),
          body + (part.turn || 0) * RAD + (pose.spin || 0), turned * RAD, pose.legs, pose.look,
          tint[0] * lit[0], tint[1] * lit[1], tint[2] * lit[2], pose.ride || 0,
          pose.right, pose.left, pose.rightTurn, pose.leftTurn, pose.sneak, pose.lean, pose.up, pose.ahead);
      }
    }
    const { p, u } = this.programs.mob;
    gl.useProgram(p);
    gl.uniformMatrix4fv(u.uView, false, this.matrix);
    gl.disable(gl.CULL_FACE);
    const sorted = [...groups.values()].sort((a, b) => (a.part.clear || 0) - (b.part.clear || 0));
    for (const g of sorted) this.mobGroup(g, u, now);
    this.drawHeld(held, now);
    if (icons.length) {
      const { p, u } = this.programs.icon;
      gl.useProgram(p);
      gl.uniformMatrix4fv(u.uView, false, this.matrix);
      gl.uniform2f(u.uScreen, this.canvas.width, this.canvas.height);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.iconTexture);
      gl.enable(gl.BLEND);
      gl.bindVertexArray(this.iconArray);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.corner);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(icons), gl.STREAM_DRAW);
      for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(1 + i); gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(1 + i, 1); }
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, icons.length / 8);
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
  }

  mobGroup({ shape, part, texture, size = [64, 64], list }, u, now = 0) {
    const gl = this.gl, [start, count] = shape, rect = texture ? [0, 0, ...size] : this.mobData.textures[part.picture];
    if (!rect) return;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture || this.mobTexture);
    gl.uniform4f(u.uRect, ...rect);
    gl.uniform2f(u.uAtlas, ...(texture ? size : this.mobData.size));
    gl.uniform1f(u.uShine, part.shine ? now / 1000 % 1000 + 1 : 0);
    gl.uniform1f(u.uClear, part.clear || 0);
    if (part.clear) gl.enable(gl.BLEND); else gl.disable(gl.BLEND);
    gl.bindVertexArray(this.mobArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.mobVertices);
    const from = start * 18;
    gl.enableVertexAttribArray(0); gl.vertexAttribIPointer(0, 3, gl.SHORT, 18, from);
    gl.enableVertexAttribArray(1); gl.vertexAttribIPointer(1, 3, gl.SHORT, 18, from + 6);
    gl.enableVertexAttribArray(2); gl.vertexAttribIPointer(2, 2, gl.SHORT, 18, from + 12);
    gl.enableVertexAttribArray(3); gl.vertexAttribIPointer(3, 1, gl.SHORT, 18, from + 16);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.STREAM_DRAW);
    for (let i = 0; i < 5; i++) { gl.enableVertexAttribArray(4 + i); gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, 80, i * 16); gl.vertexAttribDivisor(4 + i, 1); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.quads);
    gl.drawElementsInstanced(gl.TRIANGLES, count / 4 * 6, gl.UNSIGNED_INT, 0, list.length / 20);
    gl.disable(gl.BLEND);
  }

  // ---------- small pictures of mobs, for the list and for mobs far away ----------
  iconSheet() {
    this.iconSize = 64;
    this.iconCanvas = new OffscreenCanvas(1024, 1024);
    this.iconPen = this.iconCanvas.getContext('2d', { willReadFrequently: true });   // drawn without the graphics card: some Safari versions mix it up with the textures here
    this.iconCount = 0;
    this.iconTexture = this.texture(this.iconCanvas, true);
    const gl = this.gl;
    this.iconFrame = gl.createFramebuffer();
    this.iconTarget = gl.createTexture();
    this.iconDepth = gl.createRenderbuffer();
    this.iconRoom(128);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.iconFrame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.iconTarget, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.iconDepth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // Things without a 3D shape use the picture they have in the inventory.
    Promise.all([picture(this.files('items.webp')), fetch(this.files('items.json')).then(r => r.json())]).then(([sheet, data]) => {
      this.items = { sheet, data };
      this.iconFor.clear();
      this.onicons?.();
    }).catch(() => {});
  }

  /** How large a picture of a mob can be. */
  iconRoom(S) {
    if (this.iconSide === S) return;
    this.iconSide = S;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.iconTarget);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, S, S, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.iconDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, S, S);
  }

  iconName(m) {
    return m.type === 'item' ? `item:${m.more?.kind}` : m.type;
  }

  /** Where on the sheet the picture of this mob is: [x, y, width, height] from 0 to 1. */
  icon(m) {
    const name = this.iconName(m);
    let at = this.iconFor.get(name);
    if (at !== undefined) return at;
    if (this.iconCount >= 256 || (this.iconsNow = (this.iconsNow || 0) + 1) > 3) return null;   // a few per frame
    const looks = m.type === 'item' ? { parts: [] } : looksOf({ type: m.type, more: { ...m.more, baby: 0 } });
    let picture = looks.parts.length ? this.portrait(looks) : null;
    if (!picture) {
      if (!this.items) return null;
      const entry = this.items.data.items[m.type === 'item' ? m.more?.kind : { small_fireball: 'fire_charge', fireball: 'fire_charge', potion: 'splash_potion', falling_block: 'sand', glow_item_frame: 'glow_item_frame' }[m.type] || m.type];
      if (entry) picture = { image: this.items.sheet, x: entry[0] % this.items.data.cols * this.items.data.size, y: Math.floor(entry[0] / this.items.data.cols) * this.items.data.size, size: this.items.data.size };
    }
    if (!picture) { this.iconFor.set(name, null); return null; }
    const i = this.iconCount++, S = this.iconSize, x = (i % 16) * S, y = Math.floor(i / 16) * S, pen = this.iconPen;
    pen.imageSmoothingEnabled = !!looks.parts.length;
    if (looks.parts.length) {   // a dark edge, so it stands out on any land
      pen.shadowColor = '#000c'; pen.shadowBlur = 5;
    }
    pen.drawImage(picture.image, picture.x, picture.y, picture.size, picture.size, x + 3, y + 3, S - 6, S - 6);
    pen.shadowColor = 'transparent';
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.iconTexture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.iconCanvas);
    this.iconFor.set(name, at = [x / 1024, y / 1024, S / 1024, S / 1024]);
    this.onicons?.();
    return at;
  }

  /** A player from the front with everything they wear, as a canvas. */
  figure(m) {
    const got = this.portrait({ ...looksOf(m, this.mobData), scale: 1 }, true);
    if (!got) return null;
    const c = document.createElement('canvas');
    c.width = got.wide; c.height = got.high;
    c.getContext('2d', { willReadFrequently: true }).drawImage(got.image, got.left, got.top, got.wide, got.high, 0, 0, got.wide, got.high);
    return c;
  }

  portrait(looks, large) {
    const gl = this.gl, S = large ? 512 : 128;
    this.iconRoom(S);
    const boxes = [];
    for (const part of looks.parts) {
      const shape = this.mobData.shapes[part.shape];
      if (shape) boxes.push(shape);
    }
    if (!boxes.length) return null;
    const high = Math.max(...boxes.map(b => b[2])), wide = Math.max(high, 0.9, Math.max(...boxes.map(b => b[3])) * 1.7);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.iconFrame);
    gl.viewport(0, 0, S, S);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    const { p, u } = this.programs.mob;
    gl.useProgram(p);
    // From the front and a little above, without perspective
    const k = 1.25 / wide, a = 0.38, c = Math.cos(a), s = Math.sin(a), mid = high / 2;
    gl.uniformMatrix4fv(u.uView, false, new Float32Array([k, 0, 0, 0, 0, k * c, -0.1 * s, 0, 0, -k * s, -0.1 * c, 0, 0, -mid * k * c, 0, 1]));
    gl.disable(gl.CULL_FACE);
    for (let part of looks.parts) {
      const shape = this.mobData.shapes[part.shape], t = part.tint || [1, 1, 1];
      let own = part.trim ? this.trim(part) : part.skin && this.skin(part.skin);
      if (part.skin && !own.texture) { part = { ...part, picture: 'player/wide/steve' }; own = null; }
      if (shape) this.mobGroup({ shape, part, texture: own?.texture, size: own?.size, list: [0, part.lift || 0, 0, part.scale || 1, (-32 + (part.turn || 0)) * RAD, 0, 0.25, 0, t[0] * 1.1, t[1] * 1.1, t[2] * 1.1, 0, 0.1, -0.1, 0, 0, 0, 0, 0, 0] }, u);
    }
    const pixels = new Uint8ClampedArray(S * S * 4);
    gl.readPixels(0, 0, S, S, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.programs.mob.p);
    gl.bindVertexArray(null);
    // Upside down in WebGL. Then cut to what is there.
    const flipped = new ImageData(S, S);
    let x1 = S, y1 = S, x2 = 0, y2 = 0;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const from = ((S - 1 - y) * S + x) * 4, to = (y * S + x) * 4;
      if (!pixels[from + 3]) continue;
      for (let i = 0; i < 4; i++) flipped.data[to + i] = pixels[from + i];
      x1 = Math.min(x1, x); x2 = Math.max(x2, x + 1); y1 = Math.min(y1, y); y2 = Math.max(y2, y + 1);
    }
    if (x2 <= x1) return null;
    const image = new OffscreenCanvas(S, S);
    image.getContext('2d', { willReadFrequently: true }).putImageData(flipped, 0, 0);
    const size = Math.max(x2 - x1, y2 - y1);
    return { image, left: x1, top: y1, wide: x2 - x1, high: y2 - y1, x: (x1 + x2 - size) / 2, y: (y1 + y2 - size) / 2, size };
  }

  // ---------- drawing ----------
  resize() {
    // One dot of the picture for each dot of the screen, or the browser would stretch it and blur it.
    const box = this.canvas.getBoundingClientRect();
    let dots = { w: box.width * devicePixelRatio, h: box.height * devicePixelRatio };
    // The browser knows the exact size, but some that pretend to have another screen get it wrong.
    if (this.dots && Math.abs(this.dots.w - dots.w) < 2 && Math.abs(this.dots.h - dots.h) < 2) dots = this.dots;
    this.ratio = devicePixelRatio * this.quality;
    const w = Math.max(1, Math.round(dots.w * this.quality)), h = Math.max(1, Math.round(dots.h * this.quality));
    this.size = { w: Math.max(1, box.width), h: Math.max(1, box.height) };
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
  }

  visible(x, z, size, low, high) {
    const m = this.matrix, e = this.eye;
    let out = [0, 0, 0, 0, 0];
    for (let i = 0; i < 8; i++) {
      const a = x + (i & 1 ? size : 0) - e.x, b = (i & 2 ? high : low) - e.y, c = z + (i & 4 ? size : 0) - e.z;
      const px = a * m[0] + b * m[4] + c * m[8], py = a * m[1] + b * m[5] + c * m[9], w = a * m[3] + b * m[7] + c * m[11];
      if (px < -w) out[0]++; if (px > w) out[1]++; if (py < -w) out[2]++; if (py > w) out[3]++; if (w < 0) out[4]++;
    }
    return !out.some(n => n === 8);
  }

  frame(now) {
    if (this.lost || this.closed) return;
    const gl = this.gl;
    this.resize();
    this.aim();
    this.iconsNow = 0;
    this.collect();
    const e = this.eye, d = this.sky ? this.day : 1;
    const top = this.dim === 'the_nether' ? [0.2, 0.03, 0.03] : !this.sky ? [0.05, 0.03, 0.09] : [mix(0.02, 0.36, d), mix(0.03, 0.58, d), mix(0.09, 0.96, d)];
    const fog = this.dim === 'the_nether' ? [0.2, 0.045, 0.04] : !this.sky ? [0.075, 0.055, 0.115] : [mix(0.055, 0.68, d), mix(0.075, 0.8, d), mix(0.15, 0.96, d)];
    if (this.dark) for (const c of [top, fog]) for (let i = 0; i < 3; i++) c[i] *= 1 - this.dark;
    const reachFog = Math.max(2600, e.above * 9);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(...fog, 1);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(this.programs.sky.p);
    gl.uniform3f(this.programs.sky.u.uTop, ...top);
    gl.uniform3f(this.programs.sky.u.uFog, ...fog);
    gl.uniform1f(this.programs.sky.u.uPitch, -e.pitch * RAD);
    gl.uniform1f(this.programs.sky.u.uFov, e.tan);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);

    // Close-up pieces, front to back
    const shown = [], reach = this.reach(), hide = new Map();
    for (const p of this.near.values()) {
      if (!p.ready || !reach) continue;
      const k = Math.floor(p.x / 8) + ',' + Math.floor(p.z / 8), bits = hide.get(k) || hide.set(k, [0, 0]).get(k);
      bits[(p.z & 7) >> 2] |= 1 << ((p.z & 3) * 8 + (p.x & 7));
      if (this.visible(p.x * NEAR, p.z * NEAR, NEAR, p.low, p.high)) shown.push([Math.hypot(p.x * NEAR + 32 - e.x, p.z * NEAR + 32 - e.z), p]);
    }
    shown.sort((a, b) => a[0] - b[0]);
    const { p: tp, u: tu } = this.programs.terrain;
    gl.useProgram(tp);
    gl.uniformMatrix4fv(tu.uView, false, this.matrix);
    gl.uniform3f(tu.uFog, ...fog);
    gl.uniform1f(tu.uFogFrom, reachFog * 0.35); gl.uniform1f(tu.uFogTo, reachFog);
    gl.uniform1f(tu.uDay, this.sky ? this.day : 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.blockTexture);
    gl.uniform1i(tu.uClear, 0);
    gl.uniform1f(tu.uAppear, 1);
    for (const [, p] of shown) if (p.opaque) {
      gl.uniform3f(tu.uOffset, p.x * NEAR - e.x, -e.y, p.z * NEAR - e.z);
      gl.bindVertexArray(p.opaque.array);
      gl.drawElements(gl.TRIANGLES, p.opaque.count, gl.UNSIGNED_INT, 0);
    }
    // The land beyond
    const { p: fp, u: fu } = this.programs.far;
    gl.useProgram(fp);
    gl.uniformMatrix4fv(fu.uView, false, this.matrix);
    gl.uniform3f(fu.uFog, ...fog);
    gl.uniform1f(fu.uFogFrom, reachFog * 0.35); gl.uniform1f(fu.uFogTo, reachFog);
    gl.uniform1f(fu.uDay, this.sky ? this.day : 1);
    gl.uniform1f(fu.uAppear, 1);
    for (const p of this.far.values()) {
      if (this.dark > 0.9 || !p.ready || !this.visible(p.x * 512, p.z * 512, 512, p.low, p.high + 2)) continue;
      const bits = hide.get(`${p.x},${p.z}`) || [0, 0];
      gl.uniform2ui(fu.uHidden, bits[0] >>> 0, bits[1] >>> 0);
      gl.uniform3f(fu.uOffset, p.x * 512 - e.x, -e.y, p.z * 512 - e.z);
      gl.bindTexture(gl.TEXTURE_2D, p.texture);
      gl.bindVertexArray(p.array);
      gl.drawElements(gl.TRIANGLES, p.count, gl.UNSIGNED_SHORT, 0);
    }
    this.drawMobs(now);
    const own = this.ride === 'first' && this.mobs.get(this.eyes?.id);
    // Water, ice and glass last, back to front
    gl.useProgram(tp);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.blockTexture);
    gl.uniform1i(tu.uClear, 1);
    gl.enable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.depthMask(true);
    for (let i = shown.length - 1; i >= 0; i--) {
      const p = shown[i][1];
      if (!p.clear) continue;
      gl.uniform3f(tu.uOffset, p.x * NEAR - e.x, -e.y, p.z * NEAR - e.z);
      gl.bindVertexArray(p.clear.array);
      gl.drawElements(gl.TRIANGLES, p.clear.count, gl.UNSIGNED_INT, 0);
    }
    gl.disable(gl.BLEND);
    if (own) this.drawHands(own, now);
    gl.bindVertexArray(null);
    this.moved = false;
  }

  /** Still fetching something the camera can see? */
  get loading() {
    return this.busy > 0;
  }
}
