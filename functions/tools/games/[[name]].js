// /tools/games is the list of games, /tools/games/<name> is one game. All of them are the page in /games/,
// with the game's own title and description.
import { GAMES } from '../../../games/rules.js';

export async function onRequestGet({ request, params, env }) {
  const url = new URL(request.url), path = params.name || [], name = String(path[0] || '').toLowerCase();
  if (path.length > 1 || name && !Object.hasOwn(GAMES, name)) return Response.redirect(new URL('/tools/games', url), 302);
  if (name && path[0] !== name || url.pathname.endsWith('/')) return Response.redirect(new URL('/tools/games' + (name && '/' + name) + url.search, url), 301);
  const page = await env.ASSETS.fetch(new URL('/games/', url));
  if (!name) return page;
  const game = GAMES[name], title = `${game.name} · NEO Games`;
  const set = (attr, value) => ({ element(el) { el.setAttribute(attr, value); } });
  return new HTMLRewriter()
    .on('title', { element(el) { el.setInnerContent(title); } })
    .on('meta[name="description"]', set('content', game.about))
    .on('meta[property="og:title"]', set('content', title))
    .on('meta[property="og:description"]', set('content', game.about))
    .on('meta[property="og:url"]', set('content', `https://neoragdoll.co.uk/tools/games/${name}`))
    .on('link[rel="canonical"]', set('href', `https://neoragdoll.co.uk/tools/games/${name}`))
    .transform(new Response(page.body, { status: 200, headers: page.headers }));
}
