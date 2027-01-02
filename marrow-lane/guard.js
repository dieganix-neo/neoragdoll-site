// The Signalman: what he sees and hears, where he goes, and the colour of his lamp. No browser needed, so the tests can run him.
import { reach, down, slide, sees, floorAt, cellOf, doors, doorMiddle, beat, zoneAt } from '/marrow-lane/map.js?v=20270102020456';
export const LEVELS = {
  easy: { name: 'Quiet night', hunt: 2.9, walk: 1.1, sight: .72, hear: .65, search: 6, rest: 50 },
  normal: { name: 'Night shift', hunt: 3.4, walk: 1.3, sight: 1, hear: 1, search: 9, rest: 32 },
  hard: { name: 'Blackout', hunt: 3.95, walk: 1.6, sight: 1.25, hear: 1.25, search: 13, rest: 15 },
};
const pick = a => a[Math.floor(Math.random() * a.length)];
export class Guard {
  constructor(level = 'normal') { this.news = []; this.k = LEVELS[level] || LEVELS.normal; this.x = 0; this.z = 0; this.y = 0; this.yaw = 0; this.speed = 0; this.away(); }
  /** green: walking his round, amber: heard something, red: he has seen you */
  get lamp() { return this.colour || (this.state === 'hunt' ? 'red' : this.state === 'listen' || this.state === 'search' ? 'amber' : 'green'); }
  get here() { return this.state !== 'away'; }
  away() { this.state = 'away'; this.colour = null; this.speed = 0; this.seen = 99; this.fury = false; this.rest = 0; this.t = 0; }
  stand(x, z, yaw) { this.state = 'stand'; this.x = x; this.z = z; this.y = floorAt(x, z); this.yaw = yaw; this.speed = 0; }
  begin(x, z) { this.x = x; this.z = z; this.y = floorAt(x, z); this.seen = 99; this.rest = 0; this.wait = 0; this.stuck = 0; this.roam(); }
  /** Comes in at a place on his round that you can't see, some way off. */
  enter(you, least = 24) {
    const far = reach(you.x, you.z), all = beat.map(p => ({ p, d: far[cellOf(...p)] })).filter(o => o.d < 999 && !sees(o.p[0], o.p[1], you.x, you.z));
    const ok = all.filter(o => o.d >= least && o.d < least + 40), o = ok.length ? pick(ok) : all.sort((a, b) => b.d - a.d)[0]; if (o) this.begin(...o.p);
  }
  aim(x, z) { this.to = [x, z]; this.far = reach(x, z); }
  roam(you, map) {
    this.state = 'roam'; this.wait = 1 + Math.random() * 2; let all = beat;
    if (map) { const near = beat.filter(p => { const d = map[cellOf(...p)]; return this.rest > 0 ? d > 28 && d < 999 : d < 30; }); if (near.length && Math.random() < (this.k === LEVELS.hard ? .8 : .55)) all = near; }
    const mine = reach(this.x, this.z); all = all.filter(p => mine[cellOf(...p)] < 999 && Math.hypot(p[0] - this.x, p[1] - this.z) > 3); this.aim(...(all.length ? pick(all) : [this.x, this.z]));
  }
  hunt(you) { if (this.state !== 'hunt') { this.state = 'hunt'; this.news.push('hunt'); this.wait = .55; } this.last = [you.x, you.z]; this.t = 0; }
  /** you: x, z, light 0 to 1 (how easy to see), noise (how many metres it carries), hidden. Returns what happened. */
  update(dt, you) {
    this.news = []; if (this.state === 'away' || this.state === 'stand') return this.news;
    this.t += dt; this.seen += dt; this.rest = Math.max(0, this.rest - dt); this.wait = Math.max(0, this.wait - dt); this.think = (this.think || 0) - dt;
    if (this.think <= 0 || !this.map) { this.think = .35; this.map = reach(you.x, you.z); }
    const d = this.map[cellOf(this.x, this.z)], dx = you.x - this.x, dz = you.z - this.z, flat = Math.hypot(dx, dz), level = Math.abs(floorAt(you.x, you.z) - this.y);
    const face = flat ? (dx * -Math.sin(this.yaw) + dz * -Math.cos(this.yaw)) / flat : 1, range = (3.5 + 14 * you.light) * this.k.sight;
    const clear = sees(this.x, this.z, you.x, you.z), looks = !you.hidden && clear && (this.state === 'hunt' ? flat < range + 7 : flat < range && face > .2 || flat < 1.6);
    if (looks) { if (this.state !== 'hunt') this.notice = (this.notice || 0) + dt * (flat < 5 ? 3.5 : 1.6); if (this.state === 'hunt' || this.notice > .5) { this.hunt(you); this.seen = 0; this.watched = true; } } else this.notice = Math.max(0, (this.notice || 0) - dt);
    if (you.hidden && this.watched && this.seen > .35 && this.lost !== you.hidden) { this.lost = you.hidden; this.found = you.hiddenFor > this.seen - .3; }
    if (!you.hidden) { this.lost = null; this.found = false; }
    if (this.fury && !you.hidden) this.hunt(you);
    // Noise. In a hunt it keeps him on the trail, otherwise he comes to look
    if (!you.hidden && !looks && you.noise * this.k.hear > d) { if (this.state === 'hunt') { this.last = [you.x, you.z]; this.t = Math.min(this.t, 1); } else if (this.rest < this.k.rest * .6) { if (this.state !== 'listen') this.news.push('heard'); this.state = 'listen'; const s = Math.min(3, d / 6); this.aim2(you.x + (Math.random() - .5) * s, you.z + (Math.random() - .5) * s, you); this.t = 0; } }
    let speed = this.k.walk;
    if (this.state === 'hunt') {
      speed = this.k.hunt * (this.fury ? 1.03 : 1); if (this.aimed !== this.last) { this.aimed = this.last; this.aim(...this.last); }
      const gone = Math.hypot(this.last[0] - this.x, this.last[1] - this.z) < 1.3;
      if (you.hidden && this.found && flat < 1.7 && clear) { this.news.push('dragged'); return this.news; }
      if ((gone && this.seen > .6 && !this.found) || this.t > 14) { this.state = 'search'; this.t = 0; this.tries = 0; this.news.push('lost'); this.nearby(); }
    } else if (this.state === 'listen') { speed = this.k.walk * 1.6; if (this.arrived() || this.t > 25) { this.state = 'search'; this.t = this.k.search * .4; this.nearby(); } }
    else if (this.state === 'search') { speed = this.k.walk * 1.35; if (this.arrived()) { if (this.t > this.k.search) { this.rest = this.k.rest; this.watched = false; this.roam(you, this.map); this.news.push('calm'); } else { this.wait = .8 + Math.random(); this.nearby(); } } }
    else if (this.arrived() || this.t > 60) { this.t = 0; this.roam(you, this.map); }
    if (!you.hidden && flat < .95 && level < 1 && clear) { this.news.push('caught'); return this.news; }
    this.walk(dt, speed, flat < 2.2 && this.state === 'hunt' && clear && !you.hidden && level < .4 ? [you.x, you.z] : null); return this.news;
  }
  aim2(x, z, you) { this.aim(...(zoneAt(x, z) && !zoneAt(x, z).wall ? [x, z] : [you.x, you.z])); }
  arrived() { return !this.to || Math.hypot(this.to[0] - this.x, this.to[1] - this.z) < .9 || (this.far && this.far[cellOf(this.x, this.z)] < 1.1); }
  nearby() { const mine = reach(this.x, this.z, 'guard', 9), all = []; for (let i = 0; i < 24; i++) { const x = this.x + (Math.random() - .5) * 14, z = this.z + (Math.random() - .5) * 14, k = cellOf(x, z); if (k >= 0 && mine[k] < 9 && mine[k] > 2) all.push([x, z]); } if (all.length) this.aim(...pick(all)); }
  walk(dt, speed, straight) {
    if (this.wait > 0 && this.state !== 'hunt' || this.state === 'hunt' && this.wait > 0) { this.speed = 0; return; }
    const p = straight ? { x: straight[0], z: straight[1] } : this.far && down(this.far, this.x, this.z, .3); if (!p) { this.speed = 0; return; }
    // A shut door on the way: he takes a moment to open it
    for (const o of doors) if (o.open < .6 && !o.locked) { const [mx, mz] = doorMiddle(o), a = o.d === 'h' ? [Math.abs(this.x - mx) < o.len / 2 + .2, this.z - mz] : [Math.abs(this.z - mz) < o.len / 2 + .2, this.x - mx], ahead = o.d === 'h' ? (p.z - o.z) * (this.z - o.z) : (p.x - o.x) * (this.x - o.x); if (a[0] && Math.abs(a[1]) < 1.1 && (ahead <= 0 || Math.abs(a[1]) < .45)) { if (!o.want) { o.want = 1; this.news.push('door'); this.opened = o; } this.wait = .25; this.speed = 0; return; } }
    const dx = p.x - this.x, dz = p.z - this.z, l = Math.hypot(dx, dz) || 1, m = Math.min(l, speed * dt), ox = this.x, oz = this.z;
    slide(this, dx / l * m, dz / l * m, .28, 'guard', 1.3); const moved = Math.hypot(this.x - ox, this.z - oz); this.speed = moved / Math.max(dt, .001);
    const want = Math.atan2(-dx, -dz); let turn = want - this.yaw; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); this.yaw += Math.max(-1, Math.min(1, turn)) * Math.min(1, dt * 7);
    const f = floorAt(this.x, this.z); this.y += (f - this.y) * Math.min(1, dt * 9);
    this.stuck = moved < m * .25 ? (this.stuck || 0) + dt : 0; if (this.stuck > .8) { this.stuck = 0; const q = down(this.far, Math.floor(this.x) + .5, Math.floor(this.z) + .5, 0); if (q) { this.x = Math.floor(this.x) + .5; this.z = Math.floor(this.z) + .5; } if (!q || Math.random() < .3) { if (this.state === 'hunt') { this.x = q?.x ?? this.x; this.z = q?.z ?? this.z; } else this.roam(null, this.map); } }
  }
}
