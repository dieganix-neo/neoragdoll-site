// Fetches one piece of the city, unpacks it and hands it back ready for the graphics card.
const T = 256;
self.onmessage = async ({ data: { id, url, near, ground } }) => {
  try {
    const res = await fetch(url); if (!res.ok) throw new Error('HTTP ' + res.status);
    const file = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const n = new DataView(file).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, n)));
    let at = 4 + n; const part = head.sizes.map(s => { const p = [at, s]; at += (s + 3) >> 2 << 2; return p; });
    const get = (Type, i) => new Type(file.slice(part[i][0], part[i][0] + part[i][1]));
    const average = (cls, size, by) => {                 // the colours of the ground, by squares of a few pixels
      const w = size / by, out = new Uint8Array(w * w * 4);
      for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
        let r = 0, g = 0, b = 0, wet = 0;
        for (let j = 0; j < by; j++) for (let i = 0; i < by; i++) { const c = cls[(y * by + j) * size + x * by + i]; r += ground[c * 3] ** 2; g += ground[c * 3 + 1] ** 2; b += ground[c * 3 + 2] ** 2; wet += c === 5; }
        const o = (y * w + x) * 4, k = by * by; out[o] = Math.sqrt(r / k); out[o + 1] = Math.sqrt(g / k); out[o + 2] = Math.sqrt(b / k); out[o + 3] = 255 - wet / k * 255;
      }
      return out;
    };
    let msg;
    if (!near) msg = { v: head.v, i: head.i, n: head.n, base: head.base, height: get(Int16Array, 0), colour: average(get(Uint8Array, 1), T, 1), verts: get(Uint8Array, 2), index: get(Uint32Array, 3), things: get(Uint8Array, 4), solid: get(Uint8Array, 5), walk: get(Uint8Array, 6) };
    else {
      const h = get(Int16Array, 0), W = T + 1; for (let z = 0; z < W; z++) for (let x = 1; x < W; x++) h[z * W + x] += h[z * W + x - 1];
      const cls = get(Uint8Array, 1), ao = get(Uint8Array, 2), things = get(Uint8Array, 5), view = new DataView(things.buffer), shade = new Uint8Array(T * T * 2);
      for (let i = 0; i < T * T; i++) shade[i * 2] = ao[i];
      for (let i = 0; i < head.n; i++) {                 // a pool of light under every lamp
        const o = i * 12, k = things[o + 6]; if (k !== 0 && k !== 21) continue;
        const R = k ? 11 : 16, a = view.getUint16(o + 8, true) / 65535 * Math.PI * 2, X = view.getInt16(o, true) / 32 + Math.sin(a), Z = view.getInt16(o + 4, true) / 32 + Math.cos(a);
        for (let z = Math.max(0, Z - R | 0); z < Math.min(T, Z + R); z++) for (let x = Math.max(0, X - R | 0); x < Math.min(T, X + R); x++) { const l = 1 - Math.hypot(x + .5 - X, z + .5 - Z) / R; if (l > 0) { const q = (z * T + x) * 2 + 1; shade[q] = Math.min(255, shade[q] + l * l * 255); } }
      }
      msg = { v: head.v, i: head.i, n: head.n, height: h, cls, colour: average(cls, 2048, 4), shade, verts: get(Uint8Array, 3), index: get(Uint32Array, 4), things };
    }
    postMessage({ id, near, ...msg }, Object.values(msg).filter(q => q.buffer).map(q => q.buffer));
  } catch (e) { postMessage({ id, near, error: String(e.message || e) }); }
};
