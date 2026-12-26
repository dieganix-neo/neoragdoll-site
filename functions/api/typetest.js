// The leaderboard of typetest.neoragdoll.co.uk, in the same KV namespace as the videos.
//   typetest:score:<seconds>:<name>   nothing inside; the score is in the key's metadata, so one list() reads a board
//   typetest:rate:<visitor>           how many scores a visitor saved this hour (a hash, gone after an hour)
//   typetest:secret                   signs the start time of each test
// The server signs when a test starts and works the speed out itself, so a score can't be sent faster than
// it could be typed. Someone determined can still fake a believable score: the typing happens in their browser.
import { TIMES, wpm, accuracy } from '../../typetest/engine.js';

const SHOWN = 50, KEPT = 200, PER_HOUR = 15, MAX_WPM = 250, MIN_ACCURACY = 75;
const headers = { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
export const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
const hex = buf => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
const round = n => Math.round(n * 100) / 100;
const prefix = secs => `typetest:score:${secs}:`;

let secret;
export async function sign(env, text) {
  if (!secret) {
    secret = await env.VIDEOS.get('typetest:secret');
    if (!secret) await env.VIDEOS.put('typetest:secret', secret = hex(crypto.getRandomValues(new Uint8Array(32))));
  }
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text)));
}

async function board(env, secs) {
  const all = [];
  let cursor;
  do {
    const page = await env.VIDEOS.list({ prefix: prefix(secs), cursor });
    for (const k of page.keys) if (k.metadata) all.push({ key: k.name, ...k.metadata });
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  return all.sort((a, b) => b.wpm - a.wpm || b.acc - a.acc || a.at - b.at);
}
const shown = all => all.slice(0, SHOWN).map(({ key, ...score }) => score);

// Free KV allows 1,000 list() calls a day, so a board is reused for half a minute.
const cacheKey = (request, secs) => new Request(new URL(`/api/typetest?time=${secs}`, request.url));
const remember = (request, secs, scores) => caches.default.put(cacheKey(request, secs),
  new Response(JSON.stringify({ scores }), { headers: { 'content-type': 'application/json', 'cache-control': 'max-age=30' } }));

export async function onRequestGet({ request, env, waitUntil }) {
  if (!env.VIDEOS) return json({ error: 'Storage is not set up.' }, 500);
  const secs = Number(new URL(request.url).searchParams.get('time'));
  if (!TIMES.includes(secs)) return json({ error: 'No such leaderboard.' }, 400);
  const cached = await caches.default.match(cacheKey(request, secs));
  if (cached) return json(await cached.json());
  const scores = shown(await board(env, secs));
  waitUntil(remember(request, secs, scores));
  return json({ scores });
}

const SWEARS = /fuck|shit|cunt|nigg|fagg|bitch|whore|slut|rapist|wank|penis|hitler/;
export function cleanName(raw) {
  if (typeof raw !== 'string') return null;
  const name = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  return /^[\p{L}\p{N}][\p{L}\p{N} _.-]{0,15}$/u.test(name) ? name : null;
}
export const rude = name => SWEARS.test(name.toLowerCase().replace(/[013457]/g, d => ({ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' })[d]).replace(/[^\p{L}]/gu, ''));

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.VIDEOS) return json({ error: 'Storage is not set up.' }, 500);
  if (request.headers.get('origin') !== new URL(request.url).origin) return json({ error: 'Bad request' }, 403);
  let body;
  try { const raw = await request.text(); if (raw.length < 2000) body = JSON.parse(raw); } catch {}
  if (!body || typeof body !== 'object') return json({ error: 'Bad request' }, 400);

  if (body.action === 'start') {
    if (!TIMES.includes(body.time)) return json({ error: 'Bad request' }, 400);
    const start = `${body.time}.${Date.now()}`;
    return json({ token: `${start}.${await sign(env, start)}` });
  }
  if (body.action !== 'save') return json({ error: 'Bad request' }, 400);

  const [time, started, signature] = String(body.token).split('.');
  if (signature !== await sign(env, `${time}.${started}`)) return json({ error: 'This test could not be checked, so it can’t be saved.' }, 400);
  const secs = Number(time), age = (Date.now() - Number(started)) / 1000;
  if (age < secs - 1.5) return json({ error: 'That was too quick to be a real test.' }, 400);
  if (age > 3600) return json({ error: 'This test is too old to save. Do another one.' }, 400);

  const { counted, typed, hits, misses, consistency } = body;
  const whole = n => Number.isInteger(n) && n >= 0 && n < 20000;
  if (![counted, typed, hits, misses].every(whole) || counted > typed || counted > hits || typed > hits + misses || !(consistency >= 0 && consistency <= 100)) return json({ error: 'Bad request' }, 400);
  const score = { wpm: round(wpm(counted, secs)), raw: round(wpm(typed, secs)), acc: round(accuracy(hits, misses)), con: round(consistency) };
  if (score.raw > MAX_WPM) return json({ error: 'That is faster than anyone can type.' }, 400);
  if (score.wpm < 1 || score.acc < MIN_ACCURACY) return json({ error: `You need at least ${MIN_ACCURACY}% accuracy to save a score.` }, 400);

  const name = cleanName(body.name);
  if (!name) return json({ error: 'Use a name of 1 to 16 letters or numbers.' }, 400);
  if (rude(name)) return json({ error: 'Pick a different name.' }, 400);

  const visitor = (await sign(env, `visitor ${request.headers.get('cf-connecting-ip') || ''}`)).slice(0, 24);
  const rateKey = `typetest:rate:${visitor}`;
  const used = Number(await env.VIDEOS.get(rateKey)) || 0;
  if (used >= PER_HOUR) return json({ error: 'That’s a lot of scores. Try again in an hour.' }, 429);
  await env.VIDEOS.put(rateKey, String(used + 1), { expirationTtl: 3600 });

  // One line per name on each board: the best one stays.
  const key = prefix(secs) + encodeURIComponent(name.toLowerCase());
  let all = await board(env, secs);
  const before = all.find(s => s.key === key);
  const better = !before || score.wpm > before.wpm;
  if (better) {
    const entry = { name, ...score, at: Date.now() };
    all = [...all.filter(s => s.key !== key), { key, ...entry }].sort((a, b) => b.wpm - a.wpm || b.acc - a.acc || a.at - b.at);
    if (all.findIndex(s => s.key === key) < KEPT) await env.VIDEOS.put(key, '', { metadata: entry });
    const dropped = all.splice(KEPT).filter(s => s.key !== key).slice(0, 10);
    waitUntil(Promise.all(dropped.map(s => env.VIDEOS.delete(s.key))));
  }
  const scores = shown(all);
  waitUntil(remember(request, secs, scores));
  return json({ scores, rank: all.findIndex(s => s.key === key) + 1, better, best: better ? score.wpm : before.wpm });
}
