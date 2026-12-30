import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { useParams, Link, useNavigate, useSearchParams } from "react-router-dom";
import { C, shadow, r, slugify, fmt, fmtPrice, priceVat, catName, prodName } from "../Theme";
import { cldOptimize } from "../utils/cloudinary";
import MiniNav from "../components/MiniNav";
import { useLang } from "../context/LanguageContext";
import { T } from "../i18n";
import { useCategories } from "../hooks/useCategories";
import { useProducts } from "../hooks/useProducts";
import { usePageTitle } from "../hooks/usePageTitle";
import { useSettings } from "../hooks/useSettings";
import { useRatingsSummary } from "../hooks/useRatings";
import { useWishlist } from "../context/WishlistContext";
import { CartContext } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import ProductCard, { ProductCardStyles } from "../components/ProductCard";
import { ISearch, IGrid, IFilter, IBox, IBookmark } from "../components/ui/icons";
import LikeButton from "../components/LikeButton";
import { ProductSkeleton } from "../components/Skeleton";
import QuickView from "../components/QuickView";
import DualRangeSlider from "../components/DualRangeSlider";
import { getRecentlyViewed, addRecentlyViewed } from "../utils/recentlyViewed";
import { useCategoryFilters, NEW_DAYS } from "./category/useCategoryFilters";
import FilterSidebar from "./category/FilterSidebar";
import { IconFilterI, IconBroom } from "./category/filterParts";

const PAGE_SIZE = 24;


/* ═══════════ الصفحة الرئيسية ═══════════ */

