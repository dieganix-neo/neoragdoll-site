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
check('piece of the map could not be made' not in log, 'no errors in the log')
sys.exit(1 if check.failed else 0)
