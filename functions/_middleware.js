// passwords.neoragdoll.co.uk serves only the password manager and its API.
// tag.neoragdoll.co.uk serves only the Meltdown game (files live in /meltdown/).
export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  if (url.hostname.startsWith('tag.')) return tagSite(url, request, env, next);
  if (url.hostname.startsWith('server.')) return serverSite(url, request, env, next);
  if (!url.hostname.startsWith('passwords.')) return next();
  if (url.pathname === '/api/vault' || url.pathname === '/api/icon') return next();
  if (url.pathname === '/neo-passwords-extension.zip') return next();
  if (url.pathname === '/favicon.ico' || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/font/')) return next();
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

async function tagSite(url, request, env, next) {
  if (url.pathname.startsWith('/meltdown/') && url.pathname !== '/meltdown/') return next();
  if (url.pathname === '/favicon.ico' || url.pathname.startsWith('/font/')) return next();
  if (url.pathname === '/' || url.pathname === '/index.html') {
    const page = await env.ASSETS.fetch(new Request(new URL('/meltdown/', url), request));
    const res = new Response(page.body, page);
    res.headers.set('cache-control', 'no-cache');
    return res;
  }
  if (url.pathname === '/robots.txt') return new Response('User-agent: *\nAllow: /\n', { headers: { 'content-type': 'text/plain' } });
  return Response.redirect(url.origin + '/', 302);
}

// server.neoragdoll.co.uk serves only the Minecraft server dashboard (files in /server/).
async function serverSite(url, request, env, next) {
  if (url.pathname.startsWith('/api/mc/')) return next();
  if (url.pathname.startsWith('/server/') && url.pathname !== '/server/') return next();
  if (url.pathname === '/favicon.ico' || url.pathname.startsWith('/icons/')) return next();
  if (url.pathname === '/' || url.pathname === '/index.html') {
    const page = await env.ASSETS.fetch(new Request(new URL('/server/', url), request));
    const res = new Response(page.body, page);
    res.headers.set('x-robots-tag', 'noindex, nofollow');
    res.headers.set('cache-control', 'no-cache');
    res.headers.set('x-frame-options', 'DENY');
    res.headers.set('referrer-policy', 'no-referrer');
    res.headers.set('content-security-policy', "default-src 'self'; img-src 'self' data: https://mc-heads.net; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    return res;
  }
  if (url.pathname === '/robots.txt') return new Response('User-agent: *\nDisallow: /\n', { headers: { 'content-type': 'text/plain' } });
  return Response.redirect(url.origin + '/', 302);
}
