import React from "react";
import { Link, useParams } from "react-router-dom";
import MiniNav from "../components/MiniNav";
import { useLang } from "../context/LanguageContext";
import { useSettings } from "../hooks/useSettings";
import { usePageTitle } from "../hooks/usePageTitle";
import { STORE_PAGES, PAGE_SETTING_KEYS } from "../content/storePages";
import NotFound from "./NotFound";

/* Fill {store} {whatsapp} {email} {freeShip} from the store settings. */
export function fillVars(text, settings) {
  const vars = {
    store: settings.storeName || "كشخة",
    whatsapp: settings.whatsapp ? `+${String(settings.whatsapp).replace(/^\+/, "")}` : "",
    email: settings.contactEmail || "",
    freeShip: settings.freeShipThreshold || 200,
  };
  return String(text || "").replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

/* Tiny renderer for the page format: "## heading", "- bullet", blank-line paragraphs.
   Builds React elements, never HTML strings, so admin text can't inject markup. */
export function renderBlocks(text) {
  const out = [];
  let list = null;
  let para = [];
  const flushPara = () => { if (para.length) { out.push(<p key={out.length} style={{ margin: "0 0 14px", lineHeight: 1.9 }}>{para.join(" ")}</p>); para = []; } };
  const flushList = () => { if (list) { out.push(<ul key={out.length} style={{ margin: "0 0 14px", paddingInlineStart: 22, lineHeight: 1.9 }}>{list.map((li, i) => <li key={i}>{li}</li>)}</ul>); list = null; } };
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) { flushPara(); flushList(); continue; }
    if (line.startsWith("## ")) {
      flushPara(); flushList();
      out.push(<h2 key={out.length} style={{ fontSize: 17, fontWeight: 600, color: "var(--text)", margin: "26px 0 10px" }}>{line.slice(3)}</h2>);
    } else if (line.startsWith("- ")) {
      flushPara();
      (list ||= []).push(line.slice(2));
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara(); flushList();
  return out;
}

/** /page/privacy · /page/terms · /page/returns · /page/faq */
export default function StorePage() {
  const { slug } = useParams();
  const { lang } = useLang();
  const { settings } = useSettings();
  const isAr = lang === "ar";
  const page = STORE_PAGES[slug];
  const title = page ? (isAr ? page.titleAr : page.titleEn) : "";
  usePageTitle(title);
  if (!page) return <NotFound />;

  const [keyAr, keyEn] = PAGE_SETTING_KEYS[slug];
  const custom = (isAr ? settings[keyAr] : settings[keyEn]) || "";
  const body = fillVars(custom.trim() ? custom : (isAr ? page.ar : page.en), settings);

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg)", fontFamily: "var(--font-body)", direction: isAr ? "rtl" : "ltr" }}>
      <MiniNav title={title} backTo="/home" />
      <main style={{ maxWidth: 780, margin: "0 auto", padding: "28px 18px 60px" }}>
        <article style={{ background: "var(--glass-bg)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", padding: "28px 26px", color: "var(--text-2)", fontSize: 15 }}>
          <h1 style={{ fontSize: 24, fontWeight: 600, color: "var(--text)", margin: "0 0 18px" }}>{title}</h1>
          {renderBlocks(body)}
        </article>
        <nav style={{ display: "flex", gap: 14, flexWrap: "wrap", justifyContent: "center", marginTop: 22, fontSize: 13 }}>
          {Object.entries(STORE_PAGES).filter(([k]) => k !== slug).map(([k, p]) => (
            <Link key={k} to={`/page/${k}`} style={{ color: "var(--text-2)" }}>{isAr ? p.titleAr : p.titleEn}</Link>
          ))}
          <Link to="/contact" style={{ color: "var(--text-2)" }}>{isAr ? "تواصل معنا" : "Contact Us"}</Link>
        </nav>
      </main>
    </div>
  );
}
