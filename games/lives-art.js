// Every picture of Nine Lives: the park, the zombies, the guns and what cats build. Painted in small pixels like
// the tower's (tower-art.js), which also has the two cats. x is the middle of a picture, y its feet.
import { pic, monster } from '/games/tower-art.js?v=20270102020456';
import { S, WIDE, HIGH, INSIDE, PROPS, LAMPS, GATES, at } from '/games/lives-rules.js?v=20270102020456';

const K = '#14121f', rnd = (x, y, s = 0) => { const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); };
const METAL = ['#4a5270', '#8892b2', '#d3dbef'], WOOD = ['#5a3420', '#8a5530', '#b87b48'], RED = ['#8a1628', '#d8283f', '#ff7a80'];

// ---------- zombies: how(p, { step, act, look }), facing right. act 1 is "about to", act 2 is "now" ----------
const SKIN = [['#3f6b3a', '#63994f', '#93c56a'], ['#3b6560', '#5b9488', '#8cc7b2'], ['#5c6b34', '#87994b', '#b7c56a'], ['#4c5f6e', '#7490a0', '#a6c3cf']];
const SHIRT = [['#4a2a4f', '#744178', '#9c5c9e'], ['#7a2430', '#b03a44', '#d86a68'], ['#23466b', '#35699c', '#5a95c8'], ['#6b5a24', '#a08a3a', '#cbb860']];
const JEANS = [['#27325c', '#3a4a80', '#5468a8'], ['#3a3540', '#55505e', '#77717f'], ['#4a3426', '#6d4f39', '#8f6c50'], ['#263d3a', '#3a5a54', '#547d74']];
const HAIR = ['#2b2430', '#5a3420', '#8f8f9c', '#a8632a'];
const legs = (p, x, y, step, tones, shoe, gap = 4, long = 4) => { const o = [[0, 0], [2, -1], [0, 0], [-2, 0]][step], q = [[0, 0], [-2, 0], [0, 0], [2, -1]][step]; p.block(x + q[0], y + q[1], 3, long, [tones[0], tones[0], tones[1]]); p.rect(x + q[0], y + long - 1 + q[1], 4, 2, shoe); p.block(x + gap + o[0], y + o[1], 3, long, tones); p.rect(x + gap + o[0], y + long - 1 + o[1], 4, 2, shoe); };
function face(p, x, y, skin, look, mad) {   // a head 11 wide and 10 tall
  p.block(x, y, 11, 10, skin); const h = HAIR[look]; p.rect(x, y, 11, 2, h); p.rect(x, y + 2, 2, 2 + look % 2 * 2, h); if (look === 1) p.rect(x + 3, y + 2, 4, 1, h); if (look === 2) p.rect(x + 4, y, 7, 1, skin[2]); if (look === 3) { p.rect(x - 1, y + 1, 2, 7, h); p.rect(x + 2, y - 1, 7, 1, h); }
  p.rect(x + 5, y + 4, 2, 2, '#1a1020'); p.rect(x + 9, y + 4, 2, 2, '#1a1020'); p.set(x + 6, y + 4, mad ? '#ffd84d' : '#ff4a55'); p.set(x + 10, y + 4, mad ? '#ffd84d' : '#ff4a55');
  p.rect(x + 5, y + 7, 5, mad ? 2 : 1, '#1a1020'); p.set(x + 6, y + 8, '#fbf6e4'); p.set(x + 9, y + 7, '#fbf6e4'); p.rect(x + 1, y + 6, 2, 2, skin[0]);
}
function arms(p, y, skin, act, long = 8) {
  if (act === 1) { p.line(8, y + 1, 4, y - 6, skin[0], 3); p.line(5, y, 2, y - 8, skin[1], 3); } else if (act === 2) { p.block(14, y, long + 2, 3, skin); p.block(13, y + 3, long + 1, 3, skin); p.set(15 + long, y, '#fbf6e4'); p.set(15 + long, y + 2, '#fbf6e4'); } else { p.block(13, y, long, 3, skin); p.block(12, y + 3, long - 1, 3, [skin[0], skin[0], skin[1]]); }
}
const ZOMBIES = {
  walker: [28, 27, (p, { step, act, look }) => {
    const Z = SKIN[look], C = SHIRT[(look * 3 + 1) % 4]; legs(p, 8, 20, step, JEANS[look], '#2a2233'); p.block(7, 12, 9, 9, C); p.rect(10, 18, 2, 3, C[0]); p.rect(13, 13, 2, 2, Z[1]); if (look === 2) { p.rect(12, 12, 2, 6, '#c0283f'); p.rect(9, 12, 3, 2, '#e6e0d0'); } if (look === 1) for (const y of [14, 17]) p.rect(7, y, 9, 1, C[2]);
    face(p, 6, 2, Z, look, act); arms(p, 13, Z, act); p.outline(K);
  }],
  runner: [30, 26, (p, { step, act, look }) => {   // leans forward, hood up
    const Z = SKIN[(look + 1) % 4], C = [['#8a4310', '#d8742a', '#ffb05a'], ['#1f5f3f', '#2f9550', '#6fd08a'], ['#4a2470', '#7748c8', '#a98af0'], ['#7a1a44', '#c03a78', '#f07aae']][look];
    legs(p, 7, 19, step, ['#1f2233', '#343a52', '#50587a'], '#e6e0d0', 5); p.block(8, 11, 9, 9, C); p.rect(9, 11, 2, 9, C[0]); p.rect(14, 12, 1, 5, '#f4f6ff');
    p.block(9, 2, 11, 10, C); p.rect(13, 4, 8, 7, Z[1]); p.rect(13, 4, 1, 7, Z[0]); p.rect(15, 6, 2, 2, '#1a1020'); p.rect(19, 6, 2, 2, '#1a1020'); p.set(16, 6, '#ffd84d'); p.set(20, 6, '#ffd84d'); p.rect(15, 9, 5, act ? 2 : 1, '#1a1020'); p.set(16, 9, '#fbf6e4');
    const o = step % 2 ? 2 : 0; if (act === 2) p.block(16, 12, 11, 3, Z); else { p.line(14, 13, 20 + o, 15 - o, Z[1], 3); p.line(9, 13, 4 - o, 15 + o, C[0], 3); } p.outline(K);
  }],
  rat: [28, 15, (p, { step, act }) => {
    const F = ['#3d4f3a', '#5f7852', '#8fa878'], up = act === 1 ? 2 : 0; p.line(6, 9, 1, step % 2 ? 6 : 8, '#d98a94'); p.ball(11, 8 + up / 2, 6, 4, F); p.ball(18, 7 + up, 4.5, 3.4, F); p.rect(21, 7 + up, 3, 2, F[1]); p.set(24, 7 + up, '#ff8a9a'); p.ball(15, 3 + up, 1.8, 1.8, ['#d98a94', '#d98a94', '#f2b3ba']); p.rect(18, 5 + up, 2, 2, '#ff3346'); p.set(22, 9 + up, '#ffffff'); p.rect(8, 6, 4, 1, '#f0e8dc'); p.rect(9, 8, 4, 1, '#f0e8dc');
    for (const [x, o] of [[7, 0], [10, 2], [14, 1], [17, 3]]) { const s = (step + o) % 4; p.rect(x + [0, 2, 0, -2][s], 11 - (s === 1 ? 1 : 0), 2, 3, '#d98a94'); } p.outline(K);
  }],
  spitter: [30, 28, (p, { step, act }) => {   // a belly full of goo
    const Z = ['#5a7a1f', '#8fb52f', '#cfe86a']; legs(p, 9, 21, step, JEANS[1], '#2a2233', 5); p.ball(13, 16, 8, 7, ['#6b6a7a', '#a5a4b4', '#d8d8e4']); p.ball(16, 18, 4.4, 4, Z); p.set(15, 16, '#f2ffb0'); p.set(18, 19, '#f2ffb0');
    p.block(8, 1, 11, 9, Z); p.rect(8, 1, 11, 1, '#4a5a1f'); p.rect(13, 3, 2, 3, '#1a1020'); p.rect(17, 3, 2, 2, '#1a1020'); p.set(14, 4, '#ffd84d'); p.set(18, 3, '#ffd84d'); if (act) { p.ball(20, 8, act === 1 ? 3 : 2.4, act === 1 ? 3 : 2.4, ['#1a1020', '#1a1020', '#1a1020']); p.ball(20, 8, 1.6, 1.6, Z); } else { p.rect(14, 7, 5, 2, '#1a1020'); p.rect(17, 8, 1, 4, '#cfe86a'); }
    p.block(18, 13, 6, 3, Z); p.block(4, 13, 3, 6, [Z[0], Z[0], Z[1]]); p.outline(K);
  }],
  pigeon: [32, 26, (p, { step, act }) => {
    const F = ['#4d5570', '#7a86a8', '#b4c0df'], up = act ? 2 : step % 3; if (up === 0) { p.line(11, 9, 6, 1, F[0], 3); p.line(14, 9, 12, 0, F[1], 4); } else if (up === 1) { p.line(11, 10, 3, 9, F[0], 3); p.line(14, 10, 6, 11, F[1], 3); } else { p.line(11, 12, 6, 19, F[0], 3); p.line(14, 12, 11, 20, F[1], 4); }
    p.ball(15, 11, 7, 4.6, F); p.rect(5, 11, 5, 3, F[0]); p.ball(22, 7, 4, 4, ['#2f6b5a', '#4a9a7a', '#8fe0b0']); p.rect(19, 10, 5, 1, '#b48cff'); p.rect(22, 5, 2, 2, '#ff3346'); p.set(23, 5, '#ffd84d'); p.rect(26, 7, 4, act ? 3 : 2, '#ffb02e'); if (act) p.rect(27, 8, 3, 1, K); p.rect(14, 15, 1, 3, '#ff8a9a'); p.rect(17, 15, 1, 3, '#ff8a9a'); p.outline(K);
  }],
  bomber: [28, 29, (p, { step, act, look }) => {   // red tins on a belt, and a lit fuse
    const Z = SKIN[2]; legs(p, 8, 22, step, JEANS[2], '#2a2233'); p.block(7, 14, 9, 9, ['#4a4a55', '#6a6a78', '#8c8c9c']); for (const x of [6, 9, 12, 15]) { p.block(x, 15, 3, 6, ['#8a1628', '#ff3346', '#ff8f8a']); p.rect(x, 17, 3, 1, '#ffd84d'); }
    face(p, 6, 4, Z, 0, act); p.rect(6, 3, 11, 3, '#ff9a3d'); p.rect(6, 5, 12, 1, '#a8380f'); p.line(11, 3, 13, 0, '#8f8f9c'); p.rect(13, 0, 2, 2, step % 2 || act ? '#ffffff' : '#ffd84d'); arms(p, 15, Z, act === 1 ? 1 : 0, 6); p.outline(K);
  }],
  riot: [32, 29, (p, { step, act }) => {
    const B = ['#1a2238', '#2c3a5e', '#48598a'], Z = SKIN[3]; legs(p, 9, 22, step, B, '#14182a'); p.block(7, 13, 11, 10, B); p.rect(8, 15, 8, 4, '#ffd84d'); p.rect(8, 17, 8, 1, '#b67c16'); p.block(7, 3, 11, 10, Z); p.block(6, 1, 13, 6, B); p.rect(12, 6, 8, 4, '#8fd0f0'); p.rect(12, 6, 8, 1, '#d9f4ff'); p.set(15, 8, '#ff3346'); p.set(18, 8, '#ff3346'); p.rect(12, 11, 5, 1, '#1a1020');
    const x = act === 2 ? 24 : 21; p.block(x, 6, 5, 19, ['#5b8aa8', '#9fd0e8', '#e6f8ff']); p.rect(x + 1, 13, 3, 4, '#2c3a5e'); p.rect(x + 2, 9, 1, 2, '#ffffff'); if (act === 1) { p.line(10, 14, 5, 6, '#14182a', 2); } else p.block(17, 15, x - 16, 3, Z); p.outline(K);
  }],
  brute: [44, 40, (p, { step, act, look }) => {
    const Z = SKIN[look % 2 * 2], o = [0, 2, 0, -2][step]; p.block(13 - o, 30, 7, 8, JEANS[1]); p.rect(13 - o, 37, 9, 3, '#2a2233'); p.block(22 + o, 30, 7, 8, JEANS[1]); p.rect(22 + o, 37, 9, 3, '#2a2233');
    p.ball(21, 22, 13, 11, Z); p.rect(12, 26, 18, 6, '#c9c2b0'); p.rect(12, 26, 18, 1, '#f0e8dc'); p.rect(14, 17, 5, 1, Z[0]); p.rect(16, 15, 1, 5, Z[0]); p.block(18, 2, 14, 12, Z); p.rect(18, 2, 14, 2, '#2b2430'); p.rect(24, 6, 3, 3, '#1a1020'); p.rect(29, 6, 3, 3, '#1a1020'); p.set(25, 7, '#ff3346'); p.set(30, 7, '#ff3346'); p.rect(23, 11, 8, act ? 3 : 1, '#1a1020'); p.set(24, 11, '#fbf6e4'); p.set(29, 11, '#fbf6e4'); p.rect(20, 6, 2, 4, Z[0]);
    if (act === 1) { p.block(27, 0, 7, 16, Z); p.ball(33, 3, 4.5, 4.5, Z); p.block(6, 6, 7, 14, [Z[0], Z[0], Z[1]]); } else if (act === 2) { p.block(28, 20, 11, 7, Z); p.ball(39, 26, 4.5, 4.5, Z); } else { p.block(29, 17, 6, 11, Z); p.ball(32, 30, 4, 4, Z); p.block(6, 17, 6, 11, [Z[0], Z[0], Z[1]]); p.ball(8, 30, 4, 4, [Z[0], Z[0], Z[1]]); } p.outline(K);
  }],
};
export function zombie(kind, step = 0, act = 0, look = 0) {
  const z = ZOMBIES[kind]; if (!z) return monster({ blob: 'mini' }[kind] || kind, step, act);
  return pic(`nl-${kind}-${step}-${act}-${look}`, z[0], z[1], p => z[2](p, { step, act, look }));
}
export const GORE = { walker: ['#63994f', '#93c56a', '#744178'], runner: ['#63994f', '#d8742a', '#93c56a'], rat: ['#5f7852', '#d98a94'], spitter: ['#8fb52f', '#cfe86a', '#a5a4b4'], pigeon: ['#7a86a8', '#b4c0df', '#4a9a7a'], bomber: ['#ff3346', '#ffd84d', '#87994b'], riot: ['#2c3a5e', '#9fd0e8', '#7490a0'], brute: ['#63994f', '#93c56a', '#c9c2b0'], blob: ['#36c49a', '#8df5c4'], king: ['#63994f', '#ffd84d', '#c04a55'], queen: ['#d8509a', '#ff9ccb', '#ffd84d'], bones: ['#fbf6e4', '#24406b', '#5fd8ff'], vacuum: ['#d8283f', '#b4c0df', '#ffd84d'] };

