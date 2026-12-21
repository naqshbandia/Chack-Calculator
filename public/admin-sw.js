const ADMIN_CACHE_NAME = 'abuhamad-admin-pwa-v8';
const ADMIN_PRECACHE_URLS = [
  './admin.html',
  './admin-manifest.webmanifest?v=5',
  './admin-icon.svg?v=5',
  './admin-pwa-192x192.png?v=5',
  './admin-pwa-512x512.png?v=5',
  './admin-pwa-maskable-512x512.png?v=5',
];

function isRealAdminHtml(text) {
  return (
    typeof text === 'string' &&
    text.includes('AbuHamad Admin Control') &&
    !text.includes('Please wait while your application starts')
  );
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(ADMIN_CACHE_NAME).then((cache) => cache.addAll(ADMIN_PRECACHE_URLS)).catch(() => undefined)
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('abuhamad-admin-pwa-') && k !== ADMIN_CACHE_NAME)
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

  // Never intercept Firebase Auth redirect handlers or Firestore/config endpoints with stale cache
  if (
    url.pathname.includes('/__/auth/') ||
    url.pathname.includes('/__/firebase/')
  ) {
    return;
  }

  // Network-first for dynamic Firebase config and admin.html navigations
  if (
    request.mode === 'navigate' ||
    url.pathname.endsWith('/admin.html') ||
    url.pathname.endsWith('/firebase-applet-config.json')
  ) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res && res.ok) {
            if (url.pathname.endsWith('/firebase-applet-config.json')) {
              const copy = res.clone();
              caches.open(ADMIN_CACHE_NAME).then((c) => c.put(request, copy)).catch(() => undefined);
              return res;
            }
            const textCopy = res.clone();
            const cacheCopy = res.clone();
            return textCopy
              .text()
              .then((html) => {
                if (isRealAdminHtml(html)) {
                  caches.open(ADMIN_CACHE_NAME).then((c) => c.put(request, cacheCopy)).catch(() => undefined);
                  return res;
                }
                // Server returned cold-start splash screen — serve cached real Admin Panel if available
                return caches
                  .match(request)
                  .then((cached) => cached || caches.match('./admin.html'))
                  .then((cached) => cached || res);
              })
              .catch(() => res);
          }
          return res;
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match('./admin.html')))
    );
    return;
  }

  // Stale-while-revalidate for static assets under admin scope
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(ADMIN_CACHE_NAME).then((c) => c.put(request, copy)).catch(() => undefined);
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsList) => {
      for (const client of clientsList) {
        if (client.url.includes('admin.html') && 'focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('./admin.html');
      }
      return undefined;
    })
  );
});
