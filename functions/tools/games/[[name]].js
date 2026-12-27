// /tools/games is the list of games, /tools/games/<name> is one game. All of them are the page in /games/,
// with the game's own title and description.
import { GAMES } from '../../../games/rules.js';
import { gamePage } from '../../_lib/game-page.js';

export async function onRequestGet({ request, params, env }) {
  const url = new URL(request.url), path = params.name || [], name = String(path[0] || '').toLowerCase();
  if (path.length > 1 || name && !Object.hasOwn(GAMES, name)) return Response.redirect(new URL('/tools/games', url), 302);
  if (name && path[0] !== name || url.pathname.endsWith('/')) return Response.redirect(new URL('/tools/games' + (name && '/' + name) + url.search, url), 301);
  const page = await env.ASSETS.fetch(new URL('/games/', url));
  if (!name) return page;
  return gamePage(page, name, `https://neoragdoll.co.uk/tools/games/${name}`);
}
