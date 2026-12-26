package uk.co.neoragdoll.map;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.sun.net.httpserver.Headers;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.GZIPOutputStream;
import net.minecraft.world.level.ChunkPos;

/**
 * Answers the website, through the Cloudflare tunnel that already serves the dashboard. Only this computer can
 * connect to it, it only reads, and everything it tells is meant for anyone to see.
 *   /map/info?dim=            which parts of the world exist, and where spawn is
 *   /map/live?dim=&x=&z=&r=&boot=&since=&tiles=   players, mobs and changed pieces
 *   /map/stream?dim=&x=&z=&r=   the same, told the moment it happens (server-sent events)
 *                               &watch= a player's id adds what their eyes see and what they carry
 *   /map/look?id=&x=&z=&r=      where the camera of such an open line is now
 *   /map/near/DIM/X.Z.bin, /map/far/DIM/X.Z.bin   pieces of the world
 *   /map/skin/ID.png          the skin of someone who is online
 */
final class MapServer {
    private static final Pattern PIECE = Pattern.compile("/map/(near|deep|far)/([a-z0-9_]{1,40})/(-?\\d{1,6})\\.(-?\\d{1,6})\\.bin");
    private static final Pattern SKIN = Pattern.compile("/map/skin/([0-9a-f]{20,80})\\.png");
    /** Cloudflare keeps a copy and asks "still the same?" every few seconds, so ten visitors cost no more than one. */
    private static final String KEEP = "public, max-age=0, s-maxage=5, must-revalidate";

    private final WorldTiles tiles;
    private final LiveState live;
    private final HttpServer http;
    private final ExecutorService threads = Executors.newVirtualThreadPerTaskExecutor();
    private final Map<String, byte[]> skins = new ConcurrentHashMap<>();
    private HttpClient client;

    MapServer(int port, WorldTiles tiles, LiveState live) throws IOException {
        System.setProperty("sun.net.httpserver.nodelay", "true");   // or the system holds small messages back to send them together
        this.tiles = tiles;
        this.live = live;
        // not getLoopbackAddress(): Minecraft prefers IPv6, so on some computers that is ::1, where the tunnel doesn't look
        http = HttpServer.create(new InetSocketAddress(InetAddress.getByAddress(new byte[] {127, 0, 0, 1}), port), 0);
        http.createContext("/map/", this::handle);
        http.setExecutor(threads);
        http.start();
    }

    void stop() {
        http.stop(0);
        threads.shutdownNow();
    }

    private void handle(HttpExchange x) {
        try (x) {
            Headers h = x.getResponseHeaders();
            h.set("Access-Control-Allow-Origin", "*");
            h.set("Cache-Control", "no-store");
            if (!x.getRequestMethod().equals("GET")) {
                x.sendResponseHeaders(405, -1);
                return;
            }
            String path = x.getRequestURI().getPath();
            Matcher m;
            if (path.equals("/map/info")) info(x);
            else if (path.equals("/map/live")) live(x);
            else if (path.equals("/map/stream")) stream(x);
            else if (path.equals("/map/look")) look(x);
            else if ((m = PIECE.matcher(path)).matches()) piece(x, m);
            else if ((m = SKIN.matcher(path)).matches()) skin(x, m.group(1));
            else x.sendResponseHeaders(404, -1);
        } catch (IOException e) {
            // they left
        } catch (Exception e) {
            try {
                x.sendResponseHeaders(503, -1);
            } catch (IOException ignored) {
                // the answer had already begun
            }
        }
    }

    private static Map<String, String> query(HttpExchange x) {
        Map<String, String> out = new HashMap<>();
        String q = x.getRequestURI().getQuery();
        if (q != null) for (String part : q.split("&")) {
            int eq = part.indexOf('=');
            if (eq > 0) out.put(part.substring(0, eq), part.substring(eq + 1));
        }
        return out;
    }

