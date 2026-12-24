#!/usr/bin/env python3
"""Starts a real server with the built mod, logs in players the way normal Minecraft does and checks the chat both ways.
Usage: python3 build.py && python3 test.py [folder of other mods to test alongside]. Also needs Node.js."""
import json, pathlib, queue, shutil, socket, struct, subprocess, sys, threading, time, zipfile
from build import BUILD, DOWNLOADS, HERE, download

RCON, PORT = 25589, 25590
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
    KEEP_ALIVE, PLAYER_CHAT, DISGUISED_CHAT, SYSTEM_CHAT = 46, 67, 34, 125   # packet ids of 26.4

    def __init__(self, name):
        self.name, self.chat, self.playing = name, [], threading.Event()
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
                    elif kind in (self.PLAYER_CHAT, self.DISGUISED_CHAT, self.SYSTEM_CHAT):
                        self.chat.append((kind, rest))
        except (OSError, EOFError):
            pass

    def say(self, message):
        self.send(9, text(message) + struct.pack('>qq', int(time.time() * 1000), 0) + b'\0' + varint(0) + b'\0\0\0' + b'\0')

    def command(self, command):
        self.send(7, text(command))

    def leave(self):
        self.s.shutdown(socket.SHUT_RDWR)
        self.s.close()


class Browser:
    """test-push.mjs: a browser with notifications on, and the push service in between."""
    def __init__(self):
        self.process = subprocess.Popen(['node', HERE / 'test-push.mjs'], stdout=subprocess.PIPE, text=True)
        self.lines = queue.Queue()
        threading.Thread(target=lambda: [self.lines.put(json.loads(line)) for line in self.process.stdout], daemon=True).start()
        hello = self.lines.get(timeout=20)
        self.service, self.keys = hello['service'], f'{hello["key"]} {hello["secret"]}'

    def next(self, wait=10):
        try:
            return self.lines.get(timeout=wait)
        except queue.Empty:
            return None


def install():
    shutil.rmtree(FOLDER, ignore_errors=True)
    (FOLDER / 'mods').mkdir(parents=True)
    (FOLDER / 'lib').mkdir()
    others = pathlib.Path(sys.argv[1]).glob('*.jar') if len(sys.argv) > 1 else []
    for mod in (BUILD / 'neo-chat.jar', download('fabric-api.jar'), *(m for m in others if not m.name.startswith(('fabric-api', 'neo-chat')))):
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


def start(service):
    command = ['java', '-Xmx2G', f'-Dneochat.testPushService={service}', '-Dfabric.gameJarPath=server-26.4.jar',
               '-cp', 'lib/*', 'net.fabricmc.loader.impl.launch.knot.KnotServer', 'nogui']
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


class Reader:
    """Reads the chat like the dashboard does: only what is new."""
    def __init__(self, rc):
        self.rc, self.boot, self.id = rc, 'new', 0

    def __call__(self):
        raw = self.rc(f'neochat since {self.boot} {self.id}')
        assert raw.isascii(), raw
        reply = json.loads(raw)
        self.boot, self.id = reply['boot'], reply['id']
        return reply['m']

    def one(self):
        for _ in range(100):
            found = self()
            if found:
                return found[-1]
            time.sleep(.05)
        return {}


def words(line):
    return ''.join(piece['t'] for piece in line.get('s', []))


def colours(line):
    return {piece.get('c') for piece in line.get('s', [])}


def wait_for(player, count):
    for _ in range(100):
        if len(player.chat) >= count:
            return
        time.sleep(.05)


