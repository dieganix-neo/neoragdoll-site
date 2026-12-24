A pixel font drawn on an 8x8 grid, with 1,746 characters:

- English, accented Latin (including Vietnamese), Greek and Cyrillic
- punctuation, currency, maths, fractions, small raised and lowered numbers
- arrows, box lines, blocks, shapes, braille
- chess pieces, cards, dice, music, weather, media buttons and other little pictures

**Install:** download `NEOPixel8-Regular.ttf`, open it and press Install.

**Keep it sharp:** use sizes that are a multiple of 8 px (8, 16, 24, 32).

**On a website:**

```css
@font-face { font-family: "NEO Pixel 8"; src: url("NEOPixel8-Regular.woff2") format("woff2"); }
body { font: 16px/20px "NEO Pixel 8"; }
```

Box lines and blocks join up when the line height is the same as the font size.

**In a game:** `NEOPixel8-sheet.png` has every character on its own 8x8 tile, and `NEOPixel8-sheet.json` says which tile is which. `NEO-Pixel-8.zip` has all the files.

Not included: Chinese, Japanese, Korean, Arabic, Hebrew and colour emoji.
