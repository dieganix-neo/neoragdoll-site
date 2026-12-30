// The hands of Nine Lives: turns keys, the mouse, fingers and controllers into what one cat does.
// Alone or online one player may use anything ('any', whatever was touched last). At one screen everybody has their own:
// 'mouse' (WASD and the mouse), 'wasd', 'arrows' (these aim by themselves), 'pad:0' (a controller) or 'touch' (half the screen).
import { pad as last, hands as pads, shake as rumble, say as named } from '/gamepad.js?v=20261230031043';

const KEYS = {
  wasd: { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], dash: ['Space', 'ShiftLeft'], use: ['KeyE'], swap: ['KeyQ'], reload: ['KeyR'], shop: ['KeyF'], ready: ['KeyG'], sell: ['KeyX'] },
  arrows: { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], dash: ['ShiftRight', 'Slash', 'Numpad0'], use: ['Period', 'Numpad1'], swap: ['Comma', 'Numpad2'], reload: ['KeyL', 'Numpad3'], shop: ['Enter', 'NumpadEnter'], ready: ['Backspace', 'NumpadAdd'], sell: ['KeyK', 'NumpadSubtract'] },
};
KEYS.any = Object.fromEntries(Object.keys(KEYS.wasd).map(k => [k, [...KEYS.wasd[k], ...['up', 'down', 'left', 'right'].includes(k) ? KEYS.arrows[k] : k === 'dash' ? ['ShiftRight'] : k === 'shop' ? ['Tab', 'KeyB'] : k === 'ready' ? ['Enter'] : []]])); KEYS.mouse = KEYS.wasd;
const SAY = { wasd: { use: 'E', shop: 'F', ready: 'G', sell: 'X', dash: 'Space', swap: 'Q', reload: 'R' }, arrows: { use: '.', shop: 'Enter', ready: 'Backspace', sell: 'K', dash: 'Right Shift', swap: ',', reload: 'L' } }; SAY.any = SAY.mouse = SAY.wasd;
const PAD = { use: ['a'], dash: ['b', 'lt'], reload: ['x'], shop: ['y'], swap: ['rb'], back: ['lb'], ready: ['up'], sell: ['down'] };
const GUNS = ['pistol', 'smg', 'shotgun', 'rifle', 'sniper', 'flamer', 'rocket', 'minigun'];
const PIC = { dash: 'M0 3h4v1H0zM1 6h3v1H1zM0 9h4v1H0zM6 1h2v1h1v1h1v1h1v1h1v2h-1v1h-1v1H9v1H8v1H6V9h1V8H5V4h2V3H6z', swap: 'M3 1h1v2h6v2H4v2H3V6H2V5H1V3h1V2h1zM8 6h1v1h1v1h1v2h-1v1H9v1H8v-2H2V8h6z', use: 'M8 1h2v2H8v1h2V3h1v2h-1v1H8V5H7v1H6v1H5v1H4v1H3v1H1V9h1V8h1V7h1V6h1V5h1V4H5V2h1V1zM8 8h1v1h1v1h1v1H9v-1H8z', shop: 'M1 1h2v1h8v1h-1v4H3V3H2V2H1zM3 8h7v1H3zM3 10h2v1H3zm5 0h2v1H8z', ready: 'M10 2h1v2h-1v1H9v1H8v1H7v1H6v1H5v1H4V9H3V8H2V7H1V6h2v1h1v1h1V7h1V6h1V5h1V4h1V3h1z' };

