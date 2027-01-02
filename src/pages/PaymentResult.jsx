import React, { useContext, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiFetch } from "../api";
import { CartContext } from "../context/CartContext";
import { useLang } from "../context/LanguageContext";

/**
 * Where Stripe sends the customer back.
 *   /payment/success?order=..&t=..  → wait for the webhook to mark the order PAID
 *   /payment/cancel?order=..&t=..   → cancel the pending order (frees stock); cart is kept
 */
export default function PaymentResult({ outcome }) {
  const [params] = useSearchParams();
  const orderId = params.get("order") || "";
  const token = params.get("t") || "";
  const cartCtx = useContext(CartContext);
  const { lang } = useLang();
  const isAr = lang === "ar";
  // checking | paid | pending | failed | canceled
  const [state, setState] = useState(outcome === "cancel" ? "canceling" : "checking");

  useEffect(() => {
    if (!orderId || !token) { setState("failed"); return; }

    if (outcome === "cancel") {
      apiFetch("/api/payments/cancel", { method: "POST", body: { orderId, token } })
        .finally(() => setState("canceled"));
      return;
    }

    // Mamo's failed-attempt redirect: show it, but leave the order open so the customer can retry.
    if (outcome === "failed") { setState("failed"); return; }

    // The webhook usually lands within a few seconds; poll for up to ~30s.
    let stopped = false;
    let tries = 0;
    const poll = async () => {
      if (stopped) return;
      tries += 1;
      try {
        const s = await apiFetch(`/api/payments/status/${encodeURIComponent(orderId)}?t=${encodeURIComponent(token)}`);
        if (s.paymentStatus === "PAID") {
          if (cartCtx?.clearCart) cartCtx.clearCart();
          localStorage.removeItem("cart");
          setState("paid");
          return;
        }
        if (s.paymentStatus === "CARD_EXPIRED" || s.paymentStatus === "CARD_CANCELED") { setState("failed"); return; }
      } catch { /* keep polling */ }
      if (tries >= 15) { setState("pending"); return; }
      setTimeout(poll, 2000);
    };
    poll();
    return () => { stopped = true; };
  }, [orderId, token, outcome]);

  const TEXT = {
    checking:  { icon: "⏳", ar: "جاري التأكد من الدفع...", en: "Confirming your payment..." },
    canceling: { icon: "⏳", ar: "لحظة...", en: "One moment..." },
    paid:      { icon: "✅", ar: "تم الدفع بنجاح! طلبك قيد التجهيز.", en: "Payment successful! Your order is being prepared." },
    pending:   { icon: "🕐", ar: "لسا ما وصلنا تأكيد الدفع. إذا انخصم المبلغ، طلبك رح يتأكد خلال دقائق.", en: "We haven't received confirmation yet. If you were charged, your order will be confirmed in a few minutes." },
    failed:    { icon: "❌", ar: "ما تم الدفع. ما انخصم منك شي.", en: "Payment didn't go through. You were not charged." },
    canceled:  { icon: "↩️", ar: "ألغيت الدفع. سلتك لسا محفوظة.", en: "Payment canceled. Your cart is still saved." },
  }[state];

  const btn = { display: "inline-block", background: "var(--ink)", color: "var(--on-ink)", borderRadius: "var(--radius)", padding: "12px 24px", fontWeight: 800, fontSize: 14, textDecoration: "none" };
  const btnLight = { ...btn, background: "var(--tint)", color: "var(--text)" };

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg)", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, fontFamily: "var(--font-body)", direction: isAr ? "rtl" : "ltr" }}>
      <div style={{ background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", padding: "36px 28px", maxWidth: 440, width: "100%", textAlign: "center" }}>
        <div style={{ fontSize: 56, marginBottom: 12 }}>{TEXT.icon}</div>
        <h1 style={{ fontSize: 19, fontWeight: 900, color: "var(--text)", margin: "0 0 10px", lineHeight: 1.6 }}>{isAr ? TEXT.ar : TEXT.en}</h1>
        {orderId && <div style={{ fontSize: 13, color: "var(--text-3)", marginBottom: 24 }}>{isAr ? "رقم الطلب" : "Order"}: {orderId}</div>}
        <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          {(state === "canceled" || state === "failed") && <Link to="/cart" style={btn}>{isAr ? "رجوع للسلة" : "Back to cart"}</Link>}
          {(state === "paid" || state === "pending") && <Link to="/my-orders" style={btn}>{isAr ? "طلباتي" : "My orders"}</Link>}
          <Link to="/home" style={btnLight}>{isAr ? "الرئيسية" : "Home"}</Link>
        </div>
      </div>
    </div>
  );
}
