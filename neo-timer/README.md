# NEO Timer

A small floating stopwatch and countdown for Windows with the NEO glass look. One small exe, nothing to install.

- `ui/` is the window: a normal web page (the app puts `app.js` and the font into `index.html`).
- `src/main.cpp` keeps the time, handles the hotkeys, plays the sound, stays on top and stores the settings. It shows `ui/` in Microsoft Edge WebView2, which is part of Windows 11 and up-to-date Windows 10.
- `src/chime.h` makes the sound.
- `build.ps1` makes `build/NeoTimer.exe` (needs Visual Studio with C++).
- `test/test.mjs` runs the exe on Windows and uses it like a person would.

GitHub Actions builds and tests every change. On `main` it replaces the exe in the [`neo-timer` release](https://github.com/dieganix-neo/neoragdoll-site/releases/tag/neo-timer), which `/tools/neo-timer` downloads. The version number is in `src/resource.h`.

Settings are kept in `%APPDATA%\NEO Timer\settings.json`.

## Mac

`mac/` is the Mac version's native half, on top of what all the apps share in [`/mac`](../mac). It shows the same `ui/` in WKWebView. `../mac/build.sh neo-timer` makes `build/NeoTimer.dmg` on a Mac with Xcode's command line tools, and `test/mac.mjs` tries it out. The "Mac apps" workflow builds it and puts it in the release.
