// The live world map's builder: turns the lists of blocks the server sends into shapes to draw.
// Runs in Web Workers, so moving around the map stays smooth.
let data, average, seeThrough, soft;
const baked = new Map();
const SIDES = [[0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [-1, 0, 0], [1, 0, 0]];   // down up north south west east
const TURN = { south: 0, west: 90, north: 180, east: 270 };
const DYES = { white: 'f9fffe', orange: 'f9801d', magenta: 'c74ebd', light_blue: '3ab3da', yellow: 'fed83d', lime: '80c71f', pink: 'f38baa', gray: '474f52',
  light_gray: '9d9d97', cyan: '169c9c', purple: '8932b8', blue: '3c44aa', brown: '835432', green: '5e7c16', red: 'b02e26', black: '1d1d21' };
const hex = s => [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
const WHITE = [255, 255, 255];

// ---------- block shapes ----------
function rotate(p, axis, degrees, o) {
  const a = degrees * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), [i, j] = axis === 0 ? [1, 2] : axis === 1 ? [2, 0] : [0, 1];
  const u = p[i] - o[i], v = p[j] - o[j];
  p[i] = o[i] + u * c - v * s;
  p[j] = o[j] + u * s + v * c;
}

function corners([x1, y1, z1], [x2, y2, z2], side) {
  switch (side) {
    case 0: return [[x1, y1, z2], [x1, y1, z1], [x2, y1, z1], [x2, y1, z2]];
    case 1: return [[x1, y2, z1], [x1, y2, z2], [x2, y2, z2], [x2, y2, z1]];
    case 2: return [[x2, y2, z1], [x2, y1, z1], [x1, y1, z1], [x1, y2, z1]];
    case 3: return [[x1, y2, z2], [x1, y1, z2], [x2, y1, z2], [x2, y2, z2]];
    case 4: return [[x1, y2, z1], [x1, y1, z1], [x1, y1, z2], [x1, y2, z2]];
    default: return [[x2, y2, z2], [x2, y1, z2], [x2, y1, z1], [x2, y2, z1]];
  }
}
const flatUv = (p, side) => side === 0 ? [p[0], 16 - p[2]] : side === 1 ? [p[0], p[2]] : side === 2 ? [16 - p[0], 16 - p[1]]
  : side === 3 ? [p[0], 16 - p[1]] : side === 4 ? [p[2], 16 - p[1]] : [16 - p[2], 16 - p[1]];

function normal(q) {
  const a = q[0], b = q[1], c = q[2];
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - b[0], c[1] - b[1], c[2] - b[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
}
const sideOf = n => SIDES.findIndex(s => s[0] * n[0] + s[1] * n[1] + s[2] * n[2] > 0.99);
const shadeOf = n => n[0] * n[0] * 0.6 + n[2] * n[2] * 0.8 + n[1] * n[1] * (n[1] > 0 ? 1 : 0.5);

function finish(quads, points, uv, layer, extra) {
  const n = normal(points);
  quads.push({ p: points, uv, layer, side: sideOf(n), shade: extra.shade === false ? 1 : shadeOf(n), cull: extra.cull ?? -1, tint: extra.tint ?? -1, glow: extra.glow || 0 });
}

function addModel(quads, [id, rx, ry, lock, rz]) {
  for (const [from, to, turn, shade, glow, faces] of data.models[id]) for (const key in faces) {
    const side = +key, [layer, cull, tint, given, spin] = faces[key];
    const p = corners(from, to, side).map(c => [...c]);
    const flat = p.map(c => flatUv(c, side));
    let uv;
    if (given) {
      const [u1, v1, u2, v2] = given;
      uv = [[u1, v1], [u1, v2], [u2, v2], [u2, v1]];
    } else uv = flat;
    if (spin) uv = uv.map((_, i) => uv[(i + spin / 90) % 4]);
    if (turn) {
      const [o, axis, angle, rescale] = turn;
      for (const c of p) {
        if (axis >= 0) {
          rotate(c, axis, angle, o);
          if (rescale) {
            const k = 1 / Math.cos(Math.abs(angle) * Math.PI / 180);
            for (let i = 0; i < 3; i++) if (i !== axis) c[i] = o[i] + (c[i] - o[i]) * k;
          }
        } else for (let i = 0; i < 3; i++) rotate(c, i, angle[i], o);
      }
    }
    let open = cull < 0 ? null : [...SIDES[cull]];
    for (const [axis, by] of [[2, rz], [0, rx], [1, ry]]) if (by) {
      for (const c of p) rotate(c, axis, -by, [8, 8, 8]);
      if (open) rotate(open, axis, -by, [0, 0, 0]);
    }
    if (lock && (rx || ry) && !turn) {
      const now = sideOf(normal(p));
      if (now >= 0) uv = p.map(c => flatUv(c, now));
    }
    finish(quads, p, uv, layer, { shade: !!shade, cull: open ? sideOf(open) : -1, tint, glow });
  }
}

function addSpecial(quads, name, turn, tint, move) {
  for (const q of data.special[name] || []) {
    const p = q.slice(0, 4).map(c => c.slice(0, 3));
    for (const c of p) {
      if (turn) rotate(c, 1, -turn, [8, 0, 8]);
      if (move) for (let i = 0; i < 3; i++) c[i] += move[i];
    }
    let points = p, uv = q.slice(0, 4).map(c => [c[3] * 16, c[4] * 16]);
    // Shapes from the game's code may wind either way: make them face away from their middle later, both sides shown.
    finish(quads, points, uv, q[4], { tint });
    finish(quads, [...points].reverse(), [...uv].reverse(), q[4], { tint });
  }
}

function special(block, props) {
  const quads = [], plain = block.replace(/^waxed_/, '');
  if (plain.endsWith('chest')) {
    addSpecial(quads, plain + (props.type && props.type !== 'single' ? '_' + props.type : ''), TURN[props.facing] || 0);
  } else if (/_(head|skull)$/.test(plain)) {
    if (plain.includes('_wall_')) {
      const t = TURN[props.facing] || 0, r = t * Math.PI / 180;
      addSpecial(quads, plain.replace('_wall', ''), t + 180, -1, [Math.sin(r) * 4, 4, -Math.cos(r) * 4]);
    } else addSpecial(quads, plain, (props.rotation || 0) * 22.5);
  } else if (plain.endsWith('shulker_box')) {
    addSpecial(quads, plain, 0);
    const f = props.facing;
    if (f && f !== 'up') for (const q of quads) {
      for (const c of q.p) f === 'down' ? rotate(c, 0, 180, [8, 8, 8]) : (rotate(c, 0, 90, [8, 8, 8]), rotate(c, 1, -TURN[f], [8, 8, 8]));
      q.shade = shadeOf(normal(q.p));
    }
  } else if (plain.endsWith('_banner')) {
    const wall = plain.includes('_wall_'), dye = hex(DYES[plain.replace(/_(wall_)?banner$/, '')] || 'ffffff');
    const t = wall ? TURN[props.facing] || 0 : (props.rotation || 0) * 22.5, r = t * Math.PI / 180;
    const move = wall ? [Math.sin(r) * 7, -7.7, -Math.cos(r) * 7] : null;
    addSpecial(quads, wall ? 'wall_banner_pole' : 'banner_pole', t, -1, move);
    addSpecial(quads, wall ? 'wall_banner_flag' : 'banner_flag', t, dye, move);
  } else if (plain === 'decorated_pot') box(quads, [1, 0, 1], [15, 16, 15], data.named.terracotta);
  else if (plain === 'end_portal') box(quads, [0, 6, 0], [16, 12, 16], data.named.end_portal, 15);
  else if (plain === 'end_gateway') box(quads, [0, 0, 0], [16, 16, 16], data.named.end_portal, 15);
  else if (plain === 'conduit') box(quads, [5, 5, 5], [11, 11, 11], data.named.terracotta);
  return quads;
}

function box(quads, from, to, layer, glow) {
  for (let s = 0; s < 6; s++) {
    const p = corners(from, to, s);
    finish(quads, p, p.map(c => flatUv(c, s)), layer, { glow, shade: !glow });
  }
}

const fits = (props, when) => Object.entries(when).every(([k, v]) => {
  if (k === 'OR') return v.some(w => fits(props, w));
  if (k === 'AND') return v.every(w => fits(props, w));
  const not = String(v).startsWith('!');
  return String(v).replace(/^!/, '').split('|').includes(String(props[k])) !== not;
});

const GRASS = new Set(['grass_block', 'short_grass', 'tall_grass', 'fern', 'large_fern', 'potted_fern', 'bush', 'sugar_cane', 'pink_petals', 'wildflowers']);
const FOLIAGE = new Set(['oak_leaves', 'jungle_leaves', 'acacia_leaves', 'dark_oak_leaves', 'mangrove_leaves', 'vine']);
const FIXED = { spruce_leaves: '619961', birch_leaves: '80a755', lily_pad: '208030', attached_melon_stem: 'e0c71c', attached_pumpkin_stem: 'e0c71c' };

/** Everything about one block state: its faces, colour source and what it hides. */
function bake(name) {
  let b = baked.get(name);
  if (b) return b;
  const open = name.indexOf('['), block = open < 0 ? name : name.slice(0, open), props = {};
  if (open > 0) for (const pair of name.slice(open + 1, -1).split(',')) {
    const [k, v] = pair.split('=');
    props[k] = v;
  }
  let quads = [];
  const state = data.states[block];
  if (state?.v) {
    for (const key in state.v) {
      if (key && !key.split(',').every(pair => { const [k, v] = pair.split('='); return props[k] === v; })) continue;
      addModel(quads, state.v[key]);
      break;
    }
  } else if (state?.m) for (const [when, model] of state.m) if (!when || fits(props, when)) addModel(quads, model);
  if (!quads.length) quads = special(block, props);
  if (!quads.length && !state) box(quads, [0, 0, 0], [16, 16, 16], 0);   // a block this map doesn't know
  let tint = null, source = null;
  if (GRASS.has(block)) source = 0;
  else if (FOLIAGE.has(block)) source = 1;
  else if (block === 'leaf_litter') source = 2;
  else if (block.endsWith('cauldron')) source = 3;
  else if (FIXED[block]) tint = hex(FIXED[block]);
  else if (block === 'redstone_wire') {
    const f = (props.power || 0) / 15;
    tint = [f * 0.6 + (f > 0 ? 0.4 : 0.3), Math.max(0, f * f * 0.7 - 0.5), Math.max(0, f * f * 0.6 - 0.7)].map(n => n * 255);
  } else if (/^(melon|pumpkin)_stem$/.test(block)) tint = [props.age * 32, 255 - props.age * 8, props.age * 4];
  const leaves = block.endsWith('_leaves');
  const full = quads.length >= 6 && [0, 1, 2, 3, 4, 5].every(s => quads.some(q => q.side === s && q.cull === s && !seeThrough[q.layer] && q.p.every(c => c.every(n => n < 0.01 || n > 15.99))));
  baked.set(name, b = { quads, tint, source, leaves, solid: full || leaves, block });
  return b;
}

function tintOf(b, biome) {
  if (b.source !== null) return biomeOf(biome)[b.source];
  return b.tint || WHITE;
}
const biomeColours = new Map();
function biomeOf(name) {
  let c = biomeColours.get(name);
  if (!c) biomeColours.set(name, c = (data.biomes[name] || data.biomes.plains).map(hex));
  return c;
}

/** The colour of a block from far above. */
const far = new Map();
function farColour(name, biome) {
  const key = `${name}|${biome}`;
  let c = far.get(key);
  if (c) return c;
  if (name === '~lava') c = [207, 92, 20];
  else if (name === '~water') c = [70, 74, 78];
  else {
    const b = bake(name), sum = [0, 0, 0];
    let n = 0;
    const tops = b.quads.filter(q => q.side === 1), list = tops.length ? tops : b.quads;
    for (const q of list) {
      const a = average[q.layer], t = Array.isArray(q.tint) ? q.tint : q.tint >= 0 ? tintOf(b, biome) : WHITE;
      for (let i = 0; i < 3; i++) sum[i] += a[i] * t[i] / 255;
      n++;
    }
    c = n ? sum.map(v => v / n * (b.leaves ? 0.82 : 1)) : [120, 120, 120];
  }
  far.set(key, c);
  return c;
}

// ---------- reading what the server sends ----------
class Reader {
  constructor(buffer) { this.b = new Uint8Array(buffer); this.v = new DataView(buffer); this.i = 0; }
  varint() {
    let n = 0, s = 0, b;
    do { b = this.b[this.i++]; n |= (b & 127) << s; s += 7; } while (b > 127);
    return n;
  }
  texts() {
    const out = [], text = new TextDecoder();
    for (let n = this.varint(); n > 0; n--) {
      const l = this.varint();
      out.push(text.decode(this.b.subarray(this.i, this.i += l)));
    }
    return out;
  }
  take(n) { return this.b.subarray(this.i, this.i += n); }
}

/** Always asks whether it is still the same: Cloudflare tells browsers to keep these files for hours, whatever the server says. */
async function get(url, known) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`the server said ${r.status}`);
  const tag = r.headers.get('ETag') || r.headers.get('X-As-Of');
  if (known && tag === known) { r.body.cancel(); return { same: true }; }
  const buffer = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  buffer.asOf = +r.headers.get('X-As-Of') || 0;   // the server's time when it looked at these blocks
  buffer.tag = tag;
  return buffer;
}

