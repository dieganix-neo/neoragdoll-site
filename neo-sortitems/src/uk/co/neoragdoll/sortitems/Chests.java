package uk.co.neoragdoll.sortitems;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import net.minecraft.core.BlockPos;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.Container;
import net.minecraft.world.level.block.ChestBlock;
import net.minecraft.world.level.block.entity.BarrelBlockEntity;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.entity.ChestBlockEntity;
import net.minecraft.world.level.block.entity.RandomizableContainerBlockEntity;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.block.state.properties.ChestType;
import net.minecraft.world.level.chunk.LevelChunk;

/** Finds the chests and barrels around a place that may be sorted. */
final class Chests {
    /** A chest or barrel. Both halves of a double chest are one, at the position of the first half. */
    record Chest(BlockPos pos, Container container, boolean misc) {}

    private static final Comparator<BlockPos> TOP_TO_BOTTOM = Comparator.comparingInt((BlockPos pos) -> -pos.getY())
        .thenComparingInt(BlockPos::getX).thenComparingInt(BlockPos::getZ);

    private Chests() {}

    /** Looks only through the block entities of chunks that are already loaded, so nothing is generated or scanned block by block. */
    static List<Chest> near(ServerLevel level, BlockPos center, int radius) {
        Map<BlockPos, Chest> found = new TreeMap<>(TOP_TO_BOTTOM);
        Set<BlockPos> done = new HashSet<>();
        for (int x = (center.getX() - radius) >> 4; x <= (center.getX() + radius) >> 4; x++) {
            for (int z = (center.getZ() - radius) >> 4; z <= (center.getZ() + radius) >> 4; z++) {
                LevelChunk chunk = level.getChunkSource().getChunkNow(x, z);
                if (chunk == null) continue;
                for (BlockEntity entity : List.copyOf(chunk.getBlockEntities().values())) {
                    if (!entity.getBlockPos().closerThan(center, radius + 0.5) || !done.add(entity.getBlockPos())) continue;
                    Container container = open(level, entity, done);
                    if (container != null) found.put(entity.getBlockPos(), new Chest(entity.getBlockPos(), container, isNamed(level, entity, "misc")));
                }
            }
        }
        return new ArrayList<>(found.values());
    }

    /** The chest or barrel to sort, with both halves of a double chest as one, or null to leave the block alone. */
    private static Container open(ServerLevel level, BlockEntity entity, Set<BlockPos> done) {
        if (entity instanceof BarrelBlockEntity barrel) return canSort(barrel) ? barrel : null;
        if (!(entity instanceof ChestBlockEntity chest)) return null;

        BlockState state = chest.getBlockState();
        if (!(state.getBlock() instanceof ChestBlock block)) return null;
        if (state.getValue(ChestBlock.TYPE) != ChestType.SINGLE) {
            BlockPos other = ChestBlock.getConnectedBlockPos(chest.getBlockPos(), state);
            if (!level.isLoaded(other)) return null;
            done.add(other);
            if (level.getBlockEntity(other) instanceof ChestBlockEntity half && !canSort(half)) return null;
        }
        return canSort(chest) ? ChestBlock.getContainer(block, state, level, chest.getBlockPos(), true) : null;
    }

    /** Skips chests named "Private", locked chests, and loot chests nobody has opened yet, because reading one would roll its loot. */
    private static boolean canSort(RandomizableContainerBlockEntity container) {
        return !isNamed(container, "private") && !container.isLocked() && container.getLootTable() == null;
    }

    /** Whether the chest, or the other half of a double chest, has this word in its name. */
    private static boolean isNamed(ServerLevel level, BlockEntity entity, String word) {
        if (isNamed(entity, word)) return true;
        BlockState state = entity.getBlockState();
        return state.getBlock() instanceof ChestBlock && state.getValue(ChestBlock.TYPE) != ChestType.SINGLE
            && isNamed(level.getBlockEntity(ChestBlock.getConnectedBlockPos(entity.getBlockPos(), state)), word);
    }

    private static boolean isNamed(BlockEntity entity, String word) {
        return entity instanceof RandomizableContainerBlockEntity container && container.getCustomName() != null
            && container.getCustomName().getString().toLowerCase(Locale.ROOT).contains(word);
    }
}
