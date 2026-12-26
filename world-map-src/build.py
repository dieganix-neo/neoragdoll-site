#!/usr/bin/env python3
"""Makes the picture and shape files in world-map/ from the game itself, for one Minecraft version.
Usage: python3 build.py CLIENT_ASSETS BIOMES MODELS
  CLIENT_ASSETS  assets/minecraft from the client jar
  BIOMES         data/minecraft/worldgen/biome from the server jar
  MODELS         the file DumpModels.java wrote (see README.md)
Needs Pillow."""
import json, math, pathlib, re, struct, sys
from PIL import Image

ASSETS, BIOMES, DUMP = map(pathlib.Path, sys.argv[1:4])
OUT = pathlib.Path(__file__).resolve().parent.parent / 'world-map'
OUT.mkdir(exist_ok=True)
TEX = ASSETS / 'textures'
COLOURS = 'white orange magenta light_blue yellow lime pink gray light_gray cyan purple blue brown green red black'.split()


def short(name):
    return name.removeprefix('minecraft:')


def image(name):
    return Image.open(TEX / f'{name}.png').convert('RGBA')


# ---------- block textures: 16 by 16 layers ----------
layers, layer_ids, by_pixels = [], {}, {}


def add_layer(img):
    key = img.tobytes()
    if key not in by_pixels:
        by_pixels[key] = len(layers)
        layers.append(img)
    return by_pixels[key]


def layer(name):
    if name not in layer_ids:
        try:
            img = image(name)
        except FileNotFoundError:
            print('no texture', name)
            return 0
        w = img.width
        img = img.crop((0, 0, w, min(w, img.height)))   # the first picture of an animation
        if img.size != (16, 16):
            img = img.resize((16, 16), Image.NEAREST)
        layer_ids[name] = add_layer(img)
    return layer_ids[name]


missing = Image.new('RGBA', (16, 16), (150, 150, 150, 255))
add_layer(missing)

# ---------- block models ----------
raw_models = {}


def model(name):
    """The model with everything it inherits filled in."""
    name = short(name)
    if name in raw_models:
        return raw_models[name]
    try:
        d = json.loads((ASSETS / 'models' / f'{name}.json').read_text())
    except FileNotFoundError:
        d = {}
    base = model(d['parent']) if 'parent' in d and not d['parent'].startswith('builtin') else {'textures': {}, 'elements': None}
    raw_models[name] = {'textures': {**base['textures'], **d.get('textures', {})}, 'elements': d.get('elements', base['elements']), 'display': {**base.get('display', {}), **d.get('display', {})}}
    return raw_models[name]


def texture(m, ref):
    for _ in range(12):
        if isinstance(ref, dict):
            ref = ref.get('sprite', '')
        if not ref.startswith('#'):
            break
        ref = m['textures'].get(ref[1:], '')
    return layer(short(ref)) if ref and not ref.startswith('#') else 0


SIDES = ['down', 'up', 'north', 'south', 'west', 'east']
models, model_ids, used = [], {}, {}


def compact(name):
    """[[from, to, rotation or 0, shade, light, {side: [layer, cull side or -1, tint index or -1, uv or 0, turn]}], ...]"""
    if name in model_ids:
        return model_ids[name]
    m, out = model(name), []
    for e in m['elements'] or []:
        faces = {}
        for side, f in e['faces'].items():
            cull = {'bottom': 'down', 'top': 'up'}.get(f.get('cullface'), f.get('cullface'))
            faces[SIDES.index(side)] = [texture(m, f['texture']), SIDES.index(cull) if cull else -1, f.get('tintindex', -1), f.get('uv', 0), f.get('rotation', 0)]
        r = e.get('rotation')
        if r and 'axis' in r:
            r = [r['origin'], 'xyz'.index(r['axis']), r['angle'], int(r.get('rescale', False))]
        elif r:
            r = [r['origin'], -1, [r.get('x', 0), r.get('y', 0), r.get('z', 0)], int(r.get('rescale', False))]
        out.append([e['from'], e['to'], r or 0, int(e.get('shade', True)), e.get('light_emission', 0), faces])
    model_ids[name] = len(models)
    models.append(out)
    return model_ids[name]


