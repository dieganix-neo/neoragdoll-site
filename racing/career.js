// The career: four cups, each a few races for points, and Vex, who has won all of them before you came along.
export const POINTS = [10, 7, 5, 3, 2, 1];
const R = (track, laps, weather = 'dry', hour = 'track', wear = false) => ({ track, laps, rules: { weather, hour, wear } });
export const CUPS = [
  { name: 'Lakeside Cup', prize: 1200, skill: .82, parts: 0, races: [R('pine', 3), R('canyon', 3), R('pine', 3, 'rain')],
    before: ['New here? The lake has eaten faster cars than yours.', 'You can keep up on tarmac you know. Let’s see the canyon.', 'Rain. My favourite. You did bring wet tyres?'], win: 'Fine. The small cup is yours. The desert is a different story.', lose: 'Come back when you’ve learned to brake.' },
  { name: 'Desert Cup', prize: 2500, skill: .89, parts: 1, races: [R('canyon', 3, 'dry', 'dusk'), R('pine', 3, 'fog'), R('canyon', 3, 'dry', 'night'), R('aurora', 3)],
    before: ['I learned to drive on this road. Try not to stare at the sunset.', 'Can’t see the bends? Just follow my lights.', 'Same canyon, no sun. Still think you’re quick?', 'You’re making me work for it. Up the mountain, then.'], win: 'Nobody has beaten me out here before. I went home and rebuilt my engine.', lose: 'The desert keeps its cup. Nice paint, though.' },
  { name: 'Northern Cup', prize: 4500, skill: .96, parts: 2, races: [R('aurora', 3, 'rain', 'day'), R('pine', 5, 'change', 'track', true), R('canyon', 3, 'rain', 'night'), R('aurora', 5, 'dry', 'night', true)],
    before: ['Snow. One slide and you’re in the barrier.', 'The sky can’t make up its mind today. I already have a plan for the pits.', 'Half the grid stayed home tonight. I’m glad you didn’t.', 'You know, I used to do this alone. This is better.'], win: 'Alright. You’re the real thing. One cup left, and I won’t hold back.', lose: 'Close. Closer than I’d like.' },
  { name: 'NEO Championship', prize: 9000, skill: 1.01, parts: 3.2, races: [R('pine', 5, 'dry', 'day', true), R('canyon', 5, 'change', 'dusk', true), R('aurora', 5, 'rain', 'night', true), R('pine', 5, 'rain', 'night', true), R('canyon', 10, 'dry', 'track', true)],
    before: ['Five races. Everything I have, against everything you have.', 'My team wanted a quiet season. I said no. You were coming.', 'If you beat me in this snow, I’ll tell everyone you’re the best.', 'I barely slept. Did you?', 'Last one. Whatever happens, race me again next year.'], win: 'Champion. I’d say I let you win, but we both know I didn’t. See you on the grid.', lose: 'Still mine. But you made me earn it. Again?' },
];
export const FIELD = [['Vex', '#b7ff2a'], ['Comet', '#2f7bff'], ['Mochi', '#ff6fae'], ['Volt', '#f7d21a'], ['Fern', '#2fae5c']];
export const START = { cup: 0, race: 0, points: {}, best: [] };
export const tidyCareer = c => ({ cup: Math.max(0, Math.min(CUPS.length - 1, c?.cup | 0)), race: Math.max(0, c?.race | 0), points: c?.points && typeof c.points === 'object' ? c.points : {}, best: Array.isArray(c?.best) ? c.best : [] });
export const open = (c, k) => k === 0 || c.best[k - 1] > 0 && c.best[k - 1] <= 3;   // the top three move on
export const table = c => ['You', ...FIELD.map(f => f[0])].map(name => [name, c.points[name] || 0]).sort((a, b) => b[1] - a[1] || (a[0] === 'You' ? -1 : b[0] === 'You' ? 1 : 0));
// names: everyone in the order they finished. Gives the place in the cup once its last race is done.
export function finishRace(c, names) {
  names.forEach((n, i) => { c.points[n] = (c.points[n] || 0) + (POINTS[i] || 0); }); c.race++;
  if (c.race < CUPS[c.cup].races.length) return 0;
  const at = table(c).findIndex(r => r[0] === 'You') + 1; c.best[c.cup] = Math.min(c.best[c.cup] || 99, at); return at;
}
export function pickCup(c, k) { c.cup = k; c.race = 0; c.points = {}; }
