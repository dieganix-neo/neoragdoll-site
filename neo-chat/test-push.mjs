// A stand-in for a browser and its push service, for test.py. Prints the subscription, then every
// message it gets, unlocked the way a browser does it (RFC 8291) with the signature checked (RFC 8292).
import { createECDH, createDecipheriv, createPublicKey, hkdfSync, randomBytes, verify } from 'node:crypto';
import { createServer } from 'node:http';

const browser = createECDH('prime256v1'); browser.generateKeys();
const secret = randomBytes(16);
const print = data => console.log(JSON.stringify(data));

function unlock(body) {
  const salt = body.subarray(0, 16), length = body[20], theirs = body.subarray(21, 21 + length), locked = body.subarray(21 + length);
  const ours = browser.getPublicKey();
  const shared = hkdfSync('sha256', browser.computeSecret(theirs), secret, Buffer.concat([Buffer.from('WebPush: info\0'), ours, theirs]), 32);
  const key = hkdfSync('sha256', shared, salt, 'Content-Encoding: aes128gcm\0', 16);
  const nonce = hkdfSync('sha256', shared, salt, 'Content-Encoding: nonce\0', 12);
  const cipher = createDecipheriv('aes-128-gcm', Buffer.from(key), Buffer.from(nonce));
  cipher.setAuthTag(locked.subarray(-16));
  const text = Buffer.concat([cipher.update(locked.subarray(0, -16)), cipher.final()]);
  if (text.at(-1) !== 2) throw new Error('no end mark');
  return JSON.parse(text.subarray(0, -1));
}

function signedBy(header) {
  const [, token, key] = /^vapid t=(.+), k=(.+)$/.exec(header);
  const [head, claims, signature] = token.split('.');
  const point = Buffer.from(key, 'base64url');
  const jwk = { kty: 'EC', crv: 'P-256', x: point.subarray(1, 33).toString('base64url'), y: point.subarray(33).toString('base64url') };
  const ok = verify('sha256', Buffer.from(`${head}.${claims}`), { key: createPublicKey({ key: jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url'));
  return { ok, key, ...JSON.parse(Buffer.from(claims, 'base64url')) };
}

const server = createServer(async (req, res) => {
  const parts = [];
  for await (const part of req) parts.push(part);
  try {
    print({ path: req.url, message: unlock(Buffer.concat(parts)), signature: signedBy(req.headers.authorization), encoding: req.headers['content-encoding'], ttl: req.headers.ttl });
  } catch (e) { print({ error: String(e) }); }
  res.writeHead(req.url === '/gone' ? 410 : 201).end();
}).listen(0, '127.0.0.1', () => print({
  service: `http://127.0.0.1:${server.address().port}/`, key: browser.getPublicKey('base64url'), secret: secret.toString('base64url'),
}));
