package uk.co.neoragdoll.sortitems;

import net.minecraft.world.item.ItemStack;

/** An item and everything stored on it (name, damage, enchantments and so on), but not how many there are. */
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
