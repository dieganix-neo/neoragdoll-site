// What may go behind a link: checked by the server before it is kept and by the game before it is used.
// Free of imports, as functions/api/race.js uses it too.
export const LANDS = ['pine', 'canyon', 'aurora'];
const colour = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : null, int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
const okTrack = id => typeof id === 'string' && (LANDS.includes(id) || /^d20\d{6}$/.test(id) || /^c[B-Z]{7}$/.test(id));
export function cleanShare(b) {
  if (!b || typeof b !== 'object') return null;
  if (b.kind === 'ghost') {
    if (!okTrack(b.track) || !int(b.score, 15000, 600000) || typeof b.ghost !== 'string' || b.ghost.length > 14000 || !/^[A-Za-z0-9+/]+=*$/.test(b.ghost) || Math.abs(b.ghost.length * .75 / 6 - b.score / 100) > 4) return null;
    return { kind: 'ghost', track: b.track, score: b.score, ghost: b.ghost, car: ['gt', 'i3', 'hopper', 'brute', 'arrow'].includes(b.car) ? b.car : 'gt', paint: colour(b.paint) || '#7fe3ff' };
  }
  if (b.kind === 'track') {
    const p = b.points; if (!Array.isArray(p) || p.length < 6 || p.length > 48 || !p.every(q => Array.isArray(q) && q.length === 3 && Math.abs(q[0]) <= 1200 && Math.abs(q[1]) <= 1200 && q[2] >= 2 && q[2] <= 80)) return null;
    const title = String(b.title || '').replace(/[^\p{L}\p{N} '’!?.-]/gu, '').trim().slice(0, 20) || 'My track';
    return { kind: 'track', title, land: LANDS.includes(b.land) ? b.land : 'pine', dirt: b.dirt === true, wide: Math.max(5.5, Math.min(9, Number(b.wide) || 7)), points: p.map(q => q.map(v => Math.round(v * 10) / 10)) };
  }
  return null;
}
