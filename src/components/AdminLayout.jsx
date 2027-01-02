import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import AdminNotificationBell from "./AdminNotificationBell";
import { apiFetch } from "../api";
import { ADMIN_UI_CSS, PageHead } from "../pages/admin/ui";

/* ═ أيقونات SVG ═ */
const Icon = ({ size = 18, d }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
       strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);
const IconHome     = (p) => <Icon {...p} d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1V10.5Z" />;
const IconFolder   = (p) => <Icon {...p} d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />;
const IconTag      = (p) => <Icon {...p} d="M20 13 11 22a2 2 0 0 1-2.8 0L2 15.8a2 2 0 0 1 0-2.8L11 4h9v9ZM16 8h.01" />;
const IconStar     = (p) => <Icon {...p} d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9L12 2.5Z" />;
const IconCart     = (p) => <Icon {...p} d="M3 3h2l2.4 12.4a2 2 0 0 0 2 1.6h8.8a2 2 0 0 0 2-1.6L22 7H6M9 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm10 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" />;
const IconCog      = (p) => <Icon {...p} d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm8-3.5a8 8 0 0 0-.2-1.8l2-1.5-2-3.4-2.3.9a8 8 0 0 0-3.1-1.8L14 2h-4l-.4 2.4a8 8 0 0 0-3.1 1.8L4.2 5.3 2.2 8.7l2 1.5A8 8 0 0 0 4 12c0 .6.1 1.2.2 1.8l-2 1.5 2 3.4 2.3-.9a8 8 0 0 0 3.1 1.8L10 22h4l.4-2.4a8 8 0 0 0 3.1-1.8l2.3.9 2-3.4-2-1.5c.1-.6.2-1.2.2-1.8Z" />;
const IconBox      = (p) => <Icon {...p} d="M21 16V8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.7Z M3.3 7 12 12l8.7-5M12 22V12" />;
const IconPlus     = (p) => <Icon {...p} d="M12 5v14M5 12h14" />;
const IconDownload = (p) => <Icon {...p} d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />;
const IconTicket   = (p) => <Icon {...p} d="M3 9a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V9Z M9 7v10" />;
const IconUsers    = (p) => <Icon {...p} d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z M22 21v-2a4 4 0 0 0-3-3.9 M16 3.1a4 4 0 0 1 0 7.8" />;
const IconMenu     = (p) => <Icon {...p} d="M3 6h18M3 12h18M3 18h18" />;
const IconExit     = (p) => <Icon {...p} d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4 M16 17l5-5-5-5 M21 12H9" />;
const IconCycle    = (p) => <Icon {...p} d="M3 12a9 9 0 1 0 2.64-6.36L3 8M3 3v5h5" />;

/* Tabs that live inside AdminDashboard (switched by ?tab=) */
export const ADMIN_TABS = [
  { key: "home",      label: "الرئيسية",       Icon: IconHome },
  { key: "cats",      label: "الأقسام",         Icon: IconFolder },
  { key: "products",  label: "المنتجات",        Icon: IconTag },
  { key: "ratings",   label: "التقييمات",       Icon: IconStar },
  { key: "abandoned", label: "السلات المهجورة", Icon: IconCart },
  { key: "settings",  label: "الإعدادات",       Icon: IconCog },
];

/* External admin routes (each is its own page) */
const QUICK_LINKS = [
  { to: "/admin-orders",     label: "الطلبات",         Icon: IconBox,      badgeKey: "newOrders" },
  { to: "/add-product",      label: "منتج جديد",       Icon: IconPlus },
  { to: "/bulk-import",      label: "استيراد CSV",     Icon: IconDownload },
  { to: "/coupons",          label: "الكوبونات",        Icon: IconTicket },
  { to: "/customers",        label: "العملاء",          Icon: IconUsers },
  { to: "/cycles",           label: "دورات رأس المال", Icon: IconCycle },
  { to: "/manage-categories", label: "إدارة الأقسام",  Icon: IconFolder },
];

/* Page title + one-line description shown above each dashboard tab
   (home and settings draw their own header). */
const TAB_HEAD = {
  cats:      ["الأقسام", "رتّب أقسام المتجر، غيّر صورها وأسماءها."],
  products:  ["المنتجات", "كل منتجاتك بمكان واحد: ابحث، فلتر، وعدّل أكتر من منتج مع بعض."],
  ratings:   ["التقييمات", "راجع تقييمات الزباين قبل ما تظهر بالمتجر."],
  abandoned: ["السلات المهجورة", "زباين حطّوا منتجات بالسلة وما كمّلوا الطلب. ذكّرهم."],
};

