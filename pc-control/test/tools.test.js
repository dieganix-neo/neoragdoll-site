// Runs the tools for real, with a stand-in for the Allow window. These change
// Windows settings, so they only run on GitHub's throwaway machines.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const skip = !(process.platform === 'win32' && process.env.GITHUB_ACTIONS) && 'only on GitHub\'s Windows machines';
const work = fs.mkdtempSync(path.join(os.tmpdir(), "neo it's [test] "));
const realHome = process.env.USERPROFILE;
process.env.USERPROFILE = fs.mkdtempSync(path.join(os.tmpdir(), "neo it's home "));
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { InMemoryTransport } = require('@modelcontextprotocol/sdk/inMemory.js');
const { config, prepare } = require('../src/config');
const { createServer } = require('../src/server');
const { commandRisk } = require('../src/risk');
const files = require('../src/files');
const pc = require('../src/pc');

let client;
let asked = [];
let answer = true;
const at = name => path.join(work, name);
const KEY = 'HKCU\\Software\\NeoPcControlTest';

async function use(name, args = {}) {
  const r = await client.callTool({ name, arguments: args });
  const c = r.content[0];
  return { ok: !r.isError, text: c.text, image: c.type === 'image' ? c : null };
}
async function good(name, args) { const r = await use(name, args); assert.ok(r.ok, `${name}: ${r.text}`); return r.text; }
async function bad(name, args, match) { const r = await use(name, args); assert.ok(!r.ok, `${name} should have failed: ${r.text}`); assert.match(r.text, match); }

before(async () => {
  prepare();
  const [a, b] = InMemoryTransport.createLinkedPair();
  await createServer({ ask: async (title, detail) => { asked.push(`${title}\n${detail}`); return answer; } }).connect(a);
  client = new Client({ name: 'test', version: '1' });
  await client.connect(b);
});
beforeEach(() => { asked = []; answer = true; });
after(async () => { await client?.close(); fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); });

test('risky commands are spotted, everyday ones are not', () => {
  for (const c of ['del a.txt', 'Remove-Item a', 'ls | rm', 'r`m a', 'reg add HKCU\\x', 'Set-ItemProperty HKCU:\\x a 1', 'sc.exe stop spooler', 'Stop-Service a', 'shutdown /s', '[IO.File]::Delete("a")', 'winget install x', 'python -c "import shutil; shutil.rmtree(1)"', 'Start-Process a -Verb RunAs', 'cmd /c "rd /s a"', 'type "$HOME\\NEO PC Control\\log.txt"']) assert.ok(commandRisk(c).length, c);
  for (const c of ['Get-ChildItem C:\\Users', 'git status', 'npm run format', 'npm run build', 'Get-Service', 'type model.txt', 'Get-Process | Format-Table', 'echo hello > a.txt', 'node server.js']) assert.deepEqual(commandRisk(c), [], c);
});

// Only asks the guard. Nothing here is ever handed to the delete tool.
test('folders Windows depends on are refused', { skip }, () => {
  for (const p of ['C:\\', 'C:\\Windows', 'C:\\Windows\\System32\\drivers', 'C:\\Users', 'C:\\Program Files', process.env.USERPROFILE, realHome.slice(0, realHome.lastIndexOf('\\')), process.env.APPDATA, path.dirname(process.env.APPDATA)]) assert.throws(() => files.protect(p), /too important/, p);
  assert.doesNotThrow(() => files.protect(at('anything')));
  for (const k of ['HKCU\\Software', 'HKCU\\Software\\Microsoft', 'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion', 'HKLM\\SYSTEM\\CurrentControlSet', 'HKCR\\.exe']) assert.throws(() => pc.protectKey(pc.key(k)), /too important/, k);
  assert.doesNotThrow(() => pc.protectKey(pc.key(KEY)));
});

test('files: write, read, edit, append, back up', { skip }, async () => {
  const f = at('sub\\héllo.txt');
  await good('write_file', { path: f, content: 'one\r\ntwo\r\nthree' });
  assert.equal(await good('read_file', { path: f }), 'one\r\ntwo\r\nthree');
  assert.match(await good('read_file', { path: f, offset: 2, limit: 1 }), /^two\r?\n\n\[Showing lines 2 to 2 of 3/);
  const said = await good('edit_file', { path: f, old_text: 'one\ntwo', new_text: '1\n2 €' });
  assert.equal(fs.readFileSync(f, 'utf8'), '1\r\n2 €\r\nthree');
  assert.equal(fs.readFileSync(said.match(/old version is at (.*)$/)[1], 'utf8'), 'one\r\ntwo\r\nthree');
  await good('write_file', { path: f, content: '!', append: true });
  assert.ok(fs.readFileSync(f, 'utf8').endsWith('three!'));
  await bad('edit_file', { path: f, old_text: 'nope', new_text: '' }, /not in the file/);
  await bad('read_file', { path: at('missing.txt') }, /Not found/);
  await bad('read_file', { path: 'relative.txt' }, /full path/);
  const wide = at('utf16.txt');
  fs.writeFileSync(wide, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('abc', 'utf16le')]));
  await good('edit_file', { path: wide, old_text: 'b', new_text: 'é' });
  assert.deepEqual(fs.readFileSync(wide), Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('aéc', 'utf16le')]));
  assert.ok((await use('read_file', { path: path.join(__dirname, '../icon.png') })).image);
  assert.deepEqual(asked, []);
});

