#!/usr/bin/env python3
"""Generates every pixel-art asset for tag.neoragdoll.co.uk (run: python3 tag-src/gen_assets.py).
All art is drawn pixel by pixel from one fixed 32-colour palette, no smoothing, no gradients."""
import random, pathlib
from PIL import Image

OUT = pathlib.Path(__file__).resolve().parent.parent / 'tag' / 'assets'
OUT.mkdir(parents=True, exist_ok=True)

P = {  # the whole palette (32 colours)
 'ink': '#1a1423', 'white': '#f4f1e6', 'lgrey': '#b9b4c2', 'grey': '#7c778a', 'dgrey': '#4a4559', 'night': '#2a2438',
 'red': '#e8433f', 'lred': '#ff8a7a', 'dred': '#9c2233',
 'blue': '#3d7cf5', 'lblue': '#8cc4ff', 'dblue': '#22449e',
 'green': '#3fb33a', 'lgreen': '#9be36a', 'dgreen': '#1f6a2c',
 'yellow': '#f7c22a', 'lyellow': '#ffe98a', 'dyellow': '#a8701a',
 'orange': '#f27a1f', 'brown': '#8a5434', 'dbrown': '#55301f',
 'sky': '#6fc3f0', 'lsky': '#b4e4fa', 'purple': '#8f4ae0', 'lpurple': '#d79bff', 'dpurple': '#4b2a87',
 'cyan': '#46f0e0', 'stone': '#8d8aa6', 'dstone': '#5b5875', 'navy': '#18203a', 'steel': '#5f7090', 'rust': '#b4532a',
}
assert len(P) == 32, len(P)
RGB = {k: tuple(int(v[i:i+2], 16) for i in (1, 3, 5)) + (255,) for k, v in P.items()}

