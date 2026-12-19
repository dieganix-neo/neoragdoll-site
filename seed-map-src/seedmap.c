// NEO Seed Map: thin WebAssembly wrapper around cubiomes (MIT, Cubitect).
#include "cubiomes/generator.h"
#include "cubiomes/finders.h"
#include "cubiomes/util.h"
#include <stdlib.h>
#include <string.h>

#define EXPORT __attribute__((visibility("default")))

static Generator g;
static SurfaceNoise sn;
static int gMc = MC_NEWEST, gDim, gReady;
static uint64_t gSeed;
static unsigned char colors[256][3];
static int *buf;
static size_t bufLen;
static int out[200000];
static float heights[512 * 512];

EXPORT int *sm_out(void) { return out; }
EXPORT float *sm_heights(void) { return heights; }

EXPORT unsigned char *sm_colors(void) { initBiomeColors(colors); return &colors[0][0]; }
EXPORT const char *sm_biome_name(int mc, int id) { const char *s = biome2str(mc, id); return s ? s : ""; }

EXPORT void sm_init(int mc, int dim, unsigned lo, unsigned hi, int large) {
    gMc = mc; gDim = dim; gSeed = ((uint64_t)hi << 32) | lo;
    setupGenerator(&g, mc, large ? LARGE_BIOMES : 0);
    applySeed(&g, dim, gSeed);
    initSurfaceNoise(&sn, dim, gSeed);
    gReady = 1;
}

// Biome ids for a rectangle at the given scale (1, 4, 16, 64 or 256). y is in scaled units.
EXPORT int *sm_gen(int scale, int x, int z, int sx, int sz, int y) {
    Range r = { scale, x, z, sx, sz, y, 1 };
    size_t need = getMinCacheSize(&g, scale, sx, 1, sz);
    if (need > bufLen) { free(buf); buf = malloc(need * sizeof(int)); bufLen = need; }
    if (genBiomes(&g, buf, r)) return 0;
    return buf;
}

// Approximate surface heights at scale 4 (1.18+ overworld, and the End). Fills sm_heights().
EXPORT int sm_height(int x, int z, int w, int h) {
    if (w * h > 512 * 512) return 1;
    return mapApproxHeight(heights, 0, &g, &sn, x, z, w, h);
}

// Abandoned camps (26.3+): random spread 37/8, salt 91231127 (structure_set/abandoned_camp.json).
// Any of the 18 camp variants generates if the biome at the start is one of theirs.
#define CAMP 100
static const StructureConfig campConf = { 91231127, 37, 29, Feature, DIM_OVERWORLD, 0 };
static int campBiome(int id) {
    switch (id) {
    case bamboo_jungle: case birch_forest: case cherry_grove: case dappled_forest: case flower_forest:
    case forest: case meadow: case old_growth_birch_forest: case old_growth_pine_taiga:
    case old_growth_spruce_taiga: case pale_garden: case savanna: case snowy_taiga: case sparse_jungle:
    case swamp: case taiga: case windswept_forest: case wooded_badlands: return 1;
    }
    return 0;
}

