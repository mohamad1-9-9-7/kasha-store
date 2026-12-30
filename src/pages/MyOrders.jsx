import React, { useContext, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiFetch } from "../api";
import { mapsHref } from "../utils/mapsLink";
import { safeParse, fmt, prodName } from "../Theme";
import MiniNav from "../components/MiniNav";
import { useLang } from "../context/LanguageContext";
import { T } from "../i18n";
import { useProducts } from "../hooks/useProducts";
import { CartContext } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { IBox, IArrow, IChevron, ITruck, IWhatsApp } from "../components/ui/icons";
import { useSettings } from "../hooks/useSettings";
import InvoiceModal from "../components/InvoiceModal";

const STATUSES_DATA = {
  NEW:        { col: "var(--text)", bg: "var(--surface-2)" },
  PROCESSING: { col: "var(--pro)",  bg: "var(--pro-bg)" },
  SHIPPED:    { col: "var(--warn)", bg: "var(--warn-bg)" },
  DELIVERED:  { col: "var(--ok)",   bg: "var(--ok-bg)" },
  CANCELED:   { col: "var(--bad)",  bg: "var(--bad-bg)" },
};

const fmtDate = (ts, lang) => { try { const d = ts?.toDate ? ts.toDate() : new Date(ts); return d.toLocaleDateString(lang === "ar" ? "ar-EG" : "en-AE", { year: "numeric", month: "short", day: "numeric" }); } catch { return ""; } };

