#!/usr/bin/env python3
"""Starts a real server with the built mod, joins it as a player without mods and checks what /sortinv does.
Usage: python3 build.py && python3 test_inventory.py [folder of other mods to test alongside]"""
import collections, json, random, re, socket, struct, threading, time, zipfile
from build import BUILD
from test import ITEMS, amount, check, fill, main, name, read

PORT = 25587
ARMOR = {'head': 'helmet', 'chest': 'chestplate', 'legs': 'leggings', 'feet': 'boots'}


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
    """Joins like Minecraft without any mods, and stays in the game."""
    KEEP_ALIVE = 46   # packet id of 26.4

    def __init__(self, name):
        self.name, self.packets, self.playing = name, [], threading.Event()
        self.s = socket.create_connection(('127.0.0.1', PORT + 1), timeout=60)
        with zipfile.ZipFile(BUILD / 'server-inventory/server-26.4.jar') as z:
            protocol = json.loads(z.read('version.json'))['protocol_version']
        self.send(0, varint(protocol) + text('localhost') + struct.pack('>H', PORT + 1) + varint(2))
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

    def number(self):
        value = shift = 0
        while True:
            byte = self.read(1)[0]
            value |= (byte & 127) << shift
            shift += 7
            if byte < 128:
                return value

    def run(self):
        phase = 'login'
        try:
            while True:
                data = self.read(self.number())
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
                        self.send(44, b'')
                        self.playing.set()
                    if kind == self.KEEP_ALIVE:
                        self.send(28, rest)
                    elif b'/sortinv' in rest or b'Inventory sorter' in rest or b'Armour and layout' in rest:
                        self.packets.append(rest)
        except (OSError, EOFError):
            pass

    def command(self, command):
        self.send(7, text(command))


def slot_name(slot):
    return f'hotbar.{slot}' if slot < 9 else f'inventory.{slot - 9}'


class Pockets:
    """What Bob carries: slots 0 to 8 are the hotbar, 9 to 35 the rows above it."""
    def __init__(self, rc):
        self.rc = rc

    def put(self, items, worn={}):
        self.rc('clear Bob')
        for slot, item in items.items():
            item, count = item if isinstance(item, tuple) else (item, 1)
            out = self.rc(f'item replace entity Bob {slot_name(slot)} with {item} {count}')
            assert 'Replaced' in out, out
        for slot, item in worn.items():
            assert 'Replaced' in self.rc(f'item replace entity Bob {slot} with {item}'), item

    def get(self):
        """Slot -> (count, everything else about the item)."""
        out = self.rc('data get entity Bob Inventory').partition('entity data: [')[2]
        found, depth, start = {}, 0, 0
        for at, char in enumerate(out):
            if char == '{':
                start, depth = start if depth else at, depth + 1
            elif char == '}':
                depth -= 1
                if not depth:
                    item = out[start + 1:at]
                    slot = int(re.search(r'\bSlot: (\d+)b', item)[1])
                    count = re.search(r'(?:^|, )count: (\d+)', item)
                    found[slot] = (int(count[1]) if count else 1, re.sub(r'(^|, )(count: \d+|Slot: \d+b)(?=, |$)', '', item).removeprefix(', '))
        return found

    def worn(self, slot):
        out = self.rc(f'data get entity Bob equipment.{slot}')
        found = re.search(r'id: "minecraft:(\w+)"', out)
        return found and found[1]

    def everything(self):
        sums = collections.Counter()
        for count, rest in self.get().values():
            sums[rest] += count
        for slot in (*ARMOR, 'offhand'):
            out = self.rc(f'data get entity Bob equipment.{slot}')
            if 'entity data: {' in out:
                item = out.partition('entity data: {')[2][:-1]
                count = re.search(r'(?:^|, )count: (\d+)', item)
                sums[re.sub(r'(^|, )count: \d+(?=, |$)', '', item).removeprefix(', ')] += int(count[1]) if count else 1
        return sums


def show(title, items):
    print(f'\n{title}')
    for row in (9, 18, 27, 0):
        print('    ' + ' | '.join(f'{name(items[i][1])[:13]} {items[i][0]}' if i in items else '.' for i in range(row, row + 9)))


