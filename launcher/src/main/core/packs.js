// Profiles. Each modpack has its own folder with its own mods, worlds and settings.
const path = require('node:path');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const AdmZip = require('adm-zip');
const { writeAtomic, downloadAll, hashFile, rename } = require('./http');
const { inside } = require('./mojang');
const mr = require('./modrinth');

const HOSTS = ['cdn.modrinth.com', 'github.com', 'raw.githubusercontent.com', 'gitlab.com'];
const DEP = { fabric: 'fabric-loader', quilt: 'quilt-loader', forge: 'forge', neoforge: 'neoforge' };
const LOADERS = ['vanilla', ...Object.keys(DEP)];
const COLORS = ['blue', 'purple', 'green', 'red', 'gold', 'cyan', 'pink', 'grey'];
const CODE = 'NEO1-';

function packs(dirs, ld) {
  const root = dirs.packs;
  const home = id => { if (!/^[a-z0-9-]{1,80}$/.test(id)) throw new Error('No such modpack'); return path.join(root, id); };
  const gameDir = id => path.join(home(id), 'game');
  const itemPath = (id, i) => path.join(gameDir(id), mr.TYPES[i.type] || 'mods', mr.safeName(i.file) + (i.enabled ? '' : '.disabled'));

  const locks = new Map();
  /** One change at a time per pack, so quick clicks can't overwrite each other. */
  function locked(id, fn) {
    const run = (locks.get(id) || Promise.resolve()).catch(() => {}).then(fn);
    locks.set(id, run);
    return run;
  }

  const get = async id => { try { return JSON.parse(await fsp.readFile(path.join(home(id), 'pack.json'), 'utf8')); } catch { throw new Error('That modpack no longer exists'); } };
  const save = async p => { await writeAtomic(path.join(home(p.id), 'pack.json'), JSON.stringify(p, null, 2)); return p; };
  const update = (id, fn) => locked(id, async () => { const p = await get(id); const r = await fn(p); await save(p); return r ?? p; });

  async function list() {
    const names = await fsp.readdir(root).catch(() => []);
    const all = await Promise.all(names.map(n => get(n).catch(() => null)));
    return all.filter(Boolean).sort((a, b) => (b.played || b.created) - (a.played || a.created));
  }

  async function create({ name, mc, loader = 'vanilla', loaderVersion, color, copyFrom }) {
    name = String(name || '').trim().slice(0, 60);
    if (!name) throw new Error('Give the modpack a name');
    if (!LOADERS.includes(loader)) throw new Error('Unknown mod loader');
    if (loader !== 'vanilla') loaderVersion ||= await ld.newest(loader, mc);
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'pack';
    let id = slug;
    for (let n = 2; fs.existsSync(home(id)); n++) id = `${slug}-${n}`;
    const p = { id, name, mc, loader, loaderVersion: loader === 'vanilla' ? '' : loaderVersion, color: COLORS.includes(color) ? color : COLORS[crypto.randomInt(COLORS.length)], created: Date.now(), played: 0, time: 0, items: [], settings: {} };
    await fsp.mkdir(gameDir(id), { recursive: true });
    if (copyFrom) for (const f of ['options.txt', 'servers.dat']) await fsp.copyFile(path.join(copyFrom, f), path.join(gameDir(id), f)).catch(() => {});
    return save(p);
  }

  async function remove(id) { await get(id); await locked(id, () => fsp.rm(home(id), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })); }

  async function duplicate(id) {
    const p = await get(id), copy = await create({ ...p, name: `${p.name} copy` });
    await fsp.cp(gameDir(id), gameDir(copy.id), { recursive: true, filter: s => !/[\\/]logs$/.test(s) });
    copy.icon = p.icon; copy.items = p.items; copy.settings = p.settings;
    return save(copy);
  }

  /** Makes the folder match the list: gets anything that is missing. */
  async function sync(p, { signal, onProgress } = {}) {
    await downloadAll(p.items.filter(i => i.enabled && i.url).map(i => ({ url: i.url, path: itemPath(p.id, i), sha1: i.sha1, size: i.size })), { signal, onProgress, concurrency: 8 });
  }

  const add = (id, project, type = 'mod', opts = {}) => update(id, async p => {
    if (type === 'mod' && p.loader === 'vanilla') throw new Error('Mods need a mod loader. Pick Fabric, Forge, NeoForge or Quilt for this pack.');
    const { items, missing } = await mr.plan(project, p, type, opts.version);
    await downloadAll(items.map(i => ({ url: i.url, path: itemPath(id, i), sha1: i.sha1, size: i.size })), opts);
    p.items.push(...items);
    return { pack: p, added: items.map(i => i.title || i.file), missing };
  });

  const removeItem = (id, file) => update(id, async p => {
    const gone = p.items.filter(i => i.file === file);
    p.items = p.items.filter(i => i.file !== file);
    // Also drop helpers that were only there for this mod.
    for (;;) {
      const needed = new Set(p.items.flatMap(i => i.needs || []));
      const spare = p.items.filter(i => i.auto && !needed.has(i.project));
      if (!spare.length || !gone.length) break;
      gone.push(...spare);
      p.items = p.items.filter(i => !spare.includes(i));
    }
    for (const i of gone) await fsp.rm(itemPath(id, i), { force: true });
    return { pack: p, removed: gone.map(i => i.title || i.file) };
  });

  const toggle = (id, file, on) => update(id, async p => {
    const i = p.items.find(x => x.file === file);
    if (!i || i.enabled === on) return;
    const from = itemPath(id, i);
    i.enabled = on;
    await rename(from, itemPath(id, i)).catch(err => { if (err.code !== 'ENOENT') { i.enabled = !on; throw err; } });
  });

  /** Newer versions for mods that came from Modrinth. */
  const updateAll = (id, opts = {}) => update(id, async p => {
    const mods = p.items.filter(i => i.type === 'mod' && i.project && i.sha1);
    const found = await mr.updates(mods.map(i => i.sha1), p);
    let swaps = mods.map(i => [i, found[i.sha1]]).filter(([i, v]) => v && v.id !== i.version)
      .map(([i, v]) => [i, { ...i, ...mr.toItem(v, i.type, i.auto), enabled: i.enabled }]);
    // Leave out anything that would break a mod that needs an exact version of another.
    for (;;) {
      const next = p.items.map(i => swaps.find(([old]) => old === i)?.[1] || i), at = new Map(next.map(i => [i.project, i.version]));
      const bad = new Set(next.filter(i => i.enabled).flatMap(i => Object.entries(i.pins || {}).filter(([q, v]) => at.has(q) && at.get(q) !== v).flatMap(([q]) => [q, i.project])));
      const kept = swaps.filter(([old]) => !bad.has(old.project));
      if (kept.length === swaps.length) break;
      swaps = kept;
    }
    await downloadAll(swaps.map(([, n]) => ({ url: n.url, path: itemPath(id, n), sha1: n.sha1, size: n.size })), opts);
    for (const [old, n] of swaps) {
      if (itemPath(id, old) !== itemPath(id, n)) await fsp.rm(itemPath(id, old), { force: true });
      p.items[p.items.indexOf(old)] = n;
    }
    return { pack: p, updated: swaps.map(([, n]) => n.title || n.file) };
  });

  /** Files the person put in the folder themselves. */
  async function addFiles(id, files) {
    return update(id, async p => {
      for (const from of files) {
        const file = mr.safeName(path.basename(from));
        if (!/\.jar$/i.test(file)) throw new Error('Mods are .jar files');
        if (p.items.some(i => i.file === file)) continue;
        const item = { type: 'mod', file, title: file.replace(/\.jar$/i, ''), enabled: true, needs: [], local: true };
        await fsp.mkdir(path.join(gameDir(id), 'mods'), { recursive: true });
        await fsp.copyFile(from, itemPath(id, item));
        p.items.push(item);
      }
    });
  }

  const scan = id => update(id, async p => {
    const known = new Set(p.items.filter(i => i.type === 'mod').map(i => i.file));
    for (const f of await fsp.readdir(path.join(gameDir(id), 'mods')).catch(() => [])) {
      const file = f.replace(/\.disabled$/, '');
      if (/\.jar$/i.test(file) && !known.has(file)) p.items.push({ type: 'mod', file, title: file.replace(/\.jar$/i, ''), enabled: f === file, needs: [], local: true });
    }
    // Forget local files that were deleted by hand.
    p.items = p.items.filter(i => !i.local || fs.existsSync(itemPath(id, i)));
  });

  // ---------- sharing ----------
  async function exportFile(id, to) {
    const p = await get(id), zip = new AdmZip(), files = [];
    for (const i of p.items.filter(x => x.enabled)) {
      const file = itemPath(id, i), folder = mr.TYPES[i.type];
      if (i.url && HOSTS.includes(new URL(i.url).hostname)) {
        await downloadAll([{ url: i.url, path: file, sha1: i.sha1, size: i.size }]);
        files.push({ path: `${folder}/${i.file}`, hashes: { sha1: i.sha1, sha512: await hashFile(file, 'sha512') }, env: { client: 'required', server: 'optional' }, downloads: [i.url], fileSize: i.size });
      } else zip.addFile(`overrides/${folder}/${i.file}`, await fsp.readFile(file));
    }
    const config = path.join(gameDir(id), 'config');
    if (fs.existsSync(config)) zip.addLocalFolder(config, 'overrides/config');
    zip.addFile('modrinth.index.json', Buffer.from(JSON.stringify({
      formatVersion: 1, game: 'minecraft', versionId: '1.0.0', name: p.name, files,
      dependencies: { minecraft: p.mc, ...(DEP[p.loader] ? { [DEP[p.loader]]: p.loaderVersion } : {}) },
    }, null, 2)));
    await writeAtomic(to, zip.toBuffer());
  }

  async function shareCode(id) {
    const p = await get(id);
    const items = p.items.filter(i => i.version && i.enabled);
    const data = { n: p.name, m: p.mc, l: p.loader, v: p.loaderVersion, i: items.map(i => i.version) };
    return { code: CODE + zlib.deflateRawSync(JSON.stringify(data), { level: 9 }).toString('base64url'), left: p.items.filter(i => i.enabled).length - items.length };
  }

  async function importCode(code, opts = {}) {
    let d;
    try {
      const raw = String(code).trim();
      if (!raw.startsWith(CODE)) throw 0;
      d = JSON.parse(zlib.inflateRawSync(Buffer.from(raw.slice(CODE.length), 'base64url'), { maxOutputLength: 1 << 20 }));
      if (typeof d.m !== 'string' || !LOADERS.includes(d.l) || !Array.isArray(d.i) || d.i.length > 2000 || !d.i.every(x => /^[A-Za-z0-9]{8}$/.test(x))) throw 0;
    } catch { throw new Error('That isn’t a NEO share code. It should start with NEO1-'); }
    const found = d.i.length ? await mr.versions(d.i) : [];
    const kind = new Map((found.length ? await mr.projects(found.map(v => v.project_id)) : []).map(p => [p.id, p.project_type]));
    const items = await mr.describe(found.map(v => mr.toItem(v, mr.TYPES[kind.get(v.project_id)] ? kind.get(v.project_id) : 'mod')));
    return fill(await create({ name: d.n || 'Shared pack', mc: d.m, loader: d.l, loaderVersion: typeof d.v === 'string' ? d.v : undefined, copyFrom: opts.copyFrom }), items, opts);
  }

  async function fill(p, items, opts, after) {
    try {
      p.items = items;
      await sync(p, opts);
      await after?.();
      return await save(p);
    } catch (err) { await fsp.rm(home(p.id), { recursive: true, force: true }); throw err; }
  }

  async function importFile(file, opts = {}) {
    const zip = new AdmZip(file), entry = zip.getEntry('modrinth.index.json');
    if (!entry) throw new Error('That isn’t a Modrinth modpack (.mrpack)');
    const ix = JSON.parse(entry.getData().toString('utf8'));
    if (ix.formatVersion !== 1 || ix.game !== 'minecraft') throw new Error('This modpack uses a format NEO doesn’t know');
    const loader = Object.keys(DEP).find(l => ix.dependencies[DEP[l]]) || 'vanilla';
    const wanted = ix.files.filter(f => f.env?.client !== 'unsupported');
    const items = [], loose = [];
    for (const f of wanted) {
      const url = f.downloads.find(u => { try { const x = new URL(u); return x.protocol === 'https:' && HOSTS.includes(x.hostname); } catch { return false; } });
      if (!url) throw new Error(`${f.path} isn’t from an allowed site`);
      const m = f.path.match(/^(mods|resourcepacks|shaderpacks)\/([^/\\]+)$/);
      if (m) items.push({ type: Object.keys(mr.TYPES).find(t => mr.TYPES[t] === m[1]), file: mr.safeName(m[2]), title: m[2].replace(/\.(jar|zip)$/i, ''), url, sha1: f.hashes.sha1, size: f.fileSize, needs: [], enabled: true });
      else loose.push({ url, path: f.path, sha1: f.hashes.sha1, size: f.fileSize });
    }
    // Look up names, pictures and dependencies; the pack still works without them.
    try {
      const found = await mr.byHash(items.map(i => i.sha1));
      for (const i of items) { const v = found[i.sha1]; if (v) Object.assign(i, { project: v.project_id, version: v.id, number: v.version_number, needs: v.dependencies.filter(d => d.dependency_type === 'required' && d.project_id).map(d => d.project_id), pins: mr.pinsOf(v) }); }
      await mr.describe(items.filter(i => i.project));
    } catch { /* keep the file names */ }
    const p = await create({ name: ix.name || path.basename(file, '.mrpack'), mc: ix.dependencies.minecraft, loader, loaderVersion: ix.dependencies[DEP[loader]], copyFrom: opts.copyFrom });
    const game = gameDir(p.id);
    return fill(p, items, opts, async () => {
      await downloadAll(loose.map(l => ({ ...l, path: inside(game, l.path) })), opts);
      for (const folder of ['overrides/', 'client-overrides/']) for (const e of zip.getEntries()) {
        if (e.isDirectory || !e.entryName.startsWith(folder)) continue;
        const to = inside(game, e.entryName.slice(folder.length));
        await fsp.mkdir(path.dirname(to), { recursive: true });
        await fsp.writeFile(to, e.getData());
      }
    });
  }

  /** Installs someone else's modpack from Modrinth. */
  async function installPack(project, opts = {}) {
    const list = await require('./http').getJson(`https://api.modrinth.com/v2/project/${encodeURIComponent(project)}/version?include_changelog=false`);
    const v = mr.best(list), f = v && (v.files.find(x => x.primary) || v.files[0]);
    if (!f) throw new Error('This modpack has no download');
    const file = path.join(dirs.meta, `${v.id}.mrpack`);
    await downloadAll([{ url: f.url, path: file, sha1: f.hashes.sha1, size: f.size }], opts);
    try { return await importFile(file, opts); } finally { await fsp.rm(file, { force: true }); }
  }

  return { list, get, create, remove, duplicate, update, sync, add, removeItem, toggle, updateAll, addFiles, scan, exportFile, shareCode, importCode, importFile, installPack, gameDir, home };
}

module.exports = { packs, COLORS };
