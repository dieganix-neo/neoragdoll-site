#!/usr/bin/env python3
"""Starts a real server with the built mod, fills chests with junk and checks what /sortitems does to them.
Usage: python3 build.py && python3 test.py [folder of other mods to test alongside]"""
import collections, pathlib, random, re, shutil, socket, struct, subprocess, sys, time, zipfile
from build import BUILD, DOWNLOADS, HERE, download

PORT = 25597


class Rcon:
    def __init__(self, port):
        self.s = socket.create_connection(('127.0.0.1', port), timeout=30)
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
        text = part = self.send(2, command)[1]
        while len(part) >= 4096:   # long answers come in pieces
            data = self.read(struct.unpack('<i', self.read(4))[0])
            part = data[8:-2].decode()
            text += part
        return text


def start(name='server', port=PORT):
    folder = BUILD / name
    shutil.rmtree(folder, ignore_errors=True)
    (folder / 'mods').mkdir(parents=True)
    (folder / 'lib').mkdir()
    for mod in (BUILD / 'neo-sortitems.jar', download('fabric-api.jar'), *pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else folder / 'mods').glob('*.jar')):
        if mod.name in ('fabric-api.jar', 'neo-sortitems.jar') or not mod.name.startswith(('fabric-api', 'neo-sortitems')):
            shutil.copy(mod, folder / 'mods')
    with zipfile.ZipFile(download('server.jar')) as z:
        for entry in z.namelist():
            if entry.endswith('.jar'):
                target = folder if '/versions/' in entry else folder / 'lib'
                (target / entry.rsplit('/', 1)[-1]).write_bytes(z.read(entry))
    for name in DOWNLOADS:
        if name not in ('server.jar', 'fabric-api.jar', 'client.jar', 'modmenu.jar'):
            shutil.copy(download(name), folder / 'lib')
    command = ['java', '-Xmx2G', '-Dfabric.gameJarPath=server-26.4.jar', '-cp', 'lib/*', 'net.fabricmc.loader.impl.launch.knot.KnotServer', 'nogui']
    (folder / 'eula.txt').write_text('eula=true\n')
    (folder / 'server.properties').write_text(
        f'online-mode=false\nwhite-list=false\nenable-rcon=true\nrcon.password=test\nrcon.port={port}\nserver-port={port + 1}\nnetwork-compression-threshold=-1\n'
        'level-type=minecraft\\:flat\ngenerate-structures=false\nview-distance=4\nsimulation-distance=4\npause-when-empty-seconds=0\n')
    server = subprocess.Popen(command, cwd=folder, stdout=open(folder / 'test.log', 'w'), stderr=subprocess.STDOUT)
    for _ in range(180):
        try:
            return server, Rcon(port)
        except OSError:
            if server.poll() is not None:
                break
            time.sleep(1)
    server.kill()
    print((folder / 'test.log').read_text()[-4000:])
    raise SystemExit('The server did not start.')


def fill(rc, pos, block, items={}):
    """Puts a chest at pos holding {slot: (item id, count)}."""
    rc(f'setblock {pos} air')
    rc(f'setblock {pos} {block}')
    parts = [f'{{Slot:{slot}b,id:"{item}",count:{count}}}' for slot, (item, count) in items.items()]
    if parts:
        command = f'data merge block {pos} {{Items:[{",".join(parts)}]}}'
        if len(command) < 1400:
            rc(command)
        else:
            for slot, (item, count) in items.items():
                rc(f'item replace block {pos} container.{slot} with {item} {count}')


def read(rc, pos):
    """Slot -> (count, everything else about the item)."""
    found = {}
    text = rc(f'data get block {pos} Items').partition('block data: [')[2]
    depth = start = 0
    for at, char in enumerate(text):
        if char == '{':
            start, depth = start if depth else at, depth + 1
        elif char == '}':
            depth -= 1
            if not depth:
                # Without the outer fields, whose order isn't always the same.
                item = text[start + 1:at]
                slot = int(re.search(r'\bSlot: (\d+)b', item)[1])
                count = re.search(r'(?:^|, )count: (\d+)', item)
                found[slot] = (int(count[1]) if count else 1, re.sub(r'(^|, )(count: \d+|Slot: \d+b)(?=, |$)', '', item).removeprefix(', '))
    return found


