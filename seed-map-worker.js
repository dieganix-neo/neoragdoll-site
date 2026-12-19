// Seed Map worker: runs the Minecraft world generator (cubiomes, compiled to
// WebAssembly) off the main thread and answers tile requests.
let e, mem, ready;
const stub = () => 0;
const wasi = { fd_close: stub, fd_fdstat_get: stub, fd_prestat_get: () => 8, fd_prestat_dir_name: stub, fd_seek: stub, fd_write: stub, proc_exit: stub };

async function load(url) {
  const res = await fetch(url);
  let inst;
  try {
    ({ instance: inst } = await WebAssembly.instantiateStreaming(res.clone(), { wasi_snapshot_preview1: wasi }));
  } catch {
    ({ instance: inst } = await WebAssembly.instantiate(await res.arrayBuffer(), { wasi_snapshot_preview1: wasi }));
  }
  e = inst.exports;
  e._initialize();
}

const i32 = (p, n) => new Int32Array(e.memory.buffer, p, n).slice();
const str = p => { const u = new Uint8Array(e.memory.buffer); let s = ''; while (u[p]) s += String.fromCharCode(u[p++]); return s; };

function info(mc) {
  const names = [];
  for (let i = 0; i < 256; i++) names.push(str(e.sm_biome_name(mc, i)));
  const colors = new Uint8Array(e.memory.buffer, e.sm_colors(), 768).slice();
  return { names, colors };
}

function structures(types, x0, z0, x1, z1) {
  const out = [];
  for (const st of types) {
    let n;
    if (st === 'mineshaft') n = e.sm_mineshafts(x0, z0, x1, z1, 200000);
    else n = e.sm_structs(st, x0, z0, x1, z1, 200000);
    if (!n) continue;
    const a = new Int32Array(e.memory.buffer, e.sm_out(), n * 3);
    for (let i = 0; i < n; i++) out.push([st, a[i * 3], a[i * 3 + 1], a[i * 3 + 2]]);
  }
  return out;
}

onmessage = async ({ data: m }) => {
  if (m.type === 'load') {
    ready = load(m.url);
    await ready;
    postMessage({ type: 'loaded', newest: e.sm_mc_newest() });
    return;
  }
  await ready;
  if (m.type === 'init') {
    e.sm_init(m.mc, m.dim, m.lo, m.hi, m.large ? 1 : 0);
    if (m.wantInfo) {
      const regions = {};
      for (const st of [...Array(24).keys()].map(i => i + 1).concat(100)) regions[st] = e.sm_struct_region(st);
      postMessage({ type: 'info', key: m.key, regions, ...info(m.mc) });
    }
    return;
  }
  if (m.type === 'tile') {
    const { s, n, x, z, y } = m;
    const p = e.sm_gen(s, x / s, z / s, n, n, y);
    const ids = p ? i32(p, n * n) : new Int32Array(n * n).fill(-1);
    let heights = null;
    if (m.heights) {
      // Heights are at 1:4; sample a grid matching the tile.
      const k = s / 4, w = n;
      if (k === 1 && !e.sm_height(x / 4, z / 4, w, w)) heights = new Float32Array(e.memory.buffer, e.sm_heights(), w * w).slice();
    }
    postMessage({ type: 'tile', key: m.key, job: m.job, ids, heights }, heights ? [ids.buffer, heights.buffer] : [ids.buffer]);
    return;
  }
  if (m.type === 'structs') {
    const list = structures(m.types, m.x0, m.z0, m.x1, m.z1);
    let slime = null;
    if (m.slime) {
      const w = (m.x1 - m.x0) >> 4, h = (m.z1 - m.z0) >> 4;
      e.sm_slime(m.x0 >> 4, m.z0 >> 4, w, h);
      slime = Uint8Array.from(new Int32Array(e.memory.buffer, e.sm_out(), w * h));
    }
    postMessage({ type: 'structs', key: m.key, job: m.job, list, slime });
    return;
  }
  if (m.type === 'global') {
    const res = { type: 'global', key: m.key, job: m.job, spawn: null, strongholds: [] };
    if (e.sm_spawn()) { const a = new Int32Array(e.memory.buffer, e.sm_out(), 2); res.spawn = [a[0], a[1]]; }
    postMessage({ ...res, partial: true });
    const n = e.sm_strongholds(128);
    const a = new Int32Array(e.memory.buffer, e.sm_out(), n * 3);
    for (let i = 0; i < n; i++) res.strongholds.push([a[i * 3], a[i * 3 + 1]]);
    postMessage(res);
  }
};
