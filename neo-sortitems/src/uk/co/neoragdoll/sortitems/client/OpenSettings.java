package uk.co.neoragdoll.sortitems.client;

import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.components.MultiLineTextWidget;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.CommonComponents;
import net.minecraft.network.chat.Component;

/** Asks the server for the settings menu, since that is where the settings are kept. Says so when there is no server to ask. */
final class OpenSettings extends Screen {
    private final Screen parent;
    private boolean asked;

    OpenSettings(Screen parent) {
        super(Component.translatable("neo_sortitems.settings"));
        this.parent = parent;
    }

    @Override
    protected void init() {
        boolean canAsk = SortKey.canSort(minecraft.getConnection());
        Component text = Component.translatable(canAsk ? "neo_sortitems.settings.opening" : "neo_sortitems.settings.join");
        MultiLineTextWidget message = new MultiLineTextWidget(text, font).setMaxWidth(Math.min(300, width - 40)).setCentered(true);
        message.setPosition((width - message.getWidth()) / 2, height / 2 - 40);
        addRenderableWidget(message);
        addRenderableWidget(Button.builder(CommonComponents.GUI_BACK, button -> onClose()).bounds(width / 2 - 75, height / 2 + 10, 150, 20).build());
        if (canAsk && !asked) {
            asked = true;
            minecraft.getConnection().sendCommand("sortinv settings");
        }
    }

    @Override
    public void onClose() {
        minecraft.gui.setScreen(parent);
    }
}
