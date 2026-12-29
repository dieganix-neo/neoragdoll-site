// What people share from NEO Racing with a link: a lap to race against, or a track they drew.
//   race:share:<CODE>   the thing itself (JSON). Gone after a year.
// GET ?code=CODE gives it back; POST { kind: 'ghost' | 'track', ... } keeps one and answers { code }.
import { json, cleanName, rude } from './typetest.js';
import { cleanShare } from '../../racing/share.js';

const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ', LONG = 7, KEPT = 365 * 86400, PER_HOUR = 30;   // no vowels, so no words. A room's code has five letters
const key = code => `race:share:${code}`;

// Counted in the cache: free KV has 1,000 writes a day, too few to spend on counting.
async function tooMany(request) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('race ' + (request.headers.get('cf-connecting-ip') || ''))));
  const at = new Request(new URL(`/api/race/count/${Array.from(hash.slice(0, 12), b => b.toString(16).padStart(2, '0')).join('')}/${Math.floor(Date.now() / 36e5)}`, request.url));
  const used = Number(await (await caches.default.match(at))?.text()) || 0;
  if (used >= PER_HOUR) return true;
  await caches.default.put(at, new Response(String(used + 1), { headers: { 'cache-control': 'max-age=3600' } }));
  return false;
}

export async function onRequestGet({ request, env }) {
  if (!env.VIDEOS) return json({ error: 'Storage is not set up.' }, 500);
  const code = String(new URL(request.url).searchParams.get('code')).toUpperCase();
  if (!new RegExp(`^[${LETTERS}]{${LONG}}$`).test(code)) return json({ error: 'That link isn’t right.' }, 400);
  const thing = await env.VIDEOS.get(key(code), 'json');
  return thing ? json({ ...thing, code }) : json({ error: 'Nothing is behind that link any more.' }, 404);
}

export async function onRequestPost({ request, env }) {
  if (!env.VIDEOS) return json({ error: 'Storage is not set up.' }, 500);
  if (request.headers.get('origin') !== new URL(request.url).origin) return json({ error: 'Bad request' }, 403);
  let body; try { const raw = await request.text(); if (raw.length < 16000) body = JSON.parse(raw); } catch {}
  const name = cleanName(body?.name) || 'A friend', thing = cleanShare(body);
  if (!thing) return json({ error: 'That can’t be shared.' }, 400);
  if (rude(name) || thing.title && rude(thing.title)) return json({ error: 'Pick a different name.' }, 400);
  if (await tooMany(request)) return json({ error: 'That’s a lot of links. Try again in an hour.' }, 429);
  // The same thing gets the same link, so sharing twice costs nothing
  const text = JSON.stringify({ ...thing, name }), hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  const code = Array.from(hash.slice(0, LONG), b => LETTERS[b % LETTERS.length]).join('');
  if (await env.VIDEOS.get(key(code)) !== text) await env.VIDEOS.put(key(code), text, { expirationTtl: KEPT });
  return json({ code });
}
