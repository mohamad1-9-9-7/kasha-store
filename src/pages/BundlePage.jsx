import React, { useContext, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CartContext } from "../context/CartContext";
import { apiFetch } from "../api";
import { C, shadow, r, inputBase, focusIn, focusOut, safeParse, fmt, fmtPrice, prodName } from "../Theme";
import MiniNav from "../components/MiniNav";
import { useToast } from "../context/ToastContext";
import { useLang } from "../context/LanguageContext";
import { T } from "../i18n";
import { useCategories } from "../hooks/useCategories";
import { useProducts } from "../hooks/useProducts";
import { useSettings } from "../hooks/useSettings";
import InvoiceModal from "../components/InvoiceModal";
import { IBox, IBag, ICheck } from "../components/ui/icons";
import { isPlaceholderImg } from "../utils/cloudinary";
import { computeTotals } from "../utils/pricing";
import FlowPrice from "../components/FlowPrice";
import { parseZones } from "../utils/shipping";

/* ── بيانات الإمارات ── */
const EMIRATES = [
  { value: "abu-dhabi",     label: "أبوظبي",      labelEn: "Abu Dhabi" },
  { value: "dubai",         label: "دبي",          labelEn: "Dubai" },
  { value: "sharjah",       label: "الشارقة",      labelEn: "Sharjah" },
  { value: "ajman",         label: "عجمان",        labelEn: "Ajman" },
  { value: "umm-al-quwain", label: "أم القيوين",  labelEn: "Umm Al Quwain" },
  { value: "ras-al-khaimah", label: "رأس الخيمة", labelEn: "Ras Al Khaimah" },
  { value: "fujairah",      label: "الفجيرة",      labelEn: "Fujairah" },
];

/* ── خصم الباندل (من 2 فأكثر) ── */
const BUNDLE_TIERS = [
  { min: 2, pct: 10 },
  { min: 3, pct: 15 },
  { min: 4, pct: 20 },
];
function bundleDiscount(count) {
  for (let i = BUNDLE_TIERS.length - 1; i >= 0; i--) {
    if (count >= BUNDLE_TIERS[i].min) return BUNDLE_TIERS[i];
  }
  return null;
}

