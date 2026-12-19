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
      .then(() => { this.send('setoption name Hash value 32'); return this.isReady(); });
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
  analyse(fen, { depth = 14, multipv = 1, movetime = 0, onInfo } = {}) {
    const job = async () => {
      await this.start();
      if (multipv !== this.multipv) { this.send(`setoption name MultiPV value ${multipv}`); this.multipv = multipv; }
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
      const go = movetime ? `go movetime ${movetime}` : `go depth ${depth}`;
      const best = await this.waitFor('bestmove', () => this.send(go), parse);
      const bm = best.split(' ')[1];
      const out = lines.filter(Boolean);
      // Positions with no legal moves (mate/stalemate) report nothing useful.
      if (!out.length || bm === '(none)') return [];
      return out;
    };
    const p = this.queue.then(job, job);
    this.queue = p.catch(() => {});
    return p;
  }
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
