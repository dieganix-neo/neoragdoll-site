package uk.co.neoragdoll.villagerjobs.mixin;

import net.minecraft.core.BlockPos;
import net.minecraft.core.Holder;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.entity.ai.behavior.YieldJobSite;
import net.minecraft.world.entity.ai.village.poi.PoiType;
import net.minecraft.world.entity.npc.villager.Villager;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
import uk.co.neoragdoll.villagerjobs.JobRadius;

/** A villager can hand the job block it found to another one nearby. That one has to be in range of the block too. */
@Mixin(YieldJobSite.class)
public class YieldJobSiteMixin {
    @Inject(method = "nearbyWantsJobsite", at = @At("HEAD"), cancellable = true)
    private static void inRange(Holder<PoiType> type, Villager other, BlockPos job, CallbackInfoReturnable<Boolean> result) {
        int radius = ((ServerLevel) other.level()).getGameRules().get(JobRadius.rule);
        if (radius < JobRadius.NORMAL && job.distSqr(other.blockPosition()) > radius * radius) {
            result.setReturnValue(false);
        }
    }
}
