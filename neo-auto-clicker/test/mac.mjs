// Runs the real Mac app and counts the clicks another app gets.  node test/mac.mjs  (after ../mac/build.sh neo-auto-clicker)
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { kit, sleep, K } from '../../mac/test/kit.mjs';
const t = kit(join(dirname(fileURLToPath(import.meta.url)), '..'), 'Neo Auto Clicker', 'NeoAutoClicker');
const { check, run, shot } = t, running = () => t.has('running');
const set = (id, v) => t.js(`const e = document.querySelector('#${id}'); e.value = '${v}'; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('blur'))`);
const choose = (k, v) => t.js(`choose('${k}', ${JSON.stringify(v)})`);

t.main(async () => {
  await t.open(); check('window opens', t.win()?.w === 680 && t.win()?.h === 654, JSON.stringify(t.win())); shot('1-window');
  const w = t.win(), target = await t.cover(0, 60, 1600, 900), spot = [Math.round(w.x + 300), Math.round(w.y + 300)];
  let seen = 0; const fresh = () => { const got = target.got.slice(seen); seen = target.got.length; return got; };
  const over = () => run('mouse', ...spot);

  await set('ms', 1); await choose('button', 'right'); over();
  run('key', K.F6); await sleep(3000); check('F6 starts', await running()); shot('2-clicking'); run('key', K.F7); await sleep(500); check('F7 stops', !(await running()));
  let c = fresh(), shown = await t.ev('clicks'), rate = (c.length - 1) / ((c.at(-1)?.t - c[0]?.t) / 1000);
  check('right clicks arrive', c.length > 0 && c.every(k => k.b === 1 && k.n === 1), c.length); check('the counter matches', shown === c.length, `${shown} shown, ${c.length} received`);
  check('1 ms runs at about 1000 clicks a second', rate > 850 && rate < 1060, rate.toFixed(0) + '/s');

  await set('ms', 50); await choose('button', 'left'); over(); run('key', K.F6); await sleep(2030); run('key', K.F7); await sleep(300);
  c = fresh(); const gap = (c.at(-1)?.t - c[0]?.t) / (c.length - 1); check('50 ms stays exact', Math.abs(gap - 50) < 1, gap.toFixed(2) + ' ms between clicks');
  await set('ms', 700); await choose('repeat', 1); await set('times', 3); await choose('type', 'double'); over(); run('key', K.F6); await sleep(2600);
  c = fresh(); check('3 double clicks, then it stops itself', c.map(k => k.n).join() === '1,2,1,2,1,2' && !(await running()), c.map(k => k.n).join());
  await choose('type', 'single'); await choose('repeat', 0); await set('ms', 20);

  await t.js(`document.querySelector('#pick').click()`); await sleep(800); run('mouse', spot[0] + 70, spot[1] + 90); await sleep(300); shot('3-picking');
  check('window gets out of the way while picking', !t.win().on || t.win().w !== 680);
  run('mouse', spot[0] + 70, spot[1] + 90, 'click'); await sleep(900);
  check('picked spot is filled in', await t.ev(`settings.x + ',' + settings.y`) === `${spot[0] + 70},${spot[1] + 90}`, await t.ev(`settings.x + ',' + settings.y`)); check('the picking click presses nothing', fresh().length === 0);
  await t.click('#pick'); await sleep(700); run('key', K.ESC); await sleep(700); check('Esc cancels picking', t.windows().some(w => w.w === 680 && w.on) && !target.got[seen]);
  await choose('fixed', 0);

  await t.press('#start'); await sleep(500); check('Start button works and waits while over its own window', await running() && await t.ev('blocked && clicks === 0'), await t.ev('[blocked, clicks].join()'));
  run('mouse', 20, 500); await sleep(500); check('clicking begins once the mouse leaves', await t.ev('clicks') > 5); run('key', K.F7); await sleep(300);

  const at = t.win(); await t.js('window.scrollTo(0,0)'); run('drag', at.x + 200, at.y + 20, at.x + 230, at.y + 50); await sleep(400); check('title bar drags the window', t.win().x === at.x + 30 && t.win().y === at.y + 30, JSON.stringify(t.win()));
  await set('ms', 77); await t.click('#save'); await sleep(300); check('Save Settings confirms', await t.text('#save') === 'Saved');
  check('close button quits', await t.quit()); await t.open(); check('settings come back after a restart', await t.ev(`document.querySelector('#ms').value`) === '77'); await t.quit();
});
