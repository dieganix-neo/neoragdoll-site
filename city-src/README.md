# The city, York Road to Mile End Park

`/tools/city` is the whole route: York Road in Forest Gate, Stratford, the High Street, the Bow Flyover, Bow Road and Mile End
Park, with about 850 metres either side. The viewer is in `/city/app/`, the city itself in `/city/tiles/`, one square of 256 metres per pair of files:
`x_za.bin` is the rough one (buildings, trees, ground every 8 m; all of them load at the start) and `x_zb.bin` the fine one (ground every
metre, road paint at 8 dots a metre, fences, shop signs, street furniture; loaded within 380 m of you, dropped past 560 m).

    pip install numpy scipy pillow shapely pyproj pyarrow opencv-python-headless mapbox_earcut fonttools brotli tifffile imagecodecs
    python3 fetch.py     # map data into /tmp/city (or CITY_CACHE)
    python3 route.py     # every tile, about a minute; "python3 route.py 9_8" does one

`landmarks.py` holds the shapes an outline and a height get wrong (Orbit, London Stadium, Aquatics Centre, gasholders, minarets).
Change `V` in `city/app/app.js` whenever the tiles change. Keep the list of materials in `route.py` in the order `shaders.js` has it.

One unit is 1/32 metre: every corner sits on that grid and the shader draws bricks, windows, kerbs and road paint in cells of that size.
The solid itself is not stored as cubes, because a cubic metre would hold 32,768 of them.

If `dsm.tif` and `dtm.tif` (Environment Agency LIDAR, 1 m surface and terrain) are in the cache folder, roof heights come from them.

## What is estimated in the full city
- Heights: 3 m a storey where the map gives storeys (most), the map's own height where it has one, about 100 set by hand, the rest (about one in five) a guess by type.
- Street lamps about every 32 m where none are mapped, overhead line masts, and about 6,600 trees in woods, parks and gardens. The other 5,500 trees are mapped.
- Which window, door, brick and roof a building has, unless the map gives its material or colour. Road widths by lanes and type.
- Bus stops, crossings, signals, fences, walls, railings, bollards, benches, bins and post boxes are where the map has them; their sizes are standard ones.

# The first preview

`/tools/city-preview` is Bow Roundabout, the Bow Flyover and the A12 underpass built from blocks, 1 block = 1 metre
(768 by 640 metres). The page is in `/city/`: `city.js` draws it with WebGL 2, `mesh-worker.js` turns blocks into
rectangles, `blocks.js` holds the block list and their 16 by 16 pixel pictures.

`city/bow.bin` is made here:

    pip install numpy scipy pillow shapely pyproj pyarrow
    python3 fetch.py     # map data into /tmp/city (or CITY_CACHE)
    python3 build.py     # writes ../city/bow.bin; add "x0 y0 width height name" (British National Grid) for another area

Change the `?v=` after `bow.bin` in `city.js` whenever the file changes.
Keep the block list in `build.py` and `blocks.js` in the same order.

## Where it comes from
- Buildings, roads, railways, water, land and lamps: OpenStreetMap through [Overture Maps](https://docs.overturemaps.org/attribution/) (ODbL).
- Ground heights: [terrain tiles on AWS](https://registry.opendata.aws/terrain-tiles/), here Environment Agency LIDAR DTM, 2 m (Open Government Licence v3).
- The page must keep the credit line at the bottom.

## What is estimated
- Building heights: 3 m a storey where the map gives storeys, the map's own height where it gives that, else a guess by type.
- Road widths by road type, the height of the flyover's crest, colours the map does not give, St Mary's tower, and trees in parks and gardens.
