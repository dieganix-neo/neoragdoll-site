// NEO Seed Map: a full-screen Minecraft (Java Edition) seed map.
// Biomes and structure positions come from cubiomes (MIT, github.com/Cubitect/cubiomes),
// compiled to WebAssembly (seed-map.wasm) and run in a few Web Workers.
const dialog = document.getElementById('seedmap-dialog');
const openBtn = document.getElementById('seedmap-open');
const root = document.getElementById('seedmap-root');

const WASM = '/seed-map.wasm?v=1';
const VERSIONS = [ // [cubiomes id, label, chunkbase id]
  [29, '26.4 (latest)', 'java_26_4'], [28, '1.21.4', 'java_1_21_4'], [27, '1.21.2 – 1.21.3', 'java_1_21_2'], [26, '1.21 – 1.21.1', 'java_1_21'],
  [25, '1.20', 'java_1_20'], [24, '1.19.3 – 1.19.4', 'java_1_19_3'], [23, '1.19 – 1.19.2', 'java_1_19'],
  [22, '1.18', 'java_1_18'], [21, '1.17', 'java_1_17'], [20, '1.16.2 – 1.16.5', 'java_1_16'], [19, '1.16 – 1.16.1', 'java_1_16'],
  [18, '1.15', 'java_1_15'], [17, '1.14', 'java_1_14'], [16, '1.13', 'java_1_13'], [15, '1.12', 'java_1_12'],
  [14, '1.11', 'java_1_11'], [13, '1.10', 'java_1_10'], [12, '1.9', 'java_1_9'], [11, '1.8', 'java_1_8'], [10, '1.7', 'java_1_7'],
];
const DIMS = [[0, 'Overworld', 'overworld'], [-1, 'Nether', 'nether'], [1, 'End', 'end']];

// Structure types (cubiomes ids) with their own icon, colour and label.
const P = {
  house: 'M5 12 12 5l7 7v7H5zM10 19v-4h4v4',
  pyramid: 'M3 19 12 5l9 14zM9 19l3-5 3 5',
  steps: 'M4 19h16v-4h-2v-4h-3V7H9v4H6v4H4z',
  hut: 'M5 11h14l-7-6zM7 11h10v6H7zM8 17v3M16 17v3',
  igloo: 'M4 18a8 8 0 0 1 16 0zM10 18v-3a2 2 0 0 1 4 0v3',
  columns: 'M3 19h18M6 19V9M10 19V6M14 19v-7M18 19v-9',
  boat: 'M3 13h18l-3 6H6zM12 13V4l6 6h-6',
  monument: 'M3 18h18L12 6zM8 18l4-6 4 6',
  mansion: 'M3 19v-9l5-4 4 3 4-3 5 4v9zM10 19v-4h4v4M7 12h1M16 12h1',
  tower: 'M8 20V9h8v11M7 9h10V6H7zM12 6V3h4',
  portal: 'M7 20V4h10v16M10 7v10h4V7',
  city: 'M4 19v-8l4-3v11M10 19V6h4v13M16 19V9l4 2v8',
  treasure: 'M6 6l12 12M18 6 6 18',
  pick: 'M4 9q8-6 16 0M12 7 7 20',
  fortress: 'M3 19V8h3v3h3V8h6v3h3V8h3v11z',
  bastion: 'M5 4h14v9q0 5-7 8-7-3-7-8zM9 10h1M14 10h1M10 15h4',
  endcity: 'M9 21V7l3-4 3 4v14M6 12h12M7 17h10',
  brush: 'M14 4l6 6-7 7-6-6zM7 11l-4 9 9-4',
  chamber: 'M5 5h14v14H5zM5 12h14M12 5v14',
  eye: 'M2 12q10-9 20 0-10 9-20 0zM12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6',
  star: 'M12 3l2.6 6 6.4.6-4.8 4.3 1.4 6.3L12 17l-5.6 3.2 1.4-6.3L3 9.6 9.4 9z',
  slime: 'M5 5h14v14H5zM9 10h1M14 10h1M9 15h6',
  tent: 'M5 20l14-4M5 16l14 4M12 3c3 3 3 7 0 10-3-3-3-7 0-10z',
};
const TYPES = [
  { id: 5, name: 'Village', icon: P.house, color: '#c8872e', on: true },
  { id: 1, name: 'Desert temple', icon: P.pyramid, color: '#d8b54a', on: true },
  { id: 2, name: 'Jungle temple', icon: P.steps, color: '#4f9b3a', on: true },
  { id: 3, name: 'Witch hut', icon: P.hut, color: '#7b4fa8', on: true },
  { id: 4, name: 'Igloo', icon: P.igloo, color: '#7fc4e8', on: true },
  { id: 10, name: 'Pillager outpost', icon: P.tower, color: '#7a7f86', on: true },
  { id: 9, name: 'Woodland mansion', icon: P.mansion, color: '#8a5a32', on: true },
  { id: 8, name: 'Ocean monument', icon: P.monument, color: '#2fa79a', on: true },
  { id: 6, name: 'Ocean ruins', icon: P.columns, color: '#3f7fb8', on: false },
  { id: 7, name: 'Shipwreck', icon: P.boat, color: '#9a6b3f', on: false },
  { id: 14, name: 'Buried treasure', icon: P.treasure, color: '#d4a017', on: false },
  { id: 11, name: 'Ruined portal', icon: P.portal, color: '#8e44c9', on: false },
  { id: 13, name: 'Ancient city', icon: P.city, color: '#1f5f6b', on: true },
  { id: 23, name: 'Trail ruins', icon: P.brush, color: '#b0754b', on: false },
  { id: 100, name: 'Abandoned camp', icon: P.tent, color: '#a35a2a', on: true },
  { id: 24, name: 'Trial chambers', icon: P.chamber, color: '#c06a2b', on: false },
  { id: 'mineshaft', name: 'Mineshaft', icon: P.pick, color: '#8d6e4f', on: false, region: 16 },
  { id: 'stronghold', name: 'Stronghold', icon: P.eye, color: '#3d9a55', on: true, dim: 0 },
  { id: 'spawn', name: 'World spawn', icon: P.star, color: '#e23b3b', on: true, dim: 0 },
  { id: 'slime', name: 'Slime chunks', icon: P.slime, color: '#5fbf4a', on: false, dim: 0 },
  { id: 18, name: 'Nether fortress', icon: P.fortress, color: '#8a2f2f', on: true },
  { id: 19, name: 'Bastion remnant', icon: P.bastion, color: '#3b3b44', on: true },
  { id: 12, name: 'Ruined portal', icon: P.portal, color: '#8e44c9', on: true, key: 'portal-n' },
  { id: 20, name: 'End city', icon: P.endcity, color: '#b48fd6', on: true },
];
for (const t of TYPES) { t.key ||= String(t.id); t.path = new Path2D(t.icon); }

