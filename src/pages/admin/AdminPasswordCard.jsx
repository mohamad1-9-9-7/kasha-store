import React, { useState } from "react";
import { apiFetch } from "../../api";
import { shadow, r, inputBase, btnPrimary, focusIn, focusOut, fmt } from "../../Theme";
import { CARD, lbl } from "./shared";

/* ════════════════════ تغيير كلمة سر الأدمن ════════════════════ */
export default function AdminPasswordCard() {
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

  const submit = async () => {
    if (!form.current || !form.next) return alert("عبّي الحقول");
    if (form.next.length < 8) return alert("الكلمة الجديدة لازم 8 خانات على الأقل");
    if (form.next !== form.confirm) return alert("التأكيد مش مطابق");
    if (form.current === form.next) return alert("الكلمة الجديدة لازم تكون مختلفة عن القديمة");
    if (busy) return;
    setBusy(true);
    try {
      await apiFetch("/api/auth/change-password", {
        method: "PUT",
        body: { currentPassword: form.current, newPassword: form.next },
      });
      alert("تم تغيير كلمة السر — رح تتسجّل خروج. سجّل دخول بالكلمة الجديدة.");
      // Force re-login with the new password — old JWT remains valid until
      // 7-day expiry but clearing the local session is what UX expects.
      localStorage.removeItem("token");
      localStorage.removeItem("isAdmin");
      window.location.href = "/user-login";
    } catch (e) {
      alert("" + (e.message || "فشل التغيير"));
      setBusy(false);
    }
  };

  const field = (key, placeholder) => (
    <input
      type={show ? "text" : "password"}
      value={form[key]}
      onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
      placeholder={placeholder}
      autoComplete="new-password"
      style={inputBase}
      onFocus={focusIn}
      onBlur={focusOut}
    />
  );

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div>
        <label style={lbl}>كلمة السر الحالية</label>
        {field("current", "أدخل كلمة السر الحالية")}
      </div>
      <div>
        <label style={lbl}>كلمة السر الجديدة (8 خانات على الأقل)</label>
        {field("next", "كلمة سر جديدة")}
      </div>
      <div>
        <label style={lbl}>تأكيد كلمة السر الجديدة</label>
        {field("confirm", "أعد كتابة كلمة السر الجديدة")}
      </div>

      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--text-2)", cursor: "pointer" }}>
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} style={{ accentColor: "var(--text)" }} />
        إظهار كلمات السر
      </label>

      <div style={{ background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: "var(--radius)", padding: "10px 14px", fontSize: 12, color: "var(--warn)", lineHeight: 1.7 }}>بعد التغيير: الكلمة القديمة بـ <code>.env</code> رح تبطل تشتغل، والكلمة الجديدة رح تنحفظ بقاعدة البيانات.
      </div>

      <button
        onClick={submit}
        disabled={busy}
        style={{ ...btnPrimary, padding: "12px 24px", opacity: busy ? 0.6 : 1, cursor: busy ? "wait" : "pointer" }}
      >
        {busy ? "جاري التغيير..." : "غيّر كلمة السر"}
      </button>
    </div>
  );
}
