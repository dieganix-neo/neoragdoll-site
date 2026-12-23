// Run through packaged.ps1. Makes changes that Windows would normally redirect;
// the workflow then checks from outside that they really happened.
const assert = require('node:assert/strict');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { InMemoryTransport } = require('@modelcontextprotocol/sdk/inMemory.js');
const { prepare } = require('../src/config');
const { createServer } = require('../src/server');
const ps = require('../src/powershell');

if (!process.env.GITHUB_ACTIONS) throw new Error('This changes Windows settings, so it only runs on GitHub\'s throwaway machines.');

(async () => {
  assert.equal(await ps.isPackaged(), true, 'should be running inside a package');
  prepare();
  const [a, b] = InMemoryTransport.createLinkedPair();
  await createServer({ ask: async () => true }).connect(a);
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(b);
  const use = async (name, args, want = /./) => {
    const start = Date.now();
    const r = await client.callTool({ name, arguments: args });
    console.log(`${name} (${Date.now() - start} ms): ${r.content[0].text}`);
    assert.ok(!r.isError); assert.match(r.content[0].text, want);
  };
  const dir = '%APPDATA%\\neo-packaged';
  await use('write_file', { path: `${dir}\\by-write.txt`, content: 'one' });
  await use('edit_file', { path: `${dir}\\by-write.txt`, old_text: 'one', new_text: 'two' });
  await use('copy_file', { from: `${dir}\\by-write.txt`, to: `${dir}\\copy.txt` });
  await use('move_file', { from: `${dir}\\copy.txt`, to: `${dir}\\by-move.txt` });
  await use('write_file', { path: `${dir}\\gone.txt`, content: 'x' });
  await use('delete_files', { paths: [`${dir}\\gone.txt`] });
  await use('write_file', { path: `${dir}\\gone2.txt`, content: 'x' });
  await use('delete_files', { paths: [`${dir}\\gone2.txt`], permanent: true });
  await use('delete_files', { paths: ['%APPDATA%\\neo-before.txt'] });
  await use('write_registry', { key: 'HKCU\\Software\\NeoPackaged', name: 'a', type: 'String', data: 'b' });
  await use('change_setting', { setting: 'dark_mode', value: 'on' });
  await use('run_command', { command: 'Set-Content "$env:APPDATA\\neo-packaged\\by-command.txt" "é"; "ü done"; exit 6' }, /ü done[^]*exit code 6/);
  await use('run_command', { command: 'echo x> "%APPDATA%\\neo-packaged\\by-cmd.txt" & echo fine', shell: 'cmd' }, /fine[^]*exit code 0/);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
