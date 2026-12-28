// The Magpies: hoods up, white scarves, fond of shiny things. They hang about in alleys, warn you once, and then come at you together.
import { LINES } from '/game-city/talk.js?v=20261228214635';
import { turn } from '/game-city/crowd.js?v=20261228214635';
const R = Math.random, clamp = (v, a, b) => v < a ? a : v > b ? b : v, BLOW = ['jab', 'cross', 'hookL', 'hookR', 'upper'];
export class Gang {
  constructor(G) { this.G = G; this.packs = []; this.t = 0; this.quiet = 4; this.beaten = 0; }
  // Is this a gap between buildings? Walls close on both sides, open at an end, off the road.
  alley(x, z) {
    const S = this.G.space, y = S.ground(x, z); if (S.clear(x, z, .9, y)) return null; const n = this.G.roads.nearest(x, z, 14); if (n && n.d < 1.5) return null; let best = null; for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI, c = Math.cos(a), s = Math.sin(a), d1 = S.ray(x, y + 1.2, z, c, 0, s, 9), h1 = S.hit && S.hit.house, d2 = S.ray(x, y + 1.2, z, -c, 0, -s, 9), h2 = S.hit && S.hit.house; if (h1 && h2 && d1 + d2 < 13 && d1 + d2 > 2.4) { const w = d1 + d2; if (!best || w < best.w) best = { w, a: a + Math.PI / 2, x: x + c * (d1 - d2) / 2, z: z + s * (d1 - d2) / 2, y }; } } if (!best) return null; const c = Math.cos(best.a), s = Math.sin(best.a); if (Math.max(S.ray(x, y + 1.2, z, c, 0, s, 12), S.ray(x, y + 1.2, z, -c, 0, -s, 12)) < 6) return null; return best;
  }
  // Four or five of them round a spot. o.angry: they come straight for you.
  pack(x, z, o = {}) {
    const G = this.G, n = o.n || 3 + (R() * 3 | 0), P = { x, z, y: o.y ?? G.space.ground(x, z), a: o.a || 0, all: [], angry: !!o.angry, warned: 0, t: 0, chat: 2 + R() * 3, mission: o.mission, name: o.name }; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + R() * .4, r = n < 3 ? .7 : 1.15; let px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (G.space.clear(px, pz, .3, P.y)) { px = G.space.px; pz = G.space.pz; } const q = G.crowd.add(R() < .68 ? 'magpie' : 'magpie2', px, pz, a + Math.PI, { y: P.y, mode: 'gang', nerve: 1, foul: true, ...(o.each || {}) }); q.gang = P; q.home = [px, pz]; q.kind = [3, 4, 0, 3, 4][i % 5]; q.cool = .6 + R(); q.club = o.clubs ? i < o.clubs : R() < .2; q.hp = o.hp || 62; P.all.push(q); } this.packs.push(P); return P;
  }
  up(q) { q.mode = 'gang'; this.rage(q.gang); }
  rage(P, line = LINES.attack) { if (P.angry) return; P.angry = true; P.t = 0; const q = P.all.find(q => !q.dead && !q.down); if (q) this.G.talk.say(q, line, 1); }
  step(dt) {
    const G = this.G, h = G.hero; this.t -= dt; this.quiet -= dt; for (const P of [...this.packs]) {
      P.t += dt; const live = P.all.filter(q => !q.dead && !q.gone), d = Math.hypot(P.x - h.x, P.z - h.z); if (!live.length) { this.packs.splice(this.packs.indexOf(P), 1); if (P.all.every(q => q.gone)) continue; this.beaten++; if (!P.mission) { G.play.say('Alley cleared'); G.missions?.score('alley'); const w = G.crowd.all.filter(q => q !== h && !q.gang && !q.cop && !q.dead && Math.hypot(q.x - h.x, q.z - h.z) < 30)[0]; if (w) G.talk.say(w, LINES.thanks, 1); } continue; }
      if (d > 170 && !P.mission) { for (const q of P.all) if (!q.gone) G.crowd.remove(q); this.packs.splice(this.packs.indexOf(P), 1); continue; }
      const near = Math.min(...live.map(q => Math.hypot(q.x - h.x, q.z - h.z) + Math.abs(q.y - h.y) * .6)), out = h.dead || G.play.inside && near > 5; if (!P.angry) { if (near < 15 && !P.warned && !out) { P.warned = 1; P.wt = 0; G.talk.say(live[R() * live.length | 0], LINES.warn, 1); } else if (P.warned) { P.wt += dt; if (near > 24) P.warned = 0; } if (!out && (near < 5.5 && P.warned && P.wt > .8 || near < 2.6)) this.rage(P); if (!P.warned && near < 30 && (P.chat -= dt) < 0) { P.chat = 4 + R() * 5; G.talk.say(live[R() * live.length | 0], LINES.idle); } }
      else { if ((near > 42 || out) && !P.keen) { P.angry = false; P.warned = 0; const q = live[0]; G.talk.say(q, LINES.chicken, 1); } else if ((P.chat -= dt) < 0) { P.chat = 3 + R() * 4; G.talk.say(live[R() * live.length | 0], LINES.taunt); } }
      // only two or three swing at a time; the rest circle
      const order = live.slice().sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z)); order.forEach((q, i) => { q.turnTo = i < 2 + (P.all.length > 5); q.rank = i; });
    }
    // fresh ones in the alleys near you
    if (this.t < 0) { this.t = .35; const free = this.packs.filter(p => !p.mission).length; if (free < 2 && this.quiet < 0 && !G.missions?.busy) for (let i = 0; i < 5; i++) { const a = R() * 6.283, d = 38 + R() * 75, A = this.alley(h.x + Math.cos(a) * d, h.z + Math.sin(a) * d); if (!A || this.packs.some(p => Math.hypot(p.x - A.x, p.z - A.z) < 60) || G.sees(A.x, A.z) && d < 60) continue; this.pack(A.x, A.z, { y: A.y, a: A.a }); this.quiet = 5; break; } }
  }
  think(q, dt) {
    const G = this.G, h = G.hero, P = q.gang; if (q.mode !== 'gang') return; q.cool -= dt; const go = (a, v) => { q.dir += turn(q.dir, a) * Math.min(1, dt * 9); q.v += (v - q.v) * Math.min(1, dt * 8); if (q.hit) q.v *= .3; const hit = q.move(dt, Math.cos(q.dir) * q.v, Math.sin(q.dir) * q.v); if (hit && q.moved < q.v * dt * .4) { q.side = (q.sideT = (q.sideT || 0) - dt) < 0 ? (q.sideT = .8, R() < .5 ? -1.2 : 1.2) : q.side; } else if (q.side) q.side *= .98; };
    if (!P.angry) { const dx = q.home[0] - q.x, dz = q.home[1] - q.z, d = Math.hypot(dx, dz); if (d > .5) { go(Math.atan2(dz, dx) + (q.side || 0), Math.min(1.6, d * 2)); q.a = q.dir; } else { q.v = 0; const w = P.warned && Math.hypot(h.x - q.x, h.z - q.z) < 24; q.face(w ? Math.atan2(h.z - q.z, h.x - q.x) : Math.atan2(P.z - q.z, P.x - q.x), dt, 5); q.idle = true; } return; }
    q.idle = false; const dx = h.x - q.x, dz = h.z - q.z, d = Math.hypot(dx, dz), a = Math.atan2(dz, dx), high = h.y - q.y; q.face(a, dt, 9); const boss = q.boss;
    if (high > 2.4 || h.down && d < 2) { if (d < 6) { q.v = 0; q.dir = a; if (boss && q.cool < 0 && high < 14 && d < 14) this.lob(q); return; } } const ring = q.turnTo ? .92 * Math.max(1, q.scale * .92) : 2.7 + (q.rank % 3) * .5; if (d > ring + .25) go(a + (q.side || 0) + (q.turnTo ? 0 : .35 * ((q.seed & 1) * 2 - 1)), Math.min(boss ? 5.4 : 4.9, (d - ring) * 3 + .4)); else if (d < ring - .4) { q.dir = a + Math.PI; q.v = 1.3; q.move(dt, Math.cos(q.dir) * 1.3, Math.sin(q.dir) * 1.3); } else if (!q.turnTo) { const s = (q.seed & 2) - 1; q.dir = a + 1.57 * s; q.v = .9; q.move(dt, Math.cos(q.dir) * .9, Math.sin(q.dir) * .9); } else q.v = 0;
    if (boss && q.cool < 0 && d > 6 && d < 22) return this.lob(q); if (q.turnTo && d < 1.35 * Math.max(1, q.scale) && Math.abs(high) < 1.1 && q.cool < 0 && !q.hit && !h.down) { q.hitWith(q.club ? 'bat' : BLOW[R() * (boss ? 5 : 4) | 0]); q.cool = boss ? .55 + R() * .5 : .9 + R() * 1.1; }
  }
  // The boss throws bins.
  lob(q) { const G = this.G, h = G.hero, d = Math.hypot(h.x - q.x, h.z - q.z) || 1, t = .55 + d * .035; q.cool = 2.6 + R(); q.hitWith('hookR'); G.missions?.throwBin(q.x + (h.x - q.x) / d * .9, q.y + 1.9, q.z + (h.z - q.z) / d * .9, (h.x + h.vel[0] * t * .6 - q.x) / t, (h.y + 1 - q.y - 1.9) / t + 4.9 * t, (h.z + h.vel[2] * t * .6 - q.z) / t); }
}
