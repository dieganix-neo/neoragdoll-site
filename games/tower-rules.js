// The numbers and the rooms of the tower. Nothing here draws or makes a sound, so all of it can be tested.
export const STATS = {
  strength: { name: 'Strength', about: '+8% damage', each: .08, icon: 'sword' },
  speed: { name: 'Speed', about: '+3% speed, faster swings', each: .03, icon: 'boot' },
  health: { name: 'Health', about: '+10 health', each: 10, icon: 'heart' },
  defence: { name: 'Defence', about: '3% less damage taken', each: .03, icon: 'shield' },
  luck: { name: 'Luck', about: 'More crits, coins and hearts', each: 1, icon: 'clover' },
};
export const TOP_STAT = 10, TOP_WEAPON = 8;
export const statPrice = level => Math.round(18 * 1.38 ** level / 2) * 2;
export const WEAPONS = {
  sword: { name: 'Sword', price: 0, melee: true, damage: 10, time: .27, reach: 33, push: 120, about: 'Quick, with a big third hit' },
  axe: { name: 'Axe', price: 120, melee: true, damage: 19, time: .43, reach: 32, push: 210, about: 'Slow and heavy, breaks shields' },
  spear: { name: 'Spear', price: 160, melee: true, damage: 11, time: .3, reach: 48, push: 95, about: 'The longest reach' },
  bow: { name: 'Bow', price: 0, damage: 9, time: .28, cost: 1, about: 'A fast arrow for 1 energy' },
  staff: { name: 'Magic staff', price: 220, damage: 17, time: .4, cost: 2, about: 'A star that bursts, for 2 energy' },
};
export const weaponPrice = (name, level) => Math.round((name === 'sword' || name === 'bow' ? 26 : 36) * 1.55 ** (level - 1));
export const weaponDamage = (name, level) => WEAPONS[name].damage * (1 + .2 * (level - 1));

// What you can pick between two floors. most: how many times. rare: seen less, unless you are lucky.
export const CARDS = {
  strength: { name: 'Sharp claws', about: '+15% damage', most: 9, icon: 'sword' },
  speed: { name: 'Quick paws', about: '+8% speed, faster swings', most: 5, icon: 'boot' },
  health: { name: 'Big breakfast', about: '+20 health, and heals 20', most: 9, icon: 'heart' },
  defence: { name: 'Thick fluff', about: '7% less damage taken', most: 5, icon: 'shield' },
  luck: { name: 'Lucky whisker', about: '+4 luck: crits, coins, hearts', most: 5, icon: 'clover' },
  snack: { name: 'Fish snack', about: 'Heals half your health', most: 99, icon: 'fish' },
  energy: { name: 'Zoomies', about: '+2 energy, fills faster', most: 3, icon: 'bolt' },
  jump: { name: 'Double jump', about: 'Jump again in the air', most: 1, icon: 'wing' },
  glide: { name: 'Glider cape', about: 'Hold jump to float down', most: 1, icon: 'cape' },
  fire: { name: 'Fire blade', about: 'Hits set monsters alight', most: 3, icon: 'fire', rare: true },
  frost: { name: 'Frost bite', about: 'Hits slow monsters down', most: 1, icon: 'frost', rare: true },
  storm: { name: 'Storm purr', about: 'Every 5th hit throws lightning', most: 2, icon: 'bolt', rare: true },
  vampire: { name: 'Vampire fangs', about: 'Heals 2 for each monster', most: 3, icon: 'fang', rare: true },
  dash: { name: 'Claw dash', about: 'Dashing cuts through monsters', most: 2, icon: 'boot', rare: true },
  reach: { name: 'Long blade', about: '+20% reach', most: 2, icon: 'sword' },
  arrows: { name: 'Twin shot', about: '+1 arrow or star', most: 2, icon: 'arrows', rare: true },
  life: { name: 'Ninth life', about: 'Get up once when you fall', most: 1, icon: 'cat', rare: true },
};
export function deal(powers, floor, luck, rand = Math.random, hurt = false) {
  const bag = Object.entries(CARDS).filter(([id, c]) => (powers[id] || 0) < c.most && (id !== 'snack' || hurt)).map(([id, c]) => [id, c.rare ? .45 + Math.min(.55, luck * .025) + (floor % 5 === 0 ? .6 : 0) : 1]);
  const out = [];
  while (out.length < 3 && bag.length) {
    let n = rand() * bag.reduce((a, [, w]) => a + w, 0), i = 0;
    while (i < bag.length - 1 && (n -= bag[i][1]) > 0) i++;
    out.push(bag.splice(i, 1)[0][0]);
  }
  return out;
}

