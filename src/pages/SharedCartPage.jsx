import React, { useContext, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiFetch } from "../api";
import { fmt, prodName } from "../Theme";
import MiniNav from "../components/MiniNav";
import { useLang } from "../context/LanguageContext";
import { CartContext } from "../context/CartContext";

const card = {
  background: "var(--surface)",
  border: "1px solid var(--line)",
  borderRadius: "var(--radius-lg)",
  padding: 20,
  display: "grid",
  gap: 14,
};

// A shared cart: someone else built this cart and wants you to pay for it.
// The page shows what is in it at today's prices. "Pay from this cart" copies it
// into your own cart, and the checkout then sends the link with the order.
export default function SharedCartPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { lang } = useLang();
  const ar = lang === "ar";
  const { cart, setCart } = useContext(CartContext);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    setData(null);
    setError("");
    apiFetch(`/api/shared-carts/${encodeURIComponent(token)}`)
      .then((d) => { if (alive) setData(d); })
      .catch((e) => { if (alive) setError(e?.message || "الرابط غير صحيح"); });
    return () => { alive = false; };
  }, [token]);

  const items = data?.items || [];
  const available = items.filter((it) => it.available);
  const status = data?.status;

  const payFromThis = () => {
    if (!available.length) return;
    if (cart?.length && !window.confirm(ar
      ? "سلتك الحالية بتنمسح وتنحط مكانها سلة هذا الرابط. تكمل؟"
      : "Your current cart will be replaced with this one. Continue?")) return;
    setCart(available.map((it) => ({
      id: it.id,
      name: it.name,
      nameEn: it.nameEn,
      price: it.price,
      image: it.image,
      category: it.category,
      weight: it.weight,
      variantSummary: it.variantSummary,
      qty: it.qty,
    })));
    localStorage.setItem("kx_shared_token", token);
    navigate("/cart");
  };

  const closedMsg = status === "ordered"
    ? (ar ? "هذي السلة انطلبت قبل، والرابط صار مسكّر." : "This cart was already paid for, so the link is closed.")
    : status === "expired"
      ? (ar ? "انتهت صلاحية هذا الرابط." : "This link has expired.")
      : "";

  return (
    <div dir={ar ? "rtl" : "ltr"} style={{ minHeight: "100vh", background: "var(--bg)", color: "var(--text)" }}>
      <MiniNav backTo="/home" />
      <main style={{ maxWidth: 760, margin: "0 auto", padding: "28px 16px 60px", display: "grid", gap: 18 }}>
        <div className="eyebrow">{ar ? "سلة مشتركة" : "Shared cart"}</div>
        <h1 className="display" style={{ margin: 0 }}>{ar ? "ادفع من هذي السلة" : "Pay from this cart"}</h1>

        {error && <div style={card}>{error}</div>}
        {!error && !data && <div style={card}>{ar ? "جاري التحميل..." : "Loading..."}</div>}

        {data && closedMsg && (
          <div style={card}>
            <span>{closedMsg}</span>
            <div><Link to="/home" className="btn-line">{ar ? "تسوّق" : "Shop"}</Link></div>
          </div>
        )}

        {data && status === "open" && (
          <div style={card}>
            {items.map((it, i) => (
              <div key={`${it.id}-${i}`} style={{ display: "grid", gridTemplateColumns: "64px 1fr auto", gap: 12, alignItems: "center", opacity: it.available ? 1 : 0.55 }}>
                <div style={{ width: 64, height: 64, borderRadius: "var(--radius)", overflow: "hidden", border: "1px solid var(--line)", background: "var(--surface-2)" }}>
                  {it.image && <img src={it.image} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600 }}>{prodName({ name: it.name, nameEn: it.nameEn })}</div>
                  <div style={{ fontSize: 13, color: "var(--text-2)" }}>
                    {ar ? "الكمية" : "Qty"} {it.qty}
                    {(it.variantSummary || []).map((v, j) => <span key={j}> · {v.group}: {v.value}</span>)}
                  </div>
                </div>
                <div style={{ fontWeight: 600, textAlign: "end" }}>
                  {it.available ? fmt(it.price * it.qty) : (ar ? "غير متوفر حالياً" : "Unavailable")}
                </div>
              </div>
            ))}

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid var(--line)", paddingTop: 14, fontWeight: 700 }}>
              <span>{ar ? "المجموع قبل التوصيل والكوبونات" : "Subtotal before delivery and coupons"}</span>
              <span>{fmt(data.subtotal)}</span>
            </div>

            <button onClick={payFromThis} disabled={!available.length} className="btn-ink" style={{ justifyContent: "center" }}>
              {ar ? "ادفع من هذي السلة" : "Pay from this cart"}
            </button>
            <p style={{ margin: 0, fontSize: 12, color: "var(--text-2)" }}>
              {ar
                ? "تقدر تعدّل السلة قبل ما تأكد الطلب. الطلب بيظهر بسجل مشتريات صاحبة السلة، والرابط يتسكّر بعد أول طلب."
                : "You can change the cart before you confirm. The order shows in the owner's history, and the link closes after one order."}
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
