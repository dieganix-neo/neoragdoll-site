// Runs the real exe on Windows and uses it like a person would: writes a note, pins it, puts another window
// in front, presses the hotkeys and drags the pins. It syncs with a small server in here, not the real site.
//   node test/test.mjs      (after build.ps1 and npm install playwright-core)
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { newCode, keysFor, lock, unlock } from '../../notes-core.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), build = join(root, 'build'), shots = join(build, 'screenshots');
const exe = join(build, 'NeoNotes.exe'), helper = join(build, 'test-helper.exe');
const settingsFile = join(process.env.APPDATA, 'NEO Notes', 'settings.json');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const run = (...args) => spawnSync(helper, args.map(String), { encoding: 'utf8' }).stdout.trim();
const N = 0x4E, V = 0x56;
let failed = 0;
function check(name, ok, detail = '') { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `  (${detail})`}`); if (!ok) { failed++; console.log(`::error::${name} (${detail})`); } }
function screenshot(name) {
  execFileSync('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $s=[Windows.Forms.Screen]::PrimaryScreen.Bounds; $b=New-Object Drawing.Bitmap $s.Width,$s.Height; [Drawing.Graphics]::FromImage($b).CopyFromScreen(0,0,0,0,$b.Size); $b.Save('${join(shots, name + '.png')}'); $b.Save('${join(shots, name + '.jpg')}',[Drawing.Imaging.ImageFormat]::Jpeg)`]);
  // In CI the picture also goes into the log, for whoever can't download artifacts.
  if (process.env.CI) console.log(`JPG ${name} ${readFileSync(join(shots, name + '.jpg')).toString('base64')}`);
}

mkdirSync(shots, { recursive: true }); rmSync(join(process.env.APPDATA, 'NEO Notes'), { recursive: true, force: true }); rmSync(join(process.env.LOCALAPPDATA, 'NEO Notes'), { recursive: true, force: true });

