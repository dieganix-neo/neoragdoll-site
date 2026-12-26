package uk.co.neoragdoll.map;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import net.minecraft.core.BlockPos;
import net.minecraft.core.component.DataComponents;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.tags.FluidTags;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.enchantment.Enchantment;
import net.minecraft.world.item.enchantment.ItemEnchantments;
import net.minecraft.world.level.ClipContext;
import net.minecraft.world.level.LightLayer;
import net.minecraft.world.phys.HitResult;
import net.minecraft.world.phys.Vec3;

/** What it takes to look through someone's eyes, or over their shoulder, and into their pockets. Server thread, and only for looking. */
final class Closely {
    /** How far behind someone the camera can be. */
    private static final double BEHIND = 12;

    /** [x, y, z, how high the eyes are, direction, up or down, room behind for a camera, light (sky * 16 + torches), 1 under water] */
    static String eyes(ServerPlayer p) {
        ServerLevel level = p.level();
        Vec3 eye = p.getEyePosition(), back = p.getLookAngle().scale(-1);
        double room = BEHIND;
        // The camera is not a point: like in the game, look from the corners of a little box
        for (int i = 0; i < 8; i++) {
            Vec3 from = eye.add((i & 1) * 0.2 - 0.1, (i >> 1 & 1) * 0.2 - 0.1, (i >> 2 & 1) * 0.2 - 0.1);
            HitResult hit = level.clip(new ClipContext(from, from.add(back.scale(BEHIND)), ClipContext.Block.VISUAL, ClipContext.Fluid.NONE, p));
            if (hit.getType() != HitResult.Type.MISS) room = Math.min(room, hit.getLocation().distanceTo(eye));
        }
        BlockPos at = BlockPos.containing(eye);
        int light = level.getBrightness(LightLayer.SKY, at) << 4 | level.getBrightness(LightLayer.BLOCK, at);
        StringBuilder out = new StringBuilder("[");
        for (double n : new double[] {p.getX(), p.getY(), p.getZ(), eye.y - p.getY(), p.getYRot() % 360, p.getXRot(), room}) out.append(Math.round(n * 100) / 100.0).append(',');
        return out.append(light).append(',').append(p.isEyeInFluid(FluidTags.WATER) ? 1 : 0).append(']').toString();
    }

    /** Everything someone carries. items: place (0 to 8 hotbar, 9 to 35 the rest, head chest legs feet off) -> item */
    static String bag(ServerPlayer p) {
        JsonObject o = new JsonObject(), items = new JsonObject();
        o.addProperty("id", p.getId());
        o.addProperty("slot", p.getInventory().getSelectedSlot());
        o.addProperty("hp", Math.ceil(p.getHealth()));
        o.addProperty("most", Math.ceil(p.getMaxHealth()));
        o.addProperty("extra", Math.ceil(p.getAbsorptionAmount()));
        o.addProperty("armor", p.getArmorValue());
        o.addProperty("food", p.getFoodData().getFoodLevel());
        o.addProperty("level", p.experienceLevel);
        o.addProperty("xp", Math.round(p.experienceProgress * 100) / 100.0);
        o.addProperty("air", Math.max(0, Math.round(10f * p.getAirSupply() / p.getMaxAirSupply())));
        o.addProperty("mode", p.gameMode().getName());
        for (int i = 0; i < 36; i++) add(items, String.valueOf(i), p.getInventory().getItem(i));
        for (EquipmentSlot slot : new EquipmentSlot[] {EquipmentSlot.HEAD, EquipmentSlot.CHEST, EquipmentSlot.LEGS, EquipmentSlot.FEET, EquipmentSlot.OFFHAND})
            add(items, slot == EquipmentSlot.OFFHAND ? "off" : slot.getName(), p.getItemBySlot(slot));
        o.add("items", items);
        return o.toString();
    }

    private static void add(JsonObject to, String place, ItemStack stack) {
        if (stack.isEmpty()) return;
        JsonObject o = LiveState.item(stack);
        if (stack.getCount() > 1) o.addProperty("n", stack.getCount());
        o.addProperty("name", stack.getHoverName().getString());
        if (stack.isDamageableItem()) {
            o.addProperty("left", stack.getMaxDamage() - stack.getDamageValue());
            o.addProperty("new", stack.getMaxDamage());
        }
        JsonArray magic = new JsonArray();
        for (var type : java.util.List.of(DataComponents.ENCHANTMENTS, DataComponents.STORED_ENCHANTMENTS))
            for (var e : stack.getOrDefault(type, ItemEnchantments.EMPTY).entrySet()) magic.add(Enchantment.getFullname(e.getKey(), e.getIntValue()).getString());
        if (!magic.isEmpty()) o.add("magic", magic);
        to.add(place, o);
    }

    private Closely() {}
}
