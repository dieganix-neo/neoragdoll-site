import { box, stamp, picture, rows, clamp, lerp, hash, text, mix, INK } from '/games/kit.js?v=20261227211620';

const TALL = 176, GROUND = 14, SOLID = 22, APART = 88, CAT = { w: 20, h: 13 };
const FUR = { k: '#2b2a2e', m: '#6a605d', d: '#4b4444', f: '#e6dcc0', c: '#fdf4e6', b: '#5b9bcb', w: '#ffffff', s: '#343a4a', p: '#8f767c', g: '#d9e4ff', h: '#a9bbf0' };
// Uthman's ragdoll: pale and fluffy, with a grey face, ears, paws and tail, and blue eyes
const BODY = rows(`
  .............k...k.. .............kk.kkk. .m...........kmmmmk. mm...........mmmmmm. md..........fmbmmbmf dm...cccccccfmbmmbmf
  dmm.ccccccccfmmssmm. .mmcccccccccffmmmf.. ..mcccccccccccffc... ...ccfcccccccccc.... ...cffcccccfccc..... ...mm.mm..mm.mm..... ...dd.dd..dd.dd.....`);
const WINGS = [
  `..gg.... .gwwg... .gwwwg.. ..gwwwg. ...gwwwg ....ghhg ........`,
  `........ ........ ggggg... gwwwwwg. .gwwwwwg ..hhhhhg ........`,
  `........ ........ ........ ....gggg ..gwwwwg .gwwwwh. .ggghh..`,
].map(rows);

