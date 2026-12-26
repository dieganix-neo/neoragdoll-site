# NEO Timer

A small floating stopwatch and countdown for Windows with the NEO glass look. One small exe, nothing to install.

- `ui/` is the window: a normal web page (the app puts `app.js` and the font into `index.html`).
- `src/main.cpp` keeps the time, handles the hotkeys, plays the sound, stays on top and stores the settings. It shows `ui/` in Microsoft Edge WebView2, which is part of Windows 11 and up-to-date Windows 10.
- `src/chime.h` makes the sound.
- `build.ps1` makes `build/NeoTimer.exe` (needs Visual Studio with C++).
- `test/test.mjs` runs the exe on Windows and uses it like a person would.

GitHub Actions builds and tests every change. On `main` it replaces the exe in the [`neo-timer` release](https://github.com/dieganix-neo/neoragdoll-site/releases/tag/neo-timer), which `/tools/neo-timer` downloads. The version number is in `src/resource.h`.

Settings are kept in `%APPDATA%\NEO Timer\settings.json`.
