// NEO OS: the homepage as a desktop. Every tool is an app that opens in a window.
// The tools themselves are untouched: a window holds the tool's own page (/tools/chess and so on) in a
// frame named "neo-os", and tools.html leaves out its own sky and top bar when it finds itself in one.
// neoragdoll.co.uk/?app=chess opens the desktop with that app already open.
(() => {
  if (window.top !== window) return;   // never a desktop inside a window
  const root = document.documentElement, art = window.neoCards;
  const still = matchMedia('(prefers-reduced-motion: reduce)'), small = matchMedia('(max-width:700px)');
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };

  // ---------- what it remembers: the look, and where each window was ----------
  const saved = (() => { try { return JSON.parse(localStorage.getItem('neo-os')) || {}; } catch { return {}; } })();
  saved.at ||= {};
  // What is open, for this tab only: it all comes back after a visit to another page or a reload
  const wasOpen = (() => { try { return JSON.parse(sessionStorage.getItem('neo-os-open')) || []; } catch { return []; } })();
  const save = () => { try { localStorage.setItem('neo-os', JSON.stringify(saved)); } catch {} };
  // The desktop's shortcuts, once changed: { classic: [app ids], dock: [app ids] }
  if (!saved.desk || typeof saved.desk !== 'object') saved.desk = {};
  // Classic is what everyone starts with. For a day it was Dock, so whoever was here then is moved back once,
  // and a look picked in Settings after that sticks.
  if (!saved.classic) { saved.classic = true; delete saved.look; delete saved.calm; }
  root.dataset.look = saved.look === 'dock' ? 'dock' : 'classic';
  const dock = () => root.dataset.look === 'dock';

  // ---------- the apps ----------
  // id, name, icon, colour, size, other words that find it. A page is framed, a link has its own address
  // and won't be framed (they hold passwords and controls), a get is an app to download.
  const C = { green: '#4fd46b', red: '#ff5a4a', blue: '#5fb4ff', purple: '#c08bff', gold: '#ffd84d', orange: '#ffae4d', pink: '#ff7ab8', cyan: '#5fd8ff', lime: '#8fd14f' };
  const tool = (id, name, icon, c, w, h, words) => ({ id, name, icon, c: C[c], w, h, words, page: `/tools/${id}` });
  const game = (id, name, c, w, h, words, does) => ({ id, name, icon: 'game-' + id, c: C[c], w, h, words: 'mini game ' + words, page: `/tools/games/${id}`, does, folder: 'games' });
  const get = (id, name, icon, c, words, does) => ({ id, name, icon, c: C[c], w: 560, h: neoApps.steps(id).length && !neoApps.onWindows ? 760 : 480, words: 'windows pc mac download ' + words, get: true, does });
  const apps = [
    tool('background-remover', 'Background remover', 'background', 'red', 800, 640, 'cut out photo image transparent png'),
    tool('chess', 'Chess', 'chess', 'lime', 640, 880, 'puzzles review trainer coach stockfish'),
    tool('cool-letters', 'Cool Letters', 'letters', 'purple', 760, 720, 'fancy text font cursive'),
    tool('cps-test', 'CPS test', 'cps', 'cyan', 760, 720, 'clicks per second speed'),
    tool('file-compressor', 'File compressor', 'compress', 'orange', 760, 520, 'smaller shrink size zip'),
    tool('file-converter', 'File converter', 'convert', 'cyan', 760, 520, 'png jpg mp3 mp4 image audio video'),
    { ...tool('marrow-lane', 'Marrow Lane', 'marrow', 'red', 1080, 760, 'horror game scary tube station london underground ps1 signalman train'), does: 'Miss your stop. Don\'t run' },
    { ...tool('ragdoll-lab', 'Ragdoll Lab', 'ragdoll', 'green', 1120, 760, 'game physics active ragdoll playground sandbox puzzle web swing white guy neo'), does: 'Mind the trapdoor' },
    { ...tool('flight-simulator', 'Flight Simulator', 'flight', 'blue', 1080, 760, 'plane fly pilot jet airport game islands'), does: 'Fly over the Ragdoll Islands' },
    { id: 'krillion', name: 'Krillion', icon: 'krillion', c: C.red, w: 900, h: 800, words: 'game rarest answer quiz', page: '/krillion/', site: 'https://krillion.neoragdoll.co.uk/' },
    tool('world-map', 'Live World Map', 'world', 'green', 960, 760, 'minecraft server chat 3d players mobs'),
    tool('nether-calculator', 'Nether calculator', 'nether', 'purple', 760, 552, 'minecraft portal coordinates'),
    tool('notes', 'Notes', 'notes', 'gold', 680, 720, 'write text notepad list places coordinates minecraft'),
    tool('reaction-test', 'Reaction time', 'reaction', 'gold', 760, 720, 'speed reflex test'),
    tool('rocket-league', 'Rocket League Tracker', 'rank', 'blue', 760, 800, 'rl mmr rank'),
    tool('seed-map', 'Seed Map', 'seed', 'green', 960, 760, 'minecraft biomes villages structures'),
    tool('share-a-video', 'Share a video', 'video', 'red', 760, 520, 'upload link clip'),
    { id: 'typing-test', name: 'Typing test', icon: 'type', c: C.gold, w: 960, h: 680, words: 'wpm speed monkeytype keyboard', page: '/typetest/', site: 'https://typetest.neoragdoll.co.uk/' },
    tool('unit-converter', 'Unit converter', 'units', 'gold', 760, 528, 'weight length temperature kg lb miles'),
    tool('xray-pack', 'Xray Pack Maker', 'xray', 'cyan', 960, 760, 'minecraft resource pack ores'),
    { id: '2fa', name: '2FA codes', icon: 'codes', c: C.cyan, words: 'authenticator sign in', link: 'https://2fa.neoragdoll.co.uk/' },
    { id: 'passwords', name: 'Passwords', icon: 'pass', c: C.gold, words: 'vault login key', link: 'https://passwords.neoragdoll.co.uk/' },
    { id: 'server', name: 'Server', icon: 'server', c: C.green, words: 'minecraft dashboard console', link: 'https://server.neoragdoll.co.uk/' },
    get('neo-auto-clicker', 'Auto Clicker', 'clicker', 'gold', 'mouse', 'Clicks for you, as fast as you set it.'),
    get('neo-clips', 'Clips', 'clips', 'red', 'record screen replay', 'Records your screen and saves the last 30 seconds.'),
    get('neo-launcher', 'Launcher', 'launcher', 'green', 'minecraft mods play', 'Starts Minecraft, any version, with your mods.'),
    get('neo-macro-recorder', 'Macro Recorder', 'macro', 'cyan', 'keyboard mouse', 'Records your keyboard and mouse, then plays it back.'),
    get('neo-notes', 'NEO Notes', 'pinnednote', 'gold', 'overlay pins pinned text minecraft coordinates on top', 'Your notes, with pins that float over your games.'),
    get('neo-pin', 'Pin', 'pin', 'red', 'always on top', 'Keeps any window on top of the others.'),
    get('neo-timer', 'Timer', 'timer', 'cyan', 'stopwatch countdown', 'A stopwatch and countdown that float over your games.'),
    // The Games folder, and what is in it
    { id: 'games', name: 'Games', icon: 'games', c: C.orange, w: 940, h: 568, words: 'mini games folder play arcade', own: folder },
    { ...game('caped-cat', 'Caped Cat', 'red', 1080, 760, 'tower dungeon slayer sword bow zombies boss cape', 'Climb the tower, sword in its teeth'), site: 'https://cat.neoragdoll.co.uk/' },
    game('nine-lives', 'Nine Lives', 'green', 1080, 760, 'zombie survival waves sentry guns co-op coop two players online neo creed', 'Zombies in waves, alone or with friends'),
    game('blocks', 'Blocks', 'purple', 640, 840, 'falling blocks puzzle', 'Fill rows, clear lines'),
    game('snake', 'Snake', 'green', 760, 760, 'apple arcade', 'Eat, grow, don’t crash'),
    game('2048', '2048', 'cyan', 600, 760, 'numbers tiles puzzle', 'Join gems up to 2048'),
    game('minesweeper', 'Minesweeper', 'blue', 640, 800, 'mines bombs flags puzzle', 'Find every mine'),
    game('flappy-cat', 'Flappy Cat', 'pink', 760, 720, 'bird ragdoll arcade', 'Tap to fly, mind the posts'),
    game('deep-miner', 'Deep Miner', 'gold', 600, 840, 'minecraft creeper diamonds lava', 'Dig down, outrun the lava'),
    { id: 'shortcuts', name: 'Add shortcuts', icon: 'plus', c: C.cyan, w: 760, h: 640, words: 'desktop icons shortcut remove pin edit', own: shortcuts, does: 'Choose what is on your desktop' },
    { id: 'tools', name: 'All Apps', icon: 'tiles', c: C.red, words: 'all tools list page everything', go: '/tools', does: 'All on one page' },
    { id: 'settings', name: 'Settings', icon: 'gear', c: '#aab3cf', w: 600, h: 640, words: 'look theme classic dock taskbar', own: settings },
  ].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
  const by = id => apps.find(a => a.id === id);
  // Always on the taskbar or the Dock
  const pins = { classic: ['notes', 'chess', 'nether-calculator', 'seed-map', 'world-map', 'krillion', 'passwords'].map(by), dock: ['tools', 'chess', 'caped-cat', 'typing-test', 'settings'].map(by) };
  // The eight in the Dock's menu. Everything else is a search or the All Apps page away: keep it at eight.
  const main = ['chess', 'caped-cat', 'typing-test', 'notes', 'world-map', 'krillion', 'flight-simulator', 'passwords'].map(by);
  const usual = { classic: ['tools', 'chess', 'caped-cat', 'typing-test', 'settings'], dock: [] };
  // Tools came later: a desktop somebody had already arranged gets it once, and it stays gone if they take it off
  if (Array.isArray(saved.desk.classic) && !saved.hadTools && !saved.desk.classic.includes('tools')) saved.desk.classic.unshift('tools');
  saved.hadTools = true; save();
  // What is on the desktop now, in order. An app that has left the site is skipped.
  const onDesktop = () => { const own = saved.desk[root.dataset.look]; return (Array.isArray(own) ? own : usual[root.dataset.look]).filter(id => id !== 'shortcuts' && by(id)); };
  const groups = { Minecraft: ['nether-calculator', 'seed-map', 'world-map'], Play: ['ragdoll-lab', 'marrow-lane', 'flight-simulator', 'chess', 'krillion', 'typing-test', 'games', 'caped-cat', 'nine-lives', 'blocks', 'deep-miner'], Everyday: ['notes', 'unit-converter', 'file-converter'] };
  const note = a => a.link ? 'Opens in a new tab' : a.get ? neoApps.note(a.id) : a.does ? a.does : a.id === 'games' ? 'Seven pixel games' : a.own ? 'Pick your look' : art.note(a.icon);
  // Settings: a cut steel gear around the ruby of the start button. Drawn in lines, not pixels, so it is sharp at every size.
  const gear = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path fill="#9eacd0" d="M12.9 4.8L13.6 0.8L18.4 0.8L19.1 4.8L21.7 5.9L25.1 3.5L28.5 6.9L26.1 10.3L27.2 12.9L31.2 13.6L31.2 18.4L27.2 19.1L26.1 21.7L28.5 25.1L25.1 28.5L21.7 26.1L19.1 27.2L18.4 31.2L13.6 31.2L12.9 27.2L10.3 26.1L6.9 28.5L3.5 25.1L5.9 21.7L4.8 19.1L0.8 18.4L0.8 13.6L4.8 12.9L5.9 10.3L3.5 6.9L6.9 3.5L10.3 5.9z"/><path fill="#ecf0f8" d="M12.9 4.8L13.6 0.8L16 0.6L16 7.4L12.7 8.1L11.6 5.3z"/><path fill="#b9c4de" d="M19.1 4.8L18.4 0.8L16 0.6L16 7.4L19.3 8.1L20.4 5.3z"/><path fill="#b3bfdb" d="M21.7 5.9L25.1 3.5L26.9 5.1L22.1 9.9L19.3 8.1L20.4 5.3z"/><path fill="#7784a8" d="M26.1 10.3L28.5 6.9L26.9 5.1L22.1 9.9L23.9 12.7L26.7 11.6z"/><path fill="#727fa3" d="M27.2 12.9L31.2 13.6L31.4 16L24.6 16L23.9 12.7L26.7 11.6z"/><path fill="#4e5a7e" d="M27.2 19.1L31.2 18.4L31.4 16L24.6 16L23.9 19.3L26.7 20.4z"/><path fill="#4c587c" d="M26.1 21.7L28.5 25.1L26.9 26.9L22.1 22.1L23.9 19.3L26.7 20.4z"/><path fill="#546084" d="M21.7 26.1L25.1 28.5L26.9 26.9L22.1 22.1L19.3 23.9L20.4 26.7z"/><path fill="#566387" d="M19.1 27.2L18.4 31.2L16 31.4L16 24.6L19.3 23.9L20.4 26.7z"/><path fill="#8593b7" d="M12.9 27.2L13.6 31.2L16 31.4L16 24.6L12.7 23.9L11.6 26.7z"/><path fill="#8a98bc" d="M10.3 26.1L6.9 28.5L5.1 26.9L9.9 22.1L12.7 23.9L11.6 26.7z"/><path fill="#c9d1e6" d="M5.9 21.7L3.5 25.1L5.1 26.9L9.9 22.1L8.1 19.3L5.3 20.4z"/><path fill="#ced6e9" d="M4.8 19.1L0.8 18.4L0.6 16L7.4 16L8.1 19.3L5.3 20.4z"/><path fill="#f6f8fd" d="M4.8 12.9L0.8 13.6L0.6 16L7.4 16L8.1 12.7L5.3 11.6z"/><path fill="#f7fafe" d="M5.9 10.3L3.5 6.9L5.1 5.1L9.9 9.9L8.1 12.7L5.3 11.6z"/><path fill="#eff3fa" d="M10.3 5.9L6.9 3.5L5.1 5.1L9.9 9.9L12.7 8.1L11.6 5.3z"/><path fill="#6e7b9f" d="M12.7 8.1L19.3 8.1L18.1 10.8L13.9 10.8z"/><path fill="#9eacd0" d="M19.3 8.1L23.9 12.7L21.2 13.9L18.1 10.8z"/><path fill="#d2d9eb" d="M23.9 12.7L23.9 19.3L21.2 18.1L21.2 13.9z"/><path fill="#e8ecf6" d="M23.9 19.3L19.3 23.9L18.1 21.2L21.2 18.1z"/><path fill="#d2d9eb" d="M19.3 23.9L12.7 23.9L13.9 21.2L18.1 21.2z"/><path fill="#9eacd0" d="M12.7 23.9L8.1 19.3L10.8 18.1L13.9 21.2z"/><path fill="#6e7b9f" d="M8.1 19.3L8.1 12.7L10.8 13.9L10.8 18.1z"/><path fill="#5b678b" d="M8.1 12.7L12.7 8.1L13.9 10.8L10.8 13.9z"/><path fill="#0b1020" d="M18.2 10.7L21.3 13.8L21.3 18.2L18.2 21.3L13.8 21.3L10.7 18.2L10.7 13.8L13.8 10.7z"/><path fill="#ff6b78" d="M14.2 11.7L17.8 11.7L16.9 13.8L15.1 13.8z"/><path fill="#ff3346" d="M17.8 11.7L20.3 14.2L18.2 15.1L16.9 13.8z"/><path fill="#d91d33" d="M20.3 14.2L20.3 17.8L18.2 16.9L18.2 15.1z"/><path fill="#980f22" d="M20.3 17.8L17.8 20.3L16.9 18.2L18.2 16.9z"/><path fill="#7e0d1d" d="M17.8 20.3L14.2 20.3L15.1 18.2L16.9 18.2z"/><path fill="#c1172b" d="M14.2 20.3L11.7 17.8L13.8 16.9L15.1 18.2z"/><path fill="#ff4a5b" d="M11.7 17.8L11.7 14.2L13.8 15.1L13.8 16.9z"/><path fill="#ff97a0" d="M11.7 14.2L14.2 11.7L15.1 13.8L13.8 15.1z"/><path fill="#ff2038" d="M16.9 13.8L18.2 15.1L18.2 16.9L16.9 18.2L15.1 18.2L13.8 16.9L13.8 15.1L15.1 13.8z"/><path fill="#ffffffb0" d="M15.1 13.8L16.9 13.8L13.8 16.9L13.8 15.1z"/></svg>');
  const pic = (a, s) => a.icon === 'gear' ? `<img class="px smooth" src="${gear}" width="${s}" height="${s}" alt="">` : a.icon === 'clips' ? `<svg class="px smooth" width="${s}" height="${s}" aria-hidden="true"><use href="#clips-logo"/></svg>` : `<img class="px" src="${art.icon(a.icon)}" width="${s}" height="${s}" alt="">`;
  const lens = art.icon('find');

  // ---------- the desktop ----------
  const os = el('<div id="os"></div>');
  const gem = '<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="#ff6b78" d="M9 2h14l-4 8h-6z"/><path fill="#ff3346" d="M23 2l7 7-7 4-4-3z"/><path fill="#ff97a0" d="M9 2 2 9l7 4 4-3z"/><path fill="#d91d33" d="M30 9v14l-7-4v-6z"/><path fill="#ff4a5b" d="M2 9v14l7-4v-6z"/><path fill="#7e0d1d" d="M30 23l-7 7-4-8 4-3z"/><path fill="#c1172b" d="M2 23l7 7 4-8-4-3z"/><path fill="#980f22" d="M9 30h14l-4-8h-6z"/><path fill="#ff2038" d="M13 10h6l4 3v6l-4 3h-6l-4-3v-6z"/><path fill="#ffffffb0" d="M13 10h6l-10 9v-6z"/></svg>';
  const pane = '<i class="shade"></i><i class="bg"></i><i class="ring"></i>', flat = '<i class="bg"></i><i class="ring"></i>';
  os.innerHTML = `<nav class="icons" aria-label="Desktop"></nav>
    <div class="ghost"></div>
    <div class="menu glass" id="start" role="dialog" aria-label="Start menu" hidden>${pane}<div class="menu-in"></div></div>
    <div class="chip time glass only-dock">${flat}<span class="now"></span></div>
    <div class="bar glass" role="toolbar" aria-label="Taskbar">${flat}<div class="bar-in"><button class="gem" aria-label="Start" aria-expanded="false" aria-controls="start">${gem}</button><div class="tasks"></div><div class="clock"><span class="now"></span><br><span class="day"></span></div></div></div>`;
  const $ = s => os.querySelector(s), menu = $('.menu'), bar = $('.bar'), tasks = $('.tasks'), ghost = $('.ghost'), start = $('.gem');
  const find = el(`<label class="find"><img class="px" src="${lens}" width="24" height="24" alt=""><input type="search" placeholder="Search apps" aria-label="Search apps" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go"></label>`), input = find.querySelector('input');

  function tick() {
    const d = new Date(), now = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    for (const n of os.querySelectorAll('.now')) n.textContent = now;
    $('.day').textContent = d.toLocaleDateString('en-GB');
    setTimeout(tick, 60050 - d % 60000);
  }

  // ---------- shortcuts on the desktop ----------
  // Three ways to change them: the Add shortcuts window, a right-click or a long press on any app,
  // and a right-click on the empty desktop. Each look keeps its own set.
  const icons = $('.icons');
  function showIcons(added) {
    const list = onDesktop();
    // Dock starts with an empty desktop, and stays empty until something is put there
    icons.innerHTML = list.map(id => { const a = by(id); return `<button data-app="${id}">${pic(a, 48)}${a.name}</button>`; }).join('') + (list.length || !dock() ? `<button class="add" data-app="shortcuts">${pic(by('shortcuts'), 48)}Add shortcuts</button>` : '');
    const fresh = added && icons.querySelector(`[data-app="${added}"]`);
    if (fresh) { fresh.scrollIntoView({ block: 'nearest', inline: 'nearest' }); animate(fresh, [{ opacity: 0, scale: .6 }, FULL], 220); }
    for (const b of os.querySelectorAll('[data-pick]')) b.setAttribute('aria-checked', list.includes(b.dataset.pick));
  }
  function setIcon(id, on) {
    const list = onDesktop().filter(i => i !== id);
    saved.desk[root.dataset.look] = on ? [...list, id] : list; save();
    showIcons(on && id);
  }
  function shortcuts(win) {
    win.body.append(el(`<div class="page scroll"><p>Tap an app to put it on your desktop. Tap it again to take it off.</p><div class="picks">${apps.filter(a => a.id !== 'shortcuts').map(a => `<button role="checkbox" data-pick="${a.id}" aria-checked="${onDesktop().includes(a.id)}" style="--c:${a.c}">${pic(a, 24)}<span>${a.name}</span><i class="tick"><svg viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true"><path d="M9 2h2v2H9zM7 4h2v2H7zM5 6h2v2H5zM3 8h2v2H3zM1 6h2v2H1z"/></svg></i></button>`).join('')}</div><button class="usual" data-usual>Back to how it came</button></div>`));
    win.body.addEventListener('click', e => {
      const b = e.target.closest('[data-pick]');
      if (b) setIcon(b.dataset.pick, b.getAttribute('aria-checked') !== 'true');
      if (e.target.closest('[data-usual]')) { delete saved.desk[root.dataset.look]; save(); showIcons(); }
    });
  }

  // The small menu of an app: open it, or put it on or take it off the desktop
  let pop = null, popFrom = null;
  function closePop() { pop?.remove(); pop = null; }
  function openPop(x, y, from) {
    closePop();
    popFrom = from;
    const id = from?.dataset.app, on = onDesktop().includes(id);
    pop = el(`<div class="pop glass" role="menu">${pane}<div class="pop-in">${id && id !== 'shortcuts' ? `<button role="menuitem" data-pop="open">Open</button><button role="menuitem" data-pop="${on ? 'off' : 'on'}">${on ? 'Remove from desktop' : 'Add to desktop'}</button>` : ''}<button role="menuitem" data-pop="all">Add shortcuts</button></div></div>`);
    pop.addEventListener('click', e => {
      const what = e.target.closest('[data-pop]')?.dataset.pop;
      if (!what) return;
      closePop();
      if (what === 'open') open(id); else if (what === 'all') open('shortcuts'); else setIcon(id, what === 'on');
    });
    os.append(pop);
    pop.style.left = Math.max(8, Math.min(x, os.clientWidth - pop.offsetWidth - 8)) + 'px';
    pop.style.top = Math.max(8, Math.min(y, os.clientHeight - pop.offsetHeight - 8)) + 'px';
    pop.querySelector('button').focus({ preventScroll: true });
  }
  addEventListener('contextmenu', e => {
    if (e.target.closest('input,.page,.pop')) { if (e.target.closest('.pop')) e.preventDefault(); return; }
    const from = e.target.closest('[data-app]');
    if (!from && e.target.closest('.win,.bar,.menu,.chip')) return;
    e.preventDefault();
    const b = from?.getBoundingClientRect(), typed = !e.clientX && !e.clientY;   // the keyboard's menu key has no place of its own
    openPop(typed && b ? b.left + 24 : e.clientX, typed && b ? b.top + 24 : e.clientY, from);
  });
  // An iPad never sends contextmenu, so a finger that stays put for half a second counts as one
  let held = false, holding = 0;
  addEventListener('pointerdown', e => {
    held = false; clearTimeout(holding);
    if (!e.target.closest('.pop')) closePop();
    const from = e.target.closest('.icons [data-app],.menu [data-app]');
    if (!from || e.pointerType === 'mouse' || !e.isPrimary) return;
    const stop = () => { clearTimeout(holding); for (const t of ['pointerup', 'pointercancel']) removeEventListener(t, stop, true); removeEventListener('pointermove', far, true); };
    const far = ev => { if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 10) stop(); };
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, stop, true);
    addEventListener('pointermove', far, true);
    holding = setTimeout(() => { stop(); held = true; openPop(e.clientX, e.clientY, from); }, 500);
  }, true);
  addEventListener('click', e => { if (held) { held = false; if (!e.target.closest('.pop')) { e.preventDefault(); e.stopPropagation(); } } }, true);
  addEventListener('keydown', e => {
    if (!pop) return;
    if (e.key === 'Escape') { closePop(); popFrom?.focus(); e.stopPropagation(); return; }
    if (e.key === 'Tab') { closePop(); return; }
    const all = [...pop.querySelectorAll('button')], step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) { e.preventDefault(); all.at((all.indexOf(document.activeElement) + step) % all.length).focus(); }
    e.stopPropagation();
  }, true);

  // ---------- windows ----------
  const wins = new Map();   // app id -> window
  let top = 10, active = null;
  const room = () => ({ w: os.clientWidth, h: os.clientHeight - parseFloat(getComputedStyle(root).getPropertyValue('--room')) });
  const MIN_W = 340, MIN_H = 240;

  function place(win) {
    const r = room(), s = win.snap || (small.matches ? 'max' : null), b = win.at;
    // Keep the whole title bar where it can be reached
    b.w = Math.max(MIN_W, Math.min(b.w, r.w)); b.h = Math.max(MIN_H, Math.min(b.h, r.h));
    b.x = Math.max(120 - b.w, Math.min(b.x, r.w - 120)); b.y = Math.max(0, Math.min(b.y, r.h - 52));
    const at = s ? snapped(s, r) : b;
    win.el.classList.toggle('max', !!s);
    win.el.style.translate = `${Math.round(at.x)}px ${Math.round(at.y)}px`;
    win.el.style.width = Math.round(at.w) + 'px'; win.el.style.height = Math.round(at.h) + 'px';
  }
  const snapped = (s, r) => s === 'max' ? { x: 0, y: 0, w: r.w, h: r.h } : { x: s === 'right' ? Math.ceil(r.w / 2) : 0, y: 0, w: Math.floor(r.w / 2), h: r.h };
  function remember(win) { saved.at[win.app.id] = { ...win.at, snap: win.snap || undefined }; save(); }

  function focus(win) {
    active = win || null;
    if (win) win.el.style.zIndex = ++top;
    for (const w of wins.values()) w.el.classList.toggle('on', w === active);
    // Nobody can see the sky behind a window that fills the screen, so it rests (stars.js)
    root.classList.toggle('sky-rest', [...wins.values()].some(w => !w.el.hidden && !w.leaving && (w.snap === 'max' || small.matches)));
    keepOpen();
    // A game in another window waits, and the keys go to the one in front
    for (const w of wins.values()) if (w !== active && w.app.folder) w.body.querySelector('iframe')?.contentWindow?.dispatchEvent(new Event('neo-rest'));
    setTimeout(keys);
    showTasks();
  }
  const keys = () => { if (active?.app.folder && !menuOpen()) active.body.querySelector('iframe')?.contentWindow?.focus(); };
  function keepOpen() {
    const list = [...wins.values()].sort((a, b) => a.el.style.zIndex - b.el.style.zIndex).map(w => ({ id: w.app.id, away: w.el.hidden || !!w.leaving }));
    try { sessionStorage.setItem('neo-os-open', JSON.stringify(list)); } catch {}
  }
  const next = () => [...wins.values()].filter(w => !w.el.hidden && !w.leaving).sort((a, b) => b.el.style.zIndex - a.el.style.zIndex)[0];
  const animate = (node, frames, ms, then) => {
    if (still.matches) { then?.(); return; }
    const a = node.animate(frames, { duration: ms, easing: 'cubic-bezier(.2,.8,.2,1)' });
    if (then) a.finished.then(then, then);
  };
  const SMALLER = { opacity: 0, scale: .94 }, FULL = { opacity: 1, scale: 1 };

  // asleep: only on the taskbar, and its page loads when it is first shown
  function open(id, query = '', asleep = false) {
    const app = by(id);
    if (!app) return;
    closeMenu();
    if (app.go) { location.href = app.go; return; }
    if (app.link) { window.open(app.link, '_blank', 'noopener'); return; }
    if (app.page && !asleep) neoRecent.add(id);
    const old = wins.get(id);
    if (old) { show(old); return; }
    const was = saved.at[id], r = room(), n = wins.size % 6, w = Math.min(app.w, r.w - 32), h = Math.min(app.h, r.h - 32);
    const left = dock() ? 0 : 120;
    const at = was ? { x: was.x, y: was.y, w: was.w, h: was.h } : { w, h, x: Math.min(r.w - w - 16, Math.max(16, left + (r.w - left - w) / 2) + n * 36), y: Math.min(r.h - h - 16, Math.max(16, (r.h - h) / 2) + n * 36) };
    const box = el(`<section class="win glass" role="dialog" aria-label="${app.name}" style="--c:${app.c}">${pane}<header class="win-bar"><i class="win-edge"></i><div class="win-name">${pic(app, 24)}<span>${app.name}</span></div>${app.page ? '<button class="win-link" aria-label="Copy a link to this"><svg viewBox="0 0 24 24"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/></svg></button>' : ''}<div class="win-btns"><button data-do="min" aria-label="Minimise"><svg viewBox="0 0 12 12" shape-rendering="crispEdges"><path d="M1 6h10"/></svg></button><button data-do="max" aria-label="Maximise"><svg viewBox="0 0 12 12" shape-rendering="crispEdges"><path d="M1.5 1.5h9v9h-9z"/></svg></button><button data-do="close" aria-label="Close"><svg viewBox="0 0 12 12"><path d="M1.5 1.5l9 9m0-9l-9 9"/></svg></button></div></header><div class="win-body"></div>${['n', 's', 'w', 'e', 'nw', 'ne', 'sw', 'se'].map(e => `<i class="grip" data-e="${e}"></i>`).join('')}</section>`);
    const win = { app, el: box, at, snap: was?.snap || null, body: box.querySelector('.win-body') };
    wins.set(id, win);
    win.asleep = asleep;
    if (!asleep) fillWin(win, query);
    os.append(box);
    box.addEventListener('pointerdown', () => { closeMenu(); if (active !== win) focus(win); }, true);
    box.querySelector('.win-btns').addEventListener('click', e => { const what = e.target.closest('button')?.dataset.do; if (what) ({ min: hide, max: grow, close })[what](win); });
    box.querySelector('.win-link')?.addEventListener('click', e => copyLink(win, e.currentTarget));
    moving(win); sizing(win);
    if (asleep) { box.hidden = true; return; }
    place(win); focus(win);
    animate(box, [SMALLER, FULL], 180);
  }
  function fillWin(win, query = '') { win.asleep = false; if (win.app.page) frame(win, query); else (win.app.own || download)(win); }

  function frame(win, query) {
    const f = document.createElement('iframe');
    f.name = 'neo-os'; f.title = win.app.name; f.allow = 'fullscreen; clipboard-read; clipboard-write'; f.src = win.app.page + query;
    win.body.classList.add('wait');
    win.body.append(el(`<div class="win-wait">${pic(win.app, 48)}Opening…</div>`), f);
    f.addEventListener('load', () => {
      let page;
      try { page = f.contentWindow.location; if (page.href === 'about:blank') return; page.pathname; } catch { close(win); return; }
      if (page.pathname === '/' || /^\/tools(\.html)?\/?$/.test(page.pathname)) { close(win); return; }   // its "back to NEO" link: you are already here
      win.body.classList.remove('wait');
      // Taps inside a frame never reach this page, so listen in there too
      f.contentWindow.addEventListener('pointerdown', () => { closeMenu(); if (active !== win) focus(win); }, true);
      f.contentWindow.addEventListener('neo-closed', () => close(win));
    });
  }
  function show(win) {
    const hidden = win.el.hidden || win.leaving;
    win.leaving = false; win.el.hidden = false;
    if (win.asleep) fillWin(win);
    place(win); focus(win);
    if (hidden) animate(win.el, [{ opacity: 0, scale: .9 }, FULL], 180);
  }
  function hide(win) {
    if (win.leaving) return;
    win.leaving = true;
    focus(next());
    animate(win.el, [FULL, { opacity: 0, scale: .9 }], 140, () => { if (win.leaving) { win.el.hidden = true; win.leaving = false; } });
  }
  function close(win) {
    if (wins.get(win.app.id) !== win) return;
    wins.delete(win.app.id); win.leaving = true;
    focus(next());
    animate(win.el, [FULL, SMALLER], 120, () => win.el.remove());
  }
  function grow(win) { win.snap = win.snap ? null : 'max'; place(win); focus(win); remember(win); }
  async function copyLink(win, button) {
    const inside = win.body.querySelector('iframe').contentWindow;
    const link = win.app.site || inside.neoToolLink?.() || location.origin + win.app.page;
    try { await navigator.clipboard.writeText(link); } catch { prompt('Copy this link', link); return; }
    button.classList.add('done'); setTimeout(() => button.classList.remove('done'), 1400);
  }

  // One change per frame, however often the pointer reports
  function follow(node, begin, move, end) {
    node.addEventListener('pointerdown', e => {
      if (e.button > 0 || !e.isPrimary || e.target.closest('button') || begin(e) === false) return;
      e.preventDefault();
      node.setPointerCapture(e.pointerId);
      os.classList.add('busy');
      let last = null, ask = 0;
      const run = () => { ask = 0; if (last) move(last); };
      const on = ev => { if (ev.pointerId !== e.pointerId) return; last = ev; ask ||= requestAnimationFrame(run); };
      const off = ev => {
        if (ev.pointerId !== e.pointerId) return;
        cancelAnimationFrame(ask); if (last) move(last);
        for (const [t, f] of [['pointermove', on], ['pointerup', off], ['pointercancel', off]]) node.removeEventListener(t, f);
        os.classList.remove('busy'); end(ev);
      };
      for (const [t, f] of [['pointermove', on], ['pointerup', off], ['pointercancel', off]]) node.addEventListener(t, f);
    });
  }
  function moving(win) {
    let from, moved, edge, tapped = 0;
    const handle = win.el.querySelector('.win-bar');
    follow(handle, e => { from = { px: e.clientX, py: e.clientY, x: win.at.x, y: win.at.y }; moved = false; edge = null; }, e => {
      if (small.matches) return;
      if (!moved) {
        if (Math.hypot(e.clientX - from.px, e.clientY - from.py) < 6) return;
        moved = true;
        if (win.snap) {   // pulled out of its place: it gets its own size back, under the pointer
          const now = snapped(win.snap, room());
          from.x = from.px - win.at.w * (from.px - now.x) / now.w; from.y = 0;
          win.snap = null; focus(win);
        }
      }
      win.at.x = from.x + e.clientX - from.px; win.at.y = from.y + e.clientY - from.py;
      place(win);
      edge = e.clientX < 10 ? 'left' : e.clientX > os.clientWidth - 10 ? 'right' : e.clientY < 6 ? 'max' : null;
      if (edge) { const g = snapped(edge, room()); Object.assign(ghost.style, { translate: `${g.x + 8}px ${g.y + 8}px`, width: g.w - 16 + 'px', height: g.h - 16 + 'px', zIndex: top }); }
      ghost.classList.toggle('on', !!edge);
    }, e => {
      ghost.classList.remove('on');
      if (moved) {
        if (edge) { win.snap = edge; win.at.x = Math.max(16, from.x); win.at.y = Math.max(16, from.y); place(win); focus(win); }
        remember(win); return;
      }
      if (e.timeStamp - tapped < 350) { tapped = 0; if (!small.matches) grow(win); } else tapped = e.timeStamp;
    });
  }
  function sizing(win) {
    for (const grip of win.el.querySelectorAll('.grip')) {
      const side = grip.dataset.e; let from;
      follow(grip, e => { if (win.snap) return false; from = { px: e.clientX, py: e.clientY, ...win.at }; }, e => {
        const dx = e.clientX - from.px, dy = e.clientY - from.py, r = room();
        if (side.includes('e')) win.at.w = Math.max(MIN_W, Math.min(from.w + dx, r.w - from.x));
        if (side.includes('s')) win.at.h = Math.max(MIN_H, Math.min(from.h + dy, r.h - from.y));
        if (side.includes('w')) { win.at.w = Math.max(MIN_W, Math.min(from.w - dx, from.x + from.w)); win.at.x = from.x + from.w - win.at.w; }
        if (side.includes('n')) { win.at.h = Math.max(MIN_H, Math.min(from.h - dy, from.y + from.h)); win.at.y = from.y + from.h - win.at.h; }
        place(win);
      }, () => remember(win));
    }
  }

  // ---------- the taskbar ----------
  function showTasks() {
    const pinned = pins[root.dataset.look], list = [...pinned, ...[...wins.values()].map(w => w.app).filter(a => !pinned.includes(a))];
    if (tasks.dataset.has !== list.map(a => a.id).join()) {
      tasks.dataset.has = list.map(a => a.id).join();
      tasks.innerHTML = list.map(a => `<button class="task" data-task="${a.id}" aria-label="${a.name}" title="${a.name}" style="--c:${a.c}">${pic(a, 24)}</button>`).join('');
    }
    for (const b of tasks.children) { const w = wins.get(b.dataset.task); b.classList.toggle('open', !!w); b.classList.toggle('on', !!w && w === active); }
  }
  tasks.addEventListener('click', e => {
    const id = e.target.closest('.task')?.dataset.task, win = wins.get(id);
    if (!id) return;
    closeMenu();
    if (win && win === active) hide(win); else open(id);
  });

  // ---------- the start menu ----------
  let shows = [], painting = 0;
  function menuOpen() { return !menu.hidden; }
  function openMenu(type) {
    if (!menuOpen()) {
      menu.hidden = false; start.setAttribute('aria-expanded', 'true');
      input.value = ''; fill(); animate(menu, [{ opacity: 0, translate: '0 24px' }, { opacity: 1, translate: '0 0' }], 180);
    }
    if (type) input.focus({ preventScroll: true });
  }
  function closeMenu() {
    closePop();
    if (!menuOpen()) return;
    menu.hidden = true; start.setAttribute('aria-expanded', 'false'); input.value = ''; input.blur(); shows = [];
  }
  function matches(q) {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const score = a => {
      const name = a.name.toLowerCase(), all = `${name} ${a.words} ${note(a).toLowerCase()}`.split(/[^a-z0-9]+/);
      if (!words.every(w => all.some(k => k.startsWith(w)) || name.includes(w))) return 0;
      return name.startsWith(words[0]) ? 3 : name.split(' ').some(k => k.startsWith(words[0])) ? 2 : a.get ? .5 : 1;
    };
    return apps.map(a => [score(a), a]).filter(([s]) => s).sort((a, b) => b[0] - a[0]).map(([, a]) => a);
  }
  function marked(name, q) {
    const at = q ? name.toLowerCase().indexOf(q.toLowerCase()) : -1;
    return at < 0 ? esc(name) : `${esc(name.slice(0, at))}<mark>${esc(name.slice(at, at + q.length))}</mark>${esc(name.slice(at + q.length))}`;
  }
  const row = (a, q) => `<button class="row" data-app="${a.id}" style="--c:${a.c}">${pic(a, 24)}<span>${marked(a.name, q)}</span></button>`;
  const inside = () => dock() || small.matches;   // is the search box in the menu, or in the taskbar?
  const quick = () => `<a class="quick" href="/tools" data-app="tools" style="--c:${C.red}">${pic(by('tools'), 24)}<span>All Apps<br><span class="dim">All on one page</span></span></a>`;
  function build() {   // the parts that stay while you type
    const inn = menu.firstElementChild.parentElement.querySelector('.menu-in');
    inn.innerHTML = dock() ? `<div class="launch"><div class="scroll"></div><a class="every" href="/tools" data-app="tools">${pic(by('tools'), 24)}<span>All Apps</span></a></div>`
      : `<div class="rail">${document.fullscreenEnabled || document.webkitFullscreenEnabled ? `<button data-full aria-label="Full screen" title="Full screen"><img class="px" src="${art.icon('full')}" width="24" height="24" alt=""></button>` : ''}<button data-app="shortcuts" aria-label="Add shortcuts" title="Add shortcuts"><img class="px" src="${art.icon('plus')}" width="24" height="24" alt=""></button><button data-app="settings" aria-label="Settings" title="Settings">${pic(by('settings'), 24)}</button></div><div class="list scroll">${quick()}<div class="here"></div></div><div class="tiles scroll">${Object.entries(groups).map(([name, ids]) => `<h2>${name}</h2><div class="grid3">${ids.map(by).map(a => `<button class="tile" data-app="${a.id}" style="--c:${a.c}"><canvas data-art="${a.icon}"></canvas><span>${a.name}</span></button>`).join('')}</div>`).join('')}</div>`;
    if (dock()) inn.querySelector('.launch').prepend(find);
    else if (small.matches) inn.querySelector('.list').prepend(find);
    else start.after(find);
  }
  function fill() {
    const q = input.value.trim(), found = (q ? matches(q) : []).filter(a => !dock() || a.id !== 'games');   // no folders in the Dock's menu, just the games
    if (dock()) {
      menu.querySelector('.scroll').innerHTML = (q ? found.length ? `<div class="hits2">${found.map((a, i) => `<button class="hit ${i ? '' : 'first'}" data-app="${a.id}" style="--c:${a.c}">${art.has(a.icon) ? `<canvas data-art="${a.icon}"></canvas>` : pic(a, 48)}<span><b>${marked(a.name, q)}</b><br><span class="dim">${note(a)}</span></span></button>`).join('')}</div>` : `<p class="none">No app called “${esc(q)}”.</p>` : `<div class="cells">${main.map(a => `<button class="cell" data-app="${a.id}">${pic(a, small.matches ? 48 : 72)}<span>${a.name}</span></button>`).join('')}</div>`);
    } else {
      let letter = '';
      menu.querySelector('.here').innerHTML = q
        ? found.length ? `<h2>Best match</h2><button class="hit first" data-app="${found[0].id}" style="--c:${found[0].c}">${pic(found[0], 48)}<span>${marked(found[0].name, q)}<br><span class="dim">${note(found[0])}</span></span></button>${found.length > 1 ? '<h2 style="margin-top:16px">Also found</h2>' : ''}${found.slice(1).map(a => row(a, q)).join('')}` : `<p class="none">No app called “${esc(q)}”.</p>`
        : `<h2>A to Z</h2>${apps.map(a => { const l = /\d/.test(a.name[0]) ? '0 - 9' : a.name[0]; const head = l === letter ? '' : `<h3>${l}</h3>`; letter = l; return head + row(a); }).join('')}`;
    }
    menu.querySelectorAll('.here,.scroll').forEach(s => { s.scrollTop = 0; });
    shows = [...menu.querySelectorAll('canvas')];
    if (!painting) paint(performance.now());
  }
  // The little screens only move while the menu is open. Windows with one are drawn once.
  function paint(now) {
    painting = 0;
    if (!menuOpen()) return;
    shows.forEach((c, i) => art.paint(c, c.dataset.art, now, i * 1.7));
    if (!still.matches) painting = requestAnimationFrame(paint);
  }
  start.addEventListener('click', () => menuOpen() ? closeMenu() : openMenu());
  input.addEventListener('focus', () => openMenu());
  input.addEventListener('input', fill);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { const a = input.value.trim() && menu.querySelector('.hit'); if (a) { e.preventDefault(); open(a.dataset.app); } }
    if (e.key === 'ArrowDown') { e.preventDefault(); menu.querySelector('.hit,.row,.cell')?.focus(); }
  });
  menu.addEventListener('keydown', e => {
    if (e.target === input || !/^Arrow/.test(e.key)) return;
    const all = [...menu.querySelectorAll('.hit,.row,.cell')], step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key], to = all.indexOf(document.activeElement) + step;
    e.preventDefault(); if (to < 0) input.focus(); else all[to]?.focus();
  });
  os.addEventListener('click', e => { const b = e.target.closest('[data-app]'); if (b) { if (b.href) { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); } open(b.dataset.app); } if (e.target.closest('[data-full]')) { closeMenu(); fullScreen(); } });
  addEventListener('pointerdown', e => { if (!e.target.closest('.menu,.bar,.chip,.win,.pop')) { closeMenu(); if (active) focus(null); } });
  addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (menuOpen()) { closeMenu(); start.focus(); } return; }
    // Like Windows: just start typing
    if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest('input,textarea,select')) openMenu(true);
  });
  function fullScreen() {
    if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else (root.requestFullscreen || root.webkitRequestFullscreen).call(root)?.catch?.(() => {});
  }

  // ---------- settings, and the page of an app to download ----------
  function settings(win) {
    const sketch = d => `<svg viewBox="0 0 200 120" shape-rendering="crispEdges" aria-hidden="true"><path fill="#0b1538" d="M0 0h200v120H0z"/><path fill="#fff" d="M30 14h1v1h-1zM80 30h1v1h-1zM150 12h1v1h-1zM176 44h1v1h-1zM20 60h1v1h-1z"/><path fill="#1c2642" d="M60 22h84v60H60z"/><path fill="#8fd14f" d="M60 22h84v2H60z"/>${d
      ? '<path fill="#1c2642" d="M50 98h100v16H50z"/><path fill="#ff3346" d="M54 101h10v10H54z"/><path fill="#c9d2ea" d="M72 102h8v8h-8zM86 102h8v8h-8zM100 102h8v8h-8zM114 102h8v8h-8zM128 102h8v8h-8z"/><path fill="#ff3346" d="M64 28h4v4h-4z"/><path fill="#ffd84d" d="M71 28h4v4h-4z"/><path fill="#4fd46b" d="M78 28h4v4h-4z"/>'
      : '<path fill="#1c2642" d="M0 108h200v12H0z"/><path fill="#ff3346" d="M2 110h8v8H2z"/><path fill="#3a4666" d="M14 110h40v8H14z"/><path fill="#c9d2ea" d="M60 111h6v6h-6zM72 111h6v6h-6zM84 111h6v6h-6zM96 111h6v6h-6zM8 10h8v8H8zM8 28h8v8H8zM8 46h8v8H8zM8 64h8v8H8z"/><path fill="#ff3346" d="M136 27h5v4h-5z"/>'}</svg>`;
    win.body.append(el(`<div class="page scroll"><h2>Look</h2><p>Change it whenever you like. Your open windows stay open.</p><div class="looks" role="radiogroup" aria-label="Look">${[['classic', 'Classic', 'A full-width taskbar with search, and icons on the desktop.'], ['dock', 'Dock', 'Just the sky, a Dock and a small menu.']].map(([id, name, says]) => `<button role="radio" data-look-is="${id}" aria-checked="${root.dataset.look === id}">${sketch(id === 'dock')}<span>${name}</span><span class="dim">${says}</span></button>`).join('')}</div><h2>Desktop</h2><p>Put any app on your desktop, or take it off. You can also hold or right-click an app.</p><button class="usual" data-app="shortcuts">Add shortcuts</button><h2>About</h2><p>NEO OS runs in your browser. The sky behind it is the real one over you, with weather from <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>. Every app is also on <a href="/tools">one page</a>.</p></div>`));
    win.body.addEventListener('click', e => { const id = e.target.closest('[data-look-is]')?.dataset.lookIs; if (id) setLook(id); });
  }
  // A folder shows its apps as moving tiles; each opens in a window of its own
  function folder(win) {
    const all = apps.filter(a => a.folder === win.app.id);
    win.body.append(el(`<div class="page scroll"><div class="folder">${all.map(a => `<button data-app="${a.id}" style="--c:${a.c}"><canvas data-art="${a.icon}"></canvas>${pic(a, 24)}<span>${a.name}<br><span class="dim">${a.does}</span></span></button>`).join('')}</div></div>`));
    const list = [...win.body.querySelectorAll('canvas')];
    // They move only while the folder is the window in front
    (function draw(now) { if (wins.get(win.app.id) !== win) return; if (!win.el.hidden && (!win.drawn || win === active && !still.matches)) { win.drawn = true; list.forEach((c, i) => art.paint(c, c.dataset.art, now, i * 1.7)); } requestAnimationFrame(draw); })(performance.now());
  }
  function setLook(look) {
    saved.look = root.dataset.look = look; save();
    for (const b of os.querySelectorAll('[data-look-is]')) b.setAttribute('aria-checked', b.dataset.lookIs === look);
    build(); arrange(); showIcons(); showTasks();
  }
  function download(win) {
    const a = win.app;
    win.body.append(el(`<div class="page scroll"><div class="get"><canvas></canvas><b style="font:24px/32px var(--font)">${a.name}</b><span class="dim">${a.does}</span>${neoApps.ways(a.id).map(([to, words]) => `<a href="${to}">${words}</a>`).join('')}<span class="dim">${neoApps.about(a.id)}</span>${neoApps.steps(a.id).length && !neoApps.onWindows ? `<ol><li>${neoApps.steps(a.id).join('</li><li>')}</li></ol>` : ''}</div></div>`));
    const c = win.body.querySelector('canvas');
    (function draw(now) { if (wins.get(a.id) !== win) return; if (!win.el.hidden) art.paint(c, a.icon, now, 0); if (!still.matches) requestAnimationFrame(draw); })(performance.now());
  }

  function arrange() { for (const w of wins.values()) place(w); focus(active); }
  // The iPad's keyboard covers the bottom of the page: lift the taskbar and the menu above it.
  const view = window.visualViewport;
  function lift() {
    if (!view || view.scale > 1.01) return;
    const up = menuOpen() || document.activeElement === input ? Math.min(0, view.offsetTop + view.height - os.clientHeight) : 0;
    bar.style.translate = menu.style.translate = up ? `0 ${Math.round(up)}px` : '';
    root.style.setProperty('--tall', Math.round(up ? view.height : os.clientHeight) + 'px');
  }
  view?.addEventListener('resize', lift); view?.addEventListener('scroll', lift);
  input.addEventListener('blur', () => setTimeout(lift, 60));
  let wide = small.matches;
  addEventListener('resize', () => { if (wide !== small.matches) { wide = small.matches; closeMenu(); build(); } arrange(); lift(); });

  document.body.append(os);
  build(); tick(); showTasks(); showIcons(); lift();
  // Windows left open come back as they were. Big 3D pages wait on the taskbar, so a tab that ran out of
  // memory can't do it again by itself, and so does everything on a phone, where a window hides the desktop.
  const heavy = a => a.folder || ['marrow-lane', 'ragdoll-lab', 'flight-simulator', 'world-map', 'krillion'].includes(a.id);
  const reloaded = performance.getEntriesByType('navigation')[0]?.type === 'reload';
  for (const { id, away } of Array.isArray(wasOpen) ? wasOpen : []) {
    const a = by(id);
    if (a && !a.go && !a.link && !wins.has(id)) open(id, '', !!away || heavy(a) || small.matches && !reloaded);
  }
  showTasks(); keepOpen();
  const ask = new URLSearchParams(location.search), first = ask.get('app');
  if (first && by(first) && !by(first).link) { ask.delete('app'); open(first, String(ask) && '?' + ask); }
  window.neoOS = { open };
})();