export default host => {
  let W = 200, y, v, posts, gone, score, t, dead, puffs, beat, best;
  const X = () => Math.round(W * .28);
  const speed = () => 62 + Math.min(22, score * .5), gap = () => Math.max(46, 60 - score * .28);
  const say = () => host.stats([['Score', score]]);
  const post = x => { const g = gap(), last = posts[posts.length - 1]?.mid ?? TALL / 2 - 8; const low = 20 + g / 2, high = TALL - GROUND - 18 - g / 2; posts.push({ x, g, mid: clamp(last + (Math.random() - .5) * 110, low, high), done: false }); };
  function flap() { v = -152; beat = 0; host.sound('flap'); for (let i = 0; i < 4; i++) puffs.push({ x: X() + 4 + i * 2, y: y + 12, dx: -20 - hash(i, t) * 25, dy: 20 + hash(t, i) * 20, t: 0 }); }
  function end() { dead = true; host.sound('lose'); host.over({ score, say: score > best && best ? '' : score ? 'Past the posts' : 'Give it another go', wait: 350 }); }
  return {
    how: host.touch ? 'Tap to flap.' : 'Space or click to flap.',
    size: (w, h) => { W = clamp(Math.round(TALL * w / h), 104, 264); return [W, TALL]; },
    idle: true,   // the cat hovers until the first flap
    reset() { y = 76; v = 0; posts = []; gone = 0; score = 0; t = 0; dead = false; puffs = []; beat = 1; best = host.best(); say(); },
    press(key) { if (key === 'go' || key === 'up') flap(); },
    first() { flap(); },
    down() { flap(); },
    hover(ms) { t += ms / 1000; y = 76 + Math.sin(t * 3) * 4; beat = (t * 1.6) % 1; gone += ms / 1000 * 30; },
    tick(ms) {
      // Short, even steps, so a slow frame never carries the cat through a post
      for (let left = ms; left > 0 && !dead; left -= 8) {
        const dt = Math.min(8, left) / 1000;
        t += dt; beat += dt * 3.4; v = Math.min(210, v + 470 * dt); y += v * dt; gone += speed() * dt;
        if (y < -6) { y = -6; v = 0; }
        if (!posts.length || posts[posts.length - 1].x < W + 30 - APART) post(posts.length ? posts[posts.length - 1].x + APART : W + 60);
        for (const p of posts) {
          p.x -= speed() * dt;
          if (!p.done && p.x + SOLID < X() + 6) { p.done = true; score++; say(); host.sound('point'); }
          // the hit box is a little smaller than the cat: ears and tail don't count
          if (p.x < X() + CAT.w - 3 && p.x + SOLID > X() + 4 && (y + 3 < p.mid - p.g / 2 || y + CAT.h - 1 > p.mid + p.g / 2)) return end();
        }
        while (posts[0]?.x < -SOLID - 8) posts.shift();
        if (y + CAT.h > TALL - GROUND) { y = TALL - GROUND - CAT.h; return end(); }
      }
      for (const p of puffs) p.t += ms;
      puffs = puffs.filter(p => p.t < 350);
    },
    after(ms) { v += 470 * ms / 1000; y = Math.min(TALL - GROUND - CAT.h, y + v * ms / 1000); },
    draw(c) {
      const H = TALL;
      stamp(c, 'dusk', W, H, 0, 0, p => {
        ['#131a45', '#1d2359', '#33306f', '#523c80', '#7c4a88', '#ab5c86', '#d67a7c', '#f0a274'].forEach((k, i) => box(p, 0, i * 20, W, 21, k));
        for (let i = 0; i < 46; i++) box(p, Math.floor(hash(i, 2) * W), Math.floor(hash(i, 3) ** 1.6 * 100), 1, 1, i % 4 ? '#ffffff90' : '#ffffff');
        for (const [a, b, w, h] of [[4, 0, 12, 20], [2, 1, 16, 18], [1, 2, 18, 16], [0, 4, 20, 12]]) box(p, W - 42 + a, 16 + b, w, h, '#fff3d6');
        for (const [a, b, w, h] of [[5, 4, 4, 4], [12, 9, 5, 4], [6, 13, 3, 3]]) box(p, W - 42 + a, 16 + b, w, h, '#e9d6b0');
      });
      // Two rows of rooftops, the far one slower
      const roofs = (name, slow, colour, lit, low, high) => {
        const N = 160, off = (gone * slow) % N;
        for (let x = -off; x < W; x += N) stamp(c, name, N, 70, x, H - GROUND - 70, p => { for (let i = 0; i < 8; i++) { const h = Math.round(low + hash(i, low) * (high - low)), X = i * 20; box(p, X, 70 - h, 20, h, colour); if (i % 3 === 0) { box(p, X + 3, 70 - h - 3, 3, 3, colour); box(p, X + 9, 70 - h - 3, 3, 3, colour); } if (i % 3 === 1) box(p, X + 13, 70 - h - 6, 3, 6, colour); for (let a = 0; a < 3; a++) for (let b = 0; b < h / 9 - 1; b++) if (hash(i * 5 + a, b + low) > .55) box(p, X + 3 + a * 6, 70 - h + 5 + b * 9, 2, 3, lit); } });
      };
      roofs('far', .18, '#3a2f66', '#6a4c80', 24, 58); roofs('near', .4, '#201d47', '#ffcf7a', 12, 36);
      for (const p of posts) {
        const top = p.mid - p.g / 2, low = p.mid + p.g / 2;
        const rope = (from, to) => { const h = Math.ceil(to - from); if (h > 0) { c.save(); c.beginPath(); c.rect(p.x - 1, from, SOLID + 2, h); c.clip(); stamp(c, 'rope', SOLID - 6, H, p.x + 3, from < 1 ? to - H : from, q => { for (let j = 0; j < H / 4; j++) { box(q, 0, j * 4, SOLID - 6, 4, '#c9a26a'); box(q, 0, j * 4 + 3, SOLID - 6, 1, '#8a6438'); box(q, 1, j * 4, 3, 2, '#ecd0a0'); box(q, SOLID - 9, j * 4, 3, 4, '#a57d48'); } }); c.restore(); } };
        rope(0, top - 6); rope(low + 6, H - GROUND);
        for (const y of [top - 7, low]) { box(c, p.x, y, SOLID, 7, '#a81c38'); box(c, p.x, y, SOLID, 5, '#ff3346'); box(c, p.x + 1, y + 1, SOLID - 8, 1, '#ff98a2'); }
      }
      const step = Math.round(gone * c.k) / c.k % 8;
      box(c, 0, H - GROUND, W, GROUND, '#3a2440'); box(c, 0, H - GROUND, W, 3, '#7a4a6a');
      for (let x = -step; x < W; x += 8) { box(c, x, H - GROUND, 4, 3, '#94597c'); box(c, x + 3, H - 7, 2, 2, '#523357'); }
      for (const p of puffs) { const f = p.t / 350; c.globalAlpha = .7 * (1 - f); box(c, p.x + p.dx * f, p.y + p.dy * f, 2, 2, '#ffffff'); }
      c.globalAlpha = 1;
      c.save();
      const snap = n => Math.round(n * c.k) / c.k, cx = X() + CAT.w / 2, cy = snap(y) + CAT.h / 2;
      c.translate(cx, cy);
      if (dead) c.rotate(Math.PI); else c.rotate(Math.round(clamp(v / 210, -.35, .8) * 6) / 6 * .5);
      stamp(c, 'cat', CAT.w, CAT.h, -CAT.w / 2, -CAT.h / 2, picture(BODY, FUR));
      const wing = beat < .3 ? 2 : beat < .7 ? 1 : 0;
      stamp(c, 'wing' + wing, 8, 7, -7, [-7, -5, -3][wing], picture(WINGS[wing], FUR));
      c.restore();
      if (score && !dead) text(c, score, W / 2, 20, INK, { size: 16 });
    },
  };
};
