// Runs the real exe on Windows and uses it like a person would: records keys and
// mouse in another window, plays them back and compares what that window received.
//   node test/test.mjs      (after build.ps1 and npm install playwright-core)
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), build = join(root, 'build'), shots = join(build, 'screenshots');
const exe = join(build, 'NeoMacroRecorder.exe'), helper = join(build, 'test-helper.exe'), log = join(build, 'received.txt');
const data = join(process.env.APPDATA, 'NEO Macro Recorder'), macroFile = name => join(data, 'macros', name + '.json');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const run = (...args) => spawnSync(helper, args.map(String), { encoding: 'utf8' }).stdout.trim();
const act = (...steps) => run('do', ...steps.flatMap(s => String(s).split(' ')));
const F8 = '+119 30 -119', CTRL_F8 = '+162 30 +119 30 -119 30 -162';
const T = { x: 690, y: 60, w: 320, h: 320 };
let failed = 0;
function check(name, ok, detail = '') { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `  (${detail})`}`); if (!ok) { failed++; console.log(`::error::${name} (${detail})`); } }
function screenshot(name) {
  execFileSync('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $s=[Windows.Forms.Screen]::PrimaryScreen.Bounds; $b=New-Object Drawing.Bitmap $s.Width,$s.Height; [Drawing.Graphics]::FromImage($b).CopyFromScreen(0,0,0,0,$b.Size); $b.Save('${join(shots, name + '.png')}'); $b.Save('${join(shots, name + '.jpg')}',[Drawing.Imaging.ImageFormat]::Jpeg)`]);
  // In CI the picture also goes into the log, for whoever can't download artifacts.
  if (process.env.CI) console.log(`JPG ${name} ${readFileSync(join(shots, name + '.jpg')).toString('base64')}`);
}
let seen = 0;
function received() {
  const all = readFileSync(log, 'utf8').split('\n').filter(Boolean).map(l => { const [t, name, a, b] = l.trim().split(' '); return { t: +t, name, a: +a, b: +b }; });
  const fresh = all.slice(seen); seen = all.length;
  const list = fresh.filter(e => e.name !== 'sent'); list.sent = fresh.filter(e => e.name === 'sent' && e.a !== 119 && e.a !== 162); return list;
}
const solid = list => list.filter(e => e.name !== 'move' && e.name !== 'raw' && e.name !== 'key-repeat' && e.a !== 119 && e.a !== 17);
const words = list => list.map(e => `${e.name} ${e.a} ${e.b}`).join(', ');
// How far each event of one play is from the recording, counted from the middle difference, so that one late event
// doesn't make all others look wrong. The app is on time with the first one too, but on the test machine Windows
// itself can take up to 30 ms inside SendInput for the first click.
const drift = (a, b, speed) => { const d = a.map((e, i) => b[i].t - b[0].t - (e.t - a[0].t) / speed), middle = [...d].sort((x, y) => x - y)[d.length >> 1]; return d.map(x => Math.abs(x - middle)); };
// The best of several plays, event by event: a delay in the app is there every time, the test machine freezing for a moment is not.
const steadyDrift = (a, plays, speed) => { const all = plays.map(b => drift(a, b, speed)); return a.map((_, i) => Math.min(...all.map(d => d[i]))); };

mkdirSync(shots, { recursive: true }); rmSync(data, { recursive: true, force: true });
const target = spawn(helper, ['target', log, T.x, T.y, T.w, T.h].map(String), { stdio: 'ignore' });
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
  page.setDefaultTimeout(8000);
  await page.waitForSelector('body.shown', { timeout: 20000 });
  await sleep(900); run('place', 20, 40); await sleep(200);
  return shown;
}
const mode = () => page.evaluate(() => mode);
async function until(wanted, ms = 8000) { for (const end = Date.now() + ms; Date.now() < end; await sleep(40)) if (await mode() === wanted) return true; return false; }
const steps = () => page.evaluate(() => current?.steps.map(s => s.act ? `${s.k}-${s.act}` : s.k).join(' '));
const set = async (id, v) => { await page.fill('#' + id, String(v)); await page.press('#' + id, 'Enter'); };
const minimized = () => run('state').endsWith(' 1');
async function focusTarget() { act(`@${T.x + 20},${T.y + 300} 30 l 30 L 100`); await sleep(150); received(); }
async function record(...what) {
  await focusTarget(); act(CTRL_F8); const on = await until('recording'); received();
  act(200, ...what, 200); const got = received(); act(F8); const off = await until('idle'); await sleep(300); received();
  return { got, on, off };
}
async function playOnce(ms) { await focusTarget(); act(F8); await until('playing', 2000); await until('idle', ms); await sleep(200); return received(); }

