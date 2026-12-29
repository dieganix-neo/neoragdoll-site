package uk.co.neoragdoll.sortitems;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.reflect.TypeToken;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import net.fabricmc.loader.api.FabricLoader;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** What each player chose for /sortinv. Kept on the server in config/neo-sortinv.json, with only what differs from the defaults. */
final class InventorySettings {
    /** A page of the settings menu. */
    enum Page {
        INVENTORY("Armour & Layout", "What you wear, and where everything goes.", "item/diamond_chestplate", 0x5CE1E6),
        HOTBAR("Hotbar", "What goes in each slot, from left to right.", "item/iron_sword", 0xFFD166),
        CHESTS("Misc Into Chests", "Where spare stuff goes, and how much stays with you.", "block/barrel_side", 0xFF9F5A),
        MISC("What Counts As Misc", "What may go into a chest. Your best gear always stays with you.", "item/string", 0xC39BFF);

        final String title, about, icon;
        final int color;

        Page(String title, String about, String icon, int color) {
            this.title = title;
            this.about = about;
            this.icon = icon;
            this.color = color;
        }

        String id() {
            return name().toLowerCase(java.util.Locale.ROOT);
        }
    }

    /** One answer to a choice: what is saved, and what the menu says, with a picture if it has one. */
    record Option(String id, String label, String icon) {}

    /** A setting: a switch if it has no options, a slider if it has a highest number, otherwise a choice. */
    record Setting(String key, Page page, String icon, String label, String standard, List<Option> options, int min, int max) {
        boolean isSwitch() {
            return options.isEmpty() && max == 0;
        }

        /** The value as it is saved, or null if it isn't one this setting can have. */
        String read(String value) {
            if (isSwitch()) return switch (value) {
                case "on", "true" -> "on";
                case "off", "false" -> "off";
                default -> null;
            };
            if (max > 0) {
                try {
                    // The sliders in the menu send numbers like 10.0.
                    int number = Math.round(Float.parseFloat(value));
                    return number >= min && number <= max ? Integer.toString(number) : null;
                } catch (NumberFormatException e) {
                    return null;
                }
            }
            return options.stream().anyMatch(option -> option.id().equals(value)) ? value : null;
        }

        /** What can be picked, unless it is a number. */
        List<String> values() {
            return isSwitch() ? List.of("on", "off") : options.stream().map(Option::id).toList();
        }

        String allowed() {
            return max > 0 ? min + " to " + max : String.join(", ", values());
        }
    }

    static final Map<String, Setting> ALL = new LinkedHashMap<>();
    private static final List<Option> HOTBAR_OPTIONS = new ArrayList<>();

    static {
        choice("armor", Page.INVENTORY, "item/diamond_chestplate", "Armour", "best", "best", "Wear The Best", "empty", "Only Fill Empty Slots", "off", "Leave Alone");
        toggle("elytra", Page.INVENTORY, "item/elytra", "Keep Elytra On", true);
        choice("offhand", Page.INVENTORY, "item/totem_of_undying", "Offhand", "shield", "shield", "Shield", "totem", "Totem Of Undying", "off", "Leave Alone");
        choice("layout", Page.INVENTORY, "item/item_frame", "Layout", "sides", "sides", "Essentials Left, Valuables Right",
            "mirrored", "Valuables Left, Essentials Right", "rows", "Rows, By Type", "off", "Leave Alone");
        toggle("named", Page.INVENTORY, "item/name_tag", "Lock Named Items In Place", false);
        toggle("messages", Page.INVENTORY, "item/writable_book", "Chat Summary", true);
        toggle("sound", Page.INVENTORY, "block/note_block", "Sound", true);

        for (Role role : Role.values()) HOTBAR_OPTIONS.add(new Option(role.id(), role.label, role.icon));
        toggle("hotbar", Page.HOTBAR, "item/iron_sword", "Arrange My Hotbar", true);
        Role[] standard = {Role.SWORD, Role.PICKAXE, Role.AXE, Role.SHOVEL, Role.BOW, Role.BLOCKS, Role.TORCH, Role.WATER, Role.FOOD};
        for (int i = 0; i < standard.length; i++) {
            put(new Setting("slot" + (i + 1), Page.HOTBAR, null, "Slot " + (i + 1), standard[i].id(), HOTBAR_OPTIONS, 0, 0));
        }

        toggle("chests", Page.CHESTS, "block/barrel_side", "Put Misc In Nearby Chests", true);
        number("radius", Page.CHESTS, "item/spyglass", "Search Distance (Blocks)", SortItems.DEFAULT_RADIUS, 1, SortItems.MAX_RADIUS);
        choice("where", Page.CHESTS, "item/chest_minecart", "Which Chests", "any", "any", "Best Match, Or Any With Room", "matching", "Only Similar Contents",
            "misc", "Only Ones Named Misc");
        number("keepblocks", Page.CHESTS, "block/cobblestone", "Block Stacks To Keep", 2, 0, 9);
        number("keepfood", Page.CHESTS, "item/cooked_beef", "Food Stacks To Keep", 2, 0, 9);
        toggle("keepnamed", Page.CHESTS, "item/name_tag", "Always Keep Named Items", true);
        toggle("tidy", Page.CHESTS, "item/hopper", "Sort Those Chests Too", false);

        toggle("blocks", Page.MISC, "block/stone", "Stone & Wood", true);
        toggle("nature", Page.MISC, "item/wheat", "Dirt, Plants & Farming", true);
        toggle("drops", Page.MISC, "item/string", "Mob Drops", true);
        toggle("decoration", Page.MISC, "block/pink_wool", "Colours & Decoration", true);
        toggle("redstone", Page.MISC, "item/redstone", "Redstone", true);
        toggle("magic", Page.MISC, "item/blaze_powder", "Brewing & Enchanting", true);
        toggle("gear", Page.MISC, "item/iron_pickaxe", "Spare Plain Gear", true);
        toggle("food", Page.MISC, "item/cooked_beef", "Extra Food", true);
        toggle("valuables", Page.MISC, "item/diamond", "Valuables", false);
    }

