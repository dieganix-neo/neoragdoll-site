'use strict';
// The launcher's window. All text from the internet goes in with textContent.
const $ = s => document.querySelector(s);
const main = $('#main'), dlg = $('#dialog');
// Text sizes where every pixel of the font covers whole screen pixels, also when Windows scales the screen.
function sharpText() {
  const r = devicePixelRatio, fit = r < 1 ? Math.round : Math.floor;
  for (const n of [2, 3, 6]) document.documentElement.style.setProperty(`--f${n * 8}`, `${8 * Math.max(1, fit(n * r)) / r}px`);
}
sharpText();
const MAC = navigator.platform.startsWith('Mac');
document.documentElement.classList.toggle('mac', MAC);
addEventListener('resize', sharpText);
let S = null, manifest = null, view = 'play', packId = null;
const progress = new Map(), support = {};
const LOADERS = { vanilla: 'Vanilla', fabric: 'Fabric', forge: 'Forge', neoforge: 'NeoForge', quilt: 'Quilt' };
const TYPE = { release: 'Release', snapshot: 'Snapshot', old_beta: 'Beta', old_alpha: 'Alpha' };

function h(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split('.'), el = document.createElement(name);
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  if (name === 'button') el.type = 'button';
  el.append(...kids.flat(9).filter(k => k != null && k !== false));
  return el;
}
function svg(d) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  s.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', d); s.append(p); return s;
}
const PENCIL = 'M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19z';
const X = 'M6 6l12 12M18 6L6 18', DOWN = 'M6 9l6 6 6-6', BACK = 'M15 5l-7 7 7 7';

async function call(name, ...args) {
  const r = await window.neo.call(name, ...args);
  if (r.error) throw Object.assign(new Error(r.error), { code: r.code, detail: r.detail });
  return r.ok;
}
function toast(text, { bad, action, run } = {}) {
  const t = h(`div.toast${bad ? '.bad' : ''}`, {}, h('span', {}, text), action && h('button.link', { onclick: () => { t.remove(); run(); } }, action));
  $('#toasts').append(t);
  setTimeout(() => { t.classList.add('bye'); setTimeout(() => t.remove(), 260); }, bad ? 9000 : 4500);
}
/** Runs a button's job: shows it working, and says what went wrong. */
async function during(btn, fn) {
  if (btn.disabled) return;
  btn.disabled = true; btn.classList.add('busy');
  try { return await fn(); } catch (e) { toast(e.message, { bad: true }); } finally { btn.disabled = false; btn.classList.remove('busy'); }
}

// ---------- pictures ----------
const STARTERS = NEO_ICONS.starters;
/** One of Minecraft's own icons. The first time, the textures are still on their way. */
const gameIcon = (id, small) => {
  const img = h('img.cube', { alt: '', draggable: 'false' }), src = NEO_ICONS.url(id, small);
  if (src) img.src = src; else { img.classList.add('soon'); texturesReady.then(() => { img.src = NEO_ICONS.url(id, small) || 'icon.png'; img.classList.remove('soon'); }); }
  return img;
};
let texturesReady = loadTextures();
async function loadTextures() {
  try { await NEO_ICONS.load(await call('textures', NEO_ICONS.needs)); return true; } catch { return false; }
}
// Opened without internet the first time: get them once it's back.
addEventListener('online', async () => { if (await texturesReady) return; texturesReady = loadTextures(); if (await texturesReady && S && !dlg.open) render(); });
function face(a) {
  const f = h('div.face', {}, a.name[0].toUpperCase());
  const img = h('img', { alt: '' });
  img.onload = () => f.replaceChildren(img);
  img.src = `https://mc-heads.net/avatar/${encodeURIComponent(a.type === 'microsoft' ? a.uuid.replace(/-/g, '') : a.name)}/68`;
  return f;
}
const icon = i => { const img = h('img.icon', { alt: '', loading: 'lazy' }); if (!i.icon) return h('div.icon.none', {}, gameIcon('block:crafting_table', true)); img.src = i.icon; return img; };

// ---------- helpers ----------
const target = id => {
  if (id !== 'main') { const p = S.packs.find(x => x.id === id); if (p) return p; }
  return { id: 'main', name: `Minecraft ${S.main.mc}`, mc: S.main.mc, loader: 'vanilla', color: 'green', icon: S.main.icon, played: S.main.played, time: S.main.time, items: [] };
};
const iconId = p => (NEO_ICONS.has(p.icon?.game) ? p.icon.game : NEO_ICONS.starter(p.color));
const art = p => (p.icon?.image ? h('img.cube.pic', { src: p.icon.image, alt: '', draggable: 'false' }) : gameIcon(iconId(p)));
const editArt = p => h('button.edit-art', { 'aria-label': `Change the icon of ${p.name}`, title: 'Change icon', onclick: () => editIcon(p) }, art(p), h('span', {}, svg(PENCIL)));
const loaderTag = p => h(`span.tag.${p.loader}`, {}, LOADERS[p.loader]);
const mb = n => (n / 1048576 >= 100 ? Math.round(n / 1048576) : (n / 1048576).toFixed(1));
const date = d => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
function ago(t) {
  if (!t) return 'Not played yet';
  const m = Math.round((Date.now() - t) / 60000);
  return m < 2 ? 'Played just now' : m < 60 ? `Played ${m} min ago` : m < 1440 ? `Played ${Math.round(m / 60)} h ago` : `Played ${date(t)}`;
}
const played = ms => (ms < 60000 ? '' : ms < 3600000 ? `${Math.round(ms / 60000)} min total` : `${(ms / 3600000).toFixed(1)} h total`);
const count = p => { const n = p.items.filter(i => i.type === 'mod').length; return `${n} ${n === 1 ? 'mod' : 'mods'}`; };
const short = n => Intl.NumberFormat('en', { notation: 'compact' }).format(n);

async function refresh(next) { S = next || await call('state'); chrome(); }
function chrome() {
  $('#pack-count').textContent = S.packs.length || '';
  const a = S.accounts.find(x => x.id === S.account), el = $('#account');
  el.replaceChildren(...(a ? [face(a), h('span', {}, h('b', {}, a.name), h('small', {}, a.type === 'microsoft' ? 'Microsoft' : 'Offline'))]
    : [h('div.face', {}, '+'), h('span', {}, h('b', {}, 'Add account'), h('small', {}, 'Needed to play'))]));
  $('#update').hidden = !S.updateReady;
  if (MAC) $('#update').textContent = 'Get the new version';
}
function go(v, id = null) {
  view = v; packId = id;
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.view === v));
  main.scrollTop = 0;
  render();
}
function render() {
  const el = VIEWS[view]();
  main.replaceChildren(el);
}

