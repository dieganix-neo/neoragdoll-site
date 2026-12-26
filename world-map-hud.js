// What a player carries, on the live world map: their hotbar with hearts and food as in the game, and their inventory to look at.
// See Closely.java for what the server tells.
const ART = '/server/img/', HUD = '/world-map/hud/';
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const SHOWN = [...['head', 'chest', 'legs', 'feet'].map((key, i) => ({ key, x: 8, y: 8 + i * 18, empty: ['helmet', 'chestplate', 'leggings', 'boots'][i] })), { key: 'off', x: 77, y: 62, empty: 'shield' },
  ...Array.from({ length: 27 }, (_, i) => ({ key: i + 9, x: 8 + i % 9 * 18, y: 84 + Math.floor(i / 9) * 18 })), ...Array.from({ length: 9 }, (_, i) => ({ key: i, x: 8 + i * 18, y: 142 }))];

function el(tag, className, style = {}) {
  const e = document.createElement(tag);
  e.className = className;
  for (const k in style) if (k.startsWith('--')) e.style.setProperty(k, style[k]); else e.style[k] = typeof style[k] === 'number' ? style[k] + 'px' : style[k];
  return e;
}

/** The picture of an item, how many, and how worn. pictures: { sheet, data } like the mob list uses */
function itemPicture(item, k, pictures) {
  const { data } = pictures, entry = data.items[item.i], e = el('span', 'wm-item' + (item.g && item.i !== 'shield' ? ' is-shiny' : ''), { width: 16 * k, height: 16 * k });
  if (item.i === 'shield') Object.assign(e.style, { background: `url(${HUD}shield.png) 0 0/100% 100%` });
  else if (entry) {
    e.style.setProperty('--at', `${-(entry[0] % data.cols) * 16 * k}px ${-Math.floor(entry[0] / data.cols) * 16 * k}px`);
    e.style.setProperty('--wide', `${data.cols * 16 * k}px`);
  }
  if (item.new && item.left < item.new) {
    const left = item.left / item.new, bar = el('i', 'wm-worn', { left: 2 * k, top: 13 * k, width: 13 * k, height: 2 * k });
    bar.append(el('i', '', { width: Math.max(1, Math.round(13 * left)) * k, height: k, background: `hsl(${left * 120} 100% 50%)` }));
    e.append(bar);
  }
  if (item.n > 1) {
    const n = el('b', '', { fontSize: 8 * k, right: -k, bottom: -k });
    n.textContent = item.n;
    n.style.textShadow = `${k}px ${k}px 0 #3f3f3f`;
    e.append(n);
  }
  return e;
}

const words = item => item.name || item.i.replace(/_/g, ' ');
export const describe = item => [words(item) + (item.n > 1 ? ` × ${item.n}` : ''), ...(item.magic || []), item.new && `${item.left} of ${item.new} uses left`].filter(Boolean);

/** Hearts, food, level and hotbar. */
export function drawHud(box, bag, k, pictures, lefty) {
  const key = JSON.stringify([bag, k, !!pictures, lefty]);
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  box.style.setProperty('--k', k + 'px');
  bag = { ...bag, hp: Math.ceil(bag.hp), extra: Math.ceil(bag.extra) };
  const parts = [], icon = (name, x, y) => parts.push(el('i', 'wm-dot', { left: x * k, top: y * k, width: 9 * k, height: 9 * k, backgroundImage: `url(${name.includes('/') ? name : ART + name}.png)` }));
  const alive = !/creative|spectator/.test(bag.mode), hearts = Math.ceil(bag.most / 2), extra = Math.ceil(bag.extra / 2), rows = alive ? Math.ceil((hearts + extra) / 10) : 0;
  // How many hearts there are decides how tall it is
  const step = Math.max(3, 12 - rows), above = alive ? 10 + (rows - 1) * step + (bag.armor > 0 || bag.air < 10 ? 10 : 0) : 0, bar = alive ? above + 1 : 0, low = alive ? bar + 7 : 0;
  if (alive) {
    for (let i = hearts + extra - 1; i >= 0; i--) {
      const x = i % 10 * 8, y = above - 10 - Math.floor(i / 10) * step;
      icon('heart-empty', x, y);
      const have = i < hearts ? bag.hp - i * 2 : bag.extra - (i - hearts) * 2, half = have === 1;
      if (have > 0) icon(i < hearts ? half ? 'heart-half' : 'heart' : HUD + (half ? 'absorbing_half' : 'absorbing_full'), x, y);
    }
    if (bag.armor > 0) for (let i = 0; i < 10; i++) icon(bag.armor > i * 2 + 1 ? 'armor' : bag.armor === i * 2 + 1 ? 'armor-half' : 'armor-empty', i * 8, above - 20 - (rows - 1) * step);
    for (let i = 0; i < 10; i++) { const have = bag.food - i * 2; icon('food-empty', 173 - i * 8, above - 10); if (have > 0) icon(have === 1 ? 'food-half' : 'food', 173 - i * 8, above - 10); }
    if (bag.air < 10) for (let i = 0; i < bag.air; i++) icon(HUD + 'air', 173 - i * 8, above - 20);
    const xp = el('i', 'wm-xp', { top: bar * k, width: 182 * k, height: 5 * k });
    xp.append(el('i', '', { width: Math.round(bag.xp * 182) * k, height: 5 * k }));
    parts.push(xp);
    if (bag.level) { const n = el('b', 'wm-level', { top: (bar - 6.5) * k, fontSize: 8 * k }); n.textContent = bag.level; parts.push(n); }
  }
  parts.push(el('i', 'wm-bar', { top: low * k, width: 182 * k, height: 22 * k }));
  if (pictures) for (let i = 0; i < 9; i++) if (bag.items[i]) {
    const p = itemPicture(bag.items[i], k, pictures);
    Object.assign(p.style, { left: (3 + i * 20) * k + 'px', top: (low + 3) * k + 'px' });
    parts.push(p);
  }
  const off = bag.items.off;
  if (off) {
    parts.push(el('i', 'wm-offhand' + (lefty ? ' is-right' : ''), { left: (lefty ? 182 : -29) * k, top: (low - 1) * k, width: 29 * k, height: 24 * k }));
    if (pictures) { const p = itemPicture(off, k, pictures); Object.assign(p.style, { left: (lefty ? 192 : -26) * k + 'px', top: (low + 3) * k + 'px' }); parts.push(p); }
  }
  parts.push(el('i', 'wm-chosen', { left: (bag.slot * 20 - 1) * k, top: (low - 1) * k, width: 24 * k, height: 23 * k }));
  Object.assign(box.style, { width: 182 * k + 'px', height: (low + 23) * k + 'px' });
  box.replaceChildren(...parts);
  const held = bag.items[bag.slot];
  box.setAttribute('aria-label', `${bag.hp / 2} hearts, food ${bag.food / 2}, level ${bag.level}. Holding ${held ? words(held) : 'nothing'}`);
}

