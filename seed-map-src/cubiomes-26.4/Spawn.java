import net.minecraft.world.level.levelgen.*;
import net.minecraft.world.level.levelgen.densityfunction.SamplerContext;
import net.minecraft.core.registries.Registries;
import net.minecraft.core.*;
public class Spawn {
    public static void main(String[] a) throws Exception {
        net.minecraft.SharedConstants.tryDetectVersion();
        net.minecraft.server.Bootstrap.bootStrap();
        HolderLookup.Provider lookup = net.minecraft.data.registries.VanillaRegistries.createWorldLookup();
        NoiseGeneratorSettings s = lookup.lookupOrThrow(Registries.NOISE_SETTINGS).getOrThrow(NoiseGeneratorSettings.OVERWORLD).value();
        for (String x : a) {
            long seed = Long.parseLong(x);
            RandomState rs = RandomState.createForTesting(lookup.lookupOrThrow(Registries.NOISE), seed, s);
            BlockPos p = NoiseSpawnFinder.findSpawnPosition(s.spawnTarget(), rs.samplersWithContext(SamplerContext.builder().enableCaches().build()));
            System.out.println("SPAWN " + seed + " " + p.getX() + " " + p.getZ());
        }
    }
}
