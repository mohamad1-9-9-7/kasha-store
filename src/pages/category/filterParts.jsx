import React, { useState } from "react";
import { T } from "../../i18n";

/* ═══════════ أيقونات SVG للفلاتر ═══════════ */
export const SvgBase = ({ children, size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);
export const IconOffers   = (p) => <SvgBase {...p}><path d="M20 12l-8 8-8-8 8-8 8 8z"/><circle cx="12" cy="12" r="2"/></SvgBase>;
export const IconBox      = (p) => <SvgBase {...p}><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.3 7 12 12 20.7 7"/><line x1="12" y1="22" x2="12" y2="12"/></SvgBase>;
export const IconPrice    = (p) => <SvgBase {...p}><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></SvgBase>;
export const IconStarI    = (p) => <SvgBase {...p}><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></SvgBase>;
export const IconTagI     = (p) => <SvgBase {...p}><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></SvgBase>;
export const IconPalette  = (p) => <SvgBase {...p}><circle cx="13.5" cy="6.5" r="1.5"/><circle cx="17.5" cy="10.5" r="1.5"/><circle cx="8.5" cy="7.5" r="1.5"/><circle cx="6.5" cy="12.5" r="1.5"/><path d="M12 2a10 10 0 0 0 0 20 1.5 1.5 0 0 0 1.06-2.56 1.5 1.5 0 0 1 1.06-2.56H16a6 6 0 0 0 6-6 10 10 0 0 0-10-9z"/></SvgBase>;
export const IconRuler    = (p) => <SvgBase {...p}><path d="M3 7h18v10H3z"/><path d="M7 7v3M11 7v5M15 7v3M19 7v5"/></SvgBase>;
export const IconFilterI  = (p) => <SvgBase {...p}><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></SvgBase>;
export const IconBroom    = (p) => <SvgBase {...p}><path d="M19.4 20L9.4 10"/><path d="M14 5l5 5"/><path d="M4 22l6-6"/><path d="M12 7l5 5"/></SvgBase>;

/* ═══════════ مكوّنات فلاتر قابلة لإعادة الاستخدام ═══════════ */

export function Section({ title, Icon, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div style={{ borderBottom: "1px solid var(--line)", padding: "14px 0" }}>
      <button
        onClick={() => setOpen(v => !v)}
        style={{
          display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%",
          background: "transparent", border: "none", padding: 0, cursor: "pointer",
          fontFamily: "var(--font-body)", color: "var(--text)", fontSize: 14, fontWeight: 800,
        }}
      >
        <span style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--text)" }}>
          {Icon && <span style={{ display: "inline-flex", color: "#6B6560" }}><Icon size={15} /></span>}
          {title}
        </span>
        <span style={{ color: "var(--text-3)", fontSize: 14, transform: open ? "rotate(180deg)" : "none", transition: "transform .2s" }}>▾</span>
      </button>
      <div style={{
        overflow: "hidden",
        maxHeight: open ? 1000 : 0,
        opacity: open ? 1 : 0,
        marginTop: open ? 12 : 0,
        transition: "max-height .25s ease, opacity .2s ease, margin-top .2s ease",
      }}>
        {children}
      </div>
    </div>
  );
}

export function Checkbox({ checked, onChange, label, count, disabled, swatch }) {
  const isZero = count === 0;
  return (
    <label style={{
      display: "flex", alignItems: "center", gap: 10, padding: "6px 2px", cursor: (disabled || isZero) ? "not-allowed" : "pointer",
      opacity: (disabled || isZero) ? 0.45 : 1, userSelect: "none",
    }}>
      <input
        type="checkbox"
        checked={!!checked}
        disabled={disabled || isZero}
        onChange={e => onChange(e.target.checked)}
        style={{ width: 16, height: 16, accentColor: "var(--text)", cursor: "inherit" }}
      />
      {swatch && (
        <span style={{ display: "inline-block", width: 16, height: 16, borderRadius: "50%", background: swatch, border: "1px solid var(--line)" }} />
      )}
      <span style={{ flex: 1, fontSize: 13, color: "var(--text-2)", fontWeight: 600, fontFamily: "var(--font-body)" }}>{label}</span>
      {typeof count === "number" && (
        <span style={{ fontSize: 12, color: "var(--text-3)", fontWeight: 700 }}>({count})</span>
      )}
    </label>
  );
}

export function ShowMoreList({ items, renderItem, initial = 6, lang }) {
  const [showAll, setShowAll] = useState(false);
  const [query, setQuery] = useState("");
  const t = k => T[lang][k] ?? T.ar[k] ?? k;
  const filtered = query ? items.filter(it => String(it.label || it).toLowerCase().includes(query.toLowerCase())) : items;
  const shown = showAll ? filtered : filtered.slice(0, initial);
  return (
    <>
      {items.length > 10 && (
        <input
          placeholder={t("f_search_in")}
          value={query}
          onChange={e => setQuery(e.target.value)}
          style={{
            width: "100%", padding: "7px 10px", borderRadius: "var(--radius)", border: "1px solid var(--line)",
            fontSize: 12, marginBottom: 8, fontFamily: "var(--font-body)", outline: "none", background: "var(--bg)", boxSizing: "border-box",
          }}
        />
      )}
      <div>
        {shown.map(renderItem)}
        {filtered.length === 0 && (
          <div style={{ fontSize: 12, color: "var(--text-3)", padding: "6px 0" }}>{t("f_no_match")}</div>
        )}
      </div>
      {filtered.length > initial && (
        <button
          onClick={() => setShowAll(v => !v)}
          style={{
            marginTop: 6, background: "transparent", border: "none", color: "var(--text)",
            fontSize: 12, fontWeight: 800, cursor: "pointer", padding: 0, fontFamily: "var(--font-body)",
          }}
        >
          {showAll ? `− ${t("f_show_less")}` : `+ ${t("f_show_more")} (${filtered.length - initial})`}
        </button>
      )}
    </>
  );
}
