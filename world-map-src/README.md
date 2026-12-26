# World map pictures and shapes

Makes the files in `world-map/` from the game: block textures and shapes, and the 3D shape and skin of every mob. Run it again for a new Minecraft version, then raise the version in `world-map.js`.

1. Unpack `assets/minecraft` from the client jar and `data/minecraft/worldgen/biome` from the server jar.
2. Compile and run `DumpModels.java` (Java 25) with the client jar and its libraries on the class path. It writes the shape of every mob to the file you name.
3. `python3 build.py ASSETS BIOMES DUMP` (needs Pillow).
