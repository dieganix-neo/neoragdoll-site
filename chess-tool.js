// Chess tool: a home screen leading to Game Review (imports games from
// Chess.com, Lichess or a PGN), a Trainer (play Stockfish with a coach) and
// infinite Puzzles that get harder as you solve.

import { Chess } from '/vendor/chessjs.js?v=20261230001424';
import { Board } from '/chess-board.js?v=20261230001424';
import { EnginePool, winPct, evalText } from '/chess-engine.js?v=20261230001424';
import { parseGame, analyseGame, classify, CLASSES, CLASS_NAME, describe, pvToSan, loadOpenings } from '/chess-analysis.js?v=20261230001424';
import { explain, acceptance } from '/chess-explain.js?v=20261230001424';
import { createTrainer, STOCKFISH_FACE } from '/chess-trainer.js?v=20261230001424';
import { createPuzzles } from '/chess-puzzles.js?v=20261230001424';
import { sound } from '/chess-sound.js?v=20261230001424';
import { scene, pad } from '/gamepad.js?v=20261230001424';

const dlg = document.getElementById('chess-dialog');
const openBtn = document.getElementById('chess-open');
const app = dlg.querySelector('.ch-app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem('neo-chess-' + k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem('neo-chess-' + k, JSON.stringify(v)); } catch {} },
};

app.innerHTML = `
<div class="ch-stage">
  <div class="ch-player" data-side="top"></div>
  <div class="ch-boardrow">
    <div class="ch-evalbar" aria-hidden="true"><div class="ch-evalfill"></div><span class="ch-evaltxt"></span></div>
    <div class="ch-board"></div>
  </div>
  <div class="ch-player" data-side="bottom"></div>
</div>
<aside class="ch-panel"></aside>
<nav class="ch-home" aria-label="Chess"></nav>`;

const stage = app.querySelector('.ch-stage');
const boardEl = app.querySelector('.ch-board');
const panel = app.querySelector('.ch-panel');
const evalbar = app.querySelector('.ch-evalbar');
const players = { top: app.querySelector('[data-side=top]'), bottom: app.querySelector('[data-side=bottom]') };

// Mode tabs live in the top bar.
const head = dlg.querySelector('.dialog-head');
const tabs = document.createElement('div');
tabs.className = 'ch-tabs';
tabs.setAttribute('role', 'tablist');
const TAB_ICON = {
  review: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 6-7"/></svg>',
  trainer: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11.5V17c3.5 2.6 8.5 2.6 12 0v-5.5M22 9v6"/></svg>',
  puzzles: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3h4v3a2 2 0 1 0 4 0V3h3v7h-3a2 2 0 1 0 0 4h3v7h-7v-3a2 2 0 1 0-4 0v3H3v-7h3a2 2 0 1 0 0-4H3V3z"/></svg>',
};
const MODES = [['review', 'Game Review', 'Review'], ['trainer', 'Trainer', 'Trainer'], ['puzzles', 'Puzzles', 'Puzzles']];
tabs.innerHTML = MODES.map(([k, name, short]) => `<button type="button" role="tab" data-mode="${k}" aria-label="${name}">${TAB_ICON[k]}<span class="long">${name}</span><span class="short">${short}</span></button>`).join('');
head.querySelector('h2').after(tabs);

let mode = null;
const engine = new EnginePool();

const board = new Board(boardEl, {
  canMove: () => mode === 'puzzles' ? puzzles.canMove() : mode === 'trainer' ? trainer.canMove() : !!R.game,
  turnColor: () => new Chess(board.fen).turn(),
  legalMoves: sq => new Chess(board.fen).moves({ square: sq, verbose: true }),
  onMove: (from, to, promotion) => mode === 'puzzles' ? puzzles.onMove(from, to, promotion) : mode === 'trainer' ? trainer.onMove(from, to, promotion) : exploreMove(from, to, promotion),
});
board.setPosition(new Chess().fen(), { animate: false });

// ---- Layout: work out the biggest board that fits ---------------------------
function layout() {
  const W = dlg.clientWidth, H = dlg.clientHeight - head.offsetHeight;
  const pad = 16;
  const wide = W >= 860 && W > H * 1.1;
  app.classList.toggle('wide', wide);
  const bars = app.dataset.mode === 'puzzles' ? 0 : 2 * 46;
  let size;
  if (wide) {
    size = Math.floor(Math.min(H - bars - (bars ? 12 : 0) - 36, W - 380 - 40 - pad * 3) / 8) * 8;
    app.style.setProperty('--panel', Math.min(500, W - size - 40 - pad * 3) + 'px');
  } else {
    size = Math.min(W - 40 - pad * 2, Math.max(300, H * 0.66 - bars));
  }
  size = Math.floor(Math.max(260, size) / 8) * 8;
  app.style.setProperty('--bs', size + 'px');
}
new ResizeObserver(layout).observe(dlg);

