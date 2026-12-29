// The three tracks, and the maths every other file needs: where the road runs, how it bends, the fastest
// line round it and how fast each metre can be taken. No three.js here, so the tests can run it in Node.
// Metres everywhere. +y is up, a heading of 0 looks along +z, and "side" is to the driver's left.
export const STEP = 2;   // metres between two samples of the road

// points: x, z, height. wide: half the width of the road. room: from the edge of the road to the barrier.
// fastest: no lap can be quicker than this (milliseconds), so the leaderboard refuses it. hour: when it is raced.
export const TRACKS = {
  pine: { name: 'Pine Lake', about: 'Fast bends round the water', hour: 10.2, wide: 7, room: 7, fastest: 31000,
    points: [[0, -190, 6], [0, -60, 6], [2, 90, 7], [-14, 220, 10], [-90, 300, 14], [-200, 296, 17], [-268, 230, 15], [-262, 160, 12], [-262, 90, 11], [-320, 36, 9], [-430, 20, 11], [-520, -56, 15], [-520, -176, 19], [-430, -232, 17], [-330, -196, 11], [-250, -226, 7], [-220, -322, 5], [-130, -396, 4], [-30, -372, 5], [2, -290, 6]] },
  canyon: { name: 'Red Canyon', about: 'Over the bridge, under the arch', hour: 17.5, wide: 7, room: 6.5, fastest: 40000,
    points: [[0, -200, 8], [0, -70, 8], [0, 70, 8], [28, 190, 10], [120, 250, 14], [226, 214, 19], [262, 110, 21], [232, 40, 21], [170, 0, 21], [90, -4, 21], [-40, -6, 21], [-150, 10, 20], [-240, 74, 17], [-262, 170, 14], [-296, 226, 12], [-360, 232, 11], [-440, 190, 10], [-456, 90, 8], [-392, 0, 6], [-396, -110, 5], [-330, -196, 5], [-222, -190, 6], [-150, -240, 7], [-96, -322, 8], [-46, -352, 8], [-6, -310, 8]] },
  aurora: { name: 'Aurora Pass', about: 'Snow, hairpins and northern lights', hour: 23, wide: 6.6, room: 6, fastest: 47000,
    points: [[0, -170, 10], [0, -50, 10], [0, 80, 11], [-8, 190, 15], [-46, 226, 18], [-84, 190, 21], [-92, 90, 27], [-104, 10, 31], [-140, -24, 34], [-176, 10, 37], [-190, 110, 43], [-226, 220, 49], [-310, 270, 54], [-400, 230, 56], [-420, 150, 54], [-486, 116, 51], [-560, 130, 48], [-604, 90, 45], [-580, 30, 42], [-500, 0, 39], [-490, -60, 37], [-540, -110, 34], [-546, -196, 31], [-460, -250, 26], [-360, -206, 23], [-280, -120, 21], [-200, -150, 18], [-196, -250, 14], [-116, -316, 11], [-22, -274, 10]] },
};

