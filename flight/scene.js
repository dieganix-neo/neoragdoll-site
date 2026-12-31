// One place to fly: the ground, what stands on it, lamps and clouds. islands.js fills it in.
import * as S from '/flight/shaders.js?v=20261231011420';
import { THINGS } from '/flight/models.js?v=20261231011420';
import { NEAR } from '/flight/scenery.js?v=20261231011420';
import { clamp, mix, dot } from '/flight/gfx.js?v=20261231011420';
import { seeded } from '/flight/land.js?v=20261231011420';

// By the detail level: how far small things reach, and to where trees are drawn in full
const REACH = [0, 700, 1500, 2000], FULL = [0, 0, 150, 240], TREES = { pine: 'pineFine', oak: 'oakFine' }, MID = { pine: 'pineMid', oak: 'oakMid' }, FAR = { pine: 'farPine', oak: 'farOak' };
const SQUARE = 1024, G = 64;                             // things are kept in squares of this many metres; a net of G by G covers one
const PARKED = { parked: 1, parkedSmall: 1 };                // drawn with the paint of the planes
export class Scene {
  /** field: from land.js (heights, land use). info: { strips, fill(cx, cz, add, lamp), extra } */
  constructor(gfx, field, info) {
    this.gfx = gfx; this.field = field; Object.assign(this, info); const gl = gfx.gl, { n, h, use } = field;
    this.height = field.height; this.squares = new Map(); this.shapes = {}; this.near = null; this.fresh = true; this.puffs = []; this.extraLamps = [];
    this.heights = gfx.texture({ data: h, w: n, h: n, inside: gl.R16F, format: gl.RED, type: gl.FLOAT }); this.uses = gfx.texture({ data: use, w: n, h: n, mips: true });
    this.sides = field.side ? gfx.texture({ data: field.side, w: n, h: n, inside: gl.R8, format: gl.RED }) : gfx.one; this.normals = gfx.texture({ data: slopes(field), w: n, h: n, mips: true }); this.nets = {}; this.digits = digits(gfx);
    this.reach = 60000; this.solids = new Map();
  }
  // ---------- the net the ground is drawn with; the hem hides gaps between coarse and fine squares ----------
  net(skip) {
    if (this.nets[skip]) return this.nets[skip]; const gl = this.gfx.gl, m = G / skip + 1, p = [], I = [];
    for (let z = 0; z < m; z++) for (let x = 0; x < m; x++) p.push(x, z, 0);
    for (let z = 0; z < m - 1; z++) for (let x = 0; x < m - 1; x++) { const a = z * m + x; I.push(a, a + m, a + 1, a + 1, a + m, a + m + 1); }
    for (const [x, z, a, b] of [[0, 0, 1, 0], [0, m - 1, 1, 0], [0, 0, 0, 1], [m - 1, 0, 0, 1]]) for (let i = 0; i < m; i++) { const s = p.length / 3; p.push(x + a * i, z + b * i, 0, x + a * i, z + b * i, 1); if (i) I.push(s - 2, s - 1, s, s, s - 1, s + 1); }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); this.gfx.buffer(new Float32Array(p)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); this.gfx.buffer(new Uint32Array(I), gl.ELEMENT_ARRAY_BUFFER); gl.bindVertexArray(null); return this.nets[skip] = { vao, n: I.length };
  }
  ground(view) {
    const { gfx } = this, gl = gfx.gl, f = this.field, u = gfx.use('land', S.landV, S.landF), e = gfx.eye; gfx.bind('heights', this.heights); gfx.bind('normals', this.normals); gfx.bind('uses', this.uses); gfx.bind('digits', this.digits); gfx.bind('sides', this.sides);
    gl.uniform1f(u.cell, f.cell); this.strip(u);
    const wide = G * f.cell, m = (f.n / G) | 0, list = [];
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const x = f.ox + i * wide, z = f.oz + j * wide, d = Math.hypot(Math.max(x - e[0], 0, e[0] - x - wide), Math.max(z - e[2], 0, e[2] - z - wide)), [lo, hi] = this.range(i, j, m); if (!seen(view, x, lo - 10, z, x + wide, hi + 5, z + wide)) continue; list.push([d, x, z, hi <= 0]); }
    list.sort((a, b) => a[0] - b[0]); const fine = gfx.level.far / 5200;
    for (const [d, x, z, sea] of list) { const k = d / Math.max(fine, .55), skip = sea ? 64 : k < 1300 ? 1 : k < 3000 ? 2 : k < 6500 ? 4 : k < 14000 ? 8 : 16, q = this.net(skip); gl.uniform4f(u.chunk, x, z, f.cell * skip, sea ? 0 : 12 + skip * 6); gl.bindVertexArray(q.vao); gl.drawElements(gl.TRIANGLES, q.n, gl.UNSIGNED_INT, 0); }
    const q = this.net(64), W = f.n * f.cell, F = 80000, [x0, z0] = [f.ox, f.oz], x1 = x0 + W, z1 = z0 + W; gl.bindVertexArray(q.vao);
    for (const [x, z, s] of [[x0 - F, z0 - F, F], [x1, z0 - F, F], [x0 - F, z1, F], [x1, z1, F]]) { gl.uniform4f(u.chunk, x, z, s, 0); gl.drawElements(gl.TRIANGLES, q.n, gl.UNSIGNED_INT, 0); }
    for (let i = 0; i < Math.ceil(F / W); i++) for (const [x, z] of [[x0, z0 - W * (i + 1)], [x0, z1 + W * i], [x0 - W * (i + 1), z0], [x1 + W * i, z0]]) { gl.uniform4f(u.chunk, x, z, W, 0); gl.drawElements(gl.TRIANGLES, q.n, gl.UNSIGNED_INT, 0); }
  }
  range(i, j, m) { this.ranges ||= new Map(); const k = j * m + i; let r = this.ranges.get(k); if (!r) { const { h, n } = this.field; let lo = 1e9, hi = -1e9; for (let z = j * G; z <= Math.min(j * G + G, n - 1); z += 2) for (let x = i * G; x <= Math.min(i * G + G, n - 1); x += 2) { const v = h[z * n + x]; if (v < lo) lo = v; if (v > hi) hi = v; } r = [Math.max(lo, 0) - 5, Math.max(hi, 0)]; if (hi > 0) r[1] += 15; this.ranges.set(k, r); } return r; }
  /** The shadow the hills throw, drawn once for each place of the sun. */
  hills() {
    const { gfx } = this, gl = gfx.gl, D = gfx.light.dir, key = D.map(v => v.toFixed(3)).join() + gfx.level.hills; if (key === this.hillKey) return; this.hillKey = key; const n = gfx.level.hills;
    if (this.hillSize !== n) { if (this.sunmap) { gl.deleteTexture(this.sunmap); gl.deleteFramebuffer(this.hillFb); } this.sunmap = gfx.float ? gfx.texture({ w: n, h: n, inside: gl.RGBA16F, type: gl.HALF_FLOAT }) : null; this.hillFb = gl.createFramebuffer(); this.hillSize = n; if (this.sunmap) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.hillFb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.sunmap, 0); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) this.sunmap = null; } }
    const f = this.field, W = f.n * f.cell; gfx.land = [f.ox, f.oz, W, this.sunmap ? 1 : 0]; if (!gfx.land[3]) return;
    gfx.bind('sunmap', gfx.one); gl.bindFramebuffer(gl.FRAMEBUFFER, this.hillFb); gl.viewport(0, 0, n, n); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); const u = gfx.use('hills', S.skyV, S.hillsF); gfx.bind('heights', this.heights); gl.bindVertexArray(gfx.empty); gl.uniform4f(u.land, ...gfx.land); gl.uniform3f(u.to, ...D); gl.uniform1f(u.reach, 12000); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // ---------- things ----------
  shape(k) { if (this.shapes[k]) return this.shapes[k]; const q = THINGS[k]().pack(); return this.shapes[k] = { b: this.gfx.buffer(q.data), n: q.count }; }
  square(i, j) {
    const key = i + '_' + j; let q = this.squares.get(key); if (q) return q; q = { i, j, kinds: {}, solids: [], lamps: [] };
    // add: kind, x, y, z, turn, size, seed, colour, and how solid it is: 'box' or nothing
    const add = (k, x, y, z, turn, sx, sy, sz, col = [1, 1, 1], solid = '', why = 'building') => { const L = k === 'ghost' ? [] : q.kinds[k] ||= [], seed = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1; L.push(x, y, z, turn, sx, sy, sz, seed, ...col, 0); if (solid) q.solids.push([x, y, z, Math.cos(turn), Math.sin(turn), sx / 2, sy, sz / 2, why, Math.hypot(sx, sz) / 2]); };
    this.fill(i * SQUARE, j * SQUARE, SQUARE, add, (x, y, z, size, col, kind = 0) => q.lamps.push(x, y, z, size, ...col, kind / 255), seeded(i * 7349 + j * 9151 + 5));
    for (const k in q.kinds) q.kinds[k] = new Float32Array(q.kinds[k]); q.lamps = new Float32Array(q.lamps); this.squares.set(key, q); return q;
  }
  /** The small things of a square, made only when it is near, a little each frame until `end`. Nothing until they are all there. */
  close(i, j, detail, end) {
    const key = i + '_' + j + '_' + detail; this.dressed ||= new Map(); let c = this.dressed.get(key);
    if (!c) { c = { kinds: {} }; const add = (k, x, y, z, turn, sx, sy, sz, col = [1, 1, 1]) => { (c.kinds[k] ||= []).push(x, y, z, turn, sx, sy, sz, Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1, ...col, 0); }; c.work = this.dress(i * SQUARE, j * SQUARE, SQUARE, this.square(i, j), add, seeded(i * 5171 + j * 6151 + 9), detail); this.dressed.set(key, c); if (this.dressed.size > 70) this.dressed.delete(this.dressed.keys().next().value); }
    while (c.work) { if (!this.eager && performance.now() > end) return null; if (c.work.next().done) { c.work = null; this.gathered = ''; for (const k in c.kinds) c.kinds[k] = new Float32Array(c.kinds[k]); } } return c;
  }
  /** Small things and full trees, picked one by one by distance. Runs again after every 100 metres. */
  gatherNear() {
    const e = this.gfx.eye, L = this.gfx.level, D = L.detail | 0, key = [Math.round(e[0] / 100), Math.round(e[2] / 100), Math.round(e[1] / 100), D, L.trees].join(); if (key === this.nearKey && !(this.todo && this.close(...this.todo, D, performance.now() + 2.5))) return; this.nearKey = key; this.todo = null; this.small = {}; if (!D) return;
    const reach = REACH[D], full = FULL[D], cx = Math.floor(e[0] / SQUARE), cz = Math.floor(e[2] / SQUARE), R = Math.ceil(reach / SQUARE), all = [], start = performance.now(), mine = {}, high = Math.max(0, e[1] - this.height(e[0], e[2]));
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const x = (cx + i) * SQUARE, z = (cz + j) * SQUARE, d = Math.hypot(Math.max(x - e[0], 0, e[0] - x - SQUARE), Math.max(z - e[2], 0, e[2] - z - SQUARE)); if (d < reach) all.push([d, cx + i, cz + j]); } all.sort((a, b) => a[0] - b[0]);
    const take = (name, src, end, far) => { const m = (far + 80) ** 2, n = 260 * 260, q = mine[name] ||= [[], []]; for (let o = 0; o < end; o += 12) { const d = (src[o] - e[0]) ** 2 + (src[o + 2] - e[2]) ** 2; if (d < m) q[d < n ? 0 : 1].push(src, o); } };
    for (const [d, i, j] of all) {
      const old = this.dressed?.get(i + '_' + j + '_' + D), c = old && !old.work ? old : this.todo ? null : this.close(i, j, D, start + 2.5); if (!c) { this.todo ||= [i, j]; continue; } const q = this.square(i, j);
      for (const k in c.kinds) if (!TREES[k]) { const far = reach * (NEAR[k] ?? .5); if (d < far && high < far) take(k, c.kinds[k], c.kinds[k].length, far); }
      if (full && d < full && high < full) for (const k in TREES) for (const src of [q.kinds[k], c.kinds[k]]) if (src) take(TREES[k], src, this.treesIn(src), full);
    }
    for (const k in mine) { const [a, b] = mine[k], n = (a.length + b.length) / 2; if (!n) continue; const out = new Float32Array(n * 12); let at = 0; for (const l of [a, b]) for (let i = 0; i < l.length; i += 2) { const s = l[i], o = l[i + 1]; for (let v = 0; v < 12; v++) out[at + v] = s[o + v]; at += 12; } this.small[k] = this.upload(k, out, TREES.pine === k || TREES.oak === k ? 0 : a.length / 2); }
    this.fresh = true;
  }
  treesIn(src) { return Math.floor(src.length / 12 * Math.min(1, this.gfx.level.trees)) * 12; }
  /** Gathers what is near enough to see. Trees thin out with distance, buildings do not. */
  gather() {
    const { gfx } = this, gl = gfx.gl, e = gfx.eye, L = gfx.level, cx = Math.floor(e[0] / SQUARE), cz = Math.floor(e[2] / SQUARE), key = [Math.round(e[0] / 220), Math.round(e[2] / 220), L.trees, L.far, L.detail].join(); this.gatherNear();
    if (key === this.gathered && !this.waiting) return; this.gathered = key; this.waiting = false; const far = Math.max(L.far, 3000) * 2.6, R = Math.ceil(far / SQUARE), all = [], mine = {}, lamps = [];
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const x = (cx + i) * SQUARE, z = (cz + j) * SQUARE, d = Math.hypot(Math.max(x - e[0], 0, e[0] - x - SQUARE), Math.max(z - e[2], 0, e[2] - z - SQUARE)); if (d < far) all.push([d, cx + i, cz + j]); }
    all.sort((a, b) => a[0] - b[0]); const start = performance.now();
    for (const [d, i, j] of all) {
      if (!this.squares.has(i + '_' + j) && performance.now() - start > (this.eager ? 1e9 : 5)) { this.waiting = true; continue; } const q = this.square(i, j);
      for (const k in q.kinds) {
        const src = q.kinds[k], tree = k === 'pine' || k === 'oak'; let use = src.length, name = k;
        if (tree) { if (d > L.far) continue; use = Math.floor(src.length / 12 * Math.min(1, L.trees * (d < 900 ? 1 : d < 2000 ? .6 : .34))) * 12; if (d > 850 * Math.sqrt(L.trees)) name = FAR[k]; else if (L.detail) name = MID[k]; } else if (d > (k === 'house' ? far * .55 : k === 'parked' ? 6000 : k === 'parkedSmall' ? 2500 : far)) continue;
        if (use) (mine[name] ||= []).push([src, use, d]);
      }
      if (L.detail && d < Math.min(REACH[L.detail], 850 * Math.sqrt(L.trees))) { const c = this.dressed?.get(i + '_' + j + '_' + L.detail); if (c && !c.work) { for (const k in TREES) if (c.kinds[k]) (mine[MID[k]] ||= []).push([c.kinds[k], this.treesIn(c.kinds[k]), d]); } }
      if (q.lamps.length && (d < 6500 || q.lamps.length < 800)) lamps.push(q.lamps);
    }
    this.lists = {}; for (const k in mine) { let n = 0, near = 0; for (const [, use, d] of mine[k]) { n += use; if (d < 1000) near = n; } const out = new Float32Array(n); let at = 0; for (const [src, use] of mine[k]) { out.set(use === src.length ? src : src.subarray(0, use), at); at += use; } this.lists[k] = this.upload(k, out, near / 12); }
    if (this.lampSet) { gl.deleteVertexArray(this.lampSet.vao); gl.deleteBuffer(this.lampSet.b); } let n = 0; for (const l of lamps) n += l.length; const out = new Float32Array(n); n = 0; for (const l of lamps) { out.set(l, n); n += l.length; } this.lampSet = this.lampsOf(out); this.fresh = true;
  }
  lampsOf(data) { const gl = this.gfx.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = this.gfx.buffer(data, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); } gl.bindVertexArray(null); return { vao, b, n: data.length / 8 }; }
  upload(k, data, near) {
    const gl = this.gfx.gl, had = this.made?.[k]; this.made ||= {}; let q = had; const s = this.shape(k);
    if (!q) { q = this.made[k] = { vao: gl.createVertexArray(), b: gl.createBuffer() }; gl.bindVertexArray(q.vao); gl.bindBuffer(gl.ARRAY_BUFFER, s.b); corners(gl); gl.bindBuffer(gl.ARRAY_BUFFER, q.b); for (const [l, o] of [[3, 0], [4, 16], [5, 32]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 48, o); gl.vertexAttribDivisor(l, 1); } gl.bindVertexArray(null); }
    gl.bindBuffer(gl.ARRAY_BUFFER, q.b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); q.n = data.length / 12; q.near = near; q.verts = s.n; return q;
  }
  things(shadow) {
    const { gfx } = this, gl = gfx.gl, L = gfx.level, u = gfx.use(shadow ? 'thingShadow' : 'thing', S.thingV, shadow ? S.thingBlackF : S.thingF), full = FULL[L.detail] || 0, reach = REACH[L.detail] || 0;
    if (gfx.multi && !shadow) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    for (const list of [this.lists, this.small]) for (const k in list) {
      const q = list[k], n = shadow ? q.near : q.n; if (!n || !shadow && PARKED[k]) continue; const fine = k === 'pineFine' || k === 'oakFine';
      gl.uniform2f(u.band, !shadow && (TREES[k] || k === 'pineMid' || k === 'oakMid') ? full : 0, fine ? full : list === this.small ? reach * (NEAR[k] ?? .5) : 1e6); gl.bindVertexArray(q.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, q.verts, n);
    }
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    if (!shadow && (this.lists.parked?.n || this.lists.parkedSmall?.n)) { const p = gfx.use('parked', S.thingV, S.parkedF); gl.uniform2f(p.band, 0, 1e6); for (const k in PARKED) { const q = this.lists[k]; if (q?.n) { gl.bindVertexArray(q.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, q.verts, q.n); } } }
  }
  /** Blades of grass round the eye, made by the graphics card from the shape of the land. */
  grass() {
    const { gfx } = this, gl = gfx.gl, much = gfx.level.grass || 0, e = gfx.eye; if (!much || e[1] - this.height(e[0], e[2]) > 70) return; const u = gfx.use('grass', S.grassV, S.grassF); this.strip(u); gl.uniform1f(u.cell, this.field.cell); gl.bindVertexArray(gfx.empty);
    for (const [step, side, from] of [[.55 / Math.sqrt(much), Math.round(120 * Math.sqrt(much)), 0], [1.5 / Math.sqrt(much), Math.round(150 * Math.sqrt(much)), 1]]) { gl.uniform4f(u.patch_, step, side, from ? 30 : 0, step * side / 2); gl.drawArraysInstanced(gl.TRIANGLES, 0, 18, side * side); }
  }
  strip(u) {
    const gl = this.gfx.gl, s = this.strips.filter(q => !q.water && !q.deck), A = new Float32Array(32), B = new Float32Array(32);
    s.forEach((q, i) => { A.set([q.x, q.z, Math.sin(q.heading), -Math.cos(q.heading)], i * 4); const a = Math.round(q.heading / Math.PI * 18) || 36; B.set([q.length / 2, q.width / 2, a, (a + 17) % 36 + 1], i * 4); }); gl.uniform4fv(u.stripA, A); gl.uniform4fv(u.stripB, B); gl.uniform1i(u.strips, s.length);
  }

  draw(kind, view) {
    if (kind === 'view') { this.actors?.(kind, view); this.things(false); this.ground(view); this.grass(); return; }
    if (kind === 'near') this.actors?.(kind, view); this.things(true);
  }
  /** What is see-through: clouds, then lamps on top. */
  over(view, turn) {
    const { gfx } = this, gl = gfx.gl; gl.depthMask(false); this.clouds(turn);
    gl.blendFunc(gl.ONE, gl.ONE); gfx.use('lamp', S.lampV, S.lampF); if (this.lampSet?.n) { gl.bindVertexArray(this.lampSet.vao); gl.drawArrays(gl.POINTS, 0, this.lampSet.n); } this.actorsOver?.(view); gl.depthMask(true); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  // ---------- clouds: heaps of soft balls, where the shared noise is high ----------
  clouds(turn) {
    const { gfx } = this, gl = gfx.gl; if (gfx.cover > .99) return; const e = gfx.eye, L = gfx.level, now = gfx.time; this.cloudAt ??= -9;
    if (now - this.cloudAt > .35 || this.cloudKey !== L.clouds + '/' + gfx.cover) {
      this.cloudAt = now; this.cloudKey = L.clouds + '/' + gfx.cover; const step = 700, R = 25, [dx, dz] = gfx.drift, cx = Math.round((e[0] - dx) / step), cz = Math.round((e[2] - dz) / step), list = [], th = gfx.cover;
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
        const gx = cx + i, gz = cz + j, r = seeded(gx * 8191 + gz * 131 + 3), x = (gx + r() * .7 - .35) * step, z = (gz + r() * .7 - .35) * step, d = gfx.tile.at(x / 14000, z / 14000) - th; if (d < 0) continue;
        const wx = x + dx, wz = z + dz, away = Math.hypot(wx - e[0], wz - e[2]); if (away > 17500) continue; const big = clamp(d / .16), n = Math.ceil((3 + big * 9) * L.clouds * (away > 9000 ? .6 : 1)), W = 330 + big * 330, H = 90 + big * 430;
        for (let k = 0; k < n; k++) { const a = r() * 6.2832, q = Math.sqrt(r()), up = r() ** 1.5 * (1 - q * .75), s = (150 + big * 150) * (1.15 - up * .35) * (.8 + r() * .5); list.push([wx + Math.cos(a) * q * W, gfx.base + up * H + s * .28, wz + Math.sin(a) * q * W, s * 1.25, clamp(.18 + up * 1.25), r(), .96, mix(1, .72, big * (1 - up)), 0]); }
      }
      for (const c of list) c[8] = (c[0] - e[0]) ** 2 + (c[1] - e[1]) ** 2 + (c[2] - e[2]) ** 2; list.sort((a, b) => b[8] - a[8]); const out = new Float32Array(list.length * 8); list.forEach((c, i) => { for (let k = 0; k < 8; k++) out[i * 8 + k] = c[k]; });
      if (!this.cloudSet) { const vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); this.cloudSet = { vao, b }; }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.cloudSet.b); gl.bufferData(gl.ARRAY_BUFFER, out, gl.DYNAMIC_DRAW); this.cloudSet.n = list.length;
    }
    if (!this.cloudSet.n) return; const u = gfx.use('cloud', S.cloudV, S.cloudF); gl.uniformMatrix3fv(u.turn, false, turn); gl.uniform1f(u.close, 1); gl.bindVertexArray(this.cloudSet.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.cloudSet.n);
  }

  /** Flat tops near a point that a plane can stand on. */
  roofs(p) { const out = [], i = Math.floor(p[0] / SQUARE), j = Math.floor(p[2] / SQUARE); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if ((a && (a < 0 ? p[0] - i * SQUARE : (i + 1) * SQUARE - p[0]) > 130) || (b && (b < 0 ? p[2] - j * SQUARE : (j + 1) * SQUARE - p[2]) > 130)) continue; for (const s of this.square(i + a, j + b).solids) if ((s[8] === 'building' || s[8] === 'house' || s[8] === 'bridge' || s[8] === 'farmhouse') && Math.abs(p[0] - s[0]) < s[9] + 45 && Math.abs(p[2] - s[2]) < s[9] + 45 && p[1] > s[1] + s[6] - 8 && p[1] < s[1] + s[6] + 60) out.push(s); } return out; }
  /** Why a point is inside something, or null. */
  hit(p) {
    const i = Math.floor(p[0] / SQUARE), j = Math.floor(p[2] / SQUARE);
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if ((a && (a < 0 ? p[0] - i * SQUARE : (i + 1) * SQUARE - p[0]) > 130) || (b && (b < 0 ? p[2] - j * SQUARE : (j + 1) * SQUARE - p[2]) > 130)) continue; for (const s of this.square(i + a, j + b).solids) { const x = p[0] - s[0], z = p[2] - s[2]; if (p[1] > s[1] + s[6] || p[1] < s[1] - 2 || Math.abs(x) > s[9] || Math.abs(z) > s[9]) continue; if (Math.abs(x * s[3] - z * s[4]) < s[5] && Math.abs(x * s[4] + z * s[3]) < s[7]) return s[8]; } }
    if (p[1] - this.height(p[0], p[2]) < 9) for (const q of [this.square(i, j), this.dressed?.get(i + '_' + j + '_' + this.gfx.level.detail)]) for (const k of ['pine', 'oak']) { const t = !q?.work && q?.kinds[k]; if (t) for (let n = this.treesIn(t), o = 0; o < n; o += 12) if (Math.abs(t[o] - p[0]) < 1.3 && Math.abs(t[o + 2] - p[2]) < 1.3 && p[1] < t[o + 1] + 7.5 * t[o + 5]) return 'tree'; }
    return this.also?.(p) || null;
  }
}
export function corners(gl) { for (const [l, n, t, norm, o] of [[0, 3, gl.FLOAT, false, 0], [1, 4, gl.BYTE, true, 12], [2, 4, gl.UNSIGNED_BYTE, true, 16]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, t, norm, 20, o); } }
export function seen(m, x, y, z, X, Y, Z) {
  let l = 1, r = 1, b = 1, t = 1, f = 1; for (let i = 0; i < 8; i++) { const p = i & 1 ? X : x, q = i & 2 ? Y : y, s = i & 4 ? Z : z, a = m[0] * p + m[4] * q + m[8] * s + m[12], c = m[1] * p + m[5] * q + m[9] * s + m[13], w = m[3] * p + m[7] * q + m[11] * s + m[15]; if (a > -w) l = 0; if (a < w) r = 0; if (c > -w) b = 0; if (c < w) t = 0; if (w > 0) f = 0; } return !(l || r || b || t || f);
}
/** The slope of the ground, and how open to the sky each spot is. */
function slopes({ h, n, cell }) {
  const out = new Uint8Array(n * n * 4), m = n >> 2, low = new Float32Array(m * m); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { let s = 0; for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) s += Math.max(h[(j * 4 + b) * n + i * 4 + a], 0); low[j * m + i] = s / 16; }
  const wide = new Float32Array(m * m); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { let s = 0, c = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= m || y >= m) continue; s += low[y * m + x]; c++; } wide[j * m + i] = s / c; }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = (j * n + i) * 4, at = (a, b) => Math.max(h[Math.min(Math.max(j + b, 0), n - 1) * n + Math.min(Math.max(i + a, 0), n - 1)], 0), x = at(-1, 0) - at(1, 0), z = at(0, -1) - at(0, 1), l = Math.hypot(x, 2 * cell, z); out[o] = (x / l * .5 + .5) * 255; out[o + 1] = (z / l * .5 + .5) * 255; const u = clamp(i / 4 - .5, 0, m - 1.01), v = clamp(j / 4 - .5, 0, m - 1.01), p = u | 0, q = v | 0, a = u - p, b = v - q, w = (wide[q * m + p] * (1 - a) + wide[q * m + p + 1] * a) * (1 - b) + (wide[(q + 1) * m + p] * (1 - a) + wide[(q + 1) * m + p + 1] * a) * b; out[o + 2] = clamp(.86 + (at(0, 0) - w) / 90, .42, 1) * 255; out[o + 3] = 255; }
  return out;
}
function digits(gfx) { const c = document.createElement('canvas'); c.width = 640; c.height = 128; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillRect(0, 0, 640, 128); x.fillStyle = '#fff'; x.font = '900 128px Arial, Helvetica, sans-serif'; x.textAlign = 'center'; for (let i = 0; i < 10; i++) x.fillText(i, i * 64 + 32, 111, 60); const d = x.getImageData(0, 0, 640, 128).data; return gfx.texture({ data: new Uint8Array(d.buffer), w: 640, h: 128, mips: true }); }
export { SQUARE, dot };