// ---- Player bars -----------------------------------------------------------
const START_COUNT = { p: 8, n: 2, b: 2, r: 2, q: 1 };
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9 };
function material(fen) {
  const cnt = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  for (const ch of fen.split(' ')[0]) {
    const t = ch.toLowerCase();
    if (t in START_COUNT) cnt[ch === t ? 'b' : 'w'][t]++;
  }
  return cnt;
}
function capturedHtml(fen, color) {
  // Pieces of the other colour that `color` has captured, plus material lead.
  const cnt = material(fen), other = color === 'w' ? 'b' : 'w';
  let html = '';
  let score = 0;
  for (const t of ['p', 'b', 'n', 'r', 'q']) {
    const missing = Math.max(0, START_COUNT[t] - cnt[other][t]);
    for (let i = 0; i < missing; i++) html += `<i style="background-image:url(/chess/pieces/${other}${t.toUpperCase()}.svg)"></i>`;
  }
  for (const t in VAL) score += VAL[t] * (cnt[color][t] - cnt[other][t]);
  return `<span class="ch-caps">${html}</span>${score > 0 ? `<span class="ch-adv">+${score}</span>` : ''}`;
}
function renderPlayers(info, fen, clocks = {}) {
  const topColor = board.orientation === 'white' ? 'b' : 'w';
  for (const [side, color] of [['top', topColor], ['bottom', topColor === 'w' ? 'b' : 'w']]) {
    const p = info?.[color] || { name: color === 'w' ? 'White' : 'Black' };
    const clock = clocks[color];
    players[side].innerHTML = `<span class="ch-avatar ${color}${p.avatar === STOCKFISH_FACE ? ' fish' : ''}">${p.avatar ? `<img src="${esc(p.avatar)}" alt="">` : ''}</span><span class="ch-name">${esc(p.name)}${p.rating ? ` <small>(${esc(p.rating)})</small>` : ''}</span>${fen ? capturedHtml(fen, color) : ''}${clock ? `<span class="ch-clock ${color}">${esc(clock)}</span>` : ''}`;
  }
}

function setEval(line, visible = true) {
  evalbar.hidden = !visible;
  if (!visible) return;
  const wp = line ? winPct(line) : 50;
  const white = board.orientation === 'white';
  evalbar.classList.toggle('flipped', !white);
  evalbar.querySelector('.ch-evalfill').style.height = wp + '%';
  const t = evalbar.querySelector('.ch-evaltxt');
  t.textContent = evalText(line).replace(/^[+-]/, '');
  const whiteAhead = wp >= 50;
  t.className = 'ch-evaltxt ' + (whiteAhead ? 'w' : 'b') + ((whiteAhead === white) ? ' bottom' : ' top');
}

// ============================================================================
// Game Review
// ============================================================================
const R = { game: null, evals: null, report: null, ply: 0, explore: null, showBest: true, view: 'import', source: store.get('source', 'chesscom'), depth: store.get('depth', 14), abort: null, list: [], query: '' };

function reviewPanel() {
  if (R.view === 'import') return importView();
  if (R.view === 'analysing') return;
  if (R.view === 'summary') return summaryView();
  return movesView();
}

const ICON = cls => `<span class="cls-icon ${cls}" aria-hidden="true"></span>`;
const SOURCES = [['chesscom', 'Chess.com'], ['lichess', 'Lichess'], ['pgn', 'PGN']];

