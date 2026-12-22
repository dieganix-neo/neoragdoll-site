// Installs what a profile needs and starts the game.
const path = require('node:path');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const { spawn } = require('node:child_process');
const { downloadAll } = require('./http');
const { flatten, fill } = require('./rules');

const MAVENS = ['https://libraries.minecraft.net/', 'https://maven.minecraftforge.net/', 'https://repo1.maven.org/maven2/'];
// What Mojang's launcher uses for versions that don't bring their own list.
const CLASSIC_GC = ['-XX:+UnlockExperimentalVMOptions', '-XX:+UseG1GC', '-XX:G1NewSizePercent=20', '-XX:G1ReservePercent=20', '-XX:MaxGCPauseMillis=50', '-XX:G1HeapRegionSize=32M'];

/** Splits typed Java arguments, keeping "quoted parts" together. */
const splitArgs = s => [...(s || '').matchAll(/(?:[^\s"]+|"[^"]*")+/g)].map(m => m[0].replace(/"/g, ''));

async function install({ mj, version, gameDir, signal, onStep = () => {}, onProgress, deep = false }) {
  const { jars, natives } = mj.libraries(version);
  onStep('Checking files');
  const { index, files } = await mj.assets(version, signal);
  const jar = mj.clientJar(version);
  const vanilla = path.join(path.dirname(path.dirname(jar.path)), version.minecraft, `${version.minecraft}.jar`);
  if (jar.path !== vanilla && !fs.existsSync(jar.path) && (await fsp.stat(vanilla).catch(() => null))?.size === jar.size) {
    await fsp.mkdir(path.dirname(jar.path), { recursive: true });
    await fsp.copyFile(vanilla, jar.path);
  }
  const libs = [...jars, ...natives].filter(l => l.url).map(l => {
    if (l.sha1) return l;
    const rel = path.relative(mj.librariesDir, l.path).split(path.sep).join('/');
    return { ...l, url: [...new Set([l.url, ...MAVENS.map(m => m + rel)])] };
  });
  const log = version.logging?.client;
  const logFile = log && { ...log.file, path: path.join(mj.assetsDir, 'log_configs', log.file.id) };
  onStep('Downloading Minecraft');
  await downloadAll([jar, ...libs, ...(logFile ? [logFile] : []), ...files], { signal, onProgress, deep });
  onStep('Getting Java ready');
  const java = await mj.java(version, { signal, onProgress });
  await fsp.mkdir(gameDir, { recursive: true });
  const gameAssets = await mj.legacyAssets(version, index, gameDir);
  const nativesDir = path.join(path.dirname(jar.path), 'natives');
  await mj.unpackNatives(natives, nativesDir);
  return { java, jars, jar, nativesDir, gameAssets, logFile };
}

function buildArgs({ version, files, account, gameDir, mj, memory = 4096, javaArgs = '', width, height, fullscreen, server, launcherVersion = '1' }) {
  const features = { has_custom_resolution: Boolean(width && height && !fullscreen), is_quick_play_multiplayer: Boolean(server) };
  const cp = [...new Set([...files.jars.map(j => j.path), files.jar.path])];
  const vars = {
    auth_player_name: account.name, auth_uuid: account.uuid, auth_access_token: account.token || '0',
    auth_session: account.token ? `token:${account.token}:${account.uuid}` : '-', auth_xuid: account.xuid || '', clientid: '',
    user_type: account.type === 'microsoft' ? 'msa' : 'legacy', user_properties: '{}',
    version_name: version.id, version_type: version.type || 'release', game_directory: gameDir,
    assets_root: mj.assetsDir, assets_index_name: version.assetIndex.id, game_assets: files.gameAssets,
    natives_directory: files.nativesDir, launcher_name: 'NEO-Launcher', launcher_version: launcherVersion,
    library_directory: mj.librariesDir, classpath_separator: path.delimiter, classpath: cp.join(path.delimiter),
    resolution_width: width, resolution_height: height, quickPlayMultiplayer: server,
  };
  const own = splitArgs(javaArgs);
  const ownGc = own.some(a => /^-XX:\+Use\w+GC$/.test(a)), ownHeap = own.some(a => a.startsWith('-Xmx'));
  const jvm = [];
  if (!ownHeap) jvm.push(`-Xmx${memory}M`, `-Xms${Math.min(1024, memory)}M`);
  if (!ownGc) {
    const suggested = flatten(version.arguments?.['default-user-jvm'], features).filter(a => !/ErgoHeapSizeLimit|MaxRAMPercentage|AlwaysPreTouch/.test(a));
    jvm.push(...(suggested.length ? suggested : CLASSIC_GC));
  }
  jvm.push(...own);
  if (files.logFile) jvm.push(fill(version.logging.client.argument, { path: files.logFile.path }));
  if (version.arguments?.jvm?.length) jvm.push(...flatten(version.arguments.jvm, features));
  else {
    if (process.platform === 'win32') jvm.push('-XX:HeapDumpPath=MojangTricksIntelDriversForPerformance_javaw.exe_minecraft.exe.heapdump');
    jvm.push('-Djava.library.path=${natives_directory}', '-cp', '${classpath}');
  }
  const game = version.minecraftArguments ? version.minecraftArguments.split(' ') : flatten(version.arguments.game, features);
  if (version.minecraftArguments && features.has_custom_resolution) game.push('--width', '${resolution_width}', '--height', '${resolution_height}');
  if (fullscreen) game.push('--fullscreen');
  if (server && !game.includes('--quickPlayMultiplayer')) {
    const [host, port = '25565'] = server.split(':');
    game.push('--server', host, '--port', port);
  }
  return [...jvm, version.mainClass, ...game].map(a => fill(a, vars));
}

/** Minecraft writes its log as XML events; this turns them back into readable lines. */
function logReader() {
  let buf = '';
  return chunk => {
    buf += chunk;
    const out = [];
    for (;;) {
      const start = buf.indexOf('<log4j:Event');
      if (start === 0) {
        const end = buf.indexOf('</log4j:Event>');
        if (end < 0) break;
        const ev = buf.slice(0, end);
        buf = buf.slice(end + 14).replace(/^\r?\n/, '');
        const at = k => ev.match(new RegExp(`${k}="([^"]*)"`))?.[1] || '';
        const cdata = k => (ev.match(new RegExp(`<log4j:${k}><!\\[CDATA\\[([\\s\\S]*?)\\]\\]></log4j:${k}>`))?.[1] || '').trimEnd();
        const time = new Date(Number(at('timestamp'))).toTimeString().slice(0, 8);
        out.push({ level: at('level') || 'INFO', text: `[${time}] ${cdata('Message')}` });
        const err = cdata('Throwable');
        if (err) out.push({ level: 'ERROR', text: err });
      } else {
        const nl = buf.indexOf('\n');
        if (nl < 0 || (start > 0 && start < nl)) { if (start <= 0) break; out.push({ level: 'INFO', text: buf.slice(0, start).trimEnd() }); buf = buf.slice(start); continue; }
        const line = buf.slice(0, nl).trimEnd(); buf = buf.slice(nl + 1);
        if (line) out.push({ level: /ERROR|FATAL|Exception/.test(line) ? 'ERROR' : /WARN/.test(line) ? 'WARN' : 'INFO', text: line });
      }
    }
    return out;
  };
}

/** Starts Java. The game keeps running if the launcher closes, so its output goes to a file that we follow. */
async function start({ java, args, gameDir, logPath, onLog = () => {}, onExit = () => {} }) {
  let run = args;
  if (args.reduce((n, a) => n + a.length + 3, 0) > 30000 && !/jre-legacy/.test(java)) {
    const file = path.join(path.dirname(logPath), 'launch-args.txt');
    await fsp.mkdir(path.dirname(file), { recursive: true });
    await fsp.writeFile(file, args.map(a => `"${a.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`).join('\n'), { mode: 0o600 });
    run = [`@${file}`];
  }
  await fsp.mkdir(path.dirname(logPath), { recursive: true });
  const fd = fs.openSync(logPath, 'w');
  let child;
  try { child = spawn(java, run, { cwd: gameDir, detached: true, stdio: ['ignore', fd, fd], windowsHide: false }); } finally { fs.closeSync(fd); }
  await new Promise((ok, no) => { child.once('spawn', ok); child.once('error', no); });
  child.unref();
  const read = logReader(), decoder = new TextDecoder();
  let pos = 0, busy = false;
  const poll = async () => {
    if (busy) return; busy = true;
    try {
      const h = await fsp.open(logPath, 'r');
      try {
        const b = Buffer.alloc(256 * 1024);
        for (;;) {
          const { bytesRead } = await h.read(b, 0, b.length, pos);
          if (!bytesRead) break;
          pos += bytesRead;
          const lines = read(decoder.decode(b.subarray(0, bytesRead), { stream: true }));
          if (lines.length) onLog(lines);
        }
      } finally { await h.close(); }
    } catch { /* the file is gone or locked, try next time */ }
    busy = false;
  };
  const timer = setInterval(poll, 400);
  child.on('exit', async code => { clearInterval(timer); while (busy) await new Promise(r => setTimeout(r, 20)); await poll(); onExit(code); });
  return child;
}

module.exports = { install, buildArgs, start, splitArgs, logReader };
