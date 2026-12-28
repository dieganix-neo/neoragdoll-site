// Builds meshes away from the screen, so driving stays smooth while the city streams in.
import { Kit } from '/game-city/kit.js?v=20261228215037';
import { unpack, setHeights, buildingsOf } from '/game-city/data.js?v=20261228215037';
import { building, floors } from '/game-city/houses.js?v=20261228215037';
import { ground, structure } from '/game-city/ground.js?v=20261228215037';
import { landmark } from '/game-city/landmarks.js?v=20261228215037';
let meta; const cache = new Map();
const square = (i, j) => { const key = i + '_' + j; if (!cache.has(key)) { cache.set(key, unpack(`/game-city/data/${key}.bin?v=${meta.v}`).catch(e => { cache.delete(key); throw e; })); if (cache.size > 220) cache.delete(cache.keys().next().value); } return cache.get(key); };
const out = [];
const send = (id, parts, more = {}) => { const m = {}, t = []; for (const k in parts) if (parts[k].n) { m[k] = parts[k].arrays(); for (const a of ['pos', 'nor', 'uv', 'col', 'idx']) t.push(m[k][a].buffer); } postMessage({ id, parts: m, ...more }, t); };
const gone = new Set();
onmessage = async ({ data: q }) => {
  if (q.type === 'init') { meta = q.meta; setHeights(meta.H); return; }
  if (q.type === 'drop') { gone.add(q.id); return; }
  try {
    if (q.type === 'ground') { const c = await square(q.i, q.j), g = ground(c, q.i, q.j, meta.mats); send(q.id, g, { props: c.p_pos ? { pos: c.p_pos.slice(), k: c.p_k.slice() } : null, cars: c.c_pos ? { pos: c.c_pos.slice(), a: c.c_a.slice() } : null, walls: { quay: c.l_quay?.slice(), lake: c.l_lake?.slice(), brick: c.l_brick?.slice(), hedge: c.l_hedge?.slice(), palisade: c.l_palisade?.slice(), rail: c.l_rail?.slice(), bridge: c.l_bridge?.slice(), quay: c.l_quay?.slice(), lake: c.l_lake?.slice() }, houses: c.b_pos ? { pos: c.b_pos.slice(), a: c.b_a.slice(), k: c.b_k.slice() } : null }); }
    // buildings of a 256 m square (lod 2) or of one quarter of it (lod 0 and 1)
    else if (q.type === 'houses') { const c = await square(q.i, q.j); if (gone.delete(q.id)) return postMessage({ id: q.id, gone: true }); const k = new Kit(), extra = [], x0 = -3072 + q.i * 256, z0 = -3072 + q.j * 256; for (const b of buildingsOf(c, q.i, q.j, floors)) if (q.lod === 2 || ((b.x - x0) >= 128 ? 1 : 0) + ((b.z - z0) >= 128 ? 2 : 0) === q.part) building(k, b, q.lod, extra); send(q.id, { ground: k }, { extra: extra.map(([b, u, v, s]) => [b.x + -Math.sin(b.a) * u + Math.cos(b.a) * v, b.z + Math.cos(b.a) * u + Math.sin(b.a) * v, b.a + (s & 1 ? Math.PI : 0), s]) }); }
    else if (q.type === 'structure') send(q.id, structure(meta.structures[q.n], meta));
    else if (q.type === 'landmarks') { const k = new Kit(); for (const l of meta.land) if (q.big === !['pitch', 'allot', 'school', 'containers', 'bandstand', 'cafe', 'platform', 'station', 'runway'].includes(l.kind)) { if (!q.big && (Math.floor((l.x + 3072) / 512) !== q.i || Math.floor((l.z + 3072) / 512) !== q.j)) continue; landmark(k, l); } send(q.id, { ground: k }); }
  } catch (e) { postMessage({ id: q.id, error: String(e && e.stack || e) }); }
};
