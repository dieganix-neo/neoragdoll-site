// Marrow Lane station: where everything is, what you can walk on and what you can see through.
// One cell is one metre. x runs east, z runs south, y is up. Nothing here needs a browser, so the tests use it too.
export const X0 = -28, Z0 = -2, W = 146, H = 38;
export const cellOf = (x, z) => { const i = Math.floor(x) - X0, j = Math.floor(z) - Z0; return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i; };
export const zones = [], cells = new Int16Array(W * H).fill(-1);
/** The top of a round tunnel: `side` high at the walls and `rise` higher in the middle. */
const arch = (a, b, side, rise, along = 'x') => (x, z) => { const t = ((along === 'x' ? z : x) - (a + b) / 2) / ((b - a) / 2); return side + rise * Math.sqrt(Math.max(0, 1 - t * t)); };
const zone = (id, x0, z0, x1, z1, floor, ceil, look, more = {}) => {
  const f = typeof floor === 'function' ? floor : () => floor, c = typeof ceil === 'function' ? ceil : () => ceil, n = zones.length;
  zones.push({ id, x0, z0, x1, z1, floor: f, ceil: c, look, ...more });
  for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) cells[cellOf(x + .5, z + .5)] = n;
};
// look: floor, wall (below 2 m), upper wall, ceiling. Names of pictures in textures.js.
const NORTH = ['slab', 'tileRed', 'tile', 'vault'], SOUTH = ['slab', 'tileBlue', 'tile', 'vault'], PASS = ['slab', 'tileGreen', 'tile', 'vault'];
const TRACK = ['ballast', 'grime', 'tile', 'vault'], TUNNEL = ['ballast', 'iron', 'iron', 'iron'], STAFF = ['lino', 'gloss', 'gloss2', 'plaster'], DEEP = ['concrete', 'iron2', 'iron2', 'iron2'];
const HALL = ['hallfloor', 'hallwall', 'hallwall2', 'hallceil'], TRAIN = ['trainfloor', 'trainwall', 'trainwall', 'trainceil'], LOO = ['lootile', 'loowall', 'loowall', 'plaster'];
const N = arch(0, 7, 2.5, 1.9), S = arch(20, 27, 2.5, 1.9);

