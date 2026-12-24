package uk.co.neoragdoll.chat;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonObject;
import com.google.gson.JsonParseException;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.GeneralSecurityException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** Remembers which browsers asked for notifications and sends to them, so they arrive with the dashboard closed. */
final class PushService {
    private static final Logger LOGGER = LoggerFactory.getLogger("neo-chat");
    private static final int MAX_BROWSERS = 20;
    /** The push services of Chrome and Edge on Android, Apple, Firefox, and Edge on Windows. */
    private static final List<String> SERVICES = List.of(
        "fcm.googleapis.com", ".push.apple.com", ".push.services.mozilla.com", ".notify.windows.com");
    /** Only for test.py, which plays the push service itself. */
    private static final String TEST_SERVICE = System.getProperty("neochat.testPushService", "");

    /** One browser: where to send, and what to lock the message with. */
    record Browser(String endpoint, String key, String secret) {
    }

    private static final class Saved {
        WebPush.Keys keys;
        List<Browser> browsers = new ArrayList<>();
    }

    private final Gson gson = new GsonBuilder().setPrettyPrinting().disableHtmlEscaping().create();
    private final Path file;
    private final Saved saved;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    // Sending never holds up the game, and one at a time keeps the messages in order.
    private final ExecutorService sender = Executors.newSingleThreadExecutor(Thread.ofPlatform().daemon().name("neo-chat-push").factory());

    PushService(Path file) {
        this.file = file;
        saved = load();
        if (saved.keys == null) {
            try {
                saved.keys = WebPush.newKeys();
            } catch (GeneralSecurityException e) {
                throw new IllegalStateException(e);
            }
            save();
        }
    }

    private Saved load() {
        if (Files.exists(file)) {
            try {
                Saved found = gson.fromJson(Files.readString(file), Saved.class);
                if (found != null && found.browsers != null) return found;
            } catch (IOException | JsonParseException e) {
                LOGGER.warn("Could not read {}, so browsers have to ask for notifications again.", file, e);
            }
        }
        return new Saved();
    }

    private void save() {
        try {
            Path fresh = file.resolveSibling(file.getFileName() + ".new");
            Files.createDirectories(file.getParent());
            Files.writeString(fresh, gson.toJson(saved));
            Files.move(fresh, file, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException e) {
            LOGGER.warn("Could not save {}.", file, e);
        }
    }

    String publicKey() {
        return saved.keys.publicKey();
    }

    synchronized String add(String subscription) {
        String[] part = subscription.trim().split(" ");
        if (part.length != 3 || !isPushService(part[0]) || !WebPush.valid(part[1], part[2])) return "That browser can't get notifications.";
        Browser browser = new Browser(part[0], part[1], part[2]);
        if (saved.browsers.contains(browser)) return "ok";
        saved.browsers.removeIf(old -> old.endpoint.equals(browser.endpoint));
        saved.browsers.add(browser);
        if (saved.browsers.size() > MAX_BROWSERS) saved.browsers.removeFirst();
        save();
        sendTo(browser, message("on", "", ""));
        return "ok";
    }

    synchronized String remove(String endpoint) {
        if (saved.browsers.removeIf(browser -> browser.endpoint.equals(endpoint.trim()))) save();
        return "ok";
    }

    synchronized void send(String kind, String name, String text) {
        for (Browser browser : saved.browsers) sendTo(browser, message(kind, name, text));
    }

    private static String message(String kind, String name, String text) {
        JsonObject json = new JsonObject();
        json.addProperty("k", kind);
        json.addProperty("n", name);
        json.addProperty("x", text.length() > 300 ? text.substring(0, 300) : text);
        json.addProperty("t", System.currentTimeMillis());
        return json.toString();
    }

    private void sendTo(Browser browser, String message) {
        sender.execute(() -> {
            try {
                HttpResponse<Void> answer = http.send(
                    WebPush.request(saved.keys, browser, message.getBytes(StandardCharsets.UTF_8)), HttpResponse.BodyHandlers.discarding());
                if (answer.statusCode() == 404 || answer.statusCode() == 410) remove(browser.endpoint);   // turned off in the browser
                else if (answer.statusCode() >= 300) LOGGER.warn("{} refused a notification: {}", URI.create(browser.endpoint).getHost(), answer.statusCode());
            } catch (IOException | GeneralSecurityException | RuntimeException e) {
                LOGGER.warn("Could not send a notification: {}", e.toString());
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
    }

    private static boolean isPushService(String endpoint) {
        try {
            URI uri = URI.create(endpoint);
            if (!TEST_SERVICE.isEmpty() && endpoint.startsWith(TEST_SERVICE)) return true;
            String host = uri.getHost();
            return "https".equals(uri.getScheme()) && host != null && uri.getUserInfo() == null && uri.getPort() == -1
                && SERVICES.stream().anyMatch(service -> service.startsWith(".") ? host.endsWith(service) : host.equals(service));
        } catch (IllegalArgumentException e) {
            return false;
        }
    }
}