export default function CategoryPage() {
  const { categoryId } = useParams();
  const navigate = useNavigate();
  const { lang } = useLang();
  const t = k => T[lang][k] ?? T.ar[k] ?? k;
  const [searchParams, setSearchParams] = useSearchParams();

  const [nowMs, setNowMs] = useState(Date.now());
  const [drawerOpen, setDrawerOpen] = useState(false);


  const { categories } = useCategories();
  const { products: allProds, loading: loadingProds } = useProducts();
  const ratingsSummary = useRatingsSummary();
  const { isWishlisted, toggle: toggleWish } = useWishlist() || { isWishlisted: () => false, toggle: () => {} };
  const { addToCart } = useContext(CartContext) || { addToCart: () => {} };
  const toast = useToast();
  const [showTop, setShowTop] = useState(false);
  const [quickViewProd, setQuickViewProd] = useState(null);
  const [viewMode, setViewMode] = useState(searchParams.get("view") || "grid"); // "grid" | "list"
  const [gridCols, setGridCols] = useState(Number(searchParams.get("cols") || 0)); // 0=auto, 2, 3, 4
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [recentlyViewed, setRecentlyViewed] = useState([]);

  useEffect(() => { setRecentlyViewed(getRecentlyViewed()); }, [quickViewProd]);

  const openQuickView = (p) => {
    setQuickViewProd(p);
    addRecentlyViewed(p);
  };

  const trackView = (p) => addRecentlyViewed(p);

  const catObj = useMemo(() => {
    return categories
      .map(c => typeof c === "string" ? { name: c } : c)
      .find(c => slugify(c?.name) === categoryId || slugify(c?.nameEn) === categoryId);
  }, [categories, categoryId]);

  const categoryName = useMemo(() => {
    return catObj ? catName(catObj) : categoryId;
  }, [catObj, categoryId, lang]);
  usePageTitle(categoryName, lang === "ar" ? `تسوّق ${categoryName} أونلاين في الإمارات — توصيل لكل الإمارات` : `Shop ${categoryName} online in the UAE — delivery to all emirates`);

  const products = useMemo(() => {
    const slugs = new Set([
      slugify(catObj?.name),
      slugify(catObj?.nameEn),
      categoryId,
    ].filter(Boolean));
    return allProds.filter(p => slugs.has(slugify(p?.category)));
  }, [allProds, categoryId, catObj]);

  const productStars = (pid) => Number(ratingsSummary[String(pid)]?.avg || 0);
  const productRatingCount = (pid) => Number(ratingsSummary[String(pid)]?.count || 0);

  const { settings: storeSettings } = useSettings();
  const filters = useCategoryFilters({ products, productStars, ratingsSummary, searchParams, setSearchParams, t, lang, viewMode, gridCols, freeShipThreshold: Number(storeSettings.freeShipThreshold) || 200 });
  const {
    search, setSearch, sort, setSort, priceMin, setPriceMin, priceMax, setPriceMax, minStars,
    setMinStars, brands, setBrands, colors, setColors, sizes, setSizes, ages, setAges, genders,
    setGenders, materials, setMaterials, availability, setAvailability, onSale, setOnSale,
    newArrivals, setNewArrivals, freeShip, setFreeShip, bestsellers, setBestsellers,
    minDiscount, setMinDiscount, facets, filtered, activeChips, clearAll, toggleIn,
  } = filters;

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 500);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // إعادة تعيين المعروض عند تغيير الفلاتر
  useEffect(() => { setVisibleCount(PAGE_SIZE); }, [search, sort, brands, colors, sizes, ages, genders, materials, priceMin, priceMax, minStars, availability, onSale, newArrivals, freeShip, bestsellers, minDiscount]);

  const handleQuickAdd = (e, p) => {
    e.preventDefault();
    e.stopPropagation();
    // A missing stock value is "unknown", not 0 (Number(null) is 0 and would block the add).
    const stock = p.stock === "" || p.stock == null ? NaN : Number(p.stock);
    if (Number.isFinite(stock) && stock <= 0) {
      toast?.(lang === "ar" ? "نفد المخزون" : "Out of stock", "error");
      return;
    }
    if ((p.variants || []).length > 0) {
      navigate(`/product/${p.id}`);
      return;
    }
    addToCart(p, 1);
    toast?.(lang === "ar" ? "أُضيف للسلة" : "Added to cart", "success");
  };

  const handleWishToggle = (e, p) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWish(p);
    const nowWish = !isWishlisted(p.id);
    toast?.(
      nowWish ? (lang === "ar" ? "أُضيف للمفضلة" : "Added to wishlist") : (lang === "ar" ? "أُزيل من المفضلة" : "Removed"),
      nowWish ? "success" : "info"
    );
  };

  const countdown = (endIso) => {
    if (!endIso) return null;
    const left = new Date(endIso) - nowMs;
    if (left <= 0) return null;
    const h = Math.floor(left / 3600000), m = Math.floor(left / 60000) % 60, s = Math.floor(left / 1000) % 60;
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const SidebarContent = <FilterSidebar f={filters} t={t} lang={lang} />;

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg)", fontFamily: "var(--font-body)", direction: lang === "ar" ? "rtl" : "ltr" }}>
      <style>{`
        @keyframes fadeUp { from{opacity:0;transform:translateY(16px)} to{opacity:1;transform:translateY(0)} }
        @keyframes slideIn { from{transform:translateX(100%)} to{transform:translateX(0)} }
        @keyframes pulse-scale { 0%{transform:scale(1)} 50%{transform:scale(1.08)} 100%{transform:scale(1)} }
        .prod-card { transition: transform .22s ease, box-shadow .22s ease; }
        .prod-card:hover { transform: translateY(-6px); box-shadow: 0 20px 44px rgba(0,0,0,.12)!important; }
        .prod-card:hover .prod-img-main { transform: scale(1.06); }
        .prod-card:hover .prod-img-hover { opacity: 1; }
        .skeleton { background: linear-gradient(90deg,var(--surface-2) 0%,var(--surface-2) 50%,var(--surface-2) 100%); background-size: 200% 100%; animation: shim 1.3s ease infinite; }
        @keyframes shim { 0%{background-position:200% 0} 100%{background-position:-200% 0} }
        .scroll-top-btn:hover { transform: translateY(-3px) scale(1.05); }

        /* عرض القائمة */
        .cat-grid.list-mode .prod-card {
          display: grid;
          grid-template-columns: 180px 1fr;
          align-items: stretch;
        }
        .cat-grid.list-mode .prod-card .prod-img-wrap {
          height: 100% !important;
          min-height: 160px;
        }
        .cat-grid.list-mode .prod-card > div:last-child {
          padding: 16px 20px !important;
          display: flex;
          flex-direction: column;
          justify-content: center;
        }
        @media(max-width:600px){
          .cat-grid.list-mode .prod-card { grid-template-columns: 120px 1fr; }
        }
        .cat-body { display:grid; grid-template-columns: 260px 1fr; gap: 24px; align-items: start; }
        .cat-sidebar { position: sticky; top: 20px; max-height: calc(100vh - 40px); overflow-y: auto; }
        .cat-filter-btn { display: none; }
        .cat-drawer { display: none; }
        @media(max-width:900px){
          .cat-body { grid-template-columns: 1fr; }
          .cat-sidebar { display: none; }
          .cat-filter-btn { display: inline-flex !important; }
          .cat-drawer.open { display: block; }
        }
        @media(max-width:768px){
          .cat-grid { grid-template-columns: repeat(2,1fr) !important; gap: 14px !important; }
          .cat-header { padding: 24px 16px !important; }
        }
        @media(max-width:480px){
          .cat-grid { grid-template-columns: repeat(2,1fr) !important; gap: 10px !important; }
        }
        .cat-sidebar::-webkit-scrollbar { width: 6px; }
        .cat-sidebar::-webkit-scrollbar-thumb { background: var(--surface-2); border-radius: 3px; }
      `}</style>

      <MiniNav title={categoryName} backTo="/home" sub={`${products.length} ${t("cat_products")}`} />

      <ProductCardStyles />

      <main style={{ maxWidth: 1280, margin: "0 auto", padding: "24px 20px" }}>

        {/* شريط الأدوات */}
        {products.length > 0 && (
          <div style={{ background: "var(--glass-bg)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", boxShadow: shadow.sm, padding: "12px 16px", marginBottom: 16, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 180, position: "relative" }}>
              <input
                placeholder={t("cat_search_ph")}
                value={search}
                onChange={e => setSearch(e.target.value)}
                style={{ width: "100%", padding: "9px 36px 9px 12px", borderRadius: "var(--radius)", border: "1.5px solid var(--line)", fontSize: 13, outline: "none", background: "var(--bg)", boxSizing: "border-box", fontFamily: "var(--font-body)" }}
              />
              <span style={{ position: "absolute", insetInlineEnd: 10, top: "50%", transform: "translateY(-50%)", color: "var(--text-3)", display: "flex", pointerEvents: "none" }}><ISearch size={16} /></span>
            </div>

            <button onClick={() => setDrawerOpen(true)} className="cat-filter-btn"
              style={{ padding: "9px 14px", borderRadius: "var(--radius)", border: `1.5px solid ${activeChips.length ? "var(--text)" : "var(--line)"}`, background: activeChips.length ? "var(--tint)" : "var(--bg)", color: activeChips.length ? "var(--text)" : "var(--text-2)", fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: "var(--font-body)", display: "inline-flex", alignItems: "center", gap: 7 }}>
              <IconFilterI size={13} /> {t("f_filters")} {activeChips.length > 0 && <span style={{ background: "var(--ink)", color: "var(--on-ink)", borderRadius: "var(--radius)", padding: "1px 7px", fontSize: 11 }}>{activeChips.length}</span>}
            </button>

            <div style={{ color: "var(--text-2)", fontSize: 13, fontWeight: 600 }}>
              <strong style={{ color: "var(--text)" }}>{filtered.length}</strong> {t("f_results_count")}
            </div>

            <select value={sort} onChange={e => setSort(e.target.value)}
              style={{ padding: "9px 12px", borderRadius: "var(--radius)", border: "1.5px solid var(--line)", fontSize: 13, background: "var(--bg)", color: "var(--text-2)", fontWeight: 600, fontFamily: "var(--font-body)", cursor: "pointer", outline: "none" }}>
              <option value="default">{t("cat_sort_new")}</option>
              <option value="bestselling">{t("cat_sort_bestselling")}</option>
              <option value="price-asc">{t("cat_sort_price_asc")}</option>
              <option value="price-desc">{t("cat_sort_price_desc")}</option>
              <option value="rating">{lang === "ar" ? "الأعلى تقييماً" : "Top Rated"}</option>
              <option value="discount">{t("cat_sort_discount")}</option>
            </select>

            {/* تبديل العرض */}
            <div style={{ display: "inline-flex", background: "var(--surface-2)", borderRadius: "var(--radius)", padding: 3, gap: 2 }}>
              <button onClick={() => setViewMode("grid")} title={lang === "ar" ? "شبكة" : "Grid"}
                style={{ padding: "6px 10px", borderRadius: "var(--radius)", border: "none", background: viewMode === "grid" ? "var(--surface)" : "transparent", color: viewMode === "grid" ? "var(--text)" : "var(--text-2)", cursor: "pointer", fontSize: 14, fontWeight: 600, boxShadow: viewMode === "grid" ? shadow.sm : "none" }}>
                <IGrid size={15} />
              </button>
              <button onClick={() => setViewMode("list")} title={lang === "ar" ? "قائمة" : "List"}
                style={{ padding: "6px 10px", borderRadius: "var(--radius)", border: "none", background: viewMode === "list" ? "var(--surface)" : "transparent", color: viewMode === "list" ? "var(--text)" : "var(--text-2)", cursor: "pointer", fontSize: 14, fontWeight: 600, boxShadow: viewMode === "list" ? shadow.sm : "none" }}>
                <IFilter size={15} />
              </button>
            </div>

            {/* كثافة الشبكة */}
            {viewMode === "grid" && (
              <div className="cat-density" style={{ display: "inline-flex", background: "var(--surface-2)", borderRadius: "var(--radius)", padding: 3, gap: 2 }}>
                {[{ n: 2, l: "2" }, { n: 3, l: "3" }, { n: 4, l: "4" }].map(x => (
                  <button key={x.n} onClick={() => setGridCols(gridCols === x.n ? 0 : x.n)} title={`${x.n} cols`}
                    style={{ padding: "6px 10px", borderRadius: "var(--radius)", border: "none", background: gridCols === x.n ? "var(--surface)" : "transparent", color: gridCols === x.n ? "var(--text)" : "var(--text-2)", cursor: "pointer", fontSize: 12, fontWeight: 600, boxShadow: gridCols === x.n ? shadow.sm : "none" }}>
                    {x.l}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* رقائق الفلاتر المفعّلة */}
        {activeChips.length > 0 && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14, alignItems: "center" }}>
            <span style={{ fontSize: 12, color: "var(--text-2)", fontWeight: 600 }}>{activeChips.length} {t("f_active")}:</span>
            {activeChips.map(c => (
              <button key={c.key} onClick={c.clear} style={{
                background: "var(--tint)", color: "var(--text)", border: "1px solid var(--accent)", borderRadius: "var(--radius)",
                padding: "4px 10px", fontSize: 11, fontWeight: 600, cursor: "pointer", fontFamily: "var(--font-body)",
                display: "inline-flex", alignItems: "center", gap: 5,
              }}>
                {c.label}
                <span style={{ fontSize: 13, lineHeight: 1 }}>×</span>
              </button>
            ))}
            <button onClick={clearAll} style={{
              background: "transparent", color: "var(--bad)", border: "none", fontSize: 12, fontWeight: 600,
              cursor: "pointer", fontFamily: "var(--font-body)", padding: "4px 8px",
              display: "inline-flex", alignItems: "center", gap: 5,
            }}>
              <IconBroom size={12} /> {t("f_clear_all")}
            </button>
          </div>
        )}

        <div className="cat-body">
          {/* الشريط الجانبي (ديسكتوب) */}
          <aside className="cat-sidebar" style={{
            background: "var(--glass-bg)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)",
            boxShadow: shadow.sm, padding: "16px 18px",
          }}>
            {SidebarContent}
          </aside>

          {/* المنتجات */}
          <div>
            {loadingProds ? (
              <div className="cat-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 18 }}>
                {[1,2,3,4,5,6,7,8].map(i => <ProductSkeleton key={i} />)}
              </div>
            ) : filtered.length === 0 ? (
              <div style={{ textAlign: "center", padding: "80px 20px", background: "var(--glass-bg)", borderRadius: "var(--radius-lg)", border: "2px dashed var(--line)" }}>
                <div style={{ display: "flex", justifyContent: "center", color: "var(--text-3)", marginBottom: 14 }}><IBox size={44} sw={1.2} /></div>
                <h3 style={{ fontSize: 18, fontWeight: 600, color: "var(--text)", marginBottom: 8 }}>
                  {search || activeChips.length ? (lang === "ar" ? "لا توجد نتائج" : "No results") : (lang === "ar" ? "لا توجد منتجات" : "No products yet")}
                </h3>
                <p style={{ color: "var(--text-3)", marginBottom: 24 }}>
                  {search || activeChips.length ? (lang === "ar" ? "جرّب تعديل الفلاتر" : "Try adjusting filters") : (lang === "ar" ? "عد لاحقاً" : "Check back later")}
                </p>
                {activeChips.length > 0 ? (
                  <button onClick={clearAll} style={{
                    background: "var(--ink)", color: "var(--on-ink)", border: "none", borderRadius: "var(--radius)",
                    padding: "11px 22px", fontWeight: 600, fontFamily: "var(--font-body)", cursor: "pointer",
                    boxShadow: "0 6px 18px rgba(26,26,26,.25)",
                    display: "inline-flex", alignItems: "center", gap: 7,
                  }}>
                    <IconBroom size={14} /> {t("f_clear_all")}
                  </button>
                ) : (
                  <Link to="/home" style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "var(--ink)", color: "var(--on-ink)", borderRadius: "var(--radius)", padding: "11px 22px", fontWeight: 600, boxShadow: "0 6px 18px transparent" }}>
                    ← {lang === "ar" ? "الأقسام" : "Categories"}
                  </Link>
                )}
              </div>
            ) : (
              <>
              <div className={`cat-grid${viewMode === "list" ? " list-mode" : ""}`} style={{
                display: "grid",
                gridTemplateColumns: viewMode === "list" ? "1fr" : (gridCols > 0 ? `repeat(${gridCols}, 1fr)` : "repeat(auto-fill, minmax(220px, 1fr))"),
                gap: viewMode === "list" ? 12 : "32px 18px",
              }}>
                {filtered.slice(0, visibleCount).map((p, idx) => {
                  if (viewMode !== "list") {
                    return <ProductCard key={p.id} p={p} idx={idx} rating={{ stars: productStars(p.id), count: productRatingCount(p.id) }} onQuickView={openQuickView} onOpen={trackView} />;
                  }
                  const price = Number(p.price), old = Number(p.oldPrice);
                  const pct = (Number.isFinite(old) && old > price) ? Math.round(100 - (price / old) * 100) : null;
                  const stock = Number.isFinite(Number(p.stock)) ? Number(p.stock) : null;
                  const timer = countdown(p.saleEnd);
                  const soldOut = stock === 0;
                  const low = stock !== null && stock > 0 && stock <= (p.lowStockThreshold || 5);
                  const isNew = (() => {
                    const c = p.createdAt ? new Date(p.createdAt).getTime() : 0;
                    return c && Date.now() - c <= NEW_DAYS * 86400000;
                  })();
                  const imgs = [p.image, ...(Array.isArray(p.images) ? p.images.filter(x => x && x !== p.image) : [])].filter(Boolean);
                  const PLACEHOLDER = "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='300' viewBox='0 0 400 300'%3E%3Crect fill='%23F1F5F9' width='100%25' height='100%25'/%3E%3Ctext x='50%25' y='50%25' font-size='80' text-anchor='middle' dy='.3em'%3E%F0%9F%93%A6%3C/text%3E%3C/svg%3E";
                  const mainImg = imgs[0] || PLACEHOLDER;
                  const hoverImg = imgs[1];
                  const wished = isWishlisted(p.id);
                  const hasVariants = (p.variants || []).length > 0;

                  return (
                    <article key={p.id} className="prod-card"
                      style={{ background: "var(--glass-bg)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", boxShadow: shadow.sm, overflow: "hidden", animation: `fadeUp .4s ${idx * 0.03}s both`, position: "relative" }}>

                      <Link to={`/product/${p.id}`} onClick={() => trackView(p)} style={{ display: "block", position: "relative" }}>
                        <div className="prod-img-wrap" style={{ position: "relative", overflow: "hidden", height: 200, background: "var(--bg)" }}>
                          <img src={cldOptimize(mainImg, { w: 500, h: 500 })}
                            alt={prodName(p)} className="prod-img-main"
                            loading={idx < 8 ? "eager" : "lazy"}
                            decoding="async"
                            width={250} height={250}
                            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", transition: "opacity .3s ease, transform .4s ease" }}
                            onError={e => { if (e.currentTarget.src !== PLACEHOLDER) e.currentTarget.src = PLACEHOLDER; }} />
                          {hoverImg && (
                            <img src={cldOptimize(hoverImg, { w: 500, h: 500 })} alt="" className="prod-img-hover"
                              loading="lazy" decoding="async" width={250} height={250}
                              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: 0, transition: "opacity .3s ease" }}
                              onError={e => { e.currentTarget.style.display = "none"; }} />
                          )}

                          {/* شارات متراكمة */}
                          <div style={{ position: "absolute", top: 8, insetInlineEnd: 8, display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-end" }}>
                            {pct && <span style={{ background: "var(--accent)", color: "var(--on-ink)", borderRadius: "var(--radius)", padding: "3px 9px", fontWeight: 600, fontSize: 11 }}>-{pct}%</span>}
                            {isNew && <span style={{ background: "var(--ok)", color: "var(--surface)", borderRadius: "var(--radius)", padding: "3px 9px", fontWeight: 600, fontSize: 11 }}>{t("f_new_arrivals")}</span>}
                            {low && <span style={{ background: "var(--warn)", color: "var(--surface)", borderRadius: "var(--radius)", padding: "3px 9px", fontWeight: 600, fontSize: 11 }}>{lang === "ar" ? `بقي ${stock}` : `${stock} left`}</span>}
                          </div>
                          <div style={{ position: "absolute", top: 8, insetInlineStart: 8, display: "flex", flexDirection: "column", gap: 4 }}>
                            {p.featured && <span style={{ background: "var(--warn)", color: "var(--surface)", borderRadius: "var(--radius)", padding: "3px 9px", fontWeight: 600, fontSize: 11 }}>{lang === "ar" ? "مميّز" : "Featured"}</span>}
                          </div>

                          {/* زر الإعجاب (قلب مع العدد) */}
                          <div style={{ position: "absolute", bottom: 8, insetInlineStart: 8, zIndex: 2 }}>
                            <LikeButton productId={p.id} size="card" stopLinkClick />
                          </div>
                          {/* زر الحفظ */}
                          <button onClick={e => handleWishToggle(e, p)} title={lang === "ar" ? "المفضلة" : "Wishlist"}
                            style={{
                              position: "absolute", bottom: 8, insetInlineEnd: 8, width: 34, height: 34, borderRadius: "50%",
                              background: wished ? "var(--ink)" : "rgba(255,255,255,.92)", color: wished ? "var(--on-ink)" : "var(--text)", border: "none", cursor: "pointer",
                              display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16,
                              boxShadow: "0 4px 12px rgba(0,0,0,.15)", transition: "transform .15s, background .15s",
                            }}
                            onMouseDown={e => e.currentTarget.style.transform = "scale(.85)"}
                            onMouseUp={e => e.currentTarget.style.transform = "scale(1)"}
                          >
                            <span style={{ filter: wished ? "none" : "grayscale(.3)" }}><IBookmark size={18} filled={wished} /></span>
                          </button>

                          {soldOut && (
                            <div style={{ position: "absolute", inset: 0, background: "rgba(15,23,42,.55)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                              <span style={{ background: "var(--glass-bg)", color: "var(--text)", borderRadius: "var(--radius)", padding: "7px 14px", fontWeight: 600, fontSize: 13 }}>{t("prod_sold_out")}</span>
                            </div>
                          )}
                        </div>
                      </Link>

                      <div style={{ padding: "14px" }}>
                        {p.brand && <div style={{ fontSize: 10, fontWeight: 600, color: "var(--ok)", marginBottom: 4, textTransform: "uppercase" }}>{p.brand}</div>}
                        <Link to={`/product/${p.id}`} style={{ display: "block", fontWeight: 600, fontSize: 14, color: "var(--text)", marginBottom: 6, lineHeight: 1.4, textDecoration: "none", minHeight: 38 }}>{prodName(p)}</Link>

                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                          <span style={{ fontWeight: 600, fontSize: 16, color: "var(--text)" }}>{fmtPrice(price)}</span>
                          {pct && <span style={{ textDecoration: "line-through", fontSize: 12, color: "var(--text-3)" }}>{fmtPrice(old)}</span>}
                        </div>
                        {productRatingCount(p.id) > 0 && (
                          <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 6, fontSize: 11, color: "var(--warn)", fontWeight: 600 }}>
                            <span>{productStars(p.id).toFixed(1)}</span>
                            <span style={{ color: "var(--text-3)", fontWeight: 600 }}>({productRatingCount(p.id)})</span>
                          </div>
                        )}

                        {timer && <div style={{ fontSize: 11, color: "var(--accent)", fontWeight: 600, marginBottom: 6 }}>{timer}</div>}

                        {/* أزرار إجراء سريع */}
                        <div style={{ display: "flex", gap: 6 }}>
                          <button
                            onClick={e => handleQuickAdd(e, p)}
                            disabled={soldOut}
                            title={hasVariants ? (lang === "ar" ? "اختر المقاس" : "Choose options") : (lang === "ar" ? "أضف للسلة" : "Add to cart")}
                            style={{
                              flex: 1, background: soldOut ? "var(--surface-2)" : "var(--ink)",
                              color: soldOut ? "var(--text-3)" : "var(--on-ink)", border: "none", borderRadius: "var(--radius)", padding: "9px",
                              fontWeight: 600, fontSize: 12, cursor: soldOut ? "not-allowed" : "pointer",
                              fontFamily: "var(--font-body)",
                              boxShadow: soldOut ? "none" : "0 4px 14px transparent",
                            }}>
                            {soldOut ? t("prod_unavailable") : (hasVariants ? `${lang === "ar" ? "اختر" : "Options"}` : `${lang === "ar" ? "أضف للسلة" : "Add"}`)}
                          </button>
                          <button onClick={e => { e.preventDefault(); e.stopPropagation(); openQuickView(p); }}
                            title={lang === "ar" ? "نظرة سريعة" : "Quick View"}
                            style={{
                              background: "var(--surface-2)", color: "var(--text-2)", border: "none", borderRadius: "var(--radius)",
                              padding: "9px 12px", fontWeight: 600, fontSize: 12, cursor: "pointer",
                              display: "inline-flex", alignItems: "center",
                            }}></button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* تحميل المزيد */}
              {filtered.length > visibleCount && (
                <div style={{ textAlign: "center", marginTop: 24 }}>
                  <button onClick={() => setVisibleCount(c => c + PAGE_SIZE)}
                    style={{
                      padding: "12px 28px", borderRadius: "var(--radius)", border: "1.5px solid var(--text)",
                      background: "var(--glass-bg)", color: "var(--text)", fontWeight: 600, fontSize: 14,
                      cursor: "pointer", fontFamily: "var(--font-body)",
                      boxShadow: "0 6px 18px transparent",
                    }}>
                    ↓ {lang === "ar" ? `عرض المزيد (${filtered.length - visibleCount})` : `Load More (${filtered.length - visibleCount})`}
                  </button>
                  <div style={{ fontSize: 11, color: "var(--text-3)", marginTop: 8, fontWeight: 600 }}>
                    {lang === "ar" ? `${Math.min(visibleCount, filtered.length)} من ${filtered.length}` : `${Math.min(visibleCount, filtered.length)} of ${filtered.length}`}
                  </div>
                </div>
              )}
              </>
            )}
          </div>
        </div>

        {/* شوهد مؤخراً */}
        {recentlyViewed.length > 0 && (
          <section style={{ marginTop: 40, paddingTop: 24, borderTop: "1px solid var(--line)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: "var(--text)" }}>{lang === "ar" ? "شوهد مؤخراً" : "Recently Viewed"}
              </h3>
              <span style={{ fontSize: 12, color: "var(--text-2)", fontWeight: 600 }}>
                {recentlyViewed.length} {lang === "ar" ? "منتج" : "items"}
              </span>
            </div>
            <div style={{
              display: "flex", gap: 12, overflowX: "auto", paddingBottom: 8,
              scrollbarWidth: "thin",
            }}>
              {recentlyViewed.map((p) => {
                const price = Number(p.price), old = Number(p.oldPrice);
                const pct = (Number.isFinite(old) && old > price) ? Math.round(100 - (price / old) * 100) : null;
                return (
                  <Link key={p.id} to={`/product/${p.id}`}
                    style={{
                      flexShrink: 0, width: 160, background: "var(--glass-bg)", borderRadius: "var(--radius-lg)",
                      border: "1px solid var(--line)", overflow: "hidden", textDecoration: "none",
                      boxShadow: shadow.sm, transition: "transform .2s",
                    }}
                    onMouseEnter={e => e.currentTarget.style.transform = "translateY(-3px)"}
                    onMouseLeave={e => e.currentTarget.style.transform = "translateY(0)"}
                  >
                    <div style={{ height: 120, overflow: "hidden", background: "var(--bg)" }}>
                      <img src={cldOptimize(p.image, { w: 300, h: 300 }) || "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Crect fill='%23F1F5F9' width='100%25' height='100%25'/%3E%3Ctext x='50%25' y='50%25' font-size='60' text-anchor='middle' dy='.3em'%3E%F0%9F%93%A6%3C/text%3E%3C/svg%3E"} alt={prodName(p)}
                        loading="lazy" decoding="async" width={150} height={150}
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        onError={e => { e.currentTarget.onerror = null; e.currentTarget.style.display = "none"; }} />
                    </div>
                    <div style={{ padding: "10px 12px" }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text)", marginBottom: 4, lineHeight: 1.3, minHeight: 32, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>
                        {prodName(p)}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <span style={{ fontWeight: 600, fontSize: 13, color: "var(--text)" }}>{fmtPrice(price)}</span>
                        {pct && <span style={{ textDecoration: "line-through", fontSize: 10, color: "var(--text-3)" }}>{fmtPrice(old)}</span>}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {/* درج الجوال */}
      {drawerOpen && (
        <>
          <div onClick={() => setDrawerOpen(false)} style={{
            position: "fixed", inset: 0, background: "rgba(15,23,42,.55)", zIndex: 998,
          }} />
          <div style={{
            position: "fixed", top: 0, insetInlineEnd: 0, bottom: 0, width: "min(340px, 90vw)",
            background: "var(--glass-bg)", zIndex: 999, animation: "slideIn .25s ease", overflowY: "auto",
            boxShadow: "-12px 0 32px rgba(0,0,0,.18)", padding: "16px 18px",
            direction: lang === "ar" ? "rtl" : "ltr",
          }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
              <span style={{ fontSize: 12, color: "var(--text-2)", fontWeight: 600 }}>
                {filtered.length} {t("f_results_count")}
              </span>
              <button onClick={() => setDrawerOpen(false)} style={{
                background: "var(--surface-2)", border: "none", borderRadius: "var(--radius)", width: 32, height: 32,
                fontSize: 18, cursor: "pointer", color: "var(--text-2)", fontWeight: 600,
              }}>
                ×
              </button>
            </div>
            {SidebarContent}
            <button onClick={() => setDrawerOpen(false)} style={{
              position: "sticky", bottom: 0, marginTop: 18, width: "100%",
              background: "var(--ink)", color: "var(--on-ink)", border: "none",
              borderRadius: "var(--radius)", padding: "12px", fontWeight: 600, fontSize: 14, cursor: "pointer",
              fontFamily: "var(--font-body)", boxShadow: "0 8px 20px transparent",
            }}>{t("f_apply")} ({filtered.length})
            </button>
          </div>
        </>
      )}

      {/* النظرة السريعة */}
      {quickViewProd && <QuickView product={quickViewProd} onClose={() => setQuickViewProd(null)} />}

      {/* زر الصعود للأعلى */}
      {showTop && (
        <button onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="scroll-top-btn"
          aria-label={lang === "ar" ? "إلى الأعلى" : "Scroll to top"}
          style={{
            position: "fixed", bottom: 20, insetInlineEnd: 20, width: 46, height: 46, borderRadius: "50%",
            background: "var(--ink)", color: "var(--on-ink)", border: "none",
            cursor: "pointer", fontSize: 20, fontWeight: 600, zIndex: 900,
            boxShadow: "0 10px 24px transparent", transition: "transform .15s",
            animation: "fadeUp .3s both",
          }}>
          ↑
        </button>
      )}
    </div>
  );
}
