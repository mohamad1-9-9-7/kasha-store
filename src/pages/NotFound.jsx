import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useLang } from "../context/LanguageContext";
import { T } from "../i18n";
import { AnnouncementBar, SiteHeader } from "../components/SiteChrome";

export default function NotFound() {
  const navigate = useNavigate();
  const { lang } = useLang();
  const t = (k) => T[lang][k] ?? T.ar[k] ?? k;
  return (
    <>
      <AnnouncementBar />
      <SiteHeader />
      <main dir={lang === "ar" ? "rtl" : "ltr"} style={{ maxWidth: 640, margin: "0 auto", padding: "88px 20px 72px", textAlign: "center", animation: "fadeUp .4s ease both" }}>
        <div style={{ fontFamily: "var(--font-display)", fontWeight: 600, fontSize: "clamp(72px, 14vw, 104px)", lineHeight: 1, color: "var(--accent)" }}>404</div>
        <h1 style={{ fontFamily: "var(--font-display)", fontWeight: 600, fontSize: "clamp(22px, 3vw, 30px)", margin: "14px 0 10px", color: "var(--text)" }}>{t("not_found_title")}</h1>
        <p style={{ color: "var(--text-2)", fontSize: 14, margin: "0 0 28px" }}>{t("not_found_desc")}</p>
        <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
          <Link to="/home" className="btn-ink">{t("nav_home")}</Link>
          <button onClick={() => navigate(-1)} className="btn-line">{t("back")}</button>
        </div>
      </main>
    </>
  );
}
