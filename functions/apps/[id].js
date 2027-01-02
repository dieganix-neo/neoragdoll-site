// /apps/neo-clips and so on: the page of an app to download. It is apps/index.html with the app's own title.
// The file itself stays at /tools/neo-clips, where the apps and old links expect it.
const APPS = {
  'neo-launcher': ['NEO Launcher', 'A Minecraft launcher for Windows and Mac: any version, with your mods.'],
  'neo-clips': ['NEO Clips', 'A screen recorder for Windows and Mac that can save the last 30 seconds after they happened.'],
  'neo-notes': ['NEO Notes', 'Notes for Windows and Mac, with pins that float over your games.'],
  'neo-auto-clicker': ['Auto Clicker', 'A free auto clicker for Windows and Mac. Clicks for you, as fast as you set it.'],
  'neo-macro-recorder': ['Macro Recorder', 'Records your keyboard and mouse on Windows or Mac, then plays it back.'],
  'neo-timer': ['Timer', 'A stopwatch and countdown for Windows and Mac that float over your games.'],
  'neo-pin': ['Pin', 'Keeps any window on top of the others, on Windows and Mac.'],
};

export async function onRequestGet({ request, params, env }) {
  const url = new URL(request.url), id = String(params.id || '').toLowerCase();
  if (!Object.hasOwn(APPS, id)) {
    const lost = await env.ASSETS.fetch(new URL('/404', url));
    return new Response(lost.body, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  }
  if (params.id !== id || url.pathname.endsWith('/')) return Response.redirect(new URL('/apps/' + id + url.search, url), 301);
  const page = await env.ASSETS.fetch(new URL('/apps/', url)), [name, about] = APPS[id], title = `${name} · NEO`, address = `https://neoragdoll.co.uk/apps/${id}`;
  const set = (attr, value) => ({ element(el) { el.setAttribute(attr, value); } });
  return new HTMLRewriter()
    .on('title', { element(el) { el.setInnerContent(title); } })
    .on('meta[name="description"]', set('content', about)).on('meta[property="og:title"]', set('content', title)).on('meta[property="og:description"]', set('content', about))
    .on('meta[property="og:url"]', set('content', address)).on('link[rel="canonical"]', set('href', address))
    .transform(new Response(page.body, { status: 200, headers: page.headers }));
}
