// Shows the chat notifications the Minecraft server sends (neo-chat mod), also while the dashboard is closed.
// Served as /sw.js on server.neoragdoll.co.uk.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch {}
  const [title, body] = d.k === 'on' ? ['Notifications are on', 'You will hear when someone joins, leaves or talks.']
    : d.k === 'chat' ? [d.n || 'Chat', d.x]
    : [d.x || 'NEO Server', ''];
  const head = /^\w{1,16}$/.test(d.n || '') ? `https://mc-heads.net/avatar/${d.n}/128` : '/icons/icon-192.png';
  // Always shown: iPads take the permission away from sites that get a push and show nothing.
  e.waitUntil(self.registration.showNotification(title, { body, icon: head, badge: '/icons/icon-192.png', timestamp: d.t || Date.now() }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (!open) return self.clients.openWindow('/#chat');
    open.postMessage('chat');
    return open.focus();
  })());
});
