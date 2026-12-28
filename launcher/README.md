# NEO Launcher

A Minecraft launcher for Windows and Mac: every version Mojang has published, Fabric, Forge, NeoForge and Quilt, and a modpack maker that uses Modrinth.

- `src/main/core/` downloads and starts the game. It has no Electron code, so `npm test` and `npm run test:live` can run it alone.
- `core/modmeta.js` reads what each mod file says it needs, and `core/fix.js` picks versions that fit together (the Fix incompatible mods button). Changing a pack's Minecraft version (`changeVersion` in `core/packs.js`) uses it too.
- `src/main/main.js` is the app, `src/ui/` is the window.
- Game files go in `%APPDATA%\.neo-launcher`, on a Mac in `~/Library/Application Support/.neo-launcher`. The normal profile uses the usual `.minecraft` folder, and each modpack has its own.
- Profile icons use Minecraft's own textures. They aren't in this repository: `core/textures.js` gets them from Mojang the first time.
- `npm install`, then `npm start` to run it, `npm run build` to make the installer for the system you are on.
- The Mac version is one file for Apple chips and Intel, made on Linux by `build-mac.sh`. It has no paid Apple signature, so the first start needs a click in System Settings (see `RELEASE.md`), and it can't replace itself: its update button opens the new download.
- Minecraft before 1.19 has no files for Apple chips. `archFor` in `core/rules.js` runs those versions with Intel Java, through Rosetta.

Every merge to `main` that changes this folder builds the installer on GitHub and replaces the one in the `neo-launcher` release. Installed copies update themselves from there, but only when `version` in `package.json` goes up.

Microsoft sign-in needs an app registration (public client, redirect `http://localhost`) that Mojang has approved at https://aka.ms/mce-reviewappid. Put its ID in `src/main/config.json`.
