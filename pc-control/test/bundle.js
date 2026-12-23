// Starts the packed extension the way Claude does and answers the real Allow
// window with a real click. Usage: bundle.js <folder with the unpacked bundle>
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');

const dir = path.resolve(process.argv[2]);
const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json')));
const env = { ...process.env };
for (const [k, v] of Object.entries(manifest.server.mcp_config.env)) env[k] = String(manifest.user_config[v.match(/user_config\.(\w+)/)[1]].default);

const PRESS = button => `$ProgressPreference = 'SilentlyContinue'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing
$name = New-Object Windows.Automation.PropertyCondition ([Windows.Automation.AutomationElement]::NameProperty), 'NEO PC Control'
for ($i = 0; $i -lt 60 -and !$w; $i++) { Start-Sleep -Milliseconds 300; $w = [Windows.Automation.AutomationElement]::RootElement.FindFirst('Children', $name) }
if ($w) { Start-Sleep 2 }
if ($w) {
  $r = $w.Current.BoundingRectangle; $b = New-Object Drawing.Bitmap ([int]$r.Width), ([int]$r.Height)
  [Drawing.Graphics]::FromImage($b).CopyFromScreen([int]$r.X, [int]$r.Y, 0, 0, $b.Size); $m = New-Object IO.MemoryStream; $b.Save($m, 'Png')
  "PNG " + [Convert]::ToBase64String($m.ToArray())
}
if (!$w) { 'no window, only:'; Get-Process | Where-Object MainWindowTitle | ForEach-Object { "$($_.Name) $($_.MainWindowTitle)" }; exit 1 }
Add-Type -Namespace Neo -Name Mouse -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y); [DllImport("user32.dll")] public static extern void mouse_event(uint f, int x, int y, uint d, IntPtr i);'
foreach ($e in $w.FindAll('Descendants', [Windows.Automation.Condition]::TrueCondition)) {
  if ($e.Current.Name -notlike '${button.replace("'", "''")}*') { continue }
  $r = $e.Current.BoundingRectangle; $null = [Neo.Mouse]::SetCursorPos([int]($r.X + $r.Width / 2), [int]($r.Y + $r.Height / 2)); Start-Sleep -Milliseconds 200
  [Neo.Mouse]::mouse_event(2, 0, 0, 0, [IntPtr]::Zero); [Neo.Mouse]::mouse_event(4, 0, 0, 0, [IntPtr]::Zero); 'pressed'; exit 0
}
'no button'; exit 1`;
const press = button => new Promise(resolve => {
  let out = '';
  const p = spawn('powershell.exe', ['-NoProfile', '-OutputFormat', 'Text', '-EncodedCommand', Buffer.from(PRESS(button), 'utf16le').toString('base64')]);
  for (const s of [p.stdout, p.stderr]) s.on('data', d => { out += d; });
  p.on('close', () => { console.log(out.match(/^PNG .*$/m)?.[0] || 'no picture'); resolve(out.replace(/^PNG .*$/m, '').trim()); });
});

(async () => {
  const client = new Client({ name: 'test', version: '1' });
  // An empty folder setting reaches the server unreplaced.
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(dir, 'server/index.js'), '${user_config.folders}'], env }));
  const { tools } = await client.listTools();
  console.log(tools.map(t => t.name).join(', '));
  const file = path.join(os.tmpdir(), 'neo-bundle-test.txt');
  const use = async (name, args) => (await client.callTool({ name, arguments: args })).content[0].text;
  console.log(await use('write_file', { path: file, content: 'x' }));

  let [pressed, said] = await Promise.all([press("Don't allow"), use('delete_files', { paths: [file] })]);
  console.log(pressed, '|', said);
  assert.equal(pressed, 'pressed'); assert.match(said, /did not allow/); assert.ok(fs.existsSync(file));

  [pressed, said] = await Promise.all([press('Allow'), use('delete_files', { paths: [file] })]);
  console.log(pressed, '|', said);
  assert.equal(pressed, 'pressed'); assert.match(said, /Recycle Bin/); assert.ok(!fs.existsSync(file));

  await use('write_file', { path: file, content: 'x' });
  const start = Date.now();
  said = await use('delete_files', { paths: [file] });
  console.log(`no answer: ${Math.round((Date.now() - start) / 1000)}s |`, said);
  assert.match(said, /did not answer in time/); assert.ok(Date.now() - start < 45000 && fs.existsSync(file));
  await client.close();
})().catch(e => { console.error(e); console.error(fs.readFileSync(path.join(os.homedir(), 'NEO PC Control', 'log.txt'), 'utf8')); process.exit(1); });
