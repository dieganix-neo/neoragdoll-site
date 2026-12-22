# Neo Auto Clicker

An auto clicker for Windows with the NEO glass look. One small exe, nothing to install.

- `ui/` is the window: a normal web page (open `index.html` through a build, the two scripts are put into it by the app). `strings.js` holds every language.
- `src/main.cpp` sends the clicks, handles hotkeys, picks a location and stores the settings. It shows `ui/` in Microsoft Edge WebView2, which is part of Windows 11 and up-to-date Windows 10.
- `build.ps1` makes `build/NeoAutoClicker.exe` (needs Visual Studio with C++).
- `test/test.mjs` runs the exe on Windows and counts the clicks another window receives.

GitHub Actions builds and tests every change. On `main` it replaces the exe in the [`neo-auto-clicker` release](https://github.com/dieganix-neo/neoragdoll-site/releases/tag/neo-auto-clicker), which `/tools/neo-auto-clicker` downloads. The version number is in `src/resource.h`.

Settings are kept in `%APPDATA%\Neo Auto Clicker\settings.json`.
