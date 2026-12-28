const CACHE_VERSION = 'wafir-pwa-v3';
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;
const FONT_CACHE = `${CACHE_VERSION}-fonts`;

const PRECACHE_URLS = [
  '/',
  '/transactions',
  '/analytics',
  '/budgets',
  '/goals',
  '/recurring',
  '/debts',
  '/shopping',
  '/settings',
  '/manifest.webmanifest',
  '/icon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
  '/images/user_profile_avatar.jpg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('wafir-pwa-') && !key.startsWith(CACHE_VERSION))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (data.type === 'WARM_CACHE') {
    event.waitUntil(
      caches.open(STATIC_CACHE).then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
          )
        )
      )
    );
  }
});

function isFirebaseOrApiHost(url) {
  const host = url.hostname;
  return (
    (host.includes('googleapis.com') && !host.includes('fonts.googleapis.com')) ||
    host.includes('firebaseio.com') ||
    host.includes('firebaseapp.com') ||
    host.includes('firebase.google.com') ||
    host.includes('identitytoolkit') ||
    host.includes('securetoken') ||
    host.includes('accounts.google.com')
  );
}

function isFontRequest(url) {
  return url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
}

function offlineFallbackHtml() {
  return new Response(
    `<!doctype html>
<html lang="bn">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
  <title>Wafir — Offline</title>
  <style>
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:"Open Sans","Anek Bangla",sans-serif;background:#ebf3f0;color:#0f172a;padding:24px;box-sizing:border-box}
    @media(prefers-color-scheme:dark){body{background:#001118;color:#e8f1f2}.card{background:#001e2b;border-color:#163948}p{color:#afc2ce}}
    .card{max-width:380px;width:100%;background:#fff;border:1px solid #cbd5e1;border-radius:20px;padding:28px;text-align:center}
    h1{font-size:18px;margin:0 0 8px}
    p{font-size:14px;color:#475569;margin:0 0 18px;line-height:1.5}
    button{background:#059669;color:#fff;border:none;border-radius:12px;padding:10px 20px;font-size:14px;font-weight:600;cursor:pointer}
  </style>
</head>
<body>
  <div class="card">
    <h1>You are offline</h1>
    <p>Please reconnect briefly to load Wafir for offline use. Once loaded, all your tracking works without internet.</p>
    <button onclick="location.reload()">Try again</button>
  </div>
</body>
</html>`,
    {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    }
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (isFirebaseOrApiHost(url)) return;
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) return;

  // Google Fonts: CacheFirst
  if (isFontRequest(url)) {
    event.respondWith(
      caches.open(FONT_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const response = await fetch(request);
          if (response.ok || response.type === 'opaque') {
            cache.put(request, response.clone()).catch(() => undefined);
          }
          return response;
        } catch {
          return new Response('', { status: 504 });
        }
      })
    );
    return;
  }

  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/_next/webpack-hmr')) return;

  // Navigation requests: NetworkFirst with cached route / root fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          if (response.ok) {
            const cache = await caches.open(RUNTIME_CACHE);
            cache.put(request, response.clone()).catch(() => undefined);
            cache.put(url.pathname, response.clone()).catch(() => undefined);
          }
          return response;
        } catch {
          const runtime = await caches.open(RUNTIME_CACHE);
          const staticCache = await caches.open(STATIC_CACHE);
          const cachedPage =
            (await runtime.match(request)) ||
            (await runtime.match(url.pathname)) ||
            (await staticCache.match(url.pathname));
          if (cachedPage) return cachedPage;
          const cachedRoot =
            (await runtime.match('/')) ||
            (await staticCache.match('/')) ||
            (await caches.match('/'));
          if (cachedRoot) return cachedRoot;
          return offlineFallbackHtml();
        }
      })()
    );
    return;
  }

  // Next.js build assets: NetworkFirst with cache fallback for offline support
  // (avoids stale Turbopack chunk mismatches after code updates)
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        try {
          const response = await fetch(request);
          if (response.ok) {
            cache.put(request, response.clone()).catch(() => undefined);
          }
          return response;
        } catch {
          const cached = await cache.match(request);
          if (cached) return cached;
          return new Response('', { status: 504 });
        }
      })
    );
    return;
  }

  // Public static assets & RSC flight responses: StaleWhileRevalidate
  event.respondWith(
    caches.open(RUNTIME_CACHE).then(async (cache) => {
      const cached = await cache.match(request);
      const networkFetch = fetch(request)
        .then((response) => {
          if (response.ok) {
            cache.put(request, response.clone()).catch(() => undefined);
          }
          return response;
        })
        .catch(() => undefined);

      if (cached) {
        event.waitUntil(networkFetch);
        return cached;
      }
      const networkResponse = await networkFetch;
      if (networkResponse) return networkResponse;
      return (await caches.match(request)) || new Response('', { status: 504 });
    })
  );
});