function importView() {
  const s = R.source;
  panel.innerHTML = `
  <div class="ch-card ch-import">
    <h3 class="ch-title"><span class="ch-title-icon">${ICON('best')}</span>Game Review</h3>
    <p class="ch-sub">See where you went right and wrong, move by move, with Stockfish 18 running on your device.</p>
    <div class="ch-seg" role="tablist">${SOURCES.map(([k, n]) => `<button type="button" data-src="${k}" class="${k === s ? 'on' : ''}">${n}</button>`).join('')}</div>
    ${s === 'pgn' ? `
      <textarea id="ch-pgn" rows="8" placeholder="Paste a PGN, or a Lichess game link" spellcheck="false"></textarea>
      <button type="button" class="ch-btn primary" id="ch-pgn-go">Review game</button>` : `
      <form class="ch-user" id="ch-user-form"><input id="ch-user" placeholder="${s === 'lichess' ? 'Lichess' : 'Chess.com'} username" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(store.get('user-' + s, ''))}"><button class="ch-btn primary">Find games</button></form>`}
    <label class="ch-depth">Engine depth <select id="ch-depth">${[[12, 'Fast (12)'], [14, 'Standard (14)'], [16, 'Deep (16)'], [18, 'Deepest (18)']].map(([v, n]) => `<option value="${v}" ${v === R.depth ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <p class="ch-status" id="ch-status" role="status"></p>
    <ul class="ch-games" id="ch-games"></ul>
  </div>`;
  panel.querySelectorAll('[data-src]').forEach(b => b.onclick = () => { R.source = b.dataset.src; store.set('source', R.source); R.list = []; importView(); });
  panel.querySelector('#ch-depth').onchange = e => { R.depth = +e.target.value; store.set('depth', R.depth); };
  if (s === 'pgn') {
    panel.querySelector('#ch-pgn-go').onclick = async () => {
      const text = panel.querySelector('#ch-pgn').value.trim();
      if (!text) return;
      const id = text.match(/lichess\.org\/(\w{8})/);
      try {
        if (id) {
          status('Fetching game…');
          const r = await fetch(`https://lichess.org/game/export/${id[1]}?clocks=true&evals=false`, { headers: { Accept: 'application/x-chess-pgn' } });
          if (!r.ok) throw new Error('Lichess could not find that game.');
          startReview(await r.text());
        } else startReview(text);
      } catch (e) { status(e.message || 'That PGN could not be read.', true); }
    };
  } else {
    panel.querySelector('#ch-user-form').onsubmit = e => { e.preventDefault(); findGames(panel.querySelector('#ch-user').value.trim()); };
    if (R.list.length) renderGameList();
  }
}
function status(text, err = false) {
  const el = panel.querySelector('#ch-status');
  if (el) { el.textContent = text; el.classList.toggle('err', err); }
}

async function findGames(user) {
  if (!user) return;
  store.set('user-' + R.source, user);
  status('Looking up games…');
  panel.querySelector('#ch-games').innerHTML = '';
  try {
    R.list = R.source === 'lichess' ? await lichessGames(user) : await chesscomGames(user);
    R.query = user.toLowerCase();
    if (!R.list.length) return status('No games found for ' + user + '.', true);
    status('');
    renderGameList();
  } catch (e) { status(e.message || 'Could not load games.', true); }
}

// Chess.com's API straight from the browser, or through our relay if that's blocked.
async function chesscomFetch(path) {
  try {
    const r = await fetch('https://api.chess.com/pub/' + path);
    if (r.ok || r.status === 404) return r;
  } catch {}
  return fetch('/api/chesscom/' + path);
}
async function chesscomGames(user) {
  const name = encodeURIComponent(user.toLowerCase());
  const r = await chesscomFetch(`player/${name}/games/archives`);
  if (r.status === 404) throw new Error(`There's no Chess.com player called ${user}.`);
  if (!r.ok) throw new Error('Chess.com is not responding. Try again in a moment.');
  const { archives = [] } = await r.json();
  const games = [];
  for (const url of archives.slice(-3).reverse()) {
    const g = await chesscomFetch(url.replace('https://api.chess.com/pub/', '')).then(x => x.json()).catch(() => ({ games: [] }));
    games.push(...(g.games || []).filter(x => x.pgn && (!x.rules || x.rules === 'chess')).reverse());
    if (games.length >= 40) break;
  }
  return games.slice(0, 60).map(g => {
    const me = g.white.username.toLowerCase() === user.toLowerCase() ? 'w' : 'b';
    const res = g[me === 'w' ? 'white' : 'black'].result;
    return {
      pgn: g.pgn, me, time: g.time_class, date: new Date(g.end_time * 1000),
      white: { name: g.white.username, rating: g.white.rating }, black: { name: g.black.username, rating: g.black.rating },
      result: res === 'win' ? 'win' : ['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'].includes(res) ? 'draw' : 'loss',
    };
  });
}

async function lichessGames(user) {
  const r = await fetch(`https://lichess.org/api/games/user/${encodeURIComponent(user)}?max=40&pgnInJson=true&clocks=true&opening=false&moves=true`, { headers: { Accept: 'application/x-ndjson' } });
  if (r.status === 404) throw new Error(`There's no Lichess player called ${user}.`);
  if (r.status === 429) throw new Error('Lichess says to slow down. Try again in a minute.');
  if (!r.ok) throw new Error('Lichess is not responding. Try again in a moment.');
  const text = await r.text();
  return text.split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(g => g.variant === 'standard' && g.pgn).map(g => {
    const wn = g.players.white.user?.name || (g.players.white.aiLevel ? `Stockfish level ${g.players.white.aiLevel}` : 'Anonymous');
    const bn = g.players.black.user?.name || (g.players.black.aiLevel ? `Stockfish level ${g.players.black.aiLevel}` : 'Anonymous');
    const me = wn.toLowerCase() === user.toLowerCase() ? 'w' : 'b';
    return {
      pgn: g.pgn, me, time: g.speed, date: new Date(g.lastMoveAt || g.createdAt),
      white: { name: wn, rating: g.players.white.rating }, black: { name: bn, rating: g.players.black.rating },
      result: !g.winner ? 'draw' : (g.winner === 'white') === (me === 'w') ? 'win' : 'loss',
    };
  });
}

const TIME_ICON = { bullet: '⦁', blitz: '⚡', rapid: '◷', classical: '♜', daily: '☀', correspondence: '☀', ultraBullet: '⦁' };
function renderGameList() {
  const ul = panel.querySelector('#ch-games');
  if (!ul) return;
  ul.innerHTML = R.list.map((g, i) => {
    const opp = g.me === 'w' ? g.black : g.white;
    const mine = g.me === 'w' ? g.white : g.black;
    return `<li><button type="button" data-i="${i}"><span class="ch-res ${g.result}">${g.result === 'win' ? '+' : g.result === 'loss' ? '−' : '='}</span><span class="ch-g"><b><i class="ch-dot ${g.me === 'w' ? 'b' : 'w'}"></i>${esc(opp.name)} <small>(${esc(opp.rating ?? '?')})</small></b><span>${TIME_ICON[g.time] || ''} ${esc(g.time || '')} · ${g.date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} · you ${esc(mine.rating ?? '')}</span></span><span class="ch-go">Review</span></button></li>`;
  }).join('');
  ul.querySelectorAll('button').forEach(b => b.onclick = () => {
    const g = R.list[+b.dataset.i];
    startReview(g.pgn, g.me === 'b' ? 'black' : 'white');
  });
}

async function startReview(pgn, orientation) {
  let game;
  try { game = parseGame(pgn); }
  catch (e) { return status(e.message?.includes('no moves') ? e.message : "That doesn't look like a valid game.", true); }
  R.abort?.abort();
  const abort = R.abort = new AbortController();
  R.you = orientation || null;
  R.game = game; R.evals = null; R.report = null; R.ply = 0; R.explore = null;
  const h = game.headers;
  R.info = { w: { name: h.White || 'White', rating: h.WhiteElo && h.WhiteElo !== '?' ? h.WhiteElo : '' }, b: { name: h.Black || 'Black', rating: h.BlackElo && h.BlackElo !== '?' ? h.BlackElo : '' } };
  for (const side of Object.values(R.info)) if (/^stockfish\b/i.test(side.name)) side.avatar = STOCKFISH_FACE;
  board.setOrientation(orientation || 'white');
  board.setArrows([]); board.setBadge(null);
  board.setPosition(game.startFen, { animate: false });
  renderPlayers(R.info, game.startFen);
  setEval(null);
  R.view = 'analysing';
  panel.innerHTML = `<div class="ch-card ch-analysing"><h3 class="ch-title"><span class="ch-title-icon">${ICON('best')}</span>Game Review</h3><p class="ch-sub">${esc(R.info.w.name)} vs ${esc(R.info.b.name)}${h.Result ? ' · ' + esc(h.Result) : ''}</p><div class="ch-progress"><div></div></div><p class="ch-status" id="ch-prog">Starting Stockfish…</p><button type="button" class="ch-btn" id="ch-cancel">Cancel</button></div>`;
  panel.querySelector('#ch-cancel').onclick = () => { abort.abort(); R.game = null; R.view = 'import'; reviewPanel(); };
  const bar = panel.querySelector('.ch-progress div'), txt = panel.querySelector('#ch-prog');
  loadOpenings();
  try {
    const started = performance.now();
    let shown = 0;
    const evals = await analyseGame(engine, game, {
      depth: R.depth, signal: abort.signal,
      onProgress: (i, n) => {
        if (abort.signal.aborted) return;
        bar.style.width = (i / n * 100) + '%';
        const left = (performance.now() - started) / i * (n - i) / 1000;
        txt.textContent = `Analysing position ${i} of ${n}${i > 3 ? ` · about ${left < 60 ? Math.ceil(left) + 's' : Math.ceil(left / 60) + ' min'} left` : ''}`;
        // Replay the game on the board as the analysis moves along.
        const k = Math.min(game.plies.length, Math.floor(i / n * game.plies.length));
        if (k > 0 && k !== shown) {
          shown = k;
          const p = game.plies[k - 1];
          board.setPosition(p.after, { lastMove: [p.from, p.to] });
        }
      },
    });
    if (abort.signal.aborted) return;
    R.evals = evals;
    R.report = await classify(game, evals);
    // Ask the engine what happens when each sacrifice is accepted, so the coach can say why it works.
    await Promise.all(R.report.moves.filter(m => m.cls === 'brilliant').map(async m => {
      const a = acceptance(m);
      if (a) m.accept = { ...a, line: (await engine.analyse(a.fen, { depth: R.depth, multipv: 1 }))[0] };
    }));
    if (abort.signal.aborted) return;
    R.view = 'summary';
    R.ply = 0;
    sound.play('notify');
    renderReview();
  } catch (e) {
    if (e.name === 'AbortError' || abort.signal.aborted) return;
    console.error(e);
    txt.textContent = 'The engine stopped unexpectedly. Try again, or try a lower depth.';
  }
}

function fenAt(ply) { return ply === 0 ? R.game.startFen : R.game.plies[ply - 1].after; }
function clocksAt(ply) {
  const c = {};
  for (let i = 0; i < ply; i++) { const p = R.game.plies[i]; if (p.clock) c[p.color] = p.clock; }
  return c;
}

function renderReview(animate = true) {
  if (!R.game) return;
  const ex = R.explore;
  const fen = ex ? ex.fen : fenAt(R.ply);
  const chess = new Chess(fen);
  let lastMove = null, check = null;
  if (chess.inCheck()) check = chess.findPiece({ type: 'k', color: chess.turn() })[0];
  const m = !ex && R.ply > 0 ? R.report?.moves[R.ply - 1] : null;
  if (ex && ex.last) lastMove = ex.last;
  else if (R.ply > 0) { const p = R.game.plies[R.ply - 1]; lastMove = [p.from, p.to]; }
  board.setPosition(fen, { lastMove, check, animate });
  board.setBadge(m ? { sq: m.to, cls: m.cls, label: CLASS_NAME[m.cls] } : null);
  const arrows = [];
  if (!ex && m && R.showBest && m.bestUci && !['best', 'book', 'brilliant', 'great'].includes(m.cls) && m.bestUci !== m.uci) arrows.push({ from: m.bestUci.slice(0, 2), to: m.bestUci.slice(2, 4), color: '#81b64ccc' });
  if (ex && ex.line?.pv?.[0]) arrows.push({ from: ex.line.pv[0].slice(0, 2), to: ex.line.pv[0].slice(2, 4), color: '#81b64ccc' });
  board.setArrows(arrows);
  board.setHighlights(m ? [{ sq: m.from, cls: 'hl-' + m.cls }, { sq: m.to, cls: 'hl-' + m.cls }] : []);
  renderPlayers(R.info, fen, ex ? {} : clocksAt(R.ply));
  setEval(ex ? ex.line : R.evals?.[R.ply]?.[0]);
  reviewPanel();
}

function graphSvg(h = 88) {
  const evals = R.evals, n = evals.length - 1, W = 400;
  const pts = evals.map((e, i) => [n ? (i / n) * W : 0, h - (winPct(e[0]) / 100) * h]);
  const area = `M0 ${h} ` + pts.map(([x, y]) => `L${x.toFixed(1)} ${y.toFixed(1)}`).join(' ') + ` L${W} ${h} Z`;
  const marks = R.report.moves.map((m, i) => ['brilliant', 'great', 'mistake', 'miss', 'blunder', 'inaccuracy'].includes(m.cls) ? `<circle cx="${pts[i + 1][0].toFixed(1)}" cy="${pts[i + 1][1].toFixed(1)}" r="4.5" class="g-${m.cls}"/>` : '').join('');
  const cur = n ? (R.ply / n) * W : 0;
  return `<svg class="ch-graph" style="height:${h}px" viewBox="0 0 ${W} ${h}" preserveAspectRatio="none" role="img" aria-label="Evaluation graph"><rect width="${W}" height="${h}" class="g-bg"/><path d="${area}" class="g-area"/><line x1="0" x2="${W}" y1="${h / 2}" y2="${h / 2}" class="g-mid"/><line x1="${cur}" x2="${cur}" y1="0" y2="${h}" class="g-cur"/>${marks}</svg>`;
}
function bindGraph() {
  const g = panel.querySelector('.ch-graph');
  if (!g) return;
  const seek = e => {
    const r = g.getBoundingClientRect();
    const n = R.evals.length - 1;
    R.ply = Math.max(0, Math.min(n, Math.round((e.clientX - r.left) / r.width * n)));
    R.explore = null;
    renderReview(false);
  };
  g.addEventListener('pointerdown', e => { seek(e); g.setPointerCapture(e.pointerId); g.onpointermove = seek; });
  g.addEventListener('pointerup', () => { g.onpointermove = null; });
}

function summaryView() {
  const { accuracy, counts, opening } = R.report;
  const w = R.info.w, b = R.info.b;
  const acc = v => v == null ? '–' : v.toFixed(1);
  panel.innerHTML = `
  <div class="ch-card ch-summary">
    <h3 class="ch-title"><span class="ch-title-icon">${ICON('best')}</span>Game Review<button type="button" class="ch-link" id="ch-new">New game</button></h3>
    ${graphSvg(96)}
    <div class="ch-acc-row">
      <div class="ch-acc-name">${esc(w.name)}</div><div></div><div class="ch-acc-name">${esc(b.name)}</div>
      <div class="ch-acc w">${acc(accuracy.w)}</div><div class="ch-acc-lbl">Accuracy</div><div class="ch-acc b">${acc(accuracy.b)}</div>
    </div>
    <table class="ch-counts"><tbody>${CLASSES.map(([k, n]) => `<tr class="c-${k}"><td class="n">${counts[k].w}</td><td class="l">${ICON(k)}${n}</td><td class="n">${counts[k].b}</td></tr>`).join('')}</tbody></table>
    ${opening ? `<p class="ch-opening">${ICON('book')}<span><b>${esc(opening[1])}</b> <small>${esc(opening[0])}</small></span></p>` : ''}
    <button type="button" class="ch-btn primary big" id="ch-start">Start Review</button>
  </div>`;
  panel.querySelector('#ch-start').onclick = () => { R.view = 'moves'; R.ply = 1; renderReview(); };
  panel.querySelector('#ch-new').onclick = newGame;
  bindGraph();
}

function newGame() {
  R.abort?.abort(); R.game = null; R.view = 'import'; R.explore = null;
  board.setArrows([]); board.setBadge(null); board.setHighlights([]);
  board.setPosition(new Chess().fen(), { animate: false });
  renderPlayers(null); setEval(null);
  reviewPanel();
}

function movesView() {
  const moves = R.report.moves;
  const m = R.ply > 0 ? moves[R.ply - 1] : null;
  const ex = R.explore;
  let coach;
  if (ex) {
    coach = `<div class="ch-coach"><div class="ch-coach-row"><span class="ch-evalpill ${ex.line && winPct(ex.line) < 50 ? 'b' : 'w'}">${ex.line ? evalText(ex.line) : '…'}</span><b>Exploring</b></div><p class="ch-line">${ex.sans.map(esc).join(' ')}</p>${ex.line?.pv ? `<p class="ch-best">Engine line: ${pvToSan(ex.fen, ex.line.pv, 6).map(esc).join(' ')}</p>` : ''}<button type="button" class="ch-btn" id="ch-back-game">Back to game</button></div>`;
  } else if (!m) {
    coach = `<div class="ch-coach"><div class="ch-coach-row">${ICON('book')}<b>Starting position</b></div><p>Step through the game with the arrows or your keyboard. Drag a piece to try your own ideas.</p></div>`;
  } else {
    coach = coachCard(m, m.x ||= explain(m, { you: R.you && R.you[0] }));
  }
  panel.innerHTML = `
  <div class="ch-card ch-moves-card">
    <h3 class="ch-title"><span class="ch-title-icon">${ICON('best')}</span>Game Review<button type="button" class="ch-link" id="ch-sum">Report</button><button type="button" class="ch-link" id="ch-new">New game</button></h3>
    ${graphSvg(64)}
    ${coach}
    <div class="ch-movelist">${moveList(moves, ex ? 0 : R.ply)}</div>
    <div class="ch-controls">
      <button type="button" data-nav="first" aria-label="First move"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M6 5h2v14H6zM19 5v14l-9-7z" fill="currentColor"/></svg></button>
      <button type="button" data-nav="prev" aria-label="Previous move"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M16 5v14l-9-7z" fill="currentColor"/></svg></button>
      <button type="button" data-nav="next" aria-label="Next move" class="main"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M8 5v14l9-7z" fill="currentColor"/></svg></button>
      <button type="button" data-nav="last" aria-label="Last move"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M16 5h2v14h-2zM5 5v14l9-7z" fill="currentColor"/></svg></button>
      <button type="button" data-nav="flip" aria-label="Flip board"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M7 4v16M7 4 4 7m3-3 3 3M17 20V4m0 16-3-3m3 3 3-3"/></svg></button>
      <button type="button" data-nav="best" aria-label="Show best move arrows" class="${R.showBest ? 'on' : ''}">${ICON('best')}</button>
    </div>
    <div class="ch-jump"><button type="button" class="ch-btn" data-jump="-1" ${jumpTo(-1) ? '' : 'disabled'}>Prev mistake</button><button type="button" class="ch-btn" data-jump="1" ${jumpTo(1) ? '' : 'disabled'}>Next mistake</button></div>
  </div>`;
  panel.querySelectorAll('.ch-mv').forEach(b => b.onclick = () => { R.ply = +b.dataset.ply; R.explore = null; renderReview(); });
  panel.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => nav(b.dataset.nav));
  panel.querySelectorAll('[data-jump]').forEach(b => b.onclick = () => { R.ply = jumpTo(+b.dataset.jump); R.explore = null; renderReview(false); });
  panel.querySelector('#ch-sum').onclick = () => { R.view = 'summary'; R.explore = null; renderReview(); };
  panel.querySelector('#ch-new').onclick = newGame;
  panel.querySelector('#ch-back-game')?.addEventListener('click', () => { R.explore = null; renderReview(); });
  bindGraph();
  scrollList();
}
// The nearest move that was a mistake of some kind, in either direction: yours
// when we know which side you played.
function jumpTo(dir) {
  const mine = R.you && R.you[0];
  for (let i = R.ply + dir; i >= 1 && i <= R.report.moves.length; i += dir) {
    const m = R.report.moves[i - 1];
    if (['inaccuracy', 'mistake', 'miss', 'blunder'].includes(m.cls) && (!mine || m.color === mine)) return i;
  }
  return 0;
}

