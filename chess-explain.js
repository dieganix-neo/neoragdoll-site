// The chess coach: says in plain words why a move was good or bad and why
// another move was stronger. It reads the engine's lines for what they win or
// lose, then looks at the board for the reason: loose pieces, forks, pins,
// mates, king safety, development and so on.

import { Chess } from '/vendor/chessjs.js?v=20261226032448';

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const FILES = 'abcdefgh';
const other = c => (c === 'w' ? 'b' : 'w');
const cap = s => s[0].toUpperCase() + s.slice(1);
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);

// ---- A small board of its own, for questions chess.js can't answer ----------
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], LINE = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const JUMP = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const xy = sq => [FILES.indexOf(sq[0]), +sq[1] - 1];
const at = (x, y) => (x < 0 || y < 0 || x > 7 || y > 7 ? null : FILES[x] + (y + 1));
const dirs = t => t === 'b' ? DIAG : t === 'r' ? LINE : t === 'q' ? [...DIAG, ...LINE] : null;

function grid(fen) {
  const g = new Map();
  fen.split(' ')[0].split('/').forEach((row, r) => {
    let f = 0;
    for (const ch of row) {
      if (ch >= '1' && ch <= '8') { f += +ch; continue; }
      const type = ch.toLowerCase();
      g.set(FILES[f++] + (8 - r), { type, color: ch === type ? 'b' : 'w' });
    }
  });
  return g;
}
// Squares a piece attacks (its own pieces included, as those are defended).
function attacks(g, sq) {
  const p = g.get(sq), [x, y] = xy(sq), out = [];
  const add = (dx, dy) => { const s = at(x + dx, y + dy); if (s) out.push(s); };
  if (p.type === 'p') { const d = p.color === 'w' ? 1 : -1; add(-1, d); add(1, d); }
  else if (p.type === 'n') for (const [a, b] of JUMP) add(a, b);
  else if (p.type === 'k') for (const [a, b] of [...DIAG, ...LINE]) add(a, b);
  else for (const [dx, dy] of dirs(p.type)) for (let i = 1, s; (s = at(x + dx * i, y + dy * i)); i++) { out.push(s); if (g.has(s)) break; }
  return out;
}
const attackers = (g, sq, color) => [...g].filter(([s, p]) => p.color === color && s !== sq && attacks(g, s).includes(sq)).map(([s]) => s);
function inCheck(g, color) {
  for (const [s, p] of g) if (p.type === 'k' && p.color === color) return attackers(g, s, other(color)).length > 0;
  return false;
}
// Material `by` wins by starting captures on `sq` (0 when it isn't worth it).
function see(g, sq, by) {
  const t = g.get(sq);
  if (!t || t.type === 'k') return 0;
  for (const s of attackers(g, sq, by).sort((a, b) => VAL[g.get(a).type] - VAL[g.get(b).type])) {
    const n = new Map(g);
    n.set(sq, n.get(s)); n.delete(s);
    if (inCheck(n, by)) continue;   // pinned, or a king walking into check
    return Math.max(0, VAL[t.type] - see(n, sq, other(by)));
  }
  return 0;
}
const balance = (g, color) => [...g.values()].reduce((n, p) => n + (p.type === 'k' ? 0 : p.color === color ? VAL[p.type] : -VAL[p.type]), 0);
const officers = g => [...g.values()].filter(p => 'nbrq'.includes(p.type)).length;

function play(fen, uci) {
  try {
    const c = new Chess(fen);
    const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return { ...m, after: c.fen(), check: c.inCheck(), mate: c.isCheckmate() };
  } catch { return null; }
}
function walk(fen, pv, max = 10) {
  const out = [];
  for (const u of pv.slice(0, max)) {
    const m = play(out.at(-1)?.after || fen, u);
    if (!m) break;
    out.push(m);
  }
  return out;
}