def run(rc, browser):
    read = Reader(rc)
    read()
    key = rc('neochat push key')
    check(rc(f'neochat push add {browser.service}one {browser.keys}') == 'ok', 'a browser can ask for notifications')
    got = browser.next()
    check(got and got.get('message', {}).get('k') == 'on', f'it gets a first one straight away {got}')
    check(got and got['signature']['ok'] and got['signature']['key'] == key and got['signature']['aud'] + '/' == browser.service, 'signed with the server\'s key, for that push service')
    rc(f'neochat push add {browser.service}one {browser.keys}')
    for bad in ('https://example.com/x', 'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.example.com/x', 'https://127.0.0.1/x'):
        check(rc(f'neochat push add {bad} {browser.keys}') != 'ok', f'refused as a push service: {bad}')

    ann = Player('Ann')
    line = read.one()
    check(words(line) == 'Ann joined the game' and colours(line) == {'#ffff55'} and line['k'] == 'join' and line['n'] == 'Ann', f'joining is there in yellow {line}')
    got = browser.next()
    check(got and (got['message']['k'], got['message']['n']) == ('join', 'Ann'), f'and as a notification (asking twice did not double it) {got}')
    ben = Player('Ben')
    read.one(), browser.next()
    time.sleep(1)

    ann.chat.clear(), ben.chat.clear()
    ben.say('hello \u00e9\u4f60\U0001f600')
    line = read.one()
    check(words(line) == '<Ben> hello \u00e9\u4f60\U0001f600' and line['k'] == 'chat' and line['n'] == 'Ben', f'a player\'s message is there {line}')
    got = browser.next()
    check(got and (got['message']['k'], got['message']['n'], got['message']['x']) == ('chat', 'Ben', 'hello \u00e9\u4f60\U0001f600'), f'and as a notification {got}')

    check(rc('neochat say ben hello \u00e9\u4f60\U0001f600') == 'sent', 'the dashboard can talk as a player who is online')
    check(words(read.one()) == '<Ben> hello \u00e9\u4f60\U0001f600', 'and sees it in the chat itself')
    wait_for(ann, 2)
    real, ours = ann.chat[0], ann.chat[1]
    # Only the message numbers (first byte) and the time it was sent may differ.
    same = real[0] == ours[0] == Player.PLAYER_CHAT and len(real[1]) == len(ours[1])
    different = [i for i, (a, b) in enumerate(zip(real[1], ours[1])) if a != b] if same else None
    print('      bytes that differ:', different, 'of', len(real[1]))
    stamp = real[1].index('hello'.encode()) + len('hello \u00e9\u4f60\U0001f600'.encode())
    check(same and all(i == 0 or stamp <= i < stamp + 16 for i in different), 'other players get the same packet as when Ben types it')

    rc('neochat say Ghost boo')
    line = read.one()
    check(words(line) == '<Ghost> boo' and line['n'] == 'Ghost', f'the dashboard can talk as someone who is not online {line}')
    wait_for(ann, 3)
    check(ann.chat[2][0] == Player.DISGUISED_CHAT and b'Ghost' in ann.chat[2][1], 'and players see it')

    rc('team add red'), rc('team modify red color red'), rc('team join red Ben')
    read()
    ben.say('team')
    line = read.one()
    check(words(line) == '<Ben> team' and '#ff5555' in colours(line), f'team colours are kept {line}')
    got = browser.next()
    check(got and got['message']['x'] == 'team', f'no notifications about the dashboard\'s own messages {got}')

    rc('kill Ann')
    line = read.one()
    check(line['k'] == 'info' and words(line).startswith('Ann '), f'deaths are there {line}')
    rc('say hi all')
    check('hi all' in words(read.one()), 'and /say')
    browser.next()

    ann.chat.clear()
    ann.command('neochat say Ben fake'), ann.command('neochat since new 0')
    time.sleep(1)
    check(not read(), 'players can not use /neochat')
    rc('op Ann'), ann.command('neochat say Ben fake')
    time.sleep(1)
    check(not any('fake' in words(line) for line in read()), 'not even ops')

    for wrong in ('neochat say bad-name hi', 'neochat say Ben ' + 'x' * 257, 'neochat say Ben \u00a7\u00a7'):
        rc(wrong)
    check(not read(), 'bad names, long and empty messages are refused')
    rc('neochat say Ben ' + '\u4f60' * 256)
    check(words(read.one()) == '<Ben> ' + '\u4f60' * 256, 'the longest message works')
    for i in range(150):
        rc(f'neochat say Ben {"\u4f60" * 20}{i}')
    fresh = Reader(rc)()
    check(len(fresh) == 100 and words(fresh[-1]).endswith('149'), 'opening the page gives the last 100 messages')

    while browser.next(.5):
        pass
    read()
    ben.leave()
    line = read.one()
    check(words(line) == 'Ben left the game' and '#ffff55' in colours(line) and line['k'] == 'leave', f'leaving is there in yellow {line}')
    got = browser.next()
    check(got and (got['message']['k'], got['message']['n']) == ('leave', 'Ben'), f'and as a notification {got}')

    rc(f'neochat push add {browser.service}gone {browser.keys}')
    browser.next(), time.sleep(1)
    saved = json.loads((FOLDER / 'config/neo-chat.json').read_text())
    check([b['endpoint'] for b in saved['browsers']] == [browser.service + 'one'], 'a browser that turned notifications off is forgotten')
    ann.leave()
    browser.next(), read.one()
    return key, read


install()
browser = Browser()
try:
    server, rc = start(browser.service)
    try:
        key, read = run(rc, browser)
    finally:
        stop(server, rc)
    server, rc = start(browser.service)
    try:
        check(rc('neochat push key') == key, 'the key is kept after a restart')
        read.rc = rc
        old = read.boot
        read()
        rc('neochat say Ann again')
        check(words(read.one()) == '<Ann> again' and read.boot != old, 'reading goes on after a restart')
        Player('Cat')
        got = browser.next()
        check(got and got['message']['n'] == 'Cat', f'and so do notifications {got}')
    finally:
        stop(server, rc)
finally:
    browser.process.kill()
sys.exit(1 if check.failed else 0)
