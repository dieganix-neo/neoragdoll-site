# Spider-Neo

A web-swinging ragdoll game at `/tools/game-city`, set in Eastmere, a made-up city of about 6 by 6 km. High-rise downtown, villas, terraces, estates, flyovers, a beach and a pier: every street, place, person, vehicle, weapon and sound is original. No map data, Street View, photos, recordings or anything from another game was used, and it should stay that way.

Everybody in the city is the same guy: the owner's own model (`guy.json`, made from his `character-rig.fbx`), with and without the cap. The hero wears an original costume: purple jumper with a wonky web, an N with eight noodle legs, stripy leggings, yellow gloves and boots. Keep it original: no characters, suits, logos or models from films, comics or other games. There are no children in the crowd and no gore.

## How it is made

Python lays out and builds everything once; the browser only draws it.

| File | What it does |
| --- | --- |
| `net.py`, `roads.py` | The road network: highway, ramps, flyover, tunnel, bridges, roundabouts, streets, dead ends, rail |
| `traffic.py` | Lanes, turns, signals, stop and give-way lines, limits, one-ways, bus lanes, zebras |
| `geo.py` | Shapes on the ground: carriageways, kerbs, markings, water, embankments |
| `place.py`, `props.py` | Districts, buildings, landmarks, trees, lamps, signs, parked cars |
| `people.py` | Pavement loops and where people cross |
| `cast.mjs`, `guy.json` | The guy: sorts out which way his surface faces, cuts him into head, top, hands, trousers, shoes and cap, and writes `game-city/cast.bin` |
| `bake.py`, `build.py` | Writes `game-city/data/`: 256 m squares, the big map, traffic and people |

    pip install numpy scipy shapely mapbox_earcut pillow
    python3 game-city-src/build.py      # about four minutes; `build.py 2` redoes only what stands on the roads
    node game-city-src/cast.mjs         # only when the guy's shape changes
    python3 stamp.py

The data gets a version from its own contents (`v` in `city.json`), so browsers keep it for a year and fetch it again only when the city changes.

`vendor/three.js` is three.js r188 (MIT) cut down to the parts used. Shapes such as cylinders and cones are not in it: build them as `BufferGeometry`.

## In the browser

`main.js` runs the game. `world.js` loads squares near the car (`mesh-worker.js` builds them), `houses.js`, `kit.js`, `landmarks.js` and `ground.js` make the shapes, `textures.js` draws every texture in code, `traffic.js` and `people.js` are the simulation, `life.js` draws it, `drive.js` is the car's handling, `map.js` the maps and `roads.js` finds routes.

| File | What it does |
| --- | --- |
| `play.js` | The player: walking, camera, keys, mouse, touch and gamepad, getting in and out, HUD, settings (saved as `spider-neo`) |
| `physics.js` | What holds a body together, loose cars and street furniture, and the walls and ground they hit |
| `puppet.js` | Everybody's body: a limp ragdoll. No poses, steps or animations, only forces: an invisible string at the shoulders that holds it up and drags it, a push, a thrown fist, ropes and gravity. Also the floppy guns |
| `hero.js` | The hero: running, jumping, webs as real ropes, reeling, zips, wall climbing, recoil. He flops down when no key is pressed. Webs and shots go exactly where the cross is: no aim help, keep it that way |
| `webs.js` | Drawing webs, and people stuck to walls with them |
| `talk.js` | Everything anybody says, speech bubbles and choices |
| `gang.js` | The Magpies: where they gather, when they lose patience, how they fight |
| `missions.js` | The six jobs, their hosts and markers, small troubles in between (progress saved as `spider-neo-jobs`) |
| `body.js`, `cast.js` | His skeleton and measures; drawing every person in a few draw calls, with clothes painted in the shader. Heads are blank: nobody has a face |
| `crowd.js` | Everyone on foot near you: walking, chatting, running away, filming, fighting back |
| `garage.js` | Every car that is not in traffic: dents, smoke, fire, explosions, theft |
| `arms.js` | Weapons, shots and effects |
| `law.js` | Heat, patrol cars, officers, arrests |
| `noise.js` | All sound, made in code |

Traffic cars and walkers are cheap simulations. The moment one is hit, shot at or stolen it is handed to `garage.js` or `crowd.js`, which run real physics.

Try a place: `/tools/game-city?at=x,z,heading&hour=22` starts in a car there; add `&foot` to start on foot. `window.city` has the test hooks.

## Checks

    python3 game-city-src/checks.py                       # overlaps, and a car body swept down every lane
    node game-city-src/test-traffic.mjs 30 market         # traffic and people: touches, red lights, people hit
    node game-city-src/test-drive.cjs URL 0 1             # random rough driving in the real page
    node game-city-src/test-physics.mjs                   # ragdolls and loose cars: settle, stay in one piece, stay out of walls and ground
    node game-city-src/test-hero.mjs                      # the hero: stands, runs, jumps, falls, swings, reels, zips, climbs
    node game-city-src/test-foot.cjs URL 0 1              # random trouble on foot, on webs and in cars: nobody stuck, sunk or inside a wall
    node game-city-src/test-route.cjs URL 0 1             # careful trips across the city

They read only the files that are shipped, not the builder's own plans. Don't run them during a build.
