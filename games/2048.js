import { slide, stuck, STEP } from '/games/logic.js?v=20261230032022';
import { box, gem, text, lerp, clamp, plate, CYAN, BLUE, PURPLE, PINK, ORANGE, GOLD, RED, GREEN } from '/games/kit.js?v=20261230032022';

const S = 28, G = 3, SLIDE = 110;
const COLOUR = { 2: '#7f8cb5', 4: CYAN, 8: BLUE, 16: PURPLE, 32: PINK, 64: '#ff6a4d', 128: ORANGE, 256: GOLD, 512: GREEN, 1024: '#2fd0b5', 2048: RED };
const DARK = new Set([4, 128, 256, 512, 1024]);
const KEY = 'neo-2048';

export default host => {
  let tiles, score, move, pops, won, done, queue;
  const say = () => host.stats([['Score', score]]);
  const add = () => {
    const spots = []; for (let i = 0; i < 16; i++) if (!tiles.some(t => t.x === i % 4 && t.y === i >> 2)) spots.push({ x: i % 4, y: i >> 2 });
    const t = { ...spots[Math.floor(Math.random() * spots.length)], v: Math.random() < .9 ? 2 : 4, born: 0 }; tiles.push(t);
  };
  // Closing the page keeps the game
  const keep = () => { try { done ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, JSON.stringify({ tiles: tiles.map(({ x, y, v }) => ({ x, y, v })), score, won, token: host.token() })); } catch {} };
  function finish() {   // the slide is over: the joined tiles appear, and a new one
    const { moves, made } = move; move = null;
    tiles = moves.filter(m => !m.gone).map(m => ({ ...m.tile, x: m.x, y: m.y, born: 1e3 }));
    for (const m of made) tiles.push({ ...m, born: 1e3, pop: 0 });
    add();
    if (!won && made.some(m => m.v >= 2048)) { won = true; host.sound('big'); host.toast('2048! Keep going.'); }
    if (stuck(tiles)) { done = true; keep(); host.sound('lose'); host.over({ score, say: `Biggest gem ${Math.max(...tiles.map(t => t.v))}` }); return; }
    keep();
    if (queue) { const d = queue; queue = null; go(d); }
  }
  function go(dir) {
    if (done) return;
    if (move) { queue = dir; return; }
    const to = slide(tiles, dir);
    if (!to.moved) return;
    move = { ...to, t: 0 }; score += to.gained; say(); host.sound(to.gained ? 'join' : 'tick');
  }
  const tile = (c, v, x, y, scale) => {
    gem(c, x, y, S, COLOUR[v] || '#e23bd0', { scale });
    if (scale > .95) text(c, v, x + S / 2, y + S / 2, DARK.has(v) ? '#071018' : '#ffffff', { fit: S * (v < 10 ? .42 : v < 100 ? .62 : .76) });
  };
  return {
    instant: true, quiet: true, swipe: 18, once: true,
    how: host.touch ? 'Swipe to slide the gems.' : 'Slide the gems with the arrow keys.',
    size: () => [4 * S + 5 * G, 4 * S + 5 * G],
    reset(_, again) {
      let old; try { old = JSON.parse(localStorage.getItem(KEY)); } catch {}
      move = queue = null; done = false;
      if (!again && old?.tiles?.length > 1) { tiles = old.tiles.map(t => ({ ...t, born: 1e3 })); score = old.score; won = old.won; host.resume(old.token); }
      else { tiles = []; score = 0; won = false; add(); add(); }
      say();
    },
    press(key) { if (STEP[key]) go(key); },
    tick(ms) {
      for (const t of tiles) { t.born += ms; if (t.pop !== undefined) t.pop += ms; }
      if (move && (move.t += ms) >= SLIDE) finish();
    },
    draw(c, W, H) {
      plate(c, W, H, '#ffffff38'); box(c, .5, .5, W - 1, H - 1, '#0a1022');
      const at = i => G + i * (S + G);
      for (let i = 0; i < 16; i++) box(c, at(i % 4), at(i >> 2), S, S, '#ffffff12');
      if (move) { const p = clamp(move.t / SLIDE), e = 1 - (1 - p) ** 3; for (const m of [...move.moves].sort((a, b) => b.gone - a.gone)) tile(c, m.tile.v, lerp(at(m.tile.x), at(m.x), e), lerp(at(m.tile.y), at(m.y), e), 1); }
      else for (const t of tiles) tile(c, t.v, at(t.x), at(t.y), t.pop < 140 ? 1 + .12 * Math.sin(t.pop / 140 * Math.PI) : clamp(t.born / 110, .2));
    },
  };
};
