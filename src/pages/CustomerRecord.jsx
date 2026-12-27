import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { fmt } from "../Theme";
import { apiFetch } from "../api";
import AdminLayout from "../components/AdminLayout";

const STATUS = {
  NEW: { label: "جديد", col: "var(--text-2)", bg: "var(--surface-2)" },
  PROCESSING: { label: "قيد التجهيز", col: "var(--text)", bg: "var(--tint)" },
  SHIPPED: { label: "بالطريق", col: "var(--text)", bg: "var(--tint)" },
  DELIVERED: { label: "تم التسليم", col: "var(--ok)", bg: "var(--ok-bg)" },
  CANCELED: { label: "ملغي", col: "var(--bad)", bg: "var(--bad-bg)" },
};

const dateText = (s) => (s ? new Date(s).toLocaleDateString("ar-AE", { day: "numeric", month: "short", year: "numeric" }) : "—");

const CR_CSS = `
  @keyframes fadeUp { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:translateY(0)} }
  .cr-card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-lg); }
  .cr-h { font-size: 15px; font-weight: 700; color: var(--text); margin: 0 0 14px; }
  .cr-kpi { font-weight: 700; font-size: 24px; color: var(--text); line-height: 1.1; }
  .cr-lbl { font-size: 12px; color: var(--text-2); margin-bottom: 8px; }
  .cr-table { width: 100%; border-collapse: collapse; font-size: 13px; }
  .cr-table th { text-align: start; padding: 10px 12px; color: var(--text-2); font-weight: 600; border-bottom: 1px solid var(--line); background: var(--bg); white-space: nowrap; }
  .cr-table td { padding: 10px 12px; border-bottom: 1px solid var(--line); color: var(--text); vertical-align: top; }
  .cr-prod { display: flex; gap: 10px; align-items: center; padding: 10px; border: 1px solid var(--line); border-radius: var(--radius); }
  .cr-thumb { width: 44px; height: 44px; border-radius: var(--radius); background: var(--surface-2); object-fit: cover; flex-shrink: 0; }
`;

