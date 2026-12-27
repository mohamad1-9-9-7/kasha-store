// Tiny in-memory cache for public GET responses (products, categories, settings).
//
// Why: every storefront page view used to hit Neon. Catalog data changes rarely,
// so a short TTL cuts DB round-trips to almost nothing under load.
//
// Safety rules:
//  - Only anonymous GETs (no Authorization header) are cached. Logged-in
//    responses can differ per role (admin sees costPrice), so they bypass.
//  - Only HTTP 200 JSON responses are stored.
//  - ANY non-GET request under /api clears the whole cache, so a write
//    (product edit, order that decrements stock, settings change) is visible
//    immediately after it finishes. The only staleness left is a GET that was
//    already running during the write: bounded by TTL.

const MAX_ENTRIES = 300;
const store = new Map(); // key -> { at, body }

function cacheGET(ttlMs) {
  return (req, res, next) => {
    if (req.method !== "GET" || req.headers.authorization) return next();

    const key = req.originalUrl;
    const hit = store.get(key);
    if (hit && Date.now() - hit.at < ttlMs) {
      res.setHeader("X-Cache", "HIT");
      return res.json(hit.body);
    }

    const origJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode === 200) {
        if (store.size >= MAX_ENTRIES) store.clear();
        store.set(key, { at: Date.now(), body });
      }
      res.setHeader("X-Cache", "MISS");
      return origJson(body);
    };
    next();
  };
}

// Mount once on /api: clears the cache after every successful-or-not write.
function invalidateOnWrite(req, res, next) {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return next();
  res.on("finish", () => store.clear());
  next();
}

function _size() {
  return store.size;
}

module.exports = { cacheGET, invalidateOnWrite, _size };
