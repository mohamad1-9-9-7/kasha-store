import React, { useEffect, useState } from "react";
import { apiFetch } from "../../api";
import { shadow, r, inputBase, btnPrimary, focusIn, focusOut, fmt } from "../../Theme";
import { CARD, lbl } from "./shared";

/* ═════════ مكوّن السلات المهجورة ═════════ */
export default function AbandonedCarts({ settings }) {
  const [carts, setCarts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = () => {
    setLoading(true);
    apiFetch("/api/abandoned-carts")
      .then(data => setCarts(Array.isArray(data) ? data : []))
      .catch(() => setCarts([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const del = async (id) => {
    if (!confirm("حذف هذه السلة المهجورة؟")) return;
    setBusy(true);
    try {
      await apiFetch(`/api/abandoned-carts/admin/${encodeURIComponent(id)}`, { method: "DELETE" });
      setCarts(cs => cs.filter(c => c.id !== id));
    } catch { alert("فشل الحذف"); }
    finally { setBusy(false); }
  };

  const waFollow = (c) => {
    const phone = String(c.customer?.phone || c.id || "").replace(/\D/g, "");
    if (!phone) return alert("لا يوجد رقم هاتف");
    const itemsTxt = (c.items || []).map(it => `• ${it.name} × ${it.qty}`).join("\n");
    const storeName = settings?.storeName || "كشخة";
    const name = c.customer?.name ? `مرحباً ${c.customer.name}،` : "مرحباً،";
    // Encode the whole text: names and product titles can contain & # + which would cut the message.
    const text = `${name}\n\nلاحظنا أنك تركت سلتك معنا في *${storeName}*\n\nالمنتجات:\n${itemsTxt}\n\nالإجمالي: ${fmt(c.subtotal || 0)}\n\nهل نساعدك في إتمام الطلب؟`;
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, "_blank");
  };

  const fmtTime = (iso) => {
    try {
      const d = new Date(iso);
      const mins = Math.floor((Date.now() - d.getTime()) / 60000);
      if (mins < 1) return "الآن";
      if (mins < 60) return `قبل ${mins} دقيقة`;
      const hrs = Math.floor(mins / 60);
      if (hrs < 24) return `قبل ${hrs} ساعة`;
      const days = Math.floor(hrs / 24);
      return `قبل ${days} يوم`;
    } catch { return ""; }
  };

  return (
    <div style={{ animation: "fadeUp .4s ease both" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", marginTop: -12, marginBottom: 16, flexWrap: "wrap", gap: 10 }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button onClick={async () => {
            const withEmail = carts.filter(c => c.customer?.email).length;
            if (!withEmail) return alert("لا يوجد سلات معها بريد إلكتروني");
            if (!window.confirm(`إرسال تذكير لـ ${withEmail} عميل؟`)) return;
            setBusy(true);
            try {
              const res = await apiFetch("/api/abandoned-carts/admin/remind-all", {
                method: "POST",
                body: { storeUrl: window.location.origin, maxAgeHours: 168 },
              });
              alert(`تم إرسال ${res.sent} تذكير\nمتخطّى (بدون إيميل): ${res.skipped}\nفشل: ${res.failed}`);
              load();
            } catch (e) {
              alert("" + e.message);
            } finally { setBusy(false); }
          }} disabled={busy}
            className="a-btn">إرسال تذكير للكل
          </button>
          <button onClick={load} className="a-btn-line">تحديث
          </button>
        </div>
      </div>

      <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 3, padding: "12px 16px", fontSize: 13, color: "var(--text-2)", marginBottom: 14 }}>تواصل مع العميل عبر واتساب لاستعادة الطلب. السلة تُحذف تلقائياً عند إتمام الطلب.
      </div>

      {loading && <div style={{ textAlign: "center", padding: 40, color: "var(--text-3)" }}>جاري التحميل...</div>}

      {!loading && carts.length === 0 && (
        <div style={{ textAlign: "center", padding: 60, background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "2px dashed var(--line)" }}>
                    <div style={{ fontWeight: 600, color: "var(--text)", marginBottom: 4 }}>لا توجد سلات مهجورة</div>
          <div style={{ fontSize: 13, color: "var(--text-3)" }}>كل العملاء أكملوا طلباتهم</div>
        </div>
      )}

      <div style={{ display: "grid", gap: 12 }}>
        {carts.map(c => (
          <div key={c.id} style={{ ...CARD, padding: 18 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, marginBottom: 10 }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 15, color: "var(--text)" }}>
                  {c.customer?.name || "عميل غير معروف"}
                </div>
                <div style={{ fontSize: 12, color: "var(--text-2)", direction: "ltr", display: "inline-block", marginTop: 3 }}>
                  {c.customer?.phone || c.id}
                </div>
                {c.customer?.email && (
                  <div style={{ fontSize: 11, color: "var(--text-3)", direction: "ltr", marginTop: 2 }}>
                    {c.customer.email}
                  </div>
                )}
              </div>
              <div style={{ textAlign: "left" }}>
                <div style={{ fontSize: 11, color: "var(--text-3)" }}>{fmtTime(c.updatedAt)}</div>
                <div style={{ fontWeight: 700, color: "var(--text)", marginTop: 2 }}>{fmt(c.subtotal || 0)}</div>
              </div>
            </div>

            <div style={{ background: "var(--bg)", borderRadius: "var(--radius)", padding: "10px 12px", marginBottom: 10 }}>
              {(c.items || []).map((it, i) => (
                <div key={i} style={{ fontSize: 13, color: "var(--text-2)", display: "flex", justifyContent: "space-between", padding: "3px 0" }}>
                  <span>• {it.name} × {it.qty}</span>
                  <span style={{ color: "var(--text-2)" }}>{fmt((Number(it.price) || 0) * (Number(it.qty) || 1))}</span>
                </div>
              ))}
            </div>

            {c.lastReminderAt && (
              <div style={{ fontSize: 11, color: "var(--text-2)", marginBottom: 8 }}>آخر تذكير: {fmtTime(c.lastReminderAt)}
              </div>
            )}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button onClick={() => waFollow(c)}
                style={{ flex: 1, background: "var(--ink)", color: "var(--on-ink)", border: "none", borderRadius: "var(--radius)", padding: "10px 14px", fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: "var(--font-body)" }}>متابعة واتساب
              </button>
              {c.registered && c.customer?.email && (
                <button disabled={busy} onClick={async () => {
                  setBusy(true);
                  try {
                    const res = await apiFetch(`/api/abandoned-carts/admin/${encodeURIComponent(c.id)}/remind`, {
                      method: "POST",
                      body: { storeUrl: window.location.origin },
                    });
                    alert(`تم إرسال إيميل تذكير إلى ${res.sentTo}`);
                    load();
                  } catch (e) {
                    alert("" + e.message);
                  } finally { setBusy(false); }
                }}
                  style={{ background: "var(--tint)", color: "var(--text)", border: "1px solid var(--accent)", borderRadius: "var(--radius)", padding: "10px 14px", fontWeight: 600, fontSize: 13, cursor: busy ? "wait" : "pointer", fontFamily: "var(--font-body)" }}>إيميل تذكير
                </button>
              )}
              <button disabled={busy} onClick={() => del(c.id)}
                style={{ background: "var(--bad-bg)", color: "var(--bad)", border: "1px solid var(--bad)", borderRadius: "var(--radius)", padding: "10px 14px", fontWeight: 600, fontSize: 13, cursor: busy ? "wait" : "pointer", fontFamily: "var(--font-body)" }}>حذف
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