def choice(v):
    v = v[0] if isinstance(v, list) else v
    return [compact(short(v['model'])), v.get('x', 0), v.get('y', 0), int(v.get('uvlock', False)), v.get('z', 0)]


states = {}
for path in sorted((ASSETS / 'blockstates').glob('*.json')):
    d = json.loads(path.read_text())
    if 'variants' in d:
        states[path.stem] = {'v': {k: choice(v) for k, v in d['variants'].items()}}
    else:
        states[path.stem] = {'m': [[p.get('when', 0), choice(p['apply'])] for p in d['multipart']]}

# ---------- shapes from the game's code ----------
shapes, current = {}, None
for line in DUMP.read_text().splitlines():
    kind, rest = line[0], line[2:]
    if kind == 'M':
        current = shapes[rest] = []
    elif kind == 'P':
        name, *at = rest.split()
        current.append((name, [float(a) for a in at], []))
    else:
        n = [float(a) for a in rest.split()]
        current[-1][2].append([n[i:i + 5] for i in range(0, 20, 5)])


# ---------- chests, heads, shulker boxes and banners: shapes with a mob-style texture, cut into 16 by 16 layers ----------
class Packer:
    """Puts the pieces of one texture that a shape uses on as few layers as possible."""
    def __init__(self):
        self.sheets, self.pieces = [], []

    def place(self, piece):
        w, h = piece.size
        for sheet, taken in self.sheets:
            for y in range(0, 17 - h):
                for x in range(0, 17 - w):
                    if all(x + w <= a or x >= a + c or y + h <= b or y >= b + e for a, b, c, e in taken):
                        sheet.paste(piece, (x, y))
                        taken.append((x, y, w, h))
                        return sheet, x, y
        sheet = Image.new('RGBA', (16, 16))
        self.sheets.append((sheet, []))
        return self.place(piece)


def solid(shape, tex, turn=lambda p: p, skip=()):
    """Quads [[x, y, z, u, v] * 4, layer] in a block, x y z 0 to 16, facing south."""
    img, packer, quads, seen = image(tex), Packer(), [], {}
    for name, _, qs in shapes[shape]:
        if any(s in name for s in skip):
            continue
        for q in qs:
            us, vs = [p[3] * img.width for p in q], [p[4] * img.height for p in q]
            box = (round(min(us)), round(min(vs)), round(max(us)), round(max(vs)))
            if box[2] <= box[0] or box[3] <= box[1]:
                continue
            if box not in seen:
                piece = img.crop(box)
                if piece.getextrema()[3][1] == 0:
                    seen[box] = None
                else:
                    if piece.width > 16 or piece.height > 16:
                        piece = piece.resize((min(16, piece.width), min(16, piece.height)), Image.NEAREST)
                    seen[box] = (*packer.place(piece), *piece.size)
            if seen[box] is None:
                continue
            sheet, x, y, w, h = seen[box]
            quads.append([[*(round(a, 3) for a in turn(p[:3])), (x + (u - box[0]) / (box[2] - box[0]) * w) / 16,
                           (y + (v - box[1]) / (box[3] - box[1]) * h) / 16] for p, u, v in zip(q, us, vs)] + [sheet])
    for q in quads:
        q[4] = add_layer(q[4])
    return quads


special = {}


def chest(name, tex):
    for part, shape, end in (('', 'chest', ''), ('_left', 'double_chest_left', '_left'), ('_right', 'double_chest_right', '_right')):
        if (TEX / f'entity/chest/{tex}{end}.png').exists():
            special[name + part] = solid(shape + '#main', f'entity/chest/{tex}{end}')


chest('chest', 'normal')
chest('trapped_chest', 'trapped')
chest('ender_chest', 'ender')
for age in ('', 'exposed_', 'weathered_', 'oxidized_'):
    chest(age + 'copper_chest', 'copper' + (f'_{age[:-1]}' if age else ''))
