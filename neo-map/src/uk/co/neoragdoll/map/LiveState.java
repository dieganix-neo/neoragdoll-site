package uk.co.neoragdoll.map;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.Base64;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import net.minecraft.core.Holder;
import net.minecraft.core.component.DataComponentType;
import net.minecraft.core.component.DataComponents;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.entity.HumanoidArm;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.Pose;
import net.minecraft.world.entity.animal.axolotl.Axolotl;
import net.minecraft.world.entity.animal.cow.MushroomCow;
import net.minecraft.world.entity.animal.equine.Horse;
import net.minecraft.world.entity.animal.equine.Llama;
import net.minecraft.world.entity.animal.fox.Fox;
import net.minecraft.world.entity.animal.golem.CopperGolem;
import net.minecraft.world.entity.animal.panda.Panda;
import net.minecraft.world.entity.animal.parrot.Parrot;
import net.minecraft.world.entity.animal.rabbit.Rabbit;
import net.minecraft.world.entity.animal.sheep.Sheep;
import net.minecraft.world.entity.decoration.Cushion;
import net.minecraft.world.entity.decoration.ItemFrame;
import net.minecraft.world.entity.item.FallingBlockEntity;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.entity.monster.Shulker;
import net.minecraft.world.entity.monster.cubemob.AbstractCubeMob;
import net.minecraft.world.entity.monster.zombie.ZombieVillager;
import net.minecraft.world.entity.npc.villager.Villager;
import net.minecraft.world.entity.npc.villager.VillagerData;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.item.ItemStack;

/**
 * Where every player and mob is and what they wear, hold and do, and which blocks change.
 * Looked at only while someone has the map open: every tick on a fast computer, less often on a Raspberry Pi.
 */
final class LiveState {
    private static final Set<String> HIDDEN = Set.of("marker", "interaction", "block_display", "item_display", "text_display",
        "area_effect_cloud", "lightning_bolt", "fishing_bobber", "experience_orb", "player", "leash_knot");
    private static final long IDLE = 6_000;
    /** Ticks between two looks. The Raspberry Pi has less to spare. */
    static final int EVERY = Math.clamp(Integer.getInteger("neo.map.every", System.getProperty("os.arch").equals("aarch64") ? 4 : 1), 1, 20);
    /** Mobs move less than players, so half as many looks do, as the game itself has it. */
    private static final int MOBS_EVERY = Math.max(EVERY, 2), SLOW = 20;
    private static final int MOST_VIEWERS = 60;

    // What someone is doing, as bits
    private static final int SNEAK = 1, SWING = 2, SWING_OFF = 4, HURT = 8, USE = 16, USE_OFF = 32, SWIM = 64, GLIDE = 128, RIDE = 256, ANGRY = 512, DEAD = 1024,
        SPIN = 2048, SLEEP = 4096;

    private static final class Seen {
        final int id;
        final String type;
        int x, y, z, body, head, look, flags;   // places in fiftieths of a block
        String more = "";
        long moved, changed;

        Seen(int id, String type) {
            this.id = id;
            this.type = type;
        }

        void look(Entity e, long seq) {
            int x = (int) Math.round(e.getX() * 50), y = (int) Math.round(e.getY() * 50), z = (int) Math.round(e.getZ() * 50);
            boolean sleeping = e instanceof LivingEntity l && l.getBedOrientation() != null;
            int body = sleeping ? turn(((LivingEntity) e).getBedOrientation().toYRot()) : turn(e instanceof LivingEntity l ? l.yBodyRot : e.getYRot());
            int head = sleeping ? body : turn(e.getYHeadRot()), look = Math.round(e.getXRot()), flags = flags(e);
            if (x == this.x && y == this.y && z == this.z && body == this.body && head == this.head && look == this.look && flags == this.flags) return;
            this.x = x;
            this.y = y;
            this.z = z;
            this.body = body;
            this.head = head;
            this.look = look;
            this.flags = flags;
            moved = seq;
        }

        boolean near(Viewer v) {
            return Math.abs(x / 50 - v.x) < v.r && Math.abs(z / 50 - v.z) < v.r;
        }

