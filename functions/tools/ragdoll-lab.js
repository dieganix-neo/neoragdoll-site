// Ragdoll Lab, the physics game (built from neo-ragdoll-lab/ into /ragdoll-lab/).
export async function onRequestGet({ request, env }) {
  const page = await env.ASSETS.fetch(new Request(new URL('/ragdoll-lab/', request.url), request));
  const res = new Response(page.body, page);
  res.headers.set('cache-control', 'no-cache');
  res.headers.set('x-frame-options', 'SAMEORIGIN');   // NEO OS, the homepage, may open it in a window
  return res;
}
