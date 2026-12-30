// Every picture in the tower, painted pixel by pixel in small pixels (1 here = one square on the screen).
// The cat is built from parts each frame, so it can run, lean and blink; monsters are kept as poses.
const kept = new Map();

// ---------- a small paint box: whole pixels only, never a soft edge ----------
export function paint(w, h, how) {
  const grid = new Array(w * h).fill(null);
  const set = (x, y, k) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < w && y < h) grid[y * w + x] = k; };
  const get = (x, y) => x >= 0 && y >= 0 && x < w && y < h ? grid[y * w + x] : null;
  const p = {
    w, h, set, get,
    rect(x, y, a, b, k) { for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) set(x + i, y + j, k); },
    // light from the top left: [dark, middle, light]
    block(x, y, a, b, [d, m, l]) { p.rect(x, y, a, b, m); p.rect(x, y, a, 1, l); p.rect(x, y, 1, b - 1, l); p.rect(x, y + b - 1, a, 1, d); p.rect(x + a - 1, y + 1, 1, b - 1, d); },
    ball(cx, cy, rx, ry, [d, m, l]) { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) { const u = (x - cx) / rx, v = (y - cy) / ry; if (u * u + v * v > 1.02) continue; const s = -u * .5 - v * .75; set(x, y, s > .42 ? l : s < -.32 ? d : m); } },
    disc(cx, cy, rx, ry, k) { p.ball(cx, cy, rx, ry, [k, k, k]); },
    line(x0, y0, x1, y1, k, thick = 1) { const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; for (let a = 0; a < thick; a++) for (let b = 0; b < thick; b++) set(x + a - (thick - 1) / 2, y + b - (thick - 1) / 2, k); } },
    rows(x, y, text, colours) { text.trim().split(/\s+/).forEach((row, j) => [...row].forEach((c, i) => { if (colours[c]) set(x + i, y + j, colours[c]); })); },
    outline(k) { const edge = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!get(x, y) && (get(x - 1, y) || get(x + 1, y) || get(x, y - 1) || get(x, y + 1))) edge.push([x, y]); for (const [x, y] of edge) set(x, y, k); },
  };
  how(p);
  const canvas = (f = k => k, flip) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); grid.forEach((k, i) => { if (!k) return; g.fillStyle = f(k); const x = i % w; g.fillRect(flip ? w - 1 - x : x, Math.floor(i / w), 1, 1); }); return c; };
  return { w, h, grid, right: canvas(), left: canvas(k => k, true), hitRight: canvas(() => '#ffffff'), hitLeft: canvas(() => '#ffffff', true) };
}
export function pic(name, w, h, how) { let s = kept.get(name); if (!s) kept.set(name, s = paint(w, h, how)); return s; }
// x: the middle, y: the feet. wide and tall squash it, in whole pixels.
export function show(c, s, x, y, face = 1, { hit = false, wide = 0, tall = 0, alpha = 1 } = {}) {
  if (alpha < 1) c.globalAlpha = alpha;
  const w = s.w + wide, h = s.h + tall, img = hit ? face > 0 ? s.hitRight : s.hitLeft : face > 0 ? s.right : s.left;
  c.drawImage(img, Math.round(x - w / 2), Math.round(y - h), w, h);
  if (alpha < 1) c.globalAlpha = 1;
}
// Turn a picture around a point without blurring it: every pixel looks up where it came from.
export function turned(name, s, angle, px, py, hit) {
  const n = 40, a = ((Math.round(angle / (Math.PI * 2) * n) % n) + n) % n, key = `${name}~${a}${hit ? 'h' : ''}`;
  let t = kept.get(key);
  if (!t) {
    const r = Math.ceil(Math.max(Math.hypot(px, py), Math.hypot(s.w - px, py), Math.hypot(px, s.h - py), Math.hypot(s.w - px, s.h - py))) + 1, cos = Math.cos(a / n * Math.PI * 2), sin = Math.sin(a / n * Math.PI * 2);
    const c = document.createElement('canvas'); c.width = c.height = r * 2; const g = c.getContext('2d');
    for (let y = 0; y < r * 2; y++) for (let x = 0; x < r * 2; x++) { const u = x + .5 - r, v = y + .5 - r, sx = Math.floor(u * cos + v * sin + px), sy = Math.floor(-u * sin + v * cos + py), k = sx >= 0 && sy >= 0 && sx < s.w && sy < s.h && s.grid[sy * s.w + sx]; if (k) { g.fillStyle = hit ? '#ffffff' : k; g.fillRect(x, y, 1, 1); } }
    kept.set(key, t = { c, r });
  }
  return t;
}

