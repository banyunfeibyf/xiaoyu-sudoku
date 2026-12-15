const CACHE_NAME = 'xiaoyu-sudoku-v2';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './src/main.js',
  './src/engine/prng.js',
  './src/engine/solver.js',
  './src/engine/logicSolver.js',
  './src/engine/generator.js',
  './src/state/syncCode.js',
  './src/state/store.js',
  './src/ui/sound.js',
  './src/ui/confetti.js',
  './src/ui/boardRenderer.js',
  './src/ui/views.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Network-first for all same-origin GET requests so deployed fixes reach phones immediately,
// with seamless offline cache fallback.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  const isNav = event.request.mode === 'navigate' || event.request.destination === 'document';
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          const cacheKey = isNav ? './index.html' : event.request;
          caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, copy));
        }
        return res;
      })
      .catch(() => caches.match(isNav ? './index.html' : event.request))
  );
});
