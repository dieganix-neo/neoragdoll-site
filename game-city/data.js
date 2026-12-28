// Reads the city's files (see game-city-src/bake.py for the format) and answers "how high is the ground here".
export async function unpack(url) {
  const res = await fetch(url); if (!res.ok) throw new Error(url + ' ' + res.status);
  let buf = await res.arrayBuffer(); const head = new Uint8Array(buf, 0, 2);
  if (head[0] === 31 && head[1] === 139) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return parse(buf);
}
export function parse(buf) {
  const n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n, A = { u1: Uint8Array, u2: Uint16Array, u4: Uint32Array, i2: Int16Array, i4: Int32Array, f4: Float32Array }, out = {};
  for (const k in h) out[k] = new A[h[k][0]](buf, o + h[k][1], h[k][2]); return out;
}
export const HALF = 3072, CH = 256, N = 24;
let H = null;
export const setHeights = h => { H = h; };
// The land rises and falls over hundreds of metres. It is flat inside each triangle of a 64 m grid, the same triangles the ground was cut along.
export function height(x, z) {
  let a = (x + HALF) / 64, c = (z + HALF) / 64; const i = Math.max(0, Math.min(95, Math.floor(a))), j = Math.max(0, Math.min(95, Math.floor(c))); a = Math.max(0, Math.min(1, a - i)); c = Math.max(0, Math.min(1, c - j));
  const h00 = H[j][i], h10 = H[j][i + 1], h01 = H[j + 1][i], h11 = H[j + 1][i + 1]; return a + c <= 1 ? h00 + (h10 - h00) * a + (h01 - h00) * c : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - c);
}
// The beach runs down into the sea. Where the slope starts, where it meets the water, and how far along the coast.
export const SHORE = { z0: 2430, z1: 2500, x0: -440, x1: 880 };
export const shore = (x, z) => x < SHORE.x0 || x > SHORE.x1 || z < SHORE.z0 ? 0 : -(Math.min(z, SHORE.z1 + 30) - SHORE.z0) / (SHORE.z1 - SHORE.z0) * 2.72;
// `floors` (houses.js) decides how many storeys a planned building really gets.
export function buildingsOf(c, ci, cj, floors = (k, n) => n) {
  const out = []; if (!c.b_pos) return out; const x0 = -HALF + ci * CH, z0 = -HALF + cj * CH;
  for (let i = 0; i < c.b_pos.length / 2; i++) { const A = c.b_a, K = c.b_k, x = x0 + c.b_pos[i * 2] / 128, z = z0 + c.b_pos[i * 2 + 1] / 128; out.push({ x, z, y: height(x, z) + .12, a: A[i * 5] / 65536 * 2 * Math.PI, w: A[i * 5 + 1] / 100, d: A[i * 5 + 2] / 100, seed: A[i * 5 + 3], run: A[i * 5 + 4], kind: K[i * 5], st: floors(K[i * 5], K[i * 5 + 1]), fl: K[i * 5 + 2], g: K[i * 5 + 3] / 10, f: K[i * 5 + 4] / 10 }); }
  return out;
}
