// Site icons for the password manager, e.g. /api/icon?d=github.com
// Fetched from Google's favicon service by Cloudflare, not by the browser, so
// the vault never tells a third party which sites you have accounts on.
// Icons are cached for a week. Unknown sites return 404 and the app shows a letter instead.
export async function onRequestGet({ request }) {
  const d = (new URL(request.url).searchParams.get('d') || '').toLowerCase();
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d) || d.length > 253) return new Response('Bad domain', { status: 400 });
  const res = await fetch(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(d)}&sz=64`, {
    cf: { cacheTtl: 604800, cacheEverything: true },
    headers: { 'user-agent': 'Mozilla/5.0 (neoragdoll icon fetch)' },
  });
  if (!res.ok) return new Response('No icon', { status: 404, headers: { 'cache-control': 'public, max-age=86400' } });
  return new Response(res.body, {
    headers: {
      'content-type': res.headers.get('content-type') || 'image/png',
      'cache-control': 'public, max-age=604800, immutable',
      'x-content-type-options': 'nosniff',
    },
  });
}
