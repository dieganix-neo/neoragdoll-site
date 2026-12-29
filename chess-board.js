// A chessboard for the Chess tool: green and cream squares, Staunty pieces,
// drag or tap to move, animated moves, last-move and check highlights,
// legal-move dots, arrows, and move-quality badges on squares.

const FILES = 'abcdefgh';
const PIECE_URL = p => `/chess/pieces/${p}.svg`;
export const pieceCode = p => (p.color === 'w' ? 'w' : 'b') + p.type.toUpperCase();

function parseFen(fen) {
  const map = new Map();
  const rows = fen.split(' ')[0].split('/');
  rows.forEach((row, r) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) { f += +ch; continue; }
      const color = ch === ch.toUpperCase() ? 'w' : 'b';
      map.set(FILES[f] + (8 - r), color + ch.toUpperCase());
      f++;
    }
  });
  return map;
}

// Preload so the first render isn't blank on slow connections.
for (const c of 'wb') for (const t of 'PNBRQK') { const i = new Image(); i.src = PIECE_URL(c + t); }

export class Board {
  constructor(root, opts = {}) {
    this.root = root;
    this.opts = opts;
    this.orientation = opts.orientation || 'white';
    this.pieces = new Map();   // square -> element
    this.fen = null;
    this.selected = null;
    root.classList.add('cb');
    root.innerHTML = `<div class="cb-squares"></div><div class="cb-marks"></div><div class="cb-pieces"></div><svg class="cb-arrows" viewBox="0 0 800 800" aria-hidden="true"><defs></defs></svg><div class="cb-badges"></div><div class="cb-promo" hidden></div>`;
    this.sqLayer = root.querySelector('.cb-squares');
    this.markLayer = root.querySelector('.cb-marks');
    this.pieceLayer = root.querySelector('.cb-pieces');
    this.arrowLayer = root.querySelector('.cb-arrows');
    this.badgeLayer = root.querySelector('.cb-badges');
    this.promo = root.querySelector('.cb-promo');
    this.drawSquares();
    this.bindPointer();
  }

  // Square name -> [x, y] grid position for the current orientation.
  xy(sq) {
    const f = FILES.indexOf(sq[0]), r = +sq[1] - 1;
    return this.orientation === 'white' ? [f, 7 - r] : [7 - f, r];
  }
  sqAt(x, y) {
    if (x < 0 || y < 0 || x > 7 || y > 7) return null;
    return this.orientation === 'white' ? FILES[x] + (8 - y) : FILES[7 - x] + (y + 1);
  }
  place(el, sq) {
    const [x, y] = this.xy(sq);
    el.style.transform = `translate(${x * 100}%,${y * 100}%)`;
  }

