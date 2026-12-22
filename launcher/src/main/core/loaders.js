// Fabric, Quilt, Forge and NeoForge: which versions exist, and turning one into
// a ready-to-launch version file. Everything comes from each project's own servers.
const path = require('node:path');
const fsp = require('node:fs/promises');
const { spawn } = require('node:child_process');
const AdmZip = require('adm-zip');
const { cachedJson, getJson, getText, downloadAll, writeAtomic, hashFile } = require('./http');
const { mavenPath, compare } = require('./rules');
const { inside } = require('./mojang');

const FORGE = 'https://maven.minecraftforge.net/';
const NEO = 'https://maven.neoforged.net/releases/';
const LOADERS = ['vanilla', 'fabric', 'forge', 'neoforge', 'quilt'];
const META = { fabric: 'https://meta.fabricmc.net/v2/versions/', quilt: 'https://meta.quiltmc.org/v3/versions/' };
const HOUR = 3600000;

const byNewest = (a, b) => {
  const parts = s => s.split(/[^0-9]+/).filter(Boolean).map(Number);
  const x = parts(a), y = parts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (y[i] || 0) - (x[i] || 0);
  return 0;
};

/** The Minecraft version that a NeoForge version is for: 21.1.90 -> 1.21.1, 26.4.1.3 -> 26.4.1. */
function neoMinecraft(v) {
  const n = v.split('-')[0].split('.');
  if (Number(n[0]) >= 26) {
    const base = `${n[0]}.${n[1]}${Number(n[2]) ? `.${n[2]}` : ''}`;
    const pre = v.match(/\+(.+)$/)?.[1];
    return pre ? `${base}-${pre}` : base;
  }
  return `1.${n[0]}${Number(n[1]) ? `.${n[1]}` : ''}`;
}

/** Forge before 1.6.4 needs files that are no longer online. */
const forgeWorks = mc => /^\d+(\.\d+)+$/.test(mc) && compare(mc, '1.6.4') >= 0;

function mergeVersions(parent, child, { ownJar } = {}) {
  const key = l => { const [g, a, , c] = l.name.split('@')[0].split(':'); return `${g}:${a}:${c || ''}`; };
  const mine = new Set(child.libraries.map(key));
  const v = {
    ...parent, ...child,
    libraries: [...child.libraries, ...parent.libraries.filter(l => !mine.has(key(l)))],
    downloads: parent.downloads, assetIndex: child.assetIndex || parent.assetIndex, javaVersion: child.javaVersion || parent.javaVersion,
    logging: { ...parent.logging, ...child.logging }, minecraft: parent.id, jar: ownJar ? child.id : parent.id,
  };
  if (child.minecraftArguments) { v.minecraftArguments = child.minecraftArguments; delete v.arguments; }
  else if (parent.arguments || child.arguments) {
    v.arguments = {
      ...parent.arguments,
      game: [...(parent.arguments?.game || []), ...(child.arguments?.game || [])],
      jvm: [...(parent.arguments?.jvm || []), ...(child.arguments?.jvm || [])],
    };
  }
  return v;
}

