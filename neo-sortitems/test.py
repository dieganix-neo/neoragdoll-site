#!/usr/bin/env python3
"""Starts a real server with the built mod, fills chests with junk and checks what /sortitems does to them.
Usage: python3 build.py && python3 test.py [folder of other mods to test alongside]"""
import collections, pathlib, random, re, shutil, socket, struct, subprocess, sys, time, zipfile
from build import BUILD, DOWNLOADS, download

PORT = 25597


class Rcon:
    def __init__(self):
        self.s = socket.create_connection(('127.0.0.1', PORT), timeout=30)
        assert self.send(3, 'test')[0] != -1

    def send(self, kind, text):
        body = struct.pack('<ii', 1, kind) + text.encode() + b'\0\0'
        self.s.sendall(struct.pack('<i', len(body)) + body)
        size = struct.unpack('<i', self.read(4))[0]
        data = self.read(size)
        return struct.unpack('<i', data[:4])[0], data[8:-2].decode()

    def read(self, n):
        data = b''
        while len(data) < n:
            part = self.s.recv(n - len(data))
            if not part:
                raise EOFError
            data += part
        return data

    def __call__(self, command):
        return self.send(2, command)[1]


def start():
    folder = BUILD / 'server'
    shutil.rmtree(folder, ignore_errors=True)
    (folder / 'mods').mkdir(parents=True)
    (folder / 'lib').mkdir()
    for mod in (BUILD / 'neo-sortitems.jar', download('fabric-api.jar'), *pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else folder / 'mods').glob('*.jar')):
        if mod.name == 'fabric-api.jar' or not mod.name.startswith('fabric-api'):
            shutil.copy(mod, folder / 'mods')
    with zipfile.ZipFile(download('server.jar')) as z:
        for entry in z.namelist():
            if entry.endswith('.jar'):
                target = folder if '/versions/' in entry else folder / 'lib'
                (target / entry.rsplit('/', 1)[-1]).write_bytes(z.read(entry))
    for name in DOWNLOADS:
        if name not in ('server.jar', 'fabric-api.jar'):
            shutil.copy(download(name), folder / 'lib')
    command = ['java', '-Xmx2G', '-Dfabric.gameJarPath=server-26.4.jar', '-cp', 'lib/*', 'net.fabricmc.loader.impl.launch.knot.KnotServer', 'nogui']
    (folder / 'eula.txt').write_text('eula=true\n')
    (folder / 'server.properties').write_text(
        f'online-mode=false\nenable-rcon=true\nrcon.password=test\nrcon.port={PORT}\nserver-port=25598\n'
        'level-type=minecraft\\:flat\ngenerate-structures=false\nview-distance=4\nsimulation-distance=4\npause-when-empty-seconds=0\n')
    server = subprocess.Popen(command, cwd=folder, stdout=open(folder / 'test.log', 'w'), stderr=subprocess.STDOUT)
    for _ in range(180):
        try:
            return server, Rcon()
        except OSError:
            if server.poll() is not None:
                break
            time.sleep(1)
    server.kill()
    print((folder / 'test.log').read_text()[-4000:])
    raise SystemExit('The server did not start.')


def place(rc, pos, block, items=()):
    rc(f'setblock {pos} air')
    rc(f'setblock {pos} {block}')
    for slot, (item, count) in items:
        out = rc(f'item replace block {pos} container.{slot} with {item} {count}')
        assert 'Replaced' in out, out


def slots(rc, pos):
    """Slot -> (count, everything else about the item)."""
    found = {}
    for i in range(27):
        out = rc(f'data get block {pos} Items[{{Slot:{i}b}}]')
        if 'block data: ' in out:
            text = out.split('block data: ', 1)[1]
            count = re.search(r'\bcount: (\d+)', text)
            rest = re.sub(r'\b(count: \d+|Slot: \d+b)(, )?', '', text).replace(', }', '}')
            found[i] = (int(count[1]) if count else 1, rest)
    return found