zone('tunnelNW', -8, 0, 8, 3, -1.1, arch(0, 3, 1, 1.3), TUNNEL, { place: 'Northbound tunnel', dark: 1 });
zone('tunnelNE', 68, 0, 84, 3, -1.1, arch(0, 3, 1, 1.3), TUNNEL, { place: 'Northbound tunnel', dark: 1 });
zone('northTrack', 8, 0, 68, 3, -1.1, N, TRACK, { place: 'Platform 1' });
zone('north', 8, 3, 68, 7, 0, N, NORTH, { place: 'Platform 1' });
for (const [i, x] of [22, 36, 52].entries()) { zone('crossN' + i, x, 7, x + 3, 11, 0, arch(x, x + 3, 2.1, .5, 'z'), PASS, { place: 'Passage', along: 'z' }); zone('crossS' + i, x, 16, x + 3, 20, 0, arch(x, x + 3, 2.1, .5, 'z'), PASS, { place: 'Passage', along: 'z' }); }
zone('concourse', 18, 11, 60, 16, 0, arch(11, 16, 2.4, 1.2), PASS, { place: 'Lower concourse' });
zone('southTrack', 8, 24, 68, 27, -1.1, S, TRACK, { place: 'Platform 2' });
zone('south', 8, 20, 68, 24, 0, S, SOUTH, { place: 'Platform 2' });
zone('tunnelSW', -8, 24, 8, 27, -1.1, arch(24, 27, 1, 1.3), TUNNEL, { place: 'Southbound tunnel', dark: 1 });
zone('tunnelSE', 68, 24, 100, 27, -1.1, arch(24, 27, 1, 1.3), TUNNEL, { place: 'Southbound tunnel', dark: 1 });
zone('train', 30, 24, 66, 27, 0, 2.25, TRAIN, { place: 'The 23:52' });
// Escalators, with a sloping bank between them that nobody can walk on
const rise = x => Math.max(0, Math.min(10, (x - 60) * 10 / 16)), slope = x => rise(x) + 2.9;
zone('escalator', 60, 11, 78, 16, rise, (x, z) => slope(x) + .9 * Math.sqrt(Math.max(0, 1 - ((z - 13.5) / 2.5) ** 2)), ['step', 'panel', 'tile', 'vault'], { place: 'Escalators' });
zone('bank', 61, 13, 76, 14, x => rise(x) + .85, (x, z) => slope(x) + .9 * Math.sqrt(Math.max(0, 1 - ((z - 13.5) / 2.5) ** 2)), ['steel', 'steel', 'steel', 'vault'], { place: 'Escalators', wall: 1 });
zone('hall', 78, 4, 108, 22, 10, 13.2, HALL, { place: 'Ticket hall' });
zone('exit', 108, 11, 114, 16, x => 10 + Math.min(1.8, Math.max(0, x - 109) * .6), 13.2, HALL, { place: 'Way out' });
// Staff rooms
zone('staff', 2, 13, 18, 15, 0, 2.5, STAFF, { place: 'Staff only' });
zone('subDoor', 13, 12, 14, 13, 0, 2.2, STAFF, { place: 'Substation' }); zone('substation', 10, 8, 17, 12, 0, 3, ['concrete', 'brick', 'brick', 'plaster'], { place: 'Substation' });
zone('messDoor', 6, 12, 7, 13, 0, 2.2, STAFF, { place: 'Mess room' }); zone('mess', 3, 8, 9, 12, 0, 2.6, STAFF, { place: 'Mess room' });
zone('storeDoor', 11, 15, 12, 16, 0, 2.2, STAFF, { place: 'Locker room' }); zone('store', 8, 16, 16, 19, 0, 2.6, STAFF, { place: 'Locker room' });
// The wartime shelter: two tubes and three ways between them
zone('steps', -2, 12, 2, 16, x => Math.max(-1.6, Math.min(0, (x - 1.4) * .55)), x => 2.5 + Math.max(-1.2, Math.min(0, (x - 1.4) * .4)), DEEP, { place: 'Deep shelter' });
zone('shelterN', -26, 8, -2, 11, -1.6, arch(8, 11, .2, 1.2), DEEP, { place: 'Deep shelter' });
zone('shelterS', -26, 16, -2, 19, -1.6, arch(16, 19, .2, 1.2), DEEP, { place: 'Deep shelter' });
for (const [i, x] of [-24, -14, -5].entries()) zone('shelter' + i, x, 11, x + 3, 16, -1.6, arch(x, x + 3, .2, .8, 'z'), DEEP, { place: 'Deep shelter', along: 'z' });
zone('adit', -5, 19, -2, 23, z => -1.6, .7, ['concrete', 'brick', 'brick', 'concrete'], { place: 'Ventilation adit' });
zone('aditE', -2, 20, 8, 23, x => Math.min(0, -1.6 + (x + 2) * .2), x => Math.min(2.3, .7 + (x + 2) * .2), ['concrete', 'brick', 'brick', 'concrete'], { place: 'Ventilation adit' });
// Signal cabin at the end of the southbound tunnel
zone('cabinDoor', 90, 27, 91, 28, -1.1, 1.1, ['concrete', 'brick', 'brick', 'concrete'], { place: 'Signal cabin' });
zone('cabin', 86, 28, 95, 33, -1.1, 1.7, ['plank', 'gloss', 'gloss2', 'plaster'], { place: 'Signal cabin' });

// ---------- walls that stand between two open cells: [x0, z0, x1, z1, picture on the north/west side, on the south/east side, how high]
export const thin = [], edges = new Map();   // key of an edge -> { wall } or { door }
const ek = (x, z, d) => `${x},${z},${d}`;    // d 'h': the north side of cell x,z. 'v': its west side
const wall = (x0, z0, x1, z1, a, b, up = 99, more = {}) => { const w = { x0, z0, x1, z1, a, b, up, ...more }; thin.push(w); for (let x = x0; x < x1; x++) edges.set(ek(x, z0, 'h'), { wall: w }); if (x0 === x1) for (let z = z0; z < z1; z++) edges.set(ek(x0, z, 'v'), { wall: w }); };
// The train: doors open at 33-35 and 57-59, the rest shut
for (const [a, b] of [[30, 33], [35, 57], [59, 66]]) wall(a, 24, b, 24, 'trainside', 'trainwall', 2.25);
wall(30, 24, 30, 27, 'trainback', 'trainwall', 2.25, { bottom: -1.1 }); wall(66, 24, 66, 27, 'trainwall', 'trainback', 2.25, { bottom: -1.1 });
wall(64, 24, 64, 25, 'trainwall', 'trainwall', 2.25); wall(64, 26, 64, 27, 'trainwall', 'trainwall', 2.25);
// Boards across platform 2
wall(47, 20, 47, 24, 'boards', 'boards', 3.4);
// Rooms in the ticket hall
wall(91, 4, 91, 8, 'hallwall', 'gloss', 3.2); wall(91, 8, 97, 8, 'gloss', 'office', 3.2); wall(98, 8, 99, 8, 'gloss', 'hallwall', 3.2); wall(99, 4, 99, 8, 'gloss', 'hallwall', 3.2);
wall(101, 4, 101, 9, 'hallwall', 'gloss', 3.2); wall(101, 9, 104, 9, 'gloss', 'hallwall', 3.2); wall(105, 9, 108, 9, 'gloss', 'hallwall', 3.2);
wall(91, 18, 93, 18, 'hallwall', 'loowall', 3.2); wall(94, 18, 101, 18, 'hallwall', 'loowall', 3.2); wall(91, 18, 91, 22, 'hallwall', 'loowall', 3.2); wall(101, 18, 101, 22, 'loowall', 'hallwall', 3.2);

