// the rooms server on this computer, for tests: node dev/rooms_local.mjs [port] [delay in ms each way]
import { createRequire } from 'node:module';
const { WebSocketServer } = createRequire(process.cwd() + '/')('ws');
const { Rooms } = await import(process.env.ROOMS || '../../rooms-server/src/rooms.js');
const port = Number(process.argv[2] || 8799), lag = Number(process.argv[3] || 0), rooms = new Rooms(); let n = 0, bytes = 0, top = 0;
const late = f => lag ? setTimeout(f, lag) : f();
new WebSocketServer({ port }).on('connection', ws => {
  const line = rooms.connect({ send: s => late(() => { if (ws.readyState === 1) ws.send(s); }), close: () => { console.log('dropped'); ws.close(); } }, '');
  ws.on('message', d => { const s = d.toString(); n++; bytes += s.length; top = Math.max(top, s.length); late(() => { if (ws.readyState === 1) line.hear(s); }); }); ws.on('close', () => line.lost());
});
setInterval(() => rooms.sweep(), 5000); setInterval(() => { if (n) console.log(`${n / 5} messages a second, ${Math.round(bytes / n)} bytes each, longest ${top}`); n = bytes = 0; }, 5000);
console.log('rooms on', port, 'delay', lag);
setInterval(() => { const k = [...rooms.rooms.keys()].join(); if (k) console.log("CODE " + k); }, 1000);
