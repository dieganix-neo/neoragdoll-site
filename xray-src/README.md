# Xray Pack Maker

The tool at `/tools/xray-pack`: pick blocks, get a resource pack that shows them through walls.

- `/xray-pack.js`, `/xray-pack.css`: the page, and the code that makes the zip in the browser
- `build.py`: makes `/xray/data.json` and `/xray/faces.webp`, the blocks to pick from and what goes in a pack
- `xray.glsl`: spots the corners of a highlight, and brings them in front of everything

The packs work the same way as [NEO Honey Xray](../neo-honey-xray).

When Minecraft or Sodium updates, change the versions in `neo-honey-xray/build.py`, then:

```
pip install pillow
python3 xray-src/build.py    # commit what changes in xray/
```
