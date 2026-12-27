import React from "react";
import { useTheme } from "../context/ThemeContext";
import { useLang } from "../context/LanguageContext";
import { ISun, IMoon } from "./ui/icons";

/* Sun/moon button: switches between the light and dark storefront themes. */
export default function ThemeToggle({ size = 38, style }) {
  const { theme, toggle } = useTheme();
  const { lang } = useLang();
  const dark = theme === "dark";
  const label = lang === "ar" ? (dark ? "الوضع النهاري" : "الوضع الليلي") : (dark ? "Light mode" : "Dark mode");
  return (
    <button type="button" onClick={toggle} title={label} aria-label={label}
      style={{
        width: size, height: size, flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center",
        background: "transparent", color: "var(--text)", border: "1px solid var(--line)", borderRadius: "50%",
        cursor: "pointer", transition: "border-color .2s, transform .3s var(--ease)", ...style,
      }}
      onMouseOver={(e) => { e.currentTarget.style.borderColor = "var(--text)"; }}
      onMouseOut={(e) => { e.currentTarget.style.borderColor = "var(--line)"; }}>
      <span key={theme} style={{ display: "inline-flex", animation: "themeSpin .45s var(--ease)" }}>
        {dark ? <ISun size={17} /> : <IMoon size={17} />}
      </span>
    </button>
  );
}
