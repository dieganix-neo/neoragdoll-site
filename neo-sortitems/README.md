# NEO SortItems

A small mod that adds `/sortitems` (chests) and `/sortinv` (what you carry) to a Fabric 26.4 server. Players join with normal Minecraft.
What it does and how to install it is in [RELEASE.md](RELEASE.md).

It is a mod because a datapack can't add a command of its own; the closest it gets is `/trigger sortitems`.

- `SortItems.java`: the /sortitems command
- `Chests.java`: finding the chests
- `Sorter.java`: which theme goes in which chest, and laying each chest out
- `Category.java`: the themes, and what belongs in them
- `ItemOrder.java`: which item comes before which
- `InventoryCommand.java`: the /sortinv commands
- `InventorySorter.java`: armour, offhand, hotbar, the two sides, and misc stuff into chests
- `Kinds.java`, `Role.java`: which armour or tool is best, what is valuable or essential, what a hotbar slot can hold
- `InventorySettings.java`: every setting. Saved per player in the server's `config/neo-sortinv.json`
- `SettingsMenu.java`: the menu, made from those settings. It is a Minecraft dialog, so players need no mod
- `client/`: only for players who install the mod too: a sort key, and the settings button in Mod Menu
- `resources/data`: the button in the Escape menu and behind G (quick actions)

Needs Java 25 and Python 3:

```
python3 build.py    # makes build/neo-sortitems.jar
python3 test.py     # starts a real server and checks /sortitems
python3 test_inventory.py     # the same for /sortinv
```

Every merge to `main` that changes this folder puts the new jar in the `neo-sortitems` release.
