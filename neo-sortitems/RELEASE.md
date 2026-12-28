Type **/sortitems** in Minecraft and all the chests and barrels within 10 blocks are sorted together, by theme.

- Every theme gets its own chest: wood, stone, nature, colours, decoration, redstone, ores, tools, combat, magic, mob drops, food
- All of one item ends up in one place, and matching stacks are joined. If a theme is too big for one chest it continues in another
- Inside a chest, each kind of wood and each ore starts on its own row when there is room
- Themes run in the same order from the top left chest, and a chest keeps its theme the next time you sort
- Too few chests? Related themes share one. Add empty chests nearby and sort again
- Name a chest **Private** in an anvil and it is never touched. Locked chests, shulker boxes and unopened loot chests are left alone too
- `/sortitems 20` reaches further, up to 32 blocks

Type **/sortinv** and what you carry is sorted too:

- Your best armour goes on, and a shield in your offhand. An elytra you are wearing stays on
- The hotbar is always the same: sword, pickaxe, axe, shovel, bow, blocks, torches, water bucket, food
- Essentials on the left, valuables on the right, matching stacks joined
- Misc stuff goes into chests within 10 blocks: first where the same item already is, then a chest named **Misc**, then one with that type of thing, then any with room. Your best tools, enchanted or named items, valuables, two stacks of blocks and two of food stay with you
- Everything can be changed, for each player separately: **/sortinv settings**, the **Inventory sorter** button in the Escape menu, or press **G**

**Install:** for a Fabric server on Minecraft 26.4. Put **neo-sortitems.jar** and [Fabric API](https://modrinth.com/mod/fabric-api) in the server's `mods` folder and restart it. Players don't need to install anything.

**Optional, in your own game:** put the same jar in your `mods` folder with Fabric API and [Mod Menu](https://modrinth.com/mod/modmenu). The settings then also open from the mods menu, and **V** sorts your inventory. It works in singleplayer worlds too.
