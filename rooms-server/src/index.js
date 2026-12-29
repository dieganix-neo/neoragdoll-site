// rooms.neoragdoll.co.uk: who is in which online room, and passing messages between them.
// One object holds every room, in memory. That keeps the list of rooms exact, and one object that never
// sleeps still fits in Cloudflare's free plan. Nothing is stored.
import { DurableObject } from 'cloudflare:workers';
import { Rooms } from './rooms.js';

const OURS = /^https:\/\/([a-z0-9-]+\.)?(neoragdoll\.co\.uk|neoragdoll-site\.pages\.dev)$|^http:\/\/localhost(:\d+)?$/;
export default {
  async fetch(request, env) {
    const origin = request.headers.get('origin') || '';
    if (request.headers.get('upgrade') !== 'websocket') return Response.json({ ok: true }, { headers: { 'access-control-allow-origin': '*', 'cache-control': 'no-store' } });
    if (!OURS.test(origin)) return new Response('Not from here', { status: 403 });
    return env.ROOMS.get(env.ROOMS.idFromName('all'), { locationHint: 'weur' }).fetch(request);
  },
};

export class RoomServer extends DurableObject {
  rooms = new Rooms();
  timer = null;
  async fetch(request) {
    const [theirs, ours] = Object.values(new WebSocketPair()); ours.accept();
    const line = this.rooms.connect({ send: s => { try { ours.send(s); } catch {} }, close: () => { try { ours.close(1000); } catch {} } }, request.headers.get('cf-connecting-ip') || '');
    if (!line) { ours.close(1013, 'Busy'); return new Response(null, { status: 101, webSocket: theirs }); }
    ours.addEventListener('message', e => line.hear(e.data));
    for (const n of ['close', 'error']) ours.addEventListener(n, () => line.lost());
    this.timer ??= setInterval(() => { this.rooms.sweep(); if (!this.rooms.people.size && !this.rooms.lines.size) { clearInterval(this.timer); this.timer = null; } }, 5000);
    return new Response(null, { status: 101, webSocket: theirs });
  }
}
