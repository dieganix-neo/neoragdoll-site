'use strict';
// The launcher's window. All text from the internet goes in with textContent.
const $ = s => document.querySelector(s);
const main = $('#main'), dlg = $('#dialog');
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
const PALETTE = NEO_ICONS.COLORS;
const cube = (color, seed) => h('img.cube', { src: NEO_ICONS.url(NEO_ICONS.standard(color, seed)), alt: '', draggable: 'false' });
function face(a) {
  const f = h('div.face', {}, a.name[0].toUpperCase());
  const img = h('img', { alt: '' });
  img.onload = () => f.replaceChildren(img);
  img.src = `https://mc-heads.net/avatar/${encodeURIComponent(a.type === 'microsoft' ? a.uuid.replace(/-/g, '') : a.name)}/68`;
  return f;
}
const icon = i => { const img = h('img.icon', { alt: '', loading: 'lazy' }); img.src = i.icon || cube('grey', 'mod').src; return img; };

// ---------- helpers ----------
const target = id => {
  if (id !== 'main') { const p = S.packs.find(x => x.id === id); if (p) return p; }
  return { id: 'main', name: `Minecraft ${S.main.mc}`, mc: S.main.mc, loader: 'vanilla', color: 'green', icon: S.main.icon, played: S.main.played, time: S.main.time, items: [] };
};
const art = p => (p.icon?.image ? h('img.cube.pic', { src: p.icon.image, alt: '', draggable: 'false' }) : p.icon?.cells ? h('img.cube', { src: NEO_ICONS.url(p.icon.cells), alt: '', draggable: 'false' }) : cube(p.color, p.id));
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

const colorPick = (seed, value, change) => {
  const el = h('div.colors', {}, Object.keys(PALETTE).map(c => h(`button${c === value ? '.on' : ''}`, { 'aria-label': c, onclick: e => { for (const b of el.children) b.classList.toggle('on', b === e.currentTarget); change(c); } }, cube(c, seed))));
  return el;
};

async function newPack({ mc, loader } = {}) {
  const st = { name: '', mc: mc || S.main.mc, loader: loader && loader !== 'vanilla' ? loader : 'fabric', loaderVersion: '', color: Object.keys(PALETTE)[S.packs.length % 8], copy: true };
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
  box('New modpack', h('label.field', {}, 'Name', name), colorPick(`new${S.packs.length}`, st.color, c => { st.color = c; }),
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
    h('div.field', {}, 'Memory', mem),
    h('label.field', {}, 'Join a server when it starts', h('input.input', { value: c.server, placeholder: 'play.example.com', spellcheck: false, oninput: e => { c.server = e.target.value; } })), err,
    h('div.dlg-f', {},
      h('button.btn.danger', { style: 'margin-right:auto', onclick: () => sure(`Delete ${p.name}?`, 'Its worlds, mods and settings are deleted too. This can’t be undone.', 'Delete', async () => { await refresh(await call('deletePack', p.id)); go('packs'); }) }, 'Delete'),
      h('button.btn.quiet', { onclick: e => during(e.currentTarget, async () => { const n = await call('duplicatePack', p.id); await refresh(); dlg.close(); go('packs', n.id); }) }, 'Duplicate'),
      h('button.btn.fill', { onclick: async () => { try { await call('editPack', p.id, c); await refresh(); dlg.close(); render(); } catch (e) { err.textContent = e.message; } } }, 'Save')));
}

