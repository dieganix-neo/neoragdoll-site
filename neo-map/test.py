#!/usr/bin/env python3
"""Starts a real server with the built mod, logs in a player the way normal Minecraft does and reads the map like the website.
Usage: python3 build.py && python3 test.py [folder of other mods to test alongside]."""
import gzip, json, pathlib, shutil, socket, struct, subprocess, sys, threading, time, urllib.error, urllib.request, zipfile
from build import BUILD, DOWNLOADS, HERE, download

RCON, PORT, MAP = 25589, 25590, 'http://127.0.0.1:25578/map'
FOLDER = BUILD / 'server'


class Rcon:
    def __init__(self):
        self.s = socket.create_connection(('127.0.0.1', RCON), timeout=60)
        self.send(3, 'test')

    def send(self, kind, text):
        body = struct.pack('<ii', 1, kind) + text.encode() + b'\0\0'
        self.s.sendall(struct.pack('<i', len(body)) + body)
        out = b''
        while True:   # long replies come in parts of 4096
            size = struct.unpack('<i', self.read(4))[0]
            part = self.read(size)[8:-2]
            out += part
            if len(part) != 4096:
                return out.decode()

    def read(self, n):
        data = b''
        while len(data) < n:
            part = self.s.recv(n - len(data))
            if not part:
                raise EOFError
            data += part
        return data

    def __call__(self, command):
        return self.send(2, command)


def varint(n):
    out = b''
    while True:
        n, low = n >> 7, n & 127
        out += bytes([low | (128 if n else 0)])
        if not n:
            return out


def text(t):
    return varint(len(t.encode())) + t.encode()


class Player:
    """Joins like Minecraft without any mods, stays in the game and keeps the chat packets it gets."""
    KEEP_ALIVE = 46   # packet id of 26.4

    def __init__(self, name):
        self.name, self.playing = name, threading.Event()
        self.s = socket.create_connection(('127.0.0.1', PORT), timeout=60)
        with zipfile.ZipFile(FOLDER / 'server-26.4.jar') as z:
            protocol = json.loads(z.read('version.json'))['protocol_version']
        self.send(0, varint(protocol) + text('localhost') + struct.pack('>H', PORT) + varint(2))
        self.send(0, text(name) + bytes(16))
        threading.Thread(target=self.run, daemon=True).start()
        if not self.playing.wait(60):
            raise SystemExit(f'{name} could not join')

    def send(self, kind, data):
        self.s.sendall(varint(len(varint(kind) + data)) + varint(kind) + data)

    def read(self, n):
        data = b''
        while len(data) < n:
            part = self.s.recv(n - len(data))
            if not part:
                raise EOFError
            data += part
        return data

    @staticmethod
    def number(read):
        value = shift = 0
        while True:
            byte = read(1)[0]
            value |= (byte & 127) << shift
            shift += 7
            if byte < 128:
                return value

    def run(self):
        phase = 'login'
        try:
            while True:
                data = self.read(self.number(self.read))
                kind = data[0] if data[0] < 128 else (data[0] & 127) | data[1] << 7
                rest = data[1 if data[0] < 128 else 2:]
                if phase == 'login':
                    assert kind == 2, data
                    self.send(3, b'')
                    self.send(0, text('en_gb') + b'\x08' + varint(0) + b'\1\x7f' + varint(1) + b'\0\1' + varint(0))
                    phase = 'setup'
                elif phase == 'setup':
                    if kind == 4:     # keep alive
                        self.send(4, rest)
                    elif kind == 5:   # ping
                        self.send(5, rest)
                    elif kind == 15:  # "do you have these data packs?" Yes, all of them.
                        self.send(7, rest)
                    elif kind == 2:
                        print(f'{self.name} was refused: {rest[:300]}')
                        return
                    elif kind == 3:
                        self.send(3, b'')
                        phase = 'game'
                else:
                    if not self.playing.is_set():
                        self.send(44, b'')   # finished loading: until then nothing can hurt the player
                        self.playing.set()
                    if kind == self.KEEP_ALIVE:
                        self.send(28, rest)
        except (OSError, EOFError):
            pass

    def leave(self):
        self.s.shutdown(socket.SHUT_RDWR)
        self.s.close()