    private static long number(Map<String, String> q, String name) {
        try {
            return Long.parseLong(q.getOrDefault(name, "0"));
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private static void json(HttpExchange x, String text) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (GZIPOutputStream gz = new GZIPOutputStream(out)) {
            gz.write(text.getBytes(StandardCharsets.UTF_8));
        }
        x.getResponseHeaders().set("Content-Type", "application/json");
        x.getResponseHeaders().set("Content-Encoding", "gzip");
        x.sendResponseHeaders(200, out.size());
        out.writeTo(x.getResponseBody());
    }

    private void info(HttpExchange x) throws IOException {
        WorldTiles.Dim d = tiles.dim(query(x).getOrDefault("dim", "overworld"));
        if (d == null) {
            x.sendResponseHeaders(404, -1);
            return;
        }
        JsonObject o = new JsonObject();
        o.addProperty("boot", live.boot);
        o.addProperty("stream", 1);
        o.addProperty("eyes", 1);
        var spawn = d.level.getServer().getRespawnData();
        o.addProperty("spawnDim", spawn.dimension().identifier().getPath());
        o.addProperty("x", spawn.pos().getX());
        o.addProperty("y", spawn.pos().getY());
        o.addProperty("z", spawn.pos().getZ());
        o.addProperty("sky", d.sky);
        JsonArray regions = new JsonArray();
        for (long key : tiles.regions(d)) {
            JsonArray a = new JsonArray();
            a.add(ChunkPos.getX(key));
            a.add(ChunkPos.getZ(key));
            regions.add(a);
        }
        o.add("regions", regions);
        json(x, o.toString());
    }

    private void live(HttpExchange x) throws Exception {
        Map<String, String> q = query(x);
        WorldTiles.Dim d = tiles.dim(q.getOrDefault("dim", "overworld"));
        if (d == null) {
            x.sendResponseHeaders(404, -1);
            return;
        }
        tiles.watch(d, (int) number(q, "x"), (int) number(q, "z"), (int) Math.clamp(number(q, "r"), 0, 512));
        json(x, live.answer(d.name, q.get("boot"), number(q, "since"), number(q, "tiles")));
    }

    private void stream(HttpExchange x) throws Exception {
        Map<String, String> q = query(x);
        WorldTiles.Dim d = tiles.dim(q.getOrDefault("dim", "overworld"));
        LiveState.Viewer v = d == null ? null : live.join(d, (int) number(q, "x"), (int) number(q, "z"), (int) number(q, "r"));
        if (v == null) {
            x.sendResponseHeaders(d == null ? 404 : 503, -1);
            return;
        }
        v.watch = (int) number(q, "watch");
        try {
            x.getResponseHeaders().set("Content-Type", "text/event-stream");
            x.getResponseHeaders().set("Cache-Control", "no-store, no-transform");
            x.sendResponseHeaders(200, 0);
            var out = x.getResponseBody();
            long watchedAt = 0;
            for (String text; (text = live.next(v)) != null; ) {
                out.write(("data: " + text + "\n\n").getBytes(StandardCharsets.UTF_8));
                out.flush();
                long now = System.currentTimeMillis();
                if (now < watchedAt + 200) continue;
                watchedAt = now;
                tiles.watch(d, v.x, v.z, v.r);
                if (v.watch != 0) tiles.watchDeep(d, v.x, v.z);
            }
        } finally {
            live.viewers.remove(v.id);
        }
    }

    /** Where the camera of an open line is now. */
    private void look(HttpExchange x) throws IOException {
        Map<String, String> q = query(x);
        LiveState.Viewer v = live.viewers.get((int) number(q, "id"));
        if (v != null) {
            v.look((int) number(q, "x"), (int) number(q, "z"), (int) number(q, "r"));
            live.closely(v, (int) number(q, "watch"));
        }
        x.sendResponseHeaders(v == null ? 404 : 204, -1);
    }

    private void piece(HttpExchange x, Matcher m) throws Exception {
        WorldTiles.Dim d = tiles.dim(m.group(2));
        int px = Integer.parseInt(m.group(3)), pz = Integer.parseInt(m.group(4));
        WorldTiles.Sent sent = d == null ? null : !m.group(1).equals("far") ? tiles.tile(d, m.group(1).equals("deep"), px, pz) : tiles.region(d, px, pz);
        if (sent == null) {
            x.sendResponseHeaders(404, -1);
            return;
        }
        // The pieces are gzip files that the page unpacks itself, so nothing on the way repacks them.
        String tag = "\"" + sent.crc() + "\"", theirs = x.getRequestHeaders().getFirst("If-None-Match");
        Headers h = x.getResponseHeaders();
        h.set("Cache-Control", KEEP);
        h.set("ETag", tag);
        h.set("X-As-Of", Long.toString(sent.asOf()));
        h.set("Access-Control-Expose-Headers", "X-As-Of");
        if (theirs != null && theirs.contains(tag)) {
            x.sendResponseHeaders(304, -1);
            return;
        }
        h.set("Content-Type", "application/octet-stream");
        x.sendResponseHeaders(200, sent.gzip().length);
        x.getResponseBody().write(sent.gzip());
    }

    private void skin(HttpExchange x, String id) throws Exception {
        byte[] png = skins.get(id);
        if (png == null && live.skins.contains(id)) {
            synchronized (skins) {
                if (client == null) client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
            }
            var r = client.send(HttpRequest.newBuilder(URI.create("https://textures.minecraft.net/texture/" + id)).timeout(Duration.ofSeconds(15)).build(),
                HttpResponse.BodyHandlers.ofByteArray());
            if (r.statusCode() == 200 && r.body().length < 100_000) skins.put(id, png = r.body());
        }
        if (png == null) {
            x.sendResponseHeaders(404, -1);
            return;
        }
        x.getResponseHeaders().set("Content-Type", "image/png");
        x.getResponseHeaders().set("Cache-Control", "public, max-age=604800, immutable");
        x.sendResponseHeaders(200, png.length);
        x.getResponseBody().write(png);
    }
}
