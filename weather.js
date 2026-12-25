// The real weather where the visitor is, turned into strengths from 0 to 1 that the
// sky, rain, snow, fog and lens droplets draw from. Checked every ten minutes and
// eased, so a shower builds up and dies away instead of switching on.

const KEY = 'neo-weather';
const FIELDS = 'weather_code,precipitation,rain,showers,snowfall,snow_depth,cloud_cover,visibility,wind_speed_10m,wind_direction_10m';
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const p = clamp((v - a) / (b - a)); return p * p * (3 - 2 * p); };

// WMO weather codes: how strong each kind of rain and snow is meant to be.
const RAIN = {
  51: .08, 53: .15, 55: .25, 56: .1, 57: .22,          // drizzle
  61: .35, 63: .6, 65: .92, 66: .35, 67: .8,           // rain
  80: .4, 81: .65, 82: 1, 95: .7, 96: .8, 99: 1,       // showers and thunderstorms
};
const SNOW = { 71: .28, 73: .58, 75: 1, 77: .2, 85: .42, 86: .9 };
const CALM = { cloud: 0, rain: 0, snow: 0, fog: 0, thunder: 0, hail: 0, wind: 0, ground: 0 };

export function read(now, lat) {
  const code = now.weather_code | 0;
  // Amounts cover the last `interval` seconds; make them per hour.
  const perHour = 3600 / (now.interval || 3600);
  const wet = (Math.max(now.rain || 0, 0) + Math.max(now.showers || 0, 0)) * perHour;
  const measured = Math.sqrt(clamp(wet / 10));          // 10 mm an hour or more is a downpour
  const named = RAIN[code] || 0;
  const rain = named && wet ? named * .6 + measured * .4 : named * .9 || measured;
  const flakes = Math.sqrt(clamp((now.snowfall || 0) * perHour / 3));
  const snow = SNOW[code] ? (flakes ? SNOW[code] * .6 + flakes * .4 : SNOW[code]) : flakes;
  const seen = Number.isFinite(now.visibility) ? now.visibility : 24000;
  const murk = .75 * (1 - smooth(200, 5000, seen));
  const fog = code === 45 || code === 48 ? Math.max(.6, murk + .2) : murk;
  let cloud = clamp((now.cloud_cover || 0) / 100);
  if (rain > .05 || snow > .05) cloud = Math.max(cloud, .75);
  // The view faces south in the northern half of the world, so west wind blows to the left.
  const eastward = -Math.sin((now.wind_direction_10m || 0) * Math.PI / 180);
  const wind = eastward * clamp((now.wind_speed_10m || 0) / 60) * (lat >= 0 ? -1 : 1);
  return { cloud, rain, snow, fog, wind, thunder: code >= 95 ? 1 : 0, hail: code === 96 || code === 99 ? 1 : 0, ground: smooth(.005, .08, now.snow_depth || 0) };
}

// For previewing: /?weather=drizzle
const presets = {
  clear: {}, cloudy: { cloud: .5 }, overcast: { cloud: 1 },
  drizzle: { cloud: .9, rain: .13, wind: .08 }, rain: { cloud: 1, rain: .5, wind: -.2 }, downpour: { cloud: 1, rain: 1, wind: -.45 },
  storm: { cloud: 1, rain: .9, wind: .5, thunder: 1 }, hail: { cloud: 1, rain: .7, wind: .3, thunder: 1, hail: 1 },
  flurries: { cloud: .8, snow: .25, wind: .08 }, snow: { cloud: 1, snow: .6, wind: -.15, ground: .7 }, blizzard: { cloud: 1, snow: 1, wind: .8, fog: .35, ground: 1 },
  mist: { cloud: .5, fog: .35 }, fog: { cloud: .9, fog: .85 },
};

export function createWeather() {
  const params = new URLSearchParams(location.search);
  const chosen = Object.hasOwn(presets, params.get('weather') || '') ? presets[params.get('weather')] : params.has('at') ? {} : null;
  const state = { ...CALM, ...chosen };
  let target = { ...state }, place = null, asked = 0, first = true;

  function take(now) {
    target = read(now, place.lat);
    if (first) Object.assign(state, target);   // arriving in the middle of a shower
    first = false;
  }
  async function ask() {
    asked = Date.now();
    const at = place, spot = `${at.lat.toFixed(1)},${at.lon.toFixed(1)}`;
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      if (saved?.spot === spot && Date.now() - saved.time < 30 * 60000) take(saved.now);
    } catch {}
    const get = async url => {
      const res = await fetch(url);
      if (!res.ok) throw new Error('No weather');
      return res.json();
    };
    try {
      const now = await get(`/api/weather?lat=${at.lat.toFixed(1)}&lon=${at.lon.toFixed(1)}`)
        .catch(async () => (await get(`https://api.open-meteo.com/v1/forecast?latitude=${at.lat.toFixed(1)}&longitude=${at.lon.toFixed(1)}&current=${FIELDS}`)).current);
      if (at !== place || !now) return;
      take(now);
      try { localStorage.setItem(KEY, JSON.stringify({ spot, time: Date.now(), now })); } catch {}
    } catch {}   // no weather to be had: keep the sky as it is
  }
  return {
    state,
    at(found) {
      const moved = !place || Math.abs(place.lat - found.lat) > .1 || Math.abs(place.lon - found.lon) > .1;
      place = found;
      if (!chosen && moved) ask();
    },
    update(dt) {
      if (!chosen && place && !document.hidden && Date.now() - asked > 10 * 60000) ask();
      const k = 1 - Math.exp(-dt / 4);
      for (const name in state) state[name] += (target[name] - state[name]) * k;
    },
  };
}
