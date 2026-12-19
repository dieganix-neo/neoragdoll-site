// Small synthesised board sounds (no audio files): a wooden tap for moves,
// a sharper knock for captures, and chimes for puzzles.
let ctx = null;
let muted = (() => { try { return localStorage.getItem('neo-chess-muted') === '1'; } catch { return false; } })();

function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function knock(t, { freq = 180, decay = 0.07, gain = 0.5, noise = 0.6 } = {}) {
  const c = ac();
  const out = c.createGain();
  out.gain.setValueAtTime(gain, t);
  out.gain.exponentialRampToValueAtTime(0.001, t + decay * 2.2);
  out.connect(c.destination);
  // Body
  const o = c.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(freq * 1.6, t);
  o.frequency.exponentialRampToValueAtTime(freq, t + 0.03);
  const og = c.createGain();
  og.gain.setValueAtTime(1, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + decay * 2);
  o.connect(og).connect(out);
  o.start(t); o.stop(t + decay * 2.4);
  // Click
  const len = Math.floor(c.sampleRate * 0.03);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
  const n = c.createBufferSource();
  n.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = freq * 9; f.Q.value = 0.8;
  const ng = c.createGain(); ng.gain.value = noise;
  n.connect(f).connect(ng).connect(out);
  n.start(t);
}

function tone(t, freq, dur, gain = 0.15, type = 'sine') {
  const c = ac();
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t); o.stop(t + dur + 0.05);
}

export const sound = {
  get muted() { return muted; },
  toggle() { muted = !muted; try { localStorage.setItem('neo-chess-muted', muted ? '1' : '0'); } catch {} return muted; },
  play(kind) {
    if (muted) return;
    try {
      const t = ac().currentTime + 0.005;
      switch (kind) {
        case 'move': knock(t); break;
        case 'capture': knock(t, { freq: 140, decay: 0.09, gain: 0.7, noise: 1.1 }); knock(t + 0.045, { freq: 220, decay: 0.05, gain: 0.35 }); break;
        case 'castle': knock(t); knock(t + 0.09, { freq: 200 }); break;
        case 'check': knock(t, { freq: 200, gain: 0.55 }); tone(t, 880, 0.18, 0.06, 'triangle'); break;
        case 'promote': knock(t); tone(t + 0.04, 990, 0.2, 0.07); break;
        case 'correct': tone(t, 660, 0.14, 0.12); tone(t + 0.1, 990, 0.25, 0.12); break;
        case 'wrong': tone(t, 220, 0.25, 0.12, 'square'); tone(t + 0.12, 180, 0.3, 0.1, 'square'); break;
        case 'solved': tone(t, 523, 0.15, 0.12); tone(t + 0.1, 659, 0.15, 0.12); tone(t + 0.2, 784, 0.35, 0.13); break;
        case 'notify': tone(t, 740, 0.12, 0.08); tone(t + 0.09, 988, 0.2, 0.08); break;
      }
    } catch {}
  },
};
