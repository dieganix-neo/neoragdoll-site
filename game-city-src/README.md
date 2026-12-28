# Eastmere, the city game

A made-up city, about 6 by 6 km, to drive around at `/tools/game-city`. Its mix of terraces, semis, estates, docks, towers and flyovers is loosely based on east London, but every street and place is invented. No map data, Street View or photos were used.

## How it is made

Python lays out and builds everything once; the browser only draws it.

| File | What it does |
| --- | --- |
| `net.py`, `roads.py` | The road network: highway, ramps, flyover, tunnel, bridges, roundabouts, streets, dead ends, rail |
| `traffic.py` | Lanes, turns, signals, stop and give-way lines, limits, one-ways, bus lanes, zebras |
| `geo.py` | Shapes on the ground: carriageways, kerbs, markings, water, embankments |
| `place.py`, `props.py` | Districts, buildings, landmarks, trees, lamps, signs, parked cars |
| `people.py` | Pavement loops and where people cross |
| `bake.py`, `build.py` | Writes `game-city/data/`: 256 m squares, the big map, traffic and people |

    pip install numpy scipy shapely mapbox_earcut pillow
    python3 game-city-src/build.py      # about two minutes
    python3 stamp.py

The data gets a version from its own contents (`v` in `city.json`), so browsers keep it for a year and fetch it again only when the city changes.

`vendor/three.js` is three.js r188 (MIT) cut down to the parts used.

## In the browser

`main.js` runs the game. `world.js` loads squares near the car (`mesh-worker.js` builds them), `houses.js`, `kit.js`, `landmarks.js` and `ground.js` make the shapes, `textures.js` draws every texture in code, `traffic.js` and `people.js` are the simulation, `life.js` draws it, `drive.js` is the car, `map.js` the maps and `roads.js` finds routes.

Try a place: `/tools/game-city?at=x,z,heading&hour=22`. `window.city` has the test hooks.

## Checks

    python3 game-city-src/checks.py                       # overlaps, and a car body swept down every lane
    node game-city-src/test-traffic.mjs 30 market         # traffic and people: touches, red lights, people hit
    node game-city-src/test-drive.cjs URL 0 1             # random rough driving in the real page
    node game-city-src/test-route.cjs URL 0 1             # careful trips across the city

They read only the files that are shipped, not the builder's own plans. Don't run them during a build.