def total(*chests):
    sums = collections.Counter()
    for chest in chests:
        for count, rest in chest.values():
            sums[rest] += count
    return sums


def names(chest, size=27):
    ids = {i: re.search(r'id: "minecraft:(\w+)"', rest)[1] for i, (_, rest) in chest.items()}
    return [ids.get(i, '') for i in range(size)]


def show(title, *chests):
    print(f'\n{title}')
    for chest in chests:
        row = [f'{n[:16]} {chest[i][0]}' if n else '.' for i, n in enumerate(names(chest))]
        for r in range(0, 27, 9):
            print('  ' + ' | '.join(f'{c:<19}' for c in row[r:r + 9]))


def sort(rc, pos, radius=''):
    return rc(f'execute positioned {pos} run sortitems {radius}'.strip())


def check(ok, what):
    print(('ok    ' if ok else 'FAIL  ') + what)
    if not ok:
        check.failed = True


check.failed = False
MESSY = [('cobblestone', 40), ('diamond', 3), ('oak_log', 12), ('bread', 5), ('iron_sword', 1), ('cobblestone', 50), ('redstone', 30),
         ('oak_planks', 64), ('dirt', 20), ('diamond', 9), ('torch', 33), ('iron_pickaxe', 1), ('spruce_log', 8), ('cooked_beef', 11), ('oak_log', 60)]


