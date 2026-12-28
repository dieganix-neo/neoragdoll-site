// The traffic. No drawing here, so the same code runs in the game and in the test (game-city-src/test-traffic.mjs).
// Every car keeps its distance from the one ahead, books its way through a junction before entering it, gives way,
// waits at red lights and at zebra crossings, and only goes where a lane and a permitted turn let it.
const MPH = .44704, TW = Math.PI * 2;
export const CTL = ['free', 'signal', 'give', 'stop', 'ring'];
export const LEN = { car: 2.28, bus: 5.1 };
export function line(p) { const n = p.length / 2, d = new Float32Array(n); for (let i = 1; i < n; i++) d[i] = d[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]); return { p, d, L: d[n - 1] }; }
export function at(l, s, out) { const { p, d } = l; let a = 0, b = d.length - 1; if (b < 1) { out[0] = p[0]; out[1] = p[1]; return out; } while (b - a > 1) { const m = (a + b) >> 1; d[m] <= s ? a = m : b = m; } const t = (s - d[a]) / (d[b] - d[a] || 1); out[0] = p[a * 2] + (p[b * 2] - p[a * 2]) * t; out[1] = p[a * 2 + 1] + (p[b * 2 + 1] - p[a * 2 + 1]) * t; return out; }

export class Traffic {
  constructor(T, meta, seed = 1) {
    this.meta = meta; this.time = 0; this.cars = []; this.on = new Map(); this.id = 0; let q = seed; this.rnd = () => { q = q + 0x6D2B79F5 | 0; let t = Math.imul(q ^ q >>> 15, 1 | q); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const nl = T.lane_n.length, nt = T.turn_i.length / 6; this.nl = nl; this.nt = nt; this.T = T; this.seg = new Array(nl + nt); let o = 0;
    this.next = Array.from({ length: nl }, () => []); this.uo = new Map(); let u = 0, uo = 0;
    for (let i = 0; i < nl; i++) { const n = T.lane_n[i]; this.seg[i] = line(T.lane_p.subarray(o * 2, (o + n) * 2)); o += n; }
    this.xo = new Uint32Array(nt + 1); for (let t = 0; t < nt; t++) { this.next[T.turn_i[t * 6]].push(t); this.xo[t + 1] = this.xo[t] + T.cross_n[t]; if (T.turn_i[t * 6 + 3] === 3) { this.uo.set(t, [uo, T.uturn_n[u]]); uo += T.uturn_n[u++]; } }
    const cls = meta.classes, E = T.edge_i; this.cls = i => cls[E[T.lane_i[i * 4] * 5 + 2]]; this.vmax = new Float32Array(nl); for (let i = 0; i < nl; i++) this.vmax[i] = E[T.lane_i[i * 4] * 5 + 4] * MPH;
    this.held = new Map();                       // turn -> cars that have booked it and are not yet clear
    this.sig = new Map(); for (const s of meta.signals) this.sig.set(s.n, s); this.vt = new Map();
    // where the zebra crossings cut each lane
    this.zeb = new Map(); this.zebraBusy = new Uint8Array(meta.zebra.length); const eo = new Uint32Array(T.edge_n.length + 1); for (let i = 0; i < T.edge_n.length; i++) eo[i + 1] = eo[i] + T.edge_n[i]; this.eo = eo; const byEdge = new Map(); for (let i = 0; i < nl; i++) { const e = T.lane_i[i * 4]; byEdge.has(e) ? byEdge.get(e).push(i) : byEdge.set(e, [i]); } this.byEdge = byEdge;
    const P = [0, 0]; meta.zebra.forEach(([e, d], z) => { at(this.edge(e), d, P); for (const i of byEdge.get(e) || []) this.zeb.set(i, [this.project(i, P[0], P[1])[0], z]); });
    this.stops = new Map(); meta.stops.forEach(([x, z, s, e]) => { let b = null; for (const i of byEdge.get(e) || []) { const [t, d] = this.project(i, x, z); if (!b || d < b[1]) b = [i, d, t]; } if (b) this.stops.set(b[0], b[2]); });
    // lanes by 128 m square, for putting cars on the road
    this.grid = new Map(); for (let i = 0; i < nl; i++) { const l = this.seg[i]; if (l.L < 16) continue; for (let s = 8; s < l.L - 8; s += 40) { at(l, s, P); const k = (P[0] + 3072 >> 7) * 64 + (P[1] + 3072 >> 7), g = this.grid.get(k); g ? g.push(i, s) : this.grid.set(k, [i, s]); } }
  }
  edge(e) { return line(this.T.edge_p.subarray(this.eo[e] * 2, this.eo[e + 1] * 2)); }
  project(i, x, z) { const { p, d } = this.seg[i]; let b = [0, 1e9]; for (let k = 0; k < d.length - 1; k++) { const ax = p[k * 2], az = p[k * 2 + 1], ex = p[k * 2 + 2] - ax, ez = p[k * 2 + 3] - az, l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)), D = Math.hypot(ax + ex * t - x, az + ez * t - z); if (D < b[1]) b = [d[k] + t * Math.sqrt(l2), D]; } return b; }
  get(i) {
    const g = this.seg[i]; if (g) return g; const t = i - this.nl, T = this.T; let l; if (this.uo.has(t)) { const [o, n] = this.uo.get(t); l = line(T.uturn_p.subarray(o * 2, (o + n) * 2)); } else { const b = T.turn_p.subarray(t * 8, t * 8 + 8), n = 11, p = new Float32Array(n * 2); for (let k = 0; k < n; k++) { const s = k / (n - 1), r = 1 - s, A = r * r * r, B = 3 * r * r * s, C = 3 * r * s * s, D = s * s * s; p[k * 2] = A * b[0] + B * b[2] + C * b[4] + D * b[6]; p[k * 2 + 1] = A * b[1] + B * b[3] + C * b[5] + D * b[7]; } l = line(p); } return this.seg[i] = l;
  }
  // how fast a car can take a turn, from its tightest bend
  bend(t) { let v = this.vt.get(t); if (v) return v; const { p, d } = this.get(this.nl + t); let k = 1e-3; for (let i = 1; i < d.length - 1; i++) { let a = Math.atan2(p[i * 2 + 3] - p[i * 2 + 1], p[i * 2 + 2] - p[i * 2]) - Math.atan2(p[i * 2 + 1] - p[i * 2 - 1], p[i * 2] - p[i * 2 - 2]); a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); k = Math.max(k, a / Math.max(.2, (d[i + 1] - d[i - 1]) / 2)); } v = Math.max(2.6, Math.sqrt(2.3 / k)); this.vt.set(t, v); return v; }
  // 0 green, 1 amber, 2 red, 3 red and amber
  amber(node, edge) { const s = this.sig.get(node), g = s?.ph[edge]; return g ? Math.max(0, g[1] + 3 - (this.time + s.sh) % s.cy) : 0; }      // seconds of amber left
  light(node, edge) { const s = this.sig.get(node), g = s?.ph[edge]; if (!g) return 0; const t = (this.time + s.sh) % s.cy; if (t >= g[0] && t < g[1]) return 0; if (t >= g[1] && t < g[1] + 3) return 1; const b = (g[0] - t + s.cy) % s.cy; return b < 1.5 ? 3 : 2; }
  walkOpen(i) { const s = this.meta.signals[i], t = (this.time + s.sh) % s.cy; return t >= s.walk[0] && t < s.walk[0] + 2; }

  put(lane, s, bus) {
    const h = bus ? LEN.bus : LEN.car; for (const c of this.on.get(lane) || []) if (Math.abs(c.s - s) < c.h + h + 7) return null; const P = at(this.seg[lane], s, [0, 0]); for (const c of this.cars) if (Math.hypot(c.x - P[0], c.z - P[1]) < c.h + h + 6) return null; const c = { id: ++this.id, seg: lane, prev: -1, s, v: 0, h, bus, nt: -1, book: -1, tail: -1, wait: 0, stuck: 0, dwell: 0, seed: this.rnd() * 65536 | 0, eager: .86 + this.rnd() * .22, x: 0, z: 0, a: 0, brake: 0, ind: 0, off: null }; this.choose(c); c.v = this.vmax[lane] * .6 * Math.min(1, (this.seg[lane].L - s) / 40); this.enter(lane, c); this.cars.push(c); this.place(c); return c;
  }
  enter(seg, c) { const l = this.on.get(seg); l ? l.push(c) : this.on.set(seg, [c]); }
  leave(seg, c) { const l = this.on.get(seg), i = l.indexOf(c); l.splice(i, 1); if (!l.length) this.on.delete(seg); }
  free(t) { const n = this.held.get(t) - 1; n > 0 ? this.held.set(t, n) : this.held.delete(t); }
  remove(c) { this.leave(c.seg, c); if (c.book >= 0) this.free(c.book); if (c.tail >= 0) this.free(c.tail); this.cars.splice(this.cars.indexOf(c), 1); }
  choose(c) {
    const T = this.T, lane = c.seg, all = this.next[lane]; if (!all.length) { c.nt = -1; return; } let sum = 0; const w = all.map(t => { const b = T.turn_i[t * 6 + 1], k = T.turn_i[t * 6 + 3], busl = T.lane_i[b * 4 + 3]; let v = k === 3 ? .02 : k === 0 ? 2.2 : 1; const cl = this.cls(b); if (c.bus) { v *= k === 0 ? 40 : k === 3 ? .001 : .05; v *= busl ? 30 : cl === 'A' || cl === 'B' || cl[0] === 'r' ? 4 : .02; } else { if (busl) v *= .0005; v *= cl === 'hw' ? 1.6 : cl === 'A' ? 1.7 : cl === 'B' ? 1.3 : cl === 'S' ? .35 : 1; } sum += v; return v; });
    let r = this.rnd() * sum, i = 0; while (i < w.length - 1 && (r -= w[i]) > 0) i++; c.nt = all[i];
  }
  // May this car start the turn now?
  clear(c, t, dist) {
    const T = this.T, o = t * 6, node = T.turn_i[o + 2], ctl = T.turn_i[o + 4], p = T.turn_i[o + 5], b = T.turn_i[o + 1]; if (ctl === 1) { const l = this.light(node, T.lane_i[c.seg * 4]); if (l === 2 || l === 3) return false; if (l === 1 && (dist > c.v * c.v / 5.5 || c.v < 5)) return false; }
    // room to get right out of the junction on the far side
    const B = this.seg[b], q = this.on.get(b); let room = B.L; if (q) for (const k of q) room = Math.min(room, k.s - k.h + (k.v > 4 && k.s < B.L * .6 ? k.v * .7 : 0)); let slow = 0; if (q) for (const k of q) if (k.v < 3) slow = 1; if (slow) for (const y of this.into(b)) room -= (this.held.get(y) || 0) * (c.h * 2 + 1.9);   // cars already on their way need that room first
    const crossing = this.xo[t + 1] > this.xo[t]; if (crossing && room < c.h * 2 + 1.5 && !(B.L < c.h * 2 + 3 && !q)) return false;
    for (const s of this.next[c.seg]) if (s !== t && this.held.get(s) && this.sibling(c, s)) return false;
    const tl = this.get(this.nl + t).L, need = 2 + (tl + c.h) / Math.max(4, this.bend(t));
    for (let i = this.xo[t]; i < this.xo[t + 1]; i++) {
      const y = T.cross_i[i]; if (this.held.get(y)) return false; const py = T.turn_i[y * 6 + 5], a = T.turn_i[y * 6]; if (ctl === 1 || py < p) continue;
      for (const k of this.on.get(a) || []) { if (k.nt !== y) continue; const d = this.seg[a].L - k.s - k.h; if (py > p ? d < (c.stuck > 14 ? k.v * k.v / 5 + 5 : Math.max(9, k.v * need)) && !(k.v < .3 && k.wait > 4) : k.wait > c.wait + .01 && d < 4) return false; }
    }
    return true;
  }
  into(lane) { if (!this.prevs) { this.prevs = Array.from({ length: this.nl }, () => []); for (let t = 0; t < this.nt; t++) this.prevs[this.T.turn_i[t * 6 + 1]].push(t); } return this.prevs[lane]; }
  sibling(c, t) { for (const k of this.on.get(this.nl + t) || []) if (k.s - k.h < 9) return true; return false; }
  step(dt, me) {
    this.time += dt; const T = this.T, nl = this.nl, P = [0, 0];
    for (const c of this.cars) {
      if (c.panic > 0 && (c.panic -= dt) <= 0) c.eager = 1; if (c.shock > 0) c.shock -= dt; const lane = c.seg < nl, S = this.get(c.seg); let lim = lane ? this.vmax[c.seg] * c.eager : this.bend(c.seg - nl), gap = 1e9, vl = 0; if (c.bus) lim = Math.min(lim, 13); const lead = (g, v) => { if (g < gap) { gap = g; vl = v; } }; if (c.shock > 0) lead(.05, 0); c.held = false;
      for (const k of this.on.get(c.seg)) if (k !== c && k.s > c.s) lead(k.s - k.h - c.s - c.h, k.v);
      const slow = (v, d) => { lim = Math.min(lim, Math.sqrt(v * v + 2 * 2.1 * Math.max(0, d))); };
      if (lane) {
        const t = c.nt, end = S.L - c.s; if (t >= 0) {
          slow(this.bend(t), end); const ctl = T.turn_i[t * 6 + 4], stop = S.L - (ctl === 1 ? Math.min(5.3, S.L * .5) : ctl ? .9 : .5), d = stop - c.s - c.h;
          // booked, but held up before the line: hand the booking back so others can go
          if (c.book >= 0 && d > -1 && (c.v < .3 && c.stuck > 1.5 || ctl === 1 && (L => L && L < 3 && (d > (c.v < 3 ? -1 : c.v * c.v / (L === 1 ? 6 : 16)) || L === 1 && d > c.v * c.v / 11 && d > c.v * this.amber(T.turn_i[t * 6 + 2], T.lane_i[c.seg * 4])))(this.light(T.turn_i[t * 6 + 2], T.lane_i[c.seg * 4])))) { this.free(c.book); c.book = -1; }
          // a long wait at the front: try another way
          if (c.book < 0 && c.wait > 14 && this.next[c.seg].length > 1) { this.choose(c); c.wait = 3; c.acc = 0; c.gap = 0; continue; }
          if (c.book < 0) { const reach = Math.max(7, c.v * c.v / 3.4 + c.v * .5); if (ctl === 3 && c.wait < .6 && d < 12) lead(d + 2, 0); else if (d < reach && d > -c.h && !this.clear(c, t, d)) lead(d + 1.9, 0); else if (d < reach) { c.book = t; this.held.set(t, (this.held.get(t) || 0) + 1); } if (d < 1.2 && c.v < .4) c.wait += dt; }
          // cars that are just starting a different turn from this lane, and the far side
          for (const s of this.next[c.seg]) for (const k of this.on.get(nl + s) || []) if (s === t || k.s - k.h < 9) lead(end + k.s - k.h - c.h, k.v);
          const b = T.turn_i[t * 6 + 1], tl = this.get(nl + t).L; slow(this.vmax[b], end + tl); for (const k of this.on.get(b) || []) lead(end + tl + k.s - k.h - c.h, k.v);
        } else lead(S.L - c.s - c.h, 0);
        this.kerb(c, c.seg, 0, lead); if (t >= 0) this.kerb(c, T.turn_i[t * 6 + 1], end + this.get(nl + t).L, lead);
        const q = c.bus && this.stops.get(c.seg); if (q && c.dwell >= 0) { const d = q - c.s; if (d > -.5) { lead(d + 2.05, 0); if (d < 1.2 && c.v < .2) { c.dwell += dt; if (c.dwell > 7) c.dwell = -1; } } }
      } else {
        const t = c.seg - nl, b = T.turn_i[t * 6 + 1], end = S.L - c.s; slow(this.vmax[b], end); for (const k of this.on.get(b) || []) lead(end + k.s - k.h - c.h, k.v);
        this.kerb(c, b, end, lead);
      }
      // you, and anything else in the way
      if (me) for (const m of me) { if ((c.deck || '') !== (m.deck || '')) continue; const dx = m.x - c.x, dz = m.z - c.z, D = dx * dx + dz * dz; if (D > 3600) continue; const reach = Math.min(55, c.h + 5 + c.v * c.v / 4 + c.v); for (let u = c.h * .4; u < c.h + reach; u += 1.6) { this.ahead(c, u, P); const ex = P[0] - m.x, ez = P[1] - m.z, f = ex * m.c + ez * m.s, l = -ex * m.s + ez * m.c; if (Math.abs(f) < m.hx + 1.15 && Math.abs(l) < m.hz + 1.15) { const along = Math.max(0, m.v * (Math.cos(c.a) * m.c + Math.sin(c.a) * m.s)); lead(Math.max(.05, u - c.h - .4), along); c.held = true; break; } } }
      // the intelligent-driver rule: ease off as the gap closes, never touch
      const s0 = 1.9, dv = c.v - vl, want = s0 + Math.max(0, c.v * 1.15 + c.v * dv / (2 * Math.sqrt(1.9 * 2.6))); let a = 1.9 * (1 - Math.pow(c.v / Math.max(.5, lim), 4)); if (gap < 1e8) a -= 1.9 * (want / Math.max(.15, gap)) ** 2; a = Math.max(-8.5, Math.min(1.9, a)); if (gap < .25 && vl < c.v) a = -9; c.acc = a; c.gap = gap;
      c.brake += ((a < -.5 || c.v < .3 ? 1 : 0) - c.brake) * Math.min(1, dt * 9);
    }
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i], v0 = c.v; c.v = Math.max(0, c.v + c.acc * dt); let ds = (v0 + c.v) / 2 * dt; if (ds > c.gap) ds = Math.max(0, c.gap - .02); c.s += ds; c.moved = (c.moved || 0) + ds; c.stuck = c.v < .15 ? c.stuck + dt : 0; let S = this.get(c.seg);
      while (c.s >= S.L) {
        c.s -= S.L; this.leave(c.seg, c); c.off = c.prev; c.prev = c.seg; if (c.seg < nl) { const t = c.nt; if (c.book !== t) { if (c.book >= 0) this.free(c.book); this.held.set(t, (this.held.get(t) || 0) + 1); this.forced = (this.forced || 0) + 1; } if (c.tail >= 0) this.free(c.tail); c.tail = t; c.book = -1; c.seg = nl + t; c.wait = 0; } else { c.seg = T.turn_i[(c.seg - nl) * 6 + 1]; c.dwell = 0; this.choose(c); } this.enter(c.seg, c); S = this.get(c.seg);
      }
      if (c.tail >= 0 && c.seg < nl && c.s - c.h > .4) { this.free(c.tail); c.tail = -1; }
      const t = c.nt >= 0 ? T.turn_i[c.nt * 6 + 3] : 0; c.ind = c.seg < nl ? (S.L - c.s < 38 && t ? (t === 1 ? 1 : -1) : 0) : ((q => q ? (q === 1 ? 1 : -1) : 0)(T.turn_i[(c.seg - nl) * 6 + 3])); this.place(c);
    }
  }
  // stop for somebody at a zebra crossing on this lane, `before` metres before the lane begins
  kerb(c, lane, before, lead) { const z = this.zeb.get(lane); if (!z || !this.zebraBusy[z[1]]) return; const d = before + z[0] - 2.7 - (before ? 0 : c.s) - c.h; if (d > -1 && d > c.v * c.v / 9 - 1) lead(d + 1.8, 0); }
  // a point on the car's own path, u metres in front of its middle (or behind)
  ahead(c, u, out) { let s = c.s + u, g = c.seg, S = this.get(g); if (s < 0 && c.prev >= 0) { S = this.get(c.prev); s += S.L; if (s < 0 && c.off >= 0 && c.off !== null) { S = this.get(c.off); s += S.L; } return at(S, Math.max(0, s), out); } while (s > S.L) { let n; if (g < this.nl) { if (c.seg !== g || c.nt < 0) break; n = this.nl + c.nt; } else n = this.T.turn_i[(g - this.nl) * 6 + 1]; s -= S.L; g = n; S = this.get(g); } return at(S, s, out); }
  place(c) { const w = c.bus ? 2.9 : 1.32, A = this._a ||= [0, 0], B = this._b ||= [0, 0]; this.ahead(c, w, A); this.ahead(c, -w, B); c.x = (A[0] + B[0]) / 2; c.z = (A[1] + B[1]) / 2; c.a = Math.atan2(A[1] - B[1], A[0] - B[0]); }

  // Keep the streets round (x, z) busy: new cars join out of sight, distant ones are forgotten.
  populate(x, z, want, buses, opts = {}) {
    const near = opts.near ?? 190, far = opts.far ?? 340; for (let i = this.cars.length - 1; i >= 0; i--) { const c = this.cars[i], d = Math.hypot(c.x - x, c.z - z); if (d > far + 50 || c.stuck > 90 && d > 120 || c.stuck > 240 && d > 60) { if (d <= far + 50) this.jams = (this.jams || 0) + 1; this.remove(c); } }
    let nb = 0; for (const c of this.cars) nb += c.bus; const P = [0, 0]; for (let n = 0; n < (opts.tries ?? 3) && this.cars.length < want; n++) { const a = this.rnd() * TW, d = near + Math.sqrt(this.rnd()) * (far - near), g = this.grid.get((x + Math.cos(a) * d + 3072 >> 7) * 64 + (z + Math.sin(a) * d + 3072 >> 7)); if (!g) continue; const k = (this.rnd() * g.length / 2 | 0) * 2, i = g[k], s = g[k + 1], bus = !!this.T.lane_i[i * 4 + 3], cl = this.cls(i); if (bus && nb >= buses) continue; if (cl === 'S' && this.rnd() < .7 || cl === 'L' && this.rnd() < .4) continue; at(this.seg[i], s, P); const D = Math.hypot(P[0] - x, P[1] - z); if (D < near || D > far || this.seg[i].L < 26 && bus) continue; if (this.put(i, s, bus)) nb += bus; }
  }
}
