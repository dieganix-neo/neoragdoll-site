// Each tool is a page of its own, e.g. /tools/cool-letters. It is tools.html with that tool's title,
// description and preview tags, and without the button, dialog and scripts of every other tool.
// tools-links.js then opens the one that is left.
export const TOOLS = {
  'cool-letters': ['Cool Letters', 'Turn any text into fancy letters you can copy and paste: cursive, old English, bubbles, glitch, upside down and more.'],
  'file-converter': ['File converter', 'Convert images, data and audio files to another format, right in your browser.'],
  'file-compressor': ['File compressor', 'Shrink a file down to a target size, right in your browser.'],
  'background-remover': ['Background remover', 'Cut the subject out of a photo and save it as a transparent PNG.'],
  'share-a-video': ['Share a video', 'Upload a video and get a link to share. Videos are deleted after 7 days.'],
  'unit-converter': ['Unit converter', 'Convert any unit instantly: pounds to kg, inches to mm, °F to °C, mph to km/h, gallons to litres, MB to GB and hundreds more.'],
  'chess': ['Chess: Game Review, Trainer and Puzzles', 'Free chess game review with Stockfish that explains every move: import your games from Chess.com or Lichess, play Stockfish from 100 to 3000 Elo with a coach, then solve infinite puzzles that get harder as you go.'],
  'seed-map': ['Seed Map', 'Minecraft Java seed map for 26.4 and older: biomes, villages, temples, strongholds, ancient cities, trial chambers, abandoned camps, slime chunks and more. Overworld, Nether and End.'],
  'nether-calculator': ['Nether Calculator', 'Turn Minecraft Overworld coordinates into Nether coordinates and back, to link portals exactly. Type on either side or paste straight from the game.'],
  'world-map': ['Live World Map', 'Fly over the NEO Minecraft world from above, live in your browser: every player, every mob and every block as it is right now.'],
  'xray-pack': ['Xray Pack Maker', 'Pick any Minecraft blocks, from diamond ore to chests, and get a free resource pack that shows just those blocks through walls. For Java 26.4, with or without Sodium.'],
  'notes': ['Notes', 'A clean, simple notepad that saves as you type, syncs between your devices with a code, pins any text on top of your games with the Windows app, and turns Minecraft coordinates into buttons you tap to copy, with the Nether side worked out.'],
  'reaction-test': ['Reaction Time Test', 'How fast are your reflexes? Tap when the screen turns green, get your average over five rounds in milliseconds, and take on the leaderboard.'],
  'cps-test': ['CPS Test', 'Count your clicks per second over 1, 5, 10, 30 or 60 seconds, with a graph of your speed and a leaderboard. Works with a mouse or with several fingers on a touch screen.'],
  'rocket-league': ['Rocket League Tracker', 'Track your Rocket League matches and MMR automatically while you play on PC, and see how many wins you need for the next rank.'],
};

// What belongs to which tool in tools.html: its dialog, its button and its scripts. Two in one script stay together.
const PARTS = {
  'cool-letters': ['#letters-dialog', 'letters-open', 'cool-letters'],
  'file-converter': ['dialog[aria-labelledby="converter-title"]', 'convert', 'converter'],
  'file-compressor': ['#compress-dialog', 'compress-open', 'extras'],
  'share-a-video': ['#video-dialog', 'video-open', 'extras'],
  'background-remover': ['#background-dialog', 'background-open', 'background-remover'],
  'rocket-league': ['#rank', 'rank-open', 'mmr', 'rl-tracker'],
  'unit-converter': ['#units-dialog', 'units-open', 'units'],
  'nether-calculator': ['#nether-dialog', 'nether-open', 'nether'],
  'seed-map': ['#seedmap-dialog', 'seedmap-open', 'seed-map'],
  'world-map': ['#worldmap-dialog', 'worldmap-open', 'world-map'],
  'xray-pack': ['#xray-dialog', 'xray-open', 'xray-pack'],
  'notes': ['#notes-dialog', 'notes-open', 'notes'],
  'reaction-test': ['#reaction-dialog', 'reaction-open', 'reaction-test'],
  'cps-test': ['#cps-dialog', 'cps-open', 'cps-test'],
  'chess': ['#chess-dialog', 'chess-open', 'chess-tool'],
};