        /** [id, x, y, z, body direction, head direction, looking up or down, what it does] */
        void move(StringBuilder out) {
            out.append('[').append(id);
            place(out);
            out.append(',').append(look).append(',').append(flags).append(']');
        }

        /** [id, type, x, y, z, body direction, head direction, details] */
        void all(StringBuilder out) {
            out.append('[').append(id).append(",\"").append(type).append('"');
            place(out);
            if (!more.isEmpty()) out.append(',').append(more);
            out.append(']');
        }

        private void place(StringBuilder out) {
            for (int n : new int[] {x, y, z}) out.append(',').append(n / 50.0);
            out.append(',').append(body).append(',').append(head);
        }
    }

    private record Gone(long seq, String dim, int id) {}

    /** Something that happened to a block: a change ready to draw, or cracks. */
    private record Event(long seq, String dim, int x, int z, boolean crack, String text) {}

    /** One open map. Whatever it hasn't been told yet is worked out from these numbers, so a slow connection skips and never queues. */
    static final class Viewer {
        private static final AtomicInteger NEXT = new AtomicInteger((int) (System.nanoTime() & 0xffffff));
        final int id = NEXT.incrementAndGet();
        final WorldTiles.Dim dim;
        volatile int x, z, r;
        private long fast, slow, slowTick, tiles, sentAt;
        private boolean first = true;
        /** The player this one looks at closely, or 0. */
        volatile int watch;
        private String bag = "";

        Viewer(WorldTiles.Dim dim, int x, int z, int r) {
            this.dim = dim;
            look(x, z, r);
        }

        void look(int x, int z, int r) {
            this.x = x;
            this.z = z;
            this.r = Math.clamp(r, 32, 512);
        }
    }

    final String boot = Long.toString(System.currentTimeMillis(), 36);
    /** Skins of the players online now, by the name of the picture. */
    final Set<String> skins = ConcurrentHashMap.newKeySet();
    final Map<Integer, Viewer> viewers = new ConcurrentHashMap<>();

    private final MinecraftServer server;
    private final WorldTiles tiles;
    private final BlockPatches patches = new BlockPatches();
    private final ScheduledExecutorService timer = Executors.newSingleThreadScheduledExecutor(Thread.ofPlatform().daemon(true).name("neo-map-live").factory());
    private final Map<String, Map<Integer, Seen>> entities = new HashMap<>();
    private final Map<Integer, Seen> people = new HashMap<>();
    private final ArrayDeque<Gone> gone = new ArrayDeque<>();
    /** Blocks being broken right now, by who does it. */
    private record Breaking(Event event, long at) {}
    private final Map<Integer, Breaking> breaking = new HashMap<>();
    private final ArrayDeque<Event> events = new ArrayDeque<>();
    private long seq, goneBefore, tick, peopleSeq;
    private JsonArray players = new JsonArray();
    /** Of the players someone looks at closely: where their eyes are, and everything they carry. */
    private final Map<Integer, String> eyes = new HashMap<>(), bags = new HashMap<>();
    private String playersKey = "";
    private long clock;
    private float rain;
    private boolean thunder, asleep, stopped;
    private volatile long askedAt, lookedAt;
    private volatile boolean looking;
    private long warnedAt;

    LiveState(MinecraftServer server, WorldTiles tiles) {
        this.server = server;
        this.tiles = tiles;
        timer.scheduleWithFixedDelay(this::second, 1000, 1000, TimeUnit.MILLISECONDS);
    }

    void stop() {
        timer.shutdownNow();
        synchronized (this) {
            stopped = true;
            notifyAll();
        }
    }

    private boolean watched() {
        return !viewers.isEmpty() || System.currentTimeMillis() < askedAt + IDLE;
    }

    /** An empty server stops ticking, but the map still wants to know. */
    private void second() {
        if (watched() && System.currentTimeMillis() > lookedAt + 900) look();
    }

    private void look() {
        if (looking) return;   // the game is busy: don't pile up
        looking = true;
        server.execute(() -> {
            try {
                snapshot(true, true);
            } catch (Throwable e) {
                NeoMap.LOG.warn("The live map could not look around", e);
            } finally {
                looking = false;
            }
        });
    }

