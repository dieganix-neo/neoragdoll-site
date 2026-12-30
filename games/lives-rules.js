// The numbers and the park of Nine Lives. Nothing here draws or makes a sound, so all of it can be tested.
// VERSION goes up when players with an older copy of the page can no longer play together.
export const VERSION = 1, S = 16, TOP_CATS = 4, TOP_LIVES = 9, TOP_GUN = 6, TOP_BUILD = 4, TOP_PERK = 8, TOP_BUILDS = 34;

// every: seconds between shots. mag: shots before reloading. spread: how wide it sprays. through: how many zombies a bullet passes.
export const GUNS = {
  pistol: { name: 'Pistol', price: 0, up: 90, damage: 13, every: .24, mag: 12, reload: .95, speed: 430, range: 190, spread: .03, about: 'Small, quick and yours from the start' },
  smg: { name: 'Purr gun', price: 260, damage: 9, every: .085, mag: 34, reload: 1.3, speed: 440, range: 165, spread: .11, about: 'Purrs out bullets, a bit wild' },
  shotgun: { name: 'Shotgun', price: 380, damage: 11, pellets: 7, every: .72, mag: 6, reload: 1.5, speed: 400, range: 105, spread: .2, push: 90, about: 'Seven pellets, best up close' },
  rifle: { name: 'Rifle', price: 900, damage: 21, every: .13, mag: 30, reload: 1.5, speed: 520, range: 230, spread: .035, through: 1, about: 'Straight and strong, goes through one' },
  sniper: { name: 'Long shot', price: 1200, damage: 150, every: 1, mag: 5, reload: 1.8, speed: 760, range: 380, spread: 0, through: 6, push: 120, about: 'One bullet for a whole queue of zombies' },
  flamer: { name: 'Spicy breath', price: 1500, damage: 7, every: .045, mag: 110, reload: 1.9, speed: 190, range: 82, spread: .2, through: 9, burn: 3, art: 'flame', about: 'Fire that sticks. Short reach' },
  rocket: { name: 'Fish rocket', price: 2300, damage: 170, every: .95, mag: 4, reload: 2.2, speed: 260, range: 300, spread: .01, blast: 46, art: 'rocket', about: 'A tin of tuna with a very big bang' },
  minigun: { name: 'Minigun', price: 3600, damage: 17, every: .048, mag: 160, reload: 2.6, speed: 500, range: 210, spread: .09, through: 1, slow: .72, about: 'Never stops. Heavy to carry' },
};
export const gunPrice = (gun, level) => { const g = GUNS[gun]; return !level ? g.price : Math.round((g.up || g.price * .45) * 1.45 ** (level - 1) / 5) * 5; };
export const gunAt = (gun, level) => { const g = GUNS[gun], n = level - 1; return { ...g, damage: g.damage * (1 + .24 * n), mag: Math.round(g.mag * (1 + .14 * n)), reload: g.reload * (1 - .06 * n), blast: g.blast && g.blast * (1 + .08 * n) }; };

export const BUILDS = {
  post: { name: 'Scratching post', price: 35, health: 260, about: 'Zombies stop to chew on it' },
  trap: { name: 'Mouse trap', price: 25, health: 1, flat: true, damage: 130, blast: 26, about: 'Snaps once, hits everyone near' },
  sentry: { name: 'Sentry gun', price: 180, health: 120, damage: 8, every: .22, range: 118, about: 'Shoots the nearest zombie by itself' },
  sprinkler: { name: 'Sprinkler', price: 160, health: 110, damage: 2.5, every: .5, range: 56, slow: .5, about: 'Water! Slows all around it' },
  bed: { name: 'Cat bed', price: 240, health: 90, heal: 7, range: 40, about: 'Heals cats that stay close' },
  zapper: { name: 'Static tree', price: 420, health: 130, damage: 26, every: 1.05, range: 92, chain: 3, about: 'Lightning that jumps between zombies' },
  mortar: { name: 'Yarn mortar', price: 650, health: 120, damage: 60, every: 2.1, range: 210, near: 40, blast: 36, about: 'Lobs exploding yarn a long way' },
};
export const buildPrice = (kind, level) => Math.round(BUILDS[kind].price * (level ? .7 * 1.4 ** (level - 1) : 1) / 5) * 5;
export const buildAt = (kind, level) => { const b = BUILDS[kind], n = level - 1; return { ...b, health: Math.round(b.health * (1 + .4 * n)), damage: b.damage && b.damage * (1 + .5 * n), range: b.range && b.range * (1 + .08 * n), heal: b.heal && b.heal * (1 + .5 * n), chain: b.chain && b.chain + n, every: b.every && b.every * (1 - .06 * n) }; };