const S = {
  seedText: '', seed: 0n, mc: 28, dim: 0, y: 320, large: false,
  terrain: true, grid: false, highlight: -1,
  cx: 0, cz: 0, bpp: 2,            // view centre (blocks) and blocks per CSS pixel
  on: Object.fromEntries(TYPES.map(t => [t.key, t.on])),
};
let names = [], colors = new Uint8Array(768), regions = {};
let workers = [], gworker = null, gBusy = false, idle = [], queue = new Map(), gen = 0, infoKey = '';
const tiles = new Map(), stiles = new Map();
let globalData = { spawn: null, strongholds: [] };
let canvas, ctx, W = 0, H = 0, dpr = 1, raf = 0, ui = {}, hits = [], selected = null;

// ---------- seeds ----------
function javaHash(s) { let h = 0; for (const c of s) { for (let i = 0; i < c.length; i++) h = (Math.imul(31, h) + c.charCodeAt(i)) | 0; } return h; }
function parseSeed(text) {
  const t = text.trim();
  if (!t) return 0n;
  if (/^[-+]?\d+$/.test(t)) {
    const v = BigInt(t);
    if (v >= -(2n ** 63n) && v < 2n ** 63n) return BigInt.asUintN(64, v);
  }
  return BigInt.asUintN(64, BigInt(javaHash(t)));
}
const signed = s => BigInt.asIntN(64, s).toString();
function randomSeed() {
  const a = crypto.getRandomValues(new Uint32Array(2));
  return BigInt.asIntN(64, (BigInt(a[0]) << 32n) | BigInt(a[1])).toString();
}

// ---------- workers ----------
function startWorkers() {
  const n = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 1));
  let loaded = 0;
  return new Promise(resolve => {
    for (let i = 0; i <= n; i++) {
      const w = makeWorker(() => { if (++loaded === n + 1) resolve(); });
      if (i === n) gworker = w; else workers.push(w);   // the last one only finds strongholds and spawn
    }
  });
}
function makeWorker(onLoaded) {
  const w = new Worker('/seed-map-worker.js?v=20261229023327');
  w.onmessage = ({ data }) => onWorker(w, data, onLoaded);
  w.postMessage({ type: 'load', url: WASM });
  return w;
}
function onWorker(w, m, loadedCb) {
  if (m.type === 'loaded') { loadedCb(); return; }
  if (m.type === 'info') {
    if (m.key !== infoKey) return;
    names = m.names; colors = m.colors; regions = m.regions;
    for (const t of tiles.values()) t.canvas = null;
    buildPanelLists();
    draw();
    return;
  }
  if (m.type === 'global') {
    if (!m.partial && w === gworker) gBusy = false;
    if (m.key !== worldKey()) return;
    globalData = { spawn: m.spawn, strongholds: m.strongholds };
    draw();
    return;
  }
  free(w);
  if (m.type === 'tile') {
    const t = tiles.get(m.key);
    if (t && t.job === m.job) { t.ids = m.ids; t.heights = m.heights; t.canvas = null; t.state = 2; }
  } else if (m.type === 'structs') {
    const t = stiles.get(m.key);
    if (t && t.job === m.job) { t.list = m.list; t.slime = m.slime; t.state = 2; }
  }
  draw();
}
function free(w) { idle.push(w); pump(); }
function worldKey() { return `${S.seed}|${S.mc}|${S.dim}|${S.large}`; }

let ready = false;
function applyWorld() {
  if (!ready) { saveState(); return; }   // start() applies the world once the generator has loaded
  gen++;
  tiles.clear(); stiles.clear(); queue.clear();
  globalData = { spawn: null, strongholds: [] };
  selected = null;
  const lo = Number(S.seed & 0xffffffffn) >>> 0, hi = Number(S.seed >> 32n) >>> 0;
  infoKey = worldKey();
  workers.forEach((w, i) => w.postMessage({ type: 'init', mc: S.mc, dim: S.dim, lo, hi, large: S.large, wantInfo: i === 0, key: infoKey }));
  // The stronghold search takes a moment, so it runs on a worker of its own,
  // which is replaced if the world changes while it is still searching.
  if (gBusy) { gworker.terminate(); gworker = makeWorker(() => {}); gBusy = false; }
  if (S.dim === 0) {
    gworker.postMessage({ type: 'init', mc: S.mc, dim: S.dim, lo, hi, large: S.large, key: infoKey });
    gworker.postMessage({ type: 'global', key: worldKey(), job: gen });
    gBusy = true;
  }
  saveState();
  draw();
}

