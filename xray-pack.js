// Xray Pack Maker: pick blocks, and get a Minecraft resource pack that shows
// just those blocks through walls. The zip is made here in the browser.
// The blocks, pictures and shaders come from /xray/, made by xray-src/build.py.
// Links can carry a choice (?blocks=diamond_ore,chest).
const dialog = document.getElementById('xray-dialog');
const root = document.getElementById('xray-root');
const openBtn = document.getElementById('xray-open');
const SAVE = 'neo-xray';

// Quick picks: [name, ids]
const QUICK = [
  ['Diamonds', ['diamond_ore', 'deepslate_diamond_ore']],
  ['Ancient debris', ['ancient_debris']],
  ['All ores', ['coal_ore', 'deepslate_coal_ore', 'iron_ore', 'deepslate_iron_ore', 'copper_ore', 'deepslate_copper_ore', 'gold_ore', 'deepslate_gold_ore', 'redstone_ore', 'deepslate_redstone_ore', 'lapis_ore', 'deepslate_lapis_ore', 'emerald_ore', 'deepslate_emerald_ore', 'diamond_ore', 'deepslate_diamond_ore', 'nether_gold_ore', 'nether_quartz_ore', 'ancient_debris']],
  ['Chests', ['chest', 'trapped_chest', 'ender_chest', 'barrel', 'copper_chest']],
  ['Spawners and vaults', ['spawner', 'trial_spawner', 'vault', 'ominous_vault']],
  ['Full beehives', ['full_beehive', 'full_bee_nest']],
  ['Amethyst', ['budding_amethyst', 'amethyst_cluster']],
];
// Blocks the world is made of. Highlighting them draws every hidden one too.
const EVERYWHERE = new Set(['stone', 'deepslate', 'dirt', 'grass_block', 'netherrack', 'end_stone', 'sand', 'red_sand', 'sandstone', 'red_sandstone', 'gravel', 'tuff', 'granite', 'diorite', 'andesite', 'basalt', 'smooth_basalt', 'blackstone', 'bedrock', 'terracotta', 'snow_block', 'packed_ice', 'ice', 'soul_sand', 'soul_soil', 'oak_leaves', 'spruce_leaves', 'birch_leaves', 'jungle_leaves', 'dark_oak_leaves', 'short_grass', 'sculk']);
const MANY = 60;

let data, faces, byId;
const chosen = new Map();   // id -> colour
const ui = {};
let group = 'all', words = [];

const el = (tag, className, text) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
};
const button = (className, text) => Object.assign(el('button', className, text), { type: 'button' });

// ---------- the pack ----------

// The picture on a highlighted block: its own texture on a dark backing, washed
// with its colour, inside a frame of that colour. Always solid, so nothing
// behind it shows through.
function drawFace(ctx, entry, colour, x = 0, y = 0, size = 32) {
  const u = size / 32;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#15151a';
  ctx.fillRect(x, y, size, size);
  ctx.drawImage(faces, entry.n % data.cols * 32, Math.floor(entry.n / data.cols) * 32, 32, 32, x, y, size, size);
  ctx.globalAlpha = .16;
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, size, size);
  ctx.globalAlpha = 1;
  const f = 2 * u;
  ctx.fillRect(x, y, size, f);
  ctx.fillRect(x, y + size - f, size, f);
  ctx.fillRect(x, y, f, size);
  ctx.fillRect(x + size - f, y, f, size);
}

function canvasOf(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}
const pngOf = canvas => new Promise((resolve, reject) => canvas.toBlob(
  b => b ? b.arrayBuffer().then(a => resolve(new Uint8Array(a)), reject) : reject(new Error('The picture could not be saved')), 'image/png'));

// Up to four of the blocks.
function drawPackIcon(list) {
  const canvas = canvasOf(128), ctx = canvas.getContext('2d');
  const n = list.length < 4 ? 1 : 2, size = 128 / n;
  list.slice(0, n * n).forEach(([entry, colour], i) => drawFace(ctx, entry, colour, i % n * size, Math.floor(i / n) * size, size));
  return canvas;
}

// Which model each state of a block gets. A choice of some states only (such as
// a full beehive) goes before a choice of the whole block; the rest stay normal.
function blockstate(block, list) {
  const model = e => ({ model: `neo_xray:block/${e.id}` });
  const whole = list.find(e => !e.states);
  const some = list.filter(e => e.states);
  if (!some.length) return { variants: { '': model(whole) } };
  const variants = {};
  for (const [key, original] of Object.entries(data.originals[block])) {
    const state = new Set(key.split(','));
    const hit = some.find(e => Object.entries(e.states).every(([k, v]) => state.has(`${k}=${v}`))) || whole;
    variants[key] = hit ? model(hit) : original;
  }
  return { variants };
}

