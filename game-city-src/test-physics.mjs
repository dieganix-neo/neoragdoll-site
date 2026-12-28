// Throws people and cars about without a screen, and checks that nothing explodes, sinks, passes through a wall or never comes to rest.
// node game-city-src/test-physics.mjs
import fs from 'node:fs'; import zlib from 'node:zlib'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const D = path.join(path.dirname(fileURLToPath(import.meta.url)), '../game-city/'), made = new Map(), code = f => { if (!made.has(f)) made.set(f, 'data:text/javascript;base64,' + Buffer.from(fs.readFileSync(D + f, 'utf8').replace(/from '\/game-city\/([\w-]+\.js)[^']*'/g, (_, g) => `from '${code(g)}'`)).toString('base64')); return made.get(f); }, load = f => import(code(f));
const { Space, Loose } = await load('physics.js'), { Puppet } = await load('puppet.js'), { Drive } = await load('drive.js'), { Roads } = await load('roads.js'), { setHeights, height, parse } = await load('data.js'), { J, NJ, REST, toWorld } = await load('body.js'), { CARS } = await load('models.js');
const meta = JSON.parse(fs.readFileSync(D + 'data/city.json')), raw = zlib.gunzipSync(fs.readFileSync(D + 'data/traffic.bin')), T = parse(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)); setHeights(meta.H);
const solids = new Map(), roads = new Roads(T, meta), drive = new Drive({ solids }, roads, meta), space = new Space(drive, roads); let seed = 3; const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// a wall 6 m east of wherever we are
const wall = (x, z) => { const g = new Map(), o = { t: 0, x: x + 6.5, z, c: 1, s: 0, hx: .5, hz: 40, top: 60, base: space.ground(x, z) }; for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) g.set((Math.floor(x / 16) + a) * 4096 + Math.floor(z / 16) + b, [o]); solids.clear(); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) solids.set((Math.floor((x + 3072) / 256) + i) + '_' + (Math.floor((z + 3072) / 256) + j), g); drive._ax = null; return o; };
let fails = 0; const say = (name, ok, r) => { console.log((ok ? 'ok   ' : 'FAIL ') + name, JSON.stringify(r)); if (!ok) fails++; };
const SPOTS = [[300, 1700], [1900, -2130], [-2450, -2050], [100, 2300], [100, 2470]];

