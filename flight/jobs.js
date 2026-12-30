// Work for a pilot: routes with passengers and cargo, photos, fires, rescues and races, and what they pay. No page here, so the tests can check it.
import { DOCKS, CARRIER, fits, along } from '/flight/ports.js?v=20261230031525';
import { aim } from '/flight/tower.js?v=20261230031525';
import { through } from '/flight/missions.js?v=20261230031525';
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const seeded = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/** What each plane costs, what it earns for each kilometre next to the Sparrow, and what it carries. */
export const TRADE = {
  sparrow: { price: 0, worth: 1, seats: 3 }, kite: { price: 800, worth: .5, seats: 0 }, swift: { price: 1500, worth: 1.2, seats: 1 }, heron: { price: 2500, worth: 1.8, seats: 6 }, hummingbird: { price: 4000, worth: 2.2, seats: 4 },
  kestrel: { price: 8000, worth: 3.4, seats: 1 }, pelican: { price: 20000, worth: 8, cargo: 9000 }, peregrine: { price: 30000, worth: 6, seats: 0 }, albatross: { price: 45000, worth: 15, seats: 150 },
};
export const money = n => '£' + Math.round(n).toLocaleString('en-GB');
export const fresh = () => ({ money: 300, planes: ['sparrow'], plane: 'sparrow', at: 'neo', done: 0, stars: 0 });
const SHOTS = [
  { name: 'Lighthouse Rock', x: -7200, z: 11600, y: 40, r: 60 }, { name: 'Longspan Bridge', x: 5400, z: 5700, y: 70, r: 330 }, { name: 'NEO City', x: 3000, z: -300, y: 110, r: 420 }, { name: 'the wind farm', x: 2100, z: 9600, y: 60, r: 420 },
  { name: 'the carrier', x: CARRIER.x, z: CARRIER.z, y: 25, r: 150 }, { name: 'Whisker Ridge airfield', x: -4700, z: -4300, y: 365, r: 330 }, { name: 'the crater', x: 9300, z: -8600, y: 760, r: 480 }, { name: 'Paw Beach', x: -10000, z: 7300, y: 12, r: 330 },
];
const WOODS = [['the woods west of NEO City', -580, 700], ['the woods below Whisker Ridge', -4480, -1300], ['Button Island', 7980, 6500], ['the woods by NEO International', -4120, 2700]];
const LOST = [['a sailing boat', 3300, 11200, true], ['a sailing boat', -9200, 10300, true], ['a climber', -1700, -6400], ['a hiker', 7900, -6500], ['a fisherman', 14000, 4200, true], ['a climber', -4300, -7300]];
/** The special missions. n picks one of several places. */
export const SPECIAL = {
  photo: { name: 'Photos from the air', plane: 'sparrow', about: 'Fly to three places, point the view at each one and press Photo.', pay: 420, word: 'Photo' },
  fire: { name: 'Forest fire', plane: 'heron', about: 'Skim over water to fill the tank, then drop the water on the fires.', pay: 700, word: 'Water' },
  rescue: { name: 'Search and rescue', plane: 'hummingbird', about: 'Find the orange smoke, hover low above it for five seconds, then fly to a runway.', pay: 750, word: '' },
  carrier: { name: 'Carrier landing', plane: 'kestrel', about: 'Land on a ship. Wheels down, flaps down, and touch down at the near end: the wires stop you.', pay: 900, word: '' },
  dock: { name: 'Mail for the docks', plane: 'heron', about: 'Take off, then land on the water at two docks and stop.', pay: 600, word: '' },
  race: { name: 'Air race', plane: 'swift', about: 'Ten gates round the islands against the clock.', pay: 500, word: '' },
};
export function special(kind, n = 0) {
  const s = SPECIAL[kind], r = seeded(n * 977 + kind.length * 31 + 5), job = { kind, n, ...s, from: 'neo', weather: 'fair', hour: 10.5 };
  if (kind === 'photo') { const list = [...SHOTS].sort((a, b) => dist(a, { x: -1300, z: 2900 }) - dist(b, { x: -1300, z: 2900 })), first = Math.floor(r() * 3); job.shots = [list[first], ...list.filter((_, i) => i !== first).sort(() => r() - .5).slice(0, 2)]; job.hour = [10.5, 18.9, 7][n % 3]; }
  if (kind === 'fire') { const [name, x, z] = WOODS[n % WOODS.length]; job.where = name; job.fires = Array.from({ length: 4 }, (_, i) => { const a = i * 1.57 + r(), d = 90 + r() * 150; return { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, hot: 1 }; }); job.weather = 'clear'; job.hour = [14, 19.3, 11][n % 3]; }
  if (kind === 'rescue') { const [who, x, z, sea] = LOST[n % LOST.length], a = r() * 6.28; job.who = who; job.sea = !!sea; job.lost = { x: x + Math.cos(a) * 500, z: z + Math.sin(a) * 500 }; job.area = { x, z, r: 1100 }; job.weather = ['rain', 'fair', 'windy'][n % 3]; }
  if (kind === 'carrier') { job.to = 'carrier'; job.weather = ['clear', 'fair', 'rain'][n % 3]; job.hour = [10.5, 20.2, 12][n % 3]; }
  if (kind === 'dock') { job.from = 'pawdock'; job.stops = [['palmdock', 'buttondock'], ['mittendock', 'palmdock'], ['buttondock', 'mittendock']][n % 3]; job.weather = ['fair', 'clear', 'windy'][n % 3]; }
  if (kind === 'race') { const turns = [[-1300, 2900], [500, 2300], [2300, 1500], [4200, 2000], [5400, 3700], [5200, 5400], [3500, 6700], [1200, 7000], [-900, 6200], [-2700, 5000], [-3100, 3400]], flip = n % 2; let list = turns.slice(1).map(([x, z]) => [x + (r() - .5) * 700, z + (r() - .5) * 700, 90 + r() * 170]); if (flip) list.reverse(); job.course = list; job.from = 'neo'; }
  return job;
}
const WHO = ['a family', 'two climbers', 'a chef', 'a band', 'a vet', 'a teacher', 'a film crew', 'a doctor', 'two surfers'], THINGS = ['fresh fish', 'the mail', 'medicine', 'spare parts', 'birthday cakes', 'seedlings', 'cat food', 'books'], SKIES = ['fair', 'fair', 'clear', 'windy', 'rain', 'fair', 'snow', 'fog', 'storm'];
/** The jobs on the board where the pilot is now. Finishing one brings new ones. */
export function board(c, strips, planes) {
  const s = planes[c.plane], T = TRADE[c.plane], r = seeded(c.done * 131 + c.at.length * 17 + c.at.charCodeAt(0)), here = strips.find(q => q.id === c.at) || strips[0], out = [];
  const list = strips.filter(q => q !== here && fits(c.plane, s.floats, s.rotor, q)).sort(() => r() - .5).slice(0, 4);
  for (const to of list) {
    const km = dist(here, to) / 1000, weather = SKIES[Math.floor(r() * Math.min(SKIES.length, 4 + c.done))], hard = { windy: 1.2, rain: 1.25, snow: 1.35, fog: 1.4, storm: 1.7 }[weather] || 1, people = T.seats && (c.plane === 'albatross' || r() < .6), n = c.plane === 'albatross' ? 60 + Math.floor(r() * 90) : 0;
    const what = c.plane === 'peregrine' ? 'a patrol' : people ? n ? `${n} passengers` : WHO[Math.floor(r() * WHO.length)] : THINGS[Math.floor(r() * THINGS.length)], cargo = c.plane === 'pelican' ? 4000 + Math.floor(r() * 6) * 1000 : c.plane === 'albatross' ? n * 95 : Math.round(planes[c.plane].mass * (.05 + r() * .1));
    out.push({ kind: 'trip', name: `${c.plane === 'peregrine' ? 'Fly' : 'Take'} ${what} to ${to.name}`, what, people, from: here.id, to: to.id, plane: c.plane, cargo, km, weather, hour: [8, 10.5, 13, 16, 18.9, 20.2, 22][Math.floor(r() * 7)], pay: Math.round((60 + km * 26) * T.worth * hard * (to.deck ? 1.6 : 1) / 10) * 10 });
  }
  const kinds = Object.keys(SPECIAL), first = Math.floor(r() * kinds.length); for (let i = 0; i < 2; i++) { const k = kinds[(first + i * 2 + 1) % kinds.length]; out.push({ ...special(k, Math.floor(r() * 12)), lent: !c.planes.includes(SPECIAL[k].plane) }); }
  return out;
}
/** What a flight costs in fuel and repairs. */
export function bill(a, used = 1 - a.fuel) { const w = TRADE[a.kind].worth, h = a.hurt; return { fuel: Math.round(used * 70 * Math.sqrt(w) / 5) * 5, repairs: Math.round((h.left + h.right + h.engine + h.engine2 + h.gear + h.flaps) * 160 * Math.sqrt(w) / 10) * 10 }; }