// ---------- tiles ----------
const TILE = 256;                 // samples per side, at most
function levelFor(bpp) { return Math.max(-2, Math.min(S.dim === 1 ? 6 : 8, Math.floor(Math.log2(bpp * dpr) + 0.25))); }
function tileSpec(L) {
  const blocks = TILE * 2 ** L;   // blocks per tile side (at L=0 one block per tile pixel)
  let s = L <= 2 ? 4 : L <= 4 ? 16 : L <= 6 ? 64 : 256;
  if (S.dim === 1 && s > 64) s = 64;
  if (S.mc < 22 && S.dim === 0 && L <= 2) s = 4;
  return { blocks, s, n: blocks / s };
}
function hasHeights() { return S.terrain && ((S.dim === 0 && S.mc >= 22) || S.dim === 1); }

function want(key, spec) { queue.set(key, spec); }
function pump() {
  while (idle.length && queue.size) {
    // Closest to the centre of the view first.
    let best = null, bd = Infinity;
    for (const [k, q] of queue) {
      const d = (q.mx - S.cx) ** 2 + (q.mz - S.cz) ** 2 + (q.kind === 'structs' ? 1e3 : 0);
      if (d < bd) { bd = d; best = k; }
    }
    const q = queue.get(best); queue.delete(best);
    const w = idle.shift();
    if (q.kind === 'tile') {
      const t = tiles.get(best); if (!t) { idle.push(w); continue; }
      t.state = 1; t.job = gen;
      w.postMessage({ type: 'tile', key: best, job: gen, s: q.s, n: q.n, x: q.x, z: q.z, y: S.y >> 2, heights: q.heights });
    } else {
      const t = stiles.get(best); if (!t) { idle.push(w); continue; }
      t.state = 1; t.job = gen;
      w.postMessage({ type: 'structs', key: best, job: gen, types: q.types, slime: q.slime, x0: q.x, z0: q.z, x1: q.x + q.size, z1: q.z + q.size });
    }
  }
}

