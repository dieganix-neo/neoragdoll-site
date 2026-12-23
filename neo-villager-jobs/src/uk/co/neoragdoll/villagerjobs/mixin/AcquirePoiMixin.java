package uk.co.neoragdoll.villagerjobs.mixin;

import it.unimi.dsi.fastutil.longs.Long2ObjectMap;
import java.util.Optional;
import java.util.function.BiPredicate;
import java.util.function.Predicate;
import net.minecraft.core.BlockPos;
import net.minecraft.core.GlobalPos;
import net.minecraft.core.Holder;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.entity.ai.behavior.AcquirePoi;
import net.minecraft.world.entity.ai.behavior.declarative.MemoryAccessor;
import net.minecraft.world.entity.ai.memory.MemoryModuleType;
import net.minecraft.world.entity.ai.village.poi.PoiType;
import org.apache.commons.lang3.mutable.MutableLong;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Constant;
import org.spongepowered.asm.mixin.injection.ModifyConstant;
import org.spongepowered.asm.mixin.injection.ModifyVariable;
import uk.co.neoragdoll.villagerjobs.JobSearch;
import uk.co.neoragdoll.villagerjobs.JobRadius;

/** Limits how far a villager looks for a free job block. */
@Mixin(AcquirePoi.class)
public class AcquirePoiMixin {
    @ModifyVariable(
            method = "create(Ljava/util/function/Predicate;Lnet/minecraft/world/entity/ai/memory/MemoryModuleType;Lnet/minecraft/world/entity/ai/memory/MemoryModuleType;ZLjava/util/Optional;Ljava/util/function/BiPredicate;)Lnet/minecraft/world/entity/ai/behavior/BehaviorControl;",
            at = @At("HEAD"), argsOnly = true, ordinal = 0)
    private static Predicate<Holder<PoiType>> markJobSearch(Predicate<Holder<PoiType>> wanted, Predicate<Holder<PoiType>> same,
            MemoryModuleType<GlobalPos> mustBeEmpty, MemoryModuleType<GlobalPos> found) {
        return found == MemoryModuleType.POTENTIAL_JOB_SITE ? new JobSearch(wanted) : wanted;
    }

    // The search itself. 48 is the normal range.
    @ModifyConstant(method = "lambda$create$3", constant = @Constant(intValue = JobRadius.NORMAL))
    private static int radius(int normal, boolean adultsOnly, MutableLong next, Long2ObjectMap<?> retries, Predicate<Holder<PoiType>> wanted,
            BiPredicate<ServerLevel, BlockPos> valid, MemoryAccessor<?, ?> memory, Optional<Byte> event, ServerLevel level) {
        return wanted instanceof JobSearch ? level.getGameRules().get(JobRadius.rule) : normal;
    }
}