def install():
    shutil.rmtree(FOLDER, ignore_errors=True)
    (FOLDER / 'mods').mkdir(parents=True)
    (FOLDER / 'lib').mkdir()
    others = pathlib.Path(sys.argv[1]).glob('*.jar') if len(sys.argv) > 1 else []
    for mod in (BUILD / 'neo-map.jar', download('fabric-api.jar'), *(m for m in others if not m.name.startswith(('fabric-api', 'neo-map')))):
        shutil.copy(mod, FOLDER / 'mods')
    with zipfile.ZipFile(download('server.jar')) as z:
        for entry in z.namelist():
            if entry.endswith('.jar'):
                target = FOLDER if '/versions/' in entry else FOLDER / 'lib'
                (target / entry.rsplit('/', 1)[-1]).write_bytes(z.read(entry))
    for name in DOWNLOADS:
        if name not in ('server.jar', 'fabric-api.jar'):
            shutil.copy(download(name), FOLDER / 'lib')
    (FOLDER / 'eula.txt').write_text('eula=true\n')
    (FOLDER / 'server.properties').write_text(
        f'online-mode=false\nenforce-secure-profile=false\nenable-rcon=true\nrcon.password=test\nrcon.port={RCON}\nserver-port={PORT}\n'
        'white-list=false\nlevel-type=minecraft\\:flat\ngenerate-structures=false\nview-distance=4\nsimulation-distance=4\n'
        'pause-when-empty-seconds=0\nnetwork-compression-threshold=-1\n')


def start():
    command = ['java', '-Xmx2G', '-Dfabric.gameJarPath=server-26.4.jar',
               '-cp', 'lib/*', 'net.fabricmc.loader.impl.launch.knot.KnotServer', 'nogui']
    server = subprocess.Popen(command, cwd=FOLDER, stdout=open(FOLDER / 'test.log', 'w'), stderr=subprocess.STDOUT)
    for _ in range(360):
        try:
            rc = Rcon()
            urllib.request.urlopen(MAP + '/info?dim=overworld', timeout=60).close()   # the map starts a moment after RCON
            return server, rc
        except OSError:
            if server.poll() is not None:
                break
            time.sleep(.5)
    server.kill()
    print((FOLDER / 'test.log').read_text()[-4000:])
    raise SystemExit('The server did not start.')


def stop(server, rc):
    try:
        rc('stop')
        server.wait(60)
    except Exception:
        server.kill()


def check(ok, what):
    print(('ok    ' if ok else 'FAIL  ') + what, flush=True)
    if not ok:
        check.failed = True


check.failed = False


def ask(path, etag=None):
    request = urllib.request.Request(MAP + path, headers={'If-None-Match': etag} if etag else {})
    try:
        with urllib.request.urlopen(request, timeout=60) as r:
            data = r.read()
            return r.status, r.headers, gzip.decompress(data) if data[:2] == b'\x1f\x8b' else data
    except urllib.error.HTTPError as e:
        return e.code, e.headers, b''


class Viewer:
    """Follows the map like the website does: only what is new."""
    def __init__(self, dim='overworld'):
        self.dim, self.boot, self.since, self.tiles = dim, '', 0, 0

    def __call__(self):
        status, _, data = ask(f'/live?dim={self.dim}&x=0&z=0&r=300&boot={self.boot}&since={self.since}&tiles={self.tiles}')
        assert status == 200, status
        m = json.loads(data)
        self.boot, self.since, self.tiles = m['boot'], m['seq'], m['tiles']
        return m

    def until(self, found, seconds=20):
        end = time.time() + seconds
        while time.time() < end:
            m = self()
            if found(m):
                return m
            time.sleep(.3)
        return None


class Line:
    """The open line the website uses: remembers everything it hears, and when."""
    def __init__(self, dim='overworld', x=0, z=0, more=''):
        self.heard = []
        self.r = urllib.request.urlopen(f'{MAP}/stream?dim={dim}&x={x}&z={z}&r=200{more}', timeout=20)
        threading.Thread(target=self.run, daemon=True).start()
        if not self.until(lambda m: m.get('all')):
            raise SystemExit('the open line stays silent')

    def run(self):
        try:
            for line in self.r:
                if line.startswith(b'data: '):
                    self.heard.append((time.time(), json.loads(line[6:])))
        except (OSError, ValueError, AttributeError):   # closed
            pass

    def until(self, found, since=0, seconds=10):
        end, i = time.time() + seconds, 0
        while time.time() < end:
            while i < len(self.heard):
                at, m = self.heard[i]
                i += 1
                if at >= since and found(m):
                    return at, m
            time.sleep(.005)
        return None


