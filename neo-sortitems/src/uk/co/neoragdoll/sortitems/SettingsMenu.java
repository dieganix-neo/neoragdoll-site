package uk.co.neoragdoll.sortitems;

import com.mojang.serialization.JsonOps;
import com.google.gson.JsonPrimitive;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;
import net.minecraft.core.Holder;
import net.minecraft.network.chat.ClickEvent;
import net.minecraft.network.chat.CommonComponents;
import net.minecraft.network.chat.Component;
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
import net.minecraft.server.dialog.input.BooleanInput;
import net.minecraft.server.dialog.input.InputControl;
import net.minecraft.server.dialog.input.NumberRangeInput;
import net.minecraft.server.dialog.input.SingleOptionInput;
import net.minecraft.server.level.ServerPlayer;
import uk.co.neoragdoll.sortitems.InventorySettings.Page;
import uk.co.neoragdoll.sortitems.InventorySettings.Setting;

/** The settings menu. The game itself draws it (a "dialog"), so players need no mod. Its buttons run /sortinv commands. */
final class SettingsMenu {
    private static final int WIDTH = 260;

    private SettingsMenu() {}

    /** Opens the first page, with a line at the top to say what just happened. */
    static void open(ServerPlayer player, String note) {
        List<ActionButton> buttons = new ArrayList<>();
        buttons.add(button("Sort my inventory now", WIDTH, "sortinv"));
        for (Page page : Page.values()) buttons.add(button(page.title + "...", WIDTH, "sortinv settings " + page.id()));
        buttons.add(button("Back to standard settings", WIDTH, "sortinv reset"));
        String text = note == null ? "What /sortinv does for you. These settings are only yours." : note;
        show(player, "Inventory sorter", text, List.of(), buttons, new ActionButton(new CommonButtonData(CommonComponents.GUI_DONE, 150), Optional.empty()));
    }

    static void open(ServerPlayer player, Page page) {
        InventorySettings settings = InventorySettings.of(player.getUUID());
        List<Setting> shown = InventorySettings.ALL.values().stream().filter(setting -> setting.page() == page).toList();
        List<Input> inputs = shown.stream().map(setting -> new Input(setting.key(), control(setting, settings.get(setting.key())))).toList();
        // $(key) is filled in by the game with what the player picked.
        String save = shown.stream().map(setting -> setting.key() + "=$(" + setting.key() + ")").collect(Collectors.joining(" ", "sortinv save ", ""));
        ParsedTemplate template = ParsedTemplate.CODEC.parse(JsonOps.INSTANCE, new JsonPrimitive(save)).getOrThrow();
        // The last button is always in view, and is also what Escape does.
        show(player, page.title, page.about, inputs, List.of(button("Go back without saving", 200, "sortinv settings")),
            button("Save", 200, new CommandTemplate(template)));
    }

    private static InputControl control(Setting setting, String value) {
        Component label = Component.literal(setting.label());
        if (setting.isSwitch()) return new BooleanInput(label, value.equals("on"), "on", "off");
        if (setting.max() > 0) {
            return new NumberRangeInput(WIDTH, label, "options.generic_value", new NumberRangeInput.RangeInfo(setting.min(), setting.max(),
                Optional.of((float) Integer.parseInt(value)), Optional.of(1f)));
        }
        List<SingleOptionInput.Entry> entries = setting.options().stream()
            .map(option -> new SingleOptionInput.Entry(option.id(), Optional.of(Component.literal(option.label())), option.id().equals(value))).toList();
        return new SingleOptionInput(WIDTH, entries, label, true);
    }

    private static ActionButton button(String label, int width, String command) {
        return button(label, width, new StaticAction(new ClickEvent.RunCommand(command)));
    }

    private static ActionButton button(String label, int width, Action action) {
        return new ActionButton(new CommonButtonData(Component.literal(label), width), Optional.of(action));
    }

    private static void show(ServerPlayer player, String title, String text, List<Input> inputs, List<ActionButton> buttons, ActionButton exit) {
        List<DialogBody> body = List.of(new PlainMessage(Component.literal(text), WIDTH));
        Dialog dialog = new MultiActionDialog(new CommonDialogData(Component.literal(title), Optional.empty(), true, false, DialogAction.CLOSE, body, inputs),
            buttons, Optional.of(exit), 1);
        player.openDialog(Holder.direct(dialog));
    }
}
