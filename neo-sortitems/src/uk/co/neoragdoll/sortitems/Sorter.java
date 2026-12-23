package uk.co.neoragdoll.sortitems;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.IdentityHashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import net.minecraft.world.Container;
import net.minecraft.world.item.ItemStack;

/**
 * Sorts a group of chests as one store: every category gets chests of its own, and only shares when there are too few.
 * The new contents are worked out on copies and counted before any chest is touched.
 */
final class Sorter {
    private static final int ROW = 9;
    private static final Comparator<ItemStack> SAME = (a, b) -> ItemStack.matches(a, b) ? 0 : 1;

    /** How many chests changed, and whether some categories had to share a chest. */
    record Result(int changed, boolean shared) {}

    /** New contents for each chest. */
    private record Plan(ItemStack[][] chests, boolean shared) {}

    /** Neighbouring categories that go in the same chest or chests. */
    private record Group(List<ItemStack> stacks) {}

    private final ItemOrder order;

    private Sorter(ItemOrder order) {
        this.order = order;
    }

    /** Returns null, with nothing moved, if the contents can't be rearranged safely. */
    static Result sort(List<Container> containers, ItemOrder order) {
        return new Sorter(order).sort(containers);
    }

    private Result sort(List<Container> containers) {
        ItemStack[][] before = new ItemStack[containers.size()][];
        for (int c = 0; c < before.length; c++) {
            Container container = containers.get(c);
            before[c] = new ItemStack[container.getContainerSize()];
            for (int i = 0; i < before[c].length; i++) before[c][i] = container.getItem(i).copy();
        }

        // Chests are given to categories by what they hold now. Repeating until that settles means a second /sortitems changes nothing.
        Plan plan = plan(before);
        for (int i = 0; i < 10 && plan != null; i++) {
            Plan next = plan(plan.chests());
            if (next == null || same(next.chests(), plan.chests())) break;
            plan = next;
        }
        if (plan == null || !count(before).equals(count(plan.chests()))) return null;

        int changed = 0;
        for (int c = 0; c < before.length; c++) {
            if (Arrays.equals(before[c], plan.chests()[c], SAME)) continue;
            Container container = containers.get(c);
            for (int i = 0; i < before[c].length; i++) {
                if (!ItemStack.matches(before[c][i], plan.chests()[c][i])) container.setItem(i, plan.chests()[c][i].copy());
            }
            container.setChanged();
            changed++;
        }
        return new Result(changed, plan.shared());
    }

    private Plan plan(ItemStack[][] now) {
        List<ItemStack> stacks = joinStacks(now);
        if (stacks.size() > Arrays.stream(now).mapToInt(chest -> chest.length).sum()) return null;

        Map<Category, List<ItemStack>> byCategory = new EnumMap<>(Category.class);
        for (ItemStack stack : stacks) byCategory.computeIfAbsent(category(stack), key -> new ArrayList<>()).add(stack);
        List<Group> groups = new ArrayList<>();
        byCategory.values().forEach(list -> groups.add(new Group(list)));

        // Not enough chests for a group each: let the two smallest neighbours share, and try again.
        while (true) {
            List<Group> biggestFirst = new ArrayList<>(groups);
            biggestFirst.sort(Comparator.comparingInt((Group group) -> group.stacks().size()).reversed());
            ItemStack[][] chests = giveChests(groups, now);
            if (chests == null) chests = giveChests(biggestFirst, now);
            if (chests != null) return new Plan(chests, groups.size() < byCategory.size());
            if (groups.size() == 1) return null;
            int smallest = 0;
            for (int i = 1; i < groups.size() - 1; i++) {
                if (sizeOfPair(groups, i) < sizeOfPair(groups, smallest)) smallest = i;
            }
            List<ItemStack> both = new ArrayList<>(groups.get(smallest).stacks());
            both.addAll(groups.remove(smallest + 1).stacks());
            groups.set(smallest, new Group(both));
        }
    }

    private static int sizeOfPair(List<Group> groups, int i) {
        return groups.get(i).stacks().size() + groups.get(i + 1).stacks().size();
    }

    /** Gives each group its chests, in the order given, or returns null if they run out. */
    private ItemStack[][] giveChests(List<Group> groups, ItemStack[][] now) {
        ItemStack[][] result = new ItemStack[now.length][];
        List<Integer> free = new ArrayList<>();
        for (int c = 0; c < now.length; c++) free.add(c);

        Group[] homes = findHomes(groups, now);
        for (Group group : groups) {
            List<Integer> chosen = chooseChests(group, free, homes, now);
            if (chosen == null) return null;
            chosen.sort(null);
            fill(group.stacks(), chosen, now, result);
        }
        for (int c : free) result[c] = empty(now[c].length);
        return result;
    }

    /** The group that each chest already belongs to, because more than half of what is in it is of that group. Null for a messy or empty one. */
    private Group[] findHomes(List<Group> groups, ItemStack[][] now) {
        Map<Category, Group> groupOf = new EnumMap<>(Category.class);
        for (Group group : groups) for (ItemStack stack : group.stacks()) groupOf.put(category(stack), group);

        Group[] homes = new Group[now.length];
        for (int c = 0; c < now.length; c++) {
            Map<Group, Integer> counts = new IdentityHashMap<>();
            int total = 0;
            for (ItemStack stack : now[c]) {
                if (stack.isEmpty()) continue;
                counts.merge(groupOf.get(category(stack)), 1, Integer::sum);
                total++;
            }
            for (Map.Entry<Group, Integer> entry : counts.entrySet()) if (entry.getValue() * 2 > total) homes[c] = entry.getKey();
        }
        return homes;
    }

