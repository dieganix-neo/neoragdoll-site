// Turns the tool buttons into glass cards: a tiny live screen of the tool, a pixel icon, the name and
// one line underneath. The line shows something real when there is something to show (typing record,
// puzzle rating, players online), and a card glows while something is happening.
//
// Everything but the fancy letters is drawn on a grid of 2px squares, so it stays sharp next to the pixel font.
// To keep it light, screens draw only while they can be seen, and stop while a tool is open.
// A button without an entry in ICONS keeps its own svg as the icon (NEO Clips does, to show its smooth logo).
(() => {
  const read = (key, fallback = null) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  const COLOURS = { w: '#f4f6ff', s: '#8b93ad', k: '#2b3147', r: '#ff3346', o: '#ff9a3d', y: '#ffd84d', g: '#4fd46b', d: '#23894a', c: '#5fd8ff', b: '#4f86ff', p: '#b48cff', n: '#9a6238', e: '#a81c38', M: '#6a605d', C: '#fdf4e6' };

  // ---------- icons, 12 by 12 ----------
  const ICONS = {
    letters: `............ ....rr...... ...rrrr..... ...r..r..... ..rr..rr.... ..rrrrrr.... .rr....rr... .rr....rr... ............ .ppp.ccc.yyy .ppp.ccc.yyy ............`,
    units: `............ .........yy. ........yyyy .......yyoyy ......yyoyy. .....yyyyy.. ....yyoyy... ...yyoyy.... ..yyyyy..... .yyoyy...... .yyyy....... ..yy........`,
    convert: `............ .......c.... .......cc... .cccccccccc. .cccccccccc. .......cc... ....p..c.... ...pp....... .pppppppppp. .pppppppppp. ...pp....... ....p.......`,
    compress: `.....gg..... .....gg..... ...gggggg... ....gggg.... .....gg..... .wwwwwwwwww. .wwwwwwwwww. .....gg..... ....gggg.... ...gggggg... .....gg..... .....gg.....`,
    background: `wswswsnswsws swswswnggwsw wswswsngwsws swrrrwnrrrsw wrrrrrrrrrrs srwwrrrrrrrw wrwrrrrrrrrs srrrrrrrrrrw wrrrrrrrrrrs swrrrrrrrrsw wsrrrrrrrrws swswrrsrrwsw`,
    video: `............ .rrrrrrrrrr. rrrrrrrrrrrr rrrrwrrrrrrr rrrrwwwrrrrr rrrrwwwwwrrr rrrrwwwwwrrr rrrrwwwrrrrr rrrrwrrrrrrr rrrrrrrrrrrr .rrrrrrrrrr. ............`,
    chess: `.....ww..... ....wwww.... ...wwkwww... ..wwwwwwww.. .wwwwwwwww.. .www.wwwww.. ....wwwww... ...wwwww.... ...wwwwww... ............ ..wwwwwwww.. .ssssssssss.`,
    rank: `.oooooooooo. .oyyyyyyyyo. .oyyynnyyyo. .oyynyynyyo. .oynyyyynyo. .oyyynnyyyo. .oyynyynyyo. .oynyyyynyo. ..oyyyyyyo.. ...oyyyyo... ....oyyo.... .....oo.....`,
    seed: `............ .ddggddggdd. .dggggggggd. .ggbbbbgggg. .gbbbbbbgrg. .gbbbbbrrrg. .ggbbbgyrgg. .gggggyyggg. .ggyyyyyggg. .dgyyygggnd. .ddgggggnnd. ............`,
    nether: `............ .kskkkksskk. .kkpppppwks. .skpwpppppk. .kkppppwpkk. .kspppppppk. .kkpwpppwkk. .skppppppks. .kkpppwppkk. .kspwppppsk. .kkskkkskkk. ............`,
    xray: `ssssssssssss skkkkskkkkks skcckskkkkks skcckskkyyks ssssssskyyks skkkkksskkks skkkkkskkkks skgkkkskrrks skggkksrrrks skggkkskrkks skkkkkskkkks ssssssssssss`,
    world: `............ .....gg..... ...gggggg... .ggggggdggg. gggdgggggggg nngggggggsss nnnngggsssss nnnnnnssssss nnknnnssskss .nnnnnsssss. ...nnnsss... .....ns.....`,
    marrow: `...kkkkkk... ..kkkkkkkk.. ...yyyyyy... ..kkkkkkkk.. ..kkrrrrkk.. ..krrwwrrk.. ..krrwwrrk.. ..kkrrrrkk.. ..kkkkkkkk.. ....ssss.... ..bbbyybbb.. .bbbbyybbbb.`,
    ragdoll: `....wwww.... ...wwwwww... ...wwwwww... ....wwww.... ..wwwwwwww.. .ww.wwww.ww. .ww.wwww.ww. .w..wwww..w. ....wwww.... ....w..w.... gggww..wwggg dddddddddddd`,
    flight: `............ .....ww..... .....ww..... ....bbww.... ....wwww.... ..rwwwwwwr.. rrwwwwwwwwrr rwwwwwwwwwwr .....ww..... .....ww..... ....rwwr.... ...rr..rr...`,
    type: `............ ............ ssssssssssss skykskskskss ssssssssssss sskskskyksks ssssssssssss skskskskskss ssssssssssss sskyyyyyykss ssssssssssss ............`,
    notes: `............ ..yyyyyyyy.. ..yyyyyyyy.. ..ynnnnnny.. ..yyyyyyyy.. ..ynnnnnny.. ..yyyyyyyy.. ..ynnnyyyy.. ..yyyyyooo.. ..yyyyyoo... ..yyyyyo.... ............`,
    reaction: `.......yyy.. ......yyy... .....yyy.... ....yyy..... ...yyy...... ..yyyyyyyy.. .yyyyyyyy... .....yyy.... ....yyy..... ...yyy...... ...yy....... ..yy........`,
    cps: `...yy....... y..yy..y.... .y.....y.... ...ww....... ...ww....... yy.wwww..... yy.wwwwww... ...wwwwwww.. .wwwwwwwww.. .wwwwwwwww.. ..wwwwwww... ...sssss....`,
    krillion: `............ .......r..r. ........rr.. ....rrrrr... ..rrprprrr.. .rprprrrwkr. .rprrr.rrrr. .rrr...r.r.. rrr...r.r... r.rr........ ...r........ ............`,
    server: `............ .ssssssssss. .skkkkkkkks. .skgkkwwwks. .skkkkkkkks. .ssssssssss. .skkkkkkkks. .skgkkwwwks. .skkkkkkkks. .ssssssssss. ..kk....kk.. ............`,
    codes: `............ ....cccc.... ..cccccccc.. .cccccccccc. .ccccccccwc. .cccccccwwc. .cwwcccwwcc. .ccwwcwwccc. ..ccwwwccc.. ...ccwccc... ....cccc.... .....cc.....`,
    clicker: `..y..y..y... ...y.y.y.... ............ .yy.w....... ....ww...... ...ywww..... ..y.wwww.... ....wwwww... ....wwwwww.. ....wwww.... ....w.ww.... .......ww...`,
    timer: `....cccc.... .....cc...c. ...cccccc.cc ..cckkkkccc. .cckkkwkkcc. .ckkkkwkkkc. .ckkkkwkkkc. .ckkkkwwwkc. .cckkkkkkcc. ..cckkkkcc.. ...cccccc... ............`,
    pinnednote: `.....rr..... ....rwrr.... ....rrre.... yyyyyeeyyyyy yyyyyyyyyyyy yynnnnnnnnyy yyyyyyyyyyyy yynnnnnnyyyy yyyyyyyyyooo yynnnyyyyooo yyyyyyyyyoo. yyyyyyyyyo..`,
    pin: `..wrrrree... ..wrrrree... ...wrree.... ...wrree.... ...wrree.... ..wrrrree... .wrrrrrree.. .eeeeeeeee.. .....s...... .....s...... .....s...... .....s......`,
    macro: `............ ...cccccc.c. ..c......cc. .c......ccc. .c...rr..... c...rrrr...c c...rrrr...c c....rr....c .c........c. .c........c. ..c......c.. ...cccccc...`,
    launcher: `gggggggggggg gdgggdggggdg ggdgdggdgggg dngndnddngnd nnnnnnnnnnnn nnsnnnnnnnnn nnnnnnnsnnnn nnnnnnnnnsnn nnsnnnnnnnnn nnnnnnnsnnnn nsnnnnnnnnnn nnnnnnsnnnnn`,
  };

  // The mini games are drawn like the tools
  Object.assign(ICONS, {
    games: `............ ............ .yyyy....... .yyyyyyyyyy. .yyyyyyyyyy. .oooooooooo. .okkooooroo. .kkkkoocoog. .okkooooyoo. .oooooooooo. .oooooooooo. ............`,
    'game-blocks': `............ ....pppp.... ....pppp.... ..pppppppp.. ..pppppppp.. ............ yyyy....cccc yyyy....cccc yyyyrrrrcccc yyyyrrrrcccc rrrrrrrrcccc rrrrrrrrcccc`,
    'game-snake': `............ .gggggggg... .gggggggg... .......gg... ..ggggggg... ..ggggggg... ..gg........ ..ggggggg.r. ..gggggkg.rr ............ ............ ............`,
    'game-2048': `cccccc.bbbbb cccccc.bbbbb cccccc.bbbbb cccccc.bbbbb cccccc.bbbbb ............ yyyyyy.rrrrr yyyyyy.rrrrr yyyyyy.rrrrr yyyyyy.rrrrr yyyyyy.rrrrr yyyyyy.rrrrr`,
    'game-minesweeper': `............ .....ww..... ..w.bbbb.w.. ...bbbbbb... ..bbwwbbbb.. .wbbwwbbbbw. .wbbbbbbbbw. ..bbbbbbbb.. ...bbbbbb... ..w.bbbb.w.. .....ww..... ............`,
    'game-flappy-cat': `............ ..s......s.. ..ss....ss.. ..ssssssss.. ..ssssssss.. w.sbbssbbs.w wwsbbssbbsww wwwsskksswww .wwwsssswww. ...wwwwww... ....wwww.... ............`,
    'game-caped-cat': `............ ..M......M.. ..MM....MM.. ..MMMMMMMM.. .CMCCMMCCMC. CMMMMMMMMMMC CMbbMMMMbbMC CMbbMssMbbMC .CMMMssMMMC. ..CCMMMMCC.. rryyyyyyyyrr rrrrrrrrrrrr`,
    'game-nine-lives': `............ ..gggggggg.. .gggggggggg. .ggggkggggg. .grrggggrrg. .grrggggrrg. .gggggggggg. .gkwkwkwkgg. .ggkwkwkkgg. ..gggggggg.. ...pppppp... ..pppppppp..`,
    'game-deep-miner': `...cccccc... ..cc....cc.. .........cc. ........n.cc .......nn..c ......nn...c .....nn....c ....nn.....c ...nn....... ..nn........ .nn......... ............`,
  });

  // ---------- small drawing helpers ----------
  const FONT = '"NEO Pixel 8",monospace';
  const box = (c, x, y, w, h, colour) => { c.fillStyle = colour; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const text = (c, s, x, y, colour = '#f4f6ff', size = 8, align = 'left') => {
    c.font = `${size}px ${FONT}`;
    const wide = c.measureText(s).width;
    c.fillStyle = colour;
    c.fillText(s, Math.round(align === 'center' ? x - wide / 2 : align === 'right' ? x - wide : x), Math.round(y));
    return wide;
  };
  const picture = (c, rows, x, y, size = 1) => rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (COLOURS[row[i]]) box(c, x + i * size, y + j * size, size, size, COLOURS[row[i]]); });
  const rows = s => s.trim().split(/\s+/);
  const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
  const pick = (list, t, every) => list[Math.floor(t / every) % list.length];
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  // Rolling hills that repeat every `size` cells, so a map can drift forever.
  const land = (x, y, size) => {
    const a = x / size * Math.PI * 2, b = y / size * Math.PI * 2;
    return .5 + .2 * Math.sin(a * 2 + Math.sin(b) * 1.7) + .17 * Math.sin(b * 2 - Math.cos(a) * 2) + .13 * Math.sin(a * 5 + b * 3) + .08 * Math.cos(b * 6 - a * 2);
  };
  const saved = new Map();   // pictures that never change are drawn once
  const once = (name, w, h, paint) => {
    const key = name + w + 'x' + h;
    if (!saved.has(key)) {
      const s = document.createElement('canvas'); s.width = w; s.height = h;
      paint(s.getContext('2d')); saved.set(key, s);
    }
    return saved.get(key);
  };

  const APPLE = rows(`........nn.... .......nnggg.. .......nggggg. ..rrrr.nggrr.. .rrrrrrnrrrrr. rrwwrrrrrrrrrr rwwrrrrrrrrrrr rwwrrrrrrrrrrr rwrrrrrrrrrrrr rrrrrrrrrrrrrr rrrrrrrrrrrrrr .rrrrrrrrrrrr. .rrrrrrrrrrrr. ..rrrrrrrrrr.. ...rrr..rrr...`);
  const POINTER = rows(`w....... ww...... www..... wwww.... wwwww... wwwwww.. wwwwwww. wwww.... w..ww... ...ww...`);
  const online = { count: null, up: null, max: 20 };   // the Minecraft server: players, running or not, places. null until known

  // ---------- the screens: (context, seconds, width, height) ----------
  const SCREENS = {
    // Not pixel art: these are the tool's own styles, in the normal font its list uses.
    letters(c, t, w, h) {
      const all = window.coolLetters?.styles;
      if (!all) return;
      const pages = [['Cursive', 'Bold Old English', 'Bubbles', 'Sans bold'], ['Double-struck', 'Script', 'Upside down', 'Vaporwave'], ['Old English', 'Small caps', 'Hearts', 'Typewriter']];
      const p = t % 3.5;
      c.globalAlpha = still.matches ? 1 : clamp(Math.min(p, 3.5 - p) * 3);
      c.fillStyle = '#f4f6ff'; c.textAlign = 'center'; c.textBaseline = 'middle';
      pick(pages, t, 3.5).forEach((name, i) => {
        const s = all.find(k => k.name === name).fn('Cool Letters');
        c.font = '12px system-ui,sans-serif';
        const size = Math.min(12, 12 * (w - 16) / c.measureText(s).width);
        c.font = `${size}px system-ui,sans-serif`;
        c.fillText(s, w / 2, 3 + (h - 6) / 4 * (i + .5));
      });
      c.globalAlpha = 1; c.textAlign = 'start'; c.textBaseline = 'alphabetic';
    },
    units(c, t, w, h) {
      const [a, b] = pick([['5 lb', '2.27 kg'], ['6 ft', '1.83 m'], ['70 mph', '113 km/h'], ['20 °C', '68 °F'], ['1 gal', '4.55 L']], t, 2.4);
      const show = clamp((t % 2.4) * 2.5);
      text(c, a, w / 2, 20, '#aab3cf', 8, 'center');
      text(c, b.slice(0, Math.ceil(b.length * show)), w / 2, 43, '#ffd84d', 16, 'center');
      const slide = Math.floor(t * 8) % 20;
      box(c, 0, h - 18, w, 18, '#3a2f12');
      for (let x = -slide, i = 0; x < w; x += 4, i++) box(c, x, h - 18, 1, i % 5 ? 5 : 10, '#ffd84d');
    },
    convert(c, t, w, h) {
      const [a, b] = pick([['PNG', 'JPG'], ['MOV', 'MP4'], ['WAV', 'MP3'], ['HEIC', 'PNG']], t, 3);
      const page = (x, name, colour, on) => { box(c, x, 18, 34, 42, on ? colour : '#39415c'); box(c, x + 26, 18, 8, 8, '#0a0d18'); box(c, x + 26, 18, 2, 8, '#ffffff50'); box(c, x + 26, 24, 8, 2, '#ffffff50'); text(c, name, x + 17, 47, on ? '#071018' : '#8b93ad', 8, 'center'); };
      const p = t % 3, mid = w / 2;
      page(mid - 58, a, '#5fd8ff', true); page(mid + 24, b, '#b48cff', p > 1.4);
      for (let i = 0; i < 5; i++) { const on = Math.floor(p * 6) % 5 >= i || p > 1.4; box(c, mid - 16 + i * 7, 37, 4, 4, on ? '#f4f6ff' : '#ffffff28'); }
    },
    compress(c, t, w, h) {
      const p = clamp((t % 4 - .6) / 1.8), e = p * p * (3 - 2 * p), size = 44 - 26 * e, mid = w / 2 - 28;
      box(c, mid - size / 2, h / 2 - size / 2, size, size, '#4fd46b'); box(c, mid - size / 2 + 3, h / 2 - size / 2 + 3, size - 6, size - 6, '#1d5a35');
      const d = 27 - 11 * e;
      for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { box(c, mid + x * d - 2, h / 2 + y * d - 2, 4, 4, '#f4f6ff'); }
      text(c, (24 - 20.8 * e).toFixed(1), w / 2 + 8, 40, '#f4f6ff', 16); text(c, 'MB', w / 2 + 8, 54, '#8b93ad');
    },
    background(c, t, w, h) {
      const p = t % 5, cut = p < 1 ? 0 : p < 3 ? (p - 1) / 2 * w : w;
      const room = once('room', w, h, r => {
        box(r, 0, 0, w, h, '#28477c'); box(r, 0, h - 26, w, 26, '#2c7a43');
        for (let x = 0; x < w; x += 8) box(r, x, h - 28 - hash(x, 1) * 12, 8, 14, '#23894a');
        box(r, w - 34, 9, 14, 14, '#ffd84d'); box(r, 14, 14, 22, 5, '#f4f6ff'); box(r, 19, 10, 11, 4, '#f4f6ff');
      });
      const squares = once('squares', w, h, r => { for (let y = 0; y < h; y += 6) for (let x = 0; x < w; x += 6) box(r, x, y, 6, 6, (x + y) / 6 % 2 ? '#8b93ad' : '#6f7792'); });
      c.drawImage(room, 0, 0);
      if (cut) c.drawImage(squares, 0, 0, Math.round(cut), h, 0, 0, Math.round(cut), h);
      picture(c, APPLE, w / 2 - 28, h - 68, 4);
      if (cut && cut < w) box(c, cut, 0, 2, h, '#ff3346');
    },
    video(c, t, w, h) {
      const x = Math.abs((t * 26) % ((w - 16) * 2) - (w - 16)), y = Math.abs((t * 19) % 72 - 36);
      const dusk = once('dusk', w, h, r => { ['#1c1440', '#38205a', '#6a2a62', '#a83a58', '#e0604a'].forEach((k, i) => box(r, 0, i * 12, w, 12, k)); box(r, 0, 52, w, h, '#0f0c1f'); for (let i = 0; i < w; i += 10) { const b = 8 + hash(i, 5) * 20; box(r, i, 56 - b, 9, b, '#0f0c1f'); } });
      c.drawImage(dusk, 0, 0);
      box(c, x, y, 16, 16, '#ffd84d'); box(c, x + 4, y + 5, 2, 3, '#1c1440'); box(c, x + 10, y + 5, 2, 3, '#1c1440'); box(c, x + 4, y + 10, 8, 2, '#1c1440');
      box(c, 0, h - 16, w, 16, '#05060dcc'); box(c, 8, h - 11, 2, 6, '#f4f6ff'); box(c, 12, h - 11, 2, 6, '#f4f6ff');
      box(c, 22, h - 9, w - 30, 2, '#ffffff40'); box(c, 22, h - 9, (w - 30) * ((t % 12) / 12), 2, '#ff3346'); box(c, 21 + (w - 30) * ((t % 12) / 12), h - 11, 3, 6, '#ff3346');
    },
    chess(c, t, w, h) {
      // The Opera Game, Paul Morphy, Paris 1858.
      const moves = 'e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5 c3b5 c6b5 c4b5 b8d7 e1c1 a8d8 d1d7 d8d7 h1d1 e7e6 b5d7 f6d7 b3b8 d7b8 d1d8'.split(' ');
      const n = Math.min(moves.length, Math.floor(t / 1.1) % (moves.length + 5));
      const at = s => (8 - s[1]) * 8 + 'abcdefgh'.indexOf(s[0]);
      const b = [...'rnbqkbnrpppppppp' + ' '.repeat(32) + 'PPPPPPPPRNBQKBNR'];
      let from = -1, to = -1;
      for (const m of moves.slice(0, n)) {
        from = at(m.slice(0, 2)); to = at(m.slice(2)); b[to] = b[from]; b[from] = ' ';
        if (m === 'e1c1') { b[59] = 'R'; b[56] = ' '; }
      }
      const left = Math.round(w / 2 - 40), up = Math.max(0, Math.round(h / 2 - 40)), glyph = { p: '♟', r: '♜', n: '♞', b: '♝', q: '♛', k: '♚' };
      for (let i = 0; i < 64; i++) {
        const x = left + i % 8 * 10, y = up + Math.floor(i / 8) * 10;
        box(c, x, y, 10, 10, i === from || i === to ? '#c9a93a' : (i % 8 + (i >> 3)) % 2 ? '#3e5a8f' : '#9fb4dc');
        if (b[i] !== ' ') text(c, glyph[b[i].toLowerCase()], x + 5, y + 8, b[i] < 'a' ? '#ffffff' : '#0b0f1d', 8, 'center');
      }
      const good = clamp(.5 + n * .013);
      const tall = Math.min(h, 80); box(c, left - 8, up, 4, tall, '#1a2033'); box(c, left - 8, up + tall * (1 - good), 4, tall * good, '#f4f6ff');
    },
    rank(c, t, w, h) {
      // A rating climbs game by game, and the badge changes each time it passes the next line.
      const games = [0, 7, 4, 12, 20, 16, 27, 35, 31, 41, 49], tiers = [['#c47a45', '#7d4526'], ['#c3cbe0', '#6f7a99'], ['#ffd84d', '#b67c16'], ['#5fd8ff', '#2467a8']];
      const p = still.matches ? 10 : Math.min(games.length - 1, t % 7.5 * 2), n = Math.floor(p), value = games[n] + ((games[n + 1] ?? games[n]) - games[n]) * (p - n);
      const tier = [14, 28, 42].filter(line => value >= line).length, [light, dark] = tiers[tier];
      const left = 64, right = w - 12, base = h - 13, wide = right - left, at = i => left + wide * i / (games.length - 1);
      [14, 28, 42].forEach((line, i) => { for (let x = left; x < right; x += 6) box(c, x, base - line * 1.15, 3, 1, value >= line ? tiers[i + 1][0] : '#2b3147'); });
      box(c, left, base + 3, wide, 1, '#2b3147');
      for (let x = 0; x <= wide * p / (games.length - 1); x += 1) {
        const g = x / wide * (games.length - 1), i = Math.floor(g), v = games[i] + ((games[i + 1] ?? games[i]) - games[i]) * (g - i), y = Math.round(base - v * 1.15);
        box(c, left + x, y, 1, base + 3 - y, light + '26'); box(c, left + x, y - 1, 1, 2, light);
      }
      for (let i = 0; i <= n; i++) box(c, at(i) - 1, base - games[i] * 1.15 - 2, 3, 3, '#f4f6ff');
      // the shield, with one more chevron for each rank
      const up = [14, 28, 42].some(line => value >= line && value < line + 4) && Math.floor(t * 8) % 2;
      const edge = up ? '#ffffff' : light, X = 14, Y = 17 - (up ? 1 : 0);
      for (let j = 0; j < 44; j++) { const cut = j < 2 ? 2 - j : j < 26 ? 0 : Math.round((j - 26) * .95); box(c, X + cut, Y + j, 36 - cut * 2, 1, edge); if (j > 1 && j < 41) box(c, X + cut + 2, Y + j, 32 - cut * 2, 1, j < 20 ? dark : dark + 'c0'); }
      for (let k = 0; k <= tier; k++) for (let i = 0; i < 9; i++) { const y = Y + 17 + tier * 3 - k * 6 + i; box(c, X + 17 - i, y - 4, 2, 3, '#f4f6ff'); box(c, X + 17 + i, y - 4, 2, 3, '#f4f6ff'); }
    },
    seed(c, t, w, h) {
      const N = 128;
      const map = once('seed', N * 2, N, r => {
        for (let y = 0; y < N / 2; y++) for (let x = 0; x < N; x++) {
          const v = land(x, y, 64), m = land(y + 20, x + 9, 64);
          box(r, x * 2, y * 2, 2, 2, v < .34 ? '#243f8f' : v < .43 ? '#3563c4' : v < .47 ? '#e3d38a' : m > .66 ? '#d9b765' : m < .32 ? '#e9f1f7' : v > .74 ? '#7d8794' : m > .5 ? '#2f7a3a' : '#69ad4b');
        }
      });
      const ox = Math.floor(t * 5) % N, oy = Math.floor(t * 2) % N;
      for (let y = -oy; y < h; y += N) for (let x = -ox; x < w; x += N) c.drawImage(map, 0, 0, N, N, x, y, N, N);
      [[24, 30, 'r'], [70, 74, 'y'], [104, 20, 'p'], [52, 112, 'c']].forEach(([x, y, k]) => { for (let a = x - ox - N; a < w; a += N) for (let b = y - oy - N; b < h; b += N) { box(c, a - 1, b - 1, 8, 8, '#05060d'); box(c, a, b, 6, 6, COLOURS[k]); box(c, a + 2, b + 2, 2, 2, '#ffffff'); } });
      const x = Math.round(w / 2), y = h / 2; box(c, x - 5, y, 11, 1, '#fff'); box(c, x, y - 5, 1, 11, '#fff');
    },
    xray(c, t, w, h) {
      const ore = ['c', 'g', 'y', 'r', 'o'];
      const cell = (x, y) => hash(x + 3, y + 8) > .7 ? ore[Math.floor(hash(x, y + 40) * 5)] : '';
      const paint = stone => r => { for (let y = 0; y < h / 16; y++) for (let x = 0; x < w / 16; x++) {
        const k = cell(x, y), X = x * 16, Y = y * 16;
        if (stone) { box(r, X, Y, 16, 16, '#5b6170'); for (let i = 0; i < 9; i++) box(r, X + Math.floor(hash(x + i, y) * 7) * 2, Y + Math.floor(hash(x, y + i * 3) * 7) * 2, 4, 2, i % 2 ? '#6d7484' : '#4b505e'); box(r, X, Y + 15, 16, 1, '#3f4450'); box(r, X + 15, Y, 1, 16, '#3f4450'); }
        else if (k) { box(r, X, Y, 16, 16, COLOURS[k] + '30'); box(r, X, Y, 16, 1, COLOURS[k]); box(r, X, Y + 15, 16, 1, COLOURS[k]); box(r, X, Y, 1, 16, COLOURS[k]); box(r, X + 15, Y, 1, 16, COLOURS[k]); }
        if (k && !stone) for (const [a, b] of [[4, 3], [9, 5], [3, 9], [8, 10]]) box(r, X + a, Y + b, 3, 3, COLOURS[k]);
      } };
      c.drawImage(once('ores', w, h, paint(false)), 0, 0);
      const p = t % 6, cut = Math.round(w * (p < 2.4 ? p / 2.4 : p < 4 ? 1 : 1 - (p - 4) / 2));
      if (cut < w) { c.drawImage(once('stone', w, h, paint(true)), cut, 0, w - cut, h, cut, 0, w - cut, h); box(c, cut, 0, 2, h, '#5fd8ff'); }
    },
    marrow(c, t, w, h) {
      // A dark platform. The Signalman comes closer each time the lights fail: green, amber, red.
      const p = t % 12, near = p < 4 ? 0 : p < 8 ? 1 : 2, off = p % 4 > 3.7 || (p > 6 && p < 6.2), mid = Math.round(w * .5), floor = Math.round(h * .7), lamp = ['#4fd46b', '#ffb52e', '#ff3346'][near], glow = ['#4fd46b', '#ffb52e', '#ff3346'][near];
      box(c, 0, 0, w, h, '#0a0d0c'); for (let i = 0; i < 6; i++) { const k = i * i * 1.9, x = mid - 12 - k * 2.2, W = 24 + k * 4.4; if (x < -W) break; box(c, x, 14 - k * .4, W, 2, off ? '#10140f' : '#2c3429'); }
      for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const d = 1 + i * i * .28, x = mid + s * (14 + i * 11 + d), H = 14 + i * 7; box(c, s > 0 ? x : x - 9, floor - H, 9, H, off ? '#0e1110' : i % 2 ? '#39402f' : '#454c39'); box(c, s > 0 ? x : x - 9, floor - H * .55, 9, Math.max(2, H * .12), off ? '#180a0b' : '#6e1a1e'); }
      box(c, 0, floor, w, h - floor, off ? '#0b0d0c' : '#1d211d'); for (let i = 0; i < 12; i++) box(c, mid + 8 + i * 9, floor + i * 3, 10, 2, off ? '#2a230a' : '#b08a1e');
      if (!off) { const z = [1, 1.7, 3][near], H = Math.round(26 * z), x = mid - Math.round(4 * z), y = floor + Math.round(6 * z) - H, u = Math.max(1, Math.round(z)); c.globalAlpha = .16; box(c, x - 14 * z, y - 8 * z, 36 * z, 26 * z, glow); box(c, x - 7 * z, y - 4 * z, 22 * z, 16 * z, glow); c.globalAlpha = 1; box(c, x, y, 8 * z, 7 * z, '#14161a'); box(c, x - z, y - 2 * z, 10 * z, 2 * z, '#1c2030'); box(c, x + 2 * z, y + 1.5 * z, 4 * z, 4 * z, lamp); box(c, x + 3 * z, y + 2 * z, 2 * u, 2 * u, '#ffffff'); box(c, x - z, y + 8 * z, 10 * z, 15 * z, '#1c2030'); box(c, x - 3 * z, y + 9 * z, 2 * z, 13 * z, '#161a28'); box(c, x + 9 * z, y + 9 * z, 2 * z, 13 * z, '#161a28'); box(c, x + 3.5 * z, y + 10 * z, u, u, '#c8a048'); box(c, x + 3.5 * z, y + 14 * z, u, u, '#c8a048'); }
    },
    ragdoll(c, t, w, h) {
      // The white guy by his oak. Now and then the meadow opens and he is gone, and a new one drops in from above.
      const g = Math.round(h * .74), p = t % 9, open = p > 5 && p < 7.4, x = Math.round(w * .56), man = (y, up) => { box(c, x - 6, y - 38, 12, 12, '#f4f6ff'); box(c, x - 8, y - 26, 16, 16, '#f4f6ff'); box(c, x - 8, y - 10, 6, 10, '#dfe4f2'); box(c, x + 2, y - 10, 6, 10, '#dfe4f2'); for (const s of [-1, 1]) box(c, s > 0 ? x + 8 : x - 12, up ? y - 38 : y - 26, 4, 14, '#dfe4f2'); };
      box(c, 0, 0, w, h, '#8cc4ea'); for (let i = 0; i < 3; i++) { const q = Math.round((w + 60) - (t * (5 + i * 2) + i * 83) % (w + 100)); box(c, q, 8 + i * 10, 28, 6, '#f4f6ff'); box(c, q + 6, 4 + i * 10, 14, 4, '#f4f6ff'); }
      for (let i = 0; i < w / 2; i++) { const H = Math.round(14 + 8 * Math.sin(i * .07) + 4 * Math.sin(i * .16 + 1)); box(c, i * 2, g - H, 2, H, '#4f9a45'); }
      box(c, 0, g, w, h - g, '#357a34'); for (let i = 0; i < w / 6; i++) box(c, i * 6 + (Math.sin(t * 1.6 + i * .4) > .3 ? 2 : 0), g - 4, 2, 4, '#4fae4a');
      box(c, x + 14, 0, 16, g + 2, '#6b4429'); box(c, x + 18, 0, 2, g, '#54331d'); box(c, x + 25, 10, 2, g - 10, '#54331d'); box(c, x - 14, 0, 74, 14, '#2f7d43'); box(c, x - 6, 14, 20, 4, '#2f7d43'); box(c, x + 34, 14, 22, 5, '#4fae4a'); box(c, x - 4, 2, 20, 4, '#4fae4a');
      if (open) { box(c, x - 18, g, 32, h - g, '#2a1a10'); box(c, x - 18, g, 3, 14, '#4fae4a'); box(c, x + 11, g, 3, 14, '#4fae4a'); const f = (p - 5) * (p - 5) * 160; if (f < h) { c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip(); man(g + f, true); c.restore(); } }
      else if (p >= 7.4) man(Math.min(g, g - 60 + (p - 7.4) * (p - 7.4) * 260), p < 7.95); else man(g, false);
    },
    flight(c, t, w, h) {
      // A small plane over the islands: sea, a snowy volcano, clouds, and a ring now and then.
      box(c, 0, 0, w, h, '#3f8fdc'); box(c, 0, h * .34, w, h * .3, '#74b4ea'); const sea = Math.round(h * .66); box(c, 0, sea, w, h - sea, '#17588f');
      const m = w + 120, X = Math.round(m - (t * 9) % (m + 60)) - 60; for (let i = 0; i < 24; i++) { box(c, X + i * 2, sea - 2 * (24 - i), 96 - i * 4, 2, 24 - i > 16 ? '#f4f6ff' : 24 - i > 9 ? '#7d7468' : '#2f7d43'); }
      for (let i = 0; i < 4; i++) { const s = 14 + i * 5, x = Math.round((w + 60) - (t * s + i * 71) % (w + 100)), y = 8 + i * 9; box(c, x, y + 4, 30, 6, '#f4f6ff'); box(c, x + 6, y, 16, 4, '#f4f6ff'); box(c, x + 2, y + 10, 24, 2, '#c5d6ee'); }
      for (let i = 0; i < 16; i++) { const x = Math.round((w + 20) - (t * (20 + i % 4 * 9) + i * 37) % (w + 40)); box(c, x, sea + 4 + (i * 7) % (h - sea - 4), 8, 2, '#3f86bd'); }
      const y = Math.round(h * .5 + Math.sin(t * 1.3) * 7), x = Math.round(w * .38 + Math.sin(t * .6) * 8), ring = Math.round((w + 40) - (t * 46) % (w + 170)), draw = side => { for (const [a, b, q, r] of side ? [[2, -18, 4, 4], [6, -14, 2, 28], [2, 14, 4, 4]] : [[-2, -18, 4, 4], [-6, -14, 2, 28], [-2, 14, 4, 4]]) box(c, ring + a, y + b, q, r, '#ffd84d'); };
      draw(false); box(c, x - 18, y - 2, 34, 7, '#f4f6ff'); box(c, x - 18, y + 3, 32, 2, '#ff3346'); box(c, x - 20, y - 11, 6, 10, '#ff3346'); box(c, x - 22, y - 2, 10, 2, '#c5cbe0'); box(c, x + 2, y - 7, 9, 5, '#1b3a5c'); box(c, x - 6, y - 9, 20, 2, '#ff3346'); box(c, x + 2, y + 5, 2, 5, '#8b93ad'); box(c, x + 1, y + 9, 4, 4, '#15171c'); box(c, x + 16, y - 1, 2, 4, '#ff3346'); box(c, x + 18, y - (Math.floor(t * 24) % 2 ? 9 : 5), 2, Math.floor(t * 24) % 2 ? 20 : 12, '#dfe5f5'); draw(true);
    },
    world(c, t, w, h) {
      const pic = once('world', w, h, r => {
        box(r, 0, 0, w, h, '#0c1634');
        // Columns of blocks, back to front, each with a lit top and a darker side.
        for (let y = 0; y < 14; y++) for (let x = -1; x < w / 6 + 1; x++) {
          const v = land(x + 6, y * 2 + 5, 40), water = v < .42, up = Math.round((water ? .42 : v) * 9) * 3;
          const X = x * 6 + (y % 2) * 3, Y = 24 + y * 5 - up;
          box(r, X, Y + 5, 6, 50, water ? '#1d3f86' : '#5a3d26'); box(r, X, Y, 6, 5, water ? '#3d74d8' : v > .72 ? '#e9f1f7' : (x + y) % 2 ? '#5bb04a' : '#4fa041');
        }
      });
      c.drawImage(pic, 0, 0);
      const n = online.count == null ? 3 : Math.min(8, online.count);
      for (let i = 0; i < 4; i++) box(c, w * (.12 + .22 * i) + Math.sin(t * .4 + i * 2) * 9, 38 + (i * 17) % 34 + Math.cos(t * .3 + i) * 3, 4, 3, '#f7f0e4');
      for (let i = 0; i < n; i++) {
        const x = w * (.5 + .4 * Math.sin(i * 2.4 + 1)) + Math.sin(t * .5 + i * 1.7) * 14, y = 40 + (i * 23) % 30 + Math.cos(t * .37 + i) * 6;
        box(c, x - 1, y - 1, 6, 8, '#05060d'); box(c, x, y, 4, 3, '#ffd1a1'); box(c, x, y + 3, 4, 3, ['#ff3346', '#5fd8ff', '#ffd84d', '#b48cff'][i % 4]);
        if (Math.floor(t * 2) % 2) box(c, x + 1, y - 5, 2, 2, '#ffffff');
      }
    },
    type(c, t, w, h) {
      box(c, 0, 0, w, h, '#323437');
      const lines = ['the quick brown fox', 'jumps over the lazy', 'dog and types fast'];
      const all = lines.join('').length, n = Math.floor(t * 7) % (all + 14);
      c.font = `8px ${FONT}`;
      let done = 0;
      lines.forEach((line, j) => {
        const k = clamp(n - done, 0, line.length), y = 34 + j * 15, part = c.measureText(line.slice(0, k)).width, x = Math.round(w / 2 - c.measureText(lines[0]).width / 2);
        text(c, line, x, y, '#777a80'); text(c, line.slice(0, k), x, y, '#e9e6dc');
        if (n >= done && (n < done + line.length || j === 2) && (n < all || Math.floor(t * 2) % 2)) box(c, x + part, y - 8, 1, 10, '#e2b714');
        done += line.length;
      });
      text(c, String(30 - Math.floor(t) % 30), Math.round(w / 2 - c.measureText(lines[0]).width / 2), 16, '#e2b714');
    },
    krillion(c, t, w, h) {
      // An answer sinks past the lines, over and over, and the sea scrolls up behind it
      const said = pick(['CAT', 'AXOLOTL', 'QUOKKA', 'FERRET'], t, 6), deep = [100, 1000, 850, 600][Math.floor(t / 6) % 4], f = clamp((t % 6) / 3.6), e = 1 - (1 - f) ** 2.4, at = deep * e, y = 30;
      for (let j = 0; j < h; j += 2) { const d = at + (j - y) * 3; box(c, 0, j, w, 2, d < 0 ? '#bfe4f2' : d < 150 ? '#1f6aa0' : d < 330 ? '#1a4f80' : d < 560 ? '#113459' : '#081226'); }
      [[100, '#a9bdd6'], [300, '#5fd8ff'], [600, '#ff9a3d'], [850, '#b48cff'], [1000, '#ffd84d']].forEach(([d, colour]) => { const j = y + (d - at) / 3; if (j > 0 && j < h) for (let x = 6; x < w - 6; x += 6) box(c, x, j, 4, 1, at >= d - 1 ? colour : '#4a6f98'); });
      for (let i = 0; i < 6; i++) box(c, (hash(i, 1) * w + t * 3) % w, ((hash(i, 2) * h - at / 3 - t * 4) % h + h) % h, 1, 1, '#cfe6f7');
      c.font = `8px ${FONT}`; const wide = c.measureText(said).width, x = w / 2 + Math.sin(t * 5) * 2 * (1 - f);
      box(c, x - wide / 2 - 5, y - 9, wide + 10, 13, '#101b33'); text(c, said, x, y + 1, '#ff6a5c', 8, 'center');
      picture(c, rows(ICONS.krillion), x + wide / 2 + 8, y - 8 + Math.sin(t * 4) * 2);
      if (f === 1) text(c, `+${deep / 10}`, w / 2, y + 17, '#ffd84d', 8, 'center');
    },
    reaction(c, t, w, h) {
      // Red, green, a tap, and the time it took.
      const p = t % 4, ms = pick([214, 187, 243, 198], t, 4), go = p >= 1.8, hit = p >= 1.8 + ms / 1000 * 1.6;
      box(c, 0, 0, w, h, hit ? '#0d2a52' : go ? '#4fd46b' : '#b81226');
      text(c, hit ? `${ms} ms` : go ? 'TAP!' : 'WAIT', w / 2, 40, go && !hit ? '#04210f' : '#f4f6ff', 16, 'center');
      for (let i = 0; i < 5; i++) { const on = i < Math.floor(t / 4) % 4 + (hit ? 1 : 0); box(c, w / 2 - 28 + i * 12, 54, 8, 8, go && !hit ? '#04210f' : '#f4f6ff'); if (!on) box(c, w / 2 - 27 + i * 12, 55, 6, 6, hit ? '#0d2a52' : go ? '#4fd46b' : '#b81226'); }
    },
    cps(c, t, w, h) {
      // Taps pile up into the graph of the test
      const n = 14, p = t % 7, at = Math.min(n, p * 2.6), wide = Math.floor((w - 24) / n);
      for (let y = 34; y < h - 8; y += 13) box(c, 12, y, w - 24, 1, '#ffffff1c');
      for (let i = 0; i < at; i++) { const v = (22 + hash(i, Math.floor(t / 7) % 5) * 22) * clamp(at - i); box(c, 12 + i * wide, h - 8 - v, wide - 2, v, '#5fd8ff'); }
      text(c, (at < n ? 7 + hash(Math.floor(t * 4), 3) * 4 : 9.4).toFixed(1), 12, 24, at < n ? '#f4f6ff' : '#ffd84d', 16);
      text(c, 'CPS', w - 12, 22, '#8b93ad', 8, 'right');
    },
    server(c, t, w, h) {
      // A small rack with working lights, and one square for every place on the server, filled by a face for each player.
      const { up, count } = online, light = up ? '#4fd46b' : up === false ? '#ff3346' : '#ffd84d', left = Math.round(w / 2 - 65);
      for (let i = 0; i < 3; i++) {
        const y = 10 + i * 20;
        box(c, left, y, 42, 17, '#39415c'); box(c, left + 1, y + 1, 40, 15, '#1a2033'); box(c, left, y + 17, 42, 1, '#05060d');
        box(c, left + 4, y + 4, 3, 3, up === null && Math.floor(t * 2) % 2 ? '#2b3147' : light);
        for (let k = 0; k < 6; k++) box(c, left + 12 + k * 4, y + 4, 2, 9, '#0a0d18');
        for (let k = 0; k < 2; k++) box(c, left + 4 + k * 4, y + 10, 2, 2, up && hash(Math.floor(t * 6) + k * 9, i) > .5 ? '#5fd8ff' : '#2b3147');
      }
      const x = left + 52;
      text(c, up ? 'ONLINE' : up === false ? 'OFFLINE' : 'CHECKING', x, 18, light);
      if (up) { const n = text(c, String(count), x, 39, '#f4f6ff', 16); text(c, `/ ${online.max}`, x + n + 4, 39, '#8b93ad'); }
      else text(c, '-', x, 39, '#8b93ad', 16);
      for (let i = 0; i < Math.min(20, online.max); i++) {
        const X = x + i % 10 * 8, Y = 48 + Math.floor(i / 10) * 11, here = up && i < count;
        if (!here) { box(c, X, Y, 6, 6, '#1a2033'); continue; }
        const y = Y - (Math.floor(t * 3 + i * .7) % 4 ? 0 : 1);
        box(c, X, y, 6, 6, '#ffd1a1'); box(c, X, y, 6, 2, ['#5c3c20', '#ff3346', '#ffd84d', '#b48cff'][i % 4]); box(c, X + 1, y + 3, 1, 1, '#05060d'); box(c, X + 4, y + 3, 1, 1, '#05060d');
      }
    },
    codes(c, t, w, h) {
      // Made-up numbers only. This card never reads anything from the real app.
      const every = 10, turn = Math.floor(t / every), p = t % every, left = every - p, colour = left <= 3 ? '#ff6a5c' : '#a8c7fa';
      const digit = i => Math.floor(hash(turn + i * 7.3, p < .5 ? Math.floor(t * 10) + i : 3) * 10);   // a new code tumbles in
      const code = [0, 1, 2].map(digit).join('') + ' ' + [3, 4, 5].map(digit).join('');
      const x = Math.round(w / 2 - 42), y = 40;
      for (let b = -18; b < 18; b += 2) for (let a = -18; a < 18; a += 2) {
        const r = Math.hypot(a + 1, b + 1);
        if (r < 13 || r > 18) continue;
        const at = (Math.atan2(a + 1, -b - 1) / (Math.PI * 2) + 1) % 1;
        box(c, x + a, y + b, 2, 2, at < left / every ? colour : '#232a40');
      }
      text(c, String(Math.ceil(left)), x + 1, y + 4, colour, 8, 'center');
      text(c, 'Demo code', x + 28, 27, '#8b93ad');
      text(c, code, x + 28, 48, colour, 16);
      for (let i = 0; i < 6; i++) box(c, x + 28 + i * 6, 58, 4, 2, p * 6 > i + 1 ? '#4fd46b' : '#232a40');
    },
    // Made-up dots, never anything from the real vault: a password is typed, the key turns, and it is let in.
    pass(c, t, w, h) {
      const p = still.matches ? 3 : t % 5, n = Math.min(8, Math.floor(p * 4)), ok = p > 2.6, mid = Math.round(w / 2), y = Math.round(h / 2);
      for (let Y = 0; Y < h; Y += 12) for (let X = 0; X < w; X += 12) if (hash(X, Y) > .8) box(c, X, Y, 2, 2, '#161c30');
      box(c, mid - 52, y - 2, 104, 20, ok ? '#4fd46b' : '#8b93ad'); box(c, mid - 51, y - 1, 102, 18, '#0f1526');
      for (let i = 0; i < n; i++) box(c, mid - 43 + i * 11, y + 6, 5, 5, ok ? '#4fd46b' : '#f4f6ff');
      if (!ok && Math.floor(t * 2) % 2) box(c, mid - 43 + n * 11, y + 3, 1, 11, '#f4f6ff');
      picture(c, ok ? ['..yyyy......', '.yy..yy.....', '.yy...yyyyyy', '.yy..yy..y.y', '..yyyy......'] : ['..ssss......', '.ss..ss.....', '.ss...ssssss', '.ss..ss..s.s', '..ssss......'], mid - 12, y - 30, 2);
    },
    // A note writes itself, and its coordinates turn into a button.
    notes(c, t, w, h) {
      const p = still.matches ? 5 : t % 7, lines = ['Base', '120 64 -300'], n = Math.floor(p * 6), left = Math.round(w / 2 - 50);
      box(c, left, 8, 100, h - 16, '#ffd84d'); box(c, left, 8, 100, 4, '#ff9a3d');
      const a = lines[0].slice(0, n), b = lines[1].slice(0, Math.max(0, n - 6));
      text(c, a, left + 8, 26, '#4a3410');
      const end = text(c, b, left + 8, 40, '#4a3410');
      if (n < 18 && Math.floor(t * 3) % 2) box(c, left + 9 + (n < 6 ? c.measureText(a).width : end), n < 6 ? 19 : 33, 2, 8, '#4a3410');
      if (n > 19) { box(c, left + 8, 47, 84, 14, '#23894a'); text(c, 'Nether 15 -38', left + 50, 57, '#ffffff', 8, 'center'); }
    },
    // Overworld on the left, Nether on the right, and a portal in between that turns one into the other.
    nether(c, t, w, h) {
      const mid = Math.round(w / 2), [a, b, d, e] = pick([[800, -240, 100, -30], [1600, 512, 200, 64], [-4000, 960, -500, 120]], t, 3.2);
      const wall = once('nether', w, h, r => {
        box(r, 0, 0, mid, h, '#3b6fb8'); box(r, 0, h - 16, mid, 16, '#7a5230'); box(r, 0, h - 16, mid, 5, '#4fd46b');
        box(r, mid, 0, w, h, '#4a1015'); box(r, mid, h - 12, w, 12, '#ff7a2b');
        for (let x = 0; x < w; x += 4) x < mid ? box(r, x, h - 11, 4, hash(x, 2) * 4, '#4fd46b') : (box(r, x, 0, 4, 3 + hash(x, 3) * 9, '#7a1f24'), box(r, x, h - 13, 4, hash(x, 4) * 3, '#ffd84d'));
      });
      c.drawImage(wall, 0, 0);
      box(c, mid - 16, 8, 32, 60, '#150d24'); box(c, mid - 15, 9, 30, 58, '#2e2150');
      for (let y = 0; y < 12; y++) for (let x = 0; x < 5; x++) {
        const v = Math.sin(x * 1.3 + Math.sin(y * .6 + t) * 1.6) + Math.sin(y * .8 - t * 1.6 + x * .4);
        box(c, mid - 10 + x * 4, 14 + y * 4, 4, 4, v > 1 ? '#d9a6ff' : v > 0 ? '#a24bf0' : '#6a22b8');
      }
      const left = (mid - 16) / 2, right = w - left;
      text(c, 'X', left, 20, '#cfe6ff', 8, 'center'); text(c, String(a), left, 31, '#ffffff', 8, 'center');
      text(c, 'Z', left, 45, '#cfe6ff', 8, 'center'); text(c, String(b), left, 56, '#ffffff', 8, 'center');
      text(c, 'X', right, 20, '#ffb3a0', 8, 'center'); text(c, String(d), right, 31, '#ffffff', 8, 'center');
      text(c, 'Z', right, 45, '#ffb3a0', 8, 'center'); text(c, String(e), right, 56, '#ffffff', 8, 'center');
    },
    // A knight leaps over the lava and grabs a gem, the picture rewinds, and the clip is saved.
    clips(c, t, w, h) {
      const p = still.matches ? 1.9 : t % 7, back = p > 3.4 && p < 4.6, at = p < 3.4 ? p / 3.4 : back ? 1 - (p - 3.4) / 1.2 : 0, floor = h - 26;
      const gap = Math.round(w * .44), wide = 36, saved = p >= 4.6;
      c.drawImage(once('leap', w, h, r => {
        ['#15224f', '#1d3569', '#2a5285', '#3d779f', '#63a3b5'].forEach((k, i) => box(r, 0, i * 11, w, 11, k));
        for (let i = 0; i < 18; i++) box(r, hash(i, 6) * w, hash(i, 7) * 24, 1, 1, '#cfe0ff');
        for (const [x, y, a, b] of [[4, 0, 8, 16], [2, 1, 12, 14], [1, 2, 14, 12], [0, 4, 16, 8]]) box(r, w - 34 + x, 6 + y, a, b, '#f7f0d8'); box(r, w - 30, 10, 3, 3, '#d9cfae'); box(r, w - 25, 15, 4, 3, '#d9cfae');
        for (let x = 0; x < w; x += 2) { const y = 34 - Math.round(7 * Math.abs(Math.sin(x * .035 + 1)) + 4 * Math.abs(Math.sin(x * .09))); box(r, x, y, 2, floor - y, '#24486f'); }
        for (let x = -4; x < w; x += 11) { const tall = 14 + Math.floor(hash(x, 4) * 9); for (let j = 0; j < tall; j++) { const half = 1 + Math.floor(j % 6 * .5 + j * .16); box(r, x + 6 - half, floor - tall + j, half * 2, 1, '#143148'); } }
        for (let x = 0; x < w; x += 4) { if (x >= gap && x < gap + wide) continue; box(r, x, floor, 4, 14, '#3a2b45'); box(r, x, floor, 4, 3, x % 8 ? '#4fd46b' : '#3fbf5b'); box(r, x + 1, floor + 3, 2, 1 + x / 4 % 3, '#23894a'); if (hash(x, 9) > .6) box(r, x + 1, floor + 8, 2, 2, '#544063'); }
        box(r, gap, floor, wide, 14, '#1d1730');
      }), 0, 0);
      box(c, gap, floor + 5, wide, 9, '#ff6a2b');
      for (let x = 0; x < wide; x += 4) box(c, gap + x, floor + 4 + (Math.floor(t * 4) + x / 4) % 2, 4, 2, '#ffd84d');
      // where the knight is: a run, a leap from edge to edge, and a run out
      const from = gap - 8, to = gap + wide + 2, run = clamp(at / .36), leap = clamp((at - .36) / .36), on = clamp((at - .72) / .28);
      const x = Math.round(6 + (from - 6) * run + (to - from) * leap + (w - 26 - to) * on), y = Math.round(floor - 12 - Math.sin(leap * Math.PI) * 20), air = leap > 0 && leap < 1;
      const gemX = gap + wide / 2 - 3, gemY = floor - 34 + Math.round(Math.sin(t * 4)), got = leap > .5;
      if (!got) picture(c, ['..ww...', '.wccc..', 'wcccccb', '.cccbb.', '..cbb..', '...b...'], gemX, gemY);
      else if (leap < 1) for (let i = 0; i < 8; i++) { const r = 3 + (leap - .5) * 26, k = i * Math.PI / 4; box(c, gemX + 3 + Math.cos(k) * r, gemY + 3 + Math.sin(k) * r, 2, 2, i % 2 ? '#5fd8ff' : '#ffffff'); }
      const step = !air && !saved && Math.floor(at * 26) % 2, flap = Math.floor(t * 8) % 2;
      box(c, x - 4, y + 5 + (air ? -1 : flap), 5, 4, '#ff3346'); box(c, x - 2, y + 4, 3, 3, '#ff3346');
      picture(c, ['..rr....', '.wwwww..', 'wwwwwww.', 'wwskkkk.', 'wwwwwww.', '.sssss..', '.wwwwwww', '.wwwww.s', '.sssss..'], x, y);
      box(c, x + (air ? 0 : step ? 1 : 2), y + 9, 2, air ? 2 : 3, '#8b93ad'); box(c, x + (air ? 5 : step ? 5 : 4), y + 9, 2, air ? 2 : 3, '#8b93ad');
      // the timeline, with the kept part between two handles
      const a = 7, b = w - 7, tall = 10, top = h - 11;
      box(c, 0, h - 13, w, 13, '#0a0d18');
      for (let i = 0; a + i * 8 < b; i++) box(c, a + i * 8, top, Math.min(7, b - a - i * 8), tall - 1, saved ? '#37548f' : i % 2 ? '#222b47' : '#2b3657');
      if (saved || back) { box(c, a, top - 1, b - a, 1, '#ffd84d'); box(c, a, h - 2, b - a, 1, '#ffd84d'); box(c, a - 2, top - 1, 3, tall, '#ffd84d'); box(c, b - 1, top - 1, 3, tall, '#ffd84d'); }
      if (!saved) box(c, a + (b - a - 2) * at, top - 1, 2, tall, back ? '#a8c7fa' : '#ff3346');
      if (back) { for (let i = 0; i < 5; i++) box(c, 0, (i * 15 + Math.floor(t * 40)) % (h - 13), w, 1, '#ffffff2e'); box(c, 6, 6, 45, 13, '#0a0d18c0'); text(c, '<< 30s', 10, 15, '#a8c7fa'); }
      else if (saved) { const y = 20 - Math.round((1 - clamp((p - 4.6) * 5)) * 6); box(c, w / 2 - 36, y, 72, 19, '#05060d'); box(c, w / 2 - 35, y + 1, 70, 17, '#4fd46b'); box(c, w / 2 - 35, y + 16, 70, 2, '#23894a'); text(c, 'CLIP SAVED', w / 2, y + 12, '#05210f', 8, 'center'); }
      else { box(c, 6, 6, 33, 13, '#0a0d18c0'); if (Math.floor(t * 2) % 2) box(c, 10, 9, 6, 6, '#ff3346'); text(c, 'REC', 20, 15, '#f4f6ff'); }
    },
    clicker(c, t, w, h) {
      const x = w / 2 - 26, y = 34, press = Math.floor(t * 10) % 2;
      for (let i = 0; i < 3; i++) { const p = (t * 1.5 + i / 3) % 1, r = Math.round(4 + p * 22); c.globalAlpha = 1 - p; for (const [a, b] of [[0, -1], [1, 0], [0, 1], [-1, 0], [.7, -.7], [.7, .7], [-.7, .7], [-.7, -.7]]) box(c, x + a * r - 1, y + b * r - 1, 3, 3, '#ffd84d'); }
      c.globalAlpha = 1;
      picture(c, POINTER, x + press, y + press, 3);
      text(c, String(Math.floor(t * 10) % 1000).padStart(3, '0'), w / 2 + 16, 42, '#f4f6ff', 16); text(c, 'clicks', w / 2 + 16, 56, '#8b93ad');
    },
    timer(c, t, w, h) {
      // A countdown floating over a game, which goes gold when the time is up.
      const p = t % 9, left = Math.max(0, 7 - Math.floor(p)), up = p >= 7, x = Math.round(w / 2 - 38), y = 15;
      const game = once('game', w, h, r => {
        box(r, 0, 0, w, h, '#1c2f6b'); for (let i = 0; i < 26; i++) box(r, hash(i, 2) * w, hash(i, 3) * 46, 1, 1, '#8fa6e8');
        for (let i = 0; i < w; i += 8) { const b = 14 + Math.round(hash(i, 9) * 4) * 4; box(r, i, h - b, 8, b, '#23894a'); box(r, i, h - b, 8, 3, '#4fd46b'); }
      });
      c.drawImage(game, 0, 0);
      box(c, x - 1, y - 1, 78, 42, '#5a6796'); box(c, x, y, 76, 40, '#0b0f1d'); box(c, x + 44, y, 32, 14, '#141a33');
      if (!up || Math.floor(t * 2) % 2) text(c, `00:0${left}`, x + 38, y + 24, up || left <= 3 ? '#ffd84d' : '#f4f6ff', 16, 'center');
      text(c, up ? 'Time is up' : 'Countdown', x + 38, y + 34, up ? '#ffd84d' : '#8b93ad', 8, 'center');
      box(c, x, y + 38, 76 * clamp(1 - p / 7), 2, left <= 3 ? '#ffd84d' : '#a8c7fa');
    },
    // You walk through a world while two pins stay put on top, and a third one gets added.
    pinnednote(c, t, w, h) {
      const p = still.matches ? 4 : t % 6, far = once('walk', 256, h, r => { for (let i = 0; i < 32; i++) {
        const y = h - 18 - Math.round((1.5 + Math.sin(i / 16 * Math.PI * 2) + .5 * Math.sin(i / 16 * Math.PI * 6)) * 1.3) * 6;
        box(r, i * 8, y, 8, h, '#6b4526'); box(r, i * 8, y, 8, 4, '#4fa041'); box(r, i * 8 + 3, y + 9, 2, 2, '#543419');
      } });
      box(c, 0, 0, w, h, '#5a9be0'); box(c, w - 26, 8, 12, 12, '#fff3b0');
      for (let x = -(Math.floor(t * 14) % 128); x < w; x += 128) c.drawImage(far, 0, 0, 128, h, x, 0, 128, h);
      const pin = (s, y, colour) => { c.font = `8px ${FONT}`; const wide = Math.ceil(c.measureText(s).width); box(c, 7, y, 2, 13, colour); box(c, 9, y, wide + 9, 13, '#080b16d0'); text(c, s, 14, y + 10, '#000000'); text(c, s, 13, y + 9, '#f4f6ff'); };
      pin('Base 120 64 -300', 7, '#4fd46b'); pin('Wheat x64', 22, '#ffd84d');
      if (p > 2) pin('Ask Sam', 37 - Math.round((1 - clamp((p - 2) * 5)) * 4), '#ffd84d');
    },
    pin(c, t, w, h) {
      // A window gets pinned, then the other one slides behind it instead of over it.
      const p = still.matches ? 3 : t % 5, x = Math.round(w / 2 - 34), put = p > 1.2, side = clamp(p < 1.2 ? 1 - p * 2 : p < 4.3 ? (p - 1.8) * .8 : 1 - (p - 4.3) * 2);
      const app = (ax, ay, colour, bar) => { box(c, ax, ay, 44, 30, '#05060d'); box(c, ax + 1, ay + 1, 42, 28, colour); box(c, ax + 1, ay + 1, 42, 6, bar); box(c, ax + 38, ay + 3, 2, 2, '#f4f6ff'); for (let i = 0; i < 3; i++) box(c, ax + 5, ay + 11 + i * 5, 30 - i * 8, 2, '#ffffff50'); };
      const pinned = () => app(x, 24, '#27407c', put ? '#a8c7fa' : '#4f6fb4'), other = () => app(x + 60 - side * 36, 34, '#5a3350', '#a05c86');
      if (put) { other(); pinned(); } else { pinned(); other(); }
      const drop = put ? 0 : Math.round((1 - clamp(p / 1.2)) ** 2 * 26 + 3);
      picture(c, rows(ICONS.pin), x + 17, 16 - drop);
    },
    macro(c, t, w, h) {
      // Recorded once with a red dot, then played again and again.
      const every = 3.2, turn = Math.floor(t / every) % 4, p = t % every, left = w / 2 - 68, rec = turn === 0;
      const keys = ['H', 'E', 'Y'], spots = [[78, 58], [96, 30], [122, 50], [128, 24]], at = clamp((p - 1.2) / 1.5) * 3;
      if (rec ? Math.floor(t * 3) % 2 : true) picture(c, rec ? ['.rr.', 'rrrr', 'rrrr', '.rr.'] : ['g...', 'ggg.', 'gggg', 'ggg.', 'g...'], left, rec ? 8 : 7, 2);
      text(c, rec ? 'REC' : `PLAY ${turn}`, left + 13, 16, rec ? '#ff6a5c' : '#4fd46b');
      keys.forEach((k, i) => {
        const x = left + i * 20, down = p > .25 + i * .3 && p < .43 + i * .3, y = 32 + (down ? 2 : 0);
        box(c, x, 34, 17, 17, '#05060d'); box(c, x, y, 17, 16, down ? '#a8c7fa' : '#39415c'); box(c, x + 1, y + 1, 15, 13, down ? '#cfe0ff' : '#1a2033');
        text(c, k, x + 9, y + 11, down ? '#101b33' : '#f4f6ff', 8, 'center');
      });
      const spot = u => { const i = Math.min(2, Math.floor(u)), f = u - i; return [0, 1].map(n => spots[i][n] + (spots[i + 1][n] - spots[i][n]) * f); };
      for (let u = 0; u <= 3; u += .12) { const [x, y] = spot(u); box(c, left + x, y, 1, 1, u <= at ? (rec ? '#ff6a5c' : '#4fd46b') : rec ? '#0a0d18' : '#39415c'); }
      const [x, y] = spot(at);
      if (p > 2.75 && p < 3.05) for (const [a, b] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) box(c, left + x + a * 7, y + b * 7, 2, 2, '#ffd84d');
      picture(c, POINTER, left + x, y, 1);
    },
    launcher(c, t, w, h) {
      const step = Math.floor(t * 12) % 128;
      const hills = once('hills', 256, h, r => { for (let i = 0; i < 32; i++) {
        const y = h - 16 - Math.round((1.5 + Math.sin(i / 16 * Math.PI * 2) + .6 * Math.sin(i / 16 * Math.PI * 6)) * 1.2) * 8;
        box(r, i * 8, y, 8, h, '#7a5230'); box(r, i * 8, y, 8, 3, '#5bb04a'); box(r, i * 8 + (i % 2) * 4, y + 3, 4, 2, '#4fa041'); box(r, i * 8 + 2, y + 9, 2, 2, '#5c3c20');
        if (i % 16 === 5 || i % 16 === 12) { box(r, i * 8 + 2, y - 14, 4, 14, '#5c3c20'); box(r, i * 8 - 6, y - 26, 20, 14, '#2f7a3a'); box(r, i * 8 - 2, y - 30, 12, 4, '#2f7a3a'); }
      } });
      box(c, 0, 0, w, h, '#6fb2f2'); box(c, w - 30, 8, 12, 12, '#fff3b0');
      for (let i = 0; i < 3; i++) box(c, (i * 74 + 210 - t * 4 % 222 + 222) % 222 - 30, 10 + i * 7, 26, 4, '#ffffffd0');
      for (let x = -step; x < w; x += 128) c.drawImage(hills, 0, 0, 128, h, x, 0, 128, h);
      box(c, w / 2 - 28, 30, 56, 18, '#05060d'); box(c, w / 2 - 27, 31, 54, 16, Math.floor(t) % 2 ? '#4fd46b' : '#3fbf5b'); box(c, w / 2 - 27, 45, 54, 2, '#23894a');
      text(c, 'PLAY', w / 2, 42, '#05210f', 8, 'center');
    },

    // ---------- the mini games (/tools/games) ----------
    'game-blocks'(c, t, w, h) {
      // Two pieces drop into the gaps, the full rows flash and go.
      const s = 8, cols = Math.floor(w / s), left = Math.floor((w - cols * s) / 2), top = h - 5 * s, p = t % 6, K = ['r', 'o', 'y', 'g', 'c', 'b', 'p'];
      const cell = (x, y, k) => { const X = left + x * s, Y = top + y * s; box(c, X, Y, s, s, COLOURS[k]); box(c, X, Y, s, 2, '#ffffff70'); box(c, X, Y, 2, s, '#ffffff40'); box(c, X, Y + s - 2, s, 2, '#00000060'); box(c, X + s - 2, Y, 2, s, '#00000038'); };
      const gone = p > 4.5, mid = cols >> 1, hole = (x, y) => y > 2 && y < 5 && (x === mid || x === mid + 1);
      for (let x = 0; x < cols; x++) for (let y = 1; y < 5; y++) if ((y > 2 || hash(x, 7) > (y === 2 ? .35 : .75)) && !hole(x, y) && !(y < 3 && Math.abs(x - mid - .5) < 2)) { if (gone && y > 2) continue; cell(x, gone ? y + 2 : y, K[Math.floor(hash(x >> 1, y + 3) * 7)]); }
      if (!gone) { const y = Math.min(3, Math.floor(p * 3.4) - 7); for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) cell(mid + a, y + b, 'y'); if (p > 3.5 && Math.floor(p * 8) % 2) box(c, left, top + 3 * s, cols * s, 2 * s, '#f4f6ff'); }
      if (p > 3.5) text(c, '+300', w / 2, 24, '#ffd84d', 16, 'center');
    },
    'game-snake'(c, t, w, h) {
      const s = 6, cols = Math.floor(w / s) - 1, lines = Math.floor(h / s) - 1, X = Math.floor((w - cols * s) / 2), Y = Math.floor((h - lines * s) / 2);
      for (let y = 0; y < lines; y++) for (let x = y % 2; x < cols; x += 2) box(c, X + x * s, Y + y * s, s, s, '#101b2e');
      // round and round a rectangle, with an apple always ahead
      const a = cols - 4, b = lines - 5, all = 2 * (a + b), at = n => { n = ((n % all) + all) % all; return n < a ? [2 + n, 2] : n < a + b ? [2 + a, 2 + n - a] : n < 2 * a + b ? [2 + a - (n - a - b), 2 + b] : [2, 2 + b - (n - 2 * a - b)]; };
      const n = Math.floor(t * 9), turn = Math.floor(n / 16), size = 12;
      const [fx, fy] = at(turn * 16 + 16); box(c, X + fx * s, Y + fy * s + 1, s, s - 1, '#ff3346'); box(c, X + fx * s + 1, Y + fy * s + 2, 1, 1, '#ffffff'); box(c, X + fx * s + 3, Y + fy * s - 1, 1, 2, '#4fd46b');
      for (let i = size; i >= 0; i--) { const [x, y] = at(n - i); box(c, X + x * s, Y + y * s, s, s, i ? i % 2 ? '#4fd46b' : '#3fbf5b' : '#8af09c'); if (!i) { box(c, X + x * s + 1, Y + y * s + 1, 1, 2, '#0a0d18'); box(c, X + x * s + 4, Y + y * s + 1, 1, 2, '#0a0d18'); } }
    },
    'game-2048'(c, t, w, h) {
      const p = t % 4, s = 24, y = Math.round(h / 2 - 12), mid = Math.round(w / 2), v = pick([[2, '#7f8cb5', '#5fd8ff'], [64, '#ff6a4d', '#ff9a3d'], [1024, '#2fd0b5', '#ff3346']], t, 4), e = clamp((p - .8) * 3.4), far = 34 * (1 - e * e);
      const tile = (x, n, colour, grow = 0) => { box(c, x - grow, y - grow, s + grow * 2, s + grow * 2, colour); box(c, x - grow, y - grow, s + grow * 2, 3, '#ffffff80'); box(c, x - grow, y - grow, 3, s + grow * 2, '#ffffff50'); box(c, x - grow, y + s + grow - 3, s + grow * 2, 3, '#00000050'); text(c, String(n), x + s / 2 + 1, y + 16, '#071018', 8, 'center'); };
      for (let i = -3; i <= 3; i++) for (let j = -1; j <= 1; j++) box(c, mid - 12 + i * 28, y + j * 28, s, s, '#1a2138');
      if (e < 1) { tile(mid - 12 - far, v[0], v[1]); tile(mid - 12 + far, v[0], v[1]); } else tile(mid - 12, v[0] * 2, v[2], p < 1.3 ? 2 : 0);
    },
    'game-minesweeper'(c, t, w, h) {
      const s = 10, cols = Math.ceil(w / s), lines = Math.ceil(h / s), p = t % 6, wide = p < 4.6 ? p * 5 : 0, N = ['c', 'g', 'r', 'p'];
      const mine = (x, y) => hash(x + 2, y + 6) > .86;
      for (let y = 0; y < lines; y++) for (let x = 0; x < cols; x++) {
        const X = x * s, Y = y * s, near = Math.hypot(x - cols / 2, y - lines / 2) < wide;
        if (near && !mine(x, y)) { box(c, X, Y, s - 1, s - 1, '#141f36'); let n = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (mine(x + a, y + b)) n++; if (n) text(c, String(n), X + 5, Y + 8, COLOURS[N[Math.min(3, n - 1)]], 8, 'center'); }
        else { box(c, X, Y, s - 1, s - 1, '#3d6fd6'); box(c, X, Y, s - 1, 2, '#8fb2ff'); box(c, X, Y, 2, s - 1, '#6f9cff'); box(c, X, Y + s - 3, s - 1, 2, '#22458f'); if (near && p > 1.5) { box(c, X + 3, Y + 2, 1, 6, '#f4f6ff'); box(c, X + 4, Y + 2, 3, 3, '#ff3346'); } }
      }
    },
    'game-flappy-cat'(c, t, w, h) {
      ['#1d2359', '#33306f', '#523c80', '#7c4a88', '#ab5c86', '#d67a7c'].forEach((k, i) => box(c, 0, i * 14, w, 14, k));
      for (let i = 0; i < 14; i++) box(c, hash(i, 2) * w, hash(i, 3) * 36, 1, 1, '#ffffffb0');
      for (let x = -(t * 10 % 24); x < w; x += 24) box(c, x, h - 16 - hash(Math.round((x + t * 10) / 24), 8) * 12, 24, 40, '#201d47');
      const every = 74, gone = t * 40, x0 = Math.round(w * .3), mid = i => 40 + Math.sin(i * 2.1) * 13;
      for (let i = Math.floor(gone / every); i * every - gone < w; i++) { const X = i * every - gone + 20, m = mid(i); if (X < -16) continue; for (const [y, tall] of [[0, m - 19], [m + 19, h]]) { box(c, X + 2, y, 11, tall, '#c9a26a'); for (let j = y ? 0 : tall % 4; j < tall && y + j < h; j += 4) box(c, X + 2, y + j, 11, 1, '#8a6438'); } box(c, X, m - 23, 15, 5, '#ff3346'); box(c, X, m + 18, 15, 5, '#ff3346'); }
      const u = (gone + x0 - 24) / every, i = Math.floor(u), f = u - i, y = mid(i) + (mid(i + 1) - mid(i)) * f * f * (3 - 2 * f) - 5 + Math.sin(t * 9) * 2;
      picture(c, ['..........s...s.', 's.........ks.sk.', 'k.........kkkkkk', 'kk.wwwwwwwkbkkbk', '.kwwwwwwwwwkkkk.', '..wwwwwwwwwww...', '...wwwwwwww.....', '...ss.ss.ss.....'], x0, y);
      picture(c, Math.floor(t * 6) % 2 ? ['.ww..', 'www..', '.www.', '..ww.'] : ['.....', '.....', '..ww.', 'wwww.', 'www..'], x0 + 4, y - (Math.floor(t * 6) % 2 ? 2 : -1));
    },
    'game-caped-cat'(c, t, w, h) {
      // The cat runs through the cellar, cape flying, and cuts down whoever comes.
      const gone = t * 34, floor = h - 14, x0 = Math.round(w * .32), p = t % 1.6 / 1.6, swing = p > .36 && p < .62;
      for (let y = 0; y < floor; y += 8) for (let x = -(gone * .4 + y % 16) % 16 - 16; x < w; x += 16) box(c, x, y, 15, 7, hash(Math.round((x + gone * .4) / 16), y) > .7 ? '#222842' : '#1a1f34');
      for (let i = -1; i < w / 64 + 1; i++) { const x = i * 64 - gone * .4 % 64 + 30; box(c, x - 9, 14, 21, 22, '#ff9a3d1c'); box(c, x - 5, 10, 13, 30, '#ff9a3d1c'); box(c, x, 26, 3, 8, '#8a5530'); box(c, x - 1, 20, 5, 6, '#ff9a3d'); box(c, x, 21 - Math.floor(t * 8 + i) % 2, 3, 4, '#fff2a8'); }
      for (let x = -(gone % 16); x < w; x += 16) { box(c, x, floor, 16, 14, '#3a4060'); box(c, x, floor, 15, 3, '#7680a6'); box(c, x, floor + 7, 16, 1, '#22263c'); }
      const zx = x0 + 78 - p * 130, hit = p > .44; if (zx > x0 + 14 || !hit) { picture(c, ['.gggggg.', '.gggggg.', '.ggrgrg.', '.gggggg.', '..pppp..', 'ggpppp..', 'ggpppp..', '..pppp..', '..b..b..', '..b..b..'], zx, floor - 20, 2); } else for (let i = 0; i < 9; i++) box(c, x0 + 26 + (p - .44) * 90 * (hash(i, 1) + .2), floor - 14 - Math.sin((p - .44) * 6) * 26 * hash(i, 2), 3, 3, i % 3 ? '#4fd46b' : '#b48cff');
      const y = floor - 25 - Math.round(Math.abs(Math.sin(t * 9)) * 2), step = (x, n, k) => box(c, x + Math.round(Math.sin(t * 18 + n) * 3), y + 21, 4, 4, k);
      for (let i = 0; i < 6; i++) box(c, x0 - 22 - i, y + 12 - i * 2 + Math.round(Math.sin(t * 6 - i * .5)), 4, 4, i > 3 ? '#4b4444' : '#6a605d');
      step(x0 - 14, 1, '#4b4444'); step(x0 + 1, 3, '#4b4444'); step(x0 - 18, 0, '#6a605d'); step(x0 - 3, 2.4, '#6a605d'); box(c, x0 - 18, y + 11, 22, 8, '#fdf4e6'); box(c, x0 - 17, y + 19, 19, 2, '#e6dcc0');
      for (let i = 0; i < 13; i++) { const s = Math.round(Math.sin(t * 9 - i * .6) * i * .2); box(c, x0 - i * 2, y + 10 + s, 2, 5 + Math.floor(i * .4), i > 11 ? '#ffd84d' : i % 4 > 1 ? '#a81c38' : '#ff3346'); }
      picture(c, ['M.....M', 'MM...MM', 'MMMMMMM', 'CMbMbMC', 'CMbMbMC', 'CMMsMMC', '.CCCCC.'], x0 + 1, y, 2);
      if (swing) for (let i = 0; i < 12; i++) { const a = -1.9 + i * .24, r = 22; if (i / 12 < (p - .36) * 6) box(c, x0 + 8 + Math.cos(a) * r, y + 14 + Math.sin(a) * r, 4, 4, i > 7 ? '#ffffff' : '#c3cfe8'); } else { for (let i = 0; i < 7; i++) box(c, x0 + 12 + i * 2, y + 12 - (i >> 1), 3, 3, i ? '#f4f6ff' : '#ffd84d'); }
    },
    'game-nine-lives'(c, t, w, h) {
      // Neo and a sentry hold the path while zombies walk in from the right.
      box(c, 0, 0, w, h, '#1d4032'); for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) if (hash(x, y) > .72) box(c, x + 3, y + 4, 2, 1, '#3c7a48');
      const mid = Math.round(h * .55), x0 = Math.round(w * .16); for (let x = 0; x < w; x += 16) for (let j = -2; j < 2; j++) box(c, x + (j & 1) * 8 - 8, mid + j * 12, 15, 11, hash(x, j) > .5 ? '#4b5170' : '#434967');
      for (const x of [w * .34, w * .84]) { box(c, x - 9, mid - 42, 21, 24, '#ffd84d18'); box(c, x, mid - 34, 3, 16, '#2a3047'); box(c, x - 2, mid - 40, 7, 7, '#ffe48a'); }
      const beat = 2.2; for (let i = 0; i < 4; i++) {
        const p = (t / beat + i / 4) % 1, turn = Math.floor(t / beat + i / 4), y = mid - 20 + (i * 7) % 24, x = w + 8 - p * w * .9;
        if (p < .62) picture(c, ['.gggg.', '.grgr.', '.gggg.', 'ggpppp', '..pppp', '..b.b.'].map(r => turn % 2 ? r.replace(/p/g, 'c') : r), x, y + (Math.floor(t * 6 + i) & 1), 2);
        else if (p < .74) for (let k = 0; k < 8; k++) { const d = (p - .62) * 150; box(c, w + 8 - .62 * w * .9 + 5 + Math.cos(k * .8) * d, y + 6 + Math.sin(k * .8) * d, 3, 3, k % 2 ? '#4fd46b' : '#ffd84d'); }
        if (p > .4 && p < .62) for (let k = 0; k < 2; k++) { const f = (t * 3 + k / 2) % 1; box(c, x0 + 26 + (x - x0 - 26) * f, mid - 6 + (y + 6 - mid + 6) * f, 6, 2, '#ffd84d'); }
      }
      const y = mid - 9; picture(c, ['..........s...s.', 's.........ks.sk.', 'k.........kkkkkk', 'kk.rrrrrwwkbkkbk', '.krrrrrrwwwkkkk.', '..rrrrrwwwwww...', '...wwwwwwww.....', '...ss.ss.ss.....'], x0, y); box(c, x0 + 13, y + 5, 11, 2, '#c3cfe8');
      box(c, x0 + 4, mid + 18, 3, 7, '#8791b5'); box(c, x0 + 10, mid + 18, 3, 7, '#8791b5'); box(c, x0 + 2, mid + 11, 13, 8, '#3fae55'); box(c, x0 + 15, mid + 13, 9, 3, '#c3cfe8');
    },
    'game-deep-miner'(c, t, w, h) {
      // The shaft goes down, the ground scrolls up, and the lava follows.
      const s = 10, cols = Math.ceil(w / s), deep = t * 12, shaft = cols >> 1;
      for (let j = -1; j < h / s + 1; j++) for (let x = 0; x < cols; x++) {
        const y = j + Math.floor(deep / s), Y = j * s - Math.floor(deep % s), X = x * s, n = hash(x + 4, y % 60 + 9);
        if (x === shaft && Y < 32) { box(c, X, Y, s, s, '#161a28'); continue; }
        box(c, X, Y, s, s, '#5d6371'); box(c, X + Math.floor(n * 5), Y + 2, 4, 2, '#7b8191'); box(c, X + 2, Y + 6, 3, 2, '#525867'); box(c, X, Y + s - 1, s, 1, '#3c414e');
        if (n > .78) { const k = n > .96 ? 'g' : n > .9 ? 'c' : n > .84 ? 'y' : 'k'; for (const [a, b] of [[2, 2], [6, 4], [3, 6]]) box(c, X + a, Y + b, 2, 2, COLOURS[k]); }
      }
      const X = shaft * s, Y = 32 + (Math.floor(t * 6) % 2);
      picture(c, ['.yyyyy..', '.yywyy..', 'ooooooo.', '.nkkkn..', '..rrr...', '.rrrrr..', '.nrrrn..', '..bbb...', '..k.k...'].map(r => r.replace(/kkk/, 'wkw')), X + 1, Y - 1);
      picture(c, Math.floor(t * 6) % 2 ? ['..ss', '...s', '..n.', '.n..'] : ['....', 'n...', '.nss', '..s.'], X + 7, Y + 3);
      box(c, 0, 0, w, 6, '#d8480f'); for (let x = 0; x < w; x += 4) box(c, x, 5, 4, 3 + Math.round(Math.sin(x * .3 + t * 4) * 1.5), x % 8 ? '#ff7a1f' : '#ffb02e');
    },
    games(c, t, w, h) {
      SCREENS['game-' + pick(['nine-lives', 'caped-cat', 'blocks', 'snake', 'deep-miner', '2048', 'flappy-cat', 'minesweeper'], t, 5)](c, t, w, h);
      const p = t % 5; if (p < .3 && !still.matches) for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) if (hash(x, y) > p / .3) box(c, x, y, 8, 8, '#0a0d18');
    },
  };

  // ---------- which card is which, and what its line says ----------
  // note: the line when there is nothing to report. live(): { text, glow } or nothing.
  const DAY = 864e5;
  // ---------- apps to download: which have a Mac version, and what to say about it ----------
  const MAC = ['neo-launcher', 'neo-auto-clicker', 'neo-timer', 'neo-pin', 'neo-notes', 'neo-macro-recorder', 'neo-clips'];
  // What an app asks for the first time it needs it
  const PERMISSIONS = { 'neo-auto-clicker': 'Accessibility', 'neo-macro-recorder': 'Accessibility', 'neo-pin': 'Screen &amp; System Audio Recording', 'neo-clips': 'Screen &amp; System Audio Recording' };
  const onMac = /^Mac/.test(navigator.platform) && !navigator.maxTouchPoints, onWindows = /^Win/.test(navigator.platform);   // an iPad calls itself a Mac
  window.neoApps = {
    onWindows,
    note: slug => MAC.includes(slug) ? 'Windows and Mac' : 'Windows app',
    // The buttons to offer here, the best one first: [address, words]
    ways(slug) {
      const windows = [`/tools/${slug}?os=windows`, 'Download for Windows'], mac = [`/tools/${slug}?os=mac`, 'Download for Mac'];
      return !MAC.includes(slug) ? [windows] : onMac ? [mac, windows] : [windows, mac];
    },
    about: slug => !MAC.includes(slug) ? 'Runs on a Windows PC. There is no Mac version yet.' : onMac ? 'For Apple chips and Intel, macOS 13 or newer.' : 'Runs on a Windows PC or a Mac.',
    // macOS 15 took away the old right-click trick
    steps: slug => !MAC.includes(slug) ? [] : ['Open the download and drag the app into Applications.', 'Open the app. macOS says it can’t check it, because it isn’t signed through Apple’s paid programme. Click Done.', 'Go to System Settings, Privacy & Security, scroll down and click Open Anyway.', 'Click Open Anyway again and type your Mac password. After that it opens normally.', ...(PERMISSIONS[slug] ? [`When it asks, switch it on under ${PERMISSIONS[slug]} in System Settings, then open it again.`] : [])],
  };

  const CARDS = {
    'letters-open': { art: 'letters', note: 'Fancy text to copy' },
    'units-open': { art: 'units', note: 'Any unit, instantly' },
    'convert': { art: 'convert', note: 'Photos, audio, video' },
    'compress-open': { art: 'compress', note: 'Make files smaller' },
    'background-open': { art: 'background', note: 'Cut out any photo' },
    'video-open': { art: 'video', note: 'A link for 7 days' },
    'chess-open': { art: 'chess', note: 'Coach, review, puzzles', live() {
      const streak = read('neo-chess-puzzle-streak', 0);
      if (streak >= 5) return { text: `${streak} puzzles in a row`, glow: 'gold' };
      if (read('neo-chess-puzzle-solved', 0)) return { text: `Puzzle rating ${Math.round(read('neo-chess-puzzle-rating', 600))}` };
    } },
    'rank-open': { art: 'rank', note: 'Matches and MMR', live() {
      const dot = document.querySelector('.rl-dot');
      if (dot?.classList.contains('match')) return { text: 'Match in progress', glow: 'red' };
      const mmr = read('neo-rl-v1')?.mmr || {};
      const [name, last] = Object.entries({ '2v2': mmr['2v2'], '3v3': mmr['3v3'], '1v1': mmr['1v1'] }).map(([k, v]) => [k, v?.at?.(-1)]).filter(([, v]) => v?.v != null).sort((a, b) => (b[1].t || 0) - (a[1].t || 0))[0] || [];
      if (last) return { text: `${name} MMR ${last.v}` };
    } },
    'seedmap-open': { art: 'seed', note: 'Biomes and structures' },
    'nether-open': { art: 'nether', note: 'Portal coordinates' },
    'worldmap-open': { art: 'world', note: 'Fly over the server', live: () => playing() },
    'xray-open': { art: 'xray', note: 'See ores through walls' },
    'typetest-open': { art: 'type', note: 'How fast can you type?', live() {
      const s = read('neo-typetest'), best = Math.max(0, ...Object.values(s?.best || {}));
      if (!best) return;
      if (Date.now() - (s.bestAt || 0) < DAY) return { text: `New best: ${Math.round(s.bestWpm ?? best)} wpm`, glow: 'gold' };
      return { text: `Your best: ${Math.round(best)} wpm` };
    } },
    'notes-open': { art: 'notes', note: 'Write it down', live() {
      const n = Object.values(read('neo-notes')?.items || {}).filter(i => i?.kind === 'note' && !i.gone).length;
      if (n) return { text: n === 1 ? '1 note' : `${n} notes` };
    } },
    'reaction-open': { art: 'reaction', note: 'Tap when it turns green', live() {
      const s = read('neo-reaction');
      if (!s?.best) return;
      if (Date.now() - (s.bestAt || 0) < DAY) return { text: `New best: ${s.best} ms`, glow: 'gold' };
      return { text: `Your best: ${s.best} ms` };
    } },
    'cps-open': { art: 'cps', note: 'Clicks per second', live() {
      const s = read('neo-cps'), best = Math.max(0, ...Object.values(s?.best || {}));
      if (!best) return;
      if (Date.now() - (s.bestAt || 0) < DAY) return { text: `New best: ${s.bestCps} CPS`, glow: 'gold' };
      return { text: `Your best: ${best} CPS` };
    } },
    'krillion-open': { art: 'krillion', note: 'Say the rarest answer', live() {
      const s = read('neo-krillion') || read('neo-kriilion');
      if (!s?.best) return;
      if (Date.now() - (s.bestAt || 0) < DAY) return { text: `New best: ${s.best.toLocaleString('en-GB')}m`, glow: 'gold' };
      return { text: `Deepest: ${s.best.toLocaleString('en-GB')}m` };
    } },
    'marrow-open': { art: 'marrow', note: 'A PS1 horror game', live() {
      const s = read('neo-marrow'); if (s?.ends?.length) return { text: `${s.ends.length} of 2 endings found` }; if (s?.save) return { text: 'Your game is saved' };
    } },
    'ragdoll-open': { art: 'ragdoll', note: 'Mind the trapdoor' },
    'flight-open': { art: 'flight', note: 'Ragdoll Islands', live() {
      const s = read('neo-flight');
      if (s?.bestAt && Date.now() - s.bestAt < DAY) return { text: 'New best flight', glow: 'gold' };
    } },
    'tower-open': { art: 'game-caped-cat', note: 'Climb, fight, find capes' },
    'lives-open': { art: 'game-nine-lives', note: 'Zombie waves, with friends' },
    'flappy-open': { art: 'game-flappy-cat', note: 'Tap to fly, mind the posts' },
    'games-open': { art: 'games', note: 'Eight pixel games', live() {
      const s = read('neo-games');
      if (s?.bestAt && Date.now() - s.bestAt < DAY) return { text: 'New best score', glow: 'gold' };
    } },
    'server-open': { art: 'server', note: 'Minecraft dashboard', live() {
      if (online.up) return playing() || { text: 'Online, nobody on' };
      if (online.up === false) return { text: 'Offline right now' };
    } },
    'codes-open': { art: 'codes', note: 'Sign-in codes' },
    'clips-open': { art: 'clips', note: 'Save the last 30 sec' },
    'clicker-open': { art: 'clicker', note: 'Windows app' },
    'timer-open': { art: 'timer', note: 'Windows app' },
    'neonotes-open': { art: 'pinnednote', note: 'Pins over your game' },
    'pin-open': { art: 'pin', note: 'Windows app' },
    'macro-open': { art: 'macro', note: 'Windows app' },
    'launcher-open': { art: 'launcher', note: 'Windows app' },
  };
  function playing() {
    if (online.count > 0) return { text: `${online.count} playing now`, glow: 'green' };
  }

  // ---------- for the homepage and /apps: the same icons and moving screens on their own canvases ----------
  Object.assign(ICONS, {
    pass: `............ ....yyyy.... ...yy..yy... ...yy..yy... ...yyyyyy... .....yy..... .....yy..... .....yy..... .....yyyy... .....yy..... .....yyyy... ............`,
    find: `............ ...wwww..... ..w....w.... .w......w... .w......w... .w......w... .w......w... ..w....w.... ...wwwwww... ........ww.. .........ww. ............`,
    plus: `............ .cccccccccc. .c........c. .c........c. .c...ww...c. .c...ww...c. .c.wwwwww.c. .c.wwwwww.c. .c...ww...c. .c...ww...c. .cccccccccc. ............`,
    tiles: `............ .wwww..wwww. .w..w..w..w. .w..w..w..w. .wwww..wwww. ............ ............ .wwww..wwww. .w..w..w..w. .w..w..w..w. .wwww..wwww. ............`,
    full: `............ .wwww..wwww. .w........w. .w........w. .w........w. ............ ............ .w........w. .w........w. .w........w. .wwww..wwww. ............`,
  });
  const drawn = {};
  // The apps used last, newest first, by their id in apps.js.
  window.neoRecent = {
    list() { const all = read('neo-recent', []); return Array.isArray(all) ? all : []; },
    add(id) { try { localStorage.setItem('neo-recent', JSON.stringify([id, ...this.list().filter(i => i !== id)].slice(0, 8))); } catch {} },
  };
  window.neoCards = {
    draw: (canvas, art) => picture(canvas.getContext('2d'), rows(ICONS[art]), 0, 0),
    icon: art => drawn[art] ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 12; picture(c.getContext('2d'), rows(ICONS[art]), 0, 0); return c.toDataURL(); })(),
    live: art => Object.values(CARDS).find(c => c.art === art)?.live?.() || {},
    watch(fn) { watching = fn; back(); },   // called when a live line may have changed
    note: art => Object.values(CARDS).find(c => c.art === art)?.note || '',
    // wide: how many of the picture's own pixels go across. Left out, they are 2 screen pixels each.
    paint(canvas, art, now, shift, wide) {
      const dpr = Math.min(3, window.devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !SCREENS[art]) return;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
      const r = Math.max(1, Math.round(wide ? w * dpr / wide : (w < 260 ? 1.5 : 2) * dpr));   // whole screen pixels stay sharp
      draw({ art, shift, ctx: canvas.getContext('2d'), w: Math.ceil(w * dpr / r), h: Math.ceil(h * dpr / r), r }, now);
    },
  };

  let watching = null;

  // ---------- build the cards ----------
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const cards = [...document.querySelectorAll(document.documentElement.classList.contains('in-os') ? 'no-cards' : '.tools-actions button')].map((button, i) => {
    const card = CARDS[button.id] || {}, name = [...button.childNodes].filter(n => n.nodeType === 3).map(n => n.data).join('').trim();
    const make = (tag, cls) => Object.assign(document.createElement(tag), { className: cls });
    const screen = make('canvas', 'card-screen'), label = make('span', 'card-label'), title = make('b', ''), line = make('small', ''), glow = make('i', 'card-glow');
    let icon = button.querySelector('svg');
    if (ICONS[card.art]) {
      icon = make('canvas', ''); icon.width = icon.height = 12;
      picture(icon.getContext('2d'), rows(ICONS[card.art]), 0, 0);
    }
    icon?.classList.add('card-icon');
    for (const el of [screen, icon, glow]) el?.setAttribute('aria-hidden', 'true');
    title.textContent = name; if (button.dataset.download && card.note === 'Windows app') card.note = window.neoApps.note(button.dataset.download.split('/').pop());
    line.textContent = card.note || '';
    label.append(title, line);
    button.replaceChildren(glow, screen, ...(icon ? [icon] : []), label);
    return { ...card, button, screen, line, ctx: screen.getContext('2d'), shift: i * 1.7, seen: false, w: 0, h: 0, r: 0 };
  });

  function draw(card, now) {
    if (!card.w || !SCREENS[card.art]) return;
    const c = card.ctx;
    c.setTransform(card.r, 0, 0, card.r, 0, 0);
    c.imageSmoothingEnabled = false;
    c.fillStyle = '#0a0d18'; c.fillRect(0, 0, card.w, card.h);
    SCREENS[card.art](c, now / 1000 + card.shift, card.w, card.h);
  }
  function tell() {
    watching?.();
    for (const card of cards) {
      const live = card.live?.() || {};
      const says = live.text || card.note || '';
      if (card.line.textContent !== says) card.line.textContent = says;
      if (live.glow) card.button.dataset.glow = live.glow; else delete card.button.dataset.glow;
    }
  }

  // ---------- keep the screens moving, cheaply ----------
  const busy = () => document.hidden || document.querySelector('dialog[open]');
  let frame = 0;
  function tick() {
    if (busy() || still.matches) { frame = 0; return; }
    const now = performance.now();
    for (const card of cards) if (card.seen) draw(card, now);
    frame = requestAnimationFrame(tick);
  }
  function wake() {
    if (!frame && !busy() && !still.matches) frame = requestAnimationFrame(tick);
  }
  const sizes = new ResizeObserver(list => {
    for (const { target, contentRect } of list) {
      const card = cards.find(k => k.screen === target), dpr = Math.min(3, window.devicePixelRatio || 1);
      if (!contentRect.width) continue;
      card.r = contentRect.width < 200 ? Math.max(1, Math.round(1.34 * dpr)) : 2 * dpr;   // on a phone two fit side by side: finer pixels, still whole ones
      card.w = Math.ceil(contentRect.width * dpr / card.r); card.h = Math.ceil(contentRect.height * dpr / card.r);
      target.width = Math.round(contentRect.width * dpr); target.height = Math.round(contentRect.height * dpr);
      draw(card, performance.now());
    }
  });
  const views = new IntersectionObserver(list => { for (const e of list) cards.find(k => k.button === e.target).seen = e.isIntersecting; });
  for (const card of cards) { sizes.observe(card.screen); views.observe(card.button); }
  document.fonts?.load(`8px ${FONT}`).then(() => cards.forEach(card => draw(card, performance.now()))).catch(() => {});

  // ---------- players on the Minecraft server, checked once a minute while the list is showing ----------
  let asked = 0;
  async function askServer() {
    if (!cards.length && !watching || busy() || Date.now() - asked < 55e3) return;
    asked = Date.now();
    try {
      const s = await (await fetch('/api/mc/status')).json();
      online.up = !!s.online; online.count = s.online ? s.players.online : 0; online.max = s.players?.max || online.max;
    } catch { online.up = online.count = null; }
    tell();
    if (still.matches) for (const card of cards) draw(card, performance.now());
  }
  setInterval(askServer, 60e3);

  const back = () => { tell(); wake(); askServer(); };
  document.addEventListener('visibilitychange', back);
  addEventListener('pageshow', back);
  still.addEventListener('change', wake);
  addEventListener('DOMContentLoaded', () => {
    for (const d of document.querySelectorAll('dialog')) new MutationObserver(back).observe(d, { attributes: true, attributeFilter: ['open'] });
    const dot = document.querySelector('.rl-dot');
    if (dot) new MutationObserver(tell).observe(dot, { attributes: true, attributeFilter: ['class'] });
    back();
    if (still.matches) for (const card of cards) draw(card, performance.now());   // the tools' own scripts are ready now
  });
})();
