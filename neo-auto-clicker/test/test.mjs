// Runs the real exe on Windows and uses it like a person would: presses the
// hotkeys, clicks the buttons and counts the clicks another window receives.
//   node test/test.mjs      (after build.ps1 and npm install playwright-core)
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), build = join(root, 'build'), shots = join(build, 'screenshots');
const exe = join(build, 'NeoAutoClicker.exe'), helper = join(build, 'test-helper.exe'), log = join(build, 'clicks.txt');
const settingsFile = join(process.env.APPDATA, 'Neo Auto Clicker', 'settings.json');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const run = (...args) => spawnSync(helper, args.map(String), { encoding: 'utf8' }).stdout.trim();
const F6 = 0x75, F7 = 0x76, F8 = 0x77, ESC = 0x1b;
const TARGET = { x: 680, y: 60, w: 300, h: 300 };
let failed = 0;
function check(name, ok, detail = '') { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `  (${detail})`}`); if (!ok) { failed++; console.log(`::error::${name} (${detail})`); } }
function screenshot(name) {
  execFileSync('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $s=[Windows.Forms.Screen]::PrimaryScreen.Bounds; $b=New-Object Drawing.Bitmap $s.Width,$s.Height; [Drawing.Graphics]::FromImage($b).CopyFromScreen(0,0,0,0,$b.Size); $b.Save('${join(shots, name + '.png')}'); $b.Save('${join(shots, name + '.jpg')}',[Drawing.Imaging.ImageFormat]::Jpeg)`]);
  // In CI the picture also goes into the log, for whoever can't download artifacts.
  if (process.env.CI) console.log(`JPG ${name} ${readFileSync(join(shots, name + '.jpg')).toString('base64')}`);
}
const allClicks = () => readFileSync(log, 'utf8').split('\n').filter(Boolean).map(l => { const [b, x, y, t] = l.trim().split(' '); return { b, x: +x, y: +y, t: +t }; });
let seen = 0;
const newClicks = () => { const all = allClicks(), fresh = all.slice(seen); seen = all.length; return fresh; };

