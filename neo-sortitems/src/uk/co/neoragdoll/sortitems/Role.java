package uk.co.neoragdoll.sortitems;

import java.util.Locale;
import java.util.regex.Pattern;
import net.minecraft.world.item.ItemStack;

/** What a hotbar slot can be for. The order is the one in the settings menu, and also that of the essentials in the inventory. */
enum Role {
    SWORD("Sword", "item/iron_sword", ".*_sword"),
    PICKAXE("Pickaxe", "item/iron_pickaxe", ".*_pickaxe"),
    AXE("Axe", "item/iron_axe", ".*_axe"),
    SHOVEL("Shovel", "item/iron_shovel", ".*_shovel"),
    HOE("Hoe", "item/iron_hoe", ".*_hoe"),
    SPEAR("Spear", "item/iron_spear", ".*_spear"),
    MACE("Mace", "item/mace", "mace"),
    TRIDENT("Trident", "item/trident", "trident"),
    BOW("Bow", "item/bow", "bow"),
    CROSSBOW("Crossbow", "item/crossbow_standby", "crossbow"),
    SHIELD("Shield", "gui:container/slot/shield", "shield"),
    SHEARS("Shears", "item/shears", "shears"),
    ROD("Fishing Rod", "item/fishing_rod", "fishing_rod"),
    LIGHTER("Flint And Steel", "item/flint_and_steel", "flint_and_steel"),
    ARROWS("Arrows", "item/arrow", "(.*_)?arrow"),
    WATER("Water Bucket", "item/water_bucket", "water_bucket"),
    PEARLS("Ender Pearls", "item/ender_pearl", "ender_pearl"),
    ROCKETS("Firework Rockets", "item/firework_rocket", "firework_rocket"),
    TOTEM("Totem Of Undying", "item/totem_of_undying", "totem_of_undying"),
    TORCH("Torches", "block/torch", "(soul_|copper_)?torch"),
    BLOCKS("Building Blocks", "block/cobblestone", null),
    FOOD("Food", "item/cooked_beef", null),
    EMPTY("Keep Empty", null, null),
    KEEP("Leave Alone", null, null);

    final String label, icon;
    private final Pattern ids;

    Role(String label, String icon, String ids) {
        this.label = label;
        this.icon = icon;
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
