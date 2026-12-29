import { STEP, WIDE, GROUND, groundRow } from '/games/logic.js?v=20261229155505';
import { box, stamp, picture, rows, text, clamp, lerp, hash, mix, GOLD, INK, RED } from '/games/kit.js?v=20261229155505';

const S = 16, SHOW = 12, SWING = 125, FUSE = 1400, NEAR = 2.3;
const SKIN = { r: '#ff3346', e: '#a81c38', y: '#ffd84d', o: '#d9a020', f: '#f2c29a', n: '#5c3c20', b: '#3d5aa8', d: '#2a3f7c', k: '#1b2136', w: '#ffffff', s: '#c9d2ea', g: '#5fc04a', h: '#3f8f35', i: '#2b6a28' };
const MINER = rows(`...yyyyyy... ..yyyywwyy.. ..yyyywwyy.. .oooooooooo. ..fffffff... ..ffkffkf... ..fffffff... ...nnnnn.... ..rrrrrrr... .rrrrrrrrr.. .frrrrrrrf.. ..eeeeeee... ..bbbbbbb... ..bbb.bbb... ..ddd.ddd... ..kkk.kkk...`);
const CREEPER = rows(`..gggggggg.. ..ghgggghg.. ..gkkggkkg.. ..gkkggkkg.. ..gggkkggg.. ..ghkkkkgg.. ..ggkkkkhg.. ..ggkggkgg.. ...gghggh... ...ghgggg... ...gggghg... ...hggghg... .gggghgggg.. .ghggggghg.. .gggg.gggg.. .kikk.kkik..`);
const PICK = rows(`.sss.... ssssss.. ...wsss. ...nn.ss ..nn...s .nn....s nn...... n.......`);
const SHADES = { dirt: ['#7a5230', '#8c6239', '#68452a', '#5c3c24'], stone: ['#6b7180', '#7b8191', '#5d6371', '#525867'], deep: ['#3f4353', '#4b5062', '#353949', '#2c303e'], obsidian: ['#1b1430', '#2b2050', '#130e24', '#4a3580'] };
const ORE = { coal: ['#1b1e28', '#3a3f50'], iron: ['#e0a98a', '#ffd9c4'], gold: ['#ffd84d', '#fff2a8'], diamond: ['#5fd8ff', '#d2f6ff'], emerald: ['#2fd07a', '#b6ffd2'] };

const speckle = (p, [a, b, c, d], seed) => {
  box(p, 0, 0, S, S, a);
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const n = hash(i + seed * 9, j + seed * 5); if (n > .6) box(p, i * 2, j * 2, n > .85 ? 4 : 2, 2, n > .92 ? d : n > .78 ? c : b); }
  box(p, 0, 0, S, 1, '#ffffff22'); box(p, 0, S - 1, S, 1, '#00000050'); box(p, S - 1, 0, 1, S, '#00000030');
};
function block(c, kind, x, y, seed, deep) {
  stamp(c, `${kind}${seed}${deep ? 'd' : ''}`, S, S, x, y, p => {
    if (kind === 'grass') { speckle(p, SHADES.dirt, seed); box(p, 0, 0, S, 4, '#4fae44'); for (let i = 0; i < 8; i++) { box(p, i * 2, 4, 2, 1 + Math.floor(hash(i, seed) * 3), '#3f9438'); box(p, i * 2, Math.floor(hash(seed, i) * 3), 2, 1, '#74d062'); } return; }
    if (SHADES[kind]) { speckle(p, SHADES[kind], seed); if (kind === 'obsidian') { box(p, 3, 3, 4, 1, '#7a5cc4'); box(p, 10, 9, 3, 1, '#7a5cc4'); } return; }
    speckle(p, deep ? SHADES.deep : SHADES.stone, seed);
    const [a, b] = ORE[kind];
    for (const [i, j, w] of [[3, 3, 4], [9, 4, 3], [5, 9, 3], [10, 10, 4], [2, 12, 2]]) { box(p, i - 1, j, w + 2, w - 1, '#00000048'); box(p, i, j - 1, w, w, a); box(p, i, j - 1, w - 1, 1, b); }
  });
}