export default function BundlePage() {
  const navigate = useNavigate();
  const toast    = useToast();
  const cartCtx  = useContext(CartContext);
  const { lang } = useLang();
  const t = k => T[lang]?.[k] ?? T.ar[k] ?? k;
  const dir = lang === "ar" ? "rtl" : "ltr";
  const isAr = lang === "ar";

  /* ── بيانات المنتجات والأقسام ── */
  const { products } = useProducts();
  const { categories: allCats } = useCategories();
  const categories = useMemo(() => allCats.filter(c => products.some(p => p.category === c.name || p.category === c.id)), [allCats, products]);
  const { settings: storeSettings } = useSettings();
  // Points are shown only when the owner turns the loyalty display on (storeSettings.showLoyalty).
  const POINTS_ENABLED = storeSettings.pointsEnabled !== false && storeSettings.showLoyalty === true;
  const POINTS_PER_AED = Number(storeSettings.pointsPerAED) || 1;
  const VAT_ENABLED    = storeSettings.vatEnabled !== false;
  const VAT_PERCENT    = Number(storeSettings.vatPercent) || 0;
  const VAT_INCLUDED   = storeSettings.vatIncluded !== false;

  /* ── حالة الباندل ── */
  const [bundle, setBundle]   = useState([]);
  const [activeCat, setActiveCat] = useState(null);
  const [search, setSearch]   = useState("");
  const [showCheckout, setShowCheckout] = useState(false);
  const [invoiceOrder, setInvoiceOrder] = useState(null);

  useEffect(() => { if (categories.length && !activeCat) setActiveCat(categories[0]?.name || categories[0]?.id); }, [categories]);

  /* ── إضافة / حذف من الباندل ── */
  const toggle = (p) => {
    setBundle(prev => {
      const exists = prev.find(x => String(x.id) === String(p.id));
      if (exists) return prev.filter(x => String(x.id) !== String(p.id));
      return [...prev, { ...p, qty: 1 }];
    });
  };
  const inBundle = (id) => bundle.some(x => String(x.id) === String(id));
  const updateQty = (id, delta) => {
    setBundle(prev => prev.map(x => String(x.id) === String(id) ? { ...x, qty: Math.max(1, (x.qty || 1) + delta) } : x));
  };
  const removeFromBundle = (id) => setBundle(prev => prev.filter(x => String(x.id) !== String(id)));

  /* ── نموذج الطلب (قبل الحسابات لأن الشحن يعتمد على المدينة) ── */
  const [form, setForm] = useState({ name: "", phone: "", city: "", address: "", notes: "", payMethod: "cash" });

  /* ── حسابات ── */
  const subtotal     = bundle.reduce((s, it) => s + (Number(it.price) || 0) * (it.qty || 1), 0);
  const tier         = bundleDiscount(bundle.length);
  const discountAmt  = tier ? Math.round(subtotal * tier.pct / 100) : 0;
  const weightKg     = bundle.reduce((s, it) => s + (Number(it.weight) || 0) * (it.qty || 1), 0);
  // Same math as the server (backend/lib/pricing.js): shipping by zone and city, the free-shipping
  // threshold, VAT and points. The total shown here is the total the customer is charged.
  const totals       = computeTotals({ subtotal, bundleDiscount: discountAmt, settings: storeSettings, zones: parseZones(storeSettings.shippingZones), emirate: form.city, weightKg });
  const { vatAmount, grandTotal, shippingFee } = totals;

  /* ── منتجات القسم الحالي ── */
  const filtered = useMemo(() => {
    let list = products.filter(p => p.category === activeCat);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(p => (p.name || "").toLowerCase().includes(q));
    }
    return list;
  }, [products, activeCat, search]);

  /* ── One-click checkout ── */
  const user = safeParse("user");
  const [loading, setLoading] = useState(false);
  const bundlePayOptions = [
    ...(storeSettings.cashEnabled !== false ? [{ val: "cash", label: isAr ? "دفع عند الاستلام" : "Cash on Delivery" }] : []),
    ...(storeSettings.bankEnabled !== false ? [{ val: "bank", label: isAr ? "تحويل بنكي" : "Bank Transfer" }] : []),
  ];
  useEffect(() => {
    if (bundlePayOptions.length && !bundlePayOptions.some((o) => o.val === form.payMethod)) setForm((f) => ({ ...f, payMethod: bundlePayOptions[0].val }));
  }, [storeSettings.cashEnabled, storeSettings.bankEnabled]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));

  useEffect(() => {
    if (user) {
      const em = EMIRATES.find(e => e.label === user.city || e.labelEn === user.city);
      setForm(f => ({ ...f, name: user.name || "", phone: user.phone || "", city: em?.value || "", address: user.address || "" }));
    }
  }, []);

  const hasFullProfile = user && user.name && user.phone && user.address;

  const submitOrder = async (oneClick = false) => {
    if (!bundle.length) return toast(isAr ? "أضف منتجات للباندل أولاً" : "Add products to bundle first", "error");
    const f = oneClick ? { name: user?.name, phone: user?.phone, city: EMIRATES.find(e => e.label === user?.city || e.labelEn === user?.city)?.value || form.city, address: user?.address, payMethod: bundlePayOptions[0]?.val || "cash" } : form;
    if (!f.name || !f.phone || !f.address) return toast(isAr ? "يرجى تعبئة جميع البيانات" : "Please fill in all details", "error");

    // Open the WhatsApp window now, on the click itself. Opened after the request, mobile browsers
    // block it as a popup and the admin never gets the order message.
    const waWin = window.open("", "_blank");
    setLoading(true);
    try {
      const orderId  = `BDL-${Date.now()}`;
      const cityObj  = EMIRATES.find(e => e.value === f.city);
      const cityLabel = isAr ? (cityObj?.label || f.city) : (cityObj?.labelEn || f.city);
      const earnedPoints = POINTS_ENABLED ? totals.earned : 0;

      // Server recomputes all money fields (subtotal, bundle discount, VAT, total)
      // and credits loyalty points inside the order transaction.
      const createdOrder = await apiFetch("/api/orders", {
        method: "POST",
        body: {
          id: orderId, type: "BUNDLE",
          customer: { name: f.name, phone: f.phone, city: f.city, cityLabel, address: f.address, notes: f.notes || "" },
          items: bundle.map(it => ({
            id: it.id,
            qty: it.qty || 1,
            image: it.image || "",
            category: it.category || "",
            variantSummary: it.variantSummary || [],
          })),
          payment: { method: f.payMethod || "cash" },
        },
      });

      /* نقاط الولاء — السيرفر يضيفها داخل الـtransaction، نحدّث localStorage للـUI فقط */
      if (user && createdOrder?.loyaltyPoints?.earned) {
        const newPoints = (user.points || 0) + Number(createdOrder.loyaltyPoints.earned);
        localStorage.setItem("user", JSON.stringify({ ...user, points: newPoints }));
      }

      /* واتساب */
      const adminPhone = (storeSettings.whatsapp || "971585446473").replace(/\D/g, "");
      const itemsList = bundle.map(it => {
        const vs = (it.variantSummary || []).map(v => `${v.group}: ${v.value}`).join(" - ");
        return `• ${it.name} × ${it.qty}${vs ? ` (${vs})` : ""}`;
      }).join("\n");
      // Encode the whole text: customer name and product titles can contain & # + which would cut the message.
      const waText = `*باندل جديد!*\nرقم: ${orderId}\nالعميل: ${f.name}\nهاتف: ${f.phone}\n\nالمنتجات:\n${itemsList}\n\nخصم الباندل: ${tier?.pct || 0}%\nالإجمالي: ${fmt(grandTotal)}`;
      const waUrl = `https://wa.me/${adminPhone}?text=${encodeURIComponent(waText)}`;
      if (waWin && !waWin.closed) waWin.location.href = waUrl;
      else window.open(waUrl, "_blank");

      toast(`${isAr ? `تم طلب الباندل! ربحت ${earnedPoints} نقطة` : `Bundle ordered! You earned ${earnedPoints} points`}`, "success");
      setBundle([]);
      setInvoiceOrder(createdOrder || null);
    } catch (e) { console.error(e); waWin?.close?.(); toast(isAr ? "خطأ في الإرسال" : "Error submitting order", "error"); }
    finally { setLoading(false); }
  };

  const emirateLabel = em => isAr ? em.label : em.labelEn;

  /* ── أيقونة القسم ── */
  const realImg = (src) => (src && !isPlaceholderImg(src) ? src : "");

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg)", fontFamily: "var(--font-body)", direction: dir }}>
      <style>{`
        @keyframes fadeUp{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:translateY(0)}}
        @keyframes pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.05)}}
        @keyframes shimmerBg{0%{background-position:200% center}100%{background-position:-200% center}}
        @keyframes bounceIn{0%{transform:scale(.3);opacity:0}50%{transform:scale(1.05)}70%{transform:scale(.95)}100%{transform:scale(1);opacity:1}}
        @keyframes slideUp{from{transform:translateY(100%);opacity:0}to{transform:translateY(0);opacity:1}}
        @media(max-width:900px){.bundle-grid{grid-template-columns:1fr!important}}
        @media(max-width:600px){.products-grid{grid-template-columns:repeat(2,1fr)!important}.cat-tabs{overflow-x:auto;-webkit-overflow-scrolling:touch}}
      `}</style>

      {/* فاتورة رقمية */}
      {invoiceOrder && (
        <InvoiceModal
          order={invoiceOrder}
          store={storeSettings}
          onClose={() => { setInvoiceOrder(null); navigate("/my-orders"); }}
        />
      )}

      <MiniNav backTo="/home" />

      <main style={{ maxWidth: 1280, margin: "0 auto", padding: "clamp(28px, 5vw, 48px) 20px 64px", animation: "fadeUp .4s ease both", overflowX: "clip" }}>

        {/* ── هيرو ── */}
        <div style={{ marginBottom: 32 }}>
          <div className="eyebrow">{isAr ? "باقات" : "Bundles"}</div>
          <h1 className="display" style={{ fontSize: "clamp(34px, 5.5vw, 64px)", lineHeight: 1.15, margin: "12px 0 12px" }}>
            {isAr ? "اصنع باقتك الخاصة" : "Build your bundle"}
          </h1>
          <p style={{ color: "var(--text-2)", fontSize: 15, margin: "0 0 26px", maxWidth: 520, lineHeight: 1.8 }}>
            {isAr
              ? "اختار منتجات من أقسام مختلفة، وكل ما زادت القطع زاد الخصم."
              : "Pick products from different categories. The more you add, the bigger the discount."}
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", maxWidth: 560, border: "1px solid var(--line)", borderRadius: "var(--radius-lg)", overflow: "hidden" }}>
            {BUNDLE_TIERS.map((tr, i) => {
              const on = tier?.min === tr.min;
              return (
                <div key={tr.min} style={{ padding: "16px 18px", borderInlineStart: i ? "1px solid var(--line)" : "none", background: on ? "var(--ink)" : "var(--surface)", color: on ? "var(--on-ink)" : "var(--text)", transition: "background .3s, color .3s" }}>
                  <div className="display" style={{ fontSize: 28, lineHeight: 1 }}>{tr.pct}%</div>
                  <div style={{ fontSize: 12, marginTop: 6, opacity: .7 }}>{isAr ? `${tr.min} منتجات` : `${tr.min} items`}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── شريط التقدم ── */}
        <div style={{
          background: "var(--glass-bg)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", boxShadow: shadow.sm,
          padding: "16px 20px", marginBottom: 24, display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{
              width: 42, height: 42, borderRadius: "var(--radius)",
              background: bundle.length >= 2 ? "var(--ink)" : "var(--surface-2)",
              display: "flex", alignItems: "center", justifyContent: "center",
              fontWeight: 600, fontSize: 18, color: bundle.length >= 2 ? "var(--on-ink)" : "var(--text-3)",
              transition: "all .3s"
            }}>
              {bundle.length}
            </div>
            <div>
              <div style={{ fontWeight: 600, fontSize: 14, color: "var(--text)" }}>
                {isAr ? "منتجات مختارة" : "Items Selected"}
              </div>
              <div style={{ fontSize: 12, color: "var(--text-2)" }}>
                {tier
                  ? <span style={{ color: "var(--accent)", fontWeight: 600 }}>{isAr ? `خصم ${tier.pct}% مفعّل` : `${tier.pct}% discount active!`}</span>
                  : <span>{isAr ? `أضف ${2 - bundle.length} منتج للخصم` : `Add ${2 - bundle.length} more for discount`}</span>
                }
              </div>
            </div>
          </div>
          <div style={{ flex: 1, minWidth: 120 }}>
            <div style={{ height: 8, background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: 2, overflow: "hidden" }}>
              <div style={{
                height: "100%", borderRadius: "var(--radius)", transition: "width .4s ease",
                width: `${Math.min(100, (bundle.length / 4) * 100)}%`,
                background: bundle.length >= 2 ? "var(--accent)" : "var(--text-3)"
              }} />
            </div>
          </div>
          {bundle.length > 0 && (
            <div style={{ textAlign: "end" }}>
              <div style={{ fontWeight: 600, fontSize: 18, color: "var(--text)" }}><FlowPrice value={grandTotal} /></div>
              {discountAmt > 0 && <div style={{ fontSize: 12, color: "var(--accent)", fontWeight: 600 }}>
                {isAr ? `وفّرت ${fmt(discountAmt)}` : `You save ${fmt(discountAmt)}`}
              </div>}
            </div>
          )}
        </div>

        {/* ── الشبكة الرئيسية ── */}
        <div className="bundle-grid" style={{ display: "grid", gridTemplateColumns: "1fr 340px", gap: 24, alignItems: "start" }}>

          {/* ── يسار: منتقي المنتجات ── */}
          <div style={{ minWidth: 0 }}>
            {/* تبويبات الأقسام */}
            <div className="cat-tabs" style={{ display: "flex", gap: 8, marginBottom: 18, flexWrap: "nowrap", paddingBottom: 4, overflowX: "auto", scrollbarWidth: "none" }}>
              {categories.map(cat => {
                const name = cat.name || cat.id;
                const active = activeCat === name;
                return (
                  <button key={name} onClick={() => { setActiveCat(name); setSearch(""); }}
                    style={{
                      display: "flex", alignItems: "center", gap: 6,
                      padding: "9px 16px", borderRadius: "var(--radius)", fontWeight: 500, fontSize: 13,
                      border: active ? "1px solid var(--ink)" : "1px solid var(--line)",
                      background: active ? "var(--ink)" : "transparent", color: active ? "var(--on-ink)" : "var(--text-2)",
                      cursor: "pointer", whiteSpace: "nowrap", transition: "all .15s",
                      fontFamily: "var(--font-body)",
                      boxShadow: active ? "0 4px 12px transparent" : "none"
                    }}>
                    {name}
                    <span style={{
                      background: "transparent", color: "inherit", opacity: .6,
                      borderRadius: "var(--radius)", padding: 0, fontSize: 11, fontWeight: 500,
                      minWidth: 20, textAlign: "center"
                    }}>
                      {products.filter(p => p.category === name).length}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* بحث */}
            <div style={{ marginBottom: 16 }}>
              <input
                value={search} onChange={e => setSearch(e.target.value)}
                placeholder={isAr ? "ابحث في هذا القسم..." : "Search in this category..."}
                style={{ ...inputBase, background: "var(--glass-bg)", boxShadow: shadow.sm }}
                onFocus={focusIn} onBlur={focusOut}
              />
            </div>

            {/* شبكة المنتجات */}
            {filtered.length === 0 ? (
              <div style={{ textAlign: "center", padding: "60px 20px", color: "var(--text-3)" }}>
                <div style={{ display: "flex", justifyContent: "center", color: "var(--text-3)", marginBottom: 8 }}><IBox size={38} sw={1.2} /></div>
                <div style={{ fontWeight: 600 }}>{isAr ? "لا توجد منتجات في هذا القسم" : "No products in this category"}</div>
              </div>
            ) : (
              <div className="products-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14 }}>
                {filtered.map(p => {
                  const selected = inBundle(p.id);
                  const pct = (p.oldPrice > p.price) ? Math.round(100 - (p.price / p.oldPrice) * 100) : null;
                  return (
                    <div key={p.id}
                      onClick={() => toggle(p)}
                      style={{
                        background: "var(--glass-bg)", borderRadius: "var(--radius-lg)", overflow: "hidden", cursor: "pointer",
                        border: selected ? "1px solid var(--text)" : "1px solid var(--line)", outline: selected ? "1px solid var(--text)" : "none",
                        boxShadow: selected ? "0 8px 24px transparent" : shadow.sm,
                        transition: "all .2s", position: "relative",
                        transform: "none"
                      }}
                      onMouseOver={e => { if (!selected) e.currentTarget.style.transform = "translateY(-4px)"; }}
                      onMouseOut={e => { e.currentTarget.style.transform = "none"; }}
                    >
                      {/* صورة */}
                      <div style={{ aspectRatio: "4 / 5", background: "var(--surface-2)", position: "relative", overflow: "hidden" }}>
                        {realImg(p.image)
                          ? <img src={realImg(p.image)} alt={prodName(p)} style={{ width: "100%", height: "100%", objectFit: "cover", transition: "transform .3s" }}
                              onError={e => e.currentTarget.style.display = "none"} />
                          : <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-3)", opacity: .5 }}><IBox size={28} sw={1} /></div>
                        }
                        {pct && <span style={{ position: "absolute", top: 8, left: 8, background: "var(--accent)", color: "var(--on-ink)", borderRadius: "var(--radius)", padding: "3px 8px", fontSize: 11, fontWeight: 600 }}>-{pct}%</span>}

                        {/* علامة الاختيار */}
                        {selected && (
                          <div style={{
                            position: "absolute", top: 8, right: 8, width: 32, height: 32,
                            borderRadius: "50%", background: "var(--ink)", display: "flex",
                            alignItems: "center", justifyContent: "center",
                            boxShadow: "0 4px 12px transparent",
                            animation: "bounceIn .4s ease"
                          }}>
                            <span style={{ color: "var(--on-ink)", display: "flex" }}><ICheck size={16} sw={2} /></span>
                          </div>
                        )}
                      </div>

                      {/* معلومات */}
                      <div style={{ padding: "12px 14px" }}>
                        <div style={{ fontWeight: 600, fontSize: 13, color: "var(--text)", marginBottom: 6, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {prodName(p)}
                        </div>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                            <span style={{ fontWeight: 600, fontSize: 15, color: "var(--text)" }}>{fmtPrice(p.price)}</span>
                            {p.oldPrice > p.price && <span style={{ textDecoration: "line-through", fontSize: 11, color: "var(--text-3)" }}>{fmtPrice(p.oldPrice)}</span>}
                          </div>
                          <div style={{
                            width: 28, height: 28, borderRadius: "var(--radius)",
                            background: selected ? "var(--ink)" : "var(--surface-2)",
                            display: "flex", alignItems: "center", justifyContent: "center",
                            transition: "all .2s"
                          }}>
                            <span style={{ color: selected ? "var(--on-ink)" : "var(--text-3)", fontWeight: 600, fontSize: 18, lineHeight: 1 }}>
                              {selected ? "−" : "+"}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* ── يمين: ملخص الباندل ── */}
          <div style={{ position: "sticky", top: 80, display: "grid", gap: 16 }}>

            {/* باندلك */}
            <div style={{
              background: "var(--glass-bg)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)",
              boxShadow: shadow.md, padding: "20px", maxHeight: 400, overflow: "auto"
            }}>
              <h3 style={{ fontWeight: 600, fontSize: 16, color: "var(--text)", marginBottom: 16, display: "flex", alignItems: "center", gap: 8 }}>{isAr ? "باقتك" : "Your bundle"}
                {bundle.length > 0 && (
                  <span style={{ background: "var(--tint)", color: "var(--text)", borderRadius: "var(--radius)", padding: "3px 10px", fontSize: 12, fontWeight: 600 }}>
                    {bundle.length}
                  </span>
                )}
              </h3>

              {bundle.length === 0 ? (
                <div style={{ textAlign: "center", padding: "30px 10px", color: "var(--text-3)" }}>
                  <div style={{ display: "flex", justifyContent: "center", color: "var(--text-3)", marginBottom: 8 }}><IBag size={32} sw={1.2} /></div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{isAr ? "اختر منتجات لبناء باندلك" : "Select products to build your bundle"}</div>
                </div>
              ) : (
                <div style={{ display: "grid", gap: 10 }}>
                  {bundle.map(it => (
                    <div key={it.id} style={{
                      display: "flex", alignItems: "center", gap: 10, padding: "10px 12px",
                      background: "var(--bg)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)",
                      animation: "slideUp .3s ease"
                    }}>
                      <div style={{
                        width: 48, height: 48, borderRadius: "var(--radius)", overflow: "hidden",
                        border: "1px solid var(--line)", flexShrink: 0, background: "var(--bg)"
                      }}>
                        {realImg(it.image)
                          ? <img src={realImg(it.image)} alt={prodName(it)} style={{ width: "100%", height: "100%", objectFit: "cover" }} onError={e => e.currentTarget.style.display = "none"} />
                          : <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18, opacity: .3 }}><IBox size={18} /></div>
                        }
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 13, color: "var(--text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{prodName(it)}</div>
                        <div style={{ fontSize: 12, color: "var(--text)", fontWeight: 600 }}>{fmtPrice(it.price)}</div>
                      </div>
                      {/* كمية */}
                      <div style={{ display: "flex", alignItems: "center", border: "1.5px solid var(--line)", borderRadius: "var(--radius)", overflow: "hidden" }}>
                        <button onClick={e => { e.stopPropagation(); updateQty(it.id, -1); }}
                          style={{ width: 26, height: 26, background: "var(--bg)", border: "none", cursor: "pointer", fontSize: 14, fontWeight: 600, color: "var(--text-2)" }}>−</button>
                        <span style={{ width: 28, textAlign: "center", fontWeight: 600, fontSize: 13 }}>{it.qty || 1}</span>
                        <button onClick={e => { e.stopPropagation(); updateQty(it.id, 1); }}
                          style={{ width: 26, height: 26, background: "var(--bg)", border: "none", cursor: "pointer", fontSize: 14, fontWeight: 600, color: "var(--text-2)" }}>+</button>
                      </div>
                      <button onClick={e => { e.stopPropagation(); removeFromBundle(it.id); }}
                        style={{ background: "none", border: "none", cursor: "pointer", fontSize: 16, color: "var(--bad)", padding: 4 }}>✕</button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* ملخص مالي */}
            {bundle.length > 0 && (
              <div style={{
                background: "var(--glass-bg)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)",
                boxShadow: shadow.md, padding: "20px"
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10, color: "var(--text-2)", fontSize: 14 }}>
                  <span>{isAr ? "المجموع الفرعي" : "Subtotal"}</span>
                  <span>{fmt(subtotal)}</span>
                </div>
                {discountAmt > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10, fontSize: 14 }}>
                    <span style={{ color: "var(--accent)", fontWeight: 600 }}>{isAr ? `خصم الباقة (${tier.pct}%)` : `Bundle Discount (${tier.pct}%)`}</span>
                    <span style={{ color: "var(--ok)", fontWeight: 600 }}>-{fmt(discountAmt)}</span>
                  </div>
                )}
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10, color: "var(--text-2)", fontSize: 14 }}>
                  <span>{isAr ? "التوصيل" : "Delivery"}</span>
                  <span style={{ color: shippingFee > 0 ? "var(--text)" : "var(--ok)", fontWeight: 600 }}>{shippingFee > 0 ? fmt(shippingFee) : (isAr ? "مجاني" : "Free")}</span>
                </div>
                {VAT_ENABLED && vatAmount > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10, color: "var(--text-2)", fontSize: 13 }}>
                    <span>
                      {isAr ? `ضريبة (${VAT_PERCENT}%)` : `VAT (${VAT_PERCENT}%)`}
                      {VAT_INCLUDED && <span style={{ fontSize: 11, color: "var(--text-3)", marginInlineStart: 6 }}>{isAr ? "شاملة" : "incl."}</span>}
                    </span>
                    <span>{fmt(vatAmount)}</span>
                  </div>
                )}
                <div style={{ height: 1, background: "var(--surface-2)", margin: "12px 0" }} />
                <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 600, fontSize: 20, color: "var(--text)" }}>
                  <span>{isAr ? "الإجمالي" : "Total"}</span>
                  <span><FlowPrice value={grandTotal} /></span>
                </div>
                {discountAmt > 0 && (
                  <div style={{ marginTop: 10, background: "var(--ok-bg)", borderRadius: "var(--radius)", padding: "8px 12px", fontSize: 13, color: "var(--ok)", fontWeight: 600, textAlign: "center" }}>{isAr ? `وفّرت ${fmt(discountAmt)}!` : `You saved ${fmt(discountAmt)}!`}
                  </div>
                )}

                {/* نقاط ستكسبها */}
                {POINTS_ENABLED && (
                  <div style={{ marginTop: 10, background: "var(--pro-bg)", border: "1px solid var(--line)", borderRadius: "var(--radius)", padding: "8px 12px", display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: 16 }}>⭐</span>
                    <span style={{ fontSize: 12, color: "var(--pro)", fontWeight: 600 }}>
                      {isAr ? `ستربح ${totals.earned} نقطة!` : `You'll earn ${totals.earned} points!`}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* أزرار الشراء */}
            {bundle.length > 0 && (
              <div style={{ display: "grid", gap: 10 }}>
                {/* زر One-Click */}
                {hasFullProfile && (
                  <button onClick={() => submitOrder(true)} disabled={loading}
                    style={{
                      width: "100%", padding: "16px", border: "none", borderRadius: "var(--radius-lg)",
                      fontWeight: 600, fontSize: 15, cursor: loading ? "not-allowed" : "pointer",
                      fontFamily: "var(--font-body)", transition: "all .2s",
                      background: loading ? "var(--text-3)" : "var(--ink)",
                      color: "var(--on-ink)"
                    }}>
                    {loading ? (isAr ? "جاري الإرسال..." : "Submitting...")
                      : `${isAr ? "شراء فوري بنقرة واحدة" : "One-Click Buy"} — ${fmt(grandTotal)}`}
                  </button>
                )}

                {/* زر Checkout عادي */}
                <button onClick={() => setShowCheckout(!showCheckout)}
                  style={{
                    width: "100%", padding: "14px", borderRadius: "var(--radius-lg)",
                    fontWeight: 600, fontSize: 15, cursor: "pointer",
                    fontFamily: "var(--font-body)", transition: "all .2s",
                    background: hasFullProfile ? "var(--tint)" : "var(--ink)",
                    color: hasFullProfile ? "var(--text)" : "var(--on-ink)",
                    boxShadow: hasFullProfile ? "none" : "0 8px 24px transparent",
                    border: hasFullProfile ? "2px solid var(--text)" : "2px solid transparent"
                  }}>
                  {showCheckout
                    ? (isAr ? "▲ إخفاء التفاصيل" : "▲ Hide Details")
                    : (isAr ? "إتمام الطلب بالتفصيل" : "Detailed Checkout")}
                </button>

                {/* نموذج checkout */}
                {showCheckout && (
                  <div style={{
                    background: "var(--glass-bg)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)",
                    boxShadow: shadow.md, padding: "20px", animation: "slideUp .3s ease"
                  }}>
                    <h3 style={{ fontWeight: 600, fontSize: 16, color: "var(--text)", marginBottom: 16 }}>{isAr ? "بيانات التوصيل" : "Delivery Details"}
                    </h3>
                    <div style={{ display: "grid", gap: 12 }}>
                      <div>
                        <label style={{ display: "block", marginBottom: 6, fontWeight: 600, fontSize: 14, color: "var(--text-2)" }}>{t("name_label")}</label>
                        <input placeholder={t("name_ph")} value={form.name} onChange={set("name")} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
                      </div>
                      <div>
                        <label style={{ display: "block", marginBottom: 6, fontWeight: 600, fontSize: 14, color: "var(--text-2)" }}>{t("phone_label")}</label>
                        <input type="tel" placeholder={t("phone_ph")} value={form.phone} onChange={set("phone")} style={{ ...inputBase, direction: "ltr", textAlign: dir === "rtl" ? "right" : "left" }} onFocus={focusIn} onBlur={focusOut} />
                      </div>
                      <div>
                        <label style={{ display: "block", marginBottom: 6, fontWeight: 600, fontSize: 14, color: "var(--text-2)" }}>{t("city_label")}</label>
                        <select value={form.city} onChange={set("city")} style={{ ...inputBase, cursor: "pointer" }} onFocus={focusIn} onBlur={focusOut}>
                          <option value="">{isAr ? "اختر الإمارة" : "Select Emirate"}</option>
                          {EMIRATES.map(em => <option key={em.value} value={em.value}>{emirateLabel(em)}</option>)}
                        </select>
                      </div>
                      <div>
                        <label style={{ display: "block", marginBottom: 6, fontWeight: 600, fontSize: 14, color: "var(--text-2)" }}>{t("address_label")}</label>
                        <textarea placeholder={t("address_ph")} value={form.address} onChange={set("address")} rows={2} style={{ ...inputBase, resize: "vertical" }} onFocus={focusIn} onBlur={focusOut} />
                      </div>
                      <div>
                        <label style={{ display: "block", marginBottom: 6, fontWeight: 600, fontSize: 14, color: "var(--text-2)" }}>{isAr ? "ملاحظات (اختياري)" : "Notes (optional)"}</label>
                        <textarea placeholder={isAr ? "أي ملاحظات..." : "Any notes..."} value={form.notes} onChange={set("notes")} rows={2} style={{ ...inputBase, resize: "vertical" }} onFocus={focusIn} onBlur={focusOut} />
                      </div>
                    </div>

                    {/* طريقة الدفع */}
                    <h3 style={{ fontWeight: 600, fontSize: 16, color: "var(--text)", margin: "18px 0 12px" }}>{isAr ? "طريقة الدفع" : "Payment Method"}
                    </h3>
                    <div style={{ display: "grid", gap: 8 }}>
                      {bundlePayOptions.map(opt => (
                        <label key={opt.val} style={{
                          display: "flex", alignItems: "center", gap: 10, padding: "12px 14px",
                          borderRadius: "var(--radius)", cursor: "pointer", transition: "all .15s",
                          border: `2px solid ${form.payMethod === opt.val ? "var(--text)" : "var(--line)"}`,
                          background: form.payMethod === opt.val ? "var(--tint)" : "var(--surface)"
                        }}>
                          <input type="radio" name="bundlePay" checked={form.payMethod === opt.val}
                            onChange={() => setForm(f => ({ ...f, payMethod: opt.val }))}
                            style={{ accentColor: "var(--text)" }} />
                          <span style={{ fontWeight: 600, fontSize: 14, color: "var(--text)" }}>{opt.label}</span>
                        </label>
                      ))}
                    </div>

                    <button onClick={() => submitOrder(false)} disabled={loading}
                      style={{
                        width: "100%", padding: "16px", marginTop: 16, border: "none", borderRadius: "var(--radius-lg)",
                        fontWeight: 600, fontSize: 16, cursor: loading ? "not-allowed" : "pointer",
                        fontFamily: "var(--font-body)",
                        background: loading ? "var(--text-3)" : "var(--ink)",
                        color: "var(--on-ink)",
                        boxShadow: loading ? "none" : "0 8px 24px transparent"
                      }}>
                      {loading ? (isAr ? "جاري الإرسال..." : "Submitting...")
                        : `${isAr ? "تأكيد الطلب" : "Confirm Order"} — ${fmt(grandTotal)}`}
                    </button>
                  </div>
                )}

                {/* إضافة الباندل للسلة بدلاً من الشراء */}
                <button onClick={() => {
                  bundle.forEach(it => {
                    // ✅ حقول خفيفة فقط (بدون كل الصور لتفادي امتلاء localStorage)
                    const light = {
                      id: it.id,
                      name: it.name,
                      price: Number(it.price) || 0,
                      image: it.image || it.images?.[0] || "",
                      category: it.category || "",
                    };
                    if (cartCtx?.addToCart) cartCtx.addToCart(light, it.qty || 1);
                  });
                  toast(isAr ? `تمت إضافة ${bundle.length} منتج للسلة` : `${bundle.length} items added to cart`, "success");
                  setBundle([]);
                }}
                  style={{
                    width: "100%", padding: "12px", border: "1.5px solid var(--line)", borderRadius: "var(--radius)",
                    fontWeight: 600, fontSize: 14, cursor: "pointer", color: "var(--text-2)",
                    background: "var(--bg)", fontFamily: "var(--font-body)", transition: "all .15s"
                  }}
                  onMouseOver={e => { e.currentTarget.style.borderColor = "var(--text)"; e.currentTarget.style.color = "var(--text)"; }}
                  onMouseOut={e => { e.currentTarget.style.borderColor = "var(--line)"; e.currentTarget.style.color = "var(--text-2)"; }}>{isAr ? "أضف الكل للسلة بدلاً من ذلك" : "Add All to Cart Instead"}
                </button>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
