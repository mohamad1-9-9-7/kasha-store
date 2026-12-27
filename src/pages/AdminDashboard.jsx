import React, { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import AdminLayout from "../components/AdminLayout";
import { useCategories } from "../hooks/useCategories";
import { useProducts } from "../hooks/useProducts";
import { useSettings, saveSettings } from "../hooks/useSettings";
import { apiFetch, fetchAllOrders } from "../api";
import SetupWizard, { isWizardDone } from "../components/SetupWizard";
import HomeTab from "./admin/HomeTab";
import CategoriesTab from "./admin/CategoriesTab";
import ProductsTab from "./admin/ProductsTab";
import SettingsTab from "./admin/SettingsTab";
import RatingsModeration from "./admin/RatingsModeration";
import AbandonedCarts from "./admin/AbandonedCarts";

/* لوحة التحكم — هذا الملف يدير التبويب والبيانات المشتركة فقط.
   كل تبويب في ملف مستقل داخل ./admin */
export default function AdminDashboard() {
  const navigate = useNavigate();
  const location = useLocation();

  // Tab state syncs with ?tab= URL param so the shared sidebar can switch it
  const urlTab = new URLSearchParams(location.search).get("tab") || "home";
  const [tab, setTabState] = useState(urlTab);
  const setTab = (k) => {
    setTabState(k);
    navigate(`/admin-dashboard?tab=${k}`, { replace: true });
  };
  useEffect(() => { setTabState(urlTab); }, [urlTab]);
  useEffect(() => {
    const handler = (e) => setTabState(e.detail);
    window.addEventListener("admin-tab-change", handler);
    return () => window.removeEventListener("admin-tab-change", handler);
  }, []);

  /* بيانات */
  const { categories, refresh: refreshCategories } = useCategories();
  const { products, refresh: refreshProducts }     = useProducts();
  const [orders,     setOrders]     = useState([]);

  /* معالج الإعداد الأولي */
  const [showWizard, setShowWizard] = useState(false);

  /* الإعدادات */
  const { settings: firestoreSettings } = useSettings();
  const [settings, setSettings] = useState(firestoreSettings);
  const [settingsSaved, setSettingsSaved] = useState(false);

  // مزامنة الإعدادات من السيرفر — السيرفر هو المصدر الوحيد
  useEffect(() => { setSettings(firestoreSettings); }, [firestoreSettings]);

  // عرض معالج الإعداد أول مرة
  useEffect(() => {
    if (!isWizardDone() && firestoreSettings && !firestoreSettings.storeName) {
      setShowWizard(true);
    }
  }, [firestoreSettings]);

  useEffect(() => {
    if (localStorage.getItem("isAdmin") !== "true") { navigate("/user-login"); return; }
    fetchAllOrders().then(setOrders).catch(() => {});
  }, []);

  /* ── إعدادات: حفظ ── */
  const handleSaveSettings = async () => {
    setAutoSaveState("saving");
    try { await saveSettings(settings); setAutoSaveState("saved"); setSettingsSaved(true); setTimeout(() => { setSettingsSaved(false); setAutoSaveState("idle"); }, 2500); }
    catch { setAutoSaveState("error"); }
  };

  /* ── Auto-save للإعدادات (debounced) ── */
  const [autoSaveState, setAutoSaveState] = useState("idle"); // idle | dirty | saving | saved | error
  const [firstLoadDone, setFirstLoadDone] = useState(false);
  useEffect(() => {
    // نتجاهل أول تحميل قادم من السيرفر
    if (!firstLoadDone) { if (firestoreSettings) setFirstLoadDone(true); return; }
    if (tab !== "settings") return;
    setAutoSaveState("dirty");
    const id = setTimeout(async () => {
      setAutoSaveState("saving");
      try { await saveSettings(settings); setAutoSaveState("saved"); setTimeout(() => setAutoSaveState("idle"), 2000); }
      catch { setAutoSaveState("error"); }
    }, 1200);
    return () => clearTimeout(id);
  }, [settings, tab]);

  return (
    <AdminLayout activeTab={tab}>
      <style>{`
        @keyframes shimmer { 0%{background-position:200% center} 100%{background-position:-200% center} }
        @keyframes fadeUp  { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:translateY(0)} }
        @keyframes slideIn { from{opacity:0;transform:translateX(20px)} to{opacity:1;transform:translateX(0)} }
        @keyframes tabIn   { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:translateY(0)} }
        .prod-row { transition: background .15s; }
        .prod-row:hover { background: var(--bg)!important; }
        .icon-btn { transition: transform .15s, opacity .15s; cursor: pointer; border: none; }
        .icon-btn:hover { transform: scale(1.1); opacity: .85; }
        .modal-overlay { position:fixed; inset:0; background: var(--overlay); backdrop-filter:blur(4px); z-index:800; display:flex; align-items:center; justify-content:center; padding:20px; }
        .modal-box { background: var(--surface); border-radius: var(--radius-lg); padding:28px; width:100%; max-width:600px; max-height:90vh; overflow-y:auto; box-shadow: var(--shadow-lg); animation:fadeUp .3s ease both; }

        @media(max-width:900px){
          .admin-stats { grid-template-columns: repeat(3,1fr) !important; }
          .admin-2col  { grid-template-columns: 1fr !important; }
        }
        @media(max-width:768px){
          .admin-stats { grid-template-columns: repeat(2,1fr) !important; }
          .prod-table-wrap { overflow-x: auto !important; }
          .prod-hide-mobile { display: none !important; }
        }
      `}</style>

      <div key={tab}>

        {tab === "home" && <HomeTab orders={orders} products={products} categories={categories} settings={settings} setTab={setTab} />}
        {tab === "cats" && <CategoriesTab categories={categories} refreshCategories={refreshCategories} />}
        {tab === "products" && <ProductsTab products={products} categories={categories} refreshProducts={refreshProducts} />}
        {tab === "ratings" && <RatingsModeration products={products} />}
        {tab === "abandoned" && <AbandonedCarts settings={settings} />}
        {tab === "settings" && (
          <SettingsTab
            settings={settings} setSettings={setSettings}
            autoSaveState={autoSaveState} handleSaveSettings={handleSaveSettings}
            setShowWizard={setShowWizard}
            products={products} categories={categories}
            refreshProducts={refreshProducts} refreshCategories={refreshCategories}
          />
        )}
      </div>

      {/* ════════ معالج الإعداد الأولي ════════ */}
      {showWizard && (
        <SetupWizard
          initialSettings={settings || {}}
          onClose={() => setShowWizard(false)}
          onSave={async (data) => {
            const merged = { ...settings, ...data };
            setSettings(merged);
            try { await saveSettings(merged); } catch {}
          }}
        />
      )}
    </AdminLayout>
  );
}
