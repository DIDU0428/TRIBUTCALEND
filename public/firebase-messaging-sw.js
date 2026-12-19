/* TRIBUTCALEND Firebase Cloud Messaging Background Service Worker */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let title = 'TRIBUTCALEND · Alerta Tributaria DIAN';
  let body = 'Tienes un recordatorio importante en Mis Vencimientos.';
  let url = '/?section=vencimientos';
  let tag = 'tributcalend-fcm-alert';

  try {
    if (event.data) {
      const raw = event.data.json();
      const notif = raw.notification || {};
      const data = raw.data || {};
      title = notif.title || data.title || raw.title || title;
      body = notif.body || data.body || raw.body || body;
      url = data.url || raw.url || url;
      tag = data.tag || raw.tag || tag;
    }
  } catch {
    // keep default notification copy
  }

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icons/icon-192x192.png',
      badge: '/icons/icon-192x192.png',
      tag,
      renotify: true,
      silent: false,
      requireInteraction: true,
      vibrate: [220, 90, 220],
      data: { url },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/?section=vencimientos';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsList) => {
      for (const client of clientsList) {
        if ('focus' in client) {
          if ('navigate' in client && typeof client.navigate === 'function') {
            return client.navigate(targetUrl).then(() => client.focus()).catch(() => client.focus());
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
