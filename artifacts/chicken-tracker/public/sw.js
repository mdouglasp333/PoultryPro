/* ─────────────────────────────────────────────────────────────
   Stephens Poultry Farm — Service Worker
   Strategy:
     • App shell (JS/CSS/HTML/images): network-first, cache fallback
       (ensures fresh bundles are always used after a deployment)
     • API GET requests: network-first, cache fallback (read offline)
     • API mutations (POST/PUT/DELETE): never intercepted here —
       the React app queues them in IndexedDB and replays on reconnect
   ───────────────────────────────────────────────────────────── */

const CACHE = 'spf-v11';

/* ── Install: skip waiting so new SW activates immediately ── */
self.addEventListener('install', () => self.skipWaiting());

/* ── Activate: remove ALL stale caches, claim all clients ── */
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* ── Fetch ── */
self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);

  /* Only handle same-origin GET requests */
  if (request.method !== 'GET') return;
  if (url.origin !== self.location.origin) return;

  /* Skip chrome-extension, devtools, etc. */
  if (!url.protocol.startsWith('http')) return;

  /* Hashed JS/CSS bundles (immutable): cache-first once fetched */
  const isHashedAsset = /\.(js|css)$/.test(url.pathname) &&
    /[a-f0-9]{8}/.test(url.pathname);
  if (isHashedAsset) {
    e.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const res = await fetch(request);
        if (res.ok) cache.put(request, res.clone());
        return res;
      })
    );
    return;
  }

  /* API GETs → network-first, cache fallback */
  if (url.pathname.includes('/api/')) {
    e.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE).then(c => c.put(request, clone));
          }
          return res;
        })
        .catch(() =>
          caches.match(request).then(cached => cached ?? new Response(
            JSON.stringify({ error: 'You are offline and this data has not been cached yet.' }),
            { status: 503, headers: { 'Content-Type': 'application/json' } }
          ))
        )
    );
    return;
  }

  /* HTML / navigation → network-first so deployments are always fresh */
  e.respondWith(
    fetch(request)
      .then((res) => {
        if (res.ok) {
          const clone = res.clone();
          caches.open(CACHE).then(c => c.put(request, clone));
        }
        return res;
      })
      .catch(() =>
        caches.match(request).then(cached =>
          cached ?? caches.match('/') .then(root => root ?? Response.error())
        )
      )
  );
});
