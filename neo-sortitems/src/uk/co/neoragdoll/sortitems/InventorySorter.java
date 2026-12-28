package uk.co.neoragdoll.sortitems;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.IdentityHashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import net.minecraft.core.BlockPos;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.Container;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.enchantment.EnchantmentEffectComponents;
import net.minecraft.world.item.enchantment.EnchantmentHelper;

/**
 * Sorts what one player carries: armour on, shield in the offhand, a fixed hotbar, essentials on one side, valuables on the other,
 * and the rest into chests. Like Sorter, it works on copies and counts everything before it touches the real slots.
 */
final class InventorySorter {
    private static final int HOTBAR = 9;
    private static final int COLUMNS = 9;
    private static final int ROWS = 3;
    /** Coal to netherite go up in value in Category's list of ores. */
    private static final int NETHERITE = 8;
    private static final int CARRIED = HOTBAR + COLUMNS * ROWS;

    /** What happened. "away" says how many stacks went into the chest at each position. */
    record Result(boolean changed, List<ItemStack> equipped, Map<BlockPos, Integer> away, int noRoom, boolean noChests) {}

    /** What a stack is to the player. */
    private enum Kind { ESSENTIAL, OTHER, VALUABLE }

    private final ServerPlayer player;
    private final InventorySettings settings;
    private final ItemOrder order;
    private final Inventory inventory;
    /** The new contents of every slot, including the armour and offhand slots. */
    private final ItemStack[] slots;
    private final List<ItemStack> equipped = new ArrayList<>();
    private final Map<BlockPos, Integer> away = new LinkedHashMap<>();

    private InventorySorter(ServerPlayer player, InventorySettings settings, ItemOrder order) {
        this.player = player;
        this.settings = settings;
        this.order = order;
        this.inventory = player.getInventory();
        this.slots = copy(inventory);
    }

    /** Returns null, with nothing moved, if the counts before and after don't match. */
    static Result sort(ServerPlayer player, InventorySettings settings, ItemOrder order) {
        return new InventorySorter(player, settings, order).sort();
    }

    private Result sort() {
        ItemStack[] before = copy(inventory);
        wearArmor();
        fillOffhand();

        List<Chests.Chest> chests = settings.on("chests")
            ? Chests.near(player.level(), player.blockPosition(), settings.number("radius")) : List.of();
        ItemStack[][] chestsBefore = chests.stream().map(chest -> copy(chest.container())).toArray(ItemStack[][]::new);
        ItemStack[][] chestsAfter = chests.stream().map(chest -> copy(chest.container())).toArray(ItemStack[][]::new);

        // Slots that may get other contents. The rest stay as they are, except that misc stuff can still go into chests.
        boolean[] movable = new boolean[CARRIED];
        for (int i = 0; i < CARRIED; i++) {
            boolean area = i < HOTBAR ? settings.on("hotbar") && role(i) != Role.KEEP : !settings.get("layout").equals("off");
            movable[i] = area && !(settings.on("named") && Kinds.isNamed(slots[i]));
        }

        // Loose bits of the same thing become full stacks first, so that keeping two stacks means two real ones.
        List<ItemStack> joined = join(movable);
        for (int i = 0; i < CARRIED; i++) if (movable[i]) slots[i] = joined.isEmpty() ? ItemStack.EMPTY : joined.removeFirst();

        int noRoom = 0;
        if (settings.on("chests")) {
            Set<ItemStack> essentials = essentials(Arrays.asList(slots).subList(0, CARRIED));
            for (int i = 0; i < CARRIED; i++) {
                boolean left = i < HOTBAR && (!settings.on("hotbar") || role(i) == Role.KEEP) || settings.on("named") && Kinds.isNamed(slots[i]);
                if (left || slots[i].isEmpty() || !isMisc(slots[i], essentials)) continue;
                putAway(i, chests, chestsAfter);
                if (!slots[i].isEmpty()) noRoom++;
            }
        }
        arrange(movable);

        if (!count(before, chestsBefore).equals(count(slots, chestsAfter))) return null;
        boolean changed = write(inventory, before, slots);
        for (int c = 0; c < chests.size(); c++) changed |= write(chests.get(c).container(), chestsBefore[c], chestsAfter[c]);
        if (settings.on("tidy") && !chests.isEmpty()) {
            Sorter.Result tidied = Sorter.sort(chests.stream().map(Chests.Chest::container).toList(), order);
            changed |= tidied != null && tidied.changed() > 0;
        }
        return new Result(changed, equipped, away, noRoom, chests.isEmpty());
    }

