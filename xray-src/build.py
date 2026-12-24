#!/usr/bin/env python3
"""Builds the files the Xray Pack Maker (/tools/xray-pack) needs, into ../xray/.

  data.json   every block you can pick: name, group, colour, picture, and what goes in a pack
  faces.webp  the 32x32 picture of each block that goes on its highlight

The packs use the same technique as NEO Honey Xray, so xray.glsl is added to the
game's shaders by ../neo-honey-xray/build.py. Needs Pillow.
Run again when Minecraft or Sodium updates (change the versions there).
"""
import colorsys, io, json, math, pathlib, re, sys, zipfile
from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(ROOT / 'neo-honey-xray'))
import build as honey

OUT = ROOT / 'xray'
COLS = 32

# Not drawn as a block model, so a resource pack cannot highlight them.
SKIP = set('''air cave_air void_air water lava bubble_column barrier light structure_void moving_piston
end_portal end_gateway item_frame glow_item_frame'''.split())

# Blocks that belong to another one and have no use of their own in the menu.
PART_OF = {
    'wall_torch': 'torch', 'attached_melon_stem': 'melon_stem', 'attached_pumpkin_stem': 'pumpkin_stem',
    'kelp_plant': 'kelp', 'cave_vines_plant': 'cave_vines', 'twisting_vines_plant': 'twisting_vines',
    'weeping_vines_plant': 'weeping_vines', 'big_dripleaf_stem': 'big_dripleaf', 'piston_head': 'piston',
    'tall_seagrass': 'seagrass', 'bamboo_sapling': 'bamboo', 'candle_cake': 'cake',
}

# Only some states of a block: (id, name, block, states, group, item to picture)
STATES = [
    ('full_beehive', 'Beehive (full of honey)', 'beehive', {'honey_level': '5'}, 'loot', 'beehive'),
    ('full_bee_nest', 'Bee Nest (full of honey)', 'bee_nest', {'honey_level': '5'}, 'loot', 'bee_nest'),
    ('ominous_vault', 'Ominous Vault', 'vault', {'ominous': 'true'}, 'loot', 'vault'),
    ('ripe_wheat', 'Wheat (ripe)', 'wheat', {'age': '7'}, 'plants', 'wheat'),
    ('ripe_carrots', 'Carrots (ripe)', 'carrots', {'age': '7'}, 'plants', 'carrot'),
    ('ripe_potatoes', 'Potatoes (ripe)', 'potatoes', {'age': '7'}, 'plants', 'potato'),
    ('ripe_beetroots', 'Beetroots (ripe)', 'beetroots', {'age': '3'}, 'plants', 'beetroot'),
    ('ripe_nether_wart', 'Nether Wart (ripe)', 'nether_wart', {'age': '3'}, 'plants', 'nether_wart'),
    ('ripe_sweet_berries', 'Sweet Berries (ripe)', 'sweet_berry_bush', {'age': '3'}, 'plants', 'sweet_berries'),
]

# Blocks whose item has another name.
ITEM = {
    'wheat': 'wheat', 'carrots': 'carrot', 'potatoes': 'potato', 'beetroots': 'beetroot', 'cocoa': 'cocoa_beans',
    'sweet_berry_bush': 'sweet_berries', 'cave_vines': 'glow_berries', 'redstone_wire': 'redstone', 'tripwire': 'string',
    'melon_stem': 'melon_seeds', 'pumpkin_stem': 'pumpkin_seeds', 'torchflower_crop': 'torchflower_seeds',
    'pitcher_crop': 'pitcher_pod', 'powder_snow': 'powder_snow_bucket',
    'water_cauldron': 'cauldron', 'lava_cauldron': 'cauldron', 'powder_snow_cauldron': 'cauldron',
}

GROUPS = [
    ('ores', 'Ores and minerals'), ('loot', 'Chests, spawners and loot'), ('ground', 'Stone and ground'),
    ('plants', 'Plants and crops'), ('wood', 'Wood'), ('redstone', 'Redstone and workstations'),
    ('colour', 'Coloured blocks'), ('build', 'Building blocks'), ('light', 'Decoration and light'),
]

