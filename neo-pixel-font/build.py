"""Builds the NEO Pixel 8 font from the drawings in glyphs/.

    pip install fonttools brotli pillow
    python3 build.py            # everything lands in build/

Output: NEOPixel8-Regular.ttf and .woff2, a PNG sheet with one 8x8 tile per
character, a JSON file that says which tile is which, and a zip of it all.
"""
import json
import unicodedata
import zipfile
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from PIL import Image

VERSION = '1.0.0'
FAMILY = 'NEO Pixel 8'
FILE = 'NEOPixel8-Regular'
HERE = Path(__file__).resolve().parent
OUT = HERE / 'build'

SIZE = 8           # the grid
BASELINE = 7       # rows above the baseline
PX = 128           # font units per pixel, so the em is 1024
LINE_GAP = 2       # rows between lines of text, unless the app sets its own line height
SHEET_COLUMNS = 32

# A shape is a set of (x, y) pixels, y counted down from the top of the grid.


# ---------- reading the drawings ----------

def read_drawings():
    shapes = {}
    for path in sorted((HERE / 'glyphs').glob('*.txt')):
        block = None
        for number, line in enumerate(path.read_text(encoding='utf-8').splitlines() + [''], 1):
            if line[:1] in '@%' and line[1:2].isdigit():
                top, *names = line[1:].split()
                block = (int(top), names, line[0] == '%', [])
            elif line.strip() and not line.startswith('//') and block:
                cells = line.split()
                if len(cells) != len(block[1]):
                    raise SystemExit(f'{path.name}:{number}: {len(cells)} drawings, expected {len(block[1])}')
                block[3].append(cells)
            elif not line.strip() and block:
                top, names, mirrored, rows = block
                for name, column in zip(names, zip(*rows)):
                    if len({len(c) for c in column}) != 1 or set(''.join(column)) - set('.#'):
                        raise SystemExit(f'{path.name}:{number}: rows of {name} do not line up')
                    if mirrored:
                        column = [c + c[::-1] for c in column]
                    if name in shapes:
                        raise SystemExit(f'{path.name}:{number}: {name} is drawn twice')
                    shapes[name] = {(x, top + y) for y, row in enumerate(column)
                                    for x, c in enumerate(row) if c == '#'}
                block = None
    return shapes


# ---------- moving pixels about ----------

def move(s, dx=0, dy=0):
    return {(x + dx, y + dy) for x, y in s}

def left(s):
    return min((x for x, _ in s), default=0)

def width(s):
    return max((x for x, _ in s), default=-1) + 1

def trim(s):
    return move(s, -left(s))

def flip_x(s):
    return trim({(-x, y) for x, y in s})

def flip_y(s):
    """Upside down, staying on the rows it was on."""
    ys = [y for _, y in s]
    return {(x, min(ys) + max(ys) - y) for x, y in s}

def turn(s):
    """A quarter turn clockwise, centred on the middle of the grid."""
    w = width(s)
    ys = [y for _, y in s]
    middle = min(ys) + max(ys)                       # twice the centre row
    top = (middle + 1 - w) // 2 + (1 if (middle + 1 - w) % 2 else 0)
    return trim({(-y, top + x) for x, y in s})

def rect(x, y, w, h):
    return {(i, j) for i in range(x, x + w) for j in range(y, y + h)}

def rim(s):
    return {(x, y) for x, y in s if not {(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)} <= s}

def row(*parts, gap=1):
    out, x = set(), 0
    for p in parts:
        p = trim(p)
        out |= move(p, x)
        x += width(p) + gap
    return out


# ---------- accents ----------

def pic(text):
    return {(x, y) for y, r in enumerate(text.split()) for x, c in enumerate(r) if c == '#'}

GRAVE, ACUTE, CIRCUMFLEX, TILDE, MACRON, BREVE = '\u0300', '\u0301', '\u0302', '\u0303', '\u0304', '\u0306'
DOT, DIAERESIS, HOOK, RING, DOUBLE_ACUTE, CARON = '\u0307', '\u0308', '\u0309', '\u030a', '\u030b', '\u030c'
DOUBLE_GRAVE, INVERTED_BREVE, HORN, DOT_BELOW = '\u030f', '\u0311', '\u031b', '\u0323'
DIAERESIS_BELOW, RING_BELOW, COMMA_BELOW, CEDILLA = '\u0324', '\u0325', '\u0326', '\u0327'
OGONEK, CIRCUMFLEX_BELOW, BREVE_BELOW, TILDE_BELOW, MACRON_BELOW = '\u0328', '\u032d', '\u032e', '\u0330', '\u0331'