// Everything the cat is right now: what was bought at the camp, and the cards of this climb
export function strengthOf(save, powers = {}, armour = 0) {
  const s = id => save.stats[id] || 0, p = id => powers[id] || 0, luck = s('luck') + p('luck') * 4;
  return {
    power: (1 + s('strength') * .08) * (1 + p('strength') * .15), speed: 1 + s('speed') * .03 + p('speed') * .08, haste: 1 + s('speed') * .025 + p('speed') * .08,
    health: 100 + s('health') * 10 + p('health') * 20, shield: 1 - (1 - s('defence') * .03) * (1 - p('defence') * .07) * (1 - armour / 100),
    luck, crit: .05 + luck * .015, energy: 5 + p('energy') * 2, refill: .3 + p('energy') * .25, reach: 1 + p('reach') * .2,
  };
}

// ---------- monsters ----------
// w, h: the part that can be hit. heavy: how little it is pushed.
export const KINDS = {
  zombie: { hp: 26, hit: 12, coins: 2, w: 12, h: 22, speed: 30, from: 1, often: 5, heavy: 1 },
  rat: { hp: 12, hit: 8, coins: 1, w: 16, h: 11, speed: 84, from: 2, often: 3, heavy: .7 },
  skeleton: { hp: 20, hit: 11, coins: 3, w: 12, h: 23, speed: 34, from: 3, often: 3, heavy: .9 },
  bat: { hp: 12, hit: 8, coins: 2, w: 14, h: 11, speed: 52, from: 2, often: 3, heavy: .6, flies: true },
  slime: { hp: 30, hit: 11, coins: 2, w: 17, h: 14, speed: 60, from: 6, often: 4, heavy: 1.1 },
  mini: { hp: 9, hit: 6, coins: 1, w: 9, h: 8, speed: 70, from: 99, often: 0, heavy: .6 },
  ghost: { hp: 24, hit: 13, coins: 3, w: 14, h: 18, speed: 34, from: 8, often: 3, heavy: .8, flies: true, walls: true },
  knight: { hp: 48, hit: 18, coins: 5, w: 14, h: 24, speed: 24, from: 11, often: 3, heavy: 1.7 },
  witch: { hp: 30, hit: 13, coins: 5, w: 12, h: 26, speed: 0, from: 13, often: 2, heavy: 1.2 },
};
export const BOSSES = {
  king: { name: 'The Zombie King', hp: 480, hit: 20, coins: 40, w: 32, h: 50, speed: 34, heavy: 9, boss: true },
  bones: { name: 'The Bone Lord', hp: 760, hit: 18, coins: 60, w: 28, h: 54, speed: 40, heavy: 9, boss: true, flies: true },
  queen: { name: 'The Slime Queen', hp: 1080, hit: 20, coins: 80, w: 44, h: 38, speed: 90, heavy: 9, boss: true },
  vacuum: { name: 'The Vacuum Cleaner', hp: 1500, hit: 22, coins: 120, w: 42, h: 42, speed: 44, heavy: 12, boss: true },
};
const LINE = ['king', 'bones', 'queen', 'vacuum'];
export const bossOf = floor => floor % 5 ? null : LINE[(floor / 5 - 1) % 4];
export const placeOf = floor => Math.floor((floor - 1) / 5) % 4;
export const toughness = floor => 1 + (floor - 1) * .13 + (floor - 1) ** 2 * .013;
export const fierceness = floor => 1 + (floor - 1) * .055 + (floor - 1) ** 2 * .0016;
// With two cats there are more monsters, and each can take more
export const TWO = { more: 1.4, tough: 1.35, boss: 1.7 };
// The groups that come one after another on a floor
export function waves(floor, rand = Math.random, cats = 1) {
  if (bossOf(floor)) return [[bossOf(floor)]];
  const kinds = Object.entries(KINDS).filter(([, k]) => k.from <= floor && k.often), fresh = kinds.filter(([, k]) => k.from === floor).map(k => k[0]);
  const all = Math.round(Math.min(16, 3 + Math.floor(floor * .8)) * (cats > 1 ? TWO.more : 1)), groups = Math.min(4, 1 + Math.ceil(all / 5)), out = Array.from({ length: groups }, () => []);
  for (let i = 0; i < all; i++) {
    let n = rand() * kinds.reduce((a, [, k]) => a + k.often, 0), j = 0;
    while (j < kinds.length - 1 && (n -= kinds[j][1].often) > 0) j++;
    out[i % groups].push(i < fresh.length ? fresh[i] : kinds[j][0]);
  }
  return out;
}

