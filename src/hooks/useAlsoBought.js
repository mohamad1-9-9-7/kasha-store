import { useEffect, useState } from "react";
import { apiFetch } from "../api";

/**
 * Ids of products often bought together with `ids` (from real orders).
 * Empty until the store has orders — callers fill the rest from the category.
 */
export function useAlsoBought(ids, limit = 8) {
  const key = (ids || []).map(String).filter(Boolean).sort().join(",");
  const [result, setResult] = useState([]);
  useEffect(() => {
    if (!key) { setResult([]); return; }
    let alive = true;
    apiFetch(`/api/products/also-bought?ids=${encodeURIComponent(key)}&limit=${limit}`)
      .then((r) => { if (alive) setResult(Array.isArray(r) ? r.map(String) : []); })
      .catch(() => { if (alive) setResult([]); });
    return () => { alive = false; };
  }, [key, limit]);
  return result;
}

/** Real "bought together" products first, then same-category ones, up to `max`. */
export function mergeSuggestions({ allProducts, alsoIds, exclude, categories, max = 4 }) {
  const skip = new Set((exclude || []).map(String));
  const ok = (p) => p && !p.hidden && !skip.has(String(p.id)) && Number(p.stock ?? 1) > 0;
  const byId = new Map(allProducts.map((p) => [String(p.id), p]));
  const out = [];
  const push = (p) => { if (ok(p) && !out.includes(p)) out.push(p); };
  alsoIds.forEach((id) => push(byId.get(id)));
  allProducts.filter((p) => categories.includes(p.category)).forEach(push);
  return out.slice(0, max);
}
