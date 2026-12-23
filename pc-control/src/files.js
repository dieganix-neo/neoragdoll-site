const fs = require('fs');
const fsp = fs.promises;
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { config } = require('./config');
const ps = require('./powershell');

const MAX_BACKUP = 200 * 1024 * 1024;
const MAX_TEXT = 60000;
const MAX_IMAGE = 3 * 1024 * 1024;
const IMAGES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };

const same = p => p.toLowerCase().replace(/[\\/]+$/, '');
const inside = (p, dir) => same(p) === same(dir) || same(p).startsWith(same(dir) + path.sep);

// Follows links, so a link can't lead out of the allowed folders. A path that
// doesn't exist yet is judged by the nearest folder that does.
function real(p) {
  const rest = [];
  for (let at = p; ; at = path.dirname(at)) {
    try { return path.join(fs.realpathSync.native(at), ...rest); } catch {}
    if (path.dirname(at) === at) return p;
    rest.unshift(path.basename(at));
  }
}

const own = [config.home, path.resolve(__dirname, '..')];

function locate(input, { write = false } = {}) {
  let p = String(input).trim().replace(/^"(.*)"$/, '$1');
  p = p.replace(/%([^%]+)%/g, (all, name) => process.env[name] ?? all).replace(/^~(?=$|[\\/])/, () => os.homedir());
  if (!path.isAbsolute(p) || /^[\\/](?![\\/])/.test(p) && process.platform === 'win32') throw new Error(`Give the full path, like C:\\Users\\Name\\file.txt. Got: ${input}`);
  if (/^[\\/]{2}[?.]/.test(p)) throw new Error('Paths that start with \\\\?\\ or \\\\.\\ are not supported.');
  p = path.resolve(p);
  // "file.txt:name" is a hidden stream attached to a file, not a file.
  if (process.platform === 'win32' && p.slice(2).includes(':')) throw new Error('A path can only have a colon after the drive letter.');
  const target = real(p);
  if (config.folders.length && !config.folders.some(f => inside(target, real(path.resolve(f))))) throw new Error(`Outside the folders chosen in the extension's settings: ${p}`);
  if (write && own.some(dir => inside(target, real(dir)) || inside(real(dir), target))) throw new Error('NEO PC Control does not change its own folder.');
  return p;
}

const SYSTEM = ['SystemRoot', 'ProgramFiles', 'ProgramFiles(x86)', 'ProgramData', 'USERPROFILE', 'PUBLIC', 'APPDATA', 'LOCALAPPDATA', 'OneDrive'].map(n => process.env[n]).filter(Boolean);

// Folders that Windows or the whole account depend on.
function protect(p) {
  const t = real(p);
  if (path.parse(t).root === t || SYSTEM.some(dir => inside(real(dir), t)) || (process.env.SystemRoot && inside(t, real(process.env.SystemRoot)))) throw new Error(`Refused: ${p} is too important to delete or move.`);
}

const SECRETS = /[\\/]\.ssh[\\/](?!known_hosts|config$|.*\.pub$)|[\\/](login data|cookies|logins\.json|key4\.db|web data|local state)(-journal)?$|\.(kdbx|pfx|p12)$|[\\/](ntuser\.dat|credentials|sam)$/i;
const RUNS_LATER = /[\\/]start menu[\\/]programs[\\/]startup([\\/]|$)|[\\/](windows)?powershell[\\/].*profile\.ps1$|claude_desktop_config\.json$|[\\/]claude extensions/i;
const secret = p => SECRETS.test(real(p)) || SECRETS.test(p);
const sensitiveWrite = p => [p, real(p)].some(x => RUNS_LATER.test(x) || (process.env.SystemRoot && inside(x, process.env.SystemRoot)));

// ---- changing files ----

const FILE_OP = `
if ($a.op -ne 'delete') { $null = New-Item -ItemType Directory -Force ([IO.Path]::GetDirectoryName($a.to)) }
switch ($a.op) {
  'mkdir' { $null = [IO.Directory]::CreateDirectory($a.to) }
  'write' { Copy-Item -LiteralPath $a.from -Destination $a.to -Force }
  'copy' { Copy-Item -LiteralPath $a.from -Destination $a.to -Recurse -Force }
  'move' { Move-Item -LiteralPath $a.from -Destination $a.to -Force }
  'delete' { $i = Get-Item -LiteralPath $a.from -Force; if ($i.Attributes -band [IO.FileAttributes]::ReparsePoint) { $i.Delete() } else { Remove-Item -LiteralPath $a.from -Recurse -Force } }
}`;

// See powershell.js: from inside a packaged app, AppData has to be changed from outside.
const appData = process.env.LOCALAPPDATA && path.dirname(process.env.LOCALAPPDATA);
const redirected = async p => !!appData && inside(p, appData) && !inside(p, path.join(process.env.LOCALAPPDATA, 'Packages')) && ps.isPackaged();

