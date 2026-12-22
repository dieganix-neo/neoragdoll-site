# Meltdown (tag.neoragdoll.co.uk)

Hot potato on a floor that is lava. 2 to 4 players on one keyboard, gamepads or touch, with CPU players.

- `logic.js`: arenas, physics, the bomb, crumbling slabs, rising lava and the bots. No DOM, so matches can be simulated in Node.
- `game.js`: canvas rendering (all vector, drawn at the screen's real resolution), particles, synthesised sound, menus, input.
- Arenas are the `ARENAS` strings in `logic.js` (32x18 cells of 50px; `=` slab, `S` slab with a spawn).
- `?demo=Caldera&n=4` starts a CPU-only match straight away (add `&human=1` to play as P1).
- `functions/_middleware.js` serves `/meltdown/` at the root of the `tag.` subdomain.