  drawSquares() {
    let html = '';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const sq = this.sqAt(x, y);
      const light = (x + y) % 2 === 0;
      let coords = '';
      if (x === 0) coords += `<i class="cb-rank">${sq[1]}</i>`;
      if (y === 7) coords += `<i class="cb-file">${sq[0]}</i>`;
      html += `<div class="cb-sq ${light ? 'l' : 'd'}" data-sq="${sq}">${coords}</div>`;
    }
    this.sqLayer.innerHTML = html;
  }

  setOrientation(o) {
    if (o === this.orientation) return;
    this.orientation = o;
    this.drawSquares();
    for (const [sq, el] of this.pieces) { el.style.transition = 'none'; this.place(el, sq); }
    requestAnimationFrame(() => { for (const el of this.pieces.values()) el.style.transition = ''; });
    this.renderMarks(); this.renderArrows(); this.renderBadges();
  }
  flip() { this.setOrientation(this.orientation === 'white' ? 'black' : 'white'); }

  // Shows a position. Pieces that moved slide to their new squares.
  setPosition(fen, { lastMove = null, check = null, animate = true } = {}) {
    const next = parseFen(fen);
    const old = this.pieces;
    const nextEls = new Map();
    const unused = new Map(old);
    // Pieces that stay put.
    for (const [sq, code] of next) {
      const el = old.get(sq);
      if (el && el.dataset.p === code) { nextEls.set(sq, el); unused.delete(sq); }
    }
    // Pieces that moved: take the nearest vanished piece of the same kind.
    for (const [sq, code] of next) {
      if (nextEls.has(sq)) continue;
      let best = null, bestD = 99;
      for (const [osq, el] of unused) {
        if (el.dataset.p !== code) continue;
        const [ax, ay] = this.xy(osq), [bx, by] = this.xy(sq);
        const d = Math.abs(ax - bx) + Math.abs(ay - by);
        if (d < bestD) { bestD = d; best = osq; }
      }
      let el;
      if (best && animate) { el = unused.get(best); unused.delete(best); }
      else {
        el = document.createElement('div');
        el.className = 'cb-piece';
        el.dataset.p = code;
        el.style.backgroundImage = `url(${PIECE_URL(code)})`;
        el.style.transition = 'none';
        this.place(el, sq);
        this.pieceLayer.append(el);
        requestAnimationFrame(() => { el.style.transition = ''; });
      }
      nextEls.set(sq, el);
      this.place(el, sq);
    }
    for (const el of unused.values()) {
      if (animate) { el.classList.add('gone'); setTimeout(() => el.remove(), 200); } else el.remove();
    }
    for (const [sq, el] of nextEls) el.dataset.sq = sq;
    this.pieces = nextEls;
    this.fen = fen;
    this.lastMove = lastMove;
    this.check = check;
    this.selected = null;
    this.dots = [];
    this.renderMarks();
  }

  renderMarks() {
    const marks = [];
    const add = (sq, cls) => { const [x, y] = this.xy(sq); marks.push(`<div class="cb-mark ${cls}" style="transform:translate(${x * 100}%,${y * 100}%)"></div>`); };
    if (this.lastMove) for (const sq of this.lastMove) add(sq, 'last');
    for (const h of this.highlights || []) add(h.sq, h.cls);
    if (this.selected) add(this.selected, 'sel');
    if (this.check) add(this.check, 'check');
    for (const d of this.dots || []) add(d.sq, d.capture ? 'cap' : 'dot');
    if (this.hover) add(this.hover, 'hover');
    if (this.cursor) add(this.cursor, 'cursor');
    this.markLayer.innerHTML = marks.join('');
  }
  setHighlights(list) { this.highlights = list; this.renderMarks(); }

  // Arrows: [{ from, to, color }]
  setArrows(list) { this.arrows = list || []; this.renderArrows(); }
  renderArrows() {
    const svg = this.arrowLayer;
    let html = '';
    for (const a of this.arrows || []) {
      const [x1, y1] = this.xy(a.from), [x2, y2] = this.xy(a.to);
      const c = a.color || '#ffaa00cc';
      const sx = x1 * 100 + 50, sy = y1 * 100 + 50, ex = x2 * 100 + 50, ey = y2 * 100 + 50;
      const dx = ex - sx, dy = ey - sy, len = Math.hypot(dx, dy);
      const ux = dx / len, uy = dy / len;
      const knight = Math.abs(x2 - x1) * Math.abs(y2 - y1) === 2;
      const w = 18, head = 40;
      let pts;
      if (knight) {
        // L-shaped arrow like chess.com: go along the long side first.
        const longX = Math.abs(x2 - x1) === 2;
        const cx = longX ? ex : sx, cy = longX ? sy : ey;
        html += `<path d="M${sx + Math.sign(cx - sx) * 0} ${sy} L${cx} ${cy}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linejoin="round"/>`;
        const lx = ex - cx, ly = ey - cy, ll = Math.hypot(lx, ly), vx = lx / ll, vy = ly / ll;
        const bx = ex - vx * head, by = ey - vy * head;
        html += `<path d="M${cx - vx * w / 2} ${cy - vy * w / 2} L${bx} ${by}" stroke="${c}" stroke-width="${w}" fill="none"/>`;
        pts = [[ex, ey], [bx - vy * 24, by + vx * 24], [bx + vy * 24, by - vx * 24]];
      } else {
        const startOff = 0;
        const bx = ex - ux * head, by = ey - uy * head;
        html += `<line x1="${sx + ux * startOff}" y1="${sy + uy * startOff}" x2="${bx}" y2="${by}" stroke="${c}" stroke-width="${w}"/>`;
        pts = [[ex, ey], [bx - uy * 24, by + ux * 24], [bx + uy * 24, by - ux * 24]];
      }
      html += `<polygon points="${pts.map(p => p.join(',')).join(' ')}" fill="${c}"/>`;
    }
    svg.innerHTML = html;
  }

  // A move-quality badge in the corner of a square: { sq, cls, label }
  setBadge(b) { this.badge = b; this.renderBadges(); }
  renderBadges() {
    const b = this.badge;
    if (!b) { this.badgeLayer.innerHTML = ''; return; }
    const [x, y] = this.xy(b.sq);
    this.badgeLayer.innerHTML = `<div class="cb-badge-pos" style="transform:translate(${x * 100}%,${y * 100}%)"><span class="cls-icon ${b.cls}" title="${b.label || ''}"></span></div>`;
  }

  // ---- Input -------------------------------------------------------------
  pointToSq(e) {
    const r = this.root.getBoundingClientRect();
    const x = Math.floor((e.clientX - r.left) / (r.width / 8));
    const y = Math.floor((e.clientY - r.top) / (r.height / 8));
    return this.sqAt(x, y);
  }
  movable(sq) {
    const el = this.pieces.get(sq);
    if (!el || !this.opts.canMove || !this.opts.canMove()) return false;
    return el.dataset.p[0] === this.opts.turnColor();
  }
  select(sq) {
    this.selected = sq;
    this.dots = sq ? this.opts.legalMoves(sq).map(m => ({ sq: m.to, capture: !!this.pieces.get(m.to) || m.flags?.includes('e') })) : [];
    this.renderMarks();
  }
  // One press on a square, without dragging: pick a piece up, put it down or let go of it
  tap(sq) {
    if (!this.promo.hidden) return;
    const from = this.selected;
    if (from && this.dots.some(d => d.sq === sq)) { this.select(null); this.tryMove(from, sq); }
    else this.select(sq !== from && this.movable(sq) ? sq : null);
  }
  // The square a controller points at
  point(sq) { if (this.cursor !== sq) { this.cursor = sq; this.renderMarks(); } }
  bindPointer() {
    const root = this.root;
    let drag = null;
    root.addEventListener('contextmenu', e => e.preventDefault());
    root.addEventListener('pointerdown', e => {
      if (e.button !== 0 || !this.promo.hidden) return;
      const sq = this.pointToSq(e);
      if (!sq) return;
      // Tap-to-move onto a highlighted square.
      if (this.selected && sq !== this.selected && this.dots.some(d => d.sq === sq)) {
        const from = this.selected;
        this.select(null);
        this.tryMove(from, sq);
        return;
      }
      if (!this.movable(sq)) { this.select(null); return; }
      e.preventDefault();
      const wasSelected = this.selected === sq;
      this.select(sq);
      const el = this.pieces.get(sq);
      const r = root.getBoundingClientRect();
      drag = { sq, el, wasSelected, startX: e.clientX, startY: e.clientY, size: r.width / 8, rect: r, moved: false };
      root.setPointerCapture(e.pointerId);
    });
    root.addEventListener('pointermove', e => {
      if (!drag) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 4) return;
      drag.moved = true;
      const { el, size, rect } = drag;
      el.classList.add('dragging');
      el.style.transform = `translate(${e.clientX - rect.left - size / 2}px,${e.clientY - rect.top - size / 2}px)`;
      const over = this.pointToSq(e);
      if (over !== this.hover) { this.hover = over; this.renderMarks(); }
    });
    const end = e => {
      if (!drag) return;
      const d = drag; drag = null;
      this.hover = null;
      d.el.classList.remove('dragging');
      const to = this.pointToSq(e);
      if (d.moved) {
        d.el.style.transition = 'none';
        this.place(d.el, d.sq);
        requestAnimationFrame(() => { d.el.style.transition = ''; });
        if (to && to !== d.sq && this.dots.some(x => x.sq === to)) { this.select(null); this.tryMove(d.sq, to, true); }
        else this.renderMarks();
      } else if (d.wasSelected) this.select(null);
    };
    root.addEventListener('pointerup', end);
    root.addEventListener('pointercancel', end);
  }

  async tryMove(from, to, dropped = false) {
    const moves = this.opts.legalMoves(from).filter(m => m.to === to);
    if (!moves.length) return;
    let promotion;
    if (moves[0].promotion) {
      promotion = await this.askPromotion(to, moves[0].color);
      if (!promotion) { this.renderMarks(); return; }
    }
    this.opts.onMove(from, to, promotion, dropped);
  }

  askPromotion(sq, color) {
    return new Promise(resolve => {
      const [x, y] = this.xy(sq);
      const down = y !== 0;
      const types = ['Q', 'N', 'R', 'B'];
      this.promo.innerHTML = `<div class="cb-promo-col" style="left:${x * 12.5}%;${down ? 'bottom:0' : 'top:0'};flex-direction:${down ? 'column-reverse' : 'column'}">${types.map(t => `<button type="button" data-t="${t.toLowerCase()}" style="background-image:url(${PIECE_URL(color + t)})" aria-label="${t}"></button>`).join('')}<button type="button" class="x" aria-label="Cancel">×</button></div>`;
      this.promo.hidden = false;
      const done = v => { this.promo.hidden = true; this.promo.innerHTML = ''; resolve(v); };
      this.promo.onclick = e => { const b = e.target.closest('button'); done(b && !b.classList.contains('x') ? b.dataset.t : null); };
    });
  }
}
