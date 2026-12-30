// Fly or walk through east London, York Road to Mile End Park, in 1/32 metre blocks. How the pieces are made: city-src/README.md.
import { MODELS, REACH, build } from '/city/app/models.js?v=20261230025608';
import { GROUND, groundV, groundF, meshV, meshF, thingV, thingF, skyV, skyF, depthF, depthMeshF } from '/city/app/shaders.js?v=20261230025608';

const V = 1;                                             // change when the files in /city/tiles change
const $ = id => document.getElementById(id), canvas = $('view'), rad = Math.PI / 180, T = 256;
const gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance', alpha: false });
const say = text => { $('note').textContent = text; $('note').hidden = !text; };
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

const TIMES = {
  Day: { sky: ['#cfe3ee', '#99caf2', '#65a9e8', '#317dd5'], sun: [1.2, 1.11, .95], air: [.46, .54, .67], at: [142, 44], night: 0 },
  Sunset: { sky: ['#fdbd84', '#e3b4a0', '#8a93bd', '#33568f'], sun: [1.6, .9, .5], air: [.42, .43, .58], at: [250, 15], night: .5 },
  Night: { sky: ['#22335f', '#152650', '#0a1536', '#03071a'], sun: [.13, .16, .28], air: [.07, .09, .17], at: [150, 48], night: 1 },
};
// Where to stand: x east, height above the ground, z south, then turn and tilt
const PLACES = {
  'York Road': [4512, 13, 640, 172, -10],
  'Stratford': [3420, 34, 1010, 238, -16],
  'High Street': [2800, 26, 1720, 38, -10],
  'Bow Flyover': [2394, 27, 2288, -64, -13],
  'Bow Church': [2092, 22, 2402, 32, -14],
  'Bow Road': [1560, 22, 2560, 66, -12],
  'Mile End': [990, 26, 2900, -40, -12],
  'Above': [2700, 420, 2900, 6, -38],
};

function program(v, f) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const { name } = gl.getActiveUniform(p, i); u[name.replace('[0]', '')] = gl.getUniformLocation(p, name); }
  return { p, u };
}
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const linear = c => [1, 3, 5].map(i => (parseInt(c.slice(i, i + 2), 16) / 255) ** 2.2);

let index, tiles = new Map(), now = 'Day', scale = Math.min(devicePixelRatio || 1, 2), walking = false;
const cam = { p: [2394, 40, 2288], yaw: -64 * rad, pitch: -13 * rad };
let trip = null, tour = null, P = {}, models, names, flat, sunDir = [0, 1, 0];
const NEAR = 380, KEEP = 560;                            // metres: fetch the fine files inside the first, drop them past the second
const shade = [{ half: 95, step: 14, size: 2048 }, { half: 700, step: 160, size: 2048 }];

