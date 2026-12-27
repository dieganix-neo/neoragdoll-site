// A cat's voice, made from nothing: a buzzing throat pushed through a mouth that opens and closes.
// Every function gives back plain samples, so it runs anywhere (the tests check the notes are in tune).
export const RATE = 32000;
let seed = 7; const noise = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
const mixed = (list, u) => { let i = 1; while (i < list.length - 1 && u > list[i][0]) i++; const [a, ...p] = list[i - 1], [b, ...q] = list[i], f = Math.max(0, Math.min(1, (u - a) / (b - a || 1))), s = f * f * (3 - 2 * f); return p.map((v, k) => v + (q[k] - v) * s); };
// How the mouth moves: [when, first, second and third resonance, how open]
const MOUTHS = {
  meow: [[0, 330, 1150, 2900, .25], [.12, 560, 2700, 3700, .7], [.36, 1080, 2050, 3500, 1], [.68, 720, 1250, 3100, .8], [1, 400, 900, 2800, .15]],
  mew: [[0, 380, 1500, 3000, .4], [.2, 620, 2600, 3800, 1], [.7, 760, 1900, 3500, .8], [1, 480, 1200, 3000, .2]],
  ooh: [[0, 380, 900, 2700, .6], [.3, 540, 1050, 2900, 1], [.8, 520, 1000, 2900, 1], [1, 400, 850, 2700, .4]],
  aah: [[0, 700, 1500, 3000, .6], [.2, 1050, 1800, 3400, 1], [1, 820, 1500, 3200, .5]],
  yowl: [[0, 600, 2300, 3500, .8], [.2, 1200, 2300, 3700, 1], [.6, 1050, 1900, 3500, 1], [1, 500, 1100, 3000, .2]],
};
// bend: the tune inside one meow, in semitones. [when, how far from the note]
export function meow(note, secs, { mouth = 'meow', bend = [[0, -3], [.14, 0], [.78, 0], [1, -2.5]], breath = .05, wobble = .22, rough = .05, attack = .03, release = .24, trill = 0 } = {}) {
  const n = Math.floor(secs * RATE), out = new Float32Array(n), lows = [0, 0, 0], bands = [0, 0, 0]; let phase = 0, tilt = 0, top = 0, now = MOUTHS[mouth][0].slice(1), pitch = note, coef = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const u = i / n, t = i / RATE;
    if (!(i % 32)) { now = mixed(MOUTHS[mouth], u); const shake = u > .25 ? Math.sin(t * 36) * wobble * Math.min(1, (u - .25) * 4) : 0; pitch = note * 2 ** ((mixed(bend, u)[0] + shake) / 12); for (let k = 0; k < 3; k++) coef[k] = 2 * Math.sin(Math.PI * Math.min(.22, now[k] / RATE)); }
    const step = pitch * (1 + noise() * rough * .12) / RATE; phase += step; if (phase >= 1) phase -= 1;
    // a saw with its corner rounded off, so high notes don't whistle
    let saw = 2 * phase - 1; if (phase < step) { const x = phase / step; saw -= x + x - x * x - 1; } else if (phase > 1 - step) { const x = (phase - 1) / step; saw -= x * x + x + x + 1; }
    tilt += (saw - tilt) * .42; const air = noise() * breath, throat = tilt * (1 + rough * Math.sin(phase * 3.1 + t * 190)) + air; let sum = tilt * .1;
    for (let k = 0; k < 3; k++) { lows[k] += coef[k] * bands[k]; const high = throat - lows[k] - bands[k] * [.2, .16, .2][k]; bands[k] += coef[k] * high; sum += bands[k] * [.5, .36, .16][k]; }
    const rise = Math.min(1, t / attack), fall = Math.min(1, (secs - t) / (release * secs + .004));
    out[i] = sum * now[3] * rise * fall * fall * (trill ? .55 + .45 * Math.sin(t * trill * 6.283) : 1); const a = Math.abs(out[i]); if (a > top) top = a;
  }
  if (top) for (let i = 0; i < n; i++) out[i] *= .9 / top; return out;
}
// A purr is a throat clicking 25 times a second. Click faster and it turns into a low note: that is the bass.
export function purr(rate, secs, { dark = 420, attack = .01, release = .3 } = {}) {
  const n = Math.floor(secs * RATE), out = new Float32Array(n); let phase = 1, a = 0, b = 0, c = 0, top = 0; const f = 2 * Math.sin(Math.PI * dark / RATE);
  for (let i = 0; i < n; i++) { const t = i / RATE; phase += rate / RATE; let hit = 0; if (phase >= 1) { phase -= 1; hit = 14; } const age = phase / rate, breath = noise() * Math.exp(-age * 90) * .5; a += f * b; const h = hit + breath - a - b * .5; b += f * h; c += (a + b * .5 - c) * .5; out[i] = c * Math.min(1, t / attack) * Math.min(1, (secs - t) / (secs * release)); top = Math.max(top, Math.abs(out[i])); }
  for (let i = 0; i < n; i++) out[i] *= .9 / (top || 1); return out;
}
// An angry cat is the cymbals and the snare: air through teeth
export function hiss(secs, { bright = .75, sharp = 14 } = {}) {
  const n = Math.floor(secs * RATE), out = new Float32Array(n); let low = 0, prev = 0; for (let i = 0; i < n; i++) { const t = i / RATE, x = noise(); low += (x - low) * (1 - bright); const y = x - low; out[i] = (y - prev * .3) * Math.exp(-t * sharp) * Math.min(1, t * 900) * .7; prev = y; } return out;
}
export function paw(secs = .2) { const n = Math.floor(secs * RATE), out = new Float32Array(n); let p = 0; for (let i = 0; i < n; i++) { const t = i / RATE; p += (48 + 130 * Math.exp(-t * 38)) / RATE; out[i] = Math.sin(p * 6.283) * Math.exp(-t * 15) * .95 + noise() * Math.exp(-t * 300) * .25; } return out; }

