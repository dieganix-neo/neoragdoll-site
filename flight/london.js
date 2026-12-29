// East London: the city model of /tools/city seen from the air, with painted suburbs, the Thames and an airfield round it.
import * as C from '/city/app/shaders.js?v=20261229030557';
import { MODELS, build } from '/city/app/models.js?v=20261229030557';
import { FRAME, LIGHT } from '/flight/shaders.js?v=20261229030557';
import { Scene, seen } from '/flight/scene.js?v=20261229030557';
import { fieldOf } from '/flight/land.js?v=20261229030557';

const T = 256, V = 1, N = 1024, CELL = 16, OX = -22 * 256, OZ = -25 * 256;
const STRIP = { id: 'london', name: 'NEO Field', x: 4350, z: 3330, heading: 88 * Math.PI / 180, length: 1250, width: 32, y: 8 };
// Roughly where the river runs, from Tower Bridge to Woolwich
const THAMES = [[-5600, 4300], [-4300, 4700], [-3100, 5050], [-1950, 4950], [-900, 5150], [-230, 5000], [500, 4500], [1000, 4900], [1250, 5550], [1450, 6700], [2150, 7300], [3000, 7200], [3330, 6500], [3280, 5500], [3380, 4850], [3750, 4850], [4000, 5400], [4250, 6050], [5300, 6250], [6700, 5900], [8200, 5750], [10800, 6300]];
export const LONDON_PLACES = [['York Road', 4512, 640, 330], ['Stratford', 3100, 900, 420], ['The Orbit', 2351, 1298, 260], ['London Stadium', 2110, 1265, 260], ['Bow Flyover', 2394, 2288, 300], ['Mile End Park', 990, 2900, 420], ['Canary Wharf', 1900, 5000, 750], ['The Dome', 3480, 5230, 450]].map(([name, x, z, r]) => ({ name, x, z, r }));
// The city's own programs, but lit by our sky
const relight = s => { const from = s.indexOf('uniform vec3 sky[4], eye'), key = 'vec3 haze(vec3 c, vec3 p)'; if (from < 0) return s; const end = s.indexOf('\n', s.indexOf(key)); return s.slice(0, from) + FRAME + LIGHT + `
#undef base
#undef haze
#undef cover
#define airCol (amb * 1.15)
vec3 skyAt(float h) { h = clamp(h, 0., 1.); return skyAt(vec3(sqrt(1. - h * h), h, 0)); }
vec3 show(vec3 c) { return c; }
vec3 lin(vec3 c) { return pow(c, vec3(2.2)) * .6; }
` + s.slice(end).replaceAll('haze(c, pos)', 'air(c, pos)'); };
const place = s => s.replace('uniform mat4 view;', FRAME.replace(/#define (base|haze|cover).*\n/g, ''));
const PROGRAMS = { cityGround: [place(C.groundV), relight(C.groundF)], cityMesh: [place(C.meshV), relight(C.meshF)], cityThing: [place(C.thingV), relight(C.thingF)], cityMeshDark: [place(C.meshV), C.depthMeshF], cityThingDark: [place(C.thingV), C.depthF] };

export async function london(gfx, progress) {
  const gl = gfx.gl, tiles = new Map(), get = async (url, as) => { const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); return r[as](); };
  const [index, sheet] = await Promise.all([get(`/city/tiles/index.json?v=${V}`, 'json'), get(`/city/tiles/signs.png?v=${V}`, 'blob').then(b => createImageBitmap(b))]);
  const palette = new Float32Array(index.palette.flatMap(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255))), paint = new Float32Array(C.GROUND.map(v => v / 255));
  gl.activeTexture(gl.TEXTURE15); const names = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, names); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, sheet); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  const none = gfx.texture({ data: new Uint8Array(1), w: 1, h: 1, inside: gl.R8UI, format: gl.RED_INTEGER, filter: gl.NEAREST }), m = build(), models = { b: gfx.buffer(m.buf), parts: m.parts };

  // ---------- every square of the city, eight at a time ----------
  const queue = index.tiles.slice(), total = queue.length; let had = 0;
  await new Promise((done, fail) => {
    const workers = [], next = w => { const q = queue.shift(); if (!q) return w.terminate(); w.q = q; w.postMessage({ id: 1, near: false, ground: C.GROUND, url: `/city/tiles/${q[0]}_${q[1]}a.bin?v=${V}` }); };
    for (let i = 0; i < 4; i++) { const w = new Worker('/city/app/tile-worker.js?v=20261229030557', { type: 'module' }); w.tries = 0; workers.push(w); w.onerror = e => fail(new Error(e.message || 'a part stopped')); w.onmessage = ({ data: d }) => { if (d.error) { if (++w.tries > 4) return fail(new Error(d.error)); queue.push(w.q); setTimeout(() => next(w), 700); return; } const [x, z, lo, hi] = w.q; tiles.set(x + '_' + z, { X: x * T, Z: z * T, lo, hi, ...upload(d) }); progress(++had / total); next(w); if (had === total) done(); }; next(w); }
  });
  function upload(d) {
    const t = { h: d.height, base: d.base, solid: d.solid, runs: [], heights: gfx.texture({ data: d.height, w: 33, h: 33, inside: gl.R16I, format: gl.RED_INTEGER, type: gl.SHORT, filter: gl.NEAREST }), colours: gfx.texture({ data: d.colour, w: T, h: T, mips: true }) };
    if (d.i) { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gfx.buffer(d.verts); const I = (l, n, k, o) => { gl.enableVertexAttribArray(l); gl.vertexAttribIPointer(l, n, k, 20, o); }; I(0, 3, gl.SHORT, 0); I(1, 2, gl.UNSIGNED_BYTE, 6); I(2, 2, gl.UNSIGNED_SHORT, 8); I(3, 2, gl.UNSIGNED_SHORT, 12); gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 3, gl.BYTE, true, 20, 16); I(5, 1, gl.UNSIGNED_BYTE, 19); gfx.buffer(d.index, gl.ELEMENT_ARRAY_BUFFER); gl.bindVertexArray(null); t.mesh = { vao, n: d.i }; }
    if (d.n) { const b = gfx.buffer(d.things); for (let i = 0; i < d.n;) { const k = d.things[i * 12 + 6]; let j = i; while (j < d.n && d.things[j * 12 + 6] === k) j++; if (MODELS[k]?.length) { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, models.b); for (const [l, n, ty, norm, o] of [[0, 3, gl.FLOAT, false, 0], [1, 4, gl.BYTE, true, 12], [2, 3, gl.UNSIGNED_BYTE, true, 16]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, ty, norm, 20, o); } gl.bindBuffer(gl.ARRAY_BUFFER, b); for (const [l, n, ty, o] of [[3, 3, gl.SHORT, 0], [4, 2, gl.UNSIGNED_BYTE, 6], [5, 2, gl.UNSIGNED_SHORT, 8]]) { gl.enableVertexAttribArray(l); gl.vertexAttribIPointer(l, n, ty, 12, i * 12 + o); gl.vertexAttribDivisor(l, 1); } gl.bindVertexArray(null); t.runs.push({ k, n: j - i, vao }); } i = j; } }
    return t;
  }

  // ---------- the ground round it carries on from the edge of the city ----------
  const at = (x, z) => tiles.get(Math.floor(x / T) + '_' + Math.floor(z / T)), h = new Float32Array(N * N).fill(8), use = new Uint8Array(N * N * 4), known = new Uint8Array(N * N), deep = new Uint8Array(N * N);
  for (const t of tiles.values()) for (let j = 0; j <= 16; j++) for (let i = 0; i <= 16; i++) { const k = ((t.Z - OZ) / CELL + j) * N + (t.X - OX) / CELL + i; h[k] = t.h[j * 2 * 33 + i * 2] / 32; known[k] = 1; }
  for (let round = 0; round < 60; round++) for (const s of [1, -1]) for (let q = N + 1; q < N * N - N - 1; q++) { const k = s > 0 ? q : N * N - 1 - q; if (!known[k]) h[k] = (h[k - 1] + h[k + 1] + h[k - N] + h[k + N]) * .248 + 8 * .008; }
  const line = (x, z) => { let best = 1e12; for (let i = 0; i < THAMES.length - 1; i++) { const [a, b] = THAMES[i], [c, d] = THAMES[i + 1], u = c - a, v = d - b, k = Math.min(1, Math.max(0, ((x - a) * u + (z - b) * v) / (u * u + v * v))); best = Math.min(best, (x - a - u * k) ** 2 + (z - b - v * k) ** 2); } return Math.sqrt(best); };
  const near = (x, z) => { const s = STRIP, dx = x - s.x, dz = z - s.z, c = Math.sin(s.heading), n = -Math.cos(s.heading); return Math.max(Math.abs(dx * c + dz * n) - s.length / 2 - 130, Math.abs(-dx * n + dz * c) - s.width / 2 - 150); };
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
    const x = OX + i * CELL, z = OZ + j * CELL; use[k * 4] = 255; use[k * 4 + 2] = 255; const inside = at(x - 1, z - 1) && at(x + 1, z + 1) && at(x - 1, z + 1) && at(x + 1, z - 1); if (inside) { deep[k] = 1; continue; } if (known[k]) continue;
    const r = near(x, z); if (r < 320) { const e = Math.min(1, Math.max(0, r / 320)); h[k] = STRIP.y + (h[k] - STRIP.y) * e * e * (3 - 2 * e); if (r < 25) use[k * 4 + 2] = 0; }
    const w = line(x, z); if (w < 420) { const e = Math.min(1, Math.max(0, (w - 130) / 90)); h[k] = -6 + (Math.max(h[k], 5) + 6) * e; if (w < 235) use[k * 4 + 2] = 0; }
  }
  const shown = h.slice(); for (let k = 0; k < N * N; k++) if (deep[k]) shown[k] = Math.max(h[k] - 9, .3); else if (known[k]) shown[k] = h[k] - .25;
  const field = fieldOf({ h: shown, use, n: N, cell: CELL, ox: OX, oz: OZ, outside: 8 }), outer = field.height;
  field.height = (x, z) => { const t = at(x, z); if (!t) return outer(x, z); const u = Math.min((x - t.X) / 8, 31.999), v = Math.min((z - t.Z) / 8, 31.999), i = u | 0, j = v | 0, a = u - i, b = v - j, H = (p, q) => t.h[q * 33 + p]; return ((H(i, j) * (1 - a) + H(i + 1, j) * a) * (1 - b) + (H(i, j + 1) * (1 - a) + H(i + 1, j + 1) * a) * b) / 32; };
  const roof = (x, z) => { const t = at(x, z); if (!t?.solid) return -99; const s = t.solid[(z - t.Z | 0) * T + (x - t.X | 0)]; return s ? t.base + s / 2 : -99; };

  // ---------- drawing the city ----------
  const net = (() => { const p = [], I = []; for (let z = 0; z < 33; z++) for (let x = 0; x < 33; x++) p.push(x, z, 0); for (let z = 0; z < 32; z++) for (let x = 0; x < 32; x++) { const a = z * 33 + x; I.push(a, a + 33, a + 1, a + 1, a + 33, a + 34); } for (const [x, z, a, b] of [[0, 0, 1, 0], [0, 32, 1, 0], [0, 0, 0, 1], [32, 0, 0, 1]]) for (let i = 0; i < 33; i++) { const s = p.length / 3; p.push(x + a * i, z + b * i, 0, x + a * i, z + b * i, 1); if (i) I.push(s - 2, s - 1, s, s, s - 1, s + 1); } const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gfx.buffer(new Int16Array(p)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.SHORT, false, 0, 0); gfx.buffer(new Uint32Array(I), gl.ELEMENT_ARRAY_BUFFER); gl.bindVertexArray(null); return { vao, n: I.length }; })();
  const slot = (u, name, unit, tex) => { if (!u[name]) return; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(u[name], unit); };
  function city(kind, view) {
    const e = gfx.eye, dark = kind !== 'view', far = kind === 'near' ? 200 : kind === 'far' ? 1300 : 1e9, list = []; for (const t of tiles.values()) { t.away = Math.hypot(Math.max(t.X - e[0], 0, e[0] - t.X - T), Math.max(t.Z - e[2], 0, e[2] - t.Z - T)); if (t.away < far && seen(view, t.X - 6, t.lo - 14, t.Z - 6, t.X + T + 6, t.hi + 14, t.Z + T + 6)) list.push(t); } list.sort((a, b) => a.away - b.away);
    let key = dark ? 'cityMeshDark' : 'cityMesh', u = gfx.use(key, ...PROGRAMS[key]); if (u.palette) gl.uniform3fv(u.palette, palette); slot(u, 'names', 11, names); gl.uniform1f(u.rise, 0); if (!dark) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    for (const t of list) if (t.mesh) { gl.uniform3f(u.origin, t.X, 0, t.Z); gl.bindVertexArray(t.mesh.vao); gl.drawElements(gl.TRIANGLES, t.mesh.n, gl.UNSIGNED_INT, 0); }
    if (kind !== 'near' || e[1] < 400) { key = dark ? 'cityThingDark' : 'cityThing'; u = gfx.use(key, ...PROGRAMS[key]); gl.uniform1f(u.rise, 0); const reach = gfx.level.far * .75; for (const t of list) for (const r of t.runs) { const k = r.k === 24 ? 26 : r.k; if (t.away > (r.k === 24 || r.k === 26 ? (dark ? 700 : reach) : 500)) continue; gl.uniform3f(u.origin, t.X, 0, t.Z); const [first, n] = models.parts[k]; gl.bindVertexArray(r.vao); gl.drawArraysInstanced(gl.TRIANGLES, first, n, r.n); } }
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); if (dark) return;
    u = gfx.use('cityGround', ...PROGRAMS.cityGround); gl.uniform3fv(u.paint, paint); gl.uniform1f(u.rise, 0); gl.uniform1i(u.stride, 8); gl.uniform1f(u.detail, 0); slot(u, 'kinds', 12, none); gl.bindVertexArray(net.vao);
    for (const t of list) { gl.uniform3f(u.origin, t.X, 0, t.Z); slot(u, 'heights', 13, t.heights); slot(u, 'colours', 14, t.colours); slot(u, 'shades', 14, t.colours); gl.drawElements(gl.TRIANGLES, net.n, gl.UNSIGNED_INT, 0); }
  }
  const s = STRIP;
  return new Scene(gfx, field, {
    place: 1, name: 'East London', strips: [STRIP], places: LONDON_PLACES, city, tiles, roof, fill: fill(field, at, near, line), credit: true,
    water: (x, z) => !at(x, z) && field.raw(x, z) < 0, rough: (x, z) => near(x, z) > -100 && !(Math.abs(z - s.z) < 14),
    also: p => p[1] < roof(p[0], p[2]) ? 'building' : null,
  });
}
function fill(field, at, near, line) {
  const s = STRIP, c = Math.sin(s.heading), n = -Math.cos(s.heading), spot = (a, b) => [s.x + c * a - n * b, s.z + n * a + c * b], W = s.width / 2, fixed = [], put = (x, z, f) => fixed.push([x, z, f]);
  for (let i = 0; i < 3; i++) { const [x, z] = spot(-120 + i * 62, W + 138); put(x, z, add => add('hangar', x, s.y - .2, z, -s.heading + Math.PI / 2, 38, 15, 40, [[1, .32, .36], [1, 1, 1]][i % 2], 'box', 'hangar')); }
  { const [x, z] = spot(80, W + 136); put(x, z, add => { add('control', x, s.y, z, 0, 1, .8, 1); add('ghost', x, s.y, z, 0, 6, 24, 6, [1, 1, 1], 'box', 'control tower'); }); }
  for (let a = -s.length / 2; a <= s.length / 2 + 1; a += 50) for (const b of [-W - .8, W + .8]) { const [x, z] = spot(a, b); put(x, z, (_, lamp) => lamp(x, s.y + .5, z, .9, Math.abs(a) > s.length / 2 - 300 ? [1, .75, .25] : [1, .95, .8])); }
  for (const e of [-1, 1]) { for (let b = -W; b <= W; b += W / 4) { const [x, z] = spot(e * (s.length / 2 + 2), b); put(x, z, (_, lamp) => lamp(x, s.y + .5, z, 1.1, [.1, 1, .3])); } for (let k = 0; k < 4; k++) { const [x, z] = spot(e * (s.length / 2 - 180), (-W - 10 - k * 6) * e); put(x, z, (_, lamp) => lamp(x, s.y + 1, z, Math.tan((2.3 + k * .45) * Math.PI / 180), [1, 1, 1], 3)); } }
  // Towers on the skyline, about where they stand
  const tower = (x, z, w, H, d, col, kind = 'tower', lampOn = H > 150) => put(x, z, (add, lamp) => { add(kind, x, 3, z, .2, w, H, d, col, 'box'); if (lampOn) lamp(x, H * (kind === 'spire' ? 1.13 : 1) + 6, z, 2.2, [1, .05, .03], 1); }), steel = [.62, .66, .7], glass = [.38, .46, .54], pale = [.7, .69, .64];
  tower(1905, 5010, 54, 206, 54, steel, 'spire'); tower(1960, 4880, 50, 200, 50, glass); tower(1960, 5150, 50, 200, 50, glass); tower(1790, 4960, 42, 235, 42, glass); tower(1700, 5080, 40, 205, 40, steel); tower(1830, 5190, 46, 150, 60, pale); tower(2080, 5010, 46, 160, 46, steel); tower(2060, 5300, 44, 220, 40, glass); tower(1880, 5420, 36, 170, 36, pale); tower(1740, 4820, 60, 90, 46, pale); tower(2160, 4840, 60, 100, 60, steel); tower(2200, 5240, 40, 130, 40, glass);
  tower(-2330, 4010, 48, 278, 44, glass); tower(-2420, 3900, 44, 202, 44, steel); tower(-2500, 4080, 46, 183, 40, pale); tower(-2290, 4140, 46, 190, 50, glass); tower(-2560, 4210, 50, 160, 60, steel); tower(-2200, 3950, 36, 180, 36, glass); put(-2720, 5290, (add, lamp) => { add('shard', -2720, 3, 5290, .4, 62, 306, 62, [1, 1, 1]); add('ghost', -2720, 3, 5290, .4, 34, 250, 34, [1, 1, 1], 'box', 'building'); lamp(-2720, 312, 5290, 2.4, [1, .05, .03], 1); });
  put(3480, 5230, (add, lamp) => { add('dome', 3480, 4, 5230, 0, 320, 95, 320, [1, 1, 1]); add('ghost', 3480, 4, 5230, 0, 250, 46, 250, [1, 1, 1], 'box', 'building'); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832, x = 3480 + Math.cos(a) * 95, z = 5230 + Math.sin(a) * 95; add('cable', x, 62, z, 0, 2.6, 96, 2.6, [1, .75, .1]); lamp(x, 111, z, 1.4, [1, .05, .03]); } });
  const WALLS = [[.27, .16, .11], [.36, .28, .19], [.42, .39, .33], [.23, .14, .10]], fr = v => v - Math.floor(v), hash = (x, y) => { let a = fr(x * .1031), b = fr(y * .1031), q = fr(x * .1031); const d = a * (b + 33.33) + b * (q + 33.33) + q * (a + 33.33); return fr((a + d + b + d) * (q + d)); };
  return (X, Z, size, add, lamp, r) => {
    for (const [x, z, f] of fixed) if (x >= X && x < X + size && z >= Z && z < Z + size) f(add, lamp);
    for (let j = Math.floor(Z / 150); j * 150 < Z + size; j++) for (let i = Math.floor(X / 64); i * 64 < X + size; i++) {
      const x0 = i * 64, z0 = j * 150; if (x0 < X || z0 < Z) continue; const park = hash(i + 4, j + 4) > .86;
      for (const row of [13.7, 50.3]) for (const k of [42, 108]) { const x = x0 + row, z = z0 + k; if ([[0, -33], [0, 33], [8, 0], [-8, 0]].some(([a, b]) => at(x + a, z + b) || near(x + a, z + b) < 12) || line(x, z) < 262) continue; const y = field.height(x, z);
        if (park) { for (let q = 0; q < 3; q++) { const a = x + r() * 24 - 12, b = z + r() * 60 - 30; add('oak', a, y, b, r() * 6, .9 + r() * .5, .9 + r() * .5, .9 + r() * .5, [.26, .42, .2]); } } else { const flats = r() < .07; if (flats) add('flats', x, y - 1, z, 0, 14, 14 + r() * 34, 40, WALLS[r() * 4 | 0], 'box'); else add('terrace', x, y - .5, z, Math.PI / 2, 64, 8.6 + r() * 1.4, 10, WALLS[r() * 4 | 0], 'box', 'house'); } }
      if (!at(x0, z0 + 75) && near(x0, z0 + 75) > 20 && line(x0, z0 + 75) > 240) for (const k of [75]) lamp(x0 + 5, field.height(x0, z0 + k) + 6, z0 + k, .7, [1, .78, .48]);
    }
    for (let i = 0; i < 60; i++) { const x = X + r() * size, z = Z + r() * size, q = .7 + r() * .6; if (at(x, z) || near(x, z) < 40 || line(x, z) < 250) continue; const l = ((x % 64) + 64) % 64; if (l > 24 && l < 40) add('oak', x, field.height(x, z), z, r() * 6, q, q, q, [.27, .42, .2]); }
  };
}