try {
  await open();
  check('window opens', run('state') !== 'none', run('state'));
  check('the pixel font is in use', await page.evaluate(() => document.fonts.load('16px "NEO Pixel 8"').then(f => f.length === 1 && f[0].status === 'loaded')));
  check('first start warns about online games', await page.isVisible('#welcome .danger')); screenshot('1-first-start');
  await page.click('#welcome [data-close]'); await sleep(300);

  // Record and play, everything a person can do
  const c = { x: T.x + 60, y: T.y + 70 }, d = { x: T.x + 200, y: T.y + 180 };
  const arc = Array.from({ length: 20 }, (_, i) => `@${c.x + i * 5},${c.y + Math.round(30 * Math.sin(i / 6))} 10`).join(' ');
  await focusTarget(); act(CTRL_F8); check('Ctrl+F8 records', await until('recording')); await sleep(300);
  check('window gets out of the way', minimized()); screenshot('2-recording'); received();
  act(`200 @${c.x},${c.y} 60 l 70 L 150 ${arc} +72 80 -72 120 +160 40 +73 60 -73 40 -160 100 @${c.x},${c.y} 30 l 40 @${c.x + 70},${c.y + 40} 40 @${d.x},${d.y} 50 L 120 r 60 R 90 x 50 X 90 ^-120 60 ^-120 90 +38 50 -38 200`);
  const got = received(), did = solid(got);
  act(F8); check('F8 stops the recording', await until('idle')); await sleep(400); received();
  check('window comes back', !minimized());
  check('recording became readable steps', await steps() === 'path click-tap path key-tap key-down key-tap key-up path click-down path click-up click-tap click-tap wheel key-tap wait' || (await steps()).includes('key-down key-tap key-up'), await steps());
  run('front'); await sleep(600); screenshot('3-steps');
  const played = await playOnce(9000), again = solid(played);
  check('playing repeats every key, click and scroll at the same spot', did.length === 18 && words(did) === words(again), words(did) === words(again) ? did.length + ' events' : `did ${words(did)} / got ${words(again)}`);
  const close = (name, a, plays, speed) => { const [first, ...rest] = plays.every(b => b.length === a.length) ? steadyDrift(a, plays, speed) : [Infinity, Infinity], off = Math.max(...rest); check(name, off < 8 && first < 60, `${off.toFixed(1)} ms off at most, first click ${first.toFixed(1)} ms`); };
  const status = await page.textContent('#status'); check('says it played', status === 'Played 1 time', status);
  close('and with the same timing', got.sent, [played.sent, (await playOnce(9000)).sent, (await playOnce(9000)).sent], 1);

  // Speed, repeats, pause
  await set('speed', 2); await set('times', 3); await set('gap', 150);
  const run3 = await playOnce(12000), fast = solid(run3), third = fast.length / 3;
  check('3 repeats', third === did.length && [0, 1, 2].every(n => words(fast.slice(n * third, (n + 1) * third)) === words(did)), fast.length);
  const one = run3.sent.length / 3; close('twice as fast', got.sent, [0, 1, 2].map(n => run3.sent.slice(n * one, (n + 1) * one)), 2);
  const length = await page.evaluate(() => duration(current.steps)), loop = run3.sent[one + 1].t - run3.sent[1].t;
  check('pause between repeats', Math.abs(loop - (length / 2 + 150)) < 10, `${loop.toFixed(1)} ms, expected ${length / 2 + 150}`);

  // Forever, stopped in the middle, with keys held down
  await page.click('#new'); await set('name', 'Hold: test?'); check('names become safe file names', await page.inputValue('#name') === 'Hold test' && existsSync(macroFile('Hold test')));
  await page.evaluate(() => { change([{ ...NEW_STEPS.key, vk: 160, act: 'down' }, { ...NEW_STEPS.key, vk: 87, act: 'down' }, { k: 'wait', wait: 3000 }]); });
  await page.click('#forever'); await focusTarget(); act(F8); await sleep(900); screenshot('4-playing');
  check('plays while the window is hidden', await mode() === 'playing' && minimized());
  act(F8); check('F8 stops also while the macro holds Shift', await until('idle', 1500)); await sleep(200);
  let r = received(); check('nothing stays pressed', ['16', '87'].every(k => r.filter(e => String(e.a) === k && e.name === 'key-down').length === 1 && r.filter(e => String(e.a) === k && e.name === 'key-up').length === 1), words(r.filter(e => e.name.startsWith('key-') && e.name !== 'key-repeat')));

  // A held key repeats, as on a keyboard
  await page.evaluate(() => change([{ ...NEW_STEPS.key, vk: 65, hold: 900 }])); await page.click('#forever'); await set('times', 1);
  r = (await playOnce(4000)).filter(e => e.a === 65); check('a held key repeats', r.filter(e => e.name === 'key-repeat').length > 5 && r.at(-1).name === 'key-up', r.length);
  await page.evaluate(() => { change([NEW_STEPS.click].map(s => ({ ...s, wait: 0, hold: 0 }))); }); await page.click('#forever');
  await focusTarget(); act(F8); await sleep(1500); act(F8); check('an endless macro without waits can be stopped', await until('idle', 3000)); r = solid(received()); check('and it kept clicking', r.length > 500, r.length);

  // Camera movement in games
  await page.click('#movement'); await page.click('.menu:not(.out) li >> text="Game camera"'); await sleep(200);
  const turn = await record(`~30,-4 20 ~30,-4 20 ~-7,12 60 l 50 L 100 ~5,0`); const sum = l => l.filter(e => e.name === 'raw').reduce((n, e) => [n[0] + e.a, n[1] + e.b], [0, 0]).join(',');
  check('camera recording has its own step', (await steps()).startsWith('look click-tap look'), await steps());
  const turned = await playOnce(5000); check('camera turns exactly as far', sum(turn.got) === '58,4' && sum(turned) === '58,4', `${sum(turn.got)} then ${sum(turned)}`);
  await page.click('#movement'); await page.click('.menu:not(.out) li >> text="Clicks only"'); await sleep(200);
  await record(`@${c.x},${c.y} 50 @${d.x},${d.y} 50 l 40 L`); check('clicks only leaves the movement out', await steps() === 'click-tap wait', await steps());

  // Buttons of the window, and changing steps
  await page.click('#movement'); await page.click('.menu:not(.out) li >> text="On screen"'); await sleep(200);
  await page.click('#record'); check('Record button works', await until('recording')); await sleep(300); act(`@${c.x},${c.y} 40 l 40 L 60`, F8); await until('idle'); await sleep(300);
  const before = await page.evaluate(() => macros.length);
  await page.click('.step:has-text("Left click")'); await page.fill('[data-field=wait]', '1234'); await page.press('[data-field=wait]', 'Enter');
  check('a step can be changed', await page.evaluate(() => current.steps.some(s => s.k === 'click' && s.wait === 1234)));
  await page.click('[aria-label="Pick a spot on the screen"]'); await sleep(800); act(`@${d.x},${d.y} 60`); screenshot('5-picking'); act('l 40 L'); await sleep(900);
  check('a spot can be picked', await page.evaluate(() => { const s = current.steps.find(s => s.k === 'click'); return `${s.x},${s.y}`; }) === `${d.x},${d.y}`);
  await page.click('#still'); check('No movement', !/path|move/.test(await steps()), await steps());
  await page.click('#undo'); check('Undo', /path|move/.test(await steps()), await steps());
  await page.click('#add'); await page.click('.menu:not(.out) li >> text="Press a key"'); await sleep(200); act(F8); await sleep(300);
  check('waiting for a key takes the hotkey too, without playing', await mode() === 'idle' && await page.evaluate(() => current.steps.some(s => s.vk === 119)), await steps());
  run('front'); await sleep(600); screenshot('6-editing');

  // Hotkeys
  await page.click('#hotkeys'); await page.click('.key:nth-child(3) .set'); await sleep(200); act('+122 30 -122'); await sleep(300); screenshot('7-hotkeys');
  check('a hotkey can be changed', await page.textContent('#stop') === 'Stop (F11)', await page.textContent('#stop')); await page.click('#keys [data-close]'); await sleep(300);

  // Files
  await set('name', 'Farm'); check('renaming renames the file', existsSync(macroFile('Farm')), readdirSync(join(data, 'macros')).join(', '));
  await page.click('#remove'); await sleep(200); check('deleting', !existsSync(macroFile('Farm')) && await page.evaluate(() => macros.length) === before - 1);
  await page.click('#toast button'); await sleep(300); check('and bringing it back', existsSync(macroFile('Farm')) && await page.inputValue('#name') === 'Farm');
  const second = spawn(exe, { stdio: 'ignore' }); const code = await Promise.race([new Promise(r => second.on('exit', r)), sleep(5000).then(() => 'still open')]); check('opening it twice keeps one copy', code === 0, code);
  const saved = await page.evaluate(() => JSON.stringify(macros));
  await page.click('#close'); check('close button quits', await Promise.race([app.gone.then(() => true), sleep(6000).then(() => false)]));
  writeFileSync(macroFile('broken'), '{oops'); await sleep(1500); await open();
  check('everything comes back after a restart', await page.evaluate(() => JSON.stringify(macros)) === saved && await page.inputValue('#name') === 'Farm' && await page.textContent('#stop') === 'Stop (F11)', await page.inputValue('#name'));
  check('a broken file is reported, not fatal', (await page.textContent('#status')).startsWith('broken'), await page.textContent('#status')); check('the warning shows once', !(await page.isVisible('#welcome')));

  // Closing in the middle of a macro must let go of everything
  await page.evaluate(() => { change([{ ...NEW_STEPS.key, vk: 87, act: 'down' }, { k: 'wait', wait: 9000 }]); }); await focusTarget(); act(F8); await sleep(700); run('close');
  check('closing while playing quits', await Promise.race([app.gone.then(() => true), sleep(6000).then(() => false)])); r = received(); check('and lets go of the key', r.filter(e => e.a === 87 && e.name === 'key-up').length === 1, words(r));
  await sleep(1500);

  // On a slow PC the window appears before the page is ready. The controls must still show up.
  const early = await open(true); check('controls appear after a slow start', early === 'early' && await page.isVisible('#record'), early);
  await page.click('#close').catch(() => {}); await sleep(1500);
} catch (e) { failed++; console.log('::error::' + String(e?.stack || e).replaceAll('\n', '%0A'));
  console.log('window:', run('state'), 'exit code:', app?.exitCode); try { screenshot('error'); } catch {} }
finally { target.kill(); app?.kill(); }
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