// ---------- the songs ----------
const NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const hz = (name, shift = 0) => { const [, l, s, o] = name.match(/^([A-G])([#b]?)(\d)$/); return 440 * 2 ** ((NAMES[l] + (s === '#' ? 1 : s === 'b' ? -1 : 0) + (o - 4) * 12 - 9 + shift) / 12); };
// A bar is notes with their length in sixteenths: D5.3 is a D for three. '-' is a rest.
const CHORDS = { Dm: 'D3 F4 A4 D5', Bb: 'Bb2 F4 Bb4 D5', C: 'C3 E4 G4 C5', A: 'A2 E4 A4 C#5', F: 'F2 F4 A4 C5', Gm: 'G2 G4 Bb4 D5', Em: 'E2 G4 B4 E5', D: 'D3 F#4 A4 D5', G: 'G2 G4 B4 D5', Am: 'A2 E4 A4 C5', B: 'B2 F#4 B4 D#5', Eb: 'Eb3 G4 Bb4 Eb5' };
const song = (tempo, chords, lead, parts) => ({ tempo, chords: chords.split(' ').map(c => CHORDS[c].split(' ')), bars: lead.trim().split('\n').map(l => l.trim().split(' ').map(n => { const [name, long] = n.split('.'); return [name, +long]; })), ...parts });
export const SONGS = {
  climb: song(116, 'Dm Dm Bb C Dm Dm Bb A F C Gm Dm Bb C A A', `
    D5.3 F5.3 A5.4 G5.2 F5.2 E5.2
    F5.3 D5.5 -.2 A4.2 D5.2 E5.2
    F5.3 G5.3 A5.2 Bb5.4 A5.2 G5.2
    E5.6 C5.2 E5.4 G5.4
    A5.3 F5.3 D5.4 F5.2 A5.2 D6.2
    C6.3 A5.5 -.2 F5.2 G5.2 A5.2
    Bb5.4 A5.2 G5.2 F5.4 G5.2 E5.2
    E5.4 C#5.4 A4.6 -.2
    A5.6 C6.2 A5.2 G5.2 F5.4
    G5.6 E5.2 C5.4 E5.4
    Bb5.6 D6.2 Bb5.2 A5.2 G5.4
    A5.8 F5.4 D5.4
    D5.2 F5.2 Bb5.4 A5.2 G5.2 F5.4
    E5.2 G5.2 C6.4 Bb5.2 A5.2 G5.4
    A5.4 E5.2 A5.2 C#6.4 A5.4
    A5.2 -.2 A5.2 -.2 E5.2 G5.2 E5.2 C#5.2`, { kick: 'x.....x.x...x...', snare: '....x.......x..x', hat: 'x.x.x.x.x.x.x.xx', bass: 'x..x..x.x..x..x.', arp: '0.1.2.1.3.2.1.2.', swing: 0 }),
  deep: song(98, 'Em Em C D Em G Am B C D Em Em Am B Em Em', `
    B4.6 E5.2 G5.4 F#5.4
    E5.10 -.2 B4.2 D5.2
    E5.6 G5.2 C6.4 B5.4
    A5.10 -.2 F#5.2 A5.2
    B5.6 G5.2 E5.4 G5.4
    D5.6 B4.2 D5.4 G5.4
    C6.4 B5.2 A5.2 E5.4 A5.4
    F#5.6 D#5.4 B4.4 -.2
    G5.3 E5.3 C5.2 E5.3 G5.3 C6.2
    A5.3 F#5.3 D5.2 F#5.3 A5.3 D6.2
    B5.8 G5.4 E5.4
    -.4 B4.2 E5.2 G5.2 F#5.2 E5.2 D5.2
    C5.3 E5.3 A5.2 C6.4 B5.2 A5.2
    B5.6 A5.2 F#5.4 D#5.4
    E5.12 -.4
    -.8 B4.2 D5.2 E5.2 G5.2`, { kick: 'x.........x.....', snare: '........x.......', hat: '..x...x...x...x.', bass: 'x.....x...x.....', arp: '0...2...1...3.2.', swing: .12 }),
  boss: song(148, 'Dm Dm Eb Eb Dm Dm Bb A', `
    D5.2 D5.2 -.2 D5.2 F5.2 D5.2 Ab5.2 G5.2
    D5.2 D5.2 -.2 D5.2 A5.4 F5.4
    Eb5.2 Eb5.2 -.2 Eb5.2 G5.2 Eb5.2 Bb5.2 A5.2
    Bb5.6 G5.2 Eb5.4 G5.4
    D6.4 A5.2 F5.2 D5.4 F5.4
    A5.3 G5.3 F5.2 E5.3 F5.3 D5.2
    Bb5.4 D6.2 Bb5.2 F5.4 Bb5.4
    A5.2 G5.2 E5.2 C#5.2 A4.4 C#5.4`, { kick: 'x...x...x...x.x.', snare: '....x.......x...', hat: 'x.xxx.xxx.xxx.xx', bass: 'x.xxx.xxx.xxx.xx', arp: '0.0.2.0.3.0.2.1.', swing: 0 }),
  camp: song(80, 'F Am Bb C F Dm Gm C', `
    C5.4 A4.2 C5.2 F5.6 -.2
    E5.4 C5.2 E5.2 A5.6 -.2
    G5.4 F5.2 D5.2 F5.4 D5.4
    E5.8 -.4 C5.2 D5.2
    F5.4 A5.2 G5.2 F5.4 C5.4
    D5.4 F5.2 E5.2 D5.6 -.2
    Bb4.4 D5.2 G5.2 F5.4 D5.4
    C5.10 -.6`, { kick: 'x.........x.....', snare: '................', hat: '....x.......x...', bass: 'x.......x.......', arp: '0..1..2..1..2...', swing: .16, sleepy: true }),
};