    /** One chest that fits the whole group if there is one, otherwise the biggest ones. Its own chests come first, and those of other groups last. */
    private static List<Integer> chooseChests(Group group, List<Integer> free, Group[] homes, ItemStack[][] now) {
        Comparator<Integer> ownFirst = Comparator.comparingInt(c -> homes[c] == group ? 0 : homes[c] == null ? 1 : 2);
        Comparator<Integer> smallest = Comparator.comparingInt(c -> now[c].length);
        List<Integer> chosen = new ArrayList<>();
        for (int left = group.stacks().size(); left > 0; ) {
            int need = left;
            Integer best = free.stream().filter(c -> now[c].length >= need)
                .min(ownFirst.thenComparing(smallest).thenComparing(Comparator.naturalOrder())).orElse(null);
            if (best == null) best = free.stream().min(smallest.reversed().thenComparing(ownFirst).thenComparing(Comparator.naturalOrder())).orElse(null);
            if (best == null) return null;
            free.remove(best);
            chosen.add(best);
            left -= now[best].length;
        }
        return chosen;
    }

    /** Spreads sorted stacks over chests, cutting between categories if there is room for that, else between sections, else between items. */
    private void fill(List<ItemStack> stacks, List<Integer> chests, ItemStack[][] now, ItemStack[][] result) {
        List<Function<ItemStack, Object>> cuts = List.of(this::category, this::section, ItemStack::getItem, stack -> stack);
        for (Function<ItemStack, Object> cut : cuts) {
            List<List<ItemStack>> parts = spread(split(stacks, cut), chests, now);
            if (parts == null) continue;
            for (int i = 0; i < chests.size(); i++) result[chests.get(i)] = layOut(parts.get(i), now[chests.get(i)].length);
            return;
        }
        throw new IllegalStateException("These chests are too small");
    }

    private static List<List<ItemStack>> spread(List<List<ItemStack>> blocks, List<Integer> chests, ItemStack[][] now) {
        List<List<ItemStack>> parts = new ArrayList<>();
        for (int i = 0; i < chests.size(); i++) parts.add(new ArrayList<>());
        int at = 0;
        for (List<ItemStack> block : blocks) {
            int room = now[chests.get(at)].length - parts.get(at).size();
            boolean fitsInNext = at + 1 < chests.size() && block.size() <= now[chests.get(at + 1)].length;
            if (block.size() > room && fitsInNext) at++;
            for (ItemStack stack : block) {
                if (parts.get(at).size() == now[chests.get(at)].length && ++at == chests.size()) return null;
                parts.get(at).add(stack);
            }
        }
        return parts;
    }

    /** Starts each section on its own row if they fit, else each category, else leaves no gaps. */
    private ItemStack[] layOut(List<ItemStack> stacks, int size) {
        for (Function<ItemStack, Object> cut : List.<Function<ItemStack, Object>>of(this::section, this::category)) {
            List<List<ItemStack>> blocks = split(stacks, cut);
            if (blocks.stream().mapToInt(block -> (block.size() + ROW - 1) / ROW).sum() * ROW > size) continue;
            ItemStack[] slots = empty(size);
            int slot = 0;
            for (List<ItemStack> block : blocks) {
                for (ItemStack stack : block) slots[slot++] = stack;
                slot = (slot + ROW - 1) / ROW * ROW;
            }
            return slots;
        }
        ItemStack[] slots = empty(size);
        for (int i = 0; i < stacks.size(); i++) slots[i] = stacks.get(i);
        return slots;
    }

    private static List<List<ItemStack>> split(List<ItemStack> stacks, Function<ItemStack, Object> cut) {
        List<List<ItemStack>> blocks = new ArrayList<>();
        Object last = null;
        for (ItemStack stack : stacks) {
            Object key = cut.apply(stack);
            if (blocks.isEmpty() || !key.equals(last)) blocks.add(new ArrayList<>());
            blocks.getLast().add(stack);
            last = key;
        }
        return blocks;
    }

    private Category category(ItemStack stack) {
        return order.place(stack).category();
    }

    private Object section(ItemStack stack) {
        return List.of(category(stack), order.place(stack).section());
    }

    /** Everything as full stacks plus a remainder, in order. Only identical items join. */
    private List<ItemStack> joinStacks(ItemStack[][] chests) {
        List<ItemStack> stacks = new ArrayList<>();
        count(chests).forEach((key, total) -> {
            int limit = key.stack().getMaxStackSize();
            for (int left = total; left > 0; left -= limit) stacks.add(key.stack().copyWithCount(Math.min(left, limit)));
        });
        stacks.sort(order);
        return stacks;
    }

    private static Map<ItemKey, Integer> count(ItemStack[][] chests) {
        Map<ItemKey, Integer> totals = new LinkedHashMap<>();
        for (ItemStack[] chest : chests) {
            for (ItemStack stack : chest) if (!stack.isEmpty()) totals.merge(new ItemKey(stack), stack.getCount(), Integer::sum);
        }
        return totals;
    }

    private static boolean same(ItemStack[][] a, ItemStack[][] b) {
        for (int c = 0; c < a.length; c++) {
            if (!Arrays.equals(a[c], b[c], SAME)) return false;
        }
        return true;
    }

    private static ItemStack[] empty(int size) {
        ItemStack[] slots = new ItemStack[size];
        Arrays.fill(slots, ItemStack.EMPTY);
        return slots;
    }
}
