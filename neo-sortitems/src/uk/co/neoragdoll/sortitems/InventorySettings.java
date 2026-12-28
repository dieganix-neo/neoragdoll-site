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
        INVENTORY("Armour and layout", "What you wear, and where things go in your inventory."),
        HOTBAR("Hotbar", "What goes in each hotbar slot, from left to right."),
        CHESTS("Misc into chests", "Whether spare stuff goes into chests near you, and how much stays with you."),
        MISC("What counts as misc", "Kinds of things that may go into a chest. Your best tools, weapons and armour always stay with you.");

        final String title, about;

        Page(String title, String about) {
            this.title = title;
            this.about = about;
        }

        String id() {
            return name().toLowerCase(java.util.Locale.ROOT);
        }
    }

    /** One answer to a choice: what is saved, and what the menu says. */
    record Option(String id, String label) {}

    /** A setting: a switch if it has no options, a slider if it has a highest number, otherwise a choice. */
    record Setting(String key, Page page, String label, String standard, List<Option> options, int min, int max) {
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
        choice("armor", Page.INVENTORY, "Armour", "best", "best", "Wear the best I have", "empty", "Only fill empty slots", "off", "Leave alone");
        toggle("elytra", Page.INVENTORY, "Keep my elytra on when I'm wearing it", true);
        choice("offhand", Page.INVENTORY, "Offhand", "shield", "shield", "Shield", "totem", "Totem of undying", "off", "Leave alone");
        choice("layout", Page.INVENTORY, "Layout", "sides", "sides", "Essentials left, valuables right",
            "mirrored", "Valuables left, essentials right", "rows", "Rows, by type", "off", "Leave alone");
        toggle("named", Page.INVENTORY, "Leave items I named where they are", false);
        toggle("messages", Page.INVENTORY, "Tell me what was moved", true);
        toggle("sound", Page.INVENTORY, "Play a sound", true);

        for (Role role : Role.values()) HOTBAR_OPTIONS.add(new Option(role.id(), role.label));
        toggle("hotbar", Page.HOTBAR, "Arrange my hotbar", true);
        Role[] standard = {Role.SWORD, Role.PICKAXE, Role.AXE, Role.SHOVEL, Role.BOW, Role.BLOCKS, Role.TORCH, Role.WATER, Role.FOOD};
        for (int i = 0; i < standard.length; i++) {
            put(new Setting("slot" + (i + 1), Page.HOTBAR, "Slot " + (i + 1), standard[i].id(), HOTBAR_OPTIONS, 0, 0));
        }

        toggle("chests", Page.CHESTS, "Put misc stuff in nearby chests", true);
        number("radius", Page.CHESTS, "How far to look, in blocks", SortItems.DEFAULT_RADIUS, 1, SortItems.MAX_RADIUS);
        choice("where", Page.CHESTS, "Use", "any", "any", "Best match, or any with room", "matching", "Only chests with similar stuff",
            "misc", "Only chests named Misc");
        number("keepblocks", Page.CHESTS, "Stacks of building blocks to keep", 2, 0, 9);
        number("keepfood", Page.CHESTS, "Stacks of food to keep", 2, 0, 9);
        toggle("keepnamed", Page.CHESTS, "Never put away items I named", true);
        toggle("tidy", Page.CHESTS, "Also run /sortitems on those chests", false);

        toggle("blocks", Page.MISC, "Stone and wood", true);
        toggle("nature", Page.MISC, "Dirt, plants and farming", true);
        toggle("drops", Page.MISC, "Mob drops", true);
        toggle("decoration", Page.MISC, "Coloured and decoration blocks", true);
        toggle("redstone", Page.MISC, "Redstone", true);
        toggle("magic", Page.MISC, "Brewing and enchanting stuff", true);
        toggle("gear", Page.MISC, "Spare gear without enchantments", true);
        toggle("food", Page.MISC, "Extra food", true);
        toggle("valuables", Page.MISC, "Valuables too (ores, gems, rare things)", false);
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

    static String reset(UUID player) {
        return store(player, Map.of());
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

    private static void toggle(String key, Page page, String label, boolean standard) {
        put(new Setting(key, page, label, standard ? "on" : "off", List.of(), 0, 0));
    }

    private static void number(String key, Page page, String label, int standard, int min, int max) {
        put(new Setting(key, page, label, Integer.toString(standard), List.of(), min, max));
    }

    private static void choice(String key, Page page, String label, String standard, String... idsAndLabels) {
        List<Option> options = new ArrayList<>();
        for (int i = 0; i < idsAndLabels.length; i += 2) options.add(new Option(idsAndLabels[i], idsAndLabels[i + 1]));
        put(new Setting(key, page, label, standard, options, 0, 0));
    }
}
