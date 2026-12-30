// The bangs of Nine Lives. The cats that sing, and most small sounds, are the tower's (tower-sound.js).
import { sound as tower } from '/games/tower-sound.js?v=20261230031525';

export function sound(host) {
  const snd = tower(host);
  snd.add(({ tone, air, voice }) => {
    const shot = (o, l, high, low, secs, body) => { air(o, 'lowpass', high, low, .8, secs, .8 * l); tone(o, 'triangle', body, 45, secs * .7, .6 * l); air(o, 'highpass', 3000, 5000, .7, .03, .3 * l); };
    return {
      pistol(o, l) { shot(o, .6 * l, 4200, 500, .11, 260); }, smg(o, l) { shot(o, .42 * l, 5200, 900, .06, 330); }, shotgun(o, l) { shot(o, l, 3200, 160, .3, 170); air(o, 'bandpass', 1500, 800, 3, .05, .3 * l, .34); air(o, 'bandpass', 900, 1700, 3, .05, .3 * l, .44); },
      rifle(o, l) { shot(o, .6 * l, 4600, 400, .1, 210); }, sniper(o, l) { shot(o, l, 6000, 90, .5, 150); tone(o, 'sawtooth', 900, 60, .2, .2 * l); }, flamer(o, l) { air(o, 'bandpass', 700, 380, .8, .13, .34 * l, 0, .03); }, rocket(o, l) { air(o, 'bandpass', 500, 2200, .9, .45, .7 * l, 0, .03); tone(o, 'triangle', 130, 60, .2, .6 * l); }, minigun(o, l) { shot(o, .44 * l, 4000, 700, .055, 240); },
      pew(o, l) { shot(o, .24 * l, 5200, 1100, .05, 420); }, lob(o, l) { tone(o, 'triangle', 190, 90, .16, .5 * l); air(o, 'lowpass', 900, 200, 1, .12, .4 * l); }, splat(o, l) { air(o, 'lowpass', 1700, 180, 2, .12, .4 * l); tone(o, 'sine', 210, 70, .1, .28 * l); }, tick(o, l) { air(o, 'lowpass', 2600, 500, .8, .04, .22 * l); },
      reload(o, l) { air(o, 'bandpass', 2400, 1600, 4, .04, .4 * l); tone(o, 'square', 300, 220, .04, .06 * l); }, loaded(o, l) { air(o, 'bandpass', 1700, 3200, 4, .05, .5 * l); tone(o, 'square', 440, 620, .05, .07 * l); }, empty(o, l) { tone(o, 'square', 900, 700, .02, .05 * l); },
      place(o) { tone(o, 'triangle', 170, 80, .12, .5); air(o, 'lowpass', 1400, 300, 1, .09, .5); tone(o, 'square', 520, 780, .06, .06, .08); }, better(o) { [523, 784, 1047].forEach((f, i) => tone(o, 'square', f, f, .08, .07, i * .06)); }, broke(o) { air(o, 'lowpass', 1900, 160, 1, .3, .7); for (let i = 0; i < 3; i++) tone(o, 'triangle', 260 - i * 50, 90, .08, .3, i * .06); },
      wave(o) { voice(o, 'roar', .4, .8); [147, 147, 220].forEach((f, i) => tone(o, 'sawtooth', f, f, .26, .12, i * .2)); }, lose(o) { [392, 330, 262, 165].forEach((f, i) => tone(o, 'triangle', f, f * .97, .5, .3, i * .22)); air(o, 'lowpass', 900, 80, 1, 1.2, .4, .66); }, moan(o, l) { voice(o, 'groan', .26 * l, .7 + Math.random() * .5); }, gift(o) { [784, 988, 1175, 1568].forEach((f, i) => tone(o, 'triangle', f, f, .18, .2, i * .06)); }, ready(o) { [659, 880].forEach((f, i) => tone(o, 'square', f, f, .07, .08, i * .07)); },
    };
  });
  return snd;
}