// ---------- guns, pointing right, held in the mouth at (grip, middle) ----------
const G = { k: K, d: '#3d4563', m: '#6f7a9c', l: '#c3cfe8', w: '#ffffff', n: '#8a5530', N: '#5a3420', y: '#ffd84d', o: '#ff9a3d', r: '#ff3346', R: '#a81c38', c: '#5fd8ff', C: '#2f7fa8', g: '#4fd46b', G: '#23894a', p: '#b48cff', P: '#6b3fc0', e: '#ff7ab8' };
const GUN = {   // [wide, tall, grip, middle, how far the muzzle is from the grip, rows]
  pistol: [14, 8, 3, 3, 11, `.kkkkkkkkkkkk. kllllllllllllk kmmmmmmmddddk. kkmmkkkkkkkk.. .knnk......... .knnk......... .kNNk......... ..kk..........`],
  smg: [18, 10, 5, 4, 13, `...kkkkkkkkkk..... .kkllllllllllkkkk. kpppppppppppmmmmmk kPPPPPPpppPPkkkkk. kkkkkddkkddk...... ...kddk.kddk...... ....kk..kddk...... ........kPPk...... ........kkkk...... ..................`],
  shotgun: [24, 8, 6, 3, 18, `.......kkkkkkkkkkkkkkkk. kkk...kmllllllllllllllmk knnkkkkmmmmmmmmmmmmmmmdk knnnnnnnkkkknnnnnkkkkkk. kNNnnnNkddk.kNNNNk...... .kkkNNk.kk...kkkk....... ....kk.................. ........................`],
  rifle: [26, 11, 7, 5, 19, `.........kkkkk............ ........kcccCCk........... kkkk.kkkkkkkkkkkkkk....... kGGgkggllllllllllllkkkkkk. kGGgggggggggggmmmmmmmmmmmk kGGGGGGGGGGGGGddddddkkkkk. kkkkkddkkkGGkkkkkkkk...... ...kddk..kGGk............. ....kk...kGGk............. .........kkkk............. ..........................`],
  sniper: [32, 10, 8, 5, 24, `..........kkkkkkkk.............. .........kccmmmmccckkkkkkkkkkkk. kkk.......kkkkkkkkk.kkkkkkkkkkk. knnkk.kkkkkkkkkkkkkkkkkkkkkkkkk. knnnnnnnnnmllllllllllllllllllllk kNnnnnnnnnmmmmmmmmmmmmmmmmmmmmmk kNNNkkNNNNkkkddkkkkkkkkkkkkkkkk. .kkk..kNNk..kddk................ ......kkk....kk................. ................................`],
  flamer: [25, 13, 7, 5, 18, `......kkkkk.............. .....kyrrrrkkkkkkkkk..... .....krrrrrrkmmmmmmmkkkk. ..kkkkkkkkkkkkkkkkkkdddok .kmmllllllllllllllllllmyk .kddmmmmmmmmmmmmmmmmmdook ..kkkddkkkkkkkkkkkkkkkkk. ....kddk.krrrk........... ....kddk.kyrrk........... .....kk..krrrk........... .........kRRRk........... .........kkkk............ .........................`],
  rocket: [28, 13, 9, 6, 19, `....................kkkk.... ....kkkkkkkkkkkkkkkkcccckk.. .kkkCCCCCCCCCCCCCCkcccwkccck kddkccccccccccccccccccccccck kdddcccccccccccccckccccccccr kdddllllllllllllllkcllccckrk kddkCCCCCCCCCCCCCCkcccckccck .kkkkkkkkkkkkkkkkkkkcccckkk. ......kddk....kddk..kkkk.... .......kk.....kddk.......... ...............kk........... ............................ ............................`],
  minigun: [30, 12, 8, 6, 22, `.........kkkkkk............... ........kyyyyyyk.............. ....kkkkkkkkkkkkkkkkkkkkkkkkk. ..kkmmmmmmmmkllllllllllllllllk .kddmmmmmmmmkkkkkkkkkkkkkkkkk. .kddllllllllkmmmmmmmmmmmmmmmmk .kddmmmmmmmmkkkkkkkkkkkkkkkkk. ..kkddddddddkddddddddddddddddk ....kkkkddkkkkkkkkkkkkkkkkkkk. .......kddk................... ........kk.................... ..............................`],
};
export function gun(name, level = 1) {
  const [w, h, grip, mid, long, rows] = GUN[name], tint = level >= 6 ? { l: '#fff2a8', m: '#ffd84d', d: '#b67c16' } : level >= 4 ? { l: '#d9f4ff', m: '#5fd8ff', d: '#2f7fa8' } : level >= 2 ? { l: '#ffffff' } : {}, key = `nlg-${name}-${level >= 6 ? 6 : level >= 4 ? 4 : level >= 2 ? 2 : 1}`;
  return { key, grip, mid, long, art: pic(key, w, h, p => p.rows(0, 0, rows, { ...G, ...tint })) };
}

