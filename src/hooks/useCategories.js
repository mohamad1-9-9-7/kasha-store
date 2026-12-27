import { useEffect, useState } from "react";
import { apiFetch } from "../api";

const CACHE_TTL_MS = 30_000;
let cache = null;        // { data, ts }
let inFlight = null;     // Promise<data>
const listeners = new Set();

function setCached(data) {
  cache = { data, ts: Date.now() };
  listeners.forEach((fn) => fn(data));
}

function fetchShared() {
  if (cache && Date.now() - cache.ts < CACHE_TTL_MS) {
    return Promise.resolve(cache.data);
  }
  if (inFlight) return inFlight;
  inFlight = apiFetch("/api/categories")
    .then((data) => {
      const items = Array.isArray(data) ? data : [];
      setCached(items);
      return items;
    })
    .finally(() => { inFlight = null; });
  return inFlight;
}

export function useCategories() {
  const [categories, setCategories] = useState(cache ? cache.data : []);
  const [loading, setLoading] = useState(!cache);

  const refresh = () => {
    cache = null;
    return fetchShared().then(setCategories);
  };

  useEffect(() => {
    let active = true;
    const sub = (data) => { if (active) setCategories(data); };
    listeners.add(sub);

    fetchShared()
      .then((data) => { if (active) setCategories(data); })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false); });

    return () => {
      active = false;
      listeners.delete(sub);
    };
  }, []);

  return { categories, loading, refresh };
}

export async function addCategory(cat) {
  return apiFetch("/api/categories", { method: "POST", body: cat });
}

export async function updateCategory(id, data) {
  return apiFetch(`/api/categories/${id}`, { method: "PUT", body: data });
}

export async function deleteCategory(id, { force = false } = {}) {
  const qs = force ? "?force=1" : "";
  return apiFetch(`/api/categories/${id}${qs}`, { method: "DELETE" });
}

export async function reorderCategories(ids) {
  return apiFetch("/api/categories/reorder", { method: "POST", body: { ids } });
}

export async function moveProductsBetweenCategories(from, to) {
  return apiFetch("/api/categories/move-products", { method: "POST", body: { from, to } });
}
