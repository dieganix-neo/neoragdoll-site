// CPS test: how many times you can tap or click in 1, 5, 10, 30 or 60 seconds.
import { TIMES, cps, slices, peak } from '/speed-rules.js?v=20261226033656';
import { speedTool, make, button, chip, read, write, headline, stats, barChart } from '/speed-tests.js?v=20261226033656';

const KEY = 'neo-cps';
const dialog = document.getElementById('cps-dialog');
const saved = read(KEY, { time: 5, best: {}, bestAt: 0, bestCps: 0 });
if (!TIMES.includes(saved.time)) saved.time = 5;
const tool = speedTool({ dialog, opener: document.getElementById('cps-open'), unit: 'CPS', scoreName: 'Speed', boards: TIMES.map(t => ({ id: `cps-${t}`, label: `${t}s` })), press, opened: reset, left: stop });

const modes = make('div', 'sp-chips'), best = make('span', 'sp-best');
modes.setAttribute('aria-label', 'Length of the test');
tool.bar.prepend(modes, best);
const line = make('i', 'sp-time'), big = make('p', 'sp-huge'), small = make('p', 'sp-say'), live = make('div', 'sp-live');
const figure = name => { const box = make('div'), n = make('b', '', '0'); box.append(n, make('span', '', name)); live.append(box); return n; };
const speed = figure('CPS'), left = figure('seconds left');
tool.stage.append(line, big, small, live);
// A burst of pixels under each tap. A few are reused, so 20 taps a second cost nothing.
const pops = Array.from({ length: 16 }, () => tool.stage.appendChild(make('i', 'sp-pop')));
let popped = 0;
const still = matchMedia('(prefers-reduced-motion: reduce)');

let state, clicks = [], began = 0, frame = 0, timer = 0;
function set(next) { state = dialog.dataset.state = next; }
function stop() { cancelAnimationFrame(frame); clearTimeout(timer); }
function reset() {
  stop();
  clicks = [];
  set('ready');
  big.textContent = 'Tap here';
  small.textContent = 'as fast as you can. The clock starts on your first tap.';
  line.style.transform = '';
  modes.replaceChildren(...TIMES.map(t => chip(`${t}s`, t === saved.time, () => { saved.time = t; write(KEY, saved); reset(); })));
  best.textContent = saved.best[saved.time] ? `Best: ${saved.best[saved.time]} CPS` : '';
  tool.setBoard(`cps-${saved.time}`);
}

function press(at, x, y) {
  if (state === 'done') return;
  if (state === 'ready') {
    set('run');
    began = at;
    small.textContent = 'taps';
    tool.start(`cps-${saved.time}`);
    timer = setTimeout(end, saved.time * 1000);
    frame = requestAnimationFrame(tick);
  }
  const ms = Math.round(at - began);
  if (ms >= saved.time * 1000) return;
  clicks.push(Math.max(ms, clicks.at(-1) || 0));
  big.textContent = clicks.length;
  if (still.matches) return;
  const r = tool.stage.getBoundingClientRect(), pop = pops[popped++ % pops.length];
  pop.style.left = `${x - r.left}px`; pop.style.top = `${y - r.top}px`;
  pop.getAnimations().forEach(a => a.cancel());
  pop.animate([{ opacity: 1, transform: 'scale(.4)' }, { opacity: 0, transform: 'scale(2.4)' }], { duration: 380, easing: 'ease-out' });
}
function tick() {
  const now = Math.min(performance.now() - began, saved.time * 1000), recent = clicks.filter(c => c > now - 1000).length;
  speed.textContent = (recent / Math.min(1, Math.max(.3, now / 1000))).toFixed(1);
  left.textContent = (saved.time - now / 1000).toFixed(1);
  line.style.transform = `scaleX(${1 - now / 1000 / saved.time})`;
  if (state === 'run') frame = requestAnimationFrame(tick);
}
function end() {
  stop();
  set('done');
  tick();
  small.textContent = 'Time!';
  timer = setTimeout(finish, 1100);   // long enough for hands to stop before there are buttons to hit
}
// Clocks run slowly in a hidden tab, so that test is thrown away.
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'run') reset(); });

const animal = n => n < 4 ? 'Relaxed as a sloth' : n < 6 ? 'Steady as a tortoise' : n < 8 ? 'Quick as a rabbit' : n < 11 ? 'Fast as a cheetah' : 'Hummingbird speed';
function finish() {
  const secs = saved.time, score = cps(clicks.length, secs), fresh = score > (saved.best[secs] || 0);
  if (fresh) { saved.best[secs] = saved.bestCps = score; saved.bestAt = Date.now(); write(KEY, saved); }   // the Tools page card shows these
  const list = slices(clicks, secs), tidy = n => String(Math.round(n * 10) / 10);
  const row = [['Taps', clicks.length], ['Time', `${secs}s`], [`Best in ${secs}s`, `${saved.best[secs]} CPS`]];
  if (secs > 1) row.splice(2, 0, ['Best second', `${peak(clicks)} taps`]);
  tool.results.replaceChildren(
    headline(score.toFixed(1), 'CPS', animal(score), fresh),
    barChart({ title: 'Taps per second during the test', mean: clicks.length / secs, meanText: `Dashed line: your average, ${score} CPS`, bars: list.map(s => ({ label: `${tidy(s.to)}s`, value: s.value, tip: `${tidy(s.from)} to ${tidy(s.to)}s: ${tidy(s.value)} CPS` })) }),
    stats(row),
    tool.saveForm(`cps-${secs}`, [...clicks]),
    button('Go again', 'fill sp-again', () => tool.show('play')));
  tool.show('results');
}