// ---------- what cats build ----------
const base = (p, y = 26) => { p.ball(12, y, 8, 3.4, METAL); p.rect(5, y + 1, 15, 2, METAL[0]); };
const stars = (p, level) => { for (let i = 1; i < level; i++) p.rect(5 + i * 4, p.h - 3, 2, 2, '#ffd84d'); };
const BUILT = {
  post: [24, 32, (p, { level }) => { p.block(4, 26, 16, 5, ['#6b5a4a', '#a08a70', '#cbb898']); p.block(8, 5, 8, 22, ['#8a6438', '#c9a26a', '#e6c894']); for (let y = 7; y < 26; y += 2) p.rect(8, y, 8, 1, '#a88048'); p.block(5, 1, 14, 5, level >= 3 ? ['#2f7fa8', '#5fd8ff', '#d9f4ff'] : RED); if (level > 1) for (const y of [12, 20]) p.block(7, y, 10, 3, METAL); }],
  trap: [22, 12, p => { p.block(2, 4, 18, 7, WOOD); p.rect(4, 5, 1, 5, '#d3dbef'); p.rect(4, 5, 12, 1, '#d3dbef'); p.rect(4, 9, 12, 1, '#8892b2'); p.rect(10, 6, 5, 3, '#ffd84d'); p.set(12, 7, '#b67c16'); }],
  sentry: [24, 30, p => { p.line(12, 18, 5, 28, METAL[0], 2); p.line(12, 18, 19, 28, METAL[1], 2); p.line(12, 18, 12, 28, METAL[0], 2); p.block(8, 15, 9, 5, METAL); }],
  sprinkler: [24, 28, (p, { on }) => { base(p, 23); p.block(10, 10, 5, 13, ['#1f5f8a', '#2f8fd0', '#8fd0ff']); p.block(5 + on, 6, 15 - on * 2, 4, METAL); p.rect(11, 3, 3, 3, '#5fd8ff'); }],
  bed: [30, 20, (p, { level }) => { p.ball(15, 12, 13, 6.6, level >= 3 ? ['#4b2a87', '#7748c8', '#b48cff'] : ['#2f5a8a', '#4a86c4', '#8fc0ee']); p.ball(15, 11, 9, 4, ['#d8d0b8', '#fbf6e4', '#ffffff']); p.rect(20, 14, 6, 3, '#ff7ab8'); }],
  zapper: [26, 40, (p, { on }) => { p.block(4, 35, 18, 4, ['#6b5a4a', '#a08a70', '#cbb898']); p.block(10, 14, 6, 22, ['#8a6438', '#c9a26a', '#e6c894']); for (let y = 16; y < 35; y += 3) p.rect(10, y, 6, 1, '#ffd84d'); p.block(3, 24, 9, 3, RED); p.block(15, 19, 8, 3, RED); p.ball(13, 8, 6, 6, on ? ['#8fd0ff', '#ffffff', '#ffffff'] : ['#6b3fc0', '#b48cff', '#e6d8ff']); p.rect(10, 5, 2, 2, '#ffffff'); }],
  mortar: [28, 28, p => { p.ball(8, 24, 4, 3.6, ['#2b2f45', '#4a5070', '#6b7590']); p.ball(20, 24, 4, 3.6, ['#2b2f45', '#4a5070', '#6b7590']); p.block(6, 17, 16, 7, WOOD); }],
};
export function built(b, on = 0) { const k = BUILT[b.kind]; return pic(`nlb-${b.kind}-${b.level}-${on}`, k[0], k[1] + (b.level > 1 ? 1 : 0), p => { k[2](p, { level: b.level, on }); p.outline(K); if (b.level > 1) stars(p, b.level); }); }
export const barrel = level => ({ key: 'nlbarrel' + (level >= 3), grip: 6, mid: 5, art: pic('nlbarrel' + (level >= 3), 22, 10, p => { p.block(2, 1, 10, 8, level >= 3 ? ['#b67c16', '#ffd84d', '#fff2a8'] : ['#1f5f3f', '#2f9550', '#6fd08a']); p.block(12, 2, 8, 2, METAL); p.block(12, 6, 8, 2, METAL); p.rect(4, 3, 3, 2, '#ff3346'); p.outline(K); }) });
export const tube = { key: 'nltube', grip: 5, mid: 6, art: pic('nltube', 20, 12, p => { p.block(1, 2, 14, 8, ['#4a5270', '#8892b2', '#d3dbef']); p.block(14, 1, 4, 10, ['#7a1a44', '#ff7ab8', '#ffd0e6']); p.outline(K); }) };

