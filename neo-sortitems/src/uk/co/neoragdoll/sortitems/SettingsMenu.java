package uk.co.neoragdoll.sortitems;

import com.mojang.serialization.JsonOps;
import com.google.gson.JsonPrimitive;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;
import net.minecraft.ChatFormatting;
import net.minecraft.core.Holder;
import net.minecraft.network.chat.ClickEvent;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.MutableComponent;
import net.minecraft.network.chat.contents.objects.AtlasSprite;
import net.minecraft.resources.Identifier;
import net.minecraft.server.dialog.ActionButton;
import net.minecraft.server.dialog.CommonButtonData;
import net.minecraft.server.dialog.CommonDialogData;
import net.minecraft.server.dialog.Dialog;
import net.minecraft.server.dialog.DialogAction;
import net.minecraft.server.dialog.Input;
import net.minecraft.server.dialog.MultiActionDialog;
import net.minecraft.server.dialog.action.Action;
import net.minecraft.server.dialog.action.CommandTemplate;
import net.minecraft.server.dialog.action.ParsedTemplate;
import net.minecraft.server.dialog.action.StaticAction;
import net.minecraft.server.dialog.body.DialogBody;
import net.minecraft.server.dialog.body.PlainMessage;
import net.minecraft.server.dialog.input.InputControl;
import net.minecraft.server.dialog.input.NumberRangeInput;
import net.minecraft.server.dialog.input.SingleOptionInput;
import net.minecraft.server.level.ServerPlayer;
import uk.co.neoragdoll.sortitems.InventorySettings.Option;
import uk.co.neoragdoll.sortitems.InventorySettings.Page;
import uk.co.neoragdoll.sortitems.InventorySettings.Setting;

/** The settings menu. The game itself draws it (a "dialog"), so players need no mod. Its buttons run /sortinv commands. */
final class SettingsMenu {
    private static final int WIDTH = 302;
    private static final int HALF = 150;
    private static final int GOLD = 0xFFC857, GREEN = 0x7BE07B, RED = 0xFF7B7B, WHITE = 0xFFFFFF, GRAY = 0xE3E8EF;

    private SettingsMenu() {}

    /** Opens the first page, with a line at the top to say what just happened. */
    static void open(ServerPlayer player, String note, boolean good) {
        InventorySettings settings = InventorySettings.of(player.getUUID());
        MutableComponent text = note == null ? text("Your Own Settings, Saved On This Server", GRAY) : text(note, good ? GREEN : RED);
        text.append("\n\n").append(summary(settings));
        List<ActionButton> buttons = new ArrayList<>();
        buttons.add(button(label("item/diamond_sword", "Sort Inventory", GREEN), HALF, "Armour On, Hotbar Set, Everything In Its Place", "sortinv"));
        buttons.add(button(label("block/barrel_side", "Sort Chests", GREEN), HALF, "Sorts The Chests And Barrels Near You By Theme", "sortitems"));
        for (Page page : Page.values()) buttons.add(button(label(page.icon, page.title, page.color), HALF, page.about, "sortinv settings " + page.id()));
        show(player, label("item/diamond", "Inventory Sorter", GOLD), text, List.of(), buttons, 2,
            new ActionButton(new CommonButtonData(text("Done", WHITE), HALF), Optional.empty()));
    }

    static void open(ServerPlayer player, Page page) {
        InventorySettings settings = InventorySettings.of(player.getUUID());
        List<Setting> shown = InventorySettings.ALL.values().stream().filter(setting -> setting.page() == page).toList();
        List<Input> inputs = shown.stream().map(setting -> new Input(setting.key(), control(setting, settings.get(setting.key()), page))).toList();
        // $(key) is filled in by the game with what the player picked.
        String save = shown.stream().map(setting -> setting.key() + "=$(" + setting.key() + ")").collect(Collectors.joining(" ", "sortinv save ", ""));
        ParsedTemplate template = ParsedTemplate.CODEC.parse(JsonOps.INSTANCE, new JsonPrimitive(save)).getOrThrow();
        List<ActionButton> buttons = List.of(
            button(text("Cancel", RED), HALF, "Go Back Without Saving", "sortinv settings"),
            button(text("Reset This Page", GOLD), HALF, "Back To The Standard Settings For This Page", "sortinv reset " + page.id()));
        // The last button is always in view, and is also what Escape does.
        show(player, label(page.icon, page.title, page.color), text(page.about, GRAY), inputs, buttons, 2,
            button(text("Save Changes", GREEN), HALF, "Escape Saves Too", new CommandTemplate(template)));
    }