/** The inventory window. figure(): a picture of the player, or null */
export function drawBag(box, bag, k, pictures, figure, look) {
  const key = JSON.stringify([bag.items, bag.slot, k, !!pictures, look]);
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  const focus = document.activeElement?.closest?.('.wm-slot')?.dataset.key, sheet = el('div', 'wm-sheet', { width: 176 * k, height: 166 * k, '--k': k + 'px' });
  const body = figure();
  if (body) {
    const h = 66 * k, w = Math.min(47 * k, h * body.width / body.height);
    Object.assign(body.style, { position: 'absolute', left: 50.5 * k - w / 2 + 'px', top: 10 * k + 'px', width: w + 'px', height: w * body.height / body.width + 'px' });
    sheet.append(body);
  }
  const label = el('span', 'wm-label', { left: 97 * k, top: 6 * k, fontSize: 8 * k });
  label.textContent = 'Crafting';
  sheet.append(label);
  const text = box.querySelector('.wm-about');
  const about = slot => {
    const item = slot === undefined ? null : bag.items[slot];
    box.dataset.slot = slot ?? '';
    const [name, ...rest] = item ? describe(item) : ['', ''];
    text.replaceChildren(Object.assign(document.createElement('strong'), { textContent: item ? name : 'Tap an item to see what it is.' }), Object.assign(document.createElement('span'), { textContent: rest.join(' · ') }));
    text.classList.toggle('is-empty', !item);
    for (const b of sheet.querySelectorAll('.wm-slot')) b.classList.toggle('is-on', !!item && b.dataset.key === String(slot));
  };
  for (const { key, x, y, empty } of SHOWN) {
    const item = bag.items[key], s = el(item ? 'button' : 'span', 'wm-slot' + (key === bag.slot ? ' is-held' : ''), { left: (x - 1) * k, top: (y - 1) * k, width: 18 * k, height: 18 * k });
    if (item) {
      s.type = 'button';
      s.dataset.key = key;
      s.setAttribute('aria-label', describe(item).join(', '));
      if (pictures) s.append(itemPicture(item, k, pictures));
      s.onclick = s.onpointerenter = s.onfocus = () => about(key);
    } else if (empty) s.append(Object.assign(el('img', '', { width: 16 * k, height: 16 * k }), { src: `${ART}slot-${empty}.png`, alt: '' }));
    sheet.append(s);
  }
  box.querySelector('.wm-sheet')?.remove();
  box.insertBefore(sheet, text);
  const kept = box.dataset.slot;
  about(kept && bag.items[kept] ? kept : undefined);
  if (focus) sheet.querySelector(`[data-key="${focus}"]`)?.focus({ preventScroll: true });
}

/** Whole screen pixels for every pixel of the game's art. */
export const fit = (wide, most) => { const d = devicePixelRatio || 1; return clamp(Math.floor(wide * d) / d, 1, most); };
