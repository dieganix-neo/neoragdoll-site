// Draws a track from a finger's line: evens it out, opens tight bends, keeps the road away from itself, builds a
// bridge where it crosses itself, and finds a straight for the start. No three.js and no page in here.
import { SPECIAL, buildTrack, mod } from '/racing/track.js?v=20261229162844';
const GAP = 10, NEAR = 42, TIGHT = 27, START = 18, LINE = 7;   // metres between points, to the next bit of road, of the tightest bend; points of the straight, and where on it the line is
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export function even(pts, gap = GAP) {   // the same loop with a point every so many metres
  const n = pts.length, at = [0]; for (let i = 0; i < n; i++) at.push(at[i] + Math.hypot(pts[(i + 1) % n][0] - pts[i][0], pts[(i + 1) % n][1] - pts[i][1]));
  const m = Math.max(3, Math.round(at[n] / gap)), out = []; for (let i = 0, j = 0; i < m; i++) { const s = i * at[n] / m; while (at[j + 1] < s) j++; const f = (s - at[j]) / (at[j + 1] - at[j] || 1), a = pts[j], b = pts[(j + 1) % n]; out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); } return out;
}
const lengthOf = p => p.reduce((s, a, i) => s + Math.hypot(p[(i + 1) % p.length][0] - a[0], p[(i + 1) % p.length][1] - a[1]), 0);
export function crossings(p) {   // [place, other place, how square they meet]
  const n = p.length, out = []; for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; const a = p[i], b = p[(i + 1) % n], c = p[j], d = p[(j + 1) % n], x = b[0] - a[0], z = b[1] - a[1], u = d[0] - c[0], v = d[1] - c[1], k = x * v - z * u; if (!k) continue; const s = ((c[0] - a[0]) * v - (c[1] - a[1]) * u) / k, r = ((c[0] - a[0]) * z - (c[1] - a[1]) * x) / k; if (s >= 0 && s < 1 && r >= 0 && r < 1) out.push([i, j, Math.abs(k) / (Math.hypot(x, z) * Math.hypot(u, v))]); }
  return out;
}
const around = (i, j, n) => Math.min(mod(i - j, n), mod(j - i, n));
// The straightest bit, which becomes the start. Keeps away from the bridge.
function straightest(p, cross) {
  const n = p.length; let best = -1, least = 1e9; for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + START) % n], x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z) || 1; let off = 0; for (let k = 1; k < START; k++) { const q = p[(i + k) % n]; off = Math.max(off, Math.abs((q[0] - a[0]) * z - (q[1] - a[1]) * x) / l); } if (l < START * GAP * .7) off += 200; if (cross.some(c => c.slice(0, 2).some(v => mod(v - i + 12, n) < START + 24))) off += 500; if (off < least) { least = off; best = i; } } return best;
}
export function tidyLine(raw) {
  let p = even(raw); for (let k = 0; k < 3; k++) p = p.map((a, i) => { const b = p[mod(i - 1, p.length)], c = p[(i + 1) % p.length]; return [(b[0] + 2 * a[0] + c[0]) / 4, (b[1] + 2 * a[1] + c[1]) / 4]; });
  for (let round = 0; round < 260; round++) {
    if (round % 20 === 0) p = even(p); const n = p.length; if (n < START * 3) return p; let moved = 0; const cross = crossings(p), move = p.map(() => [0, 0]);
    for (let i = 0; i < n; i++) {   // open bends that are too tight, over a few points at once
      const a = p[mod(i - 2, n)], b = p[i], c = p[(i + 2) % n], h1 = Math.atan2(b[0] - a[0], b[1] - a[1]), h2 = Math.atan2(c[0] - b[0], c[1] - b[1]); let t = Math.abs(h2 - h1); if (t > Math.PI) t = 2 * Math.PI - t;
      if (t > 2 * GAP / TIGHT) { const f = .35; move[i][0] += ((a[0] + c[0]) / 2 - b[0]) * f; move[i][1] += ((a[1] + c[1]) / 2 - b[1]) * f; moved++; }
      for (let j = i + 9; j < n; j++) { if (around(i, j, n) < 9) continue; const x = p[j][0] - b[0], z = p[j][1] - b[1], d = Math.hypot(x, z); if (d >= NEAR || cross.some(q => around(i, q[0], n) < 8 && around(j, q[1], n) < 8 || around(i, q[1], n) < 8 && around(j, q[0], n) < 8)) continue; const k = (NEAR - d) * .16 / (d || 1); move[i][0] -= x * k; move[i][1] -= z * k; move[j][0] += x * k; move[j][1] += z * k; moved++; }
    }
    const s = straightest(p, cross), a = p[s], b = p[(s + START) % n], x = b[0] - a[0], z = b[1] - a[1], l = x * x + z * z || 1;
    for (let k = 1; k < START; k++) { const i = (s + k) % n, q = p[i], f = clamp(((q[0] - a[0]) * x + (q[1] - a[1]) * z) / l, 0, 1), dx = a[0] + x * f - q[0], dz = a[1] + z * f - q[1]; move[i][0] += dx * .3; move[i][1] += dz * .3; if (Math.hypot(dx, dz) > 1.5) moved++; }
    p = p.map((q, i) => [q[0] + move[i][0], q[1] + move[i][1]]); if (!moved) break;
    p = p.map((q, i) => { if (!move[i][0] && !move[i][1]) return q; const c = p[mod(i - 1, n)], d = p[(i + 1) % n]; return [(c[0] + 6 * q[0] + d[0]) / 8, (c[1] + 6 * q[1] + d[1]) / 8]; });
  }
  return even(p);
}
// From the tidied line to a track: { points } or { problem }. hills: 0 flat, 1 or 2.
export function makePoints(line, hills = 1) {   // rounds it off a little more for as long as a bend is too tight or the start too short
  let out, p = line; for (let k = 0; k < 14; k++) { out = tryPoints(p, hills); if (!/tight|start|close/.test(out.problem)) break; for (let r = 0; r < 5; r++) p = p.map((q, i) => { const a = p[mod(i - 1, p.length)], b = p[(i + 1) % p.length]; return [(a[0] + 2 * q[0] + b[0]) / 4, (a[1] + 2 * q[1] + b[1]) / 4]; }); p = tidyLine(p); }
  return { ...out, line: p };
}
function tryPoints(line, hills) {
  let p = even(line); const long = lengthOf(p); if (long < 900) return { problem: 'Too short. Draw a bigger loop.' }; if (long > 5200) return { problem: 'Too long. Draw a smaller loop.' };
  const cross = crossings(p); if (cross.length > 1) return { problem: 'It crosses itself more than once. One bridge is the most.' }; if (cross[0]?.[2] < .55) return { problem: 'It crosses itself too flat. Cross more squarely.' };
  const n = p.length, from = mod(straightest(p, cross) + LINE, n), mx = (Math.min(...p.map(q => q[0])) + Math.max(...p.map(q => q[0]))) / 2, mz = (Math.min(...p.map(q => q[1])) + Math.max(...p.map(q => q[1]))) / 2; p = p.map((_, i) => { const q = p[(from + i) % n]; return [q[0] - mx, q[1] - mz]; });
  const high = [0, 5, 11][hills] || 0, spot = cross[0] && line && p[mod(cross[0][0] - from, n)], up = cross[0] ? mod(cross[0][0] - from, n) : -1, low = cross[0] ? mod(cross[0][1] - from, n) : -1, top = Math.max(up, low);   // the bridge is the later of the two
  const y = p.map((q, i) => { const away = clamp(Math.min(i, n - i) * GAP / 160, 0, 1), d = top < 0 ? 99 : around(i, top, n) * GAP; return 7 + high * (1 + Math.sin(q[0] / 125 + 1) * Math.cos(q[1] / 110)) * (hills > 1 ? .9 : 1) * away * away * (spot ? clamp((Math.hypot(q[0] - spot[0], q[1] - spot[1]) - 20) / 200, 0, 1) : 1) + (d < 150 ? 11.5 * (1 + Math.cos(d / 150 * Math.PI)) / 2 : 0); });
  const every = Math.max(4, Math.ceil(n / 88)), points = []; for (let k = 0; k < Math.floor(n / every); k++) { const i = Math.round(k * n / Math.floor(n / every)) % n; points.push([p[i][0], p[i][1], y[i]].map(v => Math.round(v * 10) / 10)); }
  const why = check(points); return why ? { problem: why } : { points, long, bridge: top >= 0 };
}
// The last word on whether it can be driven, also for tracks that came with a link
export function check(points, wide = 7) {
  SPECIAL.trial = { wide, room: 6.5, points }; let t; try { t = buildTrack('trial', 'bridge'); } finally { delete SPECIAL.trial; }
  if (t.length < 800 || t.length > 5600) return 'It is too long or too short.'; let far = 0;
  for (let i = 0; i < t.n; i++) { if (!(Math.abs(t.bend[i]) < 1 / 18)) return 'One bend is too tight.'; if (!(Math.abs(t.slope[i]) < .24)) return 'It climbs too steeply.'; far = Math.max(far, Math.abs(t.x[i]), Math.abs(t.z[i])); }
  for (let i = -30; i < 50; i++) if (Math.abs(t.bend[mod(i, t.n)]) > 1 / 85) return 'It needs a longer straight for the start.';
  if (t.under.length > 1 || far > 1100) return 'It is too big.';
  for (let i = 0; i < t.n; i += 3) for (let j = i + 40; j < t.n; j += 3) if (t.n - j + i > 40 && Math.abs(t.y[i] - t.y[j]) < 5.5 && Math.hypot(t.x[i] - t.x[j], t.z[i] - t.z[j]) < 2 * (wide + 6.5) + 2) return 'Two bits of road are too close.';
  return '';
}
export const define = (id, d) => { SPECIAL[id] = { name: d.title, about: `${d.name ? `By ${d.name}` : 'Your own track'}`, land: d.land, hour: { pine: 10.2, canyon: 17.5, aurora: 23 }[d.land], wide: d.wide || 7, room: 6.5, fastest: 1, points: d.points, ...(d.dirt && { dirt: 1.8 }) }; return id; };
