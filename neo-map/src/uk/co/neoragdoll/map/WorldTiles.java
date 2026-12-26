package uk.co.neoragdoll.map;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.PriorityBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.CRC32C;
import java.util.zip.GZIPInputStream;
import java.util.zip.GZIPOutputStream;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.world.level.chunk.PalettedContainerFactory;
import net.minecraft.world.level.dimension.DimensionType;
import net.minecraft.world.level.storage.LevelResource;

/**
 * Makes and keeps the pieces of the map. One slow-priority thread does all the work, one piece at a time,
 * and only pieces that someone is looking at are ever made.
 */
final class WorldTiles {
    private static final Pattern REGION_FILE = Pattern.compile("r\\.(-?\\d{1,6})\\.(-?\\d{1,6})\\.mca");
    private static final int MAX_WAITING = 400;
    private static final long REBUILD = LiveState.EVERY == 1 ? 1_000 : 3_000, REBUILD_MAX = LiveState.EVERY == 1 ? 8_000 : 15_000, REGION_REBUILD = LiveState.EVERY == 1 ? 10_000 : 30_000;
    /** Light needs a moment to spread after a block changed. */
    private static final long SETTLE = 250;

    /** One dimension. */
    static final class Dim {
        final ServerLevel level;
        final String name;
        final boolean sky;
        final int roof;
        final PalettedContainerFactory factory;
        private final Path regionFiles, cache;
        private final Map<Long, Piece> regions = new ConcurrentHashMap<>();
        /** Close-up pieces as seen from outside, and those with the dark caves too. */
        private final Close near = new Close(this, false), deep = new Close(this, true);
        private final Map<Long, Set<Integer>> changedChunks = new ConcurrentHashMap<>();
        private final Map<Long, Header> headers = new ConcurrentHashMap<>();
        private volatile long[] regionList = {};
        private volatile long listedAt, checkedAt;

        Dim(MinecraftServer server, ServerLevel level, Path cacheRoot) {
            this.level = level;
            name = level.dimension().identifier().getPath();
            sky = level.dimensionType().hasSkyLight() && !level.dimensionType().hasCeiling();
            roof = level.dimensionType().hasCeiling() ? 120 : 100_000;
            factory = PalettedContainerFactory.create(level.registryAccess());
            regionFiles = DimensionType.getStorageFolder(level.dimension(), server.getWorldPath(LevelResource.ROOT)).resolve("region");
            cache = cacheRoot.resolve(name);
        }
    }

    /** One of the two kinds of close-up pieces. */
    private static final class Close {
        final Dim dim;
        final boolean deep;
        final Map<Long, Piece> tiles = new ConcurrentHashMap<>();
        /** Pieces that changed, and since when. */
        final Map<Long, Long> changed = new ConcurrentHashMap<>();

        Close(Dim dim, boolean deep) {
            this.dim = dim;
            this.deep = deep;
        }

        Path file(long key) {
            return dim.cache.resolve(deep ? "deep" : "near").resolve(ChunkPos.getX(key) + "." + ChunkPos.getZ(key));
        }
    }

    enum Kind { NEAR, DEEP, FAR }

    /** What is known about one piece since the server started. */
    private static final class Piece {
        long crc;                // of what was sent last, 0 for nothing there
        boolean checked;         // compared with the world since the server started
        long builtAt, wait = REBUILD;
        volatile long asOf;      // the world as it was at this time is in it
        CompletableFuture<Void> job;
    }

    private record Header(long readAt, int[] times) {}

    record Change(long seq, Dim dim, Kind kind, int x, int z, long crc) {}

    private record Job(int priority, long order, Runnable work) implements Comparable<Job> {
        @Override
        public int compareTo(Job o) {
            return priority != o.priority ? Integer.compare(priority, o.priority) : Long.compare(order, o.order);
        }
    }

    final AtomicLong seq = new AtomicLong();
    private final MinecraftServer server;
    private final Map<ServerLevel, Dim> byLevel = new ConcurrentHashMap<>();
    private final Map<String, Dim> byName = new ConcurrentHashMap<>();
    private final ArrayDeque<Change> changes = new ArrayDeque<>();
    private final PriorityBlockingQueue<Job> queue = new PriorityBlockingQueue<>();
    private final AtomicLong order = new AtomicLong();
    private final BlockNames names = new BlockNames();
    private final Thread worker;
    private volatile boolean running = true;

