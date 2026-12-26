package uk.co.neoragdoll.map.mixin;

import net.minecraft.core.BlockPos;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.chunk.LevelChunk;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
import uk.co.neoragdoll.map.NeoMap;

/** Notes which parts of the map are out of date. */
@Mixin(LevelChunk.class)
public class LevelChunkMixin {
    @Inject(method = "setBlockState", at = @At("RETURN"))
    private void neoMapChanged(BlockPos pos, BlockState state, int flags, CallbackInfoReturnable<BlockState> result) {
        if (result.getReturnValue() != null && ((LevelChunk) (Object) this).getLevel() instanceof ServerLevel level)
            NeoMap.blockChanged(level, pos.getX(), pos.getY(), pos.getZ());
    }
}
