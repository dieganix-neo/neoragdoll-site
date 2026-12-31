// The sounds of the tower and its band. Every instrument is a cat (tower-meow.js): meows sing the tune,
// a choir of ooohs holds the chords, short mews run up and down, a fast purr is the bass, hisses and paws are the drums.
import * as cat from '/games/tower-meow.js?v=20261231011420';
import { RATE, hz, SONGS } from '/games/tower-meow.js?v=20261231011420';

// Keeps every sound that was made. A sound is written down as [which voice, how]; a worker makes it, or this page does.
export function voices(ctx, worker) {
  const kept = new Map(), asked = new Map(), keep = (key, s) => { const b = ctx.createBuffer(1, s.length, RATE); b.getChannelData(0).set(s); kept.set(key, b); return b; };
  if (worker) { worker.onmessage = ({ data: [key, s] }) => { keep(key, s); asked.get(key)?.(); asked.delete(key); }; worker.onerror = () => { worker = null; for (const [key, done] of asked) { asked.delete(key); done(); } }; }
  const ask = (key, how) => kept.has(key) || asked.has(key) || !worker ? null : new Promise(done => { asked.set(key, done); worker.postMessage([key, ...how]); });
  return { ask, get: (key, how) => kept.get(key) || (worker ? (ask(key, how), null) : keep(key, cat[how[0]](...how.slice(1)))) };
}

// Plays one sixteenth of a song at a time into any audio context (also one that only renders, for the tests)
export function band(ctx, out, store = voices(ctx)) {
  let learning = null; const layer = n => { const g = ctx.createGain(); g.gain.value = n; g.connect(out); return g; };
  const lead = layer(.34), choir = layer(.15), arp = layer(.13), bass = layer(.42), drums = layer(.5), echo = ctx.createDelay(1), back = ctx.createGain(), wet = ctx.createGain();
  back.gain.value = .32; wet.gain.value = .3; echo.connect(back).connect(echo); echo.connect(wet).connect(out); lead.connect(echo); arp.connect(echo); choir.connect(echo);
  const sample = (key, ...how) => { if (learning) { const w = store.ask(key, how); if (w) learning.push(w); return null; } return store.get(key, how); };
  function hit(b, at, to, loud = 1, pan = 0) { if (!b) return; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = loud; s.connect(g); if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(to); } else g.connect(to); s.start(at); }
  return {
    layers: { lead, choir, arp, bass, drums },
    // Make every sound of a song before it starts
    learn(name, shift) { learning = []; for (let n = 0; n < SONGS[name].bars.length * 16; n++) this.step(name, n, 0, shift); const all = Promise.all(learning); learning = null; return all; },
    tempo(song) { echo.delayTime.value = 60 / song.tempo * .75; },
    step(name, n, at, shift = 0) {
      const song = SONGS[name], bar = Math.floor(n / 16) % song.bars.length, i = n % 16, six = 15 / song.tempo; if (i % 2) at += six * song.swing; const chord = song.chords[bar]; let q = 0;
      for (const [note, long] of song.bars[bar]) { if (q === i && note !== '-') { const f = hz(note, shift), secs = Math.min(1.5, long * six * .96 + .05), quick = long <= 2; hit(sample(`l${f.toFixed(1)}|${long}|${song.tempo}`, 'meow', f, secs, quick ? { mouth: 'mew', bend: [[0, -1.6], [.2, 0], [.8, 0], [1, -1]], attack: .015, wobble: .08 } : { wobble: .3, breath: .06 }), at, lead, quick ? .8 : 1); } q += long; }
      if (i === 0) chord.slice(1).forEach((note, k) => { const f = hz(note, shift); hit(sample(`c${f.toFixed(1)}|${song.tempo}`, 'meow', f, 16 * six * 1.04, { mouth: 'ooh', bend: [[0, -.3], [.1, 0], [1, 0]], attack: .22, release: .25, breath: .09, wobble: .16, rough: .02 }), at, choir, .8, [-.55, 0, .55][k]); });
      const a = song.arp[i]; if (a !== '.') { const f = hz(chord[+a % 3 + 1], shift + (a === '3' ? 24 : 12)); hit(sample(`a${f.toFixed(1)}`, 'meow', f, .15, { mouth: 'mew', bend: [[0, -1], [.25, 0], [1, 0]], attack: .006, release: .6, wobble: 0, breath: .03 }), at, arp, i % 4 ? .7 : 1, i % 8 < 4 ? -.35 : .35); }
      if (song.bass[i] === 'x') { const f = hz(chord[0], shift - (hz(chord[0], shift) > 115 ? 12 : 0)), long = song.sleepy ? 8 * six : 2.2 * six; hit(sample(`b${f.toFixed(1)}|${song.tempo}`, 'purr', f, long, { dark: song.sleepy ? 300 : 520, release: .5 }), at, bass, i ? .8 : 1); }
      if (song.kick[i] === 'x') hit(sample('kick', 'paw'), at, drums); if (song.snare[i] === 'x') hit(sample('snare', 'hiss', .22, { bright: .55, sharp: 20 }), at, drums, .62); if (song.hat[i] === 'x') hit(sample('hat', 'hiss', .07, { bright: .25, sharp: 60 }), at, drums, i % 4 ? .3 : .45);
      if (song.sleepy && n % 32 === 0) hit(sample('purr', 'purr', 24, 60 / song.tempo * 8, { dark: 240, attack: .5, release: .3 }), at, bass, .4);
      // the last bar before it starts again: a little trill
      if (n % (song.bars.length * 16) === song.bars.length * 16 - 4) hit(sample(`t${shift}`, 'meow', hz('A5', shift), .34, { mouth: 'mew', bend: [[0, -5], [.8, 2], [1, 3]], trill: 27, wobble: 0 }), at, lead, .5);
    },
  };
}

