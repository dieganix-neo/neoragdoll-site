// Minecraft versions, straight from Mojang: the list, each version's files, assets and Java.
const path = require('node:path');
const fsp = require('node:fs/promises');
const { execFile } = require('node:child_process');
const AdmZip = require('adm-zip');
const { cachedJson, downloadAll, writeAtomic, pool } = require('./http');
const { allowed, mavenPath, env, archFor, OS_NAME } = require('./rules');

const MANIFEST = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
const JAVA_ALL = 'https://piston-meta.mojang.com/v1/products/java-runtime/2ec0cc96c44e5a76b9c8b7c39df7210883d12871/all.json';
const LIBRARIES = 'https://libraries.minecraft.net/';
const RESOURCES = 'https://resources.download.minecraft.net/';

const inside = (root, rel) => {
  const p = path.resolve(root, rel);
  if (p !== path.resolve(root) && !p.startsWith(path.resolve(root) + path.sep)) throw new Error(`Unsafe path: ${rel}`);
  return p;
};

function mojang(dirs) {
  const manifest = () => cachedJson(MANIFEST, path.join(dirs.meta, 'versions.json'), { maxAge: 10 * 60000 });

  async function versionJson(id, signal) {
    const file = path.join(dirs.versions, id, `${id}.json`);
    const entry = (await manifest()).versions.find(v => v.id === id);
    if (!entry) {
      try { return JSON.parse(await fsp.readFile(file, 'utf8')); } catch { throw new Error(`Minecraft ${id} isn't in Mojang's list`); }
    }
    await downloadAll([{ url: entry.url, path: file, sha1: entry.sha1 }], { signal });
    return JSON.parse(await fsp.readFile(file, 'utf8'));
  }

  /** Library jars for the classpath, plus old-style native jars that must be unpacked. */
  function libraries(version) {
    const jars = [], natives = [], e = env(), arch = archFor(version);
    for (const lib of version.libraries) {
      if (!allowed(lib.rules)) continue;
      const add = (list, art, name) => {
        const rel = art?.path || mavenPath(name);
        const base = lib.url ? lib.url.replace(/\/?$/, '/') : LIBRARIES;
        // Files made on this computer by the Forge installer have an empty address.
        const url = art ? art.url : base + rel;
        list.push({ name, url, path: inside(dirs.libraries, rel), sha1: art?.sha1 || lib.sha1, size: art?.size ?? lib.size, exclude: lib.extract?.exclude || [] });
      };
      const classifier = lib.natives?.[OS_NAME]?.replace('${arch}', e.arch === 'x86' ? '32' : '64');
      if (classifier) {
        const art = lib.downloads?.classifiers?.[classifier];
        if (art || !lib.downloads) add(natives, art, `${lib.name}:${classifier}`);
      }
      if (lib.downloads ? lib.downloads.artifact : !lib.natives) {
        // New versions list the natives of every processor type for Windows; keep ours.
        const c = (lib.name.split(':')[3] || '').match(/^natives-(?:windows|linux|macos)(?:-(x86|arm64|aarch_64))?$/);
        if (c) {
          const mine = e.arch === 'x86' ? 'x86' : arch === 'arm64' ? 'arm64' : undefined;
          if (c[1] && c[1].replace('aarch_64', 'arm64') !== mine) continue;
        }
        add(jars, lib.downloads?.artifact, lib.name);
      }
    }
    return { jars, natives };
  }

  const clientJar = version => ({
    path: path.join(dirs.versions, version.jar || version.id, `${version.jar || version.id}.jar`),
    url: version.downloads.client.url, sha1: version.downloads.client.sha1, size: version.downloads.client.size,
  });

  async function assets(version, signal) {
    const ix = version.assetIndex;
    const file = path.join(dirs.assets, 'indexes', `${ix.id}.json`);
    await downloadAll([{ url: ix.url, path: file, sha1: ix.sha1, size: ix.size }], { signal });
    const index = JSON.parse(await fsp.readFile(file, 'utf8'));
    const files = Object.values(index.objects).map(({ hash, size }) => {
      if (!/^[0-9a-f]{40}$/.test(hash)) throw new Error('Bad asset list');
      const rel = `${hash.slice(0, 2)}/${hash}`;
      return { url: RESOURCES + rel, path: path.join(dirs.assets, 'objects', rel), sha1: hash, size };
    });
    return { index, files };
  }

  /** Versions before 1.7.3 want their sounds as real files with real names. */
  async function legacyAssets(version, index, gameDir) {
    if (!index.virtual && !index.map_to_resources) return path.join(dirs.assets, 'virtual', 'legacy');
    const root = index.map_to_resources ? path.join(gameDir, 'resources') : path.join(dirs.assets, 'virtual', version.assetIndex.id);
    await pool(Object.entries(index.objects), 32, async ([name, { hash, size }]) => {
      const to = inside(root, name);
      const st = await fsp.stat(to).catch(() => null);
      if (st?.size === size) return;
      await fsp.mkdir(path.dirname(to), { recursive: true });
      await fsp.copyFile(path.join(dirs.assets, 'objects', hash.slice(0, 2), hash), to);
    });
    return root;
  }

  async function unpackNatives(natives, to) {
    await fsp.mkdir(to, { recursive: true });
    for (const n of natives) {
      for (const entry of new AdmZip(n.path).getEntries()) {
        if (entry.isDirectory || n.exclude.some(x => entry.entryName.startsWith(x)) || entry.entryName.startsWith('META-INF/')) continue;
        const out = inside(to, entry.entryName);
        const st = await fsp.stat(out).catch(() => null);
        if (st?.size === entry.header.size) continue;
        await fsp.mkdir(path.dirname(out), { recursive: true });
        await fsp.writeFile(out, entry.getData());
      }
    }
  }

  // ---------- Java ----------
  const platforms = arch => {
    if (process.platform === 'win32') return { ia32: ['windows-x86'], arm64: ['windows-arm64', 'windows-x64'] }[process.arch] || ['windows-x64'];
    if (process.platform === 'darwin') return arch === 'arm64' ? ['mac-os-arm64'] : ['mac-os'];
    return process.arch === 'ia32' ? ['linux-i386'] : ['linux'];
  };

  const javaBin = home => process.platform === 'win32' ? path.join(home, 'bin', 'javaw.exe')
    : process.platform === 'darwin' ? path.join(home, 'jre.bundle', 'Contents', 'Home', 'bin', 'java') : path.join(home, 'bin', 'java');

  /** Apple's Rosetta runs Intel programs on Apple chips. It isn't on a new Mac until something asks for it. */
  const needRosetta = () => new Promise((ok, no) => execFile('/usr/bin/arch', ['-x86_64', '/usr/bin/true'], err => {
    if (!err) return ok();
    no(new Error('Minecraft before 1.19 needs Rosetta on this Mac, a free part of macOS. Open the Terminal app, paste this and press Return, then try again: softwareupdate --install-rosetta'));
  }));

  /** Downloads Mojang's own Java for this version and returns the program to run. */
  async function java(version, { signal, onProgress } = {}) {
    const component = version.javaVersion?.component || 'jre-legacy';
    const arch = archFor(version), intel = arch !== process.arch;
    if (intel) await needRosetta();
    const home = path.join(dirs.runtimes, intel ? `${component}-${arch}` : component), stamp = path.join(home, '.neo-version');
    const all = await cachedJson(JAVA_ALL, path.join(dirs.meta, 'java.json'), { maxAge: 6 * 3600000, signal });
    const found = platforms(arch).map(p => all[p]?.[component]?.[0]).find(Boolean);
    if (!found) throw new Error(`Mojang has no Java (${component}) for this computer`);
    if ((await fsp.readFile(stamp, 'utf8').catch(() => '')) === found.manifest.sha1) return javaBin(home);
    const mf = path.join(dirs.meta, `java-${path.basename(home)}.json`);
    await downloadAll([{ url: found.manifest.url, path: mf, sha1: found.manifest.sha1 }], { signal });
    const { files } = JSON.parse(await fsp.readFile(mf, 'utf8'));
    const list = [], links = [];
    for (const [rel, f] of Object.entries(files)) {
      const to = inside(home, rel);
      if (f.type === 'file') list.push({ ...f.downloads.raw, path: to, exec: f.executable });
      else if (f.type === 'link') links.push([to, f.target]);
      else await fsp.mkdir(to, { recursive: true });
    }
    await downloadAll(list, { signal, onProgress, deep: true });
    if (process.platform !== 'win32') for (const [to, target] of links) {
      inside(home, path.relative(home, path.resolve(path.dirname(to), target)));
      await fsp.mkdir(path.dirname(to), { recursive: true });
      await fsp.symlink(target, to).catch(err => { if (err.code !== 'EEXIST') throw err; });
    }
    await writeAtomic(stamp, found.manifest.sha1);
    return javaBin(home);
  }

  return { librariesDir: dirs.libraries, assetsDir: dirs.assets, manifest, versionJson, libraries, clientJar, assets, legacyAssets, unpackNatives, java };
}

module.exports = { mojang, inside };
