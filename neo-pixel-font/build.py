"""Builds the NEO Pixel 16 font from the drawings in glyphs/.

    pip install fonttools brotli pillow
    python3 build.py            # everything lands in build/

Output: NEOPixel16-Regular.ttf and .woff2, a PNG sheet with one 16x16 tile per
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
FAMILY = 'NEO Pixel 16'
FILE = 'NEOPixel16-Regular'
HERE = Path(__file__).resolve().parent
OUT = HERE / 'build'

SIZE = 16          # the grid
BASELINE = 13      # rows above the baseline
PX = 64            # font units per pixel, so the em is 1024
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
            elif line.strip() and not line.startswith('# ') and block:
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

def shrink(s):
    around = [(dx, dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1)]
    return {(x, y) for x, y in s if all((x + dx, y + dy) in s for dx, dy in around)}

def outline(s):
    return s - shrink(s)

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

# (two rows tall for capitals, three rows tall for small letters)
ABOVE = {
    GRAVE: ('##.. .###', '##.. .##. ..##'),
    ACUTE: ('..## ###.', '..## .##. ##..'),
    CIRCUMFLEX: ('..##.. ##..##', '..##.. .####. ##..##'),
    TILDE: ('.##.## ##.##.', '.##..# ###### #..##.'),
    MACRON: ('###### ######',) * 2,
    BREVE: ('##..## .####.', '##..## ##..## .####.'),
    DOT: ('## ##',) * 2,
    DIAERESIS: ('##..## ##..##',) * 2,
    HOOK: ('###. ..##', '###. ..## .##.'),
    RING: ('.##. #..# .##.',) * 2,
    DOUBLE_ACUTE: ('.##.## ##.##.', '..##.## .##.##. ##.##..'),
    CARON: ('##..## ..##..', '##..## .####. ..##..'),
    DOUBLE_GRAVE: ('##.##. .##.##', '##.##.. .##.##. ..##.##'),
    INVERTED_BREVE: ('.####. ##..##', '.####. ##..## ##..##'),
}
BELOW = {
    DOT_BELOW: (14, '## ##'),
    DIAERESIS_BELOW: (14, '##..## ##..##'),
    RING_BELOW: (13, '.##. #..# .##.'),
    COMMA_BELOW: (14, '.## ##.'),
    CEDILLA: (13, '##. .## ##.'),
    OGONEK: (13, '.## ##. .##'),
    CIRCUMFLEX_BELOW: (14, '..##.. ##..##'),
    BREVE_BELOW: (14, '##..## .####.'),
    TILDE_BELOW: (14, '.##.## ##.##.'),
    MACRON_BELOW: (14, '###### ######'),
}
# Two accents on one letter (Vietnamese and friends) sit side by side
SMALL = {
    GRAVE: '#. .#', ACUTE: '.# #.', CIRCUMFLEX: '.##. #..#', TILDE: '.#.# #.#.', BREVE: '#..# .##.',
    HOOK: '## .#', MACRON: '.... ####', DIAERESIS: '#.# #.#', DOT: '# #', CARON: '#..# .##.', RING: '## ##',
}

def add_accents(base, letter, marks):
    """The letter with its accents, or None when one of them isn't drawn."""
    above = [m for m in marks if m in ABOVE]
    below = [m for m in marks if m in BELOW]
    horn = HORN in marks
    if len(above) + len(below) + horn != len(marks) or len(above) > 2:
        return None
    s, w = set(base), width(base)
    middle = {'h': 2, 'b': 2, 'd': 14, 'k': 2, 'l': 2, 'L': 2, 't': 4}.get(letter, w)
    if letter in 'dtlL' and above == [CARON]:              # ď ť ľ Ľ take an apostrophe
        x = {'l': 3, 'L': 4}.get(letter, w + 1)
        s |= move(pic('.## .## ##.'), x, 2 if letter != 'L' else 3)
        above = []
    if above:
        if letter in 'hbdkl' and min(y for _, y in s) == 2:
            s = {(x, y) for x, y in s if y > 2}            # make room above tall letters
        top = min(y for _, y in s)
        if len(above) == 1:
            low = top >= 5
            art = pic(ABOVE[above[0]][low])
            if above[0] == RING and not low:
                bottom = top                                # Å: the ring rests on the letter
            else:
                bottom = top - 1
        else:
            if any(m not in SMALL for m in above):
                return None
            art = row(pic(SMALL[above[0]]), pic(SMALL[above[1]]))
            bottom = top - 1
        height = max(y for _, y in art) + 1
        s |= move(art, (middle - width(art)) // 2, max(0, bottom - height))
    if horn:
        s |= move(pic('.## .## ##.'), w - 1, max(0, min(y for _, y in base) - 1))
    for m in below:
        y, art = BELOW[m]
        art = pic(art)
        if m == COMMA_BELOW and letter == 'g':             # ģ wears its comma on top
            s |= move(pic('.## ##. ##.'), 3, 1)
        elif m == OGONEK:
            x = {'E': w - 4, 'I': 1, 'i': 0}.get(letter, w - 3)
            s |= move(art, x, y)
        else:
            if letter in 'gpqyj' or max(yy for _, yy in s) >= y - 1 and max(yy for _, yy in s) > 12:
                return None
            s |= move(art, (w - width(art)) // 2, y)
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
    d['ɵ'] = d['o'] | rect(1, 8, 6, 2)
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
                shape = add_accents(d[letter], letter, marks)
                if shape:
                    d[c] = shape
    # Greek tonos goes in front of capitals, and is one accent on top of small letters
    for c, letter in zip('ΆΈΉΊΌΎΏ', 'ΑΕΗΙΟΥΩ'):
        d[c] = row(move(pic('.# ## #.'), 0, 2), d[letter])
    for c in 'ΐΰ':
        base = d['ι' if c == 'ΐ' else 'υ']
        d[c] = trim(base | move(pic('##.#.## ##.#.##'), (width(base) - 7) // 2, 2))
    d['΄'], d['΅'] = d['´'], move(pic('##.#.## ##.#.##'), 0, 2)

    for c, s in d.items():
        ys = [y for _, y in s]
        if len(c) != 1 or width(s) > SIZE or s and (min(ys) < 0 or max(ys) >= SIZE):
            raise SystemExit(f'{c!r} does not fit the 16x16 grid')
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
    d['⇢'] = d['→'] - rect(2, 7, 2, 2) - rect(6, 7, 2, 2)
    d['⇠'], d['⇣'] = flip_x(d['⇢']), turn(d['⇢'])
    d['⇡'] = flip_y(d['⇣'])
    d['⬅'], d['⬇'] = flip_x(d['➡']), turn(d['➡'])
    d['⬆'] = flip_y(d['⬇'])

    # Punctuation
    d['‗'] = rect(0, 11, 8, 2) | rect(0, 14, 8, 2)
    d['‾'] = rect(0, 0, 8, 2)
    d['‖'] = d['∥']
    d['‴'] = row(d['′'], d['′'], d['′'], gap=0)
    d['‵'] = flip_x(d['′'])
    d['‼'], d['⁇'] = row(d['!'], d['!'], gap=2), row(d['?'], d['?'], gap=0)
    d['⁉'], d['⁈'] = row(d['!'], d['?'], gap=2), row(d['?'], d['!'], gap=2)
    d['‥'] = rect(0, 11, 2, 2) | rect(4, 11, 2, 2)
    d['⁂'] = move(pic('#.# .#. #.#'), 4, 3) | move(pic('#.# .#. #.#'), 0, 9) | move(pic('#.# .#. #.#'), 8, 9)
    d['‰'] = d['%'] | rect(12, 10, 3, 3)
    d['‣'] = move(pic('##... ####. ##### ##### ####. ##...'), 0, 5)
    d['Ґ'] = d['Γ'] | rect(6, 1, 2, 2)
    d['ﬁ'] = row(d['f'], d['i'], gap=1)
    d['ﬂ'] = row(d['f'], d['l'], gap=1)

    # Superscripts, subscripts and fractions
    digits = '0123456789'
    up = dict(zip('⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ', digits + '+-=()ni'))
    down = dict(zip('₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₒₓₕₖₗₘₙₚₛₜ', digits + '+-=()aeoxhklmnpst'))
    for c, s in up.items():
        d[c] = move(small['s' + s], 0, 2)
    for c, s in down.items():
        d[c] = move(small['s' + s], 0, 10)
    slash = {(9 - (y - 3) // 2 - 2, y) for y in range(3, 13)}
    for c, (a, b) in {'½': '12', '¼': '14', '¾': '34', '⅐': '17', '⅑': '19', '⅓': '13', '⅔': '23', '⅕': '15',
                      '⅖': '25', '⅗': '35', '⅘': '45', '⅙': '16', '⅚': '56', '⅛': '18', '⅜': '38', '⅝': '58',
                      '⅞': '78', '↉': '03'}.items():
        d[c] = trim(move(small['s' + a], 0, 3) | slash | move(small['s' + b], 7, 8))
    d['⅒'] = trim(move(small['s1'], 0, 3) | slash | move(small['s1'], 6, 8) | move(small['s0'], 10, 8))
    d['⅟'] = trim(move(small['s1'], 0, 3) | slash)

    # Circles
    disc = {(x, y) for y in range(12) for x in range(12)
            if (2 * x - 11) ** 2 + (2 * y - 11) ** 2 <= 146}
    disc = move(disc, 0, 2)
    hole = {(x, y) for x, y in disc if (2 * x - 11) ** 2 + (2 * y - 15) ** 2 <= 66}
    ring = disc - hole
    d['●'], d['○'] = disc, ring
    d['◯'], d['⚪'] = ring, ring
    d['◉'] = d['⦿'] = ring | rect(4, 6, 4, 4)
    d['◎'] = ring | outline(rect(4, 6, 4, 4))
    d['⌀'] = d['∅']
    d['◐'] = ring | {p for p in disc if p[0] < 6}
    d['◑'] = ring | {p for p in disc if p[0] > 5}
    d['◒'] = ring | {p for p in disc if p[1] > 7}
    d['◓'] = ring | {p for p in disc if p[1] < 8}
    d['◌'] = {(x, y) for x, y in outline(disc) if (x // 2 + y // 2) % 2}
    d['⏺'] = disc
    big = move({(x, y) for y in range(14) for x in range(14)
                if (2 * x - 13) ** 2 + (2 * y - 13) ** 2 <= 200}, 0, 1)
    rim = outline(big)
    rising = {(x, y) for x, y in big if x + y in (14, 15)}
    d['⊙'], d['⊖'] = rim | rect(5, 6, 4, 4), rim | rect(0, 7, 14, 2)
    d['⊕'] = d['⊖'] | rect(6, 1, 2, 14)
    d['⊘'], d['⊗'] = rim | rising, rim | rising | {(13 - x, y) for x, y in rising}
    for i in range(10):
        digit = small[f's{i}']
        at = move(digit, 5, 5)
        d[chr(0x24ea if i == 0 else 0x245f + i)] = outline(big) | at
        d[chr(0x24ff if i == 0 else 0x2775 + i)] = big - at

    # Squares, triangles, diamonds
    box = rect(0, 2, 12, 12)
    d['■'], d['□'] = box, box - rect(2, 4, 8, 8)
    d['⬜'], d['▢'] = d['□'], d['□'] - {(0, 2), (11, 2), (0, 13), (11, 13)}
    d['▣'] = d['□'] | rect(4, 6, 4, 4)
    d['▪'], d['▫'] = rect(0, 5, 6, 6), outline(rect(0, 5, 6, 6))
    d['◾'], d['◽'] = rect(0, 4, 8, 8), outline(rect(0, 4, 8, 8))
    d['▬'], d['▭'] = rect(0, 5, 14, 6), rect(0, 5, 14, 6) - rect(2, 7, 10, 2)
    d['▮'], d['▯'] = rect(0, 2, 6, 12), rect(0, 2, 6, 12) - rect(2, 4, 2, 8)
    d['◧'], d['◨'] = d['□'] | rect(0, 2, 6, 12), d['□'] | rect(6, 2, 6, 12)
    d['⬒'], d['⬓'] = d['□'] | rect(0, 2, 12, 6), d['□'] | rect(0, 8, 12, 6)
    tri = {(x, 2 + y) for y in range(12) for x in range(2 * min(y, 11 - y) + 2)}
    d['▶'], d['▷'] = tri, tri - {(x, y) for x, y in tri if 2 <= x < 2 * min(y - 2, 13 - y) - 1}
    little = {(x, 4 + y) for y in range(8) for x in range(2 * min(y, 7 - y) + 1)}
    d['▸'], d['▹'] = little, outline(little)
    for right_, left_, down_, up_ in ('▶◀▼▲', '▷◁▽△', '▸◂▾▴', '▹◃▿▵'):
        d[left_], d[down_] = flip_x(d[right_]), turn(d[right_])
        d[up_] = flip_y(d[down_])
    d['►'], d['◄'] = d['▶'], d['◀']
    d['◣'] = {(x, y) for x, y in box if x <= y - 2}
    d['◢'], d['◤'] = flip_x(d['◣']), flip_y(d['◣'])
    d['◥'] = flip_x(d['◤'])
    d['◆'] = {(x, 1 + y) for y in range(14) for x in range(14)
              if abs(2 * x - 13) + abs(2 * y - 13) <= 14}
    d['◇'] = {p for p in d['◆'] if abs(2 * p[0] - 13) + abs(2 * p[1] - 15) > 8}
    d['◈'] = d['◇'] | {p for p in d['◆'] if abs(2 * p[0] - 13) + abs(2 * p[1] - 15) <= 4}
    d['❖'] = {p for p in d['◆'] if abs(2 * p[0] - 13) != abs(2 * p[1] - 15)}
    d['◊'] = trim({(x, 2 + y) for y in range(12) for x in range(10)
                   if 3 <= abs(2 * x - 9) / 2 * 1.2 + abs(2 * y - 11) / 2 <= 6})

    # Media buttons
    thin = {(x // 2, y) for x, y in tri}
    d['⏩'], d['⏪'] = row(thin, thin, gap=1), flip_x(row(thin, thin, gap=1))
    d['⏭'], d['⏮'] = row(thin, thin, rect(0, 2, 2, 12), gap=0), flip_x(row(thin, thin, rect(0, 2, 2, 12), gap=0))
    d['⏯'] = row(thin, rect(0, 2, 2, 12), rect(0, 2, 2, 12), gap=2)
    d['⏸'] = rect(0, 2, 4, 12) | rect(7, 2, 4, 12)
    d['⏹'] = box
    d['⏏'] = {(x, 2 + y) for y in range(6) for x in range(5 - y, 7 + y)} | rect(0, 10, 12, 3)
    d['⏵'], d['⏴'], d['⏷'], d['⏶'] = d['▶'], d['◀'], d['▼'], d['▲']

    # Tick boxes and dice
    frame = rect(0, 1, 14, 14) - rect(2, 3, 10, 10)
    tick = move(pic('.......# ......## #....##. ##..##.. .####... ..##....'), 3, 5)
    cross = move(d['x'], 3, -1)
    d['☐'], d['☑'], d['☒'] = frame, frame | tick, frame | cross
    d['✅'] = rect(0, 1, 14, 14) - tick
    d['❎'] = rect(0, 1, 14, 14) - cross
    die = outline(rect(0, 1, 14, 14)) - {(0, 1), (13, 1), (0, 14), (13, 14)}
    spots = {1: [(1, 1)], 2: [(0, 0), (2, 2)], 3: [(0, 0), (1, 1), (2, 2)], 4: [(0, 0), (2, 0), (0, 2), (2, 2)]}
    spots[5] = spots[4] + [(1, 1)]
    spots[6] = spots[4] + [(0, 1), (2, 1)]
    for n, places in spots.items():
        d[chr(0x267f + n)] = die.union(*(rect(2 + 4 * x, 3 + 4 * y, 2, 2) for x, y in places))

    # Outlined twins
    for solid, hollow in ('★☆', '♥♡', '♦♢', '♣♧', '♠♤', '✦✧', '♟♙', '♜♖', '♞♘', '♝♗', '♛♕', '♚♔', '⚑⚐'):
        d[hollow] = outline(d[solid])
    d['☼'] = outline(d['☀']) 
    bite = move(big, 5, -3)
    d['☾'] = trim(big - bite)
    d['☽'] = flip_x(d['☾'])
    d['♯'] = d['#']
    d['✖'] = d['✕'] | move(d['✕'], 1)
    d['✏'] = flip_x(d['✎'])
    d['✚'] = d['➕'] = rect(4, 2, 4, 12) | rect(0, 6, 12, 4)
    d['➖'] = rect(0, 6, 12, 4)
    d['✱'] = d['*']

    # Maths
    plus, equals, tilde = d['+'], d['='], d['~']
    def struck(s):
        w = max(width(s), 8)
        return move(s, (w - width(s)) // 2) | move(d['/'], (w - 8) // 2)
    d['∓'] = flip_y(d['±'])
    d['≠'] = struck(equals)
    d['≢'] = struck(d['≡'])
    d['≈'] = move(tilde, 0, -3) | move(tilde, 0, 2)
    d['≃'] = move(tilde, 0, -2) | rect(0, 10, 9, 2)
    d['≅'] = move(tilde, 0, -4) | rect(0, 8, 9, 2) | rect(0, 11, 9, 2)
    d['≉'] = struck(d['≈'])
    d['∼'] = tilde
    d['≥'], d['⩾'] = flip_x(d['≤']), flip_x(d['⩽'])
    d['≪'], d['≫'] = d['<'] | move(d['<'], 5), d['>'] | move(d['>'], 5)
    d['∋'], d['∉'] = flip_x(d['∈']), struck(d['∈'])
    d['∃'] = flip_x(d['E'])
    d['∄'] = struck(d['∃'])
    d['∇'] = flip_y(d['Δ'])
    d['∩'], d['∧'] = flip_y(d['U']), flip_y(d['v'])
    d['⋂'], d['⋃'] = d['∩'], d['U']
    d['⊥'] = flip_y(d['T'])
    d['⊢'] = rect(0, 3, 2, 10) | rect(2, 7, 7, 2)
    d['⊣'] = flip_x(d['⊢'])
    d['⊃'] = flip_x(d['⊂'])
    d['⊄'] = struck(d['⊂'])
    d['⊆'] = move(d['⊂'], 0, -1) | rect(0, 12, 8, 2)
    d['⊇'] = flip_x(d['⊆'])
    d['∵'] = flip_y(d['∴'])
    d['∷'] = rect(0, 5, 2, 2) | rect(5, 5, 2, 2) | rect(0, 10, 2, 2) | rect(5, 10, 2, 2)
    d['∬'] = d['∫'] | move(d['∫'], 5)
    circle = move(pic('.######. ##....## ##....## .######.'), 0, 6)
    d['∮'] = d['∫'] | circle
    d['∛'], d['∜'] = d['√'] | move(small['s3'], 1, 2), d['√'] | move(small['s4'], 1, 2)
    d['⟩'] = flip_x(d['⟨'])
    d['〉'] = d['⟩']
    d['⌉'], d['⌊'] = flip_x(d['⌈']), flip_y(d['⌈'])
    d['⌋'] = flip_x(d['⌊'])
    d['⌐'] = flip_x(d['¬'])

    # Shading, blocks and lines: these fill the whole cell so they join up
    full = rect(0, 0, 16, 16)
    for i in range(8):
        d[chr(0x2581 + i)] = rect(0, 14 - 2 * i, 16, 2 + 2 * i)     # ▁ to █
        d[chr(0x258f - i)] = rect(0, 0, 2 + 2 * i, 16)              # ▏ to █
    d['▀'], d['▐'] = rect(0, 0, 16, 8), rect(8, 0, 8, 16)
    d['▔'], d['▕'] = rect(0, 0, 16, 2), rect(14, 0, 2, 16)
    d['░'] = {(x, y) for x, y in full if x % 4 == (y % 4 // 2) * 2 and y % 2 == 0}
    d['▒'] = {(x, y) for x, y in full if (x + y) % 2 == 0}
    d['▓'] = full - d['░']
    quarter = [rect(0, 0, 8, 8), rect(8, 0, 8, 8), rect(0, 8, 8, 8), rect(8, 8, 8, 8)]
    for c, used in zip('▖▗▘▙▚▛▜▝▞▟', ('2', '3', '0', '023', '03', '012', '013', '1', '12', '123')):
        d[c] = set().union(*(quarter[int(q)] for q in used))
    for i in range(256):
        order = [(0, 0), (0, 1), (0, 2), (1, 0), (1, 1), (1, 2), (0, 3), (1, 3)]
        d[chr(0x2800 + i)] = set().union(*(rect(1 + 5 * x, 1 + 4 * y, 2, 2)
                                           for bit, (x, y) in enumerate(order) if i >> bit & 1))
    for code in range(0x2500, 0x2580):
        d[chr(code)] = box_line(unicodedata.name(chr(code)))


def box_line(name):
    """Draws a line character from what Unicode calls it, such as DOWN HEAVY AND RIGHT LIGHT."""
    words = name.replace('BOX DRAWINGS ', '').replace('-', ' ').split()
    if 'DIAGONAL' in words:
        rising = {(15 - y, y) for y in range(16)} | {(min(15, 16 - y), y) for y in range(16)}
        falling = {(15 - x, y) for x, y in rising}
        if 'CROSS' in words:
            return rising | falling
        return rising if name.endswith('LOWER LEFT') else falling
    if 'DASH' in words:
        count = {'DOUBLE': 2, 'TRIPLE': 3, 'QUADRUPLE': 4}[words[1]]
        thick = 4 if words[0] == 'HEAVY' else 2
        cuts = {2: (range(6, 8), range(14, 16)), 3: (range(4, 5), range(9, 11), range(15, 16)),
                4: (range(3, 4), range(7, 8), range(11, 12), range(15, 16))}[count]
        kept = [i for i in range(16) if not any(i in c for c in cuts)]
        line = {(i, j) for i in kept for j in range(8 - thick // 2, 8 + thick // 2)}
        return line if words[-1] == 'HORIZONTAL' else {(y, x) for x, y in line}
    arms, styles = {}, ('LIGHT', 'HEAVY', 'DOUBLE', 'SINGLE')
    if 'ARC' in words:
        words = ['LIGHT'] + [w for w in words if w not in ('ARC', 'LIGHT')]
        arc = True
    else:
        arc = False
    sides = {'UP': 'u', 'DOWN': 'd', 'LEFT': 'l', 'RIGHT': 'r', 'VERTICAL': 'ud', 'HORIZONTAL': 'lr'}
    groups = ' '.join(words).split(' AND ')
    shared = words[0] if words[0] in styles else None
    for group in groups:
        g = group.split()
        style = next((w for w in g if w in styles), shared)
        for w in g:
            for side in sides.get(w, ''):
                arms[side] = 'LIGHT' if style == 'SINGLE' else style
    if any(s == 'DOUBLE' for s in arms.values()):
        return double_line(arms)
    thickness = {k: 2 if v == 'HEAVY' else 1 for k, v in arms.items()}   # half the width
    out = set()
    reach_x = max((thickness[k] for k in arms if k in 'ud'), default=0)
    reach_y = max((thickness[k] for k in arms if k in 'lr'), default=0)
    for k, t in thickness.items():
        if k == 'u':
            out |= rect(8 - t, 0, 2 * t, 8 + reach_y)
        elif k == 'd':
            out |= rect(8 - t, 8 - reach_y, 2 * t, 8 + reach_y)
        elif k == 'l':
            out |= rect(0, 8 - t, 8 + reach_x, 2 * t)
        else:
            out |= rect(8 - reach_x, 8 - t, 8 + reach_x, 2 * t)
    if arc:
        x, y = (7 if 'r' in arms else 8), (7 if 'd' in arms else 8)
        out.discard((x, y))
        out.add((x + (2 if 'r' in arms else -2), y + (2 if 'd' in arms else -2)))
    return out


def double_line(arms):
    """Paint a wide band for each double arm, then hollow it out where the gap runs."""
    band, gap, single = set(), set(), set()
    has = arms.get
    up_down = has('u') or has('d')
    across = has('l') or has('r')
    half_x = 3 if up_down == 'DOUBLE' else 1 if up_down else 0
    half_y = 3 if across == 'DOUBLE' else 1 if across else 0
    for k in arms:
        double = arms[k] == 'DOUBLE'
        t = 3 if double else 1
        def arm(t, start):
            return {'u': rect(8 - t, 0, 2 * t, 8 + start), 'd': rect(8 - t, 8 - start, 2 * t, 8 + start),
                    'l': rect(0, 8 - t, 8 + start, 2 * t), 'r': rect(8 - start, 8 - t, 8 + start, 2 * t)}[k]
        band |= arm(t, half_y if k in 'ud' else half_x)
        if double:
            other = half_y if k in 'ud' else half_x
            through = ({'u', 'd'} if k in 'ud' else {'l', 'r'}) <= set(arms)
            gap |= arm(1, 1 if other == 3 or through else (-1 if other else 0))
    if not across or not up_down:
        return band - gap
    if 'LIGHT' in arms.values():
        singles = [k for k in arms if arms[k] == 'LIGHT']
        if len(singles) == 2 and len(arms) == 4:                    # ╪ ╫: the single line crosses
            gap -= rect(7, 0, 2, 16) if 'u' in singles else rect(0, 7, 16, 2)
    return band - gap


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

SPACES = {' ': 6, '\u00a0': 6, '\u2002': 8, '\u2003': 16, '\u2004': 5, '\u2005': 4, '\u2006': 3, '\u2007': 10,
          '\u2008': 4, '\u2009': 3, '\u200a': 1, '\u202f': 3, '\u205f': 4, '\u3000': 16, '\u200b': 0, '\ufeff': 0}

def advance(c, shape):
    if joins(c):
        return SIZE
    if 0x2800 <= ord(c) < 0x2900:
        return 10
    return width(shape) + 2                         # one empty pixel on each side


def build_font(shapes):
    names, glyphs, metrics, cmap = ['.notdef'], {}, {}, {}
    missing = rect(0, 3, 8, 10) - rect(2, 5, 4, 6)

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

    glyph('.notdef', missing, 10, 1)
    for c in sorted({**shapes, **SPACES}):
        name = f'uni{ord(c):04X}'
        names.append(name)
        cmap[ord(c)] = name
        if c in SPACES:
            glyph(name, set(), SPACES[c], 0)
        else:
            side = 0 if joins(c) or 0x2800 <= ord(c) < 0x2900 else 1
            glyph(name, shapes[c], advance(c, shapes[c]), side)

    fb = FontBuilder(SIZE * PX, isTTF=True)
    fb.setupGlyphOrder(names)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics(metrics)
    up, below = BASELINE * PX, (SIZE - BASELINE) * PX
    fb.setupHorizontalHeader(ascent=up, descent=-below, lineGap=0)
    fb.setupNameTable({
        'familyName': FAMILY, 'styleName': 'Regular', 'uniqueFontIdentifier': f'{FILE};{VERSION}',
        'fullName': FAMILY, 'psName': FILE, 'version': f'Version {VERSION}',
        'description': 'A pixel font drawn on a 16x16 grid. Sharpest at 16, 32, 48, 64 px and so on.',
        'vendorURL': 'https://neoragdoll.co.uk',
    })
    fb.setupOS2(sTypoAscender=up, sTypoDescender=-below, sTypoLineGap=0, usWinAscent=up, usWinDescent=below,
                sxHeight=8 * PX, sCapHeight=10 * PX, fsSelection=0x40 | 0x80, version=4, fsType=0,
                achVendID='NEO ', ulCodePageRange1=0x9f | 1 << 29)
    fb.font['OS/2'].recalcUnicodeRanges(fb.font)
    fb.setupPost(isFixedPitch=0, underlinePosition=-2 * PX, underlineThickness=PX)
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
    sheet.save(OUT / 'NEOPixel16-sheet.png', optimize=True)
    info = {'name': FAMILY, 'version': VERSION, 'tile': SIZE, 'columns': SHEET_COLUMNS, 'rows': rows,
            'baseline': BASELINE, 'glyphs': where}
    (OUT / 'NEOPixel16-sheet.json').write_text(json.dumps(info, ensure_ascii=False, indent=1), encoding='utf-8')


def main():
    OUT.mkdir(exist_ok=True)
    shapes = build_shapes()
    build_font(shapes)
    build_sheet(shapes)
    files = [f'{FILE}.ttf', f'{FILE}.woff2', 'NEOPixel16-sheet.png', 'NEOPixel16-sheet.json']
    with zipfile.ZipFile(OUT / 'NEO-Pixel-16.zip', 'w', zipfile.ZIP_DEFLATED) as z:
        for name in files:
            z.write(OUT / name, name)
    print(f'{len(shapes)} characters')


if __name__ == '__main__':
    main()