export const PERKS = {
  health: { name: 'Big breakfast', about: '+20 health', price: 60 },
  power: { name: 'Sharp eyes', about: '+10% damage', price: 90 },
  haste: { name: 'Quick paws', about: 'Shoots and reloads 7% faster', price: 90 },
  speed: { name: 'Zoomies', about: '+5% speed, dash comes back sooner', price: 60 },
  crit: { name: 'Lucky whisker', about: '+5% chance of a double hit', price: 80 },
  heal: { name: 'Nap power', about: 'Heals by itself after a rest', price: 80 },
  greed: { name: 'Shiny things', about: '+8% coins', price: 100 },
  handy: { name: 'Handy cat', about: 'Everything you build hits 12% harder', price: 120 },
};
export const perkPrice = (perk, level) => Math.round(PERKS[perk].price * 1.5 ** level / 5) * 5;
export const lifePrice = bought => 300 + 250 * bought;

// cost: how much of a wave one takes up. from: the first wave it comes in. r: half its width.
export const ZOMBIES = {
  walker: { name: 'Zombie', health: 30, speed: 31, hit: 9, every: .9, coins: 9, cost: 1, from: 1, often: 10, r: 6, tall: 24 },
  runner: { name: 'Runner', health: 20, speed: 54, hit: 7, every: .7, coins: 10, cost: 1.2, from: 2, often: 5, r: 5, tall: 22 },
  rat: { name: 'Zombie rat', health: 11, speed: 64, hit: 5, every: .6, coins: 5, cost: .6, from: 3, often: 4, r: 5, tall: 12 },
  spitter: { name: 'Spitter', health: 34, speed: 27, hit: 9, every: 2.4, coins: 14, cost: 1.8, from: 4, often: 3, r: 6, tall: 24, shoots: 118 },
  pigeon: { name: 'Zombie pigeon', health: 16, speed: 46, hit: 6, every: .9, coins: 9, cost: 1.2, from: 6, often: 3, r: 6, tall: 18, flies: true },
  bomber: { name: 'Bomber', health: 42, speed: 36, hit: 34, every: 1, coins: 16, cost: 2, from: 7, often: 2.4, r: 6, tall: 24, bomb: 34 },
  riot: { name: 'Riot zombie', health: 85, speed: 26, hit: 13, every: 1, coins: 24, cost: 3, from: 8, often: 2.4, r: 7, tall: 25, shield: true },
  brute: { name: 'Brute', health: 230, speed: 23, hit: 26, every: 1.4, coins: 50, cost: 6, from: 9, often: 1.4, r: 10, tall: 36, smash: 5, heavy: 4 },
  blob: { name: 'Jelly', health: 18, speed: 36, hit: 6, every: .8, coins: 3, cost: 1, from: 999, often: 0, r: 5, tall: 9 },
  king: { name: 'Zombie King', health: 1500, speed: 24, hit: 28, every: 1.2, coins: 260, boss: true, r: 18, tall: 58, heavy: 30, smash: 8 },
  queen: { name: 'Slime Queen', health: 2000, speed: 26, hit: 24, every: 1.1, coins: 340, boss: true, r: 22, tall: 44, heavy: 30, smash: 8 },
  bones: { name: 'Bone Lord', health: 2500, speed: 20, hit: 24, every: 1.2, coins: 420, boss: true, r: 18, tall: 58, heavy: 30, smash: 8 },
  vacuum: { name: 'Vacuum Cleaner', health: 3200, speed: 26, hit: 30, every: 1, coins: 520, boss: true, r: 22, tall: 44, heavy: 30, smash: 10 },
};
export const BOSSES = ['king', 'queen', 'bones', 'vacuum'];
export const bossOf = wave => wave % 5 ? null : BOSSES[(wave / 5 - 1) % 4];
export const toughness = wave => (1 + .13 * (wave - 1)) * 1.06 ** Math.max(0, wave - 7);
export const fierceness = wave => 1 + .045 * (wave - 1);
export const MOST_AT_ONCE = 64;

