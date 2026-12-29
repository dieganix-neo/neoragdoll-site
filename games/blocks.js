import { PIECES, COLS, ROWS, cellsOf, fits, turned, fullRows, emptyWell, shuffle } from '/games/logic.js?v=20261229020150';
import { box, text, gem, plate, clamp, RED, GREEN, BLUE, CYAN, GOLD, ORANGE, PURPLE, DIM } from '/games/kit.js?v=20261229020150';

const COLOUR = { I: CYAN, O: GOLD, T: PURPLE, S: GREEN, Z: RED, J: BLUE, L: ORANGE };
const S = 8, REPEAT_AFTER = 170, REPEAT = 45, LOCK = 500, FLASH = 220;

export default host => {
  let well, piece, bag, hold, swapped, score, lines, level, fall, lock, resets, flash, side, wide = true, drag, popped;
  const take = () => { if (bag.length < 7) bag.push(...shuffle(Object.keys(PIECES))); return bag.shift(); };
  const put = type => { const p = { type, turn: 0, x: type === 'O' ? 4 : 3, y: type === 'I' ? -1 : 0 }; return fits(well, p) ? p : fits(well, { ...p, y: p.y - 1 }) ? { ...p, y: p.y - 1 } : null; };
  const pace = () => Math.pow(.8 - (Math.min(level, 20) - 1) * .007, Math.min(level, 20) - 1) * 1000;
  const say = () => host.stats([['Score', score], ['Level', level], ['Lines', lines]]);
  const ghost = () => { let p = piece; while (fits(well, { ...p, y: p.y + 1 })) p = { ...p, y: p.y + 1 }; return p; };

  function next(type = take()) {
    piece = put(type); fall = lock = resets = 0;
    if (!piece) host.over({ score, say: `${lines} ${lines === 1 ? 'line' : 'lines'}, level ${level}` });
  }
  function change(to, sound) {
    if (!to || !fits(well, to) || to === piece) return false;
    piece = to;
    if (resets < 15) { lock = 0; resets++; }
    if (sound) host.sound(sound);
    return true;
  }
  const move = d => change({ ...piece, x: piece.x + d }, 'tick');
  const turn = way => change(turned(well, piece, way), 'turn');
  function down() {   // one row by hand
    const to = { ...piece, y: piece.y + 1 };
    if (!fits(well, to)) return false;
    piece = to; fall = lock = 0; score++; say(); return true;
  }
  function drop() { const to = ghost(); score += (to.y - piece.y) * 2; piece = to; host.sound('drop'); settle(); }
  function settle() {
    const cells = cellsOf(piece);
    popped = { cells, t: 0 };
    for (const [x, y] of cells) if (y >= 0) well[y][x] = piece.type;
    if (cells.every(([, y]) => y < 0)) { piece = null; host.over({ score, say: `${lines} ${lines === 1 ? 'line' : 'lines'}, level ${level}` }); return; }
    swapped = false;
    const full = fullRows(well);
    if (full.length) {
      flash = { full, t: 0 }; piece = null;
      score += [0, 100, 300, 500, 800][full.length] * level; lines += full.length;
      const now = 1 + Math.floor(lines / 10);
      host.sound(full.length === 4 ? 'big' : now > level ? 'level' : 'clear'); level = now;
    } else { host.sound('land'); next(); }
    say();
  }
  function swap() {
    if (swapped) return;
    const was = hold; hold = piece.type; swapped = true; host.sound('turn'); next(was || undefined);
  }
  function press(key) {
    if (!piece) return;
    side = { dir: { left: -1, right: 1 }[key] || 0, t: 0, n: 0 };
    if (side.dir) move(side.dir);
    else if (key === 'up' || key === 'KeyX' || key === 'turn') turn(1);
    else if (key === 'KeyZ') turn(-1);
    else if (key === 'down') down();
    else if (key === 'go' || key === 'drop') drop();
    else if (key === 'KeyC' || key === 'ShiftLeft' || key === 'ShiftRight' || key === 'hold') swap();
  }

  const small = (c, type, x, y, dull) => {
    const cells = PIECES[type][1], w = Math.max(...cells.map(p => p[0])) + 1, top = Math.min(...cells.map(p => p[1])), h = Math.max(...cells.map(p => p[1])) - top + 1;
    for (const [a, b] of cells) gem(c, x - w * 3 + a * 6, y - h * 3 + (b - top) * 6, 6, COLOUR[type], { dull });
  };
  return {
    buttons: [['left', '◀', 'Left'], ['right', '▶', 'Right'], ['turn', '↻', 'Turn'], ['down', '▼', 'Down'], ['drop', '⤓', 'Drop'], ['hold', 'Hold', 'Hold']],
    how: host.touch ? 'Drag to move, tap to turn, flick down to drop. Or use the buttons.' : 'Arrows move and turn, Space drops, C holds.',
    size(w, h) {   // the pieces to come stand beside the well or above it, whichever leaves it bigger
      const beside = [COLS * S + 88, ROWS * S + 8], above = [COLS * S + 8, ROWS * S + 36], room = ([a, b]) => Math.min(w / a, h / b);
      return (wide = room(beside) > room(above)) ? beside : above;
    },
    reset() {
      well = emptyWell(); bag = []; hold = null; swapped = false; score = lines = 0; level = 1; flash = popped = drag = null; side = { dir: 0, t: 0, n: 0 };
      next(); say();
    },
    press,
    tick(ms) {
      if (popped) popped.t += ms;
      if (flash) { if ((flash.t += ms) >= FLASH) { well = [...flash.full.map(() => Array(COLS).fill('')), ...well.filter((_, y) => !flash.full.includes(y))]; flash = null; next(); } return; }
      if (!piece) return;
      // Holding a side repeats, once it has been held for a moment
      if (side.dir && host.held.has(side.dir < 0 ? 'left' : 'right')) {
        side.t += ms;
        while (side.t > REPEAT_AFTER + side.n * REPEAT) { side.n++; if (!move(side.dir)) break; }
      }
      fall += ms;
      const every = host.held.has('down') ? Math.min(45, pace()) : pace();
      while (piece && fall >= every) {
        const to = { ...piece, y: piece.y + 1 };
        if (!fits(well, to)) { fall = 0; break; }
        fall -= every; piece = to; lock = 0;
        if (host.held.has('down')) { score++; say(); }
      }
      if (!fits(well, { ...piece, y: piece.y + 1 })) { if ((lock += ms) >= LOCK) settle(); }
    },
    // Fingers: the piece follows sideways and down, a tap turns it, a flick down drops it
    down(p) { drag = { x: p.x, y: p.y, fromX: p.x, fromY: p.y, at: performance.now(), far: false, tail: [[p.y, performance.now()]] }; },
    move(p) {
      if (!drag) return;
      const now = performance.now();
      drag.tail.push([p.y, now]); if (drag.tail.length > 5) drag.tail.shift();
      if (Math.hypot(p.x - drag.fromX, p.y - drag.fromY) > 5) drag.far = true;
      if (!piece || !drag.far) return;
      while (p.x - drag.x >= S) { move(1); drag.x += S; }
      while (p.x - drag.x <= -S) { move(-1); drag.x -= S; }
      while (p.y - drag.y >= S) { if (!down()) { drag.y = p.y; break; } drag.y += S; }
      if (p.y < drag.y) drag.y = p.y;
    },
    up(p) {
      if (!drag) return;
      const d = drag, now = performance.now(), [y, t] = d.tail[0]; drag = null;
      if (!piece) return;
      if (!d.far) { if (now - d.at < 350) turn(1); return; }
      if (p.y - y > 14 && (p.y - y) / Math.max(1, now - t) > .22 && Math.abs(p.x - d.fromX) < p.y - d.fromY) drop();
    },
    draw(c, W, H) {
      plate(c, W, H);
      const X = wide ? 44 : 4, Y = wide ? 4 : 32;
      box(c, X - 1, Y - 1, COLS * S + 2, ROWS * S + 2, '#ffffff40'); box(c, X, Y, COLS * S, ROWS * S, '#05070f');
      for (let i = 1; i < COLS; i++) box(c, X + i * S, Y, 1 / c.k, ROWS * S, '#ffffff10');
      for (let j = 1; j < ROWS; j++) box(c, X, Y + j * S, COLS * S, 1 / c.k, '#ffffff10');
      well.forEach((row, y) => row.forEach((t, x) => { if (t) gem(c, X + x * S, Y + y * S, S, COLOUR[t]); }));
      if (popped && popped.t < 120) { c.globalAlpha = .6 * (1 - popped.t / 120); for (const [x, y] of popped.cells) if (y >= 0) box(c, X + x * S, Y + y * S, S, S, '#ffffff'); c.globalAlpha = 1; }
      if (piece) {
        for (const [x, y] of cellsOf(ghost())) if (y >= 0) { const col = COLOUR[piece.type]; box(c, X + x * S + .5, Y + y * S + .5, S - 1, S - 1, col + '30'); box(c, X + x * S + .5, Y + y * S + S - 1.5, S - 1, 1, col + '90'); }
        for (const [x, y] of cellsOf(piece)) if (y >= 0) gem(c, X + x * S, Y + y * S, S, COLOUR[piece.type]);
      }
      if (flash) { const p = clamp(flash.t / FLASH); for (const y of flash.full) { box(c, X, Y + y * S, COLS * S, S, '#05070f'); box(c, X + COLS * S / 2 * p, Y + y * S, COLS * S * (1 - p), S, '#ffffff'); } }
      const names = [bag[0], bag[1], bag[2]];
      if (wide) {
        text(c, 'Hold', 21, 9, DIM); if (hold) small(c, hold, 21, 26, swapped ? .6 : 0);
        text(c, 'Next', W - 21, 9, DIM); names.forEach((t, i) => t && small(c, t, W - 21, 26 + i * 22, 0));
      } else {
        text(c, 'Hold', 17, 6, DIM); if (hold) small(c, hold, 17, 20, swapped ? .6 : 0);
        text(c, 'Next', W - 30, 6, DIM); names.slice(0, 2).forEach((t, i) => t && small(c, t, W - 44 + i * 28, 20, 0));
      }
    },
  };
};
