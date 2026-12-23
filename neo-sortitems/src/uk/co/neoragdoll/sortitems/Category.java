package uk.co.neoragdoll.sortitems;

import java.util.regex.Pattern;
import net.minecraft.core.component.DataComponents;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;

/**
 * What belongs in one chest together. Neighbours in this list are the first to share a chest when there are too few,
 * so related categories are next to each other.
 */
enum Category {
    WOOD, STONE, NATURE, COLOURS, DECORATION, REDSTONE, ORES, TOOLS, COMBAT, MAGIC, DROPS, FOOD;

    private static final String WOODS = "(oak|spruce|birch|jungle|acacia|dark_oak|mangrove|cherry|pale_oak|poplar|bamboo|crimson|warped)";
    private static final String DYES = "(white|light_gray|gray|black|brown|red|orange|yellow|lime|green|cyan|light_blue|blue|purple|magenta|pink)";

    /** Kinds of wood, and materials: these are kept together inside their chest. */
    private static final String[] WOOD_ORDER = {"oak", "spruce", "birch", "jungle", "acacia", "dark_oak", "mangrove", "cherry",
        "pale_oak", "poplar", "bamboo", "crimson", "warped"};
    private static final String[] ORE_ORDER = {"coal", "copper", "iron", "gold", "redstone", "lapis", "emerald", "diamond",
        "netherite", "quartz", "amethyst"};

    private static final Pattern WOOD_ITEMS = ids("(stripped_)?" + WOODS + "_(log|wood|stem|hyphae|block|planks|mosaic|mosaic_stairs|mosaic_slab"
        + "|stairs|slab|fence|fence_gate|door|trapdoor|button|pressure_plate|sign|hanging_sign|shelf)"
        + "|bamboo|stick|bowl|ladder|chest|barrel|crafting_table|scaffolding|.*bookshelf|lectern|composter|loom");
    private static final Pattern COMBAT_ITEMS = ids(".*_(sword|spear|helmet|chestplate|leggings|boots|horse_armor|nautilus_armor)"
        + "|bow|crossbow|(.*_)?arrow|trident|mace|shield|elytra|wolf_armor|wind_charge|totem_of_undying");
    private static final Pattern TOOL_ITEMS = ids(".*_(pickaxe|axe|shovel|hoe|bucket|on_a_stick|boat|raft|minecart|harness|bundle|map)"
        + "|bucket|bundle|map|minecart|shears|brush|flint_and_steel|fire_charge|fishing_rod|(recovery_)?compass|clock|spyglass|lead|name_tag"
        + "|saddle|goat_horn|firework_rocket|ender_pearl|ender_eye");
    private static final Pattern MAGIC_ITEMS = ids("(.*_)?potion|(.*_)?book|experience_bottle|ominous_bottle|glass_bottle|.*_smithing_template"
        + "|nether_wart|blaze_powder|fermented_spider_eye|glistering_melon_slice|magma_cream|ghast_tear|rabbit_foot|dragon_breath"
        + "|brewing_stand|enchanting_table|.*trial_key|nether_star|end_crystal|heart_of_the_sea|echo_shard|paper");
    private static final Pattern DROP_ITEMS = ids("rotten_flesh|spider_eye|string|.*_spawn_egg");
    private static final Pattern FOOD_ITEMS = ids("wheat|.*_seeds|pitcher_pod|cocoa_beans|sugar|sugar_cane|(blue_|brown_)?egg|cake|pumpkin|melon|hay_block");
    private static final Pattern ORE_ITEMS = ids(".*_ore|ancient_debris|raw_.*|.*_ingot|.*_nugget|netherite_scrap|(coal|copper|iron|gold|lapis|emerald"
        + "|diamond|netherite|amethyst)_block|coal|charcoal|lapis_lazuli|emerald|diamond|quartz|amethyst_shard");
    private static final Pattern REDSTONE_ITEMS = ids("redstone.*|repeater|comparator|(sticky_)?piston|slime_block|honey_block|observer|hopper|dispenser"
        + "|dropper|crafter|lever|.*_button|.*_pressure_plate|(.*_)?rail|tnt|target|tripwire_hook|daylight_detector|(calibrated_)?sculk_sensor"
        + "|.*lightning_rod|.*copper_bulb|note_block|trapped_chest|iron_door|iron_trapdoor");
    private static final Pattern COLOUR_ITEMS = ids(DYES + "_((wool|concrete)(_stairs|_slab)?|carpet|cushion|bed|banner|candle|concrete_powder|terracotta|glazed_terracotta"
        + "|stained_glass|stained_glass_pane|dye|shulker_box)|glass|glass_pane|tinted_glass|terracotta|candle|shulker_box");
    private static final Pattern STONE_ITEMS = ids("(infested_.*|smooth_|cobbled_|polished_)?(stone|deepslate|granite|diorite|andesite|calcite|tuff|cinnabar"
        + "|sulfur|basalt|blackstone)|infested_.*|cobblestone|potent_sulfur|sulfur_spike|netherrack|end_stone|(crying_)?obsidian|dripstone_block"
        + "|pointed_dripstone|magma_block|bedrock|brick|nether_brick|resin_brick");

    private static Pattern ids(String regex) {
        return Pattern.compile(regex);
    }

    private static String id(Item item) {
        return BuiltInRegistries.ITEM.getKey(item).getPath();
    }

    /** The category of an item. The first rule that fits wins; anything without a rule goes by its creative inventory tab. */
    static Category of(Item item, String creativeTab) {
        String id = id(item);
        if (WOOD_ITEMS.matcher(id).matches()) return WOOD;
        if (COMBAT_ITEMS.matcher(id).matches()) return COMBAT;
        if (TOOL_ITEMS.matcher(id).matches()) return TOOLS;
        if (MAGIC_ITEMS.matcher(id).matches()) return MAGIC;
        if (DROP_ITEMS.matcher(id).matches()) return DROPS;
        if (FOOD_ITEMS.matcher(id).matches() || new ItemStack(item).has(DataComponents.FOOD)) return FOOD;
        if (ORE_ITEMS.matcher(id).matches()) return ORES;
        if (REDSTONE_ITEMS.matcher(id).matches()) return REDSTONE;
        if (COLOUR_ITEMS.matcher(id).matches()) return COLOURS;
        if (STONE_ITEMS.matcher(id).matches()) return STONE;
        return switch (creativeTab) {
            case "building_blocks" -> STONE;
            case "colored_blocks" -> COLOURS;
            case "natural_blocks" -> NATURE;
            case "redstone_blocks" -> REDSTONE;
            case "tools_and_utilities" -> TOOLS;
            case "combat" -> COMBAT;
            case "food_and_drinks" -> FOOD;
            case "ingredients", "spawn_eggs" -> DROPS;
            default -> DECORATION;
        };
    }

    /** Splits a chest further: oak before spruce, iron before gold. Things that are neither come last. */
    int section(Item item) {
        String[] order = this == WOOD ? WOOD_ORDER : this == ORES ? ORE_ORDER : new String[0];
        String id = id(item);
        int best = order.length;
        for (int i = 0; i < order.length; i++) {
            // The longest name wins, so that dark_oak_planks is dark oak and not oak.
            if (id.contains(order[i]) && (best == order.length || order[i].length() > order[best].length())) best = i;
        }
        return best;
    }
}
