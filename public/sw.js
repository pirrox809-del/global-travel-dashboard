/**
 * sw.js — Global Travel Dashboard Service Worker.
 *
 * Caching strategy per request kind:
 *   /data/**            stale-while-revalidate: instant from cache, refreshed
 *                        in the background (nightly workflow keeps it fresh)
 *   /_next/static/**,
 *   images/fonts        cache-first (content-hashed, immutable)
 *   page navigations     network-first with cached '/' as offline fallback
 *   /api/**              never intercepted — always live network (the app's
 *                        own fallback chain handles those)
 */
// v11: drop the old caches (activate deletes non-v11 ones) so the
// pre-v2 square favicon served cache-first under /icon-*.png is gone.
// Icons are also excluded from caching below so this cannot recur.
const VERSION = 'v11';
const DATA_CACHE = `gtd-data-${VERSION}`;
const ASSET_CACHE = `gtd-assets-${VERSION}`;
const PAGE_CACHE = `gtd-pages-${VERSION}`;
const IMG_CACHE = `gtd-images-${VERSION}`;

const PRECACHE = ['/', '/data/countries-lite.json'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(DATA_CACHE);
      // Best-effort precache: app shell + the light country list.
      await Promise.allSettled(PRECACHE.map((url) => cache.add(url)));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => !k.endsWith(VERSION)).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // App icons / favicon: never intercepted or cached, regardless of
  // destination. Their URLs are stable (not content-hashed), so
  // cache-first would pin an old design forever (the square-icon
  // episode). Browser HTTP caching still applies; a redesign bumps
  // the -vN filename suffix instead. Must run BEFORE both the
  // cross-origin image branch and the same-origin asset branch.
  if (/\/(icon|apple-touch-icon|favicon|badge)[^/]*\.(png|svg|ico)$/.test(url.pathname)) return;

  // Cross-origin photos (Unsplash landmark strip, Wikimedia country
  // photos, flagcdn flags): cache-first. These are immutable content
  // addressed by URL — caching them makes repeat visits (and the
  // installed PWA) paint the hero band and photo cards instantly
  // instead of re-downloading from three CDNs every time. No-cors
  // image requests return opaque responses, which Chrome can store.
  if (
    req.destination === 'image' &&
    /\.(png|jpe?g|svg|webp|ico|avif)(\?.*)?$/.test(url.pathname)
  ) {
    event.respondWith(cacheFirst(IMG_CACHE, req));
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Live API routes: never cached, never intercepted.
  if (url.pathname.startsWith('/api/')) return;

  // Pre-baked static data: stale-while-revalidate.
  if (url.pathname.startsWith('/data/')) {
    event.respondWith(staleWhileRevalidate(DATA_CACHE, req));
    return;
  }


  // Content-hashed build assets + images/fonts: cache-first.
  if (url.pathname.startsWith('/_next/static/') || /\.(png|jpe?g|svg|webp|ico|woff2?)$/.test(url.pathname)) {
    event.respondWith(cacheFirst(ASSET_CACHE, req));
    return;
  }

  // Page navigations: network-first, cached shell as offline fallback.
  if (req.mode === 'navigate') {
    event.respondWith(networkFirst(PAGE_CACHE, req));
  }
});

// Travel Guardian notifications (shown via registration.showNotification
// from lib/travel-guardian.ts). Clicking opens/focuses the app — for a
// country-change alert that is the dashboard of the detected country.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || '/';
  const url = new URL(target, self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        if ('focus' in client) {
          await client.focus();
          if ('navigate' in client) {
            try {
              await client.navigate(url);
            } catch (err) {
              /* navigation can fail if the client is mid-load — focus alone is fine */
            }
          }
          return;
        }
      }
      if (self.clients.openWindow) await self.clients.openWindow(url);
    })(),
  );
});

async function staleWhileRevalidate(cacheName, req) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  const network = fetch(req)
    .then((res) => {
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    })
    .catch(() => undefined);
  return cached || (await network) || offlineFallback();
}

async function cacheFirst(cacheName, req) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  if (cached) return cached;
  try {
    const res = await fetch(req);
    // Cache opaque cross-origin images too (no-cors → type 'opaque',
    // ok=false): they are still valid photo bytes. Same-origin assets
    // keep the strict ok check.
    if (res && (res.ok || res.type === 'opaque')) {
      cache.put(req, res.clone());
      trimCache(cacheName, req.url, 300).catch(() => {});
    }
    return res;
  } catch (err) {
    return offlineFallback();
  }
}

/** Keep the image cache bounded (~300 photos) so a long-lived PWA
 *  install doesn't grow without limit. Runs fire-and-forget. */
async function trimCache(cacheName, latestUrl, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= max) return;
  const victims = keys.filter((k) => k.url !== latestUrl);
  await Promise.all(victims.slice(0, keys.length - max).map((k) => cache.delete(k)));
}

async function networkFirst(cacheName, req) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const cached = (await cache.match(req)) || (await cache.match('/'));
    if (cached) return cached;
    return offlineFallback();
  }
}

function offlineFallback() {
  return new Response('Offline — Global Travel Dashboard needs a connection for this resource.', {
    status: 503,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
