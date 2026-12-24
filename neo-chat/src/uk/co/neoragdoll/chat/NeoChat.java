package uk.co.neoragdoll.chat;

import com.mojang.brigadier.Command;
import java.util.Set;
import net.fabricmc.api.ModInitializer;
import net.fabricmc.fabric.api.command.v2.CommandRegistrationCallback;
import net.fabricmc.fabric.api.message.v1.ServerMessageEvents;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.Commands;
import net.minecraft.commands.arguments.LongArgument;
import net.minecraft.commands.arguments.StringArgument;
import net.minecraft.network.chat.ChatType;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.PlayerChatMessage;
import net.minecraft.network.chat.contents.TranslatableContents;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.permissions.PermissionCheck;
import net.minecraft.server.permissions.Permissions;
import net.minecraft.util.StringUtil;

/**
 * The /neochat command, which the dashboard at server.neoragdoll.co.uk runs over RCON. Players can't use it.
 *   neochat since BOOT ID        the chat after message ID, as JSON
 *   neochat say NAME TEXT        writes TEXT in chat as NAME, online or not
 *   neochat push key             the key browsers need to ask for notifications
 *   neochat push add ENDPOINT KEY SECRET, neochat push remove ENDPOINT
 */
public final class NeoChat implements ModInitializer {
    private static final int MAX_TEXT = 256;   // the same limit as the chat box in the game
    private static final Set<String> JOINED = Set.of("multiplayer.player.joined", "multiplayer.player.joined.renamed");

    private final ChatLog log = new ChatLog();
    private PushService push;
    /** True while the dashboard is talking, so that people aren't notified about their own messages. */
    private boolean fromDashboard;

    @Override
    public void onInitialize() {
        push = new PushService(FabricLoader.getInstance().getConfigDir().resolve("neo-chat.json"));

        ServerMessageEvents.CHAT_MESSAGE.register((message, sender, type) ->
            add("chat", sender.getGameProfile().name(), type.decorate(message.decoratedContent()), message.decoratedContent()));
        ServerMessageEvents.COMMAND_MESSAGE.register((message, source, type) ->   // say, me, and "neochat say" for someone offline
            add("chat", type.name().getString(), type.decorate(message.decoratedContent()), message.decoratedContent()));
        ServerMessageEvents.GAME_MESSAGE.register((server, message, overlay) -> {
            if (!overlay) add(kindOf(message), firstArgument(message), message, message);
        });

        CommandRegistrationCallback.EVENT.register((dispatcher, registries, environment) -> dispatcher.register(
            Commands.literal("neochat")
                .requires(Commands.hasPermission(new PermissionCheck.Require(Permissions.COMMANDS_OWNER)))
                .then(Commands.literal("since")
                    .then(Commands.argument("boot", StringArgument.word())
                        .then(Commands.argument("id", LongArgument.longArg(0))
                            .executes(serverOnly(context -> reply(context.getSource(),
                                log.since(StringArgument.getString(context, "boot"), LongArgument.getLong(context, "id"))))))))
                .then(Commands.literal("say")
                    .then(Commands.argument("name", StringArgument.word())
                        .then(Commands.argument("text", StringArgument.greedyString())
                            .executes(serverOnly(context -> say(context.getSource(),
                                StringArgument.getString(context, "name"), StringArgument.getString(context, "text")))))))
                .then(Commands.literal("push")
                    .then(Commands.literal("key").executes(serverOnly(context -> reply(context.getSource(), push.publicKey()))))
                    .then(Commands.literal("add")
                        .then(Commands.argument("subscription", StringArgument.greedyString())
                            .executes(serverOnly(context -> reply(context.getSource(), push.add(StringArgument.getString(context, "subscription")))))))
                    .then(Commands.literal("remove")
                        .then(Commands.argument("endpoint", StringArgument.greedyString())
                            .executes(serverOnly(context -> reply(context.getSource(), push.remove(StringArgument.getString(context, "endpoint"))))))))));
    }

    /** Operators have every permission too, so this also turns away anyone who is in the game. */
    private static Command<CommandSourceStack> serverOnly(Command<CommandSourceStack> command) {
        return context -> context.getSource().getEntity() == null ? command.run(context)
            : fail(context.getSource(), "Only the server dashboard can use this.");
    }

    private static int reply(CommandSourceStack source, String text) {
        source.sendSuccess(() -> Component.literal(text), false);
        return 1;
    }

    private int say(CommandSourceStack source, String name, String typed) {
        String text = typed.codePoints().filter(StringUtil::isAllowedChatCharacter)
            .collect(StringBuilder::new, StringBuilder::appendCodePoint, StringBuilder::append).toString().strip();
        if (!name.matches("\\w{1,16}")) return fail(source, "That is not a Minecraft name.");
        if (text.isEmpty() || text.length() > MAX_TEXT) return fail(source, "A message is 1 to " + MAX_TEXT + " characters.");

        MinecraftServer server = source.getServer();
        ServerPlayer player = server.getPlayerList().getPlayer(name);
        fromDashboard = true;
        try {
            if (player != null) {
                // Exactly what the game sends when this player types it, on a server without signed chat.
                server.getPlayerList().broadcastChatMessage(PlayerChatMessage.unsigned(player.getUUID(), text), player,
                    ChatType.bind(ChatType.CHAT, player));
            } else {
                server.getPlayerList().broadcastChatMessage(PlayerChatMessage.system(text), source,
                    ChatType.bind(ChatType.CHAT, server.registryAccess(), Component.literal(name)));
            }
        } finally {
            fromDashboard = false;
        }
        return reply(source, "sent");
    }

    private static int fail(CommandSourceStack source, String reason) {
        source.sendFailure(Component.literal(reason));
        return 0;
    }

    /** @param line what players see in chat, such as "&lt;Name&gt; hello"
     *  @param text the message alone, for the notification */
    private void add(String kind, String name, Component line, Component text) {
        log.add(kind, name, line);
        if (!fromDashboard && !kind.equals("info")) push.send(kind, name, text.getString());
    }

    private static String kindOf(Component message) {
        if (!(message.getContents() instanceof TranslatableContents contents)) return "info";
        if (JOINED.contains(contents.getKey())) return "join";
        return contents.getKey().equals("multiplayer.player.left") ? "leave" : "info";
    }

    private static String firstArgument(Component message) {
        if (!(message.getContents() instanceof TranslatableContents contents) || contents.getArgs().length == 0) return "";
        return contents.getArgs()[0] instanceof Component part ? part.getString() : String.valueOf(contents.getArgs()[0]);
    }
}
