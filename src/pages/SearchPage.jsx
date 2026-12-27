import React, { useMemo, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import MiniNav from "../components/MiniNav";
import { ProductSkeleton } from "../components/Skeleton";
import { useLang } from "../context/LanguageContext";
import { T } from "../i18n";
import { useProducts } from "../hooks/useProducts";
import { useRatingsSummary } from "../hooks/useRatings";
import { fuzzySearch } from "../utils/fuzzySearch";
import { usePageTitle } from "../hooks/usePageTitle";
import ProductCard, { ProductGrid } from "../components/ProductCard";
import { ISearch, IArrow, IClose } from "../components/ui/icons";

const SORTS = [
  ["relevance", "الأنسب", "Relevance"],
  ["new", "الأحدث", "Newest"],
  ["price-asc", "السعر: الأقل", "Price: low"],
  ["price-desc", "السعر: الأعلى", "Price: high"],
];

/* Search + "all products" page (an empty query lists everything). */
export default function SearchPage() {
  const { lang } = useLang();
  const ar = lang === "ar";
  const t = (k) => T[lang][k] ?? T.ar[k] ?? k;
  const [params, setParams] = useSearchParams();
  const q = (params.get("q") || "").trim();
  const sort = params.get("sort") || "relevance";
  usePageTitle(q ? (ar ? `بحث: ${q}` : `Search: ${q}`) : (ar ? "كل المنتجات" : "All products"));
  const [input, setInput] = useState(q);
  const { products, loading } = useProducts();
  const ratings = useRatingsSummary();
  const rate = (id) => ({ stars: Number(ratings[String(id)]?.avg || 0), count: Number(ratings[String(id)]?.count || 0) });

  const results = useMemo(() => {
    const visible = products.filter((p) => !p.hidden);
    let list = q ? fuzzySearch(visible, q, 100) : visible;
    list = [...list];
    if (sort === "new") list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    if (sort === "price-asc") list.sort((a, b) => Number(a.price) - Number(b.price));
    if (sort === "price-desc") list.sort((a, b) => Number(b.price) - Number(a.price));
    return list;
  }, [products, q, sort]);

  const update = (patch) => {
    const next = Object.fromEntries(params);
    Object.entries(patch).forEach(([k, v]) => (v ? (next[k] = v) : delete next[k]));
    setParams(next);
  };
  const submit = (e) => { e.preventDefault(); update({ q: input.trim() }); };

  return (
    <div dir={ar ? "rtl" : "ltr"} style={{ minHeight: "100vh", background: "var(--bg)", color: "var(--text)" }}>
      <MiniNav backTo="/home" />

      <main className="sp">
        <div className="eyebrow">{q ? (ar ? "نتائج البحث" : "Search results") : (ar ? "المتجر" : "Shop")}</div>
        <h1 className="display sp-h1">{q ? <>«{q}»</> : (ar ? "كل المنتجات" : "All products")}</h1>

        <form onSubmit={submit} className="sp-form">
          <ISearch size={20} />
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={t("search_ph")} aria-label={t("search_ph")} />
          {input && <button type="button" className="sp-clear" onClick={() => { setInput(""); update({ q: "" }); }} aria-label={ar ? "مسح" : "Clear"}><IClose size={16} /></button>}
          <button type="submit" className="btn-ink">{ar ? "بحث" : "Search"}</button>
        </form>

        {!loading && results.length > 0 && (
          <div className="sp-bar">
            <span>{results.length} {ar ? "منتج" : "products"}</span>
            <div className="sp-sorts">
              {SORTS.filter(([k]) => q || k !== "relevance").map(([k, a, e]) => (
                <button key={k} className={(sort === k || (!q && k === "new" && sort === "relevance")) ? "is-on" : ""} onClick={() => update({ sort: k === "relevance" ? "" : k })}>{ar ? a : e}</button>
              ))}
            </div>
          </div>
        )}

        {loading ? (
          <ProductGrid>{[1, 2, 3, 4].map((i) => <ProductSkeleton key={i} />)}</ProductGrid>
        ) : results.length === 0 ? (
          <div className="sp-empty">
            <ISearch size={40} sw={1.2} />
            <h3 className="display">{ar ? "ما لقينا شي" : "Nothing found"}</h3>
            <p>{ar ? "جرّب كلمة تانية، أو تصفّح الأقسام." : "Try another word, or browse the categories."}</p>
            <Link to="/home" className="btn-line">{ar ? "تصفّح الأقسام" : "Browse categories"} <IArrow size={15} /></Link>
          </div>
        ) : (
          <ProductGrid>{results.map((p, i) => <ProductCard key={p.id} p={p} idx={i} rating={rate(p.id)} showCategory />)}</ProductGrid>
        )}
      </main>


      <style>{`
        .sp { max-width: 1280px; margin: 0 auto; padding: clamp(28px, 5vw, 56px) clamp(16px, 4vw, 40px) 0; }
        .sp-h1 { font-size: clamp(34px, 5.5vw, 68px); line-height: 1.15; margin: 12px 0 28px; word-break: break-word; }
        .sp-form { display: flex; align-items: center; gap: 12px; border-bottom: 1px solid var(--text); padding: 4px 0 10px; max-width: 720px; color: var(--text-3); }
        .sp-form input { flex: 1; min-width: 0; border: none !important; background: transparent; font-size: 18px; color: var(--text); outline: none; padding: 8px 0; box-shadow: none !important; }
        .sp-form .btn-ink { padding: 10px 22px; }
        .sp-clear { background: none; border: none; color: var(--text-3); cursor: pointer; display: flex; padding: 4px; }
        .sp-bar { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; margin: 36px 0 28px; font-size: 13px; color: var(--text-2); }
        .sp-sorts { display: flex; gap: 6px; flex-wrap: wrap; }
        .sp-sorts button { background: transparent; border: 1px solid var(--line); color: var(--text-2); border-radius: var(--radius); padding: 7px 14px; font-size: 12px; cursor: pointer; font-family: inherit; transition: all .2s; }
        .sp-sorts button:hover { border-color: var(--text); color: var(--text); }
        .sp-sorts button.is-on { background: var(--ink); border-color: var(--ink); color: var(--on-ink); }
        .sp-empty { text-align: center; padding: 72px 20px; color: var(--text-3); display: flex; flex-direction: column; align-items: center; gap: 12px; }
        .sp-empty h3 { font-size: 28px; color: var(--text); margin: 6px 0 0; }
        .sp-empty p { margin: 0 0 10px; }
      `}</style>
    </div>
  );
}
