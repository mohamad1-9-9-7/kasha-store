// A deploy replaces the hashed JS chunks. A tab that still runs the old app can then fail
// to load a lazy page. Reload once to pick up the new build. The time check stops loops.
const KEY = "chunk-reload-at";
const WINDOW_MS = 10 * 1000;

export function isChunkLoadError(err) {
  const msg = String(err?.message || err || "");
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading chunk [\w-]+ failed|ChunkLoadError/i.test(msg);
}

// Returns true when a reload was started.
export function reloadOnceForChunk() {
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < WINDOW_MS) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}