// ---------------------------------------------------------------- graphics card
const tex2d = (internal, w, h, format, type, data, filter, mips) => {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
  if (mips) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
};
const buffer = (data, target = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, gl.STATIC_DRAW); return b; };
const grids = {};
/** A square net of points, every `skip`-th of `n`, with a hem hanging from its edge. */
function grid(n, skip) {
  const key = n + '/' + skip; if (grids[key]) return grids[key];
  const pts = [], idx = [], m = n / skip + 1;
  for (let z = 0; z < m; z++) for (let x = 0; x < m; x++) pts.push(x * skip, z * skip, 0);
  for (let z = 0; z < m - 1; z++) for (let x = 0; x < m - 1; x++) { const a = z * m + x; idx.push(a, a + m, a + 1, a + 1, a + m, a + m + 1); }
  for (const [x, z, dx, dz] of [[0, 0, 1, 0], [0, n, 1, 0], [0, 0, 0, 1], [n, 0, 0, 1]]) for (let i = 0; i < m; i++) { const s = pts.length / 3; pts.push(x + dx * i * skip, z + dz * i * skip, 0, x + dx * i * skip, z + dz * i * skip, 1); if (i) idx.push(s - 2, s - 1, s, s, s - 1, s + 1); }
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao); buffer(new Int16Array(pts)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.SHORT, false, 0, 0); buffer(new Uint32Array(idx), gl.ELEMENT_ARRAY_BUFFER); gl.bindVertexArray(null);
  return grids[key] = { vao, n: idx.length };
}
function meshOf(d) {
  if (!d.i) return null;
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const a = buffer(d.verts); const I = (l, n, t, o) => { gl.enableVertexAttribArray(l); gl.vertexAttribIPointer(l, n, t, 20, o); };
  I(0, 3, gl.SHORT, 0); I(1, 2, gl.UNSIGNED_BYTE, 6); I(2, 2, gl.UNSIGNED_SHORT, 8); I(3, 2, gl.UNSIGNED_SHORT, 12); gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 3, gl.BYTE, true, 20, 16); I(5, 1, gl.UNSIGNED_BYTE, 19);
  const b = buffer(d.index, gl.ELEMENT_ARRAY_BUFFER); gl.bindVertexArray(null); return { vao, n: d.i, bufs: [a, b] };
}
function thingsOf(d) {
  const runs = [], bufs = []; if (!d.n) return { runs, bufs };
  const b = buffer(d.things); bufs.push(b);
  for (let i = 0; i < d.n;) { const k = d.things[i * 12 + 6]; let j = i; while (j < d.n && d.things[j * 12 + 6] === k) j++; if (MODELS[k]?.length) runs.push({ k, from: i, n: j - i }); i = j; }
  for (const r of runs) {
    r.vao = placed(b, r.from); if (r.k === 24) r.far = r.vao;
  }
  return { runs, bufs };
}
function placed(b, from) {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, models.b);
  for (const [l, n, t, norm, o] of [[0, 3, gl.FLOAT, false, 0], [1, 4, gl.BYTE, true, 12], [2, 3, gl.UNSIGNED_BYTE, true, 16]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, t, norm, 20, o); }
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  for (const [l, n, t, o] of [[3, 3, gl.SHORT, 0], [4, 2, gl.UNSIGNED_BYTE, 6], [5, 2, gl.UNSIGNED_SHORT, 8]]) { gl.enableVertexAttribArray(l); gl.vertexAttribIPointer(l, n, t, 12, from * 12 + o); gl.vertexAttribDivisor(l, 1); }
  gl.bindVertexArray(null); return vao;
}
function setup() {
  P = { ground: program(groundV, groundF), mesh: program(meshV, meshF), thing: program(thingV, thingF), sky: program(skyV, skyF), dGround: program(groundV, depthF), dMesh: program(meshV, depthMeshF), dThing: program(thingV, depthF) };
  const m = build(); models = { b: buffer(m.buf), parts: m.parts };
  flat = tex2d(gl.R8UI, 1, 1, gl.RED_INTEGER, gl.UNSIGNED_BYTE, new Uint8Array(1), gl.NEAREST);
  for (const s of shade) {
    s.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, s.tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, s.size, s.size);
    for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    s.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, s.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, s.tex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.clear(gl.DEPTH_BUFFER_BIT); s.m = new Float32Array(16); s.dirty = true; s.last = -1e9;
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}

