import net.minecraft.world.level.biome.*;
import net.minecraft.world.level.levelgen.*;
import net.minecraft.world.level.levelgen.densityfunction.SamplerContext;
import net.minecraft.core.registries.Registries;
import net.minecraft.core.*;
import java.io.*;

// Prints the real 26.4 biome at a grid of 1:4 biome coordinates: seed qx0 qz0 n step qy
public class Verify {
    public static void main(String[] a) throws Exception {
        net.minecraft.SharedConstants.tryDetectVersion();
        net.minecraft.server.Bootstrap.bootStrap();
        long seed = Long.parseLong(a[0]);
        int x0 = Integer.parseInt(a[1]), z0 = Integer.parseInt(a[2]), n = Integer.parseInt(a[3]), step = Integer.parseInt(a[4]), qy = Integer.parseInt(a[5]);
        String dim = a.length > 6 ? a[6] : "overworld";
        HolderLookup.Provider lookup = net.minecraft.data.registries.VanillaRegistries.createWorldLookup();
        ResourceKeyHolder k = new ResourceKeyHolder(dim);
        NoiseGeneratorSettings settings = lookup.lookupOrThrow(Registries.NOISE_SETTINGS).getOrThrow(k.noise).value();
        RandomState rs = RandomState.createForTesting(lookup.lookupOrThrow(Registries.NOISE), seed, settings);
        Climate.Sampler sampler = rs.createClimateSampler(SamplerContext.EMPTY_UNCACHED);
        MultiNoiseBiomeSource src = MultiNoiseBiomeSource.createFromPreset(lookup.lookupOrThrow(Registries.MULTI_NOISE_BIOME_SOURCE_PARAMETER_LIST).getOrThrow(k.preset));
        PrintWriter out = new PrintWriter(new BufferedWriter(new OutputStreamWriter(System.out)));
        for (int j = 0; j < n; j++) for (int i = 0; i < n; i++) {
            int qx = x0 + i * step, qz = z0 + j * step;
            Climate.TargetPoint tp = sampler.sample(qx, qy, qz);
            Holder<Biome> b = src.getNoiseBiome(tp);
            out.println(qx + " " + qz + " " + b.unwrapKey().get().identifier().getPath() + " " + tp.temperature() + " " + tp.humidity() + " " + tp.continentalness() + " " + tp.erosion() + " " + tp.depth() + " " + tp.weirdness());
        }
        out.flush();
    }
    static class ResourceKeyHolder {
        net.minecraft.resources.ResourceKey<NoiseGeneratorSettings> noise;
        net.minecraft.resources.ResourceKey<MultiNoiseBiomeSourceParameterList> preset;
        ResourceKeyHolder(String d) {
            if (d.equals("nether")) { noise = NoiseGeneratorSettings.NETHER; preset = MultiNoiseBiomeSourceParameterLists.NETHER; }
            else { noise = NoiseGeneratorSettings.OVERWORLD; preset = MultiNoiseBiomeSourceParameterLists.OVERWORLD; }
        }
    }
}
