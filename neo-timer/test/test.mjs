// Runs the real exe on Windows and uses it like a person would: presses the
// hotkeys, types a countdown, drags the window and puts another one over it.
//   node test/test.mjs      (after build.ps1 and npm install playwright-core)
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), build = join(root, 'build'), shots = join(build, 'screenshots');
const exe = join(build, 'NeoTimer.exe'), helper = join(build, 'test-helper.exe');
const settingsFile = join(process.env.APPDATA, 'NEO Timer', 'settings.json');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const run = (...args) => spawnSync(helper, args.map(String), { encoding: 'utf8' }).stdout.trim();
const F8 = 0x77, F9 = 0x78, F10 = 0x79;
let failed = 0;
function check(name, ok, detail = '') { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `  (${detail})`}`); if (!ok) { failed++; console.log(`::error::${name} (${detail})`); } }
function screenshot(name) {
  execFileSync('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $s=[Windows.Forms.Screen]::PrimaryScreen.Bounds; $b=New-Object Drawing.Bitmap $s.Width,$s.Height; [Drawing.Graphics]::FromImage($b).CopyFromScreen(0,0,0,0,$b.Size); $b.Save('${join(shots, name + '.png')}'); $b.Save('${join(shots, name + '.jpg')}',[Drawing.Imaging.ImageFormat]::Jpeg)`]);
  // In CI the picture also goes into the log, for whoever can't download artifacts.
  if (process.env.CI) console.log(`JPG ${name} ${readFileSync(join(shots, name + '.jpg')).toString('base64')}`);
}

mkdirSync(shots, { recursive: true }); rmSync(settingsFile, { force: true });
let app, browser, page;
const helpers = [];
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
  await sleep(900);
}
const has = name => page.evaluate(n => document.body.classList.contains(n), name);
const time = () => page.textContent('#time');
const elapsed = () => page.evaluate(() => now(shown()));
const place = () => run('state').split(' ').map(Number);
const size = () => { const [l, t, r, b] = place(); return `${r - l}x${b - t}`; };
async function quit() { await page.click('#close').catch(() => {}); return Promise.race([app.gone.then(() => true), sleep(6000).then(() => false)]); }

