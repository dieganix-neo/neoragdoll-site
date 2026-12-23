// Fixed PowerShell scripts behind the tools that change Windows itself.
const path = require('path');
const { config } = require('./config');
const { call } = require('./powershell');

const TABLE = '| Format-Table -AutoSize | Out-String -Width 200';

const info = () => call(`
$os = Get-CimInstance Win32_OperatingSystem; $pc = Get-CimInstance Win32_ComputerSystem
"PC: $($pc.Name), $($pc.Manufacturer) $($pc.Model)"
"Windows: $($os.Caption) $($os.Version), on since $($os.LastBootUpTime)"
"Signed in as: $env:USERNAME"
"Processor: $((Get-CimInstance Win32_Processor | Select-Object -First 1).Name)"
"Graphics: $((Get-CimInstance Win32_VideoController).Name -join ', ')"
"Memory: {0:n1} GB, {1:n1} GB free" -f ($pc.TotalPhysicalMemory/1GB), ($os.FreePhysicalMemory/1MB)
Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object { "Drive $($_.DeviceID) {0:n0} GB, {1:n0} GB free" -f ($_.Size/1GB), ($_.FreeSpace/1GB) }
$b = Get-CimInstance Win32_Battery; if ($b) { "Battery: $($b.EstimatedChargeRemaining)%" }`);

const processes = filter => call(`
Get-Process | Where-Object { !$a.filter -or $_.Name -like "*$($a.filter)*" -or $_.MainWindowTitle -like "*$($a.filter)*" } | Sort-Object WorkingSet64 -Descending | Select-Object -First 60 Id, Name, @{n='MB';e={[int]($_.WorkingSet64/1MB)}}, @{n='Window';e={$_.MainWindowTitle}} ${TABLE}`, { filter });

const stopProcess = (id, name, force) => call(`
$list = @(if ($a.id) { Get-Process -Id $a.id } else { Get-Process -Name ($a.name -replace '\\.exe$','') })
foreach ($p in $list) {
  if (!$a.force -and $p.MainWindowHandle -ne 0) { $null = $p.CloseMainWindow(); if (!$p.WaitForExit(5000)) { throw "$($p.Name) is still open. It may be asking to save something. Set force to close it anyway." } }
  else { Stop-Process -InputObject $p -Force }
}
"Closed: $(($list | ForEach-Object { "$($_.Name) ($($_.Id))" }) -join ', ')"`, { id, name, force });

const services = filter => call(`
Get-Service | Where-Object { !$a.filter -or $_.Name -like "*$($a.filter)*" -or $_.DisplayName -like "*$($a.filter)*" } | Select-Object Status, StartType, Name, DisplayName ${TABLE}`, { filter });

const changeService = (name, action, startup) => call(`
$s = Get-Service -Name $a.name
if ($a.startup) { Set-Service -Name $s.Name -StartupType $a.startup }
switch ($a.action) { 'start' { Start-Service $s.Name } 'stop' { Stop-Service $s.Name -Force } 'restart' { Restart-Service $s.Name -Force } }
$s = Get-Service -Name $a.name; "$($s.DisplayName) is $($s.Status), starts: $($s.StartType)"`, { name, action, startup }, { admin: true });

// ---- registry ----

const HIVES = { HKLM: 'HKEY_LOCAL_MACHINE', HKCU: 'HKEY_CURRENT_USER', HKCR: 'HKEY_CLASSES_ROOT', HKU: 'HKEY_USERS', HKCC: 'HKEY_CURRENT_CONFIG' };
function key(input) {
  const [hive, ...rest] = String(input).trim().replace(/^computer\\/i, '').replace(/^registry::/i, '').split('\\').filter(Boolean);
  const full = HIVES[(hive || '').replace(':', '').toUpperCase()] || Object.values(HIVES).find(h => h === (hive || '').toUpperCase());
  if (!full) throw new Error('Start the key with HKCU, HKLM, HKCR, HKU or HKCC.');
  return [full, ...rest].join('\\');
}
const needsAdmin = k => !k.startsWith(HIVES.HKCU);

const readRegistry = k => call(`
$k = Get-Item -LiteralPath "Registry::$($a.key)"
"[$($a.key)]"
foreach ($n in $k.GetValueNames()) {
  $v = $k.GetValue($n, $null, 'DoNotExpandEnvironmentNames'); if ($v -is [byte[]]) { $v = [BitConverter]::ToString($v) }
  "$(if ($n) { $n } else { '(Default)' }) ($($k.GetValueKind($n))) = $($v -join ' | ')"
}
$subs = $k.GetSubKeyNames(); if ($subs) { "Subkeys: $($subs -join ', ')" }`, { key: key(k) });