// What a line wins or loses for `color`, counted only where the captures stop.
function settle(fen, pv, color) {
  const line = walk(fen, pv);
  let net = 0;
  const won = [], lost = [];
  let best = { net: 0, won: [], lost: [], plies: 0 };
  line.forEach((m, i) => {
    const mine = m.color === color;
    if (m.captured) { (mine ? won : lost).push(m.captured); net += (mine ? 1 : -1) * VAL[m.captured]; }
    if (m.promotion) { (mine ? won : lost).push('+' + m.promotion); net += (mine ? 1 : -1) * (VAL[m.promotion] - 1); }
    const next = line[i + 1];
    const quiet = !m.check && !next?.captured && !next?.promotion && (!m.captured || see(grid(m.after), m.to, other(m.color)) === 0);
    if (quiet && (net !== best.net || !best.plies)) best = { net, won: [...won], lost: [...lost], plies: i + 1 };
  });
  best.sans = line.slice(0, best.plies).map(m => m.san);
  return best;
}
// "a rook for a bishop", after cancelling the even trades.
function trade(gave, got) {
  gave = [...gave]; got = [...got];
  const cancel = same => { for (const x of [...gave]) { const i = got.findIndex(y => same(x, y)); if (i >= 0) { got.splice(i, 1); gave.splice(gave.indexOf(x), 1); } } };
  cancel((x, y) => x === y);
  cancel((x, y) => 'nb'.includes(x) && 'nb'.includes(y));
  const words = a => list(['+q', '+r', '+b', '+n', 'q', 'r', 'b', 'n', 'p'].map(t => [t, a.filter(x => x === t).length]).filter(([, n]) => n)
    .map(([t, n]) => t[0] === '+' ? `a new ${NAME[t[1]]}` : n === 1 ? 'a ' + NAME[t] : `${['', '', 'two', 'three', 'four'][n] || n} ${NAME[t]}s`));
  if (!gave.length) return '';
  return words(gave) + (got.length ? ' for ' + words(got) : '');
}

// Rays from a slider: the first piece it hits and the one behind it.
function rays(g, sq) {
  const p = g.get(sq), d = p && dirs(p.type), out = [];
  if (!d) return out;
  const [x, y] = xy(sq);
  for (const [dx, dy] of d) {
    const hit = [];
    for (let i = 1, s; (s = at(x + dx * i, y + dy * i)) && hit.length < 2; i++) if (g.has(s)) hit.push(s);
    if (hit.length) out.push(hit);
  }
  return out;
}
const pawnsOn = (g, file, color) => [...g].filter(([s, p]) => p.type === 'p' && p.color === color && s[0] === file);
function passed(g, sq) {
  const { color } = g.get(sq), [x, y] = xy(sq), d = color === 'w' ? 1 : -1;
  return ![...g].some(([s, p]) => p.type === 'p' && p.color !== color && Math.abs(xy(s)[0] - x) <= 1 && (xy(s)[1] - y) * d > 0);
}
const relRank = (sq, color) => color === 'w' ? +sq[1] : 9 - +sq[1];
const moveNo = fen => +fen.split(' ')[5] || 1;
const mateFor = (line, color) => line?.mate != null && line.over !== 'mate' && (line.mate > 0) === (color === 'w') ? Math.abs(line.mate) : 0;

// Would the side NOT to move have mate in one if it could play now?
function mateThreat(fen) {
  const f = fen.split(' ');
  f[1] = other(f[1]); f[3] = '-';
  if (inCheck(grid(fen), other(f[1]))) return null;
  try { return new Chess(f.join(' ')).moves().find(s => s.endsWith('#')) || null; } catch { return null; }
}

