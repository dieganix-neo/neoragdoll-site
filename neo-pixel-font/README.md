# NEO Pixel 16

A pixel font drawn on a 16x16 grid. What is in it and how to use it is in [RELEASE.md](RELEASE.md).

- `glyphs/*.txt`: the drawings, `#` is a pixel. Change one here to change the font
- `build.py`: reads the drawings, adds accents, turns and flips arrows, draws lines and blocks, and makes the font files

Needs Python 3:

```
pip install fonttools brotli pillow
python3 build.py    # makes everything in build/
```

The build stops if a drawing's rows don't line up, if a character is drawn twice, or if one is bigger than 16x16.
Change `VERSION` in `build.py` for a new version. Every merge to `main` that changes this folder updates the `neo-pixel-font` release.
