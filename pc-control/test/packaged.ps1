# The Windows version of Claude is a packaged (MSIX) app, and Windows quietly
# redirects what packaged apps write to AppData and the registry. This wraps
# Node in a throwaway package, so a test script can run under the same rules.
# Usage: packaged.ps1 <script.js> [args]
param([Parameter(Mandatory)][string]$Script, [Parameter(ValueFromRemainingArguments)][string[]]$Rest)
$ErrorActionPreference = 'Stop'
$work = Join-Path $env:RUNNER_TEMP 'neo-msix'
$name = 'NeoPcControlTest'
$pkg = Get-AppxPackage $name
if (-not $pkg) {
  New-Item -ItemType Directory -Force "$work\app" | Out-Null
  Copy-Item (Get-Command node.exe).Source "$work\app\node.exe"
  Copy-Item "$PSScriptRoot\..\icon.png" "$work\app\icon.png"
  @"
<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10" xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10" xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities" IgnorableNamespaces="uap rescap">
  <Identity Name="$name" Publisher="CN=$name" Version="1.0.0.0" ProcessorArchitecture="x64"/>
  <Properties><DisplayName>$name</DisplayName><PublisherDisplayName>$name</PublisherDisplayName><Logo>icon.png</Logo></Properties>
  <Dependencies><TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.17763.0" MaxVersionTested="10.0.26100.0"/></Dependencies>
  <Resources><Resource Language="en-us"/></Resources>
  <Applications><Application Id="App" Executable="node.exe" EntryPoint="Windows.FullTrustApplication">
    <uap:VisualElements DisplayName="$name" Description="$name" BackgroundColor="transparent" Square150x150Logo="icon.png" Square44x44Logo="icon.png"/>
  </Application></Applications>
  <Capabilities><rescap:Capability Name="runFullTrust"/></Capabilities>
</Package>
"@ | Set-Content -Encoding utf8 "$work\app\AppxManifest.xml"
  $sdk = (Get-ChildItem 'C:\Program Files (x86)\Windows Kits\10\bin\10.*\x64\makeappx.exe' | Sort-Object FullName | Select-Object -Last 1).DirectoryName
  & "$sdk\makeappx.exe" pack /o /d "$work\app" /p "$work\test.msix" | Out-Host
  if ($LASTEXITCODE) { throw 'makeappx failed' }
  $cert = New-SelfSignedCertificate -Type CodeSigningCert -Subject "CN=$name" -CertStoreLocation Cert:\CurrentUser\My
  Export-Certificate -Cert $cert -FilePath "$work\test.cer" | Out-Null
  Import-Certificate "$work\test.cer" -CertStoreLocation Cert:\LocalMachine\TrustedPeople | Out-Null
  & "$sdk\signtool.exe" sign /fd SHA256 /sha1 $cert.Thumbprint "$work\test.msix" | Out-Host
  if ($LASTEXITCODE) { throw 'signtool failed' }
  powershell -NoProfile -Command "Add-AppxPackage '$work\test.msix'"
  $family = powershell -NoProfile -Command "(Get-AppxPackage $name).PackageFamilyName"
} else { $family = $pkg.PackageFamilyName }
if (-not $family) { throw 'package did not install' }
$log = "$work\out.txt"; $done = "$work\done.txt"
Remove-Item $log, $done -ErrorAction SilentlyContinue
$boot = "$work\boot.js"
@"
const { spawnSync } = require('child_process'); const fs = require('fs');
process.env.NEO_MSIX = '1';
const out = fs.openSync($(ConvertTo-Json $log), 'w');
process.chdir($(ConvertTo-Json (Get-Location).Path));
let code = 1;
if ($(ConvertTo-Json $Script).endsWith('.test.js')) code = spawnSync(process.execPath, ['--test', '--test-isolation=none', '--test-reporter=spec', $(ConvertTo-Json $Script)], { stdio: ['ignore', out, out] }).status;
else code = spawnSync(process.execPath, [$(ConvertTo-Json $Script), ...$(ConvertTo-Json -Compress @($Rest))], { stdio: ['ignore', out, out] }).status;
fs.writeFileSync($(ConvertTo-Json $done), String(code));
"@ | Set-Content -Encoding utf8 $boot
powershell -NoProfile -Command "Invoke-CommandInDesktopPackage -PackageFamilyName '$family' -AppId App -Command node.exe -Args '$boot' -PreventBreakaway"
$until = (Get-Date).AddMinutes(8)
while (-not (Test-Path $done) -and (Get-Date) -lt $until) { Start-Sleep 1 }
if (Test-Path $log) { Get-Content $log }
if (-not (Test-Path $done)) { throw 'timed out' }
exit [int](Get-Content $done)
