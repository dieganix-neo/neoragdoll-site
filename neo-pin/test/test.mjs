// Runs the real exe on Windows and uses it like a person would: drags the pin
// onto windows, clicks others in front of them and asks Windows what is on top.
//   node test/test.mjs      (after build.ps1 and npm install playwright-core)
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), build = join(root, 'build'), shots = join(build, 'screenshots');
const exe = join(build, 'NeoPin.exe'), helper = join(build, 'test-helper.exe'), log = join(build, 'clicks.txt');
const settingsFile = join(process.env.APPDATA, 'NEO Pin', 'settings.json');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const run = (...args) => spawnSync(helper, args.map(String), { encoding: 'utf8' }).stdout.trim();
const CTRL = 0x11, ALT = 0x12, SHIFT = 0x10, ESC = 0x1b, P = 0x50, K = 0x4b;
const ONE = 'One | first';                       // starts at 330,60 380x260
const BOTH = [600, 250];                         // a spot where One and Two (480,180) overlap
let failed = 0;
function check(name, ok, detail = '') { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `  (${detail})`}`); if (!ok) { failed++; console.log(`::error::${name} (${detail})`); } }
function screenshot(name) {
  execFileSync('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $s=[Windows.Forms.Screen]::PrimaryScreen.Bounds; $b=New-Object Drawing.Bitmap $s.Width,$s.Height; [Drawing.Graphics]::FromImage($b).CopyFromScreen(0,0,0,0,$b.Size); $b.Save('${join(shots, name + '.png')}'); $b.Save('${join(shots, name + '.jpg')}',[Drawing.Imaging.ImageFormat]::Jpeg)`]);
  // In CI the picture also goes into the log, for whoever can't download artifacts.
  if (process.env.CI) console.log(`JPG ${name} ${readFileSync(join(shots, name + '.jpg')).toString('base64')}`);
}
const clicked = () => readFileSync(log, 'utf8').split('\n').filter(Boolean).length;

