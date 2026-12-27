import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { CartContext } from "../context/CartContext";
import { useWishlist } from "../context/WishlistContext";
import { useLang } from "../context/LanguageContext";
import { T } from "../i18n";
import { C, shadow, safeParse, slugify, fmt, fmtPrice, priceVat, prodName, prodDesc } from "../Theme";
import MiniNav from "../components/MiniNav";
import { useProducts } from "../hooks/useProducts";
import { apiFetch } from "../api";
import { useRatings } from "../hooks/useRatings";
import { useAlsoBought, mergeSuggestions } from "../hooks/useAlsoBought";
import { useCountdown, Stars } from "./product/parts";
import ProductCard, { ProductGrid } from "../components/ProductCard";
import { realImages } from "../utils/cloudinary";
import { IBookmark, IWhatsApp, IShare, ITruck, IReturn, IShield, ICheck, ISearch } from "../components/ui/icons";
import LikeButton from "../components/LikeButton";
import ProductReviews from "./product/ProductReviews";
import ProductGallery from "../components/ProductGallery";
import StockAlertBox from "../components/StockAlertBox";
import { addRecentlyViewed } from "../utils/recentlyViewed";
import { isValidPaymentLink } from "../utils/paymentLink";

export default function ProductDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const cartCtx = useContext(CartContext);
  const [product, setProduct] = useState(null);
  const [allProducts, setAllProducts] = useState([]);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [activeImg, setActiveImg] = useState(0);
  const [viewers, setViewers] = useState(() => Math.floor(Math.random() * 7) + 2);
  // اختيارات المتغيرات: { [groupId]: optionId }
  const [selectedVars, setSelectedVars] = useState({});

  /* تقييمات */
  const { ratings, refresh: refreshRatings } = useRatings(id);

  const { toggle, isWishlisted } = useWishlist();
  const { lang } = useLang();
  const t = k => T[lang][k] ?? T.ar[k] ?? k;
  const dir = lang === "ar" ? "rtl" : "ltr";
  const user = useMemo(() => safeParse("user", null), []);
  const { products: allProds, loading: productsLoading } = useProducts();

  // نجيب المنتج لحاله فوراً، بدل ما نستنى كل المنتجات (القائمة الكاملة بتلزم بس للمقترحات)
  const [single, setSingle] = useState(null);
  const [singleDone, setSingleDone] = useState(false);
  useEffect(() => {
    let on = true;
    setSingle(null);
    setSingleDone(false);
    apiFetch(`/api/products/${encodeURIComponent(id)}`)
      .then((d) => { if (on && d && d.id) setSingle(d); })
      .catch(() => {})
      .finally(() => { if (on) setSingleDone(true); });
    return () => { on = false; };
  }, [id]);

  const shownId = useRef(null);
  useEffect(() => {
    if (allProds.length) setAllProducts(allProds);
    const found = allProds.find((p) => String(p.id) === String(id)) || (single && String(single.id) === String(id) ? single : null);
    if (!found && !(singleDone && !productsLoading)) return;
    setProduct(found);
    // نرجّع الصورة للأولى بس لما يتغير المنتج، مش لما توصل القائمة بعده
    if (found && shownId.current !== found.id) {
      shownId.current = found.id;
      addRecentlyViewed(found);
      setActiveImg(0);
      setImgLoaded(false);
    }
    // Open Graph meta tags — use custom metaTitle/metaDescription if set
    if (found) {
      const displayName = prodName(found);
      const metaTitle = (found.metaTitle || "").trim() || `${displayName} — كشخة`;
      const metaDesc = (found.metaDescription || "").trim()
        || prodDesc(found)
        || `${displayName} — ${fmtPrice(found.price)}`;

      const prevTitle = document.title;
      document.title = metaTitle;
      restoreOps.push(() => { document.title = prevTitle; });

      const setMeta = (prop, val, isName) => {
        const sel = isName ? `meta[name="${prop}"]` : `meta[property="${prop}"]`;
        let el = document.querySelector(sel);
        if (el) {
          const prev = el.content;
          el.content = val;
          restoreOps.push(() => { el.content = prev; });
        } else {
          el = document.createElement("meta");
          el[isName ? "name" : "property"] = prop;
          el.content = val;
          document.head.appendChild(el);
          restoreOps.push(() => { el.remove(); });
        }
      };
      const url = window.location.href;
      setMeta("og:title", metaTitle);
      setMeta("og:description", metaDesc);
      setMeta("og:image", found.image || "");
      setMeta("og:url", url);
      setMeta("og:type", "product");
      setMeta("twitter:title", metaTitle);
      setMeta("twitter:description", metaDesc);
      setMeta("twitter:image", found.image || "");
      setMeta("description", metaDesc, true);
    }
    return () => { document.title = (() => { try { return JSON.parse(localStorage.getItem("kashkha_settings_cache") || "{}").storeName; } catch { return ""; } })() || "كشخة"; };
  }, [id, allProds, single, singleDone, productsLoading]);

  /* تغيير عدد المشاهدين كل 30 ثانية */
  useEffect(() => {
    const t = setInterval(() => setViewers(Math.floor(Math.random() * 7) + 2), 30000);
    return () => clearInterval(t);
  }, []);

  const addToCart = useMemo(() => {
    if (cartCtx?.addToCart) return cartCtx.addToCart;
    return (prod, q) => {
      const cart = safeParse("cart", []);
      const idx = cart.findIndex((it) => String(it.id) === String(prod.id));
      if (idx >= 0) cart[idx].qty = (cart[idx].qty || 0) + q;
      else cart.push({ id: prod.id, name: prod.name, price: prod.price, qty: q, image: prod.image, category: prod.category });
      localStorage.setItem("cart", JSON.stringify(cart));
    };
  }, [cartCtx]);

  const timer = useCountdown(product?.saleEnd);

  /* سعر بعد الخيارات */
  const variantPriceAdj = useMemo(() => {
    if (!product?.variants) return 0;
    return product.variants.reduce((sum, grp) => {
      const selId = selectedVars[grp.id];
      const opt = grp.options?.find(o => o.id === selId);
      return sum + (opt?.priceAdj || 0);
    }, 0);
  }, [selectedVars, product]);

  /* التحقق إن كل الخيارات الإجبارية محددة */
  const allVariantsSelected = useMemo(() => {
    if (!product?.variants?.length) return true;
    return product.variants.filter(g => g.required).every(g => selectedVars[g.id]);
  }, [selectedVars, product]);

  /* منتجات مشابهة: اللي انشروا معه فعلياً أول، وبعدين من نفس القسم */
  const alsoIds = useAlsoBought(product ? [id] : []);
  const related = useMemo(() => {
    if (!product) return [];
    return mergeSuggestions({ allProducts, alsoIds, exclude: [id], categories: [product.category], max: 4 });
  }, [product, allProducts, id, alsoIds]);

  /* متوسط التقييم */
  const avgRating = useMemo(() => {
    if (!ratings.length) return 0;
    return ratings.reduce((s, r) => s + r.stars, 0) / ratings.length;
  }, [ratings]);


  // شكل مبدئي للصفحة لحد ما يوصل المنتج — نفس تقسيم الصفحة الحقيقية
  if (!product && !(singleDone && !productsLoading)) {
    const bar = (h, w, extra = {}) => <div className="skeleton" style={{ height: h, width: w, borderRadius: "var(--radius)", ...extra }} />;
    return (
      <div style={{ minHeight: "100vh", background: "var(--bg)", fontFamily: "var(--font-body)", direction: dir }} aria-busy="true" aria-label={lang === "ar" ? "جاري تحميل المنتج" : "Loading product"}>
        <style>{`
          .pds-main { max-width: 1280px; margin: 0 auto; padding: clamp(16px, 3vw, 40px) clamp(16px, 4vw, 40px) 0; }
          .pds-grid { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: clamp(24px, 5vw, 80px); align-items: start; }
          .pds-img { aspect-ratio: 1 / 1; width: 100%; border-radius: var(--radius); }
          .pds-body { display: flex; flex-direction: column; gap: 22px; padding-top: 8px; }
          @media(max-width:860px){
            .pds-main { padding: 0; }
            .pds-grid { grid-template-columns: 1fr; gap: 20px; }
            .pds-img { border-radius: 0; }
            .pds-body { padding: 0 16px; }
          }
        `}</style>
        <MiniNav backTo="/home" />
        <main className="pds-main">
          <div className="pds-grid">
            <div className="skeleton pds-img" />
            <div className="pds-body">
              {bar(12, "30%")}
              {bar(40, "75%")}
              {bar(28, "35%")}
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {bar(14, "100%")}
                {bar(14, "90%")}
                {bar(14, "60%")}
              </div>
              {bar(54, "100%", { marginTop: 8 })}
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {bar(16, "55%")}
                {bar(16, "45%")}
                {bar(16, "50%")}
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (!product) return (
    <div style={{ minHeight: "100vh", background: "var(--bg)", fontFamily: "var(--font-body)", direction: dir, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ textAlign: "center", padding: 48, background: "var(--glass-bg)", borderRadius: "var(--radius-lg)", boxShadow: shadow.md }}>
        <div style={{ display: "flex", justifyContent: "center", color: "var(--text-3)", marginBottom: 14 }}><ISearch size={41} sw={1.2} /></div>
        <h3 style={{ color: "var(--text)", fontWeight: 600, marginBottom: 8 }}>{lang === "ar" ? "المنتج غير موجود" : "Product not found"}</h3>
        <Link to="/home" style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "var(--ink)", color: "var(--on-ink)", borderRadius: "var(--radius)", padding: "10px 22px", fontWeight: 600, marginTop: 16 }}>← {t("nav_home")}</Link>
      </div>
    </div>
  );

  const price = Number(product.price), old = Number(product.oldPrice);
  const pct = (Number.isFinite(old) && old > price) ? Math.round(100 - (price / old) * 100) : null;
  const stock = Number.isFinite(product.stock) ? product.stock : null;
  const canBuy = stock === null || stock > 0;
  const hasPayLink = isValidPaymentLink(product.paymentLink);
  const backCat = product.category ? slugify(product.category) : null;
  const images = realImages(product);

  const finalPrice = price + variantPriceAdj;

  const handleAdd = () => {
    if (!allVariantsSelected) return;
    // بناء ملخص الخيارات المحددة
    const variantSummary = product.variants
      ? product.variants.map(grp => {
          const opt = grp.options?.find(o => o.id === selectedVars[grp.id]);
          return opt ? { group: grp.name, value: opt.label, hex: opt.hex } : null;
        }).filter(Boolean)
      : [];
    // ✅ نخزّن فقط الحقول الخفيفة بالسلة (بدون كل الصور لتفادي امتلاء localStorage)
    const cartItem = {
      id: product.id,
      name: product.name,
      nameEn: product.nameEn,
      price: finalPrice,
      image: product.image || product.images?.[0] || "",
      category: product.category || "",
      variantSummary,
    };
    addToCart(cartItem, qty);
    setAdded(true);
    setTimeout(() => setAdded(false), 2000);
  };

  const shareWhatsApp = () => {
    const url = window.location.href;
    const text = prodName(product) + " — " + fmtPrice(price) + "\n" + url;
    window.open("https://wa.me/?text=" + encodeURIComponent(text));
  };

  const copyLink = () => {
    navigator.clipboard.writeText(window.location.href);
  };

  const wishlisted = isWishlisted(product.id);

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg)", fontFamily: "var(--font-body)", direction: dir }}>
      <style>{`
        @keyframes fadeUp{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:translateY(0)}}
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:.5}}
        .thumb { transition: border-color .15s, transform .15s; cursor: pointer; }
        .thumb:hover { transform: scale(1.05); }
        .share-btn { transition: background .15s, transform .15s; }
        .share-btn:hover { transform: translateY(-2px); }
        /* Responsive للصفحة كاملة */
        .pd-main { max-width: 1280px; margin: 0 auto; padding: clamp(16px, 3vw, 40px) clamp(16px, 4vw, 40px) 0; }
        .pd-grid { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: clamp(24px, 5vw, 80px); align-items: start; }
        .pd-gallery { position: sticky; top: 88px; border: 1px solid var(--line); border-radius: var(--radius); overflow: hidden; background: var(--surface-2); }
        .pd-body { display: flex; flex-direction: column; gap: 22px; padding-top: 8px; min-width: 0; }
        .pd-crumbs { font-size: 12px; color: var(--text-3); display: flex; gap: 8px; flex-wrap: wrap; }
        .pd-crumbs a { color: var(--text-2); }
        .pd-title { font-family: var(--font-display); font-weight: 600; font-size: clamp(28px, 3.4vw, 46px); line-height: 1.2; margin: 6px 0 0; color: var(--text); }
        .pd-price { display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; }
        .pd-price b { font-size: clamp(24px, 2.4vw, 30px); font-weight: 600; }
        .pd-price b.is-sale { color: var(--accent); }
        .pd-tag { font-size: 12px; color: var(--text-2); border: 1px solid var(--line); border-radius: var(--radius); padding: 4px 12px; }
        .pd-cta { display: flex; gap: 10px; align-items: stretch; }
        .pd-qty { display: flex; align-items: center; border: 1px solid var(--line-strong); border-radius: var(--radius); overflow: hidden; }
        .pd-qty button { width: 44px; height: 52px; background: transparent; border: none; cursor: pointer; font-size: 18px; color: var(--text); }
        .pd-qty button:hover { background: var(--surface-2); }
        .pd-qty span { min-width: 36px; text-align: center; font-weight: 600; }
        .pd-add { flex: 1; height: 54px; font-size: 15px !important; }
        .pd-perks { display: grid; gap: 0; border-top: 1px solid var(--line); }
        .pd-perks div { display: flex; align-items: center; gap: 12px; padding: 14px 0; border-bottom: 1px solid var(--line); font-size: 13px; color: var(--text-2); }
        .pd-perks svg { color: var(--accent); flex-shrink: 0; }
        .pd-perks b { color: var(--text); font-weight: 600; }
        .pd-icon-btn { display: inline-flex; align-items: center; gap: 8px; background: transparent; border: 1px solid var(--line); color: var(--text); border-radius: var(--radius); padding: 8px 16px; font-size: 13px; cursor: pointer; font-family: inherit; transition: border-color .2s; }
        .pd-icon-btn:hover { border-color: var(--text); }
        .pd-sec-title { font-family: var(--font-display); font-size: clamp(24px, 3vw, 36px); margin: 0; }
        @media(max-width:860px){
          .pd-main { padding: 0 0 0; }
          .pd-grid { grid-template-columns: 1fr; gap: 20px; }
          .pd-gallery { position: relative; top: 0; border-radius: 0; }
          .pd-body { padding: 0 16px; }
          .pd-after { padding: 0 16px; }
        }
      `}</style>

      <MiniNav backTo={backCat ? `/category/${backCat}` : "/home"} />

      <main className="pd-main">

        {/* ═══ المنتج الرئيسي ═══ */}
        <div className="pd-grid" style={{ animation: "fadeUp .5s var(--ease) both" }}>

          {/* الصورة — معرض احترافي */}
          <div className="pd-gallery">
            <ProductGallery
              images={images}
              alt={prodName(product)}
              badge={pct ? (lang === "ar" ? `وفّر ${pct}%` : `Save ${pct}%`) : null}
            >
              {/* زر المفضلة */}
              <button onClick={(e) => { e.stopPropagation(); toggle(product); }}
                aria-label={lang === "ar" ? "المفضلة" : "Wishlist"}
                style={{ position: "absolute", top: 14, insetInlineEnd: 14, width: 40, height: 40, borderRadius: "var(--radius)", background: "var(--glass-bg)", border: "1px solid var(--line)", cursor: "pointer", color: wishlisted ? "var(--accent)" : "var(--text)", display: "flex", alignItems: "center", justifyContent: "center", transition: "transform .15s", zIndex: 4 }}
                onMouseDown={e => e.currentTarget.style.transform="scale(.9)"} onMouseUp={e => e.currentTarget.style.transform="scale(1)"}>
                <IBookmark size={20} filled={wishlisted} />
              </button>
              {/* 🔥 عدد المشاهدين */}
              <div style={{ position: "absolute", bottom: 14, insetInlineEnd: 14, background: "var(--glass)", backdropFilter: "blur(8px)", color: "var(--text)", borderRadius: "var(--radius)", padding: "6px 12px", fontSize: 12, fontWeight: 500, display: "flex", alignItems: "center", gap: 6, zIndex: 3 }}>
                <span style={{ width: 7, height: 7, borderRadius: "50%", background: "var(--ok)", display: "inline-block", animation: "pulse 1.5s infinite" }} />
                {viewers} {lang === "ar" ? "يشاهدون الآن" : "watching now"}
              </div>
            </ProductGallery>
          </div>

          {/* التفاصيل */}
          <div className="pd-body">

            <div>
              <nav className="pd-crumbs" aria-label="breadcrumb">
                <Link to="/home">{lang === "ar" ? "الرئيسية" : "Home"}</Link><span>/</span>
                {backCat ? <Link to={`/category/${backCat}`}>{product.category}</Link> : <span>{product.category}</span>}
              </nav>
              {product.brand && <div className="eyebrow" style={{ marginTop: 18 }}>{product.brand}</div>}
              <h1 className="pd-title">{prodName(product)}</h1>
              {/* متوسط التقييم */}
              {ratings.length > 0 && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
                  <Stars value={Math.round(avgRating)} size={16} />
                  <span style={{ fontSize: 13, fontWeight: 600, color: "var(--warn)" }}>{avgRating.toFixed(1)}</span>
                  <span style={{ fontSize: 12, color: "var(--text-3)" }}>({ratings.length} {lang === "ar" ? "تقييم" : "reviews"})</span>
                </div>
              )}
            </div>

            {/* السعر */}
            <div className="pd-price">
              <b className={pct ? "is-sale" : ""}>{fmtPrice(finalPrice)}</b>
              {variantPriceAdj > 0 && (
                <span style={{ fontSize: 13, color: "var(--ok)", fontWeight: 600 }}>+{fmtPrice(variantPriceAdj)}</span>
              )}
              {pct && (
                <>
                  <span style={{ textDecoration: "line-through", fontSize: 16, color: "var(--text-3)" }}>{fmtPrice(old)}</span>
                  <span style={{ background: "var(--accent)", color: "var(--on-ink)", borderRadius: "var(--radius)", padding: "3px 9px", fontWeight: 500, fontSize: 12 }}>−{pct}%</span>
                </>
              )}
              {product.returns === "Non-Returnable" && <span className="pd-tag">{lang === "ar" ? "غير قابل للإرجاع" : "Non-returnable"}</span>}
              {product.sku && <span className="pd-tag" style={{ fontFamily: "monospace" }}>SKU {product.sku}</span>}
            </div>

            {/* المخزون */}
            {stock !== null && (
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div style={{ width: 8, height: 8, borderRadius: "50%", background: stock === 0 ? "var(--bad)" : stock <= (product.lowStockThreshold || 5) ? "var(--warn)" : "var(--ok)" }} />
                <span style={{ fontSize: 13, fontWeight: 500, color: stock === 0 ? "var(--bad)" : stock <= (product.lowStockThreshold || 5) ? "var(--warn)" : "var(--ok)" }}>
                  {stock === 0 ? t("prod_sold_out") : stock <= (product.lowStockThreshold || 5) ? `${t("prod_low")} ${stock} ${t("prod_only")}` : t("prod_in_stock")}
                </span>
              </div>
            )}

            {timer && (
              <div style={{ background: "var(--accent-soft)", color: "var(--accent)", borderRadius: "var(--radius)", padding: "10px 16px", fontWeight: 500, fontSize: 14 }}>
                {t("prod_sale_ends")} <strong>{timer}</strong>
              </div>
            )}

            {/* الوصف */}
            {prodDesc(product) && (
              <p style={{ color: "var(--text-2)", lineHeight: 1.9, fontSize: 15, margin: 0, direction: lang === "ar" ? "rtl" : "ltr" }}>{prodDesc(product)}</p>
            )}

            {/* جدول المواصفات */}
            {(() => {
              const genderLabel = {
                Unisex: lang === "ar" ? "للجنسين" : "Unisex",
                Male:   lang === "ar" ? "ذكر"     : "Male",
                Female: lang === "ar" ? "أنثى"    : "Female",
              };
              const specs = [
                { label: lang === "ar" ? "المادة"          : "Material",            value: product.material },
                { label: lang === "ar" ? "اللون"           : "Color",               value: product.color },
                { label: lang === "ar" ? "الجنس المستهدف"  : "Target Gender",       value: genderLabel[product.targetGender] || product.targetGender },
                { label: lang === "ar" ? "العمر الموصى به" : "Recommended Age",     value: product.recommendedAge },
                { label: lang === "ar" ? "أبعاد المنتج"    : "Product Dimensions",  value: product.productDimensions },
                { label: lang === "ar" ? "أبعاد العبوة"    : "Package Dimensions",  value: product.packageDimensions },
                { label: lang === "ar" ? "وزن المنتج"      : "Product Weight",      value: product.weight ? `${product.weight} ${lang === "ar" ? "كغ" : "kg"}` : "" },
                { label: lang === "ar" ? "وزن العبوة"      : "Package Weight",      value: product.packageWeight ? `${product.packageWeight} ${lang === "ar" ? "كغ" : "kg"}` : "" },
                { label: lang === "ar" ? "الوزن الحجمي"    : "Volumetric Weight",   value: product.volumetricWeight ? `${product.volumetricWeight} ${lang === "ar" ? "كغ" : "kg"}` : "" },
              ].filter(s => s.value);
              if (!specs.length) return null;
              return (
                <div style={{ borderTop: "1px solid var(--line)", paddingTop: 14 }}>
                  <div style={{ fontWeight: 600, fontSize: 14, color: "var(--text)", marginBottom: 10 }}>
                    {lang === "ar" ? "المواصفات" : "Specifications"}
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 0, border: "1px solid var(--line)", borderRadius: "var(--radius)", overflow: "hidden" }}>
                    {specs.map((s, i) => (
                      <React.Fragment key={i}>
                        <div style={{ padding: "10px 14px", background: "var(--surface-2)", fontSize: 13, fontWeight: 500, color: "var(--text-2)", borderBottom: i < specs.length - 1 ? "1px solid var(--line)" : "none" }}>{s.label}</div>
                        <div style={{ padding: "10px 14px", fontSize: 13, color: "var(--text)", fontWeight: 600, borderBottom: i < specs.length - 1 ? "1px solid var(--line)" : "none" }}>{s.value}</div>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* الشارات */}
            {(product.badges || []).length > 0 && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {product.badges.map((b, i) => (
                  <span key={i} className="pd-tag">{b}</span>
                ))}
              </div>
            )}

            {/* ═══ اختيار المتغيرات ═══ */}
            {(product.variants || []).map(grp => {
              const selId = selectedVars[grp.id];
              return (
                <div key={grp.id}>
                  <div style={{ fontWeight: 600, fontSize: 14, color: "var(--text-2)", marginBottom: 10, display: "flex", alignItems: "center", gap: 6 }}>
                    {grp.name}
                    {grp.required && !selId && <span style={{ fontSize: 11, color: "var(--bad)", fontWeight: 600 }}>* مطلوب</span>}
                    {selId && (
                      <span style={{ fontSize: 12, background: "var(--tint)", color: "var(--text)", borderRadius: "var(--radius)", padding: "2px 10px", fontWeight: 600 }}>
                        {grp.options?.find(o=>o.id===selId)?.label}
                      </span>
                    )}
                  </div>
                  {grp.type === "color" ? (
                    /* دوائر الألوان */
                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                      {(grp.options || []).map(opt => (
                        <button key={opt.id} type="button" onClick={() => setSelectedVars(s => ({ ...s, [grp.id]: opt.id }))}
                          title={opt.label}
                          style={{ position: "relative", width: 38, height: 38, borderRadius: "50%", background: opt.hex || "#ccc", border: selId === opt.id ? "3px solid var(--text)" : "3px solid transparent", cursor: "pointer", boxShadow: selId === opt.id ? "0 0 0 2px var(--bg), 0 0 0 3px var(--text)" : "inset 0 0 0 1px rgba(0,0,0,.12)", transition: "all .15s", outline: "none" }}>
                          {selId === opt.id && (
                            <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: 14, fontWeight: 600, textShadow: "0 1px 3px rgba(0,0,0,.4)" }}><ICheck size={16} sw={2.4} /></span>
                          )}
                        </button>
                      ))}
                    </div>
                  ) : (
                    /* أزرار النص */
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {(grp.options || []).map(opt => {
                        const outOfStock = opt.stock !== null && opt.stock === 0;
                        const isSelected = selId === opt.id;
                        return (
                          <button key={opt.id} type="button" onClick={() => !outOfStock && setSelectedVars(s => ({ ...s, [grp.id]: opt.id }))}
                            disabled={outOfStock}
                            style={{ padding: "8px 18px", borderRadius: "var(--radius)", border: `1px solid ${isSelected ? "var(--text)" : "var(--line-strong)"}`, background: isSelected ? "var(--ink)" : "transparent", color: isSelected ? "var(--on-ink)" : outOfStock ? "var(--line-strong)" : "var(--text-2)", fontWeight: 500, fontSize: 14, minWidth: 52, cursor: outOfStock ? "not-allowed" : "pointer", fontFamily: "var(--font-body)", transition: "all .15s", position: "relative", textDecoration: outOfStock ? "line-through" : "none" }}>
                            {opt.label}
                            {opt.priceAdj > 0 && <span style={{ fontSize: 11, color: isSelected ? "var(--text)" : "var(--ok)", marginRight: 4 }}>+{opt.priceAdj}</span>}
                            {opt.stock !== null && opt.stock > 0 && opt.stock <= 3 && <span style={{ fontSize: 10, color: "var(--warn)", position: "absolute", top: -6, right: -4 }}>•</span>}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            {/* تنبيه لو لم يختر كل الخيارات */}
            {product.variants?.length > 0 && !allVariantsSelected && (
              <div style={{ background: "var(--warn-bg)", border: "1.5px solid var(--warn)", borderRadius: "var(--radius)", padding: "10px 14px", fontSize: 13, color: "var(--warn)", fontWeight: 600 }}>
                {lang === "ar" ? "يرجى اختيار جميع الخيارات المطلوبة" : "Please select all required options"}
              </div>
            )}

            {/* الكمية + أضف للسلة */}
            <div className="pd-cta">
              {/* مع رابط الدفع الكمية تكون 1 دائماً (الرابط مسعّر لقطعة وحدة) */}
              {canBuy && !hasPayLink && (
                <div className="pd-qty" aria-label={t("prod_qty")}>
                  <button onClick={() => setQty(q => Math.max(1, q - 1))} aria-label="−">−</button>
                  <span>{qty}</span>
                  <button onClick={() => setQty(q => stock ? Math.min(stock, q + 1) : q + 1)} aria-label="+">+</button>
                </div>
              )}
              <button onClick={handleAdd} disabled={!canBuy || !allVariantsSelected} className="btn-ink pd-add"
                style={(!canBuy || !allVariantsSelected) ? { background: "var(--surface-2)", color: "var(--text-3)", borderColor: "var(--surface-2)", cursor: "not-allowed" } : added ? { background: "var(--ok)", borderColor: "var(--ok)", color: "var(--surface)" } : undefined}>
                {added ? t("prod_added") : !canBuy ? t("prod_unavailable") : !allVariantsSelected ? (lang==="ar" ? "اختر الخيارات أولاً" : "Select options first") : t("prod_add")}
              </button>
            </div>
            {/* زر الدفع المباشر — يظهر إذا الأدمن ضاف رابط دفع للمنتج */}
            {hasPayLink && (() => {
              // الرابط مسعّر لسعر المنتج الأساسي وكمية 1 — ما ينفع مع خيار له سعر إضافي
              const payReady = canBuy && allVariantsSelected && variantPriceAdj === 0;
              const payStyle = { display: "flex", alignItems: "center", justifyContent: "center", gap: 8, height: 54, marginTop: 10, borderRadius: "var(--radius)", fontWeight: 700, fontSize: 15, textDecoration: "none", fontFamily: "var(--font-body)" };
              return payReady ? (
                <a href={product.paymentLink.trim()} rel="noopener noreferrer" className="btn-line" style={payStyle}>
                  {lang === "ar" ? "ادفع الآن" : "Pay now"} →
                </a>
              ) : (
                <>
                  <span aria-disabled="true" style={{ ...payStyle, background: "var(--surface-2)", color: "var(--text-3)", cursor: "not-allowed" }}>
                    {lang === "ar" ? "ادفع الآن" : "Pay now"}
                  </span>
                  {variantPriceAdj > 0 && (
                    <div style={{ fontSize: 12, color: "var(--text-3)", marginTop: 6 }}>
                      {lang === "ar" ? "الدفع المباشر ما يشتغل مع هذا الخيار — أضفه للسلة" : "Direct payment isn't available for this option — add to cart"}
                    </div>
                  )}
                </>
              );
            })()}
            {added && <Link to="/cart" className="btn-line" style={{ marginTop: -10 }}>{t("prod_cart")}</Link>}

            {/* وعود الخدمة */}
            <div className="pd-perks">
              <div><ITruck size={20} sw={1.4} /><span><b>{lang === "ar" ? "توصيل خلال 24 ساعة" : "24h delivery"}</b> · {lang === "ar" ? "شحن مجاني فوق 200 درهم" : "free over AED 200"}</span></div>
              {product.returns !== "Non-Returnable" && <div><IReturn size={20} sw={1.4} /><span><b>{lang === "ar" ? "إرجاع سهل" : "Easy returns"}</b> · {lang === "ar" ? "خلال 7 أيام" : "within 7 days"}</span></div>}
              <div><IShield size={20} sw={1.4} /><span><b>{lang === "ar" ? "دفع آمن" : "Secure checkout"}</b> · {lang === "ar" ? "بطاقة أو كاش عند الاستلام" : "card or cash on delivery"}</span></div>
            </div>

            {/* زر "خبّرني لما يرجع" — يظهر فقط للمنتج المنفذ */}
            {!canBuy && (
              <StockAlertBox productId={product.id} lang={lang} />
            )}

            {/* مشاركة */}
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <LikeButton productId={product.id} size="detail" />
              <span style={{ fontSize: 13, color: "var(--text-3)" }}>{lang === "ar" ? "شارك:" : "Share:"}</span>
              <button className="pd-icon-btn" onClick={shareWhatsApp}><IWhatsApp size={15} /> {lang === "ar" ? "واتساب" : "WhatsApp"}</button>
              <button className="pd-icon-btn" onClick={copyLink}><IShare size={15} /> {lang === "ar" ? "نسخ الرابط" : "Copy link"}</button>
            </div>
          </div>
        </div>

        <div className="pd-after">
        <ProductReviews id={id} ratings={ratings} refreshRatings={refreshRatings} avgRating={avgRating} user={user} t={t} lang={lang} />

        {/* ═══ منتجات قد تعجبك ═══ */}
        {related.length > 0 && (
          <div className="reveal" style={{ marginTop: 80 }}>
            <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginBottom: 28 }}>
              <h2 className="pd-sec-title">{t("related_title")}</h2>
              {backCat && <Link to={`/category/${backCat}`} className="link-u">{lang === "ar" ? "عرض الكل" : "View all"}</Link>}
            </div>
            <ProductGrid>{related.map((p, i) => <ProductCard key={p.id} p={p} idx={i} />)}</ProductGrid>
          </div>
        )}
        </div>

      </main>
    </div>
  );
}