// ---- Shared by Game Review and the Trainer ---------------------------------
// What the coach says about a move, with the stronger move below it.
function coachCard(m, x) {
  const b = x.better, slight = ['excellent', 'good'].includes(m.cls);
  return `<div class="ch-coach c-${m.cls}"><div class="ch-coach-row">${ICON(m.cls)}<b>${esc(describe(m))}</b><span class="ch-evalpill ${winPct(m.evalAfter) < 50 ? 'b' : 'w'}">${evalText(m.evalAfter)}</span></div>
    <p>${x.why.map(esc).join(' ')}</p>
    ${b ? `<div class="ch-better">${ICON('best')}<div><b>${slight ? 'Slightly stronger' : 'Better'}: ${esc(b.san)}</b><p>${esc(b.text)}</p>${b.line ? `<p class="ch-pv">${esc(b.line)}</p>` : ''}</div></div>` : ''}</div>`;
}
function moveList(moves, ply) {
  let list = '';
  for (let i = 0; i < moves.length; i += 2) {
    const cell = j => {
      const x = moves[j];
      return x ? `<button type="button" class="ch-mv c-${x.cls}${j + 1 === ply ? ' on' : ''}" data-ply="${j + 1}">${x.cls ? ICON(x.cls) : ''}${esc(x.san)}</button>` : '<span></span>';
    };
    list += `<span class="ch-num">${i / 2 + 1}.</span>${cell(i)}${cell(i + 1)}`;
  }
  return list;
}
function scrollList() {
  const on = panel.querySelector('.ch-mv.on');
  if (!on) return;
  const list = panel.querySelector('.ch-movelist');
  const top = on.offsetTop;
  if (top < list.scrollTop || top > list.scrollTop + list.clientHeight - 40) list.scrollTop = top - list.clientHeight / 2;
}