// Structures of one type in a block rectangle. Writes x,z pairs (plus a variant flag) into out.
EXPORT int sm_structs(int st, int x0, int z0, int x1, int z1, int max) {
    StructureConfig sc;
    if (st == CAMP) {
        if (gMc < MC_26_4 || gDim != DIM_OVERWORLD) return 0;
        sc = campConf;
    } else if (!getStructureConfig(st, gMc, &sc)) return 0;
    if (sc.dim != gDim) return 0;
    int rs = sc.regionSize * 16;
    int rx0 = (int)floor((double)x0 / rs) - 1, rz0 = (int)floor((double)z0 / rs) - 1;
    int rx1 = (int)floor((double)x1 / rs) + 1, rz1 = (int)floor((double)z1 / rs) + 1;
    int n = 0;
    for (int rz = rz0; rz <= rz1; rz++)
    for (int rx = rx0; rx <= rx1; rx++) {
        Pos p;
        if (st == CAMP) {
            p = getFeaturePos(sc, gSeed, rx, rz);
            if (p.x < x0 || p.x >= x1 || p.z < z0 || p.z >= z1) continue;
            if (!campBiome(getBiomeAt(&g, 4, (p.x >> 2) + 2, 319 >> 2, (p.z >> 2) + 2))) continue;
            if (n + 3 > max) return n / 3;
            out[n++] = p.x; out[n++] = p.z; out[n++] = 0;
            continue;
        }
        if (!getStructurePos(st, gMc, gSeed, rx, rz, &p)) continue;
        if (p.x < x0 || p.x >= x1 || p.z < z0 || p.z >= z1) continue;
        if (!isViableStructurePos(st, &g, p.x, p.z, 0)) continue;
        if (gMc >= MC_1_18 && gDim == DIM_OVERWORLD && !isViableStructureTerrain(st, &g, p.x, p.z)) continue;
        if (st == End_City && !isViableEndCityTerrain(&g, &sn, p.x, p.z)) continue;
        int extra = 0;
        if (st == End_City) {
            Piece pieces[END_CITY_PIECES_MAX];
            int np = getEndCityPieces(pieces, gSeed, p.x >> 4, p.z >> 4);
            for (int i = 0; i < np; i++) if (pieces[i].type == END_SHIP) extra = 1;
        }
        if (n + 3 > max) return n / 3;
        out[n++] = p.x; out[n++] = p.z; out[n++] = extra;
    }
    return n / 3;
}

// Mineshafts (per chunk) in a block rectangle.
EXPORT int sm_mineshafts(int x0, int z0, int x1, int z1, int max) {
    if (gDim != DIM_OVERWORLD) return 0;
    Pos ps[4096];
    int cnt = getMineshafts(gMc, gSeed, x0 >> 4, z0 >> 4, (x1 >> 4) - 1, (z1 >> 4) - 1, ps, 4096);
    int n = 0;
    for (int i = 0; i < cnt && n + 3 <= max; i++) { out[n++] = ps[i].x; out[n++] = ps[i].z; out[n++] = 0; }
    return n / 3;
}

EXPORT int sm_strongholds(int count) {
    if (gDim != DIM_OVERWORLD) return 0;
    StrongholdIter sh;
    Pos p = initFirstStronghold(&sh, gMc, gSeed);
    int n = 0;
    if (gMc < MC_1_9) count = 3;
    for (int i = 0; i < count; i++) {
        if (nextStronghold(&sh, &g) <= 0 && i > 0) { out[n++] = sh.pos.x; out[n++] = sh.pos.z; out[n++] = 0; break; }
        out[n++] = sh.pos.x; out[n++] = sh.pos.z; out[n++] = 0;
    }
    (void)p;
    return n / 3;
}

EXPORT int sm_spawn(void) {
    if (gDim != DIM_OVERWORLD) return 0;
    Pos p = getSpawn(&g);
    out[0] = p.x; out[1] = p.z;
    return 1;
}

// Slime chunks in a chunk rectangle: 1 byte per chunk written into out (as ints).
EXPORT int sm_slime(int cx0, int cz0, int w, int h) {
    if (w * h > 200000) return 0;
    for (int j = 0; j < h; j++) for (int i = 0; i < w; i++)
        out[j * w + i] = isSlimeChunk(gSeed, cx0 + i, cz0 + j);
    return w * h;
}

EXPORT int sm_biome_at(int x, int y, int z) { return getBiomeAt(&g, 4, x >> 2, y >> 2, z >> 2); }
EXPORT int sm_mc_newest(void) { return MC_NEWEST; }
EXPORT const char *sm_mc_name(int mc) { return mc2str(mc); }
// Region size in blocks for a structure type, or 0 if it doesn't exist in this version/dimension.
EXPORT int sm_struct_region(int st) {
    StructureConfig sc;
    if (st == CAMP) return (gMc >= MC_26_4 && gDim == DIM_OVERWORLD) ? 37 * 16 : 0;
    if (!getStructureConfig(st, gMc, &sc) || sc.dim != gDim) return 0;
    return sc.regionSize * 16;
}