// ---------------------------------------------------------------- loading: the whole city roughly, then the fine files around you
const workers = [], waiting = []; let ticket = 0; const asked = new Map();
function ask(t, near) { t[near ? 'nearState' : 'farState'] = 1; waiting.push({ t, near }); }
function pump() {
  const d = q => q.t.away + (q.near ? 0 : -150);
  for (const w of workers) if (!w.busy && waiting.length) {
    let b = 0; for (let i = 1; i < waiting.length; i++) if (d(waiting[i]) < d(waiting[b])) b = i;
    const q = waiting.splice(b, 1)[0];
    if (q.near && q.t.away > KEEP) { q.t.nearState = 0; continue; }
    w.busy = true; asked.set(++ticket, { ...q, w }); w.postMessage({ id: ticket, near: q.near, ground: GROUND, url: `/city/tiles/${q.t.x}_${q.t.z}${q.near ? 'b' : 'a'}.bin?v=${V}` });
  }
}
function arrived({ data: d }) {
  const { t, near, w } = asked.get(d.id); asked.delete(d.id); w.busy = false;
  if (d.error) { const k = near ? 'nearState' : 'farState'; t.tries = (t.tries || 0) + 1; t[k] = 3; if (t.tries < 5) setTimeout(() => { t[k] = 0; if (!near) ask(t, false); }, 1500 * t.tries); else if (!near && ![...tiles.values()].some(q => q.far)) say('The city did not load (' + d.error + '). Check the connection and reload.'); return pump(); }
  if (near) {
    t.near = { heights: tex2d(gl.R16I, T + 1, T + 1, gl.RED_INTEGER, gl.SHORT, d.height, gl.NEAREST), kinds: tex2d(gl.R8UI, 2048, 2048, gl.RED_INTEGER, gl.UNSIGNED_BYTE, d.cls, gl.NEAREST), colours: tex2d(gl.RGBA8, 512, 512, gl.RGBA, gl.UNSIGNED_BYTE, d.colour, gl.LINEAR, true), shades: tex2d(gl.RG8, T, T, gl.RG, gl.UNSIGNED_BYTE, d.shade, gl.LINEAR), mesh: meshOf(d), ...thingsOf(d), h: d.height, m: T + 1, stride: 1 };
    t.nearState = 2; for (const s of shade) s.dirty = true;
  } else {
    t.far = { heights: tex2d(gl.R16I, 33, 33, gl.RED_INTEGER, gl.SHORT, d.height, gl.NEAREST), colours: tex2d(gl.RGBA8, T, T, gl.RGBA, gl.UNSIGNED_BYTE, d.colour, gl.LINEAR, true), mesh: meshOf(d), ...thingsOf(d), h: d.height, m: 33, stride: 8 };
    t.solid = d.solid; t.walk = d.walk; t.base = d.base; t.farState = 2; t.rise = still ? 0 : 30; shade[0].dirty = shade[1].dirty = true;
  }
  pump();
}
function drop(t) {
  const n = t.near; t.near = null; t.nearState = 0;
  for (const k of ['heights', 'kinds', 'colours', 'shades']) gl.deleteTexture(n[k]);
  for (const r of n.runs) gl.deleteVertexArray(r.vao); for (const b of n.bufs) gl.deleteBuffer(b); if (n.mesh) { gl.deleteVertexArray(n.mesh.vao); for (const b of n.mesh.bufs) gl.deleteBuffer(b); }
}
function stream() {
  for (const t of tiles.values()) {
    const dx = Math.max(t.X - cam.p[0], 0, cam.p[0] - t.X - T), dz = Math.max(t.Z - cam.p[2], 0, cam.p[2] - t.Z - T), up = Math.max(cam.p[1] - 60, 0); t.away = Math.hypot(dx, dz, up * .8);
    if (!t.nearState && t.away < NEAR) ask(t, true); else if (t.nearState === 2 && t.away > KEEP) drop(t);
  }
  pump();
}

