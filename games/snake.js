import { STEP } from '/games/logic.js?v=20261228163705';
import { box, stamp, picture, rows, lerp, plate, hash, RED, GOLD, GREEN } from '/games/kit.js?v=20261228163705';

const S = 8;
const APPLE = rows(`...nd... ..n.dd.. .rrnrr.. rwrrrrr. rwrrrrr. rrrrrrr. .rrrrr.. ..r.r...`);
const GOLDEN = APPLE.map(r => r.replace(/r/g, 'y'));

export default host => {
  let cols = 20, rowsN = 16, body, was, dir, turns, apple, gold, eaten, t, grow, dead, sparks;
  const pace = () => Math.max(70, 135 - body.length * .9);
  const free = () => { const spots = []; for (let i = 0; i < cols * rowsN; i++) { const x = i % cols, y = Math.floor(i / cols); if (!body.some(b => b[0] === x && b[1] === y) && !(apple && apple[0] === x && apple[1] === y)) spots.push([x, y]); } return spots[Math.floor(Math.random() * spots.length)]; };
  const say = () => host.stats([['Score', eaten], ['Length', body.length]]);
  const go = to => {
    const last = turns[turns.length - 1] || dir, [a, b] = STEP[last], [x, y] = STEP[to];
    if (turns.length < 3 && a * x + b * y === 0) turns.push(to);
  };
  const burst = (x, y, colour) => { for (let i = 0; i < 10; i++) sparks.push({ x: x * S + 4, y: y * S + 4, dx: Math.cos(i * .63) * (20 + hash(i, eaten) * 30), dy: Math.sin(i * .63) * (20 + hash(eaten, i) * 30), t: 0, colour }); };
  function step() {
    dir = turns.shift() || dir;
    const [dx, dy] = STEP[dir], head = [body[0][0] + dx, body[0][1] + dy];
    const ends = grow > 0 ? body : body.slice(0, -1);   // the tail moves out of the way
    if (head[0] < 0 || head[1] < 0 || head[0] >= cols || head[1] >= rowsN || ends.some(b => b[0] === head[0] && b[1] === head[1])) {
      dead = true; host.sound('lose'); host.over({ score: eaten, say: `${body.length} long` }); return;
    }
    was = body[body.length - 1];
    body.unshift(head);
    if (grow > 0) { grow--; was = null; } else body.pop();
    if (apple && head[0] === apple[0] && head[1] === apple[1]) {
      eaten++; grow++; burst(...head, RED); apple = null; apple = free(); host.sound('eat');
      if (!apple) { host.over({ score: eaten, title: 'You filled it all!', say: `${body.length} long` }); return; }
      if (!gold && eaten % 6 === 0) { const at = free(); if (at) gold = { at, left: 7000 }; }
    } else if (gold && head[0] === gold.at[0] && head[1] === gold.at[1]) { eaten += 3; grow++; burst(...head, GOLD); gold = null; host.sound('clear'); }
    say();
  }
  return {
    how: host.touch ? 'Swipe anywhere to turn.' : 'Turn with the arrow keys or WASD.',
    size: () => [cols * S + 4, rowsN * S + 4],
    fresh: (w, h) => { [cols, rowsN] = w / h > 1 ? [20, 16] : [16, 20]; },
    swipe: 14,
    reset() {
      const y = Math.floor(rowsN / 2); dir = 'right'; turns = []; grow = 0; eaten = 0; t = 0; dead = false; gold = null; apple = null; sparks = [];
      body = [[4, y], [3, y], [2, y]]; was = [1, y]; apple = [cols - 5, y]; say();
    },
    press(key) { if (STEP[key]) go(key); },
    first(key) { if (STEP[key] && key !== 'left') go(key); },
    tick(ms) {
      for (const s of sparks) s.t += ms;
      sparks = sparks.filter(s => s.t < 400);
      if (gold && (gold.left -= ms) <= 0) gold = null;
      t += ms;
      while (t >= pace() && !dead) { t -= pace(); step(); }
    },
    draw(c, W, H) {
      plate(c, W, H, '#ffffff40'); box(c, 1, 1, W - 2, H - 2, '#070b16');
      c.save(); c.translate(2, 2);
      stamp(c, `lawn${cols}`, cols * S, rowsN * S, 0, 0, p => { for (let y = 0; y < rowsN; y++) for (let x = 0; x < cols; x++) box(p, x * S, y * S, S, S, (x + y) % 2 ? '#0d1626' : '#101b2e'); });
      const bob = Math.round(Math.sin(performance.now() / 220));
      if (apple) stamp(c, 'apple', 8, 8, apple[0] * S, apple[1] * S + bob * .5, picture(APPLE));
      if (gold && (gold.left > 2000 || Math.floor(gold.left / 150) % 2)) stamp(c, 'golden', 8, 8, gold.at[0] * S, gold.at[1] * S - bob * .5, picture(GOLDEN));
      // The body is a ribbon between cells, whose two ends glide
      const f = dead ? 1 : Math.min(1, t / pace()), n = body.length;
      const spots = body.map(b => [b[0], b[1]]);
      spots[0] = [lerp(body[1][0], body[0][0], f), lerp(body[1][1], body[0][1], f)];
      const tail = was ? [lerp(was[0], body[n - 1][0], f), lerp(was[1], body[n - 1][1], f)] : null;
      const path = [spots[0], ...body.slice(1), ...(tail ? [tail] : [])];
      const link = (a, b, inset, colour) => box(c, Math.min(a[0], b[0]) * S + inset, Math.min(a[1], b[1]) * S + inset, Math.abs(a[0] - b[0]) * S + S - inset * 2, Math.abs(a[1] - b[1]) * S + S - inset * 2, colour);
      for (let i = path.length - 2; i >= 0; i--) link(path[i], path[i + 1], .5, dead ? '#3c4358' : '#1c7440');
      for (let i = path.length - 2; i >= 0; i--) link(path[i], path[i + 1], 1.5, dead ? '#717a94' : GREEN);
      for (let i = 1; i < n; i++) { const [x, y] = body[i]; if ((i + (was ? 0 : 1)) % 2) box(c, x * S + 3, y * S + 3, 2, 2, dead ? '#8b93ad' : '#a4f2b0'); }
      const [hx, hy] = [spots[0][0] * S, spots[0][1] * S], [dx, dy] = STEP[dir];
      box(c, hx, hy + 1, 8, 6, dead ? '#717a94' : '#5fe07b'); box(c, hx + 1, hy, 6, 8, dead ? '#717a94' : '#5fe07b'); box(c, hx + 1, hy + 1, 5, 1, '#ffffff70');
      for (const s of [-1, 1]) {   // eyes, looking where it goes
        const ex = hx + 3 + dx * 1.5 + (dy ? s * 2 : 0), ey = hy + 3 + dy * 1.5 + (dx ? s * 2 : 0);
        box(c, ex - .5, ey - .5, 3, 3, '#ffffff'); box(c, ex + .5 + dx * .5, ey + .5 + dy * .5, 1.5, 1.5, '#0a0d18');
      }
      for (const s of sparks) { const p = s.t / 400; c.globalAlpha = 1 - p; box(c, s.x + s.dx * p - .5, s.y + s.dy * p - .5, 1.5, 1.5, s.colour); }
      c.globalAlpha = 1; c.restore();
    },
  };
};
