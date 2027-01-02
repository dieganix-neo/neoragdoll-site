# NEO Ragdoll Lab

An active ragdoll game for the browser (iPad too), Windows and Mac, made in Godot 4.8 with Jolt physics. Controls and how the physics works: [README.txt](README.txt).

GitHub Actions builds and tests every change. On `main` it replaces both downloads in the [`neo-ragdoll-lab` release](https://github.com/dieganix-neo/neoragdoll-site/releases/tag/neo-ragdoll-lab).

- `cat.gd` the physical character, `anim.gd` the hidden animated skeleton it chases, `moves.gd` kicks, headbutt, backflip, crawling and so on (each a pose plus real forces), `fighter.gd` the mind of the others, `guns.gd` guns and explosions, `web.gd` the webs, `marks.gd` the aim rings, `fx.gd` flashes and smoke, `level.gd` the room, `main.gd` input, camera and spawning, `hud.gd` the text and settings.
- `app.gd` is the game around the levels: menu, wardrobe, options, the fall. `field.gd` the meadow, oak, trapdoor and shaft, `lean.gd` how he waits, `outfit.gd` and `cape.gd` what he wears, `shapes.gd` the mesh maker, `look.gd` buttons, `play_page.gd` the Play screen, `lineup.gd` who stands beside it, `nav.gd` menus with a controller or keys, `touch.gd` the touch buttons.
- A level is a `LabRoom` (`level.gd`) that builds itself in `build()`, with `await breathe()` between pieces so it can load while he falls. Puzzle levels are `PuzzleRoom`s (`puzzle.gd`: walls, gates, blocks, places to come back to, the star at the end) and use the buttons, switches, plates, doors, fans and lift of `gadgets.gd`: `oak_room.gd` The Sky Garden (ropes), `wind_room.gd` The Windworks (fans), `moon_room.gd` Moon Base (gravity), `light_room.gd` The Light Temple (mirrors and light), `snow_room.gd` Frostbite Peak (`frost.gd`: torches, melting ice, water, snowboards), `echo_room.gd` The Echo (`echo.gd`: a recorder and the echo of him). A new one needs an entry in `LEVELS` and `NEXT` (`app.gd`), in `main.gd` `set_up` and `PUZZLES`, and `art/level_ID.jpg`. `finish.gd` is what happens when he reaches the star.
- `web/make.sh` builds the website version into `../ragdoll-lab` (commit the result). It needs the template `web_nothreads_release.zip`. The engine is over Cloudflare's 25 MB for one file, so it is stored packed and `web/index.html` opens it. In a browser, characters far away sleep (`thrifty`).
- Tests of the game itself: `godot --headless --fixed-fps 60 --path . -- app oakall`, names in `dev/apptest.gd`. `oakall`, `wind`, `moon` and `light` play a puzzle level from start to end; `ROOM=5 ... app oakn` (or `windl`, `moonl`, `lightn`) plays one of the later rooms, `newoak`, `newwind`, `newmoon` and `newlight` take pictures. The little pictures in the wardrobe come from `dev/pics.gd`, the leaves from `dev/make_leaves.py`.
- Scripted tests: `godot --headless --fixed-fps 60 --path . -- climb3 who=neo`. The names are the `t_...` functions in `dev/test.gd`. Add `shot=/tmp/x every=.5` without `--headless` for pictures.
- `python3 dev/make_doll.py` builds the white character, `python3 dev/make_doll.py neo` builds Neo from the same body (needs torch, scipy, scikit-image).
- `python3 dev/make_sounds.py` makes the gun sounds, `python3 dev/make_more_sounds.py` those of the puzzle levels.
- `./build.sh` builds both versions into `build/` (Linux, with Godot's export templates installed). The version number is `config/version` in `project.godot`.
- The Mac app has no paid Apple signature, so the first open needs System Settings, Privacy & Security, Open Anyway.

## Fight (15.0)
`fight.gd` runs rounds, score and the camera, `fight_bar.gd` draws it, `brawler.gd` is the mind of a computer player. A stage is a `LabRoom` with `corners` (starts), `middle`, `view` (where the camera stands), `out(c)` (thrown off), `go()` (the round begins) and `flee(c)` (danger: which way is safer, straight down means lie down): `ring_room.gd`, `roof_room.gd`, `truck_room.gd`. Add it to `PlayPage.stages`, `LEVELS` and `art/level_<id>.jpg` (`app cardring` takes pictures). `app fightring` lets four computer players fight a whole match. The place at (0, 0, 3) must be floor: he lands there.


## Two players on one computer (15.1)
`seat.gd` is player two: own controller, camera, aim marks and tip. Outside a fight two SubViewports share the world and the root viewport draws no 3D; at the end of a level `one(true)` goes back to one picture. `app.two` is {device, look}, `app.p1` the controller that player one's menus were last moved with (-1 keyboard), `main.mine` the controller player one listens to. Rooms must loop over `game.players()` or ask `game.closest(p)`, never only `game.cat`. Tests: `two`, `twofight`, `twooak`. Real controllers were not tried.

## Stages from his photos (17.0)
`stage.gd` is what the newer fight stages share: everything that stands still is painted into one mesh (`b`), with plain boxes to bump into (`hard`), `stairs()` that look like steps and feel like a slope, `safe(c, p)` (may a computer player stand there) and `way_up(c)` (he is down somewhere and has to climb back). Measure against the white one: 1.46 m. Colours come out stronger than they are written, so write them pale.
- `roof_room.gd`: 16 by 11 m, a wall of 0.36 m all around.
- `box_room.gd`: every rope is one long bar on springs (`soft`: it never hurts), drawn as a line that bends where somebody leans in. Out is whoever touches the floor.
- `subway_room.gd`: which train comes when follows from the clock and `luck` alone (`plan`, `nose`), so online only those two are sent. Every 8 s, warning 2 s before, from the fifth on both tracks. The near train is half see-through.
- Tests: `ropes`, `train`, `fightroof`, `fightboxing`, `fightsubway`.

17.1: after 45 s of a round comes sudden death (`SUDDEN`, `fling` in `fight.gd`): a knockout throws you to the
nearest edge. A stage whose edges are partly blocked says so in `safe()` and `way_out()` (the roof's billboards),
otherwise computer players carry people there for a minute. A hanging computer player lets go after 2.5 to 4.5 s.
Measure round lengths after any change here: an unfinished round is "Nobody wins". Test `again` (LEVEL=roof) ends 12 matches and starts anew.

## Online (16.0)
Up to four people in a room with a code, through the rooms server the site's other online games use (`../rooms-server`, unchanged). `net.gd` is the line and the room, `link.gd` one level played together, `far.gd` somebody who is played on another computer.
- Everybody's own character runs on his own computer and never waits for the line. Twenty times a second each computer sends its bodies (88 bytes each: place, speed, 17 turns) and what happened. The others are whole ragdolls with weight, steered to where the news says they are by now.
- A blow is decided by whoever throws it and felt by whoever it hits: `blow()` on a far one sends it over. Who is held is tied to the hand of the other one's body on his own computer too. Loose things belong to whoever touched them last.
- The lead (the host) looks after the computer players, the moving parts of a stage (`news()` and `hear()` in the rooms) and the rounds; everybody says himself when he falls off. Away for 3 seconds: the next one leads. Away for 6: out of the level.
- New puzzle parts must work the same on every computer: buttons are sent (`Press.push`), everything else follows from the bodies. Never ask for `game.cat` only.
- Tests: `dev/net.sh TEST PEOPLE DELAY` starts the server here and so many copies of the game: `netpuzzle` (also measures how late the others are seen), `netfight` (LEVEL=roof, ring, trucks), `netdoors`, `netdrop` (WHO=host or join loses the line), `netlevel` (LEVEL=wind, moon, light, snow, echo). Needs `npm i ws` in /tmp/rs. Measured 2027-01-01: with 80 ms on the line the others are seen 20 to 50 ms late, with 150 ms about 50 ms.

## The browser version

`Shapes.few` is true in a browser: 120 physics steps a second (240 elsewhere), `models/*_lite.scn` (made by `dev/lite.gd`, run it after changing a model), simpler boxes, one shadow map, and `LabRoom.pack()` melts everything that never moves into one mesh per colour. `warm.gd` draws every kind of surface once while he is in the menu, because a browser freezes when a new kind first appears. A new level that brings a new kind of material adds it there. `app.gd keep_up()` lowers the resolution while a tablet can't keep up. Add `few` after `-- app name` to test all this on a computer.

## Slow computers (13.1)

`gfx.gd` has four grades (Lowest, Low, Medium, High) and Auto, the default. Auto guesses from the graphics chip and the processor, then counts pictures a second in the menu and in a level: three slow seconds in a row are one step down, and it only tries a higher grade when there is plenty to spare and that grade was not too much in the last week. Low and Lowest set `Shapes.few` on a PC too (120 physics steps, simple meshes, `pack()`, far rooms hidden, far fighters asleep), even half way through a level (`RagCat.retune`), so whatever a level builds must survive `pack()` at any moment. They also write `user://graphics.cfg`, which makes the next start use OpenGL instead of Vulkan (`config/project_settings_override`); if a PC can't start the game that way, delete that file. Tests: `auto`, `midway`, and every level with `few`. `GRADE=0` to `3` fixes the grade, `LEVEL=light ... app cost` prints what a level costs.

## Feel (12.0)
Gravity is `RagCat.G` (12.5; also `3d/default_gravity` in project.godot), walking 2.4 m/s, running 4.9. Use `RagCat.G` wherever something is thrown or held up. Aim assist is `seek()` in cat.gd: a fist is steered onto the nearest head within reach of where he looks, a hand onto the nearest button or loose thing. Only the player has it. Tests: `aimhead`, `aimgrab`.

## The same in every puzzle level (13.0)
Red button: opens for good. Violet button: only for a few seconds (`Gadgets.SHORT`). Switches with two states: blue and orange. Plates and the light over each door: orange while they wait, green when they work. `status()` shows "Room 3 of 8" (`part_of` where there are more places to come back to than rooms). Every level has six to eight rooms.
