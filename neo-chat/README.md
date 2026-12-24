# NEO Chat

A small server mod behind the Chat page of the dashboard (`server/chat.js`). Players join with normal Minecraft.
What it does and how to install it is in [RELEASE.md](RELEASE.md).

It is a mod because RCON alone can't read chat. The dashboard uses its `/neochat` command over RCON, which only the server itself can run.

- `NeoChat.java`: the command, and listening to the chat
- `ChatLog.java`: the last 300 lines as coloured pieces of text
- `PushService.java`: which browsers asked for notifications, kept in `config/neo-chat.json` with the server's key. Keep that file private
- `WebPush.java`: encrypts and signs one notification (RFC 8291 and 8292)

Private messages (`/msg`) are left out, because only two players see those.

Needs Java 25, Python 3 and, for the test, Node.js:

```
python3 build.py    # makes build/neo-chat.jar
python3 test.py     # starts a real server, logs in players and checks the chat both ways
```

Every merge to `main` that changes this folder puts the new jar in the `neo-chat` release.
