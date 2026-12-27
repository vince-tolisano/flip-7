// Serves the app from cache so it opens instantly and works offline, and
// refreshes the cache in the background so updates show on the next launch.
const CACHE = 'flip7-v1';
const FILES = [
  './', './style.css', './app.js', './game.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'no-cache' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith('flip7-') && key !== CACHE).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { scope } = self.registration;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;

  const url = request.mode === 'navigate' ? scope : request.url;
  const opened = caches.open(CACHE);
  const fresh = fetch(url, { cache: 'no-cache' }).then(async (response) => {
    if (response.ok) await (await opened).put(url, response.clone());
    return response;
  });
  event.waitUntil(fresh.catch(() => {}));
  event.respondWith(opened.then((cache) => cache.match(url)).then((cached) => cached || fresh));
});
