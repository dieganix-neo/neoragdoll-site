// The window's behaviour. Recording, hotkeys and files are done by src/;
// the two sides talk in plain strings: "name|value|value".
const $ = id => document.getElementById(id);
const host = window.chrome?.webview, MAC = !!window.neoMac;
const send = (...parts) => host?.postMessage(parts.join('|'));

const LENGTHS = [30, 60, 120, 300, 600];
const ACTIONS = [...LENGTHS.map(String), 'record'];      // same order as in main.cpp
const spoken = s => s < 60 ? `${s} seconds` : s === 60 ? '1 minute' : `${s / 60} minutes`;
const DEFAULTS = {
  source: 'screen:', sourceName: 'Main screen', fps: 60, height: 0, quality: 2, cursor: true,
  system: true, systemVolume: 100, mic: false, micVolume: 100, micId: '', micName: '',
  replay: true, buffer: 120, folder: '', autostart: false, tray: true, toast: true, chime: true,
};
// F6 to F10 belong to the other NEO apps, Alt+F9 and Alt+F10 to NVIDIA's.
const ALT = MAC ? 'Option' : 'Alt';
const DEFAULT_KEYS = { 30: { mods: 1, vk: 49, label: `${ALT}+1` }, 60: { mods: 1, vk: 50, label: `${ALT}+2` }, 120: { mods: 1, vk: 51, label: `${ALT}+3` }, 300: null, 600: null, record: { mods: 1, vk: 57, label: `${ALT}+9` } };

let settings = { ...DEFAULTS }, keys = { ...DEFAULT_KEYS }, defaultFolder = '', started = false;
let status = { state: 'off' }, clips = [], sources = [['screen:', 'Main screen']], mics = [], fresh = '';

// Text sizes where every pixel of the font covers whole screen pixels, also when Windows scales the screen.
function sharpText() {
  const r = devicePixelRatio, fit = r < 1 ? Math.round : Math.floor;
  for (const n of [2, 3]) document.documentElement.style.setProperty(`--f${n * 8}`, `${8 * Math.max(1, fit(n * r)) / r}px`);
}
sharpText();
addEventListener('resize', sharpText);

// ---------- settings ----------
function clean(raw) {
  const out = { ...DEFAULTS };
  for (const k of Object.keys(DEFAULTS)) if (typeof raw?.[k] === typeof DEFAULTS[k] && (typeof raw[k] !== 'number' || Number.isFinite(raw[k]))) out[k] = raw[k];
  if (![30, 60, 120].includes(out.fps)) out.fps = 60;
  if (![0, 720, 1080, 1440].includes(out.height)) out.height = 0;
  if (![0, 1, 2, 3].includes(out.quality)) out.quality = 2;
  if (!LENGTHS.includes(out.buffer)) out.buffer = 120;
  out.systemVolume = Math.min(150, Math.max(0, out.systemVolume)); out.micVolume = Math.min(200, Math.max(0, out.micVolume));
  return out;
}
function cleanKeys(raw) {
  const out = { ...DEFAULT_KEYS };
  for (const a of ACTIONS) {
    if (!raw || !(a in raw)) continue;
    const k = raw[a];
    out[a] = k && k.vk > 0 && k.vk < 255 ? { mods: k.mods & 7, vk: k.vk | 0, label: String(k.label).slice(0, 40) } : null;
  }
  return out;
}
const on = v => v ? 1 : 0;
function push() {
  const s = settings;
  send('config', s.source, s.fps, s.height, s.quality, on(s.cursor), s.micId, on(s.system), s.systemVolume, on(s.mic), s.micVolume, s.buffer);
}
const pushOptions = () => send('options', settings.folder || defaultFolder, on(settings.chime), on(settings.toast), on(settings.tray), on(settings.autostart));
const store = () => send('store', JSON.stringify({ settings, keys }));
function set(changes, options = false) {
  Object.assign(settings, changes); options ? pushOptions() : push(); store(); show();
}

const SWITCHES = { cursor: 0, system: 0, mic: 0, autostart: 1, tray: 1, toast: 1, chime: 1 };
for (const [id, options] of Object.entries(SWITCHES)) $(id).addEventListener('change', () => set({ [id]: $(id).checked }, !!options));
for (const id of ['systemVolume', 'micVolume']) $(id).addEventListener('input', () => set({ [id]: +$(id).value }));
$('replay').addEventListener('change', () => { settings.replay = $('replay').checked; send('replay', on(settings.replay)); store(); show(); });

