// What a mod file says about itself: its ID, its version, and what it needs or can't run with.
const AdmZip = require('adm-zip');

// ---------- Fabric and Quilt versions ----------
/** "0.9.2+mc26.3" -> its numbers and its pre-release part, or null when it isn't a normal version. */
function semver(text) {
  const m = String(text).split('+')[0].match(/^(\d+(?:\.(?:\d+|[xX*]))*)(?:-([-0-9A-Za-z.]*))?$/);
  if (!m) return null;
  const parts = m[1].split('.'), wild = parts.findIndex(p => /[xX*]/.test(p));
  return { nums: (wild < 0 ? parts : parts.slice(0, wild)).map(Number), pre: m[2] ?? null, wild: wild >= 0 };
}
function semverCompare(a, b) {
  for (let i = 0; i < Math.max(a.nums.length, b.nums.length); i++) { const d = (a.nums[i] || 0) - (b.nums[i] || 0); if (d) return d; }
  if (a.pre === b.pre) return 0;
  if (a.pre == null) return 1;
  if (b.pre == null) return -1;
  const x = a.pre.split('.').filter(Boolean), y = b.pre.split('.').filter(Boolean);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if (x[i] == null) return -1;
    if (y[i] == null) return 1;
    const n = /^\d+$/.test(x[i]), k = /^\d+$/.test(y[i]);
    if (n !== k) return n ? -1 : 1;
    const d = n ? Number(x[i]) - Number(y[i]) : x[i] < y[i] ? -1 : Number(x[i] > y[i]);
    if (d) return d;
  }
  return 0;
}
/** One Fabric rule, such as ">=0.9.3 <0.10-". Every part has to be true. */
function semverMatches(version, rule) {
  const v = semver(version);
  return rule.split(/\s+/).filter(p => p && p !== '*').every(part => {
    const [, op, want] = part.match(/^(>=|<=|>|<|=|~|\^)?(.*)$/);
    let w = semver(want);
    if (!v || !w) return ['>', '<'].includes(op) ? false : String(version) === want;
    if (w.wild) w = { ...w, pre: '' };
    const d = semverCompare(v, w), same = n => Array.from({ length: n }, (_, i) => (v.nums[i] || 0) === (w.nums[i] || 0)).every(Boolean);
    if (w.wild) return d >= 0 && same(w.nums.length);
    return { '>=': d >= 0, '<=': d <= 0, '>': d > 0, '<': d < 0, '~': d >= 0 && same(2), '^': d >= 0 && same(1) }[op] ?? d === 0;
  });
}

// ---------- Forge and NeoForge versions ----------
const WORDS = { alpha: -5, a: -5, beta: -4, b: -4, milestone: -3, m: -3, rc: -2, cr: -2, snapshot: -1 };
const mavenParts = v => (String(v).toLowerCase().split('+')[0].match(/\d+|[a-z]+/g) || []).map(p => (/^\d/.test(p) ? Number(p) : p));
function mavenCompare(a, b) {
  const x = mavenParts(a), y = mavenParts(b);
  // A missing part counts as 0, a word such as beta comes before it, and any other word before a number.
  const rank = p => (p == null ? [1, 0] : typeof p === 'number' ? [p ? 2 : 1, p] : p in WORDS ? [0, WORDS[p]] : [1, 0.5]);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const [k, n] = rank(x[i]), [l, m] = rank(y[i]);
    if (k !== l || n !== m) return k - l || n - m;
  }
  return 0;
}
/** A Maven range, such as "[21.1,)" or "(,1.8.13)". A bare version is only a suggestion. */
function mavenMatches(version, range) {
  const sets = [...String(range).matchAll(/([[(])([^\])]*)([\])])/g)];
  return !sets.length || sets.some(([, open, body, close]) => {
    const [low, high = body.includes(',') ? '' : low] = body.split(',').map(s => s.trim());
    if (low && (open === '[' ? mavenCompare(version, low) < 0 : mavenCompare(version, low) <= 0)) return false;
    return !(high && (close === ']' ? mavenCompare(version, high) > 0 : mavenCompare(version, high) >= 0));
  });
}
const matches = (style, version, any) => any.some(r => (style === 'maven' ? mavenMatches : semverMatches)(version, r));

