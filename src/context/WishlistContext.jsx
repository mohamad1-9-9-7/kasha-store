import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { apiFetch, isCustomerSignedIn } from "../api";

const WishlistContext = createContext(null);

function readLocal() {
  try { return JSON.parse(localStorage.getItem("wishlist") || "[]") || []; } catch { return []; }
}

// Saved products (المحفوظات). Kept on this device; a signed-in customer's list is also kept on the account.
export function WishlistProvider({ children }) {
  const location = useLocation();
  const [wishlist, setWishlist] = useState(readLocal);
  const wishRef = useRef(wishlist);
  const sessionRef = useRef(null); // the token the account sync last ran for

  const toggle = useCallback((product) => {
    const id = String(product.id);
    const prev = wishRef.current;
    const exists = prev.some((p) => String(p.id) === id);
    const next = exists
      ? prev.filter((p) => String(p.id) !== id)
      : [...prev, { id: product.id, name: product.name, nameEn: product.nameEn, price: product.price, oldPrice: product.oldPrice, image: product.image, category: product.category }];
    wishRef.current = next;
    localStorage.setItem("wishlist", JSON.stringify(next));
    setWishlist(next);
    if (isCustomerSignedIn()) {
      apiFetch(`/api/saved/${encodeURIComponent(id)}`, { method: exists ? "DELETE" : "POST" }).catch(() => {});
    }
  }, []);

  // After sign-in: merge this device's list into the account, then take in anything saved on the account.
  useEffect(() => {
    // Guests and admins have no saved list on an account, so only a customer syncs.
    if (!isCustomerSignedIn()) return;
    const token = localStorage.getItem("token") || "";
    if (sessionRef.current === token) return;
    sessionRef.current = token;
    (async () => {
      try {
        const local = readLocal().map((w) => String(w.id));
        const merged = await apiFetch("/api/saved", { method: "PUT", body: { ids: local } });
        const have = new Set(wishRef.current.map((p) => String(p.id)));
        const extra = (merged?.ids || []).map(String).filter((id) => !have.has(id)).map((id) => ({ id }));
        if (!extra.length) return;
        const next = [...wishRef.current, ...extra];
        wishRef.current = next;
        localStorage.setItem("wishlist", JSON.stringify(next));
        setWishlist(next);
      } catch {
        // Offline or not signed in: the list on this device still works.
      }
    })();
  }, [location.pathname]);

  const isWishlisted = useCallback((id) => {
    return wishlist.some((p) => String(p.id) === String(id));
  }, [wishlist]);

  return (
    <WishlistContext.Provider value={{ wishlist, toggle, isWishlisted }}>
      {children}
    </WishlistContext.Provider>
  );
}

export const useWishlist = () => useContext(WishlistContext);