def run(rc):
    rc('forceload add -32 -32 63 63')
    bob = Player('Bob')
    time.sleep(1)
    rc('gamemode survival Bob')
    rc('difficulty peaceful')
    rc('fill -20 -60 -20 40 -40 40 air')
    rc('tp Bob 0 -60 0')
    pockets = Pockets(rc)

    def sort():
        return rc('execute as Bob at Bob run sortinv')

    def change(changes):
        return rc(f'execute as Bob run sortinv save {changes}') or 'Saved'

    def standard():
        rc('execute as Bob run sortinv reset')

    def names():
        return {slot: name(rest) for slot, (_, rest) in pockets.get().items()}

    messy = {0: ('cobblestone', 40), 1: 'iron_pickaxe', 2: ('diamond', 5), 3: 'iron_chestplate', 4: ('torch', 30), 5: 'stone_sword', 6: ('bread', 12), 7: 'shield',
             8: ('rotten_flesh', 9), 9: 'diamond_sword', 10: ('iron_ingot', 40), 12: 'water_bucket', 13: ('oak_planks', 64), 14: ('cooked_beef', 20), 15: 'iron_axe',
             16: 'iron_shovel', 17: 'bow', 18: ('arrow', 50), 20: 'leather_helmet', 21: 'diamond_helmet', 22: 'iron_leggings', 23: 'golden_boots',
             24: ('gold_ingot', 7), 25: ('string', 5), 26: ('cobblestone', 50), 27: ('poppy', 3), 28: ('repeater', 2), 29: ('netherite_ingot', 1), 30: ('ender_pearl', 9),
             31: ('apple', 4), 32: ('white_wool', 20), 33: 'stone_pickaxe', 34: ('iron_ingot', 30), 35: ('cobblestone', 64)}

    # No chests.
    pockets.put(messy)
    before = pockets.everything()
    out = sort()
    after = pockets.get()
    show(f'No chest near: {out}', after)
    check(before == pockets.everything(), 'nothing lost or made')
    check([pockets.worn(s) for s in ARMOR] == ['diamond_helmet', 'iron_chestplate', 'iron_leggings', 'golden_boots'], 'the best armour is on')
    check(pockets.worn('offhand') == 'shield', 'shield in the offhand')
    now = names()
    check([now.get(i) for i in range(9)] == ['diamond_sword', 'iron_pickaxe', 'iron_axe', 'iron_shovel', 'bow', 'oak_planks', 'torch', 'water_bucket', 'cooked_beef']
          or [now.get(i) for i in range(9)] == ['diamond_sword', 'iron_pickaxe', 'iron_axe', 'iron_shovel', 'bow', 'cobblestone', 'torch', 'water_bucket', 'cooked_beef'], f'hotbar: {[now.get(i) for i in range(9)]}')
    check(now.get(17) == 'netherite_ingot' and now.get(26) == 'diamond' and {n % 9 for n, i in now.items() if i in ('diamond', 'gold_ingot', 'iron_ingot', 'netherite_ingot')} <= {7, 8}, 'valuables on the right')
    check(max(n % 9 for n, i in now.items() if n > 8 and i in ('arrow', 'ender_pearl', 'bread')) <= 2, 'essentials on the left')
    check('no chest within 10 blocks' in out, 'says that there is no chest')
    check('already sorted' in sort() and pockets.get() == after, 'sorting again changes nothing')

    # Chests: one with cobblestone, one named Misc, one empty, one private.
    def chests():
        fill(rc, '3 -60 0', 'barrel', {4: ('cobblestone', 10)})
        fill(rc, '3 -60 2', 'barrel')
        rc('data merge block 3 -60 2 {CustomName:"Misc stuff"}')
        fill(rc, '3 -60 4', 'chest')
        fill(rc, '3 -60 6', 'barrel', {0: ('string', 1)})
        rc('data merge block 3 -60 6 {CustomName:"Private"}')
        return [read(rc, f'3 -60 {z}') for z in (0, 2, 4, 6)]

    def chest_totals():
        sums = collections.Counter()
        for z in (0, 2, 4, 6):
            for count, rest in read(rc, f'3 -60 {z}').values():
                sums[rest] += count
        return sums

    chests()
    pockets.put(messy)
    before = pockets.everything() + chest_totals()
    out = sort()
    show(f'With chests: {out}', pockets.get())
    first, misc, empty, private = (read(rc, f'3 -60 {z}') for z in (0, 2, 4, 6))
    check(before == pockets.everything() + chest_totals(), 'nothing lost or made')
    check({name(r) for _, r in first.values()} == {'cobblestone'} and {'rotten_flesh', 'string', 'poppy', 'repeater', 'white_wool', 'stone_pickaxe', 'stone_sword', 'leather_helmet'} <= {name(r) for _, r in misc.values()},
          f'cobblestone with cobblestone, the rest in the Misc chest: {sorted(name(r) for _, r in misc.values())}')
    check(not empty and len(private) == 1, 'the other chests are left alone')
    kept = names().values()
    check({'diamond', 'iron_ingot', 'arrow', 'ender_pearl', 'water_bucket', 'cooked_beef', 'bread'} <= set(kept) and 'apple' not in kept, 'valuables and essentials stay')
    check('already sorted' in sort(), 'sorting again changes nothing')

    # Settings.
    chests()
    change('chests=off layout=mirrored offhand=totem hotbar=off armor=empty')
    pockets.put(messy | {11: 'totem_of_undying'}, {'armor.head': 'leather_helmet'})
    before = {s: i for s, i in pockets.get().items() if s < 9}
    sort()
    now = names()
    check(pockets.worn('head') == 'leather_helmet' and pockets.worn('chest') == 'iron_chestplate', 'armour only in empty slots')
    check(pockets.worn('offhand') == 'totem_of_undying', 'totem in the offhand')
    check({s: i for s, i in pockets.get().items() if s < 9} == {s: i for s, i in before.items() if s != 3}, 'hotbar left alone')
    check(now.get(9) == 'netherite_ingot' and now.get(17) != 'diamond', 'mirrored')
    standard()
    change('slot1=keep slot2=empty slot3=hoe chests=off')
    pockets.put({0: ('poppy', 1), 1: 'iron_pickaxe', 2: 'iron_sword', 12: 'iron_hoe'})
    sort()
    now = names()
    check(now[0] == 'poppy' and 1 not in now and now[2] == 'iron_hoe', f'own hotbar: {now}')
    for wrong in ('radius=99', 'radius=x', 'armor=banana', 'nonsense=1', 'chests', 'slot1='):
        out = change(wrong)
        check('Saved' not in out, f'"{wrong}" refused: {out[:90]}')
    standard()
    check('Saved' in change('radius=12.0 keepfood=0'), 'numbers as the menu sends them')
    check(json.loads((BUILD / 'server-inventory/config/neo-sortinv.json').read_text()).popitem()[1] == {'radius': '12', 'keepfood': '0'}, 'saved in the config folder')
    check('Saved' in rc('execute as Bob run sortinv set radius 5') and 'Saved' in rc('execute as Bob run sortinv set slot1 bow')
          and 'Saved' not in rc('execute as Bob run sortinv set radius 99'), '/sortinv set')
    standard()

    # Elytra, curses, enchantments, names.
    change('chests=off')
    pockets.put({9: 'diamond_chestplate'}, {'armor.chest': 'elytra'})
    sort()
    check(pockets.worn('chest') == 'elytra', 'elytra stays on')
    chests()
    change('chests=on')
    sort()
    check('diamond_chestplate' in names().values(), 'and the chestplate for later is not put away')
    change('elytra=off')
    sort()
    check(pockets.worn('chest') == 'diamond_chestplate' and 'elytra' in names().values(), 'or it is swapped when set so')
    standard()
    pockets.put({9: 'diamond_helmet', 10: 'netherite_boots[enchantments={binding_curse:1}]', 11: 'iron_boots', 12: 'iron_leggings[enchantments={protection:4}]', 13: 'diamond_leggings',
                 14: 'iron_pickaxe[custom_name="Old Bob"]', 15: 'diamond_pickaxe', 16: 'iron_pickaxe[enchantments={silk_touch:1}]', 17: 'iron_pickaxe', 18: 'shield[damage=300]', 19: 'shield'},
                {'armor.head': 'carved_pumpkin[enchantments={binding_curse:1}]'})
    before = pockets.everything() + chest_totals()
    sort()
    check(before == pockets.everything() + chest_totals(), 'nothing lost or made')
    check(pockets.worn('head') == 'carved_pumpkin' and pockets.worn('feet') == 'iron_boots', 'cursed things are not swapped or put on')
    check(pockets.worn('legs') == 'iron_leggings', 'enchantments count')
    left = [r for _, r in pockets.get().values() if 'pickaxe' in r]
    check(len(left) == 3 and any('Old Bob' in r for r in left) and any('silk' in r for r in left), 'named and enchanted ones stay, the plain spare one goes')
    check('damage' not in rc('data get entity Bob equipment.offhand'), 'the best shield is the one in use')

    # A full inventory, and full chests.
    for z in (0, 2, 4, 6):
        rc(f'setblock 3 -60 {z} air')
    fill(rc, '3 -60 0', 'barrel', {s: ('dirt', 64) for s in range(27)})
    pockets.put({s: ('rotten_flesh', 60) for s in range(35)} | {35: 'iron_helmet'}, {'armor.head': 'leather_helmet', 'weapon.offhand': 'iron_sword'})
    before = pockets.everything()
    out = sort()
    check(before == pockets.everything() and pockets.worn('head') == 'iron_helmet' and 'no chest near you has a place' in out, f'everything full: {out}')

    # Random inventories with random settings.
    rng, bad, options = random.Random(5), [], {
        'armor': ['best', 'empty', 'off'], 'elytra': ['on', 'off'], 'offhand': ['shield', 'totem', 'off'], 'layout': ['sides', 'mirrored', 'rows', 'off'], 'named': ['on', 'off'],
        'hotbar': ['on', 'off'], 'chests': ['on', 'on', 'off'], 'where': ['any', 'matching', 'misc'], 'keepblocks': range(10), 'keepfood': range(10), 'keepnamed': ['on', 'off'],
        'tidy': ['on', 'off'], 'valuables': ['on', 'off'], 'gear': ['on', 'off'], 'blocks': ['on', 'off'],
        **{f'slot{n}': ['sword', 'blocks', 'food', 'empty', 'keep', 'shield', 'arrows', 'crossbow'] for n in range(1, 10)}}
    wearable = [i for i in ITEMS if re.search('_(helmet|chestplate|leggings|boots)$|^(shield|elytra|totem_of_undying|carved_pumpkin)$', i)]
    for turn in range(40):
        standard()
        chosen = ' '.join(f'{key}={rng.choice(values)}' for key, values in options.items())
        assert 'Saved' in change(chosen)
        pool = rng.sample(ITEMS, rng.choice([8, 60])) + rng.sample(wearable, 8)
        full = rng.choice([.3, .8, 1])
        for z in (0, 2, 4):
            fill(rc, f'3 -60 {z}', rng.choice(['barrel', 'chest']), {s: (i, amount(rng, i)) for s in range(27) if rng.random() < full for i in [rng.choice(pool)]})
        pockets.put({s: (i, amount(rng, i)) for s in range(36) if rng.random() < full for i in [rng.choice(pool)]},
                    {f'armor.{s}': rng.choice([i for i in wearable if i.endswith(k)]) for s, k in ARMOR.items() if rng.random() < .5})
        before = pockets.everything() + chest_totals()
        out = sort()
        between = pockets.get()
        if before != pockets.everything() + chest_totals() or "add up" in out or not out:
            bad.append((turn, chosen, out))
        out = sort()
        # Tidying the chests can make room for more, so then a second run may still do something.
        if 'tidy=off' in chosen and pockets.get() != between or before != pockets.everything() + chest_totals():
            bad.append((turn, 'again', chosen, out))
    check(not bad, f'40 random inventories: nothing lost, and stable {bad[:3]}')
    standard()

    # As the player itself, without operator rights.
    bob.packets.clear()
    bob.command('sortinv settings')
    time.sleep(1)
    check(any(b'Inventory sorter' in p for p in bob.packets), 'the settings menu opens for a player without mods')
    bob.command('sortinv save radius=20 armor=off')
    time.sleep(1)
    check('"radius": "20"' in (BUILD / 'server-inventory/config/neo-sortinv.json').read_text(), 'saving from the menu')
    rc('gamemode spectator Bob')
    check("can't" in sort(), 'spectators are refused')


if __name__ == '__main__':
    main(run, 'server-inventory', PORT)
