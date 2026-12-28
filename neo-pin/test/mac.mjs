// Runs the real Mac app and uses it like a person would.  node test/mac.mjs  (after ../mac/build.sh neo-pin)
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { kit, sleep, K } from '../../mac/test/kit.mjs';
const t = kit(join(dirname(fileURLToPath(import.meta.url)), '..'), 'NEO Pin', 'NeoPin');
const { check, run, shot } = t;
const names = () => t.ev(`[...document.querySelectorAll('.row b')].map(b => b.textContent)`), said = () => t.text('#say');
const signs = layer => t.windows().filter(w => w.on && w.layer === layer), pictures = () => signs(3), badges = () => signs(4);
const page = () => t.windows().find(w => w.w === 264);
const spot = async s => { const w = page(), r = await t.ev(`(r => [r.x + r.width / 2, r.y + r.height / 2])(document.querySelector(${JSON.stringify(s)}).getBoundingClientRect())`); return [Math.round(w.x + r[0]), Math.round(w.y + r[1])]; };
const press = async s => { run('mouse', ...await spot(s), 'click'); await sleep(300); };
const red = (x, y) => { const [r, g] = run('pixel', x, y).split(' ').map(Number); return r > 110 && g < 90; };
const BOTH = [450, 300];                         // a spot where One and Two overlap

t.main(async () => {
  await t.open(); const w = page(); check('window opens, and it is tiny', w && w.h < 170, JSON.stringify(t.windows()));
  check('the pixel font is in use', await t.js(`const f = await document.fonts.load('16px "NEO Pixel 8"'); return f.length === 1 && f[0].status === 'loaded'`));
  run('drag', w.x + 60, w.y + 12, 810, 552); await sleep(500); check('the window can be moved', page().x === w.x + 750 - w.x && Math.abs(page().y - 540) < 3, JSON.stringify(page()));
  const one = await t.cover(200, 100, 380, 300, 'One | first', 'red'), two = await t.cover(400, 200, 380, 300, 'Two'); shot('1-ready');
  check('before pinning, the window in front is on top', !red(...BOTH), run('pixel', ...BOTH));

  // Drag the pin onto One, on the part that shows
  run('drag', ...await spot('#pin'), 260, 250); await sleep(1500); shot('2-pinned');
  check('dragging the pin onto a window pins it, odd title and all', (await names()).join() === 'One | first', (await names()).join() + ' / ' + await said());
  check('the covered window is shown on top', pictures().length === 1 && red(...BOTH), JSON.stringify([pictures(), run('pixel', ...BOTH)]));
  check('exactly over the window', pictures()[0]?.x === 200 && pictures()[0]?.w === 380, JSON.stringify(pictures()));
  const [b] = badges(); check('a small pin sits on it', b && b.x > 400 && b.x < 580, JSON.stringify(b));
  await one.say('move 260 130'); check('the picture and the small pin move along with it', pictures()[0]?.x === 260 && badges()[0]?.x === b.x + 60, JSON.stringify([pictures(), badges()])); await one.say('move 200 72');

  // Click the picture: the window itself comes to the front, and the picture is not needed any more
  run('mouse', ...BOTH, 'click'); await sleep(1500); check('clicking the picture brings the window itself to the front', pictures().length === 0 && red(...BOTH), JSON.stringify(pictures())); shot('3-in-front');
  one.got.length = 0; run('mouse', ...BOTH, 'click'); await sleep(300); check('and then clicks go to the window', one.got.length === 1, one.got.length);
  await two.say('front'); await sleep(400); check('covered again, shown again', pictures().length === 1 && red(...BOTH));
  await one.say('min'); await sleep(1200); check('nothing is shown while it is minimized', !pictures().length && !badges().length, JSON.stringify(t.windows())); await one.say('back'); await two.say('front'); await sleep(900);
  check('and it comes back', pictures().length === 1 && badges().length === 1, JSON.stringify(t.windows()));

  const [fx, fy] = await spot('.fade'); run('mouse', fx, fy, 'click'); await sleep(400); const mixed = run('pixel', ...BOTH);
  check('the slider makes it see-through', !red(...BOTH) || +mixed.split(' ')[0] < 135, mixed); shot('4-see-through'); run('drag', fx, fy, fx + 200, fy); await sleep(300); check('and solid again', red(...BOTH), run('pixel', ...BOTH));

  // Click the pin, then click a window
  await two.say('front'); two.got.length = 0; await press('#pin'); await sleep(300); check('clicking the pin picks it up', await t.has('carrying')); run('mouse', 700, 450); await sleep(300); shot('5-carrying');
  run('mouse', 700, 450, 'click'); await sleep(900); check('and the next click pins that window', (await names()).length === 2, (await names()).join()); check('that click presses nothing in it', two.got.length === 0, two.got.length);
  await press('#pin'); run('key', K.ESC); await sleep(300); check('Esc puts the pin down', !(await t.has('carrying')) && (await names()).length === 2);
  await press('#pin'); run('mouse', 700, 450, 'click'); await sleep(300); check('a pinned window is not pinned twice', (await names()).length === 2 && await said() === 'Already pinned', await said());

  // Another app in full screen, a game for one
  const game = await t.cover(100, 100, 400, 300, 'Game', 'green', 'full'); await sleep(3000); shot('6-over-full-screen');
  check('pinned windows show over a full screen app', pictures().length >= 1 && run('at', 260, 250) === 'app' && red(260, 250), JSON.stringify([pictures(), run('pixel', 260, 250)]));
  game.kill(); await sleep(2500);

  // Unpinning: the list, the small pin and the hotkey
  await t.js(`[...document.querySelectorAll('.row')].find(r => r.textContent.includes('Two')).querySelector('button').click()`); await sleep(400); check('the x unpins', (await names()).join() === 'One | first', (await names()).join());
  await two.say('front'); await sleep(500); const small = badges()[0]; run('mouse', small.x + small.w / 2, small.y + 8, 'click'); await sleep(500); check('clicking the small pin unpins', !(await names()).length && !pictures().length && !badges().length && !red(...BOTH), JSON.stringify(t.windows()));
  await two.say('front'); run('key', K.P, 'ctrl,alt'); await sleep(900); check('Control+Option+P pins the window you are in', (await names()).join() === 'Two', (await names()).join());
  await one.say('front'); await sleep(500); check('and it stays on top', !red(...BOTH) && pictures().length === 1, run('pixel', ...BOTH)); await two.say('front'); run('key', K.P, 'ctrl,alt'); await sleep(500); check('and unpins it', !(await names()).length);
  await press('#key'); run('key', K.N, 'ctrl,shift'); await sleep(400); check('the hotkey can be changed, and is shown the Mac way', await t.text('#key') === 'Control+Shift+N', await t.text('#key'));
  await two.say('front'); run('key', K.N, 'ctrl,shift'); await sleep(900); check('the new one works', (await names()).length === 1);
  two.kill(); await sleep(900); check('a closed window leaves the list', !(await names()).length && !badges().length);
  check('close button quits', await t.quit()); await t.open(); check('the hotkey is remembered', await t.text('#key') === 'Control+Shift+N'); await t.quit();
});
