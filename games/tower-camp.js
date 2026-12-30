// The camp between two climbs: what the cat owns, the shop, and the cards you pick after each floor.
// Progress is kept on this device. The game also lives at cat.neoragdoll.co.uk, and a page can't read what
// another address keeps, so the small part (coins and what was bought) is copied in a cookie both can see.
import { STATS, TOP_STAT, TOP_WEAPON, statPrice, WEAPONS, weaponPrice, weaponDamage, CARDS, deal } from '/games/tower-rules.js?v=20261230031043';
import { CAPES } from '/games/tower-cape.js?v=20261230031043';
import { ARMOUR, paint, weapon, turned } from '/games/tower-art.js?v=20261230031043';

const KEY = 'neo-caped-cat', FRESH = () => ({ at: 0, coins: 0, stats: {}, levels: { sword: 1, bow: 1 }, main: 'sword', side: 'bow', cape: 'red', capes: ['red', 'teal'], armour: 'none', armours: ['none'], best: 0, runs: 0, kills: 0 });
let saved;
const shared = /(^|\.)neoragdoll\.co\.uk$/.test(location.hostname);
export function clean(data) {
  const s = FRESH(), n = (v, top = 1e7) => Number.isFinite(v) ? Math.max(0, Math.min(top, Math.floor(v))) : 0; if (!data || typeof data !== 'object') return s;
  for (const k of ['at', 'coins', 'best', 'runs', 'kills']) s[k] = n(data[k], k === 'at' ? 1e15 : 1e7);
  for (const k of Object.keys(STATS)) if (data.stats?.[k]) s.stats[k] = n(data.stats[k], TOP_STAT);
  for (const k of Object.keys(WEAPONS)) if (data.levels?.[k]) s.levels[k] = Math.max(1, n(data.levels[k], TOP_WEAPON));
  for (const [list, all, on] of [['capes', CAPES, 'cape'], ['armours', ARMOUR, 'armour']]) { if (Array.isArray(data[list])) s[list] = [...new Set([...s[list], ...data[list].filter(x => typeof x === 'string' && Object.hasOwn(all, x))])]; if (s[list].includes(data[on])) s[on] = data[on]; }
  if (s.levels[data.main] && WEAPONS[data.main]?.melee) s.main = data.main; if (s.levels[data.side] && !WEAPONS[data.side]?.melee) s.side = data.side;
  const r = data.run; if (r && r.floor >= 1 && r.floor < 1e4 && r.hp > 0) s.run = { floor: n(r.floor), hp: r.hp, coins: n(r.coins), kills: n(r.kills), lived: !!r.lived, token: typeof r.token === 'string' ? r.token : null, powers: Object.fromEntries(Object.entries(r.powers || {}).filter(([k, v]) => Object.hasOwn(CARDS, k) && v > 0).map(([k, v]) => [k, n(v, CARDS[k].most)])) };
  return s;
}
function load(host) {
  let here = null, there = null;
  try { here = JSON.parse(localStorage.getItem(KEY)); } catch {}
  if (shared) try { there = JSON.parse(decodeURIComponent(document.cookie.match(/(?:^|; )neo-caped-cat=([^;]*)/)?.[1] || 'null')); } catch {}
  saved = clean(there && (!here || there.at > here.at) ? { ...there, run: here?.run } : here);
  host.known?.(saved.best); return saved;
}
function save() {
  saved.at = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {}
  if (shared) { const { run, ...small } = saved; document.cookie = `${KEY}=${encodeURIComponent(JSON.stringify(small))}; domain=neoragdoll.co.uk; path=/; max-age=34560000; secure; samesite=lax`; }
}

