// What players and mobs wear, hold and do on the live world map: armour, elytra, trims, items in both hands,
// and the poses that go with them. The numbers follow the game's own models.
const RAD = Math.PI / 180;
export const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
export const DOES = { sneak: 1, swing: 2, swingOff: 4, hurt: 8, use: 16, useOff: 32, swim: 64, glide: 128, ride: 256, angry: 512, dead: 1024, spin: 2048, sleep: 4096 };
const hex = s => [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16));
export const rgb = n => [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => v / 255);

// ---------- worn ----------
const PIECES = { feet: 'boots', legs: 'leggings', chest: 'chestplate', head: 'helmet' };
const COVERS = { horse: ['horse_armor', 'horse_body'], zombie_horse: ['undead_horse_armor', 'horse_body'], skeleton_horse: ['undead_horse_armor', 'horse_body'], wolf: ['wolf_armor', 'wolf_body'],
  nautilus: ['nautilus_armor', 'nautilus_body'], zombie_nautilus: ['nautilus_armor', 'nautilus_body'], llama: ['llama#decor', 'llama_body'], trader_llama: ['llama#decor', 'llama_body'],
  happy_ghast: ['happy_ghast_harness', 'happy_ghast_body'] };

/** The parts to draw over a body: [{ shape, picture, tint, shine, trim }]. base: the shape of the body itself. */
export function worn(m, base, data) {
  const gear = gearOf(m), parts = [];
  if (!gear || !data.equipment) return parts;
  const baby = !!m.more?.baby;
  const add = (shape, body, item, scale) => {
    const layers = data.equipment[item.a]?.[body];
    if (!data.shapes[shape] || !layers) return false;
    for (const [picture, dyed, plain] of layers) {
      const colour = dyed ? item.d ?? plain : 0xffffff;
      if (colour < 0) continue;
      parts.push({ shape, picture: `equipment/${body}/${picture}`, tint: rgb(colour), shine: !!item.g, scale });
    }
    return true;
  };
  for (const slot in PIECES) {
    const item = gear[slot];
    if (!item?.a) continue;
    if (item.a === 'elytra') {
      add(`elytra${baby ? '_baby' : ''}${m.flags & DOES.glide ? '#spread' : ''}`, 'wings', item);
      continue;
    }
    const body = baby ? 'humanoid_baby' : slot === 'legs' ? 'humanoid_leggings' : 'humanoid', shape = `${base}#${PIECES[slot]}`;
    if (!add(shape, body, item) || !item.t || baby) continue;
    const [pattern, material] = item.t.split('/'), own = item.a === material || (item.a === 'gold' && material === 'gold');
    const colours = data.trims[own && data.trims[material + '_darker'] ? material + '_darker' : material], picture = `trims/entity/${body}/${pattern}`;
    if (colours && data.textures[picture]) parts.push({ shape, picture, trim: colours, scale: 1.001, shine: !!item.g });
  }
  const cover = COVERS[m.type];
  if (gear.body?.a && cover) add(baby && data.shapes[cover[0] + '_baby'] ? cover[0] + '_baby' : m.type === 'happy_ghast' && baby ? 'happy_ghast_baby_harness' : cover[0], cover[1], gear.body);
  if (gear.saddle?.a) add(`${m.type}#saddle`, `${m.type}_saddle`, gear.saddle);
  return parts;
}
export const gearOf = m => m.player ? m.player.gear : m.more?.gear;

/** The grey picture of a trim in the colours of its metal. */
export function trimPicture(sheet, [x, y, w, h], colours) {
  const c = new OffscreenCanvas(w, h), pen = c.getContext('2d', { willReadFrequently: true });
  pen.drawImage(sheet, x, y, w, h, 0, 0, w, h);
  const image = pen.getImageData(0, 0, w, h), d = image.data, list = colours.map(hex);
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) [d[i], d[i + 1], d[i + 2]] = list[clamp(Math.round((224 - d[i]) / 32), 0, 7)];
  pen.putImageData(image, 0, 0);
  return c;
}

// ---------- poses ----------
const ZOMBIES = new Set(['zombie', 'husk', 'drowned', 'zombie_villager', 'zombified_piglin', 'frostbite', 'giant']);
const BOWS = /^(bow|crossbow)$/;

