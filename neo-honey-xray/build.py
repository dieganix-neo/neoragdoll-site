#!/usr/bin/env python3
"""Builds build/NEO-Honey-Xray.zip.

The two terrain shaders are not kept here. They are read from Minecraft and
from Sodium, and a few lines are added to each. If an update changes a shader
so that the lines no longer fit, the build stops instead of making a broken pack.
"""
import hashlib, io, json, pathlib, struct, urllib.request, zipfile, zlib

VERSION = '1.0.1'
MINECRAFT = '26.4'
SODIUM = 'mc26.4-0.9.4-fabric'
# Resource pack format of Minecraft 26.4. Older versions have a different terrain shader.
FORMAT = 104

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE / 'build' / 'NEO-Honey-Xray.zip'
CACHE = HERE / '.cache'

VANILLA_SHADER = 'assets/minecraft/shaders/core/terrain.vsh'
SODIUM_SHADER = 'assets/sodium/shaders/blocks/block_layer_opaque.vsh'


def fetch(url):
    request = urllib.request.Request(url, headers={'User-Agent': 'resource-pack-build'})
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.read()


def cached(name, sha1, url):
    path = CACHE / name
    if not path.exists() or hashlib.sha1(path.read_bytes()).hexdigest() != sha1:
        data = fetch(url)
        if hashlib.sha1(data).hexdigest() != sha1:
            raise SystemExit(f'{name}: the download does not match its checksum')
        CACHE.mkdir(exist_ok=True)
        path.write_bytes(data)
    return path


def minecraft_jar():
    manifest = json.loads(fetch('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json'))
    url = next(v['url'] for v in manifest['versions'] if v['id'] == MINECRAFT)
    client = json.loads(fetch(url))['downloads']['client']
    return cached(f'minecraft-{MINECRAFT}.jar', client['sha1'], client['url'])


def sodium_jar():
    file = json.loads(fetch(f'https://api.modrinth.com/v2/project/sodium/version/{SODIUM}'))['files'][0]
    return cached(f'sodium-{SODIUM}.jar', file['hashes']['sha1'], file['url'])


def patch(source, edits):
    for old, new in edits:
        if source.count(old) != 1:
            raise SystemExit(f'The shader changed, this line is not in it exactly once: {old!r}')
        source = source.replace(old, new)
    return source


def vanilla_shader(source, honey):
    return patch(source, [
        ('void main() {\n', honey + '\nvoid main() {\n'),
        ('    gl_Position = ProjMat * ModelViewMat * vec4(pos, 1.0);\n',
         '    bool hive = honeyIsHive(vertexData.position);\n'
         '    if (hive) pos = honeyGrow(vertexData.position, pos);\n'
         '    gl_Position = ProjMat * ModelViewMat * vec4(pos, 1.0);\n'
         '    if (hive) gl_Position = honeyInFront(gl_Position);\n'),
        ('    sphericalVertexDistance = fog_spherical_distance(pos);\n',
         '    sphericalVertexDistance = hive ? 0.0 : fog_spherical_distance(pos);\n'),
        ('    cylindricalVertexDistance = fog_cylindrical_distance(pos);\n',
         '    cylindricalVertexDistance = hive ? 0.0 : fog_cylindrical_distance(pos);\n'),
        ('    chunkVisibility = mix(', '    chunkVisibility = hive ? 1.0 : mix('),
    ])


def sodium_shader(source, honey):
    return patch(source, [
        ('void main() {\n', honey + '\nvoid main() {\n'),
        ('    v_FragDistance = getFragDistance(position);\n',
         '    bool hive = honeyIsHive(_vert_position);\n'
         '    if (hive) position = honeyGrow(_vert_position, position);\n'
         '    v_FragDistance = hive ? vec2(0.0) : getFragDistance(position);\n'),
        ('    v_fadeFactor = (chunkFade < 0) ? 1.0 : fade;\n',
         '    v_fadeFactor = (hive || chunkFade < 0) ? 1.0 : fade;\n'),
        ('    gl_Position = u_ProjectionMatrix * u_ModelViewMatrix * vec4(position, 1.0);\n',
         '    gl_Position = u_ProjectionMatrix * u_ModelViewMatrix * vec4(position, 1.0);\n'
         '    if (hive) gl_Position = honeyInFront(gl_Position);\n'),
    ])