    /** Server thread, at the end of every tick. A mistake in the map must never stop the game. */
    void ticked() {
        try {
            tickMap();
        } catch (Exception e) {
            long now = System.currentTimeMillis();
            if (now < warnedAt + 60_000) return;
            warnedAt = now;
            NeoMap.LOG.warn("The live map skipped a look", e);
        }
    }

    private void tickMap() {
        tick++;
        if (viewers.isEmpty()) {
            patches.clear();
            if (tick % SLOW == 0 && watched()) snapshot(true, true);
            return;
        }
        // Never add to the trouble of a server that can't keep up
        int slower = server.getAverageTickTimeNanos() > 45_000_000L ? 4 : 1;
        if (tick % ((long) EVERY * slower) != 0) return;
        snapshot(tick % ((long) MOBS_EVERY * slower) == 0, tick % SLOW < (long) EVERY * slower);
    }

    /** Server thread. @param mobs look at mobs too @param details and at everything about them */
    private synchronized void snapshot(boolean mobs, boolean details) {
        seq++;
        lookedAt = System.currentTimeMillis();
        JsonArray list = new JsonArray();
        StringBuilder key = new StringBuilder();
        Set<Integer> online = new HashSet<>(), closely = new HashSet<>();
        for (Viewer v : viewers.values()) if (v.watch != 0) closely.add(v.watch);
        eyes.clear();
        bags.clear();
        for (ServerPlayer p : server.getPlayerList().getPlayers()) {
            if (p.isSpectator()) continue;
            Seen s = people.computeIfAbsent(p.getId(), k -> new Seen(k, "player"));
            s.look(p, seq);
            online.add(p.getId());
            if (closely.contains(p.getId())) {
                eyes.put(p.getId(), Closely.eyes(p));
                bags.put(p.getId(), Closely.bag(p));
            }
            JsonObject o = player(p);
            key.append(o);
            o.addProperty("x", s.x / 50.0);
            o.addProperty("y", s.y / 50.0);
            o.addProperty("z", s.z / 50.0);
            o.addProperty("body", s.body);
            o.addProperty("head", s.head);
            o.addProperty("look", s.look);
            o.addProperty("flags", s.flags);
            list.add(o);
        }
        people.keySet().retainAll(online);
        players = list;
        if (!playersKey.contentEquals(key)) {
            playersKey = key.toString();
            peopleSeq = seq;
        }
        ServerLevel overworld = server.overworld();
        clock = overworld.getOverworldClockTime();
        rain = overworld.getRainLevel(1);
        thunder = overworld.isThundering();
        asleep = server.getPlayerList().getPlayerCount() == 0;

        if (mobs) for (ServerLevel level : server.getAllLevels()) mobs(level, details);
        while (gone.size() > 3000) goneBefore = gone.poll().seq;
        patches.work(tick, this::happened);
        while (events.size() > 6000) events.poll();
        notifyAll();
    }

    private void mobs(ServerLevel level, boolean details) {
        String dim = level.dimension().identifier().getPath();
        Map<Integer, Seen> known = entities.computeIfAbsent(dim, k -> new HashMap<>());
        Set<Integer> here = new HashSet<>();
        for (Entity e : NeoMap.entities(level)) {
            if (e.isRemoved()) continue;
            Seen s = known.get(e.getId());
            if (s == null) {
                String type = BuiltInRegistries.ENTITY_TYPE.getKey(e.getType()).getPath();
                if (HIDDEN.contains(type)) continue;
                known.put(e.getId(), s = new Seen(e.getId(), type));
                s.changed = seq;
                s.more = more(e);
            } else if (details || (e.getId() + tick / MOBS_EVERY) % 5 == 0) {
                String more = more(e);
                if (!more.equals(s.more)) {
                    s.more = more;
                    s.changed = seq;
                }
            }
            here.add(e.getId());
            s.look(e, seq);
        }
        for (Iterator<Integer> i = known.keySet().iterator(); i.hasNext(); ) {
            int id = i.next();
            if (here.contains(id)) continue;
            i.remove();
            gone.add(new Gone(seq, dim, id));
        }
    }

    // ---------- blocks ----------

    void blockChanged(ServerLevel level, int x, int y, int z) {
        for (Viewer v : viewers.values()) if (v.dim.level == level && Math.abs(x - v.x) < v.r + 64 && Math.abs(z - v.z) < v.r + 64) {
            patches.add(v.dim, x, y, z);
            return;
        }
    }

