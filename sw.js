const CACHE_VERSION = 'surveyflow-v8-mobile-workspace-docker';
const PRECACHE = [
  '/',
  '/index.html',
  '/my.html',
  '/explore.html',
  '/create.html',
  '/survey.html',
  '/dashboard.html',
  '/css/base.css',
  '/css/components.css',
  '/css/survey-builder.css',
  '/css/survey-form.css',
  '/css/dashboard.css',
  '/css/landing.css',
  '/css/explore.css',
  '/css/stats-modal.css',
  '/css/workspace.css',
  '/js/app.js',
  '/js/builder.js',
  '/js/survey.js',
  '/js/dashboard.js',
  '/js/storage.js',
  '/js/export.js',
  '/js/utils.js',
  '/js/site-config.js',
  '/js/api.js',
  '/js/landing.js',
  '/js/explore.js',
  '/js/stats-modal.js',
  '/manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(PRECACHE)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Never cache external API calls
  if (url.origin !== self.location.origin) return;
  // Never cache dynamic API endpoints
  if (url.pathname.startsWith('/api/')) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const clone = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => caches.match('/index.html'));
    })
  );
});