const SAVE_KEY = `
if (Test-Path -LiteralPath "Registry::$($a.key)") { $e = $ErrorActionPreference; $ErrorActionPreference = 'Continue'; $null = & reg.exe export $a.key $a.backup /y 2>&1; $bad = $LASTEXITCODE; $global:LASTEXITCODE = $null; $ErrorActionPreference = $e; if ($bad) { throw 'Could not save a copy of the key first, so nothing was changed.' }; $saved = " The key as it was is saved at $($a.backup)" }`;
const backupFile = () => path.join(config.backups, `registry ${new Date().toLocaleString('sv').replace(/:/g, '.')} ${Math.random().toString(36).slice(2, 6)}.reg`);

const writeRegistry = (k, name, type, data) => call(`${SAVE_KEY}
if (!(Test-Path -LiteralPath "Registry::$($a.key)")) { $null = New-Item -Path "Registry::$($a.key)" -Force }
$d = switch ($a.type) {
  'DWord' { $n = [int64]$a.data; if ($n -gt [int]::MaxValue) { [BitConverter]::ToInt32([BitConverter]::GetBytes([uint32]$n), 0) } else { [int]$n } }
  'QWord' { [int64]$a.data }
  'Binary' { ,[byte[]]@($a.data -replace '[^0-9a-fA-F]' -split '(..)' -ne '' | ForEach-Object { [Convert]::ToByte($_, 16) }) }
  'MultiString' { ,[string[]]($a.data -split "\`r?\`n") }
  default { [string]$a.data }
}
[Microsoft.Win32.Registry]::SetValue($a.key, $a.name, $d, $a.type)
"Set $($a.key)\\$($a.name).$saved"`, { key: key(k), name: name || '', type, data, backup: backupFile() }, { admin: needsAdmin(key(k)) });

// Whole keys that Windows can't do without. Deleting single values in them is fine.
function protectKey(full) {
  const under = full.split('\\').slice(1).join('\\');
  if (!under.includes('\\') || /^(system|sam|security|hardware|bcd\w*)(\\[^\\]+){1,2}$|^software\\(wow6432node\\)?(classes|clients|policies|wow6432node|microsoft(\\windows( nt)?(\\currentversion)?)?)$/i.test(under)) throw new Error('Refused: that key is too important to delete.');
}

function deleteRegistry(k, name) {
  const full = key(k);
  if (name === undefined) protectKey(full);
  return call(`
if (!(Test-Path -LiteralPath "Registry::$($a.key)")) { throw 'That key does not exist.' }
${SAVE_KEY}
if ($null -eq $a.name) { Remove-Item -LiteralPath "Registry::$($a.key)" -Recurse -Force; "Deleted $($a.key).$saved" }
else {
  if ((Get-Item -LiteralPath "Registry::$($a.key)").GetValueNames() -notcontains $a.name) { throw 'That value does not exist.' }
  $hive, $sub = $a.key -split '\\\\', 2
  $root = switch ($hive) { 'HKEY_CURRENT_USER' { [Microsoft.Win32.Registry]::CurrentUser } 'HKEY_LOCAL_MACHINE' { [Microsoft.Win32.Registry]::LocalMachine } 'HKEY_CLASSES_ROOT' { [Microsoft.Win32.Registry]::ClassesRoot } 'HKEY_USERS' { [Microsoft.Win32.Registry]::Users } default { [Microsoft.Win32.Registry]::CurrentConfig } }
  $open = $root.OpenSubKey($sub, $true); $open.DeleteValue($a.name); $open.Close(); "Deleted $($a.key)\\$($a.name).$saved"
}`, { key: full, name, backup: backupFile() }, { admin: needsAdmin(full) });
}

// ---- apps ----

const apps = filter => call(`
$keys = 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'
Get-ItemProperty $keys -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -and !$_.SystemComponent -and (!$a.filter -or $_.DisplayName -like "*$($a.filter)*") } | Sort-Object DisplayName -Unique | Select-Object DisplayName, DisplayVersion, Publisher, InstallLocation ${TABLE}`, { filter });

const open = target => call(`Start-Process -FilePath $a.target; "Opened $($a.target)"`, { target });

// ---- settings ----

