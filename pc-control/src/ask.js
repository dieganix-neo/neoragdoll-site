// The Allow window. It opens on the PC itself, so the answer comes from the
// person sitting there and not from Claude. No answer counts as no.
const path = require('path');
const { config } = require('./config');
const ps = require('./powershell');
const { log } = require('./log');

const SECONDS = 30;
const WINDOW = `
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()
$left = [int]$a.seconds
# NEO Pixel 8 is sharp at 16 px. If it can't be loaded the window still has to open.
try { $fonts = New-Object Drawing.Text.PrivateFontCollection; $fonts.AddFontFile($a.font); $font = New-Object Drawing.Font $fonts.Families[0], 16, 'Regular', 'Pixel' }
catch { $font = New-Object Drawing.Font 'Segoe UI', 10 }
$f = New-Object Windows.Forms.Form -Property @{ Text='NEO PC Control'; ClientSize='560,330'; StartPosition='CenterScreen'; FormBorderStyle='FixedDialog'; MaximizeBox=$false; MinimizeBox=$false; TopMost=$true; Font=$font; BackColor='White'; AutoScaleMode='Dpi' }
$t = New-Object Windows.Forms.Label -Property @{ Text=$a.title; Location='20,16'; Size='520,46'; UseMnemonic=$false; UseCompatibleTextRendering=$false }
$d = New-Object Windows.Forms.TextBox -Property @{ Text=$a.detail; Location='20,68'; Size='520,190'; Multiline=$true; ReadOnly=$true; ScrollBars='Vertical'; BackColor='WhiteSmoke'; TabStop=$false }
$no = New-Object Windows.Forms.Button -Property @{ Text="Don't allow ($left)"; Location='230,276'; Size='180,36'; DialogResult='No'; UseCompatibleTextRendering=$false }
$yes = New-Object Windows.Forms.Button -Property @{ Text='Allow'; Location='420,276'; Size='120,36'; DialogResult='Yes'; Enabled=$false; UseCompatibleTextRendering=$false }
$f.Controls.AddRange(@($t,$d,$no,$yes)); $f.CancelButton = $no; $f.ActiveControl = $no
$timer = New-Object Windows.Forms.Timer -Property @{ Interval=1000 }
# Allow wakes up after a second, so a click or key meant for another window can't press it.
$timer.Add_Tick({ $script:left--; $yes.Enabled = $true; $no.Text = "Don't allow ($script:left)"; if ($script:left -le 0) { $f.DialogResult = 'No'; $f.Close() } })
# This runs in a hidden process, and Windows hides the first window of one of
# those whatever it asks for, so it has to be shown again.
Add-Type -Namespace Neo -Name Win -MemberDefinition '[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c); [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);'
$f.Add_Shown({ $null = [Neo.Win]::ShowWindow($f.Handle, 5); $null = [Neo.Win]::ShowWindow($f.Handle, 5); $null = [Neo.Win]::SetForegroundWindow($f.Handle); $f.Activate(); $timer.Start(); [Media.SystemSounds]::Asterisk.Play() })
$answer = $f.ShowDialog()
if ($answer -eq 'Yes') { exit 10 } else { exit 11 }`;

let queue = Promise.resolve();
function ask(title, detail) {
  const next = queue.then(() => new Promise(resolve => {
    const p = ps.start(ps.withArgs({ title, detail: detail.replace(/\r?\n/g, '\r\n'), seconds: SECONDS, font: path.join(__dirname, 'neo-pixel-8.ttf') }, WINDOW), { stdio: ['ignore', 'ignore', 'pipe'] });
    let problem = '';
    p.stderr.on('data', d => { problem += d; });
    const timer = setTimeout(() => p.kill(), (SECONDS + 15) * 1000);
    p.on('error', () => resolve(false));
    p.on('close', code => { clearTimeout(timer); if (code !== 10 && code !== 11) log('allow window', {}, `FAILED: ${problem.trim().replace(/\s+/g, ' ') || `closed with code ${code}`}`); resolve(code === 10); });
  }));
  queue = next;
  return next;
}

const needed = risky => config.askAll || (risky && config.askRisky);

module.exports = { ask, needed };
