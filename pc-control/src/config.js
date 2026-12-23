// Settings come from the extension's page in Claude. Claude's own tools can't
// change them, and the folder below is off limits to the file tools.
const fs = require('fs');
const os = require('os');
const path = require('path');

const on = (value, fallback) => (/^(true|false)$/i.test(value || '') ? /^true$/i.test(value) : fallback);

// In the user folder, not AppData, where Windows hides what packaged apps write.
const home = path.join(process.env.USERPROFILE || os.homedir(), 'NEO PC Control');

const config = {
  home,
  jobs: path.join(home, 'jobs'),
  backups: path.join(home, 'backups'),
  log: path.join(home, 'log.txt'),
  offSwitch: path.join(home, 'OFF'),
  askRisky: on(process.env.NEO_ASK_RISKY, true),
  askAll: on(process.env.NEO_ASK_ALL, false),
  allowCommands: on(process.env.NEO_ALLOW_COMMANDS, true),
  // An empty setting arrives as "" or as the unreplaced "${user_config.folders}".
  folders: process.argv.slice(2).filter(a => a && !a.startsWith('${') && path.isAbsolute(a)),
};

const README = `NEO PC Control

Turn off.bat   stops Claude from doing anything on this PC, straight away
Turn on.bat    lets Claude work here again
log.txt        everything Claude did, newest at the bottom
backups        copies of files and registry keys from before Claude changed them

More settings are in the Claude app, under Settings > Extensions > NEO PC Control.
`;

function prepare() {
  for (const dir of [config.jobs, config.backups]) fs.mkdirSync(dir, { recursive: true });
  const put = (name, text) => { const p = path.join(home, name); if (!fs.existsSync(p)) fs.writeFileSync(p, text.replace(/\r?\n/g, '\r\n')); };
  put('Turn off.bat', '@echo off\necho off> "%~dp0OFF"\necho NEO PC Control is OFF. Claude can no longer do anything on this PC.\npause\n');
  put('Turn on.bat', '@echo off\nif exist "%~dp0OFF" del "%~dp0OFF"\necho NEO PC Control is ON.\npause\n');
  put('Read me.txt', README);
  const week = Date.now() - 7 * 864e5;
  for (const f of fs.readdirSync(config.jobs)) {
    const p = path.join(config.jobs, f);
    try { if (fs.statSync(p).mtimeMs < week) fs.unlinkSync(p); } catch {}
  }
}

const isOff = () => fs.existsSync(config.offSwitch);

module.exports = { config, prepare, isOff };
