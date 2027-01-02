// Safe static-shell-only service worker. NEVER caches authenticated HTML, credentials, or /web-api responses.
const CACHE_NAME = 'solarguard-static-v18';
const STATIC_ASSETS = [
  '/static/css/tokens.css',
  '/static/css/layout.css',
  '/static/css/components.css',
  '/static/css/overview_ref.css',
  '/static/css/animations.css',
  '/static/img/solar-panel.jpg',
  '/static/js/core.js',
  '/static/js/animate.js',
  '/static/js/charts.js',
  '/static/js/live.js',
  '/manifest.webmanifest'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || !url.pathname.startsWith('/static/') && url.pathname !== '/manifest.webmanifest') {
    return;
  }
  event.respondWith(
    caches.match(req).then((cached) => cached || fetch(req).then((res) => {
      if (res.ok) {
        const clone = res.clone();
        caches.open(CACHE_NAME).then((c) => c.put(req, clone));
      }
      return res;
    }))
  );
});
