// Minimal Minecraft RCON + Server List Ping clients for Cloudflare (TCP sockets).
import { connect } from 'cloudflare:sockets';

const enc = new TextEncoder();
const dec = new TextDecoder();
const sleep = ms => new Promise(r => setTimeout(r, ms));

export function parseAddr(s) {
  const m = /^\s*([\w.-]+):(\d{1,5})\s*$/.exec(s || '');
  return m ? { hostname: m[1], port: +m[2] } : null;
}

function withTimeout(p, ms, what) {
  let t;
  return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(what)), ms); })]).finally(() => clearTimeout(t));
}

// Reads whole packets from a socket stream.
class Reader {
  constructor(readable) { this.r = readable.getReader(); this.buf = new Uint8Array(0); }
  async need(n) {
    while (this.buf.length < n) {
      const { value, done } = await this.r.read();
      if (done) throw new Error('closed');
      const b = new Uint8Array(this.buf.length + value.length);
      b.set(this.buf); b.set(value, this.buf.length); this.buf = b;
    }
  }
  async take(n) { await this.need(n); const out = this.buf.slice(0, n); this.buf = this.buf.slice(n); return out; }
}

function packet(id, type, body) {
  const b = enc.encode(body);
  const p = new Uint8Array(14 + b.length);
  const v = new DataView(p.buffer);
  v.setInt32(0, 10 + b.length, true); v.setInt32(4, id, true); v.setInt32(8, type, true);
  p.set(b, 12);
  return p;
}

async function readPacket(rd) {
  const len = new DataView((await rd.take(4)).buffer).getInt32(0, true);
  if (len < 10 || len > 1 << 20) throw new Error('bad packet');
  const d = await rd.take(len);
  const v = new DataView(d.buffer);
  return { id: v.getInt32(0, true), type: v.getInt32(4, true), body: dec.decode(d.slice(8, len - 2)) };
}

// Runs a list of commands over one RCON connection.
// steps: strings (commands) or { wait: ms }. Returns one output string per step.
export async function rcon(addr, password, steps) {
  let sock;
  try {
    sock = connect(addr);
    await withTimeout(sock.opened, 5000, 'offline');
  } catch { throw new Error('offline'); }
  const w = sock.writable.getWriter();
  const rd = new Reader(sock.readable);
  let id = 1;
  try {
    await w.write(packet(id, 3, password));
    let auth;
    do { auth = await withTimeout(readPacket(rd), 5000, 'offline'); } while (auth.type !== 2);
    if (auth.id === -1) throw new Error('auth');
    const out = [];
    for (const s of steps) {
      if (typeof s === 'object') { await sleep(s.wait); out.push(''); continue; }
      // Vanilla reads one packet per network read, so never send two at once.
      // Long replies come in 4096-character parts; only then do we send an
      // invalid "marker" request, whose reply shows where the parts end.
      const a = ++id;
      await w.write(packet(a, 2, s));
      let p;
      do { p = await withTimeout(readPacket(rd), 8000, 'timeout'); } while (p.id !== a);
      let text = p.body;
      if (p.body.length >= 4096) {
        const b = ++id;
        await w.write(packet(b, 0, ''));
        for (;;) {
          const q = await withTimeout(readPacket(rd), 8000, 'timeout');
          if (q.id === b) break;
          if (q.id === a) text += q.body;
        }
      }
      out.push(text);
    }
    return out;
  } finally {
    try { await w.close(); } catch {}
    try { sock.close(); } catch {}
  }
}

// --- Server List Ping (public status, no login needed) ---
function varint(n) { const o = []; do { let b = n & 0x7f; n >>>= 7; if (n) b |= 0x80; o.push(b); } while (n); return o; }
async function readVarint(rd) {
  let n = 0, s = 0;
  for (;;) { const b = (await rd.take(1))[0]; n |= (b & 0x7f) << s; if (!(b & 0x80)) return n; s += 7; if (s > 35) throw new Error('varint'); }
}
function mcPacket(id, payload) { const body = [...varint(id), ...payload]; return new Uint8Array([...varint(body.length), ...body]); }

export async function ping(addr) {
  let sock;
  try { sock = connect(addr); await withTimeout(sock.opened, 4000, 'offline'); } catch { throw new Error('offline'); }
  const w = sock.writable.getWriter(); const rd = new Reader(sock.readable);
  try {
    const host = enc.encode(addr.hostname);
    const hs = [...varint(772), ...varint(host.length), ...host, addr.port >> 8, addr.port & 255, 1];
    await w.write(mcPacket(0, hs));
    await w.write(mcPacket(0, []));
    const t0 = Date.now();
    const status = await withTimeout((async () => {
      await readVarint(rd); await readVarint(rd);
      const n = await readVarint(rd);
      return JSON.parse(dec.decode(await rd.take(n)));
    })(), 5000, 'offline');
    await w.write(mcPacket(1, [0, 0, 0, 0, 0, 0, 0, 1]));
    let ms = Date.now() - t0;
    try { await withTimeout((async () => { await readVarint(rd); await readVarint(rd); await rd.take(8); })(), 3000, 'x'); ms = Date.now() - t0; } catch {}
    return { ...status, ms };
  } finally {
    try { await w.close(); } catch {}
    try { sock.close(); } catch {}
  }
}
