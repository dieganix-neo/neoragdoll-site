// The line to rooms.neoragdoll.co.uk (rooms-server/): connects, comes back by itself after a drop with the
// same seat, and works out what time it is on the server, so everyone's race starts at the same moment.
const local = location.hostname === 'localhost', HOST = local ? 'localhost:8799' : 'rooms.neoragdoll.co.uk', S = local ? '' : 's';
export const awake = () => fetch(`http${S}://${HOST}/`, { signal: AbortSignal.timeout?.(8000) }).then(r => r.ok, () => false);

// hear(type, message): everything the server says, and 'off' when the line drops
export function makeNet(who, hear, game = 'racing') {
  let ws = null, want = false, wait = 500, retry = 0, beat = 0, heard = 0, trips = [];
  const key = { get: () => { try { return sessionStorage.getItem(`neo-${game}-seat`) || undefined; } catch {} }, set: v => { try { v ? sessionStorage.setItem(`neo-${game}-seat`, v) : sessionStorage.removeItem(`neo-${game}-seat`); } catch {} } };
  const net = {
    id: 0, on: false, gap: 0,
    now: () => performance.now() + net.gap,
    send(t, m) { if (net.on && ws?.readyState === 1) ws.send(JSON.stringify({ t, ...m })); },
    get waiting() { return ws?.bufferedAmount || 0; },
    open() { want = true; if (!ws) dial(); }, get seat() { return !!key.get(); },
    close() { want = false; clearTimeout(retry); key.set(); drop(); },
  };
  const ping = () => { if (ws?.readyState === 1) ws.send(JSON.stringify({ t: 'ping', c: performance.now() })); };
  function drop() { const old = ws; ws = null; net.on = false; clearInterval(beat); if (old) { old.onopen = old.onmessage = old.onclose = null; try { old.close(); } catch {} } }
  function lost() { const was = net.on; drop(); if (!want) return; if (was) hear('off', {}); clearTimeout(retry); retry = setTimeout(dial, wait); wait = Math.min(8000, wait * 2); }
  function dial() {
    clearTimeout(retry); drop(); try { ws = new WebSocket(`ws${S}://${HOST}/`); } catch { return lost(); } heard = performance.now(); trips = [];
    ws.onclose = lost; ws.onopen = () => { ws.send(JSON.stringify({ t: 'hi', game, key: key.get(), ...who() })); for (let i = 0; i < 5; i++) setTimeout(ping, i * 120); };
    beat = setInterval(() => { if (performance.now() - heard > 11000) lost(); else ping(); }, 4000);
    ws.onmessage = e => {
      const now = performance.now(); heard = now; let m; try { m = JSON.parse(e.data); } catch { return; }
      // The quickest of the last trips there and back tells the time best
      if (m.t === 'pong') { trips.push({ trip: now - m.c, gap: m.s + (now - m.c) / 2 - now }); if (trips.length > 10) trips.shift(); net.gap = trips.reduce((a, b) => b.trip < a.trip ? b : a).gap; return; }
      if (m.t === 'hi') { net.id = m.id; key.set(m.key); net.on = true; wait = 500; }
      hear(m.t, m);
    };
  }
  addEventListener('online', () => { if (want && !net.on) dial(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && want && (!net.on || performance.now() - heard > 6000)) dial(); });
  return net;
}