// ---------------------------------------------------------------- drawing
function visible(m, t) {
  let l = 1, r = 1, b = 1, u = 1, f = 1;
  for (let i = 0; i < 8; i++) {
    const x = t.X - 6 + (i & 1) * (T + 12), y = i >> 1 & 1 ? t.hi + 14 : t.lo - 14, z = t.Z - 6 + (i >> 2) * (T + 12);
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], w = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cx > -w) l = 0; if (cx < w) r = 0; if (cy > -w) b = 0; if (cy < w) u = 0; if (w > 0) f = 0;
  }
  return !(l || r || b || u || f);
}
const bind = (unit, t, loc) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); if (loc) gl.uniform1i(loc, unit); };
let shared = () => {};
function paint(list, m, pass) {                         // pass 0: to the screen, 1: near shadows, 2: far shadows
  const g = pass ? P.dGround : P.ground, w = pass ? P.dMesh : P.mesh, o = pass ? P.dThing : P.thing; let tris = 0;
  // Buildings first: they hide most of the ground
  gl.useProgram(w.p); shared(w.u); gl.uniformMatrix4fv(w.u.view, false, m); if (w.u.palette) gl.uniform3fv(w.u.palette, index.palette); bind(4, names, w.u.names);
  if (!pass) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  for (const t of list) {
    gl.uniform3f(w.u.origin, t.X, 0, t.Z); gl.uniform1f(w.u.rise, pass ? 0 : t.rise);
    for (const q of [t.far.mesh, pass < 2 && t.near && t.away < (pass ? 90 : 420) ? t.near.mesh : null]) if (q) { gl.bindVertexArray(q.vao); gl.drawElements(gl.TRIANGLES, q.n, gl.UNSIGNED_INT, 0); tris += q.n / 3; }
  }
  gl.useProgram(o.p); shared(o.u); gl.uniformMatrix4fv(o.u.view, false, m);
  for (const t of list) {
    gl.uniform3f(o.u.origin, t.X, 0, t.Z); gl.uniform1f(o.u.rise, pass ? 0 : t.rise);
    for (const part of [t.far, t.near]) if (part) for (const r of part.runs) {
      if (pass === 2 && r.k !== 24) continue;
      let k = r.k; if (k === 24 && (pass === 2 || t.away > 110)) k = 26; else if (t.away > (pass ? 90 : REACH[r.k])) continue;
      const [first, n] = models.parts[k]; gl.bindVertexArray(r.vao); gl.drawArraysInstanced(gl.TRIANGLES, first, n, r.n); tris += n / 3 * r.n;
    }
  }
  gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  gl.useProgram(g.p); shared(g.u); gl.uniformMatrix4fv(g.u.view, false, m); if (g.u.paint) gl.uniform3fv(g.u.paint, GROUND.map(v => v / 255));
  for (const t of list) {
    const q = t.near || t.far, a = grid(t.near ? T : 32, t.near ? (t.away < 200 ? 1 : 4) : 1);
    gl.uniform3f(g.u.origin, t.X, 0, t.Z); gl.uniform1f(g.u.rise, pass ? 0 : t.rise); gl.uniform1i(g.u.stride, q.stride); bind(0, q.heights, g.u.heights);
    if (!pass) { gl.uniform1f(g.u.detail, t.near ? 1 : 0); bind(1, t.near ? q.kinds : flat, g.u.kinds); bind(2, q.colours, g.u.colours); bind(3, t.near ? q.shades : q.colours, g.u.shades); }
    gl.bindVertexArray(a.vao); gl.drawElements(gl.TRIANGLES, a.n, gl.UNSIGNED_INT, 0); tris += a.n / 3;
  }
  return tris;
}
function shadows(t) {
  const [az, el] = TIMES[now].at.map(v => v * rad), f = sunDir = [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)];
  const r = [Math.cos(az), 0, Math.sin(az)], u = [-Math.sin(az) * Math.sin(el), Math.cos(el), Math.cos(az) * Math.sin(el)];
  shade.forEach((s, i) => {
    const look = Math.min(s.half * .55, 60 + s.half * .3), c = [cam.p[0] + Math.sin(cam.yaw) * look * (i ? .6 : .75), 12, cam.p[2] - Math.cos(cam.yaw) * look * (i ? .6 : .75)];
    const moved = !s.c || Math.hypot(c[0] - s.c[0], c[2] - s.c[2]) > s.step;
    if (!moved && !(s.dirty && t - s.last > (i ? 900 : 350)) || t - s.last < (i ? 250 : 0)) return;
    s.c = c; s.dirty = false; s.last = t;
    const dot = a => a[0] * c[0] + a[1] * c[1] + a[2] * c[2], cell = 2 * s.half / s.size, snap = v => Math.round(v / cell) * cell, R = s.half, Z = 900, dr = snap(dot(r)), du = snap(dot(u)), df = dot(f);
    s.m = new Float32Array([r[0] / R, u[0] / R, -f[0] / Z, 0, 0, u[1] / R, -f[1] / Z, 0, r[2] / R, u[2] / R, -f[2] / Z, 0, -dr / R, -du / R, df / Z, 1]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, s.fb); gl.viewport(0, 0, s.size, s.size); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 3);
    paint([...tiles.values()].filter(q => q.far && visible(s.m, q)), s.m, i + 1); gl.disable(gl.POLYGON_OFFSET_FILL);
  });
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}
function draw(t) {
  const w = Math.max(1, Math.round(innerWidth * scale)), h = Math.max(1, Math.round(innerHeight * scale));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  shared = () => {}; gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); shadows(t);
  gl.viewport(0, 0, w, h);
  const S = TIMES[now], f = 1 / Math.tan((w > h ? 58 : 74) * rad / 2), near = .25, far = 6500, aspect = w / h, e = cam.p;
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), R = [cy, 0, sy], F = [sy * cp, sp, -cy * cp], U = [-sy * sp, cp, cy * sp], dot = a => -(a[0] * e[0] + a[1] * e[1] + a[2] * e[2]);
  const m = mul([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0], [R[0], U[0], -F[0], 0, R[1], U[1], -F[1], 0, R[2], U[2], -F[2], 0, dot(R), dot(U), -dot(F), 1]);
  const sky = S.sky.flatMap(linear);
  shared = u => {
    gl.uniform3fv(u.sky, sky); gl.uniform3fv(u.eye, e); gl.uniform3fv(u.sunDir, sunDir); gl.uniform3fv(u.sunCol, S.sun); gl.uniform1f(u.night, S.night); gl.uniform1f(u.time, still ? 0 : t / 1000 % 3600);
    if (u.airCol) gl.uniform3fv(u.airCol, S.air); if (u.shadeA) { bind(5, shade[0].tex, u.shadeA); bind(6, shade[1].tex, u.shadeB); gl.uniformMatrix4fv(u.sunA, false, shade[0].m); gl.uniformMatrix4fv(u.sunB, false, shade[1].m); }
  };
  gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
  const list = [...tiles.values()].filter(q => q.far && visible(m, q)).sort((a, b) => a.away - b.away), n = paint(list, m, 0);
  gl.useProgram(P.sky.p); shared(P.sky.u); gl.bindVertexArray(null); gl.uniformMatrix3fv(P.sky.u.turn, false, [...R, ...U, -F[0], -F[1], -F[2]]); gl.uniform2f(P.sky.u.lens, aspect / f, 1 / f); gl.drawArrays(gl.TRIANGLES, 0, 3);
  return n;
}