# These are drawn upside down and mirrored by the game
head = lambda p: (8 - p[0], -p[1], 8 + p[2])
for name, shape, tex in (('skeleton_skull', 'skeleton_skull', 'skeleton/skeleton'), ('wither_skeleton_skull', 'wither_skeleton_skull', 'skeleton/wither_skeleton'),
                         ('zombie_head', 'zombie_head', 'zombie/zombie'), ('creeper_head', 'creeper_head', 'creeper/creeper'), ('piglin_head', 'piglin_head', 'piglin/piglin'),
                         ('player_head', 'player_head', 'player/wide/steve'), ('dragon_head', 'dragon_skull', 'enderdragon/dragon')):
    special[name] = solid(shape + '#main', 'entity/' + tex, head)
box = lambda p: (8 + p[0], 24 - p[1], 8 - p[2])
for c in ['', *COLOURS]:
    special[f'{c}_shulker_box' if c else 'shulker_box'] = solid('shulker_box#main', f'entity/shulker/shulker{"_" + c if c else ""}', box)
flag = lambda p: (8 + p[0] * 2 / 3, -p[1] * 2 / 3, 8 - p[2] * 2 / 3)
special['banner_pole'] = solid('standing_banner#main', 'entity/banner/banner_base', flag)
special['banner_flag'] = solid('standing_banner#flag', 'entity/banner/banner_base', flag)
special['wall_banner_pole'] = solid('wall_banner#main', 'entity/banner/banner_base', flag)
special['wall_banner_flag'] = solid('wall_banner#flag', 'entity/banner/banner_base', flag)

plain = lambda p: (p[0], -p[1], -p[2])   # items the game draws with code turn up the other way round
special['shield'] = solid('shield#main', 'entity/shield/shield_base_nopattern', plain)
special['trident'] = solid('trident#main', 'entity/trident/trident', plain)

for i in range(10):
    layer(f'block/destroy_stage_{i}')
for name in ('block/water_still', 'block/lava_still', 'block/terracotta', 'entity/end_portal/end_portal', 'block/snow', 'block/dirt'):
    layer(name)

# ---------- items, to hold and to drop ----------
sprites, sprite_ids, displays, items = [], {}, [], {}


def sprite(name):
    if name not in sprite_ids:
        img = image(name)
        img = img.crop((0, 0, img.width, min(img.width, img.height)))
        sprite_ids[name] = len(sprites)
        sprites.append(img if img.size == (16, 16) else img.resize((16, 16), Image.NEAREST))
    return sprite_ids[name]


def display(m):
    """Which of the ways to hold something: [right hand, left hand or 0, head, ground, and through one's own eyes: right hand, left hand or 0], each [turn x y z, move x y z, size x y z] or 0."""
    out = []
    for where in ('thirdperson_righthand', 'thirdperson_lefthand', 'head', 'ground', 'firstperson_righthand', 'firstperson_lefthand'):
        d = m['display'].get(where)
        out.append(d and [*d.get('rotation', (0, 0, 0)), *d.get('translation', (0, 0, 0)), *d.get('scale', (1, 1, 1))] or 0)
    if out not in displays:
        displays.append(out)
    return displays.index(out)


def tint(t):
    kind = short(t['type'])
    if kind == 'grass':
        return 0x7CBD6B
    n = t.get('value', t.get('default', -1))
    n = ((n[0] * 255).__round__() << 16 | round(n[1] * 255) << 8 | round(n[2] * 255)) if isinstance(n, list) else n & 0xFFFFFF
    return [n] if kind == 'dye' else n   # a list: the item's own dye goes first


