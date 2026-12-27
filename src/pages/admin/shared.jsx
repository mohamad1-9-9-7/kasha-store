import React from "react";
import { shadow } from "../../Theme";
import { uploadToCloudinary, isConfigured } from "../../utils/cloudinary";

/* ── رفع صورة إلى Cloudinary ── */
export async function handleImageUpload(file, setUploading) {
  if (!isConfigured()) {
    alert("Cloudinary غير مُعدّ — تحقّق من متغيرات VITE_CLOUDINARY_*");
    return null;
  }
  try {
    setUploading(true);
    const url = await uploadToCloudinary(file);
    return url;
  } catch {
    alert("فشل رفع الصورة");
    return null;
  } finally {
    setUploading(false);
  }
}

/* ── أنماط ثابتة ── */
export const lbl   = { display: "block", marginBottom: 6, fontWeight: 500, fontSize: 13, color: "var(--text-2)" };
export const CARD  = { background: "var(--surface)", borderRadius: 3, border: "1px solid var(--line)", padding: "22px" };
export const STATUSES = { NEW: { label: "جديد", col: "var(--text)", bg: "var(--surface-2)", tone: "ink" }, PROCESSING: { label: "قيد المعالجة", col: "var(--pro)", bg: "var(--pro-bg)", tone: "pro" }, SHIPPED: { label: "تم الشحن", col: "var(--warn)", bg: "var(--warn-bg)", tone: "warn" }, DELIVERED: { label: "تم التسليم", col: "var(--ok)", bg: "var(--ok-bg)", tone: "ok" }, CANCELED: { label: "ملغي", col: "var(--bad)", bg: "var(--bad-bg)", tone: "bad" } };

/* ── بطاقة قابلة للطي للإعدادات المتقدمة ── */
export function AdvCard({ title, Icon: IconComp, subtitle, open, onToggle, danger, children }) {
  return (
    <div style={{
      background: "var(--surface)", borderRadius: "var(--radius-lg)",
      border: danger ? "1px solid var(--bad)" : "1px solid var(--line)", overflow: "hidden",
    }}>
      <button onClick={onToggle} style={{
        display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%",
        background: "transparent", border: "none", padding: "20px 24px", cursor: "pointer",
        fontFamily: "var(--font-body)", textAlign: "inherit",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flex: 1 }}>
          {IconComp && <span style={{ display: "flex", color: danger ? "var(--bad)" : "var(--text)" }}><IconComp size={20} /></span>}
          <div>
            <h3 style={{ margin: 0, fontWeight: 600, fontSize: 16, color: danger ? "var(--bad)" : "var(--text)" }}>{title}</h3>
            {subtitle && <div style={{ fontSize: 12, color: "var(--text-2)", marginTop: 3 }}>{subtitle}</div>}
          </div>
        </div>
        <span style={{
          display: "inline-flex", alignItems: "center", gap: 8,
          fontSize: 12, color: "var(--text-2)", fontWeight: 700,
        }}>
          {!open && <span style={{ background: "var(--tint)", color: "var(--text)", borderRadius: 999, padding: "3px 10px", fontSize: 11 }}>اضغط للفتح</span>}
          <span style={{ fontSize: 16, transform: open ? "rotate(180deg)" : "none", transition: "transform .2s" }}>▾</span>
        </span>
      </button>
      {open && <div style={{ padding: "0 24px 24px" }}>{children}</div>}
    </div>
  );
}

