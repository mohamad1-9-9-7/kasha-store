import React, { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { apiFetch } from "../api";
import MiniNav from "../components/MiniNav";
import { useLang } from "../context/LanguageContext";
import { useSettings } from "../hooks/useSettings";
import { usePageTitle } from "../hooks/usePageTitle";
import { fmt, prodName } from "../Theme";
import { ISearch, ICheck, IWhatsApp, IArrow } from "../components/ui/icons";

const STEPS = ["NEW", "PROCESSING", "SHIPPED", "DELIVERED"];
const LABELS = {
  ar: { NEW: "استلمنا الطلب", PROCESSING: "عم نجهّزه", SHIPPED: "بالطريق", DELIVERED: "وصل", CANCELED: "ملغي" },
  en: { NEW: "Received", PROCESSING: "Preparing", SHIPPED: "On the way", DELIVERED: "Delivered", CANCELED: "Canceled" },
};

const fmtTime = (ts, lang) => {
  try {
    return new Date(ts).toLocaleString(lang === "ar" ? "ar-AE" : "en-AE", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  } catch { return ""; }
};

/** /track/:id?t=token — public order tracking. The token comes from the
 *  confirmation link; without it the server returns 404. */
export default function TrackOrder() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const token = params.get("t") || "";
  const { lang } = useLang();
  const { settings } = useSettings();
  const isAr = lang === "ar";
  const L = LABELS[isAr ? "ar" : "en"];
  usePageTitle(isAr ? "تتبّع الطلب" : "Track order");

  const [order, setOrder] = useState(null);
  const [state, setState] = useState("loading"); // loading | ok | missing

  useEffect(() => {
    let alive = true;
    const load = () =>
      apiFetch(`/api/orders/track/${encodeURIComponent(id)}?t=${encodeURIComponent(token)}`)
        .then((o) => { if (alive) { setOrder(o); setState("ok"); } })
        .catch(() => { if (alive) setState((s) => (s === "ok" ? s : "missing")); });
    load();
    const timer = setInterval(load, 60_000); // keep it fresh while the page is open
    return () => { alive = false; clearInterval(timer); };
  }, [id, token]);

  const wa = String(settings.whatsapp || "").replace(/\D/g, "");
  const box = { background: "var(--glass-bg)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", padding: "22px 24px" };

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg)", fontFamily: "var(--font-body)", direction: isAr ? "rtl" : "ltr" }}>
      <MiniNav backTo="/home" />
      <main style={{ maxWidth: 640, margin: "0 auto", padding: "clamp(28px, 5vw, 56px) 16px 80px", display: "grid", gap: 14 }}>
        <div className="eyebrow">{isAr ? "تتبّع الطلب" : "Order tracking"}</div>
        {state === "loading" && <div style={{ ...box, textAlign: "center", color: "var(--text-3)" }}>{isAr ? "جاري التحميل…" : "Loading…"}</div>}

        {state === "missing" && (
          <div style={{ ...box, textAlign: "center", lineHeight: 1.9 }}>
            <div style={{ display: "flex", justifyContent: "center", color: "var(--text-3)" }}><ISearch size={32} sw={1.2} /></div>
            <div className="display" style={{ fontSize: 24, margin: "8px 0 4px" }}>{isAr ? "ما لقينا الطلب" : "Order not found"}</div>
            <div style={{ color: "var(--text-2)", fontSize: 14 }}>
              {isAr ? "تأكد إنك فتحت الرابط كامل من رسالة التأكيد." : "Make sure you opened the full link from your confirmation."}
            </div>
            <Link to="/my-orders" className="link-u" style={{ display: "inline-block", marginTop: 12 }}>
              {isAr ? "طلباتي" : "My orders"}
            </Link>
          </div>
        )}

        {state === "ok" && order && (() => {
          const canceled = order.status === "CANCELED";
          const idx = STEPS.indexOf(order.status);
          const whenOf = (st) => [...(order.statusHistory || [])].reverse().find((h) => h.status === st)?.at;
          return (
            <>
              <div style={{ padding: "4px 0 10px" }}>
                <div style={{ fontSize: 13, color: "var(--text-3)", direction: "ltr", textAlign: isAr ? "right" : "left" }}>{order.id}</div>
                <h1 className="display" style={{ margin: "8px 0 6px", fontSize: "clamp(34px, 6vw, 52px)", lineHeight: 1.15, color: canceled ? "var(--bad)" : "var(--text)" }}>
                  {L[order.status] || order.status}
                </h1>
                {order.firstName && (
                  <div style={{ color: "var(--text-2)", fontSize: 14 }}>
                    {isAr ? `أهلا ${order.firstName}` : `Hi ${order.firstName}`}{order.city ? ` — ${order.city}` : ""}
                  </div>
                )}
                {order.deliveryDate && (
                  <div style={{ marginTop: 8, fontSize: 14, color: "var(--text)" }}>{order.deliveryDate}{order.deliverySlot ? ` · ${order.deliverySlot}` : ""}
                  </div>
                )}
              </div>

              {!canceled && (
                <div style={{ ...box, display: "grid", gap: 0 }}>
                  {STEPS.map((st, i) => {
                    const done = i <= idx;
                    const at = whenOf(st);
                    return (
                      <div key={st} style={{ display: "flex", gap: 14, alignItems: "stretch" }}>
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                          <div style={{ width: 24, height: 24, borderRadius: "50%", background: done ? "var(--ink)" : "transparent", border: done ? "none" : "1px solid var(--line-strong)", color: "var(--on-ink)", display: "flex", alignItems: "center", justifyContent: "center", transition: "background .3s" }}>
                            {done && <ICheck size={13} sw={2} />}
                          </div>
                          {i < STEPS.length - 1 && <div style={{ width: 1, flex: 1, minHeight: 28, background: i < idx ? "var(--text)" : "var(--line)" }} />}
                        </div>
                        <div style={{ paddingBottom: 18 }}>
                          <div style={{ fontWeight: done ? 600 : 400, color: done ? "var(--text)" : "var(--text-3)", fontSize: 15, lineHeight: "24px" }}>{L[st]}</div>
                          {done && at && <div style={{ fontSize: 12, color: "var(--text-3)", marginTop: 2 }}>{fmtTime(at, lang)}</div>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {(order.trackingNumber || order.trackingUrl) && (
                <div style={{ ...box, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <div>
                    <div style={{ fontSize: 13, color: "var(--text-2)" }}>{isAr ? "رقم الشحنة" : "Tracking number"}</div>
                    <div style={{ fontWeight: 600, direction: "ltr" }}>{order.trackingNumber || "—"}</div>
                  </div>
                  {order.trackingUrl && (
                    <a href={order.trackingUrl} target="_blank" rel="noreferrer noopener"
                      className="btn-ink" style={{ padding: "10px 18px", fontSize: 13 }}>
                      {isAr ? "تتبّع عند شركة الشحن" : "Track with courier"} <IArrow size={14} />
                    </a>
                  )}
                </div>
              )}

              <div style={{ ...box, display: "grid", gap: 10 }}>
                {(order.items || []).map((it, i) => (
                  <div key={i} style={{ display: "flex", gap: 12, alignItems: "center" }}>
                    <div style={{ width: 44, height: 54, borderRadius: 3, overflow: "hidden", background: "var(--surface-2)", flexShrink: 0 }}>
                      {it.image && <img src={it.image} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} onError={(e) => (e.currentTarget.style.display = "none")} />}
                    </div>
                    <div style={{ flex: 1, fontSize: 14, fontWeight: 500 }}>{prodName(it)}</div>
                    <div style={{ fontSize: 13, color: "var(--text-2)" }}>× {it.qty}</div>
                  </div>
                ))}
                <div style={{ borderTop: "1px solid var(--line)", paddingTop: 12, display: "flex", justifyContent: "space-between", fontWeight: 600 }}>
                  <span>{isAr ? "الإجمالي" : "Total"}</span>
                  <span>{fmt(order.totals?.grandTotal || 0)}</span>
                </div>
              </div>

              {wa && (
                <a href={`https://wa.me/${wa}?text=${encodeURIComponent((isAr ? "استفسار عن الطلب " : "Question about order ") + order.id)}`}
                  target="_blank" rel="noreferrer"
                  className="btn-line" style={{ justifyContent: "center" }}><IWhatsApp size={16} /> {isAr ? "سؤال عن الطلب؟ واتساب" : "Questions? WhatsApp us"}
                </a>
              )}
            </>
          );
        })()}
      </main>
    </div>
  );
}