// ---------- rooms ----------
// '#' stone, '=' a plank you can jump up through, '^' spikes. The cat can jump three tiles.
export const JUMP = 3;
export function makeRoom(floor, rand = Math.random) {
  const boss = bossOf(floor), pick = (a, b) => a + Math.floor(rand() * (b - a + 1)), h = 15, ground = 12, w = boss ? 30 : Math.min(42, 26 + Math.floor(floor / 3) + pick(0, 4));
  const g = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => y < 2 || y >= ground || !x || x === w - 1 ? '#' : '.'));
  const planks = (y, x0, x1) => { for (let x = Math.max(1, x0); x <= Math.min(w - 2, x1); x++) if (g[y][x] === '.') g[y][x] = '='; };
  if (boss) { planks(9, 4, 8); planks(9, w - 9, w - 5); }
  else {
    const blocks = [];
    for (let i = pick(0, 2 + Math.floor(floor / 8)), tries = 0; i > 0 && tries < 20; tries++) {
      const wide = pick(2, 5), x = pick(7, w - 8 - wide), tall = pick(1, 2);
      if (blocks.some(b => x < b.x + b.wide + 3 && b.x < x + wide + 3)) continue;
      blocks.push({ x, wide, tall }); i--; for (let a = 0; a < wide; a++) for (let b = 1; b <= tall; b++) g[ground - b][x + a] = '#';
    }
    if (floor > 2) for (let i = pick(0, Math.min(3, 1 + Math.floor(floor / 5))), tries = 0; i > 0 && tries < 20; tries++) {
      const wide = pick(2, 3), x = pick(7, w - 8 - wide); let free = true;
      for (let a = -2; a < wide + 2; a++) if (g[ground - 1][x + a] !== '.') free = false;
      if (free) { for (let a = 0; a < wide; a++) g[ground - 1][x + a] = '^'; i--; }
    }
    for (let x = pick(3, 7); x < w - 6;) {
      const long = pick(3, 7); planks(9, x, Math.min(w - 6, x + long - 1));
      if (rand() < .62) { const off = pick(-3, long), long2 = pick(3, 5); planks(6, Math.max(2, x + off), Math.min(w - 3, x + off + long2 - 1)); }
      x += long + pick(2, 5);
    }
    // room for a head above the tall blocks
    for (const b of blocks) if (b.tall > 1) for (let a = -1; a <= b.wide; a++) if (g[9][b.x + a] === '=') g[9][b.x + a] = '.';
    // nothing hangs where it can't be reached
    for (let x = 1; x < w - 1; x++) if (g[6][x] === '=') { let near = false; for (let a = -4; a <= 4; a++) if (g[9][x + a] === '=' ) near = true; if (!near) g[6][x] = '.'; }
  }
  const flip = floor % 2 === 0; if (flip) for (const row of g) row.reverse();
  const room = { w, h, ground, floor, boss, rows: g.map(r => r.join('')), start: flip ? w - 3.5 : 3.5, door: flip ? 3 : w - 3, torches: [] };
  room.at = (x, y) => y < 0 || y >= h || x < 0 || x >= w ? '#' : room.rows[y][x];
  for (let x = 6; x < w - 4; x += pick(7, 9)) room.torches.push({ x: x * 16 + 8, y: (g[9][x] === '=' || g[8][x] !== '.' ? 7.6 : 9) * 16 });
  return room;
}
// The same room again from what a friend sent
export function roomOf({ rows, start, door, boss, torches }) {
  const room = { w: rows[0].length, h: rows.length, ground: 12, boss: boss || null, rows, start, door, torches: torches.map(([x, y]) => ({ x, y })) };
  room.at = (x, y) => y < 0 || y >= room.h || x < 0 || x >= room.w ? '#' : room.rows[y][x]; return room;
}
// Places to stand in a room: [x, y] in tiles, y is the tile above the ground
export function standing(room) {
  const out = [];
  for (let y = 3; y < room.h; y++) for (let x = 2; x < room.w - 2; x++) if ('#='.includes(room.at(x, y)) && room.at(x, y - 1) === '.' && room.at(x, y - 2) === '.') out.push([x, y - 1]);
  return out;
}
