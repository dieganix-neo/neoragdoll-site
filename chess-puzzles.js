// Infinite Puzzles: real Lichess puzzles (CC0), picked to match your puzzle
// rating. Solve one and your rating and streak go up, so the next one is a
// little harder; miss one and they ease off.

import { Chess } from '/vendor/chessjs.js?v=20261219005910';

const BANDS = [400, 600, 800, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2400, 2600, 2800];
const bandCache = new Map();
function loadBand(b) {
  if (!bandCache.has(b)) bandCache.set(b, fetch(`/chess/puzzles/${b}.json`).then(r => r.json()).catch(() => { bandCache.delete(b); return []; }));
  return bandCache.get(b);
}
const bandFor = r => BANDS.reduce((best, b) => (r >= b ? b : best), BANDS[0]);
const themeName = t => ({ mateIn1: 'Mate in 1', mateIn2: 'Mate in 2', mateIn3: 'Mate in 3', mateIn4: 'Mate in 4', mateIn5: 'Mate in 5', oneMove: 'One move', backRankMate: 'Back rank mate', smotheredMate: 'Smothered mate', xRayAttack: 'X-ray attack', enPassant: 'En passant' }[t] || t.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase()));
const HIDE_THEMES = new Set(['short', 'long', 'veryLong', 'crushing', 'advantage', 'equality', 'middlegame', 'opening', 'endgame', 'mate']);