// ---------- doors: an edge that opens
export const doors = [
  { id: 'staff', x: 18, z: 13, d: 'v', len: 2, look: 'doorStaff', key: 'staffKey', shut: 'Staff only. Locked.' },
  { id: 'sub', x: 13, z: 12, d: 'h', len: 1, look: 'doorSteel' }, { id: 'mess', x: 6, z: 12, d: 'h', len: 1, look: 'doorStaff' }, { id: 'store', x: 11, z: 16, d: 'h', len: 1, look: 'doorStaff' },
  { id: 'shelter', x: 2, z: 13, d: 'v', len: 2, look: 'doorSteel' },
  { id: 'gate', x: 52, z: 19, d: 'h', len: 3, look: 'gate', see: 1, bolt: 'south', shut: 'The gate is bolted from the platform side.', opens: 'You pull the bolt back.' },
  { id: 'adit', x: -5, z: 20, d: 'h', len: 3, look: 'gate', see: 1, bolt: 'north', shut: 'The gate is bolted from the other side.', opens: 'You pull the bolt back.' },
  { id: 'cab', x: 64, z: 25, d: 'v', len: 1, look: 'doorTrain', key: 'cabKey', shut: "The driver's cab is locked." },
  { id: 'office', x: 97, z: 8, d: 'h', len: 1, look: 'doorStaff' },
  { id: 'lost', x: 104, z: 9, d: 'h', len: 1, look: 'doorLost', code: '1941', shut: 'Lost Property. It has a keypad with four numbers.' },
  { id: 'loo', x: 93, z: 18, d: 'h', len: 1, look: 'doorLoo' },
  { id: 'cabin', x: 90, z: 28, d: 'h', len: 1, look: 'doorSteel' },
];
export function resetDoors() { for (const o of doors) { o.open = 0; o.want = 0; o.locked = !!(o.key || o.bolt || o.code); } }
resetDoors();
for (const o of doors) for (let i = 0; i < o.len; i++) edges.set(o.d === 'h' ? ek(o.x + i, o.z, 'h') : ek(o.x, o.z + i, 'v'), { door: o });
export const doorMiddle = o => o.d === 'h' ? [o.x + o.len / 2, o.z] : [o.x, o.z + o.len / 2];

