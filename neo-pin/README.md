# NEO Pin

Keeps any window on top. A very small window for Windows, one exe, nothing to install. What it does is in [RELEASE.md](RELEASE.md).

- `ui/` is the window: a normal web page, put together by the app. `pin.txt` is the drawing of the pin, used everywhere (run `src/icon.py` after changing it to update the icon).
- `src/main.cpp` carries the pin over the screen, keeps windows on top, fades them and stores the hotkey. It shows `ui/` in Microsoft Edge WebView2, which is part of Windows 11 and up-to-date Windows 10.
- `build.ps1` makes `build/NeoPin.exe` (needs Visual Studio with C++).
- `test/test.mjs` runs the exe on Windows and pins real windows with a real mouse.

GitHub Actions builds and tests every change. On `main` it replaces the exe in the [`neo-pin` release](https://github.com/dieganix-neo/neoragdoll-site/releases/tag/neo-pin), which `/tools/neo-pin` downloads. The version number is in `src/resource.h`.

Settings are kept in `%APPDATA%\NEO Pin\settings.json`.

## Mac

`mac/` is the Mac version's native half, on top of what all the apps share in [`/mac`](../mac). It shows the same `ui/` in WKWebView. `../mac/build.sh neo-pin` makes `build/NeoPin.dmg` on a Mac with Xcode's command line tools, and `test/mac.mjs` tries it out. The "Mac apps" workflow builds it and puts it in the release.
