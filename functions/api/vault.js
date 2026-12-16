// Encrypted password vault storage for passwords.neoragdoll.co.uk.
// The server never sees the master password or any password: it only stores
// ciphertext produced in the browser (AES-GCM, key from PBKDF2-SHA256).
// Writes need an auth token that is derived from the master password too.
import { SEED } from '../../lib/vault-seed.js';

const KEY = 'vault:data';
const MAX = 5 * 1024 * 1024;
const headers = { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });

const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function sha256hex(bytes) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(d, b => b.toString(16).padStart(2, '0')).join('');
}
function same(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}

async function load(env) {
  return (await env.VIDEOS.get(KEY, 'json')) || SEED;
}

export async function onRequestGet({ env }) {
  if (!env.VIDEOS) return json({ error: 'Storage is not set up.' }, 500);
  const { salt, iter, iv, ct, version } = await load(env);
  return json({ salt, iter, iv, ct, version });
}

export async function onRequestPut({ request, env }) {
  if (!env.VIDEOS) return json({ error: 'Storage is not set up.' }, 500);
  const text = await request.text();
  if (text.length > MAX) return json({ error: 'Vault is too large.' }, 413);
  let body;
  try { body = JSON.parse(text); } catch { return json({ error: 'Bad request' }, 400); }
  const stored = await load(env);
  let ok = false;
  try { ok = same(await sha256hex(b64(body.auth)), stored.authHash); } catch {}
  if (!ok) return json({ error: 'Not allowed' }, 403);
  if (body.version !== stored.version) return json({ error: 'Changed on another device. Reload and try again.' }, 409);
  for (const k of ['iv', 'ct']) if (typeof body[k] !== 'string') return json({ error: 'Bad request' }, 400);
  const next = {
    salt: typeof body.salt === 'string' ? body.salt : stored.salt,
    iter: Number.isInteger(body.iter) && body.iter >= 100000 ? body.iter : stored.iter,
    iv: body.iv,
    ct: body.ct,
    authHash: typeof body.newAuthHash === 'string' && /^[0-9a-f]{64}$/.test(body.newAuthHash) ? body.newAuthHash : stored.authHash,
    version: stored.version + 1,
  };
  await env.VIDEOS.put(KEY, JSON.stringify(next));
  return json({ version: next.version });
}
