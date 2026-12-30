// The cape of the Caped Cat: a real piece of cloth (points joined by stiff threads, moved with Verlet steps)
// in three dimensions, lit by how it folds, and then drawn as whole pixels in five flat colours.
const COLS = 5, ROWS = 8, STEP = 1 / 120, SIZE = 72, MID = SIZE / 2;

// Colours from the darkest fold to the brightest, then the hem.
export const CAPES = {
  red: { name: 'Hero red', price: 0, tones: ['#6d0f2a', '#a81c38', '#e02a40', '#ff4a55', '#ff8f8a'], hem: '#ffd84d' },
  teal: { name: 'Creed teal', price: 0, tones: ['#0b3140', '#0f5a68', '#17909c', '#35c4c8', '#9af0e6'], hem: '#ffd84d' },
  blue: { name: 'Night blue', price: 60, tones: ['#152052', '#22388c', '#345bd0', '#4f86ff', '#93b8ff'], hem: '#d9e4ff' },
  green: { name: 'Forest', price: 60, tones: ['#0f3a28', '#1c6239', '#2f9550', '#4fd46b', '#9df0a4'], hem: '#ffd84d' },
  purple: { name: 'Wizard', price: 120, tones: ['#2b1650', '#4b2a87', '#7748c8', '#a274f2', '#cfb2ff'], hem: '#5fd8ff' },
  black: { name: 'Shadow', price: 200, tones: ['#0b0b16', '#181828', '#2a2a42', '#43435f', '#6d6d8c'], hem: '#ff3346' },
  gold: { name: 'Royal gold', price: 400, tones: ['#7a4310', '#b67c16', '#e8a92a', '#ffd84d', '#fff2a8'], hem: '#ffffff' },
  galaxy: { name: 'Galaxy', price: 800, tones: ['#130b3a', '#2b1266', '#5a1f9c', '#b03ac4', '#ff7ab8'], hem: '#5fd8ff', stars: true },
};
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

