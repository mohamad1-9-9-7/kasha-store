import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { apiFetch, isCustomerSignedIn } from "../api";

const LikesContext = createContext(null);

// Hearts on products. `counts` is shared by everyone; `mine` is this customer's own hearts.
export function LikesProvider({ children }) {
  const location = useLocation();
  const [counts, setCounts] = useState({});
  const [mine, setMine] = useState(() => new Set());
  const mineRef = useRef(mine);
  const sessionRef = useRef(null); // the token the list was last loaded for

  const load = useCallback(async () => {
    try {
      const data = await apiFetch("/api/likes");
      setCounts(data?.counts || {});
      const next = new Set((data?.mine || []).map(String));
      mineRef.current = next;
      setMine(next);
    } catch {
      // Hearts are extra: if the list fails to load, the page still works.
    }
  }, []);

  // Load at start, and again when the signed-in customer changes (after sign-in or sign-out).
  useEffect(() => {
    const token = localStorage.getItem("token") || "";
    if (sessionRef.current === token) return;
    sessionRef.current = token;
    load();
  }, [location.pathname, load]);

  const toggle = useCallback(async (productId) => {
    if (!isCustomerSignedIn()) return; // only a signed-in customer can heart a product
    const id = String(productId);
    const wasOn = mineRef.current.has(id);
    const setOn = (on) => {
      const next = new Set(mineRef.current);
      if (on) next.add(id);
      else next.delete(id);
      mineRef.current = next;
      setMine(next);
    };
    // Show the change at once, then take the server's answer.
    setOn(!wasOn);
    setCounts((c) => ({ ...c, [id]: Math.max(0, (c[id] || 0) + (wasOn ? -1 : 1)) }));
    try {
      const r = await apiFetch(`/api/likes/${encodeURIComponent(id)}`, { method: wasOn ? "DELETE" : "POST" });
      setCounts((c) => ({ ...c, [id]: r.count }));
      setOn(!!r.liked);
    } catch (e) {
      await load(); // put the page back the way the server has it
      throw e;
    }
  }, [load]);

  const value = useMemo(() => ({
    count: (id) => counts[String(id)] || 0,
    has: (id) => mine.has(String(id)),
    toggle,
  }), [counts, mine, toggle]);

  return <LikesContext.Provider value={value}>{children}</LikesContext.Provider>;
}

export const useLikes = () => useContext(LikesContext);