// ---------- play ----------
async function play(id, opts) {
  try {
    if (S.running.includes(id)) return;
    progress.set(id, { step: 'Getting ready' }); paint();
    await call('play', id, opts);
  } catch (e) {
    if (e.code === 'account') accounts(() => play(id, opts));
    else toast(e.message, { bad: true, action: e.detail ? 'Details' : null, run: () => box('What went wrong', h('div.code.log', {}, e.detail)) });
  } finally { progress.delete(id); paint(); }
}
function goButton(id) {
  const b = h('button.go', { 'data-go': id, onclick: () => {
    if (S.running.includes(id)) call('stop', id); else if (progress.has(id)) call('cancel', id); else play(id);
  } });
  paintGo(b);
  return b;
}
function paintGo(b) {
  const id = b.dataset.go, p = progress.get(id), live = S.running.includes(id);
  b.classList.toggle('work', Boolean(p) && !live); b.classList.toggle('live', live);
  if (live) return b.replaceChildren(h('span.rest', {}, 'Playing'), h('span.hov', {}, 'Stop game'));
  if (!p) return b.replaceChildren(h('span', {}, 'Play'));
  const part = p.total ? p.bytes / p.total : p.part;
  if (!b.querySelector('i')) b.replaceChildren(h('i'), h('span', {}, h('b'), h('small')));
  b.querySelector('i').style.width = `${Math.min(100, (part || 0) * 100)}%`;
  b.querySelector('b').textContent = p.step;
  b.querySelector('small').textContent = p.total ? `${mb(p.bytes)} of ${mb(p.total)} MB · click to cancel` : 'Click to cancel';
}
const paint = () => document.querySelectorAll('[data-go]').forEach(paintGo);

const VIEWS = {
  play() {
    const p = target(S.selected), a = S.accounts.find(x => x.id === S.account);
    const recent = S.packs.filter(x => x.id !== p.id).slice(0, 4);
    if (p.id !== 'main') { recent.unshift(target('main')); recent.length = Math.min(4, recent.length); }
    return h('section.view.play', {},
      h('div.hero', {}, editArt(p), h('div', {}, h('h1', {}, p.name),
        h('p', {}, loaderTag(p), p.id !== 'main' && `Minecraft ${p.mc}`, p.items.length > 0 && h('span', {}, count(p)), h('span', {}, [ago(p.played), played(p.time)].filter(Boolean).join(', '))))),
      h('div.dock.glass', {},
        h('button.picker', { onclick: pickProfile, 'aria-label': 'Choose what to play' }, art(p),
          h('div.who', {}, h('b', {}, p.name), h('small', {}, a ? `Playing as ${a.name}` : 'Choose what to play')), svg(DOWN)),
        goButton(p.id)),
      recent.length > 0 && h('div.recent', {}, recent.map((x, i) => packCard(x, i, async () => { await refresh(await call('select', x.id)); render(); }))));
  },

  versions() {
    const st = VIEWS.versions.st ||= { q: '', type: 'release', loader: 'vanilla' };
    const rows = h('div.card.rows'), info = h('span.dim');
    const draw = async () => {
      if (!manifest) { rows.replaceChildren(h('div.empty', {}, 'Loading versions…')); try { manifest = await call('versions'); } catch (e) { rows.replaceChildren(h('div.empty', {}, e.message, h('br'), h('button.btn', { onclick: draw }, 'Try again'))); return; } }
      let ok = null;
      if (st.loader !== 'vanilla') {
        if (!support[st.loader]) { rows.replaceChildren(h('div.empty', {}, `Asking ${LOADERS[st.loader]}…`)); try { support[st.loader] = new Set(await call('supported', st.loader)); } catch (e) { rows.replaceChildren(h('div.empty', {}, e.message)); return; } }
        ok = support[st.loader];
      }
      const q = st.q.trim().toLowerCase();
      const list = manifest.versions.filter(v => (st.type === 'all' || v.type === st.type) && (!ok || ok.has(v.id)) && (!q || v.id.toLowerCase().includes(q)));
      info.textContent = `${list.length} ${list.length === 1 ? 'version' : 'versions'}`;
      rows.replaceChildren(...(list.length ? list.map(v => {
        const on = st.loader === 'vanilla' && S.selected === 'main' && S.main.mc === v.id;
        return h(`div.row${on ? '.on' : ''}`, {},
          h('div.who', {}, h('b', {}, v.id), h('small', {}, date(v.releaseTime))),
          v.id === manifest.latest.release ? h('span.tag.forge', {}, 'Latest') : st.type === 'all' && h('span.tag', {}, TYPE[v.type]),
          h('div.acts', {},
            h('button.btn.small.quiet', { onclick: () => newPack({ mc: v.id, loader: st.loader }) }, 'Make modpack'),
            st.loader === 'vanilla' && h(`button.btn.small${on ? '.done' : ''}`, { onclick: async () => { await refresh(await call('useVersion', v.id)); go('play'); } }, on ? 'Selected' : 'Select')));
      }) : [h('div.empty', {}, 'Nothing matches. Try another filter.')]));
    };
    const el = h('section.view', {}, h('div.head', {}, h('h1', {}, 'Versions'), info),
      h('div.tools', {}, h('input.input', { placeholder: 'Search versions', value: st.q, oninput: e => { st.q = e.target.value; draw(); } }),
        seg([['release', 'Releases'], ['snapshot', 'Snapshots'], ['old_beta', 'Beta'], ['old_alpha', 'Alpha'], ['all', 'All']], st.type, v => { st.type = v; draw(); }),
        choose(Object.entries(LOADERS).map(([k, v]) => [k, k === 'vanilla' ? 'Any loader' : v]), st.loader, v => { st.loader = v; draw(); })), rows);
    draw();
    return el;
  },

  packs() {
    if (packId) return packView();
    return h('section.view', {}, h('div.head', {}, h('h1', {}, 'Modpacks'),
      h('button.btn.quiet', { onclick: importPack }, 'Import'), h('button.btn.quiet', { onclick: browsePacks }, 'Browse modpacks'), h('button.btn.fill', { onclick: () => newPack() }, 'New modpack')),
    S.packs.length ? h('div.packs', {}, S.packs.map((p, i) => packCard(p, i, () => go('packs', p.id))))
      : h('div.card.empty', {}, h('p', {}, 'Make your own modpack: pick a version, then add mods with one click.'), h('button.btn.fill', { onclick: () => newPack() }, 'New modpack')));
  },

  settings() {
    const s = S.settings, set = async c => { try { S = await call('settings', c); } catch (e) { toast(e.message, { bad: true }); } };
    const row = (title, about, ...ctl) => h('div.set', {}, h('div.who', {}, h('b', {}, title), h('small', {}, about)), h('div.ctl', {}, ctl));
    const size = s.fullscreen ? 'full' : s.width ? `${s.width}x${s.height}` : '';
    const sizes = ['1280x720', '1600x900', '1920x1080', '2560x1440'];
    if (size && size !== 'full' && !sizes.includes(size)) sizes.push(size);
    return h('section.view', {}, h('div.head', {}, h('h1', {}, 'Settings')),
      h('div.card.pad', {},
        row('Memory', `How much of this PC’s ${Math.round(S.totalMb / 1024)} GB Minecraft may use`, memory(s.memory, v => set({ memory: v }))),
        row('Game window', 'Size when Minecraft opens', choose([['', 'Default'], ...sizes.map(x => [x, x.replace('x', ' × ')]), ['full', 'Full screen']], size, v => {
          const [w, he] = v.includes('x') ? v.split('x').map(Number) : [0, 0]; set({ width: w, height: he, fullscreen: v === 'full' });
        })),
        row('When the game starts', 'What this window does', choose([['minimize', 'Minimise'], ['keep', 'Stay open'], ['close', 'Close']], s.onLaunch, v => set({ onLaunch: v })))),
      h('div.card.pad', {},
        row('Main game folder', S.mainDir, h('button.btn.small.quiet', { onclick: () => call('openFolder', 'main') }, 'Open'), h('button.btn.small.quiet', { onclick: async () => { S = await call('pickMainDir'); render(); } }, 'Change'),
          s.mainDir && h('button.btn.small.quiet', { onclick: async () => { S = await call('pickMainDir', true); render(); } }, 'Reset')),
        row('Java options', 'Extra arguments, for people who know them', h('input.input', { value: s.javaArgs, placeholder: 'None', spellcheck: false, onchange: e => set({ javaArgs: e.target.value }) })),
        row('Repair Minecraft', 'Checks every file of the selected version and fixes broken ones', h('button.btn.small.quiet', { onclick: () => { go('play'); play(S.selected, { repair: true }); } }, 'Repair and play')),
        row('Game log', 'What Minecraft printed since it started', h('button.btn.small.quiet', { onclick: () => showLog(S.selected) }, 'Show'))),
      h('p.dim', {}, `NEO Launcher ${S.version}. Not an official Minecraft product, and not approved by or associated with Mojang or Microsoft.`));
  },
};

