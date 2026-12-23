// Modrinth's public API: search, versions that fit a pack, and what each mod depends on.
const { getJson, postJson, HttpError } = require('./http');

const API = 'https://api.modrinth.com/v2/';
const LOADER_TAGS = { fabric: ['fabric'], quilt: ['quilt', 'fabric'], forge: ['forge'], neoforge: ['neoforge'] };
const TYPES = { mod: 'mods', resourcepack: 'resourcepacks', shader: 'shaderpacks' };
const q = (path, params) => `${API}${path}?${new URLSearchParams(Object.fromEntries(Object.entries(params).filter(([, v]) => v != null).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)])))}`;
const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

const loaderTags = ({ loader, mc }) => (loader === 'neoforge' && mc === '1.20.1' ? ['neoforge', 'forge'] : LOADER_TAGS[loader] || []);

async function search({ query = '', type = 'mod', mc, loader, sort = 'relevance', offset = 0, category }, signal) {
  const facets = [[`project_type:${type}`]];
  if (mc) facets.push([`versions:${mc}`]);
  if (type === 'mod' || type === 'modpack') { const t = loaderTags({ loader, mc }); if (t.length) facets.push(t.map(x => `categories:${x}`)); }
  if (type === 'mod') facets.push(['client_side:required', 'client_side:optional', 'client_side:unknown']);
  if (category) facets.push([`categories:${category}`]);
  const r = await getJson(q('search', { query, facets, index: sort, offset, limit: 24 }), { signal });
  return {
    total: r.total_hits,
    hits: r.hits.map(h => ({ id: h.project_id, slug: h.slug, type: h.project_type, title: h.title, about: h.description, author: h.author, icon: h.icon_url || '', downloads: h.downloads, updated: h.date_modified })),
  };
}

async function versionsFor(project, pack, type = 'mod') {
  const params = { game_versions: [pack.mc], include_changelog: 'false' };
  if (type === 'mod') params.loaders = loaderTags(pack);
  try { return await getJson(q(`project/${encodeURIComponent(project)}/version`, params)); } catch (err) {
    if (err instanceof HttpError && err.status === 404) return [];
    throw err;
  }
}

const best = list => ['release', 'beta', 'alpha'].map(t => list.find(v => v.version_type === t)).find(Boolean);
const version = id => getJson(`${API}version/${encodeURIComponent(id)}`);
const many = async (what, ids) => (await Promise.all(chunks([...new Set(ids)], 100).map(c => getJson(q(what, { ids: c }))))).flat();
const projects = ids => many('projects', ids);
const versions = ids => many('versions', ids);

async function byHash(hashes) {
  const out = {};
  for (const c of chunks(hashes, 200)) Object.assign(out, await postJson(`${API}version_files`, { hashes: c, algorithm: 'sha1' }));
  return out;
}
async function updates(hashes, pack) {
  const out = {};
  for (const c of chunks(hashes, 200)) Object.assign(out, await postJson(`${API}version_files/update`, { hashes: c, algorithm: 'sha1', loaders: loaderTags(pack), game_versions: [pack.mc] }));
  return out;
}

const safeName = n => {
  if (!n || /[\\/:*?"<>|\x00-\x1f]/.test(n) || /^\.|[. ]$/.test(n)) throw new Error(`Unsafe file name: ${n}`);
  return n;
};

/** Mods that this version needs in one exact version, such as Iris with Sodium. */
const pinsOf = v => Object.fromEntries(v.dependencies.filter(d => d.dependency_type === 'required' && d.project_id && d.version_id).map(d => [d.project_id, d.version_id]));

function toItem(v, type, auto) {
  const f = v.files.find(x => x.primary) || v.files[0];
  if (!f) throw new Error(`${v.name} has no file to download`);
  return {
    type, project: v.project_id, version: v.id, number: v.version_number, file: safeName(f.filename), url: f.url, sha1: f.hashes.sha1, size: f.size,
    needs: v.dependencies.filter(d => d.dependency_type === 'required' && d.project_id).map(d => d.project_id), pins: pinsOf(v), auto: Boolean(auto), enabled: true,
  };
}

/** The best version of each file's project for a Minecraft version: finished ones first. Resource packs and shaders have no mod loader. */
async function newest(hashes, pack, type = 'mod', mcs = [pack.mc]) {
  const out = {}, body = { algorithm: 'sha1', game_versions: mcs, ...(type === 'mod' ? { loaders: loaderTags(pack) } : {}) };
  for (const more of [{ version_types: ['release'] }, {}]) for (const c of chunks(hashes.filter(h => !out[h]), 200)) Object.assign(out, await postJson(`${API}version_files/update`, { ...body, ...more, hashes: c }));
  return out;
}

/** A project plus everything it needs that the pack doesn't have yet. */
async function plan(project, pack, type = 'mod', versionId) {
  const have = new Set(pack.items.map(i => i.project)), items = [], missing = [];
  const queue = [{ project, versionId, type, auto: false }];
  while (queue.length) {
    const want = queue.shift();
    if (want.project && have.has(want.project)) continue;
    let v = null;
    if (want.versionId) {
      const pinned = await version(want.versionId).catch(() => null);
      // A pinned dependency can be for another Minecraft version; then look for one that fits.
      if (pinned && (!want.auto || pinned.game_versions.includes(pack.mc))) v = pinned;
    }
    if (!v && want.project) v = best(await versionsFor(want.project, pack, want.type));
    if (!v) { if (!want.auto) throw new Error(`There's no version of this for Minecraft ${pack.mc}${type === 'mod' ? ` on ${pack.loader}` : ''}`); if (want.project) missing.push(want.project); continue; }
    if (have.has(v.project_id)) continue;
    have.add(v.project_id);
    const item = toItem(v, want.type, want.auto);
    items.push(item);
    for (const d of v.dependencies) if (d.dependency_type === 'required' && (d.project_id || d.version_id)) queue.push({ project: d.project_id, versionId: d.version_id, type: 'mod', auto: true });
  }
  await describe(items);
  const names = missing.length ? (await projects(missing).catch(() => [])).map(p => p.title) : [];
  return { items, missing: names };
}

/** Adds names and pictures to items. */
async function describe(items) {
  const info = new Map((await projects(items.map(i => i.project).filter(Boolean))).map(p => [p.id, p]));
  for (const i of items) {
    const p = info.get(i.project);
    if (p) Object.assign(i, { title: p.title, icon: p.icon_url || '', slug: p.slug, about: p.description });
  }
  return items;
}

module.exports = { search, versionsFor, best, version, versions, projects, byHash, updates, newest, plan, describe, toItem, pinsOf, safeName, TYPES };