// ---------- things that are in the way: [kind, x, z, y, turn (quarter turns), x size, z size, height of the box you bump into]
export const things = [];
const put = (kind, x, z, turn = 0, sx = 0, sz = 0, h = 1, more = {}) => { const flip = turn % 2, y = more.y ?? floorAt(x, z); things.push({ kind, x, z, y, turn, sx: flip ? sz : sx, sz: flip ? sx : sz, h, ...more }); return things.at(-1); };
export const zoneAt = (x, z) => { const c = cellOf(x, z); return c < 0 || cells[c] < 0 ? null : zones[cells[c]]; };
export const floorAt = (x, z) => zoneAt(x, z)?.floor(x, z) ?? 0;
// turn 0 faces south (+z), 1 faces west, 2 north, 3 east
for (const x of [13, 29, 43, 60]) put('bench', x, 6.6, 2, 2, .6, .9);
for (const x of [14, 26]) put('bench', x, 20.4, 0, 2, .6, .9);
for (const x of [58]) put('bench', x, 20.4, 0, 2, .6, .9);
put('vending', 33.5, 6.6, 2, 1, .7, 1.9); put('vending', 19, 20.4, 0, 1, .7, 1.9);
put('trolley', 27.2, 5.9, 1, 1.1, .6, 1); put('bin', 45.8, 6.7, 2, .5, .5, .9); put('bin', 17.2, 20.35, 0, .5, .5, .9);
put('cupboard', 48.6, 6.6, 2, 1, .8, 2.1, { hide: 1 }); put('cupboard', 11, 20.4, 0, 1, .8, 2.1, { hide: 1 }); put('cupboard', 63, 20.4, 0, 1, .8, 2.1, { hide: 1 });
put('rubble', 9.4, 5, 0, 2.6, 3.8, 2); put('rubble', 66.6, 5, 0, 2.6, 3.8, 2); put('rubble', 67.3, 21.1, 0, 1.4, 2.2, 2);
put('ladder', 48.2, 23, 0, .5, .8, 2); put('crate', 45.8, 20.7, 0, .9, .9, .9); put('crate', 44.7, 20.6, 0, .8, .8, .8);
for (const x of [31, 45]) put('bench', x, 11.4, 0, 2, .6, .9);
put('cupboard', 19.2, 11.4, 0, 1, .8, 2.1, { hide: 1 }); put('bin', 50.4, 11.35, 0, .5, .5, .9); put('mapstand', 41, 15.6, 2, 1.4, .3, 2);
// Ticket hall
for (let z = 5; z < 22; z++) if (z !== 12 && z !== 16) put('barrier', 87, z + .5, 0, 1.7, .34, 1.1);
put('railing', 87, 4.5, 0, 1.7, 1, 1.1);
for (const x of [79.2, 80.4, 81.6]) put('ticketbox', x + 16, 17.65, 2, 1, .6, 2);
put('booth', 106.7, 19.4, 1, 2, 1.5, 2.1, { hide: 1 }); put('kiosk', 82, 20.6, 2, 4, 2, 2.4); put('bin', 89.8, 4.5, 0, .5, .5, .9);
put('bench', 80.5, 4.5, 0, 2, .6, .9); put('bench', 103, 21.5, 2, 2, .6, .9); put('wetsign', 95, 14, 0, .4, .4, .6); put('mapstand', 84.5, 5, 0, 1.4, .3, 2);
put('counter', 94, 7.4, 2, 5.6, .8, 1); put('cabinet', 91.5, 5, 3, .8, .7, 1.4); put('shelf', 95.5, 4.4, 0, 3, .6, 2);
put('shelf', 104, 4.4, 0, 4, .6, 2); put('shelf', 101.5, 6.6, 3, 2.6, .6, 2); put('counter', 106.6, 7.4, 1, 2, .8, 1);
for (const x of [96.2, 97.7, 99.2]) put('stall', x, 21.2, 2, 1.3, 1.5, 2.1, x === 97.7 ? { hide: 1 } : {}); put('sinks', 92, 21.6, 2, 1.8, .6, 1);
// Staff side
put('fusebox', 11.6, 8.25, 0, 1.4, .4, 2); put('transformer', 15.6, 9.2, 0, 1.6, 1.6, 2); put('transformer', 15.6, 11.1, 0, 1.6, 1.2, 1.6);
put('table', 6.4, 9.6, 0, 1.8, .9, .8); put('chair', 5.2, 9.7, 3, .5, .5, .9); put('chair', 7.6, 9.4, 1, .5, .5, .9); put('counter', 4.4, 8.35, 0, 2.4, .6, 1); put('locker', 8.5, 11.2, 1, .8, .8, 2, { hide: 1 }); put('sofa', 3.5, 11, 3, 1.6, .8, .8);
for (const x of [8.5, 9.3, 13.2, 14, 14.8]) put('locker', x, 18.55, 2, .8, .8, 2, x === 13.2 ? { hide: 1 } : {}); put('bench', 11.4, 17.7, 0, 2, .5, .5, { low: 1 }); put('crate', 15.4, 16.6, 0, .9, .9, .9); put('ladder', 8.4, 16.5, 0, .5, .8, 2);
// Shelter bunks, on both sides with gaps to slip through
for (const [z, t] of [[8.45, 0], [10.55, 2]]) for (const x of [-19.6, -17.2, -10, -7.6]) if (!(t === 2 && x === -7.6)) put('bunk', x, z, t, 2, .8, 1.9);
for (const [z, t] of [[16.45, 0], [18.55, 2]]) for (const x of [-20.2, -17.6, -9.4, -7]) if (!(t === 0 && x === -17.6)) put('bunk', x, z, t, 2, .8, 1.9);
put('curtain', -25.4, 18.25, 3, 1.4, .8, 1.9, { hide: 1 }); put('curtain', -12.4, 8.5, 0, 1.4, .8, 1.9, { hide: 1 }); put('crate', -25.4, 8.6, 0, .9, .9, .9); put('crate', -25.5, 10.4, 0, .8, .8, .8); put('table', -23.6, 9, 1, 1.2, .7, .8);
put('crate', -1.2, 20.6, 0, .9, .9, .9); put('crate', 4, 22.5, 0, .9, .9, .9);
// The dead train
for (const [a, b] of [[30.6, 33], [35, 41.4], [42.6, 53.4], [54.6, 57], [59, 63.6]]) put('seats', (a + b) / 2, 24.3, 0, b - a, .55, .9);
for (const [a, b] of [[30.6, 41.4], [42.6, 53.4], [54.6, 63.6]]) put('seats', (a + b) / 2, 26.7, 2, b - a, .55, .9);
put('driver', 65.6, 25.5, 1, 1.4, .5, 1);
// Signal cabin
put('levers', 91.6, 32.4, 2, 4, .7, 1.3); put('siren', 94.4, 29.4, 1, .8, .8, 1.3); put('table', 87.2, 31.8, 1, 1.4, .7, .8); put('locker', 86.5, 28.6, 3, .8, .8, 2, { hide: 1 }); put('chair', 88.1, 31.7, 1, .5, .5, .9);

