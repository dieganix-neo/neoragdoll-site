// Looking through a player's eyes on the live world map, or over their shoulder: where the camera is between two
// looks of the server, and the hands in front of it. The numbers follow the game's own first person view.
import { DOES, clamp, displayed, move, size, spin, still } from '/world-map-gear.js?v=20261231011420';
const RAD = Math.PI / 180;
const mix = (a, b, k) => a + (b - a) * k;

/** Where the eyes of one player are. The server tells it every tick; shown a moment later, so that it always glides between two known places. */
export class Eyes {
  constructor(id) {
    this.id = id;
    this.list = [];
    this.early = Infinity;   // the shortest trip from the server, by both clocks
    this.every = 50;
  }

  /** seen: see Closely.eyes. t: the server's time */
  tell(seen, t, now) {
    const last = this.list.at(-1);
    if (last && t <= last.t) return;
    if (last && Math.hypot(seen[0] - last.at[0], seen[2] - last.at[2]) > 12) this.list = [];   // teleported
    this.list.push({ t, at: seen });
    if (this.list.length > 40) this.list.shift();
    this.early = Math.min(this.early + 0.02, now - t);
  }

  /** { x, y, z, tall, yaw, pitch, room, light, wet } or null */
  now(now) {
    const list = this.list;
    if (!list.length) return null;
    const t = now - this.early - this.every * 1.4 - 25;
    let i = list.length - 1;
    while (i > 0 && list[i - 1].t > t) i--;
    const b = list[i], a = list[i - 1] || b, k = a === b ? 1 : clamp((t - a.t) / (b.t - a.t), 0, 1), p = a.at, q = b.at, on = n => mix(p[n], q[n], k);
    return { x: on(0), y: on(1), z: on(2), tall: on(3), yaw: p[4] + ((q[4] - p[4]) % 360 + 540) % 360 * k - 180 * k, pitch: on(5), room: on(6),
      sky: mix(p[7] >> 4, q[7] >> 4, k), torch: mix(p[7] & 15, q[7] & 15, k), wet: q[8], speed: a === b ? 0 : Math.hypot(q[0] - p[0], q[2] - p[2]) / (b.t - a.t) * 1000 };
  }
}