const packCard = (p, i, run) => h('button.card.pack', { style: `--i:${i}`, onclick: run }, art(p), h('div.who', {}, h('b', {}, p.name), h('small', {}, p.id === 'main' ? ago(p.played) : `${LOADERS[p.loader]} ${p.mc}${p.items.length ? `, ${count(p)}` : ''}`)));

function seg(options, value, change) {
  const el = h('div.seg', { role: 'group' }, options.map(([v, label]) => h(`button${v === value ? '.on' : ''}`, { onclick: e => { for (const b of el.children) b.classList.toggle('on', b === e.currentTarget); change(v); } }, label)));
  return el;
}
function choose(options, value, change) {
  const el = h('select.input', { onchange: () => change(el.value) }, options.map(([v, label]) => h('option', { value: v }, label)));
  el.value = value;
  return el;
}
function toggle(on, change, label) {
  const b = h(`button.switch${on ? '.on' : ''}`, { role: 'switch', 'aria-checked': String(on), 'aria-label': label, onclick: () => { on = !on; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); change(on); } });
  return b;
}
function memory(value, change) {
  const out = h('output'), r = h('input', { type: 'range', min: '1024', max: String(S.maxMemory), step: '512', 'aria-label': 'Memory' });
  r.value = value;
  const show = () => { out.textContent = `${(r.value / 1024).toFixed(1).replace('.0', '')} GB`; r.style.setProperty('--p', `${(r.value - 1024) / (S.maxMemory - 1024) * 100}%`); };
  r.oninput = show; r.onchange = () => change(Number(r.value)); show();
  return [r, out];
}

// ---------- dialogs ----------
function box(title, ...body) {
  dlg.className = '';
  dlg.replaceChildren(h('div.dlg-h', {}, h('h2', {}, title), h('button.x', { 'aria-label': 'Close', onclick: () => dlg.close() }, svg(X))), h('div.dlg-b', {}, body));
  if (!dlg.open) dlg.showModal();
  return dlg;
}
dlg.addEventListener('mousedown', e => { if (e.target === dlg) dlg.close(); });
dlg.addEventListener('close', () => { dlg.onlog = null; call('cancelSignIn'); });
function sure(title, text, yes, run) {
  box(title, h('p.dim', {}, text), h('div.dlg-f', {}, h('button.btn.quiet', { onclick: () => dlg.close() }, 'Cancel'),
    h('button.btn.danger', { onclick: e => during(e.currentTarget, async () => { await run(); dlg.close(); }) }, yes)));
}

function pickProfile() {
  const choice = p => h(`button.acc${p.id === S.selected ? '.on' : ''}`, { onclick: async () => { dlg.close(); await refresh(await call('select', p.id)); render(); } }, h('div', { style: 'width:42px' }, Object.assign(art(p), { width: 42 })), h('div.who', {}, h('b', {}, p.name), h('small', {}, p.id === 'main' ? 'Your main worlds and settings' : `${LOADERS[p.loader]} ${p.mc}`)));
  box('What do you want to play?', h('div', {}, [target('main'), ...S.packs].map(choice)),
    h('div.dlg-f', {}, h('button.btn.quiet', { onclick: () => { dlg.close(); go('versions'); } }, 'Other version'), h('button.btn', { onclick: () => newPack() }, 'New modpack')));
}