function tileCanvas(t) {
  if (t.canvas) return t.canvas;
  const n = t.n, c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d'), img = g.createImageData(n, n), d = img.data;
  const hl = S.highlight, h = t.heights;
  for (let i = 0; i < n * n; i++) {
    const id = t.ids[i];
    let r = 0, gg = 0, b = 0;
    if (id >= 0 && id < 256) { r = colors[id * 3]; gg = colors[id * 3 + 1]; b = colors[id * 3 + 2]; }
    if (h) {
      // Simple hillshade from the approximate surface height (light from the north-west).
      const x = i % n, z = (i / n) | 0;
      const hx = h[i] - h[z * n + Math.max(0, x - 1)], hz = h[i] - h[Math.max(0, z - 1) * n + x];
      let k = 1 + (hx + hz) * 0.06;
      k *= 0.82 + Math.max(-0.15, Math.min(0.28, (h[i] - 64) / 400));
      k = Math.max(0.55, Math.min(1.35, k));
      r *= k; gg *= k; b *= k;
    }
    if (hl >= 0 && id !== hl) { const m = (r + gg + b) / 3; r = m * 0.38; gg = m * 0.38; b = m * 0.42; }
    d[i * 4] = r; d[i * 4 + 1] = gg; d[i * 4 + 2] = b; d[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return (t.canvas = c);
}

function visibleTiles(L) {
  const { blocks } = tileSpec(L);
  const x0 = S.cx - (W / 2) * S.bpp, x1 = S.cx + (W / 2) * S.bpp;
  const z0 = S.cz - (H / 2) * S.bpp, z1 = S.cz + (H / 2) * S.bpp;
  const out = [];
  for (let tz = Math.floor(z0 / blocks); tz * blocks < z1; tz++)
    for (let tx = Math.floor(x0 / blocks); tx * blocks < x1; tx++) out.push([tx, tz]);
  return out;
}

const toScreen = (x, z) => [(x - S.cx) / S.bpp + W / 2, (z - S.cz) / S.bpp + H / 2];
const toWorld = (px, py) => [S.cx + (px - W / 2) * S.bpp, S.cz + (py - H / 2) * S.bpp];

function structTypesHere() {
  return TYPES.filter(t => S.on[t.key] && (t.dim === undefined || t.dim === S.dim) && typeof t.id === 'number' ? regions[t.id] > 0 : false);
}

function draw() { if (!raf) raf = requestAnimationFrame(frame); }
function frame() {
  raf = 0;
  if (!ctx || !dialog.open) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#05070b';
  ctx.fillRect(0, 0, W, H);
  if (!names.length) { pump(); return; }
  const L = levelFor(S.bpp);
  const heights = hasHeights();
  // Coarser levels first as a placeholder while the sharp tiles load.
  for (let l = Math.min(L + 3, 8); l >= L; l--) {
    const spec = tileSpec(l);
    for (const [tx, tz] of visibleTiles(l)) {
      const key = `${l},${tx},${tz}`;
      let t = tiles.get(key);
      if (!t && l === L) {
        t = { n: spec.n, state: 0 };
        tiles.set(key, t);
      }
      if (t && l === L && t.state === 0) {
        const x = tx * spec.blocks, z = tz * spec.blocks;
        want(key, { kind: 'tile', s: spec.s, n: spec.n, x, z, mx: x + spec.blocks / 2, mz: z + spec.blocks / 2, heights: heights && spec.s === 4 });
      }
      if (t && t.state === 2) {
        t.used = performance.now();
        const [sx, sy] = toScreen(tx * spec.blocks, tz * spec.blocks);
        const size = spec.blocks / S.bpp;
        ctx.drawImage(tileCanvas(t), Math.floor(sx), Math.floor(sy), Math.ceil(size + (sx % 1)) + 0.5, Math.ceil(size + (sy % 1)) + 0.5);
      }
    }
  }
  // Drop tiles from the queue that are no longer on screen.
  const vis = new Set(visibleTiles(L).map(([tx, tz]) => `${L},${tx},${tz}`));
  for (const [k, q] of queue) if (q.kind === 'tile' && !vis.has(k)) { queue.delete(k); const t = tiles.get(k); if (t && t.state === 0) tiles.delete(k); }
  prune(tiles, 900);

  drawGrid();
  hits = [];
  drawStructures();
  drawCrosshair();
  pump();
}

function prune(map, max) {
  if (map.size <= max) return;
  const arr = [...map].filter(([, t]) => t.state === 2).sort((a, b) => (a[1].used || 0) - (b[1].used || 0));
  for (let i = 0; i < map.size - max && i < arr.length; i++) map.delete(arr[i][0]);
}

function drawGrid() {
  if (!S.grid) return;
  const step = S.bpp <= 1 ? 16 : S.bpp <= 16 ? 512 : 8192;
  ctx.strokeStyle = step === 16 ? '#ffffff26' : '#ffffff40';
  ctx.lineWidth = 1;
  ctx.beginPath();
  const [x0, z0] = toWorld(0, 0), [x1, z1] = toWorld(W, H);
  for (let x = Math.floor(x0 / step) * step; x <= x1; x += step) { const sx = Math.round(toScreen(x, 0)[0]) + 0.5; ctx.moveTo(sx, 0); ctx.lineTo(sx, H); }
  for (let z = Math.floor(z0 / step) * step; z <= z1; z += step) { const sy = Math.round(toScreen(0, z)[1]) + 0.5; ctx.moveTo(0, sy); ctx.lineTo(W, sy); }
  ctx.stroke();
  if (step === 512 && S.bpp <= 6) {
    ctx.fillStyle = '#ffffffa0'; ctx.font = `${S.bpp <= 3 ? 16 : 8}px "NEO Pixel 8",monospace`;
    for (let x = Math.floor(x0 / step) * step; x <= x1; x += step)
      for (let z = Math.floor(z0 / step) * step; z <= z1; z += step) { const [sx, sy] = toScreen(x, z); ctx.fillText(`${x}, ${z}`, sx + 4, sy + (S.bpp <= 3 ? 18 : 11)); }
  }
}

function icon(t, sx, sy, size, extra) {
  const r = size / 2;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = t.color; ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = '#0b0d12'; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r - 1.6, 0, Math.PI * 2); ctx.strokeStyle = '#ffffff55'; ctx.lineWidth = 1; ctx.stroke();
  const k = (size * 0.62) / 24;
  ctx.scale(k, k); ctx.translate(-12, -12);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.2 / k * (size / 24); ctx.lineWidth = 2.1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.stroke(t.path);
  ctx.restore();
  if (extra) { // End ship marker
    ctx.beginPath(); ctx.arc(sx + r * 0.75, sy - r * 0.75, 4, 0, Math.PI * 2); ctx.fillStyle = '#ffd84a'; ctx.fill(); ctx.strokeStyle = '#0b0d12'; ctx.stroke();
  }
}

function drawStructures() {
  const list = [];
  const viewSize = Math.max(W, H) * S.bpp;
  const size = S.bpp > 8 ? 20 : 24;
  for (const t of TYPES) {
    if (!S.on[t.key] || (t.dim !== undefined && t.dim !== S.dim)) continue;
    if (t.id === 'spawn') { if (globalData.spawn) list.push([t, ...globalData.spawn, 0]); continue; }
    if (t.id === 'stronghold') { for (const p of globalData.strongholds) list.push([t, p[0], p[1], 0]); continue; }
    const region = t.id === 'slime' || t.id === 'mineshaft' ? 16 : regions[t.id];
    if (!region) continue;
    if (region / S.bpp < (t.id === 'slime' ? 3 : 26)) continue;          // too dense to show at this zoom
    const tileBlocks = 2 ** Math.ceil(Math.log2(Math.max(256, region * 8)));
    const x0 = S.cx - (W / 2) * S.bpp, z0 = S.cz - (H / 2) * S.bpp;
    for (let tz = Math.floor(z0 / tileBlocks); tz * tileBlocks < z0 + H * S.bpp; tz++)
      for (let tx = Math.floor(x0 / tileBlocks); tx * tileBlocks < x0 + W * S.bpp; tx++) {
        const key = `${t.key}|${tileBlocks}|${tx},${tz}`;
        let st = stiles.get(key);
        if (!st) {
          st = { state: 0 };
          stiles.set(key, st);
        }
        if (st.state === 0) {
          const x = tx * tileBlocks, z = tz * tileBlocks;
          want(key, { kind: 'structs', types: t.id === 'slime' ? [] : [t.id], slime: t.id === 'slime', x, z, size: tileBlocks, mx: x + tileBlocks / 2, mz: z + tileBlocks / 2 });
        }
        st.used = performance.now();
        if (st.state !== 2) continue;
        if (st.slime) drawSlime(st.slime, tx * tileBlocks, tz * tileBlocks, tileBlocks, t.color);
        for (const s of st.list) list.push([t, s[1], s[2], s[3]]);
      }
    void viewSize;
  }
  prune(stiles, 1500);
  for (const [t, x, z, extra] of list) {
    // Structures report the chunk's corner; centre the icon on the chunk.
    const bx = t.id === 'spawn' ? x : x + 8, bz = t.id === 'spawn' ? z : z + 8;
    const [sx, sy] = toScreen(bx, bz);
    if (sx < -30 || sy < -30 || sx > W + 30 || sy > H + 30) continue;
    const big = selected && selected.t === t && selected.x === bx && selected.z === bz;
    icon(t, sx, sy, big ? size + 8 : size, extra);
    hits.push({ t, x: bx, z: bz, sx, sy, r: size / 2 + 3, extra });
  }
}

function drawSlime(bits, x0, z0, size, color) {
  const w = size >> 4, px = 16 / S.bpp;
  ctx.fillStyle = color + '88';
  ctx.strokeStyle = color;
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
    if (!bits[j * w + i]) continue;
    const [sx, sy] = toScreen(x0 + i * 16, z0 + j * 16);
    if (sx < -px || sy < -px || sx > W || sy > H) continue;
    ctx.fillRect(sx, sy, px, px);
  }
}