mkdirSync(shots, { recursive: true }); rmSync(settingsFile, { force: true });
if (process.env.CI) run('clear');   // the runner's own console covers the desktop
const targets = spawn(helper, ['targets', log], { stdio: 'ignore' });
let app, browser, page;
async function open() {
  app = spawn(exe, { stdio: 'ignore', env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9333' } });
  app.gone = new Promise(r => app.on('exit', r));
  for (let i = 0; ; i++) {
    try {
      browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
      page = browser.contexts()[0]?.pages()[0];
      if (page) break;
      await browser.close(); throw new Error('the window has no page yet');
    } catch (e) { if (i > 40) throw e; await sleep(500); }
  }
  await page.waitForSelector('body.shown', { timeout: 20000 });
  await sleep(700); run('place', 20, 40); await sleep(200);
}
// Where something in the app is on the screen
async function spot(selector) {
  const [left, top] = run('state').split(' ').map(Number), r = await page.evaluate(() => devicePixelRatio), b = await page.locator(selector).boundingBox();
  return [Math.round(left + (b.x + b.width / 2) * r), Math.round(top + (b.y + b.height / 2) * r)];
}
const names = () => page.locator('.row b').allTextContents();
const said = () => page.textContent('#say');
const front = title => run('mouse', ...{ [ONE]: [360, 200], Two: [800, 400], Three: [400, 600] }[title], 'click');
const badges = () => run('badges').split('\n').filter(Boolean).map(l => l.split(' ').map(Number));

try {
  await open(); await sleep(500);
  check('window opens', run('state') !== 'none', run('state'));
  const size = () => { const [l, t, r, b] = run('state').split(' ').map(Number); return [r - l, b - t]; };
  const [w, h] = size(); check('it is tiny', w === 264 && h < 170, `${w}x${h}`);
  check('the pixel font is in use', await page.evaluate(() => document.fonts.load('16px "NEO Pixel 8"').then(f => f.length === 1 && f[0].status === 'loaded')));
  screenshot('1-ready');

  front(ONE); await sleep(200); front('Two'); await sleep(300);
  check('before pinning, the window you click is on top', run('at', ...BOTH) === 'Two', run('at', ...BOTH));

  // Drag the pin onto One
  run('drag', ...await spot('#pin'), 400, 150, 'hold'); await sleep(300); screenshot('2-dragging'); run('release'); await sleep(600);
  check('dragging the pin onto a window pins it', run('info', ONE).startsWith('1 '), run('info', ONE));
  check('it is in the list, with its odd title', (await names()).join() === ONE, (await names()).join());
  front('Two'); await sleep(300);
  check('the pinned window stays on top of the one you click', run('at', ...BOTH) === ONE, run('at', ...BOTH));
  check('the window grew for the list', size()[1] > h, size().join('x'));

  // The little pin on the window
  let [b] = badges(); check('a small pin sits on the window', badges().length === 1 && b[0] > 330 && b[0] < 710 && b[1] > 30 && b[1] < 60, String(b));
  screenshot('3-pinned');
  run('set', ONE, 360, 90); await sleep(150); const [moved] = badges();
  check('and moves along with it', moved[0] - b[0] === 30 && moved[1] - b[1] === 30, String(moved)); run('set', ONE, 330, 60); await sleep(150);
  run('set', ONE, 'min'); await sleep(500); check('it hides while the window is minimized', badges().length === 0); run('set', ONE, 'restore'); await sleep(500);
  check('and comes back', badges().length === 1);

  // See-through
  const [fx, fy] = await spot('.fade'); run('mouse', fx, fy, 'click'); await sleep(300);
  const alpha = +run('info', ONE).split(' ')[2]; check('the slider makes it see-through', alpha > 140 && alpha < 166, alpha); screenshot('4-see-through');
  run('drag', fx, fy, fx + 200, fy); await sleep(300); check('and solid again', run('info', ONE) === '1 0 255', run('info', ONE));
  run('mouse', fx, fy, 'click'); await sleep(200);

  // An app that takes itself off the top is put back
  run('set', ONE, 'lower'); await sleep(700); check('it is put back when the app drops it', run('info', ONE).startsWith('1 '));

  // Click the pin, then click a window
  let before = clicked(); run('mouse', ...await spot('#pin'), 'click'); await sleep(400);
  check('clicking the pin picks it up', await page.evaluate(() => carrying)); run('mouse', 700, 560); await sleep(200); screenshot('5-carrying');
  run('mouse', 400, 600, 'click'); await sleep(600);
  check('and the next click pins that window', run('info', 'Three').startsWith('1 '), run('info', 'Three'));
  check('that click presses nothing in it', clicked() === before); check('both are listed', (await names()).length === 2, (await names()).join()); screenshot('6-two-pins');
  run('mouse', ...await spot('#pin'), 'click'); await sleep(300); run('keys', ESC); await sleep(300);
  check('Esc puts the pin down', !(await page.evaluate(() => carrying)) && (await names()).length === 2);
  run('mouse', ...await spot('#pin'), 'click'); await sleep(300); run('mouse', 720, 690, 'click'); await sleep(300);
  check('the desktop can not be pinned', (await names()).length === 2 && await said() === 'No window there', await said());

  // Unpinning: the small pin, and the list
  b = badges().find(k => k[1] > 400); run('mouse', b[0] + b[2] / 2 | 0, b[1] + 8, 'click'); await sleep(500);
  check('clicking the small pin unpins', run('info', 'Three') === '0 0 255' && (await names()).length === 1, run('info', 'Three'));
  await page.click('.row button'); await sleep(500);
  check('the x unpins and undoes see-through', run('info', ONE) === '0 0 255' && badges().length === 0, run('info', ONE));
  front('Two'); await sleep(300); check('windows are normal again', run('at', ...BOTH) === 'Two');

  // Hotkey
  run('keys', CTRL, ALT, P); await sleep(500); check('Ctrl+Alt+P pins the window you are in', run('info', 'Two').startsWith('1 ') && (await names()).join() === 'Two');
  run('set', 'Two', 'max'); await sleep(500); screenshot('7-maximized'); run('set', 'Two', 'restore'); await sleep(400);
  run('keys', CTRL, ALT, P); await sleep(500); check('and unpins it', run('info', 'Two').startsWith('0 '));
  run('mouse', ...await spot('#key'), 'click'); await sleep(300); run('keys', K); await sleep(200); check('a plain letter is not taken as hotkey', await page.textContent('#key') === 'Press keys');
  run('keys', CTRL, SHIFT, K); await sleep(400); check('the hotkey can be changed', await page.textContent('#key') === 'Ctrl+Shift+K', await page.textContent('#key'));
  front('Two'); await sleep(200); run('keys', CTRL, ALT, P); await sleep(300); check('the old one is off', run('info', 'Two').startsWith('0 '));
  run('keys', CTRL, SHIFT, K); await sleep(400); check('the new one works', run('info', 'Two').startsWith('1 '));

  // Closing
  run('drag', ...await spot('#pin'), 400, 600); await sleep(500); check('two pinned again', (await names()).length === 2);
  run('set', 'Three', 'close'); await sleep(800); check('a closed window leaves the list', (await names()).join() === 'Two' && badges().length === 1, (await names()).join());
  const second = spawn(exe, { stdio: 'ignore' }); const code = await Promise.race([new Promise(r => second.on('exit', r)), sleep(5000).then(() => 'still open')]); check('opening it twice keeps one copy', code === 0, code);
  await page.click('#close').catch(() => {}); check('close button quits', await Promise.race([app.gone.then(() => true), sleep(6000).then(() => false)]));
  await sleep(300); check('closing unpins everything', run('info', 'Two').startsWith('0 '), run('info', 'Two'));
  await sleep(1200); await open(); check('the hotkey is remembered', await page.textContent('#key') === 'Ctrl+Shift+K');
  await page.click('#close').catch(() => {}); await sleep(1000);
} catch (e) { failed++; console.log('::error::' + String(e?.stack || e).replaceAll('\n', '%0A')); 
  console.log('window:', run('state'), 'exit code:', app?.exitCode);
  try { screenshot('error'); console.log(execFileSync('powershell', ['-NoProfile', '-Command', 'Get-CimInstance Win32_Process -Filter "name=\'msedgewebview2.exe\'" | Select-Object -First 1 -ExpandProperty CommandLine'], { encoding: 'utf8' })); } catch {} }
finally { targets.kill(); app?.kill(); rmSync(settingsFile, { force: true }); }
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
