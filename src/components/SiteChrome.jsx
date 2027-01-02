import React, { useContext, useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { safeParse } from "../Theme";
import { useLang } from "../context/LanguageContext";
import { CartContext } from "../context/CartContext";
import { useWishlist } from "../context/WishlistContext";
import { T } from "../i18n";
import LangToggle from "./LangToggle";
import ThemeToggle from "./ThemeToggle";
import { IBag, IBookmark, IUser, ISearch, IWhatsApp } from "./ui/icons";
import { useSettings } from "../hooks/useSettings";
import NumberFlow from "@number-flow/react";

const useT = () => {
  const { lang } = useLang();
  return { lang, ar: lang === "ar", t: (k) => T[lang][k] ?? T.ar[k] ?? k };
};

/*
 * Brand mark: the store name in Naskh with the Latin name spaced out under it.
 * Both names come from Settings → Store info.
 */
export function Logo({ size = 22 }) {
  const { settings } = useSettings();
  const arName = settings.storeName || T.ar.store_name;
  const enName = settings.storeNameEn || T.en.store_name;
  return (
    <Link to="/home" className="brand" aria-label={arName}>
      <span className="brand-ar" style={{ fontSize: size }}>{arName}</span>
      <span className="brand-en">{enName.toUpperCase()}</span>
    </Link>
  );
}

/* Thin accent line above the header. Text comes from Settings → Store info; empty hides it. */
export function AnnouncementBar() {
  const { ar } = useT();
  const { settings } = useSettings();
  const text = ar ? settings.announcement : settings.announcementEn || settings.announcement;
  // نشيل أي إيموجي من النص، حتى لو مكتوب بالإعدادات
  const clean = (text || "").replace(/[\p{Extended_Pictographic}️‍]/gu, "").replace(/\s+/g, " ").trim();
  if (!clean) return null;
  return <div className="ann">{clean}</div>;
}

function Count({ n }) {
  if (!n) return null;
  return <span className="sh-count">{n > 99 ? "99+" : <NumberFlow value={n} locales="en-US" />}</span>;
}

/*
 * Store header: logo, main links (desktop), then search, language, theme,
 * wishlist, account and bag. Sticky, white card with a hairline under it.
 */
export function SiteHeader() {
  const { settings: storeSettings } = useSettings();
  const { t, ar } = useT();
  const navigate = useNavigate();
  const user = safeParse("user");
  const isAdmin = localStorage.getItem("isAdmin") === "true" && user?.isAdmin === true;
  const [menu, setMenu] = useState(false);
  const { cart } = useContext(CartContext) || {};
  const bag = Array.isArray(cart) ? cart.reduce((s, it) => s + (Number(it.qty) || 0), 0) : 0;
  const { wishlist } = useWishlist() || {};
  const wished = Array.isArray(wishlist) ? wishlist.length : 0;

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(false);
    window.addEventListener("scroll", close, { passive: true });
    return () => window.removeEventListener("scroll", close);
  }, [menu]);

  const logout = () => {
    localStorage.removeItem("user");
    localStorage.removeItem("isAdmin");
    localStorage.removeItem("token");
    navigate("/user-login", { replace: true });
  };

  const links = [
    ["/home", ar ? "الرئيسية" : "Home"],
    ["/search?q=", ar ? "المتجر" : "Shop"],
    ...(storeSettings.showBundles === true ? [["/bundle", ar ? "اصنع باقتك" : "Build a bundle"]] : []),
    ["/my-orders", ar ? "طلباتي" : "My orders"],
    ["/contact", ar ? "تواصل معنا" : "Contact"],
  ];

  return (
    <header className="sh">
      <div className="sh-row">
        <Logo />
        <nav className="sh-nav" aria-label={ar ? "القائمة" : "Menu"}>
          {links.map(([to, label]) => (
            <NavLink key={to} to={to} end className={({ isActive }) => (isActive ? "is-on" : undefined)}>{label}</NavLink>
          ))}
          {isAdmin && <Link to="/admin-dashboard">{t("nav_admin")}</Link>}
        </nav>
        <div className="sh-actions">
          <Link to="/search?q=" className="sh-icon" aria-label={ar ? "بحث" : "Search"} title={ar ? "بحث" : "Search"}><ISearch size={18} /></Link>
          <LangToggle style={{ height: 36, padding: "0 10px", borderRadius: "var(--radius)", fontSize: 11, fontWeight: 600, letterSpacing: ".06em", color: "var(--text)" }} />
          <ThemeToggle size={36} style={{ borderRadius: "var(--radius)", borderColor: "transparent" }} />
          <Link to="/wishlist" className="sh-icon sh-hide-m" aria-label={ar ? "المفضلة" : "Wishlist"} title={ar ? "المفضلة" : "Wishlist"}>
            <IBookmark size={18} /><Count n={wished} />
          </Link>
          {user ? (
            <div className="sh-hide-m" style={{ position: "relative" }} onMouseEnter={() => setMenu(true)} onMouseLeave={() => setMenu(false)}>
              <button className="sh-icon" onClick={() => setMenu((v) => !v)} aria-label={t("nav_profile")} title={user.name || t("nav_profile")}><IUser size={18} /></button>
              {menu && (
                <div className="sh-menu">
                  <div className="sh-menu-head">{ar ? "أهلاً" : "Hi"}، {user.name || user.phone}</div>
                  {!isAdmin && <Link to="/profile" onClick={() => setMenu(false)}>{t("nav_profile")}</Link>}
                  {!isAdmin && <Link to="/my-orders" onClick={() => setMenu(false)}>{ar ? "طلباتي" : "My orders"}</Link>}
                  <Link to="/wishlist" onClick={() => setMenu(false)}>{ar ? "المفضلة" : "Wishlist"}</Link>
                  {isAdmin && <Link to="/admin-dashboard" onClick={() => setMenu(false)}>{t("nav_admin")}</Link>}
                  <button onClick={logout}>{t("nav_logout")}</button>
                </div>
              )}
            </div>
          ) : (
            <Link to="/user-login" className="sh-icon sh-hide-m" aria-label={ar ? "دخول" : "Sign in"} title={ar ? "دخول" : "Sign in"}><IUser size={18} /></Link>
          )}
          <Link to="/cart" className="sh-icon" aria-label={ar ? "السلة" : "Bag"} title={ar ? "السلة" : "Bag"}>
            <IBag size={18} /><Count n={bag} />
          </Link>
        </div>
      </div>
    </header>
  );
}

