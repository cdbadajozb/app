// Service worker de la app: recibe los avisos y abre la app al tocarlos.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { titulo: 'C.D. Badajoz', cuerpo: e.data?.text() || '' }; }
  e.waitUntil(self.registration.showNotification(d.titulo || 'C.D. Badajoz', {
    body: d.cuerpo || '',
    icon: 'img/icono-192.png',
    badge: 'img/icono-192.png',
    data: { url: d.url || './' },
    vibrate: [80, 40, 80],
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || './', self.registration.scope).href;
  e.waitUntil((async () => {
    const ventanas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const v of ventanas) { if ('focus' in v) { await v.navigate(url).catch(() => {}); return v.focus(); } }
    return self.clients.openWindow(url);
  })());
});