def run(rc):
    rc('gamerule random_tick_speed 0')
    rc('forceload add -32 -32 63 63')
    time.sleep(2)

    place(rc, '0 0 0', 'chest', enumerate(MESSY))
    before = slots(rc, '0 0 0')
    out = sort(rc, '0 0 0')
    after = slots(rc, '0 0 0')
    show(f'Too many categories for one row each: {out}', after)
    check(total(before) == total(after), 'nothing lost or made')
    check(names(after)[:4] == ['oak_log', 'oak_log', 'oak_planks', 'spruce_log'], 'building blocks first, by wood type')
    check(names(after).count('diamond') == 1 and names(after).count('cobblestone') == 2, 'matching stacks joined')
    check('already tidy' in sort(rc, '0 0 0'), 'sorting again changes nothing')

    few = [(26, ('diamond', 3)), (3, ('oak_planks', 9)), (9, ('iron_sword', 1)), (13, ('diamond', 4)), (20, ('stone', 1))]
    place(rc, '0 0 0', 'barrel', few)
    sort(rc, '0 0 0')
    after = slots(rc, '0 0 0')
    show('Room for a row each (barrel)', after)
    check(sorted(after) == [0, 1, 9, 18], 'each category starts its own row when there is room')

    books = ['enchanted_book[stored_enchantments={sharpness:3}]', 'enchanted_book[stored_enchantments={mending:1}]',
             'enchanted_book[stored_enchantments={sharpness:5}]', 'iron_pickaxe[damage=100]', 'iron_pickaxe[enchantments={efficiency:4}]',
             'iron_pickaxe', 'potion[potion_contents={potion:"strong_healing"}]', 'potion[potion_contents={potion:"healing"}]',
             'potion[potion_contents={potion:"healing"}]', 'iron_pickaxe[custom_name="Zed"]', 'dirt[custom_name="Bob"]', 'dirt']
    place(rc, '0 0 0', 'chest', [(i, (b, 1)) for i, b in enumerate(books)])
    before = slots(rc, '0 0 0')
    sort(rc, '0 0 0')
    after = slots(rc, '0 0 0')
    show('Named, worn and enchanted things', after)
    check(total(before) == total(after) and len(after) == len(books), 'names, wear, enchantments and potions kept apart')
    order = [rest for _, rest in (after[i] for i in sorted(after)) if 'enchanted_book' in rest]
    check(['mending' in order[0], 'sharpness": 5' in order[1], 'sharpness": 3' in order[2]] == [True] * 3, 'books by enchantment, best level first')

    # A double chest across a chunk border, packed with random things from every corner of the game.
    pool = re.findall(r'\S+', 'egg ender_pearl oak_boat white_wool red_wool snowball bow arrow gold_ingot kelp minecart cake lever '
                      'white_bed oak_door honey_bottle bucket sand gravel stone_sword apple bone coal raw_iron saddle rail hopper string')
    rng = random.Random(7)
    one_size = {'minecart', 'oak_boat', 'white_bed', 'cake', 'bow', 'stone_sword', 'saddle'}
    for turn in range(6):
        for pos, kind in (('15 0 8', 'left'), ('16 0 8', 'right')):
            place(rc, pos, 'air')
        used = rng.choice([54, 54, 40, 20])
        fill = [(n, 1 if n in one_size else rng.randint(1, 16)) for n in rng.choices(pool, k=used)]
        where = rng.sample(range(54), used)
        rc('setblock 15 0 8 chest[facing=south,type=right]')
        rc('setblock 16 0 8 chest[facing=south,type=left]')
        for slot, (item, count) in zip(where, fill):
            rc(f'item replace block {15 + slot // 27} 0 8 container.{slot % 27} with {item} {count}')
        a, b = slots(rc, '15 0 8'), slots(rc, '16 0 8')
        check(len(a) + len(b) == used, f'double chest filled with {used} stacks')
        out = sort(rc, '15 0 8', 3)
        c, d = slots(rc, '15 0 8'), slots(rc, '16 0 8')
        check(out.startswith('Sorted 1 chest.') and total(a, b) == total(c, d), 'both halves sorted as one, nothing lost or made')
        check('already tidy' in sort(rc, '16 0 8', 3), 'the other half agrees that it is tidy')
        if turn == 3:
            show('Double chest', *((d, c) if names(d)[0] and not names(c)[0] else (c, d)))
    rc('fill 15 0 8 16 0 8 air')

    place(rc, '30 0 30', 'chest', [(5, ('dirt', 1))])
    rc('data merge block 30 0 30 {lock:{items:"minecraft:stick"}}')
    rc('setblock 33 0 30 chest{LootTable:"minecraft:chests/simple_dungeon"}')
    place(rc, '30 0 33', 'copper_chest', [(5, ('dirt', 1))])
    place(rc, '33 0 33', 'trapped_chest', [(5, ('dirt', 1))])
    place(rc, '30 0 41', 'chest', [(5, ('dirt', 1))])
    place(rc, '36 0 30', 'shulker_box', [(5, ('dirt', 1))])
    out = sort(rc, '30 0 30')
    check(out.startswith('Sorted 2 chests.'), f'copper and trapped chests sorted: {out}')
    check(5 in slots(rc, '30 0 30'), 'locked chest left alone')
    check('simple_dungeon' in rc('data get block 33 0 30 LootTable'), 'unopened loot chest left alone')
    check(5 in slots(rc, '30 0 41'), 'chest 11 blocks away left alone')
    check(5 in slots(rc, '36 0 30'), 'shulker box left alone')
    check(sort(rc, '30 0 30', 12).startswith('Sorted 1 chest,'), 'a bigger radius reaches it')
    check('No chests' in sort(rc, '-20 0 -20', 2), 'says so when there are no chests')

    # A big storage room, sorted in one go.
    rc('fill -20 0 -20 -11 9 -1 barrel')
    for y in range(0, 10):
        for z in range(-20, 0, 2):
            rc(f'item replace block -20 {y} {z} container.20 with stone 5')
    started = time.time()
    out = sort(rc, '-16 4 -10', 32)
    took = time.time() - started
    check(took < 0.25, f'2000 barrels in {took * 1000:.0f} ms: {out}')


server, rc = start()
try:
    run(rc)
finally:
    try:
        rc('stop')
        server.wait(60)
    except Exception:
        server.kill()
sys.exit(1 if check.failed else 0)
