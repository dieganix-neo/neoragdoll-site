package uk.co.neoragdoll.map.mixin;

import net.minecraft.core.BlockPos;
import net.minecraft.server.level.ServerLevel;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import uk.co.neoragdoll.map.NeoMap;

/** Sees the cracks in a block that someone is breaking. */
@Mixin(ServerLevel.class)
public class ServerLevelMixin {
    @Inject(method = "destroyBlockProgress", at = @At("HEAD"))
    private void neoMapCracks(int breaker, BlockPos pos, int stage, CallbackInfo info) {
        NeoMap.cracks((ServerLevel) (Object) this, breaker, pos.getX(), pos.getY(), pos.getZ(), stage);
    }
}