// ---------- a close-up piece ----------
class Mesh {
  constructor(quads) { this.grow(quads); this.n = 0; }
  grow(quads) {
    const old = this.i16, bytes = new ArrayBuffer(quads * 64);
    this.i16 = new Int16Array(bytes); this.u8 = new Uint8Array(bytes); this.max = quads;
    if (old) this.i16.set(old);
  }
  quad(x, y, z, q, light, shades, colour, flags) {
    if (this.n === this.max) this.grow(this.max * 2);
    // Split along the brighter corners, so shadows in corners stay round.
    const from = shades[0] + shades[2] < shades[1] + shades[3] ? 1 : 0;
    for (let k = 0; k < 4; k++) {
      const c = (k + from) & 3, w = (this.n * 4 + k) * 8, b = w * 2, p = q.p[c];
      this.i16[w] = Math.round((x + p[0] / 16) * 64);
      this.i16[w + 1] = Math.round((y + p[1] / 16) * 64);
      this.i16[w + 2] = Math.round((z + p[2] / 16) * 64);
      this.i16[w + 3] = q.layer;
      this.u8[b + 8] = Math.max(0, Math.min(128, Math.round(q.uv[c][0] * 8)));
      this.u8[b + 9] = Math.max(0, Math.min(128, Math.round(q.uv[c][1] * 8)));
      this.u8[b + 10] = light;
      this.u8[b + 11] = Math.round(shades[c] * 255);
      this.u8[b + 12] = colour[0]; this.u8[b + 13] = colour[1]; this.u8[b + 14] = colour[2]; this.u8[b + 15] = flags;
    }
    this.n++;
  }
  done() { return this.i16.buffer.slice(0, this.n * 64); }
}