    // Armour and offhand. Whatever was there goes back in the slot the new one came from, so there is always room.

    private void wearArmor() {
        String mode = settings.get("armor");
        if (mode.equals("off")) return;
        for (Map.Entry<Integer, EquipmentSlot> entry : Inventory.EQUIPMENT_SLOT_MAPPING.int2ObjectEntrySet()) {
            EquipmentSlot slot = entry.getValue();
            if (slot.getType() != EquipmentSlot.Type.HUMANOID_ARMOR) continue;
            ItemStack worn = slots[entry.getKey()];
            if (!worn.isEmpty() && (mode.equals("empty") || isStuck(worn))) continue;
            if (settings.on("elytra") && Kinds.id(worn).equals("elytra")) continue;

            int best = -1;
            double bestWorth = Kinds.armorWorth(worn, slot);
            for (int i = 0; i < CARRIED; i++) {
                if (Kinds.armorSlot(slots[i]) != slot || isStuck(slots[i]) || settings.on("named") && Kinds.isNamed(slots[i])) continue;
                double worth = Kinds.armorWorth(slots[i], slot);
                // An elytra goes on by itself only when that spot is empty.
                if (Kinds.id(slots[i]).equals("elytra") && !worn.isEmpty()) continue;
                if (worth > bestWorth) {
                    best = i;
                    bestWorth = worth;
                }
            }
            if (best >= 0) equip(best, entry.getKey());
        }
    }

    private void fillOffhand() {
        String wanted = switch (settings.get("offhand")) {
            case "shield" -> "shield";
            case "totem" -> "totem_of_undying";
            default -> null;
        };
        if (wanted == null || Kinds.id(slots[Inventory.SLOT_OFFHAND]).equals(wanted)) return;
        int best = -1;
        for (int i = 0; i < CARRIED; i++) {
            if (!Kinds.id(slots[i]).equals(wanted) || settings.on("named") && Kinds.isNamed(slots[i])) continue;
            if (best < 0 || offhandWorth(slots[i]) > offhandWorth(slots[best])) best = i;
        }
        if (best >= 0) equip(best, Inventory.SLOT_OFFHAND);
    }

    private static double offhandWorth(ItemStack stack) {
        return Kinds.condition(stack) + EnchantmentHelper.getEnchantmentsForCrafting(stack).entrySet().stream().mapToInt(entry -> entry.getIntValue()).sum();
    }

    private void equip(int from, int to) {
        ItemStack stack = slots[from];
        slots[from] = slots[to];
        slots[to] = stack;
        equipped.add(stack);
    }

    private static boolean isStuck(ItemStack stack) {
        return EnchantmentHelper.has(stack, EnchantmentEffectComponents.PREVENT_ARMOR_CHANGE);
    }

    // What is essential, what is valuable, and what can go.

