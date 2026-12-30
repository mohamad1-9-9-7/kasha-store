import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiFetch, fetchAllOrders } from "../api";
import { shadow, r, fmt } from "../Theme";
import { printWaybill } from "../utils/waybill";
import { mapsHref, wazeHref } from "../utils/mapsLink";
import { useSettings } from "../hooks/useSettings";
import AdminLayout from "../components/AdminLayout";

// طريقة الدفع + حالتها للبطاقة (مدفوع / بانتظار / فشل / مشكلة)
const CARD_STATE = {
  PAID: "مدفوع", CARD_PENDING: "بانتظار الدفع", CARD_EXPIRED: "انتهت المهلة", CARD_CANCELED: "ألغى الزبون",
  PAID_AFTER_CANCEL: "مدفوع بعد الإلغاء — ارجع المبلغ", PAID_AMOUNT_MISMATCH: "المبلغ المدفوع مختلف",
};
function payLabel(o) {
  const m = o.payment?.method;
  if (m === "cash") return "كاش";
  if (m === "card") return `دفع أونلاين — ${CARD_STATE[o.payment?.status] || o.payment?.status || ""}`;
  return "تحويل";
}

const STATUSES = [
  { val: "NEW",        label: "جديد",          bg: "var(--tint)", col: "#1A1A1A" },
  { val: "PROCESSING", label: "قيد المعالجة",  bg: "var(--pro-bg)", col: "#A855F7" },
  { val: "SHIPPED",    label: "تم الشحن",       bg: "var(--warn-bg)", col: "var(--warn)" },
  { val: "DELIVERED",  label: "تم التسليم",     bg: "var(--ok-bg)", col: "var(--ok)" },
  { val: "CANCELED",   label: "ملغي",           bg: "var(--bad-bg)", col: "var(--bad)" },
];

// Customer phone → wa.me number (UAE local 05x… → 9715x…)
function waNumber(phone) {
  let d = String(phone || "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0")) d = "971" + d.slice(1);
  if (d.length === 9 && d.startsWith("5")) d = "971" + d;
  return d;
}
const trackLink = (o) => o.trackToken ? `${window.location.origin}/track/${encodeURIComponent(o.id)}?t=${encodeURIComponent(o.trackToken)}` : "";
const WA_STATUS = { NEW: "استلمنا طلبك", PROCESSING: "عم نجهّز طلبك", SHIPPED: "طلبك بالطريق", DELIVERED: "وصل طلبك", CANCELED: "انلغى طلبك" };
function waUpdateText(o, storeName) {
  const name = String(o.customer?.name || "").split(/\s+/)[0];
  return [
    `أهلا ${name}`,
    `${WA_STATUS[o.status] || ""} — طلب رقم ${o.id}`,
    o.trackingNumber ? `رقم الشحنة: ${o.trackingNumber}` : "",
    trackLink(o) ? `تتبّع طلبك: ${trackLink(o)}` : "",
    storeName || "",
  ].filter(Boolean).join("\n");
}

const fmtDate = (ts) => { try { const d = ts?.toDate ? ts.toDate() : new Date(ts); return d.toLocaleString("ar-EG"); } catch { return ""; } };