// ---------------------------------------------------------------- moving
const tileAt = (x, z) => tiles.get(Math.floor(x / T) + '_' + Math.floor(z / T));
function groundAt(x, z) {
  const t = tileAt(x, z), q = t && (t.near || t.far); if (!q) return null;
  const u = Math.min(Math.max((x - t.X) / q.stride, 0), q.m - 1.001), v = Math.min(Math.max((z - t.Z) / q.stride, 0), q.m - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, H = (k, l) => q.h[l * q.m + k] / 32;
  return (H(i, j) * (1 - a) + H(i + 1, j) * a) * (1 - b) + (H(i, j + 1) * (1 - a) + H(i + 1, j + 1) * a) * b;
}
const roofAt = (x, z) => { const t = tileAt(x, z); if (!t?.solid) return -1e9; const s = t.solid[(z - t.Z | 0) * T + (x - t.X | 0)]; return s ? t.base + s / 2 : -1e9; };
/** What your feet are on: a bridge if it is about level with them, otherwise the ground. */
function floorAt(x, z, feet) { const g = groundAt(x, z), t = tileAt(x, z), d = t?.walk?.[(z - t.Z | 0) * T + (x - t.X | 0)]; if (!d) return g; const h = t.base + d / 4; return h > (g ?? -1e9) && feet > h - 1.3 ? h : g; }
/** Invisible walls: the edge of the city, the ground, and buildings. */
function blocked(p) {
  if (p[1] > 900 || !tileAt(p[0], p[2])) return true;
  const g = groundAt(p[0], p[2]); if (g !== null && p[1] < g + .5) return true;
  for (const [a, b] of [[.5, 0], [-.5, 0], [0, .5], [0, -.5]]) { if (!tileAt(p[0] + a * 3, p[2] + b * 3)) return true; if (p[1] < roofAt(p[0] + a, p[2] + b) + .6) return true; }
  return false;
}
const keys = new Set(), stick = [0, 0], lift = { up: 0, down: 0 };
const turnTo = (a, b, k) => a + (((b - a) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI) * k;
function stop() { trip = tour = null; $('tour').setAttribute('aria-pressed', 'false'); }
function walk(on) { walking = on; $('walk').textContent = on ? 'Fly' : 'Walk'; $('lift').hidden = on; }
function along(s) {                                      // a point on the route, metres from its start
  const r = index.route, L = index.length; s = ((s % (2 * L)) + 2 * L) % (2 * L); const back = s > L; if (back) s = 2 * L - s;
  let i = 0; while (i < r.length - 2 && s > r[i + 1][2]) i++;
  const k = (s - r[i][2]) / (r[i + 1][2] - r[i][2]); return [r[i][0] + (r[i + 1][0] - r[i][0]) * k, r[i][1] + (r[i + 1][1] - r[i][1]) * k, back];
}
function move(dt) {
  if (trip) {
    trip.k = Math.min(1, trip.k + dt / trip.time); const k = trip.k * trip.k * (3 - 2 * trip.k), arc = Math.sin(trip.k * Math.PI) * trip.arc;
    cam.p = trip.from.p.map((v, i) => v + (trip.to[i] - v) * k + (i === 1 ? arc : 0)); cam.yaw = turnTo(trip.from.yaw, trip.to[3] * rad, k); cam.pitch = trip.from.pitch + (trip.to[4] * rad - trip.from.pitch) * k; if (trip.k === 1) trip = null; return;
  }
  if (tour) {
    tour.s += dt * 26; let x = 0, z = 0, ax = 0, az = 0; for (let i = -3; i <= 3; i++) { const a = along(tour.s + i * 12), b = along(tour.s + 90 + i * 16); x += a[0] / 7; z += a[1] / 7; ax += b[0] / 7; az += b[1] / 7; }
    let top = groundAt(x, z) ?? 10; for (let i = 0; i <= 8; i++) { const q = along(tour.s + i * 10); top = Math.max(top, (groundAt(q[0], q[1]) ?? 0)); for (const [a, b] of [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]]) top = Math.max(top, roofAt(q[0] + a, q[1] + b) - 14); }
    const y = top + 24, ease = 1 - Math.exp(-dt * 1.2), yaw = Math.atan2(ax - x, -(az - z)); if (tour.fresh) { cam.yaw = yaw; cam.p = [x, y, z]; tour.fresh = false; }
    cam.p = [x, cam.p[1] + (y - cam.p[1]) * ease, z]; if (Math.hypot(ax - x, az - z) > 30) cam.yaw = turnTo(cam.yaw, yaw, ease); cam.pitch += (-13 * rad - cam.pitch) * ease; return;
  }
  const on = (...k) => k.some(x => keys.has(x)) ? 1 : 0, r = stick[0] + on('KeyD') - on('KeyA'), f = -stick[1] + on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown'), u = lift.up - lift.down + on('Space', 'KeyE') - on('ShiftLeft', 'KeyQ');
  cam.yaw += (on('ArrowRight') - on('ArrowLeft')) * dt * 1.5;
  const g = groundAt(cam.p[0], cam.p[2]) ?? cam.p[1] - 5, sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw), cp = walking ? 1 : Math.cos(cam.pitch), sp = walking ? 0 : Math.sin(cam.pitch);
  if (r || f || u) {
    const speed = (walking ? 5 : 14 + Math.min(Math.max(cam.p[1] - g, 0), 300) * .42) * dt, go = [(f * sy * cp + r * cy) * speed, walking ? 0 : (f * sp + u) * speed, (-f * cy * cp + r * sy) * speed], stuck = blocked(cam.p), steps = Math.max(1, Math.ceil(Math.hypot(...go) / .4));
    for (let s = 0; s < steps; s++) for (let i = 0; i < 3; i++) {
      if (!go[i]) continue; const p = [...cam.p]; p[i] += go[i] / steps; if (walking) p[1] = Math.max(p[1], (groundAt(p[0], p[2]) ?? -99) + 1.7);
      if (!blocked(p) || (stuck && tileAt(p[0], p[2]))) cam.p = p;
    }
  }
  if (walking) cam.p[1] += ((floorAt(cam.p[0], cam.p[2], cam.p[1] - 1.7) ?? cam.p[1]) + 1.7 - cam.p[1]) * (1 - Math.exp(-dt * 9));
}
function flyTo([x, up, z, yaw, pitch]) {
  stop(); walk(false); const to = [x, (groundAt(x, z) ?? 8) + up, z, yaw, pitch], d = Math.hypot(x - cam.p[0], z - cam.p[2]);
  if (still) { cam.p = to.slice(0, 3); cam.yaw = yaw * rad; cam.pitch = pitch * rad; return; }
  trip = { from: { p: [...cam.p], yaw: cam.yaw, pitch: cam.pitch }, to, k: 0, time: 1.3 + Math.min(d / 420, 4), arc: Math.min(d * .2, 190) };
}
function land() {                                        // down to the nearest open ground
  stop(); let best = null; for (let R = 0; R < 60 && !best; R += 2) for (let a = 0; a < 16; a++) { const x = cam.p[0] + Math.cos(a / 8 * Math.PI) * R, z = cam.p[2] + Math.sin(a / 8 * Math.PI) * R, g = groundAt(x, z); if (g !== null && !blocked([x, g + 1.7, z])) { best = [x, g + 1.7, z]; break; } }
  if (!best) return; walk(true); $('lift').hidden = true;
  if (still) { cam.p = best; cam.pitch = 0; } else trip = { from: { p: [...cam.p], yaw: cam.yaw, pitch: cam.pitch }, to: [...best, cam.yaw / rad, 2], k: 0, time: 1.4, arc: 0 };
}

