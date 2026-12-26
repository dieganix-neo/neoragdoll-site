package uk.co.neoragdoll.map;

import java.util.Optional;
import net.minecraft.core.Holder;
import net.minecraft.core.SectionPos;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.server.level.ChunkMap;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.world.level.LightLayer;
import net.minecraft.world.level.biome.Biome;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.chunk.DataLayer;
import net.minecraft.world.level.chunk.LevelChunk;
import net.minecraft.world.level.chunk.LevelChunkSection;
import net.minecraft.world.level.chunk.PalettedContainerFactory;
import net.minecraft.world.level.chunk.status.ChunkStatus;
import net.minecraft.world.level.chunk.storage.SerializableChunkData;

/** A frozen copy of one chunk's blocks, biomes and light, safe to read away from the server thread. */
final class ChunkView {
    private static final BlockState AIR = Blocks.AIR.defaultBlockState();

    final int minY, sections;
    private final LevelChunkSection[] blocks;   // null where there is only air
    private final DataLayer[] sky, glow;
    /** Which section's sky light counts for a section that has none of its own, -1 for open sky. */
    private final int[] skyFrom;

    private ChunkView(ServerLevel level) {
        minY = level.getMinY();
        sections = level.getSectionsCount();
        blocks = new LevelChunkSection[sections];
        sky = new DataLayer[sections];
        glow = new DataLayer[sections];
        skyFrom = new int[sections];
    }

    /** Server thread only. Null if the chunk isn't loaded. */
    static ChunkView live(ServerLevel level, int x, int z) {
        LevelChunk chunk = level.getChunkSource().getChunkNow(x, z);
        if (chunk == null) return null;
        ChunkView v = new ChunkView(level);
        var skyLight = level.getLightEngine().getLayerListener(LightLayer.SKY);
        var blockLight = level.getLightEngine().getLayerListener(LightLayer.BLOCK);
        LevelChunkSection[] from = chunk.getSections();
        for (int i = 0; i < v.sections; i++) {
            if (!from[i].hasOnlyAir()) v.blocks[i] = from[i].copy();
            SectionPos pos = SectionPos.of(x, (v.minY >> 4) + i, z);
            v.sky[i] = copy(skyLight.getDataLayerData(pos));
            v.glow[i] = copy(blockLight.getDataLayerData(pos));
        }
        v.findSky();
        return v;
    }

    /** From the save files. Null if the chunk was never finished. */
    static ChunkView saved(ServerLevel level, PalettedContainerFactory factory, int x, int z) throws Exception {
        ChunkMap storage = level.getChunkSource().chunkMap;
        Optional<CompoundTag> found = storage.read(new ChunkPos(x, z)).get();
        if (found.isEmpty() || SerializableChunkData.getChunkStatusFromTag(found.get()) != ChunkStatus.FULL) return null;
        SerializableChunkData data = SerializableChunkData.parse(level, factory, storage.upgradeChunkTag(found.get(), -1));
        if (data == null) return null;
        ChunkView v = new ChunkView(level);
        for (var s : data.sectionData()) {
            int i = s.y() - (v.minY >> 4);
            if (i < 0 || i >= v.sections) continue;
            if (s.chunkSection() != null && !s.chunkSection().hasOnlyAir()) v.blocks[i] = s.chunkSection();
            v.sky[i] = s.skyLight();
            v.glow[i] = s.blockLight();
        }
        v.findSky();
        return v;
    }

    private static DataLayer copy(DataLayer layer) {
        return layer == null ? null : layer.copy();
    }

    private void findSky() {
        for (int i = sections - 1, from = -1; i >= 0; i--) {
            if (sky[i] != null) from = i;
            skyFrom[i] = from;
        }
    }

    BlockState state(int x, int y, int z) {
        int i = (y - minY) >> 4;
        if (y < minY || i >= sections || blocks[i] == null) return AIR;
        return blocks[i].getBlockState(x & 15, y & 15, z & 15);
    }

    boolean empty(int section) {
        return blocks[section] == null;
    }

    int skyLight(int x, int y, int z) {
        int i = (y - minY) >> 4;
        if (y < minY) return 0;
        if (i >= sections || skyFrom[i] < 0) return 15;
        return sky[skyFrom[i]].get(x & 15, skyFrom[i] == i ? y & 15 : 0, z & 15);
    }

    int blockLight(int x, int y, int z) {
        int i = (y - minY) >> 4;
        return y < minY || i >= sections || glow[i] == null ? 0 : glow[i].get(x & 15, y & 15, z & 15);
    }

    /** True if no sky light at all reaches this section. */
    boolean dark(int section) {
        int from = skyFrom[section];
        return from == section && sky[section].isDefinitelyFilledWith(0);
    }

    Holder<Biome> biome(int x, int y, int z) {
        int i = Math.clamp((y - minY) >> 4, 0, sections - 1);
        for (int d = 0; d < sections; d++) {   // an all-air section was dropped, its neighbours know the biome
            if (i - d >= 0 && blocks[i - d] != null) return blocks[i - d].getBiome((x & 15) >> 2, d == 0 ? (y & 15) >> 2 : 3, (z & 15) >> 2);
            if (i + d < sections && blocks[i + d] != null) return blocks[i + d].getBiome((x & 15) >> 2, 0, (z & 15) >> 2);
        }
        return null;
    }
}