/** Seen from the eyes: right, up, and backwards. */
export function lens(aspect) {
  const tan = Math.max(0.7, Math.min(1.15, 0.95 / aspect)), near = 0.05, far = 20, s = 1 / tan;
  return new Float32Array([s / aspect, 0, 0, 0, 0, s, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
}

/** m: the player. Remembers what was in each hand, so a new item comes up from below. */
export function hand(m, slot, isLeft, item, now) {
  const f = m.flags || 0, s = isLeft ? -1 : 1, memory = (m.hands ||= {})[slot] ||= { name: item?.name, at: -1e9 };
  if (memory.name !== item?.name) { memory.name = item?.name; memory.at = now; }
  const rise = 1 - clamp((now - memory.at) / 220, 0, 1), hits = m.hitAt && !!m.hitOff === (slot === 'off'), k = hits ? (now - m.hitAt) / 300 % 1 : 0, root = Math.sqrt(k);
  const using = f & (slot === 'off' ? DOES.useOff : DOES.use);
  if (using && !memory.since) memory.since = now;
  if (!using) memory.since = 0;
  const bob = m.now?.moving ? Math.sin(m.now.walk * 1.6) * 0.02 * m.now.moving : 0, dip = -Math.abs(bob) * 0.8;
  let p = move(still(), bob, dip, 0);
  if (!item) {   // a bare arm
    if (slot === 'off') return null;
    p = move(p, s * (-0.3 * Math.sin(root * Math.PI) + 0.64), 0.4 * Math.sin(root * Math.PI * 2) - 0.6 - rise * 0.6, -0.4 * Math.sin(k * Math.PI) - 0.72);
    p = spin(p, 1, s * 45 * RAD);
    p = spin(spin(p, 1, s * Math.sin(root * Math.PI) * 70 * RAD), 2, s * Math.sin(k * k * Math.PI) * -20 * RAD);
    p = move(p, -s, 3.6, 3.5);
    p = spin(spin(spin(p, 2, s * 120 * RAD), 0, 200 * RAD), 1, s * -135 * RAD);
    return size(move(p, s * 5.6, 0, 0), 1 / 16);
  }
  const place = () => { p = move(p, s * 0.56, -0.52 - rise * 0.6, -0.72); };
  const long = (now - memory.since) / 50;   // in ticks
  if (using && /^(bow)$/.test(item.name)) {
    place();
    p = move(p, s * -0.2785682, 0.18344387, 0.15731531);
    p = spin(spin(spin(p, 0, -13.935 * RAD), 1, s * 35.3 * RAD), 2, s * -9.785 * RAD);
    let pull = long / 20;
    pull = Math.min(1, (pull * pull + pull * 2) / 3);
    p = move(p, 0, pull > 0.1 ? Math.sin((long - 0.1) * 1.3) * (pull - 0.1) * 0.004 : 0, pull * 0.04);
    p = spin(size(p, 1, 1, 1 + pull * 0.2), 1, s * -45 * RAD);
  } else if (using && /^(trident|.*_spear)$/.test(item.name)) {
    place();
    p = move(p, s * -0.5, 0.7, 0.1);
    p = spin(spin(spin(p, 0, -55 * RAD), 1, s * 35.3 * RAD), 2, s * -9.785 * RAD);
    const pull = Math.min(1, long / 10);
    p = spin(size(move(p, 0, 0, pull * 0.2), 1, 1, 1 + pull * 0.2), 1, s * -45 * RAD);
  } else if (using && !/^(shield|crossbow|spyglass|goat_horn|brush)$/.test(item.name)) {   // eating and drinking
    const left = clamp(1 - long / 32, 0, 1), full = 1 - left ** 27;
    if (left < 0.8) p = move(p, 0, Math.abs(Math.cos(long / 4 * Math.PI) * 0.1), 0);
    p = move(p, full * 0.6 * s, full * -0.5, 0);
    p = spin(spin(spin(p, 1, s * full * 90 * RAD), 0, full * 10 * RAD), 2, s * full * 30 * RAD);
    place();
  } else {
    if (!using) p = move(p, s * -0.4 * Math.sin(root * Math.PI), 0.2 * Math.sin(root * Math.PI * 2), -0.2 * Math.sin(k * Math.PI));
    place();
    if (!using && k) {
      const hit = Math.sin(root * Math.PI);
      p = spin(p, 1, s * (45 - 20 * Math.sin(k * k * Math.PI)) * RAD);
      p = spin(spin(spin(p, 2, s * hit * -20 * RAD), 0, hit * -80 * RAD), 1, s * -45 * RAD);
    }
  }
  const [, , , , right, left] = item.display;
  return size(move(displayed(p, isLeft && left || right, isLeft), -0.5, -0.5, -0.5), 1 / 16);
}

/** Skin and sleeve of an arm as two pictures of 16 by 16, and its shape. Each corner: x y z, u v layer, colour number */
export function armPicture(image, isLeft, x = 0, y = 0) {
  const c = new OffscreenCanvas(16, 32), pen = c.getContext('2d', { willReadFrequently: true });
  for (const [i, at] of (isLeft ? [[32, 48], [48, 48]] : [[40, 16], [40, 32]]).entries()) pen.drawImage(image, x + at[0], y + at[1], 16, 16, 0, i * 16, 16, 16);
  return new Uint8Array(pen.getImageData(0, 0, 16, 32).data.buffer);
}
export function armShape(slim, isLeft) {
  const out = [], w = slim ? 3 : 4, from = isLeft ? -1 : slim ? -2 : -3, joint = [isLeft ? 5 : -5, 2, 0];
  for (const [layer, more] of [[0, 0], [1, 0.25]]) {
    const [x1, y1, z1] = [from - more, -2 - more, -2 - more].map((v, i) => v + joint[i]), [x2, y2, z2] = [from + w + more, 10 + more, 2 + more].map((v, i) => v + joint[i]);
    const c = [[x1, y1, z1], [x2, y1, z1], [x2, y2, z1], [x1, y2, z1], [x1, y1, z2], [x2, y1, z2], [x2, y2, z2], [x1, y2, z2]];
    for (const [corners, u, v, wide, high] of [[[5, 1, 2, 6], 4 + w, 4, 4, 12], [[0, 4, 7, 3], 0, 4, 4, 12], [[5, 4, 0, 1], 4, 0, w, 4], [[2, 3, 7, 6], 4 + w, 4, w, -4], [[1, 0, 3, 2], 4, 4, w, 12], [[4, 5, 6, 7], 8 + w, 4, w, 12]])
      corners.forEach((n, i) => out.push(...c[n], (u + (i === 0 || i === 3 ? wide : 0)) / 16, (v + (i > 1 ? high : 0)) / 16, layer, 0));
  }
  return new Float32Array(out);
}
