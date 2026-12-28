package uk.co.neoragdoll.sortitems;

import java.util.regex.Pattern;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Holder;
import net.minecraft.core.component.DataComponents;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.food.FoodProperties;
import net.minecraft.world.item.BlockItem;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.enchantment.Enchantment;
import net.minecraft.world.item.enchantment.EnchantmentHelper;
import net.minecraft.world.item.equipment.Equippable;
import net.minecraft.world.level.EmptyBlockGetter;

/** What an item is worth to whoever carries it: how good armour and tools are, and what is valuable or an essential. */
final class Kinds {
    private static final Pattern VALUABLE = Pattern.compile("enchanted_book|(enchanted_)?golden_apple|elytra|.*_smithing_template|nether_star|beacon|conduit"
        + "|heart_of_the_sea|heavy_core|echo_shard|.*trial_key|dragon_(egg|head|breath)|end_crystal|experience_bottle|music_disc_.*|disc_fragment_.*"
        + "|(.*_)?shulker_box|(.*_)?bundle|name_tag|sponge|wet_sponge|.*_horse_armor|wolf_armor|.*_nautilus_armor|.*_(skull|head)|enchanting_table|(crying_)?obsidian");
    private static final Pattern ESSENTIAL = Pattern.compile("(.*_)?bucket|crafting_table|.*_bed|.*_(boat|raft)|ender_chest|(recovery_)?compass|clock"
        + "|(filled_)?map|spyglass|lead|saddle|goat_horn|brush|(splash_|lingering_)?potion|ominous_bottle|coal|charcoal|wind_charge|ender_eye"
        + "|.*_harness|.*_on_a_stick|writable_book|written_book");
    private static final Pattern BLOCK = Pattern.compile(".*_(planks|log|wood|stem|hyphae)|dirt");
    private static final Pattern BAD_FOOD = Pattern.compile("rotten_flesh|spider_eye|poisonous_potato|pufferfish|chicken|suspicious_stew|chorus_fruit|(enchanted_)?golden_apple");
    private static final String[] MATERIALS = {"wooden", "golden", "stone", "copper", "iron", "diamond", "netherite"};

    private Kinds() {}

    static String id(ItemStack stack) {
        return BuiltInRegistries.ITEM.getKey(stack.getItem()).getPath();
    }

    static boolean isNamed(ItemStack stack) {
        return stack.has(DataComponents.CUSTOM_NAME);
    }

    static boolean isValuable(ItemStack stack, Category category) {
        return VALUABLE.matcher(id(stack)).matches() || category == Category.ORES && !id(stack).endsWith("coal");
    }

    static boolean isEssential(ItemStack stack) {
        return ESSENTIAL.matcher(id(stack)).matches();
    }

    /** Full blocks to build or bridge with. */
    static boolean isBuildingBlock(ItemStack stack) {
        if (!(stack.getItem() instanceof BlockItem item)) return false;
        String id = id(stack);
        if (VALUABLE.matcher(id).matches()) return false;
        if (!BLOCK.matcher(id).matches() && (Category.of(stack.getItem(), "") != Category.STONE || id.startsWith("infested_") || id.equals("magma_block"))) return false;
        return item.getBlock().defaultBlockState().isCollisionShapeFullBlock(EmptyBlockGetter.INSTANCE, BlockPos.ZERO);
    }

    /** Food that does no harm and isn't too precious to eat. */
    static boolean isMeal(ItemStack stack) {
        return stack.has(DataComponents.FOOD) && !BAD_FOOD.matcher(id(stack)).matches();
    }

    /** Higher is better. Only compares things with the same role. */
    static double worth(ItemStack stack, Role role) {
        if (role == Role.FOOD) {
            FoodProperties food = stack.get(DataComponents.FOOD);
            return food.nutrition() + food.saturation();
        }
        if (!role.isGear()) return stack.getCount();
        double worth = condition(stack) / 10;
        for (int i = 0; i < MATERIALS.length; i++) if (id(stack).startsWith(MATERIALS[i] + "_")) worth += i;
        for (var entry : EnchantmentHelper.getEnchantmentsForCrafting(stack).entrySet()) {
            worth += isCurse(entry.getKey()) ? -0.5 : 0.3 * entry.getIntValue();
        }
        return worth;
    }

    /** The armour slot a player can wear this in, or null. */
    static EquipmentSlot armorSlot(ItemStack stack) {
        Equippable equippable = stack.get(DataComponents.EQUIPPABLE);
        if (equippable == null || stack.getCount() != 1 || equippable.slot().getType() != EquipmentSlot.Type.HUMANOID_ARMOR) return null;
        return id(stack).equals("elytra") || armor(stack, equippable.slot()) > 0 ? equippable.slot() : null;
    }

    /** How well armour protects: about one per armour point. An elytra is better than nothing, but not than any armour. */
    static double armorWorth(ItemStack stack, EquipmentSlot slot) {
        if (stack.isEmpty()) return 0;
        double worth = armor(stack, slot);
        if (id(stack).equals("elytra")) worth += 0.05;
        if (worth == 0) return 0;
        for (var entry : EnchantmentHelper.getEnchantmentsForCrafting(stack).entrySet()) {
            String id = entry.getKey().getRegisteredName();
            worth += entry.getIntValue() * (isCurse(entry.getKey()) ? -0.5 : id.equals("minecraft:protection") ? 1 : id.endsWith("_protection") ? 0.4 : 0.1);
        }
        return Math.max(worth, 0.01) + condition(stack) / 100;
    }

    /** Protection, plus half of the toughness. */
    private static double armor(ItemStack stack, EquipmentSlot slot) {
        double[] total = {0};
        stack.forEachModifier(slot, (attribute, modifier) -> {
            if (attribute.is(Attributes.ARMOR)) total[0] += modifier.amount();
            if (attribute.is(Attributes.ARMOR_TOUGHNESS)) total[0] += modifier.amount() / 2;
        });
        return total[0];
    }

    /** 1 for a new item, near 0 for one that is about to break. */
    static double condition(ItemStack stack) {
        return stack.isDamageableItem() ? 1 - (double) stack.getDamageValue() / stack.getMaxDamage() : 1;
    }

    private static boolean isCurse(Holder<Enchantment> enchantment) {
        return enchantment.getRegisteredName().endsWith("_curse");
    }
}