    /** Server thread. @param stage 0 to 9, anything else when it stops */
    void cracks(ServerLevel level, int breaker, int x, int y, int z, int stage) {
        String text = "[" + breaker + "," + x + "," + y + "," + z + "," + (stage < 0 || stage > 9 ? -1 : stage) + "]";
        synchronized (this) {
            // Belongs to the look that comes next
            Event e = new Event(seq + 1, level.dimension().identifier().getPath(), x, z, true, text);
            if (stage < 0 || stage > 9) breaking.remove(breaker);
            else breaking.put(breaker, new Breaking(e, System.nanoTime()));
            if (!viewers.isEmpty()) events.add(e);
        }
    }

    private void happened(WorldTiles.Dim dim, int x, int z, String text) {
        events.add(new Event(seq, dim.name, x, z, false, text));
    }

    // ---------- what someone looks like ----------

    private static int turn(float degrees) {
        return Math.floorMod(Math.round(degrees), 360);
    }

    private static int flags(Entity e) {
        int f = e.isPassenger() ? RIDE : 0;
        if (!(e instanceof LivingEntity l)) return f;
        if (l.isCrouching()) f |= SNEAK;
        if (l.isSwinging()) f |= l.getCurrentSwing() != null && l.getCurrentSwing().hand() == InteractionHand.OFF_HAND ? SWING_OFF : SWING;
        if (l.hurtTime > 0) f |= HURT;
        if (l.isUsingItem()) f |= l.getUsedItemHand() == InteractionHand.OFF_HAND ? USE_OFF : USE;
        Pose pose = l.getPose();
        if (pose == Pose.SWIMMING) f |= SWIM;
        if (pose == Pose.FALL_FLYING) f |= GLIDE;
        if (pose == Pose.SPIN_ATTACK) f |= SPIN;
        if (pose == Pose.SLEEPING) f |= SLEEP;
        if (l.isDeadOrDying()) f |= DEAD;
        if (l instanceof Mob m && m.isAggressive()) f |= ANGRY;
        return f;
    }

    private static final Map<EquipmentSlot, String> SLOTS = Map.of(EquipmentSlot.HEAD, "head", EquipmentSlot.CHEST, "chest", EquipmentSlot.LEGS, "legs", EquipmentSlot.FEET, "feet",
        EquipmentSlot.MAINHAND, "main", EquipmentSlot.OFFHAND, "off", EquipmentSlot.BODY, "body", EquipmentSlot.SADDLE, "saddle");

    /** What someone wears and holds, or null: { slot: { i: item, a: how it looks when worn, d: dye, g: shines, t: "pattern/material" } } */
    private static JsonObject gear(LivingEntity e) {
        JsonObject all = null;
        for (EquipmentSlot slot : EquipmentSlot.VALUES) {
            ItemStack stack = e.getItemBySlot(slot);
            if (stack.isEmpty()) continue;
            JsonObject o = item(stack);
            if (slot != EquipmentSlot.MAINHAND && slot != EquipmentSlot.OFFHAND) {
                var worn = stack.get(DataComponents.EQUIPPABLE);
                if (worn != null && worn.assetId().isPresent()) o.addProperty("a", worn.assetId().get().identifier().getPath());
                var trim = stack.get(DataComponents.TRIM);
                if (trim != null) o.addProperty("t", name(trim.pattern()) + "/" + name(trim.material()));
            }
            if (all == null) all = new JsonObject();
            all.add(SLOTS.get(slot), o);
        }
        return all;
    }

    static JsonObject item(ItemStack stack) {
        JsonObject o = new JsonObject();
        o.addProperty("i", name(stack));
        var dye = stack.get(DataComponents.DYED_COLOR);
        if (dye != null) o.addProperty("d", dye.rgb() & 0xffffff);
        if (stack.hasFoil()) o.addProperty("g", 1);
        return o;
    }

    static String name(ItemStack stack) {
        return BuiltInRegistries.ITEM.getKey(stack.getItem()).getPath();
    }