/** Block styles, painting straight on the block, or a picture. */
function editIcon(p) {
  const st = { one: PALETTE[p.color]?.[0] || '#8fb6ff', two: PALETTE[p.color]?.[1] || '#4e7fe0', style: 'Grass', seed: p.id, brush: '#ffffff', tool: 'paint' };
  let cells = p.icon?.cells || NEO_ICONS.standard(p.color, p.id), image = p.icon?.image || null, past = [], painting = false, plain = false;
  const err = h('div.err'), canvas = h('canvas.cube', { 'aria-label': 'Your block. Paint on it.' }), pic = h('img.cube.pic', { alt: '' });
  const undo = h('button.btn.small.quiet', { onclick: () => { if (past.length) { ({ cells, image, plain } = past.pop()); show(); } } }, 'Undo');
  const keep = () => { past.push({ cells, image, plain }); if (past.length > 60) past.shift(); };
  const show = () => { canvas.hidden = Boolean(image); pic.hidden = !image; if (image) pic.src = image; else NEO_ICONS.draw(canvas, cells); undo.disabled = !past.length; };
  const restyle = () => { keep(); image = null; plain = false; cells = NEO_ICONS.make(st.style, st.one, st.two, st.seed); show(); thumbs(); };

  const paint = e => {
    const box = canvas.getBoundingClientRect(), i = NEO_ICONS.hit((e.clientX - box.left) / box.width * canvas.width, (e.clientY - box.top) / box.height * canvas.height);
    if (i < 0) return;
    const old = cells.slice(i * 6, i * 6 + 6), now = st.brush.slice(1);
    if (st.tool === 'pick') { st.brush = brush.value = `#${old}`; tool('paint'); return; }
    if (st.tool === 'fill') {
      const face = Math.floor(i / 64);
      cells = cells.slice(0, face * 384) + now.repeat(64) + cells.slice(face * 384 + 384);
    } else if (old !== now) cells = cells.slice(0, i * 6) + now + cells.slice(i * 6 + 6);
    plain = false; show();
  };
  canvas.addEventListener('pointerdown', e => { if (e.button) return; canvas.setPointerCapture(e.pointerId); if (st.tool !== 'pick') keep(); painting = st.tool === 'paint'; paint(e); });
  canvas.addEventListener('pointermove', e => { if (painting) for (const m of e.getCoalescedEvents?.() || [e]) paint(m); });
  for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, () => { painting = false; });

  const tools = seg([['paint', 'Paint'], ['fill', 'Fill side'], ['pick', 'Pick colour']], 'paint', v => { st.tool = v; });
  const tool = v => { st.tool = v; [...tools.children].forEach((x, i) => x.classList.toggle('on', ['paint', 'fill', 'pick'][i] === v)); };
  const well = (label, value, change) => h('input.well', { type: 'color', value, 'aria-label': label, title: label, oninput: e => change(e.target.value) });
  const brush = well('Paint colour', st.brush, v => { st.brush = v; if (st.tool === 'pick') tool('paint'); });
  const dots = h('div.dots', {}, ['#ffffff', '#1b1d26', ...Object.values(PALETTE).map(x => x[1]), '#8b5a34', '#ff8b3d'].map(x => h('button', { style: `background:${x}`, 'aria-label': `Paint with ${x}`, onclick: () => { st.brush = brush.value = x; if (st.tool === 'pick') tool('paint'); } })), brush);

  const styles = h('div.styles');
  const thumbs = () => styles.replaceChildren(...Object.keys(NEO_ICONS.STYLES).map(k => h(`button${k === st.style ? '.on' : ''}`, { title: k, 'aria-label': `${k} block`, onclick: () => { st.style = k; restyle(); } }, h('img.cube', { src: NEO_ICONS.url(NEO_ICONS.make(k, st.one, st.two, st.seed)), alt: '' }), h('small', {}, k))));
  let wait; const recolour = () => { clearTimeout(wait); wait = setTimeout(restyle, 60); };
  const one = well('First block colour', st.one, v => { st.one = v; recolour(); }), two = well('Second block colour', st.two, v => { st.two = v; recolour(); });
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => { err.textContent = ''; const f = file.files[0]; file.value = ''; if (!f) return; try { const got = await NEO_ICONS.picture(f); keep(); image = got; plain = false; show(); } catch (e) { err.textContent = e.message; } } });
  const save = h('button.btn.fill', { onclick: () => during(save, async () => {
    await refresh(await call('setIcon', p.id, plain ? null : image ? { image } : { cells })); dlg.close(); render();
  }) }, 'Save');

  box('Edit icon', h('div.icon-edit', {},
    h('div.stage', {}, canvas, pic, h('div.acts', {}, undo, h('button.btn.small.quiet', { onclick: () => { keep(); image = null; cells = NEO_ICONS.standard(p.color, p.id); plain = true; show(); } }, 'Reset'))),
    h('div', {}, h('div.field', {}, 'Block', styles),
      h('div.check', {}, one, two, h('button.btn.small.quiet', { onclick: () => { st.seed = String(Math.random()); restyle(); } }, 'Shuffle')),
      h('div.field', {}, 'Paint on the block', tools, dots),
      h('div.field', {}, 'Or use a picture', h('div', {}, h('button.btn.small.quiet', { onclick: () => file.click() }, 'Choose picture'), file)))), err,
  h('div.dlg-f', {}, h('button.btn.quiet', { onclick: () => dlg.close() }, 'Cancel'), save)).classList.add('wide');
  thumbs(); show();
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
      h('div.who', {}, h('h1', {}, p.name), h('p', {}, loaderTag(p), `Minecraft ${p.mc}`, h('span', {}, [ago(p.played), played(p.time)].filter(Boolean).join(', ')))),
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
    p.loader !== 'vanilla' && h('button.btn.quiet', { onclick: e => during(e.currentTarget, async () => { const r = await call('updateItems', p.id); toast(r.updated.length ? `Updated ${r.updated.join(', ')}` : 'Everything is up to date'); swap(r.pack); }) }, 'Update all')), rows);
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
    if (d.crashed) toast('Minecraft closed with an error', { bad: true, action: 'Show log', run: () => showLog(d.id) });
  }
  if (event === 'update') { S.updateReady = true; chrome(); }
});
document.addEventListener('visibilitychange', () => document.body.classList.toggle('away', document.hidden));
document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => go(t.dataset.view)));
$('#account').addEventListener('click', () => accounts());
$('#update').addEventListener('click', () => call('installUpdate'));
refresh().then(() => go('play')).catch(e => toast(e.message, { bad: true }));