// About how much memory the replay needs: the same sum as in engine.cpp.
function bytesPerSecond() {
  const w = status.width || 1920, h = status.height || 1080;
  return Math.max(1.5e6, w * h * settings.fps * [.045, .075, .11, .18][settings.quality]) / 8 + 24000;
}
const size = b => b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`;

function show() {
  for (const id of Object.keys(SWITCHES)) $(id).checked = settings[id];
  for (const id of ['systemVolume', 'micVolume']) { $(id).value = settings[id]; $(id).style.setProperty('--at', `${settings[id] / $(id).max * 100}%`); $(id).disabled = !settings[id.slice(0, -6)]; }
  $('replay').checked = settings.replay; $('mic-meter').hidden = !settings.mic; $('system-level').closest('.meter').style.opacity = settings.system ? 1 : .4;
  $('folder').textContent = $('folder').title = settings.folder || defaultFolder;
  $('buffer-note').textContent = `Uses about ${size(bytesPerSecond() * settings.buffer)} of memory. Nothing is written to the disk until you save a clip.`;
  drawSelects(); drawSaves();
}

// ---------- drop-downs ----------
const SELECTS = {
  source: { options: () => sources.some(s => s[0] === settings.source) ? sources : [...sources, [settings.source, settings.sourceName]], get: () => settings.source, set: v => set({ source: v, sourceName: sources.find(s => s[0] === v)?.[1] ?? settings.sourceName }), before: () => send('sources') },
  height: { options: () => [[0, 'Same as the screen'], [1440, '1440p'], [1080, '1080p'], [720, '720p']], get: () => settings.height, set: v => set({ height: v }) },
  fps: { options: () => [[30, '30'], [60, '60'], [120, '120']], get: () => settings.fps, set: v => set({ fps: v }) },
  quality: { options: () => [[0, 'Low, small files'], [1, 'Medium'], [2, 'High'], [3, 'Very high']], get: () => settings.quality, set: v => set({ quality: v }) },
  buffer: { options: () => LENGTHS.map(s => [s, spoken(s)]), get: () => settings.buffer, set: v => set({ buffer: v }) },
  micId: { options: () => { const all = [['', MAC ? 'Mac default' : 'Windows default'], ...mics]; return all.some(m => m[0] === settings.micId) ? all : [...all, [settings.micId, settings.micName || 'Not connected']]; }, get: () => settings.micId, set: v => set({ micId: v, micName: mics.find(m => m[0] === v)?.[1] ?? '' }) },
};
let closeMenu = null;
function drawSelects() {
  for (const [id, s] of Object.entries(SELECTS)) {
    const label = s.options().find(o => o[0] === s.get())[1];
    let span = $(id).querySelector('span');
    if (!span) {
      $(id).innerHTML = '<span></span><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5"/></svg>';
      span = $(id).querySelector('span');
    }
    span.textContent = label;
    $(id).setAttribute('aria-description', label);
  }
}
function openMenu(id) {
  const s = SELECTS[id], root = $(id).closest('dialog') || document.body, box = $(id), options = s.options(), menu = document.createElement('ul');
  menu.className = 'menu'; menu.setAttribute('role', 'listbox');
  let at = options.findIndex(o => o[0] === s.get());
  const items = options.map(([value, label]) => {
    const li = document.createElement('li');
    li.textContent = label; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', value === s.get());
    li.addEventListener('pointerenter', () => mark(options.findIndex(o => o[0] === value)));
    li.addEventListener('click', () => pick());
    menu.append(li); return li;
  });
  const mark = i => { at = (i + items.length) % items.length; items.forEach((li, n) => li.classList.toggle('at', n === at)); };
  const pick = () => { const value = options[at][0]; shut(); s.set(value); };
  const r = box.getBoundingClientRect();
  menu.style.minWidth = r.width + 'px'; root.append(menu); mark(at);
  menu.style.left = Math.max(8, Math.min(innerWidth - menu.offsetWidth - 8, document.dir === 'rtl' ? r.left : r.right - menu.offsetWidth)) + 'px';
  menu.style.top = Math.min(innerHeight - menu.offsetHeight - 8, r.bottom + 5) + 'px';
  box.setAttribute('aria-expanded', true);
  const onKey = e => {
    if (e.key === 'ArrowDown') mark(at + 1); else if (e.key === 'ArrowUp') mark(at - 1);
    else if (e.key === 'Enter' || e.key === ' ') pick(); else if (e.key === 'Escape' || e.key === 'Tab') shut(); else return;
    e.preventDefault(); e.stopPropagation();
  };
  const onDown = e => { if (!menu.contains(e.target) && !box.contains(e.target)) shut(); };
  const shut = closeMenu = () => {
    closeMenu = null; box.setAttribute('aria-expanded', false); menu.classList.add('out'); setTimeout(() => menu.remove(), 130);
    removeEventListener('keydown', onKey, true); removeEventListener('pointerdown', onDown, true);
  };
  addEventListener('keydown', onKey, true); addEventListener('pointerdown', onDown, true);
}
for (const id of Object.keys(SELECTS)) {
  SELECTS[id].fresh = () => { if (closeMenu && $(id).getAttribute('aria-expanded') === 'true') { closeMenu(); openMenu(id); } };
  $(id).setAttribute('aria-haspopup', 'listbox'); $(id).setAttribute('aria-expanded', false);
  $(id).addEventListener('click', () => { const mine = $(id).getAttribute('aria-expanded') === 'true'; closeMenu?.(); if (!mine) { SELECTS[id].before?.(); openMenu(id); } });
}


// ---------- replay and recording ----------
const clock = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, two = n => String(n).padStart(2, '0'); return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`; };
function drawSaves() {
  if (!$('saves').children.length) $('saves').append(...LENGTHS.map(s => {
    const b = document.createElement('button'), name = document.createElement('span'), key = document.createElement('small');
    name.textContent = s < 60 ? `Last ${s} sec` : `Last ${s / 60} min`; b.dataset.seconds = s; b.append(name, key);
    b.addEventListener('click', () => {
      if (s <= settings.buffer) { send('save', s); return; }
      set({ buffer: s }); say(`Now remembering the last ${spoken(s)}.`);
    });
    return b;
  }));
  for (const b of $('saves').children) {
    const s = +b.dataset.seconds, long = s > settings.buffer;
    b.querySelector('small').textContent = long ? 'Turn on' : keys[s]?.label ?? 'Save';
    b.disabled = !settings.replay; b.classList.toggle('later', long); b.title = long ? `Start remembering the last ${spoken(s)}. Uses about ${size(bytesPerSecond() * s)} of memory` : `Save the last ${spoken(s)}`;
  }
  $('record-key').textContent = keys.record?.label ?? '';
}
const PROBLEMS = { media: 'Windows media features are missing', permission: 'Allow Screen Recording in System Settings', encoder: `No video encoder works on this ${MAC ? 'Mac' : 'PC'}`, 'no picture': `${MAC ? 'macOS' : 'Windows'} sends no picture`, 'no sound': 'Recording without sound' };
function drawStatus() {
  const s = status, live = s.state === 'running';
  let text = !settings.replay ? 'Off'
    : live ? `Ready to save ${clock(Math.min(s.buffered, settings.buffer))}`
    : s.state === 'waiting' ? 'Waiting for the window to open' : s.state === 'failed' ? PROBLEMS[s.problem] ?? (settings.source.startsWith('window:') ? 'This window can not be recorded, pick the screen' : `${MAC ? 'macOS' : 'Windows'} refused (${s.problem})`) : 'Starting';
  if (live && s.problem) text = PROBLEMS[s.problem] ?? s.problem;
  if ($('says-state').textContent !== text) $('says-state').textContent = text;
  $('state').classList.toggle('live', live && settings.replay && !s.problem); $('state').classList.toggle('warned', !!settings.replay && (!!s.problem || s.state === 'waiting'));
  document.body.classList.toggle('recording', !!s.recording);
  $('record-text').textContent = s.recording ? `Stop  ${clock(s.recorded)}` : 'Start recording';
  $('fact-video').textContent = live ? `${s.width} x ${s.height}, ${s.fps} fps` : '-';
  const maker = s.encoder === 'Apple' ? 'Apple video chip' : /nvidia/i.test(s.encoder) ? 'NVIDIA NVENC' : /amd/i.test(s.encoder) ? 'AMD' : /intel|quick/i.test(s.encoder) ? 'Intel Quick Sync' : s.hardware ? s.encoder : 'Processor';
  $('fact-encoder').textContent = live ? maker : '-'; $('fact-encoder').title = live ? s.encoder : '';
  $('fact-memory').textContent = live ? size(s.memory) + (s.dropped / s.pictures > .02 ? `, ${Math.round(s.dropped / s.pictures * 100)}% skipped` : '') : '-';
  // Loudness in decibels, -50 to 0
  const level = v => `${Math.max(0, Math.min(100, (20 * Math.log10(Math.max(v, 1e-5)) + 50) * 2))}%`;
  $('system-level').style.setProperty('--level', level(live && settings.system ? s.systemPeak : 0)); $('mic-level').style.setProperty('--level', level(live && settings.mic ? s.micPeak : 0));
  $('mic-blocked').hidden = !s.micBlocked; $('busy').hidden = !s.recording;
}
$('record').addEventListener('click', () => send('record', on(!status.recording)));

