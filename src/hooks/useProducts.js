import { useEffect, useState } from "react";
import { apiFetch } from "../api";

// Shared module-level cache to avoid re-fetching across components / StrictMode
// double-invokes. Each entry holds the resolved data, a promise (if a fetch is
// in flight), and a timestamp. TTL is intentionally short so admin edits still
// surface quickly.
const CACHE_TTL_MS = 30_000;
const cache = new Map();           // url -> { data, ts }
const inFlight = new Map();        // url -> Promise<data>
const listeners = new Map();       // url -> Set<setState>

function setCached(url, data) {
  cache.set(url, { data, ts: Date.now() });
  const subs = listeners.get(url);
  if (subs) subs.forEach((fn) => fn(data));
}

function fetchShared(url) {
  const cached = cache.get(url);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return Promise.resolve(cached.data);
  }
  if (inFlight.has(url)) return inFlight.get(url);
  const p = apiFetch(url)
    .then((data) => {
      const items = Array.isArray(data) ? data : data?.items || [];
      setCached(url, items);
      return items;
    })
    .finally(() => inFlight.delete(url));
  inFlight.set(url, p);
  return p;
}

export function useProducts(opts = {}) {
  const { showcase = false } = opts;
  const url = showcase ? "/api/products/showcase" : "/api/products";
  const initial = cache.get(url);
  const [products, setProducts] = useState(initial ? initial.data : []);
  const [loading, setLoading] = useState(!initial);

  const refresh = () => {
    cache.delete(url);               // invalidate so a fresh fetch runs
    return fetchShared(url).then((data) => setProducts(data));
  };

  useEffect(() => {
    let active = true;
    // subscribe so other components can push fresh data to us
    if (!listeners.has(url)) listeners.set(url, new Set());
    const sub = (data) => { if (active) setProducts(data); };
    listeners.get(url).add(sub);

    fetchShared(url)
      .then((data) => { if (active) setProducts(data); })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false); });

    return () => {
      active = false;
      listeners.get(url)?.delete(sub);
    };
  }, [url]);

  return { products, loading, refresh };
}

export async function saveProduct(product) {
  return apiFetch("/api/products", { method: "POST", body: product });
}

export async function updateProduct(id, data) {
  return apiFetch(`/api/products/${id}`, { method: "PUT", body: data });
}

export async function replaceProduct(product) {
  return apiFetch(`/api/products/${product.id}`, { method: "PUT", body: product });
}

export async function deleteProduct(id) {
  return apiFetch(`/api/products/${id}`, { method: "DELETE" });
}
