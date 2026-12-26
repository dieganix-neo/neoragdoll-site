// The rules of the typing test, with no page attached. The page and the leaderboard API both use it.
export const TIMES = [15, 30, 60, 120];
const MAX_EXTRA = 10;

export class Typing {
  // `endless` tests stop on a clock; the others end with their last word.
  constructor(words, endless) {
    this.words = words;
    this.endless = endless;
    this.typed = [''];
    this.hits = 0;     // right key presses, for accuracy: fixing a mistake doesn't undo it
    this.misses = 0;
    this.done = false;
  }
  get index() { return this.typed.length - 1; }
  get word() { return this.words[this.index]; }
  get current() { return this.typed[this.index]; }

  type(ch) {
    if (this.done) return;
    if (ch === ' ') return this.space();
    if (this.current.length >= this.word.length + MAX_EXTRA) return;
    if (this.word[this.current.length] === ch) this.hits++; else this.misses++;
    this.typed[this.index] += ch;
    if (!this.endless && this.index === this.words.length - 1 && this.current === this.word) this.done = true;
  }
  space() {
    if (this.done || !this.current) return;
    if (this.current === this.word) this.hits++; else this.misses++;
    if (!this.endless && this.index === this.words.length - 1) this.done = true;
    else this.typed.push('');
  }
  backspace() { if (!this.done) this.typed[this.index] = this.current.slice(0, -1); }
  // Steps back into the word before, but only if it has a mistake to fix.
  back() {
    const i = this.index;
    if (this.done || i === 0 || this.current || this.typed[i - 1] === this.words[i - 1]) return false;
    this.typed.pop();
    return true;
  }

  counts() {
    const c = { correct: 0, incorrect: 0, extra: 0, missed: 0, counted: 0, typed: 0 };
    this.typed.forEach((t, i) => {
      const w = this.words[i], open = i === this.index, over = !open || (this.done && !this.endless);
      for (let k = 0; k < t.length; k++) {
        if (k >= w.length) c.extra++;
        else if (t[k] === w[k]) c.correct++;
        else c.incorrect++;
      }
      if (over) c.missed += Math.max(0, w.length - t.length);
      c.typed += t.length + (open ? 0 : 1);
      // WPM counts whole right words, plus the one being typed if it is right so far.
      if (over ? t === w : w.startsWith(t)) c.counted += t.length + (open ? 0 : 1);
    });
    return c;
  }
}

export const wpm = (chars, seconds) => seconds > 0 ? chars / 5 / (seconds / 60) : 0;
export const accuracy = (hits, misses) => hits + misses ? hits / (hits + misses) * 100 : 0;
// 100% is a perfectly steady speed. Same curve Monkeytype uses, so the numbers compare.
export function consistency(speeds) {
  const mean = speeds.reduce((a, b) => a + b, 0) / speeds.length;
  if (!mean) return 0;
  const cov = Math.sqrt(speeds.reduce((a, b) => a + (b - mean) ** 2, 0) / speeds.length) / mean;
  return 100 * (1 - Math.tanh(cov + cov ** 3 / 3 + cov ** 5 / 5));
}
