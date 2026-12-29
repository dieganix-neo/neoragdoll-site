// Every sound, made on the spot: the engine, tyres, wind, bumps and the beeps of the start.
let A, out, eng, on = true;
const noise = () => { const b = A.createBuffer(1, A.sampleRate * 2, A.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = A.createBufferSource(); s.buffer = b; s.loop = true; s.start(); return s; };
function build() {
  A = new (window.AudioContext || window.webkitAudioContext)(); out = A.createGain(); out.gain.value = 0; const lim = A.createDynamicsCompressor(); out.connect(lim).connect(A.destination);
  const g = v => { const n = A.createGain(); n.gain.value = v; return n; }, f = (type, hz, q = 1) => { const n = A.createBiquadFilter(); n.type = type; n.frequency.value = hz; n.Q.value = q; return n; };
  // The engine: three notes an octave apart, roughened, through a filter that opens with the throttle
  const osc = [[.5, 'sawtooth', .5], [1, 'sawtooth', .34], [1.5, 'square', .1], [2.01, 'triangle', .22]].map(([m, type, v]) => { const o = A.createOscillator(), k = g(v); o.type = type; o.connect(k); o.start(); return { o, m, k }; });
  const curve = new Float32Array(257); for (let i = 0; i < 257; i++) curve[i] = Math.tanh((i / 128 - 1) * 2.6); const ws = A.createWaveShaper(); ws.curve = curve; const low = f('lowpass', 600, 2), vol = g(0); for (const x of osc) x.k.connect(ws); ws.connect(low).connect(vol).connect(out);
  const n = noise(), air = f('bandpass', 700, .4), wind = g(0), sq = f('bandpass', 1500, 5), skid = g(0), dirt = f('lowpass', 260), rough = g(0), jet = f('bandpass', 2300, .8), boost = g(0), hiss = f('highpass', 1800, .3), rain = g(0);
  n.connect(hiss).connect(rain).connect(out);
  n.connect(air).connect(wind).connect(out); n.connect(sq).connect(skid).connect(out); n.connect(dirt).connect(rough).connect(out); n.connect(jet).connect(boost).connect(out);
  eng = { osc, low, vol, wind, air, skid, sq, rough, boost, rain, gear: 0 };
}
export const sound = {
  wake() { try { if (!A) build(); if (A.state !== 'running') A.resume(); } catch {} },
  set(v) { on = v; if (A) out.gain.setTargetAtTime(0, A.currentTime, .03); },
  drive(c, live) {
    if (!A) return; const t = A.currentTime, to = (p, v, s = .05) => p.setTargetAtTime(v, t, s); to(out.gain, on && live ? .5 : 0, .08); if (!live) return;
    const v = Math.abs(c.speed), tops = [15, 27, 39, 52, 90]; let g = eng.gear; if (v > tops[g] && g < 4) g++; else if (g && v < tops[g - 1] - 4) g--; eng.gear = g;
    const lo = g ? tops[g - 1] * .55 : 0, r = .28 + .72 * Math.min(1, (v - lo) / (Math.min(tops[g], 76) - lo)), hz = c.electric ? 90 + v * 7.5 : 48 + r * 118 + (c.boosting ? 14 : 0);   // no gears to hear in an electric car
    for (const x of eng.osc) to(x.o.frequency, hz * x.m, .035); to(eng.low.frequency, 260 + r * 1100 + c.gas * 900, .05); to(eng.vol.gain, (.1 + c.gas * .1) * (c.electric ? .28 : 1));
    to(eng.wind.gain, (v / 70) ** 2 * .22); to(eng.air.frequency, 400 + v * 14); to(eng.skid.gain, c.skid * .16 * Math.min(1, v / 14)); to(eng.sq.frequency, 1100 + v * 9); to(eng.rough.gain, c.rough * Math.min(1, v / 25) * .7); to(eng.boost.gain, c.boosting ? .13 : 0, .08);
  },
  rain(v) { if (A) eng.rain.gain.setTargetAtTime(v * .055, A.currentTime, .4); },
  beep(hz, secs = .16, loud = .3, type = 'square') { if (!A || !on) return; const o = A.createOscillator(), g = A.createGain(), t = A.currentTime; o.type = type; o.frequency.value = hz; g.gain.setValueAtTime(loud * .4, t); g.gain.exponentialRampToValueAtTime(.001, t + secs); o.connect(g).connect(A.destination); o.start(t); o.stop(t + secs); },
  tune(list) { list.forEach((hz, i) => setTimeout(() => sound.beep(hz, .2, .22), i * 90)); },
  bang(hard) { if (!A || !on) return; const t = A.currentTime, o = A.createOscillator(), g = A.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(38, t + .18); g.gain.setValueAtTime(.5 * hard, t); g.gain.exponentialRampToValueAtTime(.001, t + .22); o.connect(g).connect(A.destination); o.start(t); o.stop(t + .23); },
};
