package uk.co.neoragdoll.sortitems;

import java.util.List;
import net.fabricmc.api.ModInitializer;
import net.fabricmc.fabric.api.command.v2.CommandRegistrationCallback;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.Commands;
import net.minecraft.commands.arguments.IntegerArgument;
import net.minecraft.core.BlockPos;
import net.minecraft.network.chat.Component;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.Container;

/** Adds /sortitems [radius], which sorts all chests and barrels around whoever runs it as one big store. /sortinv is in InventoryCommand. */
public final class SortItems implements ModInitializer {
    static final int DEFAULT_RADIUS = 10;
    static final int MAX_RADIUS = 32;

    @Override
    public void onInitialize() {
        CommandRegistrationCallback.EVENT.register((dispatcher, registries, environment) -> dispatcher.register(
            Commands.literal("sortitems")
                .executes(context -> run(context.getSource(), DEFAULT_RADIUS))
                .then(Commands.argument("radius", IntegerArgument.integer(1, MAX_RADIUS))
                    .executes(context -> run(context.getSource(), IntegerArgument.getInteger(context, "radius"))))));
        InventoryCommand.register();
    }

    private static int run(CommandSourceStack source, int radius) {
        if (source.getPlayer() != null && source.getPlayer().isSpectator()) {
            source.sendFailure(Component.literal("Spectators can't sort chests."));
            return 0;
        }

        ServerLevel level = source.getLevel();
        List<Container> containers = Chests.near(level, BlockPos.containing(source.getPosition()), radius).stream().map(Chests.Chest::container).toList();
        if (containers.isEmpty()) {
            source.sendFailure(Component.literal("No chests or barrels within " + radius + " blocks."));
            return 0;
        }

        Sorter.Result result = Sorter.sort(containers, ItemOrder.get(level));
        if (result == null) {
            source.sendFailure(Component.literal("Those chests are too full to sort, so nothing was moved."));
            return 0;
        }
        String message = result.changed() == 0 ? "Everything is already sorted."
            : "Sorted " + containers.size() + (containers.size() == 1 ? " chest." : " chests.");
        if (result.shared()) message += " Some types share a chest. Add empty chests nearby to give each its own.";
        String text = message;
        source.sendSuccess(() -> Component.literal(text), false);
        return result.changed();
    }
}
