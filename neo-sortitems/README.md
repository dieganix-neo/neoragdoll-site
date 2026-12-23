# NEO SortItems

A small server mod that adds `/sortitems` to a Fabric 26.4 server. Players join with normal Minecraft.
What it does and how to install it is in [RELEASE.md](RELEASE.md).

It is a mod because a datapack can't add a command of its own; the closest it gets is `/trigger sortitems`.

- `SortItems.java`: the command, and finding the chests
- `Sorter.java`: which theme goes in which chest, and laying each chest out
- `Category.java`: the themes, and what belongs in them
- `ItemOrder.java`: which item comes before which

Needs Java 25 and Python 3:

```
python3 build.py    # makes build/neo-sortitems.jar
python3 test.py     # starts a real server and checks the sorting
```

Every merge to `main` that changes this folder puts the new jar in the `neo-sortitems` release.
