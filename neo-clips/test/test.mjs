// Runs the real exe on Windows, records a window that flashes once a second, and measures the videos it saves.
//   node test/test.mjs picture  everything that works without a sound device
//   node test/test.mjs sound    only the sound, on a PC with a sound device
// (after build.ps1 and npm install playwright-core ffmpeg-static)
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import ffmpeg from 'ffmpeg-static';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), build = join(root, 'build'), shots = join(build, 'screenshots');
const exe = join(build, 'NEOClips.exe'), helper = join(build, 'test-helper.exe'), settingsFile = join(process.env.APPDATA, 'NEO Clips', 'settings.json');
const soundOnly = process.argv[2] === 'sound';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const run = (...args) => spawnSync(helper, args.map(String), { encoding: 'utf8' }).stdout.trim();
const ALT = 0x12, HALF = 0x31, MINUTE = 0x32, RECORD = 0x39;      // Alt+1, Alt+2 and Alt+9
const SCENE = { x: 780, y: 540, w: 200, h: 150 };
let failed = 0;
function check(name, ok, detail = '') { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `  (${detail})`}`); if (!ok) { failed++; console.log(`::error::${name} (${detail})`); } }
const near = (name, value, wanted, within) => check(name, Math.abs(value - wanted) <= within, `${value.toFixed(3)}, wanted ${wanted}`);
function screenshot(name) {
  execFileSync('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $s=[Windows.Forms.Screen]::PrimaryScreen.Bounds; $b=New-Object Drawing.Bitmap $s.Width,$s.Height; [Drawing.Graphics]::FromImage($b).CopyFromScreen(0,0,0,0,$b.Size); $b.Save('${join(shots, name + '.png')}'); $b.Save('${join(shots, name + '.jpg')}',[Drawing.Imaging.ImageFormat]::Jpeg)`]);
  // In CI the picture also goes into the log, for whoever can't download artifacts.
  if (process.env.CI) console.log(`JPG ${name} ${readFileSync(join(shots, name + '.jpg')).toString('base64')}`);
}

// ---------- measuring videos ----------
const ff = (args, encoding) => spawnSync(ffmpeg, ['-hide_banner', '-nostdin', ...args], { encoding, maxBuffer: 1 << 28 });
function facts(file) {
  const log = ff(['-i', file, '-f', 'null', '-'], 'utf8').stderr;
  const [, h, m, s] = log.match(/Duration: (\d+):(\d+):([\d.]+)/) || [0, 0, 0, 0], size = log.match(/Video: h264.*? (\d{3,4})x(\d{3,4})/) || [];
  return { seconds: h * 3600 + m * 60 + +s, frames: +(log.match(/frame=\s*(\d+)(?!.*frame=)/s) || [])[1], width: +size[1], height: +size[2], fps: +(log.match(/([\d.]+) fps/) || [])[1], audio: /Audio: aac/.test(log), errors: log.split('\n').filter(l => /error|invalid|corrupt|non.monoton/i.test(l)).slice(0, 3).join(' / ') };
}
// The colour of the middle of an area in every picture
function colours(file, { x, y, w, h }) {
  const raw = ff(['-v', 'error', '-i', file, '-vf', `crop=${w >> 1}:${h >> 1}:${x + (w >> 2)}:${y + (h >> 2)},scale=1:1:flags=area`, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']).stdout;
  return Array.from({ length: raw.length / 3 }, (_, i) => [...raw.subarray(i * 3, i * 3 + 3)]);
}
const flashes = (list, fps) => list.flatMap((c, i) => i && c[1] > 150 && list[i - 1][1] <= 150 ? [i / fps] : []);
function beeps(file) {
  const raw = ff(['-v', 'error', '-i', file, '-vn', '-ac', '1', '-ar', '48000', '-f', 'f32le', '-']).stdout, all = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)), out = [];
  for (let i = 0, quiet = 1e9; i < all.length; i++) if (Math.abs(all[i]) > .05) { if (quiet > 9600) out.push(i / 48000); quiet = 0; } else quiet++;
  return out;
}

