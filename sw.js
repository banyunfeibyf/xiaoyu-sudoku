const CACHE_NAME = 'xiaoyu-sudoku-v3';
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

async function networkFirstWithTimeout(request, cacheKey, timeoutMs = 3500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(request, { signal: controller.signal });
    clearTimeout(timer);
    if (res && res.status === 200) {
      const copy = res.clone();
      caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, copy));
    }
    return res;
  } catch {
    clearTimeout(timer);
    const cached = await caches.match(cacheKey);
    if (cached) return cached;
    return fetch(request);
  }
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  const isNav = event.request.mode === 'navigate' || event.request.destination === 'document';
  const cacheKey = isNav ? './index.html' : event.request;
  event.respondWith(networkFirstWithTimeout(event.request, cacheKey));
});