try {
  await open();
  const scale = await page.evaluate(() => devicePixelRatio), px = n => Math.round(n * scale);
  check('window opens', run('state') !== 'none', `${run('state')}, ${scale * 100}%`);
  check('the pixel font is in use', await page.evaluate(() => document.fonts.load('16px "NEO Pixel 8"').then(f => f.length === 1 && f[0].status === 'loaded')));
  check('the whole page fits its window', await page.evaluate(() => document.querySelector('.buttons').getBoundingClientRect().bottom <= innerHeight - 12 && innerWidth === 320), size());
  screenshot('1-ready');

  // Stopwatch
  run('key', F9); await sleep(300); const from = Date.now(), first = await elapsed();
  await sleep(3000); const counted = await elapsed() - first, real = Date.now() - from;
  check('F9 starts the stopwatch and it keeps time', await has('running') && Math.abs(counted - real) < 60, `${Math.round(counted)} ms counted in ${real} ms`);
  check('the digits move', /^00:0[3-4]\.\d$/.test(await time()), await time());
  run('key', F9); await sleep(200); const stopped = await time(); await sleep(400);
  check('F9 pauses it', await has('paused') && await time() === stopped, stopped);
  run('key', F9); await sleep(300); check('F9 resumes from the same time', await elapsed() > 3000);
  run('key', F10); await sleep(200); check('F10 resets it', await time() === '00:00.0' && !(await has('running')), await time());

  // Countdown, typed on the keyboard
  await page.click('#tab1'); check('countdown starts at 5 minutes', await time() === '05:00', await time());
  await page.keyboard.type('13000'); await sleep(200); check('typing sets hours, minutes and seconds', await time() === '1:30:00' || await time() === '01:30:00', await time()); screenshot('2-typing');
  await page.keyboard.press('Enter'); await sleep(200); check('Enter keeps it', await time() === '1:30:00', await time());
  await page.click('.chip >> text="1m"'); await sleep(200); check('presets work', await time() === '01:00', await time());
  await page.keyboard.type('3'); await page.keyboard.press('Enter'); await sleep(200);
  run('key', F9); const began = Date.now(); await sleep(600); check('last seconds stand out', await has('last10')); screenshot('3-countdown');
  await page.waitForSelector('body.done', { timeout: 6000 }); const took = Date.now() - began;
  check('a 3 second countdown ends after 3 seconds', took > 2900 && took < 3500 && await time() === '00:00', `${took} ms`); screenshot('4-time-is-up');
  run('key', F9); await sleep(300); check('F9 runs it again from the start', await has('running') && await elapsed() < 1000);
  run('key', F10); await sleep(200); check('F10 stops it', await time() === '00:03' && await has('idle'), await time());

  // Both at once: the countdown ends behind a running stopwatch
  run('key', F9); await sleep(100); await page.click('#tab0'); run('key', F9); await sleep(3500);
  check('the stopwatch stays while the countdown behind it ends', await has('running') && !(await has('countdown')) && await page.evaluate(() => document.querySelector('#tab1').classList.contains('ended'))); screenshot('5-both');
  run('key', F10); await sleep(200);

  // On top of another window, without taking its keyboard
  const [l, t, , ] = place();
  helpers.push(spawn(helper, ['cover', 0, 0, 3000, 2000].map(String), { stdio: 'ignore' })); await sleep(800);
  check('stays on top of the window in front', run('at', l + px(100), t + px(100)) === 'app' && run('front') === 'other', `${run('at', l + px(100), t + px(100))}, keyboard: ${run('front')}`);
  run('key', F9); await sleep(400); check('F9 works while another window has the keyboard', await has('running') && run('front') === 'other'); screenshot('6-over-a-game');

  // Mini
  await page.click('#shrink'); await sleep(500);
  const [ml, mt, mr, mb] = place();
  check('mini size', size() === `${px(208)}x${px(64)}`, size());
  check('mini stays in the same corner of the screen', mr === l + px(320) && mt === t, `${ml} ${mt} ${mr} ${mb}`);
  await sleep(300); run('mouse', 5, 700); await sleep(300); screenshot('7-mini');
  run('drag', ml + px(40), mt + px(30), ml + px(40) - 200, mt + px(30) + 150); await sleep(400);
  check('drag the mini timer anywhere', place()[0] === ml - 200 && place()[1] === mt + 150, run('state')); 
  const dropped = place();
  check('opening it twice keeps one copy', await Promise.race([new Promise(r => spawn(exe, { stdio: 'ignore' }).on('exit', r)), sleep(5000).then(() => 'still open')]) === 0);

  // Everything comes back after a restart
  run('mouse', dropped[0] + px(40), dropped[1] + px(30)); await sleep(400); screenshot('8-mini-hover');
  spawnSync('taskkill', ['/im', 'NeoTimer.exe']); check('it closes when Windows asks', await Promise.race([app.gone.then(() => true), sleep(6000).then(() => false)]));
  check('settings are stored', existsSync(settingsFile)); await sleep(1500);
  await open(); check('size and place come back after a restart', place().slice(0, 4).join() === dropped.slice(0, 4).join(), run('state'));
  await page.click('#grow', { force: true }); await sleep(500); check('back to full size', size() === `${px(320)}x${px(274)}`, size());
  await page.click('#tab1'); await sleep(200); check('the countdown comes back too', await time() === '00:03', await time());

  // Ends while minimised: comes up by itself, but leaves the keyboard alone
  helpers.push(spawn(helper, ['cover', 0, 0, 3000, 2000].map(String), { stdio: 'ignore' })); await sleep(800);
  run('key', F9); await sleep(100); await page.evaluate(() => document.querySelector('#min').click()); await sleep(700);
  const hidden = run('state').endsWith(' 1'); await sleep(3500);
  check('comes back when the countdown ends while minimised', hidden && run('state').endsWith(' 0') && run('front') === 'other', `${run('state')}, keyboard: ${run('front')}`);
  run('key', F10); await sleep(200);

  // Settings
  await page.click('#gear'); await sleep(500); screenshot('9-settings');
  check('settings fit the window', await page.evaluate(() => document.querySelector('#note').getBoundingClientRect().bottom <= innerHeight));
  await page.click('#key0'); await page.keyboard.press('F8'); await sleep(200); check('a new hotkey is shown', await page.textContent('#key0') === 'F8');
  run('key', F8); await sleep(300); check('the new hotkey works', await has('running')); run('key', F8); run('key', F10); await sleep(200);
  run('key', F9); await sleep(200); check('the old one no longer does', !(await has('running')));
  // With the real mouse, so the timer is the active window until the other one is clicked
  const spot = place(), knob = await page.locator('#top').boundingBox();
  run('mouse', spot[0] + px(knob.x + knob.width / 2), spot[1] + px(knob.y + knob.height / 2), 'click'); await sleep(400);
  check('the switch turns off', await page.getAttribute('#top', 'aria-checked') === 'false' && run('front') === 'app');
  run('mouse', 5, 700, 'click'); await sleep(400);
  check('Always on top can be switched off', run('at', spot[0] + px(100), spot[1] + px(100)) === 'other');
  await page.evaluate(() => { document.querySelector('#top').click(); document.querySelector('#sound').click(); }); await sleep(300);
  check('and on again', run('at', spot[0] + px(100), spot[1] + px(100)) === 'app');
  check('both switches are stored', (s => s.top === true && s.sound === false)(JSON.parse(readFileSync(settingsFile, 'utf8'))));
  check('close button quits', await quit()); await sleep(1500);

  // Another app already owns F10
  rmSync(settingsFile, { force: true }); helpers.push(spawn(helper, ['holdkey', String(F10)], { stdio: 'ignore' })); await sleep(500);
  await open(); check('says so when another app has the hotkey', await page.textContent('#status') === 'Another app uses F10', await page.textContent('#status')); screenshot('10-taken');
  await quit();
} catch (e) { failed++; console.log('::error::' + String(e?.stack || e).replaceAll('\n', '%0A'));
  console.log('window:', run('state'), 'exit code:', app?.exitCode);
  try { screenshot('error'); } catch {} }
finally { for (const h of helpers) h.kill(); app?.kill(); rmSync(settingsFile, { force: true }); }
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
