import React from "react";
import { NavLink, useLocation } from "react-router-dom";

const ADMIN_PREFIXES = [
  "/admin-dashboard",
  "/add-product",
  "/customers",
  "/manage-categories",
  "/admin-orders",
  "/coupons",
  "/bulk-import",
  "/cycles",
];

const Icon = ({ d, size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);

const IconHome   = () => <Icon d={<><path d="M3 10.5 12 3l9 7.5" /><path d="M5 10v10h4v-6h6v6h4V10" /></>} />;
const IconBox    = () => <Icon d={<><path d="M21 8 12 3 3 8l9 5 9-5Z" /><path d="M3 8v8l9 5 9-5V8" /><path d="M12 13v8" /></>} />;
const IconPlus   = () => <Icon d={<><circle cx="12" cy="12" r="10" /><path d="M12 8v8M8 12h8" /></>} size={28} />;
const IconList   = () => <Icon d={<><path d="M8 6h13M8 12h13M8 18h13" /><circle cx="3.5" cy="6" r="1" /><circle cx="3.5" cy="12" r="1" /><circle cx="3.5" cy="18" r="1" /></>} />;
const IconDots   = () => <Icon d={<><circle cx="5" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="19" cy="12" r="1.5" /></>} />;

export default function AdminMobileNav() {
  const location = useLocation();
  const isAdminRoute = ADMIN_PREFIXES.some(p => location.pathname.startsWith(p));
  const isAdmin = typeof window !== "undefined" &&
    localStorage.getItem("isAdmin") === "true" &&
    !!localStorage.getItem("token");

  if (!isAdminRoute || !isAdmin) return null;

  const items = [
    { to: "/admin-dashboard",   label: "لوحة",    Icon: IconHome },
    { to: "/admin-orders",      label: "الطلبات", Icon: IconList },
    { to: "/add-product",       label: "إضافة",   Icon: IconPlus, big: true },
    { to: "/cycles",            label: "الأرباح", Icon: IconBox },
    { to: "/customers",         label: "المزيد",  Icon: IconDots },
  ];

  return (
    <>
      <nav className="adm-nav" dir="rtl" aria-label="Admin">
        {items.map((it, i) => (
          <NavLink
            key={i}
            to={it.to}
            className={({ isActive }) => `adm-item${isActive ? " is-active" : ""}${it.big ? " adm-big" : ""}`}
          >
            <span className="adm-icon"><it.Icon /></span>
            <span className="adm-label">{it.label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="adm-spacer" aria-hidden="true" />

      <style>{`
        /* ═ Global mobile fixes for admin pages ═ */
        @media (max-width: 767px) {
          .admin-tabs { overflow-x: auto !important; scrollbar-width: none; -webkit-overflow-scrolling: touch; }
          .admin-tabs::-webkit-scrollbar { display: none; }
          .admin-tab { white-space: nowrap; }
          .prod-table-wrap table { min-width: 600px; }
          .admin-container { padding: 12px !important; }
          .admin-grid { grid-template-columns: 1fr !important; gap: 12px !important; }
          /* Make all admin form inputs touch-friendly */
          .admin-input, .admin-select, .admin-textarea {
            font-size: 16px !important; /* prevents iOS zoom */
            padding: 12px !important;
          }
        }

        .adm-nav {
          display: none;
          position: fixed;
          bottom: 0;
          left: 0;
          right: 0;
          z-index: 1000;
          background: var(--glass); backdrop-filter: blur(12px);
          backdrop-filter: saturate(180%) blur(14px);
          border-top: 1px solid var(--line);
          box-shadow: none;
          padding: 6px 4px calc(6px + env(safe-area-inset-bottom)) 4px;
          font-family: var(--font-body);
        }
        .adm-spacer { display: none; }
        @media (max-width: 767px) {
          .adm-nav { display: flex; justify-content: space-around; align-items: center; }
          .adm-spacer { display: block; height: calc(72px + env(safe-area-inset-bottom)); }
        }
        .adm-item {
          flex: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 3px;
          padding: 6px 2px;
          color: var(--text-2);
          text-decoration: none;
          font-size: 11px;
          font-weight: 700;
          border-radius: var(--radius);
          min-height: 56px;
          transition: color .15s;
        }
        .adm-item:active { transform: scale(0.95); }
        .adm-item.is-active { color: var(--text); }
        .adm-icon { display: inline-flex; width: 26px; height: 26px; align-items: center; justify-content: center; }
        .adm-label { line-height: 1; }
        .adm-big .adm-icon {
          width: 52px;
          height: 52px;
          margin-top: -14px;
          background: var(--ink);
          color: white !important;
          border-radius: 50%;
          box-shadow: 0 6px 16px rgba(20,20,20,.18);
          border: 3px solid var(--surface);
        }
        .adm-big.is-active .adm-icon { color: white; }
        .adm-big .adm-label { margin-top: -2px; }
      `}</style>
    </>
  );
}