/** The two directions along a face, to look for neighbours that shade its corners. */
const ALONG = [[0, 2], [0, 2], [0, 1], [0, 1], [2, 1], [2, 1]];

/** changes: blocks that changed since, cell -> { lines: [[name, open sides, own light, light of each open side ...] ...] } */
function near(buffer, changes) {
  const r = new Reader(buffer);
  r.i = 1;
  const names = r.texts(), biomeNames = r.texts(), biomes = r.take(4096);
  const blocks = names.map(n => n[0] === '~' ? { fluid: n.slice(0, 6) === '~water' ? 1 : 2, level: +n.at(-1) } : bake(n));
  const counts = new Uint16Array(4096);
  let total = 0;
  for (let i = 0; i < 4096; i++) total += counts[i] = r.varint();
  const ys = new Int16Array(total), ids = new Uint16Array(total);
  let low = 9999, high = -9999;
  for (let c = 0, i = 0; c < 4096; c++) for (let n = counts[c], y = 1000; n > 0; n--) {
    y -= r.varint();
    ys[i++] = y;
    if (y < low) low = y;
    if (y > high) high = y;
  }
  for (let i = 0; i < total; i++) ids[i] = r.varint();
  const masks = r.take(total), lights = r.b.subarray(r.i);
  const key = (c, y) => (y + 512) * 4096 + c, fresh = [];
  if (changes) for (const [k, { lines }] of changes) for (const line of lines) {
    const y = Math.floor(k / 4096) - 512, n = line[0];
    fresh.push([k % 4096, y, n[0] === '~' ? { fluid: n.slice(0, 6) === '~water' ? 1 : 2, level: +n.at(-1) } : bake(n), line]);
    low = Math.min(low, y); high = Math.max(high, y);
  }
  // Which cells hold a full block, with an empty edge all around
  const W = 66, H = high - low + 3, solid = new Uint8Array(W * W * H), at = (x, y, z) => ((y - low + 1) * W + z + 1) * W + x + 1;
  for (let c = 0, i = 0; c < 4096; c++) for (let n = counts[c]; n > 0; n--, i++) if (blocks[ids[i]].solid && !changes?.has(key(c, ys[i]))) solid[at(c & 63, ys[i], c >> 6)] = 1;
  for (const [c, y, b] of fresh) if (b.solid) solid[at(c & 63, y, c >> 6)] = 1;

  const opaque = new Mesh(Math.max(256, total * 2)), clear = new Mesh(256);
  const flatShade = [1, 1, 1, 1], shades = [1, 1, 1, 1], light = new Uint8Array(6);
  const water = data.named.water_still, lava = data.named.lava_still;
  const step = [1, W * W, W];
  for (let c = 0, i = 0, l = 0; c < 4096; c++) for (let n = counts[c]; n > 0; n--, i++) {
    const mask = masks[i], own = mask & 64 ? lights[l++] : -1;
    for (let d = 0; d < 6; d++) if (mask & 1 << d) light[d] = lights[l++];
    if (!changes?.has(key(c, ys[i]))) cell(c, ys[i], blocks[ids[i]], mask, own);
  }
  for (const [c, y, b, [, mask, own, ...rest]] of fresh) {
    for (let d = 0, l = 0; d < 6; d++) if (mask & 1 << d) light[d] = rest[l++];
    cell(c, y, b, mask, own);
  }
  function cell(c, y, b, mask, self) {
    const x = c & 63, z = c >> 6;
    if (self < 0) {
      self = 0;
      for (let d = 0; d < 6; d++) if (mask & 1 << d && (light[d] >> 4) + (light[d] & 15) > (self >> 4) + (self & 15)) self = light[d];
    }
    const biome = biomeNames[biomes[c]];
    if (b.fluid) {
      const top = b.level === 9 ? 16 : b.level * 16 / 9, tint = b.fluid === 1 ? biomeOf(biome)[3] : WHITE;
      for (let d = 0; d < 6; d++) if (mask & 1 << d) {
        const p = corners([0, 0, 0], [16, top, 16], d), q = { p, uv: p.map(v => flatUv(v, d)), layer: b.fluid === 1 ? water : lava };
        flatShade.fill(shadeOf(SIDES[d]));
        (b.fluid === 1 ? clear : opaque).quad(x, y, z, q, b.fluid === 1 ? light[d] : 255, flatShade, tint, b.fluid === 1 ? 2 : 0);
      }
      return;
    }
    const here = at(x, y, z), tint = tintOf(b, biome);
    for (const q of b.quads) {
      if (q.cull >= 0 && !(mask & 1 << q.cull)) continue;
      const colour = Array.isArray(q.tint) ? q.tint : q.tint >= 0 ? tint : WHITE;
      let lit = q.cull >= 0 ? light[q.cull] : self;
      if (q.glow) lit = lit & 240 | Math.max(lit & 15, q.glow);
      let s = flatShade;
      if (b.solid && q.cull >= 0 && q.side === q.cull) {
        const d = q.side, n = SIDES[d], out = here + n[0] + n[1] * step[1] + n[2] * W, [u, v] = ALONG[d];
        s = shades;
        for (let k = 0; k < 4; k++) {
          const a = q.p[k][u] > 8 ? step[u] : -step[u], e = q.p[k][v] > 8 ? step[v] : -step[v];
          const A = solid[out + a], E = solid[out + e], dark = A && E ? 3 : A + E + solid[out + a + e];
          shades[k] = q.shade * (1 - dark * 0.17);
        }
      } else flatShade.fill(q.shade);
      (soft[q.layer] && !b.leaves ? clear : opaque).quad(x, y, z, q, lit, s, colour, b.leaves ? 1 : 0);
    }
  }
  const a = opaque.done(), t = clear.done();
  return [{ opaque: a, clear: t, low, high: high + 1, blocks: total }, [a, t]];
}

