// Opens the installed launcher, clicks through every page and adds a name.
// node test/app.js "path to NEO Launcher.exe", or on a Mac "/Applications/NEO Launcher.app/Contents/MacOS/NEO Launcher"
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'neo-app-'));
  const app = spawn(process.argv[2], ['--remote-debugging-port=9333', ...process.argv.slice(3)], { env: { ...process.env, NEO_HOME: home }, stdio: 'inherit' });
  let page;
  for (let i = 0; i < 60 && !page; i++) { await wait(500); page = await fetch('http://127.0.0.1:9333/json').then(r => r.json()).then(l => l.find(p => p.type === 'page')).catch(() => null); }
  if (!page) throw new Error('the window never opened');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let n = 0;
  const run = expression => new Promise((ok, no) => {
    const id = ++n;
    ws.addEventListener('message', function on(e) { const m = JSON.parse(e.data); if (m.id !== id) return; ws.removeEventListener('message', on); if (m.result.exceptionDetails) no(new Error(m.result.exceptionDetails.exception?.description)); else ok(m.result.result.value); });
    ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
  });
  const until = async (what, expression) => { for (let i = 0; i < 60; i++) { const v = await run(expression).catch(() => null); if (v) { console.log('ok', what, v === true ? '' : v); return; } await wait(250); } throw new Error(`failed: ${what}`); };
  await until('play page', `document.querySelector('.hero h1')?.textContent`);
  await until('pixel font', `document.fonts.load('16px "NEO Pixel 8"').then(f => f.length === 1 && f[0].status === 'loaded')`);
  await run(`document.querySelector('#account').click(); document.querySelector('dialog input').value = 'NeoTest'; [...document.querySelectorAll('dialog button')].find(b => b.textContent === 'Add').click()`);
  await until('offline name', `document.querySelector('#account b').textContent === 'NeoTest'`);
  await run(`document.querySelector('[data-view=versions]').click()`);
  await until('version list', `document.querySelectorAll('.row').length > 90 && document.querySelectorAll('.row').length`);
  const pack = await run(`window.neo.call('createPack', { name: 'Test', mc: '1.21.1', loader: 'fabric' }).then(r => r.error || r.ok.id)`);
  if (pack !== 'test') throw new Error(pack);
  await run(`refresh().then(() => go('packs', 'test'))`);
  await until('mods from Modrinth', `document.querySelectorAll('.row').length > 5`);
  await run(`document.querySelector('[data-project]').click()`);
  await until('add a mod', `S.packs.find(p => p.id === 'test').items.length > 0 && document.querySelector('.toast')?.textContent`);
  await run(`document.querySelector('.ver').click()`);
  await until('versions to change to', `!document.querySelector('dialog .btn.fill').disabled && document.querySelector('dialog .about').textContent`);
  await run(`{ const s = document.querySelector('dialog select'); s.value = '1.21.4'; s.onchange(); }`);
  await until('what changes', `!document.querySelector('dialog .btn.fill').disabled && document.querySelector('dialog .btn.fill').textContent === 'Change to 1.21.4'`);
  await run(`document.querySelector('dialog .btn.fill').click()`);
  await until('version changed', `S.packs.find(p => p.id === 'test').mc === '1.21.4' && S.packs.some(p => p.name === 'Test (1.21.1)' && p.mc === '1.21.1') && document.querySelector('dialog').open && document.querySelector('dialog h2').textContent`);
  await run(`dlg.close(); editIcon(target('main'))`);
  await until('Minecraft icons', `document.querySelectorAll('.styles img[src^=data]').length > 50`);
  await run(`document.querySelector('[data-icon="block:tnt"]').click(); document.querySelector('.icon-edit').closest('dialog').querySelector('.btn.fill').click()`);
  await until('icon editor', `S.main.icon?.game === 'block:tnt' && !document.querySelector('dialog').open`);
  if (process.platform === 'darwin') {
    await until('room for the window buttons', `document.querySelector('.brand').getBoundingClientRect().top > 40 && navigator.platform`);
    await run(`go('play')`); await wait(1200);
    const jpg = path.join(home, 'app.jpg');
    execFileSync('screencapture', ['-x', '-t', 'jpg', jpg]); execFileSync('sips', ['-Z', '1400', jpg]);
    console.log(`JPG app ${fs.readFileSync(jpg).toString('base64')}`);
  }
  app.kill(); process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