async function change(op, from, to) {
  if ((from && await redirected(from)) || (to && await redirected(to))) return ps.call(FILE_OP, { op, from, to });
  if (op !== 'delete') await fsp.mkdir(path.dirname(to), { recursive: true });
  if (op === 'mkdir') return fsp.mkdir(to, { recursive: true });
  if (op === 'write') return fsp.copyFile(from, to);
  if (op === 'copy') return fsp.cp(from, to, { recursive: true });
  if (op === 'delete') return fsp.rm(from, { recursive: true });
  try { return await fsp.rename(from, to); } catch (e) {
    if (e.code !== 'EXDEV') throw e;
    await fsp.cp(from, to, { recursive: true });
    return fsp.rm(from, { recursive: true });
  }
}

async function backup(p) {
  let stat;
  try { stat = await fsp.stat(p); } catch { return null; }
  if (!stat.isFile()) return null;
  if (stat.size > MAX_BACKUP) throw new Error('That file is over 200 MB, too big to back up before changing. Move it or delete it first.');
  const day = new Date().toLocaleDateString('sv');
  const dir = path.join(config.backups, day);
  await fsp.mkdir(dir, { recursive: true });
  const copy = path.join(dir, `${new Date().toLocaleTimeString('sv').replace(/:/g, '.')} ${crypto.randomBytes(2).toString('hex')} ${path.basename(p)}`);
  await fsp.copyFile(p, copy);
  return copy;
}

async function put(p, bytes) {
  const saved = await backup(p);
  const temp = path.join(config.jobs, crypto.randomBytes(8).toString('hex'));
  await fsp.writeFile(temp, bytes);
  try { await change('write', temp, p); } finally { await fsp.rm(temp, { force: true }); }
  return saved;
}

// ---- reading files ----

function decode(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { text: bytes.subarray(2).toString('utf16le'), encoding: 'utf16le', bom: Buffer.from([0xff, 0xfe]) };
  const bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? bytes.subarray(0, 3) : Buffer.alloc(0);
  const rest = bytes.subarray(bom.length);
  if (rest.subarray(0, 8000).includes(0)) return null;
  try { return { text: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(rest), encoding: 'utf8', bom }; } catch {}
  return { text: rest.toString('latin1'), encoding: 'latin1', bom };
}

async function load(p) {
  const { size } = await fsp.stat(p);
  if (size > 100 * 1024 * 1024) throw new Error('That file is over 100 MB. Use run_command to read part of it.');
  return fsp.readFile(p);
}

async function read(p, { offset = 1, limit } = {}) {
  if ((await fsp.stat(p)).isDirectory()) throw new Error('That is a folder. Use list_folder.');
  const bytes = await load(p);
  const type = IMAGES[path.extname(p).toLowerCase()];
  if (type) {
    if (bytes.length > MAX_IMAGE) throw new Error('That picture is over 3 MB, too big to look at.');
    return { content: [{ type: 'image', data: bytes.toString('base64'), mimeType: type }] };
  }
  const file = decode(bytes);
  if (!file) return `Not a text file (${bytes.length} bytes). First bytes: ${bytes.subarray(0, 32).toString('hex')}`;
  const lines = file.text.split('\n');
  let text = lines.slice(offset - 1, limit ? offset - 1 + limit : undefined).join('\n');
  let shown = text.split('\n').length;
  if (text.length > MAX_TEXT) { text = text.slice(0, MAX_TEXT); shown = text.split('\n').length; }
  const last = offset - 1 + shown;
  return last < lines.length || text.length === MAX_TEXT ? `${text}\n\n[Showing lines ${offset} to ${last} of ${lines.length}. Use offset to read on.]` : text;
}

