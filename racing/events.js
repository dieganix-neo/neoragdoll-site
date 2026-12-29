// The events: a new track every day, drifting for points and drag races. No three.js and no page in here.
import { SPECIAL, sound } from '/racing/track.js?v=20261229155505';
import { DT } from '/racing/car.js?v=20261229155505';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const dice = seed => () => { seed = seed + 0x6D2B79F5 | 0; let v = Math.imul(seed ^ seed >>> 15, 1 | seed); v = v + Math.imul(v ^ v >>> 7, 61 | v) ^ v; return ((v ^ v >>> 14) >>> 0) / 4294967296; };

// ---------- the daily track ----------
// Bends round a middle point, nearer and further from it, so the road never meets itself. The start is always the same straight.
function loop(r) {
  const R = 215 + r() * 45, many = 10 + Math.floor(r() * 3), p = [[0, -190], [0, -60], [0, 90]], y0 = 6 + r() * 4, up = 5 + r() * 9, a = r() * 6.28, b = r() * 6.28; let was = 1;
  for (let i = 0; i < many; i++) { const f = .72 + (i / (many - 1)) * 4.85, near = was > .85 && r() < .72; was = near ? .5 + r() * .24 : .86 + r() * .36; p.push([-R + Math.cos(f) * R * was, -50 + Math.sin(f) * R * was]); }
  return p.map(([x, z], i) => [x, z, i < 3 ? y0 : y0 + up * (1 - Math.cos((i - 2) / (many + 1) * 6.283)) / 2 + 2 * Math.sin(i * 1.3 + a) + 2 * Math.sin(i * .7 + b)]);
}
const LANDS = { pine: 10.2, canyon: 17.5, aurora: 23 };
export const today = (now = Date.now()) => new Date(now).toISOString().slice(0, 10).replaceAll('-', '');   // the same day for everyone, by Greenwich
export function daily(day = today()) {
  const id = 'd' + day; if (SPECIAL[id]) return id;
  const r = dice(Number(day)); for (let k = 0; k < 8; k++) r();
  const land = Object.keys(LANDS)[Math.floor(r() * 3)], w = r(), h = r(), rules = { weather: w < .55 ? 'dry' : w < .82 ? 'rain' : 'fog', hour: h < .5 ? 'track' : h < .68 ? 'day' : h < .85 ? 'dusk' : 'night', wear: false, own: false };
  let points; do points = loop(r); while (!sound(points));
  SPECIAL[id] = { name: 'Daily track', about: 'A new one every day', land, hour: LANDS[land], wide: 7, room: 6.5, fastest: 24000, points, rules, seed: Number(day) % 9973 };
  return id;
}
export const MEDALS = ['', 'Bronze', 'Silver', 'Gold'], PAYS = [0, 150, 350, 700];
export const medal = (value, goals) => goals.filter(g => goals[0] > goals[2] ? value <= g : value >= g).length;   // goals: bronze, silver, gold
// What a lap takes a good driver here, from the speed the road allows; t.now says how wet it is
export const target = (t, grip = 1) => { let s = 0; for (let i = 0; i < t.n; i++) s += t.gap / (t.pace[i] < 60 ? t.pace[i] * Math.sqrt(grip) : t.pace[i]); return s * 1000; };
export const lapGoals = ms => [1.36, 1.22, 1.13].map(f => Math.round(ms * f / 100) * 100);

// ---------- drifting ----------
export const DRIFT = { pine: [8000, 20000, 40000], canyon: [8000, 20000, 40000], aurora: [10000, 24000, 48000] };   // two laps
export const makeDrift = () => ({ total: 0, run: 0, long: 0, rest: 0, best: 0, times: 1 });
// Points for speed and angle while the car slides on the road; a longer slide counts for more. Says when a run ends.
export function drift(d, c, wide) {
  const side = Math.abs(c.side), on = c.slide && side > 2.5 && c.speed > 9 && Math.abs(c.lat) < wide + .8 && !c.air;
  if (c.hit > .3) { const lost = d.run > 200; Object.assign(d, { run: 0, long: 0, rest: 0, times: 1 }); return lost ? 'lost' : ''; }
  if (on) { d.long += DT; d.rest = 0; d.times = Math.min(5, 1 + Math.floor(d.long / 1.4)); d.run += Math.min(side, 16) * c.speed * .9 * d.times * DT; }
  else if (d.run && (d.rest += DT) > .9) { const run = Math.round(d.run); d.total += run; d.best = Math.max(d.best, run); Object.assign(d, { run: 0, long: 0, rest: 0, times: 1 }); return run > 300 ? 'kept' : ''; }
  return '';
}

// ---------- the drag strip ----------
export const MILE = 402;   // a quarter of one, in metres
const TOPS = [19, 32, 46, 60, 76], PULL = [1.3, 1.08, .86, .7, .56];
export const GREEN = [.56, .8], RIGHT = [.86, .97];   // where the revs should be for the start, and to change gear
export const makeDrag = spec => ({ spec, gear: 0, rpm: .15, cut: 0, launch: 1, left: 0, v: 0, s: 0 });
export const rev = (d, gas) => { d.rpm += ((gas ? 1.03 : .1) - d.rpm) * DT * (gas ? 1.5 : 2.2); };
export function launch(d) { const r = d.rpm, how = r < GREEN[0] ? 'Slow start' : r > GREEN[1] ? 'Wheelspin' : 'Perfect start'; d.launch = r < GREEN[0] ? .45 + .4 * r / GREEN[0] : r > GREEN[1] ? .62 : 1.12; d.left = .9; return how; }
export function pull(d, gas, shift) {
  let said = ''; if (d.cut > 0) { d.cut -= DT; gas = 0; } else if (shift && d.gear < 4) { const r = d.rpm; said = r > RIGHT[1] ? 'Late' : r >= RIGHT[0] ? 'Perfect' : r > .72 ? 'Good' : 'Early'; d.gear++; d.cut = said === 'Perfect' ? .04 : said === 'Good' ? .15 : .28; if (said === 'Perfect') d.v += .8; }
  const top = TOPS[d.gear] * d.spec.top, r = d.v / top, torque = r >= 1 ? 0 : r > .92 ? 1.05 - (r - .92) * 4 : .62 + .47 * r; d.left -= DT;
  d.v = Math.max(0, d.v + (gas * 15 * d.spec.power * PULL[d.gear] * torque * (d.left > 0 ? d.launch : 1) - d.v * d.v * .0009 - (r > 1 ? 6 : 0)) * DT); d.s += d.v * DT;
  d.rpm += (clamp(d.left > .5 ? Math.max(r, .5) : r, .1, 1.03) - d.rpm) * Math.min(1, DT * 30); return said;
}
// Who waits on the strip. skill: how well they start and change gear
export const STRIP = [{ name: 'Volt', car: 'i3', k: '#f7d21a', skill: .36, parts: 0 }, { name: 'Mochi', car: 'hopper', k: '#ff6fae', skill: .7, parts: .9 }, { name: 'Fern', car: 'brute', k: '#2fae5c', skill: .82, parts: 1.2 }, { name: 'Vex', car: 'arrow', k: '#b7ff2a', skill: 1, parts: 2 }];
export function rival(d, skill, ms) {   // drives its own drag car
  const wait = 330 - skill * 230; if (ms < wait) return ''; if (!d.off) { d.off = true; d.rpm = skill > .7 ? .7 : .4; launch(d); }
  return pull(d, 1, d.rpm > .93 - (1 - skill) * .3);
}
