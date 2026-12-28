package uk.co.neoragdoll.sortitems.client;

import com.mojang.blaze3d.platform.InputConstants;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.keymapping.v1.KeyMappingHelper;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.multiplayer.ClientPacketListener;
import net.minecraft.commands.SuggestionBox;
import net.minecraft.commands.suggestions.SuggestionContext;

/** For players who have the mod in their own game too: a key that sorts the inventory. The server does the work. */
public final class SortKey implements ClientModInitializer {
    @Override
    public void onInitializeClient() {
        KeyMapping sort = KeyMappingHelper.registerKeyMapping(new KeyMapping("key.neo_sortitems.sort", InputConstants.KEY_V, KeyMapping.Category.INVENTORY));
        ClientTickEvents.END_CLIENT_TICK.register(minecraft -> {
            boolean pressed = false;
            while (sort.consumeClick()) pressed = true;
            if (pressed && canSort(minecraft.getConnection())) minecraft.getConnection().sendCommand("sortinv");
        });
    }

    /** Whether the world or server we are in has the mod. */
    static boolean canSort(ClientPacketListener connection) {
        if (connection == null) return false;
        SuggestionContext context = connection.getSuggestionsProvider();
        return connection.commandSuggestions().verifyCommand("sortinv", context, context) == SuggestionBox.CommandCheckResult.NO_ISSUES;
    }
}
