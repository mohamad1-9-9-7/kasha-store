import React, { useContext } from "react";
import { Link, useNavigate } from "react-router-dom";
import { prodName, fmtPrice } from "../Theme";
import { cldOptimize, realImages } from "../utils/cloudinary";
import { CartContext } from "../context/CartContext";
import { useWishlist } from "../context/WishlistContext";
import { useToast } from "../context/ToastContext";
import { useLang } from "../context/LanguageContext";
import { IBookmark, IStar, IEye } from "./ui/icons";
import LikeButton from "./LikeButton";

const NEW_DAYS = 14;

/*
 * One product card for the whole storefront (home, category, search, wishlist).
 * Editorial look: tall 4:5 image, second image on hover, quiet badges,
 * heart + quick-add floating on the image, name and price below.
 */
export default function ProductCard({ p, idx = 0, rating, onQuickView, onOpen, showCategory = false }) {
  const { lang } = useLang();
  const ar = lang === "ar";
  const navigate = useNavigate();
  const toast = useToast();
  const { addToCart } = useContext(CartContext) || { addToCart: () => {} };
  const { toggle, isWishlisted } = useWishlist() || {};

  const price = Number(p.price), old = Number(p.oldPrice);
  const pct = Number.isFinite(old) && old > price ? Math.round(100 - (price / old) * 100) : 0;
  const stock = Number.isFinite(Number(p.stock)) && p.stock !== "" && p.stock != null ? Number(p.stock) : null;
  const soldOut = stock === 0;
  const low = stock !== null && stock > 0 && stock <= (p.lowStockThreshold || 5);
  const created = p.createdAt ? new Date(p.createdAt).getTime() : 0;
  const isNew = created && Date.now() - created <= NEW_DAYS * 86400000;
  const imgs = realImages(p);
  const wished = isWishlisted?.(p.id);
  const hasVariants = (p.variants || []).length > 0;
  const href = `/product/${p.id}`;

  const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
  const onWish = (e) => {
    stop(e);
    toggle?.(p);
    toast?.(wished ? (ar ? "أُزيل من المفضلة" : "Removed from wishlist") : (ar ? "أُضيف للمفضلة" : "Added to wishlist"), wished ? "info" : "success");
  };
  const onAdd = (e) => {
    stop(e);
    if (soldOut) return;
    if (hasVariants) { navigate(href); return; }
    addToCart(p, 1);
    toast?.(ar ? "أُضيف للسلة" : "Added to bag", "success");
  };

  const badge = soldOut ? (ar ? "نفد" : "Sold out")
    : pct ? `−${pct}%`
    : isNew ? (ar ? "جديد" : "New")
    : low ? (ar ? `بقي ${stock}` : `${stock} left`)
    : null;

  return (
    <article className="pc glass" style={{ animationDelay: `${Math.min(idx, 8) * 40}ms` }}>
      <Link to={href} onClick={() => onOpen?.(p)} className="pc-media" aria-label={prodName(p)}>
        {imgs[0] ? (
          <img className="pc-img" src={cldOptimize(imgs[0], { w: 600, h: 750 })} alt={prodName(p)}
            loading={idx < 4 ? "eager" : "lazy"} decoding="async" width={300} height={375}
            onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} />
        ) : <div className="pc-empty">{(prodName(p) || "؟").charAt(0)}</div>}
        {imgs[1] && (
          <img className="pc-img pc-img-2" src={cldOptimize(imgs[1], { w: 600, h: 750 })} alt="" loading="lazy" decoding="async"
            onError={(e) => { e.currentTarget.style.display = "none"; }} />
        )}
        {badge && <span className={`pc-badge${pct && !soldOut ? " is-sale" : ""}`}>{badge}</span>}
        <div className="pc-tools">
          <button type="button" className={`pc-icon${wished ? " is-on" : ""}`} onClick={onWish} aria-pressed={!!wished}
          aria-label={ar ? "المفضلة" : "Wishlist"} title={ar ? "المفضلة" : "Wishlist"}>
          <IBookmark size={15} filled={wished} />
        </button>
          <LikeButton productId={p.id} size="card" stopLinkClick />
        </div>
        {onQuickView && (
          <button type="button" className="pc-quick" onClick={(e) => { stop(e); onQuickView(p); }}>
            <IEye size={14} /> {ar ? "نظرة سريعة" : "Quick view"}
          </button>
        )}
      </Link>
      <div className="pc-body">
        <Link to={href} onClick={() => onOpen?.(p)} className="pc-info">
          {(showCategory && p.category) || p.brand ? <div className="pc-cat">{p.brand || p.category}</div> : null}
          <div className="pc-name">{prodName(p)}</div>
          <div className="pc-price">
            <span className={pct ? "pc-now is-sale" : "pc-now"}>{fmtPrice(price)}</span>
            {pct > 0 && <s className="pc-old">{fmtPrice(old)}</s>}
            {rating?.count > 0 && (
              <span className="pc-rate"><IStar size={11} /> {rating.stars.toFixed(1)} <span>({rating.count})</span></span>
            )}
          </div>
        </Link>
        <button type="button" className="pc-add" onClick={onAdd} disabled={soldOut}>
          {soldOut ? (ar ? "نفد من المخزون" : "Sold out") : hasVariants ? (ar ? "اختر الخيارات" : "Choose options") : (ar ? "أضف للسلة" : "Add to bag")}
        </button>
      </div>
    </article>
  );
}