export const boxes = things.filter(t => t.sx && t.sz).map(t => ({ x0: t.x - t.sx / 2, x1: t.x + t.sx / 2, z0: t.z - t.sz / 2, z1: t.z + t.sz / 2, y: t.y, top: t.y + t.h, t }));
const near = new Map(); for (const b of boxes) for (let x = Math.floor(b.x0 - .5); x <= Math.floor(b.x1 + .5); x++) for (let z = Math.floor(b.z0 - .5); z <= Math.floor(b.z1 + .5); z++) { const k = cellOf(x + .5, z + .5); if (k >= 0) near.has(k) ? near.get(k).push(b) : near.set(k, [b]); }

// ---------- going about
const edgeShut = (e, who) => e && (e.wall || (who === 'guard' ? e.door.locked : e.door.open < .55));
/** Is there a wall (or a step too high) between two cells that touch? */
export function shut(ax, az, bx, bz, who, climb = .65) {
  const a = zoneAt(ax + .5, az + .5), b = zoneAt(bx + .5, bz + .5); if (!a || !b || b.wall || a.wall) return true;
  const e = ax !== bx ? edges.get(ek(Math.max(ax, bx), az, 'v')) : edges.get(ek(ax, Math.max(az, bz), 'h')); if (edgeShut(e, who)) return true;
  const mx = (ax + bx + 1) / 2, mz = (az + bz + 1) / 2; return b.floor(mx, mz) - a.floor(mx, mz) > climb;
}
/** Moves a round body, sliding along whatever it hits and round the corner of a doorway. Changes and returns p {x, z}; p.ledge is the way to a step it could climb. */
export function slide(p, dx, dz, r = .3, who = 'you', climb = .65) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .15)); p.ledge = 0; const across = Math.abs(dx) > 2 * Math.abs(dz) ? 1 : Math.abs(dz) > 2 * Math.abs(dx) ? 2 : 0; p.way = across;
  for (let s = 0; s < steps; s++) { one(p, dx / steps, 0, r, who, climb); one(p, 0, dz / steps, r, who, climb); push(p, r, who); }
  return p;
}
function one(p, dx, dz, r, who, climb) {
  const nx = p.x + dx, nz = p.z + dz, cx = Math.floor(p.x), cz = Math.floor(p.z);
  if (dx) { const s = Math.sign(dx), fx = Math.floor(nx + s * r); if (fx !== cx) for (const z of new Set([cz, Math.floor(nz - r * .8), Math.floor(nz + r * .8)])) { if (z !== cz && shut(cx, cz, cx, z, who, 9)) continue; if (shut(cx, z, cx + s, z, who, climb)) { if (z === cz && !shut(cx, z, cx + s, z, who, 1.3)) p.ledge = [s, 0]; if (z !== cz && p.way === 1) p.z += Math.sign(cz + .5 - p.z) * Math.abs(dx) * .7; return; } } }
  if (dz) { const s = Math.sign(dz), fz = Math.floor(nz + s * r); if (fz !== cz) for (const x of new Set([cx, Math.floor(nx - r * .8), Math.floor(nx + r * .8)])) { if (x !== cx && shut(cx, cz, x, cz, who, 9)) continue; if (shut(x, cz, x, cz + s, who, climb)) { if (x === cx && !shut(x, cz, x, cz + s, who, 1.3)) p.ledge = [0, s]; if (x !== cx && p.way === 2) p.x += Math.sign(cx + .5 - p.x) * Math.abs(dz) * .7; return; } } }
  p.x = nx; p.z = nz;
}
function push(p, r, who) {
  const y = floorAt(p.x, p.z);
  for (const b of near.get(cellOf(p.x, p.z)) || []) {
    if (Math.abs(b.y - y) > 1.05) continue; const qx = Math.max(b.x0, Math.min(b.x1, p.x)), qz = Math.max(b.z0, Math.min(b.z1, p.z)), dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz);
    let tx = 0, tz = 0;
    if (d >= r) continue; if (d > 1e-5) { tx = dx / d * (r - d); tz = dz / d * (r - d); } else { const o = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z], i = o.indexOf(Math.min(...o)); tx = i === 0 ? -o[0] - r : i === 1 ? o[1] + r : 0; tz = i === 2 ? -o[2] - r : i === 3 ? o[3] + r : 0; }
    if (tx) one(p, tx, 0, Math.min(r, .2), who, .65); if (tz) one(p, 0, tz, Math.min(r, .2), who, .65);
  }
}
/** Nothing but air between two points on the plan? Doors and walls block, gates don't. */
export function sees(ax, az, bx, bz) {
  let x = Math.floor(ax), z = Math.floor(az); const ex = Math.floor(bx), ez = Math.floor(bz), dx = bx - ax, dz = bz - az, sx = Math.sign(dx), sz = Math.sign(dz);
  let tx = dx ? ((sx > 0 ? x + 1 : x) - ax) / dx : 9, tz = dz ? ((sz > 0 ? z + 1 : z) - az) / dz : 9; const ix = dx ? Math.abs(1 / dx) : 9, iz = dz ? Math.abs(1 / dz) : 9;
  if (!zoneAt(ax, az) || !zoneAt(bx, bz)) return false;
  for (let n = 0; n < 400 && (x !== ex || z !== ez); n++) {
    let e; if (tx < tz) { e = edges.get(ek(sx > 0 ? x + 1 : x, z, 'v')); x += sx; tx += ix; } else { e = edges.get(ek(x, sz > 0 ? z + 1 : z, 'h')); z += sz; tz += iz; }
    if (e && (e.wall ? !e.wall.glass : e.door.open < .4 && !e.door.see)) return false; if (!zoneAt(x + .5, z + .5)) return false;
  }
  return true;
}
const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const full = new Uint8Array(W * H); for (const b of boxes) for (let x = Math.floor(b.x0); x <= b.x1; x++) for (let z = Math.floor(b.z0); z <= b.z1; z++) if (x + .5 > b.x0 - .22 && x + .5 < b.x1 + .22 && z + .5 > b.z0 - .22 && z + .5 < b.z1 + .22) { const k = cellOf(x + .5, z + .5); if (k >= 0 && Math.abs(floorAt(x + .5, z + .5) - b.y) < 1.05) full[k] = 1; }
export const blocked = k => full[k] === 1;
/** How far every cell is from a point on foot, in metres (Infinity: no way). `who` guard goes through shut doors, not locked ones. */
export function reach(x, z, who = 'guard', most = 9999) {
  const far = new Float32Array(W * H).fill(Infinity), k0 = cellOf(x, z); if (k0 < 0) return far; far[k0] = 0; let edge = [k0];
  while (edge.length) { const next = []; for (const k of edge) { const cx = k % W + X0, cz = Math.floor(k / W) + Z0; if (far[k] >= most) continue; for (const [a, b] of WAYS) { const q = cellOf(cx + a + .5, cz + b + .5); if (q < 0 || far[q] <= far[k] + 1 || cells[q] < 0 || (full[q] && far[k] > 0)) continue; if (shut(cx + a, cz + b, cx, cz, who, 1.3)) continue; far[q] = far[k] + 1; next.push(q); } } edge = next; }
  return far;
}
/** The next point to walk to, down a map made by reach(). Looks a few cells ahead to cut corners. */
export function down(far, x, z, r = .3) {
  let k = cellOf(x, z); if (k < 0 || far[k] === Infinity || far[k] === 0) { if (k >= 0 && far[k] === 0) return null; let best = null, d = 9; for (const [a, b] of [...WAYS, [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const q = cellOf(x + a, z + b); if (q >= 0 && far[q] < Infinity && far[q] + Math.hypot(a, b) < d + 9999) { if (!best || far[q] < best.f) best = { f: far[q], x: Math.floor(x + a) + .5, z: Math.floor(z + b) + .5 }; } } return best; }
  let cx = Math.floor(x), cz = Math.floor(z), out = null;
  for (let i = 0; i < 5; i++) {
    let q = null; for (const [a, b] of WAYS) { const n = cellOf(cx + a + .5, cz + b + .5); if (n >= 0 && far[n] < far[cellOf(cx + .5, cz + .5)] && (!q || far[n] < q.f) && !shut(cx, cz, cx + a, cz + b, 'guard', 1.3)) q = { f: far[n], cx: cx + a, cz: cz + b }; }
    if (!q) break; cx = q.cx; cz = q.cz; const p = { x: cx + .5, z: cz + .5 }; if (i && !open(x, z, p.x, p.z, r)) break; out = p; if (!q.f) break;
  }
  return out;
}
/** Can a body walk straight from one point to the other? */
export function open(ax, az, bx, bz, r) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / .25); let y = floorAt(ax, az);
  for (let i = 1; i <= n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n, k = cellOf(x, z); if (k < 0 || cells[k] < 0 || full[k]) return false; for (const [a, b] of [[r, r], [-r, r], [r, -r], [-r, -r]]) { const o = zoneAt(x + a, z + b); if (!o || o.wall || Math.abs(o.floor(x + a, z + b) - floorAt(x, z)) > .3) return false; } const f = floorAt(x, z); if (Math.abs(f - y) > .5) return false; y = f; }
  const ox = (bz - az) / (d || 1) * r, oz = -(bx - ax) / (d || 1) * r; return sees(ax, az, bx, bz) && sees(ax + ox, az + oz, bx + ox, bz + oz) && sees(ax - ox, az - oz, bx - ox, bz - oz);
}

