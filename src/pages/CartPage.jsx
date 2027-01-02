import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CartContext, lineKey } from "../context/CartContext";
import { apiFetch } from "../api";
import { C, shadow, inputBase, focusIn, focusOut, safeParse, fmt, fmtPrice, prodName } from "../Theme";
import FlowPrice from "../components/FlowPrice";
import MiniNav from "../components/MiniNav";
import { useToast } from "../context/ToastContext";
import { useLang } from "../context/LanguageContext";
import { useWishlist } from "../context/WishlistContext";
import { T } from "../i18n";
import { useProducts } from "../hooks/useProducts";
import { useSettings } from "../hooks/useSettings";
import { validateCouponCode } from "../hooks/useCoupons";
import InvoiceModal from "../components/InvoiceModal";
import TruckSuccess from "../components/TruckSuccess";
import { trackEvent } from "../components/AnalyticsPixels";
import { useCheckout, previewCouponDiscount } from "../hooks/useCheckout";
import { useAlsoBought, mergeSuggestions } from "../hooks/useAlsoBought";
import { IUser, IBox, IBag } from "../components/ui/icons";

/* ─────────── ثوابت ─────────── */
const EMIRATES = [
  { value: "abu-dhabi",      label: "أبوظبي",      labelEn: "Abu Dhabi" },
  { value: "dubai",          label: "دبي",          labelEn: "Dubai" },
  { value: "sharjah",        label: "الشارقة",      labelEn: "Sharjah" },
  { value: "ajman",          label: "عجمان",        labelEn: "Ajman" },
  { value: "umm-al-quwain",  label: "أم القيوين",  labelEn: "Umm Al Quwain" },
  { value: "ras-al-khaimah", label: "رأس الخيمة",  labelEn: "Ras Al Khaimah" },
  { value: "fujairah",       label: "الفجيرة",      labelEn: "Fujairah" },
];

const S = {
  card: { background: "linear-gradient(145deg, var(--gl-hi), var(--gl) 42%, var(--gl-lo))", backdropFilter: "blur(18px) saturate(170%)", WebkitBackdropFilter: "blur(18px) saturate(170%)", borderRadius: 16, border: "1px solid var(--gl-edge)", boxShadow: `inset 0 1px 0 var(--gl-hi), var(--gl-shadow)`, padding: "22px" },
  lbl:  { display: "block", marginBottom: 6, fontWeight: 600, fontSize: 14, color: "var(--text-2)" },
};

/* ════════════════════════════════════ COMPONENT ════════════════════════════════════ */
/* رسالة الواتساب للدفع الأونلاين: المنتجات + أسعارها + المجموع، بأرقام السيرفر الرسمية */
function buildOnlineOrderMessage(order, { isAr, name }) {
  const tt = order?.totals || {};
  const money = (v) => fmt(Number(v) || 0);
  const itemLines = (order?.items || []).map((it) => {
    const opts = (it.variantSummary || []).map((v) => v.value).filter(Boolean).join("، ");
    const label = `${it.name || ""}${opts ? ` (${opts})` : ""}`;
    return `• ${label} × ${it.qty} — ${money((Number(it.price) || 0) * (Number(it.qty) || 1))}`;
  });
  const discount = (Number(tt.couponDiscount) || 0) + (Number(tt.bundleDiscount) || 0) + (Number(tt.pointsDiscount) || 0);
  const head = [
    isAr ? "مرحبا، بدي أدفع أونلاين للطلب:" : "Hi, I'd like to pay online for my order:",
    `${isAr ? "رقم الطلب" : "Order"}: ${order?.id || ""}`,
    name ? `${isAr ? "الاسم" : "Name"}: ${name}` : null,
  ];
  const totals = [
    `${isAr ? "المجموع الفرعي" : "Subtotal"}: ${money(tt.subtotal)}`,
    discount > 0 ? `${isAr ? "الخصم" : "Discount"}: -${money(discount)}` : null,
    `${isAr ? "التوصيل" : "Delivery"}: ${Number(tt.shippingFee) > 0 ? money(tt.shippingFee) : (isAr ? "مجاني" : "Free")}`,
    Number(tt.vatAmount) > 0 ? `${isAr ? "الضريبة" : "VAT"}: ${money(tt.vatAmount)}` : null,
    `${isAr ? "إجمالي الفاتورة" : "Invoice total"}: ${money(tt.grandTotal)}`,
  ];
  return [...head.filter(Boolean), "", ...itemLines, "", ...totals.filter(Boolean)].join("\n");
}

