// How good the picture is: chosen for the device by timing real frames, then kept smooth. Anything can be set by hand.
import { LEVELS, ORDER } from '/flight/gfx.js?v=20261230022325';
export class Quality {
  constructor(gfx, saved) { this.gfx = gfx; this.saved = saved; saved.quality ||= 'auto'; saved.tune ||= {}; this.auto = saved.auto || 'medium'; this.fit = 1; this.slow = 0; this.good = 0; this.fails = 0; this.count = 0; this.ms = 16; this.apply(); }
  get name() { return this.saved.quality === 'auto' ? this.auto : this.saved.quality; }
  /** The best level this device may go to by itself: lower after the graphics have stopped. */
  get cap() { const c = ORDER.indexOf(this.saved.cap); return c < 0 ? 3 : c; }
  apply() {
    const s = this.saved, own = s.quality === 'custom'; if (s.quality === 'auto' && ORDER.indexOf(this.auto) > this.cap) this.auto = ORDER[this.cap]; const L = { ...LEVELS[own ? s.base || 'high' : this.name], ...(own ? s.tune : {}) }, dpr = Math.min(devicePixelRatio || 1, 2.5);
    const set = () => { this.gfx.level = L; this.gfx.scale = Math.max(.5, Math.min(own ? L.sharpness : Math.min(L.sharpness, dpr), 2.5) * (s.quality === 'auto' ? this.fit : 1)); this.next = null; }; this.next = L;
    if (!this.live || !this.gfx.warm || this.gfx.has(L)) set(); else this.gfx.warm(L).then(() => { if (this.next === L) { set(); this.count = 0; } });      // while flying: the old level stays until the new one is ready
  }
  /** The graphics stopped: a lighter level from now on. */
  stopped() { const s = this.saved, now = s.quality === 'custom' ? s.base || 'high' : this.name, i = Math.max(0, Math.min(ORDER.indexOf(now), this.cap) - 1); s.cap = s.auto = this.auto = ORDER[i]; s.quality = 'auto'; }
  /** Draws a few real frames and waits for each, to see what the graphics chip can do. */
  measure(draw) {
    const gl = this.gfx.gl, px = new Uint8Array(4); this.gfx.level = { ...LEVELS.medium }; this.gfx.scale = Math.min(1.25, devicePixelRatio || 1); const wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); draw(); wait(); draw(); wait();
    const t = performance.now(); let n = 0; while (n < 6 && performance.now() - t < 500) { draw(); wait(); n++; } const ms = this.measured = (performance.now() - t) / n; this.auto = ms < 5.2 ? 'high' : ms < 14 ? 'medium' : 'low'; this.saved.auto = this.auto; this.fit = 1; this.apply();
  }
  /** Called with the time each frame took. Gives way a little at a time when frames come late, and tries again when all is well. */
  watch(ms, target) {
    this.ms += (ms - this.ms) * .06; if (this.saved.quality !== 'auto' || ms > 400 || ++this.count < 40) return false; const late = ms > target * 1.35;
    this.slow = this.slow * .985 + (late ? .015 : 0); this.good = late ? Math.max(0, this.good - 4) : this.good + 1;
    if (this.slow > .28) { this.slow = 0; this.good = 0; this.count = 0; const i = ORDER.indexOf(this.auto); if (this.fit > .72) this.fit -= .14; else if (i > 0) { this.auto = ORDER[i - 1]; this.fit = 1; } else if (this.fit > .5) this.fit -= .1; else return false; if (this.tried) this.fails++; this.tried = false; this.saved.auto = this.auto; this.apply(); return true; }
    if (this.good > 60 * 25 && this.fails < 2) { this.good = 0; this.count = 0; const i = ORDER.indexOf(this.auto); if (this.fit < .99) this.fit = Math.min(1, this.fit + .14); else if (i < this.cap) { this.auto = ORDER[i + 1]; this.fit = .86; } else return false; this.tried = true; this.saved.auto = this.auto; this.apply(); return true; }
    return false;
  }
}
