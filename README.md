# neoragdoll.co.uk

Static site plus Cloudflare Pages Functions, hosted on Cloudflare Pages.

- `index.html`, `tools.html` and the `.js` files are the site.
- `functions/api/videos/[[path]].js` handles "Share a video" uploads and playback. Uploading needs the password in the Pages secret `UPLOAD_PASSWORD` (set it in Cloudflare, then redeploy; without it uploads are off). Never write it in this public repository. Locally, put it in `.dev.vars`.
- `functions/v/[id].js` is the watch page for a shared video.
- Videos are stored in Workers KV (binding name `VIDEOS`) and are deleted automatically 7 days after upload. Max 200 MB each.

Cloudflare Pages settings: no build command, output directory `/`.

## 2FA codes

`2fa/` is the authenticator at 2fa.neoragdoll.co.uk (`/2fa/` on preview deployments). `functions/api/2fa.js` stores it encrypted in the same KV namespace (key `2fa:data`, plus the replaced copies as `2fa:backup:<version>` for 30 days). It has its own password; the password vault's password is only asked for once, to prove who may set it up. Previews share the live data.

Tests: `node --test 2fa/totp.test.mjs` checks the codes against the RFC 6238 test vectors.

## Typing test

`typetest/` is the typing test at typetest.neoragdoll.co.uk (also `/typetest/` on the main site and previews). `functions/api/typetest.js` keeps its leaderboard in the same KV namespace: one key per score, `typetest:score:<seconds>:<name>:<wpm>:<time>`. Delete a name's keys to remove its score. Previews share the live leaderboard.

Every leaderboard saves through `functions/_lib/scores.js`, which only adds keys and shows each name's best, so a lower score can't replace a higher one even while KV is catching up. Use it for any new leaderboard.

Tests: `node --test typetest/engine.test.mjs scores.test.mjs`.

`krillion/` is the rarest-answer game at krillion.neoragdoll.co.uk (also `/krillion/`). Prompts and answers are in `krillion-src/lists.txt`; `krillion-src/build.py` measures how common each answer is and writes `functions/_lib/krillion-bank.js`. Finished dives are counted in KV under `kriilion:` (its first spelling); previews only read. Tests: `node --test krillion/rules.test.mjs`.

## Reaction time and CPS tests

`/tools/reaction-test` (`reaction-test.js`) and `/tools/cps-test` (`cps-test.js`) share `speed-tests.js`, `speed-tests.css` and the rules in `speed-rules.js`. `functions/api/speed.js` keeps their leaderboards in KV: one key per score, `speed:score:<reaction or cps-seconds>:<name>:<score>:<time>`. Delete a name's keys to remove its score. Previews share the live leaderboards.

Tests: `node --test speed-rules.test.mjs`.

## Notes

`notes.js` is Notes (`/tools/notes`, and an app in NEO OS); `notes-core.js` finds coordinates in text and joins the notes of two devices. Notes live in `localStorage['neo-notes']`. Syncing is by a code made on the first device: it gives the address the notes are stored under and the key they are locked with, so `functions/api/notes.js` only ever holds ciphertext, in the same KV namespace (`notes:<address>`, gone after a year unused). Every device keeps everything and joins what it finds, so a save lost to KV's one-minute lag comes back on the next sync. Previews share the live data.

Any text can be pinned: a pin has text of its own, or follows a note or place. The Windows app in `neo-notes/` is this same code plus a window that shows the pins on top of games.

Tests: `node --test notes-core.test.mjs`.

## NEO OS, the homepage

The homepage is a desktop: the sky is its wallpaper and every tool is an app that opens in a window. It lives in `os.js` and `os.css`; add an app to the `apps` list in `os.js`.

