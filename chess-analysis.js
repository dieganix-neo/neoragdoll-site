// Game review maths: parsing games, running the engine over every position,
// and classifying each move (Brilliant, Great, Best, Excellent, Good, Book,
// Inaccuracy, Mistake, Miss, Blunder) with Lichess's open accuracy formula.

import { Chess } from '/vendor/chessjs.js?v=20261226032448';
import { winPct } from '/chess-engine.js?v=20261226032448';

export const CLASSES = [
  ['brilliant', 'Brilliant'], ['great', 'Great'], ['best', 'Best'], ['excellent', 'Excellent'], ['good', 'Good'],
  ['book', 'Book'], ['inaccuracy', 'Inaccuracy'], ['mistake', 'Mistake'], ['miss', 'Miss'], ['blunder', 'Blunder'],
];
export const CLASS_NAME = Object.fromEntries(CLASSES);
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

let openings = null;
export async function loadOpenings() {
  if (!openings) openings = fetch('/chess/openings.json').then(r => r.json()).catch(() => ({}));
  return openings;
}
const posKey = fen => fen.split(' ').slice(0, 2).join(' ');

// PGN -> { headers, startFen, plies: [{ san, uci, from, to, piece, captured, promotion, color, before, after, clock }] }
export function parseGame(pgn) {
  const chess = new Chess();
  chess.loadPgn(pgn.trim());
  const headers = chess.getHeaders();
  const comments = new Map(chess.getComments().map(c => [c.fen, c.comment]));
  const hist = chess.history({ verbose: true });
  if (!hist.length) throw new Error('That game has no moves.');
  const plies = hist.map(m => {
    const c = comments.get(m.after) || '';
    const clk = c.match(/\[%clk\s+([\d:.]+)\]/);
    return {
      san: m.san, uci: m.from + m.to + (m.promotion || ''), from: m.from, to: m.to, piece: m.piece,
      captured: m.captured, promotion: m.promotion, color: m.color, before: m.before, after: m.after,
      clock: clk ? clk[1].replace(/^0:(?=\d\d:)/, '').replace(/\.\d+$/, '') : null,
    };
  });
  return { headers, startFen: hist[0].before, plies };
}

// What the engine says about a position that may be game over.
export function terminal(fen) {
  const c = new Chess(fen);
  if (c.isCheckmate()) return { mate: c.turn() === 'w' ? -0.5 : 0.5, cp: null, pv: [], over: 'mate' };
  if (c.isDraw() || c.isStalemate()) return { cp: 0, mate: null, pv: [], over: 'draw' };
  return null;
}

export async function analyseGame(engine, game, { depth = 14, onProgress, signal } = {}) {
  const fens = [game.startFen, ...game.plies.map(p => p.after)];
  const evals = new Array(fens.length);
  let done = 0;
  // With an engine pool, every free engine takes the next position, so
  // several are analysed side by side at the same depth.
  const lanes = Math.max(1, engine.size || 1);
  let next = 0;
  const worker = async () => {
    while (next < fens.length) {
      if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
      const i = next++;
      const t = terminal(fens[i]);
      evals[i] = t ? [t] : await engine.analyse(fens[i], { depth, multipv: 2, fresh: true });
      done++;
      onProgress?.(done, fens.length, i);
    }
  };
  await Promise.all(Array.from({ length: lanes }, worker));
  if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
  return evals;
}

// Is the piece that just moved to `sq` en prise (attacked and either
// undefended or attacked by something cheaper)?
function hanging(fen, sq) {
  const c = new Chess(fen);
  const piece = c.get(sq);
  if (!piece) return false;
  const them = piece.color === 'w' ? 'b' : 'w';
  const attackers = c.attackers(sq, them);
  if (!attackers.length) return false;
  const defenders = c.attackers(sq, piece.color);
  const cheapest = Math.min(...attackers.map(s => VALUE[c.get(s).type] || 99));
  return !defenders.length || cheapest < VALUE[piece.type];
}

const moverWp = (line, color) => color === 'w' ? winPct(line) : 100 - winPct(line);
const moveAccuracy = loss => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));

function uciToSan(fen, uci) {
  try {
    const c = new Chess(fen);
    return c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
  } catch { return uci; }
}

export function pvToSan(fen, pv, max = 8) {
  const c = new Chess(fen);
  const out = [];
  for (const u of pv.slice(0, max)) {
    try { out.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; }
  }
  return out;
}

