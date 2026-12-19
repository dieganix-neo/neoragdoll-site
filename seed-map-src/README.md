# Seed Map generator (seed-map.wasm)

`seed-map.wasm` is [cubiomes](https://github.com/Cubitect/cubiomes) (MIT, Cubitect, commit e61f905) with a 26.4 patch, plus the small wrapper in `seedmap.c`, compiled with [wasi-sdk](https://github.com/WebAssembly/wasi-sdk) 25.

## 26.4 support (`cubiomes-26.4/`)

cubiomes stops at 1.21.4. In `cubiomes-26.4.patch`:

- `tables/btree264.h` holds the overworld biome search tree (Climate.RTree, which has 19 children per node in 26.x). `Dump.java` dumped it from the official 26.4.1 server jar, which isn't obfuscated.
- In 26.4, `Climate.Parameter.distance` treats ranges as [min, max). The overworld search and the Nether biome choice copy that rule.
- Adds the new biomes (sulfur caves, dappled forest and ice caves) and the 26.4 stronghold biome list, and lets mansions generate in pale gardens.
- `seedmap.c` adds abandoned camps (structure_set/abandoned_camp.json: spacing 37, separation 8, salt 91231127).

## Checks against the game's own code

The Java files run the 26.4.1 server classes with JDK 25:

- **Biomes** (`Verify.java`): 262,500 sampled points across several seeds and heights, in the Overworld and Nether. Two differ, both exactly on a biome boundary.
- **Strongholds** (`Strong.java`): all 128 match for 6 seeds.
- **Spawn origin** (`Spawn.java`): matches to within a few blocks.
- **Abandoned camps** (`Camp.java`): the candidate positions match.

## Build

```sh
git clone https://github.com/Cubitect/cubiomes.git && (cd cubiomes && patch -p1 < ../cubiomes-26.4/cubiomes-26.4.patch)
W=/path/to/wasi-sdk-25.0-x86_64-linux; C=cubiomes
$W/bin/clang --sysroot=$W/share/wasi-sysroot -O3 -mexec-model=reactor -fvisibility=hidden \
  -Wl,--export-dynamic -Wl,--export=malloc -Wl,--export=free -Wl,--strip-all \
  -D_WASI_EMULATED_PROCESS_CLOCKS -lwasi-emulated-process-clocks -o ../seed-map.wasm seedmap.c \
  $C/generator.c $C/finders.c $C/biomes.c $C/biomenoise.c $C/layers.c $C/noise.c $C/util.c -lm
```