    /** The best of every tool, enchanted ones, better armour than what is worn, enough food and blocks, and things you'd miss, such as buckets. */
    private Set<ItemStack> essentials(List<ItemStack> carried) {
        Set<ItemStack> essentials = Collections.newSetFromMap(new IdentityHashMap<>());
        for (Role role : Role.values()) {
            List<ItemStack> fitting = carried.stream().filter(role::fits).sorted(bestFirst(role)).toList();
            int keep = switch (role) {
                case BLOCKS -> settings.number("keepblocks");
                case FOOD -> settings.number("keepfood");
                case SHIELD -> Role.SHIELD.fits(slots[Inventory.SLOT_OFFHAND]) ? 0 : 1;
                default -> role.isGear() ? 1 : fitting.size();
            };
            for (int i = 0; i < fitting.size(); i++) {
                if (i < keep || role.isGear() && fitting.get(i).isEnchanted()) essentials.add(fitting.get(i));
            }
        }
        // Such as the chestplate to go with an elytra.
        for (Map.Entry<Integer, EquipmentSlot> entry : Inventory.EQUIPMENT_SLOT_MAPPING.int2ObjectEntrySet()) {
            EquipmentSlot slot = entry.getValue();
            carried.stream().filter(stack -> Kinds.armorSlot(stack) == slot && Kinds.armorWorth(stack, slot) > Kinds.armorWorth(slots[entry.getKey()], slot))
                .max(Comparator.comparingDouble(stack -> Kinds.armorWorth(stack, slot))).ifPresent(essentials::add);
        }
        for (ItemStack stack : carried) if (Kinds.isEssential(stack)) essentials.add(stack);
        return essentials;
    }

    private Comparator<ItemStack> bestFirst(Role role) {
        return Comparator.comparingDouble((ItemStack stack) -> -Kinds.worth(stack, role)).thenComparing(order);
    }

    private Kind kind(ItemStack stack, Set<ItemStack> essentials) {
        if (essentials.contains(stack)) return Kind.ESSENTIAL;
        return stack.isEnchanted() || Kinds.isValuable(stack, category(stack)) ? Kind.VALUABLE : Kind.OTHER;
    }

    private boolean isMisc(ItemStack stack, Set<ItemStack> essentials) {
        if (settings.on("keepnamed") && Kinds.isNamed(stack)) return false;
        Kind kind = kind(stack, essentials);
        if (kind == Kind.ESSENTIAL) return false;
        if (kind == Kind.VALUABLE) return settings.on("valuables");
        if (Kinds.isMeal(stack)) return settings.on("food");
        return settings.on(switch (category(stack)) {
            case WOOD, STONE -> "blocks";
            case NATURE, FOOD -> "nature";
            case COLOURS, DECORATION -> "decoration";
            case REDSTONE -> "redstone";
            case ORES -> "valuables";
            case TOOLS, COMBAT -> "gear";
            case MAGIC -> "magic";
            case DROPS -> "drops";
        });
    }

    private Category category(ItemStack stack) {
        return order.place(stack).category();
    }

    // Into the chests.

    /** Moves as much of a slot as fits: to chests with the same item, then ones named Misc, then ones with that type of thing, then any. */
    private void putAway(int slot, List<Chests.Chest> chests, ItemStack[][] contents) {
        ItemStack stack = slots[slot];
        String where = settings.get("where");
        List<Integer> choices = new ArrayList<>();
        for (int c = 0; c < contents.length; c++) {
            if (where.equals("misc") ? chests.get(c).misc() : where.equals("any") || suits(stack, chests.get(c), contents[c]) < 3) choices.add(c);
        }
        Map<Integer, Integer> suits = new HashMap<>();
        for (int c : choices) suits.put(c, suits(stack, chests.get(c), contents[c]));
        choices.sort(Comparator.comparingInt((Integer c) -> suits.get(c)).thenComparingInt(c -> -free(contents[c])).thenComparing(Comparator.naturalOrder()));

        for (int c : choices) {
            int had = stack.getCount();
            pour(stack, contents[c]);
            if (stack.getCount() < had) away.merge(chests.get(c).pos(), 1, Integer::sum);
            if (stack.isEmpty()) break;
        }
        if (stack.isEmpty()) slots[slot] = ItemStack.EMPTY;
    }