export default function CartPage() {
  const navigate  = useNavigate();
  const toast     = useToast();
  const cartCtx   = useContext(CartContext);
  const { lang }  = useLang();
  const { toggle: wishlistToggle, isWishlisted } = useWishlist();
  const { products: allProducts } = useProducts();
  const { settings: storeSettings } = useSettings();

  const t  = k => T[lang]?.[k] ?? T.ar[k] ?? k;
  const isAr = lang === "ar";
  const dir  = isAr ? "rtl" : "ltr";

  /* ── سلة ── */
  const [localCart, setLocalCart] = useState(() => safeParse("cart", []));
  const items = cartCtx?.cart?.length ? cartCtx.cart : localCart;

  const setItems = (next) => {
    const val = typeof next === "function" ? next(items) : next;
    if (cartCtx?.setCart) cartCtx.setCart(val);
    setLocalCart(val);
    localStorage.setItem("cart", JSON.stringify(val));
  };

  /* ── حالات ── */
  const [form, setForm]     = useState({ name: "", phone: "", email: "", city: "", address: "", notes: "", payMethod: "cash", transferRef: "", deliveryDate: "", deliverySlot: "" });
  const [slotData, setSlotData] = useState(null); // { enabled, days: [{date, slots}] }
  const [loading, setLoading] = useState(false);
  const [couponInput, setCouponInput]     = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponError, setCouponError]     = useState("");
  const [redeemPoints, setRedeemPoints]   = useState(false);

  /* ── سلة مشتركة: شارك سلتك برابط، أو ادفع من سلة شخص ثاني ── */
  const [sharedToken, setSharedToken] = useState(() => localStorage.getItem("kx_shared_token") || "");
  const [shareLink, setShareLink]     = useState("");
  const [sharing, setSharing]         = useState(false);
  const [locationData, setLocationData]   = useState(null); // { lat, lng, address }
  const [locLoading, setLocLoading]       = useState(false);
  const [hoverImg, setHoverImg]           = useState(null); // { src, x, y }
  const [invoiceOrder, setInvoiceOrder]   = useState(null);
  const [truckData, setTruckData]         = useState(null); // { orderId, count }

  const user          = safeParse("user");
  const userPoints    = user?.points || 0;

  /* ── حسابات السلة (الشحن، الخصم، النقاط، الضريبة) — src/hooks/useCheckout.js ── */
  const {
    FREE_SHIP_THRESHOLD, MIN_ORDER_AMOUNT, SHIPPING_FEE,
    POINTS_ENABLED, POINTS_PER_AED, POINTS_REDEEM_RATE, POINTS_REDEEM_VALUE,
    VAT_ENABLED, VAT_PERCENT, VAT_INCLUDED,
    maxRedeemSets, pointsDiscount,
    subtotal, enrichedItems, totalWeight, shipCalc, dynamicShippingFee,
    afterDisc, vatAmount, grandTotal,
    zoneFreeOver, toFreeShip, freeShipPct, isFreeShip,
  } = useCheckout({ items, allProducts, storeSettings, emirate: form.city, couponDiscount, redeemPoints, userPoints });


  /* ── تعبئة بيانات المستخدم ── */
  useEffect(() => {
    if (user) {
      const em = EMIRATES.find(e => e.label === user.city || e.labelEn === user.city);
      setForm(f => ({ ...f, name: user.name || "", phone: user.phone || "", email: user.email || "", city: em?.value || "", address: user.address || "" }));
    }
  }, []);

  // Card option shows only when the server has Stripe keys
  const [cardEnabled, setCardEnabled] = useState(false);
  // Payment methods the owner turned on in Settings → Payments.
  const payOptions = [
    ...(storeSettings.cashEnabled !== false ? [{ val: "cash", label: t("cart_cash"), desc: isAr ? "ادفع عند استلام طلبك" : "Pay on delivery" }] : []),
    ...(storeSettings.bankEnabled !== false ? [{ val: "bank", label: t("cart_bank"), desc: isAr ? "حوّل المبلغ للحساب المذكور" : "Transfer to the account below" }] : []),
    ...(cardEnabled ? [{ val: "card", label: isAr ? "دفع أونلاين" : "Pay online", desc: isAr ? "نرسل لك رابط الدفع عبر واتساب" : "We send you the payment link on WhatsApp" }] : []),
  ];
  const payKey = payOptions.map((o) => o.val).join(",");
  useEffect(() => {
    if (payOptions.length && !payOptions.some((o) => o.val === form.payMethod)) setForm((f) => ({ ...f, payMethod: payOptions[0].val }));
  }, [payKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    apiFetch("/api/payments/config").then(c => setCardEnabled(!!c?.card)).catch(() => {});
  }, []);

  useEffect(() => {
    apiFetch("/api/delivery/slots")
      .then(data => setSlotData(data))
      .catch(() => setSlotData({ enabled: false, days: [] }));
  }, []);

  /* ── حسابات ── */
  const set      = k => e => setForm(f => ({ ...f, [k]: e.target.value }));
  // Lines are found by lineKey (product + chosen options), not by product id alone.
  const inc      = key => setItems(arr => arr.map(it => lineKey(it) === key ? { ...it, qty: (it.qty || 1) + 1 } : it));
  const dec      = key => setItems(arr => arr.map(it => lineKey(it) === key ? { ...it, qty: Math.max(1, (it.qty || 1) - 1) } : it));
  const remove   = key => setItems(arr => arr.filter(it => lineKey(it) !== key));
  // Share this cart as a link. The server keeps only a hash of the link.
  const shareCart = async () => {
    if (!localStorage.getItem("token")) {
      toast?.(isAr ? "سجّل دخولك عشان تشارك السلة" : "Log in to share your cart", "info");
      navigate("/user-login");
      return;
    }
    setSharing(true);
    try {
      const r = await apiFetch("/api/shared-carts", {
        method: "POST",
        body: { items: (items || []).map(it => ({ id: it.id, name: it.name, qty: Number(it.qty) || 1, variantSummary: it.variantSummary || [] })) },
      });
      setShareLink(`${window.location.origin}/shared/${r.token}`);
    } catch (e) {
      toast(e?.message || (isAr ? "ما قدرنا ننشئ الرابط" : "Could not create the link"), "error");
    } finally { setSharing(false); }
  };

  const copyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareLink);
      toast(isAr ? "تم نسخ الرابط" : "Link copied", "info");
    } catch {
      toast(isAr ? "ما قدرنا ننسخ، انسخه يدوياً" : "Could not copy, copy it manually", "error");
    }
  };

  const clearCart = () => {
    if (cartCtx?.clearCart) cartCtx.clearCart();
    else { setLocalCart([]); localStorage.removeItem("cart"); }
  };

  /* ── Save for Later ── */
  const saveForLater = (it) => {
    wishlistToggle(it);
    remove(lineKey(it));
    const nm = prodName(it);
    toast(isAr ? `${nm} محفوظ للمفضلة` : `${nm} saved to wishlist`, "success");
  };

  /* ── كوبون — التحقق على السيرفر، السيرفر يعيد الحساب وقت إرسال الطلب ── */
  const applyCoupon = async () => {
    const code = couponInput.trim();
    if (!code) return;
    try {
      const c = await validateCouponCode(code);
      const subtotalNum = Number(subtotal) || 0;
      const minOrder = Number(c.minOrder) || 0;
      const discount = previewCouponDiscount(c, subtotalNum);
      if (subtotalNum < minOrder) {
        setCouponError(isAr ? `الحد الأدنى للطلب ${fmt(minOrder)}` : `Minimum order ${fmt(minOrder)}`);
        setAppliedCoupon(null); setCouponDiscount(0);
        return;
      }
      setCouponError("");
      setAppliedCoupon(c);
      setCouponDiscount(discount);
      toast(`${isAr ? "تم تطبيق الكوبون! وفّرت" : "Coupon applied! You saved"} ${fmt(discount)}`, "success");
    } catch (e) {
      setCouponError(e?.message || (isAr ? "رمز الكوبون غير صحيح" : "Invalid coupon code"));
      setAppliedCoupon(null);
      setCouponDiscount(0);
    }
  };
  const removeCoupon = () => { setAppliedCoupon(null); setCouponDiscount(0); setCouponInput(""); setCouponError(""); };

  /* ── تحديد الموقع ── */
  const pickLocation = () => {
    if (!navigator.geolocation) return toast(isAr ? "المتصفح لا يدعم تحديد الموقع" : "Browser doesn't support geolocation", "error");
    setLocLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        try {
          const res  = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&accept-language=${isAr ? "ar" : "en"}`);
          const data = await res.json();
          const addr = data.display_name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
          const road = [data.address?.road, data.address?.suburb, data.address?.city_district].filter(Boolean).join("، ");
          setLocationData({ lat, lng, address: addr });
          if (road) setForm(f => ({ ...f, address: road }));
          // تحديد الإمارة تلقائيًا
          const stateRaw = (data.address?.state || "").toLowerCase();
          const matched = EMIRATES.find(em =>
            stateRaw.includes(em.label) || stateRaw.includes(em.labelEn.toLowerCase())
          );
          if (matched) setForm(f => ({ ...f, city: matched.value }));
        } catch {
          setLocationData({ lat, lng, address: `${lat.toFixed(5)}, ${lng.toFixed(5)}` });
        }
        setLocLoading(false);
      },
      () => { toast(isAr ? "تعذّر الحصول على موقعك" : "Could not get your location", "error"); setLocLoading(false); }
    );
  };

  /* ── Abandoned cart ping — send to backend when cart has items + phone ── */
  useEffect(() => {
    const phone = (form.phone || "").replace(/\D/g, "");
    if (!phone || phone.length < 7 || !items?.length) return;
    // Only logged-in shoppers are saved (the server refuses guests), so skip guests here.
    if (!localStorage.getItem("token")) return;
    const handle = setTimeout(() => {
      apiFetch("/api/abandoned-carts", {
        method: "POST",
        body: {
          customer: {
            name: form.name,
            phone,
            email: (form.email || "").trim(),
            city: form.city,
            address: form.address,
          },
          items: (enrichedItems || []).map(it => ({
            id: it.id, name: it.name, price: Number(it.price) || 0,
            qty: Number(it.qty) || 1, image: it.image || "",
          })),
          subtotal,
        },
      }).catch(() => {});
    }, 4000);
    return () => clearTimeout(handle);
  }, [enrichedItems, form.phone, form.name, form.email, form.city, form.address, subtotal]);

  /* ── Upsell ── */
  // Real "bought together" data from orders first, then same-category products
  const cartIds = useMemo(() => (items || []).map(it => String(it.id)), [items]);
  const alsoIds = useAlsoBought(cartIds);
  const upsellProducts = useMemo(() => {
    const cats = [...new Set((items || []).map(it => it.category).filter(Boolean))];
    return mergeSuggestions({ allProducts, alsoIds, exclude: cartIds, categories: cats, max: 4 });
  }, [allProducts, items, alsoIds, cartIds]);

  /* ── إرسال الطلب ── */
  const submit = async () => {
    if (!items?.length)                                          return toast(isAr ? "السلة فارغة" : "Cart is empty", "error");
    if (MIN_ORDER_AMOUNT > 0 && subtotal < MIN_ORDER_AMOUNT)      return toast(isAr ? `الحد الأدنى للطلب ${fmt(MIN_ORDER_AMOUNT)}` : `Minimum order: ${fmt(MIN_ORDER_AMOUNT)}`, "error");
    if (!form.name || !form.phone || !form.city || !form.address) return toast(isAr ? "يرجى تعبئة جميع البيانات" : "Please fill in all fields", "error");
    if (form.payMethod === "bank" && !form.transferRef)          return toast(isAr ? "أدخل رقم مرجع التحويل" : "Enter transfer reference", "error");

    // ✅ التحقق من المخزون
    for (const it of items) {
      const p = allProducts.find(x => String(x.id) === String(it.id));
      if (!p) continue;
      const nm = prodName(p);
      if (Number.isFinite(p.stock)) {
        if (p.stock <= 0) return toast(isAr ? `"${nm}" نفذ من المخزون` : `"${nm}" is out of stock`, "error");
        if ((Number(it.qty) || 1) > p.stock) return toast(isAr ? `"${nm}": المتاح ${p.stock} فقط` : `"${nm}": only ${p.stock} available`, "error");
      }
    }
    setLoading(true);
    try {
      const orderId   = `ORD-${Date.now()}`;
      const isCard    = form.payMethod === "card";
      const cityObj   = EMIRATES.find(e => e.value === form.city);
      const cityLabel = isAr ? cityObj?.label : cityObj?.labelEn || form.city;
      const earned    = POINTS_ENABLED ? Math.floor(grandTotal * POINTS_PER_AED) : 0;

      // We send ONLY the inputs the server needs. The server recomputes
      // every monetary field (subtotal, discounts, shipping, VAT, totals,
      // points earned/redeemed) so the client can't tamper with prices.
      const createdOrder = await apiFetch("/api/orders", {
        method: "POST",
        body: {
          id: orderId,
          customer: {
            name: form.name, phone: form.phone, email: (form.email || "").trim(),
            city: form.city, cityLabel,
            address: form.address, notes: form.notes,
            location: locationData ? { lat: locationData.lat, lng: locationData.lng } : null,
          },
          items: (items || []).map(it => ({
            id: it.id,
            qty: Number(it.qty) || 1,
            // Pass weight so server can compute shipping per zone (informational; price is from DB)
            weight: Number(it.weight) || 0,
            image: it.image || "",
            category: it.category || "",
            variantSummary: it.variantSummary || [],
          })),
          couponCode: appliedCoupon?.code || null,
          redeemPoints: !!redeemPoints,
          sharedToken: sharedToken || null,
          deliveryDate: form.deliveryDate || null,
          deliverySlot: form.deliverySlot || null,
          payment: {
            method: form.payMethod,
            transferRef: form.payMethod === "bank" ? form.transferRef : "",
          },
        },
      });

      // Server applies coupon usage + user points inside the order transaction.
      // No need to call /api/coupons/:code/use or PUT /users/:id/points from here.

      // Refresh local user.points using the server-authoritative values from the response
      if (user && createdOrder?.loyaltyPoints) {
        const earnedSrv  = Number(createdOrder.loyaltyPoints.earned)   || 0;
        const redeemedSrv = Number(createdOrder.loyaltyPoints.redeemed) || 0;
        const newPoints = Math.max(0, (userPoints - redeemedSrv) + earnedSrv);
        localStorage.setItem("user", JSON.stringify({ ...user, points: newPoints }));
      }

      // The server has locked the shared link to this order, so the link is spent now.
      localStorage.removeItem("kx_shared_token");
      setSharedToken("");

      // 💳 دفع أونلاين: الطلب انحفظ (بانتظار الدفع)، ونفتح واتساب المتجر برسالة فيها
      // المنتجات والأسعار والمجموع. المتجر يرسل رابط الدفع للزبون من الواتساب.
      if (isCard) {
        const waNum = String(storeSettings.whatsapp || "").replace(/\D/g, "");
        clearCart();
        if (waNum) {
          const msg = buildOnlineOrderMessage(createdOrder, { isAr, name: form.name });
          window.location.href = `https://wa.me/${waNum}?text=${encodeURIComponent(msg)}`;
        } else {
          toast(isAr ? "رقم واتساب المتجر غير مضبوط، تواصل مع الإدارة" : "Store WhatsApp is not set", "error");
        }
        return;
      }

      clearCart();

      // Analytics: Purchase event — use server's grandTotal so it matches what the user paid
      try {
        trackEvent("Purchase", {
          value: Number(createdOrder?.totals?.grandTotal) || (isFreeShip ? grandTotal : grandTotal + dynamicShippingFee),
          currency: "AED",
          content_ids: (items || []).map((it) => String(it.id)),
          content_type: "product",
          num_items: items.length,
        });
      } catch {}

      // 🚚 شاشة الشاحنة أول شي — بعدين الفاتورة والرسالة
      // The server is the source of truth for points: it awards them on goods only (not shipping),
      // so the message uses its number when it sent one.
      const shownEarned = createdOrder?.loyaltyPoints ? (Number(createdOrder.loyaltyPoints.earned) || 0) : earned;
      setTruckData({
        orderId,
        count: items.length,
        pendingInvoice: createdOrder || null,
        earnedMsg: user && shownEarned > 0 ? (isAr ? `ربحت ${shownEarned} نقطة من هالطلب` : `You earned ${shownEarned} points`) : "",
      });
    } catch (e) {
      console.error(e);
      // A link that is used, expired or wrong: forget it, so the next order is not tied to it.
      if (/رابط السلة/.test(e?.message || "")) { localStorage.removeItem("kx_shared_token"); setSharedToken(""); }
      toast(e?.message || (isAr ? "خطأ في الإرسال، حاول مرة أخرى" : "Submission error, try again"), "error");
    }
    finally { setLoading(false); }
  };

  const emirateLabel = em => isAr ? em.label : em.labelEn;

  /* ════ JSX ════ */
  return (
    <div style={{ minHeight: "100vh", background: "var(--bg)", fontFamily: "var(--font-body)", direction: dir }}>
      <style>{`
        @keyframes fadeUp   { from{opacity:0;transform:translateY(16px)} to{opacity:1;transform:translateY(0)} }
        @keyframes slideDown{ from{opacity:0;transform:translateY(-10px)} to{opacity:1;transform:translateY(0)} }
        @keyframes shimmer  { 0%{background-position:200% center} 100%{background-position:-200% center} }
        @keyframes pulse    { 0%,100%{transform:scale(1)} 50%{transform:scale(1.04)} }
        @keyframes ripple   { 0%{width:0;background: transparent} 100%{width:100%;background: transparent} }

        .cart-item { transition: border-color .2s; }
        .cart-item:hover { border-color: var(--line-strong)!important; }
        .cart-link { background: none; border: none; padding: 0; font: inherit; font-size: 12px; color: var(--text-2); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; transition: color .2s; }
        .cart-link:hover { color: var(--accent); }

        .img-preview {
          position: fixed; z-index: 9999; pointer-events: none;
          width: 220px; height: 220px; border-radius: var(--radius-lg);
          overflow: hidden; border: 2px solid var(--line);
          box-shadow: 0 20px 50px rgba(0,0,0,.2);
          animation: slideDown .15s ease;
          background: var(--bg);
        }

        .upsell-card { transition: transform .2s, box-shadow .2s; }
        .upsell-card:hover { border-color: var(--accent)!important; }

        @media(max-width:900px){ .cart-grid{grid-template-columns:1fr!important} }
        @media(max-width:520px){
          .cart-item{grid-template-columns:72px 1fr auto!important}
          .cart-form-grid{grid-template-columns:1fr!important}
          .upsell-grid{grid-template-columns:repeat(2,1fr)!important}
        }
      `}</style>

      {/* 🚚 شاشة نجاح الطلب */}
      {truckData && (
        <TruckSuccess
          orderId={truckData.orderId}
          itemsCount={truckData.count}
          lang={lang}
          onDone={() => {
            if (truckData.earnedMsg) toast(truckData.earnedMsg, "success");
            setInvoiceOrder(truckData.pendingInvoice);
            setTruckData(null);
          }}
        />
      )}

      {/* فاتورة رقمية */}
      {invoiceOrder && (
        <InvoiceModal
          order={invoiceOrder}
          store={storeSettings}
          onClose={() => { setInvoiceOrder(null); navigate("/my-orders"); }}
        />
      )}

      {/* Hover image preview */}
      {hoverImg && (
        <div className="img-preview" style={{ top: hoverImg.y, left: hoverImg.x }}>
          <img src={hoverImg.src} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        </div>
      )}

      <MiniNav title={`${t("cart_title")} (${(items || []).length})`} backTo="/home" showCart={false} />

      <main style={{ maxWidth: 1280, margin: "28px auto 56px", padding: "0 20px", animation: "fadeUp .4s ease both" }}>

        {/* شريط ضيف */}
        {!user && items?.length > 0 && (
          /* Guests can order straight away; signing in is optional and brings them back here with the same bag. */
          <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "var(--radius)", padding: "14px 16px", marginBottom: 20, display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", boxShadow: "var(--shadow)" }}>
            <span style={{ width: 38, height: 38, border: "1px solid var(--line)", borderRadius: "var(--radius)", display: "inline-flex", alignItems: "center", justifyContent: "center", color: "var(--accent)", flexShrink: 0 }}><IUser size={18} /></span>
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ fontWeight: 600, fontSize: 14, color: "var(--text)" }}>
                {isAr ? "بتقدر تكمّل الطلب بدون حساب" : "You can order without an account"}
              </div>
              <div style={{ fontSize: 12, color: "var(--text-2)" }}>
                {isAr ? "أو ادخل لتتابع طلباتك وتجمع نقاط. سلتك بتضل متل ما هي." : "Or sign in to track orders and earn points. Your bag stays as it is."}
              </div>
            </div>
            <Link to="/user-login" state={{ from: "/cart" }} className="btn-line btn-sm">{isAr ? "دخول" : "Sign in"}</Link>
            <Link to="/register" state={{ from: "/cart" }} className="btn-ink btn-sm">{isAr ? "حساب جديد" : "Create account"}</Link>
          </div>
        )}

        {/* حالة المزامنة */}

        {(!items || items.length === 0) ? (
          /* ── سلة فارغة ── */
          <div style={{ textAlign: "center", padding: "80px 20px", background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)" }}>
            <div style={{ display: "flex", justifyContent: "center", color: "var(--text-3)", marginBottom: 16 }}><IBag size={52} sw={1.1} /></div>
            <h2 style={{ color: "var(--text)", fontWeight: 600, marginBottom: 8 }}>{t("cart_empty")}</h2>
            <p style={{ color: "var(--text-3)", marginBottom: 28 }}>{isAr ? "أضف بعض المنتجات للمتابعة" : "Add some products to continue"}</p>
            <Link to="/home" style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "var(--ink)", color: "var(--on-ink)", borderRadius: "var(--radius-lg)", padding: "13px 28px", fontWeight: 600, textDecoration: "none" }}>
              {isAr ? "← ابدأ التسوق" : "Start Shopping →"}
            </Link>
          </div>
        ) : (
          <div className="cart-grid" style={{ display: "grid", gridTemplateColumns: "1.6fr 1fr", gap: 24, alignItems: "start" }}>

            {/* ══ عمود المنتجات ══ */}
            <div style={{ display: "grid", gap: 14 }}>

              {/* شريط التقدم نحو الشحن المجاني */}
              <div style={{ background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", boxShadow: shadow.sm, padding: "16px 20px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <span style={{ fontWeight: 600, fontSize: 13, color: isFreeShip ? "var(--accent)" : "var(--text-2)" }}>
                    {isFreeShip
                      ? (isAr ? "تهانيك! شحنك مجاني" : "Congrats! Free shipping unlocked")
                      : (isAr ? `أضف ${fmt(toFreeShip)} للشحن المجاني!` : `Add ${fmt(toFreeShip)} for free shipping!`)}
                  </span>
                  <span style={{ fontSize: 12, color: "var(--text-3)", fontWeight: 600 }}>{freeShipPct}%</span>
                </div>
                <div style={{ height: 6, background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: 2, overflow: "hidden" }}>
                  <div style={{
                    height: "100%", borderRadius: "var(--radius)", transition: "width .5s cubic-bezier(.4,0,.2,1)",
                    width: `${freeShipPct}%`,
                    background: "var(--accent)"
                  }} />
                </div>
                {!isFreeShip && (
                  <div style={{ marginTop: 8, display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {[10, 25, 50].filter(v => subtotal + v <= FREE_SHIP_THRESHOLD + 10).map(v => (
                      <Link key={v} to="/home" style={{ fontSize: 11, background: "var(--tint)", color: "var(--text)", borderRadius: "var(--radius)", padding: "3px 10px", fontWeight: 600, textDecoration: "none" }}>
                        +{fmt(v)} →
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* ادفع من سلة مشتركة */}
              {sharedToken && (
                <div role="status" style={{ background: "var(--tint)", border: "1px solid var(--line)", borderRadius: "var(--radius)", padding: "12px 14px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 13, color: "var(--text-2)" }}>
                    {isAr ? "أنت تدفع من سلة مشتركة. الطلب بيظهر بسجل مشتريات صاحبتها." : "You are paying from a shared cart. The order will show in its owner's history."}
                  </span>
                  <button onClick={() => { localStorage.removeItem("kx_shared_token"); setSharedToken(""); }} className="btn-line btn-sm">
                    {isAr ? "إلغاء الربط" : "Unlink"}
                  </button>
                </div>
              )}

              {/* رأس القائمة */}
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                <h2 style={{ fontSize: 18, fontWeight: 600, color: "var(--text)" }}>{isAr ? "منتجاتك" : "Your Products"}</h2>
                <div style={{ display: "flex", gap: 8 }}>
                  <button onClick={shareCart} disabled={sharing || !items.length} className="btn-line btn-sm">{isAr ? "شارك السلة" : "Share cart"}</button>
                  <button onClick={clearCart} className="btn-line btn-sm">{isAr ? "تفريغ السلة" : "Clear Cart"}
                  </button>
                </div>
              </div>

              {shareLink && (
                <div style={{ ...S.card, padding: 16, display: "grid", gap: 10 }}>
                  <div style={{ fontSize: 13, color: "var(--text-2)" }}>
                    {isAr ? "الرابط يعيش 7 أيام، ويتسكّر أول ما أحد يدفع منه." : "The link lasts 7 days and closes once someone pays from it."}
                  </div>
                  <input readOnly value={shareLink} onFocus={e => e.target.select()} style={{ ...inputBase, direction: "ltr" }} />
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button onClick={copyShareLink} className="btn-ink btn-sm">{isAr ? "انسخ الرابط" : "Copy link"}</button>
                    <a href={`https://wa.me/?text=${encodeURIComponent((isAr ? "ادفع من سلتي: " : "Pay from my cart: ") + shareLink)}`} target="_blank" rel="noreferrer" className="btn-line btn-sm">{isAr ? "أرسله على واتساب" : "Send on WhatsApp"}</a>
                  </div>
                </div>
              )}

              {/* المنتجات */}
              {enrichedItems.map(it => (
                <div key={it.id} className="cart-item" style={{ background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", boxShadow: shadow.sm, padding: "16px", display: "grid", gridTemplateColumns: "88px 1fr auto", gap: 14, alignItems: "center", position: "relative" }}>

                  {/* صورة مع Hover Preview */}
                  <div
                    style={{ width: 88, height: 80, borderRadius: "var(--radius)", overflow: "hidden", border: "1px solid var(--line)", flexShrink: 0, cursor: "zoom-in" }}
                    onMouseEnter={e => {
                      if (!it.image) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      setHoverImg({ src: it.image, x: rect.right + 12, y: rect.top - 60 });
                    }}
                    onMouseLeave={() => setHoverImg(null)}
                  >
                    {it.image ? (
                      <img
                        src={(it.image || "").trim()}
                        alt={prodName(it)}
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Crect fill='%23F1F5F9' width='100%25' height='100%25'/%3E%3Ctext x='50%25' y='50%25' font-size='60' text-anchor='middle' dy='.3em'%3E%F0%9F%93%A6%3C/text%3E%3C/svg%3E"; }}
                      />
                    ) : (
                      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 32, background: "var(--surface-2)" }}><IBox size={18} /></div>
                    )}
                  </div>

                  <div>
                    <div style={{ fontWeight: 600, fontSize: 15, color: "var(--text)", marginBottom: 4 }}>{prodName(it)}</div>
                    {it.variantSummary?.length > 0 && (
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
                        {it.variantSummary.map((v, i) => (
                          <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 4, background: "var(--surface-2)", color: "var(--text-2)", borderRadius: "var(--radius)", padding: "2px 10px", fontSize: 12, fontWeight: 600 }}>
                            {v.hex && <span style={{ width: 10, height: 10, borderRadius: "50%", background: v.hex, display: "inline-block" }} />}
                            {v.group}: {v.value}
                          </span>
                        ))}
                      </div>
                    )}
                    <div style={{ color: "var(--text)", fontWeight: 600, fontSize: 14, marginBottom: 10 }}>{fmt(it.price)}</div>
                    {/* أزرار الكمية */}
                    <div style={{ display: "flex", alignItems: "center", border: "1.5px solid var(--line)", borderRadius: "var(--radius)", overflow: "hidden", width: "fit-content" }}>
                      <button onClick={() => dec(lineKey(it))} style={{ width: 34, height: 34, background: "var(--bg)", border: "none", cursor: "pointer", fontSize: 16, color: "var(--text-2)", fontWeight: 600 }} onMouseOver={e => e.currentTarget.style.background = "var(--tint)"} onMouseOut={e => e.currentTarget.style.background = "var(--bg)"}>−</button>
                      <span style={{ width: 38, textAlign: "center", fontWeight: 600, fontSize: 15, color: "var(--text)" }}>{it.qty || 1}</span>
                      <button onClick={() => inc(lineKey(it))} style={{ width: 34, height: 34, background: "var(--bg)", border: "none", cursor: "pointer", fontSize: 16, color: "var(--text-2)", fontWeight: 600 }} onMouseOver={e => e.currentTarget.style.background = "var(--tint)"} onMouseOut={e => e.currentTarget.style.background = "var(--bg)"}>+</button>
                    </div>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 10 }}>
                    <span style={{ fontWeight: 600, fontSize: 16, color: "var(--text)" }}>{fmt((Number(it.price) || 0) * (Number(it.qty) || 1))}</span>
                    <button onClick={() => remove(lineKey(it))} className="cart-link">
                      {t("delete")}
                    </button>
                    {/* Save for Later */}
                    <button
                      className="save-later-btn cart-link"
                      onClick={() => saveForLater(it)}
                      title={isAr ? "احفظ للمفضلة" : "Save for later"}
                      style={{ color: isWishlisted(it.id) ? "var(--accent)" : undefined }}
                    >
                      {isWishlisted(it.id) ? (isAr ? "محفوظ بالمفضلة" : "Saved") : (isAr ? "احفظ لبعدين" : "Save for later")}
                    </button>
                  </div>
                </div>
              ))}

              {/* ── Upsell ── */}
              {upsellProducts.length > 0 && (
                <div style={{ ...S.card, marginTop: 8 }}>
                  <h3 style={{ fontWeight: 600, fontSize: 15, color: "var(--text)", marginBottom: 14 }}>{isAr ? "يُضاف معه عادةً" : "Frequently bought together"}
                  </h3>
                  <div className="upsell-grid" style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 10 }}>
                    {upsellProducts.map(p => {
                      const pct = p.oldPrice > p.price ? Math.round(100 - (p.price / p.oldPrice) * 100) : null;
                      return (
                        <div key={p.id} className="upsell-card" style={{ background: "var(--bg)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", overflow: "hidden", boxShadow: shadow.sm }}>
                          <Link to={`/product/${p.id}`} style={{ textDecoration: "none", display: "block" }}>
                            <div style={{ height: 80, background: "var(--surface-2)", position: "relative", overflow: "hidden" }}>
                              {p.image
                                ? <img src={p.image} alt={prodName(p)} style={{ width: "100%", height: "100%", objectFit: "cover" }} onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Crect fill='%23F1F5F9' width='100%25' height='100%25'/%3E%3Ctext x='50%25' y='50%25' font-size='60' text-anchor='middle' dy='.3em'%3E%F0%9F%93%A6%3C/text%3E%3C/svg%3E"; }} />
                                : <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 28, opacity: .3 }}><IBox size={18} /></div>}
                              {pct && <span style={{ position: "absolute", top: 4, right: 4, background: "var(--accent)", color: "var(--on-ink)", borderRadius: "var(--radius)", padding: "2px 6px", fontSize: 10, fontWeight: 600 }}>-{pct}%</span>}
                            </div>
                            <div style={{ padding: "8px 10px" }}>
                              <div style={{ fontWeight: 600, fontSize: 12, color: "var(--text)", marginBottom: 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{prodName(p)}</div>
                              <div style={{ fontWeight: 600, fontSize: 13, color: "var(--text)" }}>{fmtPrice(p.price)}</div>
                            </div>
                          </Link>
                          <button
                            onClick={() => {
                              const cart = safeParse("cart", []);
                              const key  = lineKey({ id: p.id }); // a plain line, no options
                              const idx  = cart.findIndex(x => lineKey(x) === key);
                              if (idx >= 0) cart[idx].qty = (cart[idx].qty || 1) + 1;
                              // ✅ حقول خفيفة فقط (بدون كل الصور)
                              else cart.push({ id: p.id, name: p.name, nameEn: p.nameEn, price: Number(p.price) || 0, image: p.image || p.images?.[0] || "", category: p.category || "", qty: 1 });
                              setItems(cart);
                              toast(`${prodName(p)} ${isAr ? "أُضيف للسلة" : "added to cart"}`, "success");
                            }}
                            style={{ width: "100%", padding: "7px 0", background: "var(--ink)", color: "var(--on-ink)", border: "none", fontWeight: 600, fontSize: 12, cursor: "pointer", fontFamily: "var(--font-body)" }}>
                            + {isAr ? "أضف" : "Add"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* ══ عمود الجانب الأيمن ══ */}
            <div style={{ display: "grid", gap: 18 }}>

              {/* ملخص الطلب */}
              <div style={S.card}>
                <h3 style={{ fontWeight: 600, fontSize: 16, color: "var(--text)", marginBottom: 16 }}>{t("cart_summary")}</h3>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10, color: "var(--text-2)", fontSize: 14 }}>
                  <span>{t("cart_subtotal")}</span><span><FlowPrice value={subtotal} /></span>
                </div>
                {couponDiscount > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10, color: "var(--ok)", fontSize: 14, fontWeight: 600 }}>
                    <span>{isAr ? `كوبون (${appliedCoupon?.code})` : `Coupon (${appliedCoupon?.code})`}</span>
                    <span>-{fmt(couponDiscount)}</span>
                  </div>
                )}
                {pointsDiscount > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10, color: "var(--pro)", fontSize: 14, fontWeight: 600 }}>
                    <span>{isAr ? "نقاط الولاء" : "Loyalty Points"}</span>
                    <span>-{fmt(pointsDiscount)}</span>
                  </div>
                )}
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10, color: "var(--text-2)", fontSize: 14 }}>
                  <span>{t("cart_delivery")}</span>
                  <span style={{ color: "var(--ok)", fontWeight: 600 }}>
                    {isFreeShip ? `${isAr ? "مجاني" : "Free"}` : fmt(dynamicShippingFee)}
                  </span>
                </div>
                {VAT_ENABLED && vatAmount > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10, color: "var(--text-2)", fontSize: 13 }}>
                    <span>
                      {isAr ? `ضريبة القيمة المضافة (${VAT_PERCENT}%)` : `VAT (${VAT_PERCENT}%)`}
                      {VAT_INCLUDED && <span style={{ fontSize: 11, color: "var(--text-3)", marginInlineStart: 6 }}>{isAr ? "شاملة" : "incl."}</span>}
                    </span>
                    <span>{fmt(vatAmount)}</span>
                  </div>
                )}
                <div style={{ height: 1, background: "var(--surface-2)", margin: "12px 0" }} />
                <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 600, fontSize: 20, color: "var(--text)" }}>
                  <span>{t("cart_total")}</span>
                  <span><FlowPrice value={isFreeShip ? grandTotal : grandTotal + dynamicShippingFee} /></span>
                </div>
                {shipCalc.zone && totalWeight > 0 && (
                  <div style={{ fontSize: 11, color: "var(--text-3)", marginTop: 4, textAlign: "center" }}>
                    {isAr ? `الوزن ${totalWeight.toFixed(1)} كغ` : `Weight: ${totalWeight.toFixed(1)} kg`}
                  </div>
                )}
                {(couponDiscount + pointsDiscount) > 0 && (
                  <div style={{ marginTop: 8, background: "var(--ok-bg)", borderRadius: "var(--radius)", padding: "8px 12px", fontSize: 13, color: "var(--ok)", fontWeight: 600, textAlign: "center" }}>{isAr ? `وفّرت ${fmt(couponDiscount + pointsDiscount)}!` : `You saved ${fmt(couponDiscount + pointsDiscount)}!`}
                  </div>
                )}
              </div>

              {/* كوبون */}
              <div style={S.card}>
                <h3 style={{ fontWeight: 600, fontSize: 16, color: "var(--text)", marginBottom: 14 }}>{isAr ? "كوبون الخصم" : "Discount Coupon"}</h3>
                {appliedCoupon ? (
                  <div style={{ display: "flex", alignItems: "center", gap: 10, background: "var(--ok-bg)", border: "1.5px solid var(--ok)", borderRadius: "var(--radius)", padding: "12px 14px" }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600, color: "var(--ok)", fontSize: 14 }}>{appliedCoupon.code}</div>
                      <div style={{ fontSize: 12, color: "var(--ok)" }}>{isAr ? `خصم ${fmt(couponDiscount)}` : `${fmt(couponDiscount)} discount`}</div>
                    </div>
                    <button onClick={removeCoupon} style={{ background: "var(--bad-bg)", color: "var(--bad)", border: "none", borderRadius: "var(--radius)", padding: "6px 12px", fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: "var(--font-body)" }}>{isAr ? "إزالة" : "Remove"}
                    </button>
                  </div>
                ) : (
                  <div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <input value={couponInput} onChange={e => setCouponInput(e.target.value.toUpperCase())}
                        placeholder={isAr ? "أدخل رمز الكوبون" : "Enter coupon code"}
                        style={{ ...inputBase, flex: 1, letterSpacing: 1, fontFamily: "monospace" }}
                        onFocus={focusIn} onBlur={focusOut} onKeyDown={e => e.key === "Enter" && applyCoupon()} />
                      <button onClick={applyCoupon} style={{ padding: "0 16px", background: "var(--ink)", color: "var(--on-ink)", border: "none", borderRadius: "var(--radius)", fontWeight: 600, fontSize: 14, cursor: "pointer", fontFamily: "var(--font-body)" }}>
                        {isAr ? "تطبيق" : "Apply"}
                      </button>
                    </div>
                    {couponError && <div style={{ marginTop: 8, color: "var(--bad)", fontSize: 13, fontWeight: 600 }}>{couponError}</div>}
                  </div>
                )}
              </div>

              {/* نقاط الولاء */}
              {POINTS_ENABLED && userPoints >= POINTS_REDEEM_RATE && (
                <div style={S.card}>
                  <h3 style={{ fontWeight: 600, fontSize: 16, color: "var(--text)", marginBottom: 14 }}>{isAr ? "نقاط الولاء" : "Loyalty Points"}</h3>
                  <div style={{ background: "var(--pro-bg)", border: "1.5px solid var(--line)", borderRadius: "var(--radius)", padding: "14px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                      <span style={{ fontWeight: 600, color: "var(--pro)", fontSize: 14 }}>
                        {isAr ? `رصيدك: ${userPoints} نقطة` : `Balance: ${userPoints} pts`}
                      </span>
                      <span style={{ fontSize: 12, color: "var(--text-2)" }}>
                        {isAr ? `= ${fmt(maxRedeemSets * POINTS_REDEEM_VALUE)} خصم` : `= ${fmt(maxRedeemSets * POINTS_REDEEM_VALUE)} off`}
                      </span>
                    </div>
                    <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
                      <input type="checkbox" checked={redeemPoints} onChange={e => setRedeemPoints(e.target.checked)} style={{ accentColor: "var(--pro)", width: 18, height: 18 }} />
                      <span style={{ fontSize: 14, color: "var(--text-2)", fontWeight: 600 }}>
                        {isAr ? `استخدم ${maxRedeemSets * POINTS_REDEEM_RATE} نقطة (وفّر ${fmt(maxRedeemSets * POINTS_REDEEM_VALUE)})` : `Use ${maxRedeemSets * POINTS_REDEEM_RATE} pts (save ${fmt(maxRedeemSets * POINTS_REDEEM_VALUE)})`}
                      </span>
                    </label>
                  </div>
                </div>
              )}

              {/* بيانات التوصيل */}
              <div style={S.card}>
                <h3 style={{ fontWeight: 600, fontSize: 16, color: "var(--text)", marginBottom: 16 }}>{t("cart_delivery_info")}</h3>
                <div style={{ display: "grid", gap: 12 }}>
                  <div><label style={S.lbl}>{t("name_label")}</label><input placeholder={t("name_ph")} value={form.name} onChange={set("name")} style={inputBase} onFocus={focusIn} onBlur={focusOut} /></div>
                  <div><label style={S.lbl}>{t("phone_label")}</label><input type="tel" placeholder={t("phone_ph")} value={form.phone} onChange={set("phone")} style={{ ...inputBase, direction: "ltr", textAlign: dir === "rtl" ? "right" : "left" }} onFocus={focusIn} onBlur={focusOut} /></div>
                  <div>
                    <label style={S.lbl}>{isAr ? "البريد الإلكتروني (اختياري)" : "Email (optional)"}</label>
                    <input type="email" placeholder="name@example.com" value={form.email} onChange={set("email")} style={{ ...inputBase, direction: "ltr", textAlign: dir === "rtl" ? "right" : "left" }} onFocus={focusIn} onBlur={focusOut} />
                    <div style={{ fontSize: 11, color: "var(--text-3)", marginTop: 4 }}>{isAr ? "لإرسال تأكيد الطلب والفاتورة" : "To send order confirmation and invoice"}</div>
                  </div>
                  <div>
                    <label style={S.lbl}>{t("city_label")}</label>
                    <select value={form.city} onChange={set("city")} style={{ ...inputBase, cursor: "pointer" }} onFocus={focusIn} onBlur={focusOut}>
                      <option value="">{isAr ? "اختر الإمارة" : "Select Emirate"}</option>
                      {EMIRATES.map(em => <option key={em.value} value={em.value}>{emirateLabel(em)}</option>)}
                    </select>
                  </div>

                  {/* حقل العنوان + زر الموقع */}
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                      <label style={S.lbl}>{t("address_label")}</label>
                      <button
                        type="button"
                        onClick={pickLocation}
                        disabled={locLoading}
                        style={{
                          display: "flex", alignItems: "center", gap: 5,
                          background: locationData ? "var(--ok-bg)" : "var(--tint)",
                          color: locationData ? "var(--ok)" : "var(--text)",
                          border: `1.5px solid ${locationData ? "var(--ok)" : "var(--accent)"}`,
                          borderRadius: "var(--radius)", padding: "5px 12px", fontSize: 12, fontWeight: 600,
                          cursor: locLoading ? "wait" : "pointer", fontFamily: "var(--font-body)",
                          transition: "all .15s"
                        }}
                      >
                        {locLoading ? "⏳" : locationData ? "✅" : "📍"}
                        {locLoading
                          ? (isAr ? "جاري التحديد..." : "Locating...")
                          : locationData
                            ? (isAr ? "تم تحديد موقعك" : "Location set")
                            : (isAr ? "تحديد من الخريطة" : "Pick from map")}
                      </button>
                    </div>
                    <textarea
                      placeholder={t("address_ph")} value={form.address} onChange={set("address")}
                      rows={2} style={{ ...inputBase, resize: "vertical" }} onFocus={focusIn} onBlur={focusOut}
                    />
                    {/* بطاقة الموقع */}
                    {locationData && (
                      <div style={{ marginTop: 8, background: "var(--ok-bg)", border: "1.5px solid var(--ok)", borderRadius: "var(--radius)", padding: "10px 14px", animation: "slideDown .3s ease" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                          <div>
                            <div style={{ fontWeight: 600, color: "var(--ok)", fontSize: 13, marginBottom: 3 }}>{isAr ? "تم تحديد الموقع بنجاح" : "Location detected"}
                            </div>
                            <div style={{ fontSize: 11, color: "var(--ok)", lineHeight: 1.5 }}>
                              {locationData.address.length > 80 ? locationData.address.slice(0, 80) + "..." : locationData.address}
                            </div>
                          </div>
                          <a
                            href={`https://maps.google.com/?q=${locationData.lat},${locationData.lng}`}
                            target="_blank" rel="noreferrer"
                            style={{ flexShrink: 0, background: "var(--ok)", color: "var(--surface)", borderRadius: "var(--radius)", padding: "5px 10px", fontSize: 11, fontWeight: 600, textDecoration: "none" }}>
                            {isAr ? "افتح الخريطة" : "View map"}
                          </a>
                        </div>
                        <div style={{ marginTop: 6, fontSize: 11, color: "var(--text-3)", direction: "ltr" }}>
                          GPS: {locationData.lat.toFixed(5)}, {locationData.lng.toFixed(5)}
                        </div>
                      </div>
                    )}
                  </div>

                  <div>
                    <label style={S.lbl}>{isAr ? "ملاحظات (اختياري)" : "Notes (optional)"}</label>
                    <textarea placeholder={isAr ? "أي تعليمات للتوصيل..." : "Delivery instructions..."} value={form.notes} onChange={set("notes")} rows={2} style={{ ...inputBase, resize: "vertical" }} onFocus={focusIn} onBlur={focusOut} />
                  </div>
                </div>
              </div>

              {/* موعد التوصيل */}
              {slotData?.enabled && (
                <div style={S.card}>
                  <h3 style={{ fontWeight: 600, fontSize: 16, color: "var(--text)", marginBottom: 6 }}>{isAr ? "موعد التوصيل" : "Delivery Time"}</h3>
                  <p style={{ color: "var(--text-2)", fontSize: 12, margin: "0 0 14px" }}>
                    {isAr ? "اختر اليوم والوقت اللي يناسبك" : "Pick a day and time that suits you"}
                  </p>

                  {/* التاريخ */}
                  <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 8, marginBottom: 14 }}>
                    {(slotData.days || []).map((d) => {
                      const dt = new Date(d.date + "T00:00:00");
                      const dayName = dt.toLocaleDateString(isAr ? "ar-AE" : "en-US", { weekday: "short" });
                      const dayNum = dt.getDate();
                      const hasAvail = d.slots.some(s => s.available);
                      const selected = form.deliveryDate === d.date;
                      return (
                        <button
                          key={d.date}
                          type="button"
                          onClick={() => setForm(f => ({ ...f, deliveryDate: d.date, deliverySlot: "" }))}
                          disabled={!hasAvail}
                          style={{
                            flex: "0 0 auto", padding: "10px 14px", borderRadius: "var(--radius)",
                            border: `2px solid ${selected ? "var(--text)" : "var(--line)"}`,
                            background: selected ? "var(--ink)" : (hasAvail ? "var(--surface)" : "var(--bg)"),
                            color: selected ? "#fff" : (hasAvail ? "var(--text)" : "var(--text-3)"),
                            cursor: hasAvail ? "pointer" : "not-allowed",
                            fontFamily: "var(--font-body)",
                            textAlign: "center", minWidth: 68,
                          }}>
                          <div style={{ fontSize: 11, fontWeight: 600, opacity: .8 }}>{dayName}</div>
                          <div style={{ fontSize: 18, fontWeight: 600, lineHeight: 1 }}>{dayNum}</div>
                          {!hasAvail && <div style={{ fontSize: 9, marginTop: 2 }}>{isAr ? "ممتلئ" : "Full"}</div>}
                        </button>
                      );
                    })}
                  </div>

                  {/* الفترات */}
                  {form.deliveryDate && (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 8 }}>
                      {(slotData.days.find(d => d.date === form.deliveryDate)?.slots || []).map(s => {
                        const selected = form.deliverySlot === s.label;
                        // Derive the display label from startHour/endHour so English users
                        // see "10 AM - 12 PM" instead of the canonical Arabic label stored
                        // on the server. The server label stays as the submitted value.
                        const formatHour = (h) => {
                          if (isAr) {
                            if (h === 0) return "12 ص";
                            if (h < 12) return `${h} ص`;
                            if (h === 12) return "12 م";
                            return `${h - 12} م`;
                          }
                          if (h === 0) return "12 AM";
                          if (h < 12) return `${h} AM`;
                          if (h === 12) return "12 PM";
                          return `${h - 12} PM`;
                        };
                        const displayLabel = `${formatHour(s.startHour)} - ${formatHour(s.endHour)}`;
                        return (
                          <button
                            key={s.label}
                            type="button"
                            onClick={() => setForm(f => ({ ...f, deliverySlot: s.label }))}
                            disabled={!s.available}
                            style={{
                              padding: "10px 12px", borderRadius: "var(--radius)",
                              border: `2px solid ${selected ? "var(--accent)" : "var(--line)"}`,
                              background: selected ? "var(--accent)" : (s.available ? "var(--surface)" : "var(--bg)"),
                              color: selected ? "#fff" : (s.available ? "var(--text)" : "var(--text-3)"),
                              cursor: s.available ? "pointer" : "not-allowed",
                              fontSize: 13, fontWeight: 600,
                              fontFamily: "var(--font-body)",
                              direction: "ltr",
                            }}>
                            {displayLabel}
                            {s.available && s.remaining <= 5 && (
                              <div style={{ fontSize: 10, marginTop: 2, opacity: .85 }}>
                                {isAr ? `باقي ${s.remaining}` : `${s.remaining} left`}
                              </div>
                            )}
                            {!s.available && <div style={{ fontSize: 10, marginTop: 2 }}>{isAr ? "غير متاح" : "N/A"}</div>}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {!form.deliveryDate && (
                    <p style={{ color: "var(--text-3)", fontSize: 12, textAlign: "center", margin: "8px 0 0" }}>
                      {isAr ? "اختر تاريخاً أولاً" : "Pick a date first"}
                    </p>
                  )}
                </div>
              )}

              {/* طريقة الدفع */}
              <div style={S.card}>
                <h3 style={{ fontWeight: 600, fontSize: 16, color: "var(--text)", marginBottom: 16 }}>{t("cart_payment")}</h3>
                <div style={{ display: "grid", gap: 10 }}>
                  {payOptions.map(opt => (
                    <label key={opt.val} style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", borderRadius: "var(--radius)", border: `2px solid ${form.payMethod === opt.val ? "var(--text)" : "var(--line)"}`, background: form.payMethod === opt.val ? "var(--tint)" : "var(--surface)", cursor: "pointer", transition: "all .15s" }}>
                      <input type="radio" name="pay" checked={form.payMethod === opt.val} onChange={() => setForm(f => ({ ...f, payMethod: opt.val }))} style={{ accentColor: "var(--text)" }} />
                      <div>
                        <div style={{ fontWeight: 600, color: "var(--text)", fontSize: 14 }}>{opt.label}</div>
                        <div style={{ fontSize: 12, color: "var(--text-3)", marginTop: 2 }}>{opt.desc}</div>
                      </div>
                    </label>
                  ))}
                  {form.payMethod === "bank" && (
                    <div style={{ background: "var(--warn-bg)", border: "1px solid var(--warn)", borderRadius: "var(--radius)", padding: "14px", fontSize: 13 }}>
                      <div style={{ fontWeight: 600, marginBottom: 8, color: "var(--warn)" }}>{isAr ? "تفاصيل التحويل" : "Bank Details"}</div>
                      <div style={{ color: "var(--text-2)", lineHeight: 2, whiteSpace: "pre-line", direction: "ltr", textAlign: isAr ? "right" : "left" }}>
                        {storeSettings.bankDetails || (isAr ? "رح نبعتلك بيانات الحساب على واتساب بعد الطلب." : "We'll send you the account details on WhatsApp after you order.")}
                      </div>
                      <div style={{ marginTop: 10 }}>
                        <label style={S.lbl}>{isAr ? "رقم مرجع التحويل" : "Transfer Reference"}</label>
                        <input placeholder={isAr ? "مرجع التحويل" : "Reference number"} value={form.transferRef} onChange={set("transferRef")} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* نقاط ستكسبها */}
              {POINTS_ENABLED && (
                <div style={{ background: "var(--pro-bg)", border: "1.5px solid var(--line)", borderRadius: "var(--radius-lg)", padding: "12px 16px", display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: 20 }}>⭐</span>
                  <span style={{ fontSize: 13, color: "var(--pro)", fontWeight: 600 }}>
                    {isAr ? `ستربح ${Math.floor(grandTotal * POINTS_PER_AED)} نقطة من هذا الطلب!` : `You'll earn ${Math.floor(grandTotal * POINTS_PER_AED)} points from this order!`}
                  </span>
                </div>
              )}

              {/* زر التأكيد */}
              <button onClick={submit} disabled={loading}
                style={{ width: "100%", padding: "16px", background: loading ? "var(--text-3)" : "var(--ink)", color: "var(--on-ink)", border: "none", borderRadius: "var(--radius-lg)", fontWeight: 600, fontSize: 16, cursor: loading ? "not-allowed" : "pointer", boxShadow: loading ? "none" : "0 8px 24px transparent", fontFamily: "var(--font-body)", transition: "all .2s" }}>
                {loading ? `${isAr ? "جاري الإرسال..." : "Sending..."}` : `${t("cart_confirm")} — ${fmt(isFreeShip ? grandTotal : grandTotal + dynamicShippingFee)}`}
              </button>
              <p style={{ fontSize: 12, color: "var(--text-3)", textAlign: "center", margin: "10px 0 0", lineHeight: 1.7 }}>
                {isAr ? "بتأكيد الطلب أنت توافق على " : "By placing your order you agree to the "}
                <Link to="/page/terms" style={{ color: "var(--text-2)" }}>{isAr ? "الشروط والأحكام" : "Terms"}</Link>
                {isAr ? " و" : " and "}
                <Link to="/page/returns" style={{ color: "var(--text-2)" }}>{isAr ? "سياسة الإرجاع" : "Returns policy"}</Link>
              </p>

              {/* اطلب عبر واتساب — بيبعت السلة كرسالة جاهزة للمتجر */}
              {storeSettings.whatsappOrderEnabled !== false && String(storeSettings.whatsapp || "").replace(/\D/g, "") && (
                <a
                  href={`https://wa.me/${String(storeSettings.whatsapp).replace(/\D/g, "")}?text=${encodeURIComponent([
                    isAr ? "مرحبا، بدي اطلب:" : "Hi, I'd like to order:",
                    ...enrichedItems.map(it => `• ${prodName(it)}${it.variantSummary?.length ? " (" + it.variantSummary.map(v => v.value).join("، ") + ")" : ""} × ${it.qty} — ${fmt((Number(it.price) || 0) * (Number(it.qty) || 1))}`),
                    `${isAr ? "المجموع التقريبي" : "Approx. total"}: ${fmt(isFreeShip ? grandTotal : grandTotal + dynamicShippingFee)}`,
                    form.name ? `${isAr ? "الاسم" : "Name"}: ${form.name}` : "",
                    form.city ? `${isAr ? "المدينة" : "City"}: ${form.city}` : "",
                  ].filter(Boolean).join("\n"))}`}
                  target="_blank" rel="noreferrer"
                  style={{ marginTop: 12, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, background: "var(--surface)", color: "var(--text)", border: "1px solid var(--line-strong)", borderRadius: "var(--radius)", padding: "12px", fontWeight: 600, fontSize: 14, textDecoration: "none" }}>{isAr ? "أو اطلب عبر واتساب" : "Or order on WhatsApp"}
                </a>
              )}

            </div>
          </div>
        )}
      </main>
    </div>
  );
}
