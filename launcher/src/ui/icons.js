'use strict';
// Profile icons: real Minecraft blocks, items and mob heads, drawn from the game's own
// textures the way the inventory shows them. No textures are in this folder: textures.js
// in the main process gets them from Mojang and hands them over with load().
const NEO_ICONS = (() => {
  const W = 500, H = 560;
  // Brightness of the top, left and right side, and the two colours the game gives plains grass.
  const SHADE = [1, .8, .6], GRASS = [124, 189, 107];

  // A side is a list of layers: a texture, and optionally which part of it, where it goes and its tint.
  const side = (t, more) => [{ t: `block/${t}`, ...more }];
  const same = t => [side(t), side(t), side(t)];
  const column = (top, around) => [side(top), side(around), side(around)];
  const front = (top, left, right) => [side(top), side(left), side(right)];
  const part = (t, x, y, w, h, dx = 0, dy = 0, flip = false) => ({ t: `entity/${t}`, x, y, w, h, dx, dy, flip });
  const head = t => [[part(t, 8, 0, 8, 8)], [part(t, 16, 8, 8, 8)], [part(t, 8, 8, 8, 8)]];
  const chest = t => [
    [part(t, 28, 0, 14, 14)],
    [part(t, 28, 33, 14, 10, 0, 4, true), part(t, 28, 14, 14, 5, 0, 0, true)],
    [part(t, 42, 33, 14, 10, 0, 4, true), part(t, 42, 14, 14, 5, 0, 0, true), part(t, 1, 1, 2, 4, 6, 3, true)],
  ];
  const grassy = [{ t: 'block/grass_block_side' }, { t: 'block/grass_block_side_overlay', tint: GRASS }];

  const BLOCKS = {
    grass_block: ['Grass Block', [side('grass_block_top', { tint: GRASS }), grassy, grassy]],
    dirt: ['Dirt', same('dirt')],
    crafting_table: ['Crafting Table', front('crafting_table_top', 'crafting_table_side', 'crafting_table_front')],
    furnace: ['Furnace', front('furnace_top', 'furnace_side', 'furnace_front')],
    lit_furnace: ['Lit Furnace', front('furnace_top', 'furnace_side', 'furnace_front_on')],
    chest: ['Chest', chest('chest/normal'), 14],
    ender_chest: ['Ender Chest', chest('chest/ender'), 14],
    tnt: ['TNT', column('tnt_top', 'tnt_side')],
    bookshelf: ['Bookshelf', column('oak_planks', 'bookshelf')],
    stone: ['Stone', same('stone')],
    cobblestone: ['Cobblestone', same('cobblestone')],
    bricks: ['Bricks', same('bricks')],
    oak_log: ['Oak Log', column('oak_log_top', 'oak_log')],
    oak_planks: ['Oak Planks', same('oak_planks')],
    spruce_planks: ['Spruce Planks', same('spruce_planks')],
    cherry_planks: ['Cherry Planks', same('cherry_planks')],
    coal_ore: ['Coal Ore', same('coal_ore')],
    iron_ore: ['Iron Ore', same('iron_ore')],
    gold_ore: ['Gold Ore', same('gold_ore')],
    redstone_ore: ['Redstone Ore', same('redstone_ore')],
    lapis_ore: ['Lapis Lazuli Ore', same('lapis_ore')],
    emerald_ore: ['Emerald Ore', same('emerald_ore')],
    diamond_ore: ['Diamond Ore', same('diamond_ore')],
    ancient_debris: ['Ancient Debris', column('ancient_debris_top', 'ancient_debris_side')],
    iron_block: ['Block of Iron', same('iron_block')],
    gold_block: ['Block of Gold', same('gold_block')],
    redstone_block: ['Block of Redstone', same('redstone_block')],
    emerald_block: ['Block of Emerald', same('emerald_block')],
    diamond_block: ['Block of Diamond', same('diamond_block')],
    netherite_block: ['Block of Netherite', same('netherite_block')],
    amethyst_block: ['Block of Amethyst', same('amethyst_block')],
    obsidian: ['Obsidian', same('obsidian')],
    crying_obsidian: ['Crying Obsidian', same('crying_obsidian')],
    bedrock: ['Bedrock', same('bedrock')],
    deepslate: ['Deepslate', column('deepslate_top', 'deepslate')],
    netherrack: ['Netherrack', same('netherrack')],
    nether_bricks: ['Nether Bricks', same('nether_bricks')],
    magma_block: ['Magma Block', same('magma')],
    glowstone: ['Glowstone', same('glowstone')],
    sea_lantern: ['Sea Lantern', same('sea_lantern')],
    end_stone: ['End Stone', same('end_stone')],
    purpur_block: ['Purpur Block', same('purpur_block')],
    mycelium: ['Mycelium', column('mycelium_top', 'mycelium_side')],
    podzol: ['Podzol', column('podzol_top', 'podzol_side')],
    snowy_grass: ['Snowy Grass', column('snow', 'grass_block_snow')],
    packed_ice: ['Packed Ice', same('packed_ice')],
    sand: ['Sand', same('sand')],
    sandstone: ['Sandstone', column('sandstone_top', 'sandstone')],
    pumpkin: ['Pumpkin', column('pumpkin_top', 'pumpkin_side')],
    carved_pumpkin: ['Carved Pumpkin', front('pumpkin_top', 'pumpkin_side', 'carved_pumpkin')],
    jack_o_lantern: ["Jack o'Lantern", front('pumpkin_top', 'pumpkin_side', 'jack_o_lantern')],
    melon: ['Melon', column('melon_top', 'melon_side')],
    hay_block: ['Hay Bale', column('hay_block_top', 'hay_block_side')],
    beehive: ['Beehive', front('beehive_end', 'beehive_side', 'beehive_front')],
    target: ['Target', column('target_top', 'target_side')],
    note_block: ['Note Block', same('note_block')],
    jukebox: ['Jukebox', column('jukebox_top', 'jukebox_side')],
    redstone_lamp: ['Redstone Lamp', same('redstone_lamp_on')],
    command_block: ['Command Block', front('command_block_side', 'command_block_side', 'command_block_front')],
  };
  const HEADS = {
    creeper: ['Creeper', head('creeper/creeper'), 8],
    zombie: ['Zombie', head('zombie/zombie'), 8],
    skeleton: ['Skeleton', head('skeleton/skeleton'), 8],
    wither_skeleton: ['Wither Skeleton', head('skeleton/wither_skeleton'), 8],
    enderman: ['Enderman', head('enderman/enderman'), 8],
  };
  const words = 'apple golden_apple bread cookie cake carrot diamond emerald gold_ingot netherite_ingot redstone iron_pickaxe diamond_pickaxe netherite_pickaxe diamond_axe iron_sword diamond_sword netherite_sword bow trident mace fishing_rod totem_of_undying ender_pearl ender_eye nether_star blaze_rod experience_bottle writable_book enchanted_book map compass clock spyglass bucket water_bucket lava_bucket elytra firework_rocket oak_boat music_disc_cat bone heart_of_the_sea name_tag';
  const FILES = { compass: 'compass_00', clock: 'clock_00' };
  const NAMES = { ender_eye: 'Eye of Ender', totem_of_undying: 'Totem of Undying', heart_of_the_sea: 'Heart of the Sea', writable_book: 'Book and Quill', experience_bottle: "Bottle o' Enchanting", map: 'Empty Map', music_disc_cat: 'Music Disc', redstone: 'Redstone Dust' };
  const ITEMS = Object.fromEntries(words.split(' ').map(k => [k, [NAMES[k] || k.split('_').map(w => w[0].toUpperCase() + w.slice(1)).join(' '), `item/${FILES[k] || k}`]]));

  const GROUPS = { Blocks: BLOCKS, Items: ITEMS, Mobs: HEADS };
  // "block:tnt", "item:apple" and "mob:creeper" are saved with a profile.
  const LIST = new Map(Object.entries({ block: BLOCKS, item: ITEMS, mob: HEADS }).flatMap(([kind, all]) => Object.entries(all).map(([k, v]) => [`${kind}:${k}`, v])));
  const groups = Object.fromEntries(Object.entries(GROUPS).map(([title, all]) => [title, [...LIST].filter(([, v]) => Object.values(all).includes(v)).map(([id, v]) => ({ id, name: v[0] }))]));
  const needs = [...new Set([...LIST.values()].flatMap(([, x]) => (typeof x === 'string' ? x : x.flat().map(l => l.t))))];

  // New modpacks start with one of these, so they don't all look the same.
  const STARTERS = { green: 'block:grass_block', blue: 'block:diamond_ore', red: 'block:tnt', gold: 'block:crafting_table', grey: 'block:furnace', purple: 'block:amethyst_block', cyan: 'block:bookshelf', pink: 'block:chest' };
  const name = id => LIST.get(id)[0];
  const has = id => LIST.has(id);
  const starter = color => STARTERS[color] || STARTERS.green;

  const pixels = new Map();   // texture name -> its pixels
  async function load(textures) {
    await Promise.all(Object.entries(textures).map(async ([name, src]) => {
      const img = new Image(); img.src = src; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
      pixels.set(name, g.getImageData(0, 0, img.width, img.height));
    }));
  }

  /** One side as a small canvas, a pixel for each pixel of the texture. */
  function flat(layers, n, shade) {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = n;
    for (const l of layers) {
      // Moving textures are a tall strip, so 16 x 16 is their first frame.
      const p = pixels.get(l.t), { x = 0, y = 0, w = 16, h = 16, dx = 0, dy = 0 } = l;
      for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) {
        const i = ((y + (l.flip ? h - 1 - v : v)) * p.width + x + u) * 4, tint = l.tint || [255, 255, 255];
        g.fillStyle = `rgba(${tint.map((k, j) => Math.round(p.data[i + j] * shade * k / 255))},${p.data[i + 3] / 255})`;
        g.fillRect(dx + u, dy + v, 1, 1);
      }
    }
    return c;
  }
  function draw(id) {
    const [, what, n = 16] = LIST.get(id), c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = W; c.height = H; g.imageSmoothingEnabled = false;
    if (typeof what === 'string') { g.drawImage(flat([{ t: what }], 16, 1), 10, 40, 480, 480); return c; }
    // Each side maps a pixel (u, v) to the canvas: x = a*u + c*v + e, y = b*u + d*v + f.
    const a = 240 / n, b = 120 / n, t = 280 / n;
    const sides = [[a, b, -a, b, 250, 20], [a, b, 0, t, 10, 140], [a, -b, 0, t, 250, 260]];
    what.forEach((layers, f) => { g.setTransform(...sides[f]); g.drawImage(flat(layers, n, SHADE[f]), 0, 0); });
    return c;
  }
  function smaller(big) {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 150; c.height = 168;
    g.imageSmoothingQuality = 'high'; g.drawImage(big, 0, 0, c.width, c.height);
    return c;
  }
  const cache = new Map();
  /** The finished picture of an icon, or null while the textures aren't here yet. */
  function url(id, small) {
    if (!pixels.size) return null;
    const key = id + (small ? ':small' : '');
    if (!cache.has(key)) cache.set(key, (small ? smaller(draw(id)) : draw(id)).toDataURL());
    return cache.get(key);
  }
  /** Shrinks a picture file to a small square. */
  async function picture(file) {
    let img; try { img = await createImageBitmap(file); } catch { throw new Error('That file isn’t a picture NEO can open'); }
    const c = document.createElement('canvas'), side = Math.min(img.width, img.height), small = side < 128;
    c.width = c.height = 256;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = !small; g.imageSmoothingQuality = 'high';
    g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 256, 256);
    return c.toDataURL('image/webp', .92);
  }
  return { groups, needs, has, name, starter, starters: Object.keys(STARTERS), load, url, picture };
})();
