// Run: node --test 2fa/totp.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseKey, codeFor, secondsLeft, spaced } from './totp.js';

const base32 = text => {
  const bits = [...Buffer.from(text)].map(b => b.toString(2).padStart(8, '0')).join('');
  return bits.match(/.{1,5}/g).map(b => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[parseInt(b.padEnd(5, '0'), 2)]).join('');
};
// RFC 6238, appendix B. The seeds are the ASCII digits repeated to the length of each hash.
const seed = n => '1234567890'.repeat(7).slice(0, n);
const vectors = [
  [59, '94287082', '46119246', '90693936'],
  [1111111109, '07081804', '68084774', '25091201'],
  [1111111111, '14050471', '67062674', '99943326'],
  [1234567890, '89005924', '91819424', '93441116'],
  [2000000000, '69279037', '90698825', '38618901'],
  [20000000000, '65353130', '77737706', '47863826'],
];
test('RFC 6238 test vectors', async () => {
  for (const [t, ...want] of vectors) {
    for (const [i, [algorithm, len]] of [['SHA-1', 20], ['SHA-256', 32], ['SHA-512', 64]].entries()) {
      const otp = { secret: base32(seed(len)), algorithm, digits: 8, period: 30 };
      assert.equal(await codeFor(otp, t * 1000), want[i], `${algorithm} at ${t}`);
      assert.equal(await codeFor({ ...otp, digits: 6 }, t * 1000), want[i].slice(2));
    }
  }
});
test('keys and otpauth links', () => {
  const plain = { secret: 'JBSWY3DPEHPK3PXP', algorithm: 'SHA-1', digits: 6, period: 30 };
  assert.deepEqual(parseKey(' jbsw y3dp-ehpk 3pxp== ').otp, plain);
  assert.deepEqual(parseKey('otpauth://totp/GitHub:neo%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=GitHub'), { otp: plain, issuer: 'GitHub', account: 'neo@example.com' });
  assert.deepEqual(parseKey('otpauth://totp/X?secret=jbswy3dpehpk3pxp&algorithm=SHA256&digits=8&period=60').otp, { secret: plain.secret, algorithm: 'SHA-256', digits: 8, period: 60 });
  for (const bad of ['', '123456', 'hello!', 'ABC', 'otpauth://hotp/X?secret=JBSWY3DPEHPK3PXP&counter=1', 'otpauth://totp/X', 'otpauth://totp/X?secret=JBSWY3DPEHPK3PXP&digits=99', 'otpauth-migration://offline?data=x']) assert.throws(() => parseKey(bad), Error, bad);
});
test('countdown and spacing', () => {
  assert.equal(secondsLeft({}, 0), 30);
  assert.equal(secondsLeft({}, 29999), 1);
  assert.equal(spaced('123456'), '123 456');
});