// ---------- small pictures for the buttons, 12 by 12 ----------
const C = { w: '#f4f6ff', s: '#8b93ad', k: '#2b3147', r: '#ff3346', e: '#a81c38', o: '#ff9a3d', y: '#ffd84d', g: '#4fd46b', d: '#23894a', c: '#5fd8ff', b: '#4f86ff', p: '#b48cff', n: '#9a6238', f: '#e6dcc0', m: '#6a605d' };
const ICONS = {
  sword: `..........ww .........wws ........wws. .......wws.. ......wws... .....wws.... .y..wws..... .yywws...... ..yys....... .nnyy....... nn..yy...... n...........`,
  boot: `............ ....nnnn.... ....nnnn.... c...nnnn.... .cc.nnnn.... ....nnnn.... cc..nnnnn... ..c.nnnnnnn. ....nnnnnnnn .cc.nnnnnnnn ....kkkkkkkk ............`,
  heart: `............ ..rr....rr.. .rwwr..rrrr. rrwrrrrrrrrr rrrrrrrrrrrr rrrrrrrrrrre rrrrrrrrrrre .rrrrrrrrre. ..rrrrrrre.. ...rrrrre... ....rrre.... .....re.....`,
  shield: `............ .bbbbybbbbb. .bcccybbbbb. .bcccybbbbb. .bcccybbbbb. .yyyyyyyyyy. .bcccybbbbb. .bbccybbbbb. ..bbcybbbb.. ...bbybbb... ....bybb.... .....yb.....`,
  clover: `...gg..gg... ..gggggggg.. ..gggggggg.. ...gggggg... .ggg.gg.ggg. ggggggggdggg ggggggggdggg .ggg.gg.ggg. ...ggdggg... ..ggg.dggg.. ..gg...dgg.. ........d...`,
  fish: `............ ............ ....bbbbb... b..bcccccb.. bbbcccccwkb. .bbccccccccb .bbccccccccb bbbccccccbb. b..bcccccb.. ....bbbbb... ............ ............`,
  bolt: `......yyyy.. .....yyyy... ....yyyy.... ...yyyy..... ..yyyyyyyy.. .yyyyyyyy... .....yyyy... ....yyyy.... ....yyy..... ...yyy...... ...yy....... ...y........`,
  wing: `............ ..ww........ .wwwww...... .wwwwwww.... ..wwwwwwww.. ..swwwwwwww. ...wwwwwwwww ...swwwwwwww ....swwwwwww ......swwwww ........ssss ............`,
  cape: `............ ....yyyy.... ...rryyrr... ..rrrrrrrr.. ..rerrrrer.. .rrerrrrerr. .rrerrrrerr. .rrerrrrerrr rrrerrrrerrr rrerrrrrrerr yyyyyyyyyyyy ............`,
  fire: `.....r...... .....rr..... ....rrr..r.. ...rrrr.rr.. ..rrrorrrr.. ..rroorrorr. .rrooooroor. .rroyyooorr. .rroyyyyorr. ..rrywwyrr.. ...rywwyr... ....rrrr....`,
  frost: `.....cc..... ..c..cc..c.. ...c.cc.c... ....cccc.... .c...cc...c. cccccwwccccc cccccwwccccc .c...cc...c. ....cccc.... ...c.cc.c... ..c..cc..c.. .....cc.....`,
  fang: `............ eeeeeeeeeeee errrrrrrrrre erwwrrrrwwre .rwwrrrrwwr. ..ww....ww.. ..ww....ww.. ..ww....ww.. ...w....w... ........r... .......rrr.. ........r...`,
  arrows: `.......wwww. ........www. .......wnww. ......n..... wwww.n...... .wwwn....... wwnw...wwww. ..n.....www. .n.....wnww. n.....n..... .....n...... ....n.......`,
  cat: `............ ..m......m.. ..mm....mm.. ..mmmmmmmm.. .fmffmmffmf. ffmmmmmmmmff ffmcbmmcbmff ffmbbmmbbmff .ffmmssmmff. ..ffmmmmff.. ....ffff.... ............`,
  bow: `.....nn..... ....y.nn.... ...w...nn... ..w.....nn.. .w......nn.. wwwwwwwwwwww .w......nn.. ..w.....nn.. ...w...nn... ....y.nn.... .....nn..... ............`,
  jump: `.....ww..... ....wwww.... ...wwwwww... ..wwwwwwww.. .wwwwwwwwww. ....wwww.... ....wwww.... ....wwww.... ............ .ss.ssss.ss. ............ ............`,
  coin: `............ ....yyyy.... ..yywwyyyy.. ..ywyyyyyo.. .ywyyooyyyo. .ywyyoyyyyo. .yyyyoyyyyo. .yyyyooyyyo. ..yyyyyyyo.. ..yyyyyyoo.. ....oooo.... ............`,
};
export const DASH = `............ ......ww.... ......www... cccc..wwww.. ......wwwww. .cc.wwwwwwww .cc.wwwwwwww ......wwwww. cccc..wwww.. ......www... ......ww.... ............`;
const urls = new Map();
export function icon(name) { let u = urls.get(name); if (!u) urls.set(name, u = paint(12, 12, p => p.rows(0, 0, ICONS[name] || DASH, C)).right.toDataURL()); return u; }
const img = (src, cls = 'pix') => { const i = new Image(); i.src = src; i.className = cls; i.alt = ''; i.draggable = false; return i; };
function weaponPicture(name, level) { const key = name + level; let u = urls.get(key); if (!u) { const w = weapon(name, level), t = turned(w.key, w.art, name === 'bow' ? -.3 : -.785, w.art.w / 2, w.art.h / 2), c = document.createElement('canvas'), n = { sword: 18, axe: 20, spear: 26, bow: 21, staff: 20 }[name]; c.width = c.height = n; c.getContext('2d').drawImage(t.c, n / 2 - t.r, n / 2 - t.r); urls.set(key, u = c.toDataURL()); } return u; }
const capePicture = name => { let u = urls.get('c' + name); if (!u) { const k = CAPES[name].tones; urls.set('c' + name, u = paint(14, 14, p => { for (let y = 2; y < 13; y++) { const w = 3 + y * .36; for (let x = -w; x <= w; x++) p.set(7 + x, y, y > 11 ? CAPES[name].hem : k[[2, 3, 4, 2, 1, 3, 2][Math.floor(((x + w) / (2 * w + .01)) * 7)]]); } p.rect(5, 1, 5, 2, '#ffd84d'); if (CAPES[name].stars) for (const [x, y] of [[5, 5], [9, 7], [6, 9]]) p.set(x, y, '#ffffff'); }).right.toDataURL()); } return u; };
const armourPicture = name => { const t = ARMOUR[name].tones || ['#cbbd9d', '#e6dcc0', '#ffffff']; let u = urls.get('a' + name); if (!u) urls.set('a' + name, u = paint(14, 14, p => { p.block(3, 2, 8, 10, t); p.block(1, 2, 3, 5, t); p.block(10, 2, 3, 5, t); p.rect(5, 1, 4, 2, '#0a0d18'); if (name !== 'none') p.rect(6, 6, 2, 2, '#ffd84d'); }).right.toDataURL()); return u; };