let sayTimer = 0;
function say(text) {
  const box = $('says'); box.textContent = text;
  // Above an open dialog too
  if (box.matches(':popover-open')) box.hidePopover(); box.showPopover(); void box.offsetWidth; box.classList.add('on');
  clearTimeout(sayTimer); sayTimer = setTimeout(() => { box.classList.remove('on'); sayTimer = setTimeout(() => box.hidePopover(), 260); }, 2600);
}

if (MAC) {
  $('copy').title = $('copy').title.replace('Ctrl', 'Command');
  $('mic-blocked').textContent = 'macOS blocks the microphone. Switch NEO Clips on in System Settings, Privacy & Security, Microphone.';
  for (const s of document.querySelectorAll('.row span')) s.textContent = { 'PC sound': 'Mac sound', 'Start with Windows': 'Open when I log in' }[s.textContent] ?? s.textContent;
}

// ---------- clips ----------
const folderUrl = () => { const f = (settings.folder || defaultFolder).replaceAll('\\', '/'); return (f.startsWith('//') ? 'file:' : f.startsWith('/') ? 'file://' : 'file:///') + f.split('/').map(p => /^[A-Za-z]:$/.test(p) ? p : encodeURIComponent(p)).join('/'); };
const urlOf = clip => `${folderUrl()}/${encodeURIComponent(clip.name)}`;
const plain = name => name.replace(/\.mp4$/i, '');
function when(time) {
  const d = new Date(time), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(time).setHours(0, 0, 0, 0)) / 864e5), at = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return days === 0 ? `Today ${at}` : days === 1 ? `Yesterday ${at}` : d.toLocaleDateString([], { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}

// Little pictures: two videos at a time are opened, a frame is drawn, and the video is let go again.
const pictures = new Map(), waiting = []; let loading = 0;
function picture(clip) {
  const key = clip.name + clip.time + clip.size;
  if (!pictures.has(key)) { const c = document.createElement('canvas'); c.width = 480; c.height = 270; pictures.set(key, c); c.clip = clip; seen.observe(c); }
  return pictures.get(key);
}
const seen = new IntersectionObserver(list => { for (const e of list) if (e.isIntersecting) { seen.unobserve(e.target); waiting.push(e.target); } nextPicture(); }, { rootMargin: '200px' });
const openVideos = new Set();
function nextPicture() {
  while (loading < 2 && waiting.length) {
    const canvas = waiting.pop(), v = document.createElement('video'); loading++;
    openVideos.add(v); v.muted = true; v.preload = 'auto';
    let over = false;
    const done = () => { if (over) return; over = true; clearTimeout(timer); letGo(v); openVideos.delete(v); loading--; nextPicture(); };
    const timer = setTimeout(done, 8000);
    v.onloadedmetadata = () => { v.currentTime = Math.min(v.duration / 2 || 0, 600); };
    v.onseeked = () => { const k = Math.min(480 / v.videoWidth, 270 / v.videoHeight), w = v.videoWidth * k, h = v.videoHeight * k; canvas.getContext('2d').drawImage(v, (480 - w) / 2, (270 - h) / 2, w, h); canvas.drawn = true; done(); };
    v.onerror = done; v.src = urlOf(canvas.clip);
  }
}
function letGo(v) { v.onseeked = v.onloadedmetadata = v.onerror = null; v.pause(); v.removeAttribute('src'); v.load(); }

function drawClips() {
  $('count').textContent = clips.length ? `Clips (${clips.length})` : 'Clips';
  if (!clips.length) {
    const box = document.createElement('div'), art = document.createElement('canvas'), text = document.createElement('div'); box.className = 'empty';
    art.width = art.height = 12;
    const c = art.getContext('2d'), rows = '............ .rrrrrrrrrr. rrrrrrrrrrrr rrrrwrrrrrrr rrrrwwwrrrrr rrrrwwwwwrrr rrrrwwwwwrrr rrrrwwwrrrrr rrrrwrrrrrrr rrrrrrrrrrrr .rrrrrrrrrr. ............'.split(' ');
    rows.forEach((row, y) => [...row].forEach((k, x) => { if (k !== '.') { c.fillStyle = k === 'r' ? '#ff3346' : '#f4f6ff'; c.fillRect(x, y, 1, 1); } }));
    text.append('Nothing saved yet.', document.createElement('br'), keys[30] ? `Press ${keys[30].label} in a game to keep the last 30 seconds.` : 'Your clips will show up here.');
    box.append(art, text); $('grid').replaceChildren(box); $('grid').style.display = 'grid'; return;
  }
  $('grid').replaceChildren(...clips.map(clip => {
    const b = document.createElement('button'), shot = document.createElement('div'), time = document.createElement('time'), name = document.createElement('p'), about = document.createElement('small');
    b.className = 'clip' + (clip.name === fresh ? ' new' : ''); shot.className = 'shot';
    time.textContent = clip.ms ? clock(clip.ms / 1000) : '?'; name.textContent = plain(clip.name).replace(/ \d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d/, ''); b.title = plain(clip.name);
    about.textContent = `${when(clip.time)} · ${size(clip.size)}`;
    shot.append(picture(clip), time); b.append(shot, name, about);
    b.addEventListener('click', () => watch(clip)); return b;
  }));
  const kept = new Set(clips.map(c => c.name + c.time + c.size)); for (const k of pictures.keys()) if (!kept.has(k)) pictures.delete(k);
}
$('open-folder').addEventListener('click', () => send('openfolder'));

// ---------- watching and trimming ----------
const video = $('video'); let watched = null, from = 0, to = 0, length = 0, armed = 0;
const PLAY = '<svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true"><path d="M3 1.5v11l9-5.5z"/></svg>', PAUSE = '<svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true"><path d="M2.5 1.5h3v11h-3zM8.5 1.5h3v11h-3z"/></svg>';
const LOUD = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 6v4h2.5L8 13V3L4.5 6zM10.5 5.5q2 2.5 0 5M12.5 3.5q3.5 4.5 0 9"/></svg>', QUIET = LOUD.replace(/M10\.5.*?"/, 'M11 6l3.5 4M14.5 6 11 10"');
const fine = s => `${clock(s)}.${Math.floor(s * 10 + 1e-6) % 10}`;
function watch(clip) {
  watched = clip; $('title').value = plain(clip.name); from = 0; to = length = clip.ms / 1000; disarm(); $('trim').disabled = true; $('trim').textContent = 'Save trimmed copy';
  video.src = urlOf(clip); $('viewer').showModal(); video.play().catch(() => {}); drawStrip();
}
video.addEventListener('loadedmetadata', () => { if (Number.isFinite(video.duration)) { const whole = to >= length; length = video.duration; if (whole || to > length) to = length; drawStrip(); } });
video.addEventListener('error', () => { if (video.getAttribute('src')) say('This video could not be opened.'); });
for (const e of ['play', 'pause']) video.addEventListener(e, () => { $('play').innerHTML = video.paused ? PLAY : PAUSE; $('play').setAttribute('aria-label', video.paused ? 'Play' : 'Pause'); if (!video.paused) follow(); });
video.addEventListener('timeupdate', () => drawHead()); video.addEventListener('seeked', () => drawHead());
$('play').innerHTML = PLAY; $('mute').innerHTML = LOUD;
// Plays only the kept part, round and round
function follow() { if (video.paused || !watched) return; if (video.currentTime >= to - .02 || video.ended) { video.currentTime = from; } drawHead(); requestAnimationFrame(follow); }
video.addEventListener('ended', () => { if (watched) { video.currentTime = from; video.play().catch(() => {}); } });
const toggle = () => { if (video.paused) { if (video.currentTime < from || video.currentTime >= to - .02) video.currentTime = from; video.play().catch(() => {}); } else video.pause(); };
$('play').addEventListener('click', toggle); $('stage').addEventListener('click', toggle);
$('mute').addEventListener('click', () => { video.muted = !video.muted; $('mute').innerHTML = video.muted ? QUIET : LOUD; });
function drawHead() { $('head').style.left = `${length ? Math.min(1, video.currentTime / length) * 100 : 0}%`; $('time').textContent = `${fine(video.currentTime)} / ${fine(length)}`; }
function drawStrip() {
  const p = s => `${length ? s / length * 100 : 0}%`;
  $('from').style.left = $('kept').style.left = p(from); $('to').style.left = p(to); $('kept').style.right = `${length ? 100 - to / length * 100 : 0}%`;
  for (const [id, v] of [['from', from], ['to', to]]) { $(id).setAttribute('aria-valuemin', 0); $(id).setAttribute('aria-valuemax', length.toFixed(1)); $(id).setAttribute('aria-valuenow', v.toFixed(1)); $(id).setAttribute('aria-valuetext', fine(v)); }
  const cut = from > .01 || to < length - .01; $('trim').disabled = !cut;
  $('length').textContent = cut ? `Keeps ${fine(to - from)}` : 'Drag the blue ends to trim'; drawHead();
}
function move(which, s) {
  const least = Math.min(.5, length);
  if (which === 'from') from = Math.max(0, Math.min(to - least, s)); else if (which === 'to') to = Math.min(length, Math.max(from + least, s));
  video.currentTime = which === 'from' ? from : which === 'to' ? Math.max(from, to - .05) : Math.max(0, Math.min(length - .01, s)); drawStrip();
}
$('strip').addEventListener('pointerdown', e => {
  if (e.button) return;
  const which = e.target.closest('.grip')?.id ?? 'head', box = $('strip').getBoundingClientRect(), at = x => (x - box.left) / box.width * length, wasPlaying = !video.paused;
  video.pause(); $('strip').setPointerCapture(e.pointerId); if (which === 'head') move(which, at(e.clientX)); else $(which).focus();
  const drag = m => move(which, at(m.clientX));
  $('strip').addEventListener('pointermove', drag);
  const up = () => { $('strip').removeEventListener('pointermove', drag); if (wasPlaying && which === 'head') video.play().catch(() => {}); };
  $('strip').addEventListener('lostpointercapture', up, { once: true });
});
// The file has to be closed before Windows can rename or delete it.
async function release() { letGo(video); for (const v of openVideos) letGo(v); await new Promise(r => setTimeout(r, 250)); }
function closeViewer() { if (!$('viewer').open || $('viewer').classList.contains('out')) return; rename(); watched = null; letGo(video); shutDialog('viewer'); }
function shutDialog(id) { $(id).classList.add('out'); setTimeout(() => { $(id).close(); $(id).classList.remove('out'); }, 150); }
$('viewer-close').addEventListener('click', closeViewer);
$('viewer').addEventListener('cancel', e => { e.preventDefault(); closeViewer(); });
for (const id of ['viewer', 'settings']) $(id).addEventListener('pointerdown', e => { if (e.target === $(id)) { const r = $(id).getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) id === 'viewer' ? closeViewer() : closeSettings(); } });
$('copy').addEventListener('click', () => send('copy', watched.name)); $('reveal').addEventListener('click', () => send('reveal', watched.name));
$('trim').addEventListener('click', () => { video.pause(); $('trim').disabled = true; $('trim').textContent = 'Saving'; send('trim', watched.name, Math.round(from * 1000), Math.round(to * 1000)); });
function disarm() { clearTimeout(armed); armed = 0; $('delete').textContent = 'Delete'; $('delete').classList.remove('stop'); }
$('delete').addEventListener('click', async () => {
  if (!armed) { $('delete').textContent = 'Sure?'; $('delete').classList.add('stop'); armed = setTimeout(disarm, 3000); return; }
  const name = watched.name; disarm(); watched = null; shutDialog('viewer'); await release(); send('delete', name);
});
async function rename() {
  const wanted = $('title').value.trim(), clip = watched;
  if (!clip || !wanted || wanted === plain(clip.name)) { if (clip) $('title').value = plain(clip.name); return; }
  const at = video.currentTime; clip.renaming = true; await release(); clip.at = at; send('rename', clip.name, wanted.replaceAll('|', ' '));
}
$('title').addEventListener('change', rename);
$('title').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') $('title').blur(); if (e.key === 'Escape') { $('title').value = plain(watched.name); $('title').blur(); e.preventDefault(); } });
$('viewer').addEventListener('keydown', e => {
  const grip = e.target.closest?.('.grip')?.id, step = e.shiftKey ? 1 : .1;
  if (e.key === ' ' && e.target.tagName !== 'BUTTON') toggle();
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const d = e.key === 'ArrowLeft' ? -1 : 1; if (grip) move(grip, (grip === 'from' ? from : to) + d * step); else move('head', video.currentTime + d * (e.shiftKey ? 1 : 5)); }
  else if (e.key === 'i') move('from', video.currentTime); else if (e.key === 'o') move('to', video.currentTime);
  else return;
  e.preventDefault();
});

