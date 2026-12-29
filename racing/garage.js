// Your car: parts you buy with coins, how it is set up, and how it looks. Free of three.js and the page.
export const COSTS = [400, 900, 1800, 3500];
export const PARTS = {
  engine: { name: 'Engine', about: 'Pulls harder out of bends', add: { power: .045 } },
  gearbox: { name: 'Gearbox', about: 'A higher top speed', add: { top: .011 } },
  rubber: { name: 'Grip', about: 'Faster through every bend', add: { grip: .018 } },
  brakes: { name: 'Brakes', about: 'Brake later', add: { brake: .06 } },
  steering: { name: 'Steering', about: 'Turns in quicker', add: { turn: .08, grip: .004 } },
  boost: { name: 'Boost tank', about: 'Boost lasts longer', add: { boost: .11 } },
};
// Different bodies, each a little better at something. Parts and tuning go on whichever one you drive.
export const CARS = {
  gt: { name: 'NEO GT', about: 'Good at everything', cost: 0, add: {} },
  i3: { name: 'BMW i3', about: 'Silent. Tiny. Off the line first', cost: 0, add: { power: .16, top: -.06, turn: .1, grip: -.02, slide: -.2 } },
  hopper: { name: 'Hopper', about: 'Small rally car, loves bends', cost: 1500, add: { turn: .14, grip: .03, power: .03, top: -.025 } },
  brute: { name: 'Brute', about: 'Big engine, happy to slide', cost: 2500, add: { power: .13, top: .02, grip: -.02, slide: .2 } },
  arrow: { name: 'Arrow', about: 'The fastest thing here', cost: 8000, add: { top: .035, grip: .035, power: .05, brake: .06 } },
};
// Each goes from -2 to 2, and gives something for something else
export const TUNES = {
  gears: { name: 'Gears', low: 'Quick start', high: 'Top speed', add: { power: -.022, top: .009 } },
  wing: { name: 'Wing', low: 'Fast', high: 'Grippy', add: { grip: .012, top: -.008 } },
  tail: { name: 'Back end', low: 'Steady', high: 'Slides', add: { slide: .16, grip: -.006, turn: .06 } },
};
export const FINISH = { gloss: ['Gloss', 0], metallic: ['Metallic', 400], matte: ['Matte', 400], chrome: ['Chrome', 1500] };
export const EXTRA = { stripe: 250, rims: 250 };   // the first time you put one on
export const NEW = { cash: 500, parts: {}, tune: {}, look: { finish: 'gloss' }, owned: [] };

const level = (g, k) => Math.max(0, Math.min(4, Math.floor(g?.parts?.[k]) || 0));
export function specOf(g) {
  const s = { power: 1, top: 1, grip: 1, brake: 1, boost: 1, turn: 1, slide: 1 };
  for (const [k, p] of Object.entries(PARTS)) for (const [q, v] of Object.entries(p.add)) s[q] += v * level(g, k);
  for (const [k, p] of Object.entries(TUNES)) { const n = Math.max(-2, Math.min(2, Math.round(g?.tune?.[k]) || 0)); for (const [q, v] of Object.entries(p.add)) s[q] += v * n; }
  for (const [q, v] of Object.entries(CARS[g?.look?.car]?.add || {})) s[q] += v;
  return s;
}
// A rival's car with every part at this level, which may be a fraction
export const rivalSpec = n => { const s = specOf(); for (const p of Object.values(PARTS)) for (const [q, v] of Object.entries(p.add)) s[q] += v * n; return s; };
export const average = g => Object.keys(PARTS).reduce((a, k) => a + level(g, k), 0) / Object.keys(PARTS).length;
export const price = (g, k) => COSTS[level(g, k)];   // nothing when it is as good as it gets
export function buy(g, k) { const p = price(g, k); if (!p || g.cash < p) return false; g.cash -= p; g.parts[k] = level(g, k) + 1; return true; }
// Something for the look of the car, paid for once
export function own(g, id, cost) { if (!cost || g.owned.includes(id)) return true; if (g.cash < cost) return false; g.cash -= cost; g.owned.push(id); return true; }
export const prize = (at, laps, hard = 1) => Math.round([500, 350, 250, 180, 130, 100, 80, 60][at - 1] * ({ 1: .5, 3: 1, 5: 1.5, 10: 2.7 }[laps] || laps / 3) * [.7, 1, 1.4][hard] / 10) * 10;
const colour = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : null;
export const tidyLook = l => ({ car: Object.hasOwn(CARS, l?.car) ? l.car : 'gt', paint: Number.isInteger(l?.paint) ? l.paint : 0, hex: colour(l?.hex), finish: Object.hasOwn(FINISH, l?.finish) ? l.finish : 'gloss', stripe: colour(l?.stripe), rims: colour(l?.rims) });