    private static String more(Entity e) {
        JsonObject more = new JsonObject();
        if (e instanceof LivingEntity l) {
            if (l.isBaby()) more.addProperty("baby", 1);
            JsonObject gear = gear(l);
            if (gear != null) more.add("gear", gear);
            if (l.getMainArm() == HumanoidArm.LEFT) more.addProperty("left", 1);
        }
        if (e.isOnFire()) more.addProperty("fire", 1);
        if (e.getCustomName() != null) more.addProperty("name", e.getCustomName().getString());
        String kind = kind(e);
        if (kind != null) more.addProperty("kind", kind);
        switch (e) {
            case AbstractCubeMob s -> more.addProperty("size", s.getSize());
            case Sheep s when s.isSheared() -> more.addProperty("sheared", 1);
            case ItemEntity i -> {
                more.addProperty("n", i.getItem().getCount());
                if (i.getItem().hasFoil()) more.addProperty("g", 1);
            }
            case ItemFrame f -> more.addProperty("turn", f.getRotation());
            default -> { }
        }
        return more.isEmpty() ? "" : more.toString();
    }

    private static String kind(Entity e) {
        return switch (e) {
            case Sheep s -> s.getColor().getSerializedName();
            case Villager v -> villager(v.getVillagerData());
            case ZombieVillager v -> villager(v.getVillagerData());
            case MushroomCow m -> m.getVariant().getSerializedName();
            case Horse h -> h.getVariant().getSerializedName();
            case Llama l -> l.getVariant().getSerializedName();
            case Parrot p -> p.getVariant().getSerializedName();
            case Rabbit r -> r.getVariant().getSerializedName();
            case Fox f -> f.getVariant().getSerializedName();
            case Axolotl a -> a.getVariant().getSerializedName();
            case Panda p -> p.getVariant().getSerializedName();
            case CopperGolem g -> g.getWeatherState().getSerializedName();
            case Cushion c -> c.getColor().getSerializedName();
            case Shulker s -> s.getColor() == null ? null : s.getColor().getSerializedName();
            case FallingBlockEntity f -> BuiltInRegistries.BLOCK.getKey(f.getBlockState().getBlock()).getPath();
            case ItemFrame f -> f.getItem().isEmpty() ? null : name(f.getItem());
            case ItemEntity i -> name(i.getItem());
            default -> {
                String found = null;
                for (var type : new DataComponentType<?>[] {DataComponents.COW_VARIANT, DataComponents.PIG_VARIANT, DataComponents.CHICKEN_VARIANT,
                        DataComponents.WOLF_VARIANT, DataComponents.CAT_VARIANT, DataComponents.FROG_VARIANT}) {
                    if (e.get(type) instanceof Holder<?> h) found = name(h);
                }
                yield found;
            }
        };
    }

    private static String villager(VillagerData data) {
        return name(data.type()) + "/" + name(data.profession());
    }

    private static String name(Holder<?> holder) {
        String name = holder.getRegisteredName();
        return name.startsWith("minecraft:") ? name.substring(10) : name;
    }

    private JsonObject player(ServerPlayer p) {
        JsonObject o = new JsonObject();
        o.addProperty("id", p.getId());
        o.addProperty("name", p.getGameProfile().name());
        o.addProperty("dim", p.level().dimension().identifier().getPath());
        o.addProperty("hp", Math.round(p.getHealth()));
        o.addProperty("food", p.getFoodData().getFoodLevel());
        o.addProperty("level", p.experienceLevel);
        if (p.getMainArm() == HumanoidArm.LEFT) o.addProperty("left", 1);
        if (p.isOnFire()) o.addProperty("fire", 1);
        JsonObject gear = gear(p);
        if (gear != null) o.add("gear", gear);
        if (p.isSleeping()) o.addProperty("sleep", 1);
        try {
            for (var property : p.getGameProfile().properties().get("textures")) {
                JsonObject skin = JsonParser.parseString(new String(Base64.getDecoder().decode(property.value()), StandardCharsets.UTF_8))
                    .getAsJsonObject().getAsJsonObject("textures").getAsJsonObject("SKIN");
                String url = skin.get("url").getAsString(), id = url.substring(url.lastIndexOf('/') + 1);
                if (!id.matches("[0-9a-f]{20,80}")) continue;
                skins.add(id);
                o.addProperty("skin", id);
                if (skin.has("metadata") && skin.getAsJsonObject("metadata").has("model")) o.addProperty("slim", 1);
            }
        } catch (RuntimeException e) {
            // no skin set: the website shows Steve
        }
        return o;
    }

