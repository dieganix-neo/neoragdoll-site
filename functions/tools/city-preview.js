// The 3D model of Bow (files in /city/). A preview, so it is not on the Tools page yet.
export async function onRequestGet({ request, env }) {
  const page = await env.ASSETS.fetch(new Request(new URL('/city/', request.url), request));
  const res = new Response(page.body, page);
  res.headers.set('cache-control', 'no-cache');
  res.headers.set('x-frame-options', 'SAMEORIGIN');   // NEO OS, the homepage, may open it in a window
  return res;
}
