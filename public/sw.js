/* TRIBUTCALEND Service Worker — Web Push & Native Device Alerts */
const SW_VERSION = 'tributcalend-sw-v2';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'TRIBUTCALEND · Alerta Tributaria',
    body: 'Tienes un recordatorio importante pendiente en tu panel fiscal.',
    tag: 'tributcalend-alert',
    url: '/',
    requireInteraction: true,
    vibrate: [180, 80, 180],
  };

  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = {
        ...payload,
        ...parsed,
      };
    }
  } catch {
    try {
      const txt = event.data ? event.data.text() : '';
      if (txt) payload.body = txt;
    } catch {
      // keep defaults
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icon.svg',
      badge: '/icon.svg',
      tag: payload.tag || 'tributcalend-alert',
      renotify: true,
      requireInteraction: payload.requireInteraction !== false,
      vibrate: payload.vibrate || [180, 80, 180],
      data: {
        url: payload.url || '/',
        alertId: payload.alertId || '',
        category: payload.category || 'deadline',
      },
    })
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'SHOW_LOCAL_NOTIFICATION') {
    const title = String(data.title || 'TRIBUTCALEND · Recordatorio Activo');
    const body = String(data.body || 'Revisa tu alerta tributaria en TRIBUTCALEND.');
    const tag = String(data.tag || `tributcalend-local-${Date.now()}`);
    const url = String(data.url || '/');
    event.waitUntil(
      self.registration.showNotification(title, {
        body,
        icon: '/icon.svg',
        badge: '/icon.svg',
        tag,
        renotify: true,
        requireInteraction: true,
        vibrate: [160, 70, 160],
        data: { url },
      })
    );
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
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
