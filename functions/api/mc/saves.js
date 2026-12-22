// Restore menu for server.neoragdoll.co.uk: lists the timed copies of the world kept on the
// Raspberry Pi and puts one back. Goes through the web bridge (MC_BRIDGE), which checks the
// RCON password. Only the Pi keeps copies, so this answers 'pi' while the PC hosts.
import { bridgeBase, bridgeCall } from '../../../lib/mc-bridge.js';

const headers = { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
const MAX_FAILS = 8, LOCK_SECONDS = 900;
const LOCKED = { error: 'locked', message: 'Too many wrong passwords. Try again in 15 minutes.' };

async function fails(request, add) {
  try { return await failsInner(request, add); } catch { return 0; }
}
async function failsInner(request, add) {
  const ip = request.headers.get('cf-connecting-ip') || 'x';
  const key = new Request(new URL('/__mc-fails/' + encodeURIComponent(ip), request.url));
  const hit = await caches.default.match(key);
  let n = hit ? +(await hit.text()) || 0 : 0;
  if (add) { n++; await caches.default.put(key, new Response(String(n), { headers: { 'cache-control': `max-age=${LOCK_SECONDS}` } })); }
  return n;
}

export async function onRequestPost({ request, env }) {
  if (request.headers.get('x-requested-with') !== 'neo-dashboard') return json({ error: 'forbidden' }, 403);
  const bridge = bridgeBase(env.MC_BRIDGE);
  if (!bridge) return json({ error: 'setup', message: 'MC_BRIDGE is not set in Cloudflare.' }, 500);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad' }, 400); }
  const { password, action, id } = body || {};
  if (typeof password !== 'string' || !password || password.length > 200) return json({ error: 'bad' }, 400);
  if (action !== 'list' && !(action === 'restore' && typeof id === 'string' && /^[\w-]{1,40}$/.test(id))) return json({ error: 'bad' }, 400);
  if (await fails(request, false) >= MAX_FAILS) return json(LOCKED, 429);
  try {
    const out = await bridgeCall(bridge, '/saves', action === 'list' ? { password, action } : { password, action, id });
    return json({ ok: true, out });
  } catch (e) {
    if (e.message === 'auth') { await fails(request, true); return json({ error: 'auth' }, 401); }
    if (e.message === 'locked') return json(LOCKED, 429);
    if (e.message === 'offline') return json({ error: 'offline' }, 503);
    if (e.message === 'bridge 404') return json({ error: 'pi' }, 409);   // this host keeps no copies
    return json({ error: 'failed', message: String(e.message || e) }, 500);
  }
}
