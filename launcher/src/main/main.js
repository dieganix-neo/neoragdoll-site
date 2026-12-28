const { app, BrowserWindow, ipcMain, shell, dialog, safeStorage, clipboard, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { engine } = require('./engine');
const { openStore } = require('./store');
const auth = require('./core/auth');
const mr = require('./core/modrinth');
const { CONFLICT } = require('./core/fix');
const { textures } = require('./core/textures');
const config = require('./config.json');

const ROOT = process.env.NEO_HOME || path.join(app.getPath('appData'), '.neo-launcher');
const MAC = process.platform === 'darwin';
const PAGE = path.join(__dirname, '..', 'ui', 'index.html');
app.setPath('userData', path.join(ROOT, 'window'));
app.setAppUserModelId('uk.co.neoragdoll.launcher');
if (!app.requestSingleInstanceLock()) app.quit();

let win, store, neo;
const running = new Map();   // profile id -> { child, stopped }
const logs = new Map();      // profile id -> what the last game printed
const jobs = new Map();      // profile id -> AbortController while installing
let signIn = null, updateReady = false;

const send = (event, data) => { if (win && !win.isDestroyed()) win.webContents.send('neo', event, data); };
const clientId = () => store.data.msClientId || config.msClientId;
const dotMinecraft = () => process.platform === 'win32' ? path.join(app.getPath('appData'), '.minecraft')
  : process.platform === 'darwin' ? path.join(app.getPath('appData'), 'minecraft') : path.join(app.getPath('home'), '.minecraft');
const mainDir = () => store.data.settings.mainDir || (process.env.NEO_HOME ? path.join(ROOT, 'main') : dotMinecraft());

function createWindow() {
  win = new BrowserWindow({
    width: 1180, height: 760, minWidth: 900, minHeight: 600, show: false, backgroundColor: '#05070f', title: 'NEO Launcher',
    icon: path.join(__dirname, '..', 'ui', 'icon.png'),
    titleBarStyle: 'hidden', ...(MAC ? { trafficLightPosition: { x: 16, y: 15 } } : { titleBarOverlay: { color: '#00000000', symbolColor: '#b9bfc8', height: 40 } }),
    webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.session.setPermissionRequestHandler((_, __, ok) => ok(false));
  win.on('closed', () => { win = null; });
  win.loadFile(PAGE);
}

const state = async () => {
  const d = store.data;
  if (!d.main.mc) d.main.mc = await neo.mj.manifest().then(m => m.latest.release).catch(() => '');
  const packs = await neo.pk.list();
  if (d.selected !== 'main' && !packs.some(p => p.id === d.selected)) d.selected = 'main';
  return {
    accounts: store.publicAccounts(), account: d.account, settings: d.settings, selected: d.selected, main: d.main, packs,
    running: [...running.keys()], busy: [...jobs.keys()], mainDir: mainDir(), maxMemory: store.maxMemory, totalMb: store.totalMb,
    microsoft: Boolean(clientId()), version: app.getVersion(), updateReady,
  };
};

async function accountForPlay() {
  const a = store.fullAccount(store.data.account);
  if (!a) throw Object.assign(new Error('Pick a name or sign in first'), { code: 'account' });
  if (a.type !== 'microsoft' || (a.token && a.expires > Date.now())) return a;
  try {
    const fresh = await auth.microsoftRefresh({ clientId: clientId(), refresh: a.refresh });
    await store.putAccount(fresh);
    return fresh;
  } catch (err) {
    if (err.offline) return { ...a, token: undefined };   // no internet: worlds still work
    throw err;
  }
}

async function play(id, { repair = false } = {}) {
  if (running.has(id)) throw new Error('This is already running');
  if (jobs.has(id)) return;
  const stop = new AbortController();
  jobs.set(id, stop);
  let step = '';
  const report = (extra = {}) => send('progress', { id, step, ...extra });
  try {
    const account = await accountForPlay();
    const pack = id === 'main' ? null : await neo.pk.get(id);
    const s = store.data.settings, own = pack?.settings || {};
    const log = [];
    logs.set(id, log);
    const started = Date.now();
    let conflict = false;
    const child = await neo.play({
      mc: pack ? pack.mc : store.data.main.mc, loader: pack?.loader, loaderVersion: pack?.loaderVersion, pack,
      gameDir: pack ? neo.pk.gameDir(id) : mainDir(), account, signal: stop.signal, deep: repair, server: own.server || undefined,
      settings: { memory: own.memory || s.memory, javaArgs: s.javaArgs, width: s.width, height: s.height, fullscreen: s.fullscreen },
      launcherVersion: app.getVersion(), quietErrors: pack?.loader === 'fabric' && s.onLaunch !== 'close',
      onStep: (t, part) => { step = t; report({ part }); },
      onProgress: p => report(p),
      onLog: lines => { log.push(...lines); if (log.length > 3000) log.splice(0, log.length - 3000); send('log', { id, lines });
        conflict ||= Boolean(pack) && lines.some(l => CONFLICT.test(l.text));
      },
      onExit: async code => {
        const entry = running.get(id); running.delete(id);
        const time = Date.now() - started;
        if (pack) await neo.pk.update(id, p => { p.time = (p.time || 0) + time; }).catch(() => {}); else { store.data.main.time += time; await store.save(); }
        // Closing Minecraft gives 0. The Stop button doesn't count as a crash.
        const crashed = (code !== 0 || conflict) && !entry?.stopped;
        send('game', { id, running: false, crashed, code, conflict: crashed && conflict });
        if (win && s.onLaunch === 'minimize') { win.restore(); if (crashed) win.focus(); }
      },
    });
    running.set(id, { child });
    if (pack) await neo.pk.update(id, p => { p.played = started; }); else store.data.main.played = started;
    store.data.selected = id;
    await store.save();
    send('game', { id, running: true });
    if (s.onLaunch === 'minimize') win?.minimize();
    if (s.onLaunch === 'close') setTimeout(() => app.quit(), 1500);
  } catch (err) {
    if (stop.signal.aborted) return;
    throw err;
  } finally { jobs.delete(id); send('progress', { id, done: true }); }
}

/** Runs a longer modpack job and shows its progress in the window. */
const withProgress = (label, fn) => async (...args) => {
  const show = p => send('job', { label, ...p });
  try { return await fn({ onProgress: show, copyFrom: mainDir() }, ...args); } finally { send('job', { done: true }); }
};

const api = {
  state,
  versions: () => neo.mj.manifest(),
  supported: l => neo.ld.supported(l),
  loaderVersions: (l, mc) => neo.ld.versions(l, mc),

  addOffline: async name => { await store.putAccount(auth.offlineAccount(name)); return state(); },
  setClientId: async id => {
    id = String(id).trim();
    if (id && !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) throw new Error('That isn’t an app ID. It looks like 00000000-0000-0000-0000-000000000000');
    store.data.msClientId = id; await store.save(); return state();
  },
  addMicrosoft: async () => {
    signIn?.abort();
    const mine = signIn = new AbortController();
    try {
      await store.putAccount(await auth.microsoftLogin({ clientId: clientId(), openUrl: u => shell.openExternal(u), signal: mine.signal }));
      win?.show(); win?.focus();
      return await state();
    } catch (err) { if (mine.signal.aborted) return null; throw err; } finally { if (signIn === mine) signIn = null; }
  },
  cancelSignIn: () => { signIn?.abort(); },
  pickAccount: async id => { if (store.data.accounts.some(a => a.id === id)) store.data.account = id; await store.save(); return state(); },
  removeAccount: async id => { await store.removeAccount(id); return state(); },

  settings: async changes => { await store.setSettings(changes); return state(); },
  pickMainDir: async reset => {
    if (reset) { await store.setSettings({ mainDir: '' }); return state(); }
    const r = await dialog.showOpenDialog(win, { title: 'Choose your main game folder', defaultPath: mainDir(), properties: ['openDirectory', 'createDirectory'] });
    if (!r.canceled) await store.setSettings({ mainDir: r.filePaths[0] });
    return state();
  },
  select: async id => { if (id !== 'main') await neo.pk.get(id); store.data.selected = id; await store.save(); return state(); },
  useVersion: async mc => {
    if (!(await neo.mj.manifest()).versions.some(v => v.id === mc)) throw new Error('No such version');
    store.data.main.mc = mc; store.data.selected = 'main'; await store.save(); return state();
  },

  play, cancel: id => { jobs.get(id)?.abort(); },
  stop: id => { const r = running.get(id); if (r) { r.stopped = true; r.child.kill(); } },
  log: id => logs.get(id) || [],

  createPack: async o => { const p = await neo.pk.create({ ...o, copyFrom: o.copy === false ? null : mainDir() }); store.data.selected = p.id; await store.save(); return p; },
  pack: id => neo.pk.scan(id),
  editPack: (id, c) => neo.pk.update(id, p => {
    if (typeof c.name === 'string' && c.name.trim()) p.name = c.name.trim().slice(0, 60);
    if (typeof c.color === 'string' && /^[a-z]+$/.test(c.color)) p.color = c.color;
    if ('memory' in c) p.settings.memory = Number.isInteger(c.memory) && c.memory >= 512 && c.memory <= store.maxMemory ? c.memory : undefined;
    if ('server' in c) {
      const s = String(c.server || '').trim();
      if (s && !/^[\w.-]+(:\d{1,5})?$/.test(s)) throw new Error('That server address doesn’t look right');
      p.settings.server = s || undefined;
    }
  }),
  textures: names => textures(names, path.join(ROOT, 'meta', 'icon-textures.json')),
  setIcon: async (id, icon) => {
    let clean;
    if (/^(block|item|mob):[a-z_]{1,40}$/.test(icon?.game)) clean = { game: icon.game };
    else if (icon?.image?.length < 600000 && /^data:image\/(webp|png);base64,[A-Za-z0-9+/=]+$/.test(icon.image)) clean = { image: icon.image };
    else if (icon) throw new Error('That icon can’t be saved');
    if (id === 'main') { store.data.main.icon = clean; await store.save(); } else await neo.pk.update(id, p => { p.icon = clean; });
    return state();
  },
  deletePack: async id => { if (running.has(id) || jobs.has(id)) throw new Error('Close the game first'); await neo.pk.remove(id); return state(); },
  duplicatePack: id => neo.pk.duplicate(id),
  search: o => mr.search(o),
  add: (id, project, type, version) => neo.pk.add(id, project, type, { version }),
  removeItem: (id, file) => neo.pk.removeItem(id, file),
  toggleItem: (id, file, on) => neo.pk.toggle(id, file, on),
  updateItems: id => neo.pk.updateAll(id),
  fixMods: async id => {
    if (running.has(id) || jobs.has(id)) throw new Error('Close the game first');
    jobs.set(id, new AbortController());   // so the game can't start halfway
    try { return await withProgress('Fixing mods', o => neo.pk.fix(id, o))(); } finally { jobs.delete(id); }
  },
  previewVersion: (id, mc) => neo.pk.preview(id, mc),
  changeVersion: async (id, mc, keepCopy) => {
    if (running.has(id) || jobs.has(id)) throw new Error('Close the game first');
    if (!(await neo.mj.manifest()).versions.some(v => v.id === mc)) throw new Error('No such version');
    jobs.set(id, new AbortController());   // so the game can't start halfway
    let copy = null;
    try {
      return await withProgress('Changing version', async o => {
        const p = await neo.pk.get(id);
        o.onProgress({});
        if (keepCopy) copy = await neo.pk.duplicate(id, `${p.name.slice(0, 40)} (${p.mc})`);
        return { ...await neo.pk.changeVersion(id, mc, o), copy: copy?.name };
      })();
    } catch (err) { if (copy) await neo.pk.remove(copy.id).catch(() => {}); throw err; } finally { jobs.delete(id); }
  },
  addFiles: async id => {
    const r = await dialog.showOpenDialog(win, { title: 'Add mod files', filters: [{ name: 'Mods', extensions: ['jar'] }], properties: ['openFile', 'multiSelections'] });
    return r.canceled ? null : neo.pk.addFiles(id, r.filePaths);
  },
  shareCode: id => neo.pk.shareCode(id),
  importCode: withProgress('Importing modpack', (o, code) => neo.pk.importCode(code, o)),
  installPack: withProgress('Installing modpack', (o, project) => neo.pk.installPack(project, o)),
  exportPack: async id => {
    const p = await neo.pk.get(id);
    const r = await dialog.showSaveDialog(win, { title: 'Save modpack', defaultPath: `${p.name.replace(/[\\/:*?"<>|]/g, '')}.mrpack`, filters: [{ name: 'Modrinth modpack', extensions: ['mrpack'] }] });
    if (r.canceled) return false;
    await neo.pk.exportFile(id, r.filePath);
    shell.showItemInFolder(r.filePath);
    return true;
  },
  importFile: async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Open a modpack', filters: [{ name: 'Modpack', extensions: ['mrpack'] }], properties: ['openFile'] });
    return r.canceled ? null : withProgress('Importing modpack', o => neo.pk.importFile(r.filePaths[0], o))();
  },

  copy: text => clipboard.writeText(String(text)),
  openFolder: async id => { const d = id === 'main' ? mainDir() : neo.pk.gameDir(id); fs.mkdirSync(d, { recursive: true }); await shell.openPath(d); },
  openLink: url => { const u = new URL(url); if (u.protocol === 'https:' && ['modrinth.com', 'aka.ms', 'www.minecraft.net'].includes(u.hostname)) return shell.openExternal(u.href); },
  installUpdate: () => {
    if (!updateReady) return;
    if (MAC) return shell.openExternal('https://neoragdoll.co.uk/tools/neo-launcher?os=mac');
    require('electron-updater').autoUpdater.quitAndInstall(true, true);
  },
};

ipcMain.handle('neo', async (e, name, ...args) => {
  if (e.senderFrame?.url.split(/[?#]/)[0] !== pathToFileURL(PAGE).href || !Object.hasOwn(api, name)) throw new Error('Not allowed');
  try { return { ok: await api[name](...args) }; } catch (err) {
    console.error(name, err);
    return { error: err.message || String(err), code: err.code, detail: err.detail };
  }
});

function lookForUpdates() {
  if (!app.isPackaged) return;
  const { autoUpdater } = require('electron-updater');
  // A Mac only lets signed apps replace themselves, so there the button opens the download instead.
  autoUpdater.autoDownload = !MAC;
  autoUpdater.on(MAC ? 'update-available' : 'update-downloaded', () => { updateReady = true; send('update', {}); });
  autoUpdater.on('error', err => console.error('update', err.message));
  const check = () => autoUpdater.checkForUpdates().catch(() => {});
  check(); setInterval(check, 3 * 3600000);
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());
app.whenReady().then(() => {
  // Without a menu, copy and paste don't work on a Mac.
  Menu.setApplicationMenu(MAC ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null);
  neo = engine(ROOT);
  store = openStore(ROOT, safeStorage);
  createWindow();
  lookForUpdates();
});
