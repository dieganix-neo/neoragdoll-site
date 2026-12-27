// The blocks of the city, in the order city-src/build.py numbers them, and their 16 by 16 pixel pictures.
export const NAMES = `air dirt grass path asphalt line paving water concrete rail
wall_yellow win_yellow wall_red win_red wall_brown win_brown wall_white win_white wall_grey win_grey
wall_glass win_glass wall_metal roof_tile roof_slate roof_flat roof_green leaves leaves2 trunk
pole lamp signal deck barrier stone win_stone shop cycle mud steps`.split(/\s+/);
export const ID = Object.fromEntries(NAMES.map((n, i) => [n, i]));
// Blocks you can see past, so whatever touches them is still drawn.
export const THIN = [ID.air, ID.pole, ID.signal, ID.barrier];

const S = 16;
const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));

// Two layers a block: its sides, then its top. Alpha is how much a texel glows at night, or, for the
// thin blocks, whether it is there at all.
export function pictures() {
  const out = new Uint8Array(NAMES.length * 2 * S * S * 4);
  const paint = (name, face, f) => {
    const at = (ID[name] * 2 + face) * S * S * 4;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const [c, light = 1, glow = 0] = f(x, y), o = at + (y * S + x) * 4, k = typeof c === 'string' ? hex(c) : c;
      for (let i = 0; i < 3; i++) out[o + i] = Math.max(0, Math.min(255, k[i] * light));
      out[o + 3] = glow * 255;
    }
  };
  const both = (name, f) => { paint(name, 0, f); paint(name, 1, f); };
  const grain = (c, by, s) => (x, y) => [c, 1 + (Math.floor(hash(x, y, s) * 4) / 3 - .5) * by];

  both('dirt', grain('#7a5b41', .22, 1));
  both('mud', grain('#8b7355', .2, 2));
  paint('grass', 1, (x, y) => { const h = hash(x, y, 3); return [h > .9 ? '#86a85a' : h > .45 ? '#6b924b' : '#618644']; });
  paint('grass', 0, (x, y) => y > 12 - (hash(x, 0, 4) > .5) ? ['#6b924b', .95 + hash(x, y, 4) * .1] : ['#7a5b41', .9 + hash(x, y, 1) * .2]);
  both('path', (x, y) => [(x % 8 === 0 || y % 8 === 0) ? '#a49c8f' : '#bdb5a6', .97 + hash(x >> 3, y >> 3, 5) * .06]);
  both('paving', (x, y) => [((x + (y >> 2 & 1) * 4) % 8 === 0 || y % 4 === 0) ? '#a5a4a2' : '#bab8b4', .97 + hash((x + (y >> 2 & 1) * 4) >> 3, y >> 2, 6) * .07]);
  both('asphalt', grain('#4b4d55', .16, 7));
  paint('line', 0, grain('#4b4d55', .16, 7));
  paint('line', 1, (x, y) => hash(x, y, 8) > .94 ? ['#a5a5a1'] : ['#cfcec6', .97 + hash(x, y, 9) * .05]);
  both('water', (x, y) => [(hash(x >> 2, y, 10) > .8) ? '#4f8290' : '#3f7280']);
  both('concrete', (x, y) => [(x === 0 || y === 0) ? '#9b9a96' : '#aaa9a4', .98 + hash(x >> 1, y >> 1, 11) * .05]);
  both('deck', (x, y) => [y === 15 ? '#c3c2bc' : y < 2 ? '#8f8e8a' : '#b3b2ac']);
  both('stone', (x, y) => [((x + (y >> 2 & 1) * 5) % 8 === 0 || y % 4 === 0) ? '#8d8674' : '#aca48f', .95 + hash((x + (y >> 2 & 1) * 5) >> 3, y >> 2, 12) * .12]);
  both('rail', (x, y) => (x % 8 === 2 || x % 8 === 3) ? ['#b5b8c0'] : y % 5 < 2 ? ['#6b5747'] : ['#877f76', .85 + hash(x, y, 13) * .3]);
  both('cycle', grain('#3f78a8', .08, 14));
  both('steps', (x, y) => [y % 4 === 0 ? '#8b8984' : '#c2c0ba']);

  const wall = {
    yellow: ['#c2a571', '#a88d5d'], red: ['#a8573f', '#8d4633'], brown: ['#83604a', '#6d4e3c'],
    white: ['#e6e2d8', '#d3cfc4'], grey: ['#8f959e', '#7f858e'], glass: ['#5c7f98', '#c6d2da'],
  };
  for (const [name, [main, seam]] of Object.entries(wall)) {
    const brick = ['yellow', 'red', 'brown'].includes(name);
    const face = (x, y) => brick
      ? [(y % 4 === 0 || (x + (y >> 2 & 1) * 4) % 8 === 0) ? seam : main, .93 + hash((x + (y >> 2 & 1) * 4) >> 3, y >> 2, name.length + 20) * .13]
      : name === 'glass' ? [y < 3 ? seam : main] : [(y === 0 || x === 0) ? seam : main];
    both('wall_' + name, face);
    paint('win_' + name, 1, face);
    paint('win_' + name, 0, (x, y) => {
      if (name === 'glass') return x === 0 ? [seam] : [x + y > 12 && x + y < 17 ? '#a4cbe0' : '#7fb0cc', 1, 1];
      if (x < 1 || x > 14 || y < 1) return face(x, y);
      if (y === 1) return ['#ddd8cc'];
      if (x < 3 || x > 12 || y > 14 || x === 8 || y === 8) return [name === 'white' ? '#4a525e' : '#f2efe6'];
      return [x + y > 17 && x + y < 21 ? '#9dbdcd' : '#5a7d93', 1, 1];
    });
  }
  both('wall_metal', (x, y) => [x % 4 === 0 ? '#8d9aa6' : x % 4 === 1 ? '#c2ccd4' : '#aeb9c3']);
  paint('win_stone', 1, grain('#aca48f', .1, 12));
  paint('win_stone', 0, (x, y) => Math.abs(x - 7.5) < 4 && y < 12 - Math.abs(x - 7.5) ? ['#3e5263', 1, 1] : ['#a29a85']);
  const shops = ['#b8443c', '#2f6d8f', '#3c7a50'];
  paint('shop', 0, (x, y) => y > 12 ? [shops[0]] : x === 0 || y === 0 ? ['#39404a'] : ['#8fb4c4', 1, 1]);
  paint('shop', 1, grain('#aaa9a4', .05, 11));
  both('roof_tile', (x, y) => [(y % 4 === 0) ? '#7f3f2c' : '#a3553c', .92 + hash((x + (y >> 2 & 1) * 2) >> 2, y >> 2, 15) * .16]);
  both('roof_slate', (x, y) => [(y % 4 === 0) ? '#4b525d' : '#646d79', .92 + hash((x + (y >> 2 & 1) * 2) >> 2, y >> 2, 16) * .16]);
  both('roof_flat', grain('#9a9ba0', .08, 17));
  both('roof_green', grain('#86955c', .25, 18));
  both('leaves', (x, y) => { const h = hash(x >> 1, y >> 1, 19); return [h > .75 ? '#6d9f45' : h > .3 ? '#53873a' : '#3d6c30']; });
  both('leaves2', (x, y) => { const h = hash(x >> 1, y >> 1, 29); return [h > .75 ? '#8fae4c' : h > .3 ? '#739a3f' : '#567d35']; });
  both('trunk', (x) => [x % 4 === 0 ? '#54402f' : '#6d543d']);
  both('lamp', (x, y) => [(x < 2 || x > 13 || y < 2 || y > 13) ? '#4a4e58' : '#fff0bf', 1, x < 2 || x > 13 || y < 2 || y > 13 ? 0 : 1]);
  // Thin blocks
  both('pole', () => ['#4a4e58', 1, 1]);
  paint('signal', 0, (x, y) => (y > 10 && y < 14) ? ['#ff4b40', 1, 1] : (y > 6 && y < 10) ? ['#6b4a20', 1, 1] : (y > 2 && y < 6) ? ['#1f5a35', 1, 1] : ['#20232b', 1, 1]);
  paint('signal', 1, () => ['#20232b', 1, 1]);
  paint('barrier', 0, (x, y) => y > 12 ? ['#d9dcdf', 1, 1] : y > 5 && y < 8 ? ['#b9bdc2', 1, 1] : x % 8 < 2 && y <= 12 ? ['#9da2a9', 1, 1] : ['#9da2a9', 1, 0]);
  paint('barrier', 1, () => ['#9da2a9', 1, 0]);
  return out;
}