function drawCrosshair() {
  if (!selected) return;
  const [sx, sy] = toScreen(selected.x, selected.z);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(sx, sy, 18, 0, Math.PI * 2); ctx.stroke();
}

// ---------- UI ----------
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null) el.append(k);
  return el;
};
const svgIcon = (path, color) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.classList.add('sm-ico');
  s.style.background = color;
  s.innerHTML = `<path d="${path}" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;
  return s;
};

function buildUI() {
  const seedIn = h('input', { id: 'sm-seed', type: 'text', inputmode: 'text', autocomplete: 'off', spellcheck: 'false', placeholder: 'Seed, e.g. 1234 or a word' });
  const dice = h('button', { type: 'button', class: 'sm-iconbtn quiet', 'aria-label': 'Random seed', title: 'Random seed' });
  dice.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="15" cy="9" r="1.2" fill="currentColor"/><circle cx="9" cy="15" r="1.2" fill="currentColor"/></svg>';
  const ver = h('select', { id: 'sm-version' }, VERSIONS.map(([id, label]) => h('option', { value: id }, 'Java ' + label)));
  const dims = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Dimension' },
    DIMS.map(([id, label]) => h('button', { type: 'button', role: 'radio', 'data-dim': id }, label)));
  const yIn = h('input', { id: 'sm-y', type: 'range', min: -64, max: 320, step: 4 });
  const yOut = h('output', { for: 'sm-y' });
  const large = h('input', { type: 'checkbox', id: 'sm-large' });
  const terrain = h('input', { type: 'checkbox', id: 'sm-terrain' });
  const grid = h('input', { type: 'checkbox', id: 'sm-grid' });
  const hl = h('select', { id: 'sm-highlight' });
  const structList = h('div', { class: 'sm-structs' });
  const gx = h('input', { type: 'number', inputmode: 'numeric', placeholder: 'X', 'aria-label': 'X coordinate' });
  const gz = h('input', { type: 'number', inputmode: 'numeric', placeholder: 'Z', 'aria-label': 'Z coordinate' });
  const goForm = h('form', { class: 'sm-go', onsubmit: ev => { ev.preventDefault(); const x = +gx.value, z = +gz.value; if (Number.isFinite(x) && Number.isFinite(z)) { S.cx = x; S.cz = z; if (S.bpp > 4) S.bpp = 1; selected = { x, z }; saveState(); draw(); closePanelOnPhone(); } } },
    gx, gz, h('button', { type: 'submit', class: 'go' }, 'Go'));
  const cb = h('a', { class: 'sm-cb', target: '_blank', rel: 'noopener' }, 'Open this seed on Chunkbase ↗');

  const group = (c, title, ...inside) => h('section', { class: 'panel', 'data-c': c }, h('h3', {}, title), ...inside);
  const panel = h('aside', { class: 'sm-panel', id: 'sm-panel' },
    h('section', { class: 'panel trim turf' }, h('h3', {}, 'World'),
      h('label', { class: 'sm-label', for: 'sm-seed' }, 'Seed'),
      h('div', { class: 'sm-row' }, seedIn, dice),
      h('label', { class: 'sm-label', for: 'sm-version' }, 'Edition and version'), ver,
      dims,
      h('label', { class: 'sm-check' }, large, 'Large biomes')),
    group('blue', 'Map',
      h('div', { class: 'sm-ywrap', id: 'sm-ywrap' }, h('label', { class: 'sm-label', for: 'sm-y' }, 'Height (Y) ', yOut), yIn),
      h('label', { class: 'sm-check' }, terrain, 'Terrain shading'),
      h('label', { class: 'sm-check' }, grid, 'Grid and coordinates'),
      h('label', { class: 'sm-label', for: 'sm-highlight' }, 'Highlight a biome'), hl),
    group('gold', 'Structures',
      h('div', { class: 'sm-row' }, h('button', { type: 'button', class: 'quiet', onclick: () => setAll(true) }, 'All'), h('button', { type: 'button', class: 'quiet', onclick: () => setAll(false) }, 'None')),
      structList),
    group('cyan', 'Go to', goForm, cb),
    h('p', { class: 'sm-credit' }, 'Java Edition world generation from cubiomes (MIT), with 26.4 biomes and structure rules taken from the official 26.4 game files. Structure spots are where the game tries to place them; a few may not generate because of terrain.'),
  );

  canvas = h('canvas', { class: 'sm-canvas', 'aria-label': 'Seed map. Drag to move, pinch or scroll to zoom.' });
  const info = h('div', { class: 'sm-info', role: 'status' });
  const pop = h('div', { class: 'sm-pop', hidden: true });
  const zoom = h('div', { class: 'sm-zoom' },
    h('button', { type: 'button', 'aria-label': 'Zoom in', onclick: () => zoomBy(0.5) }, '+'),
    h('button', { type: 'button', 'aria-label': 'Zoom out', onclick: () => zoomBy(2) }, '−'),
    h('button', { type: 'button', 'aria-label': 'Back to spawn', title: 'Back to 0, 0', onclick: () => { S.cx = 0; S.cz = 0; saveState(); draw(); } }, '⌂'));
  const toggle = h('button', { type: 'button', class: 'sm-toggle', 'aria-controls': 'sm-panel', 'aria-expanded': 'false' }, 'Settings');
  const loading = h('div', { class: 'sm-loading' }, 'Loading world generator…');
  const stage = h('div', { class: 'sm-stage' }, canvas, info, pop, zoom, toggle, loading);
  root.append(h('div', { class: 'sm-app' }, panel, stage));
  ctx = canvas.getContext('2d');
  ui = { seedIn, ver, dims, yIn, yOut, large, terrain, grid, hl, structList, info, pop, cb, panel, toggle, loading, stage };

  // Events
  const setSeed = () => { S.seedText = seedIn.value.trim() || '0'; S.seed = parseSeed(S.seedText); applyWorld(); updateCb(); };
  seedIn.addEventListener('change', setSeed);
  seedIn.addEventListener('keydown', ev => { if (ev.key === 'Enter') { seedIn.blur(); setSeed(); } });
  dice.addEventListener('click', () => { seedIn.value = randomSeed(); setSeed(); });
  ver.addEventListener('change', () => { S.mc = +ver.value; syncControls(); applyWorld(); updateCb(); });
  dims.addEventListener('click', ev => {
    const b = ev.target.closest('[data-dim]'); if (!b) return;
    const d = +b.dataset.dim; if (d === S.dim) return;
    // Nether coordinates are 1/8 of the Overworld's.
    if (S.dim === 0 && d === -1) { S.cx /= 8; S.cz /= 8; } else if (S.dim === -1 && d === 0) { S.cx *= 8; S.cz *= 8; }
    S.dim = d; syncControls(); applyWorld(); updateCb();
  });
  yIn.addEventListener('input', () => { S.y = +yIn.value; yOut.textContent = S.y >= 320 ? 'Surface' : S.y; });
  yIn.addEventListener('change', () => { applyTilesOnly(); });
  large.addEventListener('change', () => { S.large = large.checked; applyWorld(); });
  terrain.addEventListener('change', () => { S.terrain = terrain.checked; applyTilesOnly(); });
  grid.addEventListener('change', () => { S.grid = grid.checked; saveState(); draw(); });
  hl.addEventListener('change', () => { S.highlight = +hl.value; for (const t of tiles.values()) t.canvas = null; draw(); });
  toggle.addEventListener('click', () => {
    const open = !root.classList.contains('sm-panel-open');
    root.classList.toggle('sm-panel-open', open);
    toggle.setAttribute('aria-expanded', open);
    toggle.textContent = open ? 'Map' : 'Settings';
  });

  bindMap();
  new ResizeObserver(resize).observe(ui.stage);
}

function closePanelOnPhone() {
  if (root.classList.contains('sm-panel-open')) ui.toggle.click();
}
function applyTilesOnly() { gen++; tiles.clear(); for (const [k, q] of queue) if (q.kind === 'tile') queue.delete(k); saveState(); draw(); }
function setAll(v) { for (const t of TYPES) S.on[t.key] = v; buildPanelLists(); saveState(); draw(); }

function syncControls() {
  root.dataset.dim = S.dim;   // the colours follow the dimension
  ui.seedIn.value = S.seedText;
  ui.ver.value = S.mc;
  for (const b of ui.dims.children) b.setAttribute('aria-checked', String(+b.dataset.dim === S.dim));
  ui.yIn.value = S.y; ui.yOut.textContent = S.y >= 320 ? 'Surface' : S.y;
  document.getElementById('sm-ywrap').hidden = !(S.dim === 0 && S.mc >= 22);
  ui.large.checked = S.large; ui.large.disabled = S.dim !== 0;
  ui.terrain.checked = S.terrain; ui.terrain.disabled = !((S.dim === 0 && S.mc >= 22) || S.dim === 1);
  ui.grid.checked = S.grid;
}

function prettyBiome(id) {
  const n = names[id];
  if (!n) return 'Unknown';
  return n.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
}

function buildPanelLists() {
  // Biome highlight list: only biomes that exist in this dimension/version.
  const ids = [];
  const nether = [8, 170, 171, 172, 173], end = [9, 40, 41, 42, 43];
  for (let i = 0; i < 256; i++) {
    if (!names[i] || i === 127) continue;
    const isN = nether.includes(i), isE = end.includes(i);
    if (S.dim === -1 ? !isN : S.dim === 1 ? !isE : (isN || isE)) continue;
    ids.push(i);
  }
  ids.sort((a, b) => prettyBiome(a).localeCompare(prettyBiome(b)));
  if (S.highlight >= 0 && !ids.includes(S.highlight)) S.highlight = -1;
  ui.hl.replaceChildren(h('option', { value: -1 }, 'None'), ...ids.map(i => h('option', { value: i }, prettyBiome(i))));
  ui.hl.value = S.highlight;

  ui.structList.replaceChildren();
  for (const t of TYPES) {
    if (t.dim !== undefined && t.dim !== S.dim) continue;
    if (typeof t.id === 'number' && !regions[t.id]) continue;
    if (t.id === 'mineshaft' && S.dim !== 0) continue;
    const cb = h('input', { type: 'checkbox' });
    cb.checked = !!S.on[t.key];
    cb.addEventListener('change', () => { S.on[t.key] = cb.checked; saveState(); draw(); });
    ui.structList.append(h('label', { class: 'sm-check sm-st' }, cb, svgIcon(t.icon, t.color), t.name));
  }
}

function updateCb() {
  const v = VERSIONS.find(v => v[0] === S.mc) || VERSIONS[0];
  const d = DIMS.find(d => d[0] === S.dim)[2];
  ui.cb.href = `https://www.chunkbase.com/apps/seed-map#seed=${encodeURIComponent(signed(S.seed))}&platform=${v[2]}${S.large ? '_lb' : ''}&dimension=${d}&x=${Math.round(S.cx)}&z=${Math.round(S.cz)}&zoom=0`;
}

