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

/** Which item comes before which: by category, then by section (such as the kind of wood), then as in the creative inventory. */
final class ItemOrder implements Comparator<ItemStack> {
    /** Where an item goes. Items with the same category and section are kept together inside a chest. */
    record Place(Category category, int section, int rank) {}

    private static ItemOrder current;

    private final Map<Item, Place> places = new HashMap<>();
    private final Map<ItemKey, Integer> variants = new HashMap<>();
    private final Comparator<ItemStack> comparator = Comparator
        .comparing((ItemStack stack) -> place(stack).category())
        .thenComparingInt(stack -> place(stack).section())
        .thenComparingInt(stack -> place(stack).rank())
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
        for (CreativeModeTab tab : CreativeModeTabs.allTabs()) {
            if (tab.getType() != CreativeModeTab.Type.CATEGORY) continue;
            String name = BuiltInRegistries.CREATIVE_MODE_TAB.getKey(tab).getPath();
            for (ItemStack stack : tab.getDisplayItems()) {
                places.computeIfAbsent(stack.getItem(), item -> place(item, name, places.size()));
                variants.putIfAbsent(new ItemKey(stack), variants.size());
            }
        }
    }

    private static Place place(Item item, String creativeTab, int rank) {
        Category category = Category.of(item, creativeTab);
        return new Place(category, category.section(item), rank);
    }

    Place place(ItemStack stack) {
        Place place = places.get(stack.getItem());
        if (place == null) places.put(stack.getItem(), place = place(stack.getItem(), "", Integer.MAX_VALUE));
        return place;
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