// ---------- people ----------
const limp = (x, y, z, a, v, b, up) => { const W = new Float32Array(NJ * 3); toWorld(REST, x, y, z, a, 1, W); const g = new Puppet(0, 1); g.start(W, Math.cos(b) * v, up, Math.sin(b) * v, a); g.owner = { will(dt) { g.loose(); g.limp = 1; g.mu = .65; } }; return g; }, LINKS = [[J.hipL, J.knL], [J.knL, J.anL], [J.shR, J.elR], [J.elR, J.haR], [J.pelvis, J.chest], [J.chest, J.head]], size = (p, a, b) => Math.hypot(...[0, 1, 2].map(k => p[a * 3 + k] - p[b * 3 + k]));
{
  let worst = 0, sunk = 0, slow = 0, ok = 0, through = 0, nan = 0, n = 0, time = 0; const rest = [];
  for (const [x, z] of SPOTS) for (let i = 0; i < 24; i++) {
    n++; const o = wall(x, z), y = space.ground(x, z), b = rnd() * 6.28, g = limp(x, y, z, rnd() * 6.28, 2 + rnd() * 18, b, rnd() * 4); if (i % 2) g.hit(rnd() * NJ | 0, Math.cos(b) * 5, 1, Math.sin(b) * 5);
    let t = 0; for (; t < 14; t += 1 / 60) { g.step(1 / 60, space, []); for (const q of g.p) if (!isFinite(q)) nan = 1; if (nan) break; if (t > .1) for (const [p, q] of LINKS) worst = Math.max(worst, Math.abs(size(g.p, p, q) / size(REST, p, q) - 1)); for (const p of [J.pelvis, J.head, J.chest]) { if (x < o.x && g.p[p * 3] > o.x + .1) { through++; if (process.env.V) console.log(x, i, g.p[p * 3 + 1] - y, g.p[p * 3 + 2] - z); } sunk = Math.max(sunk, space.ground(g.p[p * 3], g.p[p * 3 + 2], g.p[p * 3 + 1] + 1) - g.p[p * 3 + 1]); } if (g.still > .5) break; }
    if (nan) break; if (t >= 14) slow++; else ok++; rest.push(t); time += t;
  }
  say('ragdolls come to rest', !nan && !slow, { thrown: n, settled: ok, averageSeconds: +(time / n).toFixed(1), longest: +Math.max(...rest).toFixed(1) }); say('ragdolls hold together', worst < .3, { mostStretch: +worst.toFixed(2) }); say('ragdolls stay out of ground and walls', sunk < .08 && !through, { deepest: +sunk.toFixed(3), throughWall: through });
}
// a car hits somebody: they end up thrown, not dragged inside it
{
  let inside = 0, far = [], n = 0; for (const type of Object.keys(CARS)) for (const v of [6, 11, 17, 26]) for (const l of [-.6, 0, .5]) { n++; solids.clear(); drive._ax = null; const [x, z] = SPOTS[0], y = space.ground(x, z), k = { x: x - 3.2, y, z: z - l, a: 0, h: CARS[type].L / 2, wide: CARS[type].W, v, vx: v, vz: 0, shape: CARS[type] }; let g = null; for (let t = 0; t < 3; t += 1 / 60) { k.x += k.vx / 60; if (t > .6) k.v = k.vx = Math.max(0, k.vx - 11 / 60); if (!g && Math.abs(x - k.x) < k.h + .24) g = limp(x, y, z, 1.5, v * .35, 0, .3); g?.step(1 / 60, space, [k]); if (g && t > 1) for (const p of [0, 1, 2]) if (Math.abs(g.p[p * 3] - k.x) < k.h - .3 && Math.abs(g.p[p * 3 + 2] - k.z) < k.wide - .25 && g.p[p * 3 + 1] - y > .25 && g.p[p * 3 + 1] - y < .6) { inside++; break; } } far.push(g.p[0] - x); }
  say('cars throw people, never swallow them', !inside, { hits: n, inside, thrown: [Math.min(...far).toFixed(1), Math.max(...far).toFixed(1)] });
}
// ---------- cars ----------
{
  let nan = 0, moving = 0, sunk = 0, through = 0, n = 0, tipped = 0, most = 0, flew = 0; const types = Object.keys(CARS); for (const [x, z] of SPOTS.slice(0, 4)) for (let i = 0; i < 20; i++) {
    n++; const o = wall(x, z), q = CARS[types[i % 5]], a = rnd() * 6.28, y = space.ground(x, z), v = 4 + rnd() * 30, b = new Loose({ x, y: y + .02, z, a, h: q.L / 2, wide: q.W, shape: q }, Math.cos(a) * v, 0, Math.sin(a) * v, (rnd() - .5) * 5); b.impulse((rnd() - .5) * 9000, rnd() * 6500, (rnd() - .5) * 9000, x + (rnd() - .5) * 3, y + rnd(), z + (rnd() - .5) * 1.6);
    let t = 0; for (; t < 25 && !b.asleep; t += 1 / 60) { b.step(1 / 60, space, []); if (!isFinite(b.x + b.y + b.a)) { nan++; break; } flew = Math.max(flew, b.y - space.ground(b.x, b.z)); if (x < o.x - 1 && b.pos[0] > o.x && Math.abs(b.pos[2] - z) < 39) { through++; if (process.env.V) console.log("car", x, i, v.toFixed(1), b.pos[1]-y, b.pos[2]-z); } } if (!b.asleep) moving++; if (b.U[1] < .6) tipped++; sunk = Math.max(sunk, space.ground(b.pos[0], b.pos[2]) - b.pos[1]); most = Math.max(most, t);
  }
  say('knocked cars come to rest', !nan && !moving, { cars: n, notANumber: nan, stillMoving: moving, endedOnSideOrRoof: tipped, longest: +most.toFixed(1), highest: +flew.toFixed(1) }); say("knocked cars stay out of ground and walls", sunk <= 0 && !through, { deepest: +sunk.toFixed(2), throughWall: through });
  solids.clear(); drive._ax = null; const [x, z] = SPOTS[0], y = space.ground(x, z), q = CARS.hatch, A = new Loose({ x, y, z, a: 0, h: 2.1, wide: .9, shape: q }, 14, 0, 0, 0), B = new Loose({ x: x + 7, y, z: z + .3, a: 1.2, h: 2.1, wide: .9, shape: q }, 0, 0, 0, 0); B.asleep = true; let deep = 0; for (let t = 0; t < 12; t += 1 / 60) { A.step(1 / 60, space, [B]); B.step(1 / 60, space, [A]); deep = Math.max(deep, 0); } const gap = Math.hypot(A.x - B.x, A.z - B.z); say('one car shoves another', B.x - x > 7.6 && gap > 1.8 && A.asleep && B.asleep, { moved: +(B.x - x - 7).toFixed(1), gap: +gap.toFixed(1) });
}
process.exitCode = fails ? 1 : 0;
