// Brings the city in around the camera: full detail on this street, simpler shapes further out, a painted map at the horizon.
import * as THREE from '/vendor/three.js?v=20261228215037';
import { cityMaterial, geometry, shared } from '/game-city/material.js?v=20261228215037';
import { HALF, CH, N, height } from '/game-city/data.js?v=20261228215037';
import { PROPS, FAR, car } from '/game-city/models.js?v=20261228215037';
import { Kit, rng } from '/game-city/kit.js?v=20261228215037';
import { solid, floors } from '/game-city/houses.js?v=20261228215037';
const TALL = { lamp: 6, hwlamp: 11, tree: 3.2, bigtree: 5, palm: 8, conifer: 6, signal: 3.4, phone: 2.4, busstop: 2.4, beacon: 2.8, stall: 2.6, kiosk: 2.7, hut: 3.6, parasol: 2.4 };

export const RANGE = { near: 125, mid: 520, far: 2300, ground: 560, tree: 620, lamp: 260, small: 95, car: 210, carNear: 45, treeNear: 70 };
export const PAINTS = [0xe4e6e8, 0xb8bcc0, 0x55585e, 0x3a3c42, 0xa82a30, 0x2f5fa8, 0x5a9ac4, 0xf6f6f4, 0x8a9098, 0xc85a3a, 0x3f7a5e, 0xd8c8a4, 0xe4e6e8, 0x9aa0a8, 0xd8dadc, 0x6a7078].map(c => new THREE.Color().setHex(c, THREE.LinearSRGBColorSpace));
const LEAF = [0x7da356, 0x8db163, 0x6f984d, 0x98b05c, 0x86a75e, 0xa9b466].map(c => new THREE.Color().setHex(c, THREE.LinearSRGBColorSpace));

export class World {
  constructor(scene, meta, onError) {
    this.scene = scene; this.meta = meta; this.cells = new Map(); this.squares = new Map(); this.waiting = new Map(); this.queue = []; this.busy = 0; this.id = 0; this.onError = onError; this.ready = 0;
    this.mat = cityMaterial(); this.paint = cityMaterial({ paint: true }); this.water = cityMaterial({ water: true });
    this.workers = [0, 1].map(() => { const w = new Worker(new URL('/game-city/mesh-worker.js?v=' + meta.code, location.href), { type: 'module' }); w.onmessage = e => this.done(e.data, w); w.onerror = e => onError('worker: ' + (e.message || 'failed to start')); w.postMessage({ type: 'init', meta }); w.load = 0; return w; });
    this.backdrop(); this.props(); this.last = new THREE.Vector3(1e9, 0, 0);
    this.solids = new Map(); this.gone = new Set();           // for collisions, per square; and what has been knocked over or driven away
    for (let n = 0; n < meta.structures.length; n++) this.ask({ type: 'structure', n, key: 's' + n, pr: 0 });
    this.ask({ type: 'landmarks', big: true, key: 'big', pr: 0 });
  }
  ask(q) { q.id = ++this.id; this.queue.push(q); return q.id; }
  pump(x, z) {
    if (!this.queue.length) return; for (const q of this.queue) if (q.cx !== undefined) q.pr = Math.hypot(q.cx - x, q.cz - z) + (q.lod === 2 ? 300 : q.type === 'ground' ? -150 : 0); this.queue.sort((a, b) => a.pr - b.pr);
    while (this.queue.length) { const w = this.workers[0].load <= this.workers[1].load ? this.workers[0] : this.workers[1]; if (w.load >= 2) break; const q = this.queue.shift(); if (q.dead) continue; w.load++; this.waiting.set(q.id, q); w.postMessage({ ...q, done: undefined }); }
  }
  done(m, w) {
    w.load--; const q = this.waiting.get(m.id); this.waiting.delete(m.id); if (!q) return; if (m.error) { this.onError(m.error); return; } if (q.dead || m.gone) return;
    const meshes = []; for (const k in m.parts) { const g = geometry(m.parts[k]), o = new THREE.Mesh(g, k === 'water' ? this.water : k === 'paint' ? this.paint : this.mat); o.matrixAutoUpdate = false; o.receiveShadow = q.type !== 'houses' || q.lod === 0; o.castShadow = q.type === 'houses' ? q.lod < 2 : q.type !== 'ground' || false; if (k === 'paint') { o.renderOrder = 1; o.castShadow = false; } if (q.type === 'ground' && k === 'ground') o.castShadow = true; this.scene.add(o); meshes.push(o); }
    this.ready++; q.done?.(meshes, m);
  }
  drop(meshes) { for (const o of meshes || []) { this.scene.remove(o); o.geometry.dispose(); } }