function accounts(then) {
  const err = h('div.err'), name = h('input.input', { placeholder: 'Your name', maxlength: '16', spellcheck: false });
  const done = async s => { if (!s) return; await refresh(s); dlg.close(); render(); then?.(); };
  const addName = e => { e.preventDefault(); err.textContent = ''; call('addOffline', name.value).then(done, x => { err.textContent = x.message; }); };
  const ms = h('button.btn.fill', { onclick: async () => {
    if (!S.microsoft) return setupMicrosoft(then);
    ms.classList.add('busy'); ms.replaceChildren('Finish in your browser'); err.textContent = '';
    try { await done(await call('addMicrosoft')); } catch (x) { err.textContent = x.message; } finally { ms.classList.remove('busy'); ms.replaceChildren('Sign in with Microsoft'); }
  } }, 'Sign in with Microsoft');
  box('Accounts',
    S.accounts.length > 0 && h('div', {}, S.accounts.map(a => h('div', { style: 'display:flex;align-items:center;gap:6px' },
      h(`button.acc${a.id === S.account ? '.on' : ''}`, { onclick: () => call('pickAccount', a.id).then(done) }, face(a), h('div.who', {}, h('b', {}, a.name), h('small', {}, a.type === 'microsoft' ? 'Microsoft' : 'Offline'))),
      h('button.x', { 'aria-label': `Remove ${a.name}`, onclick: async () => { await refresh(await call('removeAccount', a.id)); render(); accounts(then); } }, svg(X))))),
    ms, h('div.or', {}, 'or play offline'),
    h('form', { onsubmit: addName, style: 'display:flex;gap:10px' }, name, h('button.btn', { onclick: addName }, 'Add')),
    err, h('p.dim', {}, 'An offline name works in your own worlds and on servers in offline mode. Other servers need a Microsoft account that owns Minecraft.'));
  if (!S.accounts.length) name.focus();
}
function setupMicrosoft(then) {
  const id = h('input.input', { placeholder: '00000000-0000-0000-0000-000000000000', spellcheck: false }), err = h('div.err');
  box('Microsoft sign-in isn’t set up yet', h('p.dim', {}, 'Microsoft needs this launcher to be registered and Mojang has to approve it. If you have the app ID, paste it here.'), h('label.field', {}, 'App ID', id), err,
    h('div.dlg-f', {}, h('button.btn.quiet', { onclick: () => accounts(then) }, 'Back'), h('button.btn.fill', { onclick: () => call('setClientId', id.value).then(s => { S = s; accounts(then); }, x => { err.textContent = x.message; }) }, 'Save')));
}

const starterPick = (value, change) => {
  const el = h('div.colors', {}, STARTERS.map(c => h(`button${c === value ? '.on' : ''}`, { 'aria-label': NEO_ICONS.name(NEO_ICONS.starter(c)), title: NEO_ICONS.name(NEO_ICONS.starter(c)), onclick: e => { for (const b of el.children) b.classList.toggle('on', b === e.currentTarget); change(c); } }, gameIcon(NEO_ICONS.starter(c), true))));
  return el;
};

async function newPack({ mc, loader } = {}) {
  const st = { name: '', mc: mc || S.main.mc, loader: loader && loader !== 'vanilla' ? loader : 'fabric', loaderVersion: '', color: STARTERS[S.packs.length % 8], copy: true };
  const err = h('div.err'), name = h('input.input', { placeholder: 'My modpack', maxlength: '60', oninput: () => { st.name = name.value; } });
  const mcSel = h('select.input'), lvSel = h('select.input'), snaps = { on: false };
  const make = h('button.btn.fill', { onclick: () => during(make, async () => {
    err.textContent = '';
    try {
      const p = await call('createPack', { ...st, name: st.name.trim() || `${LOADERS[st.loader]} ${st.mc}` });
      await refresh(); dlg.close(); go('packs', p.id);
    } catch (e) { err.textContent = e.message; }
  }) }, 'Create');
  const fillVersions = async () => {
    if (!manifest) manifest = await call('versions');
    let ok = null;
    if (st.loader !== 'vanilla') { support[st.loader] ||= new Set(await call('supported', st.loader)); ok = support[st.loader]; }
    const list = manifest.versions.filter(v => (!ok || ok.has(v.id)) && (v.type === 'release' || snaps.on || v.id === st.mc));
    if (!list.some(v => v.id === st.mc)) { const old = st.mc; st.mc = list[0]?.id; if (old && st.mc) err.textContent = `${LOADERS[st.loader]} doesn’t support ${old} yet, so ${st.mc} is picked.`; }
    mcSel.replaceChildren(...list.map(v => h('option', { value: v.id }, v.id))); mcSel.value = st.mc;
    await fillLoader();
  };
  let turn = 0;
  const fillLoader = async () => {
    const mine = ++turn;
    lvSel.disabled = true; st.loaderVersion = '';
    if (st.loader === 'vanilla') { lvSel.replaceChildren(h('option', { value: '' }, 'Not needed')); return; }
    lvSel.replaceChildren(h('option', { value: '' }, 'Loading…'));
    const v = await call('loaderVersions', st.loader, st.mc);
    if (mine !== turn) return;
    lvSel.replaceChildren(h('option', { value: '' }, 'Newest'), ...v.map(x => h('option', { value: x.version }, x.version + (x.stable ? '' : ' (beta)')))); lvSel.disabled = false;
  };
  const load = () => { fillVersions().catch(e => { err.textContent = e.message; }); };
  mcSel.onchange = () => { st.mc = mcSel.value; err.textContent = ''; fillLoader().catch(e => { err.textContent = e.message; }); };
  lvSel.onchange = () => { st.loaderVersion = lvSel.value; };
  box('New modpack', h('label.field', {}, 'Name', name), h('div.field', {}, 'Icon', starterPick(st.color, c => { st.color = c; })),
    h('div.field', {}, 'Mod loader', seg(Object.entries(LOADERS), st.loader, v => { st.loader = v; err.textContent = ''; load(); })),
    h('div.two', {}, h('label.field', {}, 'Minecraft version', mcSel), h('label.field', {}, 'Loader version', lvSel)),
    h('div.check', {}, toggle(false, v => { snaps.on = v; load(); }, 'Show snapshots'), 'Show snapshots'),
    h('div.check', {}, toggle(true, v => { st.copy = v; }, 'Copy my settings'), 'Copy my controls, video settings and server list'),
    err, h('div.dlg-f', {}, h('button.btn.quiet', { onclick: () => dlg.close() }, 'Cancel'), make));
  name.focus(); load();
}