// Who comes in this wave, in order. More cats, more zombies.
export function waveOf(wave, cats = 1, rnd = Math.random) {
  let left = (7 + wave * 3.6 + Math.max(0, wave - 10) * 1.4) * (1 + .7 * (cats - 1)) * (bossOf(wave) ? .55 : 1); const out = [];
  const kinds = Object.entries(ZOMBIES).filter(([, z]) => z.from <= wave), all = kinds.reduce((n, [, z]) => n + z.often, 0);
  while (left > 0) { let r = rnd() * all, kind = 'walker'; for (const [k, z] of kinds) if ((r -= z.often) < 0) { kind = k; break; } if (ZOMBIES[kind].cost > left + 1) kind = 'walker'; out.push(kind); left -= ZOMBIES[kind].cost; }
  // something new is always seen in its first wave
  for (const [k, z] of kinds) if (z.from === wave && !out.includes(k)) out.splice(Math.floor(out.length / 2), 0, k);
  if (bossOf(wave)) out.splice(2, 0, bossOf(wave)); return out;
}

// What a zombie may drop
export const GIFTS = { heart: { often: 5, say: 'Health' }, catnip: { often: 2, say: 'Catnip! Double damage' }, coins: { often: 2, say: 'Double coins' }, freeze: { often: 1.5, say: 'Frozen stiff' }, nuke: { often: 1, say: 'Hairball!' } };

// ---------- the park ----------
// '.' ground, '#' too tall to shoot over, 'o' low: stops feet but not bullets, 'g' the ways in
export const WIDE = 48, HIGH = 34, INSIDE = { x0: 2, y0: 4, x1: 46, y1: 32 };
export const PROPS = [
  { kind: 'fountain', x: 22, y: 15, w: 4, h: 3, low: true }, { kind: 'van', x: 28, y: 7, w: 4, h: 2 }, { kind: 'shed', x: 6, y: 6, w: 4, h: 3 },
  { kind: 'phone', x: 17, y: 8, w: 1, h: 1 }, { kind: 'phone', x: 31, y: 26, w: 1, h: 1 }, { kind: 'postbox', x: 40, y: 13, w: 1, h: 1 },
  ...[[13, 11], [35, 10], [8, 14], [39, 20], [12, 24], [34, 23], [19, 27], [28, 28], [43, 7], [4, 28], [43, 28], [18, 20], [29, 13]].map(([x, y]) => ({ kind: 'tree', x, y, w: 1, h: 1 })),
  ...[[20, 12], [26, 12], [20, 21], [26, 21], [7, 20], [38, 16]].map(([x, y]) => ({ kind: 'bench', x, y, w: 2, h: 1, low: true })),
  { kind: 'crates', x: 14, y: 16, w: 2, h: 2, low: true }, { kind: 'crates', x: 33, y: 17, w: 2, h: 2, low: true }, { kind: 'car', x: 7, y: 27, w: 4, h: 2, low: true }, { kind: 'car', x: 37, y: 27, w: 4, h: 2, low: true }, { kind: 'bins', x: 37, y: 6, w: 2, h: 1, low: true }, { kind: 'bins', x: 23, y: 29, w: 2, h: 1, low: true },
];
export const LAMPS = [[12, 8], [24, 10], [37, 9], [5, 18], [16, 14], [31, 20], [42, 18], [15, 26], [24, 24], [35, 29]];
export const GATES = [{ x: 11, y: 0, w: 3, h: 4 }, { x: 34, y: 0, w: 3, h: 4 }, { x: 0, y: 15, w: 2, h: 3 }, { x: 46, y: 15, w: 2, h: 3 }, { x: 11, y: 32, w: 3, h: 2 }, { x: 34, y: 32, w: 3, h: 2 }];
export const PARK = (() => {
  const g = Array.from({ length: HIGH }, (_, y) => Array.from({ length: WIDE }, (_, x) => x < INSIDE.x0 || x >= INSIDE.x1 || y < INSIDE.y0 || y >= INSIDE.y1 ? '#' : '.'));
  const put = (o, t) => { for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) g[y][x] = t; };
  for (const o of GATES) put(o, 'g'); for (const o of PROPS) put(o, o.low ? 'o' : '#'); return g.map(r => r.join(''));
})();
export const at = (x, y) => x < 0 || y < 0 || x >= WIDE || y >= HIGH ? '#' : PARK[y][x];
