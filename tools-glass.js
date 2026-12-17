// Liquid glass for the Tools page: the tool buttons, dialogs and close buttons
// use the clear CSS glass material (thin bright rim, pointer glare, springy
// press, and real edge refraction in Chromium browsers).

import { liquidGlass } from '/liquid-glass.js?v=20261217184444';

for (const b of document.querySelectorAll('.tools-actions button')) liquidGlass(b, { bezel: 24 });
for (const d of document.querySelectorAll('dialog')) liquidGlass(d, { bezel: 28, press: false, blur: 7, frost: 16, tint: 'rgba(8,13,24,.58)', strength: .8 });
for (const b of document.querySelectorAll('.dialog-head button')) liquidGlass(b, { bezel: 14 });
const search = document.querySelector('.search');
if (search) liquidGlass(search, { bezel: 14, press: false });
for (const c of document.querySelectorAll('.chip')) liquidGlass(c, { bezel: 10 });