const VOLUME = `
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IVolume { int a(); int b(); int c(); int d(); [PreserveSig] int SetLevel(float level, IntPtr ctx); int e(); int GetLevel(out float level); int f(); int g(); int h(); int i(); [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, IntPtr ctx); }
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IDevice { [PreserveSig] int Activate(ref Guid id, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IDevices { int a(); [PreserveSig] int GetDefaultAudioEndpoint(int flow, int role, out IDevice device); }
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class Devices {}
public static class NeoVolume {
  static IVolume Get() { IDevice d; object o; var id = typeof(IVolume).GUID;
    if (((IDevices)new Devices()).GetDefaultAudioEndpoint(0, 1, out d) != 0) throw new Exception("This PC has no speakers or headphones connected.");
    Marshal.ThrowExceptionForHR(d.Activate(ref id, 23, IntPtr.Zero, out o)); return (IVolume)o; }
  public static void Level(float v) { Marshal.ThrowExceptionForHR(Get().SetLevel(v, IntPtr.Zero)); }
  public static void Mute(bool m) { int hr = Get().SetMute(m, IntPtr.Zero); if (hr < 0) Marshal.ThrowExceptionForHR(hr); }
}
'@
`;
const TELL_WINDOWS = `
Add-Type -Namespace Neo -Name User -MemberDefinition '[DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr SendMessageTimeout(IntPtr h, uint m, IntPtr w, string l, uint f, uint t, out IntPtr r); [DllImport("user32.dll", CharSet=CharSet.Unicode, SetLastError=true)] public static extern bool SystemParametersInfo(uint a, uint b, string c, uint d); [DllImport("user32.dll")] public static extern bool LockWorkStation();'
`;
const isTrue = v => { if (!/^(on|off|true|false)$/i.test(v)) throw new Error('Use on or off.'); return /^(on|true)$/i.test(v); };
const percent = v => { const n = Number(v); if (!(v !== '' && n >= 0 && n <= 100)) throw new Error('Use a number from 0 to 100.'); return n; };

const SETTINGS = {
  dark_mode: v => call(`${TELL_WINDOWS}
$k = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize'
if (!(Test-Path $k)) { $null = New-Item $k -Force }
foreach ($n in 'AppsUseLightTheme','SystemUsesLightTheme') { Set-ItemProperty $k $n $a.light -Type DWord }
$r = [IntPtr]::Zero; $null = [Neo.User]::SendMessageTimeout([IntPtr]0xffff, 0x1A, [IntPtr]::Zero, 'ImmersiveColorSet', 2, 1000, [ref]$r)
'Done.'`, { light: isTrue(v) ? 0 : 1 }),
  wallpaper: v => call(`${TELL_WINDOWS}
if (!(Test-Path -LiteralPath $a.file)) { throw 'That picture does not exist.' }
if (![Neo.User]::SystemParametersInfo(20, 0, $a.file, 3)) { throw 'Windows did not accept that picture.' }
'Done.'`, { file: v }),
  volume: v => call(`${VOLUME}[NeoVolume]::Level($a.level); 'Done.'`, { level: percent(v) / 100 }),
  mute: v => call(`${VOLUME}[NeoVolume]::Mute($a.mute); 'Done.'`, { mute: isTrue(v) }),
  brightness: v => call(`
$m = Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightnessMethods -ErrorAction SilentlyContinue
if (!$m) { throw 'This screen does not let Windows change its brightness. That is normal for desktop monitors.' }
$m | ForEach-Object { $null = Invoke-CimMethod $_ WmiSetBrightness @{ Timeout = [uint32]1; Brightness = [byte]$a.level } }; 'Done.'`, { level: percent(v) }),
  power_plan: v => call(`
$plans = @(powercfg /list | ForEach-Object { if ($_ -match '([0-9a-f-]{36})\\s+\\((.+?)\\)') { [pscustomobject]@{ Id=$Matches[1]; Name=$Matches[2] } } })
$p = $plans | Where-Object { $_.Name -like "*$($a.name)*" } | Select-Object -First 1
if (!$p) { throw "No such plan. This PC has: $($plans.Name -join ', ')" }
powercfg /setactive $p.Id; "Power plan is now $($p.Name)."`, { name: v }),
};

const POWER = {
  lock: `${TELL_WINDOWS}$null = [Neo.User]::LockWorkStation(); 'Locked.'`,
  sleep: `Add-Type -AssemblyName System.Windows.Forms; $null = [Windows.Forms.Application]::SetSuspendState('Suspend', $false, $false); 'Going to sleep.'`,
  restart: `shutdown.exe /r /t 15; 'Restarting in 15 seconds. Run shutdown /a to cancel.'`,
  shut_down: `shutdown.exe /s /t 15; 'Shutting down in 15 seconds. Run shutdown /a to cancel.'`,
  sign_out: `shutdown.exe /l; 'Signing out.'`,
};

module.exports = { protectKey, info, processes, stopProcess, services, changeService, key, readRegistry, writeRegistry, deleteRegistry, apps, open, SETTINGS, POWER, power: action => call(POWER[action]) };