    private JsonObject world(long tilesNow) {
        JsonObject head = new JsonObject();
        head.addProperty("boot", boot);
        head.addProperty("seq", seq);
        head.addProperty("tiles", tilesNow);
        head.addProperty("clock", clock);
        head.addProperty("rain", Math.round(rain * 100) / 100.0);
        head.addProperty("thunder", thunder);
        head.addProperty("asleep", asleep);
        return head;
    }

    /** What happened since a visitor who can't keep a line open last asked. @param since 0 for everything */
    String answer(String dim, String theirBoot, long since, long tilesSince) throws InterruptedException {
        long asked = System.currentTimeMillis();
        boolean cold = asked > askedAt + IDLE;
        askedAt = asked;
        if (cold) {
            look();
            for (int i = 0; i < 40 && lookedAt < asked; i++) Thread.sleep(50);
        }
        boolean all = since <= 0 || !boot.equals(theirBoot);
        StringBuilder out = new StringBuilder(4096);
        long tilesNow = tiles.seq.get();   // first: a change found twice is fine, a missed one isn't
        synchronized (this) {
            if (since < goneBefore || since > seq) all = true;
            JsonObject head = world(tilesNow);
            head.addProperty("all", all);
            head.add("players", players);
            String start = head.toString();
            out.append(start, 0, start.length() - 1).append(",\"mobs\":[");
            boolean first = true;
            for (Seen s : entities.getOrDefault(dim, Map.of()).values()) {
                if (!all && Math.max(s.moved, s.changed) <= since) continue;
                if (!first) out.append(',');
                s.all(out);
                first = false;
            }
            out.append("],\"gone\":[");
            first = true;
            if (!all) for (Iterator<Gone> i = gone.descendingIterator(); i.hasNext(); ) {
                Gone g = i.next();
                if (g.seq <= since) break;
                if (!g.dim.equals(dim)) continue;
                if (!first) out.append(',');
                out.append(g.id);
                first = false;
            }
        }
        var changes = boot.equals(theirBoot) ? tiles.since(tilesSince) : null;
        out.append("],\"known\":").append(changes != null);
        pieces(out, dim, changes);
        return out.append('}').toString();
    }

    private static void pieces(StringBuilder out, String dim, java.util.List<WorldTiles.Change> changes) {
        JsonArray near = new JsonArray(), deep = new JsonArray(), far = new JsonArray();
        if (changes != null) for (var c : changes) {
            if (!c.dim().name.equals(dim)) continue;
            JsonArray a = new JsonArray();
            a.add(c.x());
            a.add(c.z());
            a.add(c.crc());
            (switch (c.kind()) { case NEAR -> near; case DEEP -> deep; case FAR -> far; }).add(a);
        }
        out.append(",\"near\":").append(near).append(",\"deep\":").append(deep).append(",\"far\":").append(far);
    }

    // ---------- an open line ----------

    /** Null if too many are watching. */
    Viewer join(WorldTiles.Dim dim, int x, int z, int r) {
        if (viewers.size() >= MOST_VIEWERS) return null;
        Viewer v = new Viewer(dim, x, z, r);
        v.tiles = tiles.seq.get();
        viewers.put(v.id, v);
        look();
        return v;
    }

    /** @param player whose eyes and pockets this one wants to see, 0 for nobody */
    synchronized void closely(Viewer v, int player) {
        if (v.watch == player) return;
        v.watch = player;
        v.bag = "";
    }

