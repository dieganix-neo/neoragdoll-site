// Every sound is made here, on the spot: engine, wind, tyres, chimes.
export class Sound {
  constructor() { this.volume = .7; }
  wake() {
    if (this.a) { if (this.a.state !== 'running') this.a.resume(); return; }
    try {
      const a = this.a = new (window.AudioContext || window.webkitAudioContext)(), out = this.out = a.createGain(); out.gain.value = 0; out.connect(a.destination);
      const n = a.createBuffer(1, a.sampleRate * 2, a.sampleRate), d = n.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = b * .6 + (Math.random() * 2 - 1) * .4; d[i] = b; } this.hissing = n;
      const hiss = (type, f, q) => { const s = a.createBufferSource(), l = a.createBiquadFilter(), g = a.createGain(); s.buffer = n; s.loop = true; l.type = type; l.frequency.value = f; l.Q.value = q; g.gain.value = 0; s.connect(l).connect(g).connect(out); s.start(); return { l, g }; };
      const hum = (type, cut) => { const o = a.createOscillator(), l = a.createBiquadFilter(), g = a.createGain(); o.type = type; l.type = 'lowpass'; l.frequency.value = cut; g.gain.value = 0; o.connect(l).connect(g).connect(out); o.start(); return { o, l, g }; };
      this.wind = hiss('bandpass', 500, .5); this.roll = hiss('lowpass', 160, .7); this.roar = hiss('lowpass', 700, .6); this.low = hum('sawtooth', 320); this.beat = hum('square', 210); this.wet = hiss('highpass', 2400, .4); this.whine = hum('sine', 6000); this.horn = hum('square', 1400); this.horn.o.frequency.value = 620;
    } catch { this.a = null; }
  }
  tick(s) {                                              // s: { plane, on, inside, warn }
    if (!this.a) return; const t = this.a.currentTime, set = (p, v, k = .06) => p.setTargetAtTime(v, t, k), p = s.plane; set(this.out.gain, s.on ? this.volume * .5 : 0, .08); if (!p) return;
    const jet = !p.spec.power, e = p.spec.winch ? 0 : p.engine * (p.hurt.engine >= 1 ? .1 : 1), quiet = p.spec.winch ? 0 : 1, dull = s.inside ? .6 : 1, rev = p.spec.rotor ? 13 + e * 4 : jet ? 0 : 24 + e * 62 + p.speed * .12;
    set(this.low.o.frequency, rev * 2); set(this.beat.o.frequency, rev); set(this.low.l.frequency, (200 + e * 900) * dull); set(this.low.g.gain, jet ? 0 : .09 + e * .16); set(this.beat.g.gain, jet ? 0 : .06 + e * .12);
    set(this.roar.l.frequency, jet ? (180 + e * 1500) * dull : 240); set(this.roar.g.gain, jet ? (.12 + e * .75 + (p.burning ? .7 : 0)) * quiet : .12 + e * .2); set(this.whine.o.frequency, 900 + e * 2300); set(this.whine.g.gain, jet ? (.012 + e * .014) * quiet : 0);
    set(this.wet.g.gain, (this.rain || 0) * (s.inside ? .5 : .3), .4); if (p.spec.winch && !p.ground) { if (p.v[1] > .4 && t > (this.sung || 0)) { this.sung = t + Math.max(.16, .6 - p.v[1] * .08); this.note(520 + p.v[1] * 90, 0, .1, .05, 'sine'); } } set(this.wind.l.frequency, 260 + p.speed * 9); set(this.wind.g.gain, Math.min((p.speed / 110) ** 2, 1) * .5); set(this.roll.g.gain, p.wheels ? Math.min(p.speed / 40, 1) * .7 : 0); set(this.horn.g.gain, s.warn && t % .5 < .28 ? .05 : 0, .01);
  }
  note(f, at = 0, long = .25, loud = .16, type = 'triangle') { if (!this.a) return; const o = this.a.createOscillator(), g = this.a.createGain(), t = this.a.currentTime + at; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(.0005, t + long); o.connect(g).connect(this.out); o.start(t); o.stop(t + long); }
  burst(f, long, loud) { if (!this.a) return; const s = this.a.createBufferSource(), l = this.a.createBiquadFilter(), g = this.a.createGain(), t = this.a.currentTime; s.buffer = this.hissing; l.type = 'lowpass'; l.frequency.setValueAtTime(f, t); l.frequency.exponentialRampToValueAtTime(Math.max(f * .1, 40), t + long); g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(.001, t + long); s.connect(l).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + long); }
  gate(i) { const k = [523, 587, 659, 784, 880, 1047][i % 6]; this.note(k); this.note(k * 1.5, .07, .3, .12); }
  done() { [523, 659, 784, 1047].forEach((f, i) => this.note(f, i * .11, .45)); }
  alarm() { [880, 660, 880, 660].forEach((f, i) => this.note(f, i * .14, .13, .1, 'square')); }
  thunder(k) { this.burst(500 * k + 120, 2.6, 2.2 * k); if (k > .7) this.burst(3000, .3, 1.2 * k); }
  chirp() { this.burst(3800, .16, .9); } crash() { this.burst(2600, 1.6, 2.4); this.note(60, 0, .7, .5, 'sawtooth'); } tap() { this.note(720, 0, .05, .06, 'square'); }
}