test('files: list, search, move, copy', { skip }, async () => {
  await good('create_folder', { path: at('a\\b') });
  await good('write_file', { path: at('a\\b\\find me.txt'), content: 'x\nThe Needle here' });
  assert.match(await good('list_folder', { path: at('a') }), /b\\/);
  assert.match(await good('search_files', { path: work, name: '*me.txt' }), /find me\.txt/);
  assert.match(await good('search_files', { path: work, text: 'needle' }), /find me\.txt:2: The Needle/);
  await good('copy_file', { from: at('a'), to: at('c') });
  await good('move_file', { from: at('c\\b\\find me.txt'), to: at('c\\moved.txt') });
  assert.ok(fs.existsSync(at('c\\moved.txt')) && fs.existsSync(at('a\\b\\find me.txt')));
  await bad('copy_file', { from: at('a\\b\\find me.txt'), to: at('c\\moved.txt') }, /already there/);
  await good('copy_file', { from: at('a\\b\\find me.txt'), to: at('c\\moved.txt'), overwrite: true });
  assert.match(await good('file_info', { path: at('c\\moved.txt') }), /file, 17 B/);
});

test('deleting asks first and uses the Recycle Bin', { skip }, async () => {
  const f = at("bin 'me' [1].txt");
  await good('write_file', { path: f, content: 'x' });
  answer = false;
  await bad('delete_files', { paths: [f] }, /did not allow/);
  assert.ok(fs.existsSync(f));
  assert.match(asked[0], /Recycle Bin[^]*bin 'me'/);
  answer = true;
  assert.match(await good('delete_files', { paths: [f] }), /Recycle Bin/);
  assert.ok(!fs.existsSync(f));
  const bin = execFileSync('powershell.exe', ['-NoProfile', '-Command', '(New-Object -ComObject Shell.Application).Namespace(10).Items() | ForEach-Object { $_.Name }'], { encoding: 'utf8' });
  assert.match(bin, /bin 'me'/);
  fs.mkdirSync(at('d\\e'), { recursive: true });
  await good('delete_files', { paths: [at('d')], permanent: true });
  assert.ok(!fs.existsSync(at('d')));
});

test('a link is deleted without touching what it points to', { skip }, async () => {
  fs.mkdirSync(at('kept'));
  fs.writeFileSync(at('kept\\x.txt'), 'x');
  fs.symlinkSync(at('kept'), at('link'), 'junction');
  await good('delete_files', { paths: [at('link')], permanent: true });
  assert.ok(fs.existsSync(at('kept\\x.txt')) && !fs.existsSync(at('link')));
});

test('its own folder is off limits, also through a link', { skip }, async () => {
  await bad('write_file', { path: config.log, content: '' }, /own folder/);
  fs.symlinkSync(config.home, at('sneaky'), 'junction');
  await bad('write_file', { path: at('sneaky\\log.txt'), content: '' }, /own folder/);
});

test('password files ask before they are read', { skip }, async () => {
  fs.mkdirSync(at('.ssh'));
  fs.writeFileSync(at('.ssh\\id_rsa'), 'SECRET');
  answer = false;
  await bad('read_file', { path: at('.ssh\\id_rsa') }, /did not allow/);
  await bad('copy_file', { from: at('.ssh\\id_rsa'), to: at('plain.txt') }, /did not allow/);
  assert.doesNotMatch(await good('search_files', { path: work, text: 'SECRET' }), /id_rsa/);
});