export const GIFT = {
  heart: pic('nlheart', 13, 12, p => { p.rows(1, 1, `..rr...rr.. .rwwr.rrrr. rrwrrrrrrre rrrrrrrrrrr rrrrrrrrrre .rrrrrrrre. ..rrrrrre.. ...rrrre... ....rre.... .....e.....`, { r: '#ff3346', w: '#ffffff', e: '#a81c38' }); p.outline(K); }),
  catnip: pic('nlnip', 13, 13, p => { p.rows(1, 1, `.....g..... .gg.ggg.gg. .ggggGggggg ..gggGggg.. gg..gGg..gg gggggGggggg .ggggGgggg. ...ggGgg... .....G..... .....G..... ....GG.....`, { g: '#4fd46b', G: '#1c6239' }); p.outline(K); }),
  coins: pic('nlcoins', 13, 13, p => { p.ball(6, 6, 4.6, 4.6, ['#b67c16', '#ffd84d', '#fff2a8']); p.rect(5, 4, 1, 5, '#b67c16'); p.rect(7, 4, 1, 5, '#b67c16'); p.outline(K); }),
  freeze: pic('nlfreeze', 13, 13, p => { p.rows(1, 1, `.....c..... ..c..c..c.. ...c.c.c... ....ccc.... .c..cwc..c. cccccwccccc .c..cwc..c. ....ccc.... ...c.c.c... ..c..c..c.. .....c.....`, { c: '#5fd8ff', w: '#ffffff' }); p.outline(K); }),
  nuke: pic('nlnuke', 14, 14, p => { p.ball(7, 7, 5, 5, ['#6b3a1c', '#a8632a', '#d8955a']); p.line(3, 5, 8, 10, '#6b3a1c'); p.line(6, 3, 11, 8, '#6b3a1c'); p.set(12, 2, '#a8632a'); p.set(2, 11, '#a8632a'); p.outline(K); }),
};
export const goo = pic('nlgoo', 9, 9, p => { p.ball(4, 4, 3, 3, ['#5a7a1f', '#8fb52f', '#e6ff8a']); p.outline(K); }), yarn = pic('nlyarn', 11, 11, p => { p.ball(5, 5, 4, 4, ['#a83a78', '#ff7ab8', '#ffd0e6']); p.line(2, 4, 7, 9, '#a83a78'); p.line(4, 2, 9, 6, '#a83a78'); p.outline(K); }), tin = pic('nltin', 14, 8, p => p.rows(0, 0, `....kkkkk..... k..kcclllkk... kkkccccclwck.. kckccccccccrk. kccccccccccrrk kckcccccccrk.. kkkcccssskk... k..kkkkkk.....`, { k: K, c: '#5fa8e0', l: '#d9f4ff', s: '#cfe8ff', w: '#ffffff', r: '#ff3346' }));