export default function AdminOrders() {
  const navigate = useNavigate();
  const { settings: storeSettings } = useSettings();
  const [orders, setOrders]           = useState([]);
  const [loading, setLoading]         = useState(true);
  const [search, setSearch]           = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [expanded, setExpanded]       = useState(null);

  useEffect(() => {
    fetchAllOrders()
      .then((data) => { setOrders(data.map(o => ({ ...o, docId: o.id }))); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const updateStatus = async (docId, status) => {
    try {
      const saved = await apiFetch(`/api/orders/${docId}`, { method: "PUT", body: { status } });
      setOrders(prev => prev.map(o => o.docId === docId ? { ...o, ...(saved || {}), status, docId } : o));
    } catch { alert("خطأ"); }
  };
  // دفع أونلاين: المالك استلم المبلغ من رابط الدفع اللي أرسله على واتساب
  const markPaid = async (docId) => {
    if (!window.confirm("تأكد إن المبلغ وصلك؟ بعدها الطلب يصير مدفوع.")) return;
    try {
      const saved = await apiFetch(`/api/orders/${docId}/mark-paid`, { method: "POST" });
      setOrders(prev => prev.map(o => o.docId === docId ? { ...o, ...(saved || {}), docId } : o));
    } catch (e) { alert(e.message || "ما انحفظ"); }
  };
  // Shipment fields — saved when the input loses focus
  const saveShipment = async (docId, patch) => {
    try {
      const saved = await apiFetch(`/api/orders/${docId}`, { method: "PUT", body: patch });
      setOrders(prev => prev.map(o => o.docId === docId ? { ...o, ...(saved || {}), docId } : o));
    } catch { alert("ما انحفظ"); }
  };
  // Email the invoice — to the customer's address, or one the admin types
  const [sendingInvoice, setSendingInvoice] = useState(null);
  const emailInvoice = async (o) => {
    let to = o.customer?.email || "";
    if (!to) {
      to = (window.prompt("الزبون ما كتب إيميل. لوين نبعت الفاتورة؟", "") || "").trim();
      if (!to) return;
    }
    setSendingInvoice(o.docId);
    try {
      const r = await apiFetch(`/api/orders/${encodeURIComponent(o.docId)}/send-invoice`, { method: "POST", body: { to } });
      setOrders(prev => prev.map(x => x.docId === o.docId ? { ...x, invoiceSentAt: new Date().toISOString(), invoiceSentTo: r.sentTo } : x));
      alert(`انبعتت الفاتورة لـ ${r.sentTo}`);
    } catch (e) { alert(e.message); }
    finally { setSendingInvoice(null); }
  };
  const deleteOrder = async (docId) => {
    if (!window.confirm("حذف هذا الطلب؟")) return;
    try {
      await apiFetch(`/api/orders/${docId}`, { method: "DELETE" });
      setOrders(prev => prev.filter(o => o.docId !== docId));
    } catch { alert("خطأ"); }
  };

  const exportCSV = () => {
    const header = ["رقم الطلب", "التاريخ", "العميل", "الهاتف", "المدينة", "العنوان", "رابط الموقع", "الحالة", "طريقة الدفع", "الإجمالي", "المنتجات"];
    const rows = filtered.map(o => [
      o.id || o.docId,
      o.createdAt?.toDate ? o.createdAt.toDate().toLocaleString("ar-EG") : new Date(o.createdAt).toLocaleString("ar-EG"),
      o.customer?.name || "",
      o.customer?.phone || "",
      o.customer?.cityLabel || o.customer?.city || "",
      (o.customer?.address || "").replace(/,/g, "،"),
      o.customer?.location ? `https://maps.google.com/?q=${o.customer.location.lat},${o.customer.location.lng}` : "",
      STATUSES.find(s => s.val === o.status)?.label || o.status || "",
      payLabel(o),
      o.totals?.grandTotal || 0,
      (o.items || []).map(it => {
        const vs = (it.variantSummary || []).map(v => `${v.group}: ${v.value}`).join(" - ");
        return `${it.name} ×${it.qty}${vs ? ` (${vs})` : ""}`;
      }).join(" | "),
    ]);
    // A cell that starts with = + - @ (or a tab/CR) would run as a formula when opened in Excel.
    // A leading apostrophe makes it plain text. Customer names and notes are typed by shoppers.
    const csvCell = (c) => {
      let s = String(c ?? "");
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
      return `"${s.replace(/"/g, '""')}"`;
    };
    const csv = [header, ...rows].map(r => r.map(csvCell).join(",")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `orders-${Date.now()}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const filtered = useMemo(() => {
    let arr = [...orders];
    if (search) { const q = search.toLowerCase(); arr = arr.filter(o => (o.customer?.name || "").toLowerCase().includes(q) || (o.customer?.phone || "").includes(q) || (o.id || "").includes(q)); }
    if (statusFilter) arr = arr.filter(o => o.status === statusFilter);
    return arr;
  }, [orders, search, statusFilter]);

  const stats = useMemo(() => ({
    total:    orders.length,
    newOrders: orders.filter(o => o.status === "NEW").length,
    revenue:  orders.filter(o => o.status === "DELIVERED").reduce((s, o) => s + (o.totals?.grandTotal || 0), 0),
  }), [orders]);

  return (
    <AdminLayout title="الطلبات" desc={loading ? "جاري التحميل…" : `${orders.length} طلب. غيّر الحالة، اطبع الفاتورة، أو تواصل مع الزبون.`}>
      <style>{`
        @keyframes shimmer{0%{background-position:200% center}100%{background-position:-200% center}}
        @keyframes fadeUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
        @media(max-width:768px){
          .ao-stats { grid-template-columns: 1fr !important; }
          .ao-filter { flex-direction: column !important; align-items: stretch !important; }
          .ao-filter input { width: 100% !important; }
          .ao-order-head { flex-direction: column !important; align-items: flex-start !important; gap: 8px !important; }
          .ao-order-total { flex-direction: column !important; align-items: flex-start !important; gap: 8px !important; }
        }
        @media(max-width:480px){
          .ao-stats { grid-template-columns: 1fr 1fr !important; }
        }
      `}</style>

      <div style={{ display: "grid", gap: 20 }}>

        {/* إحصاءات */}
        <div className="ao-stats" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14 }}>
          {[
            { label: "إجمالي الطلبات", val: stats.total,        col: "#1A1A1A" },
            { label: "طلبات جديدة",    val: stats.newOrders,    col: stats.newOrders > 0 ? "var(--accent)" : "#1A1A1A" },
            { label: "إيرادات مسلّمة", val: fmt(stats.revenue), col: "#1A1A1A" },
          ].map((s, i) => (
            <div key={i} style={{ background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", padding: "20px", animation: `fadeUp .4s ${i * .08}s both` }}>
              <div style={{ color: "var(--text-2)", fontSize: 13, marginBottom: 6 }}>{s.label}</div>
              <div style={{ fontWeight: 700, fontSize: 26, color: s.col }}>{s.val}</div>
            </div>
          ))}
        </div>

        {/* فلاتر */}
        <div className="ao-filter" style={{ background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", padding: "16px 20px", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 220, position: "relative" }}>
            <input placeholder="بحث بالاسم أو الهاتف أو رقم الطلب" value={search} onChange={e => setSearch(e.target.value)}
              style={{ width: "100%", padding: "10px 14px", borderRadius: "var(--radius)", border: "1px solid var(--line)", fontSize: 14, outline: "none", fontFamily: "var(--font-body)", background: "var(--bg)", boxSizing: "border-box" }}
              onFocus={e => { e.target.style.borderColor = "var(--text)"; e.target.style.boxShadow = "0 0 0 3px transparent"; }}
              onBlur={e => { e.target.style.borderColor = "var(--line)"; e.target.style.boxShadow = "none"; }} />
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {[{ val: "", label: "الكل" }, ...STATUSES].map(s => (
              <button key={s.val} onClick={() => setStatusFilter(s.val)}
                style={{ padding: "8px 14px", borderRadius: 999, fontWeight: 700, fontSize: 13, cursor: "pointer", border: statusFilter === s.val ? "none" : "1px solid var(--line)", background: statusFilter === s.val ? "var(--ink)" : "var(--surface)", color: statusFilter === s.val ? "var(--on-ink)" : "var(--text-2)", fontFamily: "var(--font-body)", transition: "all .15s" }}>
                {s.label}
              </button>
            ))}
          </div>
          <button onClick={exportCSV} disabled={filtered.length === 0}
            style={{ padding: "9px 16px", borderRadius: "var(--radius)", fontWeight: 700, fontSize: 13, cursor: filtered.length ? "pointer" : "not-allowed", background: "var(--bg)", color: "var(--text)", border: "1px solid var(--line)", fontFamily: "var(--font-body)", opacity: filtered.length ? 1 : .5, flexShrink: 0 }}>
            تصدير CSV
          </button>
        </div>

        {/* الطلبات */}
        {loading ? (
          <div style={{ textAlign: "center", padding: 60, color: "var(--text-3)", background: "var(--surface)", borderRadius: "var(--radius-lg)" }}>جاري التحميل...</div>
        ) : filtered.length === 0 ? (
          <div style={{ textAlign: "center", padding: 60, background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "2px dashed var(--line)", color: "var(--text-3)" }}>
            لا توجد طلبات {search || statusFilter ? "مطابقة" : "بعد"}
          </div>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            {filtered.map((o, idx) => {
              const st = STATUSES.find(s => s.val === o.status) || STATUSES[0];
              const isOpen = expanded === o.docId;
              return (
                <div key={o.docId} style={{ background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", overflow: "hidden", animation: `fadeUp .35s ${idx * 0.03}s both` }}>

                  {/* رأس الطلب */}
                  <div style={{ padding: "18px 20px", display: "grid", gridTemplateColumns: "1fr auto", gap: 12, alignItems: "center" }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8, flexWrap: "wrap" }}>
                        <span style={{ fontWeight: 600, fontSize: 14, color: "var(--text)" }}>{o.id}</span>
                        <span style={{ background: st.bg, color: st.col, borderRadius: 999, padding: "3px 12px", fontSize: 12, fontWeight: 700 }}>{st.label}</span>
                        <span style={{ background: o.payment?.method === "cash" ? "var(--warn-bg)" : "#EFF6FF", color: o.payment?.method === "cash" ? "var(--warn)" : "var(--text)", borderRadius: 999, padding: "3px 12px", fontSize: 12, fontWeight: 700 }}>
                          {payLabel(o)}
                        </span>
                        <span style={{ fontSize: 12, color: "var(--text-3)" }}>{fmtDate(o.createdAt)}</span>
                      </div>
                      <div style={{ fontSize: 14, color: "var(--text-2)" }}>
                        {o.customer?.name} — {o.customer?.phone} — {o.customer?.cityLabel || o.customer?.city}
                      </div>
                      {o.deliveryDate && o.deliverySlot && (
                        <div style={{ fontSize: 12, color: "var(--accent)", marginTop: 4, fontWeight: 600 }}>
                          موعد التوصيل: {o.deliveryDate} · {o.deliverySlot}
                        </div>
                      )}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span style={{ fontWeight: 700, fontSize: 18, color: "var(--text)" }}>{fmt(o.totals?.grandTotal || 0)}</span>
                      <button onClick={() => setExpanded(isOpen ? null : o.docId)}
                        style={{ background: "var(--tint)", color: "var(--text)", border: "none", borderRadius: "var(--radius)", padding: "8px 14px", fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "var(--font-body)", transition: "background .15s" }}
                        onMouseOver={e => e.currentTarget.style.background = "var(--tint)"}
                        onMouseOut={e => e.currentTarget.style.background = "var(--tint)"}>
                        {isOpen ? "إخفاء" : "التفاصيل"}
                      </button>
                    </div>
                  </div>

                  {/* تفاصيل */}
                  {isOpen && (
                    <div style={{ borderTop: "1px solid var(--line)", padding: "18px 20px", background: "var(--bg)", display: "grid", gap: 16 }}>
                      <div>
                        <div style={{ fontWeight: 700, marginBottom: 10, color: "var(--text)", fontSize: 14 }}>المنتجات</div>
                        <div style={{ display: "grid", gap: 8 }}>
                          {(o.items || []).map((it, i) => (
                            <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, background: "var(--surface)", borderRadius: "var(--radius)", padding: "10px 14px", border: "1px solid var(--line)" }}>
                              <img src={(it.image || "").trim() || "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='50' height='50'%3E%3Crect fill='%23F1F5F9' width='100%25' height='100%25'/%3E%3Ctext x='50%25' y='50%25' font-size='22' text-anchor='middle' dy='.3em'%3E%F0%9F%93%A6%3C/text%3E%3C/svg%3E"} alt={it.name} style={{ width: 50, height: 50, objectFit: "cover", borderRadius: "var(--radius)" }} onError={e => { e.currentTarget.onerror = null; e.currentTarget.style.display = "none"; }} />
                              <div style={{ flex: 1 }}>
                                <div style={{ fontWeight: 700, color: "var(--text)" }}>{it.name}</div>
                                {it.variantSummary?.length > 0 && (
                                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
                                    {it.variantSummary.map((v, j) => (
                                      <span key={j} style={{ display: "inline-flex", alignItems: "center", gap: 4, background: "var(--tint)", color: "var(--text)", borderRadius: 999, padding: "3px 10px", fontSize: 12, fontWeight: 700 }}>
                                        {v.hex && <span style={{ width: 10, height: 10, borderRadius: "50%", background: v.hex, display: "inline-block", border: "1px solid rgba(0,0,0,.1)" }} />}
                                        {v.group}: {v.value}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                              <div style={{ color: "var(--text-3)", fontSize: 13 }}>×{it.qty}</div>
                              <div style={{ fontWeight: 600, color: "var(--text)" }}>{fmt((it.price || 0) * (it.qty || 0))}</div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div style={{ background: "var(--surface)", borderRadius: "var(--radius)", padding: "14px 16px", border: "1px solid var(--line)", fontSize: 14, color: "var(--text-2)" }}>
                        <div style={{ marginBottom: o.customer?.location || o.customer?.notes ? 8 : 0 }}>
                          <strong style={{ color: "var(--text)" }}>العنوان:</strong> {o.customer?.address}
                        </div>
                        {o.customer?.notes && <div style={{ marginBottom: o.customer?.location ? 8 : 0 }}><strong style={{ color: "var(--text)" }}>ملاحظات:</strong> {o.customer.notes}</div>}

                        {/* موقع GPS */}
                        {mapsHref(o.customer?.location) && (
                          <div style={{ background: "var(--ok-bg)", border: "1px solid var(--ok)", borderRadius: "var(--radius)", padding: "12px 14px", marginTop: 6 }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                              <div>
                                <div style={{ fontWeight: 600, color: "var(--ok)", fontSize: 13, marginBottom: 3 }}>
                                  موقع العميل على الخريطة
                                </div>
                                <div style={{ fontSize: 12, color: "var(--ok)", direction: "ltr" }}>
                                  GPS: {Number(o.customer.location.lat).toFixed(5)}, {Number(o.customer.location.lng).toFixed(5)}
                                </div>
                              </div>
                              <div style={{ display: "flex", gap: 6 }}>
                                <a
                                  href={mapsHref(o.customer.location)}
                                  target="_blank" rel="noreferrer"
                                  style={{ display: "inline-flex", alignItems: "center", gap: 5, background: "#059669", color: "#fff", borderRadius: "var(--radius)", padding: "8px 14px", fontSize: 13, fontWeight: 600, textDecoration: "none", boxShadow: "none", transition: "transform .15s" }}
                                  onMouseOver={e => e.currentTarget.style.transform = "translateY(-1px)"}
                                  onMouseOut={e => e.currentTarget.style.transform = "translateY(0)"}>
                                  افتح Google Maps
                                </a>
                                <a
                                  href={wazeHref(o.customer.location)}
                                  target="_blank" rel="noreferrer"
                                  style={{ display: "inline-flex", alignItems: "center", gap: 5, background: "var(--text-2)", color: "#fff", borderRadius: "var(--radius)", padding: "8px 14px", fontSize: 13, fontWeight: 600, textDecoration: "none" }}>Waze
                                </a>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* الشحنة + تحديث الزبون */}
                      <div style={{ background: "var(--surface)", borderRadius: "var(--radius)", padding: "14px 16px", border: "1px solid var(--line)", display: "grid", gap: 10 }}>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 10 }}>
                          <input key={"tn" + o.docId + (o.trackingNumber || "")} defaultValue={o.trackingNumber || ""} placeholder="رقم الشحنة (اختياري)"
                            onBlur={e => { if (e.target.value !== (o.trackingNumber || "")) saveShipment(o.docId, { trackingNumber: e.target.value.trim() }); }}
                            style={{ border: "1px solid var(--line)", borderRadius: "var(--radius)", padding: "9px 12px", fontSize: 13, fontFamily: "inherit", direction: "ltr" }} />
                          <input key={"tu" + o.docId + (o.trackingUrl || "")} defaultValue={o.trackingUrl || ""} placeholder="رابط التتبع عند شركة الشحن (https://…)"
                            onBlur={e => { if (e.target.value !== (o.trackingUrl || "")) saveShipment(o.docId, { trackingUrl: e.target.value.trim() }); }}
                            style={{ border: "1px solid var(--line)", borderRadius: "var(--radius)", padding: "9px 12px", fontSize: 13, fontFamily: "inherit", direction: "ltr" }} />
                        </div>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          {waNumber(o.customer?.phone) && (
                            <a href={`https://wa.me/${waNumber(o.customer?.phone)}?text=${encodeURIComponent(waUpdateText(o, storeSettings.storeName))}`}
                              target="_blank" rel="noreferrer"
                              style={{ background: "var(--ink)", color: "var(--on-ink)", borderRadius: "var(--radius)", padding: "8px 14px", fontWeight: 600, fontSize: 13, textDecoration: "none" }}>ابعت تحديث للزبون على واتساب
                            </a>
                          )}
                          {trackLink(o) && (
                            <button onClick={() => navigator.clipboard?.writeText(trackLink(o)).then(() => alert("انسخ رابط التتبع"))}
                              style={{ background: "var(--tint)", color: "var(--text)", border: "none", borderRadius: "var(--radius)", padding: "8px 14px", fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "inherit" }}>نسخ رابط التتبع
                            </button>
                          )}
                        </div>
                      </div>

                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                        {o.payment?.method === "card" && o.payment?.status !== "PAID" && o.status !== "CANCELED" && (
                          <button onClick={() => markPaid(o.docId)}
                            style={{ padding: "7px 14px", borderRadius: "var(--radius)", fontWeight: 700, fontSize: 13, cursor: "pointer", border: "none", background: "var(--ok)", color: "#fff", fontFamily: "var(--font-body)" }}>
                            ✓ تم استلام الدفع
                          </button>
                        )}
                        <span style={{ fontWeight: 700, fontSize: 14, color: "var(--text-2)" }}>تغيير الحالة:</span>
                        {STATUSES.map(s => (
                          <button key={s.val} onClick={() => updateStatus(o.docId, s.val)}
                            style={{ padding: "7px 14px", borderRadius: 999, fontWeight: 700, fontSize: 13, cursor: "pointer", border: "none", background: o.status === s.val ? s.col : s.bg, color: o.status === s.val ? "#fff" : s.col, fontFamily: "var(--font-body)", transition: "opacity .15s" }}
                            onMouseOver={e => e.currentTarget.style.opacity = ".8"}
                            onMouseOut={e => e.currentTarget.style.opacity = "1"}>
                            {s.label}
                          </button>
                        ))}
                        <button onClick={() => printWaybill(o, storeSettings)}
                          style={{ background: "var(--tint)", color: "var(--text)", border: "1px solid var(--accent)", borderRadius: "var(--radius)", padding: "7px 14px", fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "var(--font-body)" }}>
                          بوليصة شحن
                        </button>
                        <button onClick={() => emailInvoice(o)} disabled={sendingInvoice === o.docId}
                          title={o.invoiceSentAt ? `آخر إرسال: ${fmtDate(o.invoiceSentAt)} → ${o.invoiceSentTo || ""}` : ""}
                          style={{ background: "var(--tint)", color: "var(--text)", border: "1px solid var(--line)", borderRadius: "var(--radius)", padding: "7px 14px", fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "var(--font-body)" }}>
                          {sendingInvoice === o.docId ? "عم نبعت…" : o.invoiceSentAt ? "ابعت الفاتورة مرة تانية" : "ابعت الفاتورة بالإيميل"}
                        </button>
                        <button onClick={() => deleteOrder(o.docId)}
                          style={{ marginRight: "auto", background: "var(--bad-bg)", color: "var(--bad)", border: "1px solid var(--bad)", borderRadius: "var(--radius)", padding: "7px 14px", fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "var(--font-body)" }}>
                          حذف
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