function importPack() {
  const code = h('textarea.input', { rows: '3', placeholder: 'NEO1-…', spellcheck: false }), err = h('div.err');
  const run = async fn => { dlg.close(); try { const p = await fn(); if (p) { await refresh(); go('packs', p.id); toast(`${p.name} is ready`); } } catch (e) { toast(e.message, { bad: true }); } };
  box('Import a modpack', h('label.field', {}, 'Share code from a friend', code), err,
    h('div.dlg-f', {}, h('button.btn.quiet', { onclick: () => run(() => call('importFile')) }, 'Open a .mrpack file'), h('button.btn.fill', { onclick: () => { if (!code.value.trim()) { err.textContent = 'Paste a code first'; return; } run(() => call('importCode', code.value)); } }, 'Import code')));
}

async function sharePack(p) {
  let r; try { r = await call('shareCode', p.id); } catch (e) { return toast(e.message, { bad: true }); }
  const copy = h('button.btn.fill', { onclick: () => { call('copy', r.code); copy.replaceChildren('Copied'); setTimeout(() => copy.replaceChildren('Copy code'), 1500); } }, 'Copy code');
  box(`Share ${p.name}`, h('p.dim', {}, 'Send this code to a friend with NEO Launcher. They paste it under Modpacks, Import.'), h('div.code', {}, r.code),
    r.left > 0 && h('p.dim', {}, `${r.left} ${r.left === 1 ? 'mod you added yourself isn’t' : 'mods you added yourself aren’t'} in the code. Save a file to include them.`),
    h('div.dlg-f', {}, h('button.btn.quiet', { onclick: e => during(e.currentTarget, async () => { if (await call('exportPack', p.id)) toast('Modpack saved'); }) }, 'Save as a file'), copy));
}

function packSettings(p) {
  const c = { name: p.name, memory: p.settings.memory || null, server: p.settings.server || '' }, err = h('div.err');
  const mem = h('div', { style: 'display:flex;gap:12px;align-items:center' });
  const drawMem = () => mem.replaceChildren(toggle(c.memory != null, v => { c.memory = v ? S.settings.memory : null; drawMem(); }, 'Own memory setting'), ...(c.memory != null ? memory(c.memory, v => { c.memory = v; }) : [h('span.dim', {}, 'Same as in Settings')]));
  drawMem();
  box('Modpack settings', h('label.field', {}, 'Name', h('input.input', { value: c.name, maxlength: '60', oninput: e => { c.name = e.target.value; } })), h('div.field', {}, 'Icon', h('div.check', {}, h('div', { style: 'width:52px' }, art(p)), h('button.btn.small.quiet', { onclick: () => editIcon(p) }, 'Edit icon'))),
    h('div.field', {}, 'Minecraft version', h('div.check', {}, `${p.loader === 'vanilla' ? '' : `${LOADERS[p.loader]} `}${p.mc}`, h('button.btn.small.quiet', { onclick: () => changeVersion(p) }, 'Change version'))),
    h('div.field', {}, 'Memory', mem),
    h('label.field', {}, 'Join a server when it starts', h('input.input', { value: c.server, placeholder: 'play.example.com', spellcheck: false, oninput: e => { c.server = e.target.value; } })), err,
    h('div.dlg-f', {},
      h('button.btn.danger', { style: 'margin-right:auto', onclick: () => sure(`Delete ${p.name}?`, 'Its worlds, mods and settings are deleted too. This can’t be undone.', 'Delete', async () => { await refresh(await call('deletePack', p.id)); go('packs'); }) }, 'Delete'),
      h('button.btn.quiet', { onclick: e => during(e.currentTarget, async () => { const n = await call('duplicatePack', p.id); await refresh(); dlg.close(); go('packs', n.id); }) }, 'Duplicate'),
      h('button.btn.fill', { onclick: async () => { try { await call('editPack', p.id, c); await refresh(); dlg.close(); render(); } catch (e) { err.textContent = e.message; } } }, 'Save')));
}

/** Every Minecraft icon in three groups. Calls change(id) when one is picked. */
function iconPick(value, change) {
  const grid = h('div.styles');
  let group = Object.keys(NEO_ICONS.groups).find(g => NEO_ICONS.groups[g].some(x => x.id === value)) || 'Blocks';
  const fill = () => grid.replaceChildren(...NEO_ICONS.groups[group].map(x => h(`button${x.id === value ? '.on' : ''}`, { title: x.name, 'aria-label': x.name, 'data-icon': x.id, onclick: () => { mark(x.id); change(x.id); } }, gameIcon(x.id, true))));
  const mark = id => { value = id; for (const b of grid.children) b.classList.toggle('on', b.dataset.icon === id); };
  const tabs = seg(Object.keys(NEO_ICONS.groups).map(g => [g, g]), group, v => { group = v; fill(); grid.scrollTop = 0; });
  fill();
  return { el: h('div.icon-pick', {}, tabs, grid), mark };
}

/** A Minecraft icon, or the person's own picture. */
function editIcon(p) {
  let id = iconId(p), image = p.icon?.image || null;
  const err = h('div.err'), stage = h('div.stage');
  const show = () => stage.replaceChildren(image ? h('img.cube.pic', { src: image, alt: '' }) : gameIcon(id), h('b', {}, image ? 'Your picture' : NEO_ICONS.name(id)));
  const pick = iconPick(image ? null : id, v => { id = v; image = null; show(); });
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => { err.textContent = ''; const f = file.files[0]; file.value = ''; if (!f) return; try { image = await NEO_ICONS.picture(f); pick.mark(null); show(); } catch (e) { err.textContent = e.message; } } });
  const save = h('button.btn.fill', { onclick: () => during(save, async () => { await refresh(await call('setIcon', p.id, image ? { image } : { game: id })); dlg.close(); render(); }) }, 'Save');
  box('Edit icon', h('div.icon-edit', {}, stage, pick.el), err,
    h('div.dlg-f', {}, h('button.btn.quiet', { style: 'margin-right:auto', onclick: () => file.click() }, 'Use my own picture'), file, h('button.btn.quiet', { onclick: () => dlg.close() }, 'Cancel'), save)).classList.add('wide');
  show();
}