export function hands(host, view, does, steer, catOf, world) {
  const down = new Set(), hits = []; let players = [], layer = null;
  const typing = e => e.target.closest?.('input,textarea');
  const mine = () => players.length && !host.cover.classList.contains('on');
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || typing(e) || !mine()) return; if (['Tab', 'Slash', 'Space', 'Backspace', 'Enter', 'Quote'].includes(e.code) || e.code.startsWith('Arrow')) e.preventDefault();
    if (!e.repeat) down.add(e.code); hits.push([e.code, e.repeat]); for (const p of players) if (p.dev === 'any' && Object.values(KEYS.any).some(k => k.includes(e.code))) p.last = 'mouse';
  });
  addEventListener('keyup', e => down.delete(e.code)); addEventListener('blur', () => { down.clear(); for (const p of players) p.fire = false; });

  // ---------- fingers and the mouse: a clear sheet over the game ----------
  const el = (cls, inner = '') => { const e = document.createElement('div'); e.className = cls; e.innerHTML = inner; return e; };
  function sheet() {
    if (layer) return; layer = el('nl-layer'); host.stage.insertBefore(layer, host.cover);
    const spot = e => { const r = host.stage.querySelector('canvas').getBoundingClientRect(), { W, H } = view(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; };
    const mouser = () => players.find(p => p.dev === 'any' || p.dev === 'mouse'), fingers = new Map();
    const half = e => { const r = layer.getBoundingClientRect(); return (e.clientX - r.left) / r.width < .5 ? 0 : 1; };
    layer.addEventListener('pointerdown', e => {
      if (e.target.closest('.nl-shop')) return; e.preventDefault(); e.stopPropagation(); window.focus();
      if (e.pointerType === 'mouse') { const p = mouser(); if (!p) return; p.last = 'mouse'; p.mouse = spot(e); if (e.button === 2) p.q.dash = true; else if (e.button === 0) { if (catOf(p)?.carry) does.use(p); else p.fire = true; } return; }
      const h = half(e), two = players.length > 1, p = two ? players.filter(q => q.dev === 'touch').find((q, i, all) => all.length < 2 || q.index % 2 === h) : players[0]; if (!p || p.dev !== 'any' && p.dev !== 'touch') return; p.last = 'touch'; fresh();
      const kind = two || h === 0 ? 'move' : 'aim'; if ([...fingers.values()].some(f => f.p === p && f.kind === kind)) return; const r = layer.getBoundingClientRect(), s = el('nl-stick nl-' + kind, '<i></i>'); s.style.left = e.clientX - r.left + 'px'; s.style.top = e.clientY - r.top + 'px'; layer.append(s); fingers.set(e.pointerId, { p, kind, x: e.clientX, y: e.clientY, s }); p[kind] = { x: 0, y: 0, on: true }; try { layer.setPointerCapture(e.pointerId); } catch {}
    });
    layer.addEventListener('pointermove', e => {
      if (e.pointerType === 'mouse') { const p = mouser(); if (p) { p.mouse = spot(e); if (p.last !== 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 2) p.last = 'mouse'; } return; }
      const f = fingers.get(e.pointerId); if (!f) return; let dx = e.clientX - f.x, dy = e.clientY - f.y; const l = Math.hypot(dx, dy), most = 46; if (l > most) { if (f.kind === 'move') { f.x += dx * (1 - most / l); f.y += dy * (1 - most / l); const r = layer.getBoundingClientRect(); f.s.style.left = f.x - r.left + 'px'; f.s.style.top = f.y - r.top + 'px'; } dx *= most / l; dy *= most / l; } f.s.firstChild.style.transform = `translate(${dx}px,${dy}px)`; Object.assign(f.p[f.kind], { x: dx / most, y: dy / most });
    });
    const lift = e => { if (e.pointerType === 'mouse') { const p = mouser(); if (p) p.fire = false; return; } const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); f.s.remove(); f.p[f.kind] = null; };
    for (const n of ['pointerup', 'pointercancel']) layer.addEventListener(n, lift);
    layer.addEventListener('wheel', e => { if (e.target.closest('.nl-shop')) return; e.preventDefault(); const p = mouser(); if (p && !p.wheeled) { p.q.swap = e.deltaY > 0 ? 1 : -1; p.wheeled = true; setTimeout(() => { p.wheeled = false; }, 120); } }, { passive: false });
  }
  // The buttons for thumbs, once somebody touches the screen
  function fresh() {
    for (const p of players) {
      if (p.pads || p.dev !== 'touch' && p.last !== 'touch') continue; const right = p.count < 2 || p.index === 1; p.pads = el('nl-keys ' + (right ? 'right' : 'left')); layer.append(p.pads);
      for (const [n, label] of [['shop', 'Shop'], ['ready', 'Ready'], ['use', 'Build'], ['swap', 'Next gun'], ['dash', 'Dash']]) {
        const b = el('nl-key nlk-' + n, `<svg viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true"><path d="${PIC[n]}"/></svg><span>${label}</span>`); b.setAttribute('role', 'button'); b.setAttribute('aria-label', label); p.pads.append(b);
        b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); p.last = 'touch'; b.classList.add('on'); if (n === 'dash') p.q.dash = true; else if (n === 'swap') { if (catOf(p)?.carry) does.sell(p); else p.q.swap = 1; } else does[n](p); }); for (const k of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(k, () => b.classList.remove('on'));
      }
    }
  }
  function thumbs(p) {   // only show what can be done now
    const c = catOf(p), k = p.pads; if (!k || !c) return; const w = world(), rest = w.phase === 'break', key = `${p.shop}${rest}${c.carry}${p.near}${c.ready}${p.last}${last.on}`; if (key === p.was) return; p.was = key;
    k.hidden = !!p.shop || p.last !== 'touch' || last.on; const show = (n, on, label) => { const b = k.querySelector('.nlk-' + n); b.hidden = !on; if (label) b.lastChild.textContent = label; }; show('shop', rest && !c.carry); show('ready', rest && !c.carry, c.ready ? 'Wait' : 'Ready'); show('use', c.carry || p.near, c.carry ? 'Put down' : p.near === 'mend' ? 'Mend' : 'Upgrade'); show('swap', true, c.carry ? 'Stop' : 'Next gun'); show('dash', !c.carry);
  }

  // ---------- controllers ----------
  function padOf(p) { if (p.dev === 'any') { if (!last.on) return null; const all = pads(); return all.find(o => Object.values(o.v).some(v => v > .5) || Math.hypot(o.x, o.y, o.rx, o.ry) > .4) || all.find(o => o.index === p.was_) || all[0]; } return p.dev.startsWith('pad:') ? pads().find(o => o.index === +p.dev.slice(4)) : null; }
  const REPEAT = [.38, .12];

  return {
    player(id, dev, index, count) { if (!index) { players = []; layer?.remove(); layer = null; down.clear(); hits.length = 0; } sheet(); const p = { id, dev, index, count, last: dev === 'any' ? host.touch && !matchMedia('(any-pointer: fine)').matches ? 'touch' : 'mouse' : dev === 'touch' ? 'touch' : dev.startsWith('pad') ? 'pad' : dev, q: {}, held: new Set(), shop: false, far: count < 2 && !host.touch, moved: 0 }; players.push(p); if (dev === 'touch' || p.last === 'touch') fresh(); return p; },
    get layer() { return layer; }, clear() { players = []; layer?.remove(); layer = null; },
    hide(on) { if (layer) layer.classList.toggle('off', on); },
    shake(p, strong, ms) { const g = padOf(p); if (g) rumble(g.index, strong, strong, ms); else if (p.last === 'touch') try { navigator.vibrate?.(Math.min(40, ms / 4)); } catch {} },
    name: (p, n) => p.last === 'pad' ? named(PAD[n][0]) : (SAY[p.dev] || SAY.any)[n],
    /** What the cat does this frame. quiet: a menu is over the game. */
    read(p, c, quiet) {
      const out = { x: 0, y: 0, aim: null, fire: false, auto: false, dash: false, reload: false, swap: 0, gun: null }, k = KEYS[p.dev], steps = [], g = padOf(p); if (p.index === 0) { p.batch = hits.splice(0); for (const q of players) q.batch = p.batch; }
      if (g && p.dev === 'any') { p.last = 'pad'; p.was_ = g.index; } else if (p.last === 'pad' && p.dev === 'any' && !last.on) p.last = 'mouse'; thumbs(p);
      const now = new Set(g ? Object.keys(g.v).filter(n => g.v[n] > (p.held.has(n) ? .3 : .5)) : []); if (g && p.shop) for (const [n, v] of [['left', -g.x], ['right', g.x], ['up', -g.y], ['down', g.y]]) if (v > .55) now.add(n);
      const fresh = [...now].filter(n => !p.held.has(n)); p.held = now; if (!p.awake) { p.awake = true; fresh.length = 0; }   // the press that started the game does nothing else
      if (quiet || !c) { p.q = {}; p.fire = false; return out; }
      if (p.shop) {   // the same hands walk through the shop
        for (const [code] of p.batch || []) if (k) for (const [n, all] of Object.entries(k)) if (all.includes(code)) steps.push(n === 'use' || n === 'dash' ? 'go' : n === 'shop' ? code === 'Enter' ? 'go' : 'close' : n === 'swap' ? 'close' : n === 'ready' ? code === 'Enter' ? 'go' : 'ready' : n);
        for (const n of fresh) steps.push(...{ a: ['go'], b: ['close'], y: ['close'], x: ['ready'], lb: ['back'], rb: ['next'], up: ['up'], down: ['down'], left: ['left'], right: ['right'] }[n] || []);
        const way = ['up', 'down', 'left', 'right'].find(n => now.has(n)), t = performance.now() / 1000; if (way && way === p.way) { if (t > p.again) { p.again = t + REPEAT[1]; steps.push(way); } } else { p.way = way; p.again = t + REPEAT[0]; }
        p.steps = steps; steer(p); p.q = {}; p.fire = false; return out;
      }
      if (k) {
        const on = n => k[n].some(q => down.has(q)); out.x = (on('right') ? 1 : 0) - (on('left') ? 1 : 0); out.y = (on('down') ? 1 : 0) - (on('up') ? 1 : 0);
        for (const [code, again] of p.batch || []) { if (again) continue; for (const [n, all] of Object.entries(k)) if (all.includes(code)) { if (n === 'dash' || n === 'reload') out[n] = true; else if (n === 'swap') out.swap = 1; else if (does[n]) does[n](p); } const d = /^Digit([1-8])$/.exec(code); if (d && p.dev !== 'arrows') out.gun = GUNS[d[1] - 1]; }
      }
      if (g) {
        if (g.x || g.y) { out.x = g.x; out.y = g.y; } const r = Math.hypot(g.rx, g.ry); if (r > .25) p.turned = Math.atan2(g.ry, g.rx); out.aim = r > .25 ? p.turned : null; out.fire = g.v.rt > .3 || r > .8; if (r <= .25 && g.v.rt <= .3) out.aim = null;
        for (const n of fresh) for (const [act, all] of Object.entries(PAD)) if (all.includes(n)) { if (act === 'dash' || act === 'reload') out[act] = true; else if (act === 'swap') out.swap = 1; else if (act === 'back') out.swap = -1; else does[act](p); }
      } else if (p.last === 'touch') {
        if (p.move) { out.x = p.move.x * 1.25; out.y = p.move.y * 1.25; } const a = p.aim, l = a ? Math.hypot(a.x, a.y) : 0; if (l > .3) { out.aim = Math.atan2(a.y, a.x); out.fire = l > .55; } else out.auto = true;
      } else if (p.dev === 'any' || p.dev === 'mouse') { const { cam } = view(); if (p.mouse) out.aim = Math.atan2(p.mouse.y + cam.y + 9 - c.y, p.mouse.x + cam.x - c.x); out.fire = p.fire; } else out.auto = true;   // two at one keyboard: they shoot by themselves
      if (p.dev.startsWith('pad:') && !g) out.auto = false;
      Object.assign(out, p.q.dash ? { dash: true } : {}, p.q.swap ? { swap: p.q.swap } : {}); p.q = {}; return out;
    },
  };
}