// ---------- the camp ----------
let tab = 'stats';
function open(host, snd, s, cat) {
  const { el, button } = host, list = el('div', 'goods'), tabs = el('div', 'chips tabs'), purse = el('p', 'purse'), title = el('div', 'title');
  title.append(el('h2', '', 'Tower of the Caped Cat'), el('p', '', s.best ? `Highest floor: ${s.best}` : 'Climb as high as you can'));
  const pay = (price, done) => () => { if (s.coins < price) { snd.play('nope'); host.toast(`You need ${price - s.coins} more ${price - s.coins === 1 ? 'coin' : 'coins'}`); return; } s.coins -= price; done(); save(); snd.play('buy'); cat.dress(); fill(); };
  const row = (picture, name, about, level, top, action) => { const r = el('div', 'good'), t = el('div', 'what'), pips = el('div', 'pips'); if (top) for (let i = 0; i < top; i++) pips.append(el('i', i < level ? 'on' : '')); t.append(el('b', '', name), el('span', '', about)); if (top) t.append(pips); r.append(img(picture), t, action); return r; };
  const price = (text, cost, click, label) => { const b = button('', s.coins >= cost ? 'buy' : 'buy poor', click, label); if (text) b.append(el('span', '', text)); b.append(img(icon('coin'), 'pix tiny'), el('span', '', cost)); return b; };
  const state = text => { const d = el('span', 'state', text); return d; };
  function fill() {
    const keep = list.scrollTop, at = [...list.querySelectorAll('button')].indexOf(document.activeElement); purse.replaceChildren(img(icon('coin'), 'pix tiny'), ` ${s.coins.toLocaleString('en-GB')}`); list.replaceChildren();
    for (const b of tabs.children) b.setAttribute('aria-pressed', b.dataset.tab === tab);
    if (tab === 'stats') for (const [id, k] of Object.entries(STATS)) { const l = s.stats[id] || 0; list.append(row(icon(k.icon), k.name, k.about, l, TOP_STAT, l >= TOP_STAT ? state('Full') : price('', statPrice(l), pay(statPrice(l), () => { s.stats[id] = l + 1; }), `${k.name}, level ${l + 1}, ${statPrice(l)} coins`))); }
    if (tab === 'weapons') for (const [id, k] of Object.entries(WEAPONS)) {
      const l = s.levels[id] || 0, on = s.main === id || s.side === id, acts = el('div', 'acts'), hold = () => { s[k.melee ? 'main' : 'side'] = id; }, show = () => k.melee ? cat.try() : cat.shoot();
      if (!l) acts.append(price('', k.price, pay(k.price, () => { s.levels[id] = 1; hold(); show(); }), `Buy the ${k.name}, ${k.price} coins`));
      else { acts.append(on ? state('In paw') : button('Use', '', () => { hold(); save(); snd.play('pick'); show(); fill(); })); const c = weaponPrice(id, l); acts.append(l >= TOP_WEAPON ? state('Full') : price('', c, pay(c, () => { s.levels[id] = l + 1; if (on) show(); }), `Upgrade the ${k.name} to level ${l + 1}, ${c} coins`)); }
      list.append(row(weaponPicture(id, l || 1), k.name, l ? `${Math.round(weaponDamage(id, l))} damage${l < TOP_WEAPON ? `, next ${Math.round(weaponDamage(id, l + 1))}${l === 4 ? id === 'bow' ? ', a second arrow' : id === 'staff' ? ', a bigger burst' : ', a flying slash' : ''}` : ''}` : k.about, l, l ? TOP_WEAPON : 0, acts));
    }
    if (tab === 'cape' || tab === 'armour') {
      const capes = tab === 'cape', all = capes ? CAPES : ARMOUR, own = capes ? 'capes' : 'armours', on = capes ? 'cape' : 'armour';
      for (const [id, k] of Object.entries(all)) list.append(row((capes ? capePicture : armourPicture)(id), k.name, capes ? k.price ? 'Just for the looks' : 'Where it all began' : k.about, 0, 0, s[on] === id ? state('Wearing') : s[own].includes(id) ? button('Wear', '', () => { s[on] = id; save(); cat.dress(); snd.play('pick'); fill(); }) : price('', k.price, pay(k.price, () => { s[own].push(id); s[on] = id; }), `Buy ${k.name}, ${k.price} coins`)));
    }
    list.scrollTop = keep; if (at >= 0) { const all = list.querySelectorAll('button'); all[Math.min(at, all.length - 1)]?.focus({ preventScroll: true }); }
  }
  tabs.append(...[['stats', 'Stats'], ['weapons', 'Weapons'], ['cape', 'Cape'], ['armour', 'Armour']].map(([id, name]) => { const b = button(name, '', () => { tab = id; snd.play('pick'); fill(); list.scrollTop = 0; }); b.dataset.tab = id; return b; }));
  const go = el('div', 'go'), old = s.run;
  const fresh = button(old ? 'New climb' : 'Enter the tower', old ? '' : 'fill', () => { snd.play('stairs'); s.run = null; cat.start(); });
  if (old) go.append(button(`Carry on: floor ${old.floor}`, 'fill', () => { snd.play('stairs'); cat.start(old); })); go.append(fresh);
  const keys = host.touch ? null : el('p', 'keys', 'A D move, Space jump, J hit, K shoot, Shift dash. Hold S in the air and hit to dive.');
  if (keys) keys.classList.add('no-pad');
  host.menu('camp', title, purse, tabs, list, go, keys); fill(); host.enter(go.firstChild);
}

// ---------- three cards after a floor ----------
function cards(host, snd, s, run, me, done) {
  const { el, button } = host, hand = deal(run.powers, run.floor, me.luck, Math.random, run.hp < me.health * .75), row = el('div', 'cards'); snd.play('cards'); save(); let taken = false;
  hand.forEach((id, i) => {
    const k = CARDS[id], have = run.powers[id] || 0, b = button('', 'card3' + (k.rare ? ' rare' : ''), () => { if (taken) return; taken = true; b.classList.add('taken'); snd.play('card'); setTimeout(() => done(id), 260); });
    b.style.setProperty('--i', i); b.append(img(icon(k.icon)), el('b', '', k.name), el('span', '', k.about)); if (have) b.append(el('em', '', `You have ${have}`)); else if (k.rare) b.append(el('em', '', 'Rare')); row.append(b);
  });
  host.menu('pick', el('h2', '', `Floor ${run.floor} done`), el('p', '', `Pick one. Health ${Math.ceil(run.hp)} of ${me.health}`), row);
}
export const camp = { load, save, open, cards };