def look(m, using=False):
    """How an item looks in the hand. { l: sprites } or { m: block model } or { s: special shape }, with d: display, t: colours."""
    kind = short(m['type'])
    if kind == 'model':
        name = short(m['model'])
        full = model(name)
        out = {'d': display(full)}
        if full['elements']:
            out['m'] = compact(name)
        else:
            found = [short(v) if isinstance(v, str) else short(v['sprite']) for k, v in sorted(full['textures'].items()) if re.fullmatch(r'layer\d', k)]
            out['l'] = [sprite(f) for f in found]
        if m.get('tints'):
            out['t'] = [tint(t) for t in m['tints']]
        return out
    if kind == 'special':
        return {'s': short(m['model']['type']), 'd': display(model(m['base']))}
    if kind == 'condition':
        return look(m['on_true' if using and m['property'].endswith('using_item') else 'on_false'], using)
    if kind == 'select':
        return look(m['fallback'] if 'fallback' in m else m['cases'][0]['model'], using)
    if kind == 'range_dispatch':
        return look(m['entries'][-1]['model'] if using else m.get('fallback') or m['entries'][0]['model'], using)
    if kind == 'composite':
        return look(m['models'][0], using)
    return None


for path in sorted((ASSETS / 'items').glob('*.json')):
    top = json.loads(path.read_text())['model']
    out, using = look(top), look(top, True)
    if not out or out.get('l') == []:
        print('no item', path.stem)
        continue
    if 's' in out:
        out['s'] = path.stem if path.stem in special else re.sub('^waxed_', '', path.stem)
        if using:
            using['s'] = out['s']
        if path.stem.endswith('_banner'):
            out['s'] = 'banner_pole'
        if out['s'] not in special:
            print('no shape for', path.stem)
            continue
    if using and using != out:
        out['u'] = using
    items[path.stem] = out

# ---------- biome colours ----------
maps = {k: image(f'colormap/{k}').convert('RGB') for k in ('grass', 'foliage', 'dry_foliage')}


def from_map(kind, temperature, downfall):
    t = min(1, max(0, temperature))
    r = min(1, max(0, downfall)) * t
    return maps[kind].getpixel((int((1 - t) * 255), int((1 - r) * 255)))


def colour(text):
    n = int(text[1:], 16) if isinstance(text, str) else text
    return n >> 16 & 255, n >> 8 & 255, n & 255


biomes = {}
for path in sorted(BIOMES.glob('*.json')):
    d = json.loads(path.read_text())
    e, t, r = d.get('effects', {}), d['temperature'], d['downfall']
    pick = lambda key, kind: colour(e[key]) if key in e else from_map(kind, t, r)
    grass, modifier = pick('grass_color', 'grass'), e.get('grass_color_modifier')
    if modifier == 'swamp':
        grass = (0x6A, 0x70, 0x39)
    elif modifier == 'dark_forest':
        grass = tuple(((a & 0xFE) + b) >> 1 for a, b in zip(grass, (0x28, 0x34, 0x0A)))
    biomes[path.stem] = ['%02x%02x%02x' % c for c in (grass, pick('foliage_color', 'foliage'), pick('dry_foliage_color', 'dry_foliage'), colour(e.get('water_color', '#3f76e4')))]