// ---------- reading files ----------
/** The parts of TOML that mods.toml files use. */
function toml(text) {
  const root = {}, value = s => (/^("""|''')/.test(s) ? s.slice(3, -3) : /^["']/.test(s) ? s.slice(1, s.indexOf(s[0], 1)) : s.startsWith('[') ? [...s.matchAll(/"([^"]*)"|'([^']*)'/g)].map(m => m[1] ?? m[2]) : /^true\b/.test(s) ? true : /^false\b/.test(s) ? false : s.replace(/\s*#.*$/, ''));
  const keys = s => [...s.matchAll(/"([^"]*)"|'([^']*)'|([^.\s"']+)/g)].map(m => m[1] ?? m[2] ?? m[3]);
  let at = root;
  for (const [, list, table, key, val] of text.matchAll(/^[ \t]*(?:\[\[([^\]\n]+)\]\]|\[([^\]\n]+)\]|((?:"[^"\n]*"|'[^'\n]*'|[\w.-]+))[ \t]*=[ \t]*("""[\s\S]*?"""|'''[\s\S]*?'''|\[[^\]]*\]|[^\r\n]*)|#.*)/gm)) {
    if (list || table) {
      const path = keys(list || table), last = path.pop();
      let o = root;
      for (const k of path) { o = o[k] ??= {}; if (Array.isArray(o)) o = o.at(-1); }
      if (list) { if (!Array.isArray(o[last])) o[last] = []; o[last].push(at = {}); } else at = Array.isArray(o[last]) ? o[last].at(-1) : o[last] ??= {};
    } else if (key) at[keys(key)[0]] = value(val.trim());
  }
  return root;
}

const list = v => (v == null ? [] : Array.isArray(v) ? v : [v]);
const quiltRules = v => (v == null ? ['*'] : typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(quiltRules) : v.any ? v.any.flatMap(quiltRules) : v.all ? [v.all.flatMap(quiltRules).join(' ')] : ['*']);
const quiltDeps = v => list(v).filter(d => typeof d === 'string' || (d?.id && !d.optional && !d.unless)).map(d => (typeof d === 'string' ? { id: d, any: ['*'] } : { id: d.id, any: quiltRules(d.versions) })).map(d => ({ ...d, id: d.id.split(':').pop() }));

const READ = {
  fabric(text) {
    // Some mods have line breaks inside their texts, which Fabric allows.
    const j = JSON.parse(text.replace(/[\x00-\x1f]+/g, ' ')), deps = o => Object.entries(o || {}).map(([id, r]) => ({ id, any: list(r) }));
    if (j.environment === 'server') return null;
    return { style: 'semver', mods: [{ id: j.id, version: String(j.version), provides: list(j.provides) }], needs: deps(j.depends), clashes: deps(j.breaks) };
  },
  quilt(text) {
    const q = JSON.parse(text.replace(/[\x00-\x1f]+/g, ' ')).quilt_loader;
    return { style: 'semver', mods: [{ id: q.id, version: String(q.version), provides: list(q.provides).map(p => (typeof p === 'string' ? p : p.id).split(':').pop()) }], needs: quiltDeps(q.depends), clashes: quiltDeps(q.breaks) };
  },
  forge(text, zip) {
    const t = toml(text), jarVersion = () => zip.getEntry('META-INF/MANIFEST.MF')?.getData().toString('utf8').match(/^Implementation-Version:\s*(\S+)/m)?.[1] || '0';
    const mods = list(t.mods).filter(m => m.modId).map(m => ({ id: m.modId, version: /^\$\{/.test(m.version || '${') ? jarVersion() : m.version, provides: list(m.provides) }));
    const needs = [], clashes = [];
    for (const m of mods) for (const d of list(t.dependencies?.[m.id])) {
      if (!d.modId || /^server$/i.test(d.side || '')) continue;
      const type = String(d.type || (d.mandatory === false ? 'optional' : 'required')).toLowerCase(), dep = { id: d.modId, any: [d.versionRange || ''] };
      if (type === 'incompatible') clashes.push(dep); else if (type === 'required') needs.push(dep); else if (type === 'optional') needs.push({ ...dep, soft: true });
    }
    return { style: 'maven', mods, needs, clashes };
  },
};
const FILES = {
  fabric: [['fabric.mod.json', 'fabric']], quilt: [['quilt.mod.json', 'quilt'], ['fabric.mod.json', 'fabric']],
  forge: [['META-INF/mods.toml', 'forge']], neoforge: [['META-INF/neoforge.mods.toml', 'forge'], ['META-INF/mods.toml', 'forge']],
};

/**
 * Reads a mod's jar: { style, mods, inner, needs, clashes }, where inner is the mods packed inside it.
 * Gives null for a file that says nothing this loader understands.
 */
function readMod(data, loader, depth = 0) {
  try {
    const zip = new AdmZip(data);
    let meta = null;
    for (const [name, how] of FILES[loader] || []) { const e = zip.getEntry(name); if (e) { meta = READ[how](e.getData().toString('utf8'), zip); break; } }
    const inner = [];
    if (depth < 3) for (const e of zip.getEntries()) {
      if (!/^META-INF\/(jars|jarjar)\/[^/]+\.jar$/.test(e.entryName)) continue;
      const m = readMod(e.getData(), loader, depth + 1);
      if (m) inner.push(...m.mods, ...m.inner);
    }
    if (!meta) return inner.length ? { style: /forge/.test(loader) ? 'maven' : 'semver', mods: [], inner, needs: [], clashes: [] } : null;
    return { ...meta, inner };
  } catch { return null; }
}

module.exports = { readMod, matches, semverMatches, mavenMatches, toml };
