/*
 * PetaWarga minimal static-shell Service Worker (PW-10).
 * Privacy rule (BR-11 / BR-12):
 *   - Caches ONLY allowlisted static shell icons and manifest.
 *   - NEVER caches /api/*, authenticated pages, photos, JSON payloads, or personal data.
 */
const SHELL_CACHE = 'petawarga-static-shell-v1';
const STATIC_ALLOWLIST = new Set([
  '/manifest.webmanifest',
  '/icons/icon-192.svg',
  '/icons/icon-512.svg',
]);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(Array.from(STATIC_ALLOWLIST)))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== SHELL_CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (url.search.length > 0) return;
  if (!STATIC_ALLOWLIST.has(url.pathname)) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res.ok && res.type === 'basic') {
          const clone = res.clone();
          caches.open(SHELL_CACHE).then((cache) => cache.put(req, clone));
        }
        return res;
      });
    }),
  );
});