# Drawn on rows 0 and 1; the letter underneath starts on row 2
ABOVE = {
    GRAVE: '#. .#', ACUTE: '.# #.', CIRCUMFLEX: '.#. #.#', TILDE: '.#.# #.#.', MACRON: '####',
    BREVE: '#..# .##.', DOT: '#', DIAERESIS: '#.#', HOOK: '## .#', RING: '.#. #.# .#.',
    DOUBLE_ACUTE: '.#.# #.#.', CARON: '#.# .#.', DOUBLE_GRAVE: '#.#. .#.#', INVERTED_BREVE: '.##. #..#',
}
# Two accents on one letter (Vietnamese and friends) sit side by side
SMALL = {**ABOVE, BREVE: '#.# .#.', MACRON: '###', RING: '## ##'}
# On row 7. The first few hang from the letter, the rest leave a gap, so the letter moves up for them
HANGING = {COMMA_BELOW: '#', CEDILLA: '##', OGONEK: '##'}
APART = {DOT_BELOW: '#', DIAERESIS_BELOW: '#.#', RING_BELOW: '##', CIRCUMFLEX_BELOW: '.##.', BREVE_BELOW: '#..#',
         TILDE_BELOW: '##.#', MACRON_BELOW: '####'}

def squash(s, height):
    """The same shape with some repeated rows taken out, or None if it has too few."""
    top, bottom = min(y for _, y in s), max(y for _, y in s)
    rows = [{x for x, y in s if y == line} for line in range(top, bottom + 1)]
    while len(rows) > height:
        runs = [i for i in range(1, len(rows)) if rows[i] == rows[i - 1]]
        if not runs:
            return None
        # thin out the longest run, so the shape keeps its balance
        def run(i):
            a = b = i
            while a and rows[a - 1] == rows[i]:
                a -= 1
            while b + 1 < len(rows) and rows[b + 1] == rows[i]:
                b += 1
            return b - a
        del rows[max(runs, key=run)]
    return {(x, bottom + 1 - len(rows) + i) for i, row_ in enumerate(rows) for x in row_}