// ---------- settings window ----------
$('gear').addEventListener('click', () => { closeMenu?.(); send('mics'); show(); note = ''; drawKeys(); $('settings').showModal(); });
function closeSettings() { if (!$('settings').open || $('settings').classList.contains('out')) return; closeMenu?.(); if (listening) listen(null); shutDialog('settings'); }
$('settings-close').addEventListener('click', closeSettings);
$('settings').addEventListener('cancel', e => { e.preventDefault(); if (!listening) closeSettings(); });
$('choose').addEventListener('click', () => send('choosefolder')); $('quit').addEventListener('click', () => send('quit'));

// ---------- hotkeys ----------
let listening = null, note = '';
const clearKeys = () => ACTIONS.forEach((a, i) => send('hotkey', i, 0, 0));
function sendKeys() { clearKeys(); ACTIONS.forEach((a, i) => { if (keys[a]) send('hotkey', i, keys[a].mods, keys[a].vk); }); }
const actionName = a => a === 'record' ? 'Record' : `Last ${spoken(+a)}`;
function drawKeys() {
  $('keys-note').textContent = note || 'Click a key, then press the new one.'; $('keys-note').classList.toggle('warn', !!note);
  $('keys-list').replaceChildren(...ACTIONS.map(a => {
    const row = document.createElement('div'), name = document.createElement('span'), button = document.createElement('button'), clear = document.createElement('button');
    row.className = 'row key'; name.textContent = actionName(a);
    button.className = 'set' + (listening === a ? ' listening' : ''); button.textContent = listening === a ? 'Press a key' : keys[a]?.label ?? 'None'; button.setAttribute('aria-label', `${actionName(a)}: ${button.textContent}`);
    button.addEventListener('click', () => listen(listening === a ? null : a));
    clear.className = 'clear'; clear.title = 'Remove'; clear.setAttribute('aria-label', `Remove: ${actionName(a)}`);
    clear.innerHTML = '<svg width="10" height="10" viewBox="0 0 12 12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M1.5 1.5l9 9M10.5 1.5l-9 9"/></svg>';
    clear.addEventListener('click', () => { keys[a] = null; listening = null; note = ''; keysChanged(); });
    row.append(name, button, clear); return row;
  }));
}
// While waiting for a key the old hotkeys are switched off, so pressing Alt+1 sets it instead of saving a clip.
function listen(a) { listening = a; note = ''; if (a) clearKeys(); else sendKeys(); drawKeys(); }
function keysChanged() { sendKeys(); drawKeys(); drawSaves(); store(); }
function keyLabel(e) {
  const named = { ' ': 'Space', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc', Delete: 'Del', Insert: 'Ins', PageUp: 'PgUp', PageDown: 'PgDn' };
  const key = e.code.startsWith('Numpad') ? 'Num ' + (e.code.slice(6).length === 1 ? e.code.slice(6) : ({ Add: '+', Subtract: '-', Multiply: '*', Divide: '/', Decimal: '.' })[e.code.slice(6)] ?? e.code.slice(6))
    : /^(Key|Digit)/.test(e.code) ? (e.keyCode >= 48 && e.keyCode <= 90 ? String.fromCharCode(e.keyCode) : e.code.replace(/^(Key|Digit)/, '')) : named[e.key] ?? (e.key.length === 1 ? e.key.toUpperCase() : e.key);
  return [e.ctrlKey && (MAC ? 'Control' : 'Ctrl'), e.altKey && (MAC ? 'Option' : 'Alt'), e.shiftKey && 'Shift', key].filter(Boolean).join('+');
}
addEventListener('keydown', e => {
  if (!listening) return;
  e.preventDefault(); e.stopPropagation();
  if (['Control', 'Alt', 'AltGraph', 'Shift', 'Meta'].includes(e.key) || !e.keyCode || e.keyCode === 229 || e.repeat) return;
  const key = { mods: (e.altKey ? 1 : 0) | (e.ctrlKey ? 2 : 0) | (e.shiftKey ? 4 : 0), vk: e.keyCode, label: keyLabel(e).replaceAll('|', '') };
  for (const a of ACTIONS) if (keys[a]?.vk === key.vk && keys[a].mods === key.mods) keys[a] = null;   // one key, one job
  keys[listening] = key; listening = null; note = ''; keysChanged();
}, true);

// ---------- window ----------
$('bar').addEventListener('pointerdown', e => { if (e.button === 0 && !e.target.closest('button')) { closeMenu?.(); if (e.detail < 2) send('drag'); } });
$('bar').addEventListener('dblclick', e => { if (!e.target.closest('button')) send('maximize'); });
$('min').addEventListener('click', () => send('minimize')); $('max').addEventListener('click', () => send('maximize')); $('close').addEventListener('click', () => send('close'));
addEventListener('contextmenu', e => e.preventDefault());
for (const e of ['dragstart', 'dragover', 'drop']) addEventListener(e, x => x.preventDefault());
addEventListener('pointerdown', e => {
  const b = e.target.closest?.('.btn,.saves button,.big'); if (!b || b.disabled) return;
  const r = b.getBoundingClientRect(), d = 2 * Math.hypot(Math.max(e.clientX - r.left, r.right - e.clientX), r.height), s = document.createElement('i');
  s.className = 'ripple'; s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
  b.append(s); setTimeout(() => s.remove(), 600);
});

// ---------- messages from the app ----------
const table = text => text.split('\n').filter(Boolean).map(line => line.split('\t'));
const DID = {
  copy: ok => say(ok ? `Copied. Press ${MAC ? 'Command' : 'Ctrl'}+V in Discord or a folder.` : 'Could not copy it.'),
  delete: ok => say(ok ? `Moved to the ${MAC ? 'Trash' : 'Recycle Bin'}.` : 'Could not delete it.'),
  store: () => say('Your settings could not be saved.'),
  trim: (ok, name) => { $('trim').textContent = 'Save trimmed copy'; if (watched) drawStrip(); if (ok) fresh = name; say(ok ? 'Trimmed copy saved.' : 'Could not trim this video.'); },
  rename(ok, name) {
    if (!ok) say('That name can not be used.');
    if (!watched?.renaming) return;
    watched.renaming = false; if (ok) watched.name = name;
    $('title').value = plain(watched.name); video.src = urlOf(watched); video.currentTime = watched.at || 0;
  },
};
const HANDLERS = {
  about(version, folder) { $('version').textContent = `Version ${version}`; defaultFolder = folder; },
  init(text) {
    let saved = {}; try { saved = JSON.parse(text) || {}; } catch {}
    settings = clean(saved.settings); keys = cleanKeys(saved.keys); sources = [[settings.source, settings.sourceName]]; started = true;
    show(); drawStatus(); drawClips(); pushOptions(); push(); send('replay', on(settings.replay)); sendKeys(); send('sources'); send('shown');
  },
  shown() { document.body.classList.add('shown'); },
  status(state, problem, encoder, hardware, recording, width, height, fps, buffered, recorded, memory, pictures, dropped, systemPeak, micPeak, micBlocked, replay) {
    const before = status.width * status.height;
    status = { state, problem, encoder, hardware: +hardware, recording: +recording, width: +width, height: +height, fps: +fps, buffered: +buffered, recorded: +recorded, memory: +memory, pictures: +pictures || 1, dropped: +dropped, systemPeak: +systemPeak, micPeak: +micPeak, micBlocked: +micBlocked };
    drawStatus(); if (before !== status.width * status.height) show();
  },
  sources(text) { sources = table(text); const mine = sources.find(s => s[0] === settings.source); if (mine) settings.sourceName = mine[1]; drawSelects(); SELECTS.source.fresh(); },
  mics(text) { mics = table(text); drawSelects(); },
  clips(text) {
    clips = text.split('\n').filter(Boolean).map(l => { const [name, bytes, time, ms, width, height] = l.split('|'); return { name, size: +bytes, time: +time, ms: +ms, width: +width, height: +height }; }).sort((a, b) => b.time - a.time);
    drawClips();
  },
  saved(recording, ok, name, seconds) {
    if (ok === '1') { fresh = name; const b = $('saves').querySelector(`[data-seconds="${LENGTHS.find(s => s >= Math.floor(+seconds))}"]`); if (recording !== '1' && b) { b.classList.add('fresh'); setTimeout(() => b.classList.remove('fresh'), 1200); } say(recording === '1' ? 'Recording saved.' : 'Clip saved.'); }
    else say(recording === '1' ? 'The recording could not be saved. Is the disk full?' : 'The clip could not be saved.');
  },
  off() { say('Replay is off, so there was nothing to save.'); },
  folder(path) { set({ folder: path }, true); },
  did(what, ok, about) { DID[what]?.(ok === '1', about); },
  hotkeyfailed(i) { const k = keys[ACTIONS[+i]]; if (!k) return; note = `Another app already uses ${k.label}. Pick a different key.`; drawKeys(); say(note); },
  active(is) { document.body.classList.toggle('asleep', is !== '1'); motes(is === '1'); },
  zoomed(is) { $('max').title = is === '1' ? 'Restore' : 'Maximize'; },
};
const WHOLE = ['init', 'sources', 'mics', 'clips', 'folder'];      // one value, which may hold bars itself
function receive(message) {
  const cut = message.indexOf('|'), name = cut < 0 ? message : message.slice(0, cut), rest = cut < 0 ? '' : message.slice(cut + 1);
  HANDLERS[name]?.(...(WHOLE.includes(name) ? [rest] : rest.split('|')));
}

// ---------- drifting motes, as on the passwords site ----------
const motes = (() => {
  const canvas = $('motes'), ctx = canvas.getContext('2d');
  const tones = ['214,226,255', '196,181,255', '255,255,255', '150,200,255'];
  const sprites = tones.map(c => Array.from({ length: 8 }, (_, i) => {
    const s = document.createElement('canvas'); s.width = s.height = 48;
    const x = s.getContext('2d'), g = x.createRadialGradient(24, 24, 0, 24, 24, 24), b = i / 7;
    g.addColorStop(0, `rgba(${c},1)`); g.addColorStop(.2 + .15 * b, `rgba(${c},${.9 - .5 * b})`); g.addColorStop(.45 + .25 * b, `rgba(${c},${.12 + .1 * b})`); g.addColorStop(1, `rgba(${c},0)`);
    x.fillStyle = g; x.fillRect(0, 0, 48, 48); return s;
  }));
  let w, h, last = 0, clock = 0, frame = 0, awake = true;
  const make = y => { const z = Math.random() ** 1.6; return { x: Math.random(), y: y ?? Math.random(), z, size: 1 + z * 3.6, speed: .006 + z * .018, sway: Math.random() * 6.28, tone: Math.random() < .45 ? 0 : Math.random() < .5 ? 1 : Math.random() < .6 ? 2 : 3, blur: Math.min(7, Math.round(Math.abs(z - .55) * 12)) }; };
  const all = Array.from({ length: 80 }, () => make());
  function resize() { w = innerWidth; h = innerHeight; const r = devicePixelRatio; canvas.width = w * r; canvas.height = h * r; ctx.setTransform(r, 0, 0, r, 0, 0); }
  function draw(now) {
    const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now; clock += dt;
    ctx.clearRect(0, 0, w, h); ctx.globalCompositeOperation = 'lighter';
    for (const m of all) {
      m.y -= m.speed * dt * (1 + .3 * Math.sin(clock * .3 + m.sway)); m.x += (Math.sin(clock * .25 + m.sway) * .007 + .0024) * dt;
      if (m.y < -.05) Object.assign(m, make(1.05)); if (m.x > 1.05) m.x = -.05;
      const beam = Math.exp(-((m.x - .78 + m.y * .35) ** 2) * 18) * (1 - m.y), twinkle = .55 + .45 * Math.sin(clock * (1 + m.z * 2) + m.sway * 3), s = m.size * (3 + m.blur * .9);
      ctx.globalAlpha = Math.min(1, (.25 + .45 * m.z + .7 * beam) * twinkle); ctx.drawImage(sprites[m.tone][m.blur], m.x * w - s / 2, m.y * h - s / 2, s, s);
    }
    frame = awake && !matchMedia('(prefers-reduced-motion: reduce)').matches ? requestAnimationFrame(draw) : 0;
  }
  addEventListener('resize', resize); resize(); frame = requestAnimationFrame(draw);
  // Asleep while another app is in front, so nothing is drawn while you play.
  return on => { awake = on; if (on && !frame) { last = 0; frame = requestAnimationFrame(draw); } };
})();

if (host) { host.addEventListener('message', e => receive(e.data)); send('ready'); }
else { receive('about|1.0.0|C:\\Videos\\NEO Clips'); receive('init|{}'); receive('shown'); }   // opened in a normal browser, to look at the design
