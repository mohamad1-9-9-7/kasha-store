import React, { useEffect, useState } from "react";

/**
 * مودال تأكيد للإجراءات الخطرة. العميل لازم يكتب كلمة محدّدة قبل ما يضغط تأكيد.
 */
/**
 * passwordMode: asks for the admin password instead of a typed phrase, and
 * onConfirm gets the password. `error` shows a message under the field.
 */
export default function DangerConfirm({ open, title, message, requiredText = "حذف", passwordMode = false, error, onConfirm, onCancel, busy }) {
  const [typed, setTyped] = useState("");
  useEffect(() => { if (!open) setTyped(""); }, [open]);

  if (!open) return null;

  const match = passwordMode ? typed.length > 0 : typed.trim() === requiredText;

  return (
    <div onClick={onCancel} style={{
      position: "fixed", inset: 0, background: "rgba(15,23,42,.75)", zIndex: 1100,
      display: "flex", alignItems: "center", justifyContent: "center", padding: 16,
      animation: "dcFade .18s ease",
    }}>
      <style>{`
        @keyframes dcFade{from{opacity:0}to{opacity:1}}
        @keyframes dcIn{from{opacity:0;transform:translateY(14px) scale(.96)}to{opacity:1;transform:translateY(0) scale(1)}}
        @keyframes dcShake{0%,100%{transform:translateX(0)}25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}
      `}</style>
      <div onClick={e => e.stopPropagation()} style={{
        background: "#fff", borderRadius: "var(--radius)", padding: "24px", maxWidth: 440, width: "100%",
        boxShadow: "0 24px 64px rgba(0,0,0,.35)", animation: "dcIn .22s ease",
        fontFamily: "var(--font-body)", border: "1px solid var(--line)",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
          <div style={{ width: 52, height: 52, borderRadius: "var(--radius)", background: "var(--bad-bg)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 28, flexShrink: 0 }}>🚨</div>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: "var(--bad)" }}>{title}</h3>
        </div>
        <p style={{ fontSize: 14, color: "#3A3A3A", lineHeight: 1.7, marginBottom: 16 }}>{message}</p>

        <div style={{ background: "var(--bad-bg)", border: "1px solid var(--line)", borderRadius: "var(--radius)", padding: "10px 14px", marginBottom: 14 }}>
          <div style={{ fontSize: 12, color: "#991B1B", fontWeight: 600, marginBottom: 6 }}>
            {passwordMode
              ? "للتأكيد اكتب كلمة سر الأدمن بالأسفل:"
              : <>للتأكيد اكتب <span style={{ background: "#fff", padding: "2px 8px", borderRadius: "var(--radius)", color: "var(--bad)", fontWeight: 600 }}>{requiredText}</span> بالأسفل:</>}
          </div>
          <input
            type={passwordMode ? "password" : "text"}
            autoComplete={passwordMode ? "current-password" : "off"}
            value={typed}
            onChange={e => setTyped(e.target.value)}
            placeholder={passwordMode ? "كلمة سر الأدمن" : requiredText}
            autoFocus
            style={{
              width: "100%", padding: "10px 14px", borderRadius: "var(--radius)",
              border: `1.5px solid ${typed && !match ? "var(--bad)" : "#E8E4DE"}`,
              fontSize: 14, fontWeight: 600, outline: "none", background: "#fff",
              fontFamily: "var(--font-body)", boxSizing: "border-box",
              animation: typed && !match ? "dcShake .3s" : "none",
            }}
          />
          {!passwordMode && typed && !match && <div style={{ fontSize: 11, color: "var(--bad)", marginTop: 4, fontWeight: 600 }}>النص غير مطابق</div>}
          {error && <div style={{ fontSize: 12, color: "var(--bad)", marginTop: 6, fontWeight: 600 }}>{error}</div>}
        </div>

        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <button onClick={onCancel} disabled={busy}
            style={{ background: "var(--surface-2)", color: "var(--text)", border: "none", borderRadius: "var(--radius)", padding: "10px 20px", fontWeight: 600, fontSize: 13, cursor: busy ? "not-allowed" : "pointer", fontFamily: "var(--font-body)" }}>
            إلغاء
          </button>
          <button
            onClick={() => match && !busy && onConfirm(passwordMode ? typed : undefined)}
            disabled={!match || busy}
            style={{
              background: match ? "var(--bad)" : "#FCA5A5", color: "#fff",
              border: "none", borderRadius: "var(--radius)", padding: "10px 20px",
              fontWeight: 600, fontSize: 13,
              cursor: (match && !busy) ? "pointer" : "not-allowed",
              fontFamily: "var(--font-body)",
              boxShadow: match ? "0 6px 18px rgba(239,68,68,.3)" : "none",
            }}>
            {busy ? "⏳ جاري..." : "🗑️ نفّذ الحذف"}
          </button>
        </div>
      </div>
    </div>
  );
}