export default function MyOrders() {
  const navigate = useNavigate();
  const { lang } = useLang();
  const t = k => T[lang][k] ?? T.ar[k] ?? k;
  const STATUSES = Object.fromEntries(Object.entries(STATUSES_DATA).map(([k, v]) => [k, { ...v, label: t("status_" + k) }]));
  const user = safeParse("user");
  const { products } = useProducts();
  const { settings: storeSettings } = useSettings();
  const storeWa = String(storeSettings.whatsapp || "").replace(/\D/g, "");
  const [orders, setOrders]     = useState([]);
  const [loading, setLoading]   = useState(true);
  const [expanded, setExpanded] = useState(null);
  const [invoiceFor, setInvoiceFor] = useState(null); // الطلب اللي فاتورته مفتوحة
  // Items picked for "add to cart", per order. Nothing stored = all items picked.
  const [picked, setPicked] = useState({});
  const pickedFor = (o) => picked[o.docId] ?? (o.items || []).map((_, i) => i);
  const togglePick = (o, i) => {
    const cur = pickedFor(o);
    setPicked((p) => ({ ...p, [o.docId]: cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i].sort((a, b) => a - b) }));
  };

  const { addToCart } = useContext(CartContext);
  const toast = useToast();

  // Put the chosen items back in the cart at today's prices (all of them when `only` is missing).
  // Skips products that were removed, hidden or are out of stock.
  const reorder = (o, only) => {
    let added = 0, skipped = 0;
    (o.items || []).forEach((it, idx) => {
      if (only && !only.includes(idx)) return;
      const p = products.find((x) => String(x.id) === String(it.id));
      // A missing stock value means "unknown": not sold out, and no cap on the quantity.
      const hasStock = p && p.stock !== "" && p.stock != null && Number.isFinite(Number(p.stock));
      if (!p || p.hidden || (hasStock && Number(p.stock) <= 0)) { skipped++; return; }
      const summary = Array.isArray(it.variantSummary) ? it.variantSummary : [];
      // Re-price the chosen options from the product's current variants
      const adj = (p.variants || []).reduce((sum, grp) => {
        const chosen = summary.find((v) => v.group === grp.name);
        const opt = chosen && grp.options?.find((op) => op.label === chosen.value);
        return sum + (Number(opt?.priceAdj) || 0);
      }, 0);
      addToCart({
        id: p.id, name: p.name, nameEn: p.nameEn,
        price: (Number(p.price) || 0) + adj,
        image: p.image || p.images?.[0] || "",
        category: p.category || "",
        variantSummary: summary,
      }, hasStock ? Math.min(Number(it.qty) || 1, Number(p.stock)) : (Number(it.qty) || 1));
      added++;
    });
    if (!added) { toast?.(lang === "ar" ? "المنتجات غير متوفرة حالياً" : "These items aren't available right now", "warning"); return; }
    if (skipped) toast?.(lang === "ar" ? `انضاف ${added}، وفي ${skipped} مش متوفر` : `Added ${added}, ${skipped} unavailable`, "info");
    navigate("/cart");
  };

  // Pull current nameEn from products so old orders (stored only `name`) can switch language.
  const nameFor = (it) => {
    const p = products.find((x) => String(x.id) === String(it.id));
    return prodName(p ? { name: p.name, nameEn: p.nameEn } : it);
  };

  useEffect(() => {
    if (!user) { navigate("/user-login"); return; }
    apiFetch(`/api/orders?phone=${encodeURIComponent(user.phone || "")}`)
      .then((data) => { setOrders(data.map(o => ({ ...o, docId: o.id }))); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const timeline = (status) => {
    const steps = ["NEW", "PROCESSING", "SHIPPED", "DELIVERED"];
    const idx = steps.indexOf(status);
    return steps.map((s, i) => ({ ...STATUSES[s], key: s, done: i <= idx && status !== "CANCELED" }));
  };

  const ar = lang === "ar";
  return (
    <div dir={ar ? "rtl" : "ltr"} style={{ minHeight: "100vh", background: "var(--bg)", color: "var(--text)" }}>
      <MiniNav backTo="/home" />

      <main className="mo">
        <div className="eyebrow">{ar ? "حسابي" : "Account"}</div>
        <div className="mo-head">
          <h1 className="display">{t("my_orders")}</h1>
          {!loading && orders.length > 0 && <span>{orders.length} {ar ? "طلب" : (orders.length === 1 ? "order" : "orders")}</span>}
        </div>

        {loading ? (
          <div className="mo-list">
            {[1, 2, 3].map((i) => (
              <div key={i} className="mo-card" style={{ padding: 24 }}>
                <div className="skeleton" style={{ height: 14, width: "40%", marginBottom: 12 }} />
                <div className="skeleton" style={{ height: 12, width: "70%" }} />
              </div>
            ))}
          </div>
        ) : orders.length === 0 ? (
          <div className="mo-empty">
            <IBox size={40} sw={1.2} />
            <h3 className="display">{t("no_orders")}</h3>
            <p>{t("no_orders_desc")}</p>
            <Link to="/home" className="btn-ink">{ar ? "تسوّق الآن" : "Shop now"} <IArrow size={15} /></Link>
          </div>
        ) : (
          <div className="mo-list">
            {orders.map((o) => {
              const st = STATUSES[o.status] || STATUSES.NEW;
              const isOpen = expanded === o.docId;
              const steps = timeline(o.status);
              const thumbs = (o.items || []).filter((it) => it.image).slice(0, 4);
              return (
                <article key={o.docId} className={`mo-card ${isOpen ? "is-open" : ""}`}>
                  <button className="mo-top" onClick={() => setExpanded(isOpen ? null : o.docId)} aria-expanded={isOpen}>
                    <div className="mo-meta">
                      <div className="mo-id">{o.id}</div>
                      <div className="mo-date">{fmtDate(o.createdAt, lang)} · {(o.items || []).length} {ar ? "منتج" : "items"}</div>
                    </div>
                    <div className="mo-thumbs">
                      {thumbs.map((it, i) => <img key={i} src={it.image} alt="" onError={(e) => (e.currentTarget.style.display = "none")} />)}
                    </div>
                    <span className="mo-status" style={{ color: st.col, background: st.bg }}><i style={{ background: st.col }} />{st.label}</span>
                    <span className="mo-total">{fmt(o.totals?.grandTotal || 0)}</span>
                    <span className="mo-chev"><IChevron size={16} /></span>
                  </button>

                  {o.status !== "CANCELED" && (
                    <div className="mo-steps">
                      {steps.map((s) => (
                        <div key={s.key} className={`mo-step ${s.done ? "is-done" : ""}`}>
                          <span className="mo-bar" />
                          <span className="mo-lbl">{s.label}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {isOpen && (
                    <div className="mo-body">
                      <div className="mo-items">
                        {(o.items || []).map((it, i) => (
                          <div key={i} className="mo-item">
                            <input type="checkbox" checked={pickedFor(o).includes(i)} onChange={() => togglePick(o, i)} aria-label={nameFor(it)} style={{ width: 18, height: 18, flexShrink: 0, accentColor: "var(--ink)" }} />
                            <div className="mo-img">{it.image && <img src={it.image} alt={nameFor(it)} onError={(e) => (e.currentTarget.style.display = "none")} />}</div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div className="mo-name">{nameFor(it)}</div>
                              <div className="mo-sub">
                                {ar ? "الكمية" : "Qty"} {it.qty}
                                {(it.variantSummary || []).map((v, j) => (
                                  <span key={j}> · {v.hex && <i className="mo-sw" style={{ background: v.hex }} />}{v.group}: {v.value}</span>
                                ))}
                              </div>
                            </div>
                            <div className="mo-price">{fmt((it.price || 0) * (it.qty || 1))}</div>
                          </div>
                        ))}
                      </div>

                      <dl className="mo-rows">
                        {o.customer?.address && <div><dt>{ar ? "العنوان" : "Address"}</dt><dd>{o.customer?.cityLabel || o.customer?.city} — {o.customer?.address}{o.customer?.notes && <small>{o.customer.notes}</small>}</dd></div>}
                        {mapsHref(o.customer?.location) && (
                          <div><dt>{ar ? "الموقع" : "Location"}</dt><dd><a className="link-u" href={mapsHref(o.customer.location)} target="_blank" rel="noreferrer">{ar ? "عرض على الخريطة" : "View on map"}</a></dd></div>
                        )}
                        <div><dt>{ar ? "الدفع" : "Payment"}</dt><dd>{o.payment?.method === "cash" ? t("cart_cash") : o.payment?.method === "card" ? (ar ? "بطاقة بنكية" : "Card") : t("cart_bank")}</dd></div>
                        <div className="mo-sum"><dt>{ar ? "المجموع" : "Total"}</dt><dd>{fmt(o.totals?.grandTotal || 0)}</dd></div>
                      </dl>

                      <div className="mo-actions">
                        <button onClick={() => reorder(o)} className="btn-ink">{ar ? "اطلبه مرة تانية" : "Order again"}</button>
                        <button onClick={() => reorder(o, pickedFor(o))} disabled={!pickedFor(o).length} className="btn-line">{ar ? "أضف المختار للسلة" : "Add selected to cart"}</button>
                        <button onClick={() => setInvoiceFor(o)} className="btn-line">{ar ? "الفاتورة" : "Invoice"}</button>
                        {o.trackToken && (
                          <Link to={`/track/${encodeURIComponent(o.id)}?t=${encodeURIComponent(o.trackToken)}`} className="btn-line"><ITruck size={16} /> {ar ? "تتبّع الطلب" : "Track order"}</Link>
                        )}
                        <a href={`https://wa.me/${storeWa}?text=${encodeURIComponent((ar ? "استفسار عن الطلب " : "About order ") + (o.id || ""))}`} target="_blank" rel="noreferrer" className="btn-line"><IWhatsApp size={16} /> {ar ? "استفسار عن الطلب" : "Ask about this order"}</a>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </main>

      {invoiceFor && <InvoiceModal order={invoiceFor} store={storeSettings} onClose={() => setInvoiceFor(null)} />}

      <style>{`
        .mo { max-width: 920px; margin: 0 auto; padding: clamp(28px, 5vw, 56px) clamp(16px, 4vw, 32px) 80px; }
        .mo-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin: 12px 0 36px; }
        .mo-head h1 { font-size: clamp(34px, 5.5vw, 60px); line-height: 1.15; margin: 0; }
        .mo-head span { color: var(--text-2); font-size: 13px; padding-bottom: 10px; }
        .mo-list { display: grid; gap: 14px; }
        .mo-card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-lg); overflow: hidden; transition: border-color .25s; }
        .mo-card:hover, .mo-card.is-open { border-color: var(--line-strong); }
        .mo-top { width: 100%; display: flex; align-items: center; gap: 18px; padding: 20px 22px; background: none; border: none; cursor: pointer; text-align: start; font-family: inherit; color: inherit; }
        .mo-meta { flex: 1; min-width: 0; }
        .mo-id { font-weight: 600; font-size: 15px; letter-spacing: .02em; }
        .mo-date { color: var(--text-3); font-size: 12px; margin-top: 4px; }
        .mo-thumbs { display: flex; }
        .mo-thumbs img { width: 40px; height: 50px; object-fit: cover; border-radius: 3px; border: 2px solid var(--surface); margin-inline-start: -10px; background: var(--surface-2); }
        .mo-thumbs img:first-child { margin-inline-start: 0; }
        .mo-status { display: inline-flex; align-items: center; gap: 7px; font-size: 12px; font-weight: 500; padding: 5px 11px; border-radius: var(--radius); white-space: nowrap; }
        .mo-status i { width: 6px; height: 6px; border-radius: 50%; }
        .mo-total { font-weight: 600; font-size: 16px; min-width: 90px; text-align: end; }
        .mo-chev { color: var(--text-3); transition: transform .3s var(--ease); display: flex; }
        .mo-card.is-open .mo-chev { transform: rotate(180deg); }
        .mo-steps { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; padding: 0 22px 20px; }
        .mo-bar { display: block; height: 2px; background: var(--line); border-radius: 2px; position: relative; overflow: hidden; }
        .mo-step.is-done .mo-bar { background: var(--text); }
        .mo-lbl { display: block; font-size: 11px; color: var(--text-3); margin-top: 8px; }
        .mo-step.is-done .mo-lbl { color: var(--text); }
        .mo-body { border-top: 1px solid var(--line); padding: 8px 22px 22px; animation: moIn .35s var(--ease); }
        @keyframes moIn { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
        .mo-item { display: flex; align-items: center; gap: 14px; padding: 14px 0; border-bottom: 1px solid var(--line); }
        .mo-img { width: 52px; height: 64px; border-radius: 3px; overflow: hidden; background: var(--surface-2); flex-shrink: 0; }
        .mo-img img { width: 100%; height: 100%; object-fit: cover; }
        .mo-name { font-weight: 500; font-size: 14px; }
        .mo-sub { color: var(--text-3); font-size: 12px; margin-top: 4px; }
        .mo-sw { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-inline-end: 4px; vertical-align: middle; border: 1px solid var(--line-strong); }
        .mo-price { font-weight: 500; font-size: 14px; }
        .mo-rows { margin: 10px 0 0; }
        .mo-rows > div { display: flex; gap: 20px; padding: 12px 0; border-bottom: 1px solid var(--line); font-size: 13px; }
        .mo-rows dt { width: 90px; flex-shrink: 0; color: var(--text-3); }
        .mo-rows dd { margin: 0; color: var(--text); flex: 1; min-width: 0; }
        .mo-rows small { display: block; color: var(--text-3); margin-top: 4px; }
        .mo-sum { border-bottom: none !important; font-size: 15px !important; }
        .mo-sum dd { font-weight: 600; }
        .mo-actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 18px; }
        .mo-actions > * { flex: 1 1 180px; justify-content: center; }
        .mo-empty { text-align: center; padding: 64px 20px; color: var(--text-3); display: flex; flex-direction: column; align-items: center; gap: 12px; border-top: 1px solid var(--line); }
        .mo-empty h3 { font-size: 26px; color: var(--text); margin: 6px 0 0; }
        .mo-empty p { margin: 0 0 10px; }
        @media (max-width: 640px) {
          .mo-top { flex-wrap: wrap; gap: 10px 14px; padding: 18px; }
          .mo-meta { flex-basis: calc(100% - 40px); }
          .mo-thumbs { order: 3; }
          .mo-status { order: 4; }
          .mo-total { order: 5; margin-inline-start: auto; min-width: 0; }
          .mo-chev { order: 2; }
          .mo-steps { padding: 0 18px 18px; }
          .mo-lbl { font-size: 10px; }
          .mo-body { padding: 4px 18px 18px; }
        }
      `}</style>
    </div>
  );
}
