// Power control for server.neoragdoll.co.uk: talks to server-helper.ps1 on the PC
// (plain RCON, same password as the server), which keeps running while the
// Minecraft server is off. Address in the MC_CONTROL environment variable.
import { rcon, parseAddr } from '../../../lib/mc-rcon.js';
import { bridgeBase, bridgeCall } from '../../../lib/mc-bridge.js';

const headers = { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
const CMDS = new Set(['status', 'start', 'stop', 'restart', 'host', 'topi', 'topc']);

export async function onRequestPost({ request, env }) {
  if (request.headers.get('x-requested-with') !== 'neo-dashboard') return json({ error: 'forbidden' }, 403);
  const bridge = bridgeBase(env.MC_BRIDGE);
  const addr = parseAddr(env.MC_CONTROL);
  if (!bridge && !addr) return json({ error: 'setup', message: 'MC_BRIDGE is not set in Cloudflare.' }, 500);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad' }, 400); }
  const { password, cmd } = body || {};
  if (typeof password !== 'string' || !password || password.length > 200 || !CMDS.has(cmd)) return json({ error: 'bad' }, 400);
  try {
    const out = bridge ? await bridgeCall(bridge, '/control', { password, cmd }) : (await rcon(addr, password, [cmd]))[0];
    return json({ ok: true, out: String(out).trim(), t: Date.now() });
  } catch (e) {
    if (e.message === 'auth') return json({ error: 'auth' }, 401);
    if (e.message === 'locked') return json({ error: 'locked', message: 'Too many wrong passwords. Try again in 15 minutes.' }, 429);
    if (e.message === 'offline') return json({ error: 'offline' }, 503);
    return json({ error: 'failed', message: String(e.message || e) }, 500);
  }
}