    WorldTiles(MinecraftServer server, Path cache) {
        this.server = server;
        for (ServerLevel level : server.getAllLevels()) {
            Dim dim = new Dim(server, level, cache);
            byLevel.put(level, dim);
            byName.put(dim.name, dim);
        }
        worker = Thread.ofPlatform().name("neo-map").daemon(true).priority(Thread.MIN_PRIORITY).start(this::work);
    }

    void stop() {
        running = false;
        worker.interrupt();
    }

    Dim dim(String name) {
        return byName.get(name);
    }

    // ---------- what changed in the world ----------

    void blockChanged(ServerLevel level, int x, int z) {
        Dim d = byLevel.get(level);
        if (d == null) return;
        chunkChanged(d, x >> 4, z >> 4);
        int tx = x >> 6, tz = z >> 6;
        touch(d, ChunkPos.pack(tx, tz));
        // The piece next door shows the side of its own blocks here.
        if ((x & 63) == 0) touch(d, ChunkPos.pack(tx - 1, tz));
        else if ((x & 63) == 63) touch(d, ChunkPos.pack(tx + 1, tz));
        if ((z & 63) == 0) touch(d, ChunkPos.pack(tx, tz - 1));
        else if ((z & 63) == 63) touch(d, ChunkPos.pack(tx, tz + 1));
    }

    private static void touch(Dim d, long key) {
        long now = System.currentTimeMillis();
        d.near.changed.putIfAbsent(key, now);
        if (d.deep.tiles.containsKey(key)) d.deep.changed.putIfAbsent(key, now);
    }

    private static boolean due(Close d, long key, Piece p, long now) {
        Long since = d.changed.get(key);
        return since != null && now > since + SETTLE && now > p.builtAt + p.wait;
    }

    void chunkLoaded(ServerLevel level, int cx, int cz, boolean isNew) {
        Dim d = byLevel.get(level);
        if (d == null || !isNew) return;
        chunkChanged(d, cx, cz);
        for (int x = (cx - 1) >> 2; x <= (cx + 1) >> 2; x++)
            for (int z = (cz - 1) >> 2; z <= (cz + 1) >> 2; z++) touch(d, ChunkPos.pack(x, z));
    }

    private static void chunkChanged(Dim d, int cx, int cz) {
        d.changedChunks.computeIfAbsent(ChunkPos.pack(cx >> 5, cz >> 5), k -> ConcurrentHashMap.newKeySet()).add((cz & 31) * 32 + (cx & 31));
    }

    private void announce(Dim d, Kind kind, long key, long crc) {
        synchronized (changes) {
            changes.add(new Change(seq.incrementAndGet(), d, kind, ChunkPos.getX(key), ChunkPos.getZ(key), crc));
            if (changes.size() > 4000) changes.poll();
        }
    }

    /** Null if that is too long ago to know. */
    List<Change> since(long from) {
        synchronized (changes) {
            if (changes.size() >= 4000 && changes.peek().seq > from + 1) return null;
            List<Change> out = new ArrayList<>();
            for (var i = changes.descendingIterator(); i.hasNext(); ) {
                Change c = i.next();
                if (c.seq <= from) break;
                out.add(c);
            }
            return out;
        }
    }

    // ---------- what visitors ask for ----------

    /** A finished piece as gzip, or null if there is nothing there. */
    record Sent(long crc, long asOf, byte[] gzip) {}

    Sent tile(Dim dim, boolean deep, int x, int z) throws Exception {
        long key = ChunkPos.pack(x, z);
        if (!hasRegion(dim, x >> 3, z >> 3)) return null;
        Close d = deep && dim.sky ? dim.deep : dim.near;   // without a sky everything is in there anyway
        Piece p = d.tiles.computeIfAbsent(key, k -> new Piece());
        CompletableFuture<Void> job = null;
        synchronized (p) {
            boolean old = !p.checked || due(d, key, p, System.currentTimeMillis());
            if (old) job = tileJob(d, key, p, 0);
        }
        if (job != null) job.get(40, TimeUnit.SECONDS);
        long asOf = p.asOf;   // first: a piece made again meanwhile is only newer
        return p.crc == 0 ? null : send(d.file(key), asOf);
    }

