import React, { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { inputBase, focusIn, focusOut, fmt } from "../Theme";
import { useToast } from "../context/ToastContext";
import { useCoupons, saveCoupon, updateCoupon, deleteCoupon } from "../hooks/useCoupons";
import AdminLayout from "../components/AdminLayout";

const lbl = { display: "block", marginBottom: 6, fontWeight: 700, fontSize: 14, color: "var(--text-2)" };
const CARD = { background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", boxShadow: "none", padding: "24px" };

const emptyForm = { code: "", type: "percent", value: "", minOrder: "", maxUses: "", expiry: "" };

export default function CouponsPage() {
  const navigate = useNavigate();
  const toast    = useToast();
  const { coupons, loading, refresh } = useCoupons();
  const [form, setForm]       = useState(emptyForm);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving]   = useState(false);

  useEffect(() => {
    if (localStorage.getItem("isAdmin") !== "true") navigate("/user-login");
  }, []);

  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));

  const save = async () => {
    if (!form.code.trim() || !form.value) return toast("يرجى تعبئة الرمز والقيمة", "error");
    const code = form.code.trim().toUpperCase();
    const existing = coupons.find(c => c.code === code && c.code !== editing);
    if (existing) return toast("هذا الرمز موجود مسبقاً", "error");
    if (form.type === "percent" && !(Number(form.value) > 0 && Number(form.value) <= 100)) {
      return toast("نسبة الخصم لازم تكون بين 1 و 100", "error");
    }

    try {
      setSaving(true);
      if (editing) {
        await saveCoupon({ ...coupons.find(c => c.code === editing), code, type: form.type, value: Number(form.value), minOrder: Number(form.minOrder) || 0, maxUses: Number(form.maxUses) || 0, expiry: form.expiry || null });
      } else {
        await saveCoupon({ code, type: form.type, value: Number(form.value), minOrder: Number(form.minOrder) || 0, maxUses: Number(form.maxUses) || 0, uses: 0, expiry: form.expiry || null, active: true, createdAt: new Date().toISOString() });
      }
      setForm(emptyForm);
      setEditing(null);
      await refresh();
      toast(editing ? "تم تحديث الكوبون" : "تم إنشاء الكوبون", "success");
    } catch (e) {
      toast("فشل الحفظ: " + (e.message || ""), "error");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (code) => {
    const c = coupons.find(x => x.code === code);
    if (!c) return;
    try {
      await updateCoupon(code, { active: !c.active });
      await refresh();
    } catch (e) {
      toast("فشل التحديث", "error");
    }
  };

  const remove = async (code) => {
    if (!window.confirm(`حذف كوبون ${code}؟`)) return;
    try {
      await deleteCoupon(code);
      await refresh();
      toast("تم الحذف", "success");
    } catch (e) {
      toast("فشل الحذف", "error");
    }
  };

  const startEdit = (c) => {
    setEditing(c.code);
    setForm({ code: c.code, type: c.type, value: String(c.value), minOrder: String(c.minOrder || ""), maxUses: String(c.maxUses || ""), expiry: c.expiry || "" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const isExpired = (c) => c.expiry && new Date(c.expiry) < new Date();
  // maxUses 0 (or blank) means unlimited, the same rule the server uses.
  const isExhausted = (c) => c.maxUses > 0 && c.uses >= c.maxUses;

  return (
    <AdminLayout title="الكوبونات" desc="أكواد خصم للزباين: نسبة أو مبلغ ثابت، مع حد استخدام وتاريخ انتهاء.">
      <style>{`@keyframes fadeUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}`}</style>

      <div style={{ animation: "fadeUp .4s ease both", display: "grid", gap: 24 }}>

        {/* فورم الإنشاء */}
        <div style={CARD}>
          <h2 style={{ fontSize: 17, fontWeight: 700, color: "var(--text)", marginBottom: 20 }}>
            {editing ? `تعديل كوبون: ${editing}` : "إنشاء كوبون جديد"}
          </h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(200px,1fr))", gap: 14 }}>
            <div>
              <label style={lbl}>رمز الكوبون</label>
              <input value={form.code} onChange={set("code")} placeholder="مثال: SAVE20" style={{ ...inputBase, textTransform: "uppercase" }} onFocus={focusIn} onBlur={focusOut} />
            </div>
            <div>
              <label style={lbl}>نوع الخصم</label>
              <select value={form.type} onChange={set("type")} style={{ ...inputBase, cursor: "pointer" }} onFocus={focusIn} onBlur={focusOut}>
                <option value="percent">نسبة مئوية (%)</option>
                <option value="fixed">مبلغ ثابت (درهم)</option>
              </select>
            </div>
            <div>
              <label style={lbl}>{form.type === "percent" ? "نسبة الخصم (%)" : "مبلغ الخصم (درهم)"}</label>
              <input type="number" value={form.value} onChange={set("value")} placeholder={form.type === "percent" ? "20" : "50"} min="1" max={form.type === "percent" ? "100" : undefined} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
            </div>
            <div>
              <label style={lbl}>الحد الأدنى للطلب (درهم)</label>
              <input type="number" value={form.minOrder} onChange={set("minOrder")} placeholder="0 = بدون حد" min="0" style={inputBase} onFocus={focusIn} onBlur={focusOut} />
            </div>
            <div>
              <label style={lbl}>الحد الأقصى للاستخدام</label>
              <input type="number" value={form.maxUses} onChange={set("maxUses")} placeholder="فارغ = غير محدود" min="1" style={inputBase} onFocus={focusIn} onBlur={focusOut} />
            </div>
            <div>
              <label style={lbl}>تاريخ الانتهاء</label>
              <input type="date" value={form.expiry} onChange={set("expiry")} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
            </div>
          </div>
          <div style={{ display: "flex", gap: 12, marginTop: 16 }}>
            <button onClick={save} disabled={saving} style={{ flex: 1, padding: "13px", background: "var(--ink)", color: "var(--on-ink)", border: "none", borderRadius: "var(--radius-lg)", fontWeight: 600, fontSize: 15, cursor: saving ? "not-allowed" : "pointer", fontFamily: "var(--font-body)", opacity: saving ? 0.6 : 1 }}>
              {saving ? "جاري الحفظ..." : (editing ? "حفظ التعديلات" : "إنشاء الكوبون")}
            </button>
            {editing && (
              <button onClick={() => { setEditing(null); setForm(emptyForm); }} style={{ padding: "13px 20px", background: "var(--surface-2)", color: "var(--text-2)", border: "none", borderRadius: "var(--radius-lg)", fontWeight: 700, fontSize: 14, cursor: "pointer", fontFamily: "var(--font-body)" }}>
                إلغاء
              </button>
            )}
          </div>
        </div>

        {/* قائمة الكوبونات */}
        <div style={CARD}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
            <h2 style={{ fontSize: 17, fontWeight: 700, color: "var(--text)" }}>الكوبونات ({coupons.length})</h2>
          </div>
          {loading ? (
            <div style={{ textAlign: "center", padding: "40px", color: "var(--text-3)" }}>جاري التحميل...</div>
          ) : coupons.length === 0 ? (
            <div style={{ textAlign: "center", padding: "40px", color: "var(--text-3)" }}>لا توجد كوبونات بعد. أنشئ واحدًا</div>
          ) : (
            <div style={{ display: "grid", gap: 12 }}>
              {coupons.map(c => {
                const expired   = isExpired(c);
                const exhausted = isExhausted(c);
                const status    = !c.active ? "غير نشط" : expired ? "منتهي" : exhausted ? "استُنفذ" : "نشط";
                const statusCol = !c.active ? "var(--text-3)" : expired ? "var(--bad)" : exhausted ? "var(--warn)" : "var(--ok)";
                const statusBg  = !c.active ? "var(--surface-2)" : expired ? "var(--bad-bg)" : exhausted ? "var(--warn-bg)" : "var(--ok-bg)";
                return (
                  <div key={c.code} style={{ border: "1px solid var(--line)", borderRadius: "var(--radius-lg)", padding: "16px", display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", background: (!c.active || expired || exhausted) ? "var(--bg)" : "var(--surface)" }}>
                    <div style={{ background: "var(--tint)", color: "var(--text)", borderRadius: "var(--radius)", padding: "8px 14px", fontWeight: 700, fontSize: 16, letterSpacing: 1, fontFamily: "monospace" }}>{c.code}</div>
                    <div style={{ flex: 1, minWidth: 160 }}>
                      <div style={{ fontWeight: 600, fontSize: 15, color: "var(--text)" }}>
                        {c.type === "percent" ? `${c.value}% خصم` : `${fmt(c.value)} خصم`}
                        {c.minOrder > 0 && <span style={{ color: "var(--text-3)", fontWeight: 600, fontSize: 12, marginRight: 8 }}>• حد أدنى {fmt(c.minOrder)}</span>}
                      </div>
                      <div style={{ fontSize: 12, color: "var(--text-3)", marginTop: 4 }}>
                        الاستخدام: {c.uses}/{!c.maxUses || c.maxUses >= 999 ? "∞" : c.maxUses}
                        {c.expiry && <span style={{ marginRight: 8 }}>• ينتهي: {new Date(c.expiry).toLocaleDateString("ar-EG")}</span>}
                      </div>
                    </div>
                    <span style={{ background: statusBg, color: statusCol, borderRadius: 999, padding: "4px 12px", fontSize: 12, fontWeight: 700 }}>{status}</span>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button onClick={() => toggleActive(c.code)} style={{ padding: "7px 12px", background: c.active ? "var(--warn-bg)" : "var(--ok-bg)", color: c.active ? "var(--warn)" : "var(--ok)", border: "none", borderRadius: "var(--radius)", fontWeight: 700, fontSize: 12, cursor: "pointer", fontFamily: "var(--font-body)" }}>
                        {c.active ? "تعطيل" : "تفعيل"}
                      </button>
                      <button onClick={() => startEdit(c)} style={{ padding: "7px 12px", background: "var(--tint)", color: "var(--text)", border: "none", borderRadius: "var(--radius)", fontWeight: 700, fontSize: 12, cursor: "pointer", fontFamily: "var(--font-body)" }}>تعديل</button>
                      <button onClick={() => remove(c.code)} style={{ padding: "7px 12px", background: "var(--bad-bg)", color: "var(--bad)", border: "none", borderRadius: "var(--radius)", fontWeight: 700, fontSize: 12, cursor: "pointer", fontFamily: "var(--font-body)" }}>حذف</button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