// ---------- a far-away piece ----------
const NOTHING = -32768;
function region(buffer) {
  const r = new Reader(buffer);
  r.i = 1;
  const names = r.texts(), biomeNames = r.texts();
  r.i += 4096;
  const S = 256, N = S * S;
  const heights = new Int16Array(buffer.slice(r.i, r.i += N * 2)), depths = r.take(N), ids = new Uint16Array(buffer.slice(r.i, r.i += N * 2)), biomes = r.take(N);
  const pixels = new Uint8Array(N * 4);
  for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
    const i = z * S + x, h = heights[i];
    if (h === NOTHING) continue;
    let [red, green, blue] = farColour(names[ids[i]], biomeNames[biomes[i]]);
    const depth = depths[i];
    if (depth) {
      const w = biomeOf(biomeNames[biomes[i]])[3], k = Math.min(0.93, 0.6 + depth * 0.025), dim = Math.max(0.55, 1 - depth * 0.018);
      red += (w[0] * 0.72 * dim - red) * k; green += (w[1] * 0.72 * dim - green) * k; blue += (w[2] * 0.78 * dim - blue) * k;
    } else {
      // Sun from the north-west, as on a printed map
      const up = z && heights[i - S] !== NOTHING ? heights[i - S] : h, left = x && heights[i - 1] !== NOTHING ? heights[i - 1] : h;
      const k = Math.max(0.72, Math.min(1.16, 1 + (h * 2 - up - left) * 0.045));
      red *= k; green *= k; blue *= k;
    }
    pixels[i * 4] = Math.min(255, red); pixels[i * 4 + 1] = Math.min(255, green); pixels[i * 4 + 2] = Math.min(255, blue); pixels[i * 4 + 3] = 255;
  }
  // Ground every 4 blocks. Trees would become spikes, so each point is the middle one of its neighbours.
  const G = 129, points = new Int16Array(G * G * 2 * 2), index = [];
  const sample = (x, z) => heights[Math.min(S - 1, z) * S + Math.min(S - 1, x)];
  const ground = new Int16Array(G * G);
  for (let z = 0; z < G; z++) for (let x = 0; x < G; x++) {
    const list = [sample(x * 2, z * 2), sample(x * 2 + 1, z * 2), sample(x * 2, z * 2 + 1), sample(x * 2 + 1, z * 2 + 1)].filter(h => h !== NOTHING).sort((a, b) => a - b);
    const h = list.length ? list[list.length >> 1] : NOTHING, i = z * G + x;
    ground[i] = h;
    points[i * 4] = x * 4; points[i * 4 + 1] = h; points[i * 4 + 2] = z * 4; points[i * 4 + 3] = 0;
  }
  let low = 9999, high = -9999;
  for (let z = 0; z < G - 1; z++) for (let x = 0; x < G - 1; x++) {
    const a = z * G + x, b = a + 1, c = a + G, d = c + 1;
    if (ground[a] === NOTHING || ground[b] === NOTHING || ground[c] === NOTHING || ground[d] === NOTHING) continue;
    index.push(a, c, d, a, d, b);
    low = Math.min(low, ground[a]); high = Math.max(high, ground[a]);
  }
  const triangles = new Uint16Array(index);
  return [{ pixels: pixels.buffer, points: points.buffer, triangles: triangles.buffer, heights: heights.buffer, low, high }, [pixels.buffer, points.buffer, triangles.buffer, heights.buffer]];
}

