// The weather right now near a place, from Open-Meteo (free, no key, CC BY 4.0).
// Asked for by Cloudflare rather than the visitor's browser, for a spot rounded to
// about 10 km, and shared between nearby visitors for ten minutes.
const FIELDS = 'weather_code,precipitation,rain,showers,snowfall,snow_depth,cloud_cover,visibility,wind_speed_10m,wind_direction_10m';

export async function onRequestGet({ request, waitUntil }) {
  const params = new URL(request.url).searchParams;
  const lat = Number(params.get('lat') || NaN), lon = Number(params.get('lon') || NaN);
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return Response.json({ error: 'Bad place' }, { status: 400 });
  const source = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(1)}&longitude=${lon.toFixed(1)}&current=${FIELDS}`;
  const cache = caches.default, key = new Request(source);
  const saved = await cache.match(key);
  if (saved) return saved;
  let current;
  try {
    const res = await fetch(source, { signal: AbortSignal.timeout(6000) });
    if (res.ok) current = (await res.json()).current;
  } catch {}
  if (!current) return Response.json({ error: 'No weather' }, { status: 502, headers: { 'cache-control': 'no-store' } });
  const res = Response.json(current, { headers: { 'cache-control': 'public, max-age=600', 'x-content-type-options': 'nosniff' } });
  waitUntil(cache.put(key, res.clone()));
  return res;
}