// ---------- the park ----------
const PROP = {   // drawn from the bottom of the tiles it stands on
  tree: [42, 56, (p, n) => { p.block(18, 34, 6, 21, WOOD); p.line(20, 40, 12, 33, WOOD[0], 2); const L = [['#173a2c', '#24583a', '#3d8050'], ['#20403a', '#2f5f4a', '#4f8f63'], ['#2f3f1f', '#4a6330', '#789048']][n % 3]; for (const [x, y, r] of [[12, 24, 10], [30, 25, 10], [21, 13, 12], [21, 27, 11]]) p.ball(x, y, r, r * .9, L); for (let i = 0; i < 40; i++) { const x = Math.floor(rnd(i, n) * 40), y = Math.floor(rnd(i, n, 3) * 36); if (p.get(x, y) && p.get(x + 1, y)) p.rect(x, y, 2, 1, i % 3 ? L[0] : L[2]); } }],
  bench: [34, 20, p => { for (const y of [2, 6]) p.block(1, y, 32, 3, WOOD); p.block(1, 11, 32, 4, WOOD); for (const x of [3, 28]) p.block(x, 9, 3, 10, METAL); }],
  phone: [18, 40, p => { p.block(1, 4, 16, 35, RED); p.block(0, 1, 18, 5, RED); p.rect(4, 3, 10, 2, '#fff2a8'); for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) p.rect(4 + x * 4, 9 + y * 5, 2, 4, y + x & 1 ? '#8fc0ee' : '#d9f4ff'); }],
  postbox: [16, 28, p => { p.block(2, 4, 12, 23, RED); p.ball(7.5, 4, 6.5, 3.4, RED); p.rect(4, 9, 8, 2, K); p.rect(5, 13, 6, 5, '#fbf6e4'); p.rect(1, 24, 14, 3, '#2a2233'); }],
  van: [68, 50, p => { p.block(2, 10, 62, 31, ['#8fb8d0', '#d9f0fa', '#ffffff']); p.block(50, 18, 16, 23, ['#8fb8d0', '#d9f0fa', '#ffffff']); p.rect(55, 21, 9, 9, '#3a5a80'); p.rect(55, 21, 9, 2, '#8fc0ee'); p.rect(2, 32, 64, 3, '#ff7ab8'); p.block(8, 17, 32, 14, ['#5a3420', '#ffe7a0', '#fff2a8']); for (let i = 0; i < 9; i++) p.rect(6 + i * 4, 13, 4, 5, i % 2 ? '#ffffff' : '#ff3346'); p.rect(6, 31, 36, 2, '#b67c16'); p.rect(14, 23, 6, 8, '#8a5530'); p.rect(15, 21, 4, 4, '#ffd0a0'); p.rect(26, 26, 9, 4, '#5fa8e0'); p.rect(35, 27, 3, 2, '#5fa8e0'); p.set(28, 27, K);
    p.ball(26, 6, 9, 4, ['#2f7fa8', '#5fa8e0', '#cfe8ff']); p.rect(34, 3, 3, 7, '#5fa8e0'); p.set(20, 5, K); for (const x of [14, 53]) { p.ball(x, 43, 6, 6, ['#14121f', '#2b2f45', '#4a5070']); p.ball(x, 43, 2, 2, METAL); } }],
  shed: [68, 66, p => { p.block(3, 26, 62, 39, ['#4a2f20', '#7a5030', '#a87545']); for (let x = 7; x < 64; x += 6) p.rect(x, 27, 1, 37, '#4a2f20'); for (let y = 0; y < 26; y++) p.rect(1 + Math.max(0, 6 - y / 3), 2 + y, 66 - 2 * Math.max(0, 6 - y / 3), 1, y % 6 === 5 ? '#3a2a3f' : y < 2 ? '#8f5f78' : '#5f3f58'); p.block(26, 38, 16, 27, ['#2a1c14', '#4a3022', '#6b4632']); p.rect(38, 51, 2, 3, '#ffd84d'); p.block(9, 36, 12, 11, ['#b67c16', '#ffd84d', '#fff2a8']); p.rect(14, 36, 2, 11, '#4a2f20'); p.rect(9, 41, 12, 1, '#4a2f20'); p.block(48, 36, 12, 11, ['#1b2136', '#2c3a5e', '#48598a']); }],
  crates: [34, 42, p => { const c = (x, y) => { p.block(x, y, 16, 15, WOOD); p.line(x + 2, y + 2, x + 13, y + 12, WOOD[0]); p.line(x + 13, y + 2, x + 2, y + 12, WOOD[0]); p.rect(x, y + 3, 16, 1, WOOD[0]); }; c(1, 11); c(17, 13); c(0, 26); c(17, 26); }],
  car: [68, 40, (p, n) => { const C = n % 2 ? ['#1f4a6b', '#2f7fa8', '#6fc0e0'] : ['#6b5a24', '#c0a03a', '#f0d878']; p.block(3, 16, 62, 17, C); p.block(14, 5, 36, 13, C); p.rect(17, 8, 14, 9, '#223047'); p.rect(34, 8, 13, 9, '#223047'); p.line(20, 8, 26, 16, '#48618a'); p.line(38, 9, 42, 14, '#48618a'); p.rect(3, 25, 62, 1, C[0]); p.rect(61, 19, 4, 4, '#fff2a8'); p.rect(3, 19, 3, 4, '#ff3346'); for (const x of [15, 52]) { p.ball(x, 33, 6, 5.6, ['#14121f', '#2b2f45', '#4a5070']); p.ball(x, 33, 2, 2, METAL); } p.line(29, 18, 34, 24, C[0]); }],
  bins: [34, 28, p => { for (const [x, k] of [[1, ['#1f3f2f', '#2f6b4a', '#5fa078']], [18, ['#2b3147', '#48527a', '#7a86b0']]]) { p.block(x + 1, 8, 13, 19, k); p.block(x, 4, 15, 5, k); for (const q of [4, 7, 10]) p.rect(x + q, 11, 1, 13, k[0]); } }],
  fountain: [68, 60, p => { p.ball(33.5, 43, 33, 16, ['#4b5478', '#7680a6', '#a9b3d6']); p.ball(33.5, 41, 28, 12, ['#1f5f8a', '#2f8fd0', '#5fc0f0']); p.block(29, 20, 9, 22, ['#4b5478', '#7680a6', '#a9b3d6']); p.ball(33.5, 20, 13, 4.4, ['#4b5478', '#7680a6', '#c8d0ea']); p.ball(33.5, 19, 9, 2.4, ['#2f8fd0', '#5fc0f0', '#d9f4ff']); p.block(28, 8, 9, 10, ['#8a7010', '#ffd84d', '#fff2a8']); p.rect(28, 5, 2, 3, '#ffd84d'); p.rect(35, 5, 2, 3, '#ffd84d'); p.set(30, 11, K); p.set(34, 11, K); }],
};
export const prop = (o, i) => { const [w, h, how] = PROP[o.kind]; return pic(`nlp-${o.kind}-${i % 6}`, w, h, p => { how(p, i); p.outline(K); }); };
export const lamp = pic('nllamp', 13, 46, p => { p.block(5, 14, 3, 30, ['#1f2538', '#39425e', '#5d6788']); p.block(3, 42, 7, 3, ['#1f2538', '#39425e', '#5d6788']); p.block(2, 4, 9, 9, ['#e8a92a', '#ffe28a', '#ffffff']); p.block(1, 2, 11, 3, ['#1f2538', '#39425e', '#5d6788']); p.rect(5, 0, 3, 2, '#39425e'); p.outline(K); });

