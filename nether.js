// Nether calculator: Overworld coordinates to Nether ones and back. One block in the Nether is
// eight in the Overworld, on X and Z only. Type on either side, or paste a whole set of coordinates
// (F3 + C in the game, "100 64 -200", "X: 100 Z: -200"). Links can carry them: ?from=overworld&x=100&z=-200
(() => {
  const EDGE = 29999984;   // the world border, in Overworld blocks
  const block = v => Math.floor(v) + 0;   // the block you stand in: -0.5 is block -1, as in the game
  const toNether = v => block(v / 8);
  const toOverworld = v => block(v * 8);

  // One number as typed, or null. "1,000" is a thousand here.
  function parse(text) {
    const t = String(text).trim().replace(/[−–]/g, '-').replace(/[,\s](?=\d{3}(\D|$))/g, '');
    return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : null;
  }
  // A whole set of coordinates: { x, z, from } or null. Three numbers are X, Y, Z and two are X, Z.
  function parseSet(text) {
    const s = String(text).slice(0, 400).replace(/[−–]/g, '-');
    const from = /the_nether/.test(s) ? 'nether' : /minecraft:overworld/.test(s) ? 'overworld' : null;
    const n = (s.split('@s').pop().match(/-?\d+(\.\d+)?/g) || []).map(Number);
    if (n.length < 2) return null;
    return { x: n[0], z: n.length > 2 ? n[2] : n[1], from };
  }

  const dialog = document.getElementById('nether-dialog');
  if (!dialog) return;
  const $ = s => dialog.querySelector(s);
  const inputs = { overworld: { x: $('#nether-ox'), z: $('#nether-oz') }, nether: { x: $('#nether-nx'), z: $('#nether-nz') } };
  const note = $('#nether-note');
  const state = { from: 'overworld', x: null, z: null };
  try {
    const s = JSON.parse(localStorage.getItem('neo-nether')) || {};
    if (s.from in inputs) state.from = s.from;
    for (const k of ['x', 'z']) if (Number.isFinite(s[k])) state[k] = s[k];
  } catch {}

  const other = side => (side === 'nether' ? 'overworld' : 'nether');
  const result = k => (state[k] === null ? null : state.from === 'nether' ? toOverworld(state[k]) : toNether(state[k]));
  const on = (side, k) => (side !== state.from ? result(k) : state[k] === null ? null : block(state[k]));

  // typing: the box being typed in, which is left alone
  function render(typing) {
    for (const k of ['x', 'z']) {
      const a = inputs[state.from][k], b = inputs[other(state.from)][k];
      if (a !== typing) a.value = state[k] ?? '';
      b.value = result(k) ?? '';
    }
    for (const b of dialog.querySelectorAll('.nether-copy')) b.disabled = on(b.dataset.side, 'x') === null || on(b.dataset.side, 'z') === null;
    const far = ['x', 'z'].some(k => Math.abs(on('overworld', k) ?? 0) > EDGE);
    note.textContent = far ? 'That is past the edge of the world.' : '';
    try { localStorage.setItem('neo-nether', JSON.stringify(state)); } catch {}
  }

  // Typing on the other side turns the calculator around, starting from the numbers shown there.
  function take(side) {
    if (side === state.from) return;
    const x = result('x'), z = result('z');
    Object.assign(state, { from: side, x, z });
  }

  for (const side of ['overworld', 'nether']) for (const k of ['x', 'z']) {
    const input = inputs[side][k];
    input.addEventListener('input', () => { take(side); state[k] = parse(input.value); render(input); });
    input.addEventListener('blur', () => { if (side === state.from && state[k] !== null) input.value = state[k]; });
    input.addEventListener('focus', () => input.select());
    input.addEventListener('paste', e => {
      const set = parseSet(e.clipboardData?.getData('text') || '');
      if (!set) return;
      e.preventDefault();
      Object.assign(state, { from: set.from || side, x: set.x, z: set.z });
      render();
    });
    // Number pads on phones have no minus key.
    input.parentElement.querySelector('button').addEventListener('click', () => {
      take(side);
      if (state[k]) state[k] = -state[k];
      render();
    });
  }

  for (const b of dialog.querySelectorAll('.nether-copy')) b.addEventListener('click', async () => {
    const text = `X: ${on(b.dataset.side, 'x')} Z: ${on(b.dataset.side, 'z')}`;
    try { await navigator.clipboard.writeText(text); b.textContent = 'Copied!'; } catch { b.textContent = text; }
    b.classList.add('done');
    clearTimeout(b._t);
    b._t = setTimeout(() => { b.textContent = 'Copy'; b.classList.remove('done'); }, 1600);
  });
  $('#nether-clear').addEventListener('click', () => {
    state.x = state.z = null;
    render();
    if (matchMedia('(pointer:fine)').matches) inputs[state.from].x.focus();
  });

  // The portal between the two sides, 12 by 16 pixels. The purple moves while the tool is open.
  const portal = $('#nether-portal'), c = portal.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  function draw(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 12; x++) {
      const frame = x < 2 || x > 9 || y < 2 || y > 13;
      const v = Math.sin(x * .9 + Math.sin(y * .6 + t) * 1.6) + Math.sin(y * .8 - t * 1.4 + x * .3);
      c.fillStyle = frame ? ['#150d24', '#21163a', '#2e2150'][(x * 7 + y * 5) % 3] : v > 1 ? '#d9a6ff' : v > .2 ? '#a24bf0' : v > -.8 ? '#7a2bd0' : '#551a9e';
      c.fillRect(x, y, 1, 1);
    }
  }
  let timer = 0;
  new MutationObserver(() => {
    clearInterval(timer);
    if (dialog.open && !still.matches) timer = setInterval(() => { if (!document.hidden) draw(performance.now() / 700); }, 110);
  }).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  draw(0);

  document.getElementById('nether-open').onclick = () => {
    render();
    dialog.showModal();
    if (matchMedia('(pointer:fine)').matches) inputs[state.from].x.focus();
    else dialog.focus();
  };
  dialog.querySelector('.dismiss').onclick = () => {
    dialog.classList.add('closing');
    setTimeout(() => { dialog.close(); dialog.classList.remove('closing'); }, 180);
  };

  window.neoNether = {
    query() {
      const q = new URLSearchParams();
      if (state.x === null && state.z === null) return '';
      q.set('from', state.from);
      for (const k of ['x', 'z']) if (state[k] !== null) q.set(k, state[k]);
      return q.toString();
    },
    run(q) {
      if (!q.has('x') && !q.has('z')) return;
      Object.assign(state, { from: q.get('from') === 'nether' ? 'nether' : 'overworld', x: parse(q.get('x') ?? ''), z: parse(q.get('z') ?? '') });
      render();
    },
  };
  render();
})();