function nav(what) {
  if (!R.report) return;
  const n = R.game.plies.length;
  if (what === 'flip') { board.flip(); return renderReview(false); }
  if (what === 'best') { R.showBest = !R.showBest; return renderReview(false); }
  if (R.explore) { R.explore = null; }
  const before = R.ply;
  if (what === 'first') R.ply = 0;
  if (what === 'prev') R.ply = Math.max(0, R.ply - 1);
  if (what === 'next') R.ply = Math.min(n, R.ply + 1);
  if (what === 'last') R.ply = n;
  if (R.view === 'summary') R.view = 'moves';
  if (R.ply === before + 1) moveSound(R.game.plies[R.ply - 1]);
  renderReview(Math.abs(R.ply - before) === 1);
}

function moveSound(p) {
  const c = new Chess(p.after);
  sound.play(c.inCheck() ? 'check' : p.captured ? 'capture' : /O-O/.test(p.san) ? 'castle' : p.promotion ? 'promote' : 'move');
}

async function exploreMove(from, to, promotion) {
  if (!R.report) return;
  const base = R.explore ? R.explore.fen : fenAt(R.ply);
  const c = new Chess(base);
  let mv;
  try { mv = c.move({ from, to, promotion }); } catch { return; }
  // Playing the game's own next move just steps forward.
  const next = R.game.plies[R.ply];
  if (!R.explore && next && next.uci === mv.from + mv.to + (mv.promotion || '')) return nav('next');
  sound.play(c.inCheck() ? 'check' : mv.captured ? 'capture' : 'move');
  const ex = R.explore || { sans: [] };
  R.explore = { fen: c.fen(), sans: [...ex.sans, mv.san], last: [mv.from, mv.to], line: null };
  if (R.view !== 'moves') R.view = 'moves';
  renderReview();
  const fen = c.fen();
  const over = c.isGameOver();
  const lines = over ? [] : await engine.analyse(fen, { depth: Math.min(R.depth, 16), multipv: 1 });
  if (R.explore?.fen !== fen) return;
  R.explore.line = over ? (c.isCheckmate() ? { mate: c.turn() === 'w' ? -0.5 : 0.5, over: 'mate', pv: [] } : { cp: 0, over: 'draw', pv: [] }) : lines[0];
  renderReview(false);
}