// ---------- the cats: Neo, Uthman's ragdoll, and Creed, the tabby, both drawn like the one in Flappy Cat ----------
// (a touch lighter, for the dark). On four legs, flat colours, no outline, plain eyes. The sword goes in the mouth.
// Neo is pale and fluffy with a grey face and blue eyes. Creed is short-haired: gold-brown with dark stripes, a ringed
// tail, a pale chin and ears that curl back.
const NEO = { k: '#3a3538', m: '#7b706c', d: '#5a504f', f: '#e6dcc0', c: '#fdf4e6', b: '#6fb6ea', w: '#ffffff', s: '#343a4a', t: '#cbbd9d', e: '#5a504f', i: '#a98b91' };
const CREED = { k: '#2c2019', m: '#bd9360', d: '#5a4030', f: '#f3e6c6', c: '#d4ae78', b: '#c8d24e', s: '#a8574c', t: '#94703f', e: '#8f6a40', i: '#e0a596', o: '#d9a768' };
const FACE = (a, b, mouth = '.fmmssmmmf.') => `.e......e.. .ee....eie. .eimmmmeie. .mmmmmmmmm. fmm${a[0]}mmm${a[1]}mf. fmm${b[0]}mmm${b[1]}mf. fmmmmmmmmf. ${mouth} ..ffmmmff.. ....fff....`;
const TABBY = (a, b) => `.ee......ee. eeee....iiee e.eei..eiie. ..emdmdmde.. ..mmdmdmmm.. .dm${a}mm${a}md. .mm${b}mm${b}mm. .dmmmossomd. ..mfffffff.. ...fffffff.. .....fff....`;
const looks = (F, eye = ['bb', 'bb']) => ({ open: F(...eye), blink: F('mm', 'dd'), fierce: F('dd', eye[1]), hurt: F('dd', 'mm') });
export const CATS = {
  neo: { name: 'Neo', about: 'The ragdoll', fur: NEO, wide: 11, tall: 10, heads: looks(FACE), tail: i => i > 3 ? NEO.d : NEO.m, leg: far => far ? [NEO.t, NEO.d, NEO.k] : [NEO.f, NEO.m, NEO.d],
    body: '...ccccccccc..... .cccccccccccccc.. ccccccccccccccccc ccccccccccccccccc ccccccccccccccccf cccccccccccccccff cffccccccccccfff. cfffccccccccfff.. .fff.ffffff.ff...' },
  creed: { name: 'Creed', about: 'The tabby with the curled ears', fur: CREED, wide: 12, tall: 11, heads: looks(TABBY, ['bk', 'bk']), tail: i => i > 5 || i % 2 ? CREED.k : CREED.m, leg: far => far ? [CREED.t, CREED.k, CREED.t] : [CREED.m, CREED.d, CREED.c],
    body: '................. ...cddccdccdc.... .ccdccddccdcccc.. cddccddcmddcmmcc. mddmmddmmddmmddcc mmddmmddmmddmmccf mmmdmmmdmmmdmmcff .mffdfffdfffcfff. ..mm..ffff..ff...' },
};
export const ARMOUR = {
  none: { name: 'Just fur', price: 0, defence: 0, about: 'Soft, but brave' },
  leather: { name: 'Leather', price: 80, defence: 8, about: '8% less damage', tones: ['#5a3420', '#8a5530', '#b87b48'] },
  iron: { name: 'Iron', price: 250, defence: 16, about: '16% less damage', tones: ['#5d6780', '#98a3bd', '#dfe6f7'] },
  diamond: { name: 'Diamond', price: 700, defence: 26, about: '26% less damage', tones: ['#1f7d92', '#3fc3d8', '#b6f4ff'] },
};
export const head = (look, who = 'neo') => pic(`head-${who}-${look}`, CATS[who].wide, CATS[who].tall, p => p.rows(0, 0, CATS[who].heads[look], CATS[who].fur));
const body = (armour, who = 'neo') => pic(`body-${who}-${armour}`, 17, 9, p => {
  p.rows(0, 0, CATS[who].body, CATS[who].fur);
  const a = ARMOUR[armour]; if (a?.tones) { const [d, m, l] = a.tones; p.rows(5, 1, `..llllll.. .lmmmmmml. .mmmmmmmmm .mmmmmmmmm .dmmmmmmmd ..dmmmmmd. ...ddddd..`, { d, m, l }); }
});

// s: { who, x, y, face, run (how far through a stride), air, vy, lean, look, squash, tail, armour, hit, t }
export function drawCat(c, s, cape, camX, camY) {
  const kind = CATS[s.who || 'neo'];
  const x = Math.round(s.x - camX), y = Math.round(s.y - camY), f = s.face, still = s.run === null, bob = s.air ? 0 : still ? 0 : -Math.round(Math.abs(Math.sin(s.run)) * 1.4), breath = !s.air && still && Math.sin(s.t * 2.6) > .2 ? 1 : 0;
  const sq = Math.round(s.squash), low = Math.max(0, -sq), px = (dx, dy, w, h, k) => { c.fillStyle = s.hit ? '#ffffff' : k; c.fillRect(f > 0 ? x + dx : x - dx - w, y + dy, w, h); };
  // the tail follows behind: dark at the tip, or with rings
  s.tail.forEach((q, i) => { const r = i < 5 ? 3 : 2; c.fillStyle = s.hit ? '#ffffff' : kind.tail(i); c.fillRect(Math.round(q.x - camX - r / 2), Math.round(q.y - camY - r / 2), r, r); });
  // four legs, the far two behind and darker
  const leg = (at, front, far) => {
    let dx = 0, up = 0;
    if (s.air) { dx = front ? s.vy < 0 ? 3 : 2 : s.vy < 0 ? -3 : -1; up = s.vy < 0 ? front ? 3 : 1 : front ? 0 : 2; }
    else if (!still) { const ph = s.run + (front ? 2.4 : 0) + (far ? .8 : 0); dx = Math.round(Math.cos(ph) * 3); up = Math.round(Math.max(0, -Math.sin(ph)) * 2); }
    const [top, middle, paw] = kind.leg(far); px(at + Math.round(dx / 2), -6 - up, 3, 3, top); px(at + dx, -4 - up, 3, 2, middle); px(at + dx, -2 - up, 3, 2, paw);
  };
  leg(-8, false, true); leg(2, true, true);
  const B = body(s.armour, s.who), by = y - 3 + bob + low;
  leg(-12, false, false); leg(-2, true, false);
  show(c, B, x - f * 4.5, by, f, { hit: s.hit, tall: sq > 0 ? 1 : 0 });
  cape?.draw(c, camX, camY);
  const lean = Math.round(s.lean), hx = x + f * (4.5 + lean + (s.reach || 0)), hy = by - 6 + breath - sq * .5 + (s.air ? s.vy < 0 ? -1 : 1 : 0);
  show(c, head(s.look, s.who), hx, hy, f, { hit: s.hit });
  // a gold clasp where the cape is tied
  px(1 + lean, by - y - 6 + breath, 2, 2, '#ffd84d');
}
// Out cold: flat on its belly, the cape settling over it
export function drawFallen(c, s, armour, cape, camX, camY) {
  const FUR = CATS[s.who || 'neo'].fur, x = Math.round(s.x - camX), y = Math.round(s.y - camY), f = s.face, px = (dx, dy, w, h, k) => { c.fillStyle = k; c.fillRect(f > 0 ? x + dx : x - dx - w, y + dy, w, h); };
  px(-19, -2, 7, 2, FUR.d); show(c, body(armour, s.who), x - f * 4.5, y, f, { tall: -1 }); px(-15, -2, 5, 2, FUR.m); px(2, -2, 10, 2, FUR.m); px(10, -2, 2, 2, FUR.d);
  cape.draw(c, camX, camY); show(c, head('hurt', s.who), x + f * 6.5, y, f);
}
// The shape a dash leaves behind
export const shade = pic('shade', 28, 19, p => { const k = '#9fd8ff'; p.disc(10, 11, 9, 4.5, k); p.rect(16, 3, 10, 7, k); p.rect(16, 0, 2, 3, k); p.rect(23, 0, 2, 3, k); p.rect(0, 13, 3, 6, k); p.rect(18, 14, 5, 3, k); });
// The jaw closes over whatever it holds
export function drawBite(c, x, y, face, hit, who = 'neo') { const FUR = CATS[who].fur; c.fillStyle = hit ? '#ffffff' : FUR.m; c.fillRect(Math.round(x) - 1, Math.round(y) - 2, 3, 2); c.fillStyle = hit ? '#ffffff' : FUR.f; c.fillRect(Math.round(x) - 1, Math.round(y) + 1, 3, 1); }