// ---- What a move does, strongest point first -------------------------------
// Each idea is a phrase that follows the move's name: "Nc7+ forks the king and the rook".
function ideas(fen, uci, line, prev) {
  const m = play(fen, uci);
  if (!m) return [];
  const out = [], add = (w, k, text) => out.push({ w, k, text });
  const us = m.color, them = other(us), g0 = grid(fen), g1 = grid(m.after), to = m.to;
  const type = m.promotion || m.piece, safe = see(g1, to, them) === 0;
  const early = moveNo(fen) <= 12 && officers(g0) >= 10;
  let gain = line?.pv ? settle(fen, line.pv[0] === uci ? line.pv : [uci, ...line.pv], us) : { net: 0, won: [], lost: [], plies: 0 };
  const the = s => `the ${NAME[g1.get(s).type]} on ${s}`;
  // Only claim a material win the engine's score agrees with.
  if (gain.net >= 2 && line?.mate == null && line?.cp != null && (us === 'w' ? line.cp : -line.cp) < (balance(g0, us) + gain.net / 2) * 100) gain = { net: 0, won: [], lost: [], plies: 0 };

  if (m.mate) { add(100, 'mate', 'is checkmate'); return out; }
  const n = mateFor(line, us);
  if (n) add(95, 'mate', n === 1 ? 'sets up checkmate next move' : `forces checkmate in ${n}`);
  if (m.promotion) add(80, 'promote', `turns the pawn into a ${NAME[m.promotion]}`);

  // Captures
  const back = prev && prev.captured && prev.to === to && m.captured;
  const even = m.captured && VAL[m.captured] - see(g1, to, them);   // what the capture wins on this square alone
  const down = balance(g0, us) < 0 ? 'back ' : '';
  if (back && VAL[m.captured] === VAL[prev.captured]) add(60, 'recapture', `takes back on ${to}, so the trade is even`);
  else if (back && VAL[m.captured] > VAL[prev.captured]) add(73, 'win', even + VAL[prev.captured] * -1 >= 1 && gain.net >= 2 ? `takes the ${NAME[m.captured]}, which only cost a ${NAME[prev.captured]}` : `takes the ${NAME[m.captured]} that was offered`);
  else if (back) add(60, 'recapture', `takes back on ${to}, which gets a ${NAME[m.captured]} in return for the ${NAME[prev.captured]}`);
  else if (m.captured && gain.net >= 1 && (even >= 1 || gain.net >= 2) && trade(gain.won, gain.lost)) {
    if (!attackers(g1, to, them).length) add(75, 'win', down ? `wins back a ${NAME[m.captured]}` : `takes a free ${NAME[m.captured]} that nothing was protecting`);
    else add(74, 'win', `wins ${down}${trade(gain.won, gain.lost)}`);
  } else if (m.captured && even === 0 && gain.net >= 0) add(35, 'swap', m.captured === m.piece ? `swaps ${NAME[m.piece]}s` : `swaps the ${NAME[m.piece]} for the ${NAME[m.captured]}`);
  else if (!m.captured && gain.net >= 2 && !n && trade(gain.won, gain.lost)) add(58, 'win', `wins ${trade(gain.won, gain.lost)} by force`);
  if (m.captured && !back && gain.net === 0 && balance(g0, us) >= 3 && 'nbrq'.includes(m.captured)) add(40, 'simplify', 'trades pieces while ahead, which makes the win simpler');

  // Double attacks and lines
  const worth = s => { const p = g1.get(s); return p && p.color === them && p.type !== 'p' && (p.type === 'k' || see(g1, s, us) > 0); };
  const targets = attacks(g1, to).filter(worth).sort((a, b) => VAL[g1.get(b).type] - VAL[g1.get(a).type]);
  if (safe && targets.length >= 2) {
    const names = targets.slice(0, 3).map(s => NAME[g1.get(s).type]);
    add(70, 'fork', `forks ${list([...new Set(names)].map(x => names.filter(y => y === x).length > 1 ? `both ${x}s` : 'the ' + x))}`);
  }
  const was = new Map(g0).set(m.from, g0.get(m.from));
  const oldPins = new Set(rays(was, m.from).map(h => h.join()));
  if (safe) for (const [a, b] of rays(g1, to)) {
    const A = g1.get(a), B = b && g1.get(b);
    if (!B || A.color !== them || B.color !== them || oldPins.has([a, b].join())) continue;
    if (A.type !== 'p' && A.type !== 'k' && (B.type === 'k' || (B.type === 'q' && VAL[A.type] < 9 && type !== 'q'))) add(B.type === 'k' ? 62 : 56, 'pin', `pins ${the(a)} to the ${NAME[B.type]}, so it can't safely move`);
    else if ((A.type === 'k' || (A.type === 'q' && type !== 'q')) && 'rqbn'.includes(B.type) && see(new Map([...g1].filter(([s]) => s !== a)), b, us) > 0) add(68, 'skewer', `skewers the ${NAME[A.type]}: when it moves, the ${NAME[B.type]} behind it falls`);
  }
  for (const [s, p] of g1) {
    if (p.color !== us || s === to || !dirs(p.type) || g0.get(s) === undefined) continue;
    for (const t of attacks(g1, s)) {
      const T = g1.get(t);
      if (!T || T.color !== them || attacks(g0, s).includes(t)) continue;
      if (T.type === 'k') add(66, 'discover', `opens a discovered check from the ${NAME[p.type]}`);
      else if (T.type !== 'p' && see(g1, t, us) > 0 && !see(g0, t, us)) add(64, 'discover', `opens up the ${NAME[p.type]}'s line to ${the(t)}`);
    }
  }
  if (safe && targets.length === 1 && g1.get(targets[0]).type !== 'k') {
    const t = targets[0], T = g1.get(t);
    const exits = m.check ? [''] : new Chess(m.after).moves({ square: t, verbose: true }).filter(x => {
      const g = grid(x.after);
      return see(g, x.to, us) - (x.captured ? VAL[x.captured] : 0) <= 0;
    });
    if (!exits.length && gain.net >= 2) add(69, 'trap', `traps ${the(t)}: it has no safe square to go to`);
    else add(50, 'attack', `attacks ${the(t)}`);
  }

  // Looking after your own pieces
  const loose = [...g0].filter(([s, p]) => p.color === us && p.type !== 'k' && see(g0, s, them) > 0).sort((a, b) => VAL[b[1].type] - VAL[a[1].type]);
  if (!m.check) for (const [s, p] of loose) {
    if (s === m.from) { if (safe && !m.captured) { add(57, 'save', `moves the ${NAME[p.type]} out of danger`); break; } }
    else if (see(g1, s, them) === 0 && g1.has(s)) { add(p.type === 'p' ? 45 : 57, 'save', attackers(g1, s, them).length ? `protects the ${NAME[p.type]} on ${s}, which was under attack` : `ends the attack on the ${NAME[p.type]} on ${s}`); break; }
  }
  const threat = mateThreat(fen);
  if (threat) { const t2 = new Chess(m.after).moves().some(s => s.endsWith('#')); if (!t2) add(76, 'stop', `stops the threat of ${threat.replace('#', '')} checkmate`); }

  // Position
  if (/^O-O/.test(m.san)) add(48, 'castle', 'tucks the king away safely and brings the rook towards the middle');
  if (early && 'nb'.includes(m.piece) && relRank(m.from, us) === 1 && relRank(to, us) > 1) {
    const mid = attacks(g1, to).filter(s => ['d4', 'e4', 'd5', 'e5'].includes(s));
    add(38, 'develop', `brings the ${NAME[m.piece]} into the game${mid.length ? ' and watches the centre' : ''}`);
  }
  if (early && m.piece === 'p' && !m.captured && ['d4', 'e4', 'd5', 'e5'].includes(to)) add(39, 'centre', 'fights for the centre and makes room for the pieces behind it');
  if (m.piece === 'n' && relRank(to, us) >= 4 && relRank(to, us) <= 6 && attackers(g1, to, us).some(s => g1.get(s).type === 'p')) {
    const [x, y] = xy(to), d = us === 'w' ? 1 : -1;
    if (![...g1].some(([s, p]) => p.type === 'p' && p.color === them && Math.abs(xy(s)[0] - x) === 1 && (xy(s)[1] - y) * d > 0)) add(44, 'outpost', `plants the knight on ${to}, where no pawn can chase it away`);
  }
  if (m.piece === 'r' && m.from[0] !== to[0] && !pawnsOn(g1, to[0], us).length) add(42, 'file', `puts the rook on the ${pawnsOn(g1, to[0], them).length ? 'half-open' : 'open'} ${to[0]}-file`);
  if ('rq'.includes(m.piece) && relRank(to, us) === 7 && relRank(m.from, us) !== 7 && safe && [...g1].some(([s, p]) => p.type === 'p' && p.color === them && relRank(s, us) === 7)) add(43, 'seventh', `gets the ${NAME[m.piece]} in behind the pawns`);
  if (m.piece === 'p' && !m.promotion && passed(g1, to) && relRank(to, us) >= 5) add(46, 'passed', 'pushes a passed pawn closer to becoming a queen');
  if (m.piece === 'k' && officers(g0) <= 4 && !/^O-O/.test(m.san)) {
    const mid = s => { const [x, y] = xy(s); return Math.max(Math.abs(x - 3.5), Math.abs(y - 3.5)); };
    if (mid(to) < mid(m.from)) add(41, 'king', 'brings the king into play, which matters with so few pieces left');
  }
  if (m.check && !out.some(o => o.w > 55)) add(30, 'check', 'gives check');
  out.sort((a, b) => b.w - a.w);
  // One point per kind, and don't say "attacks" after a stronger tactic.
  const seen = new Set();
  return out.filter(o => !seen.has(o.k) && seen.add(o.k) && !(o.k === 'attack' && seen.has('win')) && !(o.k === 'win' && seen.has('trap')));
}

