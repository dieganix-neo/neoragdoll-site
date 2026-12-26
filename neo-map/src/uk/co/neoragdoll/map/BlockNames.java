package uk.co.neoragdoll.map;

import java.util.IdentityHashMap;
import java.util.Map;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Holder;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.world.level.EmptyBlockGetter;
import net.minecraft.world.level.biome.Biome;
import net.minecraft.world.level.block.LeavesBlock;
import net.minecraft.world.level.block.LiquidBlock;
import net.minecraft.world.level.block.SnowLayerBlock;
import net.minecraft.world.level.block.state.BlockState;

/** What the map needs to know about each block state, worked out once. */
final class BlockNames {
    record Info(String name, boolean shown, boolean leaves, boolean solid, boolean ground, String fluid, int fluidLevel) {}

    private final Map<BlockState, Info> infos = new IdentityHashMap<>();
    private final Map<Holder<Biome>, String> biomes = new IdentityHashMap<>();

    Info of(BlockState state) {
        Info info = infos.get(state);
        if (info == null) infos.put(state, info = work(state));
        return info;
    }

    private static Info work(BlockState state) {
        String block = BuiltInRegistries.BLOCK.getKey(state.getBlock()).toString();
        if (block.startsWith("minecraft:")) block = block.substring(10);
        String all = state.toString();
        int bracket = all.indexOf('[');
        String name = bracket < 0 ? block : block + all.substring(bracket);

        var fluidState = state.getFluidState();
        String fluid = fluidState.isEmpty() ? null
            : BuiltInRegistries.FLUID.getKey(fluidState.getType()).getPath().contains("lava") ? "~lava" : "~water";
        boolean liquid = state.getBlock() instanceof LiquidBlock;
        boolean shown = !state.isAir() && !liquid && switch (block) {
            case "light", "barrier", "structure_void", "moving_piston", "bubble_column" -> false;
            default -> true;
        };
        boolean leaves = state.getBlock() instanceof LeavesBlock;
        // What the land is made of, seen from far away: not grass, flowers or torches.
        boolean ground = shown && (leaves || state.getBlock() instanceof SnowLayerBlock
            || !state.getCollisionShape(EmptyBlockGetter.INSTANCE, BlockPos.ZERO).isEmpty());
        return new Info(name, shown, leaves, state.isSolidRender(), ground, fluid, fluid == null ? 0 : fluidState.getAmount());
    }

    String of(Holder<Biome> biome) {
        if (biome == null) return "plains";
        return biomes.computeIfAbsent(biome, b -> {
            String name = b.getRegisteredName();
            return name.startsWith("minecraft:") ? name.substring(10) : name;
        });
    }
}