mkdirSync(shots, { recursive: true }); rmSync(settingsFile, { force: true });
const target = spawn(helper, ['target', log, TARGET.x, TARGET.y, TARGET.w, TARGET.h].map(String), { stdio: 'ignore' });
let app, browser, page;
async function open(slow = false) {
  app = spawn(exe, { stdio: 'ignore', env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9333' } });
  app.gone = new Promise(r => app.on('exit', r));
  const shown = slow && run('show');
  for (let i = 0; ; i++) {
    try {
      browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
      page = browser.contexts()[0]?.pages()[0];
      if (page) break;
      await browser.close(); throw new Error('the window has no page yet');
    } catch (e) { if (i > 40) throw e; await sleep(500); }
  }
  await page.waitForSelector('body.shown', { timeout: 20000 });
  await sleep(900); run('place', 20, 40); await sleep(200);
  return shown;
}
const running = () => page.evaluate(() => document.body.classList.contains('running'));
const type = (id, v) => page.fill('#' + id, String(v));
async function choose(id, value) { await page.click('#' + id); await page.click(`.menu:not(.out) li >> text="${value}"`); await sleep(200); }
const radio = (name, value) => page.click(`input[name=${name}][value="${value}"]`);
const overTarget = () => run('mouse', TARGET.x + 150, TARGET.y + 150);

try {
  await open();
  check('window opens', run('state') !== 'none', run('state'));
  check('the pixel font is in use', await page.evaluate(() => document.fonts.load('16px "NEO Pixel 8"').then(f => f.length === 1 && f[0].status === 'loaded')));
  screenshot('1-ready');

  // Same settings as in the GT screenshot: right button, 1 ms, until stopped
  await type('ms', 1); await choose('button', 'Right'); overTarget(); newClicks();
  run('key', F6); await sleep(3000); check('F6 starts', await running()); screenshot('2-clicking');
  run('key', F7); await sleep(400); check('F7 stops', !(await running()));
  let c = newClicks(), shown = await page.evaluate(() => clicks);
  const perSecond = (c.length - 1) / ((c.at(-1).t - c[0].t) / 1000);
  check('right clicks arrive', c.length > 0 && c.every(k => k.b === 'right'), c.length);
  check('counter matches the clicks received', shown === c.length, `${shown} shown, ${c.length} received`);
  check('1 ms runs at about 1000 clicks a second', perSecond > 900 && perSecond < 1050, perSecond.toFixed(0) + '/s');
  await sleep(300); check('nothing after stop', newClicks().length === 0);

  await type('ms', 50); await choose('button', 'Left'); overTarget();
  run('key', F6); await sleep(2030); run('key', F7); await sleep(300);
  c = newClicks(); const gap = (c.at(-1).t - c[0].t) / (c.length - 1);
  check('50 ms stays exact', Math.abs(gap - 50) < 1, gap.toFixed(2) + ' ms between clicks');

  await type('ms', 700); await type('times', 5); await choose('type', 'Double'); overTarget();
  run('key', F6); await sleep(4000); c = newClicks();
  check('5 double clicks, then it stops itself', c.length === 10 && c.filter(k => k.b === 'left-double').length === 5 && !(await running()), c.map(k => k.b).join(' '));

  await choose('type', 'Single'); await choose('button', 'Middle'); await type('ms', 20); overTarget();
  run('key', F6); await sleep(700); c = newClicks(); check('middle button, 5 times', c.length === 5 && c.every(k => k.b === 'middle'), c.length);
  await choose('button', 'Left'); await radio('repeat', 0);

  // Pick Location
  await page.click('#pick'); await sleep(800); run('mouse', TARGET.x + 70, TARGET.y + 90); await sleep(200); screenshot('3-picking');
  check('window gets out of the way while picking', run('state').endsWith(' 1'));
  run('mouse', TARGET.x + 70, TARGET.y + 90, 'click'); await sleep(900);
  check('picked spot is filled in', await page.inputValue('#x') === String(TARGET.x + 70) && await page.inputValue('#y') === String(TARGET.y + 90), `${await page.inputValue('#x')}, ${await page.inputValue('#y')}`);
  check('the picking click presses nothing', newClicks().length === 0);
  check('window comes back', run('state').endsWith(' 0'));
  run('mouse', 10, 740); run('key', F6); await sleep(500); run('key', F7); await sleep(300); c = newClicks();
  check('clicks land on the picked spot', c.length > 10 && c.every(k => k.x === TARGET.x + 70 && k.y === TARGET.y + 90), c.length);
  await page.click('#pick'); await sleep(700); run('key', ESC); await sleep(700); check('Esc cancels picking', run('state').endsWith(' 0') && newClicks().length === 0);
  await radio('fixed', 0);

  // Real mouse on the real Start button: it must not then click its own window
  const [left, top] = run('state').split(' ').map(Number), scale = await page.evaluate(() => devicePixelRatio);
  const box = await page.locator('#start').boundingBox();
  run('mouse', Math.round(left + (box.x + box.width / 2) * scale), Math.round(top + (box.y + box.height / 2) * scale), 'click'); await sleep(600);
  check('Start button works and waits while over its own window', await running() && await page.evaluate(() => blocked && clicks === 0)); screenshot('4-waiting');
  overTarget(); await sleep(500); check('clicking begins once the mouse leaves', newClicks().length > 5); run('key', F7); await sleep(300); newClicks();

  // Hotkeys
  await page.click('#hotkeys'); await page.click('.key:nth-child(3) .set'); await sleep(300); screenshot('5-hotkeys');
  run('key', F8); await sleep(300); check('new hotkey is stored', await page.textContent('#toggle') === 'Toggle (F8)', await page.textContent('#toggle'));
  await page.click('#keys-done'); await sleep(400); overTarget();
  run('key', F8); await sleep(300); const on = await running(); run('key', F8); await sleep(300); check('toggle hotkey starts and stops', on && !(await running())); newClicks();

  // Dragging and languages
  run('drag', 20 + 200, 40 + 20, 20 + 230, 40 + 50); await sleep(300); check('title bar drags the window', run('state').startsWith('50 70 '), run('state'));
  await choose('language', 'Deutsch'); check('language changes', await page.textContent('#save') === 'Speichern'); await choose('language', 'English');

  // Saving
  await type('ms', 77); await page.click('#save'); await sleep(400); check('Save Settings confirms', await page.textContent('#save') === 'Saved');
  const second = spawn(exe, { stdio: 'ignore' }); const code = await Promise.race([new Promise(r => second.on('exit', r)), sleep(5000).then(() => 'still open')]); check('opening it twice keeps one copy', code === 0, code);
  await page.click('#close'); check('close button quits', await Promise.race([app.gone.then(() => true), sleep(6000).then(() => false)]));
  await sleep(1500); await open();
  check('settings come back after a restart', await page.inputValue('#ms') === '77' && await page.textContent('#toggle') === 'Toggle (F8)', await page.inputValue('#ms'));
  await page.click('#reset'); await sleep(300); check('Reset Settings', await page.inputValue('#ms') === '100' && await page.textContent('#toggle') === 'Toggle (-)');
  screenshot('6-reset'); await page.click('#close').catch(() => {}); await sleep(1500);

  // On a slow PC the window appears before the page is ready. The controls must still show up.
  const early = await open(true); check('controls appear after a slow start', early === 'early' && await page.isVisible('#start'), early);
  await page.click('#close').catch(() => {}); await sleep(1500);
} catch (e) { failed++; console.log('::error::' + String(e?.stack || e).replaceAll('\n', '%0A')); 
  console.log('window:', run('state'), 'exit code:', app?.exitCode);
  try { screenshot('error'); console.log(execFileSync('powershell', ['-NoProfile', '-Command', 'Get-CimInstance Win32_Process -Filter "name=\'msedgewebview2.exe\'" | Select-Object -First 1 -ExpandProperty CommandLine'], { encoding: 'utf8' })); } catch {} }
finally { target.kill(); app?.kill(); rmSync(settingsFile, { force: true }); }
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
