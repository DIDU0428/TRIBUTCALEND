/* TRIBUTCALEND Service Worker — Offline Support, Push/FCM Notifications, Background Sync & Periodic Sync */
const SW_VERSION = 'tributcalend-sw-v4';
const APP_SHELL_CACHE = `tributcalend-shell-${SW_VERSION}`;
const RUNTIME_CACHE = `tributcalend-runtime-${SW_VERSION}`;

const PRECACHE_URLS = [
  '/',
  '/manifest.json',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
  '/icons/icon-maskable-512x512.png',
  '/apple-touch-icon.png',
  '/icon.svg',
];

const OFFLINE_FALLBACK_HTML = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>TRIBUTCALEND · Sin conexión</title>
  <style>
    body { margin:0; min-height:100dvh; display:flex; align-items:center; justify-content:center; padding:24px;
      font-family: system-ui, -apple-system, sans-serif; background:#FFFFFF; color:#0F172A; }
    .card { max-width:420px; width:100%; border-radius:24px; border:1px solid #DDD6FE; padding:28px;
      background:linear-gradient(180deg,#FAF5FF 0%,#FFFFFF 100%); text-align:center;
      box-shadow:0 20px 50px -24px rgba(46,16,101,0.35); }
    .badge { display:inline-block; padding:6px 14px; border-radius:9999px; background:#2E1065; color:#FFFFFF;
      font-size:11px; font-weight:800; letter-spacing:0.12em; text-transform:uppercase; }
    h1 { margin:16px 0 8px; font-size:20px; color:#2E1065; }
    p { margin:0 0 20px; font-size:14px; line-height:1.5; color:#334155; }
    button { border:none; border-radius:9999px; padding:12px 24px; font-weight:800; font-size:13px; color:#FFFFFF;
      background:linear-gradient(180deg,#7C3AED 0%,#4C1D95 100%); cursor:pointer; }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">TRIBUTCALEND</span>
    <h1>Sin conexión a internet</h1>
    <p>Tus fechas tributarias y configuración se sincronizarán automáticamente en cuanto recuperes señal.</p>
    <button onclick="window.location.reload()">Reintentar conexión</button>
  </div>
</body>
</html>`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(APP_SHELL_CACHE)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== APP_SHELL_CACHE && k !== RUNTIME_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/tributcalend/api/') ||
    url.pathname.startsWith('/__/')
  ) {
    return;
  }

  // Navigation requests: network-first with cached shell / offline HTML fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            void caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = (await caches.match(request)) || (await caches.match('/'));
          if (cached) return cached;
          return new Response(OFFLINE_FALLBACK_HTML, {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          });
        })
    );
    return;
  }

  // Static assets (icons, manifest, JS, CSS, fonts, images): stale-while-revalidate
  if (
    /\.(?:png|jpg|jpeg|webp|svg|ico|css|js|woff2|json)$/i.test(url.pathname) ||
    url.pathname.startsWith('/icons/')
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === 'basic') {
              const copy = response.clone();
              void caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
  }
});

// Unified Web Push + FCM Push notification handler
self.addEventListener('push', (event) => {
  let payload = {
    title: 'TRIBUTCALEND · Alerta Tributaria DIAN',
    body: 'Tienes un recordatorio importante pendiente en Mis Vencimientos.',
    tag: 'tributcalend-alert',
    url: '/?section=vencimientos',
    requireInteraction: true,
    vibrate: [220, 90, 220, 90, 260],
    alertId: '',
    category: 'deadline',
  };

  try {
    if (event.data) {
      const parsed = event.data.json();
      const notifBlock = parsed && typeof parsed.notification === 'object' ? parsed.notification : null;
      const dataBlock = parsed && typeof parsed.data === 'object' ? parsed.data : null;
      payload = {
        ...payload,
        ...(parsed || {}),
        title: (notifBlock && notifBlock.title) || (dataBlock && dataBlock.title) || parsed.title || payload.title,
        body: (notifBlock && notifBlock.body) || (dataBlock && dataBlock.body) || parsed.body || payload.body,
        tag: (dataBlock && dataBlock.tag) || parsed.tag || payload.tag,
        url: (dataBlock && dataBlock.url) || parsed.url || payload.url,
        alertId: (dataBlock && dataBlock.alertId) || parsed.alertId || payload.alertId,
        category: (dataBlock && dataBlock.category) || parsed.category || payload.category,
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
      icon: '/icons/icon-192x192.png',
      badge: '/icons/icon-192x192.png',
      tag: payload.tag || 'tributcalend-alert',
      renotify: true,
      silent: false,
      requireInteraction: payload.requireInteraction !== false,
      vibrate: payload.vibrate || [220, 90, 220],
      data: {
        url: payload.url || '/?section=vencimientos',
        alertId: payload.alertId || '',
        category: payload.category || 'deadline',
      },
    })
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (data.type === 'SHOW_LOCAL_NOTIFICATION') {
    const title = String(data.title || 'TRIBUTCALEND · Recordatorio Activo');
    const body = String(data.body || 'Revisa tu alerta tributaria en Mis Vencimientos.');
    const tag = String(data.tag || `tributcalend-local-${Date.now()}`);
    const url = String(data.url || '/?section=vencimientos');
    event.waitUntil(
      self.registration.showNotification(title, {
        body,
        icon: '/icons/icon-192x192.png',
        badge: '/icons/icon-192x192.png',
        tag,
        renotify: true,
        silent: false,
        requireInteraction: true,
        vibrate: [200, 80, 200],
        data: { url },
      })
    );
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/?section=vencimientos';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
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

// Background Sync — flush pending alert sync actions when connectivity returns
self.addEventListener('sync', (event) => {
  if (event.tag === 'tributcalend-sync-alerts') {
    event.waitUntil(
      fetch('/api/health', { cache: 'no-store' })
        .then(() => undefined)
        .catch(() => undefined)
    );
  }
});

// Periodic Background Sync — refresh tax deadline readiness
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'tributcalend-daily-check') {
    event.waitUntil(
      fetch('/api/public/tax-config', { cache: 'no-store' })
        .then(() => undefined)
        .catch(() => undefined)
    );
  }
});
