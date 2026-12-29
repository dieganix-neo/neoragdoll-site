import { LEVELS, STEP, field, opens, around } from '/games/logic.js?v=20261229011019';
import { box, gem, text, stamp, picture, rows, plate, clamp, CYAN, GREEN, RED, PURPLE, ORANGE, GOLD, PINK, INK } from '/games/kit.js?v=20261229011019';

const S = 12, NUMBER = [, CYAN, GREEN, '#ff6a5c', PURPLE, ORANGE, '#2fd0b5', PINK, INK];
const FLAG = rows(`........ ..wrr... ..wrrrr. ..wrrrr. ..wrr... ..w..... ..w..... .www....`);
const MINE = rows(`...ss... .s.kk.s. ..kkkk.. skwkkkks skkkkkks ..kkkk.. .s.kk.s. ...ss...`);

export default host => {
  let mode, w, h, mines, cells, open, flags, time, state, cur, keys, hold, waves, flagging = false, tall = false, blown;
  const left = () => mines - flags.size;
  let told = '';
  const say = () => { const now = `${left()} ${Math.floor(time / 100)}`; if (now !== told) { told = now; host.stats([['Mines', left()], ['Time', `${(time / 1000).toFixed(1)}s`]]); } };
  const shut = i => !open.has(i) && !flags.has(i);
  function uncover(i) {
    if (!shut(i)) return;
    if (!cells) { cells = field(w, h, mines, i); state = 'on'; host.began(); }
    if (cells[i] < 0) { boom(i); return; }
    const all = opens(cells, w, h, i, shut), X = i % w, Y = Math.floor(i / w);
    for (const n of all) { open.add(n); waves.set(n, -Math.hypot(n % w - X, Math.floor(n / w) - Y) * 22); }
    host.sound(all.length > 6 ? 'clear' : 'tick');
    if (open.size === w * h - mines) {
      state = 'won'; cells.forEach((v, n) => { if (v < 0) flags.add(n); }); say(); host.sound('big');
      host.over({ board: `mines-${mode}`, score: Math.max(1, Math.round(time / 100)), title: 'Field cleared!', won: true, wait: 700 });
    }
  }
  function boom(i) {
    state = 'lost'; blown = i; host.sound('boom');
    const X = i % w, Y = Math.floor(i / w);
    cells.forEach((v, n) => { if (v < 0) waves.set(n, -Math.hypot(n % w - X, Math.floor(n / w) - Y) * 40); });
    host.over({ title: 'Boom!', say: `${Math.round(open.size / (w * h - mines) * 100)}% cleared`, wait: 900 });
  }
  function flag(i) { if (open.has(i) || !cells) return; if (!flags.delete(i)) flags.add(i); host.sound('turn'); say(); }
  // On a number whose mines are all flagged, a tap opens the rest around it
  function tap(i, asFlag) {
    if (state === 'won' || state === 'lost') return;
    if (open.has(i)) { const near = around(i, w, h); if (cells[i] && near.filter(n => flags.has(n)).length === cells[i]) for (const n of near) if (state === 'on') uncover(n); return; }
    if (asFlag && cells) flag(i); else uncover(i);
  }
  const at = p => { const x = Math.floor((p.x - 2) / S), y = Math.floor((p.y - 2) / S); return x >= 0 && y >= 0 && x < w && y < h ? y * w + x : -1; };
  return {
    instant: true, quiet: true,
    modes: [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], board: m => `mines-${m}`,
    how: host.touch ? 'Tap to open. Hold, or switch to flags, to mark a mine.' : 'Click to open, right-click to flag.',
    toggles: [['flag', () => flagging ? 'Tapping: flags' : 'Tapping: opens', () => flagging = !flagging, () => flagging]],
    size: () => [(w || 9) * S + 4, (h || 9) * S + 4],
    fresh: (W, H) => { tall = H > W; },
    reset(m = 'easy') {
      mode = m; [w, h, mines] = LEVELS[m]; if (tall) [w, h] = [h, w];
      cells = null; open = new Set(); flags = new Set(); waves = new Map(); time = 0; state = 'new'; cur = Math.floor(h / 2) * w + Math.floor(w / 2); keys = false; hold = null; blown = -1; told = ''; say();
    },
    press(key) {
      if (STEP[key]) { const [dx, dy] = STEP[key]; keys = true; cur = clamp(Math.floor(cur / w) + dy, 0, h - 1) * w + clamp(cur % w + dx, 0, w - 1); }
      else if (key === 'go' || key === 'Enter') { keys = true; tap(cur, flagging); }
      else if (key === 'KeyF') { keys = true; flag(cur); }
    },
    down(p, e) {
      keys = false; const i = at(p); if (i < 0) return;
      if (e.button === 2) { flag(i); return; }
      hold = { i, x: p.x, y: p.y, t: 0 };
    },
    move(p) { if (hold && at(p) !== hold.i) hold = null; },
    up() { if (hold) { const { i } = hold; hold = null; tap(i, flagging); } },
    tick(ms) {
      if (state === 'on') { time += ms; say(); }
      for (const [n, t] of waves) waves.set(n, t + ms);
      if (hold && (hold.t += ms) > 320) { const { i } = hold; hold = null; if (!open.has(i) && cells) { flag(i); host.buzz(); } }
    },
    draw(c, W, H) {
      plate(c, W, H, '#ffffff40'); box(c, 1, 1, W - 2, H - 2, '#070b16');
      c.save(); c.translate(2, 2);
      for (let i = 0; i < w * h; i++) {
        const x = i % w * S, y = Math.floor(i / w) * S, wave = waves.get(i) ?? 1e3, mine = cells?.[i] < 0;
        const seen = open.has(i) && wave > 0, bang = state === 'lost' && mine && wave > 0;
        if (seen || bang) {
          box(c, x + .5, y + .5, S - 1, S - 1, bang ? i === blown ? '#ff3346' : '#5a1522' : (i % w + Math.floor(i / w)) % 2 ? '#111a2e' : '#141f36');
          if (bang) stamp(c, 'mine', 8, 8, x + 2, y + 2, picture(MINE));
          else if (cells[i]) text(c, cells[i], x + S / 2, y + S / 2, NUMBER[cells[i]], { fit: S * .8 });
          if (wave < 160) gem(c, x, y, S, '#3d6fd6', { scale: 1 - wave / 160 });
        } else {
          gem(c, x, y, S, hold?.i === i ? '#6f9cff' : '#3d6fd6');
          if (flags.has(i)) stamp(c, 'flag', 8, 8, x + 2, y + 2, picture(FLAG));
          if (state === 'lost' && flags.has(i) && !mine) { box(c, x + 2, y + S / 2 - 1, S - 4, 2, GOLD); }
        }
        if (keys && i === cur) { box(c, x, y, S, 1, INK); box(c, x, y + S - 1, S, 1, INK); box(c, x, y, 1, S, INK); box(c, x + S - 1, y, 1, S, INK); }
      }
      c.restore();
    },
  };
};