export function createPuzzles({ board, panel, sound, store, esc, setEval, renderPlayers, ICON }) {
  const S = {
    rating: store.get('puzzle-rating', 600),
    streak: store.get('puzzle-streak', 0),
    best: store.get('puzzle-best', 0),
    solved: store.get('puzzle-solved', 0),
    seen: new Set(store.get('puzzle-seen', [])),
    recent: store.get('puzzle-recent', []),   // [{ ok, d }]
    cur: null,
    active: false,
    timers: [],
  };
  const save = () => {
    store.set('puzzle-rating', S.rating); store.set('puzzle-streak', S.streak); store.set('puzzle-best', S.best);
    store.set('puzzle-solved', S.solved); store.set('puzzle-seen', [...S.seen].slice(-4000)); store.set('puzzle-recent', S.recent.slice(-24));
  };
  const later = (fn, ms) => { const t = setTimeout(fn, ms); S.timers.push(t); };
  const clearTimers = () => { S.timers.forEach(clearTimeout); S.timers = []; };

  async function pick() {
    // Harder as your rating climbs, with an extra nudge for a hot streak.
    const target = S.rating + Math.min(S.streak, 10) * 12 + Math.round((Math.random() - 0.5) * 60);
    const b = bandFor(Math.max(400, target));
    let list = await loadBand(b);
    const neighbour = target - b > 100 ? BANDS[BANDS.indexOf(b) + 1] : BANDS[BANDS.indexOf(b) - 1];
    if (neighbour) list = list.concat(await loadBand(neighbour));
    let pool = list.filter(p => !S.seen.has(p[0]));
    if (pool.length < 5) { for (const p of list) S.seen.delete(p[0]); pool = list; }
    pool.sort((a, b) => Math.abs(a[3] - target) - Math.abs(b[3] - target));
    const p = pool[Math.floor(Math.random() * Math.min(8, pool.length))];
    return { id: p[0], fen: p[1], moves: p[2].split(' '), rating: p[3], themes: p[4] ? p[4].split(' ') : [] };
  }

  async function next() {
    clearTimers();
    S.cur = null;
    renderPanel('loading');
    const p = await pick();
    if (!S.active) return;
    S.seen.add(p.id);
    const chess = new Chess(p.fen);
    const you = chess.turn() === 'w' ? 'black' : 'white';
    S.cur = { ...p, chess, step: 0, state: 'intro', failed: false, you: you[0], hint: 0, wrong: null };
    board.setArrows([]); board.setBadge(null); board.setHighlights([]);
    board.setOrientation(you);
    board.setPosition(p.fen, { animate: false });
    renderPanel();
    later(() => { playOpponent(); S.cur.state = 'playing'; renderPanel(); }, 700);
  }

  function show(lastMove) {
    const c = S.cur.chess;
    const check = c.inCheck() ? c.findPiece({ type: 'k', color: c.turn() })[0] : null;
    board.setPosition(c.fen(), { lastMove, check });
  }
  function apply(uci) {
    const c = S.cur.chess;
    const mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    sound.play(c.inCheck() ? 'check' : mv.captured ? 'capture' : /O-O/.test(mv.san) ? 'castle' : mv.promotion ? 'promote' : 'move');
    show([mv.from, mv.to]);
    return mv;
  }
  function playOpponent() {
    const cur = S.cur;
    if (!cur || cur.step >= cur.moves.length) return;
    apply(cur.moves[cur.step]);
    cur.step++;
  }

  function rate(ok) {
    const cur = S.cur;
    const E = 1 / (1 + Math.pow(10, (cur.rating - S.rating) / 400));
    const K = S.solved + S.recent.length < 20 ? 40 : 24;
    const d = ok ? Math.max(1, Math.round(K * (1 - E))) : -Math.max(1, Math.round(K * E));
    S.rating = Math.max(100, S.rating + d);
    cur.delta = d;
    S.recent.push({ ok, d });
    if (ok) { S.streak++; S.solved++; S.best = Math.max(S.best, S.streak); } else S.streak = 0;
    save();
  }
  function fail() {
    if (S.cur.failed) return;
    S.cur.failed = true;
    rate(false);
  }

  function onMove(from, to, promotion) {
    const cur = S.cur;
    if (!cur || cur.state !== 'playing') return;
    const uci = from + to + (promotion || '');
    const expected = cur.moves[cur.step];
    const test = new Chess(cur.chess.fen());
    test.move({ from, to, promotion });
    const ok = uci === expected || test.isCheckmate();
    board.setArrows([]); board.setHighlights([]);
    if (ok) {
      apply(uci);
      cur.step++;
      board.setBadge({ sq: to, cls: 'best' });
      if (cur.step >= cur.moves.length) return solved();
      cur.state = 'opponent';
      renderPanel('good');
      later(() => { board.setBadge(null); playOpponent(); cur.state = 'playing'; renderPanel('good'); }, 450);
    } else {
      cur.wrongFen = cur.chess.fen();
      apply(uci);
      board.setBadge({ sq: to, cls: 'blunder' });
      sound.play('wrong');
      fail();
      cur.state = 'wrong';
      renderPanel();
    }
  }

  function retry() {
    const cur = S.cur;
    if (!cur || cur.state !== 'wrong') return;
    cur.chess.undo();
    board.setBadge(null);
    const h = cur.chess.history({ verbose: true }).at(-1);
    show(h ? [h.from, h.to] : null);
    cur.state = 'playing';
    renderPanel();
  }

  function solved() {
    const cur = S.cur;
    cur.state = 'solved';
    if (!cur.failed) rate(true);
    sound.play(cur.failed ? 'notify' : 'solved');
    renderPanel();
  }

  function hint() {
    const cur = S.cur;
    if (!cur || cur.state !== 'playing') return;
    const exp = cur.moves[cur.step];
    cur.hint++;
    fail();
    if (cur.hint === 1) board.setHighlights([{ sq: exp.slice(0, 2), cls: 'hint' }]);
    else board.setArrows([{ from: exp.slice(0, 2), to: exp.slice(2, 4), color: '#81b64ccc' }]);
    renderPanel();
  }

  function solution() {
    const cur = S.cur;
    if (!cur || !['playing', 'wrong'].includes(cur.state)) return;
    if (cur.state === 'wrong') cur.chess.undo();
    fail();
    cur.state = 'showing';
    board.setBadge(null); board.setHighlights([]); board.setArrows([]);
    renderPanel();
    const step = () => {
      if (cur !== S.cur) return;
      if (cur.step >= cur.moves.length) { cur.state = 'solved'; renderPanel(); return; }
      const uci = cur.moves[cur.step];
      apply(uci);
      cur.step++;
      later(step, 750);
    };
    later(step, 300);
  }

  function renderPanel(flash) {
    if (!S.active) return;
    const cur = S.cur;
    const side = cur ? (cur.you === 'w' ? 'White' : 'Black') : '';
    let box;
    if (!cur || flash === 'loading') box = `<div class="pz-box"><span class="pz-ico"></span><div><b>Loading puzzle…</b></div></div>`;
    else if (cur.state === 'wrong') box = `<div class="pz-box bad"><span class="pz-ico">${ICON('blunder')}</span><div><b>Incorrect</b><span>That's not the move. Try again or see the solution.</span></div></div>`;
    else if (cur.state === 'solved') box = `<div class="pz-box good"><span class="pz-ico">${ICON('best')}</span><div><b>${cur.failed ? 'Puzzle complete' : 'Solved!'}</b><span>${cur.failed ? 'Have another go at the next one.' : 'Nice work. The next one is a little harder.'}</span></div></div>`;
    else if (cur.state === 'showing') box = `<div class="pz-box"><span class="pz-ico">${ICON('book')}</span><div><b>Solution</b><span>Watch the winning line.</span></div></div>`;
    else if (flash === 'good') box = `<div class="pz-box good"><span class="pz-ico">${ICON('best')}</span><div><b>Best move!</b><span>Keep going…</span></div></div>`;
    else box = `<div class="pz-box turn ${cur.you}"><span class="pz-king ${cur.you}"></span><div><b>${side} to move</b><span>Find the best move for ${side.toLowerCase()}.</span></div></div>`;

    const done = cur && cur.state === 'solved';
    const delta = cur?.delta ?? null;
    const dots = S.recent.slice(-12).map(r => `<i class="${r.ok ? 'ok' : 'no'}" title="${r.d > 0 ? '+' : ''}${r.d}"></i>`).join('');
    const themes = cur && (done || cur.state === 'showing') ? cur.themes.filter(t => !HIDE_THEMES.has(t)).slice(0, 4).map(t => `<span>${esc(themeName(t))}</span>`).join('') : '';
    panel.innerHTML = `
    <div class="ch-card pz">
      <h3 class="ch-title"><span class="ch-title-icon pz-title-icon"></span>Puzzles<button type="button" class="ch-link" id="pz-sound" aria-label="Sound">${sound.muted ? 'Sound off' : 'Sound on'}</button></h3>
      ${box}
      <div class="pz-stats">
        <div><span>Rating</span><b>${S.rating}${delta != null ? `<em class="${delta >= 0 ? 'up' : 'down'}">${delta >= 0 ? '+' : ''}${delta}</em>` : ''}</b></div>
        <div><span>Streak</span><b class="pz-fire">${S.streak}</b></div>
        <div><span>Best streak</span><b>${S.best}</b></div>
        <div><span>Solved</span><b>${S.solved}</b></div>
      </div>
      <div class="pz-dots" aria-label="Recent results">${dots}</div>
      <p class="pz-meta">${cur ? (done || cur.state === 'showing' ? `Puzzle rating <b>${cur.rating}</b>` : 'Puzzle rating hidden until solved') : ''}${themes ? `<span class="pz-themes">${themes}</span>` : ''}</p>
      <div class="pz-actions">
        ${cur?.state === 'wrong' ? `<button type="button" class="ch-btn" id="pz-retry">Retry</button>` : ''}
        ${cur && ['playing', 'wrong'].includes(cur.state) ? `<button type="button" class="ch-btn" id="pz-hint"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/></svg>Hint</button><button type="button" class="ch-btn" id="pz-sol">Solution</button>` : ''}
        <button type="button" class="ch-btn primary ${done ? 'big' : ''}" id="pz-next">${done ? 'Next puzzle' : 'Skip'}</button>
      </div>
      <p class="pz-note">Puzzles from the <a href="https://database.lichess.org/#puzzles" target="_blank" rel="noopener">Lichess puzzle database</a>. Hints and skips count as a miss.</p>
      <button type="button" class="ch-link pz-reset" id="pz-reset">Reset puzzle rating</button>
    </div>`;
    panel.querySelector('#pz-next').onclick = () => { if (cur && !['solved', 'showing'].includes(cur.state)) fail(); next(); };
    panel.querySelector('#pz-retry')?.addEventListener('click', retry);
    panel.querySelector('#pz-hint')?.addEventListener('click', hint);
    panel.querySelector('#pz-sol')?.addEventListener('click', solution);
    panel.querySelector('#pz-sound').onclick = () => { sound.toggle(); renderPanel(flash); };
    panel.querySelector('#pz-reset').onclick = () => {
      if (!confirm('Reset your puzzle rating, streaks and history?')) return;
      Object.assign(S, { rating: 600, streak: 0, best: 0, solved: 0, recent: [], seen: new Set() });
      save(); next();
    };
  }

  return {
    canMove: () => S.cur?.state === 'playing',
    onMove,
    enter() {
      S.active = true;
      setEval(null, false);
      renderPlayers(null);
      if (!S.cur) return next();
      board.setOrientation(S.cur.you === 'w' ? 'white' : 'black');
      const h = S.cur.chess.history({ verbose: true }).at(-1);
      show(h ? [h.from, h.to] : null);
      if (S.cur.state === 'intro' || S.cur.state === 'opponent' || S.cur.state === 'showing') return next();
      renderPanel();
    },
    leave() { S.active = false; clearTimers(); if (S.cur && ['intro', 'opponent', 'showing'].includes(S.cur.state)) S.cur = null; },
  };
}