    /** Waits for something new and tells it. Null when the server stops. */
    String next(Viewer v) throws InterruptedException {
        String dim = v.dim.name;
        while (true) {
            long now;
            StringBuilder out = new StringBuilder(1024);
            synchronized (this) {
                long until = System.currentTimeMillis() + 1000;
                while (!stopped && (seq <= v.fast || v.first && lookedAt < System.currentTimeMillis() - 1500)) {
                    long left = until - System.currentTimeMillis();
                    if (left <= 0) break;
                    wait(left);
                }
                if (stopped) return null;
                now = System.currentTimeMillis();
                boolean slow = v.first || now >= v.slowTick + 1000 - EVERY * 25;
                out.append("{\"t\":").append(now);
                int empty = out.length();
                if (slow) {
                    String head = world(tiles.seq.get()).toString();
                    out.append(',').append(head, 1, head.length() - 1);
                }
                if (v.first) out.append(",\"all\":true,\"id\":").append(v.id).append(",\"every\":").append(EVERY * 50);
                if (v.first || peopleSeq > v.fast) out.append(",\"players\":").append(players);
                entities(out, v, dim, slow);
                gone(out, v, dim);
                happened(out, v, dim, false, ",\"blocks\":[");
                happened(out, v, dim, true, ",\"cracks\":[");
                if (v.watch != 0) {
                    if (seq > v.fast && eyes.get(v.watch) instanceof String eye) out.append(",\"eye\":").append(eye);
                    if (bags.get(v.watch) instanceof String bag && !bag.equals(v.bag)) out.append(",\"bag\":").append(v.bag = bag);
                }
                v.fast = seq;
                if (slow) {
                    v.slow = seq;
                    v.slowTick = now;
                }
                v.first = false;
                if (tiles.seq.get() != v.tiles) {
                    var changes = tiles.since(v.tiles);
                    v.tiles = tiles.seq.get();
                    if (changes != null) pieces(out, dim, changes);
                }
                if (out.length() == empty && now < v.sentAt + 1000) continue;
            }
            v.sentAt = now;
            return out.append('}').toString();
        }
    }

    private void entities(StringBuilder out, Viewer v, String dim, boolean slow) {
        StringBuilder all = new StringBuilder(), near = new StringBuilder(), far = new StringBuilder();
        for (Seen s : entities.getOrDefault(dim, Map.of()).values()) {
            boolean close = s.near(v);
            if (v.first || s.changed > (close ? v.fast : v.slow) && (close || slow)) {
                if (!all.isEmpty()) all.append(',');
                s.all(all);
                if (s.flags == 0) continue;
            } else if (s.moved <= (slow ? v.slow : v.fast) || !close && !slow) continue;
            StringBuilder to = close ? near : far;
            if (!to.isEmpty()) to.append(',');
            s.move(to);
        }
        for (Seen s : people.values()) if (s.moved > (slow ? v.slow : v.fast)) {
            if (!near.isEmpty()) near.append(',');
            s.move(near);
        }
        if (!all.isEmpty()) out.append(",\"mobs\":[").append(all).append(']');
        if (!near.isEmpty()) out.append(",\"moves\":[").append(near).append(']');
        if (!far.isEmpty()) out.append(",\"slow\":[").append(far).append(']');
    }

    private void gone(StringBuilder out, Viewer v, String dim) {
        if (v.first) return;
        String start = ",\"gone\":[";
        boolean any = false;
        for (Iterator<Gone> i = gone.descendingIterator(); i.hasNext(); ) {
            Gone g = i.next();
            if (g.seq <= v.fast) break;
            if (!g.dim.equals(dim)) continue;
            out.append(any ? "," : start).append(g.id);
            any = true;
        }
        if (any) out.append(']');
    }

    private void happened(StringBuilder out, Viewer v, String dim, boolean cracks, String start) {
        ArrayDeque<String> found = new ArrayDeque<>();
        if (v.first) {   // cracks that were there before
            // Someone who left while digging never says so: the game forgets their cracks after 20 seconds too
            breaking.values().removeIf(b -> System.nanoTime() - b.at > 20_000_000_000L);
            if (cracks) for (Breaking b : breaking.values()) if (b.event.dim.equals(dim)) found.add(b.event.text);
            if (!found.isEmpty()) out.append(start).append(String.join(",", found)).append(']');
            return;
        }
        for (Iterator<Event> i = events.descendingIterator(); i.hasNext(); ) {
            Event e = i.next();
            if (e.seq <= v.fast) break;
            if (e.seq > seq || e.crack != cracks || !e.dim.equals(dim) || Math.abs(e.x - v.x) > v.r + 64 || Math.abs(e.z - v.z) > v.r + 64) continue;
            found.addFirst(e.text);
        }
        if (!found.isEmpty()) out.append(start).append(String.join(",", found)).append(']');
    }
}
