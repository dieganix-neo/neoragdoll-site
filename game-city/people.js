// People on foot. Everyone walks a loop of pavement that is known to be clear (game-city-src/people.py), one way round, so nobody walks through anybody.
// At a zebra or a set of lights some of them wait, cross when it is safe, and join the loop on the other side. No drawing here.
import { line, at } from '/game-city/traffic.js?v=20261228215037';
export class People {
  constructor(D, meta, traffic) {
    this.meta = meta; this.traffic = traffic; this.rnd = traffic.rnd; this.all = []; this.id = 0; this.on = new Map(); let o = 0; this.loops = Array.from(D.loop_n, n => { const l = line(D.loop_p.subarray(o * 2, (o + n) * 2)); o += n; l.links = []; return l; });
    this.links = []; for (let i = 0; i < D.link.length; i += 6) { const [a, sa, b, sb, kind, id] = D.link.subarray(i, i + 6), A = at(this.loops[a], sa, [0, 0]), B = at(this.loops[b], sb, [0, 0]), L = { a, sa, b, sb, kind, id, A, B, d: Math.hypot(B[0] - A[0], B[1] - A[1]) }; this.links.push(L); this.loops[a].links.push([sa, L, 1]); this.loops[b].links.push([sb, L, -1]); }
    this.grid = new Map(); const P = [0, 0]; this.loops.forEach((l, i) => { for (let s = 0; s < l.L; s += 24) { at(l, s, P); const k = (P[0] + 3072 >> 6) * 128 + (P[1] + 3072 >> 6), g = this.grid.get(k); g ? g.push(i, s) : this.grid.set(k, [i, s]); } });
  }
  crowd(i) { let l = this.on.get(i); if (!l) this.on.set(i, l = []); return l; }
  room(i, s, gap = 1.6) { const L = this.loops[i].L; for (const p of this.on.get(i) || []) { const d = Math.abs(p.s - s); if (Math.min(d, L - d) < gap) return false; } return true; }
  add(i, s) { if (!this.room(i, s, 2.4)) return null; const r = this.rnd, p = { id: ++this.id, loop: i, dir: i & 1 ? 1 : -1, s, pace: 1.1 + r() * .42, v: 0, walk: r(), seed: r() * 65536 | 0, x: 0, z: 0, a: 0, st: 0, link: null, way: 0, t: 0, wait: 0, px: 0, pz: 0 }; at(this.loops[i], s, this._p ||= [0, 0]); p.x = this._p[0]; p.z = this._p[1]; this.crowd(i).push(p); this.all.push(p); return p; }
  drop(p) { if (p.loop >= 0) { const l = this.on.get(p.loop); l.splice(l.indexOf(p), 1); } this.all.splice(this.all.indexOf(p), 1); }
  populate(x, z, want, near = 42, far = 118, tries = 4) {
    for (let i = this.all.length - 1; i >= 0; i--) { const p = this.all[i]; if (Math.hypot(p.x - x, p.z - z) > far + 25) this.drop(p); }
    const P = [0, 0]; for (let n = 0; n < tries && this.all.length < want; n++) { const a = this.rnd() * 6.283, d = near + Math.sqrt(this.rnd()) * (far - near), g = this.grid.get((x + Math.cos(a) * d + 3072 >> 6) * 128 + (z + Math.sin(a) * d + 3072 >> 6)); if (!g) continue; const k = (this.rnd() * g.length / 2 | 0) * 2, l = this.loops[g[k]], s = (g[k + 1] + this.rnd() * 24) % l.L; at(l, s, P); const D = Math.hypot(P[0] - x, P[1] - z); if (D >= near && D <= far) this.add(g[k], s); }
  }
  // Is every car either past the crossing or able to stop?
  safe(L, me) {
    const t = this.traffic, [e] = this.meta.zebra[L.id]; for (const lane of t.byEdge.get(e) || []) { const z = t.zeb.get(lane); if (!z) continue; for (const c of t.on.get(lane) || []) { const d = z[0] - 2.2 - c.s - c.h; if (d > -(5 + 2 * c.h) && d < (c.v < .4 ? .2 : c.v * c.v / 5 + 2.5)) return false; } for (const q of t.into(lane)) for (const c of t.on.get(t.nl + q) || []) { const d = z[0] - 2.2 + t.get(t.nl + q).L - c.s - c.h; if (d < c.v * c.v / 5 + 2.5) return false; } }
    if (me) for (const m of me) { const d = Math.hypot(m.x - (L.A[0] + L.B[0]) / 2, m.z - (L.A[1] + L.B[1]) / 2); if (d < 9 + Math.abs(m.v) * 1.6 && (Math.abs(m.v) > .6 || d < 6)) return false; } return true;
  }
  step(dt, me) {
    const P = [0, 0], Q = [0, 0], busy = this.traffic.zebraBusy; busy.fill(0);
    for (const p of this.all) {
      if (p.st === 0) {
        const l = this.loops[p.loop]; let gap = 9; for (const q of this.on.get(p.loop)) if (q !== p) { let d = (q.s - p.s) * p.dir; if (d < 0) d += l.L; if (d < gap) gap = d; }
        const v = Math.max(0, Math.min(p.pace, (gap - 1.15) * 1.6)); p.v += (v - p.v) * Math.min(1, dt * 6); let ds = p.v * dt; const s0 = p.s; p.s += ds * p.dir;
        for (const [s, L, w] of l.links) if ((s0 - s) * (p.s - s) <= 0 && s0 !== p.s && p.last !== L && this.rnd() < (L.kind ? .5 : .4)) { p.s = s; p.st = 1; p.link = L; p.way = w; p.wait = 0; break; }
        if (p.s < 0) p.s += l.L; else if (p.s >= l.L) p.s -= l.L; at(l, p.s, P); at(l, (p.s + p.dir * .5 + l.L) % l.L, Q); this.face(p, Q[0] - P[0], Q[1] - P[1], dt); p.x = P[0]; p.z = P[1];
      } else if (p.st === 1) {                   // waiting at the kerb
        const L = p.link, w = p.way; p.v = 0; p.wait += dt; this.face(p, (L.B[0] - L.A[0]) * w, (L.B[1] - L.A[1]) * w, dt); if (!L.kind) busy[L.id] = 1;
        if (p.wait > .7 && (L.kind ? this.traffic.walkOpen(L.id) : this.safe(L, me))) { p.st = 2; p.t = 0; p.go = false; const to = w > 0 ? L.b : L.a, l = this.loops[to]; p.to = to; p.ts = ((w > 0 ? L.sb : L.sa) + (to & 1 ? 1.35 : -1.35) + l.L) % l.L; p.end = at(l, p.ts, [0, 0]); p.far = Math.hypot(p.end[0] - p.x, p.end[1] - p.z); p.from = [p.x, p.z]; const c = this.on.get(p.loop); c.splice(c.indexOf(p), 1); p.loop = -1; } else if (p.wait > 75) { p.st = 0; p.last = L; }
      } else {                                   // crossing, keeping to the left of anyone coming the other way
        const L = p.link, w = p.way, A = p.from, B = p.end, D = p.far, ex = (B[0] - A[0]) / D, ez = (B[1] - A[1]) / D; if (!L.kind) busy[L.id] = 1; let ok = p.t < D - .95 || p.go || (p.go = this.room(p.to, p.ts, 1.9)); for (const q of this.all) if (q !== p && q.st === 2 && q.link === L && q.way === w && q.t > p.t && q.t - p.t < 1.1) ok = false;
        for (const c of this.traffic.cars) { const dx = p.x + ex * .75 - c.x, dz = p.z + ez * .75 - c.z; if (dx * dx + dz * dz > 49) continue; const co = Math.cos(c.a), si = Math.sin(c.a); if (Math.abs(dx * co + dz * si) < c.h + .45 && Math.abs(-dx * si + dz * co) < (c.bus ? 1.7 : 1.4)) ok = false; }      // a car has stopped on the crossing
        p.v = ok ? p.pace * (L.kind ? 1.3 : 1.12) : 0; p.t += p.v * dt; if (p.t >= D) { p.t = D; p.v = 0; if (this.room(p.to, p.ts, 1)) { p.st = 0; p.loop = p.to; p.s = p.ts; p.dir = p.to & 1 ? 1 : -1; p.last = L; p.link = null; this.crowd(p.to).push(p); } }
        const side = Math.min(1, p.t / 1.2, (D - p.t) / 1.2) * .75; p.x = A[0] + ex * p.t + ez * side; p.z = A[1] + ez * p.t - ex * side; this.face(p, ex, ez, dt);
      }
      // jump clear of a car that comes too close
      let tx = 0, tz = 0; if (me && !this.solid) for (const m of me) { const dx = p.x + p.px - m.x, dz = p.z + p.pz - m.z, f = dx * m.c + dz * m.s, s = -dx * m.s + dz * m.c, ahead = m.hx + .5 + Math.max(0, m.v) * .35; if (f > -m.hx - .5 - Math.max(0, -m.v) * .35 && f < ahead && Math.abs(s) < m.hz + .5 && Math.abs(m.v) > .3) { const g = (s < 0 ? -1 : 1) * (m.hz + .75 - Math.abs(s)); tx = -m.s * g; tz = m.c * g; p.scare = 1.5; } }
      if (tx || tz) { p.px += tx * Math.min(1, dt * 14); p.pz += tz * Math.min(1, dt * 14); } else if (p.scare > 0) p.scare -= dt; else { const k = Math.exp(-dt * 1.2); p.px *= k; p.pz *= k; }
      p.walk = (p.walk + p.v * dt / 1.42) % 1;
    }
  }
  face(p, dx, dz, dt) { const a = Math.atan2(dz, dx); let d = a - p.a; d = Math.atan2(Math.sin(d), Math.cos(d)); p.a += d * Math.min(1, dt * 8); }
}