ACROSS = 32
sheet = Image.new('RGBA', (ACROSS * 16, -(-len(layers) // ACROSS) * 16))
for i, img in enumerate(layers):
    sheet.paste(img, (i % ACROSS * 16, i // ACROSS * 16))
sheet.save(OUT / 'blocks.png', optimize=True)
rows = -(-len(sprites) // ACROSS)
sheet = Image.new('RGBA', (ACROSS * 16, rows * 16))
for i, img in enumerate(sprites):
    sheet.paste(img, (i % ACROSS * 16, i // ACROSS * 16))
sheet.save(OUT / 'items.png', optimize=True)
(OUT / 'items.json').write_text(json.dumps({'layers': len(sprites), 'across': ACROSS, 'displays': displays, 'items': items}, separators=(',', ':')))
(OUT / 'blocks.json').write_text(json.dumps({'layers': len(layers), 'across': ACROSS, 'named': {k.split('/')[-1]: v for k, v in layer_ids.items()},
    'states': states, 'models': models, 'special': special, 'biomes': biomes}, separators=(',', ':')))

# ---------- mobs ----------
SKIP = re.compile(r'#(armor|wind|eyes|ears|cape|collar|water_patch)|sign|skull|_head|banner|chest#|double_chest|shulker_box|bell|conduit|shield|book'
                  r'|^(chest_boat|giant|warden#[^m]|breeze#[^m]|creaking#[^m]|copper_golem_|leash|spin|llama_spit|happy_ghast.*ropes|wither_skull|wind_charge|trident|(command_block|furnace|hopper|spawner|tnt)_mine|end_crystal|evoker_fangs)')
HIDE = {'evoker#main': ('left_arm', 'right_arm'), 'vindicator#main': ('left_arm', 'right_arm'), 'illusioner#main': ('left_arm', 'right_arm'), 'pillager#main': ('/arms',),
        'horse#main': (), 'donkey#main': (), 'snow_golem#main': ()}
out, index = bytearray(), {}


def turned(z, y, x):
    """The game's way to turn a part: x first, then y, then z."""
    (a, b), (c, d), (e, f) = ((math.cos(t), math.sin(t)) for t in (x, y, z))
    return [[e * c, e * d * b - f * a, e * d * a + f * b], [f * c, f * d * b + e * a, f * d * a - e * b], [-d, c * b, c * a]]


# Wings sit on the back, and spread when gliding
for name in ('elytra', 'elytra_baby'):
    still = shapes[f'{name}#main']
    spread = []
    for part, at, quads in still:
        side = 1 if 'left' in part else -1
        old, new = turned(-0.2617994 * side, 0, 0.2617994), turned(-1.25 * side, 0, 0.35)
        moved = []
        for q in quads:
            points = []
            for p in q:
                v = [p[i] - at[i] for i in range(3)]
                v = [sum(old[k][i] * v[k] for k in range(3)) for i in range(3)]   # back to straight
                points.append([sum(new[i][k] * v[k] for k in range(3)) + at[i] for i in range(3)] + p[3:])
            moved.append(points)
        spread.append((part, at, moved))
    for key, parts in ((f'{name}#main', still), (f'{name}#spread', spread)):
        shapes[key] = [(part, at, [[[p[0], p[1], p[2] + 2, *p[3:]] for p in q] for q in quads]) for part, at, quads in parts]
for name, parts in sorted(shapes.items()):
    if SKIP.search(name):
        continue
    start = len(out) // 32
    low = 999
    vertices = []
    for path, _, quads in parts:
        steps = path.split('/')
        if any(h.strip('/') in steps for h in HIDE.get(name, ())):
            continue
        # The outermost part that is a head turns, the outermost leg or arm swings.
        kind, pivot = 0, (0, 0, 0)
        for i, s in enumerate(steps):
            if re.fullmatch(r'head|head_parts|real_head', s):
                kind = 1
            elif re.search(r'(^|_)(leg|foot|arm)$', s) and 'body' not in steps[:i]:
                left, back = 'left' in s, 'hind' in s or 'back' in s or 'arm' in s
                kind = 2 if left != back else 3
                if s in ('right_arm', 'left_arm'):
                    kind = 5 if left else 4   # these can also hold, hit and aim
            if kind:
                pivot = next(p[1] for p in parts if p[0] == '/'.join(steps[:i + 1]))
                break
        for q in quads:
            for x, y, z, u, v in q:
                # Feet on the ground at 0, looking south (+z)
                vertices.append((x / 16, 1.501 - y / 16, -z / 16, u, v, pivot[0] / 16, 1.501 - pivot[1] / 16, -pivot[2] / 16, kind))
    for x, y, z, u, v, px, py, pz, kind in vertices:
        out += struct.pack('<8h', *(max(-32767, min(32767, round(a * 1024))) for a in (x, y, z, px, py, pz)), round(u * 8192), round(v * 8192))
        out += struct.pack('<4f', kind, 0, 0, 0)[:0] + struct.pack('<h', kind) + bytes(14)
    index[name.removesuffix('#main')] = [start, len(vertices), round(max(v[1] for v in vertices), 2), round(max(max(abs(v[0]), abs(v[2])) for v in vertices), 2)] if vertices else None
    joints = [next((p[1] for p in parts if p[0].split('/')[-1] == j), None) for j in ('right_arm', 'left_arm', 'head')]
    if vertices and joints[0] and name.endswith('#main'):
        index[name.removesuffix('#main')].append([j and [round(a, 2) for a in j] for j in joints])
# 32 bytes each was easy to write, 18 is what is needed: x y z px py pz u v kind
packed = b''.join(bytes(out[i:i + 18]) for i in range(0, len(out), 32))
(OUT / 'mobs.bin').write_bytes(packed)

names = []
for d in ('allay armadillo armorstand axolotl bat bear bee blaze boat breeze camel cat chicken copper_golem cow creaking creeper cushion dolphin enderdragon enderman endermite fish fox frog '
          'ghast goat guardian hoglin horse illager iron_golem llama minecart nautilus panda parrot phantom pig piglin projectiles rabbit sheep shulker silverfish skeleton slime sniffer snow_golem '
          'spider squid strider sulfur_cube tadpole turtle villager villager/type villager/baby villager/profession wandering_trader warden witch wither wolf zombie zombie_villager '
          'zombie_villager/type zombie_villager/baby zombie_villager/profession').split():
    for p in sorted((TEX / 'entity' / d).glob('*.png')):
        n = f'{d}/{p.stem}'
        if not re.search(r'_eyes|collar|_armor|crackiness|exploding|fireball|dragon_eyes|stinger|breeze_wind|invulnerable|bioluminescent|heart|pulsating|ropes|markings|beam|_pattern_|undercoat|_sleep|charging|shooting|spark|coral|angry|spit|fangs|trident|tipped|spectral|/wind_charge', n):
            names.append(n)
names.append('player/wide/steve')
for d in ('equipment', 'trims'):   # what they wear
    names += [str(p.relative_to(TEX / ('entity' if d == 'equipment' else ''))).removesuffix('.png') for p in sorted((TEX / ('entity/equipment' if d == 'equipment' else 'trims/entity')).rglob('*.png'))]
where = lambda n: n if n.startswith('trims/') else 'entity/' + n
W = 2048
atlas, rects, x, y, row = Image.new('RGBA', (W, W)), {}, 0, 0, 0
for n in sorted(names, key=lambda n: (-image(where(n)).height, n)):
    img = image(where(n))
    if x + img.width > W:
        x, y, row = 0, y + row, 0
    rects[n] = [x, y, img.width, img.height]
    atlas.paste(img, (x, y))
    x += img.width
    row = max(row, img.height)
assert y + row <= W, 'the mob textures do not fit'
atlas = atlas.crop((0, 0, W, -(-(y + row) // 64) * 64))
atlas.save(OUT / 'mobs.png', optimize=True)
equipment = {}
for path in sorted((ASSETS / 'equipment').glob('*.json')):
    # which pictures each kind of body gets: [picture, dye or 0, colour without a dye or -1 for not shown]
    equipment[path.stem] = {body: [[short(l['texture'])] + ([1, l['dyeable'].get('color_when_undyed', -1) & 0xFFFFFF if 'color_when_undyed' in l['dyeable'] else -1] if 'dyeable' in l else []) for l in ls]
                            for body, ls in json.loads(path.read_text())['layers'].items()}
base = [p[0] for p in Image.open(TEX / 'palettes/trim_base.png').convert('RGBA').crop((0, 0, 8, 1)).getdata()]
materials = {p.stem: ['%02x%02x%02x' % c[:3] for c in Image.open(p).convert('RGBA').crop((0, 0, 8, 1)).getdata()] for p in sorted((TEX / 'palettes/trim').glob('*.png'))}
print('trim base', base)
(OUT / 'mobs.json').write_text(json.dumps({'equipment': equipment, 'trims': materials, 'size': atlas.size, 'textures': rects, 'shapes': index}, separators=(',', ':')))
print(len(layers), 'block textures,', len(models), 'block models,', len(index), 'mob shapes,', len(rects), 'mob textures')
for p in sorted(OUT.iterdir()):
    print(p.name, p.stat().st_size)
