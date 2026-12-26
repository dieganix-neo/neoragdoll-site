// Trainer: play Stockfish at the Elo you choose, with a coach that says after
// every move whether it was good or bad, why, and what was better.

import { Chess } from '/vendor/chessjs.js?v=20261226030908';
import { Engine } from '/chess-engine.js?v=20261226030908';
import { classifyMove, loadOpenings, openingOf } from '/chess-analysis.js?v=20261226030908';
import { explain, heads, acceptance } from '/chess-explain.js?v=20261226030908';
import { MIN_ELO, MAX_ELO, ENGINE_MIN, blurFor, pickBlurred, levelName } from '/chess-bot.js?v=20261226030908';

export const STOCKFISH_FACE = '/chess/stockfish.svg';
const START = new Chess().fen();
const BAD = ['mistake', 'miss', 'blunder'];
const LOOK = { depth: 14, multipv: 2, movetime: 2500 };
const ARROW = '#81b64ccc';
const other = c => (c === 'w' ? 'b' : 'w');

export function createTrainer({ board, panel, engine, sound, store, esc, setEval, renderPlayers, ICON, coachCard, moveList, scrollList, openReview }) {
  const T = {
    active: false, view: 'setup',
    elo: store.get('trainer-elo', 800), side: store.get('trainer-side', 'w'), pause: store.get('trainer-pause', true),
    chess: null, you: 'w', gameElo: 800, plies: [], moves: [], lines: [], pending: [],
    at: null,           // the move being looked back at, or null for the live game
    waiting: '',        // 'coach' or 'stockfish' while one of them is thinking
    paused: false, over: null, tip: '', hint: 0, run: 0, error: '',
  };
  const bot = Object.assign(new Engine(), { hash: 16 });
  let openings = null;

  const names = () => ({ you: T.you, [other(T.you)]: 'Stockfish' });
  const info = () => ({
    [T.you]: { name: 'You' },
    [other(T.you)]: { name: 'Stockfish', rating: T.gameElo, avatar: STOCKFISH_FACE },
  });
  const live = () => T.plies.at(-1)?.after || START;
  const yourTurn = () => T.view === 'play' && !T.over && !T.paused && !T.waiting && T.at == null && T.chess.turn() === T.you;

  // ---- Saving, so a game survives a refresh ---------------------------------
  function save() {
    store.set('trainer-game', T.plies.length ? {
      you: T.you, elo: T.gameElo, over: T.over,
      moves: T.plies.map((p, i) => { const m = T.moves[i]; return m ? { u: p.uci, cls: m.cls, x: m.x, wpBefore: m.wpBefore, evalAfter: m.evalAfter, bestUci: m.bestUci, opening: m.opening } : { u: p.uci }; }),
    } : null);
  }
  function restore() {
    const s = store.get('trainer-game', null);
    if (!s?.moves?.length) return false;
    try {
      const c = new Chess(), plies = [], moves = [];
      for (const { u, ...m } of s.moves) {
        const p = ply(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }));
        plies.push(p); moves.push(m.cls ? { ...p, ...m } : undefined);
      }
      Object.assign(T, { chess: c, plies, moves, lines: [], pending: [], you: s.you, gameElo: s.elo, over: s.over, at: null, paused: false, waiting: '', tip: '' });
      return true;
    } catch { return false; }
  }
  const ply = m => ({ san: m.san, uci: m.from + m.to + (m.promotion || ''), from: m.from, to: m.to, piece: m.piece, captured: m.captured, promotion: m.promotion, color: m.color, before: m.before, after: m.after });

  // ---- The engine's view of each position -----------------------------------
  function look(i) {
    if (!T.pending[i]) {
      const c = T.chess, fen = i ? T.plies[i - 1].after : START, run = T.run;
      const end = i === T.plies.length && c.isGameOver();
      const job = end
        ? Promise.resolve([c.isCheckmate() ? { mate: c.turn() === 'w' ? -0.5 : 0.5, cp: null, pv: [], over: 'mate' } : { cp: 0, mate: null, pv: [], over: 'draw' }])
        : engine.analyse(fen, LOOK);
      T.pending[i] = job.then(l => { if (run === T.run) T.lines[i] = l; return l; });
    }
    return T.pending[i];
  }
  async function grade(i) {
    const p = T.plies[i];
    const [before, after] = await Promise.all([look(i), look(i + 1)]);
    openings ||= await loadOpenings();
    const inBook = i === 0 || T.moves[i - 1]?.cls === 'book';
    const m = classifyMove(p, before, after[0], T.moves[i - 1], inBook ? openingOf(openings, p.after) : null, i);
    if (m.cls === 'brilliant') {
      const a = acceptance(m);
      if (a) m.accept = { ...a, line: (await engine.analyse(a.fen, { ...LOOK, multipv: 1 }))[0] };
    }
    m.x = explain(m, names());
    return m;
  }

  // ---- Playing --------------------------------------------------------------
  function start() {
    T.run++;
    Object.assign(T, {
      view: 'play', you: T.side === 'r' ? (Math.random() < .5 ? 'w' : 'b') : T.side, gameElo: T.elo,
      chess: new Chess(), plies: [], moves: [], lines: [], pending: [], at: null, waiting: '', paused: false, over: null, tip: '', hint: 0, error: '',
    });
    board.setOrientation(T.you === 'w' ? 'white' : 'black');
    save(); render(false); carryOn();
  }
  // Whoever is to move gets on with it.
  function carryOn() {
    if (T.over || T.paused || !T.chess) return;
    if (T.chess.turn() === T.you) { T.waiting = ''; guard(look(T.plies.length)); render(); }
    else guard(reply());
  }
  function guard(p) {
    const run = T.run;
    p.catch(e => { console.error(e); if (run !== T.run) return; T.waiting = ''; T.error = 'The engine stopped unexpectedly. Close the chess tool and open it again; your game is saved.'; render(); });
  }
  function push(mv) {
    T.plies.push(ply(mv)); T.hint = 0; T.at = null;
    const c = T.chess;
    sound.play(c.inCheck() ? 'check' : mv.captured ? 'capture' : /O-O/.test(mv.san) ? 'castle' : mv.promotion ? 'promote' : 'move');
  }
  function onMove(from, to, promotion) {
    if (!yourTurn()) return;
    let mv;
    try { mv = T.chess.move({ from, to, promotion }); } catch { return; }
    push(mv);
    guard(judge());
  }
  async function judge() {
    const run = T.run, i = T.plies.length - 1;
    T.waiting = 'coach'; T.tip = '';
    save(); render();
    const m = await grade(i);
    if (run !== T.run) return;
    T.moves[i] = m;
    T.waiting = '';
    if (finish()) return;
    if (T.pause && BAD.includes(m.cls)) { T.paused = true; sound.play('wrong'); save(); return render(); }
    save();
    await reply();
  }
  async function reply() {
    const run = T.run, fen = live(), began = performance.now();
    T.waiting = 'stockfish'; T.paused = false;
    render();
    const white = T.chess.turn() === 'w';
    const uci = T.gameElo >= ENGINE_MIN
      ? await bot.bestMove(fen, { elo: T.gameElo, movetime: 200 + Math.round((T.gameElo - ENGINE_MIN) * .8) })
      : pickBlurred(await bot.analyse(fen, { depth: 4, multipv: 120 }), white, blurFor(T.gameElo));
    // A short pause, so there is time to see your own move land.
    await new Promise(r => setTimeout(r, Math.max(0, 650 - (performance.now() - began))));
    if (run !== T.run) return;
    push(T.chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }));
    T.waiting = '';
    const i = T.plies.length - 1;
    T.tip = `Stockfish played ${T.plies[i].san}.`;
    const ended = finish();
    if (!ended) { save(); render(); }
    const m = await grade(i);
    if (run !== T.run) return;
    T.moves[i] = m;
    if (!ended && T.plies.length === i + 1) T.tip = heads(m, T.lines[i + 1]?.[0], names());
    save(); render();
  }
  function finish() {
    const c = T.chess;
    if (!c.isGameOver()) return false;
    T.over = c.isCheckmate() ? { won: c.turn() !== T.you, why: 'by checkmate' }
      : { draw: true, why: c.isStalemate() ? 'by stalemate' : c.isThreefoldRepetition() ? 'by repetition' : c.isInsufficientMaterial() ? 'with too few pieces left to win' : 'by the 50-move rule' };
    sound.play(T.over.won ? 'solved' : 'notify');
    save(); render();
    return true;
  }
  function takeBack() {
    if (!T.plies.length) return;
    T.run++;
    // Back to your own last turn.
    do { T.chess.undo(); T.plies.pop(); } while (T.plies.length && T.chess.turn() !== T.you);
    const n = T.plies.length;
    T.moves.length = Math.min(T.moves.length, n); T.lines.length = Math.min(T.lines.length, n + 1); T.pending.length = Math.min(T.pending.length, n + 1);
    Object.assign(T, { paused: false, over: null, waiting: '', tip: '', hint: 0, at: null, error: '' });
    save(); render(); carryOn();
  }
  async function hint() {
    if (!yourTurn()) return;
    const run = T.run, n = T.plies.length;
    await look(n);
    if (run !== T.run || n !== T.plies.length) return;
    T.hint = Math.min(2, T.hint + 1);
    render();
  }
  function resign() {
    if (!confirm('Resign this game?')) return;
    T.run++;
    Object.assign(T, { over: { won: false, why: 'by resignation' }, waiting: '', paused: false });
    save(); render();
  }
  function review() {
    const c = new Chess();
    for (const p of T.plies) c.move(p.san);
    const sf = other(T.you), white = c => (c === 'w' ? 'White' : 'Black');
    c.setHeader(white(T.you), 'You'); c.setHeader(white(sf), 'Stockfish'); c.setHeader(white(sf) + 'Elo', String(T.gameElo));
    c.setHeader('Result', T.over?.draw ? '1/2-1/2' : T.over ? ((T.over.won ? T.you : sf) === 'w' ? '1-0' : '0-1') : '*');
    openReview(c.pgn(), T.you === 'w' ? 'white' : 'black');
  }

  // ---- Drawing ---------------------------------------------------------------
  function render(animate = true) {
    if (!T.active) return;
    if (T.view === 'setup') return setup();
    const n = T.plies.length, at = T.at ?? n;
    const p = T.plies[at - 1], m = T.moves[at - 1];
    const fen = p?.after || START, c = new Chess(fen);
    // The badge and arrow belong to the move on screen; in the live game that's yours until Stockfish answers.
    const mark = m && (T.at != null || T.paused || T.waiting === 'stockfish' || (T.over && m.color === T.you)) ? m : null;
    board.setPosition(fen, { lastMove: p && [p.from, p.to], check: c.inCheck() ? c.findPiece({ type: 'k', color: c.turn() })[0] : null, animate });
    board.setBadge(mark ? { sq: mark.to, cls: mark.cls } : null);
    const tip = T.at == null && T.hint ? T.lines[n]?.[0]?.pv?.[0] : null;
    board.setHighlights(mark ? [mark.from, mark.to].map(sq => ({ sq, cls: 'hl-' + mark.cls })) : tip && T.hint === 1 ? [{ sq: tip.slice(0, 2), cls: 'hint' }] : []);
    const arrow = mark && mark.x?.better && (T.at != null || T.paused) ? mark.bestUci : T.hint === 2 ? tip : null;
    board.setArrows(arrow ? [{ from: arrow.slice(0, 2), to: arrow.slice(2, 4), color: ARROW }] : []);
    renderPlayers(info(), fen);
    setEval(m?.evalAfter || T.lines[at]?.[0] || T.moves[at - 2]?.evalAfter || null);

    // The coach talks about the move on screen, or about your latest one.
    let talk = T.at != null ? T.moves[at - 1] : null;
    if (T.at == null) for (let i = n - 1; i >= 0 && !talk; i--) if (T.plies[i].color === T.you) { talk = T.moves[i]; break; }
    const face = `<img class="tr-face" src="${STOCKFISH_FACE}" alt="" width="32" height="32">`;
    let coach;
    if (T.waiting === 'coach') coach = `<div class="ch-coach"><div class="ch-coach-row"><b>Looking at ${esc(p.san)}…</b></div></div>`;
    else if (talk) coach = coachCard(talk, talk.x);
    else coach = `<div class="ch-coach"><div class="ch-coach-row">${ICON('book')}<b>${T.at != null ? 'This move has no notes' : n && T.you === 'w' ? 'Your game' : `You are ${T.you === 'w' ? 'White' : 'Black'}`}</b></div><p>${T.you === 'w' ? 'Make your first move.' : 'Stockfish starts.'} After every move you play, the coach says how good it was and why.</p></div>`;
    let say = '';
    if (T.error) say = `<p class="ch-status err">${esc(T.error)}</p>`;
    else if (T.at == null && T.over) say = `<div class="tr-over ${T.over.draw ? 'draw' : T.over.won ? 'won' : 'lost'}"><b>${T.over.draw ? 'Draw' : T.over.won ? 'You won!' : 'Stockfish won'}</b><span>${esc(T.over.why)}</span></div>`;
    else if (T.at == null && T.waiting === 'stockfish') say = `<div class="tr-say">${face}<p>Thinking…</p></div>`;
    else if (T.at == null && T.tip && !T.waiting) say = `<div class="tr-say">${face}<p>${esc(T.tip)}</p></div>`;

    let actions;
    if (T.at != null) actions = `<button type="button" class="ch-btn" data-do="prev" ${at <= 1 ? 'disabled' : ''}>Previous</button><button type="button" class="ch-btn" data-do="next">Next</button><button type="button" class="ch-btn primary" data-do="live">Back to game</button>`;
    else if (T.over) actions = `<button type="button" class="ch-btn" data-do="again">Play again</button><button type="button" class="ch-btn primary" data-do="review">Full game review</button>`;
    else if (T.paused) actions = `<button type="button" class="ch-btn" data-do="on">Carry on</button><button type="button" class="ch-btn primary" data-do="back">Try again</button>`;
    else actions = `<button type="button" class="ch-btn" data-do="back" ${T.plies.some(x => x.color === T.you) ? '' : 'disabled'}>Take back</button><button type="button" class="ch-btn" data-do="hint" ${yourTurn() && T.hint < 2 ? '' : 'disabled'}>${T.hint ? 'Show move' : 'Hint'}</button><button type="button" class="ch-btn" data-do="resign">Resign</button>`;

    panel.innerHTML = `
    <div class="ch-card ch-moves-card">
      <h3 class="ch-title">Trainer<button type="button" class="ch-link" data-do="flip">Flip</button><button type="button" class="ch-link" data-do="new">New game</button></h3>
      ${say}
      ${coach}
      <div class="tr-actions">${actions}</div>
      ${n ? `<div class="ch-movelist">${moveList(T.plies.map((x, i) => ({ san: x.san, cls: T.moves[i]?.cls || '' })), at)}</div>` : '<div class="ch-movelist"></div>'}
    </div>`;
    panel.querySelectorAll('[data-do]').forEach(b => b.onclick = () => act(b.dataset.do));
    panel.querySelectorAll('.ch-mv').forEach(b => b.onclick = () => step(+b.dataset.ply));
    scrollList();
  }
  function step(to) {
    if (T.view !== 'play') return;
    const n = T.plies.length, next = Math.max(1, to), before = T.at ?? n;
    if (!n) return;
    T.at = next > n || (next === n && T.at == null) ? null : next;
    render(Math.abs((T.at ?? n) - before) === 1);
  }
  const act = what => ({
    prev: () => step((T.at ?? T.plies.length) - 1), next: () => step((T.at ?? T.plies.length) + 1), live: () => { T.at = null; render(false); },
    again: start, review, on: () => { T.paused = false; guard(reply()); }, back: takeBack, hint, resign,
    flip: () => { board.flip(); render(false); }, new: back,
  }[what]());

  function setup() {
    const saved = store.get('trainer-game', null), going = saved?.moves?.length && !saved.over ? saved : null;
    board.setArrows([]); board.setBadge(null); board.setHighlights([]);
    board.setOrientation(T.side === 'b' ? 'black' : 'white');
    board.setPosition(START, { animate: false });
    const you = T.side === 'b' ? 'b' : 'w';
    const players = () => renderPlayers({ [you]: { name: 'You' }, [other(you)]: { name: 'Stockfish', rating: T.elo, avatar: STOCKFISH_FACE } });
    players(); setEval(null);
    panel.innerHTML = `
    <div class="ch-card tr-setup">
      ${going ? `<button type="button" class="tr-resume"><img src="${STOCKFISH_FACE}" alt="" width="32" height="32"><span><b>Carry on your game</b><span>Stockfish ${going.elo}, move ${Math.floor(going.moves.length / 2) + 1}</span></span></button>` : ''}
      <div class="tr-foe"><img src="${STOCKFISH_FACE}" alt="Stockfish" width="96" height="96"><div><h3>Stockfish</h3><output class="tr-elo" for="tr-elo"></output><span class="tr-level"></span></div></div>
      <div class="tr-slide"><button type="button" class="ch-btn" data-by="-50" aria-label="Weaker">−</button><input type="range" id="tr-elo" min="${MIN_ELO}" max="${MAX_ELO}" step="50" value="${T.elo}" aria-label="Stockfish Elo"><button type="button" class="ch-btn" data-by="50" aria-label="Stronger">+</button></div>
      <div class="tr-ends"><span>${MIN_ELO}</span><span>${MAX_ELO}</span></div>
      <div class="ch-seg" role="group" aria-label="Your colour">${[['w', 'White'], ['r', 'Random'], ['b', 'Black']].map(([k, n]) => `<button type="button" data-side="${k}" class="${T.side === k ? 'on' : ''}" aria-pressed="${T.side === k}">${n}</button>`).join('')}</div>
      <label class="tr-check"><input type="checkbox" id="tr-pause" ${T.pause ? 'checked' : ''}><span>Stop after a mistake so I can try again</span></label>
      <button type="button" class="ch-btn primary big" id="tr-start">Play</button>
    </div>`;
    const range = panel.querySelector('#tr-elo');
    const show = () => {
      T.elo = +range.value;
      panel.querySelector('.tr-elo').textContent = `${T.elo} Elo`;
      panel.querySelector('.tr-level').textContent = levelName(T.elo);
      range.style.setProperty('--fill', (T.elo - MIN_ELO) / (MAX_ELO - MIN_ELO) * 100 + '%');
      players();
    };
    show();
    range.oninput = () => { show(); store.set('trainer-elo', T.elo); };
    panel.querySelectorAll('[data-by]').forEach(b => b.onclick = () => { range.value = T.elo + +b.dataset.by; range.oninput(); });
    panel.querySelectorAll('[data-side]').forEach(b => b.onclick = () => { T.side = b.dataset.side; store.set('trainer-side', T.side); setup(); });
    panel.querySelector('#tr-pause').onchange = e => { T.pause = e.target.checked; store.set('trainer-pause', T.pause); };
    panel.querySelector('#tr-start').onclick = () => { if (!going || confirm('Start a new game? Your unfinished one will be lost.')) start(); };
    panel.querySelector('.tr-resume')?.addEventListener('click', resume);
  }
  function resume() {
    T.run++;
    if (!restore()) return setup();
    T.view = 'play'; T.error = '';
    board.setOrientation(T.you === 'w' ? 'white' : 'black');
    // A move that was still being looked at when the game was left gets its notes now.
    const i = T.plies.length - 1;
    if (!T.over && T.plies[i].color === T.you && !T.moves[i]) return guard(judge());
    render(false); carryOn();
  }
  // One step up: from a game to the setup screen. False when already there.
  function back() {
    if (T.view === 'setup') return false;
    T.run++; T.waiting = ''; T.view = 'setup';
    render();
    return true;
  }

  return {
    canMove: yourTurn, onMove, back, resume, step: d => step((T.at ?? T.plies.length) + d),
    playing: () => T.view === 'play',
    enter() {
      T.active = true;
      setTimeout(() => { if (T.active) bot.start().catch(() => {}); }, 300);
      if (T.view === 'play') resume(); else setup();
    },
    leave() { T.active = false; T.run++; T.waiting = ''; },
    stop() { bot.stop(); },
  };
}
