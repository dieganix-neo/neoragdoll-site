#!/usr/bin/env python3
"""Starts a real server with the built mod and checks from how far villagers take a job.
Usage: python3 build.py && python3 test.py [folder of other mods to test alongside]"""
import json, pathlib, shutil, socket, struct, subprocess, sys, time, zipfile
from build import BUILD, DOWNLOADS, download

RCON, PORT = 25587, 25588
FOLDER = BUILD / 'server'


class Rcon:
    def __init__(self):
        self.s = socket.create_connection(('127.0.0.1', RCON), timeout=60)
        self.send(3, 'test')

    def send(self, kind, text):
        body = struct.pack('<ii', 1, kind) + text.encode() + b'\0\0'
        self.s.sendall(struct.pack('<i', len(body)) + body)
        size = struct.unpack('<i', self.read(4))[0]
        return self.read(size)[8:-2].decode()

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


def install():
    shutil.rmtree(FOLDER, ignore_errors=True)
    (FOLDER / 'mods').mkdir(parents=True)
    (FOLDER / 'lib').mkdir()
    others = pathlib.Path(sys.argv[1]).glob('*.jar') if len(sys.argv) > 1 else []
    for mod in (BUILD / 'neo-villager-jobs.jar', download('fabric-api.jar'), *others):
        if mod.parent in (BUILD, download('fabric-api.jar').parent) or not mod.name.startswith(('fabric-api', 'neo-villager-jobs')):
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
        f'online-mode=false\nenable-rcon=true\nrcon.password=test\nrcon.port={RCON}\nserver-port={PORT}\nwhite-list=false\n'
        'level-type=minecraft\\:flat\ngenerate-structures=false\nview-distance=4\nsimulation-distance=4\npause-when-empty-seconds=0\n'
        'network-compression-threshold=-1\n')


def start():
    command = ['java', '-Xmx2G', '-Dfabric.gameJarPath=server-26.4.jar', '-cp', 'lib/*', 'net.fabricmc.loader.impl.launch.knot.KnotServer', 'nogui']
    server = subprocess.Popen(command, cwd=FOLDER, stdout=open(FOLDER / 'test.log', 'w'), stderr=subprocess.STDOUT)
    for _ in range(360):
        try:
            return server, Rcon()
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


def ticks(rc, n):
    rc(f'tick sprint {n}')
    while 'sprint' in rc('tick query').lower():
        time.sleep(.05)


def villager(rc, x, z, tag, extra=''):
    # Speed 0: still looks for work and plans the walk, but stays put so the distance is exact.
    rc(f'summon villager {x} -60 {z} {{Tags:["{tag}"],PersistenceRequired:1b,attributes:[{{id:"minecraft:movement_speed",base:0.0}}]{extra}}}')


def memory(rc, tag, name):
    return 'has the following' in rc(f'data get entity @e[type=villager,tag={tag},limit=1] Brain.memories."minecraft:{name}"')


def clear(rc):
    rc('kill @e[type=!player]')
    rc('fill -10 -60 -10 60 -58 20 air')


def finds(rc, dx, dz, block='lectern', name='potential_job_site'):
    """Does a villager go for a block this far away?"""
    clear(rc)
    rc(f'setblock {dx} -60 {dz} {block}')
    villager(rc, .5, .5, 'a')
    ticks(rc, 300)
    return memory(rc, 'a', name)


def varint(n):
    out = b''
    while True:
        n, low = n >> 7, n & 127
        out += bytes([low | (128 if n else 0)])
        if not n:
            return out


