# NEO Honey Xray

A Minecraft resource pack that shows beehives and bee nests full of honey through walls.
What it does and how to install it is in [RELEASE.md](RELEASE.md).

- `honey.glsl`: spots the corners of a full hive, brings them in front of everything and keeps far ones big enough to see
- `build.py`: draws the textures, makes the block models, and adds `honey.glsl` to Minecraft's and Sodium's terrain shaders

Needs Python 3:

```
python3 build.py    # makes build/NEO-Honey-Xray.zip
```

When Minecraft or Sodium updates, change `MINECRAFT`, `SODIUM` and `FORMATS` in `build.py`.
The build stops if their shader no longer fits; if it passes, still look at a hive in the game.

Every merge to `main` that changes this folder puts the new zip in the `neo-honey-xray` release.