function resize() {
  const r = ui.stage.getBoundingClientRect();
  dpr = Math.min(2, window.devicePixelRatio || 1);
  W = r.width; H = r.height;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  draw();
}

function zoomBy(f, px = W / 2, py = H / 2) {
  const [wx, wz] = toWorld(px, py);
  S.bpp = Math.max(0.125, Math.min(S.dim === 1 ? 64 : 256, S.bpp * f));
  S.cx = wx - (px - W / 2) * S.bpp; S.cz = wz - (py - H / 2) * S.bpp;
  saveStateSoon(); draw();
}

function biomeAt(x, z) {
  const L = levelFor(S.bpp);
  for (let l = L; l <= Math.min(L + 3, 8); l++) {
    const spec = tileSpec(l);
    const tx = Math.floor(x / spec.blocks), tz = Math.floor(z / spec.blocks);
    const t = tiles.get(`${l},${tx},${tz}`);
    if (!t || t.state !== 2) continue;
    const i = Math.floor((x - tx * spec.blocks) / spec.s), j = Math.floor((z - tz * spec.blocks) / spec.s);
    return t.ids[j * t.n + i];
  }
  return -1;
}

function showInfo(px, py) {
  const [x, z] = toWorld(px, py);
  const bx = Math.floor(x), bz = Math.floor(z);
  const id = biomeAt(x, z);
  let txt = `X ${bx}  Z ${bz}`;
  if (id >= 0) txt += `  ·  ${prettyBiome(id)}`;
  if (S.dim === 0) txt += `  ·  Nether ${Math.floor(bx / 8)}, ${Math.floor(bz / 8)}`;
  else if (S.dim === -1) txt += `  ·  Overworld ${bx * 8}, ${bz * 8}`;
  ui.info.textContent = txt;
}