// Stands in for functions/api/notes.js. It has none of the app's files, so those have to come out of the exe.
const online = {}, asked = [];
const server = createServer((q, r) => {
  asked.push(q.url); let raw = '';
  if (q.url !== '/api/notes') { r.statusCode = 404; r.end(); return; }
  q.on('data', d => { raw += d; }).on('end', () => {
    const b = JSON.parse(raw); r.setHeader('content-type', 'application/json');
    if (b.action === 'save') { online[b.id] = { v: Date.now(), iv: b.iv, ct: b.ct }; r.end(JSON.stringify({ v: online[b.id].v })); } else r.end(JSON.stringify(online[b.id] || { v: 0 }));
  });
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const site = `http://127.0.0.1:${server.address().port}`;

let app, browser, page;
const helpers = [];
async function open() {
  app = spawn(exe, { stdio: 'ignore', env: { ...process.env, NEO_NOTES_SITE: site, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9333' } });
  app.gone = new Promise(r => app.on('exit', r));
  for (let i = 0; ; i++) {
    try {
      browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
      page = browser.contexts()[0]?.pages()[0];
      if (page) break;
      await browser.close(); throw new Error('the window has no page yet');
    } catch (e) { if (i > 40) throw e; await sleep(500); }
  }
  page.setDefaultTimeout(8000);
  await page.waitForSelector('.nt-page', { timeout: 20000 }); await sleep(1500);
}
const pins = () => { const p = run('pins'); return p === 'none' ? null : p.split(' ').map(Number); };
const tab = name => page.click(`[data-tab=${name}]`);
const near = (a, b) => a.every((n, i) => Math.abs(n - b[i]) < 12);
const pixel = (x, y) => run('pixel', x, y).split(' ').map(Number);
const cover = async () => { helpers.push(spawn(helper, ['cover', 0, 0, 3000, 2000].map(String), { stdio: 'ignore' })); await sleep(900); };
async function quit() { await page.click('#close').catch(() => {}); return Promise.race([app.gone.then(() => true), sleep(6000).then(() => false)]); }

try {
  await open();
  check('window opens', run('state') !== 'none', run('state'));
  check('nothing on the screen without pins', pins() === null);
  check('the pixel font is in use', await page.evaluate(() => document.fonts.load('16px "NEO Pixel 8"').then(f => f.length === 1 && f[0].status === 'loaded')));
  check('its files come out of the exe', !asked.some(u => u !== '/api/notes' && u !== '/favicon.ico'), asked.join());

  // Write a note, pin a line of it, then all of it
  await page.click('.nt-new'); await page.keyboard.type('Shopping'); await page.keyboard.press('Enter');
  await page.keyboard.type('Wheat x64\nBase 120 64 -300'); await sleep(600);
  await page.click('.nt-tools [aria-label=Pin]'); await sleep(200); screenshot('1-pin-menu');
  await page.click('.nt-menu button >> nth=0'); await sleep(400);
  const one = pins(); check('a pinned line is on the screen', one !== null, run('pins'));
  await page.click('.nt-tools [aria-label=Pin]'); await page.click('.nt-menu button >> nth=1'); await sleep(400);
  const two = pins(); check('a pinned note joins it', two && two[3] > one[3] && two[0] === one[0] && two[1] === one[1], run('pins'));
  await page.fill('.nt-body', 'Wheat x64\nBase 120 64 -300\nAsk Sam'); await sleep(900);
  check('the pin follows the note', pins()[3] > two[3], run('pins'));
  await page.click('.nt-back'); await tab('pins'); await page.click('.nt-new'); await page.keyboard.type('Any text: call mum at 6'); await page.click('#notes-root .go'); await sleep(400);
  check('any text can be pinned', await page.locator('.nt-pin').count() === 3); screenshot('2-pins');

  // Over another window
  const at = pins(), bar = [at[0] + 2, at[1] + 10];
  check('the pins can be grabbed while the app is in front', run('at', ...bar) === 'pins');
  await cover();
  check('the pins stay on top of the window in front', near(pixel(...bar), [255, 216, 77]) && run('front') === 'other', pixel(...bar).join());
  check('clicks go through them', run('at', ...bar) === 'other', run('at', ...bar)); screenshot('3-over-a-game');
  run('key', N, 'ctrlalt'); await sleep(500); check('Ctrl+Alt+N hides them', pins() === null && near(pixel(...bar), [40, 90, 60]));
  run('key', N, 'ctrlalt'); await sleep(500); check('and shows them again, without taking the keyboard', pins() !== null && run('front') === 'other');

  // Copied text, as F3 + C in Minecraft copies it
  execFileSync('powershell', ['-NoProfile', '-Command', "Set-Clipboard '/execute in minecraft:the_nether run tp @s 15.50 64.00 -37.50 90.00 0.00'"]);
  const before = pins(); run('key', V, 'ctrlalt'); await sleep(700);
  check('Ctrl+Alt+V pins copied text', pins()[3] > before[3] && (await page.locator('.nt-pin').last().innerText()).includes('Nether 15 64 -38'), await page.locator('.nt-pin').last().innerText()); screenshot('4-copied');

  // Sync, also while minimised: another device pins something
  await page.evaluate(() => document.querySelector('.nt-foot').click()); await sleep(300); await page.evaluate(() => document.querySelector('#notes-root .go').click()); await sleep(1500);
  const code = await page.textContent('.nt-code'), { id, key } = await keysFor(code);
  const there = online[id] && await unlock(key, online[id]);
  check('syncs, locked with the code', there && Object.values(there).filter(i => i.kind === 'pin').length === 4 && !JSON.stringify(online).includes('Shopping'));
  await page.evaluate(() => document.querySelector('#min').click()); await sleep(600);
  check('minimised, the pins stay', run('state').endsWith(' 1') && pins() !== null);
  const short = pins(), t = Date.now();
  online[id] = { v: t, ...await lock(key, { ...there, ipad: { id: 'ipad', kind: 'pin', t, edited: t, made: t, text: 'From the iPad', of: '' } }) };
  let came = false; for (let i = 0; i < 50 && !came; i++) { await sleep(500); came = (pins()?.[3] ?? 0) > short[3]; }
  check('a pin from another device shows up while minimised', came, `${Math.round((Date.now() - t) / 1000)} s`); screenshot('5-from-ipad');
  for (const h of helpers.splice(0)) h.kill(); await sleep(400);
  check('opening it again brings back the same copy', await Promise.race([new Promise(r => spawn(exe, { stdio: 'ignore' }).on('exit', r)), sleep(5000).then(() => 'still open')]) === 0); await sleep(700);
  check('and its window', run('state').endsWith(' 0'));

  // Drag the pins to the right side; they keep to it when they get wider or narrower
  const from = pins(); run('mouse', 5, 700); run('drag', from[0] + 60, from[1] + 12, from[0] + 60 + 560, from[1] + 12 + 90); await sleep(500);
  const to = pins(); check('drag the pins anywhere', to[0] - from[0] === 560 && to[1] - from[1] === 90, `${from} to ${to}`);
  await page.click('#gear'); await sleep(200); await page.click('[data-size="16"]'); await sleep(500);
  const small = pins(); check('smaller pins keep their corner', small[2] - small[0] < to[2] - to[0] && small[2] === to[2], small.join()); screenshot('6-settings');
  check('settings fit the window', await page.evaluate(() => { const s = document.querySelector('#settings'); return s.scrollHeight <= s.clientHeight; }));
  await page.click('#through'); await cover();
  check('clicks through can be switched off', run('at', small[0] + 1, small[1] + 6) === 'pins'); for (const h of helpers.splice(0)) h.kill();

  // Everything comes back
  const placed = run('state'); check('close button quits, and takes the pins', await quit() && run('pins') === 'none'); await sleep(1500);
  check('settings are stored', existsSync(settingsFile));
  await open(); check('pins, their place and size come back', pins()?.join() === small.join(), `${pins()} was ${small}`);
  check('the window comes back where it was', run('state') === placed, `${run('state')} was ${placed}`);
  await tab('pins'); await page.locator('.nt-pin [aria-label=Unpin]').first().click(); await sleep(400); check('unpin', pins()[3] - pins()[1] < small[3] - small[1]); screenshot('7-again');
  await quit(); await sleep(1000);
  check('what changed just before closing was synced', (i => i.length === 4)(Object.values(await unlock(key, online[id])).filter(i => i.kind === 'pin' && !i.gone)));

  // Another app already has the hotkey
  rmSync(settingsFile, { force: true }); helpers.push(spawn(helper, ['holdkey', String(N), '3'], { stdio: 'ignore' })); await sleep(500);
  await open(); await page.click('#gear'); await sleep(300); check('says so when another app has the hotkey', /Ctrl\+Alt\+N/.test(await page.textContent('#note')), await page.textContent('#note'));
  await quit();
} catch (e) { failed++; console.log('::error::' + String(e?.stack || e).replaceAll('\n', '%0A'));
  console.log('window:', run('state'), 'exit code:', app?.exitCode);
  try { screenshot('error'); } catch {} }
finally { for (const h of helpers) h.kill(); app?.kill(); server.close(); }
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