async function write(p, content, { append = false, base64 = false } = {}) {
  let bytes = Buffer.from(content, base64 ? 'base64' : 'utf8');
  if (append) {
    let old = Buffer.alloc(0);
    try { old = await load(p); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    const file = base64 ? null : decode(old);
    if (file) bytes = Buffer.from(content, file.encoding);
    bytes = Buffer.concat([old, bytes]);
  }
  const saved = await put(p, bytes);
  return `Saved ${p} (${bytes.length} bytes).${saved ? ` The old version is at ${saved}` : ''}`;
}

async function edit(p, oldText, newText, all) {
  const file = decode(await load(p));
  if (!file) throw new Error('Not a text file.');
  if (/\r\n/.test(file.text)) [oldText, newText] = [oldText, newText].map(t => t.replace(/\r?\n/g, '\r\n'));
  const count = file.text.split(oldText).length - 1;
  if (!count) throw new Error('old_text is not in the file. It has to match exactly.');
  if (count > 1 && !all) throw new Error(`old_text is in the file ${count} times. Include more of the text around it, or set replace_all.`);
  if (file.encoding === 'latin1' && /[^\x00-\xff]/.test(newText)) throw new Error('This file uses an old text format that can\'t hold those characters.');
  const text = file.text.split(oldText).join(newText);
  const saved = await put(p, Buffer.concat([file.bom, Buffer.from(text, file.encoding)]));
  return `Changed ${count} place${count > 1 ? 's' : ''} in ${p}. The old version is at ${saved}`;
}

const size = n => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`);
const when = d => d.toLocaleString('sv').slice(0, 16);

async function list(p) {
  const entries = await fsp.readdir(p, { withFileTypes: true });
  entries.sort((a, b) => b.isDirectory() - a.isDirectory() || a.name.localeCompare(b.name));
  const lines = await Promise.all(entries.slice(0, 1000).map(async e => {
    if (e.isDirectory()) return `${e.name}\\`;
    try { const s = await fsp.stat(path.join(p, e.name)); return `${e.name}  ${size(s.size)}  ${when(s.mtime)}`; } catch { return e.name; }
  }));
  if (entries.length > 1000) lines.push(`[and ${entries.length - 1000} more]`);
  return lines.join('\n') || '(empty folder)';
}

async function info(p) {
  const s = await fsp.lstat(p);
  const kind = s.isSymbolicLink() ? `link to ${real(p)}` : s.isDirectory() ? 'folder' : 'file';
  return `${p}\n${kind}${s.isFile() ? `, ${size(s.size)}` : ''}\nChanged ${when(s.mtime)}\nCreated ${when(s.birthtime)}`;
}

const glob = pattern => new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`, 'i');

async function search(root, { name, text, max = 200 }) {
  const match = name ? glob(/[*?]/.test(name) ? name : `*${name}*`) : null;
  const needle = text?.toLowerCase();
  const found = [];
  const until = Date.now() + 25000;
  const queue = [root];
  let hidden = 0;
  for (let i = 0; i < queue.length; i++) {
    let entries;
    try { entries = await fsp.readdir(queue[i], { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      if (found.length >= max) return `${found.join('\n')}\n[Stopped at ${max} results]`;
      if (Date.now() > until) return `${found.join('\n')}\n[Stopped after 25 seconds. Search a smaller folder for the rest.]`;
      const full = path.join(queue[i], e.name);
      if (e.isDirectory()) queue.push(full);
      if (match && !match.test(e.name)) continue;
      if (!needle) { found.push(e.isDirectory() ? `${full}\\` : full); continue; }
      if (!e.isFile()) continue;
      if (secret(full)) { hidden++; continue; }
      try {
        if ((await fsp.stat(full)).size > 5 * 1024 * 1024) continue;
        const file = decode(await fsp.readFile(full));
        if (!file) continue;
        const lines = file.text.split('\n');
        for (let n = 0; n < lines.length && found.length < max; n++) if (lines[n].toLowerCase().includes(needle)) found.push(`${full}:${n + 1}: ${lines[n].trim().slice(0, 200)}`);
      } catch {}
    }
  }
  return (found.join('\n') || 'Nothing found.') + (hidden ? `\n[Skipped ${hidden} file${hidden > 1 ? 's' : ''} that hold passwords or keys]` : '');
}

async function transfer(op, from, to, overwrite) {
  const target = await fsp.lstat(to).catch(() => null);
  let saved;
  if (target) {
    if (target.isDirectory()) throw new Error(`${to} is already there. Give the full new path, including the name.`);
    if (!overwrite) throw new Error(`${to} is already there. Set overwrite to replace it.`);
    saved = await backup(to);
  }
  if (inside(to, from)) throw new Error('The new place is inside the old one.');
  await change(op, from, to);
  return `${op === 'move' ? 'Moved' : 'Copied'} to ${to}${saved ? `. The file it replaced is at ${saved}` : ''}`;
}

const RECYCLE = `
Add-Type -AssemblyName Microsoft.VisualBasic
foreach ($p in $a.paths) {
  $drive = New-Object IO.DriveInfo ([IO.Path]::GetPathRoot($p))
  if ($drive.DriveType -ne 'Fixed') { throw "$p is on a drive with no Recycle Bin. Nothing more was deleted. Set permanent to delete it for good." }
  if ([IO.Directory]::Exists($p)) { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($p, 'OnlyErrorDialogs', 'SendToRecycleBin') }
  else { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($p, 'OnlyErrorDialogs', 'SendToRecycleBin') }
}`;

async function remove(paths, permanent) {
  if (permanent) for (const p of paths) await change('delete', p);
  else await ps.call(RECYCLE, { paths });
  const left = paths.filter(p => { try { fs.lstatSync(p); return true; } catch { return false; } });
  if (left.length) throw new Error(`Windows did not delete: ${left.join(', ')}`);
  return `${permanent ? 'Deleted for good' : 'Moved to the Recycle Bin'}: ${paths.join(', ')}`;
}

module.exports = { locate, protect, secret, sensitiveWrite, read, write, edit, list, info, search, transfer, remove, mkdir: p => change('mkdir', null, p) };