addEventListener('keydown', e => {
  if (dlg.open && mode === 'trainer' && trainer.playing() && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); return trainer.step(e.key === 'ArrowLeft' ? -1 : 1); }
  if (!dlg.open || mode !== 'review' || R.view === 'import' || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
  const k = { ArrowLeft: 'prev', ArrowRight: 'next', ArrowUp: 'first', ArrowDown: 'last', Home: 'first', End: 'last' }[e.key];
  if (k) { e.preventDefault(); nav(k); }
});

// ============================================================================
// Puzzles
// ============================================================================
const puzzles = createPuzzles({ board, panel, sound, store, esc, setEval, renderPlayers, ICON });

const trainer = createTrainer({
  board, panel, engine, sound, store, esc, setEval, renderPlayers, ICON, coachCard, moveList, scrollList,
  openReview: (pgn, side) => { setMode('review'); startReview(pgn, side); },
});

// ============================================================================
// Getting around: home screen, tabs and the back arrow
// ============================================================================
const home = app.querySelector('.ch-home');
function renderHome() {
  const game = store.get('trainer-game', null), solved = store.get('puzzle-solved', 0);
  const going = game?.moves?.length && !game.over;
  const cards = [
    ['trainer', `<img src="${STOCKFISH_FACE}" alt="" width="64" height="64">`, 'Trainer', 'Play Stockfish at any level. The coach explains every move you make.', going ? `Game in progress, Stockfish ${game.elo}` : `Stockfish at ${store.get('trainer-elo', 800)} Elo`],
    ['review', '<i class="ch-home-art review"></i>', 'Game Review', 'Bring in a game you played and see what went right, what went wrong and why.', R.report ? `Open: ${R.info.w.name} vs ${R.info.b.name}` : 'From Chess.com, Lichess or a PGN'],
    ['puzzles', '<i class="ch-home-art puzzles"></i>', 'Puzzles', 'Endless puzzles that get harder as you solve them.', solved ? `Rating ${Math.round(store.get('puzzle-rating', 600))}, ${solved} solved` : 'Starts easy'],
  ];
  home.innerHTML = cards.map(([k, art, name, text, note]) => `<button type="button" data-go="${k}">${art}<span class="t"><b>${name}</b><span>${text}</span><small>${esc(note)}</small></span></button>`).join('');
}
home.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });

function setMode(m) {
  if (m === mode) return;
  if (mode === 'puzzles') puzzles.leave();
  if (mode === 'trainer') trainer.leave();
  if (mode === 'review') { R.abort?.abort(); if (R.view === 'analysing') { R.game = null; R.view = 'import'; } }
  mode = m;
  tabs.querySelectorAll('button').forEach(b => { b.classList.toggle('on', b.dataset.mode === m); b.setAttribute('aria-selected', b.dataset.mode === m); });
  app.dataset.mode = m;
  dlg.scrollTop = 0;
  head.querySelector('.tool-back')?.setAttribute('aria-label', m === 'home' ? 'Back to All Apps' : 'Back');
  board.setArrows([]); board.setBadge(null); board.setHighlights([]);
  if (m === 'home') renderHome();
  else if (m === 'puzzles') puzzles.enter();
  else if (m === 'trainer') trainer.enter();
  else {
    // Load Stockfish in the background so a review can start straight away.
    setTimeout(() => engine.warm().catch(() => {}), 400);
    if (R.game && R.report) { board.setOrientation(R.you || 'white'); renderReview(false); }
    else { board.setOrientation('white'); board.setPosition(new Chess().fen(), { animate: false }); renderPlayers(null); setEval(null); reviewPanel(); }
  }
  layout();
}
// Changes mode and keeps the address in step, so the link opens the same place.
function go(m) {
  setMode(m);
  if (location.pathname.startsWith('/tools/chess')) history.replaceState(history.state, '', '/tools/chess' + (m === 'home' ? '' : '?mode=' + m));
}
// One step up. False on the home screen, where back leaves the chess tool.
function goBack() {
  if (mode === 'home') return false;
  if (mode === 'trainer' && trainer.back()) return true;
  if (mode === 'review' && R.view === 'moves') { R.view = 'summary'; R.explore = null; renderReview(); return true; }
  if (mode === 'review' && R.view !== 'import') { newGame(); return true; }
  go('home');
  return true;
}
tabs.addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (b) go(b.dataset.mode); });
head.querySelector('form').addEventListener('submit', e => { if (goBack()) e.preventDefault(); });
dlg.addEventListener('cancel', e => { if (e.target === dlg && goBack()) e.preventDefault(); });