export default function AdminLayout({ title, desc, actions, children, activeTab }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [badges, setBadges] = useState({ newOrders: 0 });

  // Admin palette (neutral "settings console" tokens) for the whole page, portals included.
  useEffect(() => {
    document.documentElement.classList.add("is-admin");
    return () => document.documentElement.classList.remove("is-admin");
  }, []);

  // Current internal tab (from ?tab=) when on dashboard
  const searchTab = new URLSearchParams(location.search).get("tab");
  const currentInternalTab = activeTab || (location.pathname === "/admin-dashboard" ? (searchTab || "home") : null);

  // Fetch badge counts once
  useEffect(() => {
    let active = true;
    apiFetch("/api/orders")
      .then((orders) => {
        if (!active) return;
        const list = Array.isArray(orders) ? orders : orders?.items || [];
        setBadges({ newOrders: list.filter(o => o.status === "NEW" || o.status === "جديد" || o.status === "new").length });
      })
      .catch(() => {});
    return () => { active = false; };
  }, [location.pathname]);

  const headerTitle = title ||
    ADMIN_TABS.find(t => t.key === currentInternalTab)?.label ||
    "لوحة التحكم";

  const goToTab = (key) => {
    setSidebarOpen(false);
    if (location.pathname === "/admin-dashboard") {
      navigate(`/admin-dashboard?tab=${key}`, { replace: true });
      // Emit event so the dashboard can react even without a hard reload
      window.dispatchEvent(new CustomEvent("admin-tab-change", { detail: key }));
    } else {
      navigate(`/admin-dashboard?tab=${key}`);
    }
  };

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg)", color: "var(--text)", fontFamily: "var(--font-body)", direction: "rtl" }}>
      <style>{`
        .adm-shell { display: flex; min-height: 100vh; overflow-x: hidden; }
        .adm-side {
          width: 244px; flex-shrink: 0; background: var(--surface);
          border-inline-start: 1px solid var(--line);
          position: sticky; top: 0; height: 100vh; overflow-y: auto;
          display: flex; flex-direction: column; z-index: 300;
          transition: transform .3s var(--ease); scrollbar-width: thin;
        }
        .adm-side-logo { padding: 20px 18px 16px; display: flex; align-items: center; gap: 12px; text-decoration: none; color: inherit; }
        .adm-side-logo-mark {
          width: 34px; height: 34px; border-radius: 3px; background: var(--ink);
          display: flex; align-items: center; justify-content: center;
          color: var(--on-ink); font-family: var(--font-display); font-weight: 700; font-size: 17px;
        }
        .adm-side-group { padding: 4px 12px; }
        .adm-side-group-title { padding: 16px 10px 6px; font-size: 11px; color: var(--text-3); letter-spacing: .02em; }
        .adm-side-item {
          display: flex; align-items: center; gap: 12px;
          padding: 9px 12px; margin: 1px 0; border-radius: 3px;
          color: var(--text); text-decoration: none; font-size: 14px; font-weight: 400;
          cursor: pointer; border: none; background: transparent; width: 100%; text-align: start;
          font-family: inherit; transition: background .15s, color .15s;
        }
        .adm-side-item:hover { background: var(--surface-2); }
        .adm-side-item { position: relative; isolation: isolate; }
        .adm-side-item.active { font-weight: 600; }
        .adm-side-pill { position: absolute; inset: 0; background: var(--tint); border-radius: 3px; z-index: -1; }
        .adm-side-icon { display: flex; color: var(--text-2); }
        .adm-side-item.active .adm-side-icon { color: var(--text); }
        .adm-side-badge { margin-inline-start: auto; background: var(--ink); color: var(--on-ink); font-size: 10px; font-weight: 600; padding: 2px 7px; border-radius: 999px; }
        .adm-side-footer { margin-top: auto; padding: 12px; border-top: 1px solid var(--line); }

        .adm-main { flex: 1; min-width: 0; display: flex; flex-direction: column; overflow-x: hidden; }
        .adm-top {
          position: sticky; top: 0; z-index: 250;
          background: var(--glass); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
          border-bottom: 1px solid var(--line);
          height: 58px; display: flex; align-items: center; padding: 0 28px; gap: 14px;
        }
        .adm-top-title { font-size: 14px; color: var(--text-3); }
        .adm-top-title b { color: var(--text); font-weight: 600; }
        .adm-top-spacer { flex: 1; }
        .adm-top-icon {
          width: 36px; height: 36px; border-radius: 3px; background: var(--surface); border: 1px solid var(--line);
          display: flex; align-items: center; justify-content: center; color: var(--text); cursor: pointer; transition: border-color .15s;
        }
        .adm-top-icon:hover { border-color: var(--line-strong); }
        .adm-burger { display: none; }
        .adm-content { flex: 1; padding: 32px clamp(16px, 3vw, 40px) 64px; max-width: 1320px; width: 100%; margin: 0 auto; }
        .adm-page { animation: tabIn .3s var(--ease) both; }
        @keyframes tabIn { from{opacity:0;transform:translateY(6px)} to{opacity:1;transform:none} }
        .adm-side-backdrop { display: none; }

        @media(max-width:1024px){
          .adm-side { position: fixed; top: 0; right: 0; transform: translateX(100%); box-shadow: var(--shadow-lg); }
          [dir="ltr"] .adm-side { right: auto; left: 0; transform: translateX(-100%); }
          .adm-side.open { transform: translateX(0) !important; }
          .adm-side-backdrop.open { display: block; position: fixed; inset: 0; background: var(--overlay); z-index: 290; animation: tabIn .2s ease; }
          .adm-burger { display: flex; }
        }
        @media(max-width:768px){
          .adm-content { padding: 20px 14px 96px !important; }
          .adm-top { padding: 0 14px !important; }
        }
      `}</style>
      <style>{ADMIN_UI_CSS}</style>

      <div className="adm-shell">
        <div className={`adm-side-backdrop ${sidebarOpen ? "open" : ""}`} onClick={() => setSidebarOpen(false)} />
        <aside className={`adm-side ${sidebarOpen ? "open" : ""}`}>
          <Link to="/admin-dashboard" className="adm-side-logo" onClick={() => setSidebarOpen(false)}>
            <div className="adm-side-logo-mark">ك</div>
            <div>
              <div style={{ fontWeight: 600, fontSize: 15, color: "var(--text)" }}>كشخة</div>
              <div style={{ fontSize: 11, color: "var(--text-3)" }}>لوحة التحكم</div>
            </div>
          </Link>

          <div className="adm-side-group">
            <div className="adm-side-group-title">الإدارة</div>
            {ADMIN_TABS.map(t => {
              const isActive = currentInternalTab === t.key;
              return (
                <button key={t.key}
                  className={`adm-side-item ${isActive ? "active" : ""}`}
                  onClick={() => goToTab(t.key)}>
                  {isActive && <motion.span layoutId="adm-side-pill" className="adm-side-pill" transition={{ type: "spring", stiffness: 420, damping: 38 }} />}
                  <span className="adm-side-icon"><t.Icon /></span>
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="adm-side-group">
            <div className="adm-side-group-title">إجراءات سريعة</div>
            {QUICK_LINKS.map((q) => {
              const isActive = location.pathname === q.to;
              const badge = q.badgeKey ? badges[q.badgeKey] || 0 : 0;
              return (
                <Link key={q.to} to={q.to}
                  className={`adm-side-item ${isActive ? "active" : ""}`}
                  onClick={() => setSidebarOpen(false)}>
                  {isActive && <motion.span layoutId="adm-side-pill" className="adm-side-pill" transition={{ type: "spring", stiffness: 420, damping: 38 }} />}
                  <span className="adm-side-icon"><q.Icon /></span>
                  <span>{q.label}</span>
                  {badge > 0 && <span className="adm-side-badge">{badge}</span>}
                </Link>
              );
            })}
          </div>

          <div className="adm-side-footer">
            <Link to="/home" className="adm-side-item" style={{ color: "var(--text-2)" }}>
              <span className="adm-side-icon"><IconExit /></span>
              <span>العودة للمتجر</span>
            </Link>
            <button
              type="button"
              className="adm-side-item"
              style={{ color: "var(--bad)" }}
              onClick={() => {
                ["token", "isAdmin", "user"].forEach((k) => localStorage.removeItem(k));
                navigate("/home", { replace: true });
              }}
            >
              <span className="adm-side-icon" style={{ color: "inherit" }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" /></svg>
              </span>
              <span>تسجيل الخروج</span>
            </button>
          </div>
        </aside>

        <div className="adm-main">
          <header className="adm-top">
            <button className="adm-top-icon adm-burger" onClick={() => setSidebarOpen(true)} aria-label="القائمة">
              <IconMenu />
            </button>
            <div className="adm-top-title">لوحة التحكم <span style={{ margin: "0 6px" }}>/</span> <b>{headerTitle}</b></div>
            <div className="adm-top-spacer" />
            <AdminNotificationBell />
          </header>

          <main className="adm-content">
            {(() => {
              const head = title ? [title, desc] : TAB_HEAD[currentInternalTab];
              return head ? <PageHead title={head[0]} desc={head[1]} actions={actions} /> : null;
            })()}
            <div key={`${location.pathname}${location.search}`} className="adm-page">{children}</div>
          </main>
        </div>
      </div>
    </div>
  );
}
