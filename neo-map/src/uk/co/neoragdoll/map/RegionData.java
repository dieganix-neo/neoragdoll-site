package uk.co.neoragdoll.map;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import net.minecraft.world.level.block.state.BlockState;

/**
 * The far-away view of 512 by 512 blocks: height, block, biome and water depth of every second block.
 * Also remembers when each chunk was last saved, so only changed chunks are ever read again.
 *
 * Format: 2, block names, biome names, 1024 save times, then 256 by 256 (z, x) heights, water depths, blocks, biomes.
 */
final class RegionData {
    static final int SIDE = 256;
    static final short NOTHING = Short.MIN_VALUE;

    final int[] savedAt = new int[1024];
    private final short[] height = new short[SIDE * SIDE];
    private final byte[] depth = new byte[SIDE * SIDE], biome = new byte[SIDE * SIDE];
    private final char[] block = new char[SIDE * SIDE];
    private final Map<String, Integer> blockIds = new HashMap<>(), biomeIds = new HashMap<>();
    private final List<String> blocks = new ArrayList<>(), biomes = new ArrayList<>();

    RegionData() {
        Arrays.fill(height, NOTHING);
    }

    static RegionData read(byte[] data) throws IOException {
        ByteBuffer in = ByteBuffer.wrap(data).order(ByteOrder.LITTLE_ENDIAN);
        if (in.get() != 2) throw new IOException("Not a region of the map");
        RegionData r = new RegionData();
        texts(in, r.blocks, r.blockIds);
        texts(in, r.biomes, r.biomeIds);
        for (int i = 0; i < 1024; i++) r.savedAt[i] = in.getInt();
        for (int i = 0; i < r.height.length; i++) r.height[i] = in.getShort();
        in.get(r.depth);
        for (int i = 0; i < r.block.length; i++) r.block[i] = in.getChar();
        in.get(r.biome);
        return r;
    }

    private static void texts(ByteBuffer in, List<String> list, Map<String, Integer> ids) {
        int count = varint(in);
        for (int i = 0; i < count; i++) {
            byte[] b = new byte[varint(in)];
            in.get(b);
            TileBuilder.index(ids, list, new String(b, StandardCharsets.UTF_8));
        }
    }

    private static int varint(ByteBuffer in) {
        int n = 0, shift = 0, b;
        do {
            b = in.get();
            n |= (b & 127) << shift;
            shift += 7;
        } while (b < 0);
        return n;
    }

    byte[] write() {
        Out out = new Out().u8(2).texts(blocks).texts(biomes);
        for (int t : savedAt) out.i32(t);
        for (short h : height) out.i16(h);
        out.writeBytes(depth);
        for (char b : block) out.i16(b);
        out.writeBytes(biome);
        return out.toByteArray();
    }

    /** @param chunk 0 to 1023, x + z * 32
     *  @param view null if there is no such chunk */
    void set(BlockNames names, int chunk, ChunkView view, boolean sky, int roof) {
        int cx = chunk & 31, cz = chunk >> 5;
        for (int z = 0; z < 16; z += 2) for (int x = 0; x < 16; x += 2) {
            int at = (cz * 8 + z / 2) * SIDE + cx * 8 + x / 2;
            height[at] = NOTHING;
            depth[at] = 0;
            if (view != null) column(names, view, x, z, at, sky, roof);
        }
    }

    private void column(BlockNames names, ChunkView view, int x, int z, int at, boolean sky, int roof) {
        int top = view.minY + view.sections * 16 - 1;
        int y = Math.min(top, sky ? top : roof - 1);
        if (!sky && roof < 1000) {   // the Nether: start under its roof
            while (y > view.minY && !view.state(x, y, z).isAir()) y--;
        }
        int surface = NOTHING;
        for (; y >= view.minY; y--) {
            int section = (y - view.minY) >> 4;
            if (view.empty(section)) {
                y = view.minY + section * 16;
                continue;
            }
            BlockState state = view.state(x, y, z);
            if (state.isAir()) continue;
            BlockNames.Info info = names.of(state);
            if ("~water".equals(info.fluid())) {
                if (surface == NOTHING) surface = y;
                if (!info.ground()) continue;
            }
            if (!info.ground() && !"~lava".equals(info.fluid())) continue;
            height[at] = (short) (surface == NOTHING ? y : surface);
            depth[at] = (byte) (surface == NOTHING ? 0 : Math.clamp(surface - y, 1, 255));
            block[at] = (char) TileBuilder.index(blockIds, blocks, info.fluid() != null && !info.ground() ? info.fluid() : info.name());
            biome[at] = (byte) TileBuilder.index(biomeIds, biomes, names.of(view.biome(x, y, z)));
            return;
        }
    }
}