/* Card styles only, for pages that lay out their own grid. */
export const ProductCardStyles = () => <style>{PC_CSS}</style>;

/* Grid wrapper with the card styles. min = min card width. */
export function ProductGrid({ children, min = 230, gap = 16, className = "" }) {
  return (
    <div className={`pc-grid ${className}`} style={{ "--pc-min": `${min}px`, "--pc-gap": `${gap}px` }}>
      {children}
      <style>{PC_CSS}</style>
    </div>
  );
}

const PC_CSS = `
.pc-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--pc-min), 1fr)); gap: var(--pc-gap); }
@media (max-width: 640px) { .pc-grid { grid-template-columns: 1fr 1fr; gap: 10px; } }
.pc { position: relative; display: flex; flex-direction: column; min-width: 0; background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); overflow: hidden; box-shadow: var(--shadow); transition: border-color .2s; animation: pcIn .5s var(--ease) both; }
.pc:hover { border-color: var(--accent); }
@keyframes pcIn { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
.pc-media { position: relative; display: block; aspect-ratio: 4 / 4.2; overflow: hidden; background: var(--surface-2); border-bottom: 1px solid var(--line); }
.pc-img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transition: transform 1.1s var(--ease), opacity .5s var(--ease); }
.pc-img-2 { opacity: 0; }
.pc:hover .pc-img { transform: scale(1.04); }
.pc:hover .pc-img-2 { opacity: 1; }
.pc-empty { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-family: var(--font-display); font-size: 64px; color: var(--line-strong); }
.pc-badge { position: absolute; top: 10px; inset-inline-start: 10px; background: var(--text); color: var(--surface); font-size: 10px; font-weight: 600; padding: 3px 8px; border-radius: 2px; }
.pc-badge.is-sale { background: var(--accent); color: #fff; }
[data-theme="dark"] .pc-badge.is-sale { color: #0C0C0E; }
.pc-icon { width: 30px; height: 30px; border-radius: var(--radius); border: 1px solid var(--line); background: var(--surface); color: var(--text); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; transition: transform .2s var(--ease), color .2s, border-color .2s; }
.pc-icon:active { transform: scale(.88); }
.pc-tools { position: absolute; top: 8px; inset-inline-end: 8px; display: flex; gap: 6px; align-items: center; z-index: 2; }
.pc-icon.is-on { color: var(--accent); border-color: var(--accent); }
.pc-quick { position: absolute; bottom: 10px; left: 50%; transform: translateX(-50%); display: inline-flex; align-items: center; gap: 6px; background: var(--surface); border: 1px solid var(--line); color: var(--text); font-size: 11px; font-weight: 500; padding: 5px 12px; border-radius: 2px; opacity: 0; transition: opacity .2s; white-space: nowrap; cursor: pointer; font-family: inherit; }
.pc:hover .pc-quick, .pc-quick:focus-visible { opacity: 1; }
@media (hover: none) { .pc-quick { display: none; } }
.pc-body { padding: 14px; display: flex; flex-direction: column; gap: 10px; flex: 1; }
.pc-info { display: flex; flex-direction: column; gap: 4px; color: var(--text); flex: 1; }
.pc-cat { font-size: 11px; color: var(--text-2); }
.pc-name { font-size: 14px; line-height: 1.5; font-weight: 500; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; min-height: 2.9em; transition: color .2s; }
.pc-info:hover .pc-name { color: var(--accent); }
.pc-price { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 8px; margin-top: auto; padding-top: 4px; font-size: 14px; font-variant-numeric: tabular-nums; }
.pc-now { font-weight: 600; }
.pc-now.is-sale { color: var(--accent); }
.pc-old { color: var(--text-3); font-size: 12px; }
.pc-rate { display: inline-flex; align-items: center; gap: 3px; font-size: 11px; color: var(--text-2); margin-inline-start: auto; }
.pc-rate span { color: var(--text-3); }
.pc-add { width: 100%; padding: 8px 12px; border: 1px solid var(--ink); border-radius: var(--radius); background: var(--ink); color: var(--on-ink); font-size: 12px; font-weight: 500; cursor: pointer; font-family: inherit; transition: background .2s, border-color .2s; }
.pc-add:hover:not(:disabled) { background: var(--ink-hover); border-color: var(--ink-hover); }
.pc-add:disabled { background: transparent; color: var(--text-3); border-color: var(--line); cursor: not-allowed; }
@media (max-width: 640px) { .pc-body { padding: 10px; } .pc-name { font-size: 13px; } }
`;
