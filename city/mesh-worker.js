// Unpacks a city file and turns its blocks into flat rectangles, one 64 by 64 metre square at a time.
// Each rectangle is two numbers:
//   x 6 bits, z 6, y 7, side 3, width-1 6   and   height-1 6, block 8, corner shade 2 x 4
import { THIN } from '/city/blocks.js?v=20261229022511';

const C = 64;
self.onmessage = async ({ data: { url, near } }) => {
  try {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const file = new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    const [W, D, H, sea] = new Uint16Array(file.buffer, 4, 4);
    // One empty block all round, so looking at a neighbour never leaves the array
    const SX = H + 2, SZ = SX * (W + 2), vox = new Uint8Array(SZ * (D + 2));
    const tops = new Uint8Array(W * D);
    let p = 12;
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      const at = 1 + SX * (x + 1) + SZ * (z + 1);
      for (let y = 0; y < H; p += 2) {
        const b = file[p + 1];
        if (b) { vox.fill(b, at + y, at + y + file[p]); tops[z * W + x] = y + file[p]; }
        y += file[p];
      }
    }
    postMessage({ size: [W, D, H], sea });
    const solid = new Uint8Array(256).fill(1); for (const b of THIN) solid[b] = 0;
    const squares = [];
    for (let z = 0; z < D; z += C) for (let x = 0; x < W; x += C) squares.push([x, z]);
    squares.sort((a, b) => Math.hypot(a[0] + 32 - near[0], a[1] + 32 - near[1]) - Math.hypot(b[0] + 32 - near[0], b[1] + 32 - near[1]));
    let total = 0;
    for (const [cx, cz] of squares) {
      const quads = mesh(vox, solid, tops, W, D, cx, cz, SX, SZ);
      total += quads.length / 2;
      postMessage({ cx, cz, top: quads.top, quads }, [quads.buffer]);
    }
    postMessage({ done: true, total, vox }, [vox.buffer]);
  } catch (e) { postMessage({ error: String(e.message || e) }); }
};

let buf = new Uint32Array(1 << 18);
function mesh(vox, solid, tops, W, D, cx, cz, SX, SZ) {
  let n = 0, top = 0;
  const w = Math.min(C, W - cx), d = Math.min(C, D - cz);
  for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) top = Math.max(top, tops[(cz + z) * W + cx + x]);
  const base = 1 + SX * (cx + 1) + SZ * (cz + 1), step = [SX, 1, SZ], len = [w, top, d];
  const mask = new Uint32Array(C * 128);
  for (let side = 0; side < 6; side++) {
    const a = side >> 1, u = a === 0 ? 2 : 0, v = a === 1 ? 2 : 1;      // a: the way it faces; u, v: along it
    const du = step[u], dv = step[v], out = side & 1 ? -step[a] : step[a], U = len[u], V = len[v], q = [0, 0, 0];
    for (let s = 0; s < len[a]; s++) {
      let any = false;
      for (let j = 0; j < V; j++) {
        let i0 = base + s * step[a] + j * dv;
        for (let i = 0; i < U; i++, i0 += du) {
          const b = vox[i0]; let key = 0;
          if (b) {
            const o = i0 + out, f = vox[o];
            if (!solid[f] && f !== b && !(side === 3 && s === 0)) {
              const l = solid[vox[o - du]], r = solid[vox[o + du]], t = solid[vox[o + dv]], e = solid[vox[o - dv]];
              const c0 = l && e ? 0 : 3 - l - e - solid[vox[o - du - dv]], c1 = r && e ? 0 : 3 - r - e - solid[vox[o + du - dv]];
              const c2 = l && t ? 0 : 3 - l - t - solid[vox[o - du + dv]], c3 = r && t ? 0 : 3 - r - t - solid[vox[o + du + dv]];
              key = b << 8 | c0 | c1 << 2 | c2 << 4 | c3 << 6; any = true;
            }
          }
          mask[j * C + i] = key;
        }
      }
      if (!any) continue;
      for (let j = 0; j < V; j++) for (let i = 0; i < U;) {
        const key = mask[j * C + i];
        if (!key) { i++; continue; }
        const c0 = key & 3, c1 = key >> 2 & 3, c2 = key >> 4 & 3, c3 = key >> 6 & 3;
        let ww = 1, hh = 1;
        // Only stretch where the corner shade does not change along the way
        if (c0 === c1 && c2 === c3) while (i + ww < U && mask[j * C + i + ww] === key) ww++;
        if (c0 === c2 && c1 === c3) grow: while (j + hh < V && hh < C) { for (let k = 0; k < ww; k++) if (mask[(j + hh) * C + i + k] !== key) break grow; hh++; }
        for (let k = 0; k < hh; k++) mask.fill(0, (j + k) * C + i, (j + k) * C + i + ww);
        q[a] = s; q[u] = i; q[v] = j;
        if (n + 2 > buf.length) { const more = new Uint32Array(buf.length * 2); more.set(buf); buf = more; }
        buf[n++] = q[0] | q[2] << 6 | q[1] << 12 | side << 19 | (ww - 1) << 22;
        buf[n++] = (hh - 1) | (key >> 8) << 6 | (key & 255) << 14;
        i += ww;
      }
    }
  }
  const quads = buf.slice(0, n); quads.top = top;
  return quads;
}