// ---------- things to pick up and use: y is above the floor
export const items = [
  { id: 'torch', kind: 'torch', x: 27.2, z: 5.6, y: .98 },
  { id: 'staffKey', kind: 'key', x: 92.6, z: 7.3, y: 1.04 }, { id: 'cabKey', kind: 'key', x: 6.7, z: 9.5, y: .83 },
  { id: 'fuse1', kind: 'fuse', x: -23.6, z: 8.9, y: .83 }, { id: 'fuse2', kind: 'fuse', x: 65.5, z: 25.2, y: 1.04 }, { id: 'fuse3', kind: 'fuse', x: 106.5, z: 7.2, y: 1.04 },
  ...[[44.2, 6.5, .52], [13.4, 20.5, .52], [98.3, 4.5, .06], [4.2, 8.4, 1.04], [-9.5, 17.5, .04], [50, 24.4, .52], [12.2, 17.7, .5], [86.9, 31.6, .83], [81, 4.6, .52]].map(([x, z, y], i) => ({ id: 'cell' + i, kind: 'battery', x, z, y })),
  ...[[60.4, 6.5, .52], [31.3, 11.5, .52], [95.4, 7.3, 1.04], [92.4, 21.5, 1.02], [-14.5, 17.5, .04], [40.2, 24.4, .52], [87.3, 32.2, .83]].map(([x, z, y], i) => ({ id: 'page' + i, kind: 'page', page: i, x, z, y })),
].map(i => ({ ...i, y: i.y + floorAt(i.x, i.z) }));
export const uses = [
  { id: 'phone', x: 94, z: 7.35, y: 1.15 }, { id: 'fusebox', x: 11.6, z: 8.5, y: 1.3 }, { id: 'lever', x: 91.6, z: 32.2, y: 1.1 }, { id: 'siren', x: 94.4, z: 29.4, y: 1 },
  { id: 'plaque', x: -25.95, z: 17.0, y: 1.3 }, { id: 'memo', x: 98.9, z: 6.3, y: 1.5 }, { id: 'shutter', x: 113.8, z: 13.5, y: 1.2 }, { id: 'rota', x: 3.1, z: 9.4, y: 1.5 }, { id: 'cat', x: 24.4, z: 6.95, y: 1.4 },
  { id: 'chocolate', x: 33.5, z: 6.3, y: 1.2 }, { id: 'chocolate2', x: 19, z: 20.7, y: 1.2 }, { id: 'rules', x: -2.4, z: 12.05, y: 1.3 }, { id: 'machine', x: 96.4, z: 17.4, y: 1.2 },
].map(i => ({ ...i, y: i.y + floorAt(i.x, i.z) }));
/** Lamps: [x, z, height, colour, reach, group]. 'mains' come on with the power, 'dim' are the emergency ones. */
export const lamps = [];
const lamp = (x, z, y, c, r, g, more = {}) => lamps.push({ x, z, y: y + floorAt(x, z), c, r, g, ...more });
const COLD = [.85, .95, .82], WARM = [1, .78, .46], RED = [.9, .12, .07], SICK = [.45, .62, .38];
for (let x = 11; x < 68; x += 6) { lamp(x, 4.6, 3.9, COLD, 8, 'mains', { shape: 'tube' }); lamp(x, 22.4, 3.9, COLD, 8, 'mains', { shape: 'tube' }); }
for (const x of [23.5, 41, 59]) lamp(x, 4.6, 3.7, SICK, 9, 'dim', { shape: 'bulk' }); for (const x of [15, 37.5, 60]) lamp(x, 22.4, 3.7, SICK, 9, 'dim', { shape: 'bulk' });
for (let x = 21; x < 60; x += 6) lamp(x, 13.5, 3.35, COLD, 7, 'mains', { shape: 'tube' }); for (const x of [23, 37.5, 53.5]) { lamp(x, 13.5, 3.2, SICK, 7.5, 'dim', { shape: 'bulk' }); lamp(x, 9, 2.3, COLD, 5, 'mains', { shape: 'tube' }); lamp(x, 18, 2.3, COLD, 5, 'mains', { shape: 'tube' }); }
for (let x = 62.5; x < 76; x += 3) lamp(x, 13.5, 1.15, WARM, 5.5, x === 62.5 || x === 71.5 ? 'dim' : 'mains', { shape: 'globe' });
for (const [x, z] of [[82, 8], [82, 17], [90, 13], [97, 13], [104, 13], [104, 19]]) lamp(x, z, 3.05, COLD, 9, 'mains', { shape: 'panel' });
lamp(83, 13.5, 2.9, SICK, 10, 'dim', { shape: 'bulk' }); lamp(98, 13.5, 2.9, SICK, 10, 'dim', { shape: 'bulk' }); lamp(111, 13.5, 1.4, [.3, .42, .75], 7, 'dim');
lamp(95, 6, 3, WARM, 6, 'dim', { shape: 'bulk' }); lamp(104.5, 6.5, 3, WARM, 6, 'dim', { shape: 'bulk' }); lamp(96, 20, 3, SICK, 6, 'dim', { shape: 'bulk' });
for (const x of [4, 9, 15]) lamp(x, 14, 2.4, x === 9 ? RED : COLD, 6, x === 9 ? 'dim' : 'mains', { shape: x === 9 ? 'bulk' : 'tube' });
lamp(13, 10, 2.8, RED, 7, 'dim', { shape: 'bulk' }); lamp(6, 10, 2.5, WARM, 5.5, 'dim', { shape: 'bulk' }); lamp(12, 17.5, 2.5, RED, 5, 'dim', { shape: 'bulk' });
lamp(0, 14, 2.3, RED, 6, 'dim', { shape: 'bulk' }); for (const [x, z] of [[-22.5, 9.5], [-12.5, 13.5], [-3.5, 17.5]]) lamp(x, z, 2.2, WARM, 7, 'dim', { shape: 'bulk' }); for (const [x, z] of [[-8, 9.5], [-18, 17.5]]) lamp(x, z, 2.6, WARM, 6, 'mains', { shape: 'bulk' });
lamp(3, 21.5, 1.9, RED, 5, 'dim', { shape: 'bulk' });
for (const x of [36, 48, 60]) lamp(x, 25.5, 2.15, x === 48 ? RED : SICK, 7, 'dim', { shape: 'panel' }); lamp(65.2, 25.5, 2.1, RED, 3, 'dim');
for (const x of [74, 84, 94]) lamp(x, 26.7, 1.7, RED, 6, 'dim', { shape: 'bulk' }); lamp(90.5, 30.5, 2.7, WARM, 7, 'dim', { shape: 'bulk' }); lamp(4, 1.5, 1.8, RED, 5, 'dim', { shape: 'bulk' }); lamp(72, 1.5, 1.8, RED, 5, 'dim', { shape: 'bulk' });
/** Places the Signalman walks between. */
export const beat = [[12.5, 4.5], [31, 4.5], [47, 4], [63, 4.5], [23.5, 13.5], [38, 13.5], [56, 13.5], [80, 13.5], [84, 7], [92, 13], [103, 13], [104.5, 20], [96, 11], [13, 22], [29, 22], [42, 22], [38, 25.5], [52, 25.5], [57, 22], [64, 22], [5, 14], [15, 14], [12, 10.5], [13.2, 17.4], [-8.5, 9.5], [-22.5, 13], [-12.5, 13], [-16, 17.5], [-3.5, 13.5], [2, 21.5], [78, 25.5]];
export const START = { x: 43.6, z: 5.6, yaw: 0 };