// ---------- weapons, pointing right, held at (grip, middle) ----------
export const LEVEL_TINT = [null, null, null, '#5fd8ff', null, '#b48cff', null, '#ff9a3d'];
const STEEL = { k: '#1b2136', d: '#7d8bb0', m: '#c3cfe8', l: '#ffffff', g: '#ffd84d', G: '#b67c16', n: '#8a5530', N: '#5a3420', r: '#ff3346', R: '#a81c38', p: '#b48cff', P: '#6b3fc0', c: '#5fd8ff', e: '#a5b0c8' };
const WEAPON_ART = {
  sword: [22, 7, 4, `
  ....kk................ ...kGgkkkkkkkkkkkkk... kkkkgGllllllllllllmk.. kNnngGmmmmmmmmmmmmmlk kkkkgGddddddddddddmk.. ...kGgkkkkkkkkkkkkk... ....kk................`],
  axe: [23, 13, 4, `
  .............kkkk...... ............kmmmlk..... ............kdmmmlk.... ............kddmmmlk... ............kkdmmmlk... kkkkkkkkkkkkkkdmmmlk... kNnnnnNnnnnnnngdmmlk... kkkkkkkkkkkkkkdmmmlk... ............kkdmmmlk... ............kddmmmlk... ............kdmmmlk.... ............kmmmlk..... .............kkkk......`],
  spear: [34, 7, 12, `
  ........................kkkk...... kkkkkkkkkkkkkkkkkkkkkkkkrkmllkkk.. kNnnnNnnnnNnnnnNnnnnNnnnrRkmmmmllk kNNNNNNNNNNNNNNNNNNNNNNNrRkdmmmmmk kkkkkkkkkkkkkkkkkkkkkkkkrkddmkkk.. ........................kkkk...... ..................................`],
  bow: [9, 21, 3, `
  .kkk..... .kGgk.... ..kngk... ..kNnk... ...kNnk.. ...kNnk.. ....kNnk. ....kNnk. ....kNnk. ...kknnnk ...kGggnk ...kknnnk ....kNnk. ....kNnk. ....kNnk. ...kNnk.. ...kNnk.. ..kNnk... ..kngk... .kGgk.... .kkk.....`],
  staff: [25, 9, 8, `
  ...................kkk... .................kkGGgkk. ................kGgpppgGk kkkkkkkkkkkkkkkkkgpPlppgk kNnnNnnnNnnnNnnGgppPpppgk kkkkkkkkkkkkkkkkkgpppppgk ................kGgpppgGk .................kkGGgkk. ...................kkk...`],
};
export function weapon(name, level = 1) {
  const [w, h, grip, rows] = WEAPON_ART[name], shine = level >= 8 ? { m: '#ffb3f0', d: '#b03ac4', l: '#ffffff' } : level >= 6 ? { m: '#ffc27a', d: '#d8480f', l: '#fff2a8' } : level >= 4 ? { m: '#7fe0ff', d: '#2f7fc4', l: '#ffffff' } : {};
  if (name === 'bow' || name === 'staff') { if (level >= 4) Object.assign(shine, { n: '#3fa3d8', N: '#22587f' }); if (level >= 6) Object.assign(shine, { n: '#ff8a3d', N: '#a8380f' }); if (level >= 8) Object.assign(shine, { n: '#d86ae8', N: '#6d2a9c' }); }
  const key = `w-${name}${level >= 8 ? 8 : level >= 6 ? 6 : level >= 4 ? 4 : 1}`;
  return { key, grip, mid: h / 2, long: w - grip, art: pic(key, w, h, p => p.rows(0, 0, rows, { ...STEEL, ...shine })) };
}
export function drawWeapon(c, w, x, y, angle, face) {
  const t = turned(w.key, w.art, angle, w.grip, w.mid), X = Math.round(x), Y = Math.round(y);
  if (face > 0) c.drawImage(t.c, X - t.r, Y - t.r); else { c.save(); c.translate(X, 0); c.scale(-1, 1); c.drawImage(t.c, -t.r, Y - t.r); c.restore(); }
}