const phrase = ids => ids.slice(0, 2).map(i => i.text).join(', and it ');

// ---- Habits worth pointing out when a move isn't a blunder of material ------
function habits(m, who) {
  const out = [], us = m.color, g0 = grid(m.before), g1 = grid(m.after);
  const early = moveNo(m.before) <= 12 && officers(g0) >= 10;
  const rights = f => (f.split(' ')[2].match(us === 'w' ? /[KQ]/g : /[kq]/g) || []).length;
  const queens = [...g0.values()].filter(p => p.type === 'q').length === 2;
  if (m.piece === 'k' && rights(m.before) && !/^O-O/.test(m.san) && queens) out.push(`Moving the king gives up castling, so it stays stuck in the middle where it can be attacked.`);
  const king = [...g1].find(([, p]) => p.type === 'k' && p.color === us)[0];
  if (m.piece === 'p' && queens && relRank(king, us) === 1 && !'de'.includes(king[0]) && Math.abs(xy(king)[0] - xy(m.from)[0]) <= 1 && relRank(m.from, us) === 2) out.push(`Pushing the ${m.from[0]}-pawn loosens the cover in front of ${who.poss(us)} own king.`);
  const home = [...g0].filter(([s, p]) => p.color === us && 'nb'.includes(p.type) && relRank(s, us) === 1).length;
  if (early && m.piece === 'q' && home >= 3 && !m.captured) out.push(`The queen is out early. ${cap(who.name(other(us)))} can gain time by attacking it while bringing pieces out.`);
  if (early && 'nb'.includes(m.piece) && relRank(m.from, us) > 1 && !m.captured && home >= 2 && !see(g0, m.from, other(us))) out.push(`It moves the same ${NAME[m.piece]} again while ${home} other pieces are still waiting at home.`);
  else if (m.piece === 'n' && 'ah'.includes(m.to[0]) && !m.captured && officers(g0) > 4) out.push('A knight on the edge of the board reaches far fewer squares.');
  const reach = attacks(g0, m.from).length, now = g1.has(m.to) ? attacks(g1, m.to).length : 0;
  if (m.bestSan?.startsWith('O-O')) out.push(`${cap(who.poss(us))} king is still in the middle, and castling was more important here.`);
  if (m.captured && 'nbrq'.includes(m.captured) && balance(g0, us) <= -2) out.push('It trades pieces while behind, which makes life easier for the side that is ahead.');
  if (!m.captured && 'nbrq'.includes(m.piece) && now <= reach - 3) out.push(`The ${NAME[m.piece]} is less active on ${m.to}: it covers ${now} squares there instead of ${reach}.`);
  if (m.piece === 'p' && m.captured && pawnsOn(g1, m.to[0], us).length > 1) out.push(`It leaves doubled pawns on the ${m.to[0]}-file, which are harder to defend.`);
  return out;
}

