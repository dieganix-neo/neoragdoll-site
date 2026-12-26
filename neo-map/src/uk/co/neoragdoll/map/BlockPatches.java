package uk.co.neoragdoll.map;

import com.google.gson.JsonArray;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.level.LightLayer;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.levelgen.Heightmap;

/**
 * Turns a placed or broken block into the few lines a map needs to show it at once, long before the whole
 * piece is made again: the block and the six around it, each as TileBuilder would have written them.
 * One line: [x, y, z, [name, open sides, own light or -1, light of each open side ...] ...]
 */
final class BlockPatches {
    interface Told { void tell(WorldTiles.Dim dim, int x, int z, String text); }

    private record Place(WorldTiles.Dim dim, BlockPos pos) {}

    private static final Direction[] SIDES = Direction.values();
    /** An explosion or a machine changes thousands: the pieces themselves catch up with those. */
    private static final int MOST = 400;
    private static final int LIGHT_AFTER = 4;

    private final BlockNames names = new BlockNames();
    private final Set<Place> changed = ConcurrentHashMap.newKeySet();
    /** Told already, and to be looked at once more when the light has spread. */
    private final Map<Place, String> told = new HashMap<>();
    private final Map<Place, Long> again = new HashMap<>();
    private final Map<Long, Integer> tops = new HashMap<>();

    void add(WorldTiles.Dim dim, int x, int y, int z) {
        if (changed.size() < MOST * 4) changed.add(new Place(dim, new BlockPos(x, y, z)));
    }

    void clear() {
        if (!changed.isEmpty()) changed.clear();
        told.clear();
        again.clear();
    }

    /** Server thread. */
    void work(long tick, Told out) {
        if (changed.isEmpty() && again.isEmpty()) return;
        Set<Place> now = new HashSet<>();
        int n = 0;
        for (var i = changed.iterator(); i.hasNext() && n < MOST; n++) {
            Place p = i.next();
            i.remove();
            around(now, p);
        }
        List<Place> later = new ArrayList<>();
        for (var i = again.entrySet().iterator(); i.hasNext(); ) {
            var e = i.next();
            if (e.getValue() > tick) continue;
            later.add(e.getKey());
            i.remove();
        }
        tops.clear();
        for (Place p : later) if (!now.contains(p)) {
            String before = told.remove(p), text = describe(p);
            if (text != null && !text.equals(before)) out.tell(p.dim, p.pos.getX(), p.pos.getZ(), text);
        }
        for (Place p : now) {
            String text = describe(p);
            if (text == null) continue;
            out.tell(p.dim, p.pos.getX(), p.pos.getZ(), text);
            told.put(p, text);
            again.put(p, tick + LIGHT_AFTER);
        }
    }

    private static void around(Set<Place> to, Place p) {
        to.add(p);
        for (Direction side : SIDES) to.add(new Place(p.dim, p.pos.relative(side)));
    }

    private String describe(Place p) {
        ServerLevel level = p.dim.level;
        BlockPos pos = p.pos;
        if (level.getChunkSource().getChunkNow(pos.getX() >> 4, pos.getZ() >> 4) == null) return null;
        BlockState state = level.getBlockState(pos);
        BlockNames.Info info = names.of(state);
        JsonArray line = new JsonArray();
        line.add(pos.getX());
        line.add(pos.getY());
        line.add(pos.getZ());
        int mask = 0, fluidMask = 0, own = info.solid() ? -1 : light(p.dim, pos, state);
        int[] light = new int[6];
        boolean fluidAbove = false;
        if (!state.isAir()) for (int d = 0; d < 6; d++) {
            BlockPos there = pos.relative(SIDES[d]);
            if (level.getChunkSource().getChunkNow(there.getX() >> 4, there.getZ() >> 4) == null) continue;
            BlockState next = level.getBlockState(there);
            BlockNames.Info nextInfo = names.of(next);
            if (info.fluid() != null && d == 1) fluidAbove = info.fluid().equals(nextInfo.fluid());
            light[d] = light(p.dim, there, next);
            if (light[d] < 0) continue;
            if (info.shown() && !(info.leaves() && nextInfo.leaves()) && Block.shouldRenderFace(state, next, SIDES[d])) mask |= 1 << d;
            if (info.fluid() != null && !info.fluid().equals(nextInfo.fluid()) && !nextInfo.solid()) fluidMask |= 1 << d;
        }
        if (info.shown() && (mask != 0 || own >= 0)) line.add(entry(info.name(), mask, own, light));
        if (fluidMask != 0) line.add(entry(info.fluid() + (fluidAbove ? 9 : info.fluidLevel()), fluidMask, -1, light));
        return line.toString();
    }

    private static JsonArray entry(String name, int mask, int own, int[] light) {
        JsonArray a = new JsonArray();
        a.add(name);
        a.add(mask);
        a.add(own);
        for (int d = 0; d < 6; d++) if ((mask & 1 << d) != 0) a.add(light[d]);
        return a;
    }

    /** Light in a cell (sky * 16 + torches), or -1 if the map can't see into it. See TileBuilder.open. */
    private int light(WorldTiles.Dim dim, BlockPos pos, BlockState state) {
        ServerLevel level = dim.level;
        if (pos.getY() < level.getMinY()) return -1;
        int sky = level.getBrightness(LightLayer.SKY, pos), torch = Math.max(level.getBrightness(LightLayer.BLOCK, pos), state.getLightEmission());
        if (!state.canOcclude() && (sky == 0 || torch == 0)) for (Direction side : SIDES) {
            // Just dug out: the game lights it a tick or two later, so take what will flow in from around it.
            BlockPos next = pos.relative(side);
            int s = level.getBrightness(LightLayer.SKY, next), t = level.getBrightness(LightLayer.BLOCK, next);
            sky = Math.max(sky, s == 15 && side == Direction.UP ? 15 : s - 1);
            torch = Math.max(torch, t - 1);
        }
        boolean open = dim.sky ? sky > 0 || pos.getY() > top(level, pos.getX(), pos.getZ()) : pos.getY() < dim.roof;
        return open ? sky << 4 | torch : -1;
    }

    private int top(ServerLevel level, int x, int z) {
        return tops.computeIfAbsent(BlockPos.asLong(x, 0, z), k -> {
            BlockPos.MutableBlockPos pos = new BlockPos.MutableBlockPos(x, level.getHeight(Heightmap.Types.WORLD_SURFACE, x, z), z);
            while (pos.getY() >= level.getMinY() && !level.getBlockState(pos).canOcclude()) pos.move(Direction.DOWN);
            return pos.getY();
        });
    }
}
