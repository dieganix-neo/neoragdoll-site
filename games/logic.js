// The rules of the games, without any drawing, so they can be tested (games.test.mjs).
export const shuffle = (list, rand = Math.random) => {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
};
export const STEP = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

// ---------- 2048 ----------
// tiles: [{ x, y, v }]. Gives back where every tile goes, what it made, and the points.
export function slide(tiles, dir) {
  const [dx, dy] = STEP[dir], along = dx ? 'x' : 'y', across = dx ? 'y' : 'x', back = dx + dy > 0;
  let gained = 0, moved = false;
  const moves = [], made = [];
  for (let line = 0; line < 4; line++) {
    const row = tiles.filter(t => t[across] === line).sort((a, b) => back ? b[along] - a[along] : a[along] - b[along]);
    let place = 0, last = null;
    for (const t of row) {
      const join = last && last.v === t.v && !last.joined;
      const at = join ? place - 1 : place++, spot = back ? 3 - at : at;
      if (spot !== t[along]) moved = true;
      moves.push({ tile: t, [along]: spot, [across]: line, gone: false });
      if (join) {
        moves[moves.length - 1].gone = moves[moves.length - 2].gone = true;
        made.push({ [along]: spot, [across]: line, v: t.v * 2 });
        gained += t.v * 2; last.joined = true; moved = true;
      } else last = { v: t.v };
    }
  }
  return { moves, made, gained, moved };
}
export const stuck = tiles => tiles.length === 16 && !Object.keys(STEP).some(d => slide(tiles, d).moved);

// ---------- Minesweeper ----------
export const LEVELS = { easy: [9, 9, 10], medium: [16, 16, 40], hard: [30, 16, 99] };
export function around(i, w, h) {
  const x = i % w, y = Math.floor(i / w), list = [];
  for (let b = Math.max(0, y - 1); b <= Math.min(h - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(w - 1, x + 1); a++) if (a !== x || b !== y) list.push(b * w + a);
  return list;
}
// -1 is a mine, anything else counts the mines beside it. Nothing beside the first tap is a mine.
export function field(w, h, mines, first, rand) {
  const keep = new Set([first, ...around(first, w, h)]), cells = Array(w * h).fill(0);
  const spots = shuffle([...cells.keys()].filter(i => !keep.has(i)), rand).slice(0, mines);
  for (const i of spots) cells[i] = -1;
  for (const i of spots) for (const n of around(i, w, h)) if (cells[n] >= 0) cells[n]++;
  return cells;
}
// Everything that opens with one tap: a cell, and when it has no mines beside it, all that touches it.
export function opens(cells, w, h, i, shut) {
  const out = [], seen = new Set([i]), todo = [i];
  while (todo.length) {
    const at = todo.shift();
    out.push(at);
    if (cells[at] === 0) for (const n of around(at, w, h)) if (!seen.has(n) && shut(n)) { seen.add(n); todo.push(n); }
  }
  return out;
}

// ---------- Blocks ----------
// Each piece as the cells of its box, turned with the usual wall kicks.
export const PIECES = {
  I: [4, [[0, 1], [1, 1], [2, 1], [3, 1]]], O: [2, [[0, 0], [1, 0], [0, 1], [1, 1]]], T: [3, [[1, 0], [0, 1], [1, 1], [2, 1]]],
  S: [3, [[1, 0], [2, 0], [0, 1], [1, 1]]], Z: [3, [[0, 0], [1, 0], [1, 1], [2, 1]]], J: [3, [[0, 0], [0, 1], [1, 1], [2, 1]]], L: [3, [[2, 0], [0, 1], [1, 1], [2, 1]]],
};
export const cellsOf = ({ type, turn, x, y }) => {
  const [n, cells] = PIECES[type];
  return cells.map(([a, b]) => { for (let i = 0; i < turn; i++) [a, b] = [n - 1 - b, a]; return [x + a, y + b]; });
};
export const COLS = 10, ROWS = 20;
export const fits = (well, piece) => cellsOf(piece).every(([x, y]) => x >= 0 && x < COLS && y < ROWS && (y < 0 || !well[y][x]));
// Kicks to try for a turn from one side to the next clockwise (y grows downwards). Turning back uses them negated.
const KICKS = [[[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]], [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]], [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]], [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]]];
const KICKS_I = [[[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]], [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]], [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]], [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]]];
export function turned(well, piece, way) {
  const turn = (piece.turn + way + 4) % 4, table = piece.type === 'I' ? KICKS_I : KICKS;
  if (piece.type === 'O') return piece;
  for (const [dx, dy] of table[way > 0 ? piece.turn : turn]) {
    const next = { ...piece, turn, x: piece.x + dx * way, y: piece.y + dy * way };
    if (fits(well, next)) return next;
  }
}
export const fullRows = well => well.flatMap((row, y) => row.every(Boolean) ? [y] : []);
export const emptyWell = () => Array.from({ length: ROWS }, () => Array(COLS).fill(''));

// ---------- Deep Miner ----------
// One row of ground at a time. '' is air. hits: how many digs it takes, points: what it is worth.
export const WIDE = 9;
export const GROUND = {
  grass: { hits: 1 }, dirt: { hits: 1 }, stone: { hits: 2 }, deep: { hits: 3 },
  coal: { hits: 2, points: 3 }, iron: { hits: 2, points: 6 }, gold: { hits: 2, points: 12 }, diamond: { hits: 3, points: 30 }, emerald: { hits: 3, points: 50 },
  creeper: { hits: 2, points: 10 }, lava: { never: true }, obsidian: { never: true },
};
const solid = b => GROUND[b]?.never;
export function groundRow(y, above, rand = Math.random) {
  if (y < 0) return Array(WIDE).fill('');
  if (y === 0) return Array(WIDE).fill('grass');
  const chance = (p) => rand() < p, deep = Math.min(1, y / 150);
  const row = Array.from({ length: WIDE }, () => {
    if (y < 4) return 'dirt';
    if (y > 8) {
      if (chance(.03 + .05 * deep)) return 'lava';
      if (chance(.02 + .07 * deep)) return 'obsidian';
      if (chance(.012 + .025 * deep)) return 'creeper';
      if (chance(.05)) return '';
    }
    if (chance(.05)) return 'coal';
    if (y > 6 && chance(.045)) return 'iron';
    if (y > 20 && chance(.03)) return 'gold';
    if (y > 35 && chance(.012 + .014 * deep)) return 'diamond';
    if (y > 60 && chance(.007)) return 'emerald';
    if (y < 14) return chance(.6) ? 'dirt' : 'stone';
    return y > 70 && chance((y - 70) / 60) ? 'deep' : chance(.16) ? 'dirt' : 'stone';
  });
  // There is always a way on: under every stretch of the row above that you can walk along, one block can be dug.
  let run = [];
  for (let x = 0; x <= WIDE; x++) {
    if (x < WIDE && !solid(above[x])) { run.push(x); continue; }
    if (run.length && run.every(i => solid(row[i]))) row[run[Math.floor(rand() * run.length)]] = 'dirt';
    run = [];
  }
  return row;
}
