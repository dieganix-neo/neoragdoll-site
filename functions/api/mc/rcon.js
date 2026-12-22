// RCON proxy for server.neoragdoll.co.uk.
// The password is never stored here: the browser sends the server's RCON
// password with each request and this function only passes it on to the
// Minecraft server (address in the MC_RCON environment variable, host:port).
import { rcon, parseAddr } from '../../../lib/mc-rcon.js';
import { bridgeBase, bridgeCall } from '../../../lib/mc-bridge.js';

const headers = { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });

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
  try {
    const out = bridge ? await bridgeCall(bridge, '/rcon', { password, cmds: steps }) : await rcon(addr, password, steps);
    return json({ ok: true, out, t: Date.now() });
  } catch (e) {
    if (e.message === 'auth') return json({ error: 'auth' }, 401);
    if (e.message === 'locked') return json({ error: 'locked', message: 'Too many wrong passwords. Try again in 15 minutes.' }, 429);
    if (e.message === 'offline') return json({ error: 'offline' }, 503);
    return json({ error: 'failed', message: String(e.message || e) }, 500);
  }
}
