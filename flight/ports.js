// Places to land that are not on land: the seaplane docks and the aircraft carrier. No page here, so the tests can check it.
const D = Math.PI / 180;
export const DOCKS = [
  { id: 'pawdock', name: 'Paw Dock', x: -6950, z: 4800, heading: 0, length: 820, width: 70, y: 0, water: true, side: -1, off: 85 },
  { id: 'buttondock', name: 'Button Dock', x: 12550, z: 7350, heading: 30 * D, length: 820, width: 70, y: 0, water: true, side: -1, off: 115 },
  { id: 'palmdock', name: 'Palm Dock', x: 12550, z: 300, heading: 30 * D, length: 820, width: 70, y: 0, water: true, side: -1, off: 85 },
  { id: 'mittendock', name: 'Mitten Dock', x: 6500, z: -4300, heading: 150 * D, length: 820, width: 70, y: 0, water: true, side: 1, off: 160 },
];
export const CARRIER = { id: 'carrier', name: 'NEO Carrier', x: 1500, z: 12500, heading: 307 * D, length: 270, width: 38, y: 19, deck: true };
/** Metres along and to the right of the middle of a strip. */
export const along = (s, x, z) => { const dx = x - s.x, dz = z - s.z, c = Math.sin(s.heading), n = -Math.cos(s.heading); return [dx * c + dz * n, -dx * n + dz * c]; };
export const spot = (s, l, r) => { const c = Math.sin(s.heading), n = -Math.cos(s.heading); return [s.x + c * l - n * r, s.z + n * l + c * r]; };
export const NEED = { kestrel: 900, peregrine: 1100, albatross: 1500, pelican: 800, swift: 350, sparrow: 350, heron: 450, kite: 300 };
const BIG = { albatross: 1, pelican: 1, kite: 1 };
/** Can this plane use this place? */
export const fits = (kind, floats, rotor, s) => s.water ? !!floats : s.deck ? !BIG[kind] : rotor || s.length >= (NEED[kind] || 0);
/** The height of the carrier's deck here, or null. */
export function deck(x, z) { if (Math.abs(x - CARRIER.x) > 200 || Math.abs(z - CARRIER.z) > 200) return null; const [l, r] = along(CARRIER, x, z); return Math.abs(l) < 137 && Math.abs(r) < 20 ? CARRIER.y : null; }
/** The tower and mast that stand beside the deck. */
export function island(p) { if (Math.abs(p[0] - CARRIER.x) > 200 || Math.abs(p[2] - CARRIER.z) > 200) return null; const [l, r] = along(CARRIER, p[0], p[2]); return l > -32 && l < 22 && r > 20.5 && r < 29.5 && p[1] < 48 ? 'carrier' : null; }
/** The wires that stop you and the catapult that throws you off. Run after each step of the flight; says what happened. */
export function deckhand(a, dt) {
  const y = deck(a.p[0], a.p[2]), on = y !== null && a.wheels > 0; if (y === null) { a.cat = 0; a.wire = 0; if (a.p[1] < CARRIER.y - 6 || a.speed > 20) a.thrown = false; return null; }
  const f = [Math.sin(CARRIER.heading), -Math.cos(CARRIER.heading)], v = a.v[0] * f[0] + a.v[2] * f[1], [l] = along(CARRIER, a.p[0], a.p[2]), was = a.onDeck; a.onDeck = on; let news = null;
  if (on && !was && v > 14 && !a.cat) { if (l < -10) { a.wire = 1; news = 'wire'; } else news = 'bolter'; }
  if (a.wire) { const s = Math.hypot(a.v[0], a.v[2]), k = Math.max(0, s - dt * Math.max(24, a.spec.vref ** 2 / 210)) / (s || 1); a.v[0] *= k; a.v[2] *= k; if (s < 1.5) { a.wire = 0; a.throttle = 0; } }
  else if (on && !a.spec.rotor && a.throttle > .95 && a.engine > .75 && v < 4 && l < 60) { if (!a.cat) news = 'catapult'; a.cat = a.spec.vref * 1.12; a.shot = a.cat ** 2 / (2 * Math.max(60, 128 - l)); }
  if (a.cat) { if (v < a.cat) { const k = Math.min(a.shot * dt, a.cat - v); a.v[0] += f[0] * k; a.v[2] += f[1] * k; } }
  return news;
}