/** How arms, legs and the whole body are turned right now. w: where it is, from WorldView.where */
export function poseOf(m, w, now) {
  const f = m.flags || 0, gear = gearOf(m) || {}, left = !!(m.player || m.more)?.left, step = Math.sin(w.walk * 1.6) * 0.75 * w.moving;
  const p = { legs: step, right: step, left: -step, rightTurn: 0, leftTurn: 0, sneak: f & DOES.sneak ? 1 : 0, lean: 0, up: 0, ahead: 0, look: w.look * RAD, turn: 0 };
  const main = left ? 'left' : 'right', off = left ? 'right' : 'left', side = left ? -1 : 1;
  if (!m.arms) return p;
  const breath = Math.cos(now * 0.0018 + m.id) * 0.03;
  // Hanging, a little lifted with something in the hand
  for (const [slot, arm] of [['main', main], ['off', off]]) if (gear[slot]) p[arm] = p[arm] * 0.5 - 0.31;
  p.right += breath; p.left -= breath;
  if (f & DOES.ride) {
    p.legs = 0; p.ride = 1;
    p.right -= 0.63; p.left -= 0.63;
  }
  if (p.sneak) { p.right += 0.4; p.left += 0.4; }
  const using = f & DOES.use ? 'main' : f & DOES.useOff ? 'off' : null, item = using && gear[using]?.i, arm = using === 'off' ? off : main, hand = arm === 'left' ? -1 : 1;
  const armed = gear.main?.i;
  if (item === 'shield') { p[arm] = p[arm] * 0.5 - 0.94; p[arm + 'Turn'] = -hand * 0.52; }
  else if ((item && BOWS.test(item)) || (f & DOES.angry && BOWS.test(armed || ''))) {
    const turn = clamp(w.head, -75, 75) * RAD;
    p[main] = p[off] = -1.571 + p.look;
    p[main + 'Turn'] = -0.1 * side + turn; p[off + 'Turn'] = 0.5 * side + turn;
  } else if (item === 'trident' || /_spear$/.test(item || '')) p[arm] = p[arm] * 0.5 - 3.14;
  else if (item === 'spyglass') p[arm] = clamp(p.look - 1.92, -2.4, 3.3);
  else if (item === 'goat_horn') { p[arm] = clamp(p.look, -1.2, 1.2) - 1.48; p[arm + 'Turn'] = -hand * 0.52; }
  else if (item === 'brush') p[arm] = p[arm] * 0.5 - 0.63;
  else if (item) { p[arm] = -1.35 + Math.sin(now * 0.03) * 0.12; p[arm + 'Turn'] = -hand * 0.5; }   // eating and drinking
  else if (ZOMBIES.has(m.type) && !m.more?.baby || m.type === 'zombie' ) {
    const lift = f & DOES.angry ? -2.09 : -1.4;
    p.right = lift + breath; p.left = lift - breath;
  }
  // A hit or a dig: six ticks, again and again for as long as the server says so
  const hitting = f & (DOES.swing | DOES.swingOff);
  if (hitting && !m.hitAt) m.hitAt = now;
  if (m.hitAt) {
    const t = (now - m.hitAt) / 300;
    if (t >= 1 && !hitting) m.hitAt = 0;
    else {
      const k = t % 1, a = (f & DOES.swingOff || m.hitOff) ? off : main, s = a === 'left' ? -1 : 1, e = 1 - (1 - k) ** 4;
      m.hitOff = a === off;
      p.turn = Math.sin(Math.sqrt(k) * Math.PI * 2) * 0.2 * s;
      p[a] -= Math.sin(e * Math.PI) * 1.2 - Math.sin(k * Math.PI) * (p.look - 0.7) * 0.75;
      p[a + 'Turn'] += p.turn * 2;
    }
  }
  if (f & DOES.swim) {
    const t = now / 1300 * Math.PI * 2, stroke = w.moving ? (1 - Math.cos(t)) / 2 : 0.15;
    p.lean = 90 * RAD + clamp(p.look, -0.9, 0.9) * 0.6; p.ahead = -0.95; p.up = 0.3;
    p.right = p.left = -3.05 + stroke * 1.9;
    p.rightTurn = stroke * 0.95; p.leftTurn = -p.rightTurn;
    p.legs = Math.sin(now * 0.012) * 0.3 * (w.moving ? 1 : 0.4);
    p.sneak = 0; p.look = -0.75;
  } else if (f & DOES.glide) {
    p.lean = 90 * RAD + p.look; p.up = 0.25; p.legs *= 0.1; p.sneak = 0; p.look = -0.75; p.right = p.left = 0.05;
  } else if (f & DOES.spin) {
    p.lean = 90 * RAD + p.look; p.up = 0.4; p.right = p.left = -3.1; p.spin = now * 0.02;
  } else if (f & DOES.sleep) {
    p.lean = -90 * RAD; p.ahead = 1.5; p.up = 0.15; p.legs = p.right = p.left = 0; p.look = 0; p.sneak = 0;
  }
  return p;
}

// ---------- matrices, column by column like WebGL ----------
export const still = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function times(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}
export const move = (m, x, y, z) => { const t = still(); t[12] = x; t[13] = y; t[14] = z; return times(m, t); };
export const size = (m, x, y = x, z = x) => { const t = still(); t[0] = x; t[5] = y; t[10] = z; return times(m, t); };
export function spin(m, axis, a) {
  if (!a) return m;
  const t = still(), c = Math.cos(a), s = Math.sin(a), i = (axis + 1) % 3, j = (axis + 2) % 3;
  t[i * 4 + i] = c; t[i * 4 + j] = s; t[j * 4 + i] = -s; t[j * 4 + j] = c;
  return times(m, t);
}

