// Math Fish Service Worker — BUILD_VERSION is stamped automatically during build.
const CACHE_PREFIX = 'math-fish-';
const BUILD_VERSION = '__BUILD_VERSION__';
const CACHE_NAME = `${CACHE_PREFIX}${BUILD_VERSION}`;

self.addEventListener('install', () => {
  // Prompt-to-refresh: do NOT call skipWaiting() here so active gameplay is never interrupted.
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          // Shared-origin rule: ONLY delete caches owned by math-fish- prefix
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim())
      .then(() =>
        self.clients.matchAll({ includeUncontrolled: true }).then((clients) => {
          clients.forEach((client) => {
            client.postMessage({ type: 'SW_ACTIVATED', version: BUILD_VERSION });
          });
        }),
      ),
  );
});

self.addEventListener('message', (event) => {
  const type = event.data?.type;
  if (type === 'GET_VERSION') {
    event.ports?.[0]?.postMessage({ version: BUILD_VERSION });
  } else if (type === 'SKIP_WAITING') {
    event.waitUntil(self.skipWaiting());
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  // Never intercept Range requests (iOS Safari MP3 audio streaming uses HTTP 206 Range)
  if (req.headers && req.headers.has('range')) return;

  const url = new URL(req.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Never intercept cross-origin requests (Firestore streams, Google Fonts, etc.)
  if (url.origin !== self.location.origin) return;

  // Exclude Vite dev endpoints, version probe, and sw.js itself
  if (
    url.pathname.includes('/@vite/') ||
    url.pathname.includes('/@react-refresh') ||
    url.pathname.includes('/node_modules/') ||
    url.pathname.endsWith('/version.json') ||
    url.pathname.endsWith('/sw.js')
  ) {
    return;
  }

  // Navigation requests (HTML): network-first bypassing browser HTTP cache to prevent stale chunks
  if (req.mode === 'navigate' || url.pathname.endsWith('.html')) {
    event.respondWith(
      (async () => {
        try {
          const freshReq = new Request(req.url, {
            method: 'GET',
            cache: 'no-cache',
            credentials: 'same-origin',
            redirect: 'manual',
          });
          const res = await fetch(freshReq);
          if (res && res.ok && res.type === 'basic') {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
          }
          return res;
        } catch {
          const cached = await caches.match(req);
          return cached || Response.error();
        }
      })(),
    );
    return;
  }

  // Same-origin static assets (hashed Vite JS/CSS, Blender GLBs, AI images): cache-first
  if (/\.(?:js|css|glb|png|jpe?g|webp|svg|ico|webmanifest)$/i.test(url.pathname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(req);
        if (cached) return cached;
        const res = await fetch(req);
        if (res && res.ok && res.type === 'basic') {
          cache.put(req, res.clone()).catch(() => {});
        }
        return res;
      })(),
    );
  }
});