COLOURS = 'white|orange|magenta|light_blue|yellow|lime|pink|gray|light_gray|cyan|purple|blue|brown|green|red|black'
WOODS = 'oak|spruce|birch|jungle|acacia|dark_oak|mangrove|cherry|pale_oak|poplar|bamboo|crimson|warped'
# The first line that fits decides the group.
RULES = [
    ('ores', r'.*_ore|ancient_debris|raw_\w+_block|(budding_)?amethyst_(block|cluster)|budding_amethyst|\w+_amethyst_bud|gilded_blackstone|(coal|iron|gold|diamond|emerald|lapis|redstone|netherite)_block|quartz_block'),
    ('loot', r'(\w+_)?chest|barrel|(\w+_)?shulker_box|(trial_)?spawner|vault|suspicious_\w+|decorated_pot|beehive|bee_nest|\w+_egg|dried_ghast|creaking_heart|heavy_core|conduit|beacon|end_portal_frame|bookshelf|chiseled_bookshelf|enchanting_table|brewing_stand|cobweb|sponge|wet_sponge|\w*copper_golem_statue|(\w+_)?(head|skull)|bell|sculk_shrieker|infested_\w+|lodestone|cake'),
    ('wood', rf'(stripped_)?({WOODS})_(?!sapling|leaves|roots|fungus|nylium|propagule|wart)\w+|petrified_oak_slab|bamboo_block'),
    ('redstone', r'\w*(rail|piston|repeater|comparator|observer|dispenser|dropper|hopper|lever|button|pressure_plate|tripwire|tripwire_hook|sculk_sensor|daylight_detector|target|crafter|command_block|redstone_\w+|copper_bulb|lightning_rod|jukebox|note_block|tnt|furnace|smoker|crafting_table|cartography_table|fletching_table|smithing_table|stonecutter|loom|grindstone|anvil|cauldron|composter|lectern|respawn_anchor|iron_door|iron_trapdoor|copper_door|copper_trapdoor|jigsaw|structure_block|test_block|test_instance_block)'),
    ('light', r'(\w+_)?(torch|lantern|campfire|candle|froglight|chain|banner|flower_pot|bars)|glowstone|shroomlight|end_rod|sea_pickle|straw_bed|scaffolding|ladder|fire|soul_fire|nether_portal|potted_\w+'),
    ('plants', r'\w*(sapling|leaves|flower|tulip|roots|fungus|mushroom|mushroom_block|mushroom_stem|vines?|grass|coral|coral_block|coral_fan|bush|azalea|crop|eyeblossom|dripleaf|stem|petals|dandelion|propagule|berries|berry_bush|moss|moss_block|moss_carpet|wart|wart_block|litter|sprouts|plant|lichen|hanging_moss|kelp|seagrass|cactus)|poppy|blue_orchid|allium|azure_bluet|oxeye_daisy|lily_\w+|wither_rose|lilac|peony|(large_)?fern|wheat|carrots|potatoes|beetroots|cocoa|melon|(carved_)?pumpkin|jack_o_lantern|sugar_cane|bamboo|frogspawn|spore_blossom|wildflowers|red_shrub|hay_block|dried_kelp_block'),
    ('colour', rf'({COLOURS})_(?!sand|nether)\w+|terracotta|(tinted_)?glass(_pane)?|shulker_box'),
    ('ground', r'(cobbled_|smooth_)?(stone|deepslate|basalt|cobblestone)|mossy_cobblestone|bedrock|granite|diorite|andesite|tuff|calcite|dripstone_block|pointed_dripstone|(coarse_|rooted_)?dirt|dirt_path|farmland|grass_block|podzol|mycelium|(red_)?sand|gravel|clay|mud|packed_mud|muddy_mangrove_roots|snow|snow_block|powder_snow|(packed_|blue_|frosted_|brittle_)?ice|icicle|ice_crystal|(crying_)?obsidian|netherrack|soul_sand|soul_soil|\w+_nylium|magma_block|blackstone|end_stone|(red_)?sandstone|sculk\w*|cinnabar|sulfur|sulfur_spike|potent_sulfur|soulshale|bone_block|reinforced_deepslate|prismarine|chorus_\w+'),
]

NAMES = {'spawner': 'Monster Spawner'}


