/* ─────────────────────────────────────────────────────────────
   Stephens Poultry Farm — Service Worker
   Strategy:
     • App shell (JS/CSS/HTML/images): network-first, cache fallback
       (ensures fresh bundles are always used after a deployment)
     • API GET requests: network-first, cache fallback (read offline)
     • API mutations (POST/PUT/DELETE): never intercepted here —
       the React app queues them in IndexedDB and replays on reconnect
   ───────────────────────────────────────────────────────────── */

const CACHE = 'spf-v16';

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

  /* Sound files: let the browser fetch them directly (media uses range requests) */
  if (/\.(mp3|ogg|m4a|wav)$/.test(url.pathname)) return;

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


/* ── Vaccination reminders (push notifications) ──
   The server sends an empty push; we fetch the wording from the API
   (using the logged-in session cookie) and show the notification. */
self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let title = 'Stephens Poultry Farm';
    let body = 'Open the app to see what\'s new.';
    let tag = 'spf-general';
    try {
      const sub = await self.registration.pushManager.getSubscription();
      const qs = sub ? '?endpoint=' + encodeURIComponent(sub.endpoint) : '';
      const res = await fetch('/api/push/message' + qs, { credentials: 'include', cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data && data.title) { title = data.title; body = data.body || body; if (data.tag) tag = data.tag; }
      }
    } catch (_) { /* offline: show the generic text */ }
    await self.registration.showNotification(title, {
      body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag,
      renotify: true,
      data: { url: '/' },
    });
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if ('focus' in w) { await w.focus(); if ('navigate' in w) w.navigate(target).catch(() => {}); return; }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});
