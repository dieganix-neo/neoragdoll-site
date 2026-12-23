// The launcher's brain, without any window: used by the app and by the tests.
const path = require('node:path');
const fs = require('node:fs');
const { mojang } = require('./core/mojang');
const { loaders } = require('./core/loaders');
const { packs } = require('./core/packs');
const { install, buildArgs, start } = require('./core/launch');

function engine(root) {
  const dirs = { root, meta: 'meta', versions: 'versions', libraries: 'libraries', assets: 'assets', runtimes: 'java', packs: 'packs' };
  for (const k of Object.keys(dirs)) if (k !== 'root') { dirs[k] = path.join(root, dirs[k]); fs.mkdirSync(dirs[k], { recursive: true }); }
  const mj = mojang(dirs), ld = loaders(dirs, mj), pk = packs(dirs, ld);

  /** Installs whatever is missing, then starts the game. */
  async function play({ mc, loader = 'vanilla', loaderVersion, pack, gameDir, account, settings = {}, server, signal, deep, onStep = () => {}, onProgress, onLog, onExit, launcherVersion, quietErrors }) {
    onStep('Getting ready');
    const version = await ld.resolve(mc, loader, loaderVersion, { signal, onStep, onProgress });
    const files = await install({ mj, version, gameDir, signal, onStep, onProgress, deep });
    if (pack) { onStep('Downloading mods'); await pk.sync(pack, { signal, onProgress }); }
    signal?.throwIfAborted();
    // Without its own error window, Fabric closes right away and the launcher can say what is wrong.
    if (quietErrors) settings = { ...settings, javaArgs: `${settings.javaArgs || ''} -Dfabric.noGui=true` };
    const args = buildArgs({ ...settings, version, files, account, gameDir, mj, server, launcherVersion });
    onStep('Starting Minecraft');
    return start({ java: files.java, args, gameDir, logPath: path.join(gameDir, 'logs', 'neo-launcher.log'), onLog, onExit });
  }
  return { dirs, mj, ld, pk, play };
}

module.exports = { engine };
