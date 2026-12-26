// The game at krillion.neoragdoll.co.uk. Rules and answers are in /functions/_lib/krillion.js.
// What players answer is counted in the same KV namespace as the videos, without anything about who they are:
//   kriilion:dive:<time>:<random>   one finished dive; its answers are in the key's metadata, so one list() reads them all
//   kriilion:totals                 older dives added up, and the time up to which they are
//   kriilion:secret                 signs each dive, so only prompts that were really dealt can be counted, once
// (The keys keep the game's first spelling, kriilion, so that no counts were lost when it was renamed.)
// Free KV allows 1,000 writes and 1,000 lists a day for the whole site (the password vault too), so a dive is one
// write, the counts are reused for ten minutes, and there is a limit per visitor and per day.
import { PROMPTS, check, choose, has, key, reveal, text } from '../_lib/krillion.js';

const PER_HOUR = 20, PER_DAY = 250, FRESH = 600, DAY = 864e5;
const headers = { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
const hex = buf => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');

let secret;
async function sign(env, message) {
  if (!secret) {
    secret = await env.VIDEOS.get('kriilion:secret');
    if (!secret) await env.VIDEOS.put('kriilion:secret', secret = hex(crypto.getRandomValues(new Uint8Array(32))));
  }
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(message)));
}

const add = (counts, answers) => {
  for (const [id, name] of answers) {
    const p = counts[id] ||= { n: 0, a: {} };
    p.n++;
    if (name) p.a[name] = (p.a[name] || 0) + 1;   // running out of time counts as a play, not as an answer
  }
};
let memory;
async function load({ request, env, waitUntil }) {
  if (memory && Date.now() - memory.at < FRESH * 1000) return memory;
  const kept = new Request(new URL('/api/krillion?counts', request.url));
  const cached = await caches.default.match(kept);
  if (cached) return memory = await cached.json();

  const totals = await env.VIDEOS.get('kriilion:totals', 'json') || { upTo: 0, counts: {} };
  const dives = [];
  let cursor;
  do {
    const page = await env.VIDEOS.list({ prefix: 'kriilion:dive:', cursor });
    for (const k of page.keys) { const at = Number(k.name.split(':')[2]); if (k.metadata && at > totals.upTo) dives.push({ name: k.name, at, answers: k.metadata.a }); }
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  // Dives over a day old are added to the totals, and their own keys removed. A key that is still listed for a
  // while after that is skipped, because it is older than upTo.
  const old = dives.filter(d => d.at < Date.now() - DAY);
  if (old.length) {
    old.forEach(d => add(totals.counts, d.answers));
    totals.upTo = Math.max(...old.map(d => d.at));
    waitUntil(env.VIDEOS.put('kriilion:totals', JSON.stringify(totals)).then(() => Promise.all(old.slice(0, 200).map(d => env.VIDEOS.delete(d.name)))));
  }
  const counts = structuredClone(totals.counts), recent = dives.filter(d => d.at > totals.upTo);
  recent.forEach(d => add(counts, d.answers));
  memory = { at: Date.now(), counts, today: recent.length };
  waitUntil(caches.default.put(kept, new Response(JSON.stringify(memory), { headers: { 'content-type': 'application/json', 'cache-control': `max-age=${FRESH}` } })));
  return memory;
}

// Counted in Cloudflare's cache instead of KV: good enough here, and free
async function tooMany(context) {
  const { request, env, waitUntil } = context;
  const visitor = (await sign(env, `visitor ${request.headers.get('cf-connecting-ip') || ''}`)).slice(0, 24);
  const kept = new Request(new URL(`/api/krillion?visitor=${visitor}&hour=${Math.floor(Date.now() / 36e5)}`, request.url));
  const used = Number(await (await caches.default.match(kept))?.text()) || 0;
  if (used >= PER_HOUR) return true;
  waitUntil(caches.default.put(kept, new Response(String(used + 1), { headers: { 'cache-control': 'max-age=3600' } })));
  return false;
}

export async function onRequestPost(context) {
  const { request, env, waitUntil } = context;
  if (!env.VIDEOS) return json({ error: 'Storage is not set up.' }, 500);
  const url = new URL(request.url);
  if (request.headers.get('origin') !== url.origin) return json({ error: 'Bad request' }, 403);
  let body;
  try { const raw = await request.text(); if (raw.length < 20000) body = JSON.parse(raw); } catch {}
  if (!body || typeof body !== 'object') return json({ error: 'Bad request' }, 400);

  if (body.action === 'dive') {
    const seen = Array.isArray(body.seen) ? body.seen.filter(id => typeof id === 'string' && has(id)).slice(-300) : [];
    const ids = choose(seen), dive = `${Date.now()}.${hex(crypto.getRandomValues(new Uint8Array(6)))}.${ids.join(',')}`;
    return json({ prompts: ids.map(id => ({ id, text: text(id) })), token: `${dive}.${await sign(env, dive)}` });
  }

  if (body.action === 'answer') {
    if (!has(body.id) || typeof body.answer !== 'string') return json({ error: 'Bad request' }, 400);
    if (!body.answer) return json({ ok: false, reveal: reveal(body.id) });   // out of time
    const { counts } = await load(context);
    const result = check(body.id, body.answer.slice(0, 80), counts[body.id]);
    return json(result.ok ? { ...result, reveal: reveal(body.id) } : result);
  }

  if (body.action === 'finish') {
    const parts = String(body.token).split('.'), signature = parts.pop();
    if (parts.length !== 3 || signature !== await sign(env, parts.join('.'))) return json({ error: 'Bad request' }, 400);
    const [started, nonce, dealt] = parts, ids = dealt.split(',');
    if (!Array.isArray(body.answers) || body.answers.length !== PROMPTS || ids.length !== PROMPTS || !ids.every(has)) return json({ error: 'Bad request' }, 400);
    const { counts, today } = await load(context);
    const mine = ids.map((id, i) => {
      const found = typeof body.answers[i] === 'string' && body.answers[i] ? check(id, body.answers[i].slice(0, 80)) : { ok: false };
      return [id, found.ok ? key(found.name).slice(0, 48) : ''];
    });
    // Seven answers take longer than ten seconds, and previews and tests are not players
    const age = Date.now() - Number(started), real = url.hostname.endsWith('neoragdoll.co.uk') || url.hostname.endsWith('localhost');
    if (real && age > 10000 && age < DAY / 4 && today < PER_DAY && mine.some(m => m[1]) && !await tooMany(context)) {
      let answers = mine;
      while (new TextEncoder().encode(JSON.stringify({ a: answers })).length > 1000) answers = answers.slice(0, -1);
      waitUntil(env.VIDEOS.put(`kriilion:dive:${started}:${nonce}`, '', { metadata: { a: answers } }));
    }
    // Everyone else's answers to the same prompts
    return json({ others: mine.map(([id, name]) => {
      const p = counts[id];
      if (!p?.n) return { plays: 0, same: 0, top: [] };
      return { plays: p.n, same: name && p.a[name] || 0, top: Object.entries(p.a).sort((a, b) => b[1] - a[1]).slice(0, 3) };
    }) });
  }
  return json({ error: 'Bad request' }, 400);
}
