// Rocket League Tracker.
//
// While this page is open on the PC you play on, it listens to Rocket League's
// official Stats API (a WebSocket the game serves on this computer, port 49124)
// and logs every match by itself: playlist, win or loss, score, goals, saves.
// After a ranked match it asks for your new MMR (one number, pre-filled), and
// draws your MMR over time per playlist, with the rank lines from the MMR
// calculator, which now lives in this tool's Calculator tab.
// Everything is stored in this browser (localStorage); Export makes a backup.
(() => {
  const $ = id => document.getElementById(id);
  const dialog = $('rank');
  if (!dialog) return;

  // ---------- data ----------
  const KEY = 'neo-rl-v1';
  let db;
  try { db = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { db = {}; }
  db.matches ||= [];
  db.mmr ||= {};
  db.me ||= null;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {} };

  const PLAYLISTS = {
    1: 'Casual 1v1', 2: 'Casual 2v2', 3: 'Casual 3v3', 4: 'Casual Chaos', 6: 'Private match', 10: '1v1 Duel', 11: '2v2 Doubles', 13: '3v3 Standard',
    22: 'Tournament', 27: 'Hoops', 28: 'Rumble', 29: 'Dropshot', 30: 'Snow Day', 34: 'Tournament',
  };
  const RANKED = { 11: '2v2', 13: '3v3', 10: '1v1', 27: 'Hoops', 28: 'Rumble', 29: 'Dropshot', 30: 'Snow Day' };
  const FLOORS = { '2v2': 0, '3v3': 1, '1v1': 2 };   // rows of the calculator's rank table
  const playlistName = id => PLAYLISTS[id] || (id != null ? `Playlist ${id}` : 'Unknown playlist');
  const lastMmr = key => (db.mmr[key] || []).at(-1)?.v;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const ago = t => {
    const s = (Date.now() - t) / 1000;
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
    return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  };
  function rankOf(key, v) {
    // Uses the calculator's tables (mmr.js) to name the rank for an MMR.
    if (!(key in FLOORS) || typeof floors === 'undefined' || v == null) return null;
    const table = floors[FLOORS[key]];
    const i = table.findLastIndex(x => x <= v);
    if (i < 0) return null;
    const r = Math.floor(i / 4);
    return { rank: r, name: nameOf(r), div: r === 21 ? '' : ['I', 'II', 'III', 'IV'][i % 4] };
  }

  // ---------- the dialog: tabs ----------
  const tabs = [...dialog.querySelectorAll('[data-tab]')];
  const panels = [...dialog.querySelectorAll('[data-panel]')];
  function showTab(name) {
    for (const t of tabs) { const on = t.dataset.tab === name; t.classList.toggle('on', on); t.setAttribute('aria-selected', on); }
    for (const p of panels) p.hidden = p.dataset.panel !== name;
    if (name === 'history') drawHistory();
    if (name === 'calc') prefillCalculator();
    try { localStorage.setItem('neo-rl-tab', name); } catch {}
  }
  tabs.forEach(t => t.addEventListener('click', () => showTab(t.dataset.tab)));
  let firstTab = 'live';
  try { firstTab = localStorage.getItem('neo-rl-tab') || 'live'; } catch {}
  queueMicrotask(() => new MutationObserver(() => {
    if (!prompt.hidden) placePrompt();
    if (dialog.open) { renderLive(); if (!$('rl-history').hidden) drawHistory(); }
  }).observe(dialog, { attributes: true, attributeFilter: ['open'] }));

  // ---------- connection to the game ----------
  const PORT = 49124;
  let ws = null, status = 'offline', retry = null, everConnected = false, lastPacket = 0;
  let live = null;   // the match in progress
  function connect() {
    clearTimeout(retry);
    if (ws && ws.readyState <= 1) return;
    status = status === 'offline' ? 'connecting' : status;
    renderStatus();
    try { ws = new WebSocket(`ws://127.0.0.1:${PORT}`); } catch { return scheduleRetry(); }
    ws.onopen = () => { everConnected = true; if (!db.linked) { db.linked = true; save(); } status = 'connected'; renderStatus(); renderLive(); };
    ws.onmessage = e => {
      lastPacket = Date.now();
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }
      let data = msg.Data;
      if (typeof data === 'string') { try { data = JSON.parse(data); } catch {} }
      handle(msg.Event, data || {});
    };
    ws.onclose = () => { ws = null; status = 'offline'; if (live) live = null; renderStatus(); renderLive(); scheduleRetry(); };
    ws.onerror = () => {};
  }
  function scheduleRetry() { clearTimeout(retry); retry = setTimeout(connect, everConnected ? 3000 : 5000); }
  // Once this browser has met the game, start listening as soon as the page is open, so matches are logged even
  // with the tracker closed. Everyone else is left alone until they open it: Chrome asks permission for this.
  const inWindow = document.documentElement.classList.contains('in-os');   // NEO OS frames this page for every app
  if (db.linked || db.matches.length) { if (!inWindow) connect(); }
  new MutationObserver(() => { if (dialog.open && !ws) connect(); }).observe(dialog, { attributes: true, attributeFilter: ['open'] });

  function newMatch(guid) {
    return { guid: guid || null, started: Date.now(), playlist: null, teams: [], players: new Map(), seen: new Map(), time: null, overtime: false, updates: 0 };
  }
  function handle(event, d) {
    switch (event) {
      case 'MatchCreated':
      case 'MatchInitialized':
        if (!live || (d.MatchGuid && live.guid !== d.MatchGuid)) live = newMatch(d.MatchGuid);
        status = 'match';
        break;
      case 'UpdateState': {
        const g = d.Game || {};
        if (!live || (d.MatchGuid && live.guid && live.guid !== d.MatchGuid)) live = newMatch(d.MatchGuid);
        live.guid ||= d.MatchGuid || null;
        live.updates++;
        if (g.PlaylistId != null) live.playlist = g.PlaylistId;
        live.teams = g.Teams || live.teams;
        live.time = g.TimeSeconds;
        live.overtime = !!g.bOvertime;
        live.arena = g.Arena || live.arena;
        for (const p of d.Players || []) live.players.set(p.PrimaryId || p.Name, p);
        // The car the camera follows during live play is almost always yours; count it to work out who you are.
        if (g.bHasTarget && g.Target && !g.bReplay) {
          const k = `${g.Target.Name}|${g.Target.TeamNum}`;
          live.seen.set(k, (live.seen.get(k) || 0) + 1);
        }
        status = 'match';
        break;
      }
      case 'MatchEnded':
        if (live) finish(live, d.WinnerTeamNum);
        break;
      case 'MatchDestroyed':
        live = null;
        status = ws ? 'connected' : 'offline';
        break;
    }
    renderStatus();
    renderLiveSoon();
  }

  function whoAmI(m) {
    const players = [...m.players.values()];
    if (db.me) {
      const p = players.find(x => (db.me.id && x.PrimaryId === db.me.id) || x.Name === db.me.name);
      if (p) return p;
    }
    let best = null, n = 0;
    for (const [k, c] of m.seen) if (c > n) { n = c; best = k; }
    if (!best) return null;
    const [name, team] = best.split('|');
    const p = players.find(x => x.Name === name && String(x.TeamNum) === team);
    if (p && !db.me) { db.me = { id: p.PrimaryId || null, name: p.Name, guessed: true }; save(); }
    return p || null;
  }

  function finish(m, winnerTeam) {
    if (m.done) return;
    m.done = true;
    if (m.guid && db.matches.some(x => x.guid === m.guid)) return;
    const me = whoAmI(m);
    const mine = me ? me.TeamNum : null;
    const score = t => m.teams.find(x => x.TeamNum === t)?.Score ?? null;
    const record = {
      guid: m.guid, t: Date.now(), playlist: m.playlist,
      win: mine != null && winnerTeam != null ? mine === winnerTeam : null,
      us: mine != null ? score(mine) : null, them: mine != null ? score(1 - mine) : null,
      overtime: m.overtime, arena: m.arena || null,
      me: me ? { name: me.Name, goals: me.Goals, assists: me.Assists, saves: me.Saves, shots: me.Shots, score: me.Score, demos: me.Demos } : null,
      noState: m.updates === 0,
    };
    db.matches.push(record);
    if (db.matches.length > 5000) db.matches.splice(0, db.matches.length - 5000);
    save();
    if (RANKED[record.playlist]) askMmr(record);
    renderLive();
  }

  // ---------- asking for MMR after a ranked match ----------
  const prompt = $('rl-prompt');
  let promptFor = null;
  // While the tracker is open everything outside it is inert, so the card moves
  // inside the Live tab; with the tracker closed it floats over the page.
  function placePrompt() {
    if (dialog.open) {
      prompt.classList.add('in-dialog');
      $('rl-live').prepend(prompt);
    } else {
      prompt.classList.remove('in-dialog');
      document.body.append(prompt);
    }
  }
  function askMmr(record) {
    promptFor = record;
    const key = RANKED[record.playlist];
    const prev = lastMmr(key);
    $('rl-prompt-title').textContent = `${record.win === true ? 'Win' : record.win === false ? 'Loss' : 'Match over'} · ${key}`;
    $('rl-prompt-q').textContent = `What's your ${key} MMR now?`;
    const input = $('rl-prompt-input');
    input.value = prev != null ? prev : '';
    prompt.classList.remove('win', 'loss');
    if (record.win != null) prompt.classList.add(record.win ? 'win' : 'loss');
    placePrompt();
    if (dialog.open) showTab('live');
    prompt.hidden = false;
    requestAnimationFrame(() => prompt.classList.add('show'));
    setTimeout(() => { input.focus({ preventScroll: true }); input.select(); }, 60);
  }
  function closePrompt() {
    prompt.classList.remove('show');
    setTimeout(() => { prompt.hidden = true; }, 250);
    promptFor = null;
  }
  $('rl-prompt-form').addEventListener('submit', e => {
    e.preventDefault();
    const v = parseInt($('rl-prompt-input').value, 10);
    if (promptFor && Number.isFinite(v) && v >= -100 && v < 10000) {
      const key = RANKED[promptFor.playlist];
      promptFor.mmr = v;
      (db.mmr[key] ||= []).push({ t: promptFor.t, v });
      save();
      renderLive();
      if (!$('rl-history').hidden) drawHistory();
    }
    closePrompt();
  });
  $('rl-prompt-skip').addEventListener('click', closePrompt);

  // ---------- Live tab ----------
  function renderStatus() {
    const pill = $('rl-status');
    const text = {
      offline: everConnected ? 'Rocket League closed' : 'Not connected',
      connecting: 'Looking for Rocket League…',
      connected: 'Connected · waiting for a match',
      match: 'Connected · match in progress',
    }[status];
    pill.className = 'rl-pill ' + status;
    pill.querySelector('span').textContent = text;
    document.querySelectorAll('.rl-dot').forEach(d => { d.className = 'rl-dot ' + status; });
  }
  let liveQueued = false;
  function renderLiveSoon() { if (!liveQueued && dialog.open) { liveQueued = true; requestAnimationFrame(() => { liveQueued = false; renderLive(); }); } }

  function sessionStats() {
    // A session is everything since the last gap of more than 2 hours.
    const ms = db.matches;
    let start = ms.length;
    for (let i = ms.length - 1; i >= 0; i--) {
      if (i < ms.length - 1 && ms[i + 1].t - ms[i].t > 2 * 3600e3) break;
      if (Date.now() - ms[i].t > 2 * 3600e3 && i === ms.length - 1) break;
      start = i;
    }
    const s = ms.slice(start);
    const w = s.filter(m => m.win === true).length, l = s.filter(m => m.win === false).length;
    let streak = 0, kind = null;
    for (let i = ms.length - 1; i >= 0; i--) {
      if (ms[i].win == null) continue;
      if (kind == null) kind = ms[i].win;
      if (ms[i].win !== kind) break;
      streak++;
    }
    return { s, w, l, streak, kind };
  }

  function renderLive() {
    if (!dialog.open) return;
    const setup = $('rl-setup');
    setup.hidden = status !== 'offline' && status !== 'connecting';
    $('rl-setup-lead').textContent = everConnected
      ? 'Start Rocket League and this page will pick it up again.'
      : "Rocket League needs one setting changed before this page can see your matches. It's a one-time thing:";
    $('rl-steps').hidden = everConnected;

    // The match in progress.
    const cur = $('rl-current');
    if (live && status === 'match') {
      const me = db.me && [...live.players.values()].find(p => (db.me.id && p.PrimaryId === db.me.id) || p.Name === db.me.name);
      const mine = me ? me.TeamNum : 0;
      const sc = t => live.teams.find(x => x.TeamNum === t)?.Score ?? 0;
      const t = live.time != null ? `${live.overtime ? '+' : ''}${Math.floor(live.time / 60)}:${String(Math.floor(live.time % 60)).padStart(2, '0')}` : '';
      cur.innerHTML = `<div class="rl-now"><span class="rl-live-tag">LIVE</span><b>${esc(playlistName(live.playlist))}</b><span class="rl-clock">${t}</span></div>
        <div class="rl-score"><span class="us">${sc(mine)}</span><i>–</i><span class="them">${sc(1 - mine)}</span></div>
        ${me ? `<div class="rl-mine">${me.Goals ?? 0} goals · ${me.Assists ?? 0} assists · ${me.Saves ?? 0} saves · ${me.Score ?? 0} pts</div>` : ''}`;
      cur.hidden = false;
    } else cur.hidden = true;

    // You.
    $('rl-me').innerHTML = db.me
      ? `Tracking as <b>${esc(db.me.name)}</b>${db.me.guessed ? ' (worked out from your camera)' : ''} · <button type="button" class="rl-link" id="rl-change-me">Change</button>`
      : 'Your name is worked out automatically during your first match.';
    $('rl-change-me')?.addEventListener('click', changeMe);

    // This session.
    const ss = sessionStats();
    $('rl-session').innerHTML = ss.s.length
      ? `<div class="rl-stat"><b class="w">${ss.w}</b><span>Wins</span></div><div class="rl-stat"><b class="l">${ss.l}</b><span>Losses</span></div>
         <div class="rl-stat"><b>${ss.w + ss.l ? Math.round(100 * ss.w / (ss.w + ss.l)) : 0}%</b><span>Win rate</span></div>
         <div class="rl-stat"><b class="${ss.kind ? 'w' : 'l'}">${ss.streak ? ss.streak + (ss.kind ? 'W' : 'L') : '–'}</b><span>Streak</span></div>`
      : '<p class="rl-empty">No matches this session yet.</p>';

    // Recent matches.
    const recent = db.matches.slice(-10).reverse();
    $('rl-recent').innerHTML = recent.length ? recent.map(m => {
      const key = RANKED[m.playlist];
      const res = m.win === true ? '<span class="rl-res w">W</span>' : m.win === false ? '<span class="rl-res l">L</span>' : '<span class="rl-res">?</span>';
      return `<li>${res}<div class="rl-m"><b>${esc(playlistName(m.playlist))}${m.us != null ? ` · ${m.us}–${m.them}${m.overtime ? ' OT' : ''}` : ''}</b>
        <span>${m.me ? `${m.me.goals ?? 0}G ${m.me.assists ?? 0}A ${m.me.saves ?? 0}S · ${m.me.score ?? 0} pts · ` : ''}${ago(m.t)}</span></div>
        ${key ? (m.mmr != null ? `<span class="rl-mmr">${m.mmr}</span>` : `<button type="button" class="rl-link" data-mmr="${m.t}">Add MMR</button>`) : ''}</li>`;
    }).join('') : '<li class="rl-empty">Matches you play show up here automatically.</li>';
    $('rl-recent').querySelectorAll('[data-mmr]').forEach(b => b.onclick = () => askMmr(db.matches.find(m => String(m.t) === b.dataset.mmr)));
    if (db.matches.at(-1)?.noState) $('rl-warn').hidden = false;
  }

  function changeMe() {
    const names = new Map();
    for (const m of [live].filter(Boolean)) for (const p of m.players.values()) names.set(p.Name, p.PrimaryId || null);
    const entered = window.prompt('Your Rocket League name, exactly as it shows in matches:', db.me?.name || [...names.keys()][0] || '');
    if (!entered) return;
    db.me = { id: names.get(entered.trim()) || null, name: entered.trim(), guessed: false };
    save();
    renderLive();
  }

  setInterval(() => { if (dialog.open && !$('rl-live').hidden) renderLive(); }, 30000);

  // Copy the settings block for the game's config file.
  $('rl-copy-ini').addEventListener('click', async () => {
    const text = '[TAGame.MatchStatsExporter_TA]\nPacketSendRate=10\nPort=49123\nWebPort=49124';
    try { await navigator.clipboard.writeText(text); $('rl-copy-ini').textContent = 'Copied'; } catch { $('rl-copy-ini').textContent = 'Select and copy it'; }
    setTimeout(() => { $('rl-copy-ini').textContent = 'Copy'; }, 1500);
  });
  $('rl-retry').addEventListener('click', () => { status = 'connecting'; connect(); });

  // ---------- History tab ----------
  const histSel = $('rl-hist-playlist');
  const canvas = $('rl-chart');
  function histKey() { return histSel.value; }
  histSel.addEventListener('change', drawHistory);
  addEventListener('resize', () => { if (dialog.open && !$('rl-history').hidden) drawHistory(); });

  function drawHistory() {
    const key = histKey();
    const pts = (db.mmr[key] || []).slice().sort((a, b) => a.t - b.t);
    const games = db.matches.filter(m => RANKED[m.playlist] === key && m.win != null);
    const wins = games.filter(m => m.win).length;
    const cur = pts.at(-1)?.v, peak = pts.length ? Math.max(...pts.map(p => p.v)) : null;
    // Change since the start of the latest session.
    let change = null;
    if (pts.length > 1) {
      let i = pts.length - 1;
      while (i > 0 && pts[i].t - pts[i - 1].t < 2 * 3600e3) i--;
      change = cur - (i > 0 ? pts[i - 1].v : pts[0].v);
    }
    const r = rankOf(key, cur);
    $('rl-hist-stats').innerHTML = `
      <div class="rl-stat"><b>${cur ?? '–'}</b><span>${r ? `${esc(r.name)}${r.div ? ' · Div ' + r.div : ''}` : 'Current MMR'}</span></div>
      <div class="rl-stat"><b>${peak ?? '–'}</b><span>Peak</span></div>
      <div class="rl-stat"><b class="${change > 0 ? 'w' : change < 0 ? 'l' : ''}">${change == null ? '–' : (change > 0 ? '+' : '') + change}</b><span>Last session</span></div>
      <div class="rl-stat"><b>${games.length ? Math.round(100 * wins / games.length) + '%' : '–'}</b><span>${games.length} games</span></div>`;
    $('rl-hist-empty').hidden = pts.length > 1;

    // The chart.
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w) return;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    const c = canvas.getContext('2d');
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, w, h);
    if (pts.length < 2) return;
    const pad = { l: 56, r: 12, t: 14, b: 28 };
    let lo = Math.min(...pts.map(p => p.v)), hi = Math.max(...pts.map(p => p.v));
    const span = Math.max(40, hi - lo);
    lo -= span * .15; hi += span * .15;
    const t0 = pts[0].t, t1 = pts.at(-1).t;
    // Spread points evenly by match, not by time, so long breaks don't squash the line.
    const X = i => pad.l + (w - pad.l - pad.r) * (pts.length === 1 ? .5 : i / (pts.length - 1));
    const Y = v => pad.t + (h - pad.t - pad.b) * (1 - (v - lo) / (hi - lo));
    c.font = '16px "NEO Pixel 8", sans-serif';
    // Rank divisions as faint bands, tiers labelled.
    if (key in FLOORS && typeof floors !== 'undefined') {
      const table = floors[FLOORS[key]];
      table.forEach((f, i) => {
        if (f < lo || f > hi) return;
        const y = Y(f), tierStart = i % 4 === 0;
        c.strokeStyle = tierStart ? 'rgba(255,255,255,.22)' : 'rgba(255,255,255,.07)';
        c.setLineDash(tierStart ? [] : [3, 4]);
        c.beginPath(); c.moveTo(pad.l, y); c.lineTo(w - pad.r, y); c.stroke();
        if (tierStart) {
          c.fillStyle = 'rgba(255,255,255,.55)';
          c.textAlign = 'right';
          c.fillText(nameOf(i / 4), w - pad.r - 4, Math.round(y) - 6);
        }
      });
      c.setLineDash([]);
    }
    // Axis labels.
    c.fillStyle = 'rgba(255,255,255,.5)';
    c.textAlign = 'right';
    for (let k = 0; k <= 3; k++) {
      const v = Math.round(lo + (hi - lo) * k / 3);
      c.fillText(v, pad.l - 8, Math.round(Y(v)) + 6);
    }
    c.textAlign = 'left';
    c.fillText(new Date(t0).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), pad.l, h - 7);
    c.textAlign = 'right';
    c.fillText(new Date(t1).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), w - pad.r, h - 7);
    // The line, with a soft fill under it.
    const path = new Path2D();
    pts.forEach((p, i) => (i ? path.lineTo(X(i), Y(p.v)) : path.moveTo(X(i), Y(p.v))));
    const area = new Path2D(path);
    area.lineTo(X(pts.length - 1), h - pad.b);
    area.lineTo(X(0), h - pad.b);
    area.closePath();
    const g = c.createLinearGradient(0, pad.t, 0, h - pad.b);
    g.addColorStop(0, 'rgba(255,90,110,.35)');
    g.addColorStop(1, 'rgba(255,90,110,0)');
    c.fillStyle = g;
    c.fill(area);
    c.strokeStyle = '#ff5a6e';
    c.lineWidth = 2.2;
    c.lineJoin = 'round';
    c.stroke(path);
    if (pts.length <= 60) {
      pts.forEach((p, i) => {
        c.fillStyle = '#fff';
        c.beginPath(); c.arc(X(i), Y(p.v), 2.6, 0, Math.PI * 2); c.fill();
      });
    }
    const pi = pts.findIndex(p => p.v === peak);
    c.fillStyle = '#ffd23f';
    c.beginPath(); c.arc(X(pi), Y(peak), 4, 0, Math.PI * 2); c.fill();
  }

  // Add an MMR reading by hand.
  $('rl-add-form').addEventListener('submit', e => {
    e.preventDefault();
    const v = parseInt($('rl-add-value').value, 10);
    if (!Number.isFinite(v) || v < -100 || v > 9999) return;
    (db.mmr[histKey()] ||= []).push({ t: Date.now(), v });
    save();
    $('rl-add-value').value = '';
    drawHistory();
  });

  // Backup and restore.
  $('rl-export').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(db, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `rocket-league-tracker-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $('rl-import').addEventListener('change', async e => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!Array.isArray(data.matches) || typeof data.mmr !== 'object') throw new Error();
      // Merge: keep every match and MMR reading from both, without duplicates.
      const seen = new Set(db.matches.map(m => m.guid || m.t));
      for (const m of data.matches) if (!seen.has(m.guid || m.t)) db.matches.push(m);
      db.matches.sort((a, b) => a.t - b.t);
      for (const [k, list] of Object.entries(data.mmr)) {
        const have = new Set((db.mmr[k] ||= []).map(p => p.t + ':' + p.v));
        for (const p of list) if (!have.has(p.t + ':' + p.v)) db.mmr[k].push(p);
        db.mmr[k].sort((a, b) => a.t - b.t);
      }
      db.me ||= data.me || null;
      save();
      drawHistory();
      renderLive();
      $('rl-import-label').textContent = 'Imported ✓';
    } catch {
      $('rl-import-label').textContent = "That file isn't a tracker backup";
    }
    setTimeout(() => { $('rl-import-label').textContent = 'Import'; }, 2000);
    e.target.value = '';
  });

  // ---------- Calculator tab: start from your latest MMR ----------
  function prefillCalculator() {
    const sel = $('playlist'), keys = ['2v2', '3v3', '1v1'];
    const key = keys[sel.selectedIndex];
    const v = lastMmr(key);
    if (v != null && $('rating').dataset.touched !== '1') {
      $('rating').value = v;
      $('rating').dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
  $('rating').addEventListener('input', e => { if (e.isTrusted) e.target.dataset.touched = '1'; });
  $('playlist').addEventListener('change', () => { $('rating').dataset.touched = ''; prefillCalculator(); });

  showTab(firstTab);
  renderStatus();
  // For testing in the browser console.
  window.__rl = { db, handle, get status() { return status; } };
})();