    Sent region(Dim d, int x, int z) throws IOException {
        Path file = regionFile(d, ChunkPos.pack(x, z));
        return Files.exists(file) ? send(file, 0) : null;
    }

    private static Sent send(Path file, long asOf) throws IOException {
        ByteBuffer b;
        try {
            b = ByteBuffer.wrap(Files.readAllBytes(file));
        } catch (NoSuchFileException e) {
            return null;
        }
        b.getLong();
        long crc = b.getLong();
        byte[] gzip = new byte[b.remaining()];
        b.get(gzip);
        return new Sent(crc, asOf, gzip);
    }

    /** Someone is looking here: bring what they see up to date, the nearest first. */
    void watch(Dim d, int x, int z, int radius) {
        watch(d.near, x, z, radius);
        watchRegions(d, x, z);
    }

    /** Someone looks through the eyes of a player here. */
    void watchDeep(Dim d, int x, int z) {
        if (d.sky) watch(d.deep, x, z, 128);
    }

    private void watch(Close d, int x, int z, int radius) {
        long now = System.currentTimeMillis();
        for (long key : d.changed.keySet()) {
            int dx = ChunkPos.getX(key) * 64 + 32 - x, dz = ChunkPos.getZ(key) * 64 + 32 - z;
            Piece p = d.tiles.get(key);
            if (p == null || Math.abs(dx) > radius || Math.abs(dz) > radius) continue;
            synchronized (p) {
                if (due(d, key, p, now) && queue.size() < MAX_WAITING) tileJob(d, key, p, 1);
            }
        }
    }

    private void watchRegions(Dim d, int x, int z) {
        long now = System.currentTimeMillis();
        synchronized (d) {
            if (now < d.checkedAt + 5_000) return;
            d.checkedAt = now;
        }
        List<Long> near = new ArrayList<>();
        for (long key : regions(d)) near.add(key);
        near.sort((a, b) -> Long.compare(away(a, x, z), away(b, x, z)));
        for (long key : near) {
            Piece p = d.regions.computeIfAbsent(key, k -> new Piece());
            synchronized (p) {
                if (p.job != null || p.checked && (now < p.builtAt + REGION_REBUILD || !d.changedChunks.containsKey(key))) continue;
                p.job = new CompletableFuture<>();
                add(3, () -> startRegion(d, key, p));
            }
        }
    }

    private static long away(long region, int x, int z) {
        long dx = ChunkPos.getX(region) * 512L + 256 - x, dz = ChunkPos.getZ(region) * 512L + 256 - z;
        return dx * dx + dz * dz;
    }