// Tracks for the events, which aren't in the menus. land: whose scenery they use. dirt: loose ground with jumps this high.
export const SPECIAL = {
  strip: { name: 'Night strip', about: 'A quarter of a mile, two cars', land: 'canyon', hour: 21.6, wide: 7, room: 6.5, fastest: 1e9, finish: 402, points: [[0, -170, 8], [0, 30, 8], [0, 300, 8], [0, 580, 8], [0, 760, 8], [-50, 850, 8], [-130, 850, 8], [-180, 760, 8], [-180, 500, 8], [-180, 200, 8], [-180, -120, 8], [-130, -220, 8], [-50, -230, 8]] },
  gulch: { name: 'Dust Gulch', about: 'Dirt, dust and big jumps', land: 'canyon', hour: 16, wide: 7.5, room: 7, dirt: 2.3, fastest: 1e9,
    points: [[0, -190, 7], [0, -60, 7], [0, 90, 7], [-30, 210, 9], [-120, 260, 13], [-210, 210, 16], [-230, 110, 16], [-300, 50, 14], [-400, 90, 12], [-490, 40, 11], [-500, -70, 12], [-420, -130, 14], [-300, -110, 14], [-190, -140, 11], [-160, -240, 8], [-90, -310, 7], [-20, -285, 7]] },
  woods: { name: 'Mill Woods', about: 'A forest track after the rain', land: 'pine', hour: 8.4, wide: 7, room: 6.5, dirt: 1.9, fastest: 1e9,
    points: [[0, -190, 8], [0, -60, 8], [0, 90, 8], [-10, 220, 11], [-80, 300, 15], [-190, 290, 18], [-250, 210, 17], [-350, 200, 15], [-430, 270, 16], [-530, 240, 18], [-560, 130, 16], [-490, 50, 13], [-370, 60, 11], [-280, 20, 10], [-290, -90, 10], [-390, -150, 12], [-390, -260, 12], [-290, -310, 10], [-170, -280, 8], [-90, -330, 8], [-20, -300, 8]] },
};
export const defOf = id => TRACKS[id] || SPECIAL[id];
const mod = (i, n) => ((i % n) + n) % n;
const smooth = (a, times) => {   // each point leans towards its neighbours, over and over
  const n = a.length; let b = Float64Array.from(a), c = new Float64Array(n);
  for (let t = 0; t < times; t++) { c[0] = (b[n - 1] + 2 * b[0] + b[1]) / 4; for (let i = 1; i < n - 1; i++) c[i] = (b[i - 1] + 2 * b[i] + b[i + 1]) / 4; c[n - 1] = (b[n - 2] + 2 * b[n - 1] + b[0]) / 4; [b, c] = [c, b]; }
  for (let i = 0; i < n; i++) a[i] = b[i];
};

