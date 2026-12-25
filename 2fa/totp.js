// 2FA codes (TOTP, RFC 6238), the same six digits an authenticator app shows.
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function fromBase32(secret) {
  const out = [];
  let bits = 0, value = 0;
  for (const c of secret) {
    value = (value << 5) | ALPHABET.indexOf(c);
    bits += 5;
    if (bits >= 8) { bits -= 8; out.push(value >>> bits); value &= (1 << bits) - 1; }
  }
  return new Uint8Array(out);
}
const decode = s => { try { return decodeURIComponent(s); } catch { return s; } };

// Reads a setup key as sites show it ("abcd efgh ijkl mnop") or the otpauth:// link inside a QR code.
export function parseKey(text) {
  let secret = String(text || '').trim(), algorithm = 'SHA-1', digits = 6, period = 30, issuer = '', account = '';
  if (/^otpauth-migration:/i.test(secret)) throw new Error("That's a Google Authenticator export. Use the QR code or key from the site itself.");
  if (/^otpauth:/i.test(secret)) {
    const m = secret.match(/^otpauth:\/\/([a-z]+)\/([^?]*)\?(.*)$/i);
    if (!m) throw new Error("That 2FA link isn't complete.");
    if (m[1].toLowerCase() !== 'totp') throw new Error("That kind of 2FA code isn't supported, only ones that change with time.");
    const q = new URLSearchParams(m[3]);
    secret = q.get('secret') || '';
    const label = decode(m[2]).split(':');
    account = label.at(-1).trim();
    issuer = (q.get('issuer') || (label.length > 1 ? label[0] : '')).trim();
    const hash = (q.get('algorithm') || 'SHA1').toUpperCase().replace('-', '');
    if (!['SHA1', 'SHA256', 'SHA512'].includes(hash)) throw new Error("That kind of 2FA code isn't supported.");
    algorithm = hash.replace('SHA', 'SHA-');
    digits = Number(q.get('digits') || 6);
    period = Number(q.get('period') || 30);
    if (![6, 7, 8].includes(digits) || !Number.isInteger(period) || period < 5 || period > 300) throw new Error("That kind of 2FA code isn't supported.");
  }
  secret = secret.replace(/[\s-]/g, '').replace(/=+$/, '').toUpperCase();
  if (/^\d{6,8}$/.test(secret)) throw new Error("That's a one-time code. Paste the longer setup key instead.");
  if (!/^[A-Z2-7]+$/.test(secret)) throw new Error("That isn't a setup key. Keys only have letters and the numbers 2 to 7.");
  if (secret.length < 8) throw new Error('That key is too short.');
  return { otp: { secret, algorithm, digits, period }, issuer, account };
}

export async function codeFor({ secret, algorithm = 'SHA-1', digits = 6, period = 30 }, at = Date.now()) {
  const counter = new DataView(new ArrayBuffer(8)), n = Math.floor(at / 1000 / period);
  counter.setUint32(0, Math.floor(n / 2 ** 32));
  counter.setUint32(4, n >>> 0);
  const key = await crypto.subtle.importKey('raw', fromBase32(secret), { name: 'HMAC', hash: algorithm }, false, ['sign']);
  const mac = new DataView(await crypto.subtle.sign('HMAC', key, counter.buffer));
  const offset = mac.getUint8(mac.byteLength - 1) & 15;
  return String((mac.getUint32(offset) & 0x7fffffff) % 10 ** digits).padStart(digits, '0');
}

// Seconds until the code changes.
export const secondsLeft = ({ period = 30 }, at = Date.now()) => period - Math.floor(at / 1000) % period;
export const spaced = code => code.slice(0, code.length >> 1) + ' ' + code.slice(code.length >> 1);
