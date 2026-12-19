# Tag! (tag.neoragdoll.co.uk)

- `gen_assets.py` draws every sprite sheet, tileset and background into `/tag/assets/` from one 32-colour palette. Run `python3 tag-src/gen_assets.py`.
- `maps.py` builds the three 48x27 tile maps. Run `cd tag-src && python3 maps.py`, then paste into `/tag/maps.js` (format shown there).
- Game code: `/tag/core.js` (physics + bot nav graph, no DOM), `/tag/game.js` (rendering, input, menu, bots), `/tag/font.js`.
- `functions/_middleware.js` serves `/tag/` at the root of the `tag.` subdomain.