// ---------- monsters: name(p, pose) paints one pose, facing right ----------
const K = '#14121f';
const Z = ['#3f6b3a', '#63994f', '#93c56a'], BONE = ['#9a927f', '#d8d0b8', '#fbf6e4'], IRON = ['#3f4763', '#6f7b9e', '#b4c0df'];
const legs = (p, x, y, step, tones, shoe, gap = 4, long = 4) => { const o = [[0, 0], [2, -1], [0, 0], [-2, 0]][step], q = [[0, 0], [-2, 0], [0, 0], [2, -1]][step]; p.block(x + q[0], y + q[1], 3, long, [tones[0], tones[0], tones[1]]); p.rect(x + q[0], y + long - 1 + q[1], 4, 2, shoe); p.block(x + gap + o[0], y + o[1], 3, long, tones); p.rect(x + gap + o[0], y + long - 1 + o[1], 4, 2, shoe); };
const MONSTERS = {
  zombie: [26, 26, (p, { step, act }) => {
    legs(p, 8, 19, step, ['#27325c', '#3a4a80', '#5468a8'], '#2a2233');
    p.block(7, 11, 9, 9, ['#4a2a4f', '#744178', '#9c5c9e']); p.rect(10, 17, 2, 3, '#4a2a4f'); p.rect(13, 12, 2, 2, Z[1]);
    p.block(6, 1, 11, 10, Z); p.rect(6, 1, 11, 2, '#2b4a2f'); p.rect(6, 3, 2, 2, '#2b4a2f'); p.rect(8, 3, 1, 1, '#2b4a2f');
    p.rect(11, 5, 2, 2, '#1a1020'); p.rect(15, 5, 2, 2, '#1a1020'); p.set(12, 5, '#ff4a55'); p.set(16, 5, '#ff4a55'); p.rect(11, 8, 5, 1, '#1a1020'); p.set(12, 9, '#fbf6e4'); p.set(15, 8, '#fbf6e4'); p.rect(7, 7, 2, 2, Z[0]);
    if (act === 1) { p.line(8, 13, 3, 5, Z[0], 3); p.line(4, 12, 1, 3, Z[1], 3); } else if (act === 2) { p.block(14, 12, 10, 3, Z); p.block(13, 15, 9, 3, Z); p.set(24, 12, '#fbf6e4'); p.set(24, 14, '#fbf6e4'); } else { p.block(13, 12, 8, 3, Z); p.block(12, 15, 7, 3, [Z[0], Z[0], Z[1]]); }
    p.outline(K);
  }],
  rat: [26, 15, (p, { step, act }) => {
    const F = ['#4d4352', '#766878', '#a596a4'], up = act === 1 ? 2 : 0;
    p.line(5, 9, 1, step % 2 ? 6 : 8, '#d98a94'); p.line(1, step % 2 ? 6 : 8, 0, 4, '#d98a94');
    p.ball(10, 8 + up / 2, 6, 4, F); p.ball(17, 7 + up, 4.5, 3.4, F); p.rect(20, 7 + up, 3, 2, F[1]); p.set(23, 7 + up, '#ff8a9a'); p.ball(14, 3 + up, 1.8, 1.8, ['#d98a94', '#d98a94', '#f2b3ba']); p.set(18, 6 + up, '#ff3346'); p.set(18, 5 + up, '#ffd84d'); p.set(21, 9 + up, '#ffffff');
    for (const [x, o] of [[6, 0], [9, 2], [13, 1], [16, 3]]) { const s = (step + o) % 4; p.rect(x + [0, 2, 0, -2][s], 11 - (s === 1 ? 1 : 0), 2, 3, '#d98a94'); }
    p.outline(K);
  }],
  skeleton: [26, 27, (p, { step, act }) => {
    legs(p, 9, 20, step, BONE, BONE[1]); p.rect(9, 19, 8, 2, BONE[1]);
    p.rect(12, 11, 2, 9, BONE[1]); for (const y of [12, 14, 16]) { p.rect(9, y, 8, 1, BONE[2]); p.set(9, y + 1, BONE[0]); p.set(16, y + 1, BONE[0]); }
    p.block(7, 1, 11, 8, BONE); p.rect(9, 9, 8, 2, BONE[1]); for (const x of [10, 12, 14]) p.set(x, 9, '#1a1020'); p.rect(11, 4, 2, 3, '#1a1020'); p.rect(15, 4, 2, 3, '#1a1020'); p.set(12, 5, '#5fd8ff'); p.set(16, 5, '#5fd8ff'); p.set(14, 7, '#1a1020');
    const bx = act ? 21 : 19; p.line(13, 13, bx, 13, BONE[1], 2);
    for (let i = -6; i <= 6; i++) { p.rect(bx + 2 - Math.round(i * i / 14), 13 + i, 2, 1, i % 6 ? '#8a5530' : '#ffd84d'); } if (act === 1) { p.line(bx - 1, 7, bx - 6, 13, '#d9e4ff'); p.line(bx - 6, 13, bx - 1, 19, '#d9e4ff'); p.line(bx - 6, 13, bx + 4, 13, '#fbf6e4'); p.rect(12, 12, 4, 2, BONE[2]); } else p.line(bx - 1, 7, bx - 1, 19, '#d9e4ff');
    p.outline(K);
  }],
  bat: [28, 18, (p, { step, act }) => {
    const F = ['#3a2352', '#5e3a80', '#8d5fb5'], up = act ? 2 : step;
    for (const s of [-1, 1]) { const at = x => 14 + s * x; if (up === 0) { p.line(at(3), 8, at(12), 2, F[1], 3); p.line(at(5), 9, at(11), 6, F[0], 3); p.set(at(13), 1, F[2]); } else if (up === 2) { p.line(at(3), 8, at(11), 14, F[1], 3); p.line(at(4), 7, at(10), 11, F[0], 3); } else { p.line(at(3), 7, at(12), 7, F[1], 3); p.rect(at(8) - 2, 9, 4, 2, F[0]); p.rect(at(4) - 1, 9, 3, 2, F[0]); } }
    p.ball(14, 9, 4.6, 4.6, F); p.rect(10, 2, 2, 3, F[1]); p.rect(17, 2, 2, 3, F[1]); p.rect(12, 7, 2, 2, '#ffd84d'); p.rect(16, 7, 2, 2, '#ffd84d'); p.set(13, 8, K); p.set(17, 8, K); p.set(13, 11, '#ffffff'); p.set(16, 11, '#ffffff');
    p.outline(K);
  }],
  slime: [24, 20, (p, { step, act }) => {
    const G = ['#1f7f6c', '#36c49a', '#8df5c4'], flat = act === 1 ? 3 : step % 2, tall = act === 2 ? 3 : 0;
    p.ball(12, 14 + flat / 2 - tall / 2, 9 + flat * .7 - tall * .6, 8 - flat + tall, G); for (let x = 0; x < 24; x++) { p.set(x, 19, null); if (p.get(x, 18)) p.set(x, 18, G[0]); } p.rect(6, 8 + flat - tall, 3, 2, '#e4fff2'); p.rect(12, 11 + flat - tall, 2, 3, '#0f3a34'); p.rect(17, 11 + flat - tall, 2, 3, '#0f3a34'); p.set(12, 11 + flat - tall, '#fff'); p.set(17, 11 + flat - tall, '#fff'); p.rect(14, 15 + flat - tall, 3, 1, '#0f3a34');
    p.outline('#0d2b33');
  }],
  mini: [14, 11, (p, { step, act }) => {
    const G = ['#1f7f6c', '#36c49a', '#8df5c4'], flat = act === 1 ? 2 : step % 2; p.ball(7, 6.5 + flat / 2, 5 + flat / 2, 4 - flat / 2, G); p.set(7, 6 + flat, '#0f3a34'); p.set(10, 6 + flat, '#0f3a34'); p.set(4, 4 + flat, '#e4fff2'); p.outline('#0d2b33');
  }],
  ghost: [24, 26, (p, { step, act }) => {
    const G = ['#6f86c9', '#a9bbf0', '#e6edff']; p.ball(12, 10, 8, 8, G); p.rect(4, 10, 16, 9, G[1]); p.rect(4, 10, 2, 9, G[2]); p.rect(18, 10, 2, 9, G[0]);
    for (let i = 0; i < 4; i++) p.rect(4 + i * 4, 19, 3, [3, 1, 2, 4][(i + step) % 4], i % 2 ? G[0] : G[1]);
    p.rect(11, 8, 2, act ? 4 : 3, '#1b1f45'); p.rect(16, 8, 2, act ? 4 : 3, '#1b1f45'); if (act) { p.ball(14.5, 15, 2.4, 2.8, ['#1b1f45', '#1b1f45', '#1b1f45']); p.block(17, 12, 6, 3, G); } else { p.rect(13, 13, 3, 1, '#1b1f45'); p.block(15, 14, 5, 3, G); }
    p.outline('#232c5e');
  }],
  knight: [32, 29, (p, { step, act }) => {
    legs(p, 11, 22, step, IRON, '#2a3048', 5); p.block(9, 12, 12, 11, IRON); p.rect(9, 19, 12, 2, '#8a2038'); p.rect(14, 13, 2, 6, IRON[2]);
    p.block(9, 2, 12, 10, IRON); p.rect(14, 6, 7, 2, '#0d0f1c'); p.set(16, 6, '#ff3346'); p.set(19, 6, '#ff3346'); p.rect(17, 8, 1, 4, IRON[0]); p.rect(8, 0, 4, 5, '#c0283f'); p.rect(6, 1, 3, 4, '#8a2038');
    if (act === 1) { p.line(13, 14, 7, 5, IRON[2], 2); p.line(7, 5, 3, 0, '#c3cfe8', 2); } else if (act === 2) { p.line(17, 16, 22, 17, IRON[2], 2); p.line(22, 17, 31, 18, '#ffffff', 2); } else { p.line(14, 15, 11, 19, IRON[2], 2); p.line(11, 18, 4, 14, '#c3cfe8', 2); }
    if (act !== 2) { p.block(20, 11, 5, 12, ['#7a4310', '#d8a22c', '#fff2a8']); p.rect(21, 13, 3, 8, '#2f4fae'); p.rect(22, 14, 1, 6, '#ffd84d'); p.rect(21, 16, 3, 1, '#ffd84d'); }
    p.outline(K);
  }],
  witch: [28, 32, (p, { step, act }) => {
    const R = ['#2b1650', '#4b2a87', '#7748c8']; for (let y = 0; y < 13; y++) { const w = 7 + Math.floor(y / 2) + (y > 10 ? (step % 2) : 0); p.rect(13 - Math.floor(w / 2), 17 + y, w, 1, y > 11 ? R[0] : R[1]); p.set(13 - Math.floor(w / 2), 17 + y, R[2]); }
    p.block(8, 9, 10, 8, Z); p.rect(12, 12, 2, 2, '#fff2a8'); p.rect(16, 12, 2, 2, '#fff2a8'); p.set(13, 13, K); p.set(17, 13, K); p.rect(18, 13, 2, 2, Z[2]); p.rect(13, 15, 4, 1, '#1a1020'); p.rect(7, 9, 2, 9, '#c96a2a');
    p.rect(4, 8, 18, 2, R[0]); p.rect(8, 5, 10, 3, R[1]); p.rect(8, 7, 10, 1, '#ffd84d'); p.rect(9, 2, 7, 3, R[1]); p.rect(7, 0, 5, 2, R[1]); p.rect(8, 5, 1, 3, R[2]);
    if (act) { p.line(16, 19, 23, 13, R[2], 2); p.rect(23, 11, 3, 3, Z[2]); } else { p.line(16, 20, 21, 21, R[2], 2); p.rect(21, 20, 3, 3, Z[2]); }
    p.outline(K);
  }],
  // ---------- the four who guard every fifth floor ----------
  king: [64, 58, (p, { step, act }) => {
    const o = [0, 3, 0, -3][step], D = ['#4a1c2a', '#8a2a3c', '#c04a55'];
    p.block(20 - o, 44, 9, 11, ['#232b4e', '#37447a', '#5468a8']); p.rect(20 - o, 53, 12, 4, '#2a2233'); p.block(34 + o, 44, 9, 11, ['#232b4e', '#37447a', '#5468a8']); p.rect(34 + o, 53, 12, 4, '#2a2233');
    p.block(11, 24, 6, 28, D); p.block(8, 30, 5, 20, D);
    p.ball(31, 36, 16, 13, ['#4a2a4f', '#744178', '#9c5c9e']); p.rect(18, 42, 27, 3, '#5a3420'); p.block(30, 41, 6, 5, ['#b67c16', '#ffd84d', '#fff2a8']); p.rect(26, 30, 5, 5, Z[1]); p.rect(27, 31, 3, 1, '#1a1020'); p.rect(27, 33, 3, 1, '#1a1020');
    p.rect(17, 24, 29, 3, '#f0e8dc'); for (let i = 0; i < 7; i++) p.rect(19 + i * 4, 25, 1, 2, '#14121f');
    p.block(20, 8, 22, 17, Z); p.rect(21, 20, 4, 3, Z[0]); p.rect(29, 14, 4, 4, '#1a1020'); p.rect(37, 14, 4, 4, '#1a1020'); p.rect(31, 15, 2, 2, '#ff3346'); p.rect(39, 15, 2, 2, '#ff3346'); p.rect(28, 12, 6, 2, '#2b4a2f'); p.rect(36, 12, 6, 2, '#2b4a2f'); const jaw = act ? 4 : 2; p.rect(28, 20, 12, jaw, '#1a1020'); p.rect(30, 20, 2, 2, '#fbf6e4'); p.rect(36, 20, 2, 1, '#fbf6e4'); p.rect(33, 19 + jaw, 2, 1, '#fbf6e4');
    p.rect(20, 4, 22, 5, '#ffd84d'); p.rect(20, 7, 22, 2, '#b67c16'); for (const x of [20, 25, 30, 35, 40]) { p.rect(x, 1, 2, 4, '#ffd84d'); p.set(x, 0, '#fff2a8'); } p.rect(30, 5, 2, 2, '#ff3346'); p.rect(24, 5, 2, 2, '#5fd8ff'); p.rect(36, 5, 2, 2, '#5fd8ff');
    if (act === 1) { p.block(38, 8, 8, 24, Z); p.ball(43, 6, 6, 6, Z); p.block(12, 10, 8, 22, Z); p.ball(14, 7, 6, 6, Z); } else if (act === 2) { p.block(40, 32, 14, 8, Z); p.ball(56, 39, 6, 6, Z); p.block(34, 36, 14, 7, [Z[0], Z[0], Z[1]]); } else { p.block(41, 28, 8, 16, Z); p.ball(46, 46, 5.5, 5.5, Z); p.block(12, 28, 7, 15, [Z[0], Z[0], Z[1]]); p.ball(15, 45, 5, 5, [Z[0], Z[0], Z[1]]); }
    p.outline(K);
  }],
  bones: [64, 60, (p, { step, act }) => {
    const R = ['#14233f', '#24406b', '#3f6aa0'], w = step % 2; for (let y = 0; y < 26; y++) { const n = 20 + Math.floor(y * .8) + (y > 20 ? w * 2 : 0); if (y < 21 || (y + w) % 2 || y < 24) p.rect(30 - Math.floor(n / 2), 32 + y, n, 1, y > 20 && y % 3 === 0 ? R[0] : R[1]); p.rect(30 - Math.floor(n / 2), 32 + y, 3, 1, R[2]); p.rect(30 + Math.floor(n / 2) - 4, 32 + y, 4, 1, R[0]); }
    for (const y of [32, 36, 40]) { p.rect(24, y, 16, 2, BONE[2]); p.rect(24, y + 2, 16, 1, BONE[0]); } p.rect(31, 28, 3, 18, BONE[1]);
    p.block(15, 26, 34, 6, R); p.rect(15, 26, 34, 1, '#ffd84d');
    p.block(19, 5, 25, 16, BONE); p.block(23, 21, 19, act ? 8 : 5, BONE); if (act) p.rect(24, 21, 17, 3, '#1a1020'); for (let x = 25; x < 41; x += 3) p.rect(x, 20, 1, 3, '#1a1020');
    p.rect(26, 10, 6, 7, '#1a1020'); p.rect(36, 10, 6, 7, '#1a1020'); p.rect(29, 12, 2, 3, '#5fd8ff'); p.rect(39, 12, 2, 3, '#5fd8ff'); p.rect(33, 16, 2, 3, '#1a1020'); p.line(22, 5, 26, 11, BONE[0]);
    p.rect(17, 0, 3, 8, BONE[1]); p.rect(14, 0, 3, 3, BONE[2]); p.rect(43, 0, 3, 8, BONE[0]); p.rect(46, 0, 3, 3, BONE[1]);
    const hand = (x, y) => { p.block(x, y, 7, 6, BONE); for (let i = 0; i < 3; i++) p.rect(x + i * 3 - 1, y + 5, 2, 4, BONE[1]); }; if (act === 1) { p.line(46, 30, 54, 12, BONE[1], 3); hand(51, 3); p.line(17, 30, 9, 12, BONE[1], 3); hand(5, 3); } else if (act === 2) { p.line(46, 30, 56, 38, BONE[1], 3); hand(54, 37); p.line(17, 30, 12, 40, BONE[1], 3); hand(8, 40); } else { p.line(46, 30, 51, 40, BONE[1], 3); hand(48, 40); p.line(17, 30, 12, 40, BONE[1], 3); hand(8, 40); }
    p.outline(K);
  }],
  queen: [66, 52, (p, { step, act }) => {
    const G = ['#8a2a6a', '#d8509a', '#ff9ccb'], flat = act === 1 ? 7 : step % 2 * 2, tall = act === 2 ? 6 : 0, top = 13 + flat - tall;
    p.ball(33, top + (56 - top) / 2, 27 + flat / 2 - tall / 1.5, (56 - top) / 2, G); for (let x = 0; x < 66; x++) { for (const y of [50, 51]) p.set(x, y, null); for (const y of [47, 48, 49]) if (p.get(x, y)) p.set(x, y, G[0]); }
    p.rect(17, top + 8, 7, 4, '#fff0f8'); p.rect(15, top + 13, 3, 4, '#fff0f8');
    for (const [x, y] of [[24, 34], [44, 38], [18, 38], [37, 41]]) p.ball(x, y + flat / 2, 2, 2, [G[0], G[0], G[2]]);
    for (const x of [33, 45]) { p.rect(x, top + 12, 5, 7, '#3a0f35'); p.rect(x + 1, top + 13, 2, 2, '#ffffff'); p.rect(x - 1, top + 10, 7, 2, '#3a0f35'); } p.rect(38, top + 21, 7, act ? 5 : 2, '#3a0f35'); p.set(38, top + 21, '#fff'); p.set(44, top + 21, '#fff');
    p.rect(25, top - 5, 18, 6, '#ffd84d'); p.rect(25, top - 1, 18, 2, '#b67c16'); for (const x of [25, 29, 33, 37, 41]) { p.rect(x, top - 9, 2, 5, '#ffd84d'); p.set(x, top - 10, '#ff3346'); }
    p.outline('#33102f');
  }],
  vacuum: [70, 50, (p, { step, act }) => {
    const R = ['#8a1628', '#d8283f', '#ff7a80'], G = ['#3a4058', '#6b7590', '#b4c0df'];
    p.ball(17, 41, 8, 8, ['#14121f', '#2b2f45', '#4a5070']); p.ball(17, 41, 3, 3, G); p.ball(41, 43, 5, 5, ['#14121f', '#2b2f45', '#4a5070']); p.set(17 + [2, 0, -2, 0][step], 41 + [0, 2, 0, -2][step], '#ffd84d');
    p.ball(24, 26, 18, 15, R); p.block(9, 27, 34, 12, R); p.rect(8, 32, 36, 2, '#ffd84d'); p.rect(13, 14, 9, 3, '#ffd0d0'); p.rect(11, 17, 3, 5, '#ffd0d0');
    p.rect(17, 5, 14, 3, G[1]); p.rect(17, 7, 3, 6, G[0]); p.rect(28, 7, 3, 6, G[0]);
    p.rect(22, 20, 7, act ? 5 : 7, '#fff2a8'); p.rect(33, 20, 7, act ? 5 : 7, '#fff2a8'); p.rect(26, 22, 2, 3, K); p.rect(37, 22, 2, 3, K); p.line(21, 17, 28, 19, K, 2); p.line(40, 17, 34, 19, K, 2); p.rect(24, 34, 14, 3, '#1a1020'); for (let x = 25; x < 38; x += 3) p.rect(x, 34, 2, 1, '#ffffff');
    const hx = act === 2 ? 58 : 54, hy = act === 1 ? 14 : act === 2 ? 34 : 38; p.line(41, 28, 48, hy - 8, G[0], 5); p.line(48, hy - 8, hx, hy, G[1], 5); for (let i = 0; i < 4; i++) p.rect(42 + i * 3, 27 + (hy - 34) * i / 5, 1, 4, G[2]);
    p.block(hx - 4, hy - 1, 14, act === 2 ? 14 : 10, G); p.rect(hx + 7, hy + 1, 3, act === 2 ? 10 : 6, '#0d0f1c'); p.rect(hx + 8, hy + 2, 1, 2, '#ff3346');
    p.outline(K);
  }],
};
export function monster(name, step = 0, act = 0) { const [w, h, how] = MONSTERS[name]; return pic(`${name}-${step}-${act}`, w, h, p => how(p, { step, act })); }