export function sound(host) {
  let ctx, master, sfx, music, cats, song = null, wanted = null, turn = 0, shift = 0, at = 0, n = 0, heat = 1, timer = 0, resting = false, hummer = null; const last = {}, noises = {}; let store;
  const crew = () => { try { return new Worker('/games/tower-meow-worker.js?v=20261231011420', { type: 'module' }); } catch { return null; } };
  function wake() {
    if (ctx) { if (ctx.state !== 'running' && !resting) ctx.resume().catch(() => {}); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); const press = ctx.createDynamicsCompressor(); press.threshold.value = -14; press.ratio.value = 5; press.attack.value = .004; press.release.value = .16;
      master = ctx.createGain(); master.gain.value = host.quiet() ? 0 : .85; master.connect(press).connect(ctx.destination); sfx = ctx.createGain(); sfx.gain.value = .75; sfx.connect(master); music = ctx.createGain(); music.gain.value = 0; music.connect(master); store = voices(ctx, crew()); cats = band(ctx, music, store); for (const [key, how] of Object.entries(SAID)) store.ask(key, how);
      cats.learn('camp', 0).then(() => cats.learn('climb', 0)).then(() => cats.learn('boss', 0));
      const len = ctx.sampleRate, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; noises.white = b;
      timer = setInterval(schedule, 60); ctx.resume?.().catch?.(() => {});
    } catch { ctx = null; }
  }
  for (const e of ['pointerdown', 'touchend', 'keydown']) addEventListener(e, wake, { capture: true, passive: true });
  function schedule() {
    if (!ctx || ctx.state !== 'running' || !song) return; const six = 15 / SONGS[song].tempo; if (at < ctx.currentTime) at = ctx.currentTime + .05;
    while (at < ctx.currentTime + .35) { cats.step(song, n, at, shift); n++; at += six; }
  }
  const glide = (p, v, secs) => { p.cancelScheduledValues(ctx.currentTime); p.setTargetAtTime(v, ctx.currentTime, secs / 3); };
  function warm() { if (!ctx) return; const { lead, choir, arp, bass, drums } = cats.layers; glide(drums.gain, .5 * heat, .5); glide(arp.gain, .13 * Math.min(1, heat * 1.1), .5); glide(bass.gain, .42 * (.45 + .55 * heat), .5); glide(lead.gain, .34 * (.55 + .45 * heat), .5); glide(choir.gain, .15 * (1.3 - .3 * heat), .5); }

  // ---------- building blocks for effects ----------
  const out = pan => { if (!pan || !ctx.createStereoPanner) return sfx; const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(sfx); return p; };
  function tone(o, type, from, to, secs, loud, wait = 0) { const t = ctx.currentTime + wait, s = ctx.createOscillator(), g = ctx.createGain(); s.type = type; s.frequency.setValueAtTime(from, t); s.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + secs); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(loud, t + .004); g.gain.exponentialRampToValueAtTime(.0005, t + secs); s.connect(g).connect(o); s.start(t); s.stop(t + secs + .02); }
  function air(o, type, from, to, q, secs, loud, wait = 0, attack = .003) { const t = ctx.currentTime + wait, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noises.white; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + secs); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(loud, t + attack); g.gain.exponentialRampToValueAtTime(.0005, t + secs); s.connect(f).connect(g).connect(o); s.start(t, Math.random() * .5); s.stop(t + secs + .02); }
  function voice(o, key, loud, rate = 1, wait = 0) { const b = store.get(key, SAID[key]); if (!b) return; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = loud; s.connect(g).connect(o); s.start(ctx.currentTime + wait); }
  const SAID = {   // what the cat and the monsters say
    mip: ['meow', 760, .13, { mouth: 'mew', bend: [[0, -2], [.6, 3], [1, 4]], wobble: 0, attack: .008 }],
    hya: ['meow', 620, .22, { mouth: 'aah', bend: [[0, 4], [.3, 2], [1, -6]], wobble: 0, attack: .008, rough: .3 }],
    ow: ['meow', 700, .34, { mouth: 'yowl', bend: [[0, 1], [.15, 4], [1, -8]], wobble: .4, attack: .006, rough: .4, breath: .12 }],
    trill: ['meow', 560, .5, { mouth: 'mew', bend: [[0, -3], [.5, 1], [.8, 6], [1, 8]], trill: 25, wobble: 0 }],
    sad: ['meow', 520, 1.5, { mouth: 'meow', bend: [[0, 2], [.2, 4], [.6, -2], [1, -10]], wobble: .5, breath: .1 }],
    groan: ['meow', 105, .5, { mouth: 'ooh', bend: [[0, 2], [.4, 3], [1, -3]], rough: .8, breath: .3, wobble: .6 }],
    squeak: ['meow', 1500, .1, { mouth: 'mew', bend: [[0, 0], [.5, 4], [1, -2]], wobble: 0, attack: .005 }],
    roar: ['meow', 92, 1.1, { mouth: 'yowl', bend: [[0, -4], [.25, 3], [1, -7]], rough: 1.4, breath: .5, wobble: 1 }],
  };
  const V = {
    mip: r => voice(sfx, 'mip', .2, r),
    hya: r => voice(sfx, 'hya', .3, r),
    ow: r => voice(sfx, 'ow', .55, r),
    trill: () => voice(sfx, 'trill', .5),
    sad: () => voice(sfx, 'sad', .7),
  };
  const F = {   // o: where it comes from, l: how loud, r: how high
    swing(o, l, r) { air(o, 'bandpass', 700 * r, 2600 * r, 1.4, .13, .5 * l, 0, .03); air(o, 'highpass', 3000 * r, 6000 * r, .7, .09, .13 * l, .03, .02); }, swipe(o, l) { air(o, 'bandpass', 500, 1500, 1.2, .16, .4 * l, 0, .03); },
    hit(o, l, r) { air(o, 'lowpass', 3800 * r, 300, .8, .1, .85 * l); tone(o, 'triangle', 230 * r, 62 * r, .12, .7 * l); tone(o, 'square', 520 * r, 130 * r, .045, .16 * l); },
    crit(o, l, r) { F.hit(o, 1, .85 * r); tone(o, 'square', 1250, 1880, .07, .16); tone(o, 'triangle', 1880, 2500, .16, .22, .04); air(o, 'highpass', 5000, 8000, .7, .14, .28); },
    kill(o) { air(o, 'lowpass', 2600, 120, .9, .26, .75); tone(o, 'triangle', 300, 40, .24, .7); for (let i = 0; i < 3; i++) tone(o, 'square', 420 - i * 90, 200 - i * 40, .05, .12, .04 + i * .045); },
    clink(o) { for (const [f, l] of [[2350, .2], [3520, .14], [5100, .08]]) tone(o, 'triangle', f, f * .985, .2, l); air(o, 'highpass', 4000, 7000, .7, .04, .3); }, crack(o) { F.clink(o); air(o, 'lowpass', 2400, 200, 1, .3, .8); tone(o, 'triangle', 180, 45, .25, .6); },
    parry(o) { for (const [f, w] of [[1568, 0], [2349, .035], [3136, .07]]) tone(o, 'triangle', f, f, .26, .24, w); air(o, 'highpass', 5000, 9000, .7, .1, .3); },
    hurt(o) { air(o, 'lowpass', 1800, 160, 1, .2, .8); tone(o, 'sawtooth', 210, 55, .2, .3); }, jump(o) { tone(o, 'triangle', 250, 520, .11, .22); air(o, 'bandpass', 500, 1100, 1, .09, .1); }, jump2(o) { tone(o, 'triangle', 380, 820, .12, .24); air(o, 'bandpass', 900, 2400, 1, .13, .2); },
    land(o, l) { air(o, 'lowpass', 700, 120, .8, .1, .4 * l); tone(o, 'triangle', 120, 55, .08, .35 * l); }, step(o) { air(o, 'bandpass', 900 + Math.random() * 500, 500, 2, .03, .07); }, dash(o) { air(o, 'bandpass', 3200, 500, .9, .22, .55, 0, .012); tone(o, 'triangle', 520, 170, .16, .15); },
    draw(o) { tone(o, 'triangle', 160, 330, .13, .1); }, shoot(o, l, r) { tone(o, 'triangle', 620 * r, 150 * r, .1, .4 * l); air(o, 'highpass', 2500, 6000, .7, .1, .3 * l); }, magic(o, l, r) { for (let i = 0; i < 4; i++) tone(o, 'triangle', [660, 880, 1109, 1319][i] * r, [660, 880, 1109, 1319][i] * r * 1.02, .14, .15 * l, i * .035); air(o, 'bandpass', 900, 3600, 2, .24, .18 * l, 0, .05); },
    burst(o) { air(o, 'lowpass', 3200, 150, 1, .34, .7); tone(o, 'triangle', 200, 40, .28, .6); for (let i = 0; i < 4; i++) tone(o, 'triangle', 1760 - i * 210, 1500 - i * 200, .1, .1, i * .04); }, zap(o) { for (let i = 0; i < 5; i++) tone(o, 'sawtooth', 1400 + Math.random() * 1800, 200, .045, .13, i * .028); air(o, 'highpass', 3000, 7000, 1, .18, .35); },
    coin(o, l) { const r = 1 + (last.coins = performance.now() - (last.coinAt || 0) < 500 ? Math.min(12, (last.coins || 0) + 1) : 0) * .035; last.coinAt = performance.now(); tone(o, 'square', 988 * r, 988 * r, .05, .085 * l); tone(o, 'square', 1319 * r, 1319 * r, .15, .085 * l, .05); }, heart(o) { [523, 659, 784, 1047].forEach((f, i) => tone(o, 'triangle', f, f, .16, .22, i * .06)); },
    nope(o) { tone(o, 'square', 170, 150, .08, .12); tone(o, 'square', 130, 110, .12, .12, .09); }, pick(o) { tone(o, 'square', 660, 880, .05, .09); }, buy(o) { [659, 784, 988, 1319].forEach((f, i) => tone(o, 'square', f, f, .09, .09, i * .05)); air(o, 'highpass', 6000, 9000, .7, .2, .12, .1); V.mip(1.1); }, cards(o) { for (let i = 0; i < 3; i++) { air(o, 'bandpass', 1500, 3200, 1.5, .09, .3, i * .09); tone(o, 'triangle', 440 * [1, 1.26, 1.5][i], 440 * [1, 1.26, 1.5][i], .18, .18, i * .09); } }, card(o) { [587, 740, 880, 1175].forEach((f, i) => tone(o, 'triangle', f, f, .2, .22, i * .045)); V.trill(); },
    open(o) { air(o, 'lowpass', 500, 1600, 2, .5, .35, 0, .1); [392, 523, 659, 784].forEach((f, i) => tone(o, 'triangle', f, f, .34, .2, .08 + i * .08)); }, stairs(o) { for (let i = 0; i < 5; i++) { tone(o, 'triangle', 300 + i * 70, 260 + i * 70, .06, .2, i * .11); air(o, 'lowpass', 800, 300, 1, .05, .2, i * .11); } },
    appear(o) { tone(o, 'sine', 110, 420, .4, .14); air(o, 'bandpass', 400, 1800, 4, .4, .14, 0, .15); }, groan(o) { voice(o, 'groan', .32, .85 + Math.random() * .3); }, squeak(o) { voice(o, 'squeak', .13, .9 + Math.random() * .3); }, flap(o) { air(o, 'bandpass', 300, 900, 1, .12, .3); }, squish(o, l, r) { air(o, 'lowpass', 900 * r, 200, 4, .14, .5 * l); tone(o, 'sine', 170 * r, 420 * r, .12, .3 * l); },
    warn(o, l, r) { tone(o, 'square', 740 * r, 740 * r, .07, .09); tone(o, 'square', 740 * r, 740 * r, .07, .09, .11); }, roar(o, l, r) { voice(o, 'roar', .85 * l, r); air(o, 'lowpass', 500, 120, 1, .9, .45 * l, 0, .1); }, stomp(o) { tone(o, 'triangle', 130, 28, .4, 1); air(o, 'lowpass', 900, 70, 1, .38, .9); }, puff(o) { air(o, 'bandpass', 500, 1400, .8, .12, .5); },
    boom(o, l, r) { air(o, 'lowpass', 1600 * r, 90, 1, .3, .7 * l); tone(o, 'triangle', 140 * r, 35, .28, .7 * l); }, blast(o) { air(o, 'lowpass', 4000, 60, .8, 1.1, 1); tone(o, 'triangle', 160, 24, .9, 1); }, bossdown(o) { F.crit(o, 1, .6); tone(o, 'sawtooth', 320, 40, .9, .25); voice(o, 'roar', .7, 1.3); }, life(o) { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(o, 'triangle', f, f * 1.01, .4, .24, i * .07)); V.trill(); },
  };
  return {
    // another game's own effects, made with the same tools (Nine Lives)
    add(more) { Object.assign(F, more({ tone, air, voice })); },
    play(name, pan = 0, loud = 1, high = 1) { wake(); if (!ctx || ctx.state !== 'running' || host.quiet()) return; const now = performance.now(); if (now - (last[name] || 0) < 28) return; last[name] = now; try { F[name](out(pan), loud, high * (.96 + Math.random() * .08)); } catch (e) { console.error(e); } },
    meow(name) { if (!ctx || ctx.state !== 'running' || host.quiet()) return; V[name](.94 + Math.random() * .12); },
    music(name, place = 0) { wake(); const s = [0, 0, 3, 2][place]; if (name === wanted && s === shift) return; const mine = ++turn; shift = s; song = null; wanted = name; if (!ctx) return; if (!name) { glide(music.gain, 0, 1.2); return; }
      glide(music.gain, 0, .15); cats.learn(name, s).then(() => { if (mine !== turn) return; song = name; n = 0; at = ctx.currentTime + .12; cats.tempo(SONGS[name]); music.gain.cancelScheduledValues(ctx.currentTime); music.gain.setValueAtTime(.62, ctx.currentTime + .1); warm(); }); },
    heat(h) { heat = h; warm(); },
    // the vacuum cleaner's motor
    hum(on) { if (!ctx) return; if (hummer) { const h = hummer; hummer = null; glide(h.g.gain, 0, .2); for (const s of h.all) s.stop(ctx.currentTime + .5); } if (!on || host.quiet()) return; const g = ctx.createGain(), a = ctx.createOscillator(), b = ctx.createBufferSource(), f = ctx.createBiquadFilter(), low = ctx.createBiquadFilter(); a.type = 'sawtooth'; a.frequency.setValueAtTime(60, ctx.currentTime); a.frequency.exponentialRampToValueAtTime(185, ctx.currentTime + .7); low.frequency.value = 700; b.buffer = noises.white; b.loop = true; f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = .6; g.gain.value = 0; a.connect(low).connect(g); b.connect(f).connect(g); g.connect(sfx); a.start(); b.start(); glide(g.gain, .3, .3); hummer = { g, all: [a, b] }; },
    mute() { if (ctx) glide(master.gain, host.quiet() ? 0 : .85, .05); },
    rest(on) { resting = on; if (!ctx) return; if (on) { this.hum(false); ctx.suspend().catch(() => {}); } else ctx.resume().catch(() => {}); },
    state: () => ({ ctx: ctx?.state, song, n, heat, timer }),
  };
}
