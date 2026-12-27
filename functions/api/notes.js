// Where Notes keeps a copy for people who sync between devices, in the same KV namespace as the videos.
//   notes:<address>   { v, iv, ct }: a version and the notes, locked in the browser. Gone after a year unused.
// The address and the key both come from the person's sync code, and only the address is sent here, so the
// server can't read a note. Whoever knows the address may replace what is there: only the code gives it.
const MAX = 2 * 1024 * 1024, PER_HOUR = 120, KEPT = 365 * 86400;
const headers = { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex' };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
const text = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max && /^[A-Za-z0-9+/]+=*$/.test(v);

// Saves per visitor, counted in the cache: free KV has 1,000 writes a day, too few to spend on counting.
async function tooMany(request) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('notes ' + (request.headers.get('cf-connecting-ip') || ''))));
  const hour = Math.floor(Date.now() / 3600000);
  const key = new Request(new URL(`/api/notes/count/${Array.from(hash.slice(0, 12), b => b.toString(16).padStart(2, '0')).join('')}/${hour}`, request.url));
  const used = Number(await (await caches.default.match(key))?.text()) || 0;
  if (used >= PER_HOUR) return true;
  await caches.default.put(key, new Response(String(used + 1), { headers: { 'cache-control': 'max-age=3600' } }));
  return false;
}

export async function onRequestPost({ request, env }) {
  if (!env.VIDEOS) return json({ error: 'Storage is not set up.' }, 500);
  if (request.headers.get('origin') !== new URL(request.url).origin) return json({ error: 'Bad request' }, 403);
  if (Number(request.headers.get('content-length')) > MAX) return json({ error: 'That is more than can be synced.' }, 413);
  const raw = await request.text();
  if (raw.length > MAX) return json({ error: 'That is more than can be synced.' }, 413);
  let body;
  try { body = JSON.parse(raw); } catch {}
  if (!body || typeof body !== 'object' || typeof body.id !== 'string' || !/^[0-9a-f]{64}$/.test(body.id)) return json({ error: 'Bad request' }, 400);
  const key = `notes:${body.id}`;
  if (body.action === 'load') return json(await env.VIDEOS.get(key, 'json') || { v: 0 });
  if (body.action !== 'save' || !text(body.iv, 24) || !text(body.ct, MAX)) return json({ error: 'Bad request' }, 400);
  if (await tooMany(request)) return json({ error: 'That’s a lot of saving. It will sync again within the hour.' }, 429);
  const v = Date.now();
  await env.VIDEOS.put(key, JSON.stringify({ v, iv: body.iv, ct: body.ct }), { expirationTtl: KEPT });
  return json({ v });
}