async function showLog(id) {
  const lines = await call('log', id), el = h('div.code.log');
  const add = list => { const end = el.scrollHeight - el.scrollTop - el.clientHeight < 40; el.append(...list.map(l => h('div', { class: l.level }, l.text))); while (el.childElementCount > 3000) el.firstChild.remove(); if (end) el.scrollTop = el.scrollHeight; };
  box('Game log', el, h('div.dlg-f', {}, h('button.btn.quiet', { onclick: () => call('copy', [...el.children].map(x => x.textContent).join('\n')).then(() => toast('Log copied')) }, 'Copy'))).classList.add('wide');
  if (lines.length) add(lines); else el.append(h('span.dim', {}, 'Nothing yet. The log fills up while Minecraft runs.'));
  el.scrollTop = el.scrollHeight;
  dlg.onlog = (from, l) => { if (from === id) add(l); };
}

// ---------- modpack page ----------
const tabs = {};
function packView() {
  const p = S.packs.find(x => x.id === packId);
  if (!p) { packId = null; return VIEWS.packs(); }
  const body = h('div'), tab = tabs[p.id] || (p.items.length || p.loader === 'vanilla' ? 'list' : 'add');
  const show = t => { tabs[p.id] = t; body.replaceChildren(t === 'add' ? addMods(p) : modList(p, show)); };
  const el = h('section.view', {},
    h('div.p-head', {}, h('button.x', { 'aria-label': 'Back to modpacks', onclick: () => go('packs') }, svg(BACK)), editArt(p),
      h('div.who', {}, h('h1', {}, p.name), h('p', {}, loaderTag(p), h('button.ver', { title: 'Change version', 'aria-label': `Minecraft ${p.mc}, change version`, onclick: () => changeVersion(p) }, `Minecraft ${p.mc}`, svg(DOWN)), h('span', {}, [ago(p.played), played(p.time)].filter(Boolean).join(', ')))),
      h('div.acts', {}, h('button.btn.quiet', { onclick: () => sharePack(p) }, 'Share'), h('button.btn.quiet', { onclick: () => call('openFolder', p.id) }, 'Folder'), h('button.btn.quiet', { onclick: () => packSettings(p) }, 'Settings'),
        h('button.btn.fill', { onclick: async () => { await refresh(await call('select', p.id)); go('play'); play(p.id); } }, 'Play'))),
    h('div.tools', {}, seg([['list', 'In this pack'], ['add', p.loader === 'vanilla' ? 'Add resource packs' : 'Add mods']], tab, show)), body);
  show(tab);
  call('pack', p.id).then(n => { if (n.items.length !== p.items.length) { Object.assign(p, n); if (tabs[p.id] === 'list') show('list'); } }).catch(() => {});
  return el;
}

function modList(p, show) {
  if (!p.items.length) return h('div.card.empty', {}, p.loader === 'vanilla' ? 'Nothing added yet.' : 'This pack has no mods yet.', h('br'), h('button.btn.fill', { onclick: () => { tabs[p.id] = 'add'; render(); } }, p.loader === 'vanilla' ? 'Add resource packs' : 'Add mods'));
  const st = { q: '' }, rows = h('div.card.rows');
  const swap = n => { Object.assign(p, n); show('list'); };
  const draw = () => rows.replaceChildren(...p.items.filter(i => (i.title || i.file).toLowerCase().includes(st.q)).sort((a, b) => (a.auto - b.auto) || (a.title || a.file).localeCompare(b.title || b.file)).map(i => {
    const row = h(`div.row${i.enabled ? '' : '.off'}`, {}, icon(i), h('div.who', {}, h('b', {}, i.title || i.file), h('small', {}, [i.number || i.file, i.auto && 'needed by another mod', i.type === 'resourcepack' && 'resource pack', i.type === 'shader' && 'shader'].filter(Boolean).join(', '))),
      h('div.acts', {}, toggle(i.enabled, async on => { row.classList.toggle('off', !on); try { Object.assign(p, await call('toggleItem', p.id, i.file, on)); } catch (e) { toast(e.message, { bad: true }); draw(); } }, `Use ${i.title || i.file}`),
        h('button.x', { 'aria-label': `Remove ${i.title || i.file}`, onclick: async () => {
          const by = p.items.filter(x => x !== i && i.project && (x.needs || []).includes(i.project)).map(x => x.title);
          const run = async () => { const r = await call('removeItem', p.id, i.file); swap(r.pack); toast(`Removed ${r.removed.join(', ')}`); };
          if (by.length) sure(`Remove ${i.title}?`, `${by.join(', ')} won’t work without it.`, 'Remove', run); else run().catch(e => toast(e.message, { bad: true }));
        } }, svg(X))));
    return row;
  }));
  draw();
  return h('div', {}, h('div.tools', {}, h('input.input', { placeholder: 'Search this pack', oninput: e => { st.q = e.target.value.toLowerCase(); draw(); } }),
    p.loader !== 'vanilla' && h('button.btn.quiet', { onclick: e => during(e.currentTarget, async () => { const n = await call('addFiles', p.id); if (n) swap(n); }) }, 'Add a .jar'),
    p.loader !== 'vanilla' && h('button.btn.quiet', { onclick: e => during(e.currentTarget, async () => { const r = await call('updateItems', p.id); toast(r.updated.length ? `Updated ${r.updated.join(', ')}` : 'Everything is up to date'); swap(r.pack); }) }, 'Update all'),
    p.loader !== 'vanilla' && h('button.btn.quiet', { onclick: e => during(e.currentTarget, () => fixMods(p.id)) }, 'Fix incompatible mods')), rows);
}

