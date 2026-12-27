import React from "react";
import { useNavigate } from "react-router-dom";
import { useLang } from "../context/LanguageContext";
import { T } from "../i18n";
import { AnnouncementBar, SiteHeader } from "./SiteChrome";
import { IArrow } from "./ui/icons";

/*
 * Inner-page top: the same bar + header as the home page, then (when a title is
 * given) a light band with a back link, a small eyebrow and the page title.
 * Props kept from the old bar so pages didn't need to change: title, backTo, extra.
 */
export default function MiniNav({ title, backTo, extra, eyebrow, sub }) {
  const navigate = useNavigate();
  const { lang } = useLang();
  const ar = lang === "ar";
  const t = (k) => T[lang][k] ?? T.ar[k] ?? k;

  return (
    <>
      <AnnouncementBar />
      <SiteHeader />
      {title && (
        <div className="pg-band" dir={ar ? "rtl" : "ltr"}>
          <div className="pg-band-in">
            <div style={{ minWidth: 0 }}>
              <button className="pg-back" onClick={() => (backTo ? navigate(backTo) : navigate(-1))}>
                <IArrow back size={14} /> {t("back")}
              </button>
              <div className="pg-eyebrow">{eyebrow || (ar ? "متجر كشخة" : "Kashkha store")}</div>
              <h1 className="pg-title">{title}</h1>
              {sub && <p className="pg-sub">{sub}</p>}
            </div>
            {extra && <div className="pg-extra">{extra}</div>}
          </div>
        </div>
      )}
      <style>{`
        .pg-band { background: var(--surface-2); border-bottom: 1px solid var(--line); }
        .pg-band-in { max-width: 1280px; margin: 0 auto; padding: 26px 20px 30px; display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; }
        .pg-back { display: inline-flex; align-items: center; gap: 6px; background: none; border: none; padding: 0; margin-bottom: 14px; font: inherit; font-size: 12px; color: var(--text-2); cursor: pointer; transition: color .2s; }
        .pg-back:hover { color: var(--accent); }
        .pg-eyebrow { font-size: 11px; text-transform: uppercase; letter-spacing: .16em; color: var(--accent); font-weight: 600; margin-bottom: 8px; }
        .pg-title { font-family: var(--font-display); font-size: clamp(24px, 3.4vw, 34px); font-weight: 600; line-height: 1.2; margin: 0; color: var(--text); overflow-wrap: anywhere; }
        .pg-sub { font-size: 13px; color: var(--text-2); margin: 6px 0 0; }
        .pg-extra { display: flex; gap: 8px; flex-shrink: 0; }
      `}</style>
    </>
  );
}
