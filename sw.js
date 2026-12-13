const CACHE_NAME = 'sandro-stream-plus-v2';

const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json'
];

const ICONS = [
  './icone/sandro-icon-76.png',
  './icone/sandro-icon-152.png',
  './icone/sandro-icon-167.png',
  './icone/sandro-icon-180.png',
  './icone/sandro-icon-192.png',
  './icone/sandro-icon-512.png'
];

const EXTERNAL_LIBS = [
  'https://cdn.jsdelivr.net/npm/hls.js@latest'
];

const ALL_CACHE = [
  ...STATIC_ASSETS,
  ...ICONS,
  ...EXTERNAL_LIBS
];

// INSTALL
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(ALL_CACHE))
      .catch(err => console.warn('[SW] Precache:', err))
  );

  self.skipWaiting();
});

// ACTIVATE
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key !== CACHE_NAME)
          .map(key => caches.delete(key))
      )
    )
  );

  self.clients.claim();
});

// FETCH
self.addEventListener('fetch', event => {

  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== 'GET') return;

  // Stream video live: solo rete
  if (/\.(m3u8|ts|mp4|webm|mpd|aac|opus)(\?.*)?$/i.test(request.url)) {
    return;
  }

  // CDN
  if (
    url.hostname.includes('cdn.jsdelivr.net') ||
    url.hostname.includes('unpkg.com') ||
    url.hostname.includes('cdnjs.cloudflare.com')
  ) {

    event.respondWith(
      caches.match(request).then(cached => {

        const networkFetch = fetch(request)
          .then(response => {

            if (response && response.status === 200) {
              const clone = response.clone();

              caches.open(CACHE_NAME)
                .then(cache => cache.put(request, clone));
            }

            return response;
          })
          .catch(() => cached);

        return cached || networkFetch;
      })
    );

    return;
  }

  // Cache First
  event.respondWith(

    caches.match(request).then(cached => {

      if (cached) {
        return cached;
      }

      return fetch(request)

        .then(response => {

          if (
            !response ||
            response.status !== 200 ||
            response.type === 'opaque'
          ) {
            return response;
          }

          const clone = response.clone();

          caches.open(CACHE_NAME)
            .then(cache => cache.put(request, clone));

          return response;
        })

        .catch(() => {

          if (request.mode === 'navigate') {
            return caches.match('./index.html');
          }

          return new Response(
            'Risorsa non disponibile offline',
            {
              status: 503,
              headers: {
                'Content-Type': 'text/plain'
              }
            }
          );
        });

    })

  );

});
