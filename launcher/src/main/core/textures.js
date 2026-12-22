// Gets single textures out of Mojang's own client jar, without downloading all of it:
// it reads the jar's list of files first, then only the parts that hold those textures.
// They are kept on this computer, so this happens once.
const fsp = require('node:fs/promises');
const zlib = require('node:zlib');
const { request, writeAtomic, pool } = require('./http');

// Minecraft 26.4.1. The address contains the file's hash, so it never changes.
const JAR = { url: 'https://piston-data.mojang.com/v1/objects/c51ee711a01fe08367403248f57ab6be85b372ac/client.jar', size: 42629497 };

async function part(from, to, signal) {
  const res = await request(JAR.url, { headers: { Range: `bytes=${from}-${to - 1}` }, signal, timeout: 60000 });
  if (res.status !== 206) { await res.body?.cancel(); throw new Error('Mojang’s server didn’t send the icons'); }
  return Buffer.from(await res.arrayBuffer());
}

/** Reads the list at the end of a zip: name -> where its data is. */
async function listing(signal) {
  const tail = await part(JAR.size - 66000, JAR.size, signal), end = tail.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
  if (end < 0) throw new Error('Couldn’t read Minecraft’s files');
  const size = tail.readUInt32LE(end + 12), at = tail.readUInt32LE(end + 16), dir = await part(at, at + size, signal), files = new Map();
  for (let p = 0; p + 46 <= dir.length && dir.readUInt32LE(p) === 0x02014b50;) {
    const n = dir.readUInt16LE(p + 28);
    files.set(dir.toString('utf8', p + 46, p + 46 + n), { method: dir.readUInt16LE(p + 10), crc: dir.readUInt32LE(p + 16), packed: dir.readUInt32LE(p + 20), at: dir.readUInt32LE(p + 42) });
    p += 46 + n + dir.readUInt16LE(p + 30) + dir.readUInt16LE(p + 32);
  }
  return files;
}

async function download(names, signal) {
  const files = await listing(signal);
  const want = names.map(name => {
    const f = files.get(`assets/minecraft/textures/${name}.png`);
    if (!f) throw new Error(`Minecraft has no texture called ${name}`);
    return { name, ...f, end: f.at + 30 + 300 + f.packed };   // 300: room for the name in front of the data
  }).sort((a, b) => a.at - b.at);
  const runs = [];
  for (const f of want) {
    const last = runs.at(-1);
    if (last && f.at - last.end < 60000) { last.end = Math.max(last.end, f.end); last.files.push(f); } else runs.push({ at: f.at, end: f.end, files: [f] });
  }
  const out = {};
  await pool(runs, 8, async run => {
    const buf = await part(run.at, Math.min(run.end, JAR.size), signal);
    for (const f of run.files) {
      const p = f.at - run.at, start = p + 30 + buf.readUInt16LE(p + 26) + buf.readUInt16LE(p + 28), raw = buf.subarray(start, start + f.packed);
      const png = f.method === 8 ? zlib.inflateRawSync(raw) : raw;
      if (zlib.crc32(png) !== f.crc) throw new Error('An icon arrived damaged');
      out[f.name] = `data:image/png;base64,${png.toString('base64')}`;
    }
  });
  return out;
}

/** The textures as data addresses, from this computer when they are already here. */
async function textures(names, file, { signal } = {}) {
  if (!names.every(n => /^(block|item|entity)\/[a-z0-9_/]+$/.test(n))) throw new Error('No such texture');
  let have = {};
  try { have = JSON.parse(await fsp.readFile(file, 'utf8')); } catch { /* first time */ }
  const missing = names.filter(n => !have[n]);
  if (missing.length) { have = { ...have, ...await download(missing, signal) }; await writeAtomic(file, JSON.stringify(have)); }
  return Object.fromEntries(names.map(n => [n, have[n]]));
}

module.exports = { textures };