    private static final Logger LOG = LoggerFactory.getLogger("NEO SortItems");
    private static final Gson GSON = new GsonBuilder().setPrettyPrinting().create();
    private static Map<String, Map<String, String>> saved;

    private final Map<String, String> chosen;

    private InventorySettings(Map<String, String> chosen) {
        this.chosen = chosen;
    }

    static InventorySettings of(UUID player) {
        return new InventorySettings(saved().getOrDefault(player.toString(), Map.of()));
    }

    String get(String key) {
        Setting setting = ALL.get(key);
        String value = chosen.get(key);
        value = value == null ? null : setting.read(value);
        return value == null ? setting.standard() : value;
    }

    boolean on(String key) {
        return get(key).equals("on");
    }

    int number(String key) {
        return Integer.parseInt(get(key));
    }

    /** Saves "key=value key=value". Returns what is wrong with it, with nothing saved, or null if all is well. */
    static String change(UUID player, String changes) {
        Map<String, String> next = new TreeMap<>(saved().getOrDefault(player.toString(), Map.of()));
        for (String change : changes.trim().split("\\s+")) {
            String[] parts = change.split("=", 2);
            Setting setting = ALL.get(parts[0]);
            if (setting == null) return "There is no setting called \"" + parts[0] + "\".";
            String value = parts.length == 2 ? setting.read(parts[1]) : null;
            if (value == null) return "Write " + setting.key() + "= and then one of: " + setting.allowed() + ".";
            if (value.equals(setting.standard())) next.remove(setting.key());
            else next.put(setting.key(), value);
        }
        return store(player, next);
    }

    /** Back to the standard settings: those of one page, or all of them if it is null. */
    static String reset(UUID player, Page page) {
        Map<String, String> next = new TreeMap<>(saved().getOrDefault(player.toString(), Map.of()));
        next.keySet().removeIf(key -> page == null || !ALL.containsKey(key) || ALL.get(key).page() == page);
        return store(player, next);
    }

    private static String store(UUID player, Map<String, String> settings) {
        Map<String, Map<String, String>> next = new TreeMap<>(saved());
        if (settings.isEmpty()) next.remove(player.toString());
        else next.put(player.toString(), settings);
        try {
            Path file = file(), temporary = file.resolveSibling("neo-sortinv.json.new");
            Files.createDirectories(file.getParent());
            Files.writeString(temporary, GSON.toJson(next));
            Files.move(temporary, file, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException e) {
            LOG.error("Could not save the /sortinv settings", e);
            return "The server could not save your settings.";
        }
        saved = next;
        return null;
    }

    private static Map<String, Map<String, String>> saved() {
        if (saved != null) return saved;
        saved = Map.of();
        if (Files.exists(file())) {
            try {
                Map<String, Map<String, String>> read = GSON.fromJson(Files.readString(file()), new TypeToken<Map<String, Map<String, String>>>() {}.getType());
                if (read != null) saved = read;
            } catch (IOException | RuntimeException e) {
                LOG.error("Could not read {}, so everyone has the standard /sortinv settings. It is kept as neo-sortinv.json.broken", file(), e);
                try {
                    Files.move(file(), file().resolveSibling("neo-sortinv.json.broken"), StandardCopyOption.REPLACE_EXISTING);
                } catch (IOException ignored) {
                    // The log above already says what is wrong.
                }
            }
        }
        return saved;
    }

    private static Path file() {
        return FabricLoader.getInstance().getConfigDir().resolve("neo-sortinv.json");
    }

    private static void put(Setting setting) {
        ALL.put(setting.key(), setting);
    }

    private static void toggle(String key, Page page, String icon, String label, boolean standard) {
        put(new Setting(key, page, icon, label, standard ? "on" : "off", List.of(), 0, 0));
    }

    private static void number(String key, Page page, String icon, String label, int standard, int min, int max) {
        put(new Setting(key, page, icon, label, Integer.toString(standard), List.of(), min, max));
    }

    private static void choice(String key, Page page, String icon, String label, String standard, String... idsAndLabels) {
        List<Option> options = new ArrayList<>();
        for (int i = 0; i < idsAndLabels.length; i += 2) options.add(new Option(idsAndLabels[i], idsAndLabels[i + 1], null));
        put(new Setting(key, page, icon, label, standard, options, 0, 0));
    }
}
