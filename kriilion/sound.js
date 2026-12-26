// Every sound is made on the spot; there are no audio files.
let audio, out, on = true;
export const setSound = value => { on = value; if (audio) out.gain.value = on ? .5 : 0; };
export function wake() {          // browsers allow sound only from a tap or a key
  if (!audio) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; audio = new A(); out = audio.createGain(); out.gain.value = on ? .5 : 0; out.connect(audio.destination); }
  if (audio.state !== 'running') audio.resume().catch(() => {});
}
function note(from, to, length, { type = 'square', volume = .12, wait = 0 } = {}) {
  if (!audio || !on) return;
  const t = audio.currentTime + wait, o = audio.createOscillator(), g = audio.createGain();
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + length);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(volume, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + length);
  o.connect(g).connect(out); o.start(t); o.stop(t + length + .02);
}
export const sounds = {
  key: () => note(420 + Math.random() * 80, 300, .04, { volume: .03 }),
  start: () => { [262, 330, 392].forEach((f, i) => note(f, f, .12, { wait: i * .08 })); note(300, 60, 1.2, { type: 'sine', volume: .25, wait: .2 }); },
  count: last => note(last ? 880 : 440, last ? 880 : 440, .1),
  wrong: () => { note(190, 120, .14, { type: 'sawtooth', volume: .09 }); note(150, 90, .18, { type: 'sawtooth', volume: .09, wait: .1 }); },
  sink: seconds => note(520, 70, seconds, { type: 'triangle', volume: .16 }),
  line: n => note(330 * 1.25 ** n, 330 * 1.25 ** n, .16, { volume: .1 }),
  tick: () => note(1100, 900, .05, { volume: .07 }),
  land: tier => [[220], [330, 392], [392, 494, 587], [440, 554, 659, 880], [523, 659, 784, 1047, 1319, 1568]][tier].forEach((f, i) => note(f, f, .22, { wait: i * .09, volume: .13 })),
  nothing: () => note(200, 70, .6, { type: 'triangle', volume: .2 }),
  end: () => [392, 523, 659, 784].forEach((f, i) => note(f, f, .3, { wait: i * .13 })),
};