def cells(piece):
    """Every block of a close-up piece the way BlockPatches writes them: (x, y, z) -> [[name, open sides, own light, lights ...], ...]"""
    i = 1

    def number():
        nonlocal i
        n = shift = 0
        while True:
            b = piece[i]
            i += 1
            n |= (b & 127) << shift
            shift += 7
            if b < 128:
                return n

    def texts():
        nonlocal i
        out = []
        for _ in range(number()):
            n = number()
            out.append(piece[i:i + n].decode())
            i += n
        return out
    names = texts()
    texts()
    i += 4096
    counts = [number() for _ in range(4096)]
    places = []
    for c, n in enumerate(counts):
        y = 1000
        for _ in range(n):
            y -= number()
            places.append((c & 63, y, c >> 6))
    ids = [number() for _ in places]
    masks = piece[i:i + len(places)]
    i += len(places)
    out = {}
    for place, block, mask in zip(places, ids, masks):
        line = [names[block], mask & 63, -1]
        if mask & 64:
            line[2] = piece[i]
            i += 1
        n = (mask & 63).bit_count()
        line += piece[i:i + n]
        i += n
        out.setdefault(place, []).append(line)
    return out


def watch(rc, ann):
    line, start = Line(), time.time()
    rc('item replace entity Ann armor.head with diamond_helmet[trim={material:gold,pattern:sentry}]')
    rc('item replace entity Ann weapon.mainhand with diamond_sword[enchantments={sharpness:1}]')
    m = line.until(lambda m: any(p.get('gear', {}).get('main') for p in m.get('players', [])), start)
    gear = next(p['gear'] for p in m[1]['players'] if p['name'] == 'Ann')
    check(gear == {'main': {'i': 'diamond_sword', 'g': 1}, 'head': {'i': 'diamond_helmet', 'a': 'diamond', 't': 'sentry/gold'}}, f'armour and what is held {gear}')
    rc('summon zombie 20 -60 24 {NoAI:1b,equipment:{mainhand:{id:"iron_shovel"},feet:{id:"leather_boots",components:{dyed_color:255}}}}')
    m = line.until(lambda m: any(row[1] == 'zombie' for row in m.get('mobs', [])), start)
    zombie = next(row for row in m[1]['mobs'] if row[1] == 'zombie')
    check(zombie[7]['gear'] == {'main': {'i': 'iron_shovel'}, 'feet': {'i': 'leather_boots', 'd': 255, 'a': 'leather'}}, f'and of mobs {zombie}')

    late = []
    for x in range(9, 17):
        start = time.time()
        rc(f'tp Ann {x} -60 8')
        m = line.until(lambda m: any(row[1] == x + .5 for row in m.get('moves', [])), start)
        late.append(round((m[0] - start) * 1000) if m else 9999)
        time.sleep(.13)
    check(sorted(late)[4] < 120, f'a move is told at once, ms: {late}')

    ann.send(43, b'\x20')
    check(line.until(lambda m: any(row[7] & 1 for row in m.get('moves', []))), 'crouching')
    ann.send(43, b'\0')
    ann.send(46, b'')
    check(line.until(lambda m: any(row[7] & 2 for row in m.get('moves', []))), 'hitting')

    rc('setblock 14 -60 9 obsidian')
    time.sleep(.3)
    place = struct.pack('>Q', 14 << 38 | 9 << 12 | (-60 & 0xfff))
    ann.send(41, b'\0' + place + b'\1\1')
    m = line.until(lambda m: m.get('cracks'))
    check(m and m[1]['cracks'][0][1:] == [14, -60, 9, 0], f'cracks {m and m[1]["cracks"]}')
    second = Line()
    check(any(m.get('cracks') for _, m in second.heard), 'someone who comes later sees them too')
    second.r.close()
    ann.send(41, b'\2' + place + b'\1\2')
    check(line.until(lambda m: any(c[4] == -1 for c in m.get('cracks', []))), 'and they go')

    # What is told at once has to be what the piece says later
    told, late = {}, []
    for n, (x, y, z, block) in enumerate(((30, -58, 30, 'diamond_block'), (31, -58, 30, 'oak_leaves[persistent=true]'), (30, -61, 40, 'air'), (30, -62, 40, 'air'), (33, -60, 33, 'water'),
                                          (40, -60, 40, 'torch'), (41, -60, 40, 'glass'), (30, -58, 30, 'air'), (45, -61, 45, 'glowstone'), (31, -59, 30, 'oak_stairs'))):
        start = time.time()
        rc(f'setblock {x} {y} {z} {block}')
        m = line.until(lambda m: any(b[:3] == [x, y, z] for b in m.get('blocks', [])), start)
        late.append(round((m[0] - start) * 1000) if m else 9999)
    check(sorted(late)[5] < 120, f'a changed block is told at once, ms: {late}')
    time.sleep(3)   # the water comes to rest
    now = time.time() * 1000
    for _ in range(40):
        status, headers, piece = ask('/near/overworld/0.0.bin')
        if int(headers['X-As-Of']) > now - 1000:
            break
        time.sleep(.3)
    for _, m in line.heard:
        for x, y, z, *lines in m.get('blocks', []):
            told[x, y, z] = lines
    real, wrong = cells(piece), []
    for place, lines in told.items():
        if lines != real.get(place, []) and all(0 <= place[i] < 64 for i in (0, 2)):
            wrong.append((place, lines, real.get(place, [])))
    # Light may have spread further since: names and sides must agree exactly
    serious = [w for w in wrong if [(a[0], a[1]) for a in w[1]] != [(a[0], a[1]) for a in w[2]]]
    check(len(told) > 30 and not serious, f'{len(told)} changed blocks match the piece made later, {len(wrong)} differ only in light {(serious or wrong)[:3]}')
    status = ask(f'/look?id={line.heard[0][1]["id"]}&x=900&z=900&r=100')[0]
    start = time.time()
    rc('setblock 30 -58 31 gold_block')
    check(status == 204 and not line.until(lambda m: m.get('blocks'), start, 1), 'the line follows the camera and leaves out what is far away')
    check(ask('/stream?dim=nope')[0] == 404 and ask('/look?id=1')[0] == 404, 'no line to nowhere')
    line.r.close()


