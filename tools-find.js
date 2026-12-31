// Search on the All Apps page, and the row of apps used last.
// Type anywhere, press / or Ctrl K to search; Enter opens the first match, Escape clears.
// id: the app's name in os.js, for the list both pages share (neoRecent in tools-cards.js). words: what else finds it.
(() => {
  if (document.documentElement.classList.contains('in-os')) return;   // a window of NEO OS shows one app, not the list
  const APPS = {
    'chess-open': ['chess', 'puzzles review trainer coach stockfish board game'],
    'tower-open': ['caped-cat', 'game caped cat dungeon sword bow zombies boss'],
    'lives-open': ['nine-lives', 'game zombie zombies survival waves sentry guns co-op coop online two players neo creed cat'],
    'typetest-open': ['typing-test', 'wpm speed monkeytype keyboard'],
    'notes-open': ['notes', 'write text notepad list places coordinates minecraft'],
    'worldmap-open': ['world-map', 'minecraft server chat 3d players mobs'],
    'krillion-open': ['krillion', 'game rarest answer quiz'],
    'marrow-open': ['marrow-lane', 'horror game scary tube station london underground ps1 signalman train'],
    'ragdoll-open': ['ragdoll-lab', 'game physics active ragdoll playground sandbox puzzle web swing white guy neo'],
    'flight-open': ['flight-simulator', 'game plane fly pilot jet airport islands'],
    'flappy-open': ['flappy-cat', 'game bird ragdoll arcade'],
    'games-open': ['', 'mini game blocks snake 2048 minesweeper deep miner play arcade'],
    'units-open': ['unit-converter', 'weight length temperature kg lb miles'],
    'seedmap-open': ['seed-map', 'minecraft biomes villages structures'],
    'nether-open': ['nether-calculator', 'minecraft portal coordinates'],
    'convert': ['file-converter', 'png jpg heic mp3 mp4 image photo audio video'],
    'letters-open': ['cool-letters', 'fancy text font cursive'],
    'reaction-open': ['reaction-test', 'speed reflex'],
    'cps-open': ['cps-test', 'clicks per second speed'],
    'background-open': ['background-remover', 'cut out photo image transparent png'],
    'compress-open': ['file-compressor', 'smaller shrink size zip'],
    'xray-open': ['xray-pack', 'minecraft resource pack ores'],
    'server-open': ['', 'minecraft dashboard console players'],
    'launcher-open': ['', 'minecraft mods play windows pc mac download'],
    'clips-open': ['', 'record screen replay windows pc mac download'],
    'neonotes-open': ['', 'overlay pins text on top windows pc mac download'],
    'video-open': ['share-a-video', 'upload link clip'],
    'rank-open': ['rocket-league', 'rl mmr rank'],
    'clicker-open': ['', 'mouse autoclicker windows pc mac download'],
    'timer-open': ['', 'stopwatch countdown windows pc mac download'],
    'pin-open': ['', 'always on top window windows pc mac download'],
    'macro-open': ['', 'keyboard mouse record windows pc mac download'],
    'codes-open': ['', 'authenticator sign in two factor'],
  };
  const grid = document.querySelector('.tools-actions'), box = document.querySelector('.find'), input = box.querySelector('input'), recent = document.querySelector('.recent');
  const none = Object.assign(document.createElement('p'), { className: 'none', hidden: true });
  none.setAttribute('role', 'status');
  grid.after(none);
  const cards = [...grid.children].map(button => {
    const name = button.querySelector('b').textContent, [id, words] = APPS[button.id] || ['', ''];
    return { button, name, id, low: name.toLowerCase(), all: `${name} ${words} ${button.querySelector('small').textContent}`.toLowerCase().split(/[^a-z0-9]+/) };
  });
  neoCards.draw(box.querySelector('canvas'), 'find');
  box.hidden = false;

  let first = null;
  function look() {
    const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    const score = c => !words.every(w => c.all.some(k => k.startsWith(w)) || c.low.includes(w)) ? 0 : c.low.startsWith(words[0]) ? 3 : c.low.includes(' ' + words[0]) ? 2 : 1;
    grid.classList.add('still');
    // The best match comes first; without a search everything is back where it was
    const found = words.length ? cards.map(c => [score(c), c]).sort((a, b) => b[0] - a[0]) : cards.map(c => [1, c]);
    grid.append(...found.map(([, c]) => c.button));
    for (const [s, c] of found) { c.button.hidden = !s; c.button.classList.remove('first'); }
    first = words.length && found[0][0] ? found[0][1].button : null;
    first?.classList.add('first');
    none.hidden = !words.length || !!first;
    none.textContent = none.hidden ? '' : `No app called “${input.value.trim()}”.`;
    showRecent();
    if (words.length) scrollTo(0, 0);
    dispatchEvent(new Event('neo-cards'));
  }
  function showRecent() {
    const list = neoRecent.list().map(id => cards.find(c => c.id === id)).filter(Boolean).slice(0, 4);
    recent.hidden = !list.length || !!input.value.trim();
    recent.replaceChildren(...list.map(c => {
      const b = document.createElement('button'), icon = c.button.querySelector('.card-icon').cloneNode(), name = document.createElement('span');
      icon.className = ''; icon.getContext('2d').drawImage(c.button.querySelector('.card-icon'), 0, 0);
      name.textContent = c.name;
      b.append(icon, name); b.addEventListener('click', () => c.button.click());
      return b;
    }));
  }
  grid.addEventListener('click', e => { const c = cards.find(c => c.button === e.target.closest('button')); if (c?.id) neoRecent.add(c.id); }, true);
  input.addEventListener('input', look);
  const clear = () => { input.value = ''; look(); };
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]')) return;
    const typing = e.target.closest?.('input,textarea,select');
    if (e.target === input) {
      if (e.key === 'Enter' && first) { e.preventDefault(); first.click(); }
      if (e.key === 'Escape') { e.preventDefault(); if (input.value) clear(); else input.blur(); }
      if (e.key === 'ArrowDown' && first) { e.preventDefault(); first.focus(); }
      return;
    }
    if (typing) return;
    if (e.key === '/' || (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); input.focus(); input.select(); return; }
    // As on the homepage: just start typing
    if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) input.focus();
  });
  // Coming back from an app: the row is up to date
  addEventListener('pageshow', showRecent);
  addEventListener('DOMContentLoaded', () => { for (const d of document.querySelectorAll('dialog')) d.addEventListener('close', showRecent); });
  showRecent();
})();