/** One job while it is flown. update() gives back a list of { say, sound }; done is set at the end: { stars, lines }. */
export class Mission {
  constructor(job, strips, height, end) {
    Object.assign(this, { job, strips, height, end }); this.time = 0; this.step = 0; this.done = null; this.rough = 0; this.tank = 0; this.held = 0; this.pics = []; this.aboard = false; this.sink = 0;
    this.list = job.stops ? job.stops.map(id => strips.find(s => s.id === id)) : job.to ? [strips.find(s => s.id === job.to)] : [];
    if (job.fires) { this.fires = job.fires.map(f => ({ ...f, y: height(f.x, f.z) })); this.drops = []; } if (job.lost) this.lost = { ...job.lost, y: height(job.lost.x, job.lost.z) };
    if (job.course) this.gates = job.course.map(([x, z, y], i, L) => { const a = L[Math.max(i - 1, 0)], b = L[Math.min(i + 1, L.length - 1)]; let g = 0; for (let u = -60; u <= 60; u += 60) for (let v = -60; v <= 60; v += 60) g = Math.max(g, height(x + u, z + v)); return { p: [x, g + y, z], r: 32, turn: Math.atan2(b[0] - a[0], b[1] - a[1]) }; });
  }
  get word() { return this.job.kind === 'fire' ? 'Water' : this.job.kind === 'photo' ? 'Photo' : ''; }
  get to() { return this.list[this.step] || (this.job.kind === 'rescue' && this.aboard ? this.hospital : null); }
  finish(stars, lines) { this.done = { stars, lines }; return { say: '', sound: 'done' }; }
  near(a) { let s = null, d = 1e9; for (const q of this.strips) { if (q.water || q.deck) continue; const e = Math.hypot(a.p[0] - q.x, a.p[2] - q.z); if (e < d) { d = e; s = q; } } return s; }
  stopped(a, s) { const [l, r] = along(s, a.p[0], a.p[2]); return a.ground && Math.hypot(...a.v) < 1.6 && Math.abs(l) < s.length / 2 + 60 && Math.abs(r) < s.width / 2 + 120; }
  /** see: { up, water: over water, act: button held, cam: { p, ahead } } */
  update(dt, a, see, before) {
    if (this.done) return []; const j = this.job, out = []; this.time += dt; if (!a.ground && see.up > 15) { this.rough = Math.max(this.rough, Math.abs(a.load - 1)); if (Math.abs(a.load - 1) > .8) this.shaken = (this.shaken || 0) + dt; } if (a.touch && a.wheels && a.touch !== this.felt) { this.felt = a.touch; this.sink = a.touch.sink; }
    if (j.kind === 'trip' || j.kind === 'carrier') { const s = this.list[0]; if (this.stopped(a, s)) { const feet = Math.round(this.sink * 197), soft = feet < 240, calm = (this.shaken || 0) < 1.2; out.push(this.finish(1 + (soft ? 1 : 0) + ((j.people || j.kind === 'carrier') ? (j.kind === 'carrier' ? feet < 420 ? 1 : 0 : calm ? 1 : 0) : this.hurt(a) < .1 ? 1 : 0), [['Touchdown', `${feet} ft/min`], ...(j.people ? [['Passengers', calm ? 'Happy' : 'A bit sick']] : [])])); } }
    if (j.kind === 'dock' && this.stopped(a, this.list[this.step])) { this.step++; if (this.step === this.list.length) out.push(this.finish(this.time < 520 ? 3 : this.time < 760 ? 2 : 1, [['Time', this.clock]])); else out.push({ say: `Mail delivered. Next: ${this.list[this.step].name}`, sound: 'gate' }); }
    if (j.kind === 'race') { const g = this.gates[this.step]; if (before && through(g, before, a.p)) { this.step++; if (this.step === this.gates.length) { let L = 0; for (let i = 1; i < this.gates.length; i++) L += Math.hypot(...this.gates[i].p.map((v, k) => v - this.gates[i - 1].p[k])); const par = L / 82 + 42; out.push(this.finish(this.time < par ? 3 : this.time < par * 1.2 ? 2 : 1, [['Your time', this.clock], ['For three stars', clock(par)]])); } else out.push({ sound: 'gate', n: this.step }); } }
    if (j.kind === 'photo') { const s = j.shots[this.step], q = this.frame(see.cam, s); this.shot = q; if (see.act && !this.was) { if (q.good < .25) out.push({ say: q.away > q.most ? `Too far from ${s.name}. Fly closer` : q.away < s.r * .7 ? 'Too close. Turn away and look back' : `${s.name[0].toUpperCase() + s.name.slice(1)} is not in the middle`, sound: 'tap' }); else { this.pics.push(q.good); this.step++; out.push({ sound: 'shutter', pic: s.name, say: `${q.good > .8 ? 'Great photo!' : q.good > .5 ? 'Good photo.' : 'That will do.'}${j.shots[this.step] ? ` Next: ${j.shots[this.step].name}` : ''}` }); if (this.step === j.shots.length) { const m = this.pics.reduce((x, y) => x + y, 0) / this.pics.length; out.push(this.finish(m > .78 ? 3 : m > .5 ? 2 : 1, j.shots.map((t, i) => [t.name[0].toUpperCase() + t.name.slice(1), Math.round(this.pics[i] * 100) + '%']))); } } } this.was = see.act; }
    if (j.kind === 'fire') this.burn(dt, a, see, out); if (j.kind === 'rescue') this.search(dt, a, see, out); return out;
  }
  hurt(a) { return Math.max(...Object.values(a.hurt)); }
  /** How well a place sits in the view. */
  frame(cam, s) { const d = [s.x - cam.p[0], s.y - cam.p[1], s.z - cam.p[2]], away = Math.hypot(...d), off = Math.acos(clamp((d[0] * cam.ahead[0] + d[1] * cam.ahead[1] + d[2] * cam.ahead[2]) / away, -1, 1)), most = s.r * 6 + 700; const size = away > most || away < s.r * .7 ? 0 : clamp(1.25 - away / most) * .5 + .5; return { away, off, most, good: off > .3 ? 0 : size * clamp(1.08 - (off / .3) ** 2) }; }
  burn(dt, a, see, out) {
    const wet = see.water, full = this.tank; if (wet && (a.spec.rotor ? see.up < 16 && a.speed < 12 : a.afloat && a.speed > 14 || see.up < 4 && a.speed > 14)) this.tank = Math.min(1, this.tank + dt * .34); if (full < 1 && this.tank >= 1) out.push({ say: 'The tank is full. Go to the fire', sound: 'gate' });
    a.cargo = this.tank * (a.spec.rotor ? 500 : 700); if (see.act && this.tank > 0 && !a.ground) { const k = Math.min(this.tank, dt * .55); this.tank -= k; const fall = Math.sqrt(2 * Math.max(see.up, 1) / 9.81) * 1.1; this.drops.push({ at: this.time + fall, k, x: a.p[0] + a.v[0] * fall * .72, z: a.p[2] + a.v[2] * fall * .72, high: see.up }); }
    this.drops = this.drops.filter(d => { if (d.at > this.time) return true; for (const f of this.fires) { const e = Math.hypot(f.x - d.x, f.z - d.z); if (f.hot > 0 && e < 75) { f.hot -= d.k * 2.6 * (1 - e / 75) * clamp(1.35 - d.high / 260, .15, 1); if (f.hot <= .06) { f.hot = 0; const n = this.fires.filter(q => q.hot > 0).length; out.push({ say: n ? `One fire is out. ${n} to go` : '', sound: 'gate' }); } } } return false; });
    for (const f of this.fires) if (f.hot > 0) f.hot = Math.min(1, f.hot + dt * .0025); if (this.fires.every(f => f.hot <= 0)) out.push(this.finish(this.time < 420 ? 3 : this.time < 660 ? 2 : 1, [['Time', this.clock]]));
  }
  search(dt, a, see, out) {
    const L = this.lost; if (!this.aboard) { const d = Math.hypot(a.p[0] - L.x, a.p[2] - L.z); if (d < 1300 && !this.found) { this.found = true; out.push({ say: `Orange smoke! You found ${this.job.who}. Hover low above it`, sound: 'gate' }); } const ok = d < 17 && see.up < 32 && Math.hypot(...a.v) < 4.5; this.held = ok ? this.held + dt : Math.max(0, this.held - dt); if (this.held > 5) { this.aboard = true; this.hospital = this.near(a); out.push({ say: `${this.job.who[0].toUpperCase() + this.job.who.slice(1)} is safe. Fly to ${this.hospital.name}`, sound: 'done' }); } }
    else if (this.stopped(a, this.hospital)) out.push(this.finish(this.time < 480 ? 3 : this.time < 720 ? 2 : 1, [['Time', this.clock]]));
  }
  get clock() { return clock(this.time); }
  /** Where to go now: { p, word }. */
  target(a) {
    const j = this.job; if (this.done) return null; if (this.to) { const g = aim(this.to, this.end(this.to), a.p, this.height, a.spec.rotor); return g; } if (this.gates) { const g = this.gates[this.step]; return g && { p: g.p, gates: this.gates, next: this.step }; } if (j.shots) { const s = j.shots[this.step]; return s && { p: [s.x, s.y, s.z], word: 'Photo' }; }
    if (this.fires) { if (this.tank < .05) { const w = this.lake ||= this.wet(this.fires[0]); return { p: [w[0], 3, w[1]], word: 'Water' }; } let f = null, d = 1e9; for (const q of this.fires) { const e = Math.hypot(a.p[0] - q.x, a.p[2] - q.z); if (q.hot > 0 && e < d) { d = e; f = q; } } return f && { p: [f.x, f.y + 8, f.z], word: 'Fire' }; }
    if (this.lost) return this.found ? { p: [this.lost.x, this.lost.y + 6, this.lost.z], word: 'Smoke' } : { p: [this.job.area.x, this.height(this.job.area.x, this.job.area.z) + 60, this.job.area.z], word: 'Search here' }; return null;
  }
  /** The nearest long stretch of water. */
  wet(f) { for (let d = 200; d < 9000; d += 150) for (let i = 0; i < 24; i++) { const x = f.x + Math.cos(i * .2618) * d, z = f.z + Math.sin(i * .2618) * d; let ok = true; for (let k = 0; k < 9 && ok; k++) ok = this.height(x + Math.cos(k * .785) * (k ? 260 : 0), z + Math.sin(k * .785) * (k ? 260 : 0)) <= 0; if (ok) return [x, z]; } return [f.x, f.z]; }
  get line() {
    const j = this.job, k = j.kind; if (k === 'race') return `Gate ${Math.min(this.step + 1, this.gates.length)} of ${this.gates.length}   ${this.clock}`; if (k === 'photo') return `Photo ${Math.min(this.step + 1, 3)} of 3   ${j.shots[Math.min(this.step, 2)].name}`; if (k === 'fire') return `Fires ${this.fires.filter(f => f.hot > 0).length}   Water ${Math.round(this.tank * 100)}%   ${this.clock}`; if (k === 'rescue') return this.held > .1 && !this.aboard ? `Hold still ${Math.max(0, 5 - this.held).toFixed(1)}` : this.aboard ? `To ${this.hospital.name}   ${this.clock}` : `Look for orange smoke   ${this.clock}`; return `${j.what ? j.what[0].toUpperCase() + j.what.slice(1) + ' to' : 'To'} ${this.to?.name || ''}`;
  }
}
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