export function makeCape(length = 20, wide = 16) {
  const pts = [], threads = [], down = length / (ROWS - 1);
  const across = r => wide * (.45 + .55 * r / (ROWS - 1)) / (COLS - 1);   // narrow at the neck, wide at the hem
  for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) pts.push({ x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0 });
  const at = (r, q) => r * COLS + q, join = (a, b, d, k) => threads.push([a, b, d, k]);
  for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) {
    if (r + 1 < ROWS) join(at(r, q), at(r + 1, q), down, 1);
    if (q + 1 < COLS) join(at(r, q), at(r, q + 1), across(r), 1);
    if (r + 1 < ROWS && q + 1 < COLS) { const d = Math.hypot(down, across(r)); join(at(r, q), at(r + 1, q + 1), d, .5); join(at(r, q + 1), at(r + 1, q), d, .5); }
    if (r + 2 < ROWS) join(at(r, q), at(r + 2, q), down * 2, .12);   // cloth doesn't like sharp bends
  }
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = SIZE;
  const p = canvas.getContext('2d'), image = p.createImageData(SIZE, SIZE), tone = new Int8Array(SIZE * SIZE), deep = new Float32Array(SIZE * SIZE);
  let time = 0, palette = CAPES.red, colours = palette.tones.map(rgb), hem = rgb(palette.hem), ox = 0, oy = 0;

  // Where the collar holds the cloth. face is 1 or -1, turning passes through the middle.
  const pin = (q, n, neck) => {
    const u = q / (COLS - 1) - .5, w = across(0) * (COLS - 1);
    n.x = neck.x + u * 2 * neck.face; n.y = neck.y + (u + .5) * w * .7; n.z = u * w * .6;
  };
  function put(neck) { pts.forEach((n, i) => { const r = Math.floor(i / COLS), q = i % COLS; pin(q, n, neck); n.x -= neck.face * r * .7; n.y += r * down * .96; n.px = n.x; n.py = n.y; n.pz = n.z; }); }

  // neck: { x, y, face, vx, vy }  wind: { x, y }  floor(x): the height of the ground there
  function step(neck, wind, floor) {
    time += STEP;
    const h2 = STEP * STEP, speed = Math.hypot(neck.vx, neck.vy);
    for (let i = 0; i < pts.length; i++) {
      const n = pts[i], r = Math.floor(i / COLS), q = i % COLS;
      if (!r) { n.px = n.x; n.py = n.y; n.pz = n.z; pin(q, n, neck); continue; }
      const vx = (n.x - n.px) / STEP, vy = (n.y - n.py) / STEP, vz = (n.z - n.pz) / STEP, f = r / (ROWS - 1);
      // Air pushes on the cloth with the difference between its speed and the wind's, and flutters when it is fast
      const rush = Math.min(1, speed / 120 + Math.abs(wind.x) / 90), gust = Math.sin(time * 11 - r * 1.05 + q * .5) * (12 + 210 * rush) * f, roll = Math.cos(time * 8.3 - r * .9 + q * 1.3) * (16 + 150 * rush) * f;
      // It can only push so hard, or a falling cape would be a stiff pole; and it fills the cloth like a sail (stiff cloth stands out a little by itself)
      const drag = 5.2, u = q / (COLS - 1) - .5, most = v => v / (1 + Math.abs(v) / 190), sail = (Math.abs(vy) * 5.5 + 640) * u * f;
      const ax = most(wind.x - vx) * drag - neck.face * (330 - 190 * f) + sail * neck.face + (Math.abs(vy) > 60 ? gust * .8 : 0), ay = 390 + most(wind.y - vy) * drag + gust, az = -vz * drag + roll + u * 30;
      n.px = n.x; n.py = n.y; n.pz = n.z;
      n.x += vx * STEP * .994 + ax * h2; n.y += vy * STEP * .994 + ay * h2; n.z += vz * STEP * .994 + az * h2;
    }
    for (let k = 0; k < 6; k++) {
      for (const [a, b, d, stiff] of threads) {
        const m = pts[a], n = pts[b], dx = n.x - m.x, dy = n.y - m.y, dz = n.z - m.z, l = Math.hypot(dx, dy, dz) || .001, g = (l - d) / l * stiff;
        const free = a < COLS ? b < COLS ? 0 : 1 : .5, wa = a < COLS ? 0 : free, wb = b < COLS ? 0 : free;
        m.x += dx * g * wa; m.y += dy * g * wa; m.z += dz * g * wa; n.x -= dx * g * wb; n.y -= dy * g * wb; n.z -= dz * g * wb;
      }
      for (let i = COLS; i < pts.length; i++) {
        const n = pts[i], low = floor(n.x);
        if (n.y > low && n.y < low + 6) { n.y = low; n.px += (n.x - n.px) * .5; }
        // it lies over the back: the far side on top, the near side down the flank
        const along = (neck.x - n.x) * neck.face, side = i % COLS / (COLS - 1), top = neck.y + 1 + side * 6 + Math.max(0, along - 11) * .9;
        if (along > -2 && along < 16 && n.y > top) { n.y += (top - n.y) * .6; n.px += (n.x - n.px) * .06; }
        if (along < -1) n.x += (along + 1) * neck.face * .3;
      }
    }
    // Knocked across the room (a new floor): don't stretch
    if (Math.abs(pts[pts.length - 1].x - neck.x) > 60 || Math.abs(pts[pts.length - 1].y - neck.y) > 60) put(neck);
  }

  function triangle(a, b, c, shade, va, vb, vc) {
    const X0 = Math.max(0, Math.ceil(Math.min(a.sx, b.sx, c.sx) - .5)), X1 = Math.min(SIZE - 1, Math.floor(Math.max(a.sx, b.sx, c.sx) + .5));
    const Y0 = Math.max(0, Math.ceil(Math.min(a.sy, b.sy, c.sy) - .5)), Y1 = Math.min(SIZE - 1, Math.floor(Math.max(a.sy, b.sy, c.sy) + .5));
    const area = (b.sx - a.sx) * (c.sy - a.sy) - (c.sx - a.sx) * (b.sy - a.sy); if (Math.abs(area) < .01) return;
    for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
      const u = ((b.sx - x) * (c.sy - y) - (c.sx - x) * (b.sy - y)) / area, v = ((c.sx - x) * (a.sy - y) - (a.sx - x) * (c.sy - y)) / area, w = 1 - u - v;
      if (u < -.08 || v < -.08 || w < -.08) continue;
      const i = y * SIZE + x, z = a.z * u + b.z * v + c.z * w;
      if (tone[i] >= 0 && deep[i] > z) continue;
      deep[i] = z; tone[i] = va * u + vb * v + vc * w > .93 ? 5 : shade;
    }
  }
  function draw(c, camX, camY) {
    const nx = Math.round(pts[2].x), ny = Math.round(pts[2].y);
    tone.fill(-1);
    for (const n of pts) { n.sx = n.x - nx + MID; n.sy = n.y - ny + MID; }
    for (let r = 0; r + 1 < ROWS; r++) for (let q = 0; q + 1 < COLS; q++) {
      const a = pts[at(r, q)], b = pts[at(r, q + 1)], d = pts[at(r + 1, q)], e = pts[at(r + 1, q + 1)], v = r / (ROWS - 1), w = (r + 1) / (ROWS - 1);
      // how this patch faces the light, up and in front
      const ux = e.x - a.x, uy = e.y - a.y, uz = e.z - a.z, wx = b.x - d.x, wy = b.y - d.y, wz = b.z - d.z;
      let X = uy * wz - uz * wy, Y = uz * wx - ux * wz, Z = ux * wy - uy * wx; const l = Math.hypot(X, Y, Z) || 1; if (Z < 0) { X = -X; Y = -Y; Z = -Z; }
      const light = (X * -.35 + Y * -.62 + Z * .7) / l, shade = light > .84 ? 4 : light > .58 ? 3 : light > .22 ? 2 : light > -.2 ? 1 : 0;
      triangle(a, b, e, shade, v, v, w); triangle(a, e, d, shade, v, w, w);
    }
    const data = image.data;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x, t = tone[i], j = i * 4;
      if (t < 0) { data[j + 3] = 0; continue; }
      let k = t === 5 ? hem : colours[t];
      // a dark edge underneath keeps it readable against the wall
      if (t !== 5 && t > 0 && (y + 1 >= SIZE || tone[i + SIZE] < 0)) k = colours[0];
      if (palette.stars && t !== 5 && (x * 7 + y * 13 + Math.floor(time * 2)) % 37 === 0) k = [255, 255, 255];
      data[j] = k[0]; data[j + 1] = k[1]; data[j + 2] = k[2]; data[j + 3] = 255;
    }
    p.putImageData(image, 0, 0);
    ox = nx - MID; oy = ny - MID;
    c.drawImage(canvas, ox - camX, oy - camY);
  }
  return {
    put, step, draw, points: pts,
    dye(name) { palette = CAPES[name] || CAPES.red; colours = palette.tones.map(rgb); hem = rgb(palette.hem); },
    // How far past its cut length any thread is pulled (for the tests)
    stretch: () => Math.max(...threads.filter(t => t[3] === 1).map(([a, b, d]) => Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y, pts[a].z - pts[b].z) / d)),
  };
}