mkdirSync(shots, { recursive: true }); rmSync(settingsFile, { force: true });
let scene, app, browser, page;
const startScene = () => { scene = spawn(helper, ['scene', SCENE.x, SCENE.y, SCENE.w, SCENE.h, soundOnly ? 1 : 0].map(String), { stdio: 'ignore' }); };
async function connect() {
  for (let i = 0; ; i++) {
    try { browser = await chromium.connectOverCDP('http://127.0.0.1:9333'); page = browser.contexts()[0]?.pages()[0]; if (page) break; await browser.close(); throw new Error('the window has no page yet'); }
    catch (e) { if (i > 40) throw e; await sleep(500); }
  }
  await page.waitForSelector('body.shown', { timeout: 20000 }); await sleep(700);
}
async function open(...args) { app = spawn(exe, args, { stdio: 'ignore' }); app.gone = new Promise(r => app.on('exit', r)); await connect(); }
const status = () => page.evaluate(() => status);
async function until(what, test, ms = 15000) { for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) if (await page.evaluate(test)) return true; console.log('gave up waiting:', what, JSON.stringify(await status())); return false; }
const clips = () => page.evaluate(() => clips);
async function newClip(before, ms = 20000) { for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) { const c = (await clips()).find(c => !before.has(c.name)); if (c) return c; } throw new Error('no new clip appeared'); }
const names = async () => new Set((await clips()).map(c => c.name));
const folder = () => page.evaluate(() => settings.folder || defaultFolder);
async function choose(id, text) { await page.click('#' + id); await page.locator('.menu:not(.out) li', { hasText: text }).first().click(); await sleep(250); }
async function setting(action) { await page.click('#gear'); await sleep(400); await action(); await page.click('#settings-close'); await sleep(400); }