/** Makes the mods in a pack fit together, then shows what changed. */
async function fixMods(id) {
  dlg.close();
  let r;
  try { r = await call('fixMods', id); await refresh(); } catch (e) { return toast(e.message, { bad: true, action: 'Try again', run: () => fixMods(id) }); }
  render();
  if (!r.changes.length) return box('No incompatible mods found', h('p.dim', {}, 'NEO checked what every mod in this pack needs, and they all fit together. If the game still closes, the log says why.'),
    h('div.dlg-f', {}, h('button.btn.quiet', { onclick: () => showLog(id) }, 'Show log'), h('button.btn.fill', { onclick: () => dlg.close() }, 'Done')));
  const off = r.changes.filter(c => c.kind === 'off').length;
  changed(id, 'Mods fixed', off ? `${off === 1 ? 'One mod is' : `${off} mods are`} turned off for now. You can turn ${off === 1 ? 'it' : 'them'} back on in the pack when a version that fits comes out.` : 'Everything in this pack fits together now.', r.changes);
}
/** The list of what happened to each mod. */
function changed(id, title, text, changes, words) {
  const say = { update: c => `${c.from} to ${c.to}`, older: c => `${c.from} to ${c.to}, an older version that fits`, add: c => `Added ${c.to}, because another mod needs it`, on: () => 'Turned back on, because another mod needs it', off: c => (c.why ? `No version fits: ${c.why}` : 'There’s no version that fits'), ...words };
  const tag = { update: 'Updated', older: 'Changed', add: 'Added', on: 'Turned on', off: 'Turned off' };
  box(title, text && h('p.dim', {}, text),
    changes.length > 0 && h('div.changes', {}, changes.map(c => h('div', {}, h('div.who', {}, h('b', {}, c.title), h('small', {}, say[c.kind](c))), h(`span.tag${c.kind === 'off' ? '.neoforge' : '.forge'}`, {}, tag[c.kind])))),
    h('div.dlg-f', {}, h('button.btn.quiet', { onclick: () => dlg.close() }, 'Done'), h('button.btn.fill', { onclick: async () => { dlg.close(); await refresh(await call('select', id)); go('play'); play(id); } }, 'Play')));
}
/** Picks another Minecraft version for a pack, and shows beforehand what that means for its mods. */
async function changeVersion(p) {
  const st = { mc: '', snaps: false, copy: true }, pick = h('select.input', { disabled: true }), about = h('div.changes.about');
  const some = (list, n = 6) => list.slice(0, n).join(', ') + (list.length > n ? ` and ${list.length - n} more` : '');
  const save = h('button.btn.fill', { disabled: true, onclick: () => apply() }, 'Change version');
  let all = [], turn = 0;
  const look = async () => {
    const mine = ++turn;
    st.mc = pick.value; save.disabled = true;
    if (!st.mc) return about.replaceChildren(h('div', {}, 'There’s no other version to pick.'));
    save.replaceChildren(`Change to ${st.mc}`);
    const at = id => all.findIndex(v => v.id === id), older = at(p.mc) >= 0 && at(st.mc) > at(p.mc);
    const say = (title, text) => h('div', {}, h('div.who', {}, h('b', {}, title), text && h('small', {}, text)));
    const worlds = older && say('Worlds may not open', `Worlds you played in ${p.mc} can break in an older version.`);
    about.replaceChildren(say('Looking for your mods…', `Asking Modrinth what there is for ${st.mc}`));
    try {
      const r = p.items.some(i => i.type === 'mod') ? await call('previewVersion', p.id, st.mc) : { total: 0, near: [], none: [], own: [] };
      if (mine !== turn) return;
      about.replaceChildren(...[
        r.total ? say(`${r.ready} of ${r.total} mods are ready for ${st.mc}`, r.ready === r.total ? 'All of them move over.' : '') : say('No mods to move', 'Only the Minecraft version changes.'),
        r.near.length > 0 && say(`${r.near.length} ${r.near.length === 1 ? 'is' : 'are'} made for an earlier ${st.mc.split('.').slice(0, 2).join('.')}`, `${r.near.length === 1 ? 'It stays on if it says it fits' : 'They stay on if they say they fit'}: ${some(r.near)}`),
        r.none.length > 0 && say(`${r.none.length} will be turned off`, `No version for ${st.mc}: ${some(r.none)}`),
        r.own.length > 0 && say(`${r.own.length} can’t be looked up`, `Not on Modrinth, so ${r.own.length === 1 ? 'it stays' : 'they stay'} on if ${r.own.length === 1 ? 'it fits' : 'they fit'}: ${some(r.own)}`),
        worlds].filter(Boolean));
      save.disabled = false;
    } catch (e) { if (mine === turn) about.replaceChildren(h('div', {}, h('div.who', {}, e.message), h('button.btn.small.quiet', { onclick: look }, 'Try again'))); }
  };
  const fill = async () => {
    try {
      manifest ||= await call('versions'); all = manifest.versions;
      if (p.loader !== 'vanilla') support[p.loader] ||= new Set(await call('supported', p.loader));
    } catch (e) { return about.replaceChildren(h('div', {}, h('div.who', {}, e.message), h('button.btn.small.quiet', { onclick: fill }, 'Try again'))); }
    const list = all.filter(v => v.id !== p.mc && (p.loader === 'vanilla' || support[p.loader].has(v.id)) && (v.type === 'release' || st.snaps));
    pick.replaceChildren(...list.map(v => h('option', { value: v.id }, v.id)));
    pick.value = list.some(v => v.id === st.mc) ? st.mc : (list.find(v => v.type === 'release') || list[0])?.id || ''; pick.disabled = !list.length;
    look();
  };
  const apply = async () => {
    dlg.close();
    let r;
    try { r = await call('changeVersion', p.id, st.mc, st.copy); await refresh(); } catch (e) { return toast(`${e.message}. The modpack is unchanged.`.replace('..', '.'), { bad: true, action: 'Try again', run: () => changeVersion(p) }); }
    render();
    const off = r.changes.filter(c => c.kind === 'off').length, order = ['off', 'on', 'add', 'update'];
    changed(p.id, `${p.name} is now on ${st.mc}`, [off ? `${off === 1 ? 'One mod is' : `${off} mods are`} turned off because no version fits ${st.mc}.` : p.items.length ? `Everything in this pack fits ${st.mc}.` : '', r.copy && `The old pack is saved as “${r.copy}”.`].filter(Boolean).join(' '),
      r.changes.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.title.localeCompare(b.title)), { on: () => 'There’s a version that fits again', update: c => (c.from === c.to ? `${c.to} for ${st.mc}` : `${c.from} to ${c.to}`) });
  };
  pick.onchange = look;
  box('Change version', h('label.field', {}, `${p.loader === 'vanilla' ? 'Minecraft' : `Minecraft with ${LOADERS[p.loader]}`}, now ${p.mc}`, pick),
    h('div.check', {}, toggle(false, v => { st.snaps = v; fill(); }, 'Show snapshots'), 'Show snapshots'), about,
    h('div.check', {}, toggle(true, v => { st.copy = v; }, 'Keep a copy'), h('div.who', {}, `Keep a copy on ${p.mc}`, h('small', {}, 'With its mods, worlds and settings, so you can go back'))),
    h('div.dlg-f', {}, h('button.btn.quiet', { onclick: () => dlg.close() }, 'Cancel'), save));
  about.replaceChildren(h('div', {}, 'Loading versions…'));
  fill();
}
async function conflict(id) {
  const text = (await call('log', id)).map(l => l.text).join('\n');
  const found = [...new Set([...text.matchAll(/^\s*- (Mod '[^\n]+)/gm)].map(m => m[1].replace(/ \([a-z0-9_-]+\)/g, '').replace(/\+[\w.]+/g, '')))].slice(0, 6);
  box('Some mods don’t work together', h('p.dim', {}, `${target(id).name} can’t start like this. NEO can pick versions that fit.`),
    found.length > 0 && h('div.changes', {}, found.map(t => h('div', {}, t))),
    h('div.dlg-f', {}, h('button.btn.quiet', { onclick: () => showLog(id) }, 'Show log'), h('button.btn.fill', { onclick: () => fixMods(id) }, 'Fix all incompatible mods')));
}

/** A searchable list from Modrinth that loads more as you scroll. */
function browser(base, button, { types } = {}) {
  const st = { query: '', sort: 'relevance', offset: 0, ...base }, rows = h('div.card.rows'), end = h('div', { style: 'height:1px' });
  let turn = 0, loading = false, total = Infinity;
  const more = async fresh => {
    if (loading && !fresh) return;
    if (fresh) { st.offset = 0; total = Infinity; } else if (st.offset >= total) return;
    const mine = ++turn; loading = true;
    if (fresh) rows.style.opacity = .5;
    try {
      const r = await call('search', { ...st });
      if (mine !== turn) return;
      total = r.total; st.offset += r.hits.length;
      if (!r.hits.length) total = st.offset;
      const list = r.hits.map(x => h('div.row', {}, icon(x), h('div.who', {}, h('b', {}, x.title), h('small', {}, x.about), h('small', {}, `${x.author}, ${short(x.downloads)} downloads`)),
        h('div.acts', {}, h('button.btn.small.quiet', { onclick: () => call('openLink', `https://modrinth.com/${x.type}/${encodeURIComponent(x.slug)}`) }, 'Details'), button(x, st.type))));
      if (fresh) rows.replaceChildren(...(list.length ? list : [h('div.empty', {}, 'Nothing found. Try another search.')])); else rows.append(...list);
    } catch (e) { if (mine === turn) { total = 0; if (fresh) rows.replaceChildren(h('div.empty', {}, e.message, h('br'), h('button.btn', { onclick: () => more(true) }, 'Try again'))); else toast(e.message, { bad: true }); } } finally {
      if (mine === turn) { loading = false; rows.style.opacity = ''; if (total && end.isConnected && end.getBoundingClientRect().top < innerHeight + 300) more(); }
    }
  };
  let wait;
  new IntersectionObserver(e => { if (e[0].isIntersecting && st.offset) more(); }, { rootMargin: '400px' }).observe(end);
  const input = h('input.input', { placeholder: 'Search Modrinth', oninput: () => { st.query = input.value; clearTimeout(wait); wait = setTimeout(() => more(true), 250); } });
  more(true);
  return h('div', {}, h('div.tools', {}, input, types && seg(types, st.type, v => { st.type = v; more(true); }),
    choose([['relevance', 'Best match'], ['downloads', 'Most downloaded'], ['updated', 'Recently updated'], ['newest', 'Newest']], st.sort, v => { st.sort = v; more(true); })), rows, end);
}
function addMods(p) {
  const types = [['mod', 'Mods'], ['resourcepack', 'Resource packs'], ['shader', 'Shaders']];
  if (p.loader === 'vanilla') types.shift();
  return browser({ type: types[0][0], mc: p.mc, loader: p.loader }, (x, type) => {
    if (p.items.some(i => i.project === x.id)) return h('button.btn.small.done', { disabled: true }, 'Added');
    const b = h('button.btn.small', { 'data-project': x.id, onclick: () => during(b, async () => {
      const r = await call('add', p.id, x.id, type);
      Object.assign(p, r.pack);
      const helpers = r.added.slice(1);
      toast(helpers.length ? `Added ${r.added[0]}, plus ${helpers.join(', ')} that it needs` : `Added ${r.added[0]}`);
      if (r.missing.length) toast(`${r.missing.join(', ')} is needed too, but has no version for ${p.mc}`, { bad: true });
      for (const o of document.querySelectorAll('[data-project]')) if (p.items.some(i => i.project === o.dataset.project)) o.replaceWith(h('button.btn.small.done', { disabled: true }, 'Added'));
    }) }, 'Add');
    return b;
  }, { types });
}
function browsePacks() {
  box('Browse modpacks', browser({ type: 'modpack', sort: 'downloads' }, x => h('button.btn.small', { onclick: async () => {
    dlg.close();
    try { const p = await call('installPack', x.id); await refresh(); go('packs', p.id); toast(`${p.name} is ready`); } catch (e) { toast(e.message, { bad: true }); }
  } }, 'Install'))).classList.add('wide');
}

// ---------- events ----------
window.neo.on(async (event, d) => {
  if (event === 'progress') { if (d.done) progress.delete(d.id); else progress.set(d.id, d); paint(); }
  if (event === 'log') dlg.onlog?.(d.id, d.lines);
  if (event === 'job') { const j = $('#job'); j.hidden = Boolean(d.done); if (!d.done) { j.querySelector('b').textContent = d.label; j.querySelector('.meter').classList.toggle('wait', !d.total); j.querySelector('i').style.width = `${d.total ? d.bytes / d.total * 100 : 0}%`; } }
  if (event === 'game') {
    await refresh();
    if (view === 'play' && !d.running) render(); else paint();
    if (d.conflict) conflict(d.id);
    else if (d.crashed) toast('Minecraft closed with an error', { bad: true, action: 'Show log', run: () => showLog(d.id) });
  }
  if (event === 'update') { S.updateReady = true; chrome(); }
});
document.addEventListener('visibilitychange', () => document.body.classList.toggle('away', document.hidden));
document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => go(t.dataset.view)));
$('#account').addEventListener('click', () => accounts());
$('#update').addEventListener('click', () => call('installUpdate'));
refresh().then(() => go('play')).catch(e => toast(e.message, { bad: true }));
