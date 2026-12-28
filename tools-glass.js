// Liquid glass for the Tools page: the tool buttons, dialogs and close buttons
// use the clear CSS glass material (thin bright rim, pointer glare, springy
// press, and real edge refraction in Chromium browsers).

import { liquidGlass } from '/liquid-glass.js?v=20261228214635';

// The cards' see-through part is drawn by motes.js: 24 live backdrop filters made the page lag.
for (const b of document.querySelectorAll('.tools-actions button')) liquidGlass(b, { painted: true });
// Tools open full screen, so the dialogs themselves are no longer glass panels.
for (const b of document.querySelectorAll('.dialog-head button')) liquidGlass(b, { bezel: 14 });
const search = document.querySelector('.search');
if (search) liquidGlass(search, { bezel: 14, press: false });
