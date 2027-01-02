import React, { useContext } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { CartContext } from "../context/CartContext";
import { useLang } from "../context/LanguageContext";
import NumberFlow from "@number-flow/react";
import { motion } from "motion/react";

// Hide on these routes: admin pages, auth pages, checkout flow
const HIDDEN_PREFIXES = [
  "/admin-dashboard",
  "/add-product",
  "/customers",
  "/manage-categories",
  "/admin-orders",
  "/coupons",
  "/bulk-import",
  "/cycles",
  "/user-login",
  "/register",
  "/checkout",
];

const Icon = ({ d, size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);

const IconHome   = () => <Icon d={<><path d="M3 10.5 12 3l9 7.5" /><path d="M5 10v10h4v-6h6v6h4V10" /></>} />;
const IconGrid   = () => <Icon d={<><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>} />;
const IconSearch = () => <Icon d={<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>} />;
const IconCart   = () => <Icon d={<><circle cx="9" cy="20" r="1.5" /><circle cx="18" cy="20" r="1.5" /><path d="M3 4h2l2.5 11.5A2 2 0 0 0 9.5 17h8.1a2 2 0 0 0 2-1.6L21 7H6" /></>} />;
const IconUser   = () => <Icon d={<><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></>} />;

const T = {
  ar: { home: "الرئيسية", cats: "الأقسام", search: "بحث", cart: "السلة", account: "حسابي" },
  en: { home: "Home", cats: "Categories", search: "Search", cart: "Cart", account: "Account" },
};

export default function MobileBottomNav() {
  const location = useLocation();
  const { cart } = useContext(CartContext);
  const { lang } = useLang();
  const t = T[lang] || T.ar;

  if (HIDDEN_PREFIXES.some(p => location.pathname.startsWith(p))) return null;

  const user = (() => {
    try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; }
  })();

  const cartCount = Array.isArray(cart) ? cart.reduce((s, it) => s + (Number(it.qty) || 0), 0) : 0;

  const items = [
    { to: "/home",     label: t.home,    Icon: IconHome },
    { to: "/category", label: t.cats,    Icon: IconGrid,   match: p => p.startsWith("/category") },
    { to: "/search",   label: t.search,  Icon: IconSearch },
    { to: "/cart",     label: t.cart,    Icon: IconCart,   badge: cartCount },
    { to: user?.isAdmin ? "/admin-dashboard" : user ? "/profile" : "/user-login", label: t.account, Icon: IconUser },
  ];

  return (
    <>
      <nav className="kx-bottom-nav" dir={lang === "ar" ? "rtl" : "ltr"} aria-label="Primary">
        {items.map((it, i) => {
          const active = it.match ? it.match(location.pathname) : location.pathname === it.to;
          if (it.to === "/category") {
            return (
              <NavLink
                key={i}
                to={it.to === "/category" ? "/home#categories" : it.to}
                className={`kx-bn-item${active ? " is-active" : ""}`}
              >
                {active && <motion.span layoutId="kx-bn-dot" className="kx-bn-dot" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
                <span className="kx-bn-icon"><it.Icon /></span>
                <span className="kx-bn-label">{it.label}</span>
              </NavLink>
            );
          }
          return (
            <NavLink
              key={i}
              to={it.to}
              className={({ isActive }) => `kx-bn-item${isActive || active ? " is-active" : ""}`}
            >
              {active && <motion.span layoutId="kx-bn-dot" className="kx-bn-dot" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
              <span className="kx-bn-icon">
                <it.Icon />
                {it.badge > 0 && <span className="kx-bn-badge">{it.badge > 99 ? "99+" : <NumberFlow value={it.badge} locales="en-US" />}</span>}
              </span>
              <span className="kx-bn-label">{it.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="kx-bottom-nav-spacer" aria-hidden="true" />

      <style>{`
        .kx-bottom-nav {
          display: none;
          position: fixed;
          bottom: 0;
          left: 0;
          right: 0;
          z-index: 1000;
          background: var(--surface);
          border-top: 1px solid var(--line);
          padding: 6px 4px calc(6px + env(safe-area-inset-bottom)) 4px;
          font-family: var(--font-body);
        }
        .kx-bottom-nav-spacer { display: none; }
        @media (max-width: 767px) {
          .kx-bottom-nav { display: flex; align-items: stretch; justify-content: space-around; }
          .kx-bottom-nav-spacer { display: block; height: calc(68px + env(safe-area-inset-bottom)); }
        }
        .kx-bn-item {
          position: relative; flex: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 2px;
          padding: 6px 2px;
          color: var(--text-2);
          text-decoration: none;
          font-size: 10.5px;
          font-weight: 500;
          border-radius: 12px;
          transition: color .15s, transform .15s;
          min-height: 56px;
        }
        .kx-bn-item:active { transform: scale(0.95); }
        .kx-bn-item.is-active { color: var(--accent); font-weight: 600; }
        .kx-bn-dot { position: absolute; top: 0; left: 50%; width: 22px; height: 2px; margin-inline-start: -11px; border-radius: 2px; background: var(--accent); }
        .kx-bn-icon {
          position: relative;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 28px;
          height: 28px;
        }
        .kx-bn-label { line-height: 1; }
        .kx-bn-badge {
          position: absolute;
          top: -4px;
          right: -8px;
          min-width: 18px;
          height: 18px;
          padding: 0 5px;
          background: var(--accent);
          color: var(--on-ink);
          font-size: 10px;
          font-weight: 600;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border-radius: 999px;
          border: 2px solid var(--bg);
          line-height: 1;
        }
        [dir="rtl"] .kx-bn-badge { right: auto; left: -8px; }
      `}</style>
    </>
  );
}
