package uk.co.neoragdoll.chat;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import java.util.ArrayDeque;
import java.util.Optional;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.Style;

/** The latest chat lines, as the coloured pieces of text players see. Only used on the server's main thread. */
final class ChatLog {
    private static final int KEEP = 300;
    private static final int PER_REPLY = 100;

    private record Line(long id, JsonObject json) {
    }

    /** Different every time the server starts, because the message numbers start again too. */
    private final String boot = Long.toString(System.currentTimeMillis(), 36);
    private final ArrayDeque<Line> lines = new ArrayDeque<>();
    private long lastId;

    void add(String kind, String name, Component line) {
        JsonArray pieces = new JsonArray();
        line.visit((style, text) -> {
            if (!text.isEmpty()) pieces.add(piece(style, text));
            return Optional.empty();
        }, Optional.empty(), Style.EMPTY);

        JsonObject json = new JsonObject();
        json.addProperty("i", ++lastId);
        json.addProperty("t", System.currentTimeMillis());
        json.addProperty("k", kind);
        json.addProperty("n", name);
        json.add("s", pieces);
        lines.add(new Line(lastId, json));
        if (lines.size() > KEEP) lines.remove();
    }

    private static JsonObject piece(Style style, String text) {
        JsonObject piece = new JsonObject();
        piece.addProperty("t", text);
        if (style.getColor() != null) piece.addProperty("c", String.format("#%06x", style.getColor().getValue() & 0xffffff));
        if (style.isBold()) piece.addProperty("b", 1);
        if (style.isItalic()) piece.addProperty("i", 1);
        if (style.isUnderlined()) piece.addProperty("u", 1);
        if (style.isStrikethrough()) piece.addProperty("x", 1);
        return piece;
    }

    String since(String knownBoot, long id) {
        long from = Math.max(knownBoot.equals(boot) ? id : 0, lastId - PER_REPLY);
        JsonArray found = new JsonArray();
        for (Line line : lines) if (line.id > from) found.add(line.json);
        JsonObject reply = new JsonObject();
        reply.addProperty("boot", boot);
        reply.addProperty("id", lastId);
        reply.add("m", found);
        return ascii(reply.toString());
    }

    /** RCON replies are cut into parts of 4096 characters, and the dashboard's bridge expects each to be 4096 bytes too. */
    private static String ascii(String json) {
        StringBuilder out = new StringBuilder(json.length());
        for (char c : json.toCharArray()) {
            if (c < 127) out.append(c);
            else out.append(String.format("\\u%04x", (int) c));
        }
        return out.toString();
    }
}
