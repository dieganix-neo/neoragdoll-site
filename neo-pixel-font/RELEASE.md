A pixel font drawn on a 16x16 grid, with 1,750 characters:

- English, accented Latin (including Vietnamese), Greek and Cyrillic
- punctuation, currency, maths, fractions, small raised and lowered numbers
- arrows, box lines, blocks, shapes, braille
- chess pieces, cards, dice, music, weather, media buttons and other little pictures

**Install:** download `NEOPixel16-Regular.ttf`, open it and press Install.

**Keep it sharp:** use sizes that are a multiple of 16 px (16, 32, 48, 64).

**On a website:**

```css
@font-face { font-family: "NEO Pixel 16"; src: url("NEOPixel16-Regular.woff2") format("woff2"); }
body { font: 32px/1 "NEO Pixel 16"; }
```

**In a game:** `NEOPixel16-sheet.png` has every character on its own 16x16 tile, and `NEOPixel16-sheet.json` says which tile is which. `NEO-Pixel-16.zip` has all the files.

Not included: Chinese, Japanese, Korean, Arabic, Hebrew and colour emoji.