export function buildTrack(id, quick) {   // quick: only the shape, without the fast line; 'bridge' also finds where it crosses itself
  const def = defOf(id), P = def.points, n0 = P.length, fine = [];
  for (let i = 0; i < n0; i++) for (let k = 0; k < 40; k++) {   // Catmull-Rom through the points
    const t = k / 40, [a, b, c, d] = [-1, 0, 1, 2].map(o => P[mod(i + o, n0)]);
    fine.push([0, 1, 2].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)));
  }
  const even = pts => {   // the same loop with a point every STEP metres
    const m = pts.length, at = [0]; for (let i = 0; i < m; i++) at.push(at[i] + Math.hypot(pts[(i + 1) % m][0] - pts[i][0], pts[(i + 1) % m][1] - pts[i][1]));
    const n = Math.round(at[m] / STEP), out = [];
    for (let i = 0, j = 0; i < n; i++) { const s = i * at[m] / n; while (at[j + 1] < s) j++; const f = (s - at[j]) / (at[j + 1] - at[j]), p = pts[j], q = pts[(j + 1) % m]; out.push(p.map((v, k) => v + (q[k] - v) * f)); }
    return [out, at[m]];
  };
  let [pts] = even(fine);
  const col = k => pts.map(p => p[k]), X = col(0), Z = col(1), Y = col(2);
  smooth(X, 24); smooth(Z, 24); smooth(Y, 260);
  let length; [pts, length] = even(X.map((x, i) => [x, Z[i], Y[i]]));
  const n = pts.length, F = () => new Float32Array(n);
  const t = { id, land: id, ...def, n, length, gap: length / n, x: F(), y: F(), z: F(), sx: F(), sz: F(), h: F(), bend: F(), slope: F(), line: F(), pace: F(), edge: def.wide + def.room };
  pts.forEach((p, i) => { t.x[i] = p[0]; t.z[i] = p[1]; t.y[i] = p[2]; });
  for (let i = 0; i < n; i++) {
    const a = mod(i - 1, n), b = (i + 1) % n, dx = t.x[b] - t.x[a], dz = t.z[b] - t.z[a], l = Math.hypot(dx, dz);
    t.sx[i] = dz / l; t.sz[i] = -dx / l; t.h[i] = Math.atan2(dx, dz); t.slope[i] = (t.y[b] - t.y[a]) / (2 * t.gap);
  }
  const bend = [...t.h].map((h, i) => turn(t.h[mod(i - 1, n)], t.h[(i + 1) % n]) / (2 * t.gap));
  smooth(bend, 12); t.bend.set(bend);   // left is plus
  if (quick === 'bridge') bridges(t); if (quick) return t; raceLine(t);
  if (t.dirt) {   // a jump in the middle of every straight, steeper on the far side
    for (let i = 70, from = 70; i < n - 60; i++) if (Math.abs(t.bend[i]) > 1 / 120 || i === n - 61) { if (i - from > 25) { const top = Math.round((from + i) / 2); for (let k = -13; k <= 9; k++) t.y[top + k] += t.dirt * (1 + Math.cos(k / (k < 0 ? 13 : 9) * Math.PI)) / 2; (t.jumps ||= []).push(top); } from = i; }
    for (let i = 0; i < n; i++) t.slope[i] = (t.y[(i + 1) % n] - t.y[mod(i - 1, n)]) / (2 * t.gap);
  }
  if (t.finish) t.finish = Math.round(t.finish / t.gap);
  // now: the conditions of this race. The pits are beside the road just after the line, on the right.
  t.now = { wet: 0, wear: 0, pits: false, laps: 0 }; t.pit = { from: 3, to: 48, lat: -(t.wide + t.edge) / 2 };
  // Where water stands when it rains: a map of n by WET across, 0 to 1. More towards the edges, none on the line's straightest bits
  t.water = new Float32Array(n * WET); const bump = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  for (let p = 0; p < n / 16; p++) { const at = Math.floor(bump(p, 1) * n), lat = (bump(p, 2) < .5 ? -1 : 1) * (.15 + .85 * bump(p, 3)) * t.wide, long = 2 + bump(p, 4) * 5, wide = 1.1 + bump(p, 5) * 1.9; for (let i = -9; i <= 9; i++) for (let k = 0; k < WET; k++) { const l = (k + .5) / WET * 2 * t.wide - t.wide, d = Math.hypot(i / long, (l - lat) / wide), o = mod(at + i, n) * WET + k; t.water[o] = Math.max(t.water[o], Math.max(0, 1.25 - d)); } }
  bridges(t);
  return t;
}
// Where the road passes over itself. The higher one is the bridge; the ground belongs to the lower one.
function bridges(t) {
  const { n } = t;
  t.bridge = new Uint8Array(n); t.under = [];
  for (let i = 0; i < n; i += 2) for (let j = i + 60; j < n; j += 2) if (n - j + i > 60 && Math.hypot(t.x[i] - t.x[j], t.z[i] - t.z[j]) < 5 && Math.abs(t.y[i] - t.y[j]) > 5) {
    const [up, low] = t.y[i] > t.y[j] ? [i, j] : [j, i]; if (!t.under.length) t.under.push({ up, low });
    for (let k = -22; k <= 22; k++) t.bridge[mod(up + k, n)] = 1;
  }
}
// Can this loop be driven? No pinched bends, and no two bits of road too close
export function sound(points) {
  SPECIAL.trial = { wide: 7, room: 6.5, points }; const t = buildTrack('trial', true); delete SPECIAL.trial; let wide = 0;
  for (let i = 0; i < t.n; i++) { if (Math.abs(t.bend[i]) > 1 / 21 || Math.abs(t.slope[i]) > .13 || t.y[i] < 2) return false; wide = Math.max(wide, Math.abs(t.bend[i])); }
  for (let i = 0; i < t.n; i += 3) for (let j = i + 40; j < t.n; j += 3) if (t.n - j + i > 40 && Math.hypot(t.x[i] - t.x[j], t.z[i] - t.z[j]) < 34) return false;
  return wide > 1 / 60 && t.length > 1500 && t.length < 2900;
}
export const WET = 16;
export const waterAt = (t, at, lat) => Math.abs(lat) > t.wide ? 0 : Math.max(0, Math.min(1, (t.water[mod(Math.round(at), t.n) * WET + Math.min(WET - 1, Math.floor((lat / t.wide + 1) / 2 * WET))] - .35) * 3));
export const turn = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