- Two looks, Classic (taskbar, what everyone starts with) and Dock (just the sky, five apps on the Dock and eight in its menu, on purpose, so don't add to them), picked in Settings and kept in `localStorage['neo-os']` with each window's place.
- A window frames the tool's own page. The frame is named `neo-os`; `tools.html` then sets the class `in-os` and leaves out its sky and top bar (end of `tool-look.css`). `/tools` and every direct link work as before. `/?app=chess` opens the desktop with an app open.
- Visitors pick their own desktop shortcuts: the Add shortcuts window, or a right-click or long press on any app. Kept per look in `localStorage['neo-os'].desk`; until changed, a look shows its `usual` list.
- 2FA, Passwords and the server dashboard refuse to be framed, on purpose, so they open in a new tab.
- No `backdrop-filter` in `os.css`: blurring a moving sky makes an iPad lag. When a window fills the screen the sky stops drawing (`sky-rest`).

## The Games folder

`games/` holds the mini games behind the Games folder of NEO OS and `/tools/games/<name>`. `shell.js` is the frame around every game (size, start, pause, keys, fingers, sounds, leaderboard); each game is one file that only knows its own rules and drawing. `logic.js` has the rules that can be tested, `kit.js` the pixel and gem drawing.

- Add a game: a file in `games/`, a line in `GAMES` and `BOARDS` (`rules.js`) and in `LOAD` (`shell.js`), a `game(...)` line in `os.js`, an icon and a small screen in `tools-cards.js` (both named `game-<name>`), and `sitemap.xml`.
- `functions/api/games.js` keeps the leaderboards in KV: one key per score, `games:score:<board>:<name>:<score>:<time>`. Delete a name's keys to remove its score. Previews share the live leaderboards.

### Tower of the Caped Cat

`/tools/games/caped-cat`, and on its own at cat.neoragdoll.co.uk (`catSite` in `functions/_middleware.js`). `caped-cat.js` is the fight. Next to it: `tower-rules.js` (every number, the rooms, the cards), `tower-art.js` (all pictures), `tower-cape.js` (the cloth), `tower-camp.js` (shop, cards, saved progress), `tower-bosses.js`, `tower-sound.js` (effects and the band) and `tower-meow.js` (the cat voice and the songs, made in `tower-meow-worker.js`).

- Everything is drawn on one small canvas in whole pixels, then enlarged. The fight runs in steps of 1/120 s, so it plays the same on every screen.
- The cat is the Flappy Cat one, a little bigger: four legs, flat colours, no outline, plain eyes. It holds its weapon in its mouth, and the cape lies over its back.
- Every instrument in the music is a cat: meows are the tune, oohs the chords, a fast purr the bass, hisses and paws the drums. A song is written as notes in `SONGS`.
- There are two cats, Neo and Creed (`CATS` in `tower-art.js`), with the same body and other colours, ears and tail. Coins and levels are for both; what each one wears and holds is his own.
- `tower-menu.js` is the main menu and everything about two players; `tower-hands.js` says who plays with what (half a keyboard, a controller, half the screen). After every floor come the cards, then the upgrades.
- In `caped-cat.js`, `heroes` are the cats. `be(hero)` makes one of them `cat`, `me`, `powers` and `gear`, so the same code moves both. A cat without health lies down until the other has stood next to him for two seconds.
- Online (`tower-link.js`, through the rooms server) the page that made the room runs the monsters. The other one runs only its own cat, says what it hit, and draws the rest from what it is sent. If the friend leaves, the climb goes on alone; if the line drops, both wait.
- Climbs with two have a leaderboard of their own, `caped-cat-duo`.
- Progress is in localStorage (`neo-caped-cat`). The small part, without the climb in progress, is also in a cookie for `neoragdoll.co.uk`, so both addresses share it.
- `document.querySelector('.stage canvas').game` has `peek()` and `jumpTo(floor, cards)` for trying a floor.

### Nine Lives

`/tools/games/nine-lives` is zombie survival for one to four cats: alone, two on one screen, or up to four online. `nine-lives.js` draws and joins everything. Next to it: `lives-rules.js` (every number, the zombies, the park), `lives-sim.js` (the whole game without a screen, so Node can test it), `lives-net.js` (what is sent online), `lives-hands.js` (who plays with what), `lives-menu.js` (menus and shop), `lives-art.js` and `lives-sound.js`. The cats and the music are Caped Cat's.

- `step(world, inputs)` moves the game 1/60 s and leaves what happened in `world.events`; the screen only shows it.
- Online, through the rooms server, the page that made the room runs the world and sends it 14 times a second. The others move their own cat and say where it is, so walking never lags. A message must stay under 1500 characters.
- Raise `VERSION` in `lives-rules.js` when the numbers or the messages change, so an old page can't join a new one.
- `lives-sim.js` and `lives-net.js` import with `./` because Node loads them too; `stamp.py` knows about that.
- Scores are waves: `nine-lives` alone, `nine-lives-team` together. The game in progress is in localStorage (`neo-nine-lives`).
- `bot()` and `botShop()` in `lives-sim.js` play by themselves, for tuning how hard it gets.

Tests: `node --test games/games.test.mjs`.

## Controllers

`gamepad.js` gives every game a PS5, PS4 or Xbox controller through the browser's Gamepad API: it tells them apart by their id, draws the right buttons, walks through menus, vibrates, and has a keyboard on the screen for names and Krillion. Nothing happens until a button is pressed; touch, mouse or keys hide it again.

- A game imports `scene` and tells it which menu is open (`root`), what the buttons do while playing (`play`, `release`), what goes back, and its list of controls. The comment above `scene` has the rest. Sticks and triggers are read from `pad`, vibration is `pad.rumble`, and `key('a')` is a button as a picture that follows the controller.
- Menus need nothing extra if they are real buttons, links and inputs inside `root`. The first `.fill` or `.go` button is where a menu starts.
- The mini games' buttons are in `HANDS` (`games/shell.js`); a new game needs a line there.
- View or Create opens the controls, with a choice of button names for when the browser gets the controller wrong (Steam and DS4Windows say every controller is an Xbox one) and a switch for vibration. Kept in `localStorage['neo-pad']`.
- Only the page in front listens, so of the windows in NEO OS it is the active one.

- `pad` follows the controller used last. For two players at one screen, `hands()` gives every controller apart and `shake(index, ...)` vibrates one.

Tests: `node --test gamepad.test.mjs`.

## Flight Simulator

`/tools/flight-simulator` is the page in `flight/`, drawn with WebGL 2 and no library. It flies over the Ragdoll Islands: invented, and made from numbers each time.

- `physics.js` flies the planes, `missions.js` has the ring courses and landings, `land.js` the shape of the islands. These three import nothing, so tests can use them. `land-worker.js` works the islands out in pieces.
- `gfx.js` holds light by the hour, shadows, glow and the quality levels; `shaders.js` everything the graphics card runs. `quality.js` times a few real frames at the start to pick a level, then gives way when frames come late.
- `scene.js` draws ground, things, lamps and clouds; `islands.js` fills it. `models.js` has every shape, `actors.js` draws planes, rings and smoke. `hud.js`, `sound.js` and `main.js` do the instruments, sounds, controls and menus.
- Detail follows the level (`detail` 0 to 3 and `grass` in `LEVELS`, `DETAIL` in the shaders). `scenery.js` has the shapes seen from near and how far each reaches (`NEAR`), `dress.js` puts them round the big things of `islands.js`: roofs, balconies, gardens, cars, hedges, rocks. A square is dressed only when the plane is near. Grass is not stored: `grassV` works out every blade on the graphics card. `farm()` in `dress.js` and `FARM` in `shaders.js` are the same sum, so change both.
- A new plane: numbers in `PLANES` (`physics.js`), its shape in `fleet.js`, its cabin in `CABINS` (`cockpit.js`) and the runway it needs in `NEED` (`main.js`). The tests fly every plane by themselves.
- Easy mode is forgiving on purpose: `turn` in `PLANES` is how fast full stick swings each plane round, `scrape()` lets a belly or wing slide instead of crash, planes float, and flat roofs (`roofs()` in `scene.js`) can be landed on. Real mode has none of that.
- When the device stops the 3D view (`stopped` in `main.js`), the game takes a lighter level (`S.cap`), loads again and puts you back. The large programs are listed in `PROGRAMS` (`shaders.js`) and made ready one by one by `Gfx.warm`, so that a slow driver is not stopped by the browser.
- A plane's hull is a smooth skin (`fleet.js`); its paint, windows and panel lines are drawn per pixel by `LIVERY` in `shaders.js`, under the number it has in `PAINT`. Windows are holes, and the glass is drawn on top (`glassF`). Only the plane programs carry `LIVERY`, and only `thingF` carries walls, roofs and leaves: `surface(plane)` picks, so that neither gets too big.
- Trees, bushes and ferns are cards (`leafy` in `scenery.js`, material 12) with a picture of leaves from `pictures.js`, which also draws the names and the gem on the planes. Both pictures are made on a canvas at the start.
- Never write `discard` in the middle of a large shader. Direct3D's compiler can fail on it at the first drawing, and Chrome on Windows then loses its graphics process and all 3D. Set `gone = true` instead; `main()` cuts at the very end. A program that links is not proof: it has to draw, on Windows.
- Weather is in `weather.js` (numbers per weather, wind, rising air, storms, grey light) and `sky.js` (rain, snow, lightning). It only counts in free flight.
- `jobs.js` has the career's job board and prices, and `Mission`, the rules of every mission; `work.js` draws their menus. A new special mission: an entry in `SPECIAL`, its places in `special()` and its rules in `Mission.update`. The career is saved in the browser only (`neo-flight`, `career`).
- `lessons.js` has the flying school. A step is a sentence and a test for having done it; the tests have a pupil who flies every lesson by reading those sentences, so change both together.
- `crew.js` is flying together, through the rooms server (`rooms-server/`, game name `flight`). The one with the controls works out the flight and sends it 12 times a second; the others follow. `/fly/CODE` is the invite link. Only free flight can be flown together. Local test: any WebSocket server around `rooms-server/src/rooms.js` on port 8799.
- `ports.js` has the docks, the carrier, its wires and catapult; `tower.js` decides what the radio says. A new runway: `STRIPS` in `land.js` (eight at most, or raise the arrays in `shaders.js`).
- `a.care` turns on fuel, heat and damage (`wear` in `physics.js`). It is off in rings and landings, so the leaderboards stay fair. What broke goes into `a.news`, and `NEWS` in `main.js` has the words.
- The look (`style.css`): dark glass panes over the live world, Barlow and Barlow Condensed for words, B612 Mono for numbers (`fonts/`, open licences). `lobby.js` has the start screen's tabs, the hangar's numbers and the film behind them (`SHOTS`); `filming` in `main.js` plays it with your own plane. A free flight opens with a short shot (`open_`), and any key ends it.
- In flight, `hud.js` draws standing scales for speed and height, a compass tape and one line for power, flaps, wheels, fuel and engine. The round dials are only in the cockpit. The film colours are the last step, `finishF` in `shaders.js`; a new player starts in evening light (`S.film`).
- `guide.js` is the landing help: it plans a curved way to the runway over the hills, says one thing at a time (`words`), can fly it (`fly`, the "Show me" button), and gives stars. It starts by itself near an airfield, or with L. `way.js` draws the gold path. In Easy, `a.trim` makes a plane whose stick is let go follow that path. The tests land every plane with it.
- `chart.js` paints the map in tiles from the same numbers as the land, a few milliseconds a frame. `atlas.js` is the full screen map (M), and the small map uses the same tiles.
- `landmarks.js` has the great landmarks. One that stands on land needs level ground: `SITES` in `land.js`. `traffic.js` flies the other planes and the airship on rails.
- `cockpit.js` is the inside of every plane: `CABINS` says how each looks, the levers can be pulled, and the panel is a canvas drawn in millimetres and shown in 3D.
- Leaderboards are the games' ones: `flight-islands`, `flight-landing` in `games/rules.js`. Settings and bests are in `localStorage['neo-flight']`.
- `?mode=rings` or `landing` opens the menu on that choice. `window.neoFlight.force = { x, y }` holds the stick, for a test pilot.

Tests: `node --test flight/flight.test.mjs`.

## Marrow Lane

`/tools/marrow-lane` is a first-person horror game in an invented London tube station, drawn like a 1997 console. It is the page in `marrow-lane/`, WebGL 2 and no library.

- `map.js` is the plan: zones (a floor and a ceiling as sums), thin walls, doors, furniture, things to pick up, lamps, and the places the Signalman walks between (`beat`). It also does walking, seeing and finding a way. One cell is one metre, and no zone lies over another. `guard.js` is the Signalman. Neither needs a browser, so the tests use both.
- `build.js` turns the plan into walls and works out how every lamp falls on every corner, once, at the start. Lamps in the group `dim` are always on, `mains` come on with the power. Signs and posters are the lists at its top.
- `textures.js` paints every picture on a canvas, 128 dots for two metres. `gfx.swap` puts one picture in the place of another while playing (departure boards, posters).
- `gl.js` makes the old look: 240 lines, corners that snap to whole dots (`uSnap`), pictures that bend (`uBend`), 5 bits a colour with dithering. Each has a setting.
- `shapes.js` has the furniture, the train and the Signalman, all from boxes and prisms. `story.js` has every word, goal and hint. `main.js` runs the story: `USE` and `ACT` for things you can use, `story()` for what happens by itself.
- `sound.js` makes all sounds but the voices, which are in `voice/` (made once with SVOX Pico and eSpeak NG, then roughened with ffmpeg).
- The station's sign is a red gem with a bar, on purpose: the Underground's roundel is a trademark.
- Settings, the save and the endings found are in `localStorage['neo-marrow']`. `window.marrow` lets a test player walk through it: `step(dt)` runs the game without waiting.

Tests: `node --import ./marrow-lane/test-paths.mjs --test marrow-lane/marrow-lane.test.mjs`.

## Ragdoll Lab

`/tools/ragdoll-lab` is the Godot game of `neo-ragdoll-lab/` in the browser. `ragdoll-lab/` is built, don't edit it: change `neo-ragdoll-lab/` (its README says how) and run `neo-ragdoll-lab/web/make.sh`.

## Online rooms

People meet in the Flight Simulator and in Tower of the Caped Cat through a small server of its own, `rooms.neoragdoll.co.uk`; the code is in `rooms-server/`. It keeps the list of rooms and passes messages on, stores nothing, and knows nothing about flying, so another game can use it too.

- `rooms-net.js` is the connection. It comes back by itself and works out the server's time.
- Put the server on Cloudflare (once): the button in `rooms-server/README.md`. That makes a copy of the folder as a repository of its own, which is what Cloudflare runs from then on. A change here has to go there too.
- Try it here: `npm install && npm run dev` in `rooms-server/`; a game on `localhost` uses port 8799.

Tests: `node --test rooms-server/rooms.test.mjs`.

NEO Racing, a 3D racing game at `/tools/racing`, used it first. It was removed on 29 December 2026; its last version is in git at commit `8085527` (`racing/`, `vendor/three-racing.js`, `functions/api/race.js`, `functions/race/`, `functions/tools/racing.js`). Its scores and shared laps are still in the store (`games:score:race-*`, `drift-*`, `daily-*`, `games:ghost:*`, `race:share:*`).

## The homepage sky

The sky follows the real sun, moon and weather where the visitor is. Weather comes from [Open-Meteo](https://open-meteo.com/) (CC BY 4.0, free for non-commercial use), which is why it's credited on the page.

Preview any moment, place or weather: `/?at=2026-06-21T14:00Z&lat=51.51&lon=-0.13&weather=downpour`. Weather can be `clear`, `cloudy`, `overcast`, `drizzle`, `rain`, `downpour`, `storm`, `hail`, `flurries`, `snow`, `blizzard`, `mist` or `fog`.

## All Apps, wrong addresses and link previews

- `tools-find.js` is the search on `/tools` and the row of apps used last (`localStorage['neo-recent']`, shared with the homepage). A new app needs a line in `APPS` there. The cards are in the order they have in `tools.html`.
- NEO OS keeps what is open in `sessionStorage['neo-os-open']`, so windows come back after a reload or a visit to another page. Games and big 3D pages come back on the taskbar only, and load when tapped.
- `404.html` is shown for any address that doesn't exist, also under `/tools/`.
- `og/<name>.png` (1200 x 630) is the picture shown when an app's link is shared: its card's moving screen, icon and name. A new app needs one.
- Files with a `?v=` from `stamp.py` are kept by browsers for a week, so never skip the stamp. It also writes `functions/_lib/stamp.js`: a copy of the site answers `no-store` for any other version, or an old copy could be kept under a new name while a deploy spreads (that broke the flight simulator on 29 December 2026).
- The Rocket League tracker only looks for the game on a computer once somebody has opened it, because Chrome asks permission for that.

## How the tools look

`tool-look.css` holds what the tools on `/tools` share: glass panels with a coloured top edge (`.panel`), fields, buttons and the pixel trims. A panel's colour is `data-c="green"` (or red, blue, purple, gold, orange, pink, cyan). Each tool has a theme of its own on top of that; the moving pixel pictures between two panels are drawn in `tool-marks.js`.