// One customer's full record: profile, buying summary, orders, hearts and saved products.
export default function CustomerRecord() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [rec, setRec] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (localStorage.getItem("isAdmin") !== "true") { navigate("/user-login"); return; }
    setRec(null);
    setError("");
    apiFetch(`/api/users/${encodeURIComponent(id)}/record`)
      .then(setRec)
      .catch((e) => setError(e.message || "تعذّر تحميل السجل"));
  }, [id]);

  const title = rec?.customer?.name || rec?.customer?.phone || "العميل";

  return (
    <AdminLayout title={title} desc="سجل العميل: المشتريات، والقلوب، والمحفوظات.">
      <style>{CR_CSS}</style>

      {error && <div className="cr-card" style={{ padding: 24, color: "var(--bad)" }}>{error}</div>}
      {!rec && !error && <div className="cr-card" style={{ padding: 24, color: "var(--text-3)" }}>جاري التحميل...</div>}

      {rec && (
        <div style={{ display: "grid", gap: 20, animation: "fadeUp .4s ease both" }}>
          <Link to="/customers" style={{ color: "var(--text-2)", fontSize: 13, width: "fit-content" }}>رجوع لكل العملاء</Link>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 14 }}>
            {[
              { label: "عدد الطلبات", val: rec.summary.ordersCount, sub: rec.summary.cancelledCount ? `${rec.summary.cancelledCount} ملغي` : "" },
              { label: "إجمالي المشتريات", val: fmt(rec.summary.totalSpent) },
              { label: "متوسط الطلب", val: fmt(rec.summary.avgOrder) },
              {
                label: "آخر طلب",
                val: rec.summary.daysSinceLastOrder == null ? "—" : rec.summary.daysSinceLastOrder === 0 ? "اليوم" : `قبل ${rec.summary.daysSinceLastOrder} يوم`,
                sub: rec.summary.lastOrderAt ? dateText(rec.summary.lastOrderAt) : "",
              },
              { label: "القلوب", val: rec.summary.likesCount },
              { label: "المحفوظات", val: rec.summary.savedCount },
              { label: "دفعها غيره من سلتها", val: rec.summary.fromSharedCartCount },
              { label: "النقاط", val: rec.customer.points },
            ].map((k, i) => (
              <div key={i} className="cr-card" style={{ padding: 18, animation: `fadeUp .4s ${i * 0.04}s both` }}>
                <div className="cr-lbl">{k.label}</div>
                <div className="cr-kpi">{k.val}</div>
                {k.sub && <div style={{ fontSize: 12, color: "var(--text-3)", marginTop: 6 }}>{k.sub}</div>}
              </div>
            ))}
          </div>

          <div className="cr-card" style={{ padding: 20, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 16 }}>
            {[
              ["الهاتف", rec.customer.phone, true],
              ["الإيميل", rec.customer.email, true],
              ["المدينة", rec.customer.city],
              ["العنوان", rec.customer.address],
              ["مسجّل منذ", dateText(rec.customer.registeredAt)],
            ].map(([label, value, ltr]) => (
              <div key={label}>
                <div className="cr-lbl">{label}</div>
                <div style={{ fontWeight: 600, color: "var(--text)", wordBreak: "break-word", direction: ltr ? "ltr" : undefined, textAlign: "start" }}>
                  {value || "—"}
                </div>
              </div>
            ))}
          </div>

          <div className="cr-card" style={{ padding: 20 }}>
            <h3 className="cr-h">أكثر الفئات اللي يشتريها</h3>
            {rec.summary.topCategories.length === 0 ? (
              <div style={{ color: "var(--text-3)", fontSize: 13 }}>ما في مشتريات بعد.</div>
            ) : (
              <div style={{ display: "grid", gap: 12 }}>
                {rec.summary.topCategories.map((c) => (
                  <div key={c.category}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 5 }}>
                      <span style={{ color: "var(--text)" }}>{c.category}</span>
                      <span style={{ color: "var(--text-2)" }}>{c.qty}</span>
                    </div>
                    <div style={{ height: 8, background: "var(--surface-2)", borderRadius: 999, overflow: "hidden" }}>
                      <div style={{ width: `${(c.qty / rec.summary.topCategories[0].qty) * 100}%`, height: "100%", background: "var(--ink)", transition: "width .5s var(--ease)" }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="cr-card" style={{ overflow: "hidden" }}>
            <h3 className="cr-h" style={{ padding: "18px 20px 0" }}>الطلبات ({rec.orders.length})</h3>
            {rec.orders.length === 0 ? (
              <div style={{ padding: "0 20px 20px", color: "var(--text-3)", fontSize: 13 }}>ما في طلبات.</div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table className="cr-table">
                  <thead>
                    <tr><th>التاريخ</th><th>رقم الطلب</th><th>المنتجات</th><th>المجموع</th><th>الحالة</th><th>النوع</th></tr>
                  </thead>
                  <tbody>
                    {rec.orders.map((o) => {
                      const st = STATUS[o.status] || { label: o.status, col: "var(--text-2)", bg: "var(--surface-2)" };
                      return (
                        <tr key={o.id}>
                          <td style={{ whiteSpace: "nowrap" }}>{dateText(o.createdAt)}</td>
                          <td style={{ direction: "ltr", textAlign: "start", whiteSpace: "nowrap" }}>{o.id}</td>
                          <td>
                            {o.items.map((it, i) => (
                              <div key={i}>
                                {it.name}
                                {it.variantSummary?.length ? ` (${it.variantSummary.map((v) => v.value).join("، ")})` : ""} × {it.qty}
                              </div>
                            ))}
                          </td>
                          <td style={{ whiteSpace: "nowrap", fontWeight: 600 }}>{fmt(o.grandTotal)}</td>
                          <td>
                            <span style={{ background: st.bg, color: st.col, borderRadius: 999, padding: "3px 10px", fontSize: 12, fontWeight: 600, whiteSpace: "nowrap" }}>{st.label}</span>
                          </td>
                          <td style={{ color: "var(--text-2)", whiteSpace: "nowrap" }}>{o.role === "from_cart" ? "دفعها غيره من سلتها" : "طلبه بنفسه"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 20 }}>
            <ProductList title="القلوب" empty="ما حطّ قلب على أي منتج." items={rec.liked} dateLabel="أعجبه" />
            <ProductList title="المحفوظات" empty="ما حفظ أي منتج." items={rec.saved} dateLabel="حفظه" />
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

function ProductList({ title, empty, items, dateLabel }) {
  return (
    <div className="cr-card" style={{ padding: 20 }}>
      <h3 className="cr-h">{title} ({items.length})</h3>
      {items.length === 0 ? (
        <div style={{ color: "var(--text-3)", fontSize: 13 }}>{empty}</div>
      ) : (
        <div style={{ display: "grid", gap: 10 }}>
          {items.map((p) => (
            <div key={p.id} className="cr-prod">
              {p.image ? <img className="cr-thumb" src={p.image} alt="" /> : <div className="cr-thumb" />}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 13, color: p.deleted ? "var(--text-3)" : "var(--text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {p.name}{p.deleted ? " (محذوف)" : ""}
                </div>
                <div style={{ fontSize: 12, color: "var(--text-2)", marginTop: 3 }}>
                  {p.price != null ? `${fmt(p.price)} · ` : ""}{dateLabel} {dateText(p.at)}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