function hitAt(px, py) {
  let best = null, bd = Infinity;
  for (const h of hits) { const d = Math.hypot(h.sx - px, h.sy - py); if (d < h.r + 4 && d < bd) { bd = d; best = h; } }
  return best;
}

function showPop(hit) {
  const p = ui.pop;
  if (!hit) { p.hidden = true; selected = null; draw(); return; }
  selected = { t: hit.t, x: hit.x, z: hit.z };
  const tp = `/tp @s ${hit.x} ~ ${hit.z}`;
  const dist = Math.round(Math.hypot(hit.x, hit.z));
  p.replaceChildren(
    h('strong', {}, hit.t.name + (hit.extra ? ' (with ship)' : '')),
    h('span', {}, `X ${hit.x}, Z ${hit.z}`),
    h('span', { class: 'sm-muted' }, `${dist.toLocaleString()} blocks from 0, 0`),
    h('button', { type: 'button', onclick: async ev => { try { await navigator.clipboard.writeText(tp); ev.target.textContent = 'Copied!'; } catch { ev.target.textContent = tp; } } }, 'Copy /tp command'),
  );
  p.hidden = false;
  const left = Math.min(W - 230, Math.max(8, hit.sx + 18)), top = Math.min(H - 130, Math.max(8, hit.sy - 20));
  p.style.left = left + 'px'; p.style.top = top + 'px';
  draw();
}