def add_accents(d, letter, marks):
    """The letter with its accents, or None when one of them isn't drawn."""
    above = [m for m in marks if m in ABOVE]
    hanging = [m for m in marks if m in HANGING]
    apart = [m for m in marks if m in APART]
    horn = HORN in marks
    if len(above) + len(hanging) + len(apart) + horn != len(marks) or len(above) > 2 or len(hanging + apart) > 1:
        return None
    s = set(d[letter])
    tall = min(y for _, y in s) < 2
    if letter == 'l' and above == [CARON]:
        return s | move(pic('.# #.'), 2)               # ľ and friends take an apostrophe
    if letter in 'dt' and above == [CARON]:
        return s | move(pic('.# #.'), width(s))
    if letter == 'L' and above == [CARON]:
        return s | move(pic('.# #.'), 2)
    side = letter in 'bhkdf' and bool(above)           # the accent fits beside the tall stem
    if side and above == [MACRON]:
        return None
    if tall and not side and (above or apart or horn):
        s = d.get(letter + ':5') or squash(s, 5)
        if s is None:
            return None
        s = set(s)
    if letter in 'IІΙ' and above:
        s = squash(s, 4)
    if letter in 'ıȷ' and above:
        s = {(x, y) for x, y in s if y > 2}            # a gap under the accent, or it looks like a hook
    if letter in 'HUVWuvwyn' and not apart and any(max(y for _, y in pic(ABOVE[m])) for m in above):
        s = squash(s, 5 if letter == 'y' else 4) or s   # open tops need the gap, or Ĥ turns into Â
    w = width(s)
    if apart:
        if max(y for _, y in s) > 6:
            return None
        if side:
            return None
        if not above:
            if min(y for _, y in s) == 0:
                s = squash(s, 6)
                if s is None:
                    return None
            s = move(s, 0, -1)
    if above:
        if len(above) == 1:
            art = pic(ABOVE[above[0]])
            if above[0] == MACRON:
                art = rect(0, 0, max(3, w), 1)
            elif above[0] == DIAERESIS and w > 3 and w % 2 == 0:
                art = pic('#..#')
            elif above[0] == DOT and w % 2 == 0 and w > 2:
                art = pic('##')
        else:
            if any(m not in SMALL for m in above):
                return None
            art = row(pic(SMALL[above[0]]), pic(SMALL[above[1]]))
        if side:
            x = {'d': 0, 'f': 0}.get(letter, 2)
            if letter == 'd':
                art = {p for p in art if p[0] < 3}
            elif letter == 'f':
                return None
            s |= move(art, x)
        else:
            x = (w - width(art)) // 2
            if above[0] in (ACUTE, DOUBLE_ACUTE) and len(above) == 1 and (w - width(art)) % 2:
                x += 1
            s |= move(art, x)
    if horn:
        s |= move(pic('.# .# #.'), w - 1, min(y for _, y in s if y > 0) - 1 if not above else 1)
    for m in hanging:
        if m == COMMA_BELOW and letter == 'g':         # ģ wears its comma on top
            s |= move(pic('.# #.'), 1)
            continue
        if any(y == 7 for _, y in s):
            return None
        x = {CEDILLA: (w - 1) // 2, COMMA_BELOW: (w - 1) // 2}.get(m, max(0, w - 2 + (w > 1)))
        s |= move(pic(HANGING[m]), x, 7)
    for m in apart:
        art = pic(APART[m])
        if m == DOT_BELOW and w % 2 == 0:
            art = pic('##')
        s |= move(art, (w - width(art)) // 2, 7)
    return trim(s)


# ---------- everything that is built from other drawings ----------

SAME = {
    # Greek
    'Α': 'A', 'Β': 'B', 'Ε': 'E', 'Ζ': 'Z', 'Η': 'H', 'Ι': 'I', 'Κ': 'K', 'Μ': 'M', 'Ν': 'N', 'Ο': 'O',
    'Ρ': 'P', 'Τ': 'T', 'Υ': 'Y', 'Χ': 'X', 'ο': 'o', 'ϲ': 'c', 'ϳ': 'j', 'Ϲ': 'C', 'Ϳ': 'J', 'ϵ': 'є',
    # Cyrillic
    'А': 'A', 'В': 'B', 'Г': 'Γ', 'Е': 'E', 'К': 'K', 'М': 'M', 'Н': 'H', 'О': 'O', 'П': 'Π', 'Р': 'P',
    'С': 'C', 'Т': 'T', 'Ф': 'Φ', 'Х': 'X', 'Ѕ': 'S', 'І': 'I', 'Ј': 'J', 'а': 'a', 'е': 'e', 'к': 'ĸ',
    'о': 'o', 'р': 'p', 'с': 'c', 'у': 'y', 'х': 'x', 'ѕ': 's', 'і': 'i', 'ј': 'j', 'һ': 'h', 'Һ': 'h',
    'Ү': 'Y', 'ү': 'γ', 'Ә': 'Ə', 'ә': 'ə', 'Ө': 'Θ', 'ө': 'ɵ', 'Ԛ': 'Q', 'ԛ': 'q', 'Ԝ': 'W', 'ԝ': 'w',
    'Ӏ': 'l', 'ӏ': 'l',
    # Latin
    'Ð': 'Đ', 'Ɖ': 'Đ',
    # Signs
    'µ': 'μ', '\u2126': 'Ω', '\u212a': 'K', '∆': 'Δ', '∏': 'Π', '∑': 'Σ', '−': '-', '‐': '-', '‑': '-',
    '⁃': '-', '∣': '|', '∕': '/', '⁄': '/', '∖': '\\', '⧵': '\\', '∙': '·', '⋅': '·', '‧': '·',
    '∘': '°', '⋆': '✦', '∪': 'U', '∨': 'v', '⊤': 'T', '⋯': '…', '➔': '→', '➜': '→', '⟶': '→', '⏎': '↵',
    '✔': '✓', '✘': '✗', '❤': '♥', '⚫': '●', '⬤': '●', '⬛': '■', '\u037e': ';', '\u0387': '·', '‒': '–',
    'ʼ': '’', 'ʻ': '‘', 'ˈ': "'", 'ʹ': '′', 'ʺ': '″', '〈': '⟨', '❅': '❄', '∶': ':',
}

def build_shapes():
    d = read_drawings()
    small = {k: trim(d.pop(k)) for k in list(d) if len(k) == 2}     # s0, s1, sa...
    d = {k: trim(v) for k, v in d.items()}
    d['ɵ'] = d['o'] | rect(0, 4, 4, 1)
    for new, old in SAME.items():
        if new != old and old in d:
            d[new] = d[old]

    shapes_and_symbols(d, small)
    for new, old in SAME.items():
        if new != old and new not in d:
            d[new] = d[old]

    # Every accented letter Unicode can take apart into a letter and accents we have
    for start, end in ((0xc0, 0x250), (0x370, 0x530), (0x1e00, 0x1f00)):
        for code in range(start, end):
            c = chr(code)
            parts = unicodedata.normalize('NFD', c)
            if c in d or len(parts) < 2:
                continue
            letter = {'i': 'ı', 'j': 'ȷ', 'і': 'ı', 'ј': 'ȷ'}.get(parts[0], parts[0])
            if letter in 'ıȷ' and not any(m in ABOVE for m in parts[1:]):
                letter = parts[0]
            marks = list(parts[1:])
            if c in 'ĢģĶķĻļŅņŖŗ':
                marks = [COMMA_BELOW]
            if letter in d:
                shape = add_accents(d, letter, marks)
                if shape:
                    d[c] = shape
    # Greek tonos goes in front of capitals, and is one accent on top of small letters
    for c, letter in zip('ΆΈΉΊΌΎΏ', 'ΑΕΗΙΟΥΩ'):
        d[c] = row(pic('# #'), d[letter])
    for c in 'ΐΰ':
        base = d['ι' if c == 'ΐ' else 'υ']
        d[c] = trim({p for p in base if p[1] > 2} | move(pic('..#.. #...#'), (width(base) - 5) // 2))
    d['΄'], d['΅'] = d['´'], pic('..#.. #...#')

    d = {c: s for c, s in d.items() if not c.endswith(':5')}
    for c, s in d.items():
        ys = [y for _, y in s]
        if len(c) != 1 or width(s) > SIZE or s and (min(ys) < 0 or max(ys) >= SIZE):
            raise SystemExit(f'{c!r} does not fit the 8x8 grid')
    return d


def shapes_and_symbols(d, small):
    # Arrows
    d['↓'], d['←'] = turn(d['→']), flip_x(d['→'])
    d['↑'] = flip_y(d['↓'])
    d['↖'], d['↘'] = flip_x(d['↗']), flip_y(d['↗'])
    d['↙'] = flip_x(d['↘'])
    d['↕'] = turn(d['↔'])
    d['⇓'], d['⇐'] = turn(d['⇒']), flip_x(d['⇒'])
    d['⇑'], d['⇕'] = flip_y(d['⇓']), turn(d['⇔'])
    d['↪'], d['↤'], d['↞'] = flip_x(d['↩']), flip_x(d['↦']), flip_x(d['↠'])
    d['↧'], d['↡'] = turn(d['↦']), turn(d['↠'])
    d['↥'], d['↟'] = flip_y(d['↧']), flip_y(d['↡'])
    d['↳'] = flip_x(d['↵'])
    d['↺'] = flip_x(d['↻'])
    d['⇆'] = flip_x(d['⇄'])
    d['⇅'] = turn(d['⇄'])
    d['⇢'] = d['→'] - {(1, 3), (3, 3)}
    d['⇠'], d['⇣'] = flip_x(d['⇢']), turn(d['⇢'])
    d['⇡'] = flip_y(d['⇣'])
    d['⬅'], d['⬇'] = flip_x(d['➡']), turn(d['➡'])
    d['⬆'] = flip_y(d['⬇'])

    # Punctuation
    d['‗'] = rect(0, 5, 5, 1) | rect(0, 7, 5, 1)
    d['‾'] = rect(0, 0, 5, 1)
    d['‖'] = d['∥']
    d['‴'] = row(d['′'], d['′'], d['′'], gap=1)
    d['‵'] = flip_x(d['′'])
    d['‼'], d['⁇'] = row(d['!'], d['!'], gap=1), pic('###.### ..#...# ..#...# .#...#. .#...#. ....... .#...#.')
    d['⁉'], d['⁈'] = row(d['!'], d['?'], gap=1), row(d['?'], d['!'], gap=1)
    d['‥'] = move(pic('#.#'), 0, 6)
    d['⁂'] = pic('...#... ..###.. ...#... ....... .#...#. ###.### .#...#.')
    d['‰'] = pic('##..#.. ##..#.. ...#... ..#.... .#..... #..#.## #..#.##')
    d['‣'] = move(pic('#.. ##. ### ##. #..'), 0, 1)
    d['Ґ'] = squash(d['Γ'], 6) | {(4, 0)}
    d['ﬁ'], d['ﬂ'] = row(d['f'], d['i']), row(d['f'], d['l'])

    # Superscripts, subscripts and fractions
    digits = '0123456789'
    up = dict(zip('⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ', digits + '+-=()ni'))
    down = dict(zip('₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₒₓₕₖₗₘₙₚₛₜ', digits + '+-=()aeoxhklmnpst'))
    for c, s in up.items():
        d[c] = small['s' + s]
    for c, s in down.items():
        d[c] = move(small['s' + s], 0, 4)
    slash = rect(4, 0, 1, 4) | rect(3, 4, 1, 4)
    for c, (a, b) in {'½': '12', '¼': '14', '¾': '34', '⅐': '17', '⅑': '19', '⅓': '13', '⅔': '23', '⅕': '15',
                      '⅖': '25', '⅗': '35', '⅘': '45', '⅙': '16', '⅚': '56', '⅛': '18', '⅜': '38', '⅝': '58',
                      '⅞': '78', '↉': '03'}.items():
        d[c] = trim(move(small['s' + a], 3 - width(small['s' + a])) | slash | move(small['s' + b], 5, 4))
    d['⅒'] = small['s1'] | {(4, 0), (3, 1), (3, 2), (2, 3), (1, 4), (1, 5), (0, 6)} | move(pic('.# ## .# .#'), 2, 4) | move(small['s0'], 5, 4)
    d['⅟'] = trim(move(small['s1'], 1) | slash)

    # Circles
    disc = pic('..###.. .#####. ####### ####### ####### .#####. ..###..')
    ring = rim(disc)
    d['●'], d['○'] = disc, ring
    d['◯'], d['⚪'] = ring, ring
    d['◉'] = d['⦿'] = ring | rect(2, 2, 3, 3)
    d['◎'] = ring | pic('....... ....... ..###.. ..#.#.. ..###..')
    d['⊙'] = ring | {(3, 3)}
    d['⊖'] = ring | rect(0, 3, 7, 1)
    d['⊕'] = d['⊖'] | rect(3, 0, 1, 7)
    rising = {(6 - i, i) for i in range(1, 6)}
    d['⊘'], d['⊗'] = ring | rising, ring | rising | flip_y(rising)
    d['⌀'] = d['∅']
    d['◐'], d['◑'] = ring | {p for p in disc if p[0] < 4}, ring | {p for p in disc if p[0] > 2}
    d['◒'], d['◓'] = ring | {p for p in disc if p[1] > 2}, ring | {p for p in disc if p[1] < 4}
    d['◌'] = {(x, y) for x, y in ring if (x + y) % 2}
    d['⏺'] = disc
    big = pic('..####.. .######. ######## ######## ######## ######## .######. ..####..')
    for i in range(10):
        digit = move(small[f's{i}'], 3 if i == 1 else 2, 2)
        d[chr(0x24ea if i == 0 else 0x245f + i)] = rim(big) | digit
        d[chr(0x24ff if i == 0 else 0x2775 + i)] = big - digit

    # Squares, triangles, diamonds
    box = rect(0, 0, 7, 7)
    d['■'], d['□'] = box, rim(box)
    d['⬜'], d['▢'] = d['□'], d['□'] - {(0, 0), (6, 0), (0, 6), (6, 6)}
    d['▣'] = d['□'] | rect(2, 2, 3, 3)
    d['▪'], d['▫'] = rect(0, 2, 3, 3), rim(rect(0, 2, 3, 3))
    d['◾'], d['◽'] = rect(0, 1, 5, 5), rim(rect(0, 1, 5, 5))
    d['▬'], d['▭'] = rect(0, 2, 7, 3), rim(rect(0, 2, 7, 3))
    d['▮'], d['▯'] = rect(0, 0, 4, 7), rim(rect(0, 0, 4, 7))
    d['◧'], d['◨'] = d['□'] | rect(0, 0, 3, 7), d['□'] | rect(4, 0, 3, 7)
    d['⬒'], d['⬓'] = d['□'] | rect(0, 0, 7, 3), d['□'] | rect(0, 4, 7, 3)
    d['▶'] = {(x, y) for y in range(7) for x in range(2 * min(y, 6 - y) + 1)}
    d['▷'] = rim(d['▶'])
    d['▸'] = {(x, 1 + y) for y in range(5) for x in range(min(y, 4 - y) + 1)}
    d['▹'] = rim(d['▸'])
    for right_, left_, down_, up_ in ('▶◀▼▲', '▷◁▽△', '▸◂▾▴', '▹◃▿▵'):
        d[left_], d[down_] = flip_x(d[right_]), turn(d[right_])
        d[up_] = flip_y(d[down_])
    d['►'], d['◄'] = d['▶'], d['◀']
    d['◣'] = {(x, y) for x, y in box if x <= y}
    d['◢'], d['◤'] = flip_x(d['◣']), flip_y(d['◣'])
    d['◥'] = flip_x(d['◤'])
    d['◆'], d['◇'] = d['♦'], d['♢']
    d['◈'] = d['◇'] | pic('....... ....... ...#... ..###.. ...#...')
    d['❖'] = {(x, y) for x, y in d['◆'] if abs(x - 3) != abs(y - 3)}
    d['◊'] = pic('..#.. .#.#. .#.#. #...# .#.#. .#.#. ..#..')

    # Media buttons
    thin = {(x, y) for y in range(7) for x in range(min(y, 6 - y) + 1)}
    slim = {(x, y) for y in range(7) for x in range((min(y, 6 - y) + 2) // 2 + (y == 3))}
    bar = rect(0, 0, 1, 7)
    d['⏩'] = row(thin, move(thin, 0), gap=0)
    d['⏪'] = flip_x(d['⏩'])
    d['⏭'] = row(slim, slim, bar, gap=0)
    d['⏮'] = flip_x(d['⏭'])
    d['⏯'] = row(slim, bar, bar)
    d['⏸'] = rect(0, 0, 2, 7) | rect(4, 0, 2, 7)
    d['⏹'] = box
    d['⏏'] = pic('...#... ..###.. .#####. ####### ....... ####### #######')
    d['⏵'], d['⏴'], d['⏷'], d['⏶'] = d['▶'], d['◀'], d['▼'], d['▲']

    # Tick boxes and dice
    full = rect(0, 0, 8, 8)
    frame = rim(full)
    tick = pic('........ ........ .....#.. ..#.#... ...#....')
    cross = pic('........ ........ ..#..#.. ...##... ...##... ..#..#..')
    d['☐'], d['☑'], d['☒'] = frame, frame | tick, frame | cross
    d['✅'], d['❎'] = full - tick, full - cross
    die = box - {(0, 0), (6, 0), (0, 6), (6, 6)}
    spots = {1: [(1, 1)], 2: [(0, 0), (2, 2)], 3: [(0, 0), (1, 1), (2, 2)], 4: [(0, 0), (2, 0), (0, 2), (2, 2)]}
    spots[5] = spots[4] + [(1, 1)]
    spots[6] = spots[4] + [(0, 1), (2, 1)]
    for n, places in spots.items():
        d[chr(0x267f + n)] = die - {(1 + 2 * x, 1 + 2 * y) for x, y in places}

    # Twins
    d['☽'] = flip_x(d['☾'])
    d['♯'] = d['#']
    d['✖'] = d['✕'] | move(d['✕'], 1)
    d['✏'] = flip_x(d['✎'])
    d['✚'] = d['➕'] = rect(2, 0, 3, 7) | rect(0, 2, 7, 3)
    d['➖'] = rect(0, 2, 7, 3)
    d['✱'] = d['*']

    # Maths
    equals = d['=']
    def struck(s):
        w = max(width(s), 5)
        return move(s, (w - width(s)) // 2) | move(d['/'], (w - 5) // 2)
    wave = pic('.##.# #.##.')
    d['∓'] = flip_y(d['±'])
    d['≠'] = struck(equals)
    d['≢'] = struck(d['≡'])
    d['≈'] = move(wave, 0, 1) | move(wave, 0, 4)
    d['≃'] = move(wave, 0, 1) | rect(0, 4, 5, 1)
    d['≅'] = wave | rect(0, 3, 5, 1) | rect(0, 5, 5, 1)
    d['≉'] = struck(d['≈'])
    d['∼'] = d['~']
    d['≥'], d['⩾'] = flip_x(d['≤']), flip_x(d['⩽'])
    d['≪'], d['≫'] = d['<'] | move(d['<'], 3), d['>'] | move(d['>'], 3)
    d['∋'], d['∉'] = flip_x(d['∈']), struck(d['∈'])
    d['∃'] = flip_x(d['E'])
    d['∄'] = struck(d['∃'])
    d['∇'] = flip_y(d['Δ'])
    d['∩'], d['∧'] = flip_y(d['U']), flip_y(d['v'])
    d['⋂'], d['⋃'] = d['∩'], d['U']
    d['⊥'] = flip_y(d['T'])
    d['⊢'] = rect(0, 0, 1, 7) | rect(1, 3, 4, 1)
    d['⊣'] = flip_x(d['⊢'])
    d['⊃'] = flip_x(d['⊂'])
    d['⊄'] = struck(d['⊂'])
    d['⊆'] = move(d['⊂'], 0, -1) | rect(0, 6, 4, 1)
    d['⊇'] = flip_x(d['⊆'])
    d['∵'] = flip_y(d['∴'])
    d['∷'] = {(0, 1), (3, 1), (0, 5), (3, 5)}
    d['∬'] = d['∫'] | move(d['∫'], 3)
    d['∛'], d['∜'] = d['√'] | small['s3'], d['√'] | small['s4']
    d['⟩'] = flip_x(d['⟨'])
    d['〉'] = d['⟩']
    d['⌉'], d['⌊'] = flip_x(d['⌈']), flip_y(d['⌈'])
    d['⌋'] = flip_x(d['⌊'])
    d['⌐'] = flip_x(d['¬'])

    # Shading, blocks and lines: these fill the whole cell so they join up
    for i in range(8):
        d[chr(0x2581 + i)] = rect(0, 7 - i, 8, 1 + i)     # ▁ to █
        d[chr(0x258f - i)] = rect(0, 0, 1 + i, 8)              # ▏ to █
    d['▀'], d['▐'] = rect(0, 0, 8, 4), rect(4, 0, 4, 8)
    d['▔'], d['▕'] = rect(0, 0, 8, 1), rect(7, 0, 1, 8)
    d['░'] = {(x, y) for x, y in full if x % 4 == y % 4 and y % 2 == 0}
    d['▒'] = {(x, y) for x, y in full if (x + y) % 2 == 0}
    d['▓'] = full - d['░']
    quarter = [rect(0, 0, 4, 4), rect(4, 0, 4, 4), rect(0, 4, 4, 4), rect(4, 4, 4, 4)]
    for c, used in zip('▖▗▘▙▚▛▜▝▞▟', ('2', '3', '0', '023', '03', '012', '013', '1', '12', '123')):
        d[c] = set().union(*(quarter[int(q)] for q in used))
    for i in range(256):
        order = [(0, 0), (0, 1), (0, 2), (1, 0), (1, 1), (1, 2), (0, 3), (1, 3)]
        d[chr(0x2800 + i)] = set().union(*({(1 + 2 * x, 2 * y)}
                                           for bit, (x, y) in enumerate(order) if i >> bit & 1))
    for code in range(0x2500, 0x2580):
        d[chr(code)] = box_line(unicodedata.name(chr(code)))


def box_line(name):
    """Draws a line character from what Unicode calls it, such as DOWN HEAVY AND RIGHT LIGHT."""
    words = name.replace('BOX DRAWINGS ', '').replace('-', ' ').split()
    if 'DIAGONAL' in words:
        rising = {(7 - y, y) for y in range(8)}
        falling = {(y, y) for y in range(8)}
        if 'CROSS' in words:
            return rising | falling
        return rising if name.endswith('LOWER LEFT') else falling
    if 'DASH' in words:
        cells = {'DOUBLE': (0, 1, 2, 4, 5, 6), 'TRIPLE': (0, 1, 3, 4, 6), 'QUADRUPLE': (0, 2, 4, 6)}[words[1]]
        line = {(i, j) for i in cells for j in STROKES[words[0]]}
        return line if words[-1] == 'HORIZONTAL' else {(y, x) for x, y in line}
    arc = 'ARC' in words
    if arc:
        words = ['LIGHT'] + [w for w in words if w not in ('ARC', 'LIGHT')]
    sides = {'UP': 'u', 'DOWN': 'd', 'LEFT': 'l', 'RIGHT': 'r', 'VERTICAL': 'ud', 'HORIZONTAL': 'lr'}
    styles = ('LIGHT', 'HEAVY', 'DOUBLE', 'SINGLE')
    shared = words[0] if words[0] in styles else None
    arms = {}
    for group in ' '.join(words).split(' AND '):
        g = group.split()
        style = next((w for w in g if w in styles), shared)
        for w in g:
            for side in sides.get(w, ''):
                arms[side] = 'LIGHT' if style == 'SINGLE' else style

    def lines(which):
        used = [i for k in which if k in arms for i in STROKES[arms[k]]]
        return (min(used), max(used)) if used else (3, 3)

    across, up_down = lines('lr'), lines('ud')
    band, gap = set(), set()
    for k, style in arms.items():
        first, last = across if k in 'ud' else up_down
        ends = range(0, last + 1) if k in 'ul' else range(first, 8)
        width_ = range(2, 5) if style == 'DOUBLE' else STROKES[style]
        band |= {(i, j) if k in 'ud' else (j, i) for i in width_ for j in ends}
        if style == 'DOUBLE':
            other = [arms[o] for o in ('lr' if k in 'ud' else 'ud') if o in arms]
            meets = not other or 'DOUBLE' in other or {'u': 'd', 'd': 'u', 'l': 'r', 'r': 'l'}[k] in arms
            ends = range(0, 4 if meets else 3) if k in 'ul' else range(3 if meets else 4, 8)
            gap |= {(3, j) if k in 'ud' else (j, 3) for j in ends}
    if len(arms) == 4 and sorted(arms.values()) == ['DOUBLE', 'DOUBLE', 'LIGHT', 'LIGHT']:
        gap.discard((3, 3))                             # the single line runs through the double one
    if arc:
        band.discard((3, 3))
    return band - gap


# Which rows (or columns) of the cell each kind of line uses
STROKES = {'LIGHT': (3,), 'HEAVY': (3, 4), 'DOUBLE': (2, 4)}


# ---------- font files ----------

def contours(shape):
    """Outlines of the shape, so neighbouring pixels leave no seams."""
    edges = {}
    for x, y in shape:
        for near, a, b in (((x, y - 1), (x, y), (x + 1, y)), ((x + 1, y), (x + 1, y), (x + 1, y + 1)),
                           ((x, y + 1), (x + 1, y + 1), (x, y + 1)), ((x - 1, y), (x, y + 1), (x, y))):
            if near not in shape:
                edges.setdefault(a, []).append(b)
    loops = []
    while edges:
        start = min(edges)
        path, at, heading = [start], start, None
        while True:
            options = edges[at]
            if len(options) == 1:
                nxt = options[0]
            else:                                   # two pixels touch at a corner: turn right, keep them apart
                right = (-heading[1], heading[0])
                nxt = next(o for o in options if (o[0] - at[0], o[1] - at[1]) == right)
            options.remove(nxt)
            if not options:
                del edges[at]
            new = (nxt[0] - at[0], nxt[1] - at[1])
            if new == heading:
                path[-1] = nxt
            else:
                path.append(nxt)
            at, heading = nxt, new
            if at == start:
                break
        path.pop()
        loops.append(path)
    return loops


def joins(c):
    return 0x2500 <= ord(c) < 0x25a0

SPACES = {' ': 4, '\u00a0': 4, '\u2002': 4, '\u2003': 8, '\u2004': 3, '\u2005': 2, '\u2006': 1, '\u2007': 6,
          '\u2008': 2, '\u2009': 2, '\u200a': 1, '\u202f': 2, '\u205f': 2, '\u3000': 8, '\u200b': 0, '\ufeff': 0}

def advance(c, shape):
    if joins(c):
        return SIZE
    if 0x2800 <= ord(c) < 0x2900:
        return 5
    return width(shape) + 1                         # one empty pixel on the right


def build_font(shapes):
    names, glyphs, metrics, cmap = ['.notdef'], {}, {}, {}
    missing = rim(rect(0, 0, 5, 7))

    def glyph(name, shape, adv, dx):
        pen = TTGlyphPen(None)
        for loop in contours(shape):
            points = [((x + dx) * PX, (BASELINE - y) * PX) for x, y in loop]
            pen.moveTo(points[0])
            for p in points[1:]:
                pen.lineTo(p)
            pen.closePath()
        glyphs[name] = pen.glyph()
        metrics[name] = (adv * PX, (left(shape) + dx) * PX if shape else 0)

    glyph('.notdef', missing, 6, 0)
    for c in sorted({**shapes, **SPACES}):
        name = f'uni{ord(c):04X}'
        names.append(name)
        cmap[ord(c)] = name
        if c in SPACES:
            glyph(name, set(), SPACES[c], 0)
        else:
            glyph(name, shapes[c], advance(c, shapes[c]), 0)

    fb = FontBuilder(SIZE * PX, isTTF=True)
    fb.setupGlyphOrder(names)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics(metrics)
    up, below = BASELINE * PX, (SIZE - BASELINE) * PX
    fb.setupHorizontalHeader(ascent=up, descent=-below, lineGap=LINE_GAP * PX)
    fb.setupNameTable({
        'familyName': FAMILY, 'styleName': 'Regular', 'uniqueFontIdentifier': f'{FILE};{VERSION}',
        'fullName': FAMILY, 'psName': FILE, 'version': f'Version {VERSION}',
        'description': 'A pixel font drawn on an 8x8 grid. Sharpest at 8, 16, 24, 32 px and so on.',
        'vendorURL': 'https://neoragdoll.co.uk',
    })
    fb.setupOS2(sTypoAscender=up, sTypoDescender=-below, sTypoLineGap=LINE_GAP * PX, usWinAscent=up, usWinDescent=below,
                sxHeight=5 * PX, sCapHeight=7 * PX, fsSelection=0x40 | 0x80, version=4, fsType=0,
                achVendID='NEO ', ulCodePageRange1=0x9f | 1 << 29)
    fb.font['OS/2'].recalcUnicodeRanges(fb.font)
    fb.setupPost(isFixedPitch=0, underlinePosition=-PX, underlineThickness=PX)
    fb.font['head'].created = fb.font['head'].modified = 3880000000     # same drawings, same file
    fb.font.recalcTimestamp = False
    fb.save(OUT / f'{FILE}.ttf')
    font = TTFont(OUT / f'{FILE}.ttf', recalcTimestamp=False)
    font.flavor = 'woff2'
    font.save(OUT / f'{FILE}.woff2')


def build_sheet(shapes):
    order = sorted(shapes)
    rows = -(-len(order) // SHEET_COLUMNS)
    sheet = Image.new('RGBA', (SHEET_COLUMNS * SIZE, rows * SIZE), (255, 255, 255, 0))
    where = {}
    for i, c in enumerate(order):
        col, line = i % SHEET_COLUMNS, i // SHEET_COLUMNS
        shape = shapes[c]
        dx = 0 if joins(c) else (SIZE - width(shape)) // 2
        for x, y in shape:
            sheet.putpixel((col * SIZE + dx + x, line * SIZE + y), (255, 255, 255, 255))
        where[c] = {'code': f'U+{ord(c):04X}', 'column': col, 'row': line, 'left': dx, 'width': width(shape),
                    'advance': advance(c, shape)}
    sheet.save(OUT / 'NEOPixel8-sheet.png', optimize=True)
    info = {'name': FAMILY, 'version': VERSION, 'tile': SIZE, 'columns': SHEET_COLUMNS, 'rows': rows,
            'baseline': BASELINE, 'glyphs': where}
    (OUT / 'NEOPixel8-sheet.json').write_text(json.dumps(info, ensure_ascii=False, indent=1), encoding='utf-8')


def main():
    OUT.mkdir(exist_ok=True)
    shapes = build_shapes()
    build_font(shapes)
    build_sheet(shapes)
    files = [f'{FILE}.ttf', f'{FILE}.woff2', 'NEOPixel8-sheet.png', 'NEOPixel8-sheet.json']
    with zipfile.ZipFile(OUT / 'NEO-Pixel-8.zip', 'w', zipfile.ZIP_DEFLATED) as z:
        for name in files:
            z.write(OUT / name, name)
    print(f'{len(shapes)} characters')


if __name__ == '__main__':
    main()
