// Reaction time test: the whole screen turns from red to green, five times, and the average counts.
import { ROUNDS, TOO_SOON, TOO_SLOW, WAIT, average } from '/speed-rules.js?v=20261226032141';
import { speedTool, make, button, read, write, headline, stats, barChart } from '/speed-tests.js?v=20261226032141';

const KEY = 'neo-reaction';
const dialog = document.getElementById('reaction-dialog');
const saved = read(KEY, { best: 0, fastest: 0, bestAt: 0 });
const tool = speedTool({ dialog, opener: document.getElementById('reaction-open'), unit: 'ms', scoreName: 'Average', boards: [{ id: 'reaction', label: '' }], press, opened: reset, left: stop });

const best = make('span', 'sp-best'), dots = make('div', 'sp-dots'), big = make('p', 'sp-huge'), small = make('p', 'sp-say');
tool.bar.prepend(best);
for (let i = 0; i < ROUNDS; i++) dots.append(make('i'));
tool.stage.append(dots, big, small);
tool.stage.setAttribute('aria-live', 'assertive');

// ready: nothing yet. wait: red. go: green. shown: a time is on screen. early, slow: that round again. done: all five are in.
let state, rounds = [], green = 0, timer = 0, frame = 0, changed = 0;
function set(next, title, say) {
  state = dialog.dataset.state = next;
  changed = performance.now();
  big.textContent = title; small.textContent = say;
  [...dots.children].forEach((d, i) => { d.className = i < rounds.length ? 'on' : i === rounds.length && next !== 'done' ? 'now' : ''; });
}
function stop() { clearTimeout(timer); cancelAnimationFrame(frame); }
function reset() {
  stop();
  rounds = [];
  best.textContent = saved.best ? `Best average: ${saved.best} ms` : '';
  set('ready', 'Reaction time', `When the screen turns green, tap as fast as you can. ${ROUNDS} rounds. Tap to start.`);
}

function wait() {
  if (!rounds.length) tool.start('reaction');
  set('wait', 'Wait...', 'Tap when it turns green');
  timer = setTimeout(() => {
    // The clock starts with the frame after the change, which is when green reaches the screen.
    frame = requestAnimationFrame(() => {
      set('go', 'Tap!', '');
      // If the device is too busy to draw that next frame, don't let it eat into someone's time.
      const turned = green = performance.now();
      frame = requestAnimationFrame(at => { green = Math.max(turned, Math.min(at, turned + 40)); });
      timer = setTimeout(() => set('slow', 'Still there?', 'Tap to try that round again'), TOO_SLOW);
    });
  }, WAIT[0] + Math.random() * (WAIT[1] - WAIT[0]));
}
function press(at) {
  if (state === 'done') return;
  if (state === 'wait' || state === 'go') {
    stop();
    const ms = Math.round(at - green);
    if (state === 'wait' || ms < TOO_SOON) set('early', 'Too soon!', 'Wait for green. Tap to try that round again.');
    else if (ms > TOO_SLOW) set('slow', 'Still there?', 'Tap to try that round again');
    else {
      rounds.push(ms);
      const last = rounds.length === ROUNDS;
      set(last ? 'done' : 'shown', `${ms} ms`, last ? '' : `Round ${rounds.length} of ${ROUNDS}. Tap for the next one.`);
      if (last) timer = setTimeout(finish, 900);
    }
  } else if (performance.now() - changed > 300) wait();   // a second finger landing late is not a new tap
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden || !['wait', 'go'].includes(state)) return;
  stop();
  set('slow', 'Paused', 'Tap to try that round again');
});

const animal = ms => ms < 200 ? 'Cat reflexes' : ms < 240 ? 'Quick as a rabbit' : ms < 290 ? 'Sharp as a fox' : ms < 360 ? 'Steady as a tortoise' : 'Relaxed as a sloth';
function finish() {
  const mean = Math.round(average(rounds)), fastest = Math.min(...rounds), old = saved.best;
  const fresh = !old || mean < old;
  if (fresh) { saved.best = mean; saved.bestAt = Date.now(); }
  if (!saved.fastest || fastest < saved.fastest) saved.fastest = fastest;
  write(KEY, saved);   // the Tools page card shows these
  tool.results.replaceChildren(
    headline(mean, 'ms average', animal(mean), fresh),
    barChart({ title: 'Your rounds, in ms (lower is faster)', values: true, mean, meanText: `Dashed line: your average, ${mean} ms`, bars: rounds.map((ms, i) => ({ label: String(i + 1), value: ms, tip: `Round ${i + 1}: ${ms} ms` })) }),
    stats([['Fastest', `${fastest} ms`], ['Slowest', `${Math.max(...rounds)} ms`], ['Best average', `${saved.best} ms`], ['Fastest ever', `${saved.fastest} ms`]]),
    tool.saveForm('reaction', [...rounds]),
    button('Go again', 'fill sp-again', () => tool.show('play')));
  tool.show('results');
}
