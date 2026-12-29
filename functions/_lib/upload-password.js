// Uploading needs a password, which lives only in Cloudflare: the secret UPLOAD_PASSWORD of the Pages project.
// Without it nobody can upload. This repository is public, so never write the password or a hash of it here.
const TRIES = 8, LOCK = 15 * 60;   // wrong ones per visitor, then fifteen minutes of waiting
const digest = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
async function same(a, b) {
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

// Why this visitor may not upload ([message, status]), or nothing when the password is right
export async function refuseUpload({ request, env }, password) {
  if (!env.UPLOAD_PASSWORD) return ['Uploads are off until the owner sets the upload password.', 503];
  // Counted in Cloudflare's cache, like the visitors of Krillion: free, and no KV writes for an attacker to use up
  const visitor = Array.from(await digest('upload ' + (request.headers.get('cf-connecting-ip') || '')), b => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
  const kept = new Request(new URL('/api/videos?wrong=' + visitor, request.url));
  const wrong = Number(await (await caches.default.match(kept))?.text()) || 0;
  if (wrong >= TRIES) return ['Too many wrong passwords. Try again in 15 minutes.', 429];
  if (typeof password === 'string' && password && password.length <= 200 && await same(password, env.UPLOAD_PASSWORD)) return;
  if (password) await caches.default.put(kept, new Response(String(wrong + 1), { headers: { 'cache-control': 'max-age=' + LOCK } }));
  return [password ? 'Wrong password.' : 'Enter the upload password.', 401];
}