// ---------- pieces that change while someone looks ----------
const kept = new Map();   // name of a piece -> what came from the server, and the blocks that changed since

function piece(name) {
  let p = kept.get(name);
  if (!p) kept.set(name, p = { buffer: null, changes: new Map(), took: 0, next: 0, timer: 0 });
  return p;
}

/** Draws a piece again with its changed blocks. A machine that never stops gets its turn, not every moment. */
function redraw(name, p) {
  if (p.timer || !p.buffer) return;
  p.timer = setTimeout(() => {
    p.timer = 0;
    if (kept.get(name) !== p) return;
    const began = performance.now(), [out, move] = near(p.buffer, p.changes);
    p.took = performance.now() - began;
    p.next = began + p.took * 4;
    postMessage({ piece: name, ...out }, move);
  }, Math.max(0, p.next - performance.now()));
}

/** An item to hold: its block model in three dimensions. Each corner: x y z, u v layer, colour number. */
function item({ name, look }) {
  const quads = [];
  if (look.m !== undefined) addModel(quads, [look.m, 0, 0, 0, 0]);
  else if (look.s === 'shield' || look.s === 'trident') addSpecial(quads, look.s, 0);
  else quads.push(...special(name, { rotation: 8 }));
  const out = [];
  for (const q of quads) for (let i = 0; i < 4; i++)
    out.push(...q.p[i], q.uv[i][0] / 16, q.uv[i][1] / 16, q.layer, Array.isArray(q.tint) ? 1 : Math.min(3, q.tint + 1));
  const dyed = quads.find(q => Array.isArray(q.tint));
  const a = new Float32Array(out);
  return [{ mesh: a.buffer, dye: dyed?.tint }, [a.buffer]];
}

