// Ring courses and the landing challenge. A gate: { p, r, turn }. No page here, so the tests can check them.
const D = Math.PI / 180;
const course = (list, r) => list.map(([x, y, z], i) => { const a = list[Math.max(i - 1, 0)], b = list[Math.min(i + 1, list.length - 1)]; return { p: [x, y, z], r, turn: Math.atan2(b[0] - a[0], b[2] - a[2]) }; });
export const COURSES = {
  islands: { board: 'flight-islands', plane: 'swift', name: 'Down the river', about: 'From the hills, through the city and under the Longspan Bridge.', start: [-880, 270, -4150, 140],
    gates: course([[-250, 165, -3400], [280, 150, -2960], [800, 140, -2540], [1400, 130, -1850], [2250, 105, -1130], [2810, 78, -420], [2740, 70, 480], [2960, 62, 1350], [3600, 52, 2300], [4420, 44, 3250], [4900, 34, 4350], [5400, 30, 5700], [6250, 70, 6900], [7600, 130, 7200], [8900, 120, 6900], [9700, 70, 5600]], 30) },
  london: { board: 'flight-london', plane: 'swift', name: 'Mile End to York Road', about: 'Along the A11, past the stadium and the Orbit, to York Road.', start: [150, 150, 3080, 80],
    gates: course([[1000, 110, 2900], [1560, 95, 2590], [2060, 100, 2400], [2430, 92, 2320], [2620, 105, 2010], [2500, 118, 1640], [2150, 105, 1290], [2010, 110, 760], [2350, 125, 330], [2950, 140, 420], [3560, 115, 560], [4180, 95, 640], [4640, 95, 900], [4860, 110, 1600], [4700, 90, 2400], [4350, 50, 3330]], 28) },
};
/** The three landings: which field, from which end, and the wind across the runway in metres a second. */
export const LANDINGS = [
  { strip: 'button', name: 'Button Field', from: 1, side: 0, about: 'Calm air and a kind runway.' },
  { strip: 'paw', name: 'Paw Beach', from: 1, side: 4, about: 'Short, by the sea, with wind from the side.' },
  { strip: 'whisker', name: 'Whisker Ridge', from: 1, side: -3, about: 'High in the mountains. Don’t come in low.' },
];
export function approach(strip, from, away = 2300) { const h = strip.heading + (from < 0 ? Math.PI : 0), out = strip.length / 2 + away; return { p: [strip.x - Math.sin(h) * out, strip.y + away * Math.tan(4.2 * D) + 14, strip.z + Math.cos(h) * out], heading: h, near: [strip.x - Math.sin(h) * (strip.length / 2 - 180), strip.y, strip.z + Math.cos(h) * (strip.length / 2 - 180)] }; }
/** Did the way from a to b go through the gate? */
export function through(g, a, b) { const n = [Math.sin(g.turn), 0, Math.cos(g.turn)], s = p => (p[0] - g.p[0]) * n[0] + (p[2] - g.p[2]) * n[2], u = s(a), v = s(b); if (u * v > 0 || u === v) return false; const k = u / (u - v), q = [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * k - g.p[i]); return Math.hypot(...q) < g.r * 1.05; }
