// Works out which mods in a pack can't run together, and the smallest set of changes that makes them.
const { matches } = require('./modmeta');

// Parts of the game or the loader. They come with the right version by themselves.
const BUILT_IN = new Set(['java', 'mixinextras', 'fabric-language-java', 'javafml', 'lowcodefml', 'quilt_loader', 'quilt_base']);
const LOADER_ID = { fabric: 'fabricloader', forge: 'forge', neoforge: 'neoforge' };
const LOADER_NAME = { fabric: 'Fabric Loader', forge: 'Forge', neoforge: 'NeoForge', quilt: 'Quilt' };
// Forge and NeoForge also accept mods made for the version just before these.
const ALSO = {
  neoforge: { '1.21.1': { minecraft: '1.21', neoforge: '21.0.166' }, '1.21.8': { minecraft: '1.21.7', neoforge: '21.7.26-beta' } },
  forge: { '1.19.2': { minecraft: '1.19.1', forge: '42.0.9' }, '1.20.1': { forge: '47.1.79' } },
};
// What the loaders print when mods don't fit together.
const CONFLICT = /Incompatible mod(?:s? found| set)|mods are incompatible with the game or each other|Missing or unsupported mandatory dependencies|Unmet mod dependencies|ModResolutionException|Duplicate mods? found/i;
const LOADER = '@loader';
const plain = v => String(v).split('+')[0];

/**
 * parts: Map of key -> { title, start, options }, where start is the option in use (-1 for off) and an option is { meta }.
 * The loader is a part too, with { version } options. more(key) adds options, and find(id, key) adds a part that has a missing mod.
 */
