import React, { createContext, useCallback, useContext, useState } from "react";
import { useLang } from "./LanguageContext";

const ToastCtx = createContext(null);

let _id = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const { lang } = useLang() || { lang: "en" };
  const isRtl = lang === "ar";

  const toast = useCallback((msg, type = "success", duration = 3500) => {
    const id = ++_id;
    setToasts(t => [...t, { id, msg, type }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), duration);
  }, []);

  const remove = (id) => setToasts(t => t.filter(x => x.id !== id));

  // Quiet toast: dark pill in light mode, light pill in dark mode; a small coloured dot carries the meaning.
  const DOT = { success: "var(--ok)", error: "var(--bad)", info: "var(--accent)", warning: "var(--warn)" };
  // Strip a leading emoji that older call sites still pass in the message.
  const clean = (m) => String(m ?? "").replace(/^\s*(?:[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}]\u{FE0F}?\s*)+/u, "");

  return (
    <ToastCtx.Provider value={toast}>
      {children}
      <div style={{ position: "fixed", top: 20, [isRtl ? "right" : "left"]: 20, zIndex: 9999, display: "flex", flexDirection: "column", gap: 10, direction: isRtl ? "rtl" : "ltr", fontFamily: "var(--font-body)" }}>
        {toasts.map(t => {
          return (
            <div key={t.id} role="status"
              style={{ display: "flex", alignItems: "center", gap: 12, background: "var(--text)", color: "var(--bg)", borderRadius: "var(--radius-lg)", padding: "13px 18px", minWidth: 240, maxWidth: 380, boxShadow: "var(--shadow-lg)", animation: "toastIn .35s var(--ease) both", cursor: "pointer", fontWeight: 500, fontSize: 14 }}
              onClick={() => remove(t.id)}>
              <span style={{ width: 8, height: 8, borderRadius: "50%", background: DOT[t.type] || DOT.info, flexShrink: 0 }} />
              <span style={{ flex: 1 }}>{clean(t.msg)}</span>
              <span style={{ opacity: .45, fontSize: 16, flexShrink: 0 }}>×</span>
            </div>
          );
        })}
      </div>
      <style>{`@keyframes toastIn{from{opacity:0;transform:translateY(-10px) scale(.97)}to{opacity:1;transform:none}}`}</style>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);
