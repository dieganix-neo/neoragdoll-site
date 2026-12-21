// Public online/offline status for server.neoragdoll.co.uk (Server List Ping).
// Finds the game address from the neoragdoll.co.uk SRV record.
import { ping, parseAddr } from '../../../lib/mc-rcon.js';

const headers = { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };

async function gameAddr(env) {
  const fixed = parseAddr(env.MC_GAME);
  if (fixed) return fixed;
  try {
    const r = await fetch('https://cloudflare-dns.com/dns-query?name=_minecraft._tcp.neoragdoll.co.uk&type=SRV', { headers: { accept: 'application/dns-json' } });
    const d = await r.json();
    const a = (d.Answer || []).find(x => x.type === 33);
    if (a) { const [, , port, host] = a.data.split(' '); return { hostname: host.replace(/\.$/, ''), port: +port }; }
  } catch {}
  return null;
}

export async function onRequestGet({ env }) {
  const addr = await gameAddr(env);
  if (!addr) return new Response(JSON.stringify({ online: false, error: 'no address' }), { headers });
  try {
    const s = await ping(addr);
    const motd = typeof s.description === 'string' ? s.description : (s.description?.text || '') + (s.description?.extra || []).map(e => e.text || '').join('');
    return new Response(JSON.stringify({
      online: true, ms: s.ms, version: s.version?.name, protocol: s.version?.protocol,
      players: { online: s.players?.online ?? 0, max: s.players?.max ?? 0, sample: (s.players?.sample || []).map(p => p.name) },
      motd, icon: s.favicon || null,
    }), { headers });
  } catch {
    return new Response(JSON.stringify({ online: false }), { headers });
  }
}
