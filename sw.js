// Crust & Chilly - Service Worker for PWA Support
const CACHE_NAME = "cc-pos-v1.9.6";
const ASSETS_TO_CACHE = [
  "./",
  "./index.html",
  "./style.css?v=1.9.6",
  "./logo.jpg",
  "./app.js?v=1.9.6",
  "./js/db.js?v=1.9.6",
  "./js/business-intel.js?v=1.9.6",
  "./js/dashboard.js?v=1.9.6",
  "./js/qrcode.min.js?v=1.9.6",
  "./js/pos.js?v=1.9.6",
  "./js/orders.js?v=1.9.6",
  "./js/menu.js?v=1.9.6",
  "./js/reports.js?v=1.9.6",
  "./js/counter.js?v=1.9.6",
  "./manifest.json",
  "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css",
  "https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js"
];

// Install Event - wait for safe activation so active billing carts never reload mid-order
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE).catch((err) => {
        console.warn("[PWA Service Worker] Asset pre-cache warning:", err);
      });
    })
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

// Activate Event
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cache) => {
          if (cache !== CACHE_NAME) {
            return caches.delete(cache);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// Fetch Event
self.addEventListener("fetch", (event) => {
  let url;
  try {
    url = new URL(event.request.url);
  } catch (e) {
    return;
  }

  if (
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    url.hostname.includes("firestore.googleapis.com") ||
    url.hostname.includes("firebase") ||
    url.hostname.includes("gstatic.com") ||
    url.hostname === "localhost" ||
    url.hostname === "127.0.0.1" ||
    event.request.method !== "GET"
  ) {
    return;
  }

  // Network-first for HTML / navigation requests so updates are always picked up immediately
  if (event.request.mode === "navigate" || (url.pathname.endsWith(".html") || url.pathname === "/")) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy).catch(() => { }));
          }
          return networkResponse;
        })
        .catch(() => caches.match(event.request).then((c) => c || caches.match("./index.html")))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const fetchPromise = fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && networkResponse.type === "basic") {
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseToCache).catch(() => { });
            });
          }
          return networkResponse;
        })
        .catch(() => cachedResponse || new Response("Offline", { status: 503, statusText: "Offline" }));

      return cachedResponse || fetchPromise;
    })
  );
});


// Allow client app to trigger immediate activation of waiting Service Worker
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

// Focus or open the PWA when user taps a New Order mobile notification
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow("./#dashboard");
      }
    })
  );
});