// ---------- small things ----------
const T = { y: '#ffd84d', o: '#b67c16', l: '#fff2a8', r: '#ff3346', R: '#a81c38', p: '#ff98a2', k: K, w: '#ffffff', b: '#8a5530', s: '#c3cfe8', c: '#5fd8ff' };
export const small = {
  coin: [0, 1, 2, 1].map((n, i) => pic('coin' + i, 7, 7, p => { p.ball(3, 3, [2.4, 1.6, .6][n], 2.4, [T.o, T.y, T.l]); p.outline(K); })),
  heart: pic('heart', 9, 8, p => p.rows(0, 0, `.kk...kk. krrk.krrk krprkrrrk krrrrrrrk .krrrrRk. ..krrRk.. ...krk... ....k....`, T)),
  fish: pic('fish', 14, 9, p => p.rows(0, 0, `....kkkkk..... k..kcclllkk... kkkccccclwck.. kckcccccclkck. kccccccccccck. kckccccccsck.. kkkcccssskk... k..kkkkkk..... ..............`, { ...T, c: '#5fa8e0', l: '#a9dcff', s: '#cfe8ff' })),
  arrow: pic('arrow', 14, 5, p => p.rows(0, 0, `kk..........k. kwk.kkkkkkkksk kbbbbbbbbbbssk kwk.kkkkkkkksk kk..........k.`, T)),
  bone: pic('bone', 14, 5, p => p.rows(0, 0, `kk..........k. klk.kkkkkkkkwk kwwwwwwwwwwwwk klk.kkkkkkkkwk kk..........k.`, { k: K, l: '#5fd8ff', w: '#fbf6e4' })),
};
export const orb = (k, n) => pic('orb' + k + n, 11, 11, p => { p.disc(5, 5, 4 + n % 2 * .5, 4 + n % 2 * .5, k); p.disc(5, 5, 2.2, 2.2, '#ffffff'); });

