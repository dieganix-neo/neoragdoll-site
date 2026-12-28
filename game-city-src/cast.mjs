// Dresses the guy and writes game-city/cast.bin.   node game-city-src/cast.mjs
// Everybody in the city, the hero included, is the same model: guy.json, made from character-rig.fbx (with the cap) and character-bald.fbx (without).
// He has no materials of his own, so he is cut along a few straight lines into head, top, hands, trousers, shoes and cap. game-city/cast.js paints those.
import fs from 'node:fs'; import zlib from 'node:zlib';
const at = f => new URL(f, import.meta.url), g = JSON.parse(fs.readFileSync(at('guy.json')));
const { GUY } = await import('data:text/javascript;base64,' + fs.readFileSync(at('../game-city/body.js')).toString('base64'));      // the site has no package.json, so node needs telling it is a module
const SLOT = { skin: 0, top: 2, bottom: 3, shoe: 4, cap: 6, hand: 8 };
// his 20 bones to the game's 15: pelvis 0, chest 1, head 2, arm 3 4 5, arm 6 7 8, leg 9 10 11, leg 12 13 14
const TO = { '000': 1, '001': 2, '002': 2, '003': 1, '004': 3, '005': 4, '006': 4, '007': 1, '008': 6, '009': 7, '010': 7, '011': 0, '012': 0, '013': 9, '014': 10, '015': 10, '016': 0, '017': 12, '018': 13, '019': 13 }, to = g.bones.map(b => TO[b.n]);

