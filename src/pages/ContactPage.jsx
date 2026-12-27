import React from "react";
import { Link } from "react-router-dom";
import MiniNav from "../components/MiniNav";
import { useLang } from "../context/LanguageContext";
import { useSettings } from "../hooks/useSettings";
import { usePageTitle } from "../hooks/usePageTitle";
import { IWhatsApp, IMail, IPin } from "../components/ui/icons";

/** /contact — every channel comes from the store settings; empty ones are hidden. */
export default function ContactPage() {
  const { lang } = useLang();
  const { settings } = useSettings();
  const isAr = lang === "ar";
  const title = isAr ? "تواصل معنا" : "Contact Us";
  usePageTitle(title);

  const wa = String(settings.whatsapp || "").replace(/\D/g, "");
  const socials = [
    ["Instagram", settings.instagram], ["TikTok", settings.tiktok],
    ["Facebook", settings.facebook], ["X", settings.twitter],
  ].filter(([, url]) => /^https?:\/\//i.test(url || ""));

  const card = { background: "var(--glass-bg)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", padding: "18px 20px", display: "flex", alignItems: "center", gap: 14, textDecoration: "none", color: "var(--text)" };
  const sub = { fontSize: 13, color: "var(--text-2)", marginTop: 3, direction: "ltr", textAlign: isAr ? "right" : "left" };

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg)", fontFamily: "var(--font-body)", direction: isAr ? "rtl" : "ltr" }}>
      <MiniNav title={title} backTo="/home" />
      <main style={{ maxWidth: 620, margin: "0 auto", padding: "28px 18px 60px", display: "grid", gap: 12 }}>
        <h1 style={{ fontSize: 24, fontWeight: 600, color: "var(--text)", margin: "0 0 6px" }}>{title}</h1>
        <p style={{ color: "var(--text-2)", margin: "0 0 10px", lineHeight: 1.8 }}>
          {isAr ? "فريقنا جاهز يساعدك بأي سؤال عن طلبك أو منتجاتنا." : "We're happy to help with any question about your order or our products."}
        </p>

        {wa && (
          <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" style={card}>
            <span style={{ fontSize: 28 }}><IWhatsApp size={18} /></span>
            <div><div style={{ fontWeight: 600 }}>{isAr ? "واتساب (الأسرع)" : "WhatsApp (fastest)"}</div><div style={sub}>+{wa}</div></div>
          </a>
        )}
        {settings.contactEmail && (
          <a href={`mailto:${settings.contactEmail}`} style={card}>
            <span style={{ fontSize: 28 }}><IMail size={18} /></span>
            <div><div style={{ fontWeight: 600 }}>{isAr ? "البريد الإلكتروني" : "Email"}</div><div style={sub}>{settings.contactEmail}</div></div>
          </a>
        )}
        {(settings.legalName || settings.tradeLicense || settings.trn) && (
          <div style={{ ...card, display: "block", fontSize: 13, color: "var(--text-2)", lineHeight: 1.9 }}>
            {settings.legalName && <div style={{ fontWeight: 600, color: "var(--text)" }}>{settings.legalName}</div>}
            {settings.tradeLicense && <div>{isAr ? "رقم الرخصة التجارية" : "Trade license"}: <span dir="ltr">{settings.tradeLicense}</span></div>}
            {settings.trn && <div>{isAr ? "الرقم الضريبي" : "TRN"}: <span dir="ltr">{settings.trn}</span></div>}
          </div>
        )}
        {settings.storeAddress && (
          <div style={card}>
            <span style={{ fontSize: 28 }}><IPin size={18} /></span>
            <div><div style={{ fontWeight: 600 }}>{isAr ? "العنوان" : "Address"}</div><div style={{ ...sub, direction: "inherit" }}>{settings.storeAddress}</div></div>
          </div>
        )}
        {socials.length > 0 && (
          <div style={{ ...card, flexWrap: "wrap" }}>
            {socials.map(([name, url]) => (
              <a key={name} href={url} target="_blank" rel="noreferrer" style={{ background: "var(--tint)", color: "var(--text)", borderRadius: "var(--radius)", padding: "6px 14px", fontSize: 13, fontWeight: 600, textDecoration: "none" }}>{name}</a>
            ))}
          </div>
        )}

        <div style={{ display: "flex", gap: 14, flexWrap: "wrap", justifyContent: "center", marginTop: 16, fontSize: 13 }}>
          <Link to="/page/faq" style={{ color: "var(--text-2)" }}>{isAr ? "الأسئلة الشائعة" : "FAQ"}</Link>
          <Link to="/page/returns" style={{ color: "var(--text-2)" }}>{isAr ? "سياسة الإرجاع" : "Returns"}</Link>
          <Link to="/page/privacy" style={{ color: "var(--text-2)" }}>{isAr ? "سياسة الخصوصية" : "Privacy"}</Link>
          <Link to="/page/terms" style={{ color: "var(--text-2)" }}>{isAr ? "الشروط والأحكام" : "Terms"}</Link>
        </div>
      </main>
    </div>
  );
}
