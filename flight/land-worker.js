import { rows } from '/flight/land.js?v=1';
onmessage = ({ data: [from, to] }) => { const r = rows(from, to); postMessage(r, [r.h.buffer, r.use.buffer]); };