const standing = wp => wp >= 90 ? 'winning' : wp >= 72 ? 'clearly better' : wp >= 58 ? 'a bit better' : wp > 42 ? 'about equal' : wp > 28 ? 'a bit worse' : wp > 10 ? 'clearly worse' : 'losing';

// `m` is a move from classifyMove(). `names` says how to talk about each side:
// { you: 'w' | 'b' | null, w: 'White', b: 'Stockfish' }.
export function explain(m, names = {}) {
  const who = {
    name: c => names.you === c ? 'you' : names[c] || (c === 'w' ? 'White' : 'Black'),
    poss: c => names.you === c ? 'your' : `${names[c] || (c === 'w' ? 'White' : 'Black')}'s`,
    verb: (c, a, b) => names.you === c ? a : b,
  };
  const us = m.color, them = other(us), U = who.name(us), T = who.name(them);
  const pct = v => Math.round(v) + '%';
  const why = [];
  const best = m.evalBefore, after = m.evalAfter;
  const bad = ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(m.cls);
  const own = ideas(m.before, m.uci, after.over ? { ...after, pv: [m.uci] } : { ...after, pv: [m.uci, ...(after.pv || [])] }, m.prev);
  const played = settle(m.before, [m.uci, ...(after.pv || [])], us);
  const ideal = settle(m.before, best.pv || [], us);
  // Don't blame a lost piece on a move the engine barely minds.
  if (best.cp != null && after.cp != null && Math.abs(best.cp - after.cp) < (ideal.net - played.net) * 35) { played.net = 0; ideal.net = 0; }
  const swing = `${cap(who.poss(us))} winning chances ${m.wpAfter < m.wpBefore ? 'drop' : 'go'} from ${pct(m.wpBefore)} to ${pct(m.wpAfter)}`;

  if (after.over === 'mate') why.push('The king is attacked and has no way out. Game over.');
  else if (bad) {
    const reply = after.pv?.[0] ? play(m.after, after.pv[0]) : null;
    const theirs = reply ? ideas(m.after, after.pv[0], after, m).filter(i => !['save', 'recapture', 'swap'].includes(i.k)) : [];
    const offered = reply && !reply.mate && see(grid(reply.after), reply.to, us) - (reply.captured ? VAL[reply.captured] : 0) >= 2;
    const mated = mateFor(after, them), hadMate = mateFor(best, us);
    const g0 = grid(m.before), g1 = grid(m.after);
    if (after.over === 'draw') why.push(`This ends the game in a draw, when ${U} ${who.verb(us, 'were', 'was')} ${standing(m.wpBefore)}.`);
    if (mated && reply) why.push(reply.mate ? `It allows ${reply.san}, which is checkmate.` : `It lets ${T} force checkmate in ${mated}, starting with ${reply.san}.`);
    else if (hadMate && !mateFor(after, us)) why.push(`${cap(U)} had a forced checkmate in ${hadMate}, starting with ${m.bestSan}, and this lets it slip.`);
    else if (reply && played.net <= -1 && played.net < ideal.net) {
      const s = reply.to, p = g1.get(s), hit = reply.captured && p ? NAME[p.type] : '';
      if (hit && see(g1, s, them) > 0) {
        const alone = !attackers(g1, s, us).length;
        const by = NAME[reply.piece];
        if (s === m.to && see(g1, s, them) - (m.captured ? VAL[m.captured] : 0) < 1) why.push(`The strongest reply is ${reply.san}.`);
        else if (s === m.to) why.push(m.captured
          ? `The ${NAME[m.captured]} was protected, so ${reply.san} takes the ${hit} back and ${T} ${who.verb(them, 'come', 'comes')} out ahead.`
          : alone ? `It puts the ${hit} on ${s}, where ${T} can just take it. Nothing is protecting it.` : `It puts the ${hit} on ${s}, where a ${by} can take it. ${VAL[reply.piece] < VAL[p.type] ? `Losing a ${hit} for a ${by} is a bad trade.` : 'It is attacked more times than it is protected.'}`);
        else if (see(g0, s, them) > 0) why.push(`${cap(who.poss(us))} ${hit} on ${s} was already under attack, and this move does nothing about it.`);
        else if (attacks(g0, m.from).includes(s) && !attacks(g1, m.to).includes(s)) why.push(`The ${NAME[m.piece]} was protecting the ${hit} on ${s}. Now that it has moved, ${reply.san} wins it.`);
        else why.push(`It leaves ${who.poss(us)} ${hit} on ${s} open to ${reply.san}.`);
      } else if (theirs[0] && theirs[0].w >= 50 && theirs[0].k !== 'win') why.push(`It allows ${reply.san}, which ${theirs[0].text}.`);
      else why.push(offered ? `It runs into ${reply.san}, a strong sacrifice.` : `The strongest reply is ${reply.san}.`);
      const cost = trade(played.lost, played.won);
      if (cost) why.push(`${cap(U)} ${who.verb(us, 'end', 'ends')} up losing ${cost}${played.sans.length > 2 ? ` after ${played.sans.slice(1, 7).join(' ')}` : ''}.`);
    } else if (ideal.net >= 1 && ideal.net > played.net && trade(ideal.won, ideal.lost)) {
      why.push(`It misses a chance to win ${trade(ideal.won, ideal.lost)} with ${m.bestSan}.`);
      if (theirs[0]?.w >= 45) why.push(`Instead ${T} ${who.verb(them, 'get', 'gets')} ${reply.san}, which ${theirs[0].text}.`);
    } else {
      why.push(...habits(m, who).slice(0, 1));
      if (offered) why.push(`It runs into ${reply.san}, a strong sacrifice.`);
      else if (theirs[0]?.w >= 40 && theirs[0].k !== 'castle') why.push(`It lets ${T} play ${reply.san}, which ${theirs[0].text}.`);
      else if (!why.length && theirs[0]) why.push(`It gives ${T} time for ${reply.san}, which ${theirs[0].text}.`);
      else if (!why.length) why.push('Nothing is lost right away, but there was something more useful to do.');
    }
    if (!mated || m.wpBefore > 10) why.push(`${swing}${standing(m.wpBefore) !== standing(m.wpAfter) ? `, from ${standing(m.wpBefore)} to ${standing(m.wpAfter)}` : ''}.`);
  } else if (m.cls === 'brilliant') {
    const piece = NAME[m.promotion || m.piece];
    why.push(`It gives up the ${piece} on purpose${m.captured && m.captured !== 'p' ? ` for a ${NAME[m.captured]}` : m.captured ? ' for a pawn' : ''}, and it works.`);
    const a = m.accept;
    if (a?.line) {
      const mate = mateFor(a.line, us), net = settle(m.after, [a.uci, ...(a.line?.pv || [])], us), reply = a.line?.pv?.[0] && play(a.fen, a.line.pv[0]);
      const ix = reply ? ideas(a.fen, a.line.pv[0], a.line, null) : [];
      if (reply?.mate) why.push(`If ${T} ${who.verb(them, 'take', 'takes')} with ${a.san}, ${reply.san} is checkmate.`);
      else if (mate && reply) why.push(`If ${T} ${who.verb(them, 'take', 'takes')} with ${a.san}, ${reply.san} forces checkmate in ${mate}.`);
      else if (reply && ix[0]?.w >= 50 && !['win', 'recapture', 'save'].includes(ix[0].k)) why.push(`If ${T} ${who.verb(them, 'take', 'takes')} with ${a.san}, then ${reply.san} ${ix[0].text}.`);
      else if (reply && net.net + (m.captured ? VAL[m.captured] : 0) >= 0 && net.net > -VAL[m.piece]) why.push(`If ${T} ${who.verb(them, 'take', 'takes')} with ${a.san}, ${U} ${who.verb(us, 'win', 'wins')} the material back starting with ${reply.san}.`);
      else if (reply) why.push(`If ${T} ${who.verb(them, 'take', 'takes')} with ${a.san}, ${U} ${who.verb(us, 'answer', 'answers')} with ${reply.san} and ${who.verb(us, 'stay', 'stays')} on top.`);
    }
    const extra = own.filter(i => i.w >= 60 && !['win', 'recapture'].includes(i.k));
    if (extra.length) why.push(`It also ${extra[0].text}.`);
    why.push(`${cap(U)} ${who.verb(us, 'are', 'is')} ${standing(m.wpAfter)} after it, with ${pct(m.wpAfter)} winning chances.`);
  } else if (m.cls === 'great') {
    if (own.length) why.push(`It ${phrase(own)}.`);
    const s = m.second;
    if (s) {
      const net = settle(m.before, s.pv, us), cost = net.net < played.net && net.net < 0 ? trade(net.lost, net.won) : '';
      const lose = mateFor(s, them);
      why.push(`The next best, ${s.san}, ${lose ? `gets checkmated in ${lose}` : cost ? `loses ${cost}` : 'is much weaker'} and leaves ${pct(s.wp)} winning chances instead of ${pct(m.wpAfter)}.`);
    }
  } else {
    if (m.cls === 'book' && m.opening) why.push(`This is a known opening: ${m.opening}.`);
    if (mateFor(after, them)) why.push('Checkmate can no longer be stopped, but this holds out the longest.');
    else if (own.length) why.push(`It ${phrase(own)}.`);
    else if (m.cls !== 'book') {
      const g = grid(m.after), tidy = ![...g].some(([x, p]) => p.color === us && see(g, x, them) > 0);
      why.push(m.wpAfter <= 28 ? `It holds on as well as possible in a ${m.wpAfter > 10 ? 'difficult' : 'losing'} position.`
        : `${tidy ? 'It leaves nothing hanging, and' : 'It is a steady move, and'} ${who.poss(us)} position stays ${standing(m.wpAfter) === 'about equal' ? 'level' : standing(m.wpAfter)}.`);
    }
  }

  let better = null;
  if (m.bestUci && m.bestUci !== m.uci && !['best', 'book', 'brilliant', 'great'].includes(m.cls)) {
    const ids = ideas(m.before, m.bestUci, best, m.prev);
    const text = phrase(ids) || (ideal.net - played.net >= 1 && played.net < 0 ? 'avoids losing any material'
      : m.loss < 5 ? 'is a touch more accurate, but there is very little in it' : 'keeps a firmer grip on the position');
    const gapPct = Math.round(m.wpBefore) - Math.round(m.wpAfter);
    better = { san: m.bestSan, line: walk(m.before, best.pv, 6).map(x => x.san).join(' '), text: `It ${text}.${bad && gapPct > 0 ? ` It keeps ${pct(m.wpBefore)} winning chances.` : ''}` };
  }
  return { why, better };
}