test('commands: output, exit codes, errors, long ones', { skip }, async () => {
  const mixed = await good('run_command', { command: '"héllo €"; Write-Error "oh no"; "end"' });
  for (const m of [/héllo €/, /oh no/, /end/]) assert.match(mixed, m);
  assert.match(await good('run_command', { command: 'cmd /c exit 7' }), /exit code 7/);
  assert.match(await good('run_command', { command: 'exit 3' }), /exit code 3/);
  assert.match(await good('run_command', { command: 'Get-Item C:\\nope' }), /exit code 1/);
  assert.match(await good('run_command', { command: 'echo "a b" & cd', shell: 'cmd', folder: work }), /"a b"[^]*neo it's \[test\][^]*exit code 0/);
  const first = await good('run_command', { command: '"start"; Start-Sleep 60; "never"', wait_seconds: 3 });
  assert.match(first, /start[^]*Still running/);
  const id = first.match(/id (\d+)/)[1];
  await good('stop_command', { id });
  assert.match(await good('command_output', { id }), /Finished/);
  assert.deepEqual(asked, []);
});

test('commands: risky and admin ones ask first', { skip }, async () => {
  fs.writeFileSync(at('stay.txt'), 'x');
  answer = false;
  await bad('run_command', { command: `Remove-Item -LiteralPath '${at('stay.txt').replace(/'/g, "''")}'` }, /did not allow/);
  await bad('run_command', { command: 'whoami', admin: true }, /did not allow/);
  assert.ok(fs.existsSync(at('stay.txt')));
  assert.match(asked[1], /admin rights[^]*whoami/);
});

test('commands: admin', { skip }, async () => {
  assert.match(await good('run_command', { command: '"é $(([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(\'Administrators\'))"; cmd /c exit 4', admin: true, wait_seconds: 20, folder: work }), /é True[^]*exit code 4/);
  assert.match(await good('run_command', { command: 'echo hi & exit 5', shell: 'cmd', admin: true, wait_seconds: 20, folder: process.env.SystemRoot }), /hi[^]*exit code 5/);
});

test('registry', { skip }, async () => {
  await good('write_registry', { key: KEY, name: 'Number', type: 'DWord', data: '4294967295' });
  await good('write_registry', { key: KEY, name: "Te'xt", type: 'String', data: 'a $(b) "c"' });
  await good('write_registry', { key: KEY, name: 'Bytes', type: 'Binary', data: '0a ff' });
  await good('write_registry', { key: KEY, name: 'Many', type: 'MultiString', data: 'a\nb' });
  const text = await good('read_registry', { key: KEY });
  for (const m of [/Number \(DWord\) = (-1|4294967295)/, /Te'xt \(String\) = a \$\(b\) "c"/, /Bytes \(Binary\) = 0A-FF/, /Many \(MultiString\) = a \| b/]) assert.match(text, m);
  const saved = (await good('delete_registry', { key: KEY, name: 'Bytes' })).match(/saved at (.*)$/)[1];
  assert.match(fs.readFileSync(saved, 'utf16le'), /"Bytes"=hex:0a,ff/);
  assert.doesNotMatch(await good('read_registry', { key: KEY }), /Bytes/);
  await good('delete_registry', { key: KEY });
  await bad('read_registry', { key: KEY }, /./);
  assert.equal(asked.length, 6);
});

test('the PC: info, programs, services, settings', { skip }, async () => {
  assert.match(await good('pc_info'), /Windows: [^]*Drive C:/);
  await good('list_processes', { filter: 'node' });
  assert.match(await good('list_apps', { filter: 'git' }), /Git/);
  assert.match(await good('list_services', { filter: 'Spooler' }), /Spooler/);
  assert.match(await good('change_service', { name: 'Spooler', action: 'stop' }), /Stopped/);
  assert.match(await good('change_service', { name: 'Spooler', action: 'start', startup: 'Manual' }), /Running, starts: Manual/);
  await bad('change_service', { name: 'nope-nope', action: 'start' }, /nope-nope/);
  const id = Number((await good('run_command', { command: '(Start-Process ping -ArgumentList "-n 60 127.0.0.1" -WindowStyle Hidden -PassThru).Id' })).match(/\d+/)[0]);
  assert.match(await good('stop_process', { id }), /Closed: ping/i);
  await good('change_setting', { setting: 'dark_mode', value: 'on' });
  assert.match(await good('read_registry', { key: 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize' }), /AppsUseLightTheme \(DWord\) = 0/);
  await good('change_setting', { setting: 'wallpaper', value: path.join(__dirname, '../icon.png') });
  await good('change_setting', { setting: 'power_plan', value: 'high perf' });
  await bad('change_setting', { setting: 'volume', value: '200' }, /0 to 100/);
  // Test machines have no speakers or laptop screen: that has to be said plainly.
  for (const [setting, value] of [['volume', '30'], ['mute', 'off'], ['brightness', '50']]) {
    const r = await use('change_setting', { setting, value });
    assert.ok(r.ok || /no speakers|does not let/.test(r.text), `${setting}: ${r.text}`);
  }
  answer = false;
  await bad('open', { target: 'C:\\x\\setup.exe' }, /did not allow/);
});

test('the off switch stops everything, and the log has it all', { skip }, async () => {
  execFileSync('cmd.exe', ['/d', '/c', 'Turn off.bat'], { cwd: config.home, input: '\n' });
  await bad('read_file', { path: at('utf16.txt') }, /switched off/);
  await bad('run_command', { command: 'whoami' }, /switched off/);
  execFileSync('cmd.exe', ['/d', '/c', 'Turn on.bat'], { cwd: config.home, input: '\n' });
  await good('read_file', { path: at('utf16.txt') });
  const log = fs.readFileSync(config.log, 'utf8');
  assert.match(log, /run_command {2}command="cmd \/c exit 7"/);
  assert.match(log, /delete_files[^\n]*FAILED: The person did not allow/);
  assert.match(log, /content=\(15 characters\)/);
});
