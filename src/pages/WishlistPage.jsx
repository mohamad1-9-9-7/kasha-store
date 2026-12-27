import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { useWishlist } from "../context/WishlistContext";
import { useLang } from "../context/LanguageContext";
import { T } from "../i18n";
import MiniNav from "../components/MiniNav";
import { useProducts } from "../hooks/useProducts";
import ProductCard, { ProductGrid } from "../components/ProductCard";
import { IBookmark, IArrow } from "../components/ui/icons";

export default function WishlistPage() {
  const { wishlist } = useWishlist();
  const { products } = useProducts();
  const { lang } = useLang();
  const ar = lang === "ar";
  const t = (k) => T[lang][k] ?? T.ar[k] ?? k;

  // Use the live product (price, stock, photos) when it still exists; fall back to the saved copy.
  const items = useMemo(() => wishlist.map((w) => {
    const p = products.find((x) => String(x.id) === String(w.id));
    return p ? { ...w, ...p } : w;
  }), [wishlist, products]);

  return (
    <div dir={ar ? "rtl" : "ltr"} style={{ minHeight: "100vh", background: "var(--bg)", color: "var(--text)" }}>
      <MiniNav backTo="/home" />
      <main style={{ maxWidth: 1280, margin: "0 auto", padding: "clamp(28px, 5vw, 56px) clamp(16px, 4vw, 40px) 0" }}>
        <div className="eyebrow">{ar ? "محفوظات" : "Saved"}</div>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, flexWrap: "wrap", margin: "12px 0 40px" }}>
          <h1 className="display" style={{ fontSize: "clamp(34px, 5.5vw, 68px)", lineHeight: 1.15, margin: 0 }}>{t("wishlist_title")}</h1>
          {items.length > 0 && <span style={{ color: "var(--text-2)", fontSize: 13, paddingBottom: 10 }}>{items.length} {ar ? "منتج" : "items"}</span>}
        </div>

        {items.length === 0 ? (
          <div style={{ textAlign: "center", padding: "64px 20px", color: "var(--text-3)", display: "flex", flexDirection: "column", alignItems: "center", gap: 12, borderTop: "1px solid var(--line)" }}>
            <IBookmark size={40} sw={1.2} />
            <h3 className="display" style={{ fontSize: 26, color: "var(--text)", margin: "6px 0 0" }}>{t("wishlist_empty")}</h3>
            <p style={{ margin: "0 0 10px" }}>{ar ? "اضغط على أيقونة الحفظ بأي منتج ليتحفظ هون." : "Tap the bookmark on any product to save it here."}</p>
            <Link to="/search?q=" className="btn-ink">{ar ? "تصفّح المنتجات" : "Browse products"} <IArrow size={15} /></Link>
          </div>
        ) : (
          <ProductGrid>{items.map((p, i) => <ProductCard key={p.id} p={p} idx={i} showCategory />)}</ProductGrid>
        )}
      </main>
    </div>
  );
}