// What to watch out for after the other side has moved, without giving the
// answer away: used by the trainer.
export function heads(m, line, names) {
  const T = names[m.color] || 'Your opponent';
  const us = other(m.color), g = grid(m.after);
  const hit = [...g].filter(([s, p]) => p.color === us && p.type !== 'k' && see(g, s, m.color) > 0).sort((a, b) => VAL[b[1].type] - VAL[a[1].type])[0];
  if (new Chess(m.after).inCheck()) return `${T} played ${m.san}. You are in check.`;
  if (mateFor(line, us)) return `${T} played ${m.san}. You can force checkmate from here. Can you find it?`;
  if (['mistake', 'blunder', 'miss'].includes(m.cls)) return `${T} played ${m.san}, and that was a ${m.cls === 'miss' ? 'mistake' : m.cls}. Look for a way to punish it.`;
  const threat = mateThreat(m.after);
  if (threat) return `${T} played ${m.san}. Careful: there is a checkmate threat.`;
  if (hit) return `${T} played ${m.san}. Look out for your ${NAME[hit[1].type]} on ${hit[0]}, it's under attack.`;
  if (m.captured) return `${T} played ${m.san} and took a ${NAME[m.captured]}. Your move.`;
  return `${T} played ${m.san}. Your move.`;
}

// The capture a sacrifice invites, so the engine can be asked what happens next.
export function acceptance(m) {
  const g = grid(m.after);
  const takes = new Chess(m.after).moves({ verbose: true }).filter(x => x.to === m.to && x.captured).sort((a, b) => VAL[a.piece] - VAL[b.piece])[0];
  return takes && g.has(m.to) ? { uci: takes.from + takes.to + (takes.promotion || ''), san: takes.san, fen: takes.after } : null;
}