try {
  startScene();
  await open();
  check('the pixel font is in use', await page.evaluate(() => document.fonts.load('16px "NEO Pixel 8"').then(f => f.length === 1 && f[0].status === 'loaded')));
  check('replay starts by itself', await until('running', () => status.state === 'running'), JSON.stringify(await status()));
  await setting(async () => { await choose('fps', '30'); if (!soundOnly) screenshot('2-settings'); });
  check('restarts at 30 fps', await until('30 fps', () => status.state === 'running' && status.fps === 30));

  if (soundOnly) {
    await until('9 seconds', () => status.buffered > 9, 30000);
    const before = await names(); run('key', HALF, ALT); const clip = await newClip(before), file = join(await folder(), clip.name), f = facts(file);
    check('the clip has sound', f.audio, f.errors);
    const seen = flashes(colours(file, SCENE), 30), heard = beeps(file); console.log('flashes', seen.map(v => v.toFixed(2)).join(' ')); console.log('beeps  ', heard.map(v => v.toFixed(2)).join(' '));
    check('every beep is there', heard.length >= 7, heard.length);
    const apart = heard.map(b => seen.reduce((best, s) => Math.abs(b - s) < Math.abs(best) ? b - s : best, 9)).sort((a, b) => a - b), middle = apart[apart.length >> 1];
    check('sound and picture are together', Math.abs(middle) < .12, `${(middle * 1000).toFixed(0)} ms apart`);
    check('and stay together', apart.at(-2) - apart[1] < .06, `${((apart.at(-2) - apart[1]) * 1000).toFixed(0)} ms spread`);
    check('the sound meter moves', await until('meter', () => status.systemPeak > .05, 4000));
    await page.click('#gear'); await sleep(300); await page.click('#system'); await page.click('#settings-close'); await sleep(6000);
    const quiet = await names(); run('key', HALF, ALT); const silent = join(await folder(), (await newClip(quiet)).name);
    const last = beeps(silent), end = facts(silent).seconds; check('switching PC sound off works', !last.some(b => b > end - 4), last.map(b => b.toFixed(1)).join(' '));
  } else {
    // A short clip, saved with the hotkey. A busy test machine can draw one flash late, so single gaps may vary, but the whole must add up.
    await until('6 seconds', () => status.buffered > 6, 30000);
    let before = await names(); run('key', HALF, ALT); let clip = await newClip(before); const dir = await folder(); let file = join(dir, clip.name), f = facts(file);
    console.log('encoder', JSON.stringify(await status())); console.log('first clip', JSON.stringify(f), clip.name);
    check('Alt+1 saves a clip that decodes without errors', f.frames > 150 && !f.errors, f.errors); check('the size of the screen', f.width === 1024 && f.height === 768, `${f.width}x${f.height}`);
    near('the list shows its real length', clip.ms / 1000, f.seconds, .05); near('every picture is there', f.frames, f.seconds * 30, 2);
    let list = colours(file, SCENE), seen = flashes(list, 30); const steps = seen.slice(1).map((v, i) => v - seen[i]);
    check('flashes are one second apart', steps.length >= 4 && steps.every(s => Math.abs(s - 1) < .25) && Math.abs(seen.at(-1) - seen[0] - steps.length) < .1, steps.map(s => s.toFixed(2)).join(' '));
    const base = list.find((c, i) => c[1] < 100 && list[i + 1]?.[1] < 100) || [0, 0, 0]; check('colours are right', Math.abs(base[0] - 180) < 9 && Math.abs(base[1] - 40) < 9 && Math.abs(base[2] - 90) < 9, base.join(', ') + ', wanted 180, 40, 90');
    await until('little picture', () => [...pictures.values()].every(c => c.drawn)); check('the clip gets a little picture', await page.evaluate(() => [...pictures.values()].every(c => c.drawn))); await sleep(2500); screenshot('1-main');

    // Recording, with a clip saved in the middle of it
    before = await names(); run('key', RECORD, ALT); await sleep(1500); check('Alt+9 starts recording', !!(await status()).recording); screenshot('3-recording'); await sleep(1500);
    run('key', MINUTE, ALT); const during = await newClip(before); check('a clip can be saved while recording', facts(join(dir, during.name)).seconds > 9, during.name);
    before = await names(); await sleep(2000); const shown = (await status()).recorded; run('key', RECORD, ALT); clip = await newClip(before); f = facts(join(dir, clip.name)); console.log('recording', JSON.stringify(f));
    check('Alt+9 stops and saves it', !f.errors && f.seconds > 5 && Math.abs(f.seconds - shown) < 1.5, `${f.seconds} s, window said ${shown}`); near('no pictures missing', f.frames, f.seconds * 30, 2);
    const corner = colours(join(dir, clip.name), { x: 860, y: 20, w: 150, h: 40 }); check('the corner message is not in the video', corner.every(c => c.every((v, i) => Math.abs(v - corner.at(-1)[i]) < 12)), `${corner[20]} and ${corner.at(-1)}`);

    // Exactly the length asked for once there is enough
    await until('34 seconds', () => status.buffered > 34, 45000); before = await names(); run('key', HALF, ALT); clip = await newClip(before); f = facts(join(dir, clip.name));
    near('"last 30 seconds" is 30 seconds', f.seconds, 30, .12); console.log('kept', JSON.stringify(await status()));
    before = await names(); await page.click('[data-seconds="60"]'); f = facts(join(dir, (await newClip(before)).name)); check('asking for more than there is gives what there is', f.seconds > 33 && f.seconds < 50, f.seconds);

    // Watching and trimming
    await page.evaluate(name => watch(clips.find(c => c.name === name)), clip.name); await sleep(2500);
    check('the clip plays in the app', await page.evaluate(() => video.currentTime > .3 && video.videoWidth === 1024 && !video.error), await page.evaluate(() => `${video.currentTime} ${video.error?.message}`)); near('and has the right length there', await page.evaluate(() => video.duration), 30, .12);
    screenshot('4-watching');
    await page.evaluate(() => { move('from', 5.5); move('to', 9.5); }); await sleep(400); screenshot('5-trimming'); before = await names(); await page.click('#trim'); const cut = await newClip(before); f = facts(join(dir, cut.name));
    near('trimmed to 4 seconds', f.seconds, 4, .06); check('trimmed copy is clean', !f.errors, f.errors);
    const whole = colours(join(dir, clip.name), SCENE), part = colours(join(dir, cut.name), SCENE); near('and starts at the right picture', flashes(part, 30)[0], flashes(whole, 30).find(t => t > 5.5) - 5.5, .05);
    await page.click('#copy'); await sleep(400); check('Copy puts the video on the clipboard', run('clipboard') === 'file');
    await page.fill('#title', 'My best goal: ever?'); await page.press('#title', 'Enter'); await sleep(1500); check('renaming', existsSync(join(dir, 'My best goal  ever.mp4')), readdirSync(dir).join(', '));
    await page.click('#delete'); await page.click('#delete'); await sleep(2000); check('deleting', !existsSync(join(dir, 'My best goal  ever.mp4')) && !(await page.evaluate(() => clips.some(c => c.name.startsWith('My best')))));

    // One window only, which then goes away and comes back
    await page.evaluate(() => send('sources')); await sleep(400); await choose('source', 'Flash scene'); check('switches to the window', await until('window', () => status.state === 'running' && status.width < 400), JSON.stringify(await status())); await until('3 seconds', () => status.buffered > 3);
    before = await names(); run('key', HALF, ALT); clip = await newClip(before); f = facts(join(dir, clip.name)); check('only the window is recorded', f.width === SCENE.w && f.height === SCENE.h, `${f.width}x${f.height}`);
    list = colours(join(dir, clip.name), { x: 0, y: 0, w: SCENE.w, h: SCENE.h }); check('its picture is right', flashes(list, 30).length >= 2 && list.every(c => c[0] > 150), list[40]?.join(', '));
    run('closescene'); check('waits when the window closes', await until('waiting', () => status.state === 'waiting', 8000)); startScene(); check('goes on when it opens again', await until('running again', () => status.state === 'running', 12000));
    await choose('source', 'Main screen'); await until('screen', () => status.state === 'running' && status.width === 1024);

    // Recording without the replay, and nothing at all when both are off
    await page.click('#replay'); check('switching off stops all work', await until('off', () => status.state === 'off')); await page.click('#record'); check('recording works without the replay', await until('recording', () => status.recorded > 3)); before = await names(); await page.click('#record');
    f = facts(join(dir, (await newClip(before)).name)); check('and is saved', f.seconds > 2.5 && !f.errors, f.seconds); check('then it stops again', await until('off again', () => status.state === 'off')); await page.click('#replay');

    // Closing hides it next to the clock, opening it again brings it back
    await page.click('#close'); await sleep(700); check('closing keeps it running', run('state') === 'hidden', run('state'));
    const second = spawn(exe, { stdio: 'ignore' }), code = await Promise.race([new Promise(r => second.on('exit', r)), sleep(6000).then(() => 'still open')]); await sleep(700); check('opening it again shows it', code === 0 && run('state') === 'shown', `${code} ${run('state')}`);

    // A crash in the middle of a recording
    await until('running', () => status.state === 'running'); before = await names(); const files = new Set(readdirSync(dir)); await page.click('#record'); await until('5 seconds', () => status.recorded > 5); app.kill('SIGKILL'); await app.gone; await sleep(1500);
    const cutOff = readdirSync(dir).find(n => !files.has(n)); f = facts(join(dir, cutOff)); check('a recording survives a crash', f.seconds > 3, JSON.stringify(f)); await open(); clip = (await clips()).find(c => c.name === cutOff); check('and is in the list', clip?.ms > 3000, clip?.ms);
    check('settings come back', await page.evaluate(() => settings.fps === 30 && settings.replay));
    await page.evaluate(() => send('quit')); check('Quit ends it', await Promise.race([app.gone.then(() => true), sleep(8000).then(() => false)])); await sleep(1500);
    app = spawn(exe, ['--tray'], { stdio: 'ignore' }); app.gone = new Promise(r => app.on('exit', r)); await connect(); check('starting with Windows stays hidden', run('state') === 'hidden', run('state')); check('and remembers from the start', await until('hidden replay', () => { send('replay', 1); return true; }));
    await sleep(6000); const count = readdirSync(dir).length; run('key', HALF, ALT); await sleep(2500); check('Alt+1 works while hidden', readdirSync(dir).length === count + 1);
  }
} catch (e) { failed++; console.log('::error::' + String(e?.stack || e).replaceAll('\n', '%0A')); console.log('window:', run('state'), 'exit code:', app?.exitCode); try { console.log(JSON.stringify(await status())); } catch {} try { screenshot('error'); } catch {} }
finally { scene?.kill(); app?.kill(); }
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
