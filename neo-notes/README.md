# NEO Notes

Notes from the site as a Windows app, with one thing a web page can't do: pinned text floats on top of every other window, games too. One small exe, nothing to install.

- The notes are the site's own `/notes.js`, `/notes-core.js`, `/notes.css` and `/tool-look.css`, built into the exe. `ui/` is the window around them, the settings, and the drawing of the pins.
- `src/main.cpp` puts the pins on top and lets clicks go through them, handles the hotkeys and copied text, and stores the settings. It shows the page in Microsoft Edge WebView2, which is part of Windows 11 and up-to-date Windows 10.
- The page gets the address `https://neoragdoll.co.uk/neo-notes-app`, but its files come out of the exe. Only `/api/notes`, the sync, reaches the site.
- `src/icon.py` makes the icon from `src/note.txt`.
- `build.ps1` makes `build/NeoNotes.exe` (needs Visual Studio with C++).
- `test/test.mjs` runs the exe on Windows and uses it like a person would, with a small sync server of its own.

GitHub Actions builds and tests every change. On `main` it replaces the exe in the [`neo-notes` release](https://github.com/dieganix-neo/neoragdoll-site/releases/tag/neo-notes), which `/tools/neo-notes` downloads. The version number is in `src/resource.h`. **After changing `notes.js`, raise it**, or the app keeps the old one: `stamp.py` touches `notes.js` in every commit, so that file alone doesn't start a build.

Settings are in `%APPDATA%\NEO Notes\settings.json`, notes in `%LOCALAPPDATA%\NEO Notes`.

## Mac

`mac/` is the Mac version's native half, on top of what all the apps share in [`/mac`](../mac). It shows the same `ui/` in WKWebView. `../mac/build.sh neo-notes` makes `build/NeoNotes.dmg` on a Mac with Xcode's command line tools. The "Mac apps" workflow builds it and puts it in the release.