    private int suits(ItemStack stack, Chests.Chest chest, ItemStack[] contents) {
        if (Arrays.stream(contents).anyMatch(other -> ItemStack.isSameItem(other, stack))) return 0;
        if (chest.misc()) return 1;
        int same = 0, all = 0;
        for (ItemStack other : contents) {
            if (other.isEmpty()) continue;
            all++;
            if (category(other) == category(stack)) same++;
        }
        return same * 2 > all ? 2 : 3;
    }

    private static int free(ItemStack[] contents) {
        return (int) Arrays.stream(contents).filter(ItemStack::isEmpty).count();
    }

    /** Tops up matching stacks first, then uses the first empty slot. */
    private static void pour(ItemStack stack, ItemStack[] into) {
        for (ItemStack other : into) {
            if (other.isEmpty() || !ItemStack.isSameItemSameComponents(stack, other)) continue;
            int moved = Math.min(stack.getCount(), other.getMaxStackSize() - other.getCount());
            if (moved <= 0) continue;
            other.grow(moved);
            stack.shrink(moved);
            if (stack.isEmpty()) return;
        }
        for (int i = 0; i < into.length; i++) {
            if (!into[i].isEmpty()) continue;
            into[i] = stack.copy();
            stack.setCount(0);
            return;
        }
    }

    // The new layout.

    private Role role(int slot) {
        return Role.byId(settings.get("slot" + (slot + 1)));
    }

    private void arrange(boolean[] movable) {
        List<ItemStack> pool = join(movable);
        for (int i = 0; i < CARRIED; i++) if (movable[i]) slots[i] = ItemStack.EMPTY;

        for (int i = 0; i < HOTBAR; i++) {
            if (!movable[i]) continue;
            Role role = role(i);
            ItemStack best = pool.stream().filter(role::fits).min(bestFirst(role)).orElse(null);
            if (best == null) continue;
            slots[i] = best;
            pool.removeIf(stack -> stack == best);
        }

        List<Integer> free = new ArrayList<>();
        for (int i : grid()) if (movable[i] && slots[i].isEmpty()) free.add(i);
        // A full inventory spills into the hotbar: first into slots that had nothing to hold, last into ones that should stay empty.
        for (Role last : new Role[] {null, Role.EMPTY}) {
            for (int i = 0; i < HOTBAR; i++) if (movable[i] && slots[i].isEmpty() && (role(i) == Role.EMPTY) == (last != null) && pool.size() > free.size()) free.add(i);
        }

        List<ItemStack> everything = new ArrayList<>(pool);
        everything.addAll(Arrays.asList(slots).subList(0, CARRIED));
        Set<ItemStack> essentials = essentials(everything);
        Map<Kind, List<ItemStack>> kinds = new EnumMap<>(Kind.class);
        for (Kind kind : Kind.values()) kinds.put(kind, new ArrayList<>());
        for (ItemStack stack : pool) kinds.get(kind(stack, essentials)).add(stack);
        kinds.get(Kind.ESSENTIAL).sort(Comparator.comparingInt(InventorySorter::essentialRank).thenComparing(order));
        kinds.get(Kind.OTHER).sort(order);
        kinds.get(Kind.VALUABLE).sort(Comparator.comparingInt(this::valuableRank).thenComparing(order));

        if (settings.get("layout").equals("rows")) {
            fill(kinds.get(Kind.ESSENTIAL), free);
            fill(kinds.get(Kind.VALUABLE), free);
            fill(kinds.get(Kind.OTHER), free);
            return;
        }
        // Essentials fill columns from one side and valuables from the other, both downwards. The rest starts on a column of its own if it fits.
        boolean mirrored = settings.get("layout").equals("mirrored");
        List<Integer> otherSide = new ArrayList<>(free);
        otherSide.sort(Comparator.comparing((Integer i) -> i < HOTBAR)
            .thenComparingInt(i -> mirrored ? i % COLUMNS : -(i % COLUMNS)).thenComparing(Comparator.naturalOrder()));
        fill(kinds.get(Kind.ESSENTIAL), free);
        fill(kinds.get(Kind.VALUABLE), otherSide);
        List<ItemStack> others = kinds.get(Kind.OTHER);
        free.removeIf(i -> !slots[i].isEmpty());
        int startedColumn = 0;
        while (startedColumn < free.size() && free.get(startedColumn) >= HOTBAR + COLUMNS) startedColumn++;
        fill(others, free.size() - startedColumn >= others.size() ? free.subList(startedColumn, free.size()) : free);
    }

