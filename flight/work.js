// The menus for missions and the career. main.js hands over what it needs and flies the job that comes back.
import { PLANES, KNOT } from '/flight/physics.js?v=20261230020032';
import { WEATHER } from '/flight/weather.js?v=20261230020032';
import { SPECIAL, TRADE, board, bill, fresh, money, special } from '/flight/jobs.js?v=20261230020032';
export const stars = n => `<span class="stars" role="img" aria-label="${n} of 3 stars">${[1, 2, 3].map(i => `<i${i <= n ? ' class="on"' : ''}></i>`).join('')}</span>`;
const clock = h => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round(h % 1 * 60)).padStart(2, '0')}`;
export class Work {
  constructor(S, strips) { this.S = S; this.strips = strips; const c = S.career; if (!c || !Array.isArray(c.planes) || !TRADE[c.plane] || !Number.isFinite(c.money)) S.career = fresh(); }
  get c() { return this.S.career; }
  get here() { return this.strips.find(s => s.id === this.c.at) || this.strips[0]; }
  missions() { const S = this.S; return `<div class="picks two">${Object.entries(SPECIAL).map(([k, m]) => `<button class="job" data-do="mission" data-kind="${k}"><span>${m.name}</span><span>${stars(S.won?.[k] || 0)}</span></button>`).join('')}</div><p class="dim">Each time you fly one it is somewhere else, in other weather. The plane comes with it.</p>`; }
  career() {
    const c = this.c, list = this.jobs = board(c, this.strips, PLANES);
    return `<button data-do="shop" class="plane"><span class="gold">${money(c.money)}</span><span>${PLANES[c.plane].name} at ${this.here.name}</span></button>
      ${list.map((j, i) => `<button class="job" data-do="job" data-n="${i}"><span><b style="font-weight:400">${j.name}</b><b class="gold" style="font-weight:400">${money(j.pay)}</b></span><span class="dim">${j.kind === 'trip' ? `${j.km.toFixed(0)} km` : j.lent ? `They lend you the ${PLANES[j.plane].name}` : `In your ${PLANES[j.plane].name}`}, ${WEATHER[j.weather].name.toLowerCase()}, ${clock(j.hour)}</span></button>`).join('')}`;
  }
  shop() {
    const c = this.c; return `<div class="head"><h2>Your planes</h2><span class="gold">${money(c.money)}</span><button data-do="back">Done</button></div><p class="dim">Flights done: ${c.done}. Bigger planes earn more for each kilometre.</p>
      ${Object.entries(TRADE).sort((a, b) => a[1].price - b[1].price).map(([k, t]) => { const own = c.planes.includes(k), on = c.plane === k; return `<button class="job" data-do="${own ? 'take' : 'buy'}" data-kind="${k}" ${on ? 'aria-pressed="true"' : ''} ${!own && c.money < t.price ? 'disabled' : ''}><span><b style="font-weight:400">${PLANES[k].name}</b><b class="gold" style="font-weight:400">${on ? 'Flying it' : own ? 'Yours' : money(t.price)}</b></span><span class="dim">${t.seats ? `${t.seats} seat${t.seats > 1 ? 's' : ''}` : t.cargo ? 'Cargo' : k === 'kite' ? 'No seats' : 'Patrols'}, up to ${Math.round(PLANES[k].never * KNOT / 5) * 5} knots, earns x${t.worth}</span></button>`; }).join('')}<button data-do="wipe">Start the career again</button>`;
  }
  buy(k) { const c = this.c, t = TRADE[k]; if (c.planes.includes(k) || c.money < t.price) return false; c.money -= t.price; c.planes.push(k); this.take(k); return true; }
  take(k) { const c = this.c; c.plane = k; const s = PLANES[k], h = this.here; if (h.water && !s.floats && !s.rotor || h.deck && s.size > 5) c.at = 'neo'; }
  next(kind) { const S = this.S; S.tries ||= {}; const n = S.tries[kind] || 0; S.tries[kind] = n + 1; return special(kind, n); }
  /** Money for a finished job: rows for the table. */
  settle(job, m, a, cost) {
    const c = this.c, n = m.done.stars, pay = Math.round(job.pay * [0, .75, 1, 1.25][n] / 10) * 10, b = job.lent || job.kind !== 'trip' && a.kind !== c.plane ? { fuel: 0, repairs: 0 } : cost; const sum = pay - b.fuel - b.repairs; c.money = Math.max(0, c.money + sum); c.done++; c.stars += n; if (job.kind === 'trip') c.at = job.to;
    return [['Pay', money(pay)], ...(b.fuel ? [['Fuel', '-' + money(b.fuel)]] : []), ...(b.repairs ? [['Repairs', '-' + money(b.repairs)]] : []), ['You have', money(c.money)]];
  }
  /** A crash costs a repair, never more than you have. */
  crashed(job, a) { const c = this.c; if (job.lent) return 0; const cost = Math.min(c.money, Math.round(120 * TRADE[a.kind].worth + TRADE[a.kind].price * .05)); c.money -= cost; return cost; }
}
export { bill, money };