async function makePack(list, title) {
  const out = 5 / 2048 * 16;   // XRAY_MARK in xray-src/xray.glsl, in pixels: how it spots these blocks
  const json = value => new TextEncoder().encode(JSON.stringify(value, null, 1));
  const face = { texture: '#all', uv: [0, 0, 16, 16] };
  const files = {
    'pack.mcmeta': json({
      pack: { description: `§b${title}\n§7neoragdoll.co.uk`, min_format: data.format, max_format: [data.format, 2147483647] },
      // Sodium warns about packs that change this one. It has its own copy, which is in the pack too.
      sodium: { ignored_shaders: ['terrain.vsh'] },
    }),
    'pack.png': await pngOf(drawPackIcon(list)),
    // No "cullface": the block has to be drawn even with blocks all around it.
    'assets/neo_xray/models/block/highlight.json': json({
      ambientocclusion: false,
      elements: [{
        from: [-out, -out, -out], to: [16 + out, 16 + out, 16 + out], shade: false, light_emission: 15,
        faces: { down: face, up: face, north: face, south: face, west: face, east: face },
      }],
    }),
  };
  for (const [name, text] of Object.entries(data.files)) files[name] = new TextEncoder().encode(text);
  const blocks = new Map();
  await Promise.all(list.map(async ([entry, colour]) => {
    const canvas = canvasOf(32);
    drawFace(canvas.getContext('2d'), entry, colour);
    files[`assets/neo_xray/textures/block/${entry.id}.png`] = await pngOf(canvas);
  }));
  for (const [entry] of list) {
    const texture = `neo_xray:block/${entry.id}`;
    files[`assets/neo_xray/models/block/${entry.id}.json`] = json({ parent: 'neo_xray:block/highlight', textures: { all: texture, particle: texture } });
    for (const b of entry.blocks) blocks.set(b, [...(blocks.get(b) || []), entry]);
  }
  for (const [block, entries] of blocks) files[`assets/minecraft/blockstates/${block}.json`] = json(blockstate(block, entries));
  return zip(files);
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

// A zip without compression: the files are tiny.
function zip(files) {
  const parts = [], index = [];
  const names = Object.keys(files).sort();
  const now = new Date();
  const time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1;
  const date = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate();
  let at = 0, indexSize = 0;
  for (const n of names) {
    const name = new TextEncoder().encode(n), bytes = files[n];
    const common = new DataView(new ArrayBuffer(26));   // the fields both headers share
    common.setUint16(0, 20, true);
    common.setUint16(2, 0x800, true);   // names are UTF-8
    common.setUint16(6, time, true);
    common.setUint16(8, date, true);
    common.setUint32(10, crc32(bytes), true);
    common.setUint32(14, bytes.length, true);
    common.setUint32(18, bytes.length, true);
    common.setUint16(22, name.length, true);
    const tail = new DataView(new ArrayBuffer(14));
    tail.setUint32(10, at, true);
    parts.push(new Uint8Array([80, 75, 3, 4]), common.buffer, name, bytes);
    index.push(new Uint8Array([80, 75, 1, 2, 20, 0]), common.buffer, tail.buffer, name);
    at += 30 + name.length + bytes.length;
    indexSize += 46 + name.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x504B0506);
  end.setUint16(8, names.length, true);
  end.setUint16(10, names.length, true);
  end.setUint32(12, indexSize, true);
  end.setUint32(16, at, true);
  return new Blob([...parts, ...index, end.buffer], { type: 'application/zip' });
}

// ---------- the page ----------

const picked = () => [...chosen].map(([id, colour]) => [byId.get(id), colour]);

function autoTitle() {
  const names = picked().map(([e]) => e.name);
  if (!names.length) return 'NEO Xray';
  const quick = QUICK.find(([, ids]) => ids.length === chosen.size && ids.every(id => chosen.has(id)));
  if (quick) return `NEO Xray: ${quick[0]}`;
  return `NEO Xray: ${names.length < 3 ? names.join(' and ') : `${names[0]} and ${names.length - 1} more`}`;
}

function save() {
  try { localStorage.setItem(SAVE, JSON.stringify([...chosen])); } catch {}
}

function changed() {
  save();
  for (const [id, tile] of ui.tiles) {
    const on = chosen.has(id);
    if (tile.getAttribute('aria-pressed') !== String(on)) tile.setAttribute('aria-pressed', on);
    if (on) tile.style.setProperty('--c', chosen.get(id));
  }
  QUICK.forEach(([, ids], i) => ui.quick[i].setAttribute('aria-pressed', ids.every(id => chosen.has(id))));
  const n = chosen.size;
  ui.count.textContent = n ? `${n} block${n === 1 ? '' : 's'} picked` : 'Nothing picked yet';
  ui.clear.hidden = !n;
  ui.make.disabled = !n;
  ui.empty.hidden = !!n;
  for (const [id, row] of ui.rows) if (!chosen.has(id)) { row.remove(); ui.rows.delete(id); }
  for (const [entry, colour] of picked()) if (!ui.rows.has(entry.id)) addRow(entry, colour);
  const heavy = picked().filter(([e]) => EVERYWHERE.has(e.id)).map(([e]) => e.name);
  ui.warn.textContent = heavy.length
    ? `${heavy.slice(0, 3).join(', ')}${heavy.length > 3 ? ' and others' : ''} ${heavy.length === 1 ? 'is' : 'are'} almost everywhere, so the highlights will cover your view and can make the game slow.`
    : n > MANY ? 'That is a lot of blocks. Fewer makes it easier to see what you are looking for.' : '';
  ui.warn.hidden = !ui.warn.textContent;
  ui.status.textContent = '';
}

function addRow(entry, colour) {
  const row = el('li', 'xp-row');
  const canvas = canvasOf(32);
  drawFace(canvas.getContext('2d'), entry, colour);
  const input = Object.assign(el('input'), { type: 'color', value: colour });
  input.setAttribute('aria-label', `Highlight colour of ${entry.name}`);
  input.addEventListener('input', () => {
    chosen.set(entry.id, input.value);
    drawFace(canvas.getContext('2d'), entry, input.value);
    ui.tiles.get(entry.id).style.setProperty('--c', input.value);
    save();
  });
  const remove = button('xp-x', '×');
  remove.setAttribute('aria-label', `Remove ${entry.name}`);
  remove.addEventListener('click', () => { chosen.delete(entry.id); changed(); });
  row.append(canvas, el('span', 'xp-name', entry.name), input, remove);
  ui.list.append(row);
  ui.rows.set(entry.id, row);
}

function filter() {
  let shown = 0;
  for (const section of ui.sections) {
    const open = words.length > 0 || group === 'all' || group === section.id;   // a search looks everywhere
    let any = false;
    for (const e of section.entries) {
      const hit = open && words.every(w => e.search.includes(w));
      ui.tiles.get(e.id).hidden = !hit;
      if (hit) { any = true; shown++; }
    }
    section.el.hidden = !any;
  }
  ui.none.hidden = shown > 0;
  for (const b of ui.groups.children) b.setAttribute('aria-pressed', !words.length && b.dataset.group === group);
}

function build() {
  const main = el('div', 'xp-main'), side = el('aside', 'xp-side'), pack = el('section', 'panel xp-pack');

  const search = Object.assign(el('input', 'xp-search'), { type: 'search', placeholder: `Search ${data.entries.length.toLocaleString('en-GB')} blocks`, autocomplete: 'off', spellcheck: false });
  search.setAttribute('aria-label', 'Search blocks');
  search.addEventListener('input', () => {
    words = search.value.toLowerCase().split(/[\s_]+/).filter(Boolean);
    filter();
    main.scrollTop = 0;
  });

  const quick = el('div', 'xp-quick');
  ui.quick = QUICK.map(([name, ids]) => {
    const b = button('xp-pill', name);
    b.addEventListener('click', () => {
      const all = ids.every(id => chosen.has(id));
      for (const id of ids) {
        if (all) chosen.delete(id);
        else if (!chosen.has(id)) chosen.set(id, byId.get(id).colour);
      }
      changed();
    });
    quick.append(b);
    return b;
  });

  ui.groups = el('div', 'xp-groups seg');
  for (const [id, name] of [['all', 'All'], ...data.groups]) {
    const b = button('xp-tab', name);
    b.dataset.group = id;
    b.addEventListener('click', () => {
      group = id;
      search.value = '';
      words = [];
      filter();
      main.scrollTop = 0;
    });
    ui.groups.append(b);
  }
  const bar = el('div', 'xp-bar');
  bar.append(search, ui.groups);

  const top = el('section', 'panel ore');
  top.append(el('h3', '', 'Quick picks'), quick);
  main.append(top, bar);
  ui.tiles = new Map();
  ui.sections = data.groups.map(([id, name]) => {
    const section = el('section', 'xp-section'), grid = el('div', 'xp-grid');
    const entries = data.entries.filter(e => e.group === id);
    for (const e of entries) {
      const tile = button('xp-tile');
      const icon = el('i');
      const [sheet, n, cols] = e.icon == null ? ['faces', e.n, data.cols] : ['items', e.icon, data.iconCols];
      icon.className = `xp-${sheet}`;
      icon.style.backgroundPosition = `calc(var(--s) * -${n % cols}) calc(var(--s) * -${Math.floor(n / cols)})`;
      tile.append(icon, el('span', '', e.name));
      tile.addEventListener('click', () => {
        if (!chosen.delete(e.id)) chosen.set(e.id, e.colour);
        changed();
      });
      grid.append(tile);
      ui.tiles.set(e.id, tile);
    }
    section.append(el('h3', 'xp-label', name), grid);
    main.append(section);
    return { id, el: section, entries };
  });
  ui.none = el('p', 'xp-none', 'No block has that name.');
  main.append(ui.none);

  const head = el('div', 'xp-sidehead');
  ui.count = el('h3');
  ui.clear = button('xp-link quiet', 'Clear');
  ui.clear.addEventListener('click', () => { chosen.clear(); changed(); });
  head.append(ui.count, ui.clear);
  ui.empty = el('p', 'xp-hint', 'Tap the blocks you want to see through walls. Pick as many as you like.');
  ui.list = el('ul', 'xp-list');
  ui.rows = new Map();
  ui.warn = el('p', 'xp-warn');
  ui.make = button('xp-make go', 'Make my pack');
  ui.make.addEventListener('click', download);
  ui.status = el('p', 'xp-status');
  ui.status.setAttribute('role', 'status');
  const help = el('details', 'xp-help');
  help.append(el('summary', '', 'How to use it'));
  const steps = el('ol');
  for (const s of [
    'In Minecraft, open Options, Resource Packs, Open Pack Folder.',
    'Put the zip in that folder. You don’t need to unzip it.',
    'Move the pack to the right side of the list and press Done.',
  ]) steps.append(el('li', '', s));
  help.append(steps,
    el('p', '', `For Minecraft Java ${data.minecraft}, with or without Sodium. Turn Iris shaders off.`),
    el('p', '', 'Everything else in the world looks normal. Minecraft doesn’t draw areas that are sealed off underground, so buried blocks show up once you are within about a chunk, and from further away through caves and open air.'),
    el('p', '', 'Many public servers ban xray packs. Use it on your own world or where it’s allowed.'));
  const about = el('section', 'panel');
  about.dataset.c = 'purple';
  about.append(help);
  pack.append(head, ui.empty, ui.list, ui.warn, ui.make, ui.status);
  side.append(pack, about);
  root.replaceChildren(main, side);
  filter();
  changed();
}

async function download() {
  ui.make.disabled = true;
  ui.status.textContent = 'Making your pack…';
  try {
    const title = autoTitle();
    const blob = await makePack(picked(), title);
    const a = Object.assign(el('a'), { href: URL.createObjectURL(blob), download: `${title.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '')}.zip` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    ui.status.textContent = `${a.download} is in your downloads.`;
  } catch (e) {
    ui.status.textContent = `That didn’t work: ${e.message}`;
  }
  ui.make.disabled = !chosen.size;
}

function restore() {
  const link = location.pathname.startsWith('/tools/xray-pack') && new URLSearchParams(location.search).get('blocks');
  let saved = [];
  if (link) saved = link.split(',').map(id => [id]);
  else try { saved = JSON.parse(localStorage.getItem(SAVE) || '[]'); } catch {}
  for (const [id, colour] of saved) if (byId.has(id)) chosen.set(id, /^#[\da-f]{6}$/.test(colour) ? colour : byId.get(id).colour);
}

const picture = src => new Promise((resolve, reject) => {
  const i = new Image();
  i.onload = () => resolve(i);
  i.onerror = reject;
  i.src = src;
});

let started;
function start() {
  started ||= (async () => {
    root.replaceChildren(el('p', 'xp-none', 'Loading blocks…'));
    const [json, image] = await Promise.all([
      fetch('/xray/data.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }),
      picture('/xray/faces.webp'),
      picture('/server/items.webp'),   // the menu's icons, so that it doesn't open with empty tiles
    ]);
    data = json;
    faces = image;
    data.entries.forEach((e, n) => { e.n = n; e.search = `${e.name} ${e.id.replaceAll('_', ' ')}`.toLowerCase(); });
    byId = new Map(data.entries.map(e => [e.id, e]));
    restore();
    build();
  })().catch(() => {
    started = null;
    root.replaceChildren(el('p', 'xp-none', 'The blocks didn’t load. Check your connection, then open this tool again.'));
  });
  return started;
}

openBtn.addEventListener('click', () => {
  if (!dialog.open) dialog.showModal();
  start();
});

window.neoXray = { query: () => [...chosen.keys()].join(',') };
