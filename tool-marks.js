// The moving pixel pictures between a tool's two panels, 16 by 16 pixels, in the spirit of the
// Nether calculator's portal. They only move while their tool is open.
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const check = (x, y) => ((x >> 1) + (y >> 1)) % 2 ? '#3a3f4d' : '#23262f';

  const MARKS = {
    // A page passes under a scanner and comes out as another kind of file
    convert(px, t) {
      const line = Math.floor(((t * 5) % 26) - 5), flip = Math.floor(t * 5 / 26) % 2;
      for (let y = 1; y < 15; y++) for (let x = 3; x < 13; x++) {
        const corner = y < 4;   // the folded corner
        if (corner && x - 9 > y - 1) continue;
        const done = (y < line) !== !!flip;
        const text = y > 4 && y < 13 && x > 4 && x < 11 && (done ? (x + y * 2) % 5 < 2 || y > 10 : y % 2 && x < 10 - (y % 3));
        px(x, y, text ? (done ? '#0c5f7d' : '#8a2a5a') : done ? '#5fd8ff' : '#ff9ccb');
      }
      if (line >= 0 && line < 16) for (let x = 0; x < 16; x++) px(x, line, '#ffffff');
    },
    // A press squeezing a crate
    compress(px, t) {
      const squeeze = Math.round((1 + Math.sin(t * 2)) * 2);
      for (let x = 1; x < 15; x++) for (const [y, c] of [[squeeze, '#6d7486'], [squeeze + 1, (x + 1) % 4 < 2 ? '#ffd84d' : '#20222b'], [14 - squeeze, (x + 1) % 4 < 2 ? '#ffd84d' : '#20222b'], [15 - squeeze, '#6d7486']]) px(x, y, c);
      for (let y = 0; y < squeeze; y++) for (const x of [7, 8]) { px(x, y, '#aab3cf'); px(x, 15 - y, '#aab3cf'); }
      const top = squeeze + 2, end = 13 - squeeze;
      for (let y = top; y <= end; y++) for (let x = 3; x < 13; x++) px(x, y, x === 3 || x === 12 || y === top || y === end ? '#a85a1c' : (x + y) % 4 === 0 ? '#c97a33' : '#ffae4d');
    },
    // An apple whose background wipes away and comes back
    background(px, t) {
      const wipe = Math.round((1 - Math.cos(t)) * 9) - 1;
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const apple = Math.hypot(x - 5.5, y - 9) < 4.3 || Math.hypot(x - 9.5, y - 9) < 4.3;
        px(x, y, x === 8 && y > 1 && y < 6 ? '#7a4a22' : y > 1 && y < 4 && x > 8 && x < 12 ? '#4fd46b' : apple ? (x < 5 && y > 6 && y < 9 ? '#ffd3cf' : x + y > 20 ? '#b81e2c' : '#ff3f46') : x < wipe ? check(x, y) : y > 11 ? '#3b8f4d' : '#5fb4ff');
      }
    },
    // A strip of film running past
    video(px, t) {
      const run = Math.floor(t * 4);
      for (let y = 0; y < 16; y++) for (let x = 1; x < 15; x++) {
        const edge = x < 4 || x > 11, at = (y + run) % 4;
        px(x, y, edge ? ((x === 2 || x === 13) && at < 2 ? '#e8ecff' : '#1b1d27') : '#ff5a4a');
      }
      for (let i = 0; i < 4; i++) for (let y = 4 + i; y <= 11 - i; y++) px(6 + i, y, '#ffffff');
    },
  };

  for (const mark of document.querySelectorAll('.tool-mark')) {
    const draw = MARKS[mark.dataset.mark], c = mark.getContext('2d'), dialog = mark.closest('dialog');
    const px = (x, y, colour) => { c.fillStyle = colour; c.fillRect(x, y, 1, 1); };
    const show = t => { c.clearRect(0, 0, 16, 16); draw(px, t); };
    let timer = 0;
    new MutationObserver(() => {
      clearInterval(timer);
      if (dialog.open && !still.matches) timer = setInterval(() => { if (!document.hidden) show(performance.now() / 1000); }, 110);
    }).observe(dialog, { attributes: true, attributeFilter: ['open'] });
    show(1.6);
  }
})();
