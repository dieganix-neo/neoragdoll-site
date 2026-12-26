# NEO Map

The server mod behind the Live World Map tool (`world-map.js`). What it does and how to install it is in [RELEASE.md](RELEASE.md).

- `MapServer.java`: the web addresses below, on `127.0.0.1:25578`
- `LiveState.java`: players, mobs, what they wear, hold and do, and cracks in blocks. Every tick (50 ms) while someone is looking, on a Raspberry Pi every fourth; `-Dneo.map.every=4` sets it by hand
- `BlockPatches.java`: a placed or broken block, told at once; the whole piece follows about a second later
- `WorldTiles.java`: the pieces of land, made on one low-priority thread when someone looks at them, and kept in `neo-map-cache`
- `TileBuilder.java`, `RegionData.java`: the two kinds of piece, close-up and far away
- `mixin/LevelChunkMixin.java`: notices changed blocks, `mixin/ServerLevelMixin.java`: cracks

| Address | What |
| --- | --- |
| `/map/info?dim=overworld` | spawn, and which parts of the world exist |
| `/map/live?dim&x&z&r&boot&since&tiles` | players, mobs and changed pieces since the last look, for a visitor who can't keep a line open |
| `/map/stream?dim&x&z&r` | the same and more, told the moment it happens (server-sent events) |
| `/map/look?id&x&z&r` | where the camera of that open line is now |
| `/map/near/overworld/X.Z.bin` | 64 by 64 blocks, every face that can be seen |
| `/map/far/overworld/X.Z.bin` | 512 by 512 blocks from above, every second block |
| `/map/skin/ID.png` | the skin of a player who is online |

The website reaches it through the Cloudflare tunnel, which needs this rule before the other ones:

```
  - hostname: mcbridge.neoragdoll.co.uk
    path: ^/map(/|$)
    service: http://localhost:25578
```

Needs Java 25 and Python 3:

```
python3 build.py    # makes build/neo-map.jar
python3 test.py     # starts a real server, logs in a player and reads the map
```

Every merge to `main` that changes this folder puts the new jar in the `neo-map` release.