// Apps to download. Their pages are /apps/<name>; the addresses here are the files themselves. Each has a release on GitHub with a fixed tag, whose file
// is replaced by GitHub Actions whenever the app changes.
// [Windows, Mac]. An app with a Mac version is also listed in MAC in tools-cards.js.
const release = (tag, ...files) => files.map(f => `https://github.com/dieganix-neo/neoragdoll-site/releases/download/${tag}/${f}`);
export const DOWNLOADS = {
  'neo-auto-clicker': release('neo-auto-clicker', 'NeoAutoClicker.exe', 'NeoAutoClicker.dmg'),
  'neo-timer': release('neo-timer', 'NeoTimer.exe', 'NeoTimer.dmg'),
  'neo-pin': release('neo-pin', 'NeoPin.exe', 'NeoPin.dmg'),
  'neo-notes': release('neo-notes', 'NeoNotes.exe', 'NeoNotes.dmg'),
  'neo-macro-recorder': release('neo-macro-recorder', 'NeoMacroRecorder.exe', 'NeoMacroRecorder.dmg'),
  'neo-clips': release('neo-clips', 'NEOClips.exe', 'NEOClips.dmg'),
  'neo-launcher': release('neo-launcher', 'NEO-Launcher-Setup.exe', 'NEO-Launcher-Mac.zip'),
};
// ?os=mac or ?os=windows picks one, otherwise it is the one for the visitor's computer.
export function downloadFor(slug, request) {
  const [windows, mac] = DOWNLOADS[slug], os = new URL(request.url).searchParams.get('os');
  return mac && (os ? os === 'mac' : /Macintosh/.test(request.headers.get('user-agent') || '')) ? mac : windows;
}

export async function onRequestGet({ request, params, env }) {
  const slug = String(params.slug || '').toLowerCase();
  // Old address for the MMR calculator, which now lives inside the tracker.
  if (slug === 'rocket-league-mmr') return Response.redirect(new URL('/tools/rocket-league', new URL(request.url)), 301);
  if (Object.hasOwn(DOWNLOADS, slug)) return new Response(null, { status: 302, headers: { location: downloadFor(slug, request), 'cache-control': 'no-cache', vary: 'user-agent' } });
  const tool = TOOLS[slug];
  const url = new URL(request.url);
  if (!tool) {
    const lost = await env.ASSETS.fetch(new URL('/404', url));
    return new Response(lost.body, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  }
  if (params.slug !== slug) return Response.redirect(new URL('/tools/' + slug + url.search, url), 301);
  const page = await env.ASSETS.fetch(new URL('/tools', url));
  const [name, description] = tool;
  const title = `${name} · NEO`;
  const canonical = `https://neoragdoll.co.uk/tools/${slug}`;
  const picture = `https://neoragdoll.co.uk/og/${slug}.png`;
  const setAttr = (attr, value) => ({ element(el) { el.setAttribute(attr, value); } });
  const out = new HTMLRewriter(), mine = new Set(PARTS[slug]), gone = { element(el) { el.remove(); } };
  if (mine.has('extras')) for (const s of ['file-compressor', 'share-a-video']) PARTS[s].forEach(part => mine.add(part));
  for (const [dialog, button, ...scripts] of Object.values(PARTS)) {
    if (!mine.has(dialog)) out.on(dialog, gone);
    if (!mine.has(button)) out.on('#' + button, gone);
    for (const name of scripts) if (!mine.has(name)) out.on(`script[src^="/${name}.js"]`, gone);
  }
  return out
    .on('title', { element(el) { el.setInnerContent(title); } })
    .on('meta[name="description"]', setAttr('content', description))
    .on('meta[property="og:title"]', setAttr('content', title))
    .on('meta[property="og:description"]', setAttr('content', description))
    .on('meta[property="og:url"]', setAttr('content', canonical))
    .on('meta[name="twitter:title"]', setAttr('content', title))
    .on('meta[name="twitter:description"]', setAttr('content', description))
    .on('meta[property="og:image"]', setAttr('content', picture))
    .on('meta[property="og:image:alt"]', setAttr('content', name))
    .on('meta[name="twitter:image"]', setAttr('content', picture))
    .on('link[rel="canonical"]', setAttr('href', canonical))
    .on('body', setAttr('data-open-tool', slug))
    .transform(new Response(page.body, { status: 200, headers: page.headers }));
}
