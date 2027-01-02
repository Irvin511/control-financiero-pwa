const CACHE_NAME = 'cf-irvin-shell-v23';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './logos/amex.svg',
  './logos/viva.svg',
  './logos/hsbc_mx.png',
  './logos/banamex_app.png',
  './logos/nu_app.png',
  './logos/invex_now.png',
  './logos/fcredit_app.png',
  './logos/mp_app.png',
  './logos/rappi_app.png',
  './logos/bbva_app.png',
  './logos/plata_app.png',
  './logos/openbank_app.png',
  './logos/finsus_app.png',
  './logos/sivale_app.png',
  './logos/costco.svg',
  './logos/merchants/starbucks.svg',
  './logos/merchants/mcdonalds.svg',
  './logos/merchants/amazon.svg',
  './logos/merchants/mercadolibre.svg',
  './logos/merchants/oxxo.svg',
  './logos/merchants/uber.svg',
  './logos/merchants/walmart.svg',
  './logos/merchants/cinepolis.svg',
  './logos/merchants/seveneleven.svg',
  './logos/merchants/spotify.svg',
  './logos/merchants/netflix.svg',
  './logos/merchants/google.svg',
  './logos/merchants/movistar.svg',
];

function isDynamicDataRequest(url) {
  const host = url.hostname.toLowerCase();
  const full = url.href.toLowerCase();
  return (
    host.includes('script.google.com') ||
    host.includes('googleusercontent.com') ||
    host.includes('docs.google.com') ||
    host.includes('sheets.googleapis.com') ||
    full.includes('.csv') ||
    full.includes('format=csv') ||
    full.includes('gviz/tq') ||
    full.includes('api=1')
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  const msgType = event && event.data && event.data.type;
  if (msgType === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (msgType === 'PURGE_DATA_CACHES') {
    event.waitUntil(
      caches.keys().then((keys) =>
        Promise.all(
          keys.map((key) =>
            caches.open(key).then((cache) =>
              cache.keys().then((requests) =>
                Promise.all(
                  requests
                    .filter((req) => {
                      try {
                        return isDynamicDataRequest(new URL(req.url));
                      } catch {
                        return false;
                      }
                    })
                    .map((req) => cache.delete(req))
                )
              )
            )
          )
        )
      )
    );
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Nunca cachear respuestas de Google Sheets, CSV o Apps Script: siempre red sin caché
  if (isDynamicDataRequest(url)) {
    event.respondWith(fetch(request, { cache: 'no-store' }));
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-cache' })
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put('./index.html', clone)).catch(() => {});
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((res) => {
            if (res && res.status === 200) {
              const clone = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(request, clone)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
  }
});
