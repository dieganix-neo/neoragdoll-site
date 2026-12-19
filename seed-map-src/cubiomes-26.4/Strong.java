import net.minecraft.world.level.levelgen.*;
import net.minecraft.world.level.levelgen.structure.*;
import net.minecraft.world.level.levelgen.structure.placement.*;
import net.minecraft.world.level.levelgen.densityfunction.SamplerContext;
import net.minecraft.world.level.biome.*;
import net.minecraft.world.level.chunk.ChunkGeneratorStructureState;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.core.registries.Registries;
import net.minecraft.core.*;
public class Strong {
    public static void main(String[] a) throws Exception {
        net.minecraft.SharedConstants.tryDetectVersion();
        net.minecraft.server.Bootstrap.bootStrap();
        HolderLookup.Provider lookup = net.minecraft.data.registries.VanillaRegistries.createWorldLookup();
        NoiseGeneratorSettings s = lookup.lookupOrThrow(Registries.NOISE_SETTINGS).getOrThrow(NoiseGeneratorSettings.OVERWORLD).value();
        long seed = Long.parseLong(a[0]);
        RandomState rs = RandomState.createForTesting(lookup.lookupOrThrow(Registries.NOISE), seed, s);
        BlockPos sp = NoiseSpawnFinder.findSpawnPosition(s.spawnTarget(), rs.samplersWithContext(SamplerContext.builder().enableCaches().build()));
        ChunkPos origin = a.length > 1 ? new ChunkPos(0, 0) : ChunkPos.containing(sp);
        BiomeSource bs = MultiNoiseBiomeSource.createFromPreset(lookup.lookupOrThrow(Registries.MULTI_NOISE_BIOME_SOURCE_PARAMETER_LIST).getOrThrow(MultiNoiseBiomeSourceParameterLists.OVERWORLD));
        HolderLookup.RegistryLookup<StructureSet> sets = lookup.lookupOrThrow(Registries.STRUCTURE_SET);
        String[] names = "badlands bamboo_jungle birch_forest cherry_grove dark_forest desert dripstone_caves eroded_badlands flower_forest forest frozen_peaks grove ice_caves ice_spikes jagged_peaks jungle lush_caves meadow mushroom_fields old_growth_birch_forest old_growth_pine_taiga old_growth_spruce_taiga pale_garden plains savanna savanna_plateau snowy_plains snowy_slopes snowy_taiga sparse_jungle stony_peaks sulfur_caves sunflower_plains taiga windswept_forest windswept_gravelly_hills windswept_hills windswept_savanna wooded_badlands".split(" ");
        java.util.List<Holder<Biome>> hs = new java.util.ArrayList<>();
        var biomes = lookup.lookupOrThrow(Registries.BIOME);
        for (String n : names) hs.add(biomes.getOrThrow(net.minecraft.resources.ResourceKey.create(Registries.BIOME, net.minecraft.resources.Identifier.withDefaultNamespace(n))));
        ConcentricRingsStructurePlacement pl = new ConcentricRingsStructurePlacement(32, 3, 128, HolderSet.direct(hs));
        StructureSet set = new StructureSet(sets.getOrThrow(BuiltinStructureSets.STRONGHOLDS).value().structures(), pl);
        var ctor = ChunkGeneratorStructureState.class.getDeclaredConstructor(RandomState.class, BiomeSource.class, long.class, ChunkPos.class, long.class, java.util.List.class);
        ctor.setAccessible(true);
        ChunkGeneratorStructureState st = ctor.newInstance(rs, bs, seed, origin, seed, java.util.List.of());
        var gm = ChunkGeneratorStructureState.class.getDeclaredMethod("generateRingPositions", Holder.class, ConcentricRingsStructurePlacement.class);
        gm.setAccessible(true);
        java.util.List<ChunkPos> ring = ((java.util.concurrent.CompletableFuture<java.util.List<ChunkPos>>) gm.invoke(st, Holder.direct(set), pl)).join();
        int i = 0;
        for (ChunkPos c : ring) { if (i++ < 128) System.out.println("SH " + c.x() + " " + c.z()); }
        System.out.println("origin " + origin);
    }
}
