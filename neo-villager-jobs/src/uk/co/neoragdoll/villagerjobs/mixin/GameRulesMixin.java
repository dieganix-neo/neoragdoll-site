package uk.co.neoragdoll.villagerjobs.mixin;

import net.minecraft.world.level.gamerules.GameRule;
import net.minecraft.world.level.gamerules.GameRuleCategory;
import net.minecraft.world.level.gamerules.GameRules;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import uk.co.neoragdoll.villagerjobs.JobRadius;

/** Adds the rule together with Minecraft's own ones, so Fabric API never asks players to have this mod. */
@Mixin(GameRules.class)
public class GameRulesMixin {
    @Shadow
    private static GameRule<Integer> registerInteger(String name, GameRuleCategory category, int standard, int min, int max) {
        throw new AssertionError();
    }

    @Inject(method = "<clinit>", at = @At("TAIL"))
    private static void addJobRadius(CallbackInfo info) {
        JobRadius.rule = registerInteger("villager_job_radius", GameRuleCategory.MOBS, JobRadius.DEFAULT, 0, JobRadius.NORMAL);
    }
}