export default host => {
  let ground, base, me, from, slideT, hits, lava, deepest, points, camera, swing, face, dig, t, gone, sparks, pops, fuses, shake, aim, press0, high = SHOW;
  const row = y => { while (ground.length <= y - base + 2) ground.push(groundRow(base + ground.length, ground[ground.length - 1] || Array(WIDE).fill(''))); return y < base ? Array(WIDE).fill('lava') : ground[y - base]; };
  const at = (x, y) => x < 0 || x >= WIDE ? 'wall' : y < 0 ? '' : row(y)[x];
  const clear = (x, y) => { row(y)[x] = ''; hits.delete(x + ',' + y); };
  const say = () => host.stats([['Score', deepest + points], ['Depth', `${deepest}m`]]);
  const chips = (x, y, colour, n = 8) => { for (let i = 0; i < n; i++) sparks.push({ x: x * S + 8, y: y * S + 8, dx: (hash(i, t) - .5) * 60, dy: -20 - hash(t, i) * 40, t: 0, colour }); };
  const tint = b => ORE[b]?.[0] || SHADES[b]?.[1] || '#5fc04a';
  function end(why) { if (gone) return; gone = true; host.sound('lose'); host.over({ score: deepest + points, title: why, say: `${deepest}m deep`, wait: 700 }); }
  const step = (x, y) => { from = { ...me }; me = { x, y }; slideT = 0; if (y > deepest) { deepest = y; say(); } };
  function act(dir, held) {   // one swing or step
    const [dx, dy] = STEP[dir];
    if (dx) face = dx;
    if (dy < 0) return;
    const x = me.x + dx, y = me.y + dy, b = at(x, y);
    if (b === 'wall') return;
    if (b === '') { step(x, y); return; }
    dig = [dx, dy]; swing = 0;
    if (b === 'lava' && held) return;   // holding on never walks you into lava, only a new press does
    if (b === 'lava') { step(x, y); end('Into the lava!'); return; }
    if (b === 'obsidian') { host.sound('clink'); return; }
    const key = x + ',' + y, n = (hits.get(key) || 0) + 1;
    chips(x, y, tint(b), 3);
    if (n < GROUND[b].hits) { hits.set(key, n); host.sound('dig'); return; }
    clear(x, y); fuses.delete(key); chips(x, y, tint(b));
    if (GROUND[b].points) { points += GROUND[b].points; pops.push({ x, y, s: `+${GROUND[b].points}`, t: 0, colour: b === 'creeper' ? '#8fe07a' : ORE[b][1] }); host.sound(GROUND[b].points >= 12 ? 'clear' : 'point'); say(); } else host.sound('dig');
    if (dx || b !== 'creeper') step(x, y);
  }
  function explode(x, y) {
    host.sound('boom'); shake = 300;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (Math.hypot(i, j) < 2.4 && x + i >= 0 && x + i < WIDE && y + j >= Math.max(0, base)) { const b = at(x + i, y + j); if (b) { chips(x + i, y + j, b === 'creeper' ? '#8fe07a' : tint(b), 3); clear(x + i, y + j); fuses.delete(`${x + i},${y + j}`); } }
    if (Math.hypot(me.x - x, me.y - y) < 1.6) end('Boom! Creeper.');
  }
  // Which way a finger points: the side of the miner it is on
  const towards = p => { const X = (p.x - lerp(from.x, me.x, clamp(slideT)) * S - 8), Y = p.y - (lerp(from.y, me.y, clamp(slideT)) - camera) * S - 8; return Math.abs(X) > Math.abs(Y) ? (X < 0 ? 'left' : 'right') : Y < -10 && Math.abs(X) > 5 ? (X < 0 ? 'left' : 'right') : 'down'; };
  return {
    how: host.touch ? 'Hold a side of the miner to dig that way.' : 'Hold the left, down or right arrow to dig.',
    size: (w, h) => { high = clamp(Math.round(WIDE * h / w), 11, 16); return [WIDE * S, high * S]; },
    reset() {
      base = 0; ground = []; me = { x: 4, y: -1 }; from = { ...me }; slideT = 1; hits = new Map(); lava = -7; deepest = points = 0; camera = -4; swing = 1; face = 1; dig = [0, 1];
      t = 0; gone = false; sparks = []; pops = []; fuses = new Map(); shake = 0; aim = null; press0 = 0; row(high + 4); say();
    },
    press(key) { if (STEP[key]) { act(key); press0 = 0; } },
    first(key) { if (STEP[key]) act(key); },
    down(p) { aim = p; act(towards(p)); press0 = 0; },
    move(p) { if (aim) aim = p; },
    up() { aim = null; },
    tick(ms) {
      t += ms; swing += ms / 160; slideT += ms / 95;
      if (shake > 0) shake -= ms;
      for (const s of sparks) s.t += ms; sparks = sparks.filter(s => s.t < 450);
      for (const p of pops) p.t += ms; pops = pops.filter(p => p.t < 800);
      if (!gone) {
        const way = aim ? towards(aim) : ['down', 'left', 'right'].filter(d => host.held.has(d)).pop();
        press0 += ms;
        if (slideT >= 1 && me.y >= -1 && at(me.x, me.y + 1) === '' && me.y + 1 >= 0) { step(me.x, me.y + 1); press0 = Math.min(press0, SWING - 40); }   // nothing below: down you go
        else if (way && press0 >= SWING && slideT >= 1) { press0 = 0; act(way, true); }
        // The lava speeds up as time goes by, and never falls far behind
        lava = Math.max(lava + ms / 1000 * Math.min(2.6, .9 + t / 1000 * .02), me.y - 8);
        if (lava > me.y - .25) end('The lava caught you!');
        for (let y = Math.max(0, me.y - 3); y <= me.y + 3; y++) for (let x = 0; x < WIDE; x++) if (at(x, y) === 'creeper') {
          const key = x + ',' + y, near = Math.hypot(x - me.x, y - me.y) < NEAR, was = fuses.get(key) || 0, now = Math.max(0, was + (near ? ms : -ms));
          if (near && !was) host.sound('hiss');
          if (now >= FUSE) { explode(x, y); if (gone) break; } else fuses.set(key, now);
        }
        while (base < lava - 3) { ground.shift(); base++; }
      }
      const y = lerp(from.y, me.y, clamp(slideT));
      camera += (y - high * .36 - camera) * Math.min(1, ms / 130);
      row(Math.ceil(camera) + high + 1);
    },
    after(ms) { this.tick(ms); },   // chips and smoke settle
    draw(c, W, H) {
      box(c, 0, 0, W, H, '#0b0d16');
      const jolt = shake > 0 ? Math.round(Math.sin(shake) * 2) : 0, top = Math.round(camera * S * c.k) / c.k + jolt;
      c.save(); c.translate(0, -top);
      if (camera < 0) { box(c, 0, -20 * S, W, 20 * S, '#5fa8e8'); for (let i = 0; i < 3; i++) box(c, 10 + i * 50, -58 + i * 9, 28, 5, '#ffffffd0'); box(c, 118, -78, 12, 12, '#fff3b0'); }
      for (let y = Math.max(0, base, Math.floor(camera)); y <= camera + high + 1; y++) for (let x = 0; x < WIDE; x++) {
        const b = at(x, y), X = x * S, Y = y * S, seed = Math.floor(hash(x, y) * 4);
        if (b === '' || b === 'creeper') { box(c, X, Y, S, S, '#161a28'); if (hash(y, x) > .5) box(c, X + 4 + seed * 2, Y + 5 + seed, 3, 2, '#1e2335'); }
        if (b === 'lava') { box(c, X, Y, S, S, '#d8480f'); for (let i = 0; i < 4; i++) { const f = Math.floor(t / 260 + i * 3 + x) % 4; box(c, X + i * 4, Y + (f * 4 + i * 5) % 14, 4, 2, i % 2 ? '#ffb02e' : '#ff7a1f'); } box(c, X + 2, Y + 3 + Math.floor(t / 400) % 3, 3, 2, '#ffe27a'); }
        else if (b === 'creeper') { const f = fuses.get(x + ',' + y) || 0, lit = f && Math.floor(f / (f > FUSE * .6 ? 70 : 140)) % 2; stamp(c, lit ? 'creeperlit' : 'creeper', 12, 16, X + 2 + (f ? Math.round(Math.sin(t / 25)) * .5 : 0), Y, picture(CREEPER, lit ? Object.fromEntries(Object.entries(SKIN).map(([k, v]) => [k, mix(v, '#ffffff', .75)])) : SKIN)); }
        else if (b) block(c, b, X, Y, seed, y > 90);
        const n = hits.get(x + ',' + y);
        if (n && b && b !== 'creeper') for (let i = 0; i < n * 5; i++) box(c, X + 3 + Math.floor(hash(i, 1) * 10), Y + 3 + Math.floor(hash(i, 2) * 10), 2 + i % 2, 1 + i % 2, '#05060dc0');
      }
      const px = lerp(from.x, me.x, clamp(slideT)) * S, py = lerp(from.y, me.y, clamp(slideT)) * S;
      c.save(); c.translate(px + 8, py); c.scale(face, 1);
      if (!(gone && shake <= 0 && lava > me.y)) stamp(c, 'miner', 12, 16, -6, 0, picture(MINER, SKIN));
      const a = swing < 1 ? Math.sin(swing * Math.PI) : 0;
      c.translate(4, 11); c.rotate((dig[1] ? 1.5 : .8) * a); stamp(c, 'pick', 8, 8, -1, -8, picture(PICK, SKIN));
      c.restore();
      for (const s of sparks) { const p = s.t / 450; c.globalAlpha = 1 - p; box(c, s.x + s.dx * p, s.y + s.dy * p + 60 * p * p, 2, 2, s.colour); }
      c.globalAlpha = 1;
      const L = lava * S;
      if (L > top - 6) {   // the rising heat above
        box(c, 0, top - 20, W, L - top + 20, '#d8480f');
        for (let y = Math.floor(top / 8) * 8 - 8; y < L - 6; y += 8) for (let x = 0; x < W; x += 8) { const n = hash(x + Math.floor(t / 300 + y / 8) % 5, y); if (n > .55) box(c, x, y, 8, 3, n > .85 ? '#ffb02e' : '#ff7a1f'); }
        for (let x = 0; x < W; x += 4) box(c, x, L - 4, 4, 5 + Math.round(Math.sin(x * .3 + t / 170) * 2 + Math.sin(x * .11 - t / 240) * 2), x % 8 ? '#ff7a1f' : '#ffb02e');
      } else { const glow = clamp(1 - (camera - lava) / 5); if (glow) for (let i = 0; i < 6; i++) box(c, 0, top + i * 3, W, 3, '#ff6a1f' + Math.round(glow * (6 - i) * 14).toString(16).padStart(2, '0')); }
      for (const p of pops) { c.globalAlpha = clamp(2 - p.t / 400); text(c, p.s, p.x * S + 8, p.y * S + 4 - p.t / 60, p.colour); }
      c.globalAlpha = 1; c.restore();
      for (let i = 0; i < 5; i++) box(c, 0, H - 15 + i * 3, W, 3, '#000000' + (i * 20 + 10).toString(16).padStart(2, '0'));
    },
  };
};
