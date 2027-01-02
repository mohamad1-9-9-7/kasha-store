// Kashkha service worker.
// Rules (changed to stop blank pages after a deploy):
//  - HTML is never stored. Pages always come from the network, so a new deploy shows up at once.
//  - Only real JS, CSS, and images are stored. A response that is HTML (for example the
//    SPA fallback returned for a chunk that no longer exists) is never cached or used as a script.
//  - Bumping CACHE_NAME drops every cache from older versions on activate.
const CACHE_NAME = "kashkha-v5";
const STATIC_ASSETS = ["/manifest.json"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const isHtml = (res) => (res.headers.get("content-type") || "").includes("text/html");
const storable = (res) => !!res && res.status === 200 && res.type !== "opaque" && !isHtml(res);

function offline() {
  return new Response("", { status: 503, statusText: "Offline" });
}

const isAsset = (url) =>
  url.pathname.startsWith("/assets/") || /\.(js|css|png|jpe?g|webp|svg|woff2?|ico)$/i.test(url.pathname);

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  let url;
  try { url = new URL(event.request.url); } catch { return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  // Pages and everything else that is not a static asset: network only.
  if (!isAsset(url)) return;

  // Hashed build assets and images: network first, with the cache as the offline copy.
  // Cached copies are only used when they are not HTML.
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (storable(response)) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
        }
        return response;
      })
      .catch(() =>
        caches.match(event.request).then((cached) => (cached && !isHtml(cached) ? cached : offline()))
      )
  );
});