  // ---------- the painted land far off, cut away wherever the real ground is loaded ----------
  backdrop() {
    const n = 96, P = new Float32Array((n + 1) ** 2 * 3), U = new Float32Array((n + 1) ** 2 * 2), nor = new Float32Array(P.length); for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const o = j * (n + 1) + i, x = -HALF + i * 64, z = -HALF + j * 64; P[o * 3] = x; P[o * 3 + 1] = height(x, z) - .05; P[o * 3 + 2] = z; U[o * 2] = i / n; U[o * 2 + 1] = 1 - j / n; nor[o * 3 + 1] = 1; }
    const g = this.bg = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(n * n * 6), 1)); this.cutBackdrop();
    const t = new THREE.TextureLoader().load('/game-city/data/overview.webp?v=' + this.meta.v); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: t })); m.frustumCulled = false; this.scene.add(m);
    // open country to the horizon
    const far = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000), new THREE.MeshLambertMaterial({ color: 0x6a7a4c })); far.rotation.x = -Math.PI / 2; far.position.y = -9; this.scene.add(far);
    // the open sea, from the south edge to the horizon
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(40000, 17000), new THREE.MeshLambertMaterial({ color: 0x2c5a78 })); sea.rotation.x = -Math.PI / 2; sea.position.set(0, -4.2, HALF + 8500); this.scene.add(sea);
  }
  cutBackdrop() { const I = this.bg.index.array, n = 96; let o = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { if (this.squares.get((i >> 2) + '_' + (j >> 2))?.meshes) continue; const a = j * 97 + i; I[o++] = a; I[o++] = a + 97; I[o++] = a + 1; I[o++] = a + 1; I[o++] = a + 97; I[o++] = a + 98; } this.bg.setDrawRange(0, o); this.bg.index.needsUpdate = true; }

  // ---------- what should be loaded, given where the camera is ----------
  update(x, z, high = 0) {
    const R = RANGE, d2 = (cx, cz, h) => Math.hypot(Math.max(0, Math.abs(cx - x) - h), Math.max(0, Math.abs(cz - z) - h)); const near = Math.max(0, R.near - high * .8), mid = Math.max(180, R.mid - high * .3);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const cx = -HALF + (i + .5) * CH, cz = -HALF + (j + .5) * CH, d = d2(cx, cz, 128), key = i + '_' + j; let s = this.squares.get(key);
      if (d < R.ground + high * .5) { if (!s) { s = { i, j }; this.squares.set(key, s); const q = { type: 'ground', i, j, cx, cz, done: (meshes, m) => { s.meshes = meshes; s.data = m; this.solids.set(key, this.collide(s, m)); this.cutBackdrop(); this.last.x = 1e9; } }; this.ask(q); s.q = q; } }
      else if (s && d > R.ground + high * .5 + 90) { s.q.dead = true; this.drop(s.meshes); this.squares.delete(key); this.solids.delete(key); this.cutBackdrop(); }
      // houses: one coarse block for the whole square, or four quarters in better detail
      const split = d < mid; this.cell('L2_' + key, d < R.far && !split, 2, i, j, 0, cx, cz, split ? 'wait' : '');
      for (let p = 0; p < 4; p++) { const qx = cx + (p & 1 ? 64 : -64), qz = cz + (p & 2 ? 64 : -64), dq = d2(qx, qz, 64), kk = key + '_' + p; const want = !split ? -1 : dq < near ? 0 : 1; this.cell('L1_' + kk, want === 1, 1, i, j, p, qx, qz); this.cell('L0_' + kk, want === 0, 0, i, j, p, qx, qz); }
    }
    for (let j = 0; j < 12; j++) for (let i = 0; i < 12; i++) { const cx = -HALF + (i + .5) * 512, cz = -HALF + (j + .5) * 512, d = d2(cx, cz, 256), key = 'lm' + i + '_' + j, s = this.cells.get(key); if (d < 700 && !s) { const c = { want: true }; this.cells.set(key, c); c.q = { type: 'landmarks', big: false, i, j, cx, cz, done: m => { c.meshes = m; } }; this.ask(c.q); } else if (s && d > 850) { s.q.dead = true; this.drop(s.meshes); this.cells.delete(key); } }
    this.swap(); this.pump(x, z);
  }
  cell(key, want, lod, i, j, part, cx, cz) {
    let c = this.cells.get(key); if (want && !c) { c = { lod, i, j, part, born: 0 }; this.cells.set(key, c); c.q = { type: 'houses', lod, i, j, part, cx, cz, done: (m, r) => { c.meshes = m; c.extra = r.extra; for (const o of m) o.visible = false; this.last.x = 1e9; } }; this.ask(c.q); }
    if (c) c.want = want;
  }
  // Show the wanted version only when it is ready, and keep the old one until then, so nothing blinks.
  swap() {
    for (const s of this.squareKeys ||= Array.from({ length: N * N }, (_, q) => (q % N) + '_' + (q / N | 0))) {
      const c2 = this.cells.get('L2_' + s), qs = [0, 1, 2, 3].map(p => [this.cells.get('L1_' + s + '_' + p), this.cells.get('L0_' + s + '_' + p)]); const ok = c => c && c.want && c.meshes, vis = (c, v) => { if (c?.meshes) for (const o of c.meshes) o.visible = v; c && (c.shown = v); };
      if (!c2 && !qs.some(q => q[0] || q[1])) continue; const split = qs.some(q => q[0]?.want || q[1]?.want);
      if (split) { const all = qs.every(q => q[0]?.want ? ok(q[0]) || q[1]?.meshes : ok(q[1]) || q[0]?.meshes); vis(c2, !all && !!c2?.meshes); if (all) for (const [a, b] of qs) { const w = a?.want ? a : b, o = w === a ? b : a; if (w.meshes) { vis(w, true); vis(o, false); } else vis(o, true); } if (all && c2 && !c2.want) this.kill('L2_' + s, c2); if (all) for (let p = 0; p < 4; p++) for (const L of ['L0_', 'L1_']) { const c = this.cells.get(L + s + '_' + p); if (c && !c.want && !c.shown) this.kill(L + s + '_' + p, c); } }
      else { const good = c2?.meshes || !c2?.want; if (good) { vis(c2, !!c2?.want); for (let p = 0; p < 4; p++) for (const L of ['L0_', 'L1_']) { const c = this.cells.get(L + s + '_' + p); if (c) this.kill(L + s + '_' + p, c); } if (c2 && !c2.want) this.kill('L2_' + s, c2); } }
    }
  }
  kill(key, c) { c.q.dead = true; this.drop(c.meshes); this.cells.delete(key); }
  pending(x, z, r) { let n = 0; const near = q => q.cx === undefined || Math.hypot(q.cx - x, q.cz - z) < r; for (const q of this.queue) if (!q.dead && near(q)) n++; for (const q of this.waiting.values()) if (!q.dead && near(q)) n++; return n; }
  loading() { return this.queue.filter(q => !q.dead).length + this.waiting.size; }

  // ---------- trees, lamps, signs, parked cars ----------
  props() {
    const mk = (kit, max, cast = true) => { const m = new THREE.InstancedMesh(geometry(kit.arrays()), this.mat, max); m.count = 0; m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(m); return m; };
    this.inst = {}; for (const k of this.meta.kinds) { if (!PROPS[k]) continue; const kit = new Kit(); PROPS[k](kit); this.inst[k] = { near: mk(kit, /tree|conifer|bush/.test(k) ? 700 : 420) }; if (FAR[k]) { const f = new Kit(); FAR[k](f); this.inst[k].far = mk(f, k === 'lamp' ? 900 : 3200, k !== 'lamp'); } }
    this.carMesh = ['hatch', 'saloon', 'suv', 'van'].map(t => ({ near: mk(car(t, false), 160, false), far: mk(car(t, true), 500, false) }));
    const sh = new THREE.PlaneGeometry(1, 1); sh.rotateX(-Math.PI / 2); const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'); for (let i = 0; i < 16; i++) { g.fillStyle = 'rgba(0,0,0,.075)'; const e = i * 1.6; g.beginPath(); g.roundRect(e, e, 64 - e * 2, 64 - e * 2, 14); g.fill(); }
    this.shadeMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, color: 0 }); this.under = new THREE.InstancedMesh(sh, this.shadeMat, 2400); this.under.count = 0; this.under.frustumCulled = false; this.under.renderOrder = 2; this.scene.add(this.under);
    // pools of light under the lamps
    const lc = document.createElement('canvas'); lc.width = lc.height = 128; const h = lc.getContext('2d'), G = h.createRadialGradient(64, 64, 0, 64, 64, 64); G.addColorStop(0, 'rgba(255,196,120,.85)'); G.addColorStop(.35, 'rgba(255,186,104,.42)'); G.addColorStop(1, 'rgba(255,170,80,0)'); h.fillStyle = G; h.fillRect(0, 0, 128, 128); this.poolMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(lc), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -60 }); this.pools = new THREE.InstancedMesh(sh, this.poolMat, 700); this.pools.count = 0; this.pools.frustumCulled = false; this.pools.renderOrder = 3; this.scene.add(this.pools);
  }
  scatter(x, z) {
    if (Math.hypot(this.last.x - x, this.last.z - z) < 9) return false; this.last.set(x, 0, z); const R = RANGE, M = new THREE.Matrix4(), put = (m, px, py, pz, a, s = 1, sy = s) => { if (m.count >= m.instanceMatrix.count) return -1; const c = Math.cos(a), q = Math.sin(a); M.set(c * s, 0, -q * s, px, 0, sy, 0, py, q * s, 0, c * s, pz, 0, 0, 0, 1); m.setMatrixAt(m.count, M); return m.count++; };
    for (const k in this.inst) for (const l in this.inst[k]) this.inst[k][l].count = 0; for (const c of this.carMesh) c.near.count = c.far.count = 0; this.under.count = 0; this.pools.count = 0; this.signalsNear = []; this.driveway = [];
    for (const s of this.squares.values()) {
      const m = s.data; if (!m) continue; const x0 = -HALF + s.i * CH, z0 = -HALF + s.j * CH; if (Math.abs(x0 + 128 - x) > R.tree + 128 || Math.abs(z0 + 128 - z) > R.tree + 128) continue;
      if (m.props) { const P = m.props.pos, K = m.props.k; for (let i = 0; i < P.length / 2; i++) { const px = x0 + P[i * 2] / 128, pz = z0 + P[i * 2 + 1] / 128, d = Math.hypot(px - x, pz - z), kind = this.meta.kinds[K[i * 3]], I = this.inst[kind]; if (!I) continue; const tree = /tree|conifer/.test(kind); if (this.gone.size && this.gone.has(s.i + '_' + s.j + '_p' + i)) continue; if (d > (tree ? R.tree : kind === 'lamp' || kind === 'hwlamp' ? R.lamp : kind === 'busstop' || kind === 'signal' ? 240 : R.small)) continue; const v = K[i * 3 + 2], a = K[i * 3 + 1] / 256 * 2 * Math.PI, sc = tree || kind === 'bush' ? .82 + (v % 32) / 32 * .17 : 1, mesh = I.far && d > (tree ? R.treeNear : 110) ? I.far : I.near, y = height(px, pz) + .11, id = put(mesh, px, y, pz, tree ? v * .39 : a, sc, tree ? .85 + v / 255 * .3 : sc); if (id >= 0 && (tree || kind === 'bush')) mesh.setColorAt(id, LEAF[v % LEAF.length]); if (kind === 'signal') this.signalsNear.push({ x: px, z: pz, a, y }); if (kind === 'lamp' || kind === 'hwlamp') { const c = Math.cos(a), q = Math.sin(a), o = kind === 'lamp' ? 1 : 2.2, S = kind === 'lamp' ? 22 : 34; const X = px + c * o, Z = pz + q * o, y0 = height(X, Z) + .03; if (put(this.pools, X, y0, Z, 0, S, 1) >= 0) { M.set(S, 0, 0, X, (height(X + 5, Z) - height(X - 5, Z)) / 10 * S, 1, (height(X, Z + 5) - height(X, Z - 5)) / 10 * S, y0, 0, 0, S, Z, 0, 0, 0, 1); this.pools.setMatrixAt(this.pools.count - 1, M); } } } }
      const cars = []; if (m.cars) for (let i = 0; i < m.cars.pos.length / 2; i++) if (!this.gone.has(s.i + '_' + s.j + '_c' + i)) cars.push([x0 + m.cars.pos[i * 2] / 128, z0 + m.cars.pos[i * 2 + 1] / 128, m.cars.a[i * 2] / 65536 * 2 * Math.PI, m.cars.a[i * 2 + 1], 0]); for (let p = 0; p < 4; p++) { const c = this.cells.get('L0_' + s.i + '_' + s.j + '_' + p); if (c?.shown && c.extra) for (const e of c.extra) { const key = 'e' + e[0].toFixed(1) + e[1].toFixed(1); if (this.gone.has(key)) continue; cars.push([...e, .15]); if (Math.hypot(e[0] - x, e[1] - z) < 40) this.driveway.push({ x: e[0], z: e[1], a: e[2], h: 2.28, v: 0, deck: '', key, seed: e[3], y: height(e[0], e[1]) + .15 }); } }
      for (const [px, pz, a, seed, dy] of cars) { const d = Math.hypot(px - x, pz - z); if (d > R.car) continue; const t = this.carMesh[[0, 0, 0, 1, 1, 2, 2, 3][seed & 7]], mesh = d < R.carNear ? t.near : t.far, y = height(px, pz) + dy, id = put(mesh, px, y, pz, a); if (id >= 0) mesh.setColorAt(id, PAINTS[(seed >> 3) % PAINTS.length]); put(this.under, px, y + .02, pz, a + Math.PI / 2, 1, 1); if (this.under.count) { M.set(Math.cos(a) * 5, 0, -Math.sin(a) * 2.5, px, 0, 1, 0, y + .02, Math.sin(a) * 5, 0, Math.cos(a) * 2.5, pz, 0, 0, 0, 1); this.under.setMatrixAt(this.under.count - 1, M); } }
    }
    const flush = m => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }; for (const k in this.inst) for (const l in this.inst[k]) flush(this.inst[k][l]); for (const c of this.carMesh) { flush(c.near); flush(c.far); } flush(this.under); flush(this.pools); return true;
  }
  // Takes a parked car, lamp post or bin away for good (somebody drove off in it, or knocked it over).
  take(o) { this.gone.add(o.key); o.dead = true; this.last.x = 1e9; }
  // ---------- things you can bump into, in 16 m boxes ----------
  collide(s, m) {
    const g = new Map(), x0 = -HALF + s.i * CH, z0 = -HALF + s.j * CH, add = (o, x, z, r) => { for (let a = Math.floor((x - r) / 16); a <= Math.floor((x + r) / 16); a++) for (let b = Math.floor((z - r) / 16); b <= Math.floor((z + r) / 16); b++) { const k = a * 4096 + b; let l = g.get(k); if (!l) g.set(k, l = []); l.push(o); } };
    const H = m.houses; if (H) for (let i = 0; i < H.pos.length / 2; i++) { const w = H.a[i * 5 + 1] / 200, d = H.a[i * 5 + 2] / 200, a = H.a[i * 5] / 65536 * 2 * Math.PI, x = x0 + H.pos[i * 2] / 128 - Math.cos(a) * d, z = z0 + H.pos[i * 2 + 1] / 128 - Math.sin(a) * d; const q = solid({ kind: H.k[i * 5], st: floors(H.k[i * 5], H.k[i * 5 + 1]), seed: H.a[i * 5 + 3], w: w * 2, d: d * 2 }), base = height(x0 + H.pos[i * 2] / 128, z0 + H.pos[i * 2 + 1] / 128) + .12; for (const [hx, hz, top] of q.boxes) add({ t: 0, x, z, c: Math.cos(a), s: Math.sin(a), hx, hz, top, base, rise: q.rise, house: 1, roof: 1, kind2: H.k[i * 5] }, x, z, Math.hypot(hx, hz)); }
    if (m.cars) for (let i = 0; i < m.cars.pos.length / 2; i++) { if (this.gone.has(s.i + '_' + s.j + '_c' + i)) continue; const a = m.cars.a[i * 2] / 65536 * 2 * Math.PI, x = x0 + m.cars.pos[i * 2] / 128, z = z0 + m.cars.pos[i * 2 + 1] / 128; add({ t: 0, x, z, c: Math.cos(a), s: Math.sin(a), hx: 2.2, hz: .92, car: 1, top: 1.45, key: s.i + '_' + s.j + '_c' + i, a, seed: m.cars.a[i * 2 + 1] }, x, z, 2.5); }
    const RAD = { lamp: .12, hwlamp: .18, tree: .2, bigtree: .35, conifer: .2, postbox: .28, phone: .45, signal: .1, beacon: .08, cabinet: .4, bin: .28, charger: .16, busstop: .5, stall: 1.2, bench: .4, roundsign: .4 }; if (m.props) for (let i = 0; i < m.props.pos.length / 2; i++) { const r = RAD[this.meta.kinds[m.props.k[i * 3]]]; if (r) { const x = x0 + m.props.pos[i * 2] / 128, z = z0 + m.props.pos[i * 2 + 1] / 128; const kind = this.meta.kinds[m.props.k[i * 3]], key = s.i + '_' + s.j + '_p' + i; if (!this.gone.has(key)) add({ t: 1, x, z, r, kind, key, top: TALL[kind] || 1.3, a: m.props.k[i * 3 + 1] / 256 * 2 * Math.PI, v: m.props.k[i * 3 + 2] }, x, z, r); } }
    for (const k in m.walls) { const L = m.walls[k]; if (L) for (let i = 0; i < L.length; i += 4) { const a = x0 + L[i] / 128, b = z0 + L[i + 1] / 128, e = x0 + L[i + 2] / 128, f = z0 + L[i + 3] / 128, l = Math.hypot(e - a, f - b); if (l < .05) continue; add({ t: 0, x: (a + e) / 2, z: (b + f) / 2, c: (e - a) / l, s: (f - b) / l, hx: l / 2, hz: k === 'hedge' ? .28 : .12, top: { hedge: 1.15, palisade: 2.4, rail: 1.5, quay: 1.2, bridge: 1.2, lake: .4 }[k] || 1.85 }, (a + e) / 2, (b + f) / 2, l / 2 + .2); } } return g;
  }
}