let looking = null, last = [0, 0];
canvas.addEventListener('pointerdown', e => { if (looking !== null) return; looking = e.pointerId; canvas.setPointerCapture(e.pointerId); last = [e.clientX, e.clientY]; stop(); $('hint').hidden = true; });
canvas.addEventListener('pointermove', e => { if (e.pointerId !== looking) return; cam.yaw -= (e.clientX - last[0]) * .0042; cam.pitch = Math.max(-1.5, Math.min(1.5, cam.pitch + (e.clientY - last[1]) * .0042)); last = [e.clientX, e.clientY]; });
for (const k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, e => { if (e.pointerId === looking) looking = null; });
canvas.addEventListener('wheel', e => { e.preventDefault(); if (walking) return; stop(); const p = [...cam.p], k = -Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 100) * .14; p[0] += Math.sin(cam.yaw) * Math.cos(cam.pitch) * k; p[1] += Math.sin(cam.pitch) * k; p[2] -= Math.cos(cam.yaw) * Math.cos(cam.pitch) * k; if (!blocked(p)) cam.p = p; }, { passive: false });
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey || !/^(Key[WASDQE]|Arrow|Space|ShiftLeft)/.test(e.code) || (e.code === 'Space' && e.target.closest?.('button,a'))) return; e.preventDefault(); keys.add(e.code); $('hint').hidden = true; if (trip || tour) stop(); });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
const pad = $('stick'), knob = pad.firstElementChild; let held = null;
const push = e => { const b = pad.getBoundingClientRect(), R = b.width / 2, x = (e.clientX - b.x - R) / (R - 16), y = (e.clientY - b.y - R) / (R - 16), l = Math.max(1, Math.hypot(x, y)); stick[0] = x / l; stick[1] = y / l; knob.style.transform = `translate(${stick[0] * (R - 32)}px,${stick[1] * (R - 32)}px)`; };
pad.addEventListener('pointerdown', e => { held = e.pointerId; pad.setPointerCapture(held); stop(); $('hint').hidden = true; push(e); });
pad.addEventListener('pointermove', e => { if (e.pointerId === held) push(e); });
for (const k of ['pointerup', 'pointercancel']) pad.addEventListener(k, e => { if (e.pointerId === held) { held = null; stick[0] = stick[1] = 0; knob.style.transform = ''; } });
for (const k of ['up', 'down']) { $(k).addEventListener('pointerdown', e => { $(k).setPointerCapture(e.pointerId); stop(); lift[k] = 1; }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) $(k).addEventListener(n, () => { lift[k] = 0; }); }
addEventListener('contextmenu', e => { if (e.target.closest('#view,#stick,#up,#down')) e.preventDefault(); });
for (const [name, to] of Object.entries(PLACES)) { const b = document.createElement('button'); b.textContent = name; b.onclick = () => flyTo(to); $('places').append(b); }
const times = Object.keys(TIMES);
const setTime = t => { now = t; $('time').textContent = t; for (const s of shade) { s.dirty = true; s.last = -1e9; s.c = null; } };
$('time').onclick = () => setTime(times[(times.indexOf(now) + 1) % times.length]);
$('walk').onclick = () => { if (walking) { walk(false); const g = groundAt(cam.p[0], cam.p[2]) ?? 0; flyTo([cam.p[0], 22, cam.p[2], cam.yaw / rad, -12]); } else land(); };
$('tour').onclick = () => { const was = tour; stop(); if (!was) startTour(); };
function startTour() {
  walk(false); let best = 0, d = 1e9; for (let s = 0; s < index.length; s += 15) { const a = along(s), q = Math.hypot(a[0] - cam.p[0], a[1] - cam.p[2]); if (q < d) { d = q; best = s; } }
  if (index.length - best < 150) best = index.length + 1; tour = { s: best, fresh: d > 40 }; $('tour').setAttribute('aria-pressed', 'true');
}

