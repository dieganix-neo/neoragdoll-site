import { gamePage } from './_lib/game-page.js';
import { STAMP } from './_lib/stamp.js';

// passwords.neoragdoll.co.uk serves only the password manager and its API.
// tag.neoragdoll.co.uk used to host a game; it now answers 404.
export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  if (url.hostname.startsWith('tag.')) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' } });
  // Cloudflare can keep serving a deleted page from its cache, so the old game path is refused here.
  if (/^\/meltdown(\/|$)/.test(url.pathname)) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' } });
  // The same for the removed city game, which goes to the homepage.
  if (/^\/game-city(\/|$)/.test(url.pathname)) return new Response(null, { status: 302, headers: { location: 'https://neoragdoll.co.uk/', 'cache-control': 'no-store' } });
  // And for NEO Racing, removed in December 2026. Its invite links (/race/CODE) go there too.
  if (/^\/(racing|race|tools\/racing)(\/|$)/.test(url.pathname)) return new Response(null, { status: 302, headers: { location: 'https://neoragdoll.co.uk/', 'cache-control': 'no-store' } });
  // And for Ragdoll Playground, removed on 30 December 2026.
  if (/^\/(tools\/)?playground(\/|$)/.test(url.pathname)) return new Response(null, { status: 302, headers: { location: 'https://neoragdoll.co.uk/', 'cache-control': 'no-store' } });
  if (url.hostname.startsWith('server.')) return serverSite(url, request, env, next);
  if (url.hostname.startsWith('2fa.')) return codesSite(url, request, env, next);
  if (/^\/2fa\/?$/.test(url.pathname)) return codesPage(url, request, env);   // preview deployments have no 2fa. address
  if (url.hostname.startsWith('typetest.')) return typingSite(url, request, env, next);
  if (/^\/typetest\/?$/.test(url.pathname)) return typingPage(url, request, env);   // the Tools page links here, and previews have no typetest. address
  // The game was first spelt with two i's
  if (url.hostname.startsWith('kriilion.')) return Response.redirect('https://neoragdoll.co.uk/krillion/', 302);
  if (/^\/kriilion\/?$/.test(url.pathname)) return Response.redirect(url.origin + '/krillion/', 302);
  if (url.hostname.startsWith('krillion.')) return divingSite(url, request, env, next);
  if (/^\/krillion\/?$/.test(url.pathname)) return divingPage(url, request, env);   // the Tools page links here, and previews have no krillion. address
  if (url.hostname.startsWith('cat.')) return catSite(url, request, env, next);
  if (!url.hostname.startsWith('passwords.')) {
    // There is no page with the list any more: the homepage has it. The old addresses open it there.
    if (/^\/(tools(\.html|\/games)?|apps)\/?$/.test(url.pathname)) return new Response(null, { status: 302, headers: { location: url.origin + '/?apps', 'cache-control': 'no-store' } });
    const res = await next();
    // While a new version spreads over Cloudflare, an old one can still answer for a new name. Kept for a week, that mixes old and new files, so nobody may keep it.
    const v = url.searchParams.get('v') || ''; if (request.method === 'GET' && /^\d{14}$/.test(v) && v !== STAMP) { const other = new Response(res.body, res); other.headers.set('cache-control', 'no-store'); return other; }
    // stamp.py gives a changed file a new ?v=, so one version never changes: keep it for a week without asking again
    if (request.method !== 'GET' || res.status !== 200 || !/^\d{14}$/.test(url.searchParams.get('v') || '') || !/\.(js|css|woff2)$/.test(url.pathname)) return res;
    const kept = new Response(res.body, res);
    kept.headers.set('cache-control', 'public, max-age=604800, immutable');
    return kept;
  }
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

