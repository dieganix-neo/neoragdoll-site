// Talks to the web bridge in server-helper.ps1 on the PC, reached through a free
// Cloudflare Tunnel (address in the MC_BRIDGE environment variable, e.g.
// https://mcbridge.neoragdoll.co.uk). The bridge checks the RCON password itself.

export function bridgeBase(s) {
  try {
    const u = new URL(String(s || '').trim());
    return u.protocol === 'https:' && /^[\w.-]+$/.test(u.hostname) ? u.origin : null;
  } catch { return null; }
}

// path: '/rcon' (payload { password, cmds }) or '/control' (payload { password, cmd }).
// Throws Error('auth' | 'offline' | 'locked' | message) like lib/mc-rcon.js does.
export async function bridgeCall(base, path, payload) {
  let r;
  try {
    r = await fetch(base + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20000),
    });
  } catch { throw new Error('offline'); }
  let d = null;
  try { d = await r.json(); } catch {}
  if (r.status === 401) throw new Error('auth');
  if (r.status === 429) throw new Error('locked');
  if (r.status === 503 || r.status === 502 || r.status === 504 || r.status >= 520) throw new Error('offline');
  if (!r.ok || !d || !d.ok) throw new Error((d && d.message) || `bridge ${r.status}`);
  return d.out;
}
