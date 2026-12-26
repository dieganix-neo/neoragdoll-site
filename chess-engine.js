// Stockfish 18 (lite, single-threaded WASM) in a Web Worker, with a small
// promise-based queue: analyse(fen, { depth, multipv }) -> lines.
// Scores are returned from White's point of view.

const ENGINE_URL = '/vendor/stockfish/stockfish-18-lite-single.js';

export class Engine {
  constructor() {
    this.worker = null;
    this.queue = Promise.resolve();
    this.listeners = new Set();
    this.multipv = 0;
    this.ready = null;
  }
  start() {
    if (this.ready) return this.ready;
    this.worker = new Worker(ENGINE_URL);
    this.worker.onmessage = e => { const line = typeof e.data === 'string' ? e.data : ''; for (const l of [...this.listeners]) l(line); };
    this.ready = this.waitFor('uciok', () => this.send('uci'))
      .then(() => { this.send(`setoption name Hash value ${this.hash || 32}`); return this.isReady(); });
    return this.ready;
  }
  send(cmd) { this.worker.postMessage(cmd); }
  waitFor(prefix, kick, onLine) {
    return new Promise(resolve => {
      const l = line => {
        onLine?.(line);
        if (line.startsWith(prefix)) { this.listeners.delete(l); resolve(line); }
      };
      this.listeners.add(l);
      kick?.();
    });
  }
  isReady() { return this.waitFor('readyok', () => this.send('isready')); }
  stop() { if (this.worker) this.send('stop'); }
  terminate() { this.worker?.terminate(); this.worker = null; this.ready = null; this.listeners.clear(); this.queue = Promise.resolve(); }

  // Returns [{ multipv, depth, cp, mate, pv: [uci...] }] sorted by multipv, scores from White's side.
  analyse(fen, { depth = 14, multipv = 1, movetime = 0, onInfo, fresh = false } = {}) {
    const job = async () => {
      await this.start();
      if (multipv !== this.multipv) { this.send(`setoption name MultiPV value ${multipv}`); this.multipv = multipv; }
      // A clean hash makes every position's result the same no matter which
      // engine analyses it or in what order.
      if (fresh) this.send('ucinewgame');
      await this.isReady();
      const white = fen.split(' ')[1] === 'w';
      const lines = [];
      const parse = line => {
        if (!line.startsWith('info') || !line.includes(' pv ')) return;
        const m = line.match(/ depth (\d+).* multipv (\d+).* score (cp|mate) (-?\d+).* pv (.+)$/);
        if (!m) return;
        const [, d, k, kind, v, pv] = m;
        let val = +v;
        if (!white) val = -val;
        const entry = { depth: +d, multipv: +k, cp: kind === 'cp' ? val : null, mate: kind === 'mate' ? val : null, pv: pv.trim().split(' ') };
        lines[+k - 1] = entry;
        onInfo?.(entry);
      };
      this.send('position fen ' + fen);
      // With both, it stops at whichever comes first.
      const go = `go depth ${depth}${movetime ? ` movetime ${movetime}` : ''}`;
      const best = await this.waitFor('bestmove', () => this.send(go), parse);
      const bm = best.split(' ')[1];
      const out = lines.filter(Boolean);
      // Positions with no legal moves (mate/stalemate) report nothing useful.
      if (!out.length || bm === '(none)') return [];
      return out;
    };
    return this.enqueue(job);
  }
  enqueue(job) {
    const p = this.queue.then(job, job);
    this.queue = p.catch(() => {});
    return p;
  }
  // The move Stockfish itself would play when held back to an Elo (1320 to 3190).
  bestMove(fen, { elo, movetime = 500 }) {
    return this.enqueue(async () => {
      await this.start();
      if (this.multipv !== 1) { this.send('setoption name MultiPV value 1'); this.multipv = 1; }
      this.send('setoption name UCI_LimitStrength value true');
      this.send(`setoption name UCI_Elo value ${elo}`);
      await this.isReady();
      this.send('position fen ' + fen);
      const best = await this.waitFor('bestmove', () => this.send(`go movetime ${movetime}`));
      this.send('setoption name UCI_LimitStrength value false');
      return best.split(' ')[1];
    });
  }
}

// Several single-threaded engines side by side, one per spare CPU core.
// Every position still gets the same depth, so the analysis is just as deep,
// but a whole game finishes several times sooner.
export class EnginePool {
  constructor(size = EnginePool.defaultSize()) {
    this.engines = Array.from({ length: size }, () => Object.assign(new Engine(), { hash: 16 }));
    this.busy = new Set();
    this.waiting = [];
  }
  static defaultSize() {
    const cores = navigator.hardwareConcurrency || 2;
    const mem = navigator.deviceMemory || 4;
    return Math.max(1, Math.min(cores - 1, mem <= 2 ? 2 : 4, 4));
  }
  get size() { return this.engines.length; }
  // Load and compile every engine now so the first review starts instantly.
  warm() { return Promise.all(this.engines.map(e => e.start())); }
  async acquire() {
    const free = this.engines.find(e => !this.busy.has(e));
    if (free) { this.busy.add(free); return free; }
    return new Promise(r => this.waiting.push(r));
  }
  release(e) {
    const next = this.waiting.shift();
    if (next) next(e); else this.busy.delete(e);
  }
  async analyse(fen, opts = {}) {
    const e = await this.acquire();
    try { return await e.analyse(fen, opts); } finally { this.release(e); }
  }
  stop() { for (const e of this.engines) e.stop(); }
}

// Expected score for White, 0..100, from a centipawn or mate score (Lichess's curve).
export function winPct(line) {
  if (!line) return 50;
  if (line.mate != null) return line.mate > 0 ? 100 : line.mate < 0 ? 0 : 50;
  const cp = Math.max(-1500, Math.min(1500, line.cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

export function evalText(line) {
  if (!line) return '0.0';
  if (line.over === 'mate') return line.mate > 0 ? '1-0' : '0-1';
  if (line.over === 'draw') return '½-½';
  if (line.mate != null) return (line.mate > 0 ? '' : '-') + 'M' + Math.abs(line.mate);
  const v = line.cp / 100;
  return (v > 0 ? '+' : '') + v.toFixed(Math.abs(v) >= 10 ? 0 : 1);
}
