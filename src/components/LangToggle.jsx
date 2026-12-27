import React from "react";
import { useLang } from "../context/LanguageContext";
import { T } from "../i18n";

export default function LangToggle({ style = {} }) {
  const { lang, toggle } = useLang();
  return (
    <button onClick={toggle}
      style={{ display: "flex", alignItems: "center", gap: 6, background: "transparent", border: "1px solid var(--line)", borderRadius: 999, padding: "7px 13px", fontWeight: 500, fontSize: 12, cursor: "pointer", color: "var(--text-2)", fontFamily: "var(--font-body)", transition: "background .15s", whiteSpace: "nowrap", ...style }}
      onMouseOver={e => { e.currentTarget.style.borderColor = "var(--text)"; }}
      onMouseOut={e => { e.currentTarget.style.borderColor = "var(--line)"; }}>
      {T[lang].lang_toggle}
    </button>
  );
}