// Grades one move. `before` holds the engine's lines for the position it was
// played in, `after` its line for the position it led to, `prev` the graded
// move before it, and `op` the opening it belongs to, if any.
export function classifyMove(p, before, after, prev, op, ply = 0) {
  const [top, second] = before;
  const wpBefore = moverWp(top, p.color);
  const wpAfter = moverWp(after, p.color);
  const loss = Math.max(0, wpBefore - wpAfter);
  const bestUci = top.pv?.[0];
  const isBest = bestUci === p.uci || loss < 0.3;
  const wpSecond = second ? moverWp(second, p.color) : null;
  const m = {
    ...p, ply, loss, wpBefore, wpAfter, accuracy: moveAccuracy(loss),
    bestUci, bestSan: bestUci ? uciToSan(p.before, bestUci) : null, evalAfter: after, evalBefore: top,
    prev: prev ? { captured: prev.captured, to: prev.to } : null,
    second: second?.pv?.[0] ? { ...second, san: uciToSan(p.before, second.pv[0]), wp: wpSecond } : null,
  };
  if (op) { m.cls = 'book'; m.opening = op[1]; return m; }
  const legal = new Chess(p.before).moves().length;
  const sacValue = (VALUE[p.promotion || p.piece] || 0) - (VALUE[p.captured] || 0);
  const isSac = p.piece !== 'p' && p.piece !== 'k' && sacValue >= 2 && hanging(p.after, p.to);
  // Taking a piece that was simply left hanging is good, but nobody calls it great.
  const freebie = VALUE[p.captured] >= 3 && !hanging(p.after, p.to);
  const recapture = prev && prev.captured && prev.to === p.to;

  if (loss < 2 && isSac && wpAfter >= 50 && wpBefore < 97 && legal > 1) m.cls = 'brilliant';
  else if (isBest && legal > 1 && wpSecond != null && wpBefore - wpSecond >= 15 && wpBefore > 25 && wpBefore < 96 && !recapture && !freebie) m.cls = 'great';
  else if (isBest) m.cls = 'best';
  else if (prev && (prev.cls === 'mistake' || prev.cls === 'blunder') && loss >= 10 && wpAfter >= 100 - prev.wpBefore - 10) m.cls = 'miss';
  else if (loss <= 2) m.cls = 'excellent';
  else if (loss <= 5) m.cls = 'good';
  else if (loss <= 10) m.cls = 'inaccuracy';
  else if (loss <= 20) m.cls = 'mistake';
  else m.cls = 'blunder';
  return m;
}
// The opening a position belongs to: [code, name], or nothing.
export const openingOf = (book, fen) => book[posKey(fen)];

export async function classify(game, evals) {
  const book = await loadOpenings();
  let inBook = true;
  let opening = null;
  const moves = [];
  game.plies.forEach((p, i) => {
    const op = inBook ? openingOf(book, p.after) : null;
    if (op) opening = op; else inBook = false;
    moves.push(classifyMove(p, evals[i], evals[i + 1][0], moves[i - 1], op, i));
  });
  return { moves, opening, accuracy: { w: gameAccuracy(moves, 'w', evals), b: gameAccuracy(moves, 'b', evals) }, counts: counts(moves) };
}

// Lichess-style game accuracy: the mean of a volatility-weighted mean and a harmonic mean.
export function gameAccuracy(moves, color, evals) {
  const wps = evals.map(e => winPct(e[0]));
  const win = Math.max(2, Math.min(8, Math.floor(moves.length / 10)));
  const mine = moves.filter(m => m.color === color);
  if (!mine.length) return null;
  let wsum = 0, wtot = 0, hsum = 0;
  for (const m of mine) {
    const lo = Math.max(0, m.ply - win + 1), seg = wps.slice(lo, lo + win + 1);
    const mean = seg.reduce((a, b) => a + b, 0) / seg.length;
    const sd = Math.sqrt(seg.reduce((a, b) => a + (b - mean) ** 2, 0) / seg.length);
    const w = Math.max(0.5, Math.min(12, sd));
    wsum += m.accuracy * w; wtot += w;
    hsum += 1 / Math.max(m.accuracy, 1);
  }
  const weighted = wsum / wtot, harmonic = mine.length / hsum;
  return Math.round(((weighted + harmonic) / 2) * 10) / 10;
}

function counts(moves) {
  const out = {};
  for (const [k] of CLASSES) out[k] = { w: 0, b: 0 };
  for (const m of moves) out[m.cls][m.color]++;
  return out;
}

// One-line coach comment for a move.
export function describe(m) {
  const name = CLASS_NAME[m.cls];
  const e = m.evalAfter;
  const mover = m.color;
  const mateAgainst = e.mate != null && e.over !== 'mate' && ((mover === 'w' && e.mate < 0) || (mover === 'b' && e.mate > 0));
  const mateFor = e.mate != null && e.over !== 'mate' && !mateAgainst;
  if (e.over === 'mate') return `${m.san} is checkmate.`;
  switch (m.cls) {
    case 'book': return `${m.san} is a book move.`;
    case 'brilliant': return `${m.san} is brilliant! A great sacrifice.`;
    case 'great': return `${m.san} is a great move. It was the only good one.`;
    case 'best': return mateFor ? `${m.san} is best. Mate in ${Math.abs(e.mate)} is coming.` : `${m.san} is the best move.`;
    case 'miss': return `${m.san} is a miss. There was a chance to punish the last mistake.`;
    default: {
      let s = `${m.san} is ${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name.toLowerCase()}${['excellent', 'good'].includes(m.cls) ? ' move' : ''}.`;
      if (mateAgainst && ['inaccuracy', 'mistake', 'blunder'].includes(m.cls)) s += ` It allows mate in ${Math.abs(e.mate)}.`;
      return s;
    }
  }
}
