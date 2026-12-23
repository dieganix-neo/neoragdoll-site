package uk.co.neoragdoll.sortitems;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import net.minecraft.world.Container;
import net.minecraft.world.item.ItemStack;

/** Sorts one container: joins matching stacks, orders them, and starts each category on its own row when they fit. */
final class Sorter {
    private static final int ROW = 9;

    private Sorter() {}

    /** Returns true if anything moved. */
    static boolean sort(Container container, ItemOrder order) {
        int size = container.getContainerSize();
        List<ItemStack> stacks = joinStacks(container);
        if (stacks.isEmpty() || stacks.size() > size) return false;
        stacks.sort(order);

        ItemStack[] slots = layOut(stacks, size, order);
        boolean moved = false;
        for (int i = 0; i < size; i++) {
            if (!ItemStack.matches(container.getItem(i), slots[i])) moved = true;
        }
        if (!moved) return false;
        for (int i = 0; i < size; i++) {
            if (!ItemStack.matches(container.getItem(i), slots[i])) container.setItem(i, slots[i]);
        }
        container.setChanged();
        return true;
    }

    /** Copies of the contents as full stacks plus a remainder. Only identical items join: same name, damage, enchantments and so on. */
    private static List<ItemStack> joinStacks(Container container) {
        Map<ItemKey, Integer> totals = new LinkedHashMap<>();
        for (int i = 0; i < container.getContainerSize(); i++) {
            ItemStack stack = container.getItem(i);
            if (!stack.isEmpty()) totals.merge(new ItemKey(stack.copy()), stack.getCount(), Integer::sum);
        }
        List<ItemStack> stacks = new ArrayList<>();
        totals.forEach((key, total) -> {
            int limit = container.getMaxStackSize(key.stack());
            for (int left = total; left > 0; left -= limit) stacks.add(key.stack().copyWithCount(Math.min(left, limit)));
        });
        return stacks;
    }

    private static ItemStack[] layOut(List<ItemStack> stacks, int size, ItemOrder order) {
        ItemStack[] slots = new ItemStack[size];
        Arrays.fill(slots, ItemStack.EMPTY);
        boolean rows = rowsNeeded(stacks, order) * ROW <= size;
        int slot = 0;
        for (int i = 0; i < stacks.size(); i++) {
            boolean newCategory = i > 0 && order.category(stacks.get(i)) != order.category(stacks.get(i - 1));
            if (rows && newCategory) slot = (slot + ROW - 1) / ROW * ROW;
            slots[slot++] = stacks.get(i);
        }
        return slots;
    }

    private static int rowsNeeded(List<ItemStack> stacks, ItemOrder order) {
        Map<Integer, Integer> perCategory = new LinkedHashMap<>();
        for (ItemStack stack : stacks) perCategory.merge(order.category(stack), 1, Integer::sum);
        return perCategory.values().stream().mapToInt(count -> (count + ROW - 1) / ROW).sum();
    }

    /** An item and everything stored on it, but not how many there are. */
    record ItemKey(ItemStack stack) {
        @Override
        public boolean equals(Object other) {
            return other instanceof ItemKey key && ItemStack.isSameItemSameComponents(stack, key.stack);
        }

        @Override
        public int hashCode() {
            return ItemStack.hashItemAndComponents(stack);
        }
    }
}