function solver({ mc, loader, parts, more = async () => {}, find = async () => [], limit = 1500 }) {
  const pick = (state, key) => state[key] ?? parts.get(key).start;
  const option = (state, key) => parts.get(key).options[pick(state, key)];
  const name = id => { for (const p of parts.values()) if (p.options.some(o => o.meta?.mods.some(m => m.id === id))) return p.title; return id === LOADER_ID[loader] ? LOADER_NAME[loader] : id === 'minecraft' ? 'Minecraft' : id; };
  const wants = any => { const t = any.filter(r => r && r !== '*').map(r => r.replace(/\+[\w.]+/g, '').replace(/^(?:>=\s*(\S+?)-?|\[([^,]+),\s*\))$/, (_, a, b) => `${a || b} or newer`).replace(/^=/, '')).join(' or '); return t ? ` ${t}` : ''; };

  function problems(state) {
    const have = new Map(), put = (id, version, key, own) => { if (!have.has(id)) have.set(id, []); have.get(id).push({ version, key, own }); };
    // Snapshot names can't be compared with the version numbers that mods ask for.
    if (/^\d+(\.\d+)+$/.test(mc)) put('minecraft', mc, null, true);
    if (LOADER_ID[loader]) put(LOADER_ID[loader], option(state, LOADER).version, LOADER, true);
    const on = [...parts.keys()].filter(k => k !== LOADER && option(state, k)?.meta);
    for (const key of on) {
      const { mods, inner } = option(state, key).meta;
      for (const [all, own] of [[mods, true], [inner, false]]) for (const m of all) for (const id of [m.id, ...m.provides]) put(id, m.version, key, own);
    }
    const out = [];
    for (const key of on) {
      const { meta } = option(state, key), title = parts.get(key).title;
      for (const d of meta.needs) {
        if (BUILT_IN.has(d.id) || (d.id === 'minecraft' && !have.has('minecraft')) || (d.id === 'fabricloader' && loader !== 'fabric')) continue;
        const all = have.get(d.id) || [], own = all.filter(x => x.own), there = own.length ? own : all;
        const also = ALSO[loader]?.[mc]?.[d.id];
        if ([...there.map(x => x.version), ...(also ? [also] : [])].some(v => matches(meta.style, v, d.any)) || (d.soft && !there.length)) continue;
        out.push({ by: key, id: d.id, with: [...new Set(there.map(x => x.key).filter(k => k && k !== key))], missing: !own.length,
          text: `${title} needs ${name(d.id)}${wants(d.any)}` });
      }
      for (const d of meta.clashes) {
        const bad = (have.get(d.id) || []).filter(x => x.key !== key && x.own && matches(meta.style, x.version, d.any));
        if (bad.length) out.push({ by: key, id: d.id, with: [...new Set(bad.map(x => x.key).filter(Boolean))], text: `${title} doesn’t work with ${name(d.id)} ${plain(bad[0].version)}`, short: `${title} doesn’t work with ${name(d.id)}` });
      }
      for (const m of meta.mods) {
        const twin = have.get(m.id).find(x => x.own && x.key !== key && option(state, x.key).meta?.mods.some(o => o.id === m.id));
        if (twin && key < twin.key) out.push({ by: key, id: m.id, with: [twin.key], text: `${title} is in the pack twice` });
      }
    }
    return out;
  }

  const cost = state => Object.entries(state).reduce((n, [k, i]) => n + (i === parts.get(k).start ? 0 : parts.get(k).options[i]?.cost ?? 6), 0);
  const without = (state, key) => { const s = { ...state }; delete s[key]; return s; };
  const set = (state, key, i) => (i === parts.get(key).start ? without(state, key) : { ...state, [key]: i });
  const id = state => Object.keys(state).sort().map(k => `${k}=${state[k]}`).join();

  const same = (p, q) => p.by === q.by && p.id === q.id;
  /** Tries changes, cheapest first, until nothing is wrong. Otherwise gives the closest it got. */
  async function search(from) {
    const start = { state: from, bad: problems(from), f: 0 }, seen = new Set([id(from)]), open = [start], stuck = [];
    let best = start;
    for (let n = 0; open.length && n < limit; n++) {
      let at = 0;
      for (let i = 1; i < open.length; i++) if (open[i].f < open[at].f) at = i;
      const [node] = open.splice(at, 1);
      if (node.bad.length < best.bad.length) best = node;
      if (!node.bad.length) break;
      // Problems that no single change solves come last, so they can't hide the ones that are easy.
      const p = node.bad.find(x => !stuck.some(s => same(s, x))) || node.bad[0], keys = new Set([...p.with, p.by]);
      if (p.missing) for (const k of await find(p.id, p.by, option(node.state, p.by))) keys.add(k);
      await Promise.all([...keys].map(k => more(k)));
      let solved = false;
      for (const k of keys) for (let i = 0; i < parts.get(k).options.length; i++) {
        if (i === pick(node.state, k)) continue;
        const state = set(node.state, k, i), key = id(state), bad = problems(state);
        solved ||= !bad.some(x => same(x, p));
        if (seen.has(key)) continue;
        seen.add(key);
        open.push({ state, bad, f: cost(state) + bad.length });
      }
      if (!solved && !stuck.some(s => same(s, p))) { stuck.push(p); open.push(node); }
    }
    return best;
  }

  async function solve() {
    const before = problems({}).map(p => p.text), why = {};
    let { state, bad } = await search({});
    // Nothing fits, so turn off one mod and look again, until the rest works.
    while (bad.length) {
      const p = bad[0], tries = [p.by, ...p.with].filter(k => k !== LOADER).map(k => ({ k, n: problems({ ...state, [k]: -1 }).length }));
      const { k } = tries.reduce((a, b) => (b.n < a.n ? b : a));
      why[k] = p.short || p.text;
      ({ state, bad } = await search(set(state, k, -1)));
    }
    // Take back every change that turned out not to be needed.
    for (const k of Object.keys(state).sort((a, b) => state[a] - state[b])) { const s = without(state, k); if (!problems(s).length) state = s; }
    return { state, before, why };
  }
  return { solve, problems, cost };
}

module.exports = { solver, CONFLICT, LOADER, LOADER_ID, LOADER_NAME, plain };
