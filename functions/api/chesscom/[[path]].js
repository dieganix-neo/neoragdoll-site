// Fallback relay for Chess.com's public API, used by the Chess tool when a
// browser can't reach api.chess.com directly (e.g. a bot check). Read-only,
// player game data only, cached briefly at the edge.
export async function onRequestGet({ params }) {
  const parts = [].concat(params.path || []).map(String);
  const path = parts.join('/');
  // Allowed: player/<name>/games/archives and player/<name>/games/<yyyy>/<mm>
  if (!/^player\/[\w-]{1,40}\/games\/(archives|\d{4}\/\d{2})$/.test(path)) return new Response('Not found', { status: 404 });
  const r = await fetch('https://api.chess.com/pub/' + path, {
    headers: { 'user-agent': 'NEO Tools chess review (neoragdoll.co.uk)', accept: 'application/json' },
    cf: { cacheTtl: 120, cacheEverything: true },
  });
  return new Response(r.body, {
    status: r.status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=60' },
  });
}