    /** What matters most at a glance. */
    private static Component summary(InventorySettings settings) {
        String[] keys = {"armor", "offhand", "hotbar", "chests"};
        String[] names = {"Armour", "Offhand", "Hotbar", "Misc To Chests"};
        MutableComponent line = Component.empty();
        for (int i = 0; i < keys.length; i++) {
            boolean on = !settings.get(keys[i]).equals("off");
            String value = !on ? "Off" : keys[i].equals("offhand") ? (settings.get("offhand").equals("totem") ? "Totem" : "Shield") : "On";
            line.append(i == 0 ? "" : i == 2 ? "\n" : "   ").append(text(names[i] + ": ", WHITE)).append(text(value, on ? GREEN : RED));
        }
        return line;
    }

    private static InputControl control(Setting setting, String value, Page page) {
        Component label = label(setting.icon(), setting.label(), WHITE);
        if (setting.max() > 0) {
            return new NumberRangeInput(WIDTH, label, "options.generic_value", new NumberRangeInput.RangeInfo(setting.min(), setting.max(),
                Optional.of((float) Integer.parseInt(value)), Optional.of(1f)));
        }
        List<SingleOptionInput.Entry> entries = new ArrayList<>();
        if (setting.isSwitch()) {
            entries.add(new SingleOptionInput.Entry("on", Optional.of(text("On", GREEN)), value.equals("on")));
            entries.add(new SingleOptionInput.Entry("off", Optional.of(text("Off", RED)), value.equals("off")));
        } else {
            for (Option option : setting.options()) {
                boolean none = option.id().equals("off") || option.id().equals("keep") || option.id().equals("empty") && page == Page.HOTBAR;
                entries.add(new SingleOptionInput.Entry(option.id(), Optional.of(label(option.icon(), option.label(), none ? GRAY : page.color)), option.id().equals(value)));
            }
        }
        return new SingleOptionInput(WIDTH, entries, label, true);
    }

    private static MutableComponent text(String text, int color) {
        return Component.literal(text).withColor(color);
    }

    /** Text with an item picture in front, straight from the game's own textures. */
    private static MutableComponent label(String icon, String text, int color) {
        if (icon == null) return text(text, color);
        boolean gui = icon.startsWith("gui:");
        String atlas = gui ? "gui" : icon.startsWith("item/") ? "items" : "blocks";
        AtlasSprite sprite = new AtlasSprite(Identifier.withDefaultNamespace(atlas), Identifier.withDefaultNamespace(gui ? icon.substring(4) : icon));
        // The empty text is what a game would show that can't draw the picture.
        return Component.empty().append(Component.object(sprite, Component.empty()).withColor(WHITE)).append(text(" " + text, color));
    }

    private static ActionButton button(Component label, int width, String tooltip, String command) {
        return button(label, width, tooltip, new StaticAction(new ClickEvent.RunCommand(command)));
    }

    private static ActionButton button(Component label, int width, String tooltip, Action action) {
        return new ActionButton(new CommonButtonData(label, Optional.of(text(tooltip, GRAY)), width), Optional.of(action));
    }

    private static void show(ServerPlayer player, MutableComponent title, Component text, List<Input> inputs, List<ActionButton> buttons, int columns, ActionButton exit) {
        List<DialogBody> body = List.of(new PlainMessage(text, WIDTH));
        Dialog dialog = new MultiActionDialog(new CommonDialogData(title.withStyle(ChatFormatting.BOLD), Optional.empty(), true, false, DialogAction.CLOSE, body, inputs),
            buttons, Optional.of(exit), columns);
        player.openDialog(Holder.direct(dialog));
    }
}
