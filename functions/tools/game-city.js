// Eastmere, the invented city you can drive around (files in /game-city/, made by /game-city-src/).
export async function onRequestGet({ request, env }) {
  const page = await env.ASSETS.fetch(new Request(new URL('/game-city/', request.url), request));
  const res = new Response(page.body, page);
  res.headers.set('cache-control', 'no-cache');
  res.headers.set('x-frame-options', 'SAMEORIGIN');   // NEO OS, the homepage, may open it in a window
  return res;
}
