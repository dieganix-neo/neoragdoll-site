# NEO Macro Recorder

Records the keyboard and mouse on Windows and plays it back, with an editable list of steps. One small exe, nothing to install.

- `ui/` is the window, a normal web page. `macro.js` holds what a macro is: recordings become steps, steps become something to play. `app.js` is the window's behaviour.
- `src/main.cpp` records, plays, handles hotkeys and stores the files. It shows `ui/` in Microsoft Edge WebView2, which is part of Windows 11 and up-to-date Windows 10.
- `build.ps1` makes `build/NeoMacroRecorder.exe` (needs Visual Studio with C++).
- `test/macro.test.mjs` checks `macro.js` anywhere. `test/test.mjs` runs the exe on Windows, records in another window and compares what that window receives when it is played.

GitHub Actions builds and tests every change. On `main` it replaces the exe in the [`neo-macro-recorder` release](https://github.com/dieganix-neo/neoragdoll-site/releases/tag/neo-macro-recorder), which `/tools/neo-macro-recorder` downloads. The version number is in `src/resource.h`.

Files are kept in `%APPDATA%\NEO Macro Recorder`: `settings.json`, and one file per macro in `macros`.

Default hotkeys stay clear of the other apps: Neo Auto Clicker has F6 and F7, NEO Timer F9 and F10.

## Mac

`mac/` is the Mac version's native half, on top of what all the apps share in [`/mac`](../mac). It shows the same `ui/` in WKWebView. `../mac/build.sh neo-macro-recorder` makes `build/NeoMacroRecorder.dmg` on a Mac with Xcode's command line tools. The "Mac apps" workflow builds it and puts it in the release.