onmessage = async ({ data: m }) => {
  if (m.kind === 'setup') {
    ({ data, average, seeThrough, soft } = m);
    return;
  }
  if (m.kind === 'forget') {
    if (m.piece) kept.delete(m.piece); else kept.clear();
    return;
  }
  if (m.kind === 'change') {   // [[cell, lines], ...] at the server's time m.at
    const p = piece(m.piece);
    for (const [cell, lines] of m.cells) p.changes.set(cell, { at: m.at, lines });
    redraw(m.piece, p);
    return;
  }
  try {
    if (m.kind === 'item') {
      const [out, move] = item(m);
      return postMessage({ id: m.id, ...out }, move);
    }
    const buffer = await get(m.url, m.tag);
    if (!buffer) return postMessage({ id: m.id, nothing: true });
    if (buffer.same) return postMessage({ id: m.id, same: true });
    let result;
    if (m.kind === 'near') {
      const p = piece(m.piece);
      p.buffer = buffer;
      for (const [cell, c] of p.changes) if (c.at <= buffer.asOf) p.changes.delete(cell);
      result = near(buffer, p.changes);
    } else result = region(buffer);
    postMessage({ id: m.id, tag: buffer.tag, ...result[0] }, result[1]);
  } catch (e) {
    postMessage({ id: m.id, error: String(e?.message || e) });
  }
};
