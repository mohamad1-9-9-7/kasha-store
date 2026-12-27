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

/* ════════════════════ إدارة الكوبونات (داخل الإعدادات) ════════════════════ */
const emptyCouponForm = { code: "", type: "percent", value: "", minOrder: "", maxUses: "", expiry: "" };

function CouponsManager() {
  const { coupons, loading, refresh } = useCoupons();
  const [form, setForm]       = useState(emptyCouponForm);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving]   = useState(false);
  const [showForm, setShowForm] = useState(false);

  const setF = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async () => {
    if (!form.code.trim() || !form.value) return alert("يرجى تعبئة الرمز والقيمة");
    const code = form.code.trim().toUpperCase();
    const dup = coupons.find((c) => c.code === code && c.code !== editing);
    if (dup) return alert("هذا الرمز موجود مسبقاً");

    try {
      setSaving(true);
      if (editing) {
        await saveCoupon({
          ...coupons.find((c) => c.code === editing),
          code, type: form.type, value: Number(form.value),
          minOrder: Number(form.minOrder) || 0,
          maxUses: Number(form.maxUses) || 999,
          expiry: form.expiry || null,
        });
      } else {
        await saveCoupon({
          code, type: form.type, value: Number(form.value),
          minOrder: Number(form.minOrder) || 0,
          maxUses: Number(form.maxUses) || 999,
          uses: 0, expiry: form.expiry || null,
          active: true, createdAt: new Date().toISOString(),
        });
      }
      setForm(emptyCouponForm);
      setEditing(null);
      setShowForm(false);
      await refresh();
    } catch (e) {
      alert("❌ فشل الحفظ: " + (e.message || ""));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (code) => {
    const c = coupons.find((x) => x.code === code);
    if (!c) return;
    try { await updateCoupon(code, { active: !c.active }); await refresh(); }
    catch { alert("❌ فشل التحديث"); }
  };

  const remove = async (code) => {
    if (!window.confirm(`حذف كوبون ${code}؟`)) return;
    try { await deleteCoupon(code); await refresh(); }
    catch { alert("❌ فشل الحذف"); }
  };

  const startEdit = (c) => {
    setEditing(c.code);
    setForm({
      code: c.code, type: c.type, value: String(c.value),
      minOrder: String(c.minOrder || ""), maxUses: String(c.maxUses || ""),
      expiry: c.expiry || "",
    });
    setShowForm(true);
  };

  const cancelEdit = () => { setEditing(null); setForm(emptyCouponForm); setShowForm(false); };

  const isExpired   = (c) => c.expiry && new Date(c.expiry) < new Date();
  const isExhausted = (c) => c.uses >= c.maxUses;

  return (
    <div style={{ display: "grid", gap: 14 }}>
      {/* Add / Edit toggle button (only when form is closed) */}
      {!showForm && (
        <button
          onClick={() => { setShowForm(true); setEditing(null); setForm(emptyCouponForm); }}
          style={{
            background: "linear-gradient(135deg,#6366F1,#8B5CF6)", color: "#fff",
            border: "none", borderRadius: 10, padding: "10px 16px",
            fontWeight: 700, fontSize: 13, cursor: "pointer",
            fontFamily: "'Tajawal',sans-serif",
            boxShadow: "0 4px 12px rgba(99,102,241,.25)",
            display: "inline-flex", alignItems: "center", gap: 8, alignSelf: "flex-start",
          }}
        >➕ إنشاء كوبون جديد</button>
      )}

      {/* Form */}
      {showForm && (
        <div style={{ background: "#FAFBFC", border: "1px solid #EEF0F4", borderRadius: 12, padding: 16 }}>
          <div style={{ fontWeight: 700, fontSize: 14, color: "#0F172A", marginBottom: 12 }}>
            {editing ? `تعديل كوبون: ${editing}` : "كوبون جديد"}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(180px,1fr))", gap: 12 }}>
            <div>
              <label style={lbl}>رمز الكوبون</label>
              <input value={form.code} onChange={setF("code")} placeholder="SAVE20"
                style={{ ...inputBase, textTransform: "uppercase", fontFamily: "monospace" }}
                onFocus={focusIn} onBlur={focusOut} />
            </div>
            <div>
              <label style={lbl}>نوع الخصم</label>
              <select value={form.type} onChange={setF("type")}
                style={{ ...inputBase, cursor: "pointer" }}
                onFocus={focusIn} onBlur={focusOut}>
                <option value="percent">نسبة مئوية (%)</option>
                <option value="fixed">مبلغ ثابت (AED)</option>
              </select>
            </div>
            <div>
              <label style={lbl}>{form.type === "percent" ? "النسبة (%)" : "المبلغ (AED)"}</label>
              <input type="number" value={form.value} onChange={setF("value")}
                placeholder={form.type === "percent" ? "20" : "50"}
                min="1" max={form.type === "percent" ? "100" : undefined}
                style={inputBase} onFocus={focusIn} onBlur={focusOut} />
            </div>
            <div>
              <label style={lbl}>الحد الأدنى للطلب</label>
              <input type="number" value={form.minOrder} onChange={setF("minOrder")}
                placeholder="0 = بدون حد" min="0"
                style={inputBase} onFocus={focusIn} onBlur={focusOut} />
            </div>
            <div>
              <label style={lbl}>الحد الأقصى للاستخدام</label>
              <input type="number" value={form.maxUses} onChange={setF("maxUses")}
                placeholder="فارغ = غير محدود" min="1"
                style={inputBase} onFocus={focusIn} onBlur={focusOut} />
            </div>
            <div>
              <label style={lbl}>تاريخ الانتهاء</label>
              <input type="date" value={form.expiry} onChange={setF("expiry")}
                style={inputBase} onFocus={focusIn} onBlur={focusOut} />
            </div>
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
            <button onClick={save} disabled={saving}
              style={{ ...btnPrimary, padding: "10px 18px", fontSize: 13, opacity: saving ? 0.6 : 1, cursor: saving ? "not-allowed" : "pointer" }}>
              {saving ? "جاري الحفظ..." : (editing ? "💾 حفظ التعديل" : "✅ إنشاء")}
            </button>
            <button onClick={cancelEdit}
              style={{ background: "#fff", color: "#64748B", border: "1px solid #E2E8F0", borderRadius: 10, padding: "10px 16px", fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: "'Tajawal',sans-serif" }}>
              إلغاء
            </button>
          </div>
        </div>
      )}

      {/* List */}
      <div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: "#0F172A" }}>
            الكوبونات الحالية
            <span style={{ marginInlineStart: 8, color: "#94A3B8", fontWeight: 600 }}>({coupons.length})</span>
          </span>
        </div>

        {loading ? (
          <div style={{ textAlign: "center", padding: 20, color: "#94A3B8", fontSize: 13 }}>جاري التحميل...</div>
        ) : coupons.length === 0 ? (
          <div style={{
            textAlign: "center", padding: 28, color: "#94A3B8",
            background: "#FAFBFC", borderRadius: 10, border: "1px dashed #EEF0F4", fontSize: 13,
          }}>
            🎟️ لا توجد كوبونات بعد. أنشئ أول كوبون من الزر بالأعلى.
          </div>
        ) : (
          <div style={{ display: "grid", gap: 6 }}>
            {coupons.map((c) => {
              const expired   = isExpired(c);
              const exhausted = isExhausted(c);
              const status    = !c.active ? "غير نشط" : expired ? "منتهي" : exhausted ? "استُنفذ" : "نشط";
              const statusCol = !c.active ? "#94A3B8" : expired ? "#EF4444" : exhausted ? "#F59E0B" : "#10B981";
              const statusBg  = !c.active ? "#F1F5F9" : expired ? "#FEF2F2" : exhausted ? "#FFFBEB" : "#ECFDF5";
              const dim = !c.active || expired || exhausted;
              return (
                <div key={c.code} style={{
                  border: "1px solid #EEF0F4", borderRadius: 10,
                  padding: "10px 12px",
                  display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap",
                  background: dim ? "#FAFBFC" : "#fff", opacity: dim ? 0.85 : 1,
                }}>
                  <div style={{
                    background: "#EEF2FF", color: "#6366F1",
                    borderRadius: 7, padding: "5px 10px",
                    fontWeight: 800, fontSize: 13, letterSpacing: 0.5,
                    fontFamily: "monospace",
                  }}>{c.code}</div>
                  <div style={{ flex: 1, minWidth: 140 }}>
                    <div style={{ fontWeight: 700, fontSize: 13, color: "#0F172A" }}>
                      {c.type === "percent" ? `${c.value}%` : `${fmt(c.value)}`} خصم
                      {c.minOrder > 0 && <span style={{ color: "#94A3B8", fontWeight: 500, fontSize: 11, marginInlineStart: 8 }}>• حد أدنى {fmt(c.minOrder)}</span>}
                    </div>
                    <div style={{ fontSize: 11, color: "#94A3B8", marginTop: 2 }}>
                      الاستخدام: {c.uses || 0}/{c.maxUses >= 999 ? "∞" : c.maxUses}
                      {c.expiry && <span style={{ marginInlineStart: 8 }}>• ينتهي {new Date(c.expiry).toLocaleDateString("ar-EG")}</span>}
                    </div>
                  </div>
                  <span style={{
                    background: statusBg, color: statusCol, borderRadius: 6,
                    padding: "2px 9px", fontSize: 11, fontWeight: 700,
                  }}>{status}</span>
                  <div style={{ display: "flex", gap: 4 }}>
                    <button onClick={() => toggleActive(c.code)} title={c.active ? "تعطيل" : "تفعيل"}
                      style={miniBtn(c.active ? "#FFFBEB" : "#ECFDF5", c.active ? "#B45309" : "#059669")}>
                      {c.active ? "⏸" : "▶"}
                    </button>
                    <button onClick={() => startEdit(c)} title="تعديل" style={miniBtn("#EEF2FF", "#6366F1")}>✏️</button>
                    <button onClick={() => remove(c.code)} title="حذف" style={miniBtn("#FEF2F2", "#EF4444")}>🗑</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

const miniBtn = (bg, color) => ({
  width: 28, height: 28, borderRadius: 7,
  background: bg, color, border: "none",
  display: "inline-flex", alignItems: "center", justifyContent: "center",
  cursor: "pointer", fontSize: 12, fontFamily: "'Tajawal',sans-serif",
});
