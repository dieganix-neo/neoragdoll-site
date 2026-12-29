// The leaderboards of the games, kept like the speed tests' (speed.js).
//   games:score:<board>:<name>   nothing inside; the score is in the key's metadata, so one list() reads a board
//   games:ghost:<board>          { name, score, ghost } of the fastest lap, for the boards of NEO Racing
//   games:rate:<visitor>         how many scores a visitor saved this hour (a hash, gone after an hour)
// The server signs when a game starts, and refuses scores nobody could reach in the time since. Someone
// determined can still fake a believable score: the game runs in their browser.
import { BOARDS, better, refuse } from '../../games/rules.js';
import { json, sign, cleanName, rude } from './typetest.js';

const SHOWN = 50, KEPT = 200, PER_HOUR = 20, OLDEST = 30 * 864e5;   // a game of 2048 can wait for weeks
const prefix = board => `games:score:${board}:`;
const order = board => (a, b) => better(board, a.score, b.score) ? -1 : better(board, b.score, a.score) ? 1 : a.at - b.at;
const ghostKey = board => `games:ghost:${board}`;
const known = board => typeof board === 'string' && Object.hasOwn(BOARDS, board);

async function read(env, board) {
  const all = [];
  let cursor;
  do {
    const page = await env.VIDEOS.list({ prefix: prefix(board), cursor });
    for (const k of page.keys) if (k.metadata) all.push({ key: k.name, ...k.metadata });
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  return all.sort(order(board));
}
const shown = all => all.slice(0, SHOWN).map(({ key, ...score }) => score);

// Free KV allows 1,000 list() calls a day, so a board is reused for half a minute.
const cacheKey = (request, board) => new Request(new URL(`/api/games?board=${board}`, request.url));
const remember = (request, board, scores) => caches.default.put(cacheKey(request, board),
  new Response(JSON.stringify({ scores }), { headers: { 'content-type': 'application/json', 'cache-control': 'max-age=30' } }));

// A ghost is base64: six bytes for every tenth of a second of the lap (racing/car.js)
const goodGhost = (board, score, ghost) => BOARDS[board].ghost && typeof ghost === 'string' && /^[A-Za-z0-9+/]+=*$/.test(ghost) && Math.abs(ghost.length * .75 / 6 - score / 100) < 4;

export async function onRequestGet({ request, env, waitUntil }) {
  if (!env.VIDEOS) return json({ error: 'Storage is not set up.' }, 500);
  const query = new URL(request.url).searchParams, board = query.get('board');
  if (!known(board)) return json({ error: 'No such leaderboard.' }, 400);
  if (query.get('ghost') && BOARDS[board].ghost) return json(await env.VIDEOS.get(ghostKey(board), 'json') || {});
  const cached = await caches.default.match(cacheKey(request, board));
  if (cached) return json(await cached.json());
  const scores = shown(await read(env, board));
  waitUntil(remember(request, board, scores));
  return json({ scores });
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.VIDEOS) return json({ error: 'Storage is not set up.' }, 500);
  if (request.headers.get('origin') !== new URL(request.url).origin) return json({ error: 'Bad request' }, 403);
  let body;
  try { const raw = await request.text(); if (raw.length < 12000) body = JSON.parse(raw); } catch {}
  if (!body || typeof body !== 'object' || !known(body.board)) return json({ error: 'Bad request' }, 400);
  const { board, score } = body;

  if (body.action === 'start') {
    const at = Date.now();
    return json({ token: `${at}.${await sign(env, `games ${board} ${at}`)}` });
  }
  if (body.action !== 'save') return json({ error: 'Bad request' }, 400);

  const [started, signature] = String(body.token).split('.');
  if (signature !== await sign(env, `games ${board} ${started}`)) return json({ error: 'This game could not be checked, so it can’t be saved.' }, 400);
  const age = Date.now() - Number(started), no = refuse(board, score, age);
  if (no) return json({ error: no }, 400);
  if (age > OLDEST) return json({ error: 'This game is too old to save.' }, 400);

  const name = cleanName(body.name);
  if (!name) return json({ error: 'Use a name of 1 to 16 letters or numbers.' }, 400);
  if (rude(name)) return json({ error: 'Pick a different name.' }, 400);

  const visitor = (await sign(env, `visitor ${request.headers.get('cf-connecting-ip') || ''}`)).slice(0, 24);
  const rateKey = `games:rate:${visitor}`;
  const used = Number(await env.VIDEOS.get(rateKey)) || 0;
  if (used >= PER_HOUR) return json({ error: 'That’s a lot of scores. Try again in an hour.' }, 429);
  await env.VIDEOS.put(rateKey, String(used + 1), { expirationTtl: 3600 });

  // One line per name on each board: the best one stays.
  const key = prefix(board) + encodeURIComponent(name.toLowerCase());
  let all = await read(env, board);
  const before = all.find(s => s.key === key);
  const improved = !before || better(board, score, before.score);
  if (improved) {
    const entry = { name, score, at: Date.now() };
    all = [...all.filter(s => s.key !== key), { key, ...entry }].sort(order(board));
    if (all.findIndex(s => s.key === key) < KEPT) await env.VIDEOS.put(key, '', { metadata: entry });
    const dropped = all.splice(KEPT).filter(s => s.key !== key).slice(0, 10);
    if (all[0].key === key && goodGhost(board, score, body.ghost)) await env.VIDEOS.put(ghostKey(board), JSON.stringify({ name, score, ghost: body.ghost }));
    waitUntil(Promise.all(dropped.map(s => env.VIDEOS.delete(s.key))));
  }
  const scores = shown(all);
  waitUntil(remember(request, board, scores));
  return json({ scores, rank: all.findIndex(s => s.key === key) + 1, better: improved, best: improved ? score : before.score });
}