// ---------- corners: [position, normal, weight of each of the 15 bones] ----------
const point = i => { const w = new Float32Array(15); for (let k = 0; k < 4; k++) w[to[g.bone[i * 4 + k]]] += g.w[i * 4 + k]; const y = g.pos[i * 3 + 1], z = g.pos[i * 3 + 2]; if (Math.abs(z) < 48 && y < 14) { const t = Math.min(1, Math.max(0, (y + 78) / 56)), k = t * t * (3 - 2 * t), s = w[0] + w[1]; w[0] = s * (1 - k); w[1] = s * k; } return { p: g.pos.slice(i * 3, i * 3 + 3), n: g.nor.slice(i * 3, i * 3 + 3), w }; };      // the belly bends evenly instead of in one place
const mix = (a, b, t) => ({ p: a.p.map((v, i) => v + (b.p[i] - v) * t), n: a.n.map((v, i) => v + (b.n[i] - v) * t), w: a.w.map((v, i) => v + (b.w[i] - v) * t) });
// Cuts triangles along a line, so that a colour ends in a clean edge.
function cut(tris, f) { const out = []; for (const t of tris) { const d = t.map(v => f(v.p)); if (d.every(v => v >= 0) || d.every(v => v <= 0)) { out.push(t); continue; } for (const s of [1, -1]) { const poly = []; for (let i = 0; i < 3; i++) { const j = (i + 1) % 3, a = d[i] * s, b = d[j] * s; if (a >= 0) poly.push(t[i]); if (a > 0 && b < 0 || a < 0 && b > 0) poly.push(mix(t[i], t[j], a / (a - b))); } for (let i = 2; i < poly.length; i++) out.push([poly[0], poly[i - 1], poly[i]]); } } return out; }
const all = []; for (let i = 0; i < g.idx.length; i += 3) all.push([0, 1, 2].map(k => point(g.idx[i + k])));
// The file's triangles and normals face in and out at random. Turn each part so that neighbours agree and it is not inside out, then work out smooth normals.
for (const part of [all.slice(0, g.body), all.slice(g.body)]) {
  const key = v => v.p.map(q => q.toFixed(2)).join(), K = part.map(t => t.map(key)), edges = new Map(), done = new Uint8Array(part.length); K.forEach((k, i) => { for (let e = 0; e < 3; e++) { const id = [k[e], k[(e + 1) % 3]].sort().join('|'); edges.has(id) ? edges.get(id).push(i) : edges.set(id, [i]); } });
  const flip = i => { part[i].reverse(); K[i].reverse(); }, has = (k, a, b) => [0, 1, 2].some(e => k[e] === a && k[(e + 1) % 3] === b), cross = t => { const [a, b, c] = t.map(v => v.p), u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]); return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; };
  for (let s = 0; s < part.length; s++) if (!done[s]) { const group = [s]; done[s] = 1; for (let n = 0; n < group.length; n++) { const k = K[group[n]]; for (let e = 0; e < 3; e++) { const a = k[e], b = k[(e + 1) % 3]; if (a === b) continue; for (const j of edges.get([a, b].sort().join('|'))) if (!done[j]) { done[j] = 1; if (has(K[j], a, b)) flip(j); group.push(j); } } } const m = [0, 1, 2].map(r => group.reduce((q, i) => q + part[i][0].p[r], 0) / group.length), vol = group.reduce((q, i) => { const n = cross(part[i]); return q + n.reduce((d, v, r) => d + v * (part[i][0].p[r] - m[r]), 0); }, 0); if (vol < 0) group.forEach(flip); }
  const sum = new Map(); part.forEach((t, i) => { const n = cross(t); for (const k of K[i]) { const q = sum.get(k) || [0, 0, 0]; n.forEach((v, r) => { q[r] += v; }); sum.set(k, q); } }); part.forEach((t, i) => t.forEach((v, e) => { const q = sum.get(K[i][e]), l = Math.hypot(...q) || 1; v.n = q.map(x => x / l); }));
}
const NECK = 14.5, WAIST = -86, SOCK = -148;
function dressed(cap, sleeve) {
  let body = all.slice(0, g.body); for (const f of [p => p[1] - NECK, p => p[1] - WAIST, p => p[1] - SOCK, p => p[2] - sleeve, p => -sleeve - p[2]]) body = cut(body, f);
  const mid = (t, k) => (t[0].p[k] + t[1].p[k] + t[2].p[k]) / 3, out = body.map(t => { const y = mid(t, 1), z = Math.abs(mid(t, 2)); return [t, y > NECK ? SLOT.skin : z > sleeve ? SLOT.hand : y > WAIST ? SLOT.top : y > SOCK ? SLOT.bottom : SLOT.shoe]; });
  return cap ? out.concat(all.slice(g.body).map(t => [t, SLOT.cap])) : out;
}
// grid > 0 merges everything within a cell of that size, for people far away
function mesh(tris, grid) {
  const map = new Map(), V = [], pos = [], nor = [], bone = [], idx = [], K = GUY.k;
  for (const [t, s] of tris) { const id = t.map(v => { const key = (grid ? v.p.map(q => Math.round(q / grid)) : v.p.map(q => q.toFixed(2)) + '|' + v.n.map(q => q.toFixed(1))) + '|' + s; let i = map.get(key); if (i === undefined) { i = V.length; map.set(key, i); V.push({ p: [0, 0, 0], n: [0, 0, 0], w: new Float32Array(15), c: 0, s }); } const q = V[i]; q.c++; for (let k = 0; k < 3; k++) { q.p[k] += v.p[k]; q.n[k] += v.n[k]; } for (let k = 0; k < 15; k++) q.w[k] += v.w[k]; return i; }); if (id[0] !== id[1] && id[1] !== id[2] && id[0] !== id[2]) idx.push(...id); }
  for (const q of V) { const l = Math.hypot(...q.n) || 1, o = [...q.w.keys()].sort((a, b) => q.w[b] - q.w[a]), a = q.w[o[0]], b = q.w[o[1]]; pos.push(...[q.p[0] / q.c * K, (q.p[1] / q.c - GUY.low) * K, q.p[2] / q.c * K].map(v => Math.round(v * 16000))); nor.push(...q.n.map(v => Math.round(v / l * 127)), q.s); bone.push(o[0], o[1], Math.round(a / (a + b) * 255), 0); }
  return { pos, nor, bone, idx };
}
const CAST = { hero: [1, 1], tee: [0, 0], hoodie: [1, 1], shorts: [1, 0], suit: [0, 1], woman: [1, 0], dress: [0, 1], jacket: [1, 1], runner: [0, 0], magpie: [1, 1], magpie2: [0, 1], officer: [1, 0] };      // [cap, long sleeves]
const SEX = { woman: 1, dress: 1, jacket: 1, runner: 1, magpie2: 1 };      // the voice and the build of the physics body
const names = Object.keys(CAST), head = { names, sex: names.map(n => SEX[n] || 0), lods: [] }, chunks = [], made = {}; let offset = 0;
const add = (a, t) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4, r = [t, offset, a.length]; chunks.push(b, Buffer.alloc(pad)); offset += b.length + pad; return r; };
for (const n of names) { const [cap, long] = CAST[n]; head.lods.push(made[cap + '_' + long] ||= (() => { const T = dressed(cap, long ? 134 : 74), save = grid => { const m = mesh(T, grid); console.log(cap ? 'cap ' : 'bald', long ? 'long ' : 'short', grid || 'full', 'points', m.pos.length / 3, 'triangles', m.idx.length / 3); return { pos: add(Int16Array.from(m.pos), 'i2'), nor: add(Int8Array.from(m.nor), 'i1'), bone: add(Uint8Array.from(m.bone), 'u1'), idx: add(Uint16Array.from(m.idx), 'u2') }; }, near = save(0); return [near, near, save(9)]; })()); }
let h = Buffer.from(JSON.stringify(head)); h = Buffer.concat([h, Buffer.alloc((4 - h.length % 4) % 4, 32)]); const n4 = Buffer.alloc(4); n4.writeUInt32LE(h.length); const z = zlib.gzipSync(Buffer.concat([n4, h, ...chunks]), { level: 9 }); fs.writeFileSync(at('../game-city/cast.bin'), z); console.log('cast.bin', Math.round(z.length / 1024), 'KB');