// ---------- the rooms ----------
// Each five floors are another part of the tower: stones (dark to light), the wall behind, the light, what hangs there
export const PLACES = [
  { name: 'The Cellars', stone: ['#22263c', '#3a4060', '#535b80', '#7680a6'], wall: ['#10131f', '#161a2a', '#1c2135'], wood: ['#4a2f20', '#7a5030', '#a87545'], light: '#ff9a3d', sky: ['#141a45', '#33306f', '#7c4a88'], hang: 'chain' },
  { name: 'The Bone Crypt', stone: ['#1f2f33', '#33494d', '#4b6869', '#749590'], wall: ['#0d1618', '#132023', '#1a2b2e'], wood: ['#3f3a30', '#6b6350', '#958a70'], light: '#5fd8ff', sky: ['#0f2433', '#1f4a55', '#3f7a78'], hang: 'web' },
  { name: 'The Royal Halls', stone: ['#33203f', '#543563', '#774f86', '#a578ae'], wall: ['#170f1f', '#20152b', '#2b1c39'], wood: ['#5a2330', '#8f3a45', '#c46060'], light: '#ff7ab8', sky: ['#2a1450', '#6a2f7f', '#d67a7c'], hang: 'banner' },
  { name: 'The Storm Roof', stone: ['#1d2a4a', '#2f4270', '#486298', '#7f9cce'], wall: ['#0c1224', '#111930', '#18223f'], wood: ['#3a3f58', '#5d6688', '#8d98bd'], light: '#ffd84d', sky: ['#0b1030', '#1f2c66', '#4a5fb0'], hang: 'chain' },
];
const rnd = (x, y, s = 0) => { const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); };
const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export const S = 16;
// The stones of a room, drawn once
export function roomPicture(room, place) {
  const c = sheet(room.w * S, room.h * S), g = c.getContext('2d'), [k0, k1, k2, k3] = place.stone, r = (x, y, w, h, k) => { g.fillStyle = k; g.fillRect(x, y, w, h); };
  const solid = (x, y) => y >= room.h || x < 0 || x >= room.w || y >= 0 && room.at(x, y) === '#';
  for (let y = 0; y < room.h; y++) for (let x = 0; x < room.w; x++) {
    const t = room.at(x, y), X = x * S, Y = y * S;
    if (t === '#') {
      const deep = solid(x, y - 1) && solid(x - 1, y) && solid(x + 1, y) && solid(x, y - 2);
      r(X, Y, S, S, deep ? k0 : k1);
      // two rows of bricks to a tile, each second row half a brick along
      for (let b = 0; b < 2; b++) for (let a = -1; a < 2; a++) { const bx = a * 16 + (b + y) % 2 * 8, n = rnd(x * 2 + a, y * 2 + b, 3); const L = Math.max(0, bx), R = Math.min(16, bx + 15); if (R <= L) continue; r(X + L, Y + b * 8, R - L, 7, deep ? n > .8 ? '#00000030' : k0 : n > .7 ? k2 : k1); if (!deep) { r(X + L, Y + b * 8, R - L, 1, k2); if (n > .86) r(X + L + 3, Y + b * 8 + 3, 3, 1, k0); } }
      if (!deep) { for (const b of [7, 15]) r(X, Y + b, S, 1, k0); }
      if (!solid(x, y - 1)) { r(X, Y, S, 4, k2); r(X, Y, S, 1, k3); r(X, Y + 4, S, 1, k0); for (let i = 0; i < 3; i++) if (rnd(x, y, i) > .5) r(X + i * 5 + 1, Y + 1, 3, 1, k3); r(X + Math.floor(rnd(x, y, 9) * 12), Y + 4, 3, 2, k2); }
      if (!solid(x - 1, y)) { r(X, Y, 2, S, k2); r(X, Y, 1, S, k3); } if (!solid(x + 1, y)) r(X + 14, Y, 2, S, k0);
      if (!solid(x, y + 1)) r(X, Y + 13, S, 3, k0);
    } else if (t === '=') {
      const [d, m, l] = place.wood; r(X, Y, S, 6, m); r(X, Y, S, 1, l); r(X, Y + 4, S, 2, d); r(X + 7, Y, 1, 5, d); r(X + 2 + Math.floor(rnd(x, y) * 3), Y + 2, 3, 1, l);
      if (room.at(x - 1, y) !== '=') { r(X + 2, Y + 6, 3, 2, d); r(X + 1, Y + 1, 2, 2, '#c3cfe8'); } if (room.at(x + 1, y) !== '=') { r(X + 11, Y + 6, 3, 2, d); r(X + 13, Y + 1, 2, 2, '#c3cfe8'); }
    } else if (t === '^') for (let i = 0; i < 4; i++) { r(X + i * 4, Y + 13, 4, 3, '#6f7b9e'); r(X + i * 4 + 1, Y + 9, 2, 4, '#98a3bd'); r(X + i * 4 + 1, Y + 7, 1, 3, '#f4f6ff'); }
  }
  return c;
}
// The wall behind, with windows, chains, banners and shelves; it moves slower than the room
export function backPicture(w, h, place, seed) {
  const c = sheet(w, h), g = c.getContext('2d'), [a, b, d] = place.wall, r = (x, y, W, H, k) => { g.fillStyle = k; g.fillRect(x, y, W, H); };
  r(0, 0, w, h, a);
  for (let y = 0; y < h / 10; y++) for (let x = -1; x < w / 20; x++) { const n = rnd(x, y, seed); r(x * 20 + y % 2 * 10 + 1, y * 10 + 1, 18, 8, n > .82 ? d : n > .3 ? b : a); if (n > .82) r(x * 20 + y % 2 * 10 + 1, y * 10 + 1, 18, 1, place.stone[0]); }
  for (let i = 0; i * 88 < w + 40; i++) {
    const X = i * 88 + 20, Y = 34 + Math.floor(rnd(i, 1, seed) * 14), kind = rnd(i, 2, seed);
    r(X - 28, 0, 12, h, place.stone[0]); r(X - 28, 0, 2, h, place.stone[1]); r(X - 18, 0, 2, h, a); for (let y = 12; y < h; y += 24) r(X - 28, y, 12, 2, a);   // a pillar
    if (kind > .42) {   // a window on the night
      r(X - 3, Y + 6, 34, 50, place.stone[0]); r(X + 1, Y + 2, 26, 6, place.stone[0]); r(X + 6, Y - 1, 16, 4, place.stone[0]); r(X - 5, Y + 55, 38, 4, place.stone[1]);
      place.sky.forEach((k, j) => r(X, Y + 8 + j * 15, 28, j === 2 ? 17 : 15, k)); r(X + 4, Y + 4, 20, 4, place.sky[0]); r(X + 9, Y + 2, 10, 2, place.sky[0]);
      for (let s = 0; s < 7; s++) r(X + 2 + Math.floor(rnd(s, i, 4) * 24), Y + 6 + Math.floor(rnd(s, i, 5) * 28), 1, 1, '#ffffff');
      if (kind > .74) { r(X + 17, Y + 11, 8, 10, '#fff3d6'); r(X + 16, Y + 12, 10, 8, '#fff3d6'); r(X + 18, Y + 14, 3, 3, '#e9d6b0'); }
      r(X + 13, Y + 2, 2, 53, place.stone[0]); r(X, Y + 28, 28, 2, place.stone[0]);
    } else if (place.hang === 'banner') { r(X + 2, Y, 24, 2, '#b67c16'); r(X + 4, Y + 2, 20, 46, '#7a1430'); r(X + 4, Y + 2, 3, 46, '#a81c38'); for (let q = 0; q < 10; q++) { r(X + 4 + q, Y + 48, 1, q, '#7a1430'); r(X + 23 - q, Y + 48, 1, q, '#7a1430'); } r(X + 9, Y + 18, 3, 4, '#ffd84d'); r(X + 16, Y + 18, 3, 4, '#ffd84d'); r(X + 9, Y + 21, 10, 7, '#ffd84d'); r(X + 11, Y + 23, 2, 2, '#7a1430'); r(X + 15, Y + 23, 2, 2, '#7a1430'); }
    else if (place.hang === 'web') { for (let q = 0; q < 26; q++) { r(X + q, Math.floor(q * .8), 1, 1, '#ffffff28'); r(X + 26 - q, q, 1, 1, '#ffffff20'); } for (const q of [8, 15, 22]) for (let z = 0; z < q; z += 1) r(X + z, q - Math.floor(z * .5), 1, 1, '#ffffff22'); }
    else for (const [q, l] of [[6, 58], [18, 38]]) for (let y = 0; y < l; y += 5) { r(X + q, y, 1, 4, '#4a5070'); r(X + q + 2, y, 1, 4, '#4a5070'); r(X + q + 1, y + 4, 1, 1, '#6b7590'); }
  }
  return c;
}
export const door = (open, place) => pic(`door-${open}-${place.name}`, 30, 38, p => {
  p.rect(1, 7, 28, 31, place.stone[2]); p.rect(4, 3, 22, 5, place.stone[2]); p.rect(9, 0, 12, 4, place.stone[2]); p.rect(1, 7, 2, 31, place.stone[3]); p.rect(13, 0, 4, 5, '#ffd84d'); p.rect(13, 4, 4, 1, '#b67c16');
  for (let y = 14; y < 38; y += 8) { p.rect(1, y, 4, 1, place.stone[0]); p.rect(25, y, 4, 1, place.stone[0]); }
  p.rect(5, 9, 20, 29, '#07080f'); p.rect(8, 6, 14, 4, '#07080f');
  if (open) { const steps = ['#fff2a8', '#ffd84d', '#e8a92a', '#a86a1c', '#5a3a1c']; steps.forEach((k, i) => p.rect(5 + i * 2, 33 - i * 5, 20 - i * 2, 5, k)); steps.forEach((k, i) => p.rect(5 + i * 2, 33 - i * 5, 20 - i * 2, 1, '#ffffff')); }
  else { for (let x = 7; x < 25; x += 4) { p.rect(x, 7, 2, 31, '#6f7b9e'); p.rect(x, 7, 1, 31, '#b4c0df'); } for (const y of [14, 24, 33]) p.rect(5, y, 20, 2, '#98a3bd'); p.block(12, 20, 7, 7, ['#b67c16', '#ffd84d', '#fff2a8']); p.rect(15, 22, 1, 3, K); }
});
export const torch = (n, light) => pic(`torch${n}${light}`, 9, 18, p => { p.rect(3, 9, 3, 8, '#5a3420'); p.rect(3, 9, 1, 8, '#8a5530'); p.rect(2, 8, 5, 2, '#98a3bd'); const o = [0, 1, 0, -1][n]; p.disc(4 + o * .5, 5, 2.6, 3, light); p.rect(4 + o, 1 + n % 2, 1, 3, light); p.disc(4, 6, 1.4, 1.7, '#fff2a8'); });