    /** The slots above the hotbar in the order they are filled: by column for the layouts with sides, by row otherwise. */
    private List<Integer> grid() {
        String layout = settings.get("layout");
        List<Integer> grid = new ArrayList<>();
        for (int i = HOTBAR; i < CARRIED; i++) grid.add(i);
        if (!layout.equals("rows")) {
            boolean mirrored = layout.equals("mirrored");
            grid.sort(Comparator.comparingInt((Integer i) -> mirrored ? -(i % COLUMNS) : i % COLUMNS).thenComparingInt(i -> i));
        }
        return grid;
    }

    private void fill(List<ItemStack> stacks, List<Integer> places) {
        int at = 0;
        for (ItemStack stack : stacks) {
            while (!slots[places.get(at)].isEmpty()) at++;
            slots[places.get(at)] = stack;
        }
    }

    private static int essentialRank(ItemStack stack) {
        for (Role role : Role.values()) if (role.fits(stack)) return role.ordinal();
        return Role.TORCH.ordinal() * 2;
    }

    /** Gems and ingots first, best in front, then rare things. */
    private int valuableRank(ItemStack stack) {
        if (category(stack) != Category.ORES) return 1000;
        int section = order.place(stack).section();
        return section <= NETHERITE ? NETHERITE - section : 100 + section;
    }

    /** Everything that may move, as full stacks plus a remainder. */
    private List<ItemStack> join(boolean[] movable) {
        Map<ItemKey, Integer> totals = new LinkedHashMap<>();
        for (int i = 0; i < CARRIED; i++) if (movable[i] && !slots[i].isEmpty()) totals.merge(new ItemKey(slots[i]), slots[i].getCount(), Integer::sum);
        List<ItemStack> stacks = new ArrayList<>();
        totals.forEach((key, total) -> {
            int limit = key.stack().getMaxStackSize();
            for (int left = total; left > 0; left -= limit) stacks.add(key.stack().copyWithCount(Math.min(left, limit)));
        });
        stacks.sort(order);
        return stacks;
    }

    // Reading, counting and writing.

    private static ItemStack[] copy(Container container) {
        ItemStack[] copy = new ItemStack[container.getContainerSize()];
        for (int i = 0; i < copy.length; i++) copy[i] = container.getItem(i).copy();
        return copy;
    }

    private static Map<ItemKey, Integer> count(ItemStack[] carried, ItemStack[][] chests) {
        Map<ItemKey, Integer> totals = new HashMap<>();
        for (ItemStack stack : carried) if (!stack.isEmpty()) totals.merge(new ItemKey(stack.copy()), stack.getCount(), Integer::sum);
        for (ItemStack[] chest : chests) {
            for (ItemStack stack : chest) if (!stack.isEmpty()) totals.merge(new ItemKey(stack.copy()), stack.getCount(), Integer::sum);
        }
        return totals;
    }

    private static boolean write(Container container, ItemStack[] before, ItemStack[] after) {
        boolean changed = false;
        for (int i = 0; i < before.length; i++) {
            if (ItemStack.matches(before[i], after[i])) continue;
            container.setItem(i, after[i].copy());
            changed = true;
        }
        if (changed) container.setChanged();
        return changed;
    }
}
