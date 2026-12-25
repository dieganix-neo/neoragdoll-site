// Encrypted storage for 2fa.neoragdoll.co.uk, separate from the password vault.
// The browser derives two things from the 2FA password (PBKDF2-SHA256): an AES-GCM key,
// which never leaves it, and an auth token. The server keeps only ciphertext and a hash
// of the token, and hands the ciphertext out only to someone who has the token.
import { SEED } from '../../lib/vault-seed.js';

const KEY = '2fa:data';
const MAX = 1024 * 1024;
const BACKUP_DAYS = 30;
const headers = { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
const text = (v, max = MAX) => typeof v === 'string' && v.length > 0 && v.length <= max;

async function hashOf(auth) {
  const bytes = Uint8Array.from(atob(auth), c => c.charCodeAt(0));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2, '0')).join('');
}
function same(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}
async function allowed(auth, hash) {
  try { return text(auth, 200) && same(await hashOf(auth), hash); } catch { return false; }
}
const vault = async env => (await env.VIDEOS.get('vault:data', 'json')) || SEED;

// What the browser needs to turn a password into its key. Before setup that is the password
// vault's salt, because the vault password is what proves who may set this app up.
export async function onRequestGet({ env }) {
  if (!env.VIDEOS) return json({ error: 'Storage is not set up.' }, 500);
  const stored = await env.VIDEOS.get(KEY, 'json');
  if (stored) return json({ ready: true, salt: stored.salt, iter: stored.iter });
  const { salt, iter } = await vault(env);
  return json({ ready: false, salt, iter });
}

export async function onRequestPost({ request, env }) {
  if (!env.VIDEOS) return json({ error: 'Storage is not set up.' }, 500);
  const raw = await request.text();
  if (raw.length > MAX) return json({ error: 'Too many accounts to store.' }, 413);
  let body;
  try { body = JSON.parse(raw); } catch {}
  if (!body || typeof body !== 'object') return json({ error: 'Bad request' }, 400);
  const stored = await env.VIDEOS.get(KEY, 'json');

  if (body.action === 'setup') {
    if (stored) return json({ error: 'This is already set up. Reload the page.' }, 409);
    if (!await allowed(body.vaultAuth, (await vault(env)).authHash)) return json({ error: 'That is not your password vault password.' }, 403);
    if (!text(body.iv, 100) || !text(body.ct) || !text(body.salt, 100) || !text(body.newAuth, 200) || !(body.iter >= 600000)) return json({ error: 'Bad request' }, 400);
    await env.VIDEOS.put(KEY, JSON.stringify({ salt: body.salt, iter: body.iter, iv: body.iv, ct: body.ct, authHash: await hashOf(body.newAuth), version: 1 }));
    return json({ version: 1 });
  }

  if (!stored) return json({ error: 'Not set up yet. Reload the page.' }, 409);
  if (!await allowed(body.auth, stored.authHash)) return json({ error: 'Wrong password. Try again.' }, 403);
  if (body.action === 'open') return json({ iv: stored.iv, ct: stored.ct, version: stored.version });
  if (body.action === 'save') {
    if (body.version !== stored.version) return json({ error: 'Changed on another device. Lock, unlock and try again.' }, 409);
    if (!text(body.iv, 100) || !text(body.ct)) return json({ error: 'Bad request' }, 400);
    const next = { ...stored, iv: body.iv, ct: body.ct, version: stored.version + 1 };
    if (body.newAuth !== undefined) {   // a new 2FA password
      if (!text(body.newAuth, 200) || !text(body.salt, 100) || !(body.iter >= 600000)) return json({ error: 'Bad request' }, 400);
      Object.assign(next, { salt: body.salt, iter: body.iter, authHash: await hashOf(body.newAuth) });
    }
    // Losing a 2FA key can mean losing the account, so the copy being replaced is kept for a while.
    await env.VIDEOS.put(`2fa:backup:${stored.version}`, JSON.stringify(stored), { expirationTtl: BACKUP_DAYS * 86400 });
    await env.VIDEOS.put(KEY, JSON.stringify(next));
    return json({ version: next.version });
  }
  return json({ error: 'Bad request' }, 400);
}