// The ground and the walls around it, drawn once
export function ground() {
  const c = document.createElement('canvas'); c.width = WIDE * S; c.height = HIGH * S; const g = c.getContext('2d'), r = (x, y, w, h, k) => { g.fillStyle = k; g.fillRect(x, y, w, h); };
  const path = (x, y) => { const cx = x - 23.5, cy = y - 16, a = Math.hypot(cx * .85, cy); return a < 6.6 || Math.abs(x - 12) < 1.6 && (y < 9 || y > 24) || Math.abs(x - 35) < 1.6 && (y < 9 || y > 24) || Math.abs(y - 16) < 1.6 && (x < 18 || x > 29) || Math.abs(Math.abs(cx) * .95 - Math.abs(cy) - .6) < 1.25 && a < 17; };
  for (let y = 0; y < HIGH; y++) for (let x = 0; x < WIDE; x++) {
    const X = x * S, Y = y * S, n = rnd(x, y);
    if (path(x, y)) { r(X, Y, S, S, '#5b5f78'); for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const q = rnd(x * 2 + i, y * 2 + j, 7), o = j ? 4 : 0, a = X + i * 8 + (i ? o - 4 : 0) + (i ? 4 : 0), w = 7; r(a, Y + j * 8, w, 7, q > .75 ? '#737894' : q < .16 ? '#50546c' : '#676b86'); r(a, Y + j * 8, w, 1, '#7f84a0'); if (q > .93) r(a + 2, Y + j * 8 + 3, 3, 1, '#50546c'); } }
    else {
      r(X, Y, S, S, (x + y) % 2 ? '#2f5a40' : '#2d563d'); for (let i = 0; i < 7; i++) { const a = Math.floor(rnd(x, y, i + 1) * 15), b = Math.floor(rnd(x, y, i + 11) * 14); r(X + a, Y + b, 1, 2, i % 3 ? '#3b6d4b' : '#24482f'); if (i < 2) r(X + a + 1, Y + b + 1, 1, 1, '#4b8059'); }
      if (n > .93) { const k = ['#ffd84d', '#ff8fb8', '#d9e4ff'][Math.floor(rnd(x, y, 5) * 3)]; r(X + 5, Y + 6, 2, 2, k); r(X + 11, Y + 10, 2, 2, k); r(X + 5, Y + 8, 1, 2, '#3b6d4b'); }
      // a soft edge where grass meets stone
      for (const [a, b, X0, Y0, w, h] of [[1, 0, 14, 0, 2, 16], [-1, 0, 0, 0, 2, 16], [0, 1, 0, 14, 16, 2], [0, -1, 0, 0, 16, 2]]) if (path(x + a, y + b)) for (let i = 0; i < 16; i += 2) if (rnd(x * 9 + i, y * 9, a + b * 3) > .45) r(X + (w > 2 ? i : X0), Y + (h > 2 ? i : Y0), 2, 2, '#24482f');
    }
  }
  // houses along the top
  for (let x = 0; x < WIDE; x++) if (at(x, 1) === '#') { const X = x * S; r(X, 0, S, 58, '#4a2b33'); for (let y = 0; y < 58; y += 4) for (let i = -1; i < 2; i++) { const a = Math.max(X, X + i * 8 + (y / 4 % 2) * 4), b = Math.min(X + S, X + i * 8 + (y / 4 % 2) * 4 + 7); if (b > a) r(a, y, b - a, 3, rnd(x * 3 + i, y) > .8 ? '#7d4a48' : '#663a3e'); } r(X, 58, S, 6, '#2a1a22'); r(X, 57, S, 2, '#8f93ac'); }
  const homes = [[3, 1], [7, 0], [16, 1], [20, 0], [24, 1], [28, 1], [31, 0], [39, 0], [43, 1]]; for (const [x, lit] of homes) { const X = x * S; r(X - 1, 11, 26, 28, '#d8d0c0'); r(X + 1, 13, 22, 24, lit ? '#ffd27a' : '#1c2740'); if (lit) { r(X + 1, 13, 5, 24, '#c0504a'); r(X + 18, 13, 5, 24, '#c0504a'); r(X + 9, 27, 6, 6, '#3a2a2a'); r(X + 9, 24, 2, 4, '#3a2a2a'); r(X + 13, 24, 2, 4, '#3a2a2a'); } else r(X + 4, 15, 6, 3, '#34466e'); r(X + 11, 13, 2, 24, '#d8d0c0'); r(X + 1, 24, 22, 2, '#d8d0c0'); r(X - 2, 38, 28, 4, '#b0a898'); r(X - 2, 42, 28, 2, '#2a1a22'); }
  // hedges on the other sides
  for (let y = 0; y < HIGH; y++) for (let x = 0; x < WIDE; x++) if (at(x, y) === '#' && (x < INSIDE.x0 || x >= INSIDE.x1 || y >= INSIDE.y1) && y >= 4) { const X = x * S, Y = y * S; r(X, Y, S, S, '#1b3a2a'); for (let i = 0; i < 9; i++) { const a = Math.floor(rnd(x, y, i + 30) * 13), b = Math.floor(rnd(x, y, i + 40) * 13); r(X + a, Y + b, 3, 2, i % 3 ? '#25503a' : '#33694a'); r(X + a, Y + b, 2, 1, '#438058'); } if (at(x, y + 1) !== '#') r(X, Y + 13, S, 3, '#10241b'); }
  // the ways in: dark, with a broken gate
  for (const q of GATES) for (let y = q.y; y < q.y + q.h; y++) for (let x = q.x; x < q.x + q.w; x++) { const X = x * S, Y = y * S, out = q.y === 0 ? (3 - y) / 4 : q.y > 20 ? (y - 31) / 3 : q.x === 0 ? (2 - x) / 3 : (x - 45) / 3; g.globalAlpha = Math.min(.85, .15 + out); r(X, Y, S, S, '#0a0c18'); g.globalAlpha = 1; }
  for (const q of GATES) { const flat = q.w === 3; for (const e of [0, 1]) { const X = flat ? (q.x + e * q.w) * S - (e ? 0 : 6) : q.x === 0 ? 2 * S - 7 : 46 * S, Y = flat ? q.y === 0 ? 3 * S + 2 : 32 * S - 8 : (q.y + e * q.h) * S - (e ? 0 : 14); r(X, Y, 7, 14, '#8f93ac'); r(X, Y, 7, 3, '#c8cce0'); r(X + 5, Y + 3, 2, 11, '#5b5f78'); r(X, Y + 13, 7, 2, '#22242f'); } }
  // shadows under what stands here
  g.globalAlpha = .34; for (const o of PROPS) { const X = o.x * S, Y = (o.y + o.h) * S; r(X - 2, Y - 5, o.w * S + 6, 8, '#0a1018'); r(X + 2, Y + 2, o.w * S, 3, '#0a1018'); } for (const [x, y] of LAMPS) r(x * S + 2, y * S + 12, 12, 4, '#0a1018'); g.globalAlpha = 1; return c;
}

