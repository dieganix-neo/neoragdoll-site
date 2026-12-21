// RCON proxy for server.neoragdoll.co.uk.
// The password is never stored here: the browser sends the server's RCON
// password with each request and this function only passes it on to the
// Minecraft server (address in the MC_RCON environment variable, host:port).
import { rcon, parseAddr } from '../../../lib/mc-rcon.js';
import { bridgeBase, bridgeCall } from '../../../lib/mc-bridge.js';

const headers = { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
const MAX_FAILS = 8, LOCK_SECONDS = 900;

// Failed logins are counted per IP in the edge cache to slow down guessing.
async function fails(request, add) {
  try { return await failsInner(request, add); } catch { return 0; }
}
async function failsInner(request, add) {
  const ip = request.headers.get('cf-connecting-ip') || 'x';
  const key = new Request(new URL('/__mc-fails/' + encodeURIComponent(ip), request.url));
  const cache = caches.default;
  const hit = await cache.match(key);
  let n = hit ? +(await hit.text()) || 0 : 0;
  if (add) {
    n++;
    await cache.put(key, new Response(String(n), { headers: { 'cache-control': `max-age=${LOCK_SECONDS}` } }));
  }
  return n;
}

export async function onRequestPost({ request, env }) {
  if (request.headers.get('x-requested-with') !== 'neo-dashboard') return json({ error: 'forbidden' }, 403);
  const bridge = bridgeBase(env.MC_BRIDGE);
  const addr = parseAddr(env.MC_RCON);
  if (!bridge && !addr) return json({ error: 'setup', message: 'MC_BRIDGE is not set in Cloudflare.' }, 500);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad' }, 400); }
  const { password, cmds } = body || {};
  if (typeof password !== 'string' || !password || password.length > 200 || !Array.isArray(cmds) || cmds.length > 120) return json({ error: 'bad' }, 400);
  let wait = 0;
  const steps = [];
  for (const c of cmds) {
    if (typeof c === 'string' && c.length <= 2000) steps.push(c.replace(/^\//, ''));
    else if (c && typeof c.wait === 'number') { const ms = Math.min(Math.max(c.wait, 0), 5000); wait += ms; steps.push({ wait: ms }); }
    else return json({ error: 'bad' }, 400);
  }
  if (wait > 10000) return json({ error: 'bad' }, 400);
  if (await fails(request, false) >= MAX_FAILS) return json({ error: 'locked', message: 'Too many wrong passwords. Try again in 15 minutes.' }, 429);
  try {
    const out = bridge ? await bridgeCall(bridge, '/rcon', { password, cmds: steps }) : await rcon(addr, password, steps);
    return json({ ok: true, out, t: Date.now() });
  } catch (e) {
    if (e.message === 'auth') { await fails(request, true); return json({ error: 'auth' }, 401); }
    if (e.message === 'locked') return json({ error: 'locked', message: 'Too many wrong passwords. Try again in 15 minutes.' }, 429);
    if (e.message === 'offline') return json({ error: 'offline' }, 503);
    return json({ error: 'failed', message: String(e.message || e) }, 500);
  }
}