export function displayed(m, d, mirrored) {
  if (!d) return m;
  const s = mirrored ? -1 : 1;
  m = move(m, d[3] / 16 * s, d[4] / 16, d[5] / 16);
  m = spin(spin(spin(m, 0, d[0] * RAD), 1, d[1] * RAD * s), 2, d[2] * RAD * s);
  return size(m, d[6], d[7], d[8]);
}

/** The same turns as the mob shader, up to a joint. at: where it stands from the camera */
function joint(at, scale, body, p, joint, x, y, headTurn) {
  let m = spin(move(still(), ...at), 1, -body - (p.spin || 0));
  m = size(m, scale);
  if (p.lean) m = spin(move(m, 0, p.up, p.ahead), 0, p.lean);
  if (p.sneak) m = move(m, 0, -(headTurn === undefined ? 0.2 : 0.2625), 0);
  m = move(m, joint[0] / 16, 1.501 - joint[1] / 16, -joint[2] / 16);
  m = spin(spin(m, 1, -y), 0, x);
  return size(m, 1, -1, -1);   // the game's models hang upside down
}

export function inHand(at, scale, body, p, joints, isLeft, display, slim) {
  const j = joints[isLeft ? 1 : 0], s = isLeft ? -1 : 1;
  if (!j) return null;
  let m = joint(at, scale, body, p, j, isLeft ? p.left : p.right, isLeft ? p.leftTurn : p.rightTurn);
  if (slim) m = move(m, s * 0.5 / 16, 0, 0);
  m = move(spin(spin(m, 0, -Math.PI / 2), 1, Math.PI), s / 16, 0.125, -0.625);
  m = displayed(m, isLeft && display[1] || display[0], isLeft);
  return size(move(m, -0.5, -0.5, -0.5), 1 / 16);
}

export function onHead(at, scale, body, p, joints, headTurn, display, skull) {
  if (!joints[2]) return null;
  let m = joint(at, scale, body, p, joints[2], p.look, headTurn, headTurn);
  if (skull) m = move(size(m, 1.1875, -1.1875, -1.1875), -0.5, 0, -0.5);
  else m = move(displayed(size(spin(move(m, 0, -0.25, 0), 1, Math.PI), 0.625, -0.625, -0.625), display[2]), -0.5, -0.5, -0.5);
  return size(m, 1 / 16);
}

export function onGround(at, display, turn, bob) {
  const d = display[3];
  let m = spin(move(still(), at[0], at[1] + bob + 0.25 * (d ? d[7] : 1), at[2]), 1, turn);
  return size(move(displayed(m, d), -0.5, -0.5, -0.5), 1 / 16);
}

export const asBlock = (at, k = 1) => size(move(size(move(still(), at[0], at[1] + k / 2, at[2]), k), -0.5, -0.5, -0.5), 1 / 16);

// ---------- flat items get a thickness, like in the game ----------
/** pixels: RGBA of all pictures under each other, 16 wide. Each corner: x y z, u v layer, colour number */
export function thick(layers, pixels) {
  const out = [];
  layers.forEach((layer, n) => {
    const solid = (x, y) => x >= 0 && y >= 0 && x < 16 && y < 16 && pixels[(layer * 256 + y * 16 + x) * 4 + 3] > 25;
    const near = 7.5 - n * 0.01, far = 8.5 + n * 0.01;
    const quad = (...c) => { for (const [x, y, z, u, v] of c) out.push(x, y, z, u / 16, v / 16, layer, n + 1); };
    quad([0, 16, far, 0, 0], [0, 0, far, 0, 16], [16, 0, far, 16, 16], [16, 16, far, 16, 0]);
    quad([16, 16, near, 16, 0], [16, 0, near, 16, 16], [0, 0, near, 0, 16], [0, 16, near, 0, 0]);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (!solid(x, y)) continue;
      const u = x + 0.5, v = y + 0.5, a = 16 - y, b = 15 - y, all = pts => quad(...pts.map(p => [...p, u, v]));
      if (!solid(x, y - 1)) all([[x, a, near], [x, a, far], [x + 1, a, far], [x + 1, a, near]]);
      if (!solid(x, y + 1)) all([[x, b, far], [x, b, near], [x + 1, b, near], [x + 1, b, far]]);
      if (!solid(x - 1, y)) all([[x, a, near], [x, b, near], [x, b, far], [x, a, far]]);
      if (!solid(x + 1, y)) all([[x + 1, a, far], [x + 1, b, far], [x + 1, b, near], [x + 1, a, near]]);
    }
  });
  return new Float32Array(out);
}
