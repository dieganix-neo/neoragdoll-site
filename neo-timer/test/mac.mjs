// Runs the real Mac app and uses it like a person would.  node test/mac.mjs  (after ../mac/build.sh neo-timer)
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { kit, sleep, K } from '../../mac/test/kit.mjs';
const t = kit(join(dirname(fileURLToPath(import.meta.url)), '..'), 'NEO Timer', 'NeoTimer');
const { check, run, shot } = t, time = () => t.text('#time'), elapsed = () => t.ev('now(shown())'), size = () => `${t.win()?.w}x${t.win()?.h}`;

t.main(async () => {
  await t.open(); check('window opens', size() === '320x274', JSON.stringify(t.win()));
  check('the pixel font is in use', await t.js(`const f = await document.fonts.load('16px "NEO Pixel 8"'); return f.length === 1 && f[0].status === 'loaded'`));
  check('the whole page fits its window', await t.ev(`document.querySelector('.buttons').getBoundingClientRect().bottom <= innerHeight - 12 && innerWidth === 320`)); shot('1-ready');

  run('key', K.F9); await sleep(300); const from = Date.now(), first = await elapsed(); await sleep(3000); const counted = await elapsed() - first, real = Date.now() - from;
  check('F9 starts the stopwatch and it keeps time', await t.has('running') && Math.abs(counted - real) < 80, `${Math.round(counted)} ms counted in ${real} ms`);
  run('key', K.F9); await sleep(200); check('F9 pauses it', await t.has('paused')); run('key', K.F10); await sleep(200); check('F10 resets it', await time() === '00:00.0', await time());

  await t.click('#tab1'); check('countdown starts at 5 minutes', await time() === '05:00', await time());
  await t.press('#time'); for (const k of [20]) run('key', k); await sleep(200); run('key', 36); await sleep(300); check('typing sets the time', await time() === '00:03', await time());
  const c = await t.cover(); check('stays on top of the window in front', run('at', t.win().x + 100, t.win().y + 100) === 'app' && run('front') === 'other', run('front'));
  run('key', K.F9); await sleep(600); check('F9 works while another app has the keyboard', await t.has('running') && run('front') === 'other'); shot('2-over-another-app');
  check('a 3 second countdown ends', await t.until('done', `document.body.classList.contains('done')`, 4000) && await time() === '00:00'); run('key', K.F10); await sleep(200);

  await t.click('#shrink'); await sleep(500); const small = t.win(); check('mini size', size() === '208x64', size()); shot('3-mini');
  run('drag', small.x + 40, small.y + 30, small.x - 160, small.y + 180); await sleep(500);
  const at = t.win(); check('drag the mini timer anywhere', at.x === small.x - 200 && at.y === small.y + 150, JSON.stringify([small, at]));
  await t.js(`document.querySelector('#min').click()`); await sleep(1200); check('minimise', !t.win().on, JSON.stringify(t.win()));
  run('key', K.F9); await sleep(4200); check('comes back when the countdown ends', t.win().on && run('front') === 'other'); run('key', K.F10);
  c.kill(); check('close button quits', await t.quit());

  await t.open(); check('size and place come back', t.win().x === at.x && t.win().y === at.y && size() === '208x64', JSON.stringify(t.win()));
  await t.click('#grow'); await sleep(400); await t.click('#gear'); await sleep(500); shot('4-settings');
  await t.press('#key0'); run('key', K.F8, 'alt'); await sleep(300); check('a new hotkey is shown the Mac way', await t.text('#key0') === 'Option+F8', await t.text('#key0'));
  run('key', K.F8, 'alt'); await sleep(300); check('the new hotkey works', await t.has('running')); run('key', K.F10); await sleep(200);
  await t.click('#top'); await sleep(200); check('Always on top can be switched off', t.win().layer === 0 && JSON.parse(readFileSync(t.settings, 'utf8')).top === false);
  await t.quit();
});