def name(rest):
    return re.search(r'id: "minecraft:(\w+)"', rest)[1]


def total(chests):
    sums = collections.Counter()
    for chest in chests:
        for count, rest in chest.values():
            sums[rest] += count
    return sums


def show(title, chests):
    print(f'\n{title}')
    for n, chest in enumerate(chests):
        if chest:
            print(f'  chest {n + 1}')
        for r in range(0, 54, 9):
            if any(i in chest for i in range(r, r + 9)):
                print('    ' + ' | '.join(f'{name(chest[i][1])[:15]} {chest[i][0]}' if i in chest else '.' for i in range(r, r + 9)))


def sort(rc, pos, radius=''):
    return rc(f'execute positioned {pos} run sortitems {radius}'.strip())


def check(ok, what):
    print(('ok    ' if ok else 'FAIL  ') + what)
    if not ok:
        check.failed = True


check.failed = False


class Room:
    """A row of chests: True for a double chest, False for a barrel."""
    def __init__(self, rc, doubles):
        self.rc, self.doubles = rc, doubles
        rc('fill 0 0 0 40 9 40 air')
        self.spots = [(2 + (n % 8) * 3, n // 8 % 9, 4 + n // 72 * 2) for n in range(len(doubles))]

    def put(self, contents):
        contents = list(contents) + [{}] * (len(self.spots) - len(contents))
        for (x, y, z), double, items in zip(self.spots, self.doubles, contents):
            if double:
                fill(self.rc, f'{x} {y} {z}', 'chest[facing=south,type=right]')
                self.rc(f'setblock {x + 1} {y} {z} chest[facing=south,type=left]')
                for half in (0, 1):
                    part = {s - 27 * half: i for s, i in items.items() if s // 27 == half}
                    text = ','.join(f'{{Slot:{s}b,id:"{i}",count:{c}}}' for s, (i, c) in part.items())
                    if text and len(text) < 1300:
                        self.rc(f'data merge block {x + half} {y} {z} {{Items:[{text}]}}')
                    else:
                        for s, (i, c) in part.items():
                            self.rc(f'item replace block {x + half} {y} {z} container.{s} with {i} {c}')
            else:
                fill(self.rc, f'{x} {y} {z}', 'barrel', items)

    def get(self):
        chests = []
        for (x, y, z), double in zip(self.spots, self.doubles):
            chest = read(self.rc, f'{x} {y} {z}')
            if double:
                chest |= {s + 27: i for s, i in read(self.rc, f'{x + 1} {y} {z}').items()}
            chests.append(chest)
        return chests

    def sort(self):
        return sort(self.rc, '14 4 8', 32)


ITEMS = [line for line in (HERE / 'test-items.txt').read_text().split()]
SMALL_STACKS = re.compile('|'.join(['_(sword|axe|pickaxe|shovel|hoe|spear|helmet|chestplate|leggings|boots|bed|boat|raft|bucket|minecart|armor|harness|bundle|shulker_box|on_a_stick|stew|soup)$',
    '(sign|banner|egg|potion|book|pattern)$', '^(music_disc|elytra|bow|crossbow|trident|mace|shield|shears|brush|fishing_rod|flint_and_steel|spyglass|saddle|goat_horn|cake|totem|minecart|bucket|bundle|shulker_box|ender_pearl|snowball|honey_bottle|armor_stand|debug_stick|knowledge_book|wolf_armor|written_book|potion)']))


def amount(rng, item):
    return 1 if SMALL_STACKS.search(item) else rng.randint(1, 64)


def of(chests, pattern):
    """Which chests hold an item that matches."""
    return {n for n, chest in enumerate(chests) for _, rest in chest.values() if re.fullmatch(pattern, name(rest))}


def run(rc):
    rc('forceload add -32 -32 63 63')
    time.sleep(2)
    rng = random.Random(7)

    base = ('oak_log oak_planks oak_stairs birch_log birch_planks spruce_log stick chest oak_door cobblestone stone andesite deepslate stone_bricks '
            'dirt sand gravel oak_sapling poppy white_wool red_wool blue_dye glass torch furnace lantern redstone repeater piston hopper iron_ingot raw_iron '
            'gold_ingot diamond coal emerald iron_pickaxe water_bucket iron_sword arrow shield bread cooked_beef wheat apple bone string gunpowder').split()

    room = Room(rc, [True] * 14)
    room.put([{s: (i, amount(rng, i)) for s, i in ((s, rng.choice(base)) for s in rng.sample(range(54), 14))} for _ in range(12)])
    before = room.get()
    out = room.sort()
    after = room.get()
    show(f'A messy storage room: {out}', after)
    check(total(before) == total(after) and len(total(before)) > 40, 'nothing lost or made')
    check(len(of(after, r'(oak|birch|spruce)_(log|planks|stairs|door)|stick|chest')) == 1, 'all wood in one chest')
    check(len(of(after, 'cobblestone|stone|andesite|deepslate|stone_bricks')) == 1, 'all stone in one chest')
    wood, stone = of(after, 'oak_log'), of(after, 'stone')
    check(wood != stone and all(re.search('oak|birch|spruce|stick|chest', name(r)) for _, r in after[min(wood)].values()), 'nothing else in the wood chest')
    first = [(-room.spots[c][1], room.spots[c][0]) for i in ('oak_log', 'stone', 'dirt', 'glass', 'redstone', 'diamond', 'arrow', 'bread') for c in of(after, i)]
    check(first == sorted(first), 'themes in the same order as always, from the top left chest on')
    check(room.sort() == 'Everything is already sorted.' and room.get() == after, 'sorting again changes nothing')

    # Tidy again after someone drops new things in the wrong chests: categories keep their chests.
    x, y, z = room.spots[min(stone)]
    rc(f'item replace block {x} {y} {z} container.26 with birch_log 7')
    room.sort()
    check(of(room.get(), 'birch_log') == wood and of(room.get(), 'stone') == stone, 'the wood chest stays the wood chest')

    room = Room(rc, [False, False, False])
    room.put([{n: (i, amount(rng, i)) for n, i in enumerate(rng.sample(base, 14))} for _ in range(3)])
    before = room.get()
    out = room.sort()
    after = room.get()
    show(f'Only three barrels: {out}', after)
    check(total(before) == total(after) and 'share' in out, 'too few chests: neighbours share')

    # More of one thing than fits in a chest.
    room = Room(rc, [False] * 5)
    room.put([{s: ('cobblestone', 64) for s in range(20)} | {22: ('oak_log', 5), 23: ('dirt', 3)} for _ in range(2)])
    room.sort()
    after = room.get()
    check(len(of(after, 'cobblestone')) == 2 and len(of(after, 'oak_log')) == len(of(after, 'dirt')) == 1
          and not of(after, 'cobblestone') & (of(after, 'oak_log') | of(after, 'dirt')), 'cobblestone fills two chests of its own')

    # Every item in the game.
    room = Room(rc, [True] * 45)
    messy = [{} for _ in range(45)]
    for n, item in enumerate(rng.sample(ITEMS, len(ITEMS))):
        messy[n % 45][n // 45] = (item, 1)
    room.put(messy)
    before = room.get()
    room.sort()
    after = room.get()
    check(len(total(before)) == len(ITEMS) and total(before) == total(after), f'every item in the game ({len(ITEMS)}) sorted, none lost')
    (BUILD / 'every-item.txt').write_text('\n\n'.join(' '.join(name(c[i][1]) for i in sorted(c)) for c in after if c))
    check(room.sort() == 'Everything is already sorted.', 'and it stays sorted')

    # Random rooms, from nearly empty to completely full.
    bad = []
    for turn in range(25):
        room = Room(rc, [rng.random() < .5 for _ in range(rng.randint(1, 7))])
        pool = rng.sample(ITEMS, rng.choice([5, 40, 300]))
        full = rng.choice([.2, .6, .95, 1])
        room.put([{s: (i, amount(rng, i)) for s in range(54 if d else 27) if rng.random() < full for i in [rng.choice(pool)]} for d in room.doubles])
        before = room.get()
        room.sort()
        after = room.get()
        again = room.sort()
        if total(before) != total(after) or again.split('.')[0] != 'Everything is already sorted' or room.get() != after:
            bad.append((turn, again))
    check(not bad, f'25 random rooms: nothing lost, and stable {bad}')
    Room(rc, [])

    # Special items stay as they are.
    books = ['enchanted_book[stored_enchantments={sharpness:3}]', 'enchanted_book[stored_enchantments={mending:1}]', 'iron_pickaxe[damage=100]',
             'enchanted_book[stored_enchantments={sharpness:5}]', 'iron_pickaxe[enchantments={efficiency:4}]', 'iron_pickaxe', 'dirt', 'dirt[custom_name="Bob"]',
             'potion[potion_contents={potion:"strong_healing"}]', 'potion[potion_contents={potion:"healing"}]', 'potion[potion_contents={potion:"healing"}]',
             'white_shulker_box[container=[{slot:0,item:{id:"diamond",count:5}}]]']
    fill(rc, '0 0 0', 'barrel')
    for slot, item in enumerate(books):
        assert 'Replaced' in rc(f'item replace block 0 0 0 container.{slot} with {item}'), item
    before = [read(rc, '0 0 0')]
    sort(rc, '0 0 0')
    after = [read(rc, '0 0 0')]
    show('Named, worn, enchanted and filled things', after)
    check(total(before) == total(after) and len(after[0]) == len(books), 'names, wear, enchantments, potions and full shulker boxes kept')
    order = [rest for _, (_, rest) in sorted(after[0].items()) if 'enchanted_book' in rest]
    check('mending' in order[0] and '5' in order[1] and '3' in order[2], 'books by enchantment, best level first')
    rc('setblock 0 0 0 air')

    # Which chests are left alone.
    one = {5: ('dirt', 1)}
    fill(rc, '30 0 30', 'chest', one)
    rc('data merge block 30 0 30 {lock:{items:"minecraft:stick"}}')
    rc('setblock 33 0 30 chest{LootTable:"minecraft:chests/simple_dungeon"}')
    fill(rc, '30 0 27', 'chest', one)
    rc('data merge block 30 0 27 {CustomName:"Private Bob"}')
    fill(rc, '30 0 33', 'copper_chest', one)
    fill(rc, '33 0 33', 'trapped_chest', one)
    fill(rc, '30 0 41', 'chest', one)
    fill(rc, '36 0 30', 'shulker_box', one)
    out = sort(rc, '30 0 30')
    check(out.startswith('Sorted 2 chests.'), f'copper and trapped chests sorted: {out}')
    check(5 in read(rc, '30 0 30'), 'locked chest left alone')
    check(5 in read(rc, '30 0 27'), 'chest named Private left alone')
    check('simple_dungeon' in rc('data get block 33 0 30 LootTable'), 'unopened loot chest left alone')
    check(5 in read(rc, '30 0 41'), 'chest 11 blocks away left alone')
    check(5 in read(rc, '36 0 30'), 'shulker box left alone')
    check('No chests' in sort(rc, '-20 0 -20', 2), 'says so when there are no chests')

    # A huge storage room, sorted in one go.
    rc('fill -20 0 -20 -11 9 -1 barrel')
    for y in range(10):
        rc(f'fill -20 {y} -20 -11 {y} -1 barrel{{Items:[' + ','.join(f'{{Slot:{s}b,id:"{i}",count:9}}' for s, i in enumerate(rng.sample(base, 25))) + ']}')
    started = time.time()
    out = sort(rc, '-16 4 -10', 32)
    took = time.time() - started
    check(took < 1.5, f'2000 barrels in {took * 1000:.0f} ms: {out}')


def main(run, *where):
    server, rc = start(*where)
    try:
        run(rc)
    finally:
        try:
            rc('stop')
            server.wait(60)
        except Exception:
            server.kill()
    sys.exit(1 if check.failed else 0)


if __name__ == '__main__':
    main(run)