def closely(rc):
    """Looking through a player's eyes, and at what they carry."""
    blind = Line()
    ann = next(p['id'] for _, m in blind.heard for p in m.get('players', []) if p['name'] == 'Ann')
    for command in ('clear Ann', 'item replace entity Ann hotbar.0 with diamond_sword[enchantments={sharpness:5},damage=61]', 'item replace entity Ann hotbar.3 with torch 48',
                    'item replace entity Ann inventory.4 with apple 7', 'item replace entity Ann weapon.offhand with shield', 'item replace entity Ann armor.feet with iron_boots',
                    'xp set Ann 12 levels', 'tp Ann 8 -60 8 90 30'):
        rc(command)
    time.sleep(.4)
    line = Line(more=f'&watch={ann}')
    m = line.until(lambda m: 'bag' in m)
    bag = m[1]['bag'] if m else {'items': {}}
    items = bag['items']
    check(bag.get('id') == ann and bag['level'] == 12 and bag['hp'] == 20 and bag['armor'] == 2 and set(items) == {'0', '3', '13', 'off', 'feet'}, f'what a player carries {bag}')
    check(items['3']['n'] == 48 and items['0']['left'] == 1500 and items['0']['magic'] == ['Sharpness V'], 'how many, how worn, and the magic on it')
    m = line.until(lambda m: 'eye' in m)
    eye = m and m[1]['eye']
    check(eye and abs(eye[0] - 8.5) < .6 and abs(eye[1] + 60) < .1 and 1.5 < eye[3] < 1.7 and abs(eye[4] - 90) < 1 and abs(eye[5] - 30) < 1, f'where they look {eye}')
    start = time.time()
    rc('item replace entity Ann hotbar.5 with bread 3')
    m = line.until(lambda m: '5' in m.get('bag', {}).get('items', {}), start)
    check(m and m[0] - start < .3, 'something new in the bag is told at once')
    check(not any('eye' in m or 'bag' in m for _, m in blind.heard), 'only to who asked')
    start = time.time()
    check(ask(f'/look?id={line.heard[0][1]["id"]}&x=0&z=0&r=200&watch=0')[0] == 204, 'and it can stop')
    time.sleep(.3)
    check(not line.until(lambda m: 'eye' in m, start + .3, .5), 'then nothing more is told')
    check(ask(f'/look?id={blind.heard[0][1]["id"]}&x=0&z=0&r=200&watch={ann}')[0] == 204 and blind.until(lambda m: 'bag' in m and 'eye' in m or 'bag' in m), 'and start later')
    line.r.close(), blind.r.close()

    # A closed dark room is only in the pieces for who is down there
    rc('fill 48 -63 48 52 -61 52 bedrock')
    rc('fill 49 -62 49 51 -62 51 air')
    rc('setblock 50 -62 50 lapis_block')
    time.sleep(1.5)
    near, deep = (ask(f'/{kind}/overworld/0.0.bin') for kind in ('near', 'deep'))
    check(deep[0] == 200 and b'lapis_block' in deep[2] and b'lapis_block' not in near[2], f'dark caves are in their own pieces, {len(deep[2])} bytes against {len(near[2])}')


