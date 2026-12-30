package uk.co.neoragdoll.map;

import net.fabricmc.api.ModInitializer;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerChunkEvents;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerEntityEvents;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerLifecycleEvents;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerTickEvents;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.entity.Entity;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * The live world map at neoragdoll.co.uk/tools/world-map.
 * The website asks for pieces of the world and the visitor's device draws them, so all this does is
 * read chunks and send small lists of blocks. While nobody has the map open it does nothing at all.
 */
public final class NeoMap implements ModInitializer {
    static final Logger LOG = LoggerFactory.getLogger("neo-map");
    private static final int PORT = Integer.getInteger("neo.map.port", 25578);

    private static volatile WorldTiles tiles;
    private MapServer web;
    private static volatile LiveState live;
    /** Our own list of what is loaded. The game's list can shrink while it is being read, which crashed the server. */
    private static final Map<ServerLevel, Set<Entity>> ENTITIES = new ConcurrentHashMap<>();

    @Override
    public void onInitialize() {
        ServerEntityEvents.ENTITY_LOAD.register((entity, level) -> ENTITIES.computeIfAbsent(level, k -> ConcurrentHashMap.newKeySet()).add(entity));
        ServerEntityEvents.ENTITY_UNLOAD.register((entity, level) -> entities(level).remove(entity));
        ServerLifecycleEvents.SERVER_STOPPED.register(server -> ENTITIES.clear());
        ServerLifecycleEvents.SERVER_STARTED.register(server -> {
            // Next to the world, not in it: the PC and the Pi each keep their own, and backups skip it.
            tiles = new WorldTiles(server, FabricLoader.getInstance().getGameDir().resolve("neo-map-cache"));
            live = new LiveState(server, tiles);
            try {
                web = new MapServer(PORT, tiles, live);
                LOG.info("The live map answers on 127.0.0.1:{}.", PORT);
            } catch (Exception e) {
                LOG.error("The live map could not start", e);
            }
        });
        ServerLifecycleEvents.SERVER_STOPPING.register(server -> {
            if (web != null) web.stop();
            if (live != null) live.stop();
            if (tiles != null) tiles.stop();
            tiles = null;
            live = null;
        });
        ServerTickEvents.END_SERVER_TICK.register(server -> {
            LiveState l = live;
            if (l != null) l.ticked();
        });
        ServerChunkEvents.CHUNK_LOAD.register((level, chunk, isNew) -> {
            WorldTiles t = tiles;
            if (t != null) t.chunkLoaded(level, chunk.getPos().x(), chunk.getPos().z(), isNew);
        });
    }

    /** Every loaded entity of a world, safe to loop over whatever happens meanwhile. */
    static Set<Entity> entities(ServerLevel level) {
        Set<Entity> all = ENTITIES.get(level);
        return all == null ? Set.of() : all;
    }

    public static void blockChanged(ServerLevel level, int x, int y, int z) {
        WorldTiles t = tiles;
        if (t != null) t.blockChanged(level, x, z);
        LiveState l = live;
        if (l != null) l.blockChanged(level, x, y, z);
    }

    public static void cracks(ServerLevel level, int breaker, int x, int y, int z, int stage) {
        LiveState l = live;
        if (l != null) l.cracks(level, breaker, x, y, z, stage);
    }
}