    long[] regions(Dim d) {
        long now = System.currentTimeMillis();
        if (now < d.listedAt + 5_000) return d.regionList;
        d.listedAt = now;
        List<Long> found = new ArrayList<>();
        try (var files = Files.newDirectoryStream(d.regionFiles)) {
            for (Path f : files) {
                Matcher m = REGION_FILE.matcher(f.getFileName().toString());
                if (m.matches() && Files.size(f) > 8192) found.add(ChunkPos.pack(Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2))));
            }
        } catch (IOException e) {
            // no such folder: nobody has been in this dimension yet
        }
        return d.regionList = found.stream().mapToLong(Long::longValue).toArray();
    }

    private boolean hasRegion(Dim d, int x, int z) {
        long key = ChunkPos.pack(x, z);
        for (long r : regions(d)) if (r == key) return true;
        return false;
    }

    // ---------- the worker ----------

    private void add(int priority, Runnable work) {
        queue.add(new Job(priority, order.getAndIncrement(), work));
    }

    private void work() {
        while (running) {
            try {
                queue.take().work.run();
            } catch (InterruptedException e) {
                return;
            } catch (Throwable e) {
                if (running) NeoMap.LOG.warn("A piece of the map could not be made", e);
            }
        }
    }

    private CompletableFuture<Void> tileJob(Close d, long key, Piece p, int priority) {
        if (p.job != null && !p.job.isDone()) return p.job;
        if (queue.size() >= MAX_WAITING) throw new IllegalStateException("busy");
        CompletableFuture<Void> job = p.job = new CompletableFuture<>();
        add(priority, () -> {
            try {
                makeTile(d, key, p);
                job.complete(null);
            } catch (Throwable e) {
                job.completeExceptionally(e);
                if (running) NeoMap.LOG.warn("A piece of the map could not be made", e);
            }
        });
        return job;
    }

    private void makeTile(Close c, long key, Piece p) throws Exception {
        Dim d = c.dim;
        int tx = ChunkPos.getX(key), tz = ChunkPos.getZ(key);
        Path file = c.file(key);
        boolean changed = c.changed.remove(key) != null;
        long asOf = System.currentTimeMillis();   // before the blocks are copied
        long saved = savedAt(d, tx, tz);
        if (!changed && !p.checked && Files.exists(file)) {   // made in an earlier run, and the world is still the same
            ByteBuffer head = head(file);
            if (head.getLong() == saved) {
                p.crc = head.getLong();
                p.asOf = asOf;
                p.checked = true;
                return;
            }
        }
        int side = TileBuilder.CHUNKS + 2;
        ChunkView[] chunks = new ChunkView[side * side];
        List<int[]> wanted = new ArrayList<>();
        for (int z = 0; z < side; z++) for (int x = 0; x < side; x++) {
            boolean corner = (x == 0 || x == side - 1) && (z == 0 || z == side - 1);
            if (!corner) wanted.add(new int[] {tx * 4 + x - 1, tz * 4 + z - 1, z * side + x});
        }
        views(d, wanted, chunks);
        byte[] data = new TileBuilder(names, chunks, d.sky, d.roof, c.deep).build();
        long crc = data == null ? 0 : crc(data);
        boolean first = !p.checked;
        if (crc != p.crc || first) {
            if (data == null) Files.deleteIfExists(file);
            else write(file, saved, crc, data);
        }
        long now = System.currentTimeMillis();
        // Something that never stops changing, such as a redstone clock, is looked at less and less often.
        p.wait = now - p.builtAt < p.wait * 3 ? Math.min(REBUILD_MAX, p.wait * 3 / 2) : REBUILD;
        p.builtAt = now;
        p.asOf = asOf;
        p.checked = true;
        if (crc != p.crc) {
            p.crc = crc;
            if (!first) announce(d, c.deep ? Kind.DEEP : Kind.NEAR, key, crc);
        }
    }

    private void startRegion(Dim d, long key, Piece p) {
        try {
            RegionData r = new RegionData();
            Path file = regionFile(d, key);
            if (Files.exists(file)) {
                try (var in = new GZIPInputStream(new ByteArrayInputStream(send(file, 0).gzip))) {
                    r = RegionData.read(in.readAllBytes());
                    p.crc = head(file).getLong(8);
                } catch (Exception e) {
                    NeoMap.LOG.warn("Making {} again, it was damaged", file);
                    r = new RegionData();
                }
            }
            Set<Integer> changed = d.changedChunks.remove(key);
            Set<Integer> todo = new HashSet<>(changed == null ? Set.of() : changed);
            int[] saved = header(d, ChunkPos.getX(key), ChunkPos.getZ(key), true);
            if (!p.checked) for (int i = 0; i < 1024; i++) if (r.savedAt[i] != saved[i]) todo.add(i);
            stepRegion(d, key, p, r, saved, new ArrayDeque<>(todo.stream().sorted().toList()));
        } catch (Throwable e) {
            p.job = null;
            throw new RuntimeException(e);
        }
    }

    /** A few chunks at a time, so that a visitor's close-up never waits for this and the game never notices. */
    private void stepRegion(Dim d, long key, Piece p, RegionData r, int[] saved, ArrayDeque<Integer> todo) {
        try {
            if (server.getAverageTickTimeNanos() > 40_000_000L) Thread.sleep(500);
            List<int[]> wanted = new ArrayList<>();
            for (int i = 0; i < 16 && !todo.isEmpty(); i++) {
                int c = todo.poll();
                wanted.add(new int[] {ChunkPos.getX(key) * 32 + (c & 31), ChunkPos.getZ(key) * 32 + (c >> 5), i, c});
            }
            ChunkView[] views = new ChunkView[16];
            views(d, wanted, views);
            for (int[] w : wanted) {
                r.set(names, w[3], views[w[2]], d.sky, d.roof);
                r.savedAt[w[3]] = saved[w[3]];
            }
            if (!todo.isEmpty()) {
                add(3, () -> stepRegion(d, key, p, r, saved, todo));
                return;
            }
            byte[] data = r.write();
            long crc = crc(data);
            if (crc != p.crc) {
                write(regionFile(d, key), 0, crc, data);
                p.crc = crc;
                announce(d, Kind.FAR, key, crc);
            }
            p.checked = true;
            p.builtAt = System.currentTimeMillis();
            p.job = null;
        } catch (Throwable e) {
            p.job = null;
            throw new RuntimeException(e);
        }
    }

    /** Fills in chunks: copied from the running game where loaded, otherwise read from the save files.
     *  Each wanted entry is chunk x, chunk z, place in the result. */
    private void views(Dim d, List<int[]> wanted, ChunkView[] result) throws Exception {
        if (wanted.isEmpty()) return;
        CompletableFuture<Void> copied = new CompletableFuture<>();
        server.execute(() -> {
            try {
                for (int[] w : wanted) result[w[2]] = ChunkView.live(d.level, w[0], w[1]);
                copied.complete(null);
            } catch (Throwable e) {
                copied.completeExceptionally(e);
            }
        });
        copied.get(30, TimeUnit.SECONDS);
        for (int[] w : wanted) {
            if (result[w[2]] != null || header(d, w[0] >> 5, w[1] >> 5, false)[(w[1] & 31) * 32 + (w[0] & 31)] == 0) continue;
            try {
                result[w[2]] = ChunkView.saved(d.level, d.factory, w[0], w[1]);
            } catch (InterruptedException e) {
                throw e;
            } catch (Exception e) {
                NeoMap.LOG.warn("Chunk {} {} in {} could not be read: {}", w[0], w[1], d.name, e.toString());
            }
        }
    }

    // ---------- files ----------

    /** When each chunk of a region file was last saved, 0 for chunks that aren't there. */
    private static int[] header(Dim d, int rx, int rz, boolean now) throws IOException {
        long key = ChunkPos.pack(rx, rz), time = System.currentTimeMillis();
        Header h = d.headers.get(key);
        if (h != null && !now && time < h.readAt + 3_000) return h.times;
        int[] times = new int[1024];
        Path file = d.regionFiles.resolve("r." + rx + "." + rz + ".mca");
        if (Files.exists(file)) try (RandomAccessFile in = new RandomAccessFile(file.toFile(), "r")) {
            if (in.length() >= 8192) {
                byte[] b = new byte[8192];
                in.readFully(b);
                ByteBuffer buffer = ByteBuffer.wrap(b);
                for (int i = 0; i < 1024; i++) times[i] = buffer.getInt(i * 4) == 0 ? 0 : Math.max(1, buffer.getInt(4096 + i * 4));
            }
        }
        d.headers.put(key, new Header(time, times));
        return times;
    }

    /** One number that changes when any chunk of this piece, or right next to it, is saved again. */
    private static long savedAt(Dim d, int tx, int tz) throws IOException {
        long hash = 1;
        for (int z = tz * 4 - 1; z <= tz * 4 + 4; z++) for (int x = tx * 4 - 1; x <= tx * 4 + 4; x++)
            hash = hash * 0x9E3779B97F4A7C15L + header(d, x >> 5, z >> 5, false)[(z & 31) * 32 + (x & 31)];
        return hash;
    }

    private static Path regionFile(Dim d, long key) {
        return d.cache.resolve("far").resolve(ChunkPos.getX(key) + "." + ChunkPos.getZ(key));
    }

    private static ByteBuffer head(Path file) throws IOException {
        try (var in = Files.newInputStream(file)) {
            return ByteBuffer.wrap(in.readNBytes(16));
        }
    }

    private static void write(Path file, long saved, long crc, byte[] data) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream(data.length / 3);
        out.writeBytes(ByteBuffer.allocate(16).putLong(saved).putLong(crc).array());
        try (GZIPOutputStream gz = new GZIPOutputStream(out, 8192)) {
            gz.write(data);
        }
        Files.createDirectories(file.getParent());
        Path part = file.resolveSibling(file.getFileName() + ".part");
        Files.write(part, out.toByteArray());
        Files.move(part, file, StandardCopyOption.REPLACE_EXISTING);
    }

    private static long crc(byte[] data) {
        CRC32C crc = new CRC32C();
        crc.update(data);
        return crc.getValue() + 1;   // never 0
    }
}