// 2fa.neoragdoll.co.uk serves only the 2FA codes app (files in /2fa/) and its API.
async function codesSite(url, request, env, next) {
  if (url.pathname === '/' || url.pathname === '/index.html') return codesPage(url, request, env);
  if (url.pathname === '/api/2fa' || url.pathname === '/vendor/jsqr.js') return next();
  if (/^\/2fa\/[a-z]+\.(js|css)$/.test(url.pathname)) return next();
  if (url.pathname === '/favicon.ico' || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/font/')) return next();
  if (url.pathname === '/robots.txt') return new Response('User-agent: *\nDisallow: /\n', { headers: { 'content-type': 'text/plain' } });
  return Response.redirect(url.origin + '/', 302);
}
async function codesPage(url, request, env) {
  const page = await env.ASSETS.fetch(new Request(new URL('/2fa/', url), request));
  const res = new Response(page.body, page);
  res.headers.set('x-robots-tag', 'noindex, nofollow');
  res.headers.set('cache-control', 'no-cache');
  res.headers.set('x-frame-options', 'DENY');
  res.headers.set('referrer-policy', 'no-referrer');
  res.headers.set('content-security-policy', "default-src 'none'; img-src 'self' blob: data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  return res;
}

// typetest.neoragdoll.co.uk serves only the typing test (files in /typetest/) and its leaderboard.
async function typingSite(url, request, env, next) {
  if (url.pathname === '/' || url.pathname === '/index.html') return typingPage(url, request, env);
  if (url.pathname === '/api/typetest') return next();
  if (/^\/typetest\/[a-z]+\.(js|css)$/.test(url.pathname)) return next();
  if (url.pathname === '/favicon.ico' || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/font/')) return next();
  if (url.pathname === '/robots.txt') return new Response('User-agent: *\nAllow: /\n', { headers: { 'content-type': 'text/plain' } });
  return Response.redirect(url.origin + '/', 302);
}
async function typingPage(url, request, env) {
  const page = await env.ASSETS.fetch(new Request(new URL('/typetest/', url), request));
  const res = new Response(page.body, page);
  res.headers.set('cache-control', 'no-cache');
  res.headers.set('x-frame-options', 'SAMEORIGIN');   // NEO OS, the homepage, opens it in a window
  res.headers.set('content-security-policy', "default-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'");
  return res;
}

// krillion.neoragdoll.co.uk serves only the rarest-answer game (files in /krillion/) and its API.
async function divingSite(url, request, env, next) {
  if (url.pathname === '/' || url.pathname === '/index.html') return divingPage(url, request, env);
  if (url.pathname === '/api/krillion' || url.pathname === '/gamepad.js') return next();
  if (/^\/krillion\/[a-z]+\.(js|css)$/.test(url.pathname)) return next();
  if (url.pathname === '/favicon.ico' || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/font/')) return next();
  if (url.pathname === '/robots.txt') return new Response('User-agent: *\nAllow: /\n', { headers: { 'content-type': 'text/plain' } });
  return Response.redirect(url.origin + '/', 302);
}
async function divingPage(url, request, env) {
  const page = await env.ASSETS.fetch(new Request(new URL('/krillion/', url), request));
  const res = new Response(page.body, page);
  res.headers.set('cache-control', 'no-cache');
  res.headers.set('x-frame-options', 'SAMEORIGIN');   // NEO OS, the homepage, opens it in a window
  res.headers.set('content-security-policy', "default-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'");
  return res;
}

// cat.neoragdoll.co.uk serves only Tower of the Caped Cat, which is also /tools/games/caped-cat, and its leaderboard.
async function catSite(url, request, env, next) {
  if (url.pathname === '/api/games' || ['/tools-cards.js', '/gamepad.js', '/rooms-net.js'].includes(url.pathname)) return next();
  if (/^\/games\/[a-z0-9-]+\.(js|css)$/.test(url.pathname)) return next();
  if (url.pathname === '/favicon.ico' || url.pathname === '/og.jpg' || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/font/')) return next();
  if (url.pathname === '/robots.txt') return new Response('User-agent: *\nAllow: /\n', { headers: { 'content-type': 'text/plain' } });
  if (url.pathname !== '/' && url.pathname !== '/index.html') return Response.redirect(url.origin + '/', 302);
  const page = gamePage(await env.ASSETS.fetch(new Request(new URL('/games/', url), request)), 'caped-cat', 'https://cat.neoragdoll.co.uk/', true), res = new Response(page.body, page);
  res.headers.set('cache-control', 'no-cache');
  res.headers.set('x-frame-options', 'SAMEORIGIN');
  return res;
}

// server.neoragdoll.co.uk serves only the Minecraft server dashboard (files in /server/).
async function serverSite(url, request, env, next) {
  if (url.pathname.startsWith('/api/mc/')) return next();
  // At the top of the site, so the notification worker covers the whole dashboard.
  if (url.pathname === '/sw.js') return env.ASSETS.fetch(new Request(new URL('/server/sw.js', url), request));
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