# The pixels. # frame, o honey, + light honey, - comb wall, X the entrance.
SIDE = '''
################
#++oo-++oo-++oo#
#+ooo-+ooo-+ooo#
#oooo-oooo-oooo#
#-oo---oo---oo-#
#--++oo-++oo-++#
#o-+ooo-+ooo-+o#
#o-oooo-oooo-oo#
#---oo---oo---o#
#++oo-++oo-++oo#
#+ooo-+ooo-+ooo#
#oooo-oooo-oooo#
#-oo---oo---oo-#
#--++oo-++oo-++#
#o-+ooo-+ooo-+o#
################
'''.split()
FRONT = [row if not 6 <= y <= 9 else row[:3] + 'X' * 10 + row[13:] for y, row in enumerate(SIDE)]
HONEY = {'o': (255, 166, 0), '+': (255, 205, 60), '-': (140, 66, 0), 'X': (45, 18, 0)}
# A hive somebody built has a yellow frame, a wild nest a white one.
FRAMES = {'beehive': (255, 240, 40), 'bee_nest': (255, 255, 255)}


def png(rows, frame, scale=1):
    colours = {**HONEY, '#': frame}
    raw = b''.join((b'\0' + b''.join(bytes(colours[c]) * scale for c in row)) * scale for row in rows)
    size = len(rows) * scale

    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))


def model(block):
    out = 5 / 2048 * 16  # HONEY_MARK in honey.glsl, in pixels
    faces = {side: {'texture': '#front' if side == 'north' else '#side', 'uv': [0, 0, 16, 16]}
             for side in ('down', 'up', 'north', 'south', 'west', 'east')}
    return {
        'ambientocclusion': False,
        'textures': {'side': f'neo_honey:block/{block}_side', 'front': f'neo_honey:block/{block}_front',
                     'particle': f'neo_honey:block/{block}_side'},
        # No "cullface": the hive has to be drawn even with blocks all around it.
        'elements': [{'from': [-out] * 3, 'to': [16 + out] * 3, 'shade': False, 'light_emission': 15, 'faces': faces}],
    }


def blockstates(block):
    variants = {}
    for facing, y in (('north', 0), ('east', 90), ('south', 180), ('west', 270)):
        for level in range(6):
            name = f'neo_honey:block/{block}_full' if level == 5 else f'minecraft:block/{block}_empty'
            variants[f'facing={facing},honey_level={level}'] = {'model': name, **({'y': y} if y else {})}
    return {'variants': variants}


def main():
    honey = (HERE / 'honey.glsl').read_text()
    files = {
        'pack.mcmeta': {'pack': {
            'description': f'§6NEO Honey Xray {VERSION}\n§7See full beehives through walls',
            'min_format': FORMAT, 'max_format': [FORMAT, 2147483647]},
            # Sodium warns about packs that change this one. It has its own copy, which is in the pack too.
            'sodium': {'ignored_shaders': ['terrain.vsh']}},
        'pack.png': png(FRONT, FRAMES['beehive'], 16),
    }
    with zipfile.ZipFile(minecraft_jar()) as jar:
        files[VANILLA_SHADER] = vanilla_shader(jar.read(VANILLA_SHADER).decode(), honey)
    with zipfile.ZipFile(sodium_jar()) as jar:
        files[SODIUM_SHADER] = sodium_shader(jar.read(SODIUM_SHADER).decode(), honey)
        files['SODIUM-LICENSE.md'] = (f'{SODIUM_SHADER} is a changed copy of a file from Sodium '
                                      '(https://github.com/CaffeineMC/sodium), under this license:\n\n'
                                      + jar.read('LICENSE.md').decode())
    for block, frame in FRAMES.items():
        files[f'assets/minecraft/blockstates/{block}.json'] = blockstates(block)
        files[f'assets/neo_honey/models/block/{block}_full.json'] = model(block)
        files[f'assets/neo_honey/textures/block/{block}_side.png'] = png(SIDE, frame)
        files[f'assets/neo_honey/textures/block/{block}_front.png'] = png(FRONT, frame)

    data = io.BytesIO()
    with zipfile.ZipFile(data, 'w', zipfile.ZIP_DEFLATED) as pack:
        for name, content in sorted(files.items()):
            if isinstance(content, dict):
                content = json.dumps(content, indent=2, ensure_ascii=False)
            # A fixed date, so the same source always makes the same zip.
            info = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            pack.writestr(info, content)
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_bytes(data.getvalue())
    print(f'{OUT} ({len(data.getvalue())} bytes)')


if __name__ == '__main__':
    main()
