import React, { createContext, useEffect, useState } from "react";

export const CartContext = createContext();

// One cart line per product AND per option choice: a size M and a size L of the same
// product are two lines, each with its own price. Every cart update finds a line by this key.
export const lineKey = (it) =>
  `${String(it?.id)}|${(it?.variantSummary || []).map((v) => `${v.group}=${v.value}`).join(";")}`;

const safeParse = (k, fb = null) => {
  try { const raw = localStorage.getItem(k); return raw ? JSON.parse(raw) : fb; }
  catch { return fb; }
};

export const CartProvider = ({ children }) => {
  // استيراد السلة من localStorage عند التحميل
  const [cart, setCart] = useState(() => safeParse("cart", []));

  // مزامنة السلة مع localStorage عند كل تغيير
  useEffect(() => {
    localStorage.setItem("cart", JSON.stringify(cart));
  }, [cart]);

  // Cross-tab sync: another tab changed the cart. Take its copy instead of
  // writing our older copy back over it (the write effect above would do that).
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== "cart") return;
      if (e.newValue === null) { setCart([]); return; }
      try {
        const next = JSON.parse(e.newValue);
        if (Array.isArray(next)) setCart(next);
      } catch {}
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const addToCart = (product, qty) => {
    setCart(prev => {
      const key = lineKey(product);
      const existing = prev.find((item) => lineKey(item) === key);
      if (existing) {
        return prev.map((item) =>
          lineKey(item) === key
            ? { ...item, qty: (Number(item.qty) || 0) + (Number(qty) || 1) }
            : item
        );
      }
      return [...prev, { ...product, qty: Number(qty) || 1 }];
    });
  };

  // Takes a line key (see lineKey), so removing one option choice leaves the others.
  const removeFromCart = (key) => {
    setCart(prev => prev.filter((item) => lineKey(item) !== key));
  };

  const clearCart = () => {
    setCart([]);
    localStorage.removeItem("cart");
  };

  return (
    <CartContext.Provider value={{ cart, setCart, addToCart, removeFromCart, clearCart }}>
      {children}
    </CartContext.Provider>
  );
};
