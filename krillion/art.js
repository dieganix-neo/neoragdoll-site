// Pixel drawings, one letter per pixel. All made for this game.
export const COLOURS = { w: '#f4f8ff', l: '#cfe6f7', s: '#8fb4d4', d: '#4a6f98', n: '#16233f', k: '#0a1122', r: '#ff3f5e', R: '#b3203f', p: '#ff8fa8', o: '#ff8a3d', y: '#ffcf5c', Y: '#fff0a8', c: '#4fe0ff', b: '#2a8fd0', v: '#a06bff', V: '#5d35b0', g: '#58e0a0' };
const rows = s => s.trim().split(/\s+/);
export const KRILL = rows(`
.........r...r..
..........r.r...
......rrrrrr....
...rrrprprprrr..
..rprprprrrrwkr.
.rprprrRRRRrrrr.
.rprrRR....r.r..
rprrR.....r.r...
rrrR............
rr.R............
r..rr...........
.r...r..........`);
export const BOAT = rows(`
.........k..........
.........krr........
.........krrrr......
........ykrrrrrr....
.......yykwwwwwww...
......yyykrrrrrrrr..
.....yyyykwwwwwwww..
....yyyyykrrrrrrrr..
.........k..........
nnnn.....k......nnnn
.nnnnnnnnnnnnnnnnnn.
.nyynnyynnyynnyynn..
..nnnnnnnnnnnnnnnn..
...nnnnnnnnnnnnnn...`);
// One for each tier, 24 by 24
export const BADGES = [
  `........................ ........................ .....sss................ ...sslllss.............. ..slwwllls...ss......... ..slwllllds.slls........ .slllllllds.sllds....... .slllllllds..sds........ .sllllldds....d......... ..slllddd............... ..sdddds......sssss..... ....dd......ssllllsss... ...........slwwwllllls.. ...........slwwlllllld.. ..ss......slwllllllllds. .slls.....slllllllllldd. .slds.....sllllllllllds. ..dd......sdlllllllldds. ...........sllllllldds.. ...........sddlllddds... ............ssdddddd.... ..............dddd...... ........................ ........................`,
  `........................ ........................ .............cc......... ...........cccb......... .c.......cccccccc....... .cc....ccccccccccccc.... .ccc..cclccccccccccwcc.. ..cccccllcccbcccccwkcc.. ..cccccccccbbccccccccc.. .ccb..ccccccbbcccccbb... .cb....bcccccccccbb..... .b.......bbcccbbb....... ............bb.......... ....bb.................. b.bbccbb.......bb....... bbbcccwkb...b.bbccbb.... b.bbbbbb....bbbcccwkb... ............b.bbbbbb.... ........................ .....bb................. .b.bbccbb............... .bbbcccwkb.............. .b.bbbbbb............... ........................`,
  `........................ ........oooooo.......... ......oopppppoo......... .....opppwpppppo........ ....opppwpppppppo....... ....oppppppppppooo...... ....opppppppppppoo...... ....oppwwppppwwpoo...... ....oppwkppppwkpoo...... ....opppppppppppoo...... .....oppppppppooo....... ......oppkkppooo........ .....oooppppooooo....... ...oopoopoopoooopoo..... ..oppoopo.oppooopppo.... .opo.opo..opoopo..opo... .opo.opo..opoopo...opo.. ..o..opo..opo.opo..opo.. ....opo...opo..opo.opo.. ....opo....opo.opo..o... .....opo...opo.opo...... .....oo...oo...oo....... ........................ ........................`,
  `........................ .............yyy........ ...........yyYYYyy...... ..........d.yYwYyy...... .........d..yyYyy....... ........dd...yyy........ .......dd............... ......VVVVVVV........... ....VVvvvvvvvVV......... ...VvvvvvvvvvvvVV...V... ..VvvwwvvvvvvvvvvV.VvV.. ..VvwwkvvvvvvVvvvvVvvV.. .VvvwwwvvvvvVVvvvvvvV... .VvvvvvvvvvvvvvvvvvV.... Vwvwvwvwvvvvvvvvvvvv.... VkkkkkkkkkvvvvVvvvVvvV.. .kkkkkkkkkVvvVVvvV.VvvV. .VwkwkwkwvvvvvvvV....V.. ..VvvvvvvvvvvvVV........ ...VVvvvvvvVVV.......... .....VVVVVVV............ ........................ ........................ ........................`,
  `...........Y............ ....Y.............Y..... .............y..y....... .Y............yy........ .........yyyyyy.....Y... ......yyyYyYyYyyy....... .....yYyYyYyyyywkyy..... ....yYyYyyooooyyyyyy.... ...yYyYyoo....yoyyy..... ...yYyyo....y..y.y...... ..yYyyo......y..y..y.... ..yYyo........y..y...... Y.yyyo.............Y.... ..yYyo.................. ..yyyo......Y........... ...yyoo................. ...yYyyo..o............. ....yyyyoyyo......Y..... .Y...yyyyyyyo........... .......yyyyooo.......... .........o.ooyy......... ..............yy........ ....Y....Y.........Y.... ........................`,
].map(rows);
export function paint(ctx, picture, x, y, flip = false, tint) {
  picture.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const c = COLOURS[row[flip ? row.length - 1 - i : i]]; if (c) { ctx.fillStyle = tint || c; ctx.fillRect(x + i, y + j, 1, 1); } } });
}
export function badge(canvas, tier) {
  canvas.width = canvas.height = 24;
  paint(canvas.getContext('2d'), BADGES[tier], 0, 0);
}