// The line that bends least, found by pulling every point towards the middle of its neighbours,
// and from it the speed each point allows: what the grip holds, less what must be braked off before.
export const GRIP = 22, BRAKE = 24, TOP = 69;
function raceLine(t) {
  const { n } = t, most = t.wide - 1.5, off = new Float32Array(n);
  for (const jump of [24, 12, 6, 3]) for (let r = 0; r < 160; r++) for (let i = 0; i < n; i++) {
    const a = mod(i - jump, n), b = (i + jump) % n;
    const mx = (t.x[a] + t.sx[a] * off[a] + t.x[b] + t.sx[b] * off[b]) / 2 - t.x[i], mz = (t.z[a] + t.sz[a] * off[a] + t.z[b] + t.sz[b] * off[b]) / 2 - t.z[i];
    off[i] += (Math.max(-most, Math.min(most, mx * t.sx[i] + mz * t.sz[i])) - off[i]) * .5;
  }
  const line = [...off]; smooth(line, 8); t.line.set(line);
  const px = i => t.x[i] + t.sx[i] * t.line[i], pz = i => t.z[i] + t.sz[i] * t.line[i], k = [];
  for (let i = 0; i < n; i++) { const a = mod(i - 5, n), b = (i + 5) % n, h1 = Math.atan2(px(i) - px(a), pz(i) - pz(a)), h2 = Math.atan2(px(b) - px(i), pz(b) - pz(i)); k.push(Math.abs(turn(h1, h2)) / (5 * t.gap)); }
  smooth(k, 6);
  for (let i = 0; i < n; i++) t.pace[i] = Math.min(TOP, Math.sqrt(GRIP / Math.max(k[i], 1e-4)));
  for (let r = 0; r < 2; r++) for (let i = n - 1; i >= 0; i--) t.pace[i] = Math.min(t.pace[i], Math.sqrt(t.pace[(i + 1) % n] ** 2 + 2 * BRAKE * .72 * t.gap));
}

// Where a car is on the track: at (a place along it, in samples) and lat (metres to the left of the middle).
// near is where it was a moment ago, so a car on the bridge never lands on the road below it.
export function locate(t, x, z, near, out, reach = 8) {
  let best = 1e9, bi = 0; const from = near < 0 ? 0 : Math.round(near) - reach, to = near < 0 ? t.n - 1 : Math.round(near) + reach;
  for (let i = from; i <= to; i++) { const j = mod(i, t.n), d = (t.x[j] - x) ** 2 + (t.z[j] - z) ** 2; if (d < best) { best = d; bi = j; } }
  const dx = x - t.x[bi], dz = z - t.z[bi], along = Math.max(-.5, Math.min(.5, (-dx * t.sz[bi] + dz * t.sx[bi]) / t.gap));
  out.i = bi; out.at = mod(bi + along, t.n); out.lat = dx * t.sx[bi] + dz * t.sz[bi];
  return out;
}
export const sample = (t, a, at) => { const i = Math.floor(at), f = at - i, p = a[mod(i, t.n)], q = a[mod(i + 1, t.n)]; return p + (q - p) * f; };
// The height of the ground a car stands on. The verge falls away a little from the edge of the road.
export function roadHeight(t, at, lat) { const over = Math.max(0, Math.abs(lat) - t.wide); return sample(t, t.y, at) - Math.min(over, 9) * .035; }
export const place = (t, at, lat) => { const i = mod(Math.round(at), t.n); return { x: t.x[i] + t.sx[i] * lat, z: t.z[i] + t.sz[i] * lat, y: roadHeight(t, at, lat), h: t.h[i] }; };
export { mod };
