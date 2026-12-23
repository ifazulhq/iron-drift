// IRON DRIFT — Static Shell & Asset Service Worker (Visual Foundation v3)
// - Hashed Vite bundles (/assets/*): Cache-First for instant repeat launches
// - Unhashed runtime 3D media (/models/*, /textures/*, /environments/*, /hdri/*):
//   Stale-While-Revalidate in a dedicated cache so updated GLBs/HDRIs refresh cleanly
// - HTML / shell: Network-First with offline fallback
// - NEVER caches live multiplayer, WebSockets, health checks, or /api/* responses.

const SHELL_CACHE = "iron-drift-shell-v4";
const MEDIA_CACHE = "iron-drift-media-v1";
const SHELL_ASSETS = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/icon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png"
];
const MEDIA_PREFIXES = ["/models/", "/textures/", "/environments/", "/hdri/"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  const allowed = new Set([SHELL_CACHE, MEDIA_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => !allowed.has(k)).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  // Strictly bypass cross-origin, API calls, metrics, health checks, and WS paths
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname === "/health" ||
    url.pathname.startsWith("/matchmake")
  ) {
    return;
  }

  // Immutable hashed Vite bundles (JS, CSS, self-hosted woff2 fonts) -> Cache-First
  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res.ok && res.type === "basic") {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // Unhashed 3D models, PBR textures, and HDRIs -> Stale-While-Revalidate
  if (MEDIA_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    event.respondWith(
      caches.open(MEDIA_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          const networkPromise = fetch(req)
            .then((res) => {
              if (res.ok && res.type === "basic") {
                cache.put(req, res.clone());
              }
              return res;
            })
            .catch(() => cached);
          return cached || networkPromise;
        })
      )
    );
    return;
  }

  // HTML / shell -> Network-First with offline shell fallback
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === "basic") {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match("/index.html")))
  );
});
