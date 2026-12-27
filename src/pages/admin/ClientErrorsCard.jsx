import React, { useEffect, useState } from "react";
import { apiFetch } from "../../api";

/* أخطاء صارت عند الزباين بالمتصفح — بتوصل من src/utils/errorReporter.js */
export default function ClientErrorsCard() {
  const [errors, setErrors] = useState(null);
  const [open, setOpen] = useState(null);

  const load = () => apiFetch("/api/client-errors").then(setErrors).catch(() => setErrors([]));
  useEffect(() => { load(); }, []);

  const remove = async (fp) => {
    await apiFetch(`/api/client-errors/${fp}`, { method: "DELETE" }).catch(() => {});
    load();
  };

  const fmtDate = (iso) => new Date(iso).toLocaleString("ar-AE", { dateStyle: "short", timeStyle: "short" });

  if (errors === null) return <div style={{ fontSize: 13, color: "var(--text-3)" }}>جاري التحميل...</div>;
  if (!errors.length) return <div style={{ fontSize: 13, color: "var(--ok)", fontWeight: 700 }}>ما في أخطاء عند الزباين</div>;

  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: 12, color: "var(--text-2)" }}>{errors.length} خطأ — الأحدث أولاً</span>
        <button type="button" onClick={() => remove("all")} style={{ background: "none", border: "none", color: "var(--bad)", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>مسح الكل</button>
      </div>
      {errors.map((e) => (
        <div key={e.fingerprint} style={{ border: "1px solid var(--line)", borderRadius: "var(--radius)", padding: "10px 12px", background: "var(--bg)" }}>
          <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
            <button type="button" onClick={() => setOpen(open === e.fingerprint ? null : e.fingerprint)}
              style={{ flex: 1, textAlign: "inherit", background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: "inherit" }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text)", direction: "ltr", textAlign: "left", wordBreak: "break-word" }}>{e.message}</div>
              <div style={{ fontSize: 11, color: "var(--text-3)", marginTop: 4 }}>
                {e.count} مرة · آخر مرة {fmtDate(e.last_seen)} · {e.url ? new URL(e.url, location.origin).pathname : "-"}
              </div>
            </button>
            <button type="button" onClick={() => remove(e.fingerprint)} title="تم الإصلاح"
              style={{ background: "var(--ok-bg)", color: "var(--ok)", border: "none", borderRadius: "var(--radius)", padding: "4px 10px", fontSize: 11, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>انحل</button>
          </div>
          {open === e.fingerprint && (
            <pre style={{ margin: "8px 0 0", fontSize: 11, color: "var(--text-2)", whiteSpace: "pre-wrap", direction: "ltr", textAlign: "left" }}>
              {e.stack || "(no stack)"}{"\n\n"}{e.ua}
            </pre>
          )}
        </div>
      ))}
    </div>
  );
}