// ---------------------------------------------------------------- start
let before = 0, slow = 0, frames = 0, placedAt = null;
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min((t - before) / 1000, .1); before = t; if (gl.isContextLost()) return;
  if (placedAt) { const g = groundAt(placedAt[0], placedAt[2]); if (g !== null) { cam.p[1] = g + placedAt[1]; placedAt = null; } } else move(dt);
  stream(); for (const q of tiles.values()) if (q.far && q.rise) q.rise = q.rise < .05 ? 0 : q.rise * Math.exp(-dt * 5);
  // Sharpness gives way before smoothness does
  if (document.visibilityState === 'visible' && ++frames > 240 && !asked.size) { slow = slow * .95 + (dt > .024 ? .05 : 0); if (slow > .6 && scale > 1) { scale = Math.max(1, scale - .25); slow = 0; } }
  draw(t);
}
async function start() {
  say('Loading the city'); setup();
  const [list, sheet] = await Promise.all([fetch(`/city/tiles/index.json?v=${V}`).then(r => r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))), fetch(`/city/tiles/signs.png?v=${V}`).then(r => r.blob()).then(b => createImageBitmap(b))]);
  index = list; index.palette = index.palette.flatMap(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255)); let L = 0; index.route.forEach((p, i, a) => { if (i) L += Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]); p[2] = L; }); index.length = L;
  names = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, names); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, sheet); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  for (const [x, z, lo, hi] of index.tiles) tiles.set(x + '_' + z, { x, z, X: x * T, Z: z * T, lo, hi, away: 0, rise: 0 });
  const q = new URLSearchParams(location.search), time = times.find(t => t.toLowerCase() === q.get('time')); if (time) setTime(time);
  const place = PLACES[Object.keys(PLACES).find(p => p.toLowerCase().replace(' ', '-') === q.get('place'))]; placedAt = place || PLACES['Bow Flyover']; cam.p = placedAt.slice(0, 3); cam.p[1] += 9; cam.yaw = placedAt[3] * rad; cam.pitch = placedAt[4] * rad;
  for (let i = 0; i < Math.min(4, Math.max(2, (navigator.hardwareConcurrency || 4) - 1)); i++) { const w = new Worker('/city/app/tile-worker.js?v=20261230025608', { type: 'module' }); w.onmessage = arrived; w.onerror = e => say('The city did not load (' + (e.message || 'a part stopped') + ').'); workers.push(w); }
  stream(); for (const t of tiles.values()) ask(t, false); pump();
  const wait = setInterval(() => { const n = [...tiles.values()].filter(t => t.far).length; if (n > 12) { say(''); clearInterval(wait); } }, 100);
  requestAnimationFrame(frame);
}
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); say('The 3D view was stopped by the device. Reload the page to start it again.'); });
if (!gl) say('This browser cannot draw 3D here (it needs WebGL 2).');
else start().catch(e => { console.error(e); say('The city did not load (' + String(e.message || e).slice(0, 140) + ').'); });
window.city = { cam, draw, stop, stream, tiles, shade, setTime, groundAt, roofAt, blocked, PLACES, waiting, asked, get index() { return index; }, get scale() { return scale; } };