openBtn.addEventListener('click', () => {
  if (!dlg.open) dlg.showModal();
  const want = new URLSearchParams(location.search).get('mode');
  mode = null;
  setMode(MODES.some(([k]) => k === want) ? want : 'home');
  requestAnimationFrame(layout);
});
dlg.addEventListener('close', () => { setMode('home'); engine.stop(); trainer.stop(); });

// A controller is either on the board, moving a square around, or among the buttons. It goes to the
// board by itself when it is your move for the first time, and Y swaps.
let here = null, onBoard = false, seen = '', could = false;
const across = n => { const [x, y] = board.xy(here), [dx, dy] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[n]; board.point(here = board.sqAt((x + dx + 8) % 8, (y + dy + 8) % 8)); };
const arrow = left => dispatchEvent(new KeyboardEvent('keydown', { key: left ? 'ArrowLeft' : 'ArrowRight' }));
scene({
  active: () => dlg.open, repeat: true, stick: 'one',
  root() {
    const can = mode !== 'home' && mode !== 'review' && !!board.opts.canMove?.();
    if (mode !== seen) { seen = mode; onBoard = can; here = null; } else if (can && !could) onBoard = true;
    could = can; const there = onBoard && mode !== 'home' && boardEl.getClientRects().length > 0;
    here ||= board.orientation === 'white' ? 'e2' : 'e7'; board.point(there && pad.on ? here : null);
    return !board.promo.hidden ? board.promo : there ? null : [app, head];
  },
  place: () => mode + (panel.querySelector('.primary')?.textContent || ''),
  first: () => !board.promo.hidden ? null : app.querySelector('.ch-panel .primary') || app.querySelector('.ch-panel button'),
  play(n, again) {
    if (['left', 'right', 'up', 'down'].includes(n)) return across(n);
    if (n === 'lb' || n === 'rb') return arrow(n === 'lb');
    if (again) return;
    if (n === 'a') { if (board.opts.canMove?.() || board.selected) board.tap(here); else onBoard = false; }
    else if (n === 'b' && board.selected) board.select(null); else if (n === 'b' || n === 'y' || n === 'menu') onBoard = false;
  },
  extra(n) { if (n === 'y' && mode !== 'home') onBoard = true; else if (n === 'lb' || n === 'rb') arrow(n === 'lb'); },
  back() { if (!board.promo.hidden) board.promo.querySelector('.x').click(); else head.querySelector('form button').click(); },
  controls: () => [['arrows', 'Move around'], ['a', 'Pick up and put down'], ['b', 'Let go, or back'], ['y', 'Board or buttons'], [['lb', 'rb'], 'Move back and forward']],
});

window.neoChess = { mode: () => mode };
