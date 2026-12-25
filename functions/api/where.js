// Roughly where the visitor is, worked out by Cloudflare from their connection.
// The homepage uses it to put the sun in the right place. It is only sent back to
// the visitor's own browser: nothing is stored, and no permission is needed.
export function onRequestGet({ request }) {
  const cf = request.cf || {};
  const lat = parseFloat(cf.latitude), lon = parseFloat(cf.longitude);
  const known = Number.isFinite(lat) && Number.isFinite(lon);
  const place = known ? { lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100, zone: cf.timezone || null } : {};
  return Response.json(place, { headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}
