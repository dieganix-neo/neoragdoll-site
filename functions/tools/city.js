// The 3D model of east London, York Road to Mile End Park (files in /city/app/ and /city/tiles/).
export async function onRequestGet({ request, env }) {
  const page = await env.ASSETS.fetch(new Request(new URL('/city/app/', request.url), request));
  const res = new Response(page.body, page);
  res.headers.set('cache-control', 'no-cache');
  res.headers.set('x-frame-options', 'SAMEORIGIN');   // NEO OS, the homepage, may open it in a window
  return res;
}
