import React, { useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fmtPrice, prodName, prodDesc } from "../Theme";
import { useLang } from "../context/LanguageContext";
import { T } from "../i18n";
import { CartContext } from "../context/CartContext";
import { useWishlist } from "../context/WishlistContext";
import { useToast } from "../context/ToastContext";
import { IBookmark } from "./ui/icons";
import LikeButton from "./LikeButton";

export default function QuickView({ product, onClose }) {
  const { lang } = useLang();
  const t = k => T[lang][k] ?? T.ar[k] ?? k;
  const { addToCart } = useContext(CartContext) || { addToCart: () => {} };
  const { toggle: toggleWish, isWishlisted } = useWishlist() || { toggle: () => {}, isWishlisted: () => false };
  const toast = useToast();

  const [qty, setQty] = useState(1);
  const [selectedVariants, setSelectedVariants] = useState({});
  const [activeImg, setActiveImg] = useState(0);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [onClose]);

  if (!product) return null;

  const price = Number(product.price);
  const old = Number(product.oldPrice);
  const pct = (Number.isFinite(old) && old > price) ? Math.round(100 - (price / old) * 100) : null;
  // A missing stock value means "unknown", not 0 (Number(null) is 0 and would show Sold out).
  const stock = product.stock === "" || product.stock == null ? NaN : Number(product.stock);
  const soldOut = Number.isFinite(stock) && stock <= 0;
  const imgs = [product.image, ...(Array.isArray(product.images) ? product.images.filter(x => x && x !== product.image) : [])].filter(Boolean);
  const wished = isWishlisted(product.id);
  const hasVariants = (product.variants || []).length > 0;
  // Same rule as the product page: only groups marked required must be chosen.
  const allVariantsSelected = !hasVariants || (product.variants || []).every((g, gi) => !g.required || selectedVariants[g.id ?? `g-${gi}`]);

  const onAdd = () => {
    if (soldOut) return;
    if (!allVariantsSelected) {
      toast?.(lang === "ar" ? "اختر كل الخيارات" : "Select all options", "warning");
      return;
    }
    // Same cart line as the product page: the chosen options are listed, and the price
    // includes their extra price (the server charges the same amount).
    const variantSummary = [];
    let extra = 0;
    (product.variants || []).forEach((g, gi) => {
      const gid = g.id ?? `g-${gi}`;
      (g.options || []).forEach((o, oi) => {
        const oid = o.id ?? `o-${gi}-${oi}`;
        if (selectedVariants[gid] === oid) {
          variantSummary.push({ group: g.name, value: o.label, hex: o.hex });
          extra += Number(o.priceAdj) || 0;
        }
      });
    });
    addToCart({
      id: product.id,
      name: product.name,
      nameEn: product.nameEn,
      price: (Number.isFinite(price) ? price : 0) + extra,
      image: product.image || product.images?.[0] || "",
      category: product.category || "",
      variantSummary,
    }, qty);
    toast?.(lang === "ar" ? "أُضيف للسلة" : "Added to cart", "success");
    onClose();
  };

  return (
    <div onClick={onClose} style={{
      position: "fixed", inset: 0, background: "rgba(15,23,42,.7)", zIndex: 1000,
      display: "flex", alignItems: "center", justifyContent: "center", padding: 16,
      animation: "qvFade .2s ease", direction: lang === "ar" ? "rtl" : "ltr",
    }}>
      <style>{`
        @keyframes qvFade{from{opacity:0}to{opacity:1}}
        @keyframes qvIn{from{opacity:0;transform:translateY(20px) scale(.97)}to{opacity:1;transform:translateY(0) scale(1)}}
        .qv-box{animation: qvIn .25s ease}
      `}</style>
      <div className="qv-box" onClick={e => e.stopPropagation()} style={{
        background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "var(--radius)", maxWidth: 860, position: "relative", width: "100%", maxHeight: "90vh",
        overflow: "auto", boxShadow: "0 24px 64px rgba(0,0,0,.3)",
        display: "grid", gridTemplateColumns: "1fr 1fr", gap: 0, fontFamily: "var(--font-body)",
      }}>
        {/* إغلاق */}
        <button onClick={onClose} style={{
          position: "absolute", top: 16, insetInlineEnd: 16, width: 32, height: 32, borderRadius: "var(--radius)", border: "1px solid var(--line)",
          background: "var(--surface)", cursor: "pointer", fontSize: 16, color: "var(--text)", zIndex: 2,
        }}>×</button>

        {/* صور */}
        <div style={{ background: "var(--surface-2)", borderInlineEnd: "1px solid var(--line)" }}>
          <div style={{ overflow: "hidden", background: "var(--surface-2)", aspectRatio: "1/1", position: "relative" }}>
            <img src={imgs[activeImg] || "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='500' height='500'%3E%3Crect fill='%23F1F5F9' width='100%25' height='100%25'/%3E%3Ctext x='50%25' y='50%25' font-size='120' text-anchor='middle' dy='.3em'%3E%F0%9F%93%A6%3C/text%3E%3C/svg%3E"} alt={prodName(product)}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
              onError={e => { e.currentTarget.onerror = null; e.currentTarget.style.display = "none"; }} />
            {pct && (
              <span style={{ position: "absolute", top: 12, insetInlineEnd: 12, background: "var(--accent)", color: "var(--on-ink)", borderRadius: "var(--radius)", padding: "4px 11px", fontWeight: 600, fontSize: 13 }}>
                -{pct}%
              </span>
            )}
          </div>
          {imgs.length > 1 && (
            <div style={{ display: "flex", gap: 8, marginTop: 10, overflowX: "auto" }}>
              {imgs.map((u, i) => (
                <button key={i} onClick={() => setActiveImg(i)} style={{
                  flexShrink: 0, width: 56, height: 56, borderRadius: "var(--radius)", overflow: "hidden",
                  border: `2px solid ${activeImg === i ? "var(--text)" : "var(--line)"}`, cursor: "pointer", padding: 0, background: "var(--surface)",
                }}>
                  <img src={u} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* تفاصيل */}
        <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 12 }}>
          {product.brand && <div style={{ fontSize: 11, fontWeight: 600, color: "var(--accent)", textTransform: "uppercase", letterSpacing: ".14em" }}>{product.brand}</div>}
          <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: 26, fontWeight: 600, color: "var(--text)", lineHeight: 1.25 }}>{prodName(product)}</h2>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontWeight: 600, fontSize: 20, color: "var(--accent)" }}>{fmtPrice(price)}</span>
            {pct && <span style={{ textDecoration: "line-through", fontSize: 16, color: "var(--text-3)" }}>{fmtPrice(old)}</span>}
          </div>

          {soldOut ? (
            <span style={{ display: "inline-block", width: "fit-content", background: "var(--bad-bg)", color: "var(--bad)", borderRadius: "var(--radius)", padding: "5px 12px", fontWeight: 600, fontSize: 13 }}>
              {t("prod_sold_out")}
            </span>
          ) : stock > 0 ? (
            <span style={{ display: "inline-block", width: "fit-content", background: "var(--ok-bg)", color: "var(--ok)", borderRadius: "var(--radius)", padding: "5px 12px", fontWeight: 600, fontSize: 13 }}>
              {stock <= (product.lowStockThreshold || 5) ? `${lang === "ar" ? `بقي ${stock} فقط!` : `Only ${stock} left!`}` : t("prod_in_stock")}
            </span>
          ) : null}

          {prodDesc(product) && (
            <p style={{ margin: 0, color: "var(--text-2)", fontSize: 14, lineHeight: 1.6, maxHeight: 100, overflow: "auto" }}>
              {prodDesc(product)}
            </p>
          )}

          {/* الخيارات */}
          {(product.variants || []).map((g, gi) => {
            const gid = g.id ?? `g-${gi}`;
            return (
              <div key={gid}>
                <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-2)", marginBottom: 6 }}>{g.name}</div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {(g.options || []).map((o, oi) => {
                    const oid = o.id ?? `o-${gi}-${oi}`;
                    const active = selectedVariants[gid] === oid;
                    return (
                      <button key={oid} onClick={() => setSelectedVariants(s => ({ ...s, [gid]: oid }))}
                        style={{
                          padding: "6px 12px", background: active ? "var(--ink)" : "var(--surface-2)",
                          color: active ? "var(--on-ink)" : "var(--text-2)", border: "none", borderRadius: "var(--radius)",
                          fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "var(--font-body)",
                        }}>
                        {g.type === "color" && o.hex && <span style={{ display: "inline-block", width: 12, height: 12, borderRadius: "50%", background: o.hex, marginInlineEnd: 6, verticalAlign: "middle", border: "1px solid #fff" }} />}
                        {o.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* الكمية */}
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-2)" }}>{t("prod_qty")}</span>
            <div style={{ display: "inline-flex", alignItems: "center", border: "1px solid var(--line)", borderRadius: "var(--radius)", overflow: "hidden" }}>
              <button onClick={() => setQty(q => Math.max(1, q - 1))}
                style={{ width: 32, height: 32, border: "none", background: "transparent", cursor: "pointer", fontSize: 16, fontWeight: 600 }}>−</button>
              <span style={{ minWidth: 28, textAlign: "center", fontWeight: 600 }}>{qty}</span>
              <button onClick={() => setQty(q => q + 1)}
                style={{ width: 32, height: 32, border: "none", background: "transparent", cursor: "pointer", fontSize: 16, fontWeight: 600 }}>+</button>
            </div>
          </div>

          {/* أزرار */}
          <div style={{ display: "flex", gap: 8, marginTop: "auto" }}>
            <button onClick={onAdd} disabled={soldOut}
              style={{
                flex: 1, background: soldOut ? "var(--surface-2)" : "var(--ink)",
                color: soldOut ? "var(--text-3)" : "var(--on-ink)", border: "none", borderRadius: "var(--radius)", padding: "12px",
                fontWeight: 600, fontSize: 14, cursor: soldOut ? "not-allowed" : "pointer",
                fontFamily: "var(--font-body)",
                boxShadow: soldOut ? "none" : "0 8px 20px transparent",
              }}>
              {soldOut ? t("prod_unavailable") : t("prod_add")}
            </button>
            <button onClick={() => { toggleWish(product); }} title={lang === "ar" ? "المفضلة" : "Wishlist"}
              style={{
                width: 46, background: wished ? "var(--bad-bg)" : "var(--surface-2)", border: `2px solid ${wished ? "var(--bad)" : "transparent"}`,
                borderRadius: "var(--radius)", cursor: "pointer", fontSize: 18,
              }}>
              <IBookmark size={18} filled={wished} />
            </button>
            <LikeButton productId={product.id} size="detail" />
            <Link to={`/product/${product.id}`} onClick={onClose}
              style={{
                background: "var(--surface-2)", color: "var(--text-2)", borderRadius: "var(--radius)", padding: "12px 14px",
                fontWeight: 600, fontSize: 13, textDecoration: "none", display: "inline-flex", alignItems: "center",
              }}>
              {lang === "ar" ? "التفاصيل ←" : "Details →"}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
