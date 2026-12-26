package uk.co.neoragdoll.map;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import net.minecraft.core.Direction;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.state.BlockState;

/**
 * One close-up piece of the map: 64 by 64 blocks, only the blocks that can be seen from outside.
 * In the Overworld that is everything the sky lights up, in the Nether and the End everything next to air.
 * A deep piece has the dark caves of the Overworld as well, for looking through the eyes of someone down there.
 *
 * Format: 1, block names, biome names, 4096 biomes (z, x), then for every column (z, x) from the top down
 * how many blocks, and for all blocks: steps down, names, open sides (bit 0-5: down up north south west east,
 * bit 6: has its own light), light (sky * 16 + torches) of the block itself and of each open side.
 */
final class TileBuilder {
    static final int CHUNKS = 4, SIZE = CHUNKS * 16;
    private static final Direction[] SIDES = Direction.values();

    private final BlockNames names;
    private final ChunkView[] chunks;   // 6 by 6: the tile and the chunks around it
    private final boolean sky, deep;
    private final int roof;             // cells from here up never show, for the Nether's bedrock

    private final Map<String, Integer> palette = new HashMap<>(), biomes = new HashMap<>();
    private final List<String> paletteList = new ArrayList<>(), biomeList = new ArrayList<>();
    private final Out counts = new Out(), steps = new Out(), states = new Out(), masks = new Out(), lights = new Out();
    private final int[] openAbove = new int[(SIZE + 2) * (SIZE + 2)];
    private int inColumn, lastY;

    TileBuilder(BlockNames names, ChunkView[] chunks, boolean sky, int roof, boolean deep) {
        this.names = names;
        this.chunks = chunks;
        this.sky = sky;
        this.roof = roof;
        this.deep = deep;
    }

    // x and z are -1 to 64 inside the tile
    private ChunkView chunk(int x, int z) {
        return chunks[((z + 16) >> 4) * (CHUNKS + 2) + ((x + 16) >> 4)];
    }

    /** Can this cell be seen into? */
    private boolean open(ChunkView c, int x, int y, int z) {
        if (c == null || y < c.minY) return false;
        if (!sky) return y < roof;
        if (deep) return true;
        return y > openAbove[(z + 1) * (SIZE + 2) + x + 1] || c.skyLight(x, y, z) > 0;
    }

    byte[] build() {
        Out ground = new Out();
        boolean any = false;
        if (sky) for (int z = -1; z <= SIZE; z++) for (int x = -1; x <= SIZE; x++) {
            ChunkView c = chunk(x, z);
            openAbove[(z + 1) * (SIZE + 2) + x + 1] = c == null ? Integer.MAX_VALUE : top(c, x, z);
        }
        for (int z = 0; z < SIZE; z++) for (int x = 0; x < SIZE; x++) {
            ChunkView c = chunk(x, z);
            inColumn = 0;
            if (c != null) {
                any = true;
                lastY = 1000;
                column(c, x, z);
            }
            counts.varint(inColumn);
            int y = sky && c != null ? openAbove[(z + 1) * (SIZE + 2) + x + 1] : 64;
            ground.u8(index(biomes, biomeList, c == null ? "plains" : names.of(c.biome(x, y, z))));
        }
        if (!any) return null;
        Out out = new Out().u8(1).texts(paletteList).texts(biomeList);
        for (Out part : new Out[] {ground, counts, steps, states, masks, lights}) out.writeBytes(part.toByteArray());
        return out.toByteArray();
    }

    /** The first block from above that hides what is under it. */
    private static int top(ChunkView c, int x, int z) {
        for (int i = c.sections - 1; i >= 0; i--) {
            if (c.empty(i)) continue;
            int bottom = c.minY + i * 16;
            for (int y = bottom + 15; y >= bottom; y--) if (c.state(x, y, z).canOcclude()) return y;
        }
        return c.minY - 1;
    }

    private void column(ChunkView c, int x, int z) {
        for (int i = c.sections - 1; i >= 0; i--) {
            if (c.empty(i)) continue;
            int bottom = c.minY + i * 16;
            // Nothing to see in a dark section whose neighbours are dark too: skips most of the underground.
            if (sky && !deep && dark(c, i) && dark(chunk(x - 1, z), i) && dark(chunk(x + 1, z), i) && dark(chunk(x, z - 1), i) && dark(chunk(x, z + 1), i)
                && bottom + 16 < lowest(x, z)) continue;
            for (int y = bottom + 15; y >= bottom; y--) {
                BlockState state = c.state(x, y, z);
                if (!state.isAir()) block(c, state, x, y, z);
            }
        }
    }

    private static boolean dark(ChunkView c, int section) {
        return c == null || c.dark(section) && (section + 1 >= c.sections || c.dark(section + 1));
    }

    private int lowest(int x, int z) {
        int at = (z + 1) * (SIZE + 2) + x + 1;
        return Math.min(openAbove[at], Math.min(Math.min(openAbove[at - 1], openAbove[at + 1]), Math.min(openAbove[at - SIZE - 2], openAbove[at + SIZE + 2])));
    }

    private void block(ChunkView c, BlockState state, int x, int y, int z) {
        BlockNames.Info info = names.of(state);
        boolean self = !info.solid() && open(c, x, y, z);
        int mask = 0, fluidMask = 0;
        int[] light = new int[6];
        boolean fluidAbove = false;
        for (int d = 0; d < 6; d++) {
            Direction side = SIDES[d];
            int nx = x + side.getStepX(), ny = y + side.getStepY(), nz = z + side.getStepZ();
            ChunkView n = side.getStepY() != 0 ? c : chunk(nx, nz);
            if (n == null) continue;
            BlockState next = n.state(nx, ny, nz);
            BlockNames.Info nextInfo = names.of(next);
            if (info.fluid() != null && d == 1) fluidAbove = info.fluid().equals(nextInfo.fluid());
            if (!open(n, nx, ny, nz)) continue;
            light[d] = n.skyLight(nx, ny, nz) << 4 | n.blockLight(nx, ny, nz);
            if (info.shown() && !(info.leaves() && nextInfo.leaves()) && Block.shouldRenderFace(state, next, side)) mask |= 1 << d;
            if (info.fluid() != null && !info.fluid().equals(nextInfo.fluid()) && !nextInfo.solid()) fluidMask |= 1 << d;
        }
        if (info.shown() && (mask != 0 || self)) add(info.name(), y, mask, self ? c.skyLight(x, y, z) << 4 | c.blockLight(x, y, z) : -1, light);
        if (fluidMask != 0) add(info.fluid() + (fluidAbove ? 9 : info.fluidLevel()), y, fluidMask, -1, light);
    }

    private void add(String name, int y, int mask, int self, int[] light) {
        inColumn++;
        steps.varint(lastY - y);
        lastY = y;
        states.varint(index(palette, paletteList, name));
        masks.u8(mask | (self >= 0 ? 64 : 0));
        if (self >= 0) lights.u8(self);
        for (int d = 0; d < 6; d++) if ((mask & 1 << d) != 0) lights.u8(light[d]);
    }

    static int index(Map<String, Integer> map, List<String> list, String name) {
        Integer i = map.get(name);
        if (i == null) {
            map.put(name, i = list.size());
            list.add(name);
        }
        return i;
    }
}
