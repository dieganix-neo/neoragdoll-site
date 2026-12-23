# NEO PC Control

An extension for the Claude app on Windows. It lets Claude read, write, move and delete files, run PowerShell and Command Prompt commands, and change the PC itself: programs, services, the registry, dark mode, wallpaper, volume, power and so on.

## Install

1. Download [NEO-PC-Control.mcpb](https://github.com/dieganix-neo/neoragdoll-site/releases/download/neo-pc-control/NEO-PC-Control.mcpb) and open it. Claude shows what it is and asks to install it.
2. If nothing opens, go to Settings > Extensions > Advanced settings > Install Extension in the Claude app and pick the file.

Updates are installed the same way.

## Staying in control

- Risky actions open a window on the PC and only go ahead when someone there presses Allow. No answer within 30 seconds means no. The extension's settings can make it ask before every change, or limit the file tools to chosen folders.
- `NEO PC Control` in the user folder holds `Turn off.bat`, `Turn on.bat`, `log.txt` with everything Claude did, and `backups` with the old version of every file and registry key it changed.
- Deleted files go to the Recycle Bin. Windows' own folders can't be deleted or moved.
- Admin commands always get Windows' own permission prompt.
- Nothing listens on the network. Claude starts the extension and talks to it over a private pipe.

This guards against mistakes. It is not a sandbox: risky commands are spotted by how they look, so a script file or another program can still do something that would have been asked about. Use "Ask me before every change" or turn commands off for full control.

## Code

- `manifest.json` describes the extension and its settings.
- `src/server.js` lists every tool. All of them go through one place for the off switch, the Allow window and the log.
- `src/risk.js` decides which commands ask first, `src/files.js` does the files, `src/pc.js` holds the Windows scripts, and `src/powershell.js` runs things.
- `npm run build` makes `dist/NEO-PC-Control.mcpb`.
- `npm test` does the real tests only on GitHub's Windows machines, because they change settings.

GitHub Actions builds and tests every change, and on `main` replaces the file in the `neo-pc-control` release. The version number is in `manifest.json` and `package.json`.