// ---------- small pictures for the shop, 12 by 12 ----------
const I = { w: '#f4f6ff', s: '#8b93ad', k: '#2b3147', r: '#ff3346', e: '#a81c38', o: '#ff9a3d', y: '#ffd84d', g: '#4fd46b', d: '#23894a', c: '#5fd8ff', b: '#4f86ff', p: '#b48cff', n: '#9a6238', m: '#6a605d', f: '#e6dcc0' };
const ICONS = {
  health: `............ ............ ....bbbbb... b..bcccccb.. bbbcccccwkb. .bbccccccccb .bbccccccccb bbbccccccbb. b..bcccccb.. ....bbbbb... ............ ............`,
  power: `....rrrr.... ..rr....rr.. .r...rr...r. .r...rr...r. r..........r r.rr.ww.rr.r r.rr.ww.rr.r r..........r .r...rr...r. .r...rr...r. ..rr....rr.. ....rrrr....`,
  haste: `......yyyy.. .....yyyy... ....yyyy.... ...yyyy..... ..yyyyyyyy.. .yyyyyyyy... .....yyyy... ....yyyy.... ....yyy..... ...yyy...... ...yy....... ...y........`,
  speed: `............ ....nnnn.... ....nnnn.... c...nnnn.... .cc.nnnn.... ....nnnn.... cc..nnnnn... ..c.nnnnnnn. ....nnnnnnnn .cc.nnnnnnnn ....kkkkkkkk ............`,
  crit: `...gg..gg... ..gggggggg.. ..gggggggg.. ...gggggg... .ggg.gg.ggg. ggggggggdggg ggggggggdggg .ggg.gg.ggg. ...ggdggg... ..ggg.dggg.. ..gg...dgg.. ........d...`,
  heal: `............ ........pppp ..........p. .....ppp.p.. .......pppp. ......p..... .....ppp.... ............ .bbbbbbbbbb. bccccccccccb bccccccccccb .bbbbbbbbbb.`,
  greed: `............ ....yyyy.... ..yywwyyyy.. ..ywyyyyyo.. .ywyyooyyyo. .ywyyoyyyyo. .yyyyoyyyyo. .yyyyooyyyo. ..yyyyyyyo.. ..yyyyyyoo.. ....oooo.... ............`,
  handy: `........ss.. .......ss... .......ss..s .......sssss ......sssss. .....sss.... ....sss..... ...nnn...... ..nnn....... .nnn........ nnn......... nn..........`,
  life: `............ ..rr....rr.. .rwwr..rrrr. rrwrrrrrrrrr rrrrrrrrrrrr rrrrrrrrrrre rrrrrrrrrrre .rrrrrrrrre. ..rrrrrrre.. ...rrrrre... ....rrre.... .....re.....`,
  mend: `...ss...ss.. ...s....s... ...ss..ss... ....ssss.... .....ss..... .....nn..... .....nn..... .....nn..... .....nn..... .....nn..... .....nn..... ............`,
};
export const icon = name => pic('nli-' + name, 12, 12, p => p.rows(0, 0, ICONS[name], I));
