// Small HTTP helpers: JSON requests with retries, and a parallel downloader
// that checks every file's SHA-1 and reports progress in bytes.
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const UA = `NEO-Launcher/${require('../../../package.json').version}`;
const wait = ms => new Promise(r => setTimeout(r, ms));

class HttpError extends Error {
  constructor(status, url, body) {
    super(`${new URL(url).hostname} answered ${status}`);
    this.status = status; this.url = url; this.body = body;
  }
}

function friendly(err, url) {
  if (err instanceof HttpError || err.name === 'AbortError') return err;
  const e = new Error(`Couldn't reach ${new URL(url).hostname}. Check your internet connection.`);
  e.cause = err; e.offline = true;
  return e;
}

async function request(url, { method = 'GET', headers = {}, body, signal, tries = 3, timeout = 30000 } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    signal?.throwIfAborted();
    const limit = AbortSignal.timeout(timeout);
    try {
      const res = await fetch(url, {
        method, body, headers: { 'User-Agent': UA, ...headers },
        signal: signal ? AbortSignal.any([signal, limit]) : limit,
      });
      if (res.ok) return res;
      last = new HttpError(res.status, url, await res.text().catch(() => ''));
      if (res.status !== 429 && res.status < 500) throw last;
      const reset = Number(res.headers.get('x-ratelimit-reset') || res.headers.get('retry-after')) || 0;
      if (i < tries - 1) await wait(Math.min(reset * 1000, 20000) || 600 * 2 ** i);
    } catch (err) {
      signal?.throwIfAborted();
      if (err instanceof HttpError && err === last && err.status !== 429 && err.status < 500) throw err;
      last = err;
      if (i < tries - 1) await wait(500 * 2 ** i);
    }
  }
  throw friendly(last, url);
}

const getJson = async (url, opts) => (await request(url, opts)).json();
const getText = async (url, opts) => (await request(url, opts)).text();
const postJson = async (url, data, opts = {}) => (await request(url, {
  ...opts, method: 'POST', body: JSON.stringify(data),
  headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...opts.headers },
})).json();

// JSON that is kept on disk, so the launcher still opens and plays offline.
async function cachedJson(url, file, { maxAge = 0, signal } = {}) {
  const read = async () => JSON.parse(await fsp.readFile(file, 'utf8'));
  if (maxAge) {
    const st = await fsp.stat(file).catch(() => null);
    if (st && Date.now() - st.mtimeMs < maxAge) { try { return await read(); } catch { /* fetch again */ } }
  }
  try {
    const text = await getText(url, { signal });
    const data = JSON.parse(text);
    await writeAtomic(file, text);
    return data;
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    try { return await read(); } catch { throw err; }
  }
}

async function writeAtomic(file, data) {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  await fsp.writeFile(tmp, data);
  await rename(tmp, file);
}

// Windows virus scanners often hold a new file for a moment, so try again.
async function rename(from, to) {
  for (let i = 0; ; i++) {
    try { return await fsp.rename(from, to); } catch (err) {
      if (i >= 6 || !['EPERM', 'EACCES', 'EBUSY'].includes(err.code)) { await fsp.rm(from, { force: true }); throw err; }
      await wait(60 * 2 ** i);
    }
  }
}

function hashFile(file, algo = 'sha1') {
  return new Promise((ok, no) => {
    const h = crypto.createHash(algo);
    fs.createReadStream(file).on('error', no).on('data', d => h.update(d)).on('end', () => ok(h.digest('hex')));
  });
}

async function isGood(file, { sha1, size }, deep) {
  const st = await fsp.stat(file).catch(() => null);
  if (!st || !st.isFile()) return false;
  if (size != null && st.size !== size) return false;
  if (size == null && st.size === 0) return false;
  if (sha1 && (deep || size == null)) return (await hashFile(file)) === sha1;
  return true;
}

async function fetchFile(item, { signal, onBytes }) {
  const urls = [].concat(item.url);
  let last;
  for (let i = 0; i < 4; i++) {
    const url = urls[i % urls.length];
    const tmp = `${item.path}.${crypto.randomBytes(4).toString('hex')}.part`;
    let got = 0;
    try {
      const res = await request(url, { signal, tries: 1, timeout: 15 * 60000 });
      await fsp.mkdir(path.dirname(item.path), { recursive: true });
      const hash = crypto.createHash(item.sha512 ? 'sha512' : 'sha1');
      const out = await fsp.open(tmp, 'w');
      try {
        const reader = res.body.getReader();
        for (;;) {
          let timer;
          const stalled = new Promise((_, no) => { timer = setTimeout(() => no(new Error('stalled')), 45000); });
          const { done, value } = await Promise.race([reader.read(), stalled]).finally(() => clearTimeout(timer));
          if (done) break;
          hash.update(value); await out.write(value);
          got += value.length; onBytes(value.length);
        }
      } finally { await out.close(); }
      const want = item.sha512 || item.sha1;
      if (want && hash.digest('hex') !== want.toLowerCase()) throw new Error(`${path.basename(item.path)} arrived damaged`);
      if (item.exec && process.platform !== 'win32') await fsp.chmod(tmp, 0o755);
      await rename(tmp, item.path);
      return;
    } catch (err) {
      onBytes(-got);
      await fsp.rm(tmp, { force: true });
      signal?.throwIfAborted();
      last = err;
      if (err.status === 404 && urls.length === 1) break;
      await wait(400 * 2 ** i);
    }
  }
  throw last instanceof HttpError ? new Error(`Couldn't download ${path.basename(item.path)} (${last.message})`) : friendly(last, urls[0]);
}

/** Downloads [{url, path, sha1?, sha512?, size?, exec?}] and skips files that are already right. */
async function downloadAll(items, { signal, onProgress = () => {}, concurrency = 24, deep = false } = {}) {
  const seen = new Set(), list = items.filter(i => !seen.has(i.path) && seen.add(i.path));
  const need = [];
  await pool(list, 64, async item => { if (!await isGood(item.path, item, deep)) need.push(item); });
  const total = need.reduce((n, i) => n + (i.size || 0), 0);
  let bytes = 0, files = 0, lastTick = 0;
  const report = force => {
    const now = Date.now();
    if (!force && now - lastTick < 80) return;
    lastTick = now; onProgress({ bytes, total, files, count: need.length });
  };
  report(true);
  const stop = new AbortController();
  const both = signal ? AbortSignal.any([signal, stop.signal]) : stop.signal;
  need.sort((a, b) => (b.size || 0) - (a.size || 0));
  try {
    await pool(need, concurrency, async item => {
      await fetchFile(item, { signal: both, onBytes: n => { bytes += n; report(); } });
      files++; report();
    });
  } catch (err) { stop.abort(); throw err; }
  report(true);
  return need.length;
}

async function pool(items, size, fn) {
  let next = 0, failed = false;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length && !failed) {
      const item = items[next++];
      try { await fn(item); } catch (err) { failed = true; throw err; }
    }
  }));
}

module.exports = { UA, HttpError, request, getJson, getText, postJson, cachedJson, writeAtomic, hashFile, downloadAll, pool, rename };
