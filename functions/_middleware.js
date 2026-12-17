// passwords.neoragdoll.co.uk serves only the password manager and its API.
export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  if (!url.hostname.startsWith('passwords.')) return next();
  if (url.pathname === '/api/vault' || url.pathname === '/api/icon') return next();
  if (url.pathname === '/neo-passwords-extension.zip') return next();
  if (url.pathname === '/favicon.ico' || url.pathname.startsWith('/icons/')) return next();
  if (url.pathname === '/' || url.pathname === '/index.html') {
    const page = await env.ASSETS.fetch(new Request(new URL('/passwords/', url), request));
    const res = new Response(page.body, page);
    res.headers.set('x-robots-tag', 'noindex, nofollow');
    res.headers.set('cache-control', 'no-cache');
    res.headers.set('x-frame-options', 'DENY');
    res.headers.set('referrer-policy', 'no-referrer');
    return res;
  }
  if (url.pathname === '/robots.txt') return new Response('User-agent: *\nDisallow: /\n', { headers: { 'content-type': 'text/plain' } });
  return Response.redirect(url.origin + '/', 302);
}
