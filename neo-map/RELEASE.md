The server half of the Live World Map on neoragdoll.co.uk/tools:

- Sends the land, the players and the mobs of the Overworld, the Nether and the End to the website
- Shows movement, armour, held items, cracks and placed or broken blocks the moment they happen (on a Raspberry Pi five times a second)
- Lets visitors look along with a player in first or third person, and see their hotbar and inventory (look only)
- Does nothing while nobody has the map open, and never makes the game wait: the visitor's own device draws the picture

**Install:** for a Fabric server on Minecraft 26.4 with Fabric API. Put **neo-map.jar** in the server's `mods` folder and restart it. Players don't need to install anything.

It answers on `127.0.0.1:25578` only, so a tunnel or web server has to pass `/map/` on to it.
