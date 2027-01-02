import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";

/*
 * Light ("quiet luxury") / dark ("dark premium") theme.
 * Light is the default for every visitor. Dark only when the visitor picked it.
 * Older saved values ("system" or anything else) count as light.
 * pref: "light" | "dark" — saved in localStorage.
 * index.html sets data-theme before React loads, so the first paint is right.
 * Admin pages always stay light: they keep their own monochrome design.
 */
const ThemeCtx = createContext({ pref: "light", theme: "light", setPref: () => {}, toggle: () => {} });

const ADMIN_RE = /^\/(admin|add-product|customers|manage-categories|coupons|bulk-import|cycles)/;

const readPref = () => {
  try { return localStorage.getItem("theme") === "dark" ? "dark" : "light"; } catch { return "light"; }
};

export function ThemeProvider({ children }) {
  const { pathname } = useLocation();
  const [pref, setPrefState] = useState(readPref);

  const wantsDark = pref === "dark";
  const theme = wantsDark && !ADMIN_RE.test(pathname) ? "dark" : "light";

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#0C0C0E" : "#F6F3EE");
  }, [theme]);

  const setPref = useCallback((p) => {
    const next = p === "dark" ? "dark" : "light";
    setPrefState(next);
    try { localStorage.setItem("theme", next); } catch {}
  }, []);
  const toggle = useCallback(() => setPref(wantsDark ? "light" : "dark"), [wantsDark, setPref]);

  return <ThemeCtx.Provider value={{ pref, theme, setPref, toggle }}>{children}</ThemeCtx.Provider>;
}

export const useTheme = () => useContext(ThemeCtx);
