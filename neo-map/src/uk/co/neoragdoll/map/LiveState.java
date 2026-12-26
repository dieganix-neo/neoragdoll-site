package uk.co.neoragdoll.map;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.Base64;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import net.minecraft.core.Holder;
import net.minecraft.core.component.DataComponentType;
import net.minecraft.core.component.DataComponents;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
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
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.entity.monster.Shulker;
import net.minecraft.world.entity.monster.cubemob.AbstractCubeMob;
import net.minecraft.world.entity.monster.zombie.ZombieVillager;
import net.minecraft.world.entity.npc.villager.Villager;
import net.minecraft.world.entity.npc.villager.VillagerData;

/** Where every player and mob is, looked at once a second and only while someone has the map open. */
final class LiveState {
    private static final Set<String> HIDDEN = Set.of("marker", "interaction", "block_display", "item_display", "text_display",
        "area_effect_cloud", "lightning_bolt", "fishing_bobber", "experience_orb", "player", "leash_knot");
    private static final long IDLE = 6_000;

    private static final class Seen {
        String text;
        long seq;
    }

    private record Gone(long seq, String dim, int id) {}

    final String boot = Long.toString(System.currentTimeMillis(), 36);
    /** Skins of the players online now, by the name of the picture. */
    final Set<String> skins = ConcurrentHashMap.newKeySet();

    private final MinecraftServer server;
    private final ScheduledExecutorService timer = Executors.newSingleThreadScheduledExecutor(Thread.ofPlatform().daemon(true).name("neo-map-live").factory());
    private final Map<String, Map<Integer, Seen>> entities = new HashMap<>();
    private final ArrayDeque<Gone> gone = new ArrayDeque<>();
    private long seq, goneBefore;
    private JsonArray players = new JsonArray();
    private long clock;
    private float rain;
    private boolean thunder, asleep;
    private volatile long askedAt, lookedAt;
    private volatile boolean looking;

    LiveState(MinecraftServer server) {
        this.server = server;
        timer.scheduleWithFixedDelay(this::tick, 1000, 1000, TimeUnit.MILLISECONDS);
    }

    void stop() {
        timer.shutdownNow();
    }

    private void tick() {
        if (System.currentTimeMillis() < askedAt + IDLE) look();
    }

    private void look() {
        if (looking) return;   // the game is busy: don't pile up
        looking = true;
        server.execute(() -> {
            try {
                snapshot();
                lookedAt = System.currentTimeMillis();
            } catch (Throwable e) {
                NeoMap.LOG.warn("The live map could not look around", e);
            } finally {
                looking = false;
            }
        });
    }

    /** Server thread. */
    private synchronized void snapshot() {
        seq++;
        JsonArray list = new JsonArray();
        for (ServerPlayer p : server.getPlayerList().getPlayers()) if (!p.isSpectator()) list.add(player(p));
        players = list;
        ServerLevel overworld = server.overworld();
        clock = overworld.getOverworldClockTime();
        rain = overworld.getRainLevel(1);
        thunder = overworld.isThundering();
        asleep = server.getPlayerList().getPlayerCount() == 0;

        for (ServerLevel level : server.getAllLevels()) {
            String dim = level.dimension().identifier().getPath();
            Map<Integer, Seen> known = entities.computeIfAbsent(dim, k -> new HashMap<>());
            Set<Integer> here = new java.util.HashSet<>();
            for (Entity e : level.getAllEntities()) {
                String type = BuiltInRegistries.ENTITY_TYPE.getKey(e.getType()).getPath();
                if (e.isRemoved() || HIDDEN.contains(type)) continue;
                here.add(e.getId());
                String text = describe(e, type);
                Seen s = known.computeIfAbsent(e.getId(), k -> new Seen());
                if (!text.equals(s.text)) {
                    s.text = text;
                    s.seq = seq;
                }
            }
            for (Iterator<Integer> i = known.keySet().iterator(); i.hasNext(); ) {
                int id = i.next();
                if (here.contains(id)) continue;
                i.remove();
                gone.add(new Gone(seq, dim, id));
            }
        }
        while (gone.size() > 3000) goneBefore = gone.poll().seq;
    }

    private static double round(double n) {
        return Math.round(n * 10) / 10.0;
    }

    private static int turn(float degrees) {
        return Math.floorMod(Math.round(degrees), 360);
    }

    /** [id, type, x, y, z, body direction, head direction, details] */
    private static String describe(Entity e, String type) {
        JsonArray a = new JsonArray();
        a.add(e.getId());
        a.add(type);
        a.add(round(e.getX()));
        a.add(round(e.getY()));
        a.add(round(e.getZ()));
        a.add(turn(e instanceof LivingEntity l ? l.yBodyRot : e.getYRot()));
        a.add(turn(e.getYHeadRot()));
        JsonObject more = new JsonObject();
        if (e instanceof LivingEntity l && l.isBaby()) more.addProperty("baby", 1);
        if (e.isOnFire()) more.addProperty("fire", 1);
        if (e.getCustomName() != null) more.addProperty("name", e.getCustomName().getString());
        String kind = kind(e);
        if (kind != null) more.addProperty("kind", kind);
        switch (e) {
            case AbstractCubeMob s -> more.addProperty("size", s.getSize());
            case Sheep s when s.isSheared() -> more.addProperty("sheared", 1);
            case ItemEntity i -> more.addProperty("n", i.getItem().getCount());
            default -> { }
        }
        if (more.size() > 0) a.add(more);
        return a.toString();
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
            case ItemEntity i -> BuiltInRegistries.ITEM.getKey(i.getItem().getItem()).getPath();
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
        o.addProperty("x", round(p.getX()));
        o.addProperty("y", round(p.getY()));
        o.addProperty("z", round(p.getZ()));
        o.addProperty("body", turn(p.yBodyRot));
        o.addProperty("head", turn(p.getYHeadRot()));
        o.addProperty("look", Math.round(p.getXRot()));
        o.addProperty("hp", Math.round(p.getHealth()));
        o.addProperty("food", p.getFoodData().getFoodLevel());
        o.addProperty("level", p.experienceLevel);
        if (p.isShiftKeyDown()) o.addProperty("sneak", 1);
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

    /** What happened since a visitor last asked. @param since 0 for everything */
    String answer(String dim, String theirBoot, long since, long tilesSince, WorldTiles tiles) throws InterruptedException {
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
            JsonObject head = new JsonObject();
            head.addProperty("boot", boot);
            head.addProperty("seq", seq);
            head.addProperty("tiles", tilesNow);
            head.addProperty("all", all);
            head.addProperty("clock", clock);
            head.addProperty("rain", Math.round(rain * 100) / 100.0);
            head.addProperty("thunder", thunder);
            head.addProperty("asleep", asleep);
            head.add("players", players);
            String start = head.toString();
            out.append(start, 0, start.length() - 1).append(",\"mobs\":[");
            boolean first = true;
            for (Seen s : entities.getOrDefault(dim, Map.of()).values()) {
                if (!all && s.seq <= since) continue;
                if (!first) out.append(',');
                out.append(s.text);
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
        JsonArray near = new JsonArray(), far = new JsonArray();
        var changes = boot.equals(theirBoot) ? tiles.since(tilesSince) : null;
        if (changes != null) for (var c : changes) {
            if (!c.dim().name.equals(dim)) continue;
            JsonArray a = new JsonArray();
            a.add(c.x());
            a.add(c.z());
            a.add(c.crc());
            (c.region() ? far : near).add(a);
        }
        out.append("],\"known\":").append(changes != null).append(",\"near\":").append(near).append(",\"far\":").append(far).append('}');
        return out.toString();
    }
}
