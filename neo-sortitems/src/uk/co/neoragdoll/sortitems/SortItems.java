package uk.co.neoragdoll.sortitems;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import net.fabricmc.api.ModInitializer;
import net.fabricmc.fabric.api.command.v2.CommandRegistrationCallback;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.Commands;
import net.minecraft.commands.arguments.IntegerArgument;
import net.minecraft.core.BlockPos;
import net.minecraft.network.chat.Component;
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

/** Adds /sortitems [radius], which tidies every chest and barrel around whoever runs it. */
public final class SortItems implements ModInitializer {
    private static final int DEFAULT_RADIUS = 10;
    private static final int MAX_RADIUS = 32;

    @Override
    public void onInitialize() {
        CommandRegistrationCallback.EVENT.register((dispatcher, registries, environment) -> dispatcher.register(
            Commands.literal("sortitems")
                .executes(context -> run(context.getSource(), DEFAULT_RADIUS))
                .then(Commands.argument("radius", IntegerArgument.integer(1, MAX_RADIUS))
                    .executes(context -> run(context.getSource(), IntegerArgument.getInteger(context, "radius"))))));
    }

    private static int run(CommandSourceStack source, int radius) {
        if (source.getPlayer() != null && source.getPlayer().isSpectator()) {
            source.sendFailure(Component.literal("Spectators can't sort chests."));
            return 0;
        }

        ServerLevel level = source.getLevel();
        List<Container> containers = findContainers(level, BlockPos.containing(source.getPosition()), radius);
        if (containers.isEmpty()) {
            source.sendFailure(Component.literal("No chests or barrels within " + radius + " blocks."));
            return 0;
        }

        ItemOrder order = ItemOrder.get(level);
        int sorted = 0;
        for (Container container : containers) {
            if (Sorter.sort(container, order)) sorted++;
        }

        int tidyAlready = containers.size() - sorted;
        String message;
        if (sorted == 0) message = tidyAlready == 1 ? "That chest is already tidy." : "All " + tidyAlready + " chests are already tidy.";
        else message = "Sorted " + sorted + (sorted == 1 ? " chest" : " chests") + (tidyAlready > 0 ? ", " + tidyAlready + " already tidy." : ".");
        source.sendSuccess(() -> Component.literal(message), false);
        return sorted;
    }

    /** Looks only through the block entities of chunks that are already loaded, so nothing is generated or scanned block by block. */
    private static List<Container> findContainers(ServerLevel level, BlockPos center, int radius) {
        List<Container> found = new ArrayList<>();
        Set<BlockPos> done = new HashSet<>();
        for (int x = (center.getX() - radius) >> 4; x <= (center.getX() + radius) >> 4; x++) {
            for (int z = (center.getZ() - radius) >> 4; z <= (center.getZ() + radius) >> 4; z++) {
                LevelChunk chunk = level.getChunkSource().getChunkNow(x, z);
                if (chunk == null) continue;
                for (BlockEntity entity : List.copyOf(chunk.getBlockEntities().values())) {
                    if (!entity.getBlockPos().closerThan(center, radius + 0.5) || !done.add(entity.getBlockPos())) continue;
                    Container container = open(level, entity, done);
                    if (container != null) found.add(container);
                }
            }
        }
        return found;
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

    /** Skips locked chests, and loot chests nobody has opened yet, because reading one would roll its loot. */
    private static boolean canSort(RandomizableContainerBlockEntity container) {
        return !container.isLocked() && container.getLootTable() == null;
    }
}
