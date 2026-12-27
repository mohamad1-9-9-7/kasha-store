import React, { useEffect, useState } from "react";
import { apiFetch } from "../../api";
import { shadow, r, inputBase, btnPrimary, focusIn, focusOut, fmt } from "../../Theme";
import { CARD, lbl } from "./shared";

/* ════════════════════ النسخ الاحتياطي ════════════════════ */
export default function BackupCard() {
  const [stats, setStats] = useState(null);
  const [busy, setBusy] = useState(false);
  const [lastBackup, setLastBackup] = useState(() => localStorage.getItem("lastBackupAt") || "");

  useEffect(() => {
    apiFetch("/api/backup/stats").then(setStats).catch(() => {});
  }, []);

  const runBackup = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { API_URL, getToken } = await import( "../../api");
      const res = await fetch(`${API_URL}/api/backup`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (!res.ok) throw new Error(`فشل: ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `kashkha-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      const now = new Date().toISOString();
      localStorage.setItem("lastBackupAt", now);
      setLastBackup(now);
      alert("تم تحميل النسخة الاحتياطية بنجاح");
    } catch (e) {
      alert("فشل: " + (e.message || ""));
    } finally {
      setBusy(false);
    }
  };

  const fmtDate = (iso) => {
    if (!iso) return "—";
    try { return new Date(iso).toLocaleString("ar-AE", { dateStyle: "medium", timeStyle: "short" }); } catch { return iso; }
  };

  return (
    <div style={{ background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "1px solid #BFDBFE", padding: "24px" }}>
      <h3 style={{ fontWeight: 600, fontSize: 17, color: "var(--text)", marginBottom: 6 }}>النسخ الاحتياطي (يدوي)</h3>
      <p style={{ fontSize: 13, color: "var(--text-2)", marginBottom: 16 }}>
        حمّل ملف JSON يحوي كل بيانات المتجر (المنتجات، الطلبات، العملاء، الأقسام، الكوبونات، الإعدادات). اضغط الزر كلما بدك نسخة جديدة.
      </p>

      {stats && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(120px,1fr))", gap: 10, marginBottom: 18 }}>
          {[
            { k: "products", label: "منتجات" },
            { k: "categories", label: "أقسام" },
            { k: "orders", label: "طلبات" },
            { k: "users", label: "عملاء" },
            { k: "coupons", label: "كوبونات" },
            { k: "ratings", label: "تقييمات" },
            { k: "abandoned_carts", label: "سلات مهجورة" },
          ].map((x) => (
            <div key={x.k} style={{ background: "var(--bg)", border: "1px solid var(--line)", borderRadius: "var(--radius)", padding: "12px 14px", textAlign: "center" }}>
              <div style={{ fontWeight: 700, fontSize: 20, color: "var(--text)" }}>{stats[x.k] ?? 0}</div>
              <div style={{ fontSize: 11, color: "var(--text-3)", marginTop: 4 }}>{x.label}</div>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <button onClick={runBackup} disabled={busy}
          style={{ background: "var(--ink)", color: "var(--on-ink)", border: "none", borderRadius: "var(--radius)", padding: "13px 26px", fontWeight: 700, fontSize: 15, cursor: busy ? "wait" : "pointer", boxShadow: "none", fontFamily: "var(--font-body)" }}>
          {busy ? "جاري التحميل..." : "⬇️ تحميل نسخة احتياطية الآن"}
        </button>
        <div style={{ fontSize: 12, color: "var(--text-2)" }}>
          آخر نسخة من هذا المتصفح: <b style={{ color: "var(--text-2)" }}>{fmtDate(lastBackup)}</b>
        </div>
      </div>

      <div style={{ marginTop: 16, padding: "12px 14px", background: "var(--warn-bg)", borderRadius: "var(--radius)", border: "1px solid var(--warn)", fontSize: 12, color: "var(--warn)", lineHeight: 1.7 }}><b>نصيحة:</b> احفظ الملف على جوجل درايف أو خارجياً. كلمات سر المستخدمين محذوفة من الملف للأمان.
      </div>
    </div>
  );
}
