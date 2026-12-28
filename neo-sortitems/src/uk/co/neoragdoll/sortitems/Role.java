package uk.co.neoragdoll.sortitems;

import java.util.Locale;
import java.util.regex.Pattern;
import net.minecraft.world.item.ItemStack;

/** What a hotbar slot can be for. The order is the one in the settings menu, and also that of the essentials in the inventory. */
enum Role {
    SWORD("Sword", ".*_sword"),
    PICKAXE("Pickaxe", ".*_pickaxe"),
    AXE("Axe", ".*_axe"),
    SHOVEL("Shovel", ".*_shovel"),
    HOE("Hoe", ".*_hoe"),
    SPEAR("Spear", ".*_spear"),
    MACE("Mace", "mace"),
    TRIDENT("Trident", "trident"),
    BOW("Bow", "bow"),
    CROSSBOW("Crossbow", "crossbow"),
    SHIELD("Shield", "shield"),
    SHEARS("Shears", "shears"),
    ROD("Fishing rod", "fishing_rod"),
    LIGHTER("Flint and steel", "flint_and_steel"),
    ARROWS("Arrows", "(.*_)?arrow"),
    WATER("Water bucket", "water_bucket"),
    PEARLS("Ender pearls", "ender_pearl"),
    ROCKETS("Firework rockets", "firework_rocket"),
    TOTEM("Totem of undying", "totem_of_undying"),
    TORCH("Torches", "(soul_|copper_)?torch"),
    BLOCKS("Building blocks", null),
    FOOD("Food", null),
    EMPTY("Keep it empty", null),
    KEEP("Leave alone", null);

    final String label;
    private final Pattern ids;

    Role(String label, String ids) {
        this.label = label;
        this.ids = ids == null ? null : Pattern.compile(ids);
    }

    String id() {
        return name().toLowerCase(Locale.ROOT);
    }

    static Role byId(String id) {
        return valueOf(id.toUpperCase(Locale.ROOT));
    }

    boolean fits(ItemStack stack) {
        return switch (this) {
            case BLOCKS -> Kinds.isBuildingBlock(stack);
            case FOOD -> Kinds.isMeal(stack);
            case EMPTY, KEEP -> false;
            default -> ids.matcher(Kinds.id(stack)).matches();
        };
    }

    /** Tools and weapons, of which only the best one is needed. */
    boolean isGear() {
        return ordinal() <= LIGHTER.ordinal();
    }
}
