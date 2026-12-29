// The rules of a race besides the track and laps: the weather, the hour and the tyres.
export const WEATHER = { dry: 'Dry', rain: 'Rain', fog: 'Fog', change: 'Changing' }, TIMES = { track: 'The track’s', day: 'Midday', dusk: 'Sunset', night: 'Night' };
export const HOUR = { day: 12.5, dusk: 18.7, night: 23 };
export const PLAIN = { weather: 'dry', hour: 'track', wear: false, own: false };
export const tidy = r => ({ weather: Object.hasOwn(WEATHER, r?.weather) ? r.weather : 'dry', hour: Object.hasOwn(TIMES, r?.hour) ? r.hour : 'track', wear: r?.wear === true, own: r?.own === true });
export const tell = (r, snow) => [{ dry: 'dry', rain: snow ? 'snow' : 'rain', fog: 'fog', change: 'changing weather' }[r.weather], { track: '', day: 'midday', dusk: 'sunset', night: 'night' }[r.hour], r.wear ? 'tyre wear' : '', r.own ? 'own cars' : ''].filter(Boolean).join(', ').replace(/^./, c => c.toUpperCase());

const ease = v => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };
// The weather so many seconds into a race that takes about "whole" seconds. The same seed gives everyone the same rain.
export function sky(rules, seed, secs, whole) {
  if (rules.weather === 'fog') return { rain: 0, wet: .15, mist: 1 };
  if (rules.weather === 'rain') return { rain: 1, wet: 1, mist: 0 };
  if (rules.weather !== 'change') return { rain: 0, wet: 0, mist: 0 };
  const turn = whole * (.25 + .3 * ((seed * 7919) % 101) / 100), f = (secs - turn) / 14, late = (secs - turn - 6) / 24;
  return seed % 2 ? { rain: ease(f), wet: ease(late), mist: 0 } : { rain: 1 - ease(f), wet: 1 - ease(late / 1.6), mist: 0 };   // it starts, or it stops
}
