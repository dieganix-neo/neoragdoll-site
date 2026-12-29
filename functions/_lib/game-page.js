// The page in /games/ with one game's own title and description. own: the game has this address to itself.
import { GAMES } from '../../games/rules.js';

export function gamePage(page, name, address, own) {
  const game = GAMES[name], title = `${game.title || game.name} · NEO Games`;
  const set = (attr, value) => ({ element(el) { el.setAttribute(attr, value); } });
  const out = new HTMLRewriter()
    .on('title', { element(el) { el.setInnerContent(title); } })
    .on('meta[name="description"]', set('content', game.about))
    .on('meta[property="og:title"]', set('content', title))
    .on('meta[property="og:description"]', set('content', game.about))
    .on('meta[property="og:url"]', set('content', address))
    .on('meta[property="og:image"]', set('content', `https://neoragdoll.co.uk/og/${name}.png`))
    .on('link[rel="canonical"]', set('href', address));
  if (own) out.on('html', set('data-game', name));
  return out.transform(new Response(page.body, { status: 200, headers: page.headers }));
}
