// Liquid glass for the Tools page: the tool buttons, dialogs and close buttons
// use the clear CSS glass material (thin bright rim, pointer glare, springy
// press, and real edge refraction in Chromium browsers).

import { liquidGlass } from '/liquid-glass.js?v=20261222222844';

for (const b of document.querySelectorAll('.tools-actions button, .tools-actions a')) liquidGlass(b, { bezel: 24 });
// Tools open full screen, so the dialogs themselves are no longer glass panels.
for (const b of document.querySelectorAll('.dialog-head button')) liquidGlass(b, { bezel: 14 });
const search = document.querySelector('.search');
if (search) liquidGlass(search, { bezel: 14, press: false });
for (const c of document.querySelectorAll('.chip')) liquidGlass(c, { bezel: 10 });
