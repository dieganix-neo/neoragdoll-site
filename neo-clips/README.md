# NEO Clips

Records the screen on Windows, and always remembers the last minutes so a hotkey can save what just happened. One small exe, nothing to install.

- `ui/` is the window: a normal web page, shown in Microsoft Edge WebView2 (part of Windows 11 and up-to-date Windows 10).
- `src/engine.cpp` runs everything: it captures at a steady rate, encodes once, keeps the result in memory and writes clips and recordings from there.
- `src/capture.cpp` gets the pictures (Windows.Graphics.Capture), `src/video.cpp` resizes and encodes them on the graphics card (NVENC, AMF or Quick Sync through Media Foundation, or the processor when there is none), `src/audio.cpp` mixes PC sound and microphone (WASAPI) into AAC.
- `src/mp4.h` writes and trims the MP4 files. Recordings survive a crash, and trimming never encodes again.
- `src/main.cpp` is the window, hotkeys, tray icon and files.
- `build.ps1` makes `build/NEOClips.exe` (needs Visual Studio with C++).
- `test/mp4_test.sh` checks the MP4 code anywhere with g++ and ffmpeg. `test/test.mjs` runs the exe on Windows and measures the videos it saves.

No codec or ffmpeg is bundled: H.264 and AAC come with Windows and the graphics driver. (The tests use ffmpeg to check the files; it is not part of the app.)

GitHub Actions builds and tests every change. On `main` it replaces the exe in the [`neo-clips` release](https://github.com/dieganix-neo/neoragdoll-site/releases/tag/neo-clips), which `/tools/neo-clips` downloads. The version number is in `src/resource.h`.

Settings are kept in `%APPDATA%\NEO Clips\settings.json`, clips in `Videos\NEO Clips`.

## Mac

`mac/` is the Mac version's native half, on top of what all the apps share in [`/mac`](../mac). It shows the same `ui/` in WKWebView. `../mac/build.sh neo-clips` makes `build/NEOClips.dmg` on a Mac with Xcode's command line tools. The "Mac apps" workflow builds it and puts it in the release.