def crowd(rc):
    """Hundreds of mobs that come and go while someone looks: the list must follow and the game must go on."""
    line = Line()
    everyone = set()
    for _ in range(3):
        for i in range(300):
            rc(f'summon armor_stand {i % 20} -60 {i // 20} {{Tags:["crowd"]}}')
        time.sleep(.3)
        rc('kill @e[tag=crowd]')
        time.sleep(1.5)
    for _, m in line.heard:
        everyone |= {row[0] for row in m.get('mobs', []) if row[1] == 'armor_stand'}
        everyone -= set(m.get('gone', []))
    check(any(row[1] == 'armor_stand' for _, m in line.heard for row in m.get('mobs', [])) and not everyone, f'a crowd comes and goes, {len(everyone)} left behind')
    line.r.close()


def run(rc):
    status, headers, data = ask('/info?dim=overworld')
    info = json.loads(data)
    check(status == 200 and headers['Access-Control-Allow-Origin'] == '*' and info['regions'], f'the website can ask about the world {info}')
    ann = Player('Ann')
    rc('tp Ann 8 -60 8')
    rc('gamerule spawn_mobs false')
    view = Viewer()
    m = view.until(lambda m: any(p['name'] == 'Ann' and abs(p['x'] - 8) < 2 for p in m['players']))
    check(m, 'a player is on the map, where they really are')

    rc('summon pig 20 -60 20 {NoAI:1b}')
    m = view.until(lambda m: any(row[1] == 'pig' for row in m['mobs']))
    pig = next(row for row in m['mobs'] if row[1] == 'pig')
    check(abs(pig[2] - 20) < 1.5 and abs(pig[4] - 20) < 1.5, f'and so is a mob {pig}')
    rc('tp @e[type=pig,limit=1] 25 -60 20')
    check(view.until(lambda m: any(row[0] == pig[0] and abs(row[2] - 25) < 1.5 for row in m['mobs'])), 'it moves')
    rc('kill @e[type=pig]')
    check(view.until(lambda m: pig[0] in m['gone'] or m['all'] and all(row[0] != pig[0] for row in m['mobs'])), 'and it goes when it dies')

    status, headers, before = ask('/near/overworld/0.0.bin')
    etag = headers['ETag']
    check(status == 200 and b'grass_block' in before and b'diamond_block' not in before, f'a close-up piece of the land comes, {len(before)} bytes')
    check(ask('/near/overworld/0.0.bin', etag)[0] == 304, 'and is not sent twice')
    rc('setblock 10 -58 10 diamond_block')
    check(view.until(lambda m: any(t[:2] == [0, 0] for t in m['near'])), 'a placed block is noticed')
    after = ask('/near/overworld/0.0.bin', etag)
    check(after[0] == 200 and b'diamond_block' in after[2], 'and is in the new piece')
    for _ in range(60):
        far = ask('/far/overworld/0.0.bin')
        if far[0] == 200:
            break
        view(), time.sleep(.5)
    check(far[0] == 200 and len(far[2]) > 1000, f'the view from far away comes, {len(far[2])} bytes')

    for bad in ('/near/overworld/x.bin', '/near/../0.0.bin', '/near/other/0.0.bin', '/live?dim=nope', '/skin/x.png', '/skin/00000000-0000-0000-0000-000000000000.png', '/near/overworld/99999999999.0.bin', '/'):
        status = ask(bad)[0]
        check(status in (400, 404), f'{status} for {bad}')
    check(ask('/near/overworld/5000.5000.bin')[0] == 404, 'nothing where nobody has been')
    watch(rc, ann)
    closely(rc)
    crowd(rc)
    ann.leave()
    check(view.until(lambda m: not m['players']), 'a player who leaves is gone')
    return view


install()
server, rc = start()
try:
    view = run(rc)
finally:
    stop(server, rc)
server, rc = start()
try:
    old = view.boot
    view()
    check(view.boot != old, 'the website can tell that the server started again')
    check(b'diamond_block' in ask('/near/overworld/0.0.bin')[2], 'and the land is still there')
finally:
    stop(server, rc)
log = (FOLDER / 'test.log').read_text()
check('piece of the map could not be made' not in log and 'live map skipped a look' not in log, 'no errors in the log')
sys.exit(1 if check.failed else 0)
