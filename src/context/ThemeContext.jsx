import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";

/*
 * Light ("quiet luxury") / dark ("dark premium") theme.
 * pref: "system" (follow the phone) | "light" | "dark" — saved in localStorage.
 * index.html sets data-theme before React loads, so the first paint is right.
 * Admin pages always stay light: they keep their own monochrome design.
 */
const ThemeCtx = createContext({ pref: "system", theme: "light", setPref: () => {}, toggle: () => {} });

const ADMIN_RE = /^\/(admin|add-product|customers|manage-categories|coupons|bulk-import|cycles)/;
const systemDark = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches;

export function ThemeProvider({ children }) {
  const { pathname } = useLocation();
  const [pref, setPrefState] = useState(() => {
    try { return localStorage.getItem("theme") || "light"; } catch { return "light"; }
  });
  const [sysDark, setSysDark] = useState(systemDark);

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!mq) return;
    const on = (e) => setSysDark(e.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);

  const wantsDark = pref === "dark" || (pref === "system" && sysDark);
  const theme = wantsDark && !ADMIN_RE.test(pathname) ? "dark" : "light";

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#0C0C0E" : "#F6F3EE");
  }, [theme]);

  const setPref = useCallback((p) => {
    setPrefState(p);
    try { localStorage.setItem("theme", p); } catch {}
  }, []);
  const toggle = useCallback(() => setPref(wantsDark ? "light" : "dark"), [wantsDark, setPref]);

  return <ThemeCtx.Provider value={{ pref, theme, setPref, toggle }}>{children}</ThemeCtx.Provider>;
}

export const useTheme = () => useContext(ThemeCtx);