def join_without_mods():
    """Logs in like normal Minecraft does. Returns the ids of the packets the server answers with while it sets the player up."""
    s = socket.create_connection(('127.0.0.1', PORT), timeout=5)
    text = lambda t: varint(len(t)) + t.encode()
    send = lambda kind, data: s.sendall(varint(len(varint(kind) + data)) + varint(kind) + data)

    def number():
        value = shift = 0
        while True:
            byte = s.recv(1)[0]
            value |= (byte & 127) << shift
            shift += 7
            if byte < 128:
                return value

    with zipfile.ZipFile(FOLDER / 'server-26.4.jar') as z:
        protocol = json.loads(z.read('version.json'))['protocol_version']
    send(0, varint(protocol) + text('localhost') + struct.pack('>H', PORT) + varint(2))
    send(0, text('Tester') + bytes(16))
    seen, playing = [], False
    try:
        while len(seen) < 6:
            size, data = number(), b''
            while len(data) < size:
                data += s.recv(size - len(data))
            if not playing:   # login finished
                assert data[0] == 2, data
                send(3, b'')
                send(2, text('minecraft:brand') + text('vanilla'))
                send(0, text('en_gb') + b'\x08' + varint(0) + b'\1\x7f' + varint(1) + b'\0\1' + varint(0))
                playing = True
                continue
            seen.append((data[0], data[1:]))
            if data[0] == 5:   # ping
                send(5, data[1:])
            if data[0] in (2, 15):   # told to leave, or asked which data packs it knows: it's in
                break
    except (OSError, IndexError):
        pass
    return seen


def run(rc):
    rc('forceload add -16 -16 79 31')
    rc('gamerule spawn_mobs false')
    rc('time set noon')
    time.sleep(2)

    packets = join_without_mods()
    check(packets and packets[-1][0] == 15, f'players without the mod get in {[p[0] for p in packets]} {packets[-1][1][:300] if packets and packets[-1][0] == 2 else ""}')

    check(rc('gamerule villager_job_radius').endswith(' 5'), 'the gamerule is there and starts at 5: ' + rc('gamerule villager_job_radius'))
    for dx, dz, expected in ((4, 0, True), (5, 0, True), (6, 0, False), (3, 4, True), (4, 4, False), (20, 0, False)):
        check(finds(rc, dx, dz) == expected, f'radius 5: job block {dx} across, {dz} along is {"found" if expected else "ignored"}')
    check(finds(rc, 20, 0, 'red_bed[part=head]', 'home'), 'radius 5: beds are still found 20 away')
    check(finds(rc, 20, 0, 'bell', 'meeting_point'), 'radius 5: bells are still found 20 away')

    # One villager hands the job it found to a librarian who lost their lectern.
    for radius, expected in ((5, False), (47, True)):
        clear(rc)
        rc('gamerule villager_job_radius 5')
        villager(rc, .5, .5, 'finder')
        rc('setblock 4 -60 0 lectern')
        ticks(rc, 100)
        found = memory(rc, 'finder', 'potential_job_site')
        rc(f'gamerule villager_job_radius {radius}')
        villager(rc, .5, 11.5, 'librarian', ',Xp:10,VillagerData:{profession:"minecraft:librarian",level:2,type:"minecraft:plains"}')
        ticks(rc, 200)
        check(found and memory(rc, 'librarian', 'potential_job_site') == expected, f'radius {radius}: a librarian 11 away {"is" if expected else "is not"} given the lectern')

    for radius, dx, expected in ((10, 10, True), (10, 11, False), (48, 40, True), (0, 1, False)):
        rc(f'gamerule villager_job_radius {radius}')
        check(finds(rc, dx, 0) == expected, f'radius {radius}: job block {dx} away is {"found" if expected else "ignored"}')
    check('49' in rc('gamerule villager_job_radius 49') and rc('gamerule villager_job_radius').endswith(' 0'), 'more than 48 is refused')

    # The whole thing: walks over and becomes a librarian.
    rc('gamerule villager_job_radius 5')
    clear(rc)
    rc('setblock 4 -60 0 lectern')
    rc('summon villager 0.5 -60 0.5 {Tags:["a"]}')
    ticks(rc, 1500)
    check('librarian' in rc('data get entity @e[type=villager,tag=a,limit=1] VillagerData.profession'), 'a villager 4 away becomes a librarian')
    rc('setblock 4 -60 0 air')
    clear(rc)
    rc('gamerule villager_job_radius 7')


install()
server, rc = start()
try:
    run(rc)
finally:
    stop(server, rc)
server, rc = start()
check(rc('gamerule villager_job_radius').endswith(' 7'), 'the setting is kept after a restart')
stop(server, rc)
sys.exit(1 if check.failed else 0)