class Canvas:
    def __init__(s, w, h):
        s.w, s.h = w, h
        s.px = [[None] * w for _ in range(h)]
    def set(s, x, y, c):
        if 0 <= x < s.w and 0 <= y < s.h and c:
            s.px[y][x] = c
    def get(s, x, y):
        return s.px[y][x] if 0 <= x < s.w and 0 <= y < s.h else None
    def rect(s, x0, y0, x1, y1, c):  # inclusive
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                s.set(x, y, c)
    def blit(s, o, ox, oy):
        for y in range(o.h):
            for x in range(o.w):
                if o.px[y][x]:
                    s.set(ox + x, oy + y, o.px[y][x])
    def outline(s, c='ink'):
        """1px outline around every opaque pixel (4-neighbour), drawn outside the shape."""
        add = []
        for y in range(s.h):
            for x in range(s.w):
                if s.px[y][x] is None and any(s.get(x + dx, y + dy) not in (None,) and s.get(x + dx, y + dy) != c
                                               for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    add.append((x, y))
        for x, y in add:
            s.px[y][x] = c
    def image(s):
        im = Image.new('RGBA', (s.w, s.h), (0, 0, 0, 0))
        for y in range(s.h):
            for x in range(s.w):
                if s.px[y][x]:
                    im.putpixel((x, y), RGB[s.px[y][x]])
        return im

def save(c, name):
    c.image().save(OUT / name)
    print('wrote', name, c.w, 'x', c.h)

# ---------------------------------------------------------------- characters
# Sheet: 16x16 frames. Columns: idle0 idle1 run0 run1 run2 run3 jump fall tagged0 tagged1
# Rows: player 0..3 (normal outline), then player 0..3 again with the gold "It" outline.
FR = 16
PLAYERS = [('red', 'lred', 'dred'), ('blue', 'lblue', 'dblue'), ('green', 'lgreen', 'dgreen'), ('yellow', 'lyellow', 'dyellow')]

def body(c, w, h, cols, bottom=15, dx=0):
    base, light, dark = cols
    x0 = (FR - w) // 2 + dx; x1 = x0 + w - 1
    y1 = bottom - 1; y0 = y1 - h + 1   # leave the bottom row for the outline
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            # rounded corners: cut 2px corner diagonals
            cx = min(x - x0, x1 - x); cy = min(y - y0, y1 - y)
            if cx + cy < 2:
                continue
            col = base
            if y == y1 or x == x1 or (cx + cy == 2 and (y - y0 > y1 - y or x - x0 > x1 - x)):
                col = dark
            elif y == y0 or x == x0 or (cx + cy == 2):
                col = light
            c.set(x, y, col)
    return x0, y0, x1, y1

def eyes(c, box, kind, look=1):
    x0, y0, x1, y1 = box
    cx = (x0 + x1) // 2 + look
    ey = y0 + max(2, (y1 - y0) // 3)
    if kind == 'x':
        for ex in (cx - 3, cx + 2):
            c.set(ex - 1, ey - 1, 'ink'); c.set(ex + 1, ey + 1, 'ink'); c.set(ex, ey, 'ink')
            c.set(ex + 1, ey - 1, 'ink'); c.set(ex - 1, ey + 1, 'ink')
        return
    for ex in (cx - 3, cx + 2):
        if kind == 'blink':
            c.set(ex, ey + 1, 'ink'); c.set(ex + 1, ey + 1, 'ink')
        else:
            c.rect(ex, ey, ex + 1, ey + 2, 'white')
            if kind == 'up':
                c.set(ex + (1 if look > 0 else 0), ey, 'ink')
            else:
                c.rect(ex + (1 if look > 0 else 0), ey + 1, ex + (1 if look > 0 else 0), ey + 2, 'ink')

def marking(c, box, pid, cols):
    x0, y0, x1, y1 = box
    base, light, dark = cols
    cx = (x0 + x1) // 2
    if pid == 0:    # headband with a little knot at the back
        y = y0 + 1
        for x in range(x0 + 1, x1):
            if c.get(x, y): c.set(x, y, 'white')
        c.set(x0 - 1, y, 'white'); c.set(x0 - 2, y + 1, 'white')
    elif pid == 1:  # antenna
        c.set(cx, y0 - 1, 'dgrey'); c.set(cx, y0 - 2, 'dgrey'); c.set(cx, y0 - 3, 'lblue')
        c.set(cx + 1, y0 - 3, 'white')
    elif pid == 2:  # sprout
        c.set(cx, y0 - 1, 'dgreen'); c.set(cx - 1, y0 - 2, 'lgreen'); c.set(cx - 2, y0 - 2, 'lgreen'); c.set(cx + 1, y0 - 2, 'green')
    elif pid == 3:  # ears
        for ex in (x0 + 1, x1 - 1):
            c.set(ex, y0 - 1, base); c.set(ex, y0 - 2, light)
            c.set(ex + (1 if ex < cx else -1), y0 - 1, base)

def feet(c, positions, y=15):
    for x in positions:
        c.set(x, y, 'ink'); c.set(x + 1, y, 'ink')

def frame(pid, f):
    cols = PLAYERS[pid]
    c = Canvas(FR, FR)
    if f == 'idle0':
        b = body(c, 12, 11, cols); eyes(c, b, 'open')
    elif f == 'idle1':
        b = body(c, 12, 10, cols); eyes(c, b, 'blink')
    elif f.startswith('run'):
        i = int(f[3])
        bob = (0, 1, 0, 1)[i]
        b = body(c, 12, 10 - bob, cols, bottom=14, dx=0); eyes(c, b, 'open', look=2)
        feet(c, [(4, 10), (6, 9), (8, 5), (6, 7)][i] if False else ([4, 10], [6, 9], [8, 5], [7, 6])[i])
    elif f == 'jump':
        b = body(c, 10, 13, cols); eyes(c, b, 'up', look=1)
    elif f == 'fall':
        b = body(c, 14, 10, cols); eyes(c, b, 'open', look=1)
        c.set(b[0] - 1, b[1] + 3, 'ink'); c.set(b[2] + 1, b[1] + 3, 'ink')  # little arms flailing
        c.set(b[0] - 2, b[1] + 2, 'ink'); c.set(b[2] + 2, b[1] + 2, 'ink')
    elif f.startswith('tagged'):
        i = int(f[6])
        b = body(c, 14, 8, cols); eyes(c, b, 'x')
        for (sx, sy) in ([(2, 3), (11, 1)], [(4, 1), (12, 4)])[i]:  # dizzy stars
            c.set(sx, sy, 'lyellow'); c.set(sx - 1, sy, 'yellow'); c.set(sx + 1, sy, 'yellow'); c.set(sx, sy - 1, 'yellow'); c.set(sx, sy + 1, 'yellow')
    marking(c, b, pid, cols)
    return c

FRAMES = ['idle0', 'idle1', 'run0', 'run1', 'run2', 'run3', 'jump', 'fall', 'tagged0', 'tagged1']
sheet = Canvas(FR * len(FRAMES), FR * 8)
for row in range(8):
    pid = row % 4
    for i, f in enumerate(FRAMES):
        fc = frame(pid, f)
        # outline: dark normally, gold on the "It" rows. Outline drawn inside the 16x16 cell
        stars = {(x, y) for y in range(FR) for x in range(FR) if fc.px[y][x] in ('yellow', 'lyellow') and f.startswith('tagged') and y < 6 and pid != 3}
        fc.outline('orange' if row >= 4 else 'ink')
        sheet.blit(fc, i * FR, row * FR)
save(sheet, 'players.png')

# ---------------------------------------------------------------- crown + markers
crown = Canvas(18, 8)
for fi in range(2):
    c = Canvas(9, 8)
    rows = ['.........',
            '.y..y..y.',
            '.yy.y.yy.',
            '.yyyyyyy.',
            '.yrryryy.' if fi == 0 else '.yyryrry.',
            '.YYYYYYY.',
            '.........',
            '.........']
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            c.set(x, y, {'y': 'yellow', 'Y': 'dyellow', 'r': 'red'}.get(ch))
    c.set(1 + fi * 3 + 1, 3, 'lyellow')
    c.outline()
    crown.blit(c, fi * 9, 0)
save(crown, 'crown.png')

# ---------------------------------------------------------------- launch pad (16x10, 3 frames) and teleporter (16x16, 6 frames)
pad = Canvas(48, 10)
for fi, h in enumerate((3, 1, 6)):
    c = Canvas(16, 10)
    base_y = 9
    c.rect(1, base_y - 1, 14, base_y, 'dgrey'); c.rect(2, base_y - 1, 13, base_y - 1, 'grey')
    # spring
    for k in range(h):
        y = base_y - 2 - k
        c.set(5 + (k % 2) * 4, y, 'lgrey'); c.set(6 + (k % 2) * 2, y, 'lgrey'); c.set(10 - (k % 2) * 4, y, 'grey')
    top = base_y - 2 - h
    c.rect(1, top - 1, 14, top, 'orange'); c.rect(2, top - 1, 13, top - 1, 'lyellow')
    for x in range(2, 14, 3):
        c.set(x, top, 'yellow')
    c.outline()
    pad.blit(c, fi * 16, 0)
save(pad, 'launchpad.png')

tele = Canvas(16 * 6, 16)
for fi in range(6):
    c = Canvas(16, 16)
    # stone base
    c.rect(2, 13, 13, 14, 'dstone'); c.rect(3, 13, 12, 13, 'stone')
    # oval swirl
    for y in range(1, 13):
        for x in range(3, 13):
            dx = (x - 7.5) / 4.6; dy = (y - 7) / 6.2
            d = dx * dx + dy * dy
            if d <= 1:
                ring = int(d * 4 + fi * 0.7 + (y // 2) * 0.5) % 3 if fi < 4 else 0
                col = 'dpurple' if d > 0.75 else ('purple', 'lpurple', 'purple')[ring]
                if d < 0.15:
                    col = 'white' if fi < 4 else 'lpurple'
                if fi >= 4:
                    col = 'dpurple' if (x + y + fi) % 2 else 'night'   # "moving" frames: dim dithered
                c.set(x, y, col)
    # sparkles
    sp = [(4, 3), (11, 5), (5, 10), (10, 11)]
    if fi < 4:
        sx, sy = sp[fi]; c.set(sx, sy, 'cyan')
    c.outline()
    tele.blit(c, fi * 16, 0)
save(tele, 'teleporter.png')

# ---------------------------------------------------------------- tilesets (8x8)
# per theme row: 16 solid autotiles (mask bits: 1 top open, 2 right open, 4 bottom open, 8 left open),
# 2 extra inner variants, 4 one-way pieces (left, mid, right, single), 4 decorations, 2 background tiles
THEMES = {
 'meadow': dict(fill='brown', fill2='dbrown', speck='dgrey', cap='green', capl='lgreen', capd='dgreen', edge='ink'),
 'ruins': dict(fill='stone', fill2='dstone', speck='grey', cap='lgrey', capl='white', capd='stone', edge='ink'),
 'foundry': dict(fill='steel', fill2='dgrey', speck='lgrey', cap='yellow', capl='lyellow', capd='ink', edge='ink'),
}
TW = 8

def solid_tile(theme, mask, variant):
    t = THEMES[theme]
    c = Canvas(TW, TW)
    c.rect(0, 0, 7, 7, t['fill'])
    if theme == 'meadow':
        for (x, y) in [(1, 5), (5, 2), (6, 6), (2, 1)][: 2 + variant]:
            c.set(x, y, t['fill2'])
        if variant == 2: c.set(3, 4, 'grey'); c.set(4, 4, 'lgrey')
    elif theme == 'ruins':  # bricks: offset rows
        c.rect(0, 3, 7, 3, t['fill2']); c.rect(0, 7, 7, 7, t['fill2'])
        c.set(3, 0, t['fill2']); c.set(3, 1, t['fill2']); c.set(3, 2, t['fill2'])
        c.set(7, 4, t['fill2']); c.set(7, 5, t['fill2']); c.set(7, 6, t['fill2'])
        c.set(0, 0, 'lgrey') if variant == 1 else None
        if variant == 2: c.set(5, 5, 'dgreen'); c.set(6, 5, 'green')  # moss
    else:  # metal plate with rivets
        c.rect(0, 0, 7, 0, 'lgrey'); c.rect(0, 0, 0, 7, 'lgrey'); c.rect(7, 0, 7, 7, 'dgrey'); c.rect(0, 7, 7, 7, 'dgrey')
        c.set(2, 2, 'lgrey'); c.set(5, 5, 'lgrey')
        if variant == 1: c.rect(2, 4, 5, 4, 'dgrey')
        if variant == 2: c.set(5, 2, 'rust'); c.set(4, 3, 'rust')
    if mask & 1:  # exposed top: cap
        if theme == 'meadow':
            c.rect(0, 1, 7, 3, t['cap']); c.rect(0, 1, 7, 1, t['capl'])
            for x in (1, 4, 6): c.set(x, 4, t['cap'])
            c.set(2, 4, t['capd']); c.set(5, 3, t['capd'])
        elif theme == 'ruins':
            c.rect(0, 1, 7, 2, t['cap']); c.rect(0, 1, 7, 1, t['capl'])
        else:
            for x in range(8):
                on = ((x + 0) // 2) % 2 == 0
                c.set(x, 1, 'yellow' if on else 'ink'); c.set(x, 2, 'yellow' if ((x + 1) // 2) % 2 == 0 else 'ink')
    edge = t['edge']
    if mask & 1: c.rect(0, 0, 7, 0, edge)
    if mask & 4: c.rect(0, 7, 7, 7, edge)
    if mask & 8: c.rect(0, 0, 0, 7, edge)
    if mask & 2: c.rect(7, 0, 7, 7, edge)
    # rounded outer corners
    for bit_a, bit_b, (x, y) in ((1, 8, (1, 1)), (1, 2, (6, 1)), (4, 8, (1, 6)), (4, 2, (6, 6))):
        if mask & bit_a and mask & bit_b:
            c.set(x, y, edge)
            cx = 0 if x == 1 else 7; cy = 0 if y == 1 else 7
            c.px[cy][cx] = None
    return c

def oneway_tile(theme, kind):
    c = Canvas(TW, TW)
    if theme == 'meadow':   # wooden plank
        c.rect(0, 0, 7, 3, 'ink'); c.rect(0, 1, 7, 2, 'brown'); c.rect(0, 1, 7, 1, 'orange')
        c.set(3, 2, 'dbrown')
        if kind in ('mid', 'single'): pass
        c.set(1, 4, 'dbrown'); c.set(6, 4, 'dbrown')
    elif theme == 'ruins':  # stone slab
        c.rect(0, 0, 7, 3, 'ink'); c.rect(0, 1, 7, 2, 'stone'); c.rect(0, 1, 7, 1, 'lgrey'); c.set(4, 2, 'dstone')
    else:                   # metal grate
        c.rect(0, 0, 7, 3, 'ink'); c.rect(0, 1, 7, 1, 'lgrey')
        for x in range(0, 8, 2): c.set(x, 2, 'steel')
        c.set(2, 4, 'dgrey'); c.set(5, 4, 'dgrey')
    if kind in ('left', 'single'):
        c.px[0][0] = None; c.px[3][0] = None; c.set(0, 1, 'ink'); c.set(0, 2, 'ink')
    if kind in ('right', 'single'):
        c.px[0][7] = None; c.px[3][7] = None; c.set(7, 1, 'ink'); c.set(7, 2, 'ink')
    return c

def decor_tile(theme, i):
    c = Canvas(TW, TW)
    if theme == 'meadow':
        if i == 0: c.set(2, 7, 'dgreen'); c.set(2, 6, 'green'); c.set(2, 5, 'red'); c.set(1, 5, 'red'); c.set(3, 5, 'red'); c.set(2, 4, 'red'); c.set(2, 5, 'yellow')
        if i == 1: c.set(5, 7, 'green'); c.set(4, 6, 'green'); c.set(6, 6, 'lgreen'); c.set(5, 6, 'dgreen'); c.set(3, 5, 'green')
        if i == 2: c.rect(2, 6, 5, 7, 'grey'); c.rect(3, 5, 4, 5, 'lgrey'); c.set(2, 5, 'ink') if False else None
        if i == 3: c.set(5, 7, 'dgreen'); c.set(5, 6, 'green'); c.set(5, 5, 'white'); c.set(4, 5, 'white'); c.set(6, 5, 'white'); c.set(5, 4, 'white'); c.set(5, 5, 'yellow')
    elif theme == 'ruins':
        if i == 0: c.rect(3, 4, 4, 7, 'brown'); c.set(3, 3, 'orange'); c.set(4, 3, 'yellow'); c.set(3, 2, 'yellow'); c.set(4, 1, 'lyellow')  # torch
        if i == 1: c.set(1, 7, 'green'); c.set(2, 6, 'dgreen'); c.set(2, 7, 'green'); c.set(6, 7, 'dgreen')
        if i == 2: c.rect(2, 6, 4, 7, 'dstone'); c.set(5, 7, 'stone')
        if i == 3: c.set(4, 7, 'lgrey'); c.set(3, 6, 'white'); c.set(4, 6, 'lgrey'); c.set(5, 6, 'white'); c.set(4, 5, 'lgrey')  # skull-ish rubble
    else:
        if i == 0: c.rect(3, 5, 4, 7, 'dgrey'); c.rect(3, 4, 4, 4, 'red'); c.set(3, 3, 'lred')   # warning light
        if i == 1: c.rect(2, 2, 5, 7, 'rust'); c.rect(2, 3, 5, 3, 'orange'); c.rect(2, 6, 5, 6, 'orange'); c.set(3, 2, 'dgrey')  # barrel
        if i == 2: c.rect(2, 5, 5, 7, 'dgrey'); c.set(3, 5, 'cyan')
        if i == 3: c.set(2, 7, 'lgrey'); c.set(5, 7, 'lgrey'); c.rect(2, 6, 5, 6, 'grey')
    c.outline()
    # keep decoration sitting on the tile bottom: outline below row 7 is cropped by canvas size
    return c

tiles = Canvas(TW * 26, TW * 3)
for ti, th in enumerate(THEMES):
    for m in range(16):
        tiles.blit(solid_tile(th, m, 0), m * TW, ti * TW)
    tiles.blit(solid_tile(th, 0, 1), 16 * TW, ti * TW)
    tiles.blit(solid_tile(th, 0, 2), 17 * TW, ti * TW)
    for k, kind in enumerate(('left', 'mid', 'right', 'single')):
        tiles.blit(oneway_tile(th, kind), (18 + k) * TW, ti * TW)
    for d in range(4):
        tiles.blit(decor_tile(th, d), (22 + d) * TW, ti * TW)
save(tiles, 'tiles.png')

# ---------------------------------------------------------------- backgrounds (384x216, banded and dithered, no smooth gradients)
W, H = 384, 216

def dither_band(c, y0, y1, ca, cb):
    """Fill rows y0..y1 with colour ca and a 2-row checker-dither transition into cb at the bottom."""
    for y in range(y0, y1 + 1):
        for x in range(W):
            col = ca
            if y >= y1 - 1 and (x + y) % 2 == 0: col = cb
            c.set(x, y, col)

def bg_meadow():
    c = Canvas(W, H); r = random.Random(1)
    bands = [('lsky', 0, 70), ('sky', 71, 216)]
    dither_band(c, 0, 72, 'lsky', 'sky'); c.rect(0, 73, W - 1, H - 1, 'sky')
    # sun
    for y in range(-10, 11):
        for x in range(-10, 11):
            if x * x + y * y <= 90: c.set(330 + x, 34 + y, 'lyellow')
            elif x * x + y * y <= 110 and (x + y) % 2 == 0: c.set(330 + x, 34 + y, 'lyellow')
    # clouds: stacked rounded blobs
    def cloud(cx, cy, n):
        for k in range(n):
            bx = cx + k * 9; rr = 7 + (k % 2) * 3
            for y in range(-rr, 1):
                for x in range(-rr, rr + 1):
                    if x * x + y * y <= rr * rr: c.set(bx + x, cy + y, 'white')
        c.rect(cx - 6, cy - 1, cx + (n - 1) * 9 + 6, cy + 1, 'lgrey')
    for cx, cy, n in ((40, 40, 4), (150, 26, 3), (240, 56, 5), (60, 92, 3), (300, 100, 3)):
        cloud(cx, cy, n)
    # far hills (two layers)
    import math
    for x in range(W):
        h1 = int(150 + 14 * math.sin(x / 37) + 8 * math.sin(x / 13 + 1))
        h2 = int(172 + 10 * math.sin(x / 23 + 2) + 5 * math.sin(x / 7))
        for y in range(h1, H): c.set(x, y, 'lgreen' if y > h1 + 1 else 'white')
        for y in range(h2, H): c.set(x, y, 'green' if y > h2 else 'lgreen')
        if x % 29 < 3 and h2 < 190: pass
    for y in range(185, H):
        for x in range(W):
            if (x + y) % 2 == 0 or y > 190: c.set(x, y, 'dgreen')
    return c

def bg_ruins():
    c = Canvas(W, H)
    c.rect(0, 0, W - 1, H - 1, 'night')
    # back wall bricks (big 16x8), dim
    for y in range(0, H):
        for x in range(W):
            row = y // 8; off = 8 if row % 2 else 0
            if y % 8 == 7 or (x + off) % 16 == 15: c.set(x, y, 'ink')
            elif (x * 7 + y * 13) % 53 == 0: c.set(x, y, 'dpurple')
    # arched windows with moonlight
    for wx in (48, 160, 272):
        for y in range(40, 120):
            for x in range(wx, wx + 48):
                dx = x - (wx + 24); top = 64
                inside = (y >= top) or (dx * dx + (y - top) ** 2 <= 24 * 24)
                if inside and abs(dx) < 24:
                    if abs(dx) > 21 or (y > 117): c.set(x, y, 'dstone')
                    else:
                        col = 'navy'
                        if (x + y) % 2 == 0 and y > 100: col = 'dpurple'
                        c.set(x, y, col)
        for y in range(52, 118): c.set(wx + 24, y, 'dstone')
        c.rect(wx + 2, 88, wx + 45, 88, 'dstone')
        # stars in window
        for (sx, sy) in ((wx + 10, 60), (wx + 33, 74), (wx + 15, 98), (wx + 38, 105)):
            c.set(sx, sy, 'white')
    # moon in middle window
    for y in range(-6, 7):
        for x in range(-6, 7):
            if x * x + y * y <= 36 and (x - 3) ** 2 + (y - 2) ** 2 > 20: c.set(160 + 12 + x, 72 + y, 'lyellow')
    # hanging chains/vines
    for vx in (20, 120, 240, 350):
        for y in range(8, 40 + vx % 30):
            c.set(vx, y, 'dgreen' if y % 3 else 'green')
    return c

def bg_foundry():
    c = Canvas(W, H)
    c.rect(0, 0, W - 1, H - 1, 'navy')
    for y in range(H):
        for x in range(W):
            if x % 24 == 0 or y % 24 == 0:
                if (x + y) % 2 == 0: c.set(x, y, 'night')
    # big pipes
    for py in (36, 150):
        c.rect(0, py, W - 1, py + 9, 'dgrey'); c.rect(0, py + 1, W - 1, py + 2, 'steel'); c.rect(0, py + 9, W - 1, py + 9, 'ink')
        for x in range(10, W, 64): c.rect(x, py - 1, x + 3, py + 10, 'steel'); c.rect(x + 3, py - 1, x + 3, py + 10, 'dgrey')
    for px in (70, 300):
        c.rect(px, 0, px + 9, H - 1, 'dgrey'); c.rect(px + 1, 0, px + 2, H - 1, 'steel'); c.rect(px + 9, 0, px + 9, H - 1, 'ink')
    # gears
    import math
    for gx, gy, rr in ((190, 100, 26), (250, 70, 14), (40, 190, 18)):
        for y in range(-rr - 4, rr + 5):
            for x in range(-rr - 4, rr + 5):
                d = math.hypot(x, y); a = math.atan2(y, x)
                tooth = (int((a + math.pi) / (2 * math.pi) * 12)) % 2 == 0
                if d <= rr or (d <= rr + 4 and tooth):
                    col = 'night'
                    if d < rr * 0.35: col = 'navy'
                    if rr * 0.35 <= d < rr * 0.45: col = 'dgrey'
                    c.set(gx + x, gy + y, col)
    # glowing furnace slits at bottom
    return c

save(bg_meadow(), 'bg-meadow.png')
save(bg_ruins(), 'bg-ruins.png')
save(bg_foundry(), 'bg-foundry.png')

# ---------------------------------------------------------------- title logo "TAG!"
LET = {
 'T': ['#######', '#######', '..###..', '..###..', '..###..', '..###..', '..###..', '..###..', '..###..'],
 'A': ['..###..', '.#####.', '###.###', '###.###', '#######', '#######', '###.###', '###.###', '###.###'],
 'G': ['.######', '#######', '###....', '###....', '###.###', '###.###', '###..##', '#######', '.######'],
 '!': ['###', '###', '###', '###', '###', '###', '...', '###', '###'],
}
logo = Canvas(4 + 7 * 3 * 2 + 3 * 2 + 3 * 3 + 4, 9 * 2 + 6)
x = 3
for ch, col, lt in (('T', 'red', 'lred'), ('A', 'blue', 'lblue'), ('G', 'green', 'lgreen'), ('!', 'yellow', 'lyellow')):
    g = LET[ch]
    for gy, row in enumerate(g):
        for gx, v in enumerate(row):
            if v == '#':
                for sy in range(2):
                    for sx in range(2):
                        cc = lt if gy == 0 and sy == 0 else col
                        if gy == len(g) - 1 and sy == 1: cc = 'ink'
                        logo.set(x + gx * 2 + sx, 2 + gy * 2 + sy, cc)
    x += len(g[0]) * 2 + 3
logo.outline()
logo.outline('ink')
save(logo, 'logo.png')
