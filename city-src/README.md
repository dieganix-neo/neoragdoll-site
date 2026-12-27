# City preview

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
