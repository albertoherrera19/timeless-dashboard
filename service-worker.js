// Service worker del dashboard: cachea el "cascarón" de la app para abrir offline.
// Los datos de Google Sheets NO se cachean aquí: app.js guarda el último
// snapshot en localStorage y lo muestra cuando no hay conexión.
// Las demás páginas de la cuenta comparten este almacén: solo se borran las
// versiones viejas del dashboard, nunca las cachés de otra app.
const CACHE_PREFIX = 'timeless-dashboard-';
const CACHE = CACHE_PREFIX + 'v133';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './config.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('install', (event) => {
  event.waitUntil(
    // 'reload': baja los archivos de la red. Sin esto, el navegador podía guardar
    // en la versión nueva el app.js viejo que aún tenía en su propia caché.
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS.map((u) => new Request(u, {cache: 'reload'}))))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Cache-first solo para archivos del mismo origen (la app en sí).
// Las peticiones a docs.google.com (CSVs) van siempre directo a la red.
// config.js va red-primero: así, cuando pegues tus URLs y hagas push,
// la PWA instalada toma la configuración nueva sin esperar otra versión.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/config.js')) {
    event.respondWith(
      fetch(event.request).then((response) => {
        if (response && response.status === 200) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        }
        return response;
      }).catch(() => caches.match(event.request))
    );
    return;
  }
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        }
        return response;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