// [settings key, label, icon path]
const SOCIAL = [
  ["instagram", "Instagram", "M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5Zm5 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm6-1.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z"],
  ["tiktok", "TikTok", "M16 3c.4 2.4 2 4 4.5 4.3v3.2A8 8 0 0 1 16 9v6.5A6.5 6.5 0 1 1 9.5 9v3.3a3.2 3.2 0 1 0 3.2 3.2V3H16Z"],
  ["facebook", "Facebook", "M14 8h3V4h-3a4 4 0 0 0-4 4v2H8v4h2v8h4v-8h3l1-4h-4V8Z"],
  ["twitter", "X", "M4 3h4.5l4 5.6L17.3 3H20l-6.2 7.2L21 21h-4.5l-4.4-6.1L6.8 21H4l6.9-8L4 3Z"],
];

const toUrl = (v) => { const s = String(v || "").trim(); return !s ? "" : /^https?:\/\//i.test(s) ? s : `https://${s.replace(/^\/+/, "")}`; };

/* Store footer: light card, brand + three link columns. Social links show only when set. */
export function SiteFooter() {
  const { ar } = useT();
  const { settings } = useSettings();
  const wa = String(settings.whatsapp || "").replace(/\D/g, "");
  const social = SOCIAL.map(([k, name, d]) => [name, toUrl(settings[k]), d]).filter(([, href]) => href);
  const name = ar ? settings.storeName || T.ar.store_name : settings.storeNameEn || T.en.store_name;
  const col = (title, links) => (
    <div>
      <div className="sf-h">{title}</div>
      {links.map(([to, label]) => <Link key={to + label} to={to} className="sf-a">{label}</Link>)}
    </div>
  );
  return (
    <footer className="sf">
      <div className="sf-in">
        <div className="sf-top">
          <div className="sf-brand">
            <Logo size={24} />
            <p>{ar ? "متجر إماراتي متعدد الأقسام، منتجات مختارة بعناية وتوصيل سريع لكل الإمارات." : "A multi-category UAE store: carefully chosen products and fast delivery across the Emirates."}</p>
            {wa && <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className="sf-wa"><IWhatsApp size={16} /> {ar ? "راسلنا على واتساب" : "Chat on WhatsApp"}</a>}
            {social.length > 0 && (
              <div className="sf-social">
                {social.map(([n, href, d]) => (
                  <a key={n} href={href} target="_blank" rel="noreferrer" aria-label={n} title={n}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={d} /></svg>
                  </a>
                ))}
              </div>
            )}
          </div>
          {col(ar ? "تسوّق" : "Shop", [["/home", ar ? "الرئيسية" : "Home"], ["/search?q=", ar ? "كل المنتجات" : "All products"], ...(settings.showBundles === true ? [["/bundle", ar ? "اصنع باقتك" : "Build a bundle"]] : []), ["/wishlist", ar ? "المفضلة" : "Wishlist"]])}
          {col(ar ? "المساعدة" : "Help", [["/contact", ar ? "تواصل معنا" : "Contact"], ["/my-orders", ar ? "تتبّع طلبك" : "Track order"], ["/page/returns", ar ? "الإرجاع والاستبدال" : "Returns"], ["/page/faq", ar ? "الأسئلة الشائعة" : "FAQ"]])}
          {col(ar ? "معلومات" : "Info", [["/page/privacy", ar ? "الخصوصية" : "Privacy"], ["/page/terms", ar ? "الشروط والأحكام" : "Terms"]])}
        </div>
        <div className="sf-bot">© {new Date().getFullYear()} {name} — {ar ? "جميع الحقوق محفوظة" : "All rights reserved"}</div>
      </div>
    </footer>
  );
}

/* Shared chrome styles: injected once by the stylesheet below. */
const CHROME_CSS = `
.brand { display: inline-flex; flex-direction: column; align-items: center; line-height: 1; flex-shrink: 0; color: var(--text); }
.brand-ar { font-family: "Noto Naskh Arabic", var(--font-display); font-weight: 700; }
.brand-en { font-family: "Cormorant Garamond", Georgia, serif; font-size: 10px; letter-spacing: .3em; color: var(--accent); margin-top: 3px; font-weight: 600; padding-inline-start: .3em; }

.ann { background: var(--surface-2); color: var(--text-2); border-bottom: 1px solid var(--line); font-size: 12px; font-weight: 500; text-align: center; padding: 8px 16px; letter-spacing: .02em; }

.sh { position: sticky; top: 0; z-index: 400; background: linear-gradient(180deg, var(--gl-hi), var(--gl)); backdrop-filter: blur(18px) saturate(170%); -webkit-backdrop-filter: blur(18px) saturate(170%); border-bottom: 1px solid var(--gl-edge); box-shadow: inset 0 -1px 0 rgba(0,0,0,.04), var(--gl-shadow); }
.sh-row { max-width: 1280px; margin: 0 auto; padding: 0 20px; height: 68px; display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.sh-nav { display: none; align-items: center; gap: 22px; font-size: 13px; }
.sh-nav a { color: var(--text-2); font-weight: 500; padding: 4px 0; border-bottom: 1px solid transparent; transition: color .2s, border-color .2s; }
.sh-nav a:hover, .sh-nav a.is-on { color: var(--text); border-bottom-color: var(--accent); }
@media (min-width: 980px) { .sh-nav { display: flex; } }
.sh-actions { display: flex; align-items: center; gap: 4px; }
.sh-icon { position: relative; width: 36px; height: 36px; border-radius: var(--radius); display: inline-flex; align-items: center; justify-content: center; color: var(--text); background: transparent; border: 1px solid transparent; cursor: pointer; transition: background .2s, border-color .2s; }
.sh-icon:hover { background: var(--surface-2); border-color: var(--line); }
.sh-count { position: absolute; top: 2px; inset-inline-end: 2px; min-width: 16px; height: 16px; padding: 0 4px; border-radius: 99px; background: var(--accent); color: #fff; font-size: 10px; font-weight: 600; display: flex; align-items: center; justify-content: center; }
[data-theme="dark"] .sh-count { color: #0C0C0E; }
.sh-menu { position: absolute; top: 100%; inset-inline-end: 0; min-width: 200px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); box-shadow: var(--shadow-lg); overflow: hidden; animation: fadeIn .18s ease; z-index: 10; }
.sh-menu-head { padding: 12px 16px; font-size: 12px; color: var(--text-3); border-bottom: 1px solid var(--line); }
.sh-menu a, .sh-menu button { display: block; width: 100%; padding: 11px 16px; font-size: 13px; color: var(--text); background: none; border: none; text-align: start; cursor: pointer; font-family: inherit; }
.sh-menu a:hover, .sh-menu button:hover { background: var(--surface-2); }
.sh-menu button { color: var(--accent); border-top: 1px solid var(--line); }
@media (max-width: 767px) {
  .sh-row { height: 60px; padding: 0 14px; }
  .sh-hide-m { display: none !important; }
}

.sf { background: linear-gradient(180deg, var(--gl), var(--gl-hi)); backdrop-filter: blur(18px) saturate(170%); -webkit-backdrop-filter: blur(18px) saturate(170%); border-top: 1px solid var(--gl-edge); margin-top: 64px; color: var(--text-2); }
.sf-in { max-width: 1280px; margin: 0 auto; padding: 48px 20px 28px; }
.sf-top { display: grid; grid-template-columns: 1.5fr 1fr 1fr 1fr; gap: 28px; padding-bottom: 28px; border-bottom: 1px solid var(--line); }
.sf-brand p { font-size: 13px; line-height: 1.8; margin: 14px 0; max-width: 300px; }
.sf-wa { display: inline-flex; align-items: center; gap: 8px; color: var(--text); font-size: 13px; border-bottom: 1px solid var(--line-strong); padding-bottom: 3px; }
.sf-wa:hover { color: var(--accent); border-color: var(--accent); }
.sf-h { color: var(--text); font-size: 13px; font-weight: 600; margin-bottom: 12px; }
.sf-a { display: block; color: var(--text-2); font-size: 13px; padding: 4px 0; transition: color .2s; }
.sf-a:hover { color: var(--accent); }
.sf-social { display: flex; gap: 8px; margin-top: 16px; }
.sf-social a { width: 34px; height: 34px; border-radius: var(--radius); border: 1px solid var(--line); color: var(--text-2); display: inline-flex; align-items: center; justify-content: center; transition: all .2s; }
.sf-social a:hover { color: var(--accent); border-color: var(--accent); }
.sf-bot { padding-top: 20px; font-size: 12px; color: var(--text-3); }
@media (max-width: 767px) {
  .sf-in { padding-top: 36px; }
  .sf-top { grid-template-columns: 1fr 1fr; gap: 24px 16px; }
  .sf-brand { grid-column: 1 / -1; }
}
`;

/* Mount once near the root so every page using the chrome gets the styles. */
export function ChromeStyles() {
  return <style>{CHROME_CSS}</style>;
}
