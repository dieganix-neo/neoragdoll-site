# NEO Pixel 8

A pixel font drawn on a 8x8 grid. What is in it and how to use it is in [RELEASE.md](RELEASE.md).

- `glyphs/*.txt`: the drawings, `#` is a pixel. Change one here to change the font
- `build.py`: reads the drawings, adds accents, turns and flips arrows, draws lines and blocks, and makes the font files

Needs Python 3:

```
pip install fonttools brotli pillow
python3 build.py    # makes everything in build/
```

The build stops if a drawing's rows don't line up, if a character is drawn twice, or if one is bigger than 8x8.
Change `VERSION` in `build.py` for a new version. Every merge to `main` that changes this folder updates the `neo-pixel-font` release.

The website and the apps each have their own copy. After changing the font, build it and copy:

- `build/NEOPixel8-Regular.woff2` over `font/neo-pixel-8.woff2`, `launcher/src/ui/neo-pixel-8.woff2` and `extension/neo-passwords-extension/neo-pixel-8.woff2`
- `build/NEOPixel8-Regular.ttf` over `neo-auto-clicker/src/neo-pixel-8.ttf`, `neo-macro-recorder/src/neo-pixel-8.ttf`, `neo-notes/src/neo-pixel-8.ttf`, `neo-pin/src/neo-pixel-8.ttf`, `neo-timer/src/neo-pixel-8.ttf` and `pc-control/src/neo-pixel-8.ttf`