function loaders(dirs, mj) {
  const list = (url, name) => cachedJson(url, path.join(dirs.meta, name), { maxAge: HOUR });

  async function cachedText(url, name) {
    const file = path.join(dirs.meta, name);
    const st = await fsp.stat(file).catch(() => null);
    if (st && Date.now() - st.mtimeMs < HOUR) return fsp.readFile(file, 'utf8');
    try { const t = await getText(url); await writeAtomic(file, t); return t; } catch (err) {
      if (st) return fsp.readFile(file, 'utf8');
      throw err;
    }
  }
  const xmlVersions = xml => [...xml.matchAll(/<version>([^<]+)<\/version>/g)].map(m => m[1]);

  const forgeAll = async () => xmlVersions(await cachedText(`${FORGE}net/minecraftforge/forge/maven-metadata.xml`, 'forge.xml'));
  const neoAll = async () => {
    const [neo, old] = await Promise.all([
      cachedText(`${NEO}net/neoforged/neoforge/maven-metadata.xml`, 'neoforge.xml'),
      cachedText(`${NEO}net/neoforged/forge/maven-metadata.xml`, 'neoforge-1.20.1.xml'),
    ]);
    return { neo: xmlVersions(neo).filter(v => /^\d+\.\d+\.\d+/.test(v) && !/craftmine/.test(v)), old: xmlVersions(old).filter(v => v.startsWith('1.20.1-')) };
  };

  /** Minecraft versions that each loader supports, for the filters. */
  async function supported(loader) {
    if (META[loader]) return (await list(`${META[loader]}game`, `${loader}-game.json`)).map(v => v.version);
    if (loader === 'forge') return [...new Set((await forgeAll()).map(v => v.split('-')[0]))].filter(forgeWorks);
    if (loader === 'neoforge') { const a = await neoAll(); return [...new Set([...a.neo.map(neoMinecraft), ...(a.old.length ? ['1.20.1'] : [])])]; }
    return [];
  }

  /** Loader versions for one Minecraft version, best first: [{version, stable}]. */
  async function versions(loader, mc) {
    if (META[loader]) {
      return (await list(`${META[loader]}loader/${encodeURIComponent(mc)}`, `${loader}-loader-${mc.replace(/[^\w.-]/g, '_')}.json`))
        .map(v => ({ version: v.loader.version, stable: v.loader.stable ?? !/-/.test(v.loader.version) }));
    }
    if (loader === 'forge') {
      if (!forgeWorks(mc)) return [];
      return (await forgeAll()).filter(v => v.startsWith(`${mc}-`)).sort(byNewest).map(v => ({ version: v.slice(mc.length + 1), stable: true }));
    }
    if (loader === 'neoforge') {
      const a = await neoAll();
      if (mc === '1.20.1') return a.old.sort(byNewest).map(v => ({ version: v.slice(7), stable: true }));
      return a.neo.filter(v => neoMinecraft(v) === mc).sort(byNewest).map(v => ({ version: v, stable: !/alpha|beta/.test(v) }));
    }
    return [];
  }

  async function newest(loader, mc) {
    const all = await versions(loader, mc);
    const pick = all.find(v => v.stable) || all[0];
    if (!pick) throw new Error(`${loader[0].toUpperCase() + loader.slice(1)} doesn't support Minecraft ${mc} yet`);
    return pick.version;
  }

  async function profileLoader(loader, mc, version, base, signal) {
    const id = `${loader}-${version}-${mc}`.replace(/[^\w.+-]/g, '_');
    const file = path.join(dirs.versions, id, `${id}.json`);
    let child = await fsp.readFile(file, 'utf8').then(JSON.parse).catch(() => null);
    if (!child) {
      child = await getJson(`${META[loader]}loader/${encodeURIComponent(mc)}/${encodeURIComponent(version)}/profile/json`, { signal });
      child.id = id;
      await writeAtomic(file, JSON.stringify(child));
    }
    return mergeVersions(base, child);
  }

  async function forgeLike(loader, mc, version, base, ctx) {
    const old = loader === 'neoforge' && mc === '1.20.1';
    const full = loader === 'forge' || old ? `${mc}-${version}` : version;
    const artifact = loader === 'neoforge' && !old ? 'neoforge' : 'forge';
    const group = loader === 'forge' ? 'net/minecraftforge' : 'net/neoforged';
    const id = `${mc}-${loader}-${version}`.replace(/[^\w.+-]/g, '_');
    const dir = path.join(dirs.versions, id), done = path.join(dir, `${id}.json`);
    const ready = await fsp.readFile(done, 'utf8').then(JSON.parse).catch(() => null);
    if (ready && await madeFilesExist(ready)) return mergeVersions(base, ready, { ownJar: true });

    const { signal, onStep = () => {}, onProgress } = ctx;
    const repo = loader === 'forge' ? FORGE : NEO;
    const installer = path.join(dirs.meta, `${artifact}-${full}-installer.jar`);
    onStep(`Downloading ${loader === 'forge' ? 'Forge' : 'NeoForge'}`);
    await downloadAll([{ url: `${repo}${group}/${artifact}/${full}/${artifact}-${full}-installer.jar`, path: installer }], { signal, onProgress });
    const zip = new AdmZip(installer);
    const read = name => { const e = zip.getEntry(name.replace(/^\//, '')); if (!e) throw new Error(`${name} is missing from the installer`); return e.getData(); };
    const profile = JSON.parse(read('install_profile.json').toString('utf8'));
    let child;

    if (profile.versionInfo) {                       // Forge 1.6.4 to 1.12.2
      child = profile.versionInfo;
      child.libraries = child.libraries.filter(l => l.clientreq !== false).map(l => (l.name === profile.install.path
        ? { name: l.name, downloads: { artifact: { path: mavenPath(l.name), url: '' } } }
        : { name: l.name, url: l.url?.replace(/^http:\/\/files\.minecraftforge\.net\/maven\/?/, FORGE).replace(/^http:/, 'https:'), rules: l.rules, natives: l.natives, extract: l.extract }));
      const to = inside(dirs.libraries, mavenPath(profile.install.path));
      await fsp.mkdir(path.dirname(to), { recursive: true });
      await fsp.writeFile(to, read(profile.install.filePath));
    } else {
      child = JSON.parse(read(profile.json || 'version.json').toString('utf8'));
      for (const e of zip.getEntries()) {
        if (!e.isDirectory && e.entryName.startsWith('maven/')) {
          const to = inside(dirs.libraries, e.entryName.slice(6));
          await fsp.mkdir(path.dirname(to), { recursive: true });
          await fsp.writeFile(to, e.getData());
        }
      }
      if (profile.processors?.length) await runProcessors({ profile, read, base, mc, installer, ctx });
    }
    child.id = id;
    if (!await madeFilesExist(child)) throw new Error(`The ${loader} installer didn't finish. Try again.`);
    await writeAtomic(done, JSON.stringify(child));
    await fsp.rm(installer, { force: true });
    return mergeVersions(base, child, { ownJar: true });
  }

  async function madeFilesExist(v) {
    for (const l of v.libraries) {
      const a = l.downloads?.artifact;
      if (a && !a.url && !(await fsp.stat(inside(dirs.libraries, a.path)).catch(() => null))?.size) return false;
    }
    return true;
  }

  async function runProcessors({ profile, read, base, mc, installer, ctx }) {
    const { signal, onStep = () => {}, onProgress } = ctx;
    const jar = mj.clientJar(base);
    onStep('Downloading Minecraft');
    await downloadAll([jar], { signal, onProgress });
    onStep('Downloading Forge libraries');
    await downloadAll(mj.libraries({ libraries: profile.libraries }).jars.filter(j => j.url), { signal, onProgress });
    onStep('Getting Java ready');
    const javaw = await mj.java(base, { signal, onProgress });
    const javaExe = process.platform === 'win32' ? javaw.replace(/javaw\.exe$/, 'java.exe') : javaw;

    const lib = coords => inside(dirs.libraries, mavenPath(coords));
    const tmp = await fsp.mkdtemp(path.join(dirs.meta, 'install-'));
    try {
      const vars = { SIDE: 'client', MINECRAFT_JAR: jar.path, MINECRAFT_VERSION: mc, ROOT: dirs.root, INSTALLER: installer, LIBRARY_DIR: dirs.libraries };
      for (const [k, v] of Object.entries(profile.data || {})) {
        const s = v.client;
        if (/^\[.*\]$/.test(s)) vars[k] = lib(s.slice(1, -1));
        else if (/^'.*'$/.test(s)) vars[k] = s.slice(1, -1);
        else { const to = inside(tmp, s.replace(/^\//, '')); await fsp.mkdir(path.dirname(to), { recursive: true }); await fsp.writeFile(to, read(s)); vars[k] = to; }
      }
      const value = s => /^\[.*\]$/.test(s) ? lib(s.slice(1, -1)) : /^'.*'$/.test(s) ? s.slice(1, -1) : s.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);
      const steps = profile.processors.filter(p => !p.sides || p.sides.includes('client'));
      for (const [i, p] of steps.entries()) {
        signal?.throwIfAborted();
        onStep('Installing the mod loader', i / steps.length);
        const outputs = Object.entries(p.outputs || {}).map(([f, h]) => [value(f), value(h)]);
        const good = async () => { for (const [f, h] of outputs) if ((await hashFile(f).catch(() => '')) !== h) return false; return true; };
        if (outputs.length && await good()) continue;
        const main = new AdmZip(lib(p.jar)).readAsText('META-INF/MANIFEST.MF').replace(/\r?\n /g, '').match(/^Main-Class:\s*(\S+)/m)?.[1];
        await run(javaExe, ['-cp', [p.jar, ...p.classpath].map(lib).join(path.delimiter), main, ...p.args.map(value)], tmp, signal);
        if (outputs.length && !await good()) throw new Error('The mod loader installer made a damaged file. Try again.');
      }
    } finally { await fsp.rm(tmp, { recursive: true, force: true }).catch(() => {}); }
  }

  const run = (exe, args, cwd, signal) => new Promise((ok, no) => {
    const p = spawn(exe, args, { cwd, signal, windowsHide: true });
    let tail = '';
    const keep = d => { tail = (tail + d).slice(-4000); };
    p.stdout.on('data', keep); p.stderr.on('data', keep);
    p.on('error', no);
    p.on('close', code => code === 0 ? ok() : no(Object.assign(new Error('The mod loader installer failed'), { detail: tail })));
  });

  /** Everything needed to launch: vanilla, or vanilla with the loader merged in. */
  async function resolve(mc, loader, version, ctx = {}) {
    const base = { ...await mj.versionJson(mc, ctx.signal), minecraft: mc };
    if (!loader || loader === 'vanilla') return base;
    const v = version || await newest(loader, mc);
    return META[loader] ? profileLoader(loader, mc, v, base, ctx.signal) : forgeLike(loader, mc, v, base, ctx);
  }

  return { supported, versions, newest, resolve };
}

module.exports = { loaders, LOADERS, mergeVersions, neoMinecraft, forgeWorks, byNewest };
