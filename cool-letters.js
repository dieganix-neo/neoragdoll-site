// Cool Letters: turns text into fancy Unicode styles you can copy and paste
// anywhere (bios, usernames, messages). Every style is built from standard
// Unicode characters, so the result works without any special font.
(() => {
  const A = 65, a = 97, ZERO = 48;
  const cp = String.fromCodePoint;

  // Maps letters (and optionally digits) onto a run of Unicode characters.
  function alphabet(upper, lower, digits, exceptions = {}) {
    return ch => {
      if (exceptions[ch]) return exceptions[ch];
      const c = ch.codePointAt(0);
      if (upper != null && c >= A && c <= 90) return cp(upper + c - A);
      if (lower != null && c >= a && c <= 122) return cp(lower + c - a);
      if (digits != null && c >= ZERO && c <= 57) return cp(digits + c - ZERO);
      return ch;
    };
  }
  function table(from, to) {
    const f = [...from], t = [...to], m = {};
    f.forEach((ch, i) => { m[ch] = t[i]; });
    return ch => m[ch] ?? ch;
  }
  const each = fn => text => [...text].map(fn).join('');
  const combine = mark => text => [...text].map(ch => (ch.trim() ? ch + mark : ch)).join('');

  // A small seeded random generator, so the same text always gets the same glitches.
  function seeded(text) {
    let h = 2166136261;
    for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
    return () => {
      h = Math.imul(h ^ (h >>> 15), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      return ((h ^= h >>> 16) >>> 0) / 4294967296;
    };
  }
  const above = [...'\u030d\u030e\u0304\u0305\u033f\u0311\u0306\u0310\u0352\u0357\u0351\u0307\u0308\u030a\u0342\u0343\u0344\u034a\u034b\u034c\u0303\u0302\u030c\u0350\u0300\u0301\u030b\u030f\u0312\u0313\u0314\u033d\u0309\u0363\u0364\u0365\u0366\u0367\u0368\u0369\u036a\u036b\u036c\u036d\u036e\u036f\u033e\u035b'];
  const middle = [...'\u0315\u031b\u0340\u0341\u0358\u0321\u0322\u0327\u0328\u0334\u0335\u0336\u034f\u035c\u035d\u035e\u035f\u0360\u0362\u0338\u0337\u0361\u0489'];
  const below = [...'\u0316\u0317\u0318\u0319\u031c\u031d\u031e\u031f\u0320\u0324\u0325\u0326\u0329\u032a\u032b\u032c\u032d\u032e\u032f\u0330\u0331\u0332\u0333\u0339\u033a\u033b\u033c\u0345\u0347\u0348\u0349\u034d\u034e\u0353\u0354\u0355\u0356\u0359\u035a\u0323'];
  function zalgo(text, amount) {
    const r = seeded(text);
    const pick = list => list[Math.floor(r() * list.length)];
    return [...text].map(ch => {
      if (!ch.trim()) return ch;
      let out = ch;
      for (let i = 0; i < Math.round(amount * (1 + r() * 4)); i++) out += pick(above);
      for (let i = 0; i < Math.round(amount * r() * 1.5); i++) out += pick(middle);
      for (let i = 0; i < Math.round(amount * (1 + r() * 4)); i++) out += pick(below);
      return out;
    }).join('');
  }

  const upsideDown = table(
    'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890.,\'"?!()[]{}<>&_;',
    'ɐqɔpǝɟƃɥᴉɾʞlɯuodbɹsʇnʌʍxʎz∀ꓭƆᗡƎℲ⅁HIſꓘ˥WNOԀῸᴚS⊥∩ΛMX⅄ZƖᄅƐㄣϛ9ㄥ860˙\',„¿¡)(][}{><⅋‾؛');
  const mirror = table('abcdefgjkpqrstyz?()[]{}<>', 'ɒdɔbɘʇǫꞁʞqpɿꙅƚʏƹ⸮)(][}{><');
  const wingdings = table(
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789',
    ['✌︎', '👌︎', '👍︎', '👎︎', '☜︎', '☞︎', '☝︎', '☟︎', '✋︎', '☺︎', '😐︎', '☹︎', '💣︎', '☠︎', '⚐︎', '🏱︎', '✈︎', '☼︎', '💧︎', '❄︎', '🕆︎', '✞︎', '🕈︎', '✠︎', '✡︎', '☪︎',
      '♋︎', '♌︎', '♍︎', '♎︎', '♏︎', '♐︎', '♑︎', '♒︎', '♓︎', '🙰', '🙵', '●︎', '❍︎', '■︎', '□︎', '◻︎', '❑︎', '❒︎', '⬧︎', '⧫︎', '◆︎', '❖︎', '⬥︎', '⌧︎', '⍓︎', '⌘︎',
      '📁︎', '📂︎', '📄︎', '🗏︎', '🗐︎', '🗄︎', '⌛︎', '🖮︎', '🖰︎', '🖲︎']);
  const morse = {
    a: '.-', b: '-...', c: '-.-.', d: '-..', e: '.', f: '..-.', g: '--.', h: '....', i: '..', j: '.---', k: '-.-', l: '.-..', m: '--',
    n: '-.', o: '---', p: '.--.', q: '--.-', r: '.-.', s: '...', t: '-', u: '..-', v: '...-', w: '.--', x: '-..-', y: '-.--', z: '--..',
    0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.',
    '.': '.-.-.-', ',': '--..--', '?': '..--..', '!': '-.-.--', "'": '.----.', '/': '-..-.', '(': '-.--.', ')': '-.--.-', '&': '.-...',
    ':': '---...', ';': '-.-.-.', '=': '-...-', '+': '.-.-.', '-': '-....-', '_': '..--.-', '"': '.-..-.', '@': '.--.-.',
  };

  const styles = [
    // Fancy
    { name: 'Cursive', group: 'Fancy', fn: each(alphabet(0x1D4D0, 0x1D4EA)) },
    { name: 'Script', group: 'Fancy', fn: each(alphabet(0x1D49C, 0x1D4B6, null, { B: 'ℬ', E: 'ℰ', F: 'ℱ', H: 'ℋ', I: 'ℐ', L: 'ℒ', M: 'ℳ', R: 'ℛ', e: 'ℯ', g: 'ℊ', o: 'ℴ' })) },
    { name: 'Old English', group: 'Fancy', fn: each(alphabet(0x1D504, 0x1D51E, null, { C: 'ℭ', H: 'ℌ', I: 'ℑ', R: 'ℜ', Z: 'ℨ' })) },
    { name: 'Bold Old English', group: 'Fancy', fn: each(alphabet(0x1D56C, 0x1D586)) },
    { name: 'Double-struck', group: 'Fancy', fn: each(alphabet(0x1D538, 0x1D552, 0x1D7D8, { C: 'ℂ', H: 'ℍ', N: 'ℕ', P: 'ℙ', Q: 'ℚ', R: 'ℝ', Z: 'ℤ' })) },
    { name: 'Bold', group: 'Fancy', fn: each(alphabet(0x1D400, 0x1D41A, 0x1D7CE)) },
    { name: 'Italic', group: 'Fancy', fn: each(alphabet(0x1D434, 0x1D44E, null, { h: 'ℎ' })) },
    { name: 'Bold italic', group: 'Fancy', fn: each(alphabet(0x1D468, 0x1D482)) },
    { name: 'Sans bold', group: 'Fancy', fn: each(alphabet(0x1D5D4, 0x1D5EE, 0x1D7EC)) },
    { name: 'Sans italic', group: 'Fancy', fn: each(alphabet(0x1D608, 0x1D622)) },
    { name: 'Typewriter', group: 'Fancy', fn: each(alphabet(0x1D670, 0x1D68A, 0x1D7F6)) },
    // Shapes
    { name: 'Bubbles', group: 'Shapes', fn: each(alphabet(0x24B6, 0x24D0, null, { 0: '⓪', 1: '①', 2: '②', 3: '③', 4: '④', 5: '⑤', 6: '⑥', 7: '⑦', 8: '⑧', 9: '⑨' })) },
    { name: 'Dark bubbles', group: 'Shapes', fn: each(alphabet(0x1F150, 0x1F150, null, { 0: '⓿', 1: '❶', 2: '❷', 3: '❸', 4: '❹', 5: '❺', 6: '❻', 7: '❼', 8: '❽', 9: '❾' })) },
    { name: 'Squares', group: 'Shapes', fn: each(alphabet(0x1F130, 0x1F130)) },
    { name: 'Dark squares', group: 'Shapes', fn: each(alphabet(0x1F170, 0x1F170)) },
    { name: 'Parentheses', group: 'Shapes', fn: each(alphabet(0x249C, 0x249C, null, { 1: '⑴', 2: '⑵', 3: '⑶', 4: '⑷', 5: '⑸', 6: '⑹', 7: '⑺', 8: '⑻', 9: '⑼' })) },
    // Small
    { name: 'Small caps', group: 'Small', fn: each(table('abcdefghijklmnopqrstuvwxyz', 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ')) },
    { name: 'Tiny', group: 'Small', fn: text => each(table('abcdefghijklmnopqrstuvwxyz0123456789+-=()', 'ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖᑫʳˢᵗᵘᵛʷˣʸᶻ⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾'))(text.toLowerCase()) },
    { name: 'Vaporwave', group: 'Small', fn: each(ch => (ch === ' ' ? '\u3000' : ch >= '!' && ch <= '~' ? cp(ch.codePointAt(0) + 0xFEE0) : ch)) },
    // Silly
    { name: 'Upside down', group: 'Silly', fn: text => [...each(upsideDown)(text)].reverse().join('') },
    { name: 'Mirror', group: 'Silly', fn: text => [...each(mirror)(text)].reverse().join('') },
    { name: 'Glitch', group: 'Silly', fn: text => zalgo(text, .5) },
    { name: 'Zalgo', group: 'Silly', fn: text => zalgo(text, 1.6) },
    { name: 'Wingdings', group: 'Silly', fn: each(wingdings) },
    // Lines
    { name: 'Strikethrough', group: 'Lines', fn: combine('\u0336') },
    { name: 'Underline', group: 'Lines', fn: combine('\u0332') },
    { name: 'Double underline', group: 'Lines', fn: combine('\u0333') },
    { name: 'Slashed', group: 'Lines', fn: combine('\u0338') },
    { name: 'Hearts', group: 'Lines', fn: text => [...text].map(ch => (ch.trim() ? ch + '♥' : ch)).join('').replace(/♥$/, '') },
    // Frames
    { name: 'Gamer tag', group: 'Frames', fn: text => `꧁༺ ${text} ༻꧂` },
    { name: 'Shooting star', group: 'Frames', fn: text => `★彡 ${text} 彡★` },
    { name: 'Sparkles', group: 'Frames', fn: text => `✧･ﾟ: *✧･ﾟ:* ${text} *:･ﾟ✧*:･ﾟ✧` },
    { name: 'Wavy', group: 'Frames', fn: text => `•´¯\`•. ${text} .•´¯\`•` },
    // Codes
    { name: 'Morse code', group: 'Codes', fn: text => text.toLowerCase().split(/\s+/).filter(Boolean).map(w => [...w].map(ch => morse[ch] || '').filter(Boolean).join(' ')).join(' / ') },
    { name: 'Binary', group: 'Codes', fn: text => [...new TextEncoder().encode(text)].map(b => b.toString(2).padStart(8, '0')).join(' ') },
  ];

  window.coolLetters = { styles };

  const $ = s => document.querySelector(s);
  const dialog = $('#letters-dialog');
  if (!dialog) return;
  const input = $('#letters-input'), list = $('#letters-list'), chips = $('#letters-groups');
  const DEFAULT = 'Neo Ragdoll';
  try { input.value = localStorage.getItem('neo-letters') || DEFAULT; } catch { input.value = DEFAULT; }
  let group = 'All';

  const COLOURS = ['purple', 'cyan', 'gold', 'green', 'pink', 'orange', 'blue', 'red'];
  const groups = ['All', ...new Set(styles.map(s => s.group))];
  chips.innerHTML = groups.map(g => `<button type="button" class="${g === 'All' ? 'on' : ''}" data-group="${g}">${g}</button>`).join('');
  chips.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    group = b.dataset.group;
    for (const c of chips.children) c.classList.toggle('on', c === b);
    render();
  });

  // One row per style: its name, the converted text, and a copy button.
  list.innerHTML = styles.map((s, i) => `
    <li data-group="${s.group}" data-c="${COLOURS[groups.indexOf(s.group) % COLOURS.length]}">
      <span class="letters-name">${s.name}</span>
      <output class="letters-out" id="letters-out-${i}"></output>
      <button type="button" class="letters-copy" data-i="${i}" aria-label="Copy ${s.name}">Copy</button>
    </li>`).join('');

  function render() {
    const text = input.value || DEFAULT;
    styles.forEach((s, i) => {
      const out = document.getElementById('letters-out-' + i);
      out.textContent = s.fn(text);
      out.parentElement.hidden = group !== 'All' && s.group !== group;
    });
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const t = document.createElement('textarea');
      t.value = text;
      t.style.cssText = 'position:fixed;opacity:0';
      document.body.append(t);
      t.select();
      const ok = document.execCommand('copy');
      t.remove();
      return ok;
    }
  }
  list.addEventListener('click', async e => {
    const row = e.target.closest('li');
    if (!row) return;
    const btn = row.querySelector('.letters-copy');
    const text = row.querySelector('.letters-out').textContent;
    const ok = await copy(text);
    btn.textContent = ok ? 'Copied ✓' : 'Select it';
    btn.classList.toggle('done', ok);
    clearTimeout(btn._t);
    btn._t = setTimeout(() => {
      btn.textContent = 'Copy';
      btn.classList.remove('done');
    }, 1400);
  });

  input.addEventListener('input', () => {
    try { localStorage.setItem('neo-letters', input.value); } catch {}
    render();
  });

  const close = () => {
    dialog.classList.add('closing');
    setTimeout(() => {
      dialog.close();
      dialog.classList.remove('closing');
    }, 180);
  };
  $('#letters-open').addEventListener('click', () => {
    render();
    dialog.showModal();
    input.focus();
    input.select();
  });
  dialog.querySelector('.dismiss').addEventListener('click', close);
  dialog.addEventListener('cancel', e => {
    e.preventDefault();
    close();
  });
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
  });
})();
