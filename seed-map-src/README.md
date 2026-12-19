# Seed Map generator (seed-map.wasm)

`seed-map.wasm` is [cubiomes](https://github.com/Cubitect/cubiomes) (MIT, Cubitect) plus the small wrapper in `seedmap.c`, compiled with [wasi-sdk](https://github.com/WebAssembly/wasi-sdk) 25.

```sh
git clone https://github.com/Cubitect/cubiomes.git   # next to seedmap.c
W=/path/to/wasi-sdk-25.0-x86_64-linux; C=cubiomes
$W/bin/clang --sysroot=$W/share/wasi-sysroot -O3 -mexec-model=reactor -fvisibility=hidden \
  -Wl,--export-dynamic -Wl,--export=malloc -Wl,--export=free -Wl,--strip-all \
  -D_WASI_EMULATED_PROCESS_CLOCKS -lwasi-emulated-process-clocks -o ../seed-map.wasm seedmap.c \
  $C/generator.c $C/finders.c $C/biomes.c $C/biomenoise.c $C/layers.c $C/noise.c $C/util.c -lm
```

cubiomes was at commit e61f905 when this was built. Its newest version is 1.21.4 (Winter Drop), which the map labels "1.21.4 and newer".