def rename(shader):
    """From the names in the honey pack's edits to the ones in xray.glsl."""
    for old, new in (('honeyIsHive(vertexData.position)', 'xrayIsMarked(vertexData.position, vertexData.UV2.x)'),
                     ('honeyIsHive(_vert_position)', 'xrayIsMarked(_vert_position, _vert_tex_light_coord.x)'),
                     ('honeyInFront', 'xrayInFront')):
        shader = shader.replace(old, new)
    shader = re.sub(r'\bhive\b', 'marked', shader)
    if 'honey' in shader or shader.count('xrayIsMarked') != 2:
        raise SystemExit('The edits in neo-honey-xray/build.py changed, update rename()')
    return shader


def block_name(block):
    return re.sub(r'^minecraft:', '', block)


class Game:
    def __init__(self, jar):
        self.jar = jar
        self.names = set(jar.namelist())
        self.lang = self.json('lang/en_us.json')

    def json(self, path):
        return json.loads(self.jar.read('assets/minecraft/' + path))

    def model(self, name):
        name = block_name(name)
        if name.startswith('builtin'):
            return {}, None
        data = self.json(f'models/{name}.json')
        textures, elements = self.model(data['parent']) if 'parent' in data else ({}, None)
        return {**textures, **data.get('textures', {})}, data.get('elements', elements)

    def texture(self, name):
        image = Image.open(io.BytesIO(self.jar.read(f'assets/minecraft/textures/{block_name(name)}.png'))).convert('RGBA')
        return image.crop((0, 0, image.width, image.width))  # the first frame of an animated one

    def blockstate(self, block):
        return self.json(f'blockstates/{block}.json')

    def any_texture(self, block):
        """For blocks without an item, such as fire."""
        state = self.blockstate(block)
        apply = state['multipart'][0]['apply'] if 'multipart' in state else next(iter(state['variants'].values()))
        textures = self.model((apply[0] if isinstance(apply, list) else apply)['model'])[0]
        name = textures['particle']
        while isinstance(name, str) and name.startswith('#'):
            name = textures[name[1:]]
        print(f'{block}: no item, using its texture')
        return self.texture(name['sprite'] if isinstance(name, dict) else name)

    def tint(self, item):
        """The colour the game gives to a grey texture, such as leaves."""
        if f'assets/minecraft/items/{item}.json' not in self.names:
            return None
        tints = self.json(f'items/{item}.json').get('model', {}).get('tints') or []
        if not tints:
            return None
        if tints[0].get('type') == 'minecraft:constant':
            value = tints[0]['value'] & 0xFFFFFF
            return value >> 16, value >> 8 & 255, value & 255
        return (124, 189, 107)

    def cube_face(self, block):
        """The front of a full cube, or None if the block has another shape."""
        state = self.blockstate(block)
        first = next(iter(state['variants'].values())) if 'variants' in state else state['multipart'][0]['apply']
        first = first[0] if isinstance(first, list) else first
        textures, elements = self.model(first['model'])
        if not elements or elements[0]['from'] != [0, 0, 0] or elements[0]['to'] != [16, 16, 16]:
            return None
        face = elements[0]['faces'].get('north')
        if not face or face.get('uv', [0, 0, 16, 16]) != [0, 0, 16, 16]:
            return None
        name = face['texture']
        while isinstance(name, str) and name.startswith('#'):
            name = textures[name[1:]]
        if isinstance(name, dict):
            name = name['sprite']
        image = self.texture(name)
        tint = self.tint(block) if 'tintindex' in face else None
        if tint:
            image = Image.merge('RGBA', [c.point(lambda v, t=t: v * t // 255) for c, t in zip(image.split(), tint)] + [image.getchannel('A')])
        return image


def colour(image):
    """A bright version of the colour that stands out most."""
    x = y = weight = 0
    for r, g, b, a in image.get_flattened_data():
        if a < 128:
            continue
        h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        w = (s * v) ** 3
        x += w * math.cos(h * 2 * math.pi)
        y += w * math.sin(h * 2 * math.pi)
        weight += w
    if weight < image.width * image.height * .0006:
        return '#ffffff'
    hue = math.atan2(y, x) / (2 * math.pi) % 1
    light = .68 if .55 < hue < .8 else .56  # blue looks darker than the rest
    return '#%02x%02x%02x' % tuple(round(255 * c) for c in colorsys.hls_to_rgb(hue, light, 1))


def main():
    glsl = (HERE / 'xray.glsl').read_text()
    icons = json.loads((ROOT / 'server' / 'items.json').read_text())
    sheet = Image.open(ROOT / 'server' / 'items.webp').convert('RGBA')

    def icon(item):
        if item not in icons['items']:
            return None
        n = icons['items'][item][0]
        x, y = n % icons['cols'] * 32, n // icons['cols'] * 32
        return sheet.crop((x, y, x + 32, y + 32))

    with zipfile.ZipFile(honey.minecraft_jar()) as jar:
        game = Game(jar)
        vanilla = rename(honey.vanilla_shader(jar.read(honey.VANILLA_SHADER).decode(), glsl))
        blocks = sorted(pathlib.PurePath(n).stem for n in game.names if n.startswith('assets/minecraft/blockstates/') and n.endswith('.json'))
        blocks = [b for b in blocks if b not in SKIP]

        parts = {}
        for b in blocks:
            base = PART_OF.get(b) or re.sub(r'_candle_cake$', '_cake', b)
            base = 'cake' if base.endswith('_cake') else base
            base = re.sub(r'^waxed_', '', base)
            base = re.sub(r'_wall_(?=torch|sign|hanging_sign|banner|head|skull|fan$)', '_', base)
            if base not in blocks:
                raise SystemExit(f'{b} should be part of {base}, which is not a block')
            parts.setdefault(base, []).append(b)

        entries, faces = [], []

        def add(id, name, group, item, members, states=None):
            block = members[0]
            picture = game.cube_face(block) or icon(item)
            if picture is None and block.startswith('potted_'):
                plant = block[7:].replace('azalea_bush', 'azalea')
                picture = icon(plant)
            picture = picture or game.any_texture(block)
            entry = {'id': id, 'name': name, 'group': group, 'colour': colour(picture), 'blocks': members}
            if item in icons['items']:
                entry['icon'] = icons['items'][item][0]
            if states:
                entry['states'] = states
            if picture.width != 32:
                picture = picture.resize((32, 32), Image.NEAREST)
            faces.append(picture)
            entries.append(entry)

        for base, members in parts.items():
            members.sort(key=lambda b: b != base)
            group = next((g for g, rule in RULES if re.fullmatch(rule, base)), 'build')
            add(base, NAMES.get(base) or game.lang[f'block.minecraft.{base}'], group, ITEM.get(base, base), members)
        originals = {}
        for id, name, block, states, group, item in STATES:
            add(id, name, group, item, [block], states)
            originals[block] = game.blockstate(block)['variants']
            if not any(all(f'{k}={v}' in key.split(',') for k, v in states.items()) for key in originals[block]):
                raise SystemExit(f'{block} has no state {states}')

    with zipfile.ZipFile(honey.sodium_jar()) as jar:
        sodium = rename(honey.sodium_shader(jar.read(honey.SODIUM_SHADER).decode(), glsl))
        licence = (f'{honey.SODIUM_SHADER} is a changed copy of a file from Sodium '
                   '(https://github.com/CaffeineMC/sodium), under this license:\n\n' + jar.read('LICENSE.md').decode())

    OUT.mkdir(exist_ok=True)
    rows = -(-len(faces) // COLS)
    atlas = Image.new('RGBA', (COLS * 32, rows * 32))
    for n, picture in enumerate(faces):
        atlas.paste(picture, (n % COLS * 32, n // COLS * 32))
    atlas.save(OUT / 'faces.webp', lossless=True, quality=100, method=6)
    data = {
        'minecraft': honey.MINECRAFT, 'format': honey.FORMAT, 'cols': COLS, 'iconCols': icons['cols'],
        'groups': GROUPS, 'entries': entries, 'originals': originals,
        'files': {honey.VANILLA_SHADER: vanilla, honey.SODIUM_SHADER: sodium, 'SODIUM-LICENSE.md': licence},
    }
    (OUT / 'data.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
    print(len(entries), 'blocks to pick from')
    if '--list' in sys.argv:
        for g, title in GROUPS:
            print(f'\n{title}:', ', '.join(e['id'] for e in entries if e['group'] == g))


if __name__ == '__main__':
    main()
