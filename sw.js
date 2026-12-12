const CACHE_NAME = 'sandro-stream-plus-v1';
const STATIC_ASSETS = [
  './tvx.html',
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

const ALL_CACHE = [...STATIC_ASSETS, ...ICONS, ...EXTERNAL_LIBS];

// =========================================================
// INSTALL - Precache risorse essenziali
// =========================================================
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ALL_CACHE);
    }).catch((err) => {
      console.warn('[SW] Precache parziale (alcune icone mancanti?):', err);
    })
  );
  self.skipWaiting();
});

// =========================================================
// ACTIVATE - Pulizia cache obsolete
// =========================================================
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

// =========================================================
// FETCH - Strategie per tipo di risorsa
// =========================================================
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Ignora metodi diversi da GET
  if (request.method !== 'GET') return;

  // 1) STREAM VIDEO / PLAYLIST: lascia passare (network only)
  // Non vogliamo cacheare flussi HLS live
  if (/\.(m3u8|ts|mp4|webm|mpd|aac|opus)(\?.*)?$/i.test(request.url)) {
    return;
  }

  // 2) LIBRERIE ESTERNE (HLS.js): Stale While Revalidate
  // Servi subito dalla cache, ma aggiorna in background
  if (url.hostname.includes('cdn.jsdelivr.net') || 
      url.hostname.includes('unpkg.com') ||
      url.hostname.includes('cdnjs.cloudflare.com')) {
    
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return networkResponse;
        }).catch(() => cached);

        return cached || networkFetch;
      })
    );
    return;
  }

  // 3) APP SHELL & ICONE: Cache First, fallback network
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;

      return fetch(request).then((response) => {
        if (!response || response.status !== 200 || response.type === 'opaque') {
          return response;
        }
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        return response;
      }).catch(() => {
        // Offline: se è una navigazione, servi l'app shell
        if (request.mode === 'navigate') {
          return caches.match('./tvx.html');
        }
        // Altrimenti errore silenzioso
        return new Response('Risorsa non disponibile offline', { 
          status: 503, 
          headers: { 'Content-Type': 'text/plain' } 
        });
      });
    })
  );
});