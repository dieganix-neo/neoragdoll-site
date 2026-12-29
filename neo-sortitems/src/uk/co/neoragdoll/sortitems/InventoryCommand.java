package uk.co.neoragdoll.sortitems;

import com.mojang.brigadier.builder.LiteralArgumentBuilder;
import com.mojang.brigadier.exceptions.CommandSyntaxException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;
import net.fabricmc.fabric.api.command.v2.CommandRegistrationCallback;
import net.minecraft.ChatFormatting;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.Commands;
import net.minecraft.commands.arguments.IntegerArgument;
import net.minecraft.commands.arguments.StringArgument;
import net.minecraft.core.BlockPos;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.MutableComponent;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.sounds.SoundEvents;
import uk.co.neoragdoll.sortitems.InventorySettings.Page;
import uk.co.neoragdoll.sortitems.InventorySettings.Setting;

/** Adds /sortinv, which sorts what a player carries, and its settings menu. */
final class InventoryCommand {
    private static final int CHESTS_NAMED = 3;

    private InventoryCommand() {}

    static void register() {
        LiteralArgumentBuilder<CommandSourceStack> pages = Commands.literal("settings").executes(context -> {
            SettingsMenu.open(context.getSource().getPlayerOrException(), null, true);
            return 1;
        });
        for (Page page : Page.values()) {
            pages.then(Commands.literal(page.id()).executes(context -> {
                SettingsMenu.open(context.getSource().getPlayerOrException(), page);
                return 1;
            }));
        }
        LiteralArgumentBuilder<CommandSourceStack> reset = Commands.literal("reset").executes(context -> reset(context.getSource(), null));
        for (Page page : Page.values()) reset.then(Commands.literal(page.id()).executes(context -> reset(context.getSource(), page)));
        LiteralArgumentBuilder<CommandSourceStack> set = Commands.literal("set");
        for (Setting setting : InventorySettings.ALL.values()) {
            LiteralArgumentBuilder<CommandSourceStack> key = Commands.literal(setting.key());
            if (setting.max() > 0) {
                key.then(Commands.argument("number", IntegerArgument.integer(setting.min(), setting.max()))
                    .executes(context -> set(context.getSource(), setting, Integer.toString(IntegerArgument.getInteger(context, "number")))));
            } else {
                for (String value : setting.values()) key.then(Commands.literal(value).executes(context -> set(context.getSource(), setting, value)));
            }
            set.then(key);
        }
        CommandRegistrationCallback.EVENT.register((dispatcher, registries, environment) -> dispatcher.register(
            Commands.literal("sortinv")
                .executes(context -> sort(context.getSource()))
                .then(pages)
                .then(set)
                // The Save button in the menu.
                .then(Commands.literal("save").then(Commands.argument("changes", StringArgument.greedyString())
                    .executes(context -> save(context.getSource(), StringArgument.getString(context, "changes")))))
                .then(reset)));
    }

    private static int reset(CommandSourceStack source, Page page) throws CommandSyntaxException {
        ServerPlayer player = source.getPlayerOrException();
        String problem = InventorySettings.reset(player.getUUID(), page);
        String done = page == null ? "Everything Is Back To Standard" : page.title + ": Back To Standard";
        SettingsMenu.open(player, problem == null ? done : problem, problem == null);
        return problem == null ? 1 : 0;
    }

    /** The Save button: many settings at once, as "key=value key=value". */
    private static int save(CommandSourceStack source, String changes) throws CommandSyntaxException {
        ServerPlayer player = source.getPlayerOrException();
        String problem = InventorySettings.change(player.getUUID(), changes);
        if (problem != null) source.sendFailure(Component.literal(problem));
        SettingsMenu.open(player, problem == null ? "Changes Saved" : problem, problem == null);
        return problem == null ? 1 : 0;
    }

    /** /sortinv set radius 12, for those who'd rather type. */
    private static int set(CommandSourceStack source, Setting setting, String value) throws CommandSyntaxException {
        String problem = InventorySettings.change(source.getPlayerOrException().getUUID(), setting.key() + "=" + value);
        if (problem == null) source.sendSuccess(() -> Component.literal("Saved: " + setting.key() + " is " + value + "."), false);
        else source.sendFailure(Component.literal(problem));
        return problem == null ? 1 : 0;
    }

    private static int sort(CommandSourceStack source) throws CommandSyntaxException {
        ServerPlayer player = source.getPlayerOrException();
        if (player.isSpectator() || !player.isAlive()) {
            source.sendFailure(Component.literal("You can't sort your inventory right now."));
            return 0;
        }
        InventorySettings settings = InventorySettings.of(player.getUUID());
        InventorySorter.Result result = InventorySorter.sort(player, settings, ItemOrder.get(player.level()));
        if (result == null) {
            source.sendFailure(Component.literal("Something didn't add up, so nothing was moved."));
            return 0;
        }
        if (settings.on("sound") && result.changed()) player.playSound(SoundEvents.ARMOR_EQUIP_GENERIC.value(), 1, 1);
        if (settings.on("messages")) source.sendSuccess(() -> describe(result, settings), false);
        return result.changed() ? 1 : 0;
    }

    private static Component describe(InventorySorter.Result result, InventorySettings settings) {
        MutableComponent text = Component.literal(result.changed() ? "Inventory sorted." : "Your inventory is already sorted.");
        if (!result.equipped().isEmpty()) {
            text.append(" Put on: ");
            for (int i = 0; i < result.equipped().size(); i++) text.append(i == 0 ? "" : ", ").append(result.equipped().get(i).getHoverName());
            text.append(".");
        }
        if (!result.away().isEmpty()) {
            List<Map.Entry<BlockPos, Integer>> chests = new ArrayList<>(result.away().entrySet());
            chests.sort(Map.Entry.comparingByValue(Comparator.reverseOrder()));
            text.append(" Put away: " + chests.stream().limit(CHESTS_NAMED).map(entry -> stacks(entry.getValue()) + " in the chest at " + entry.getKey().toShortString())
                .collect(Collectors.joining("; ")));
            int more = chests.size() - CHESTS_NAMED;
            text.append(more > 0 ? "; and " + more + (more == 1 ? " more chest." : " more chests.") : ".");
        }
        if (result.noRoom() > 0) {
            String why = result.noChests() ? "there is no chest within " + settings.number("radius") + " blocks" : "no chest near you has a place for it";
            text.append(Component.literal(String.format(Locale.ROOT, " %s of misc stuff stayed with you: %s.", stacks(result.noRoom()), why)).withStyle(ChatFormatting.GRAY));
        }
        return text;
    }

    private static String stacks(int count) {
        return count + (count == 1 ? " stack" : " stacks");
    }
}
