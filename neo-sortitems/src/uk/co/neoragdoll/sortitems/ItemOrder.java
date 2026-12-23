package uk.co.neoragdoll.sortitems;

import java.util.Comparator;
import java.util.HashMap;
import java.util.Map;
import java.util.stream.Collectors;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.item.CreativeModeTab;
import net.minecraft.world.item.CreativeModeTabs;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.enchantment.EnchantmentHelper;
import uk.co.neoragdoll.sortitems.Sorter.ItemKey;

/**
 * The order of the creative inventory: building blocks, coloured blocks, natural blocks, functional blocks, redstone,
 * tools, combat, food and drinks, ingredients. Within a category, related items sit together (all oak, then all spruce).
 */
final class ItemOrder implements Comparator<ItemStack> {
    private static ItemOrder current;

    private final Map<Item, Integer> categories = new HashMap<>();
    private final Map<Item, Integer> ranks = new HashMap<>();
    private final Map<ItemKey, Integer> variants = new HashMap<>();
    private final Comparator<ItemStack> comparator = Comparator
        .comparingInt(this::category)
        .thenComparingInt(stack -> ranks.getOrDefault(stack.getItem(), Integer.MAX_VALUE))
        .thenComparing(stack -> BuiltInRegistries.ITEM.getKey(stack.getItem()).toString())
        .thenComparingInt(this::variant)
        .thenComparing(ItemOrder::enchantments)
        .thenComparing(stack -> stack.getHoverName().getString())
        .thenComparingInt(ItemStack::getDamageValue)
        .thenComparing(Comparator.comparingInt(ItemStack::getCount).reversed());

    /** Built the first time someone sorts, then kept. */
    static ItemOrder get(ServerLevel level) {
        if (current == null) current = new ItemOrder(level);
        return current;
    }

    private ItemOrder(ServerLevel level) {
        CreativeModeTabs.tryRebuildTabContents(level.enabledFeatures(), true, level.registryAccess());
        int category = 0;
        for (CreativeModeTab tab : CreativeModeTabs.allTabs()) {
            if (tab.getType() != CreativeModeTab.Type.CATEGORY) continue;
            for (ItemStack stack : tab.getDisplayItems()) {
                categories.putIfAbsent(stack.getItem(), category);
                ranks.putIfAbsent(stack.getItem(), ranks.size());
                variants.putIfAbsent(new ItemKey(stack), variants.size());
            }
            category++;
        }
    }

    int category(ItemStack stack) {
        return categories.getOrDefault(stack.getItem(), Integer.MAX_VALUE);
    }

    /** Where this exact version of the item (such as one kind of potion) comes. Enchanted items are ordered by enchantment instead. */
    private int variant(ItemStack stack) {
        if (!EnchantmentHelper.getEnchantmentsForCrafting(stack).isEmpty()) return Integer.MAX_VALUE;
        return variants.getOrDefault(new ItemKey(stack), Integer.MAX_VALUE);
    }

    /** A text to sort by: enchantment names from A to Z, higher levels first. */
    private static String enchantments(ItemStack stack) {
        return EnchantmentHelper.getEnchantmentsForCrafting(stack).entrySet().stream()
            .map(entry -> entry.getKey().getRegisteredName() + " " + (1000 - entry.getIntValue()))
            .sorted()
            .collect(Collectors.joining(","));
    }

    @Override
    public int compare(ItemStack a, ItemStack b) {
        return comparator.compare(a, b);
    }
}
