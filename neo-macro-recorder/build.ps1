# Builds build\NeoMacroRecorder.exe. Needs Visual Studio (or its Build Tools) with C++.
#   powershell -ExecutionPolicy Bypass -File build.ps1
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot; $out = "$here\build"
New-Item -ItemType Directory -Force $out | Out-Null

# WebView2 SDK, a fixed version that is checked before use
$version = '1.0.4402.50'; $hash = 'CE932A5FC2E49A050839434EEC3D31F8FF0B7CB8E2FFCC79CB541B256F4B1F2B'
$sdk = "$out\webview2-$version"
if (-not (Test-Path "$sdk\build")) {
  $zip = "$out\webview2.zip"
  Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -OutFile $zip -UseBasicParsing
  if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $hash) { throw 'The WebView2 SDK download does not match its expected hash.' }
  Expand-Archive $zip $sdk -Force
}

$vs = & "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (-not $vs) { throw 'Visual Studio with C++ was not found.' }
$lib = "$sdk\build\native"
$libs = 'user32.lib gdi32.lib advapi32.lib shell32.lib ole32.lib version.lib winmm.lib dwmapi.lib crypt32.lib'
$script = @"
@echo off
call "$vs\VC\Auxiliary\Build\vcvars64.bat" >nul || exit /b 1
cd /d "$here\src" || exit /b 1
rc /nologo /fo "$out\app.res" app.rc || exit /b 1
cl /nologo /std:c++17 /utf-8 /W4 /WX /O2 /GL /MT /EHsc /guard:cf /DUNICODE /D_UNICODE /external:W0 /external:I "$lib\include" main.cpp "$out\app.res" /Fo"$out\\" /Fe"$out\NeoMacroRecorder.exe" /link /LTCG /SUBSYSTEM:WINDOWS /DYNAMICBASE /NXCOMPAT /guard:cf "$lib\x64\WebView2LoaderStatic.lib" $libs || exit /b 1
cl /nologo /std:c++17 /W4 /O2 /MT /EHsc /DUNICODE /D_UNICODE "$here\test\helper.cpp" /Fo"$out\\" /Fe"$out\test-helper.exe" /link user32.lib gdi32.lib winmm.lib || exit /b 1
"@
Set-Content "$out\build.cmd" $script -Encoding ascii
cmd /c "$out\build.cmd"
if ($LASTEXITCODE) { throw 'The build failed.' }
Get-Item "$out\NeoMacroRecorder.exe" | Select-Object Name, Length