function bindMap() {
  const pts = new Map();
  let last = null, pinch = null, moved = 0, downAt = 0;
  canvas.addEventListener('pointerdown', ev => {
    canvas.setPointerCapture(ev.pointerId);
    pts.set(ev.pointerId, [ev.offsetX, ev.offsetY]);
    moved = 0; downAt = performance.now();
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), bpp: S.bpp, mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2, world: toWorld((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) };
    }
    last = [ev.offsetX, ev.offsetY];
  });
  canvas.addEventListener('pointermove', ev => {
    if (!pts.has(ev.pointerId)) { if (ev.pointerType === 'mouse') { showInfo(ev.offsetX, ev.offsetY); canvas.style.cursor = hitAt(ev.offsetX, ev.offsetY) ? 'pointer' : 'grab'; } return; }
    pts.set(ev.pointerId, [ev.offsetX, ev.offsetY]);
    if (pts.size >= 2 && pinch) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      S.bpp = Math.max(0.125, Math.min(256, pinch.bpp * pinch.d / Math.max(1, d)));
      S.cx = pinch.world[0] - (mx - W / 2) * S.bpp; S.cz = pinch.world[1] - (my - H / 2) * S.bpp;
      moved += 10;
    } else if (last) {
      const dx = ev.offsetX - last[0], dy = ev.offsetY - last[1];
      moved += Math.abs(dx) + Math.abs(dy);
      S.cx -= dx * S.bpp; S.cz -= dy * S.bpp;
      last = [ev.offsetX, ev.offsetY];
      canvas.style.cursor = 'grabbing';
    }
    showInfo(ev.offsetX, ev.offsetY);
    draw();
  });
  const up = ev => {
    if (!pts.has(ev.pointerId)) return;
    pts.delete(ev.pointerId);
    if (pts.size < 2) pinch = null;
    if (pts.size === 1) last = [...pts.values()][0];
    else last = null;
    if (pts.size === 0) {
      canvas.style.cursor = 'grab';
      if (moved < 6 && performance.now() - downAt < 500) { showPop(hitAt(ev.offsetX, ev.offsetY)); showInfo(ev.offsetX, ev.offsetY); }
      saveState(); updateCb();
    }
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', ev => {
    ev.preventDefault();
    const f = Math.exp((ev.ctrlKey ? ev.deltaY * 2 : ev.deltaY) * 0.0022);
    zoomBy(f, ev.offsetX, ev.offsetY);
    showInfo(ev.offsetX, ev.offsetY);
  }, { passive: false });
  canvas.addEventListener('dblclick', ev => zoomBy(0.5, ev.offsetX, ev.offsetY));
  // Safari trackpad pinch
  let gs = 1;
  canvas.addEventListener('gesturestart', ev => { ev.preventDefault(); gs = 1; });
  canvas.addEventListener('gesturechange', ev => { ev.preventDefault(); zoomBy(gs / ev.scale, W / 2, H / 2); gs = ev.scale; });
  dialog.addEventListener('keydown', ev => {
    if (ev.target.closest('input,select,textarea')) return;
    const step = 80 * S.bpp;
    const k = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[ev.key];
    if (k) { ev.preventDefault(); S.cx += k[0]; S.cz += k[1]; draw(); }
    else if (ev.key === '+' || ev.key === '=') zoomBy(0.5);
    else if (ev.key === '-') zoomBy(2);
  });
}

// ---------- state in the address bar (shareable) ----------
let saveT = 0;
function saveStateSoon() { clearTimeout(saveT); saveT = setTimeout(saveState, 300); }
function saveState() {
  if (!location.pathname.startsWith('/tools/seed-map')) return;
  const p = new URLSearchParams();
  p.set('seed', S.seedText);
  if (S.mc !== VERSIONS[0][0]) p.set('v', S.mc);
  if (S.dim) p.set('dim', S.dim);
  if (S.large) p.set('large', 1);
  if (S.y !== 320) p.set('y', S.y);
  p.set('x', Math.round(S.cx)); p.set('z', Math.round(S.cz)); p.set('zoom', +S.bpp.toFixed(3));
  history.replaceState(history.state, '', `/tools/seed-map?${p}`);
  try { localStorage.setItem('neo-seedmap', JSON.stringify({ seed: S.seedText, on: S.on, terrain: S.terrain, grid: S.grid })); } catch {}
}
function loadState() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('neo-seedmap') || '{}'); } catch {}
  const p = new URLSearchParams(location.pathname.startsWith('/tools/seed-map') ? location.search : '');
  S.seedText = p.get('seed') || saved.seed || randomSeed();
  S.seed = parseSeed(S.seedText);
  const v = +(p.get('v') || VERSIONS[0][0]);
  S.mc = VERSIONS.some(x => x[0] === v) ? v : VERSIONS[0][0];
  S.dim = [0, -1, 1].includes(+p.get('dim')) ? +p.get('dim') : 0;
  S.large = p.get('large') === '1';
  S.y = p.has('y') ? Math.max(-64, Math.min(320, +p.get('y') || 0)) : 320;
  S.cx = +p.get('x') || 0; S.cz = +p.get('z') || 0;
  S.bpp = Math.max(0.125, Math.min(256, +p.get('zoom') || 2));
  if (saved.on) Object.assign(S.on, saved.on);
  if (typeof saved.terrain === 'boolean') S.terrain = saved.terrain;
  if (typeof saved.grid === 'boolean') S.grid = saved.grid;
}

// ---------- start ----------
let started = null;
async function start() {
  if (started) return started;
  started = (async () => {
    loadState();
    buildUI();
    syncControls();
    resize();
    await startWorkers();
    idle = [...workers];
    ready = true;
    ui.loading.remove();
    applyWorld();
    updateCb();
  })();
  return started;
}

openBtn.addEventListener('click', () => {
  if (!dialog.open) dialog.showModal();
  start().then(() => { resize(); saveState(); });
});
dialog.addEventListener('close', () => { selected = null; if (ui.pop) ui.pop.hidden = true; });
