import React, { useMemo, useState } from "react";
import { isPlaceholderImg } from "../../utils/cloudinary";
import { Link } from "react-router-dom";
import { shadow, r, inputBase, btnPrimary, focusIn, focusOut, fmt } from "../../Theme";
import { IconHome, IconFolder, IconTag, IconStar, IconCart, IconCog, IconBox, IconPlus, IconDownload, IconTicket, IconUsers, IconBell, IconStore, IconTruck, IconPin, IconReceipt, IconShare, IconChart, IconMail, IconDisk, IconLock, IconAlert } from "./icons";
import { updateProduct, replaceProduct, deleteProduct } from "../../hooks/useProducts";
import { CARD, lbl, handleImageUpload } from "./shared";

/* تبويب المنتجات — فلاتر، اختيار جماعي، تصدير CSV، ومودال التعديل */
export default function ProductsTab({ products, categories, refreshProducts }) {
  const [prodSearch, setProdSearch] = useState("");
  const [prodEdit,   setProdEdit]   = useState(null);   // null = مغلق
  const [prodForm,   setProdForm]   = useState({});
  const [prodUploading, setProdUploading] = useState(false);

  /* ── منتجات: حفظ التعديل ── */
  const openEditProd = (p) => { setProdEdit(p.id); setProdForm({ ...p, badges: (p.badges || []).join(", ") }); };
  const saveEditProd = async () => {
    const current = products.find(p => p.id === prodEdit);
    if (!current) return;
    const updated = {
      ...current,
      name:        prodForm.name,
      price:       parseFloat(prodForm.price) || current.price,
      oldPrice:    prodForm.oldPrice ? parseFloat(prodForm.oldPrice) : undefined,
      stock:       prodForm.stock !== "" ? parseInt(prodForm.stock) : current.stock,
      weight:      prodForm.weight !== "" && prodForm.weight !== undefined ? Number(prodForm.weight) : current.weight,
      description: prodForm.description,
      category:    prodForm.category,
      brand:       (prodForm.brand || "").trim(),
      badges:      String(prodForm.badges || "").split(",").map(b => b.trim()).filter(Boolean),
      image:       prodForm.image || current.image,
      metaTitle:   (prodForm.metaTitle || "").trim(),
      metaDescription: (prodForm.metaDescription || "").trim(),
    };
    try {
      await replaceProduct(updated);
      setProdEdit(null);
      await refreshProducts();
    } catch (e) {
      alert("فشل الحفظ: " + (e.message || ""));
    }
  };
  const deleteProd = async (id) => {
    if (!window.confirm("حذف هذا المنتج؟")) return;
    try {
      await deleteProduct(id);
      await refreshProducts();
    } catch (e) {
      alert("فشل الحذف: " + (e.message || ""));
    }
  };
  const toggleHideProd = async (id) => {
    const p = products.find(x => x.id === id);
    if (!p) return;
    try {
      await updateProduct(id, { hidden: !p.hidden });
      await refreshProducts();
    } catch (e) {
      alert("فشل التحديث");
    }
  };

  /* ── فلاتر المنتجات المتقدمة ── */
  const [prodFilterCat, setProdFilterCat] = useState(() => {
    try {
      const url = new URL(window.location.href);
      const q = url.searchParams.get("cat");
      if (q) return q;
      const stashed = sessionStorage.getItem("admin:prodFilterCat");
      if (stashed) { sessionStorage.removeItem("admin:prodFilterCat"); return stashed; }
    } catch {}
    return "";
  });
  const [prodFilterStock, setProdFilterStock] = useState("all"); // all | in | low | out
  const [prodFilterVis, setProdFilterVis] = useState("all");     // all | shown | hidden
  const [prodFilterFeat, setProdFilterFeat] = useState("all");   // all | yes | no
  const [prodFilterSale, setProdFilterSale] = useState("all");   // all | yes | no
  const [prodPriceMin, setProdPriceMin] = useState("");
  const [prodPriceMax, setProdPriceMax] = useState("");
  const [prodSort, setProdSort] = useState("default");
  const [selectedProds, setSelectedProds] = useState(() => new Set());
  const [showProdFilters, setShowProdFilters] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  const filteredProds = useMemo(() => {
    let arr = [...products];
    const q = prodSearch.trim().toLowerCase();
    if (q) arr = arr.filter(p =>
      (p.name || "").toLowerCase().includes(q) ||
      (p.nameEn || "").toLowerCase().includes(q) ||
      (p.category || "").toLowerCase().includes(q) ||
      (p.brand || "").toLowerCase().includes(q) ||
      (p.sku || "").toLowerCase().includes(q)
    );
    if (prodFilterCat) arr = arr.filter(p => p.category === prodFilterCat);
    if (prodFilterStock !== "all") {
      arr = arr.filter(p => {
        const s = p.stock == null || p.stock === "" ? NaN : Number(p.stock); // missing = unknown, not 0
        if (!Number.isFinite(s)) return prodFilterStock === "in";
        if (prodFilterStock === "out") return s <= 0;
        if (prodFilterStock === "low") return s > 0 && s <= (p.lowStockThreshold || 5);
        if (prodFilterStock === "in")  return s > 0;
        return true;
      });
    }
    if (prodFilterVis === "shown")  arr = arr.filter(p => !p.hidden);
    if (prodFilterVis === "hidden") arr = arr.filter(p => !!p.hidden);
    if (prodFilterFeat === "yes") arr = arr.filter(p => !!p.featured);
    if (prodFilterFeat === "no")  arr = arr.filter(p => !p.featured);
    if (prodFilterSale === "yes") arr = arr.filter(p => Number(p.oldPrice) > Number(p.price));
    if (prodFilterSale === "no")  arr = arr.filter(p => !(Number(p.oldPrice) > Number(p.price)));
    const minN = prodPriceMin === "" ? -Infinity : Number(prodPriceMin);
    const maxN = prodPriceMax === "" ? Infinity  : Number(prodPriceMax);
    if (Number.isFinite(minN) || Number.isFinite(maxN)) {
      arr = arr.filter(p => { const pr = Number(p.price) || 0; return pr >= minN && pr <= maxN; });
    }

    // ترتيب
    if (prodSort === "name-asc")   arr.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
    if (prodSort === "name-desc")  arr.sort((a, b) => (b.name || "").localeCompare(a.name || ""));
    if (prodSort === "price-asc")  arr.sort((a, b) => Number(a.price) - Number(b.price));
    if (prodSort === "price-desc") arr.sort((a, b) => Number(b.price) - Number(a.price));
    if (prodSort === "stock-asc")  arr.sort((a, b) => (Number(a.stock) || 0) - (Number(b.stock) || 0));
    if (prodSort === "stock-desc") arr.sort((a, b) => (Number(b.stock) || 0) - (Number(a.stock) || 0));
    if (prodSort === "newest")     arr.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    if (prodSort === "oldest")     arr.sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));

    return arr;
  }, [products, prodSearch, prodFilterCat, prodFilterStock, prodFilterVis, prodFilterFeat, prodFilterSale, prodPriceMin, prodPriceMax, prodSort]);

  const activeProdFilters = useMemo(() => {
    const chips = [];
    if (prodFilterCat) chips.push({ label: `القسم: ${prodFilterCat}`, clear: () => setProdFilterCat("") });
    if (prodFilterStock !== "all") chips.push({ label: `المخزون: ${prodFilterStock === "out" ? "نفد" : prodFilterStock === "low" ? "منخفض" : "متوفر"}`, clear: () => setProdFilterStock("all") });
    if (prodFilterVis !== "all") chips.push({ label: `${prodFilterVis === "shown" ? "ظاهر" : "مخفي"}`, clear: () => setProdFilterVis("all") });
    if (prodFilterFeat !== "all") chips.push({ label: `${prodFilterFeat === "yes" ? "مميّز" : "غير مميّز"}`, clear: () => setProdFilterFeat("all") });
    if (prodFilterSale !== "all") chips.push({ label: `${prodFilterSale === "yes" ? "مع تخفيض" : "سعر عادي"}`, clear: () => setProdFilterSale("all") });
    if (prodPriceMin || prodPriceMax) chips.push({ label: `السعر: ${prodPriceMin || 0} - ${prodPriceMax || "∞"}`, clear: () => { setProdPriceMin(""); setProdPriceMax(""); } });
    return chips;
  }, [prodFilterCat, prodFilterStock, prodFilterVis, prodFilterFeat, prodFilterSale, prodPriceMin, prodPriceMax]);

  const clearAllProdFilters = () => {
    setProdSearch(""); setProdFilterCat(""); setProdFilterStock("all"); setProdFilterVis("all");
    setProdFilterFeat("all"); setProdFilterSale("all"); setProdPriceMin(""); setProdPriceMax("");
    setProdSort("default");
  };

  /* ── اختيار جماعي وإجراءات ── */
  const toggleProdSelect = (id) => {
    setSelectedProds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };
  const toggleAllProds = () => {
    setSelectedProds(prev => {
      if (prev.size === filteredProds.length) return new Set();
      return new Set(filteredProds.map(p => p.id));
    });
  };
  const bulkAction = async (action) => {
    if (selectedProds.size === 0) return;
    const ids = Array.from(selectedProds);
    if (action === "delete") {
      if (!window.confirm(`حذف ${ids.length} منتج نهائياً؟`)) return;
    }
    setBulkBusy(true);
    try {
      if (action === "delete") await Promise.all(ids.map(id => deleteProduct(id)));
      if (action === "hide")   await Promise.all(ids.map(id => updateProduct(id, { hidden: true })));
      if (action === "show")   await Promise.all(ids.map(id => updateProduct(id, { hidden: false })));
      if (action === "feat")   await Promise.all(ids.map(id => updateProduct(id, { featured: true })));
      if (action === "unfeat") await Promise.all(ids.map(id => updateProduct(id, { featured: false })));
      await refreshProducts();
      setSelectedProds(new Set());
    } catch (e) { alert("فشل التنفيذ: " + (e.message || "")); }
    finally { setBulkBusy(false); }
  };

  /* ── تصدير CSV ── */
  const exportProdsCSV = () => {
    const rows = [["ID","Name","Name(EN)","SKU","Category","Brand","Price","Old Price","Stock","Hidden","Featured","Image"]];
    filteredProds.forEach(p => rows.push([
      p.id, p.name || "", p.nameEn || "", p.sku || "", p.category || "", p.brand || "",
      p.price || "", p.oldPrice || "", p.stock ?? "", p.hidden ? "yes" : "no",
      p.featured ? "yes" : "no", p.image || ""
    ]));
    const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g,'""')}"`).join(",")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `products-${new Date().toISOString().slice(0,10)}.csv`;
    a.click(); URL.revokeObjectURL(url);
  };

  return (
    <>
      <div style={{ display: "grid", gap: 16, animation: "fadeUp .4s ease both" }}>
      
        {/* شريط الأدوات */}
        <div style={{ background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", padding: "14px 16px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 240, position: "relative" }}>
              <input placeholder="ابحث (اسم، قسم، ماركة، SKU)..." value={prodSearch} onChange={e => setProdSearch(e.target.value)}
                style={{ ...inputBase, padding: "10px 14px" }} onFocus={focusIn} onBlur={focusOut} />
            </div>
      
            <button onClick={() => setShowProdFilters(v => !v)}
              style={{ padding: "10px 16px", borderRadius: "var(--radius)", border: `1px solid ${activeProdFilters.length ? "var(--text)" : "var(--line)"}`, background: activeProdFilters.length ? "var(--tint)" : "var(--bg)", color: activeProdFilters.length ? "var(--text)" : "var(--text-2)", fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: "var(--font-body)", display: "flex", alignItems: "center", gap: 6 }}>
              فلاتر {activeProdFilters.length > 0 && <span style={{ background: "var(--ink)", color: "var(--on-ink)", borderRadius: 999, padding: "1px 8px", fontSize: 11 }}>{activeProdFilters.length}</span>}
            </button>
      
            <select value={prodSort} onChange={e => setProdSort(e.target.value)}
              style={{ padding: "10px 12px", borderRadius: "var(--radius)", border: "1px solid var(--line)", fontSize: 13, background: "var(--bg)", fontWeight: 700, fontFamily: "var(--font-body)", cursor: "pointer", outline: "none" }}>
              <option value="default">ترتيب: افتراضي</option>
              <option value="newest">الأحدث</option>
              <option value="oldest">الأقدم</option>
              <option value="name-asc">الاسم أ-ي</option>
              <option value="name-desc">الاسم ي-أ</option>
              <option value="price-asc">السعر تصاعدي</option>
              <option value="price-desc">السعر تنازلي</option>
              <option value="stock-asc">المخزون الأقل أولاً</option>
              <option value="stock-desc">المخزون الأكثر أولاً</option>
            </select>
      
            <span style={{ background: "var(--tint)", color: "var(--text)", borderRadius: 999, padding: "8px 14px", fontSize: 13, fontWeight: 700, whiteSpace: "nowrap" }}>
              {filteredProds.length} / {products.length}
            </span>
      
            <button onClick={exportProdsCSV} title="تصدير Excel" className="a-btn-line">
              تصدير CSV
            </button>
            <Link to="/add-product" className="a-btn">منتج جديد</Link>
          </div>
      
          {/* رقائق الفلاتر المفعّلة */}
          {activeProdFilters.length > 0 && (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 12, alignItems: "center" }}>
              {activeProdFilters.map((c, i) => (
                <button key={i} onClick={c.clear} style={{ background: "var(--tint)", color: "var(--text)", border: "1px solid var(--accent)", borderRadius: 999, padding: "4px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "var(--font-body)", display: "inline-flex", alignItems: "center", gap: 5 }}>
                  {c.label} <span style={{ fontSize: 13 }}>×</span>
                </button>
              ))}
              <button onClick={clearAllProdFilters} style={{ background: "transparent", color: "var(--bad)", border: "none", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "var(--font-body)" }}>
                مسح الكل
              </button>
            </div>
          )}
      
          {/* لوحة الفلاتر التفصيلية */}
          {showProdFilters && (
            <div style={{ marginTop: 14, padding: "14px", background: "var(--bg)", borderRadius: "var(--radius)", border: "1px solid var(--line)", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 12 }}>
              <div>
                <label style={{ ...lbl, fontSize: 12 }}>القسم</label>
                <select value={prodFilterCat} onChange={e => setProdFilterCat(e.target.value)}
                  style={{ ...inputBase, padding: "7px 10px", fontSize: 12 }}>
                  <option value="">— الكل —</option>
                  {categories.map(c => { const name = typeof c === "string" ? c : c.name; return <option key={name} value={name}>{name}</option>; })}
                </select>
              </div>
              <div>
                <label style={{ ...lbl, fontSize: 12 }}>المخزون</label>
                <select value={prodFilterStock} onChange={e => setProdFilterStock(e.target.value)} style={{ ...inputBase, padding: "7px 10px", fontSize: 12 }}>
                  <option value="all">الكل</option>
                  <option value="in">متوفر</option>
                  <option value="low">منخفض</option>
                  <option value="out">نفد</option>
                </select>
              </div>
              <div>
                <label style={{ ...lbl, fontSize: 12 }}>الظهور</label>
                <select value={prodFilterVis} onChange={e => setProdFilterVis(e.target.value)} style={{ ...inputBase, padding: "7px 10px", fontSize: 12 }}>
                  <option value="all">الكل</option>
                  <option value="shown">ظاهر</option>
                  <option value="hidden">مخفي</option>
                </select>
              </div>
              <div>
                <label style={{ ...lbl, fontSize: 12 }}>مميّز</label>
                <select value={prodFilterFeat} onChange={e => setProdFilterFeat(e.target.value)} style={{ ...inputBase, padding: "7px 10px", fontSize: 12 }}>
                  <option value="all">الكل</option>
                  <option value="yes">مميّز</option>
                  <option value="no">عادي</option>
                </select>
              </div>
              <div>
                <label style={{ ...lbl, fontSize: 12 }}>التخفيضات</label>
                <select value={prodFilterSale} onChange={e => setProdFilterSale(e.target.value)} style={{ ...inputBase, padding: "7px 10px", fontSize: 12 }}>
                  <option value="all">الكل</option>
                  <option value="yes">مع تخفيض</option>
                  <option value="no">سعر عادي</option>
                </select>
              </div>
              <div>
                <label style={{ ...lbl, fontSize: 12 }}>السعر (درهم)</label>
                <div style={{ display: "flex", gap: 6 }}>
                  <input type="number" placeholder="من" value={prodPriceMin} onChange={e => setProdPriceMin(e.target.value)} style={{ ...inputBase, padding: "7px 10px", fontSize: 12 }} />
                  <input type="number" placeholder="إلى" value={prodPriceMax} onChange={e => setProdPriceMax(e.target.value)} style={{ ...inputBase, padding: "7px 10px", fontSize: 12 }} />
                </div>
              </div>
            </div>
          )}
        </div>
      
        {/* شريط الإجراءات الجماعية */}
        {selectedProds.size > 0 && (
          <div style={{ background: "var(--ink)", color: "var(--on-ink)", border: "none", borderRadius: "var(--radius-lg)", padding: "12px 16px", display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", animation: "fadeUp .2s" }}>
            <span style={{ fontWeight: 600, color: "var(--on-ink)", fontSize: 14 }}>{selectedProds.size} محدّد</span>
            <div style={{ flex: 1 }} />
            <button disabled={bulkBusy} onClick={() => bulkAction("show")}
              style={{ background: "rgba(255,255,255,.12)", color: "var(--on-ink)", border: "none", borderRadius: "var(--radius)", padding: "7px 14px", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "var(--font-body)" }}>إظهار</button>
            <button disabled={bulkBusy} onClick={() => bulkAction("hide")}
              style={{ background: "rgba(255,255,255,.12)", color: "var(--on-ink)", border: "none", borderRadius: "var(--radius)", padding: "7px 14px", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "var(--font-body)" }}>إخفاء</button>
            <button disabled={bulkBusy} onClick={() => bulkAction("feat")}
              style={{ background: "rgba(255,255,255,.12)", color: "var(--on-ink)", border: "none", borderRadius: "var(--radius)", padding: "7px 14px", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "var(--font-body)" }}>تمييز</button>
            <button disabled={bulkBusy} onClick={() => bulkAction("unfeat")}
              style={{ background: "rgba(255,255,255,.12)", color: "var(--on-ink)", border: "none", borderRadius: "var(--radius)", padding: "7px 14px", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "var(--font-body)" }}>إزالة التمييز</button>
            <button disabled={bulkBusy} onClick={() => bulkAction("delete")}
              style={{ background: "var(--bad)", color: "#fff", border: "none", borderRadius: "var(--radius)", padding: "7px 14px", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "var(--font-body)" }}>حذف</button>
            <button onClick={() => setSelectedProds(new Set())}
              style={{ background: "transparent", color: "rgba(255,255,255,.7)", border: "none", fontSize: 12, fontWeight: 500, cursor: "pointer", fontFamily: "var(--font-body)" }}>إلغاء التحديد</button>
          </div>
        )}
      
        {/* جدول المنتجات */}
        <div className="prod-table-wrap" style={{ background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", overflow: "auto" }}>
          {filteredProds.length === 0 ? (
            <div style={{ textAlign: "center", padding: "60px", color: "var(--text-3)" }}>
              {prodSearch ? "لا توجد نتائج" : "لا توجد منتجات بعد"}
            </div>
          ) : (
            <table style={{ width: "100%", minWidth: 720, borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "var(--bg)", borderBottom: "1px solid var(--line)" }}>
                  <th style={{ padding: "14px 14px", width: 40 }}>
                    <input type="checkbox"
                      checked={filteredProds.length > 0 && selectedProds.size === filteredProds.length}
                      onChange={toggleAllProds}
                      style={{ width: 16, height: 16, accentColor: "var(--text)", cursor: "pointer" }} />
                  </th>
                  {["المنتج", "القسم", "السعر", "المخزون", "الحالة", "إجراءات"].map(h => (
                    <th key={h} style={{ padding: "14px 16px", textAlign: "right", fontWeight: 700, fontSize: 13, color: "var(--text-2)" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredProds.map((p, i) => (
                  <tr key={p.id} className="prod-row" style={{ borderBottom: "1px solid var(--line)", background: selectedProds.has(p.id) ? "var(--tint)" : p.hidden ? "var(--bg)" : "var(--surface)" }}>
                    <td style={{ padding: "12px 14px", textAlign: "center" }}>
                      <input type="checkbox"
                        checked={selectedProds.has(p.id)}
                        onChange={() => toggleProdSelect(p.id)}
                        style={{ width: 16, height: 16, accentColor: "var(--text)", cursor: "pointer" }} />
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <div style={{ width: 44, height: 44, borderRadius: "var(--radius)", overflow: "hidden", background: "var(--surface-2)", flexShrink: 0, position: "relative" }}>
                          {p.image && !isPlaceholderImg(p.image)
                            ? <img src={p.image} alt={p.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} onError={e => e.currentTarget.style.display = "none"} />
                            : <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-3)" }}><IconTag size={18} /></div>
                          }
                          {p.featured && <span style={{ position: "absolute", top: -4, right: -4, background: "var(--ink)", color: "var(--on-ink)", borderRadius: 999, width: 14, height: 14, fontSize: 9, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700 }}>★</span>}
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 14, color: p.hidden ? "var(--text-3)" : "var(--text)" }}>{p.name}</div>
                          <div style={{ fontSize: 11, color: "var(--text-3)", display: "flex", gap: 6, marginTop: 2 }}>
                            {p.sku && <span>SKU: {p.sku}</span>}
                            {p.brand && <span>• {p.brand}</span>}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <span style={{ background: "var(--tint)", color: "var(--text)", borderRadius: 999, padding: "3px 10px", fontSize: 12, fontWeight: 700 }}>{p.category}</span>
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <div style={{ fontWeight: 600, color: "var(--text)", fontSize: 14 }}>{fmt(p.price)}</div>
                      {p.oldPrice > p.price && <div style={{ fontSize: 12, color: "var(--text-3)", textDecoration: "line-through" }}>{fmt(p.oldPrice)}</div>}
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      {p.stock === 0 ? (
                        <span style={{ background: "var(--bad-bg)", color: "var(--bad)", borderRadius: 999, padding: "3px 10px", fontSize: 12, fontWeight: 700 }}>نفد</span>
                      ) : p.stock <= (p.lowStockThreshold || 5) ? (
                        <span style={{ background: "var(--warn-bg)", color: "var(--warn)", borderRadius: 999, padding: "3px 10px", fontSize: 12, fontWeight: 700 }}>{p.stock}</span>
                      ) : (
                        <span style={{ background: "var(--ok-bg)", color: "var(--ok)", borderRadius: 999, padding: "3px 10px", fontSize: 12, fontWeight: 700 }}>{Number.isFinite(p.stock) ? p.stock : "∞"}</span>
                      )}
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <button className="icon-btn" onClick={() => toggleHideProd(p.id)}
                        style={{ background: p.hidden ? "var(--bad-bg)" : "var(--ok-bg)", color: p.hidden ? "var(--bad)" : "var(--ok)", borderRadius: 999, padding: "4px 12px", fontSize: 12, fontWeight: 700, fontFamily: "var(--font-body)" }}>
                        {p.hidden ? "مخفي" : "ظاهر"}
                      </button>
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button onClick={() => openEditProd(p)} className="a-btn-line sm">تعديل</button>
                        <button onClick={() => deleteProd(p.id)} className="a-btn-danger sm">حذف</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {prodEdit !== null && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setProdEdit(null)}>
          <div className="modal-box">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 22 }}>
              <h3 style={{ fontWeight: 700, fontSize: 18, color: "var(--text)" }}>تعديل المنتج</h3>
              <button onClick={() => setProdEdit(null)} style={{ background: "var(--surface-2)", border: "none", borderRadius: "var(--radius)", width: 36, height: 36, fontSize: 18, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>×</button>
            </div>
            <div style={{ display: "grid", gap: 14 }}>
              <div>
                <label style={lbl}>اسم المنتج</label>
                <input value={prodForm.name || ""} onChange={e => setProdForm(f => ({ ...f, name: e.target.value }))} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label style={lbl}>السعر (درهم)</label>
                  <input type="number" min="0" step="0.01" value={prodForm.price || ""} onChange={e => setProdForm(f => ({ ...f, price: e.target.value }))} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
                </div>
                <div>
                  <label style={lbl}>السعر القديم</label>
                  <input type="number" min="0" step="0.01" value={prodForm.oldPrice || ""} onChange={e => setProdForm(f => ({ ...f, oldPrice: e.target.value }))} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
                <div>
                  <label style={lbl}>القسم</label>
                  <select value={prodForm.category || ""} onChange={e => setProdForm(f => ({ ...f, category: e.target.value }))} style={{ ...inputBase, cursor: "pointer" }} onFocus={focusIn} onBlur={focusOut}>
                    {categories.map(c => <option key={c.name}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label style={lbl}>المخزون</label>
                  <input type="number" min="0" value={prodForm.stock ?? ""} onChange={e => setProdForm(f => ({ ...f, stock: e.target.value }))} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
                </div>
                <div>
                  <label style={lbl}>الوزن (كغ)</label>
                  <input type="number" min="0" step="0.01" value={prodForm.weight ?? ""} onChange={e => setProdForm(f => ({ ...f, weight: e.target.value }))} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
                </div>
              </div>
              <div>
                <label style={lbl}>اسم الماركة</label>
                <input placeholder="مثال: Nike, Samsung..." value={prodForm.brand || ""} onChange={e => setProdForm(f => ({ ...f, brand: e.target.value }))} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
              </div>
              <div>
                <label style={lbl}>الوصف</label>
                <textarea rows={3} value={prodForm.description || ""} onChange={e => setProdForm(f => ({ ...f, description: e.target.value }))} style={{ ...inputBase, resize: "vertical" }} onFocus={focusIn} onBlur={focusOut} />
              </div>
              <div>
                <label style={lbl}>الشارات (مفصولة بفاصلة)</label>
                <input value={prodForm.badges || ""} onChange={e => setProdForm(f => ({ ...f, badges: e.target.value }))} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
              </div>
      
              {/* SEO fields */}
              <div style={{ background: "var(--bg)", border: "1px solid var(--tint)", borderRadius: "var(--radius)", padding: "14px", display: "grid", gap: 10 }}>
                <div style={{ fontWeight: 600, fontSize: 13, color: "var(--text)" }}>SEO</div>
                <div>
                  <label style={lbl}>Meta Title</label>
                  <input value={prodForm.metaTitle || ""} onChange={e => setProdForm(f => ({ ...f, metaTitle: e.target.value }))} maxLength={70} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
                </div>
                <div>
                  <label style={lbl}>Meta Description</label>
                  <textarea value={prodForm.metaDescription || ""} onChange={e => setProdForm(f => ({ ...f, metaDescription: e.target.value }))} maxLength={170} rows={2} style={{ ...inputBase, resize: "vertical" }} onFocus={focusIn} onBlur={focusOut} />
                </div>
              </div>
              <div>
                <label style={lbl}>رابط الصورة</label>
                <div style={{ display: "flex", gap: 8 }}>
                  <input value={prodForm.image || ""} onChange={e => setProdForm(f => ({ ...f, image: e.target.value }))} style={{ ...inputBase, flex: 1, direction: "ltr", fontSize: 13 }} onFocus={focusIn} onBlur={focusOut} />
                  <label style={{ background: "var(--tint)", color: "var(--text)", border: "1px solid var(--text)", borderRadius: r.md, padding: "10px 14px", fontWeight: 700, cursor: prodUploading ? "wait" : "pointer", fontSize: 13, whiteSpace: "nowrap", opacity: prodUploading ? 0.6 : 1 }}>
                    {prodUploading ? "جاري الرفع..." : "رفع صورة"}
                    <input type="file" accept="image/*" disabled={prodUploading} style={{ display: "none" }} onChange={async e => { const f = e.target.files?.[0]; if (f) { const url = await handleImageUpload(f, setProdUploading); if (url) setProdForm(fr => ({ ...fr, image: url })); e.target.value = ""; } }} />
                  </label>
                </div>
                {prodForm.image && <img src={prodForm.image} alt="معاينة" style={{ width: "100%", height: 140, objectFit: "cover", borderRadius: "var(--radius)", marginTop: 10, border: "1px solid var(--line)" }} onError={e => e.currentTarget.style.display = "none"} />}
              </div>
            </div>
            <div style={{ display: "flex", gap: 10, marginTop: 22 }}>
              <button onClick={saveEditProd} style={{ ...btnPrimary, flex: 1, padding: "13px" }}>حفظ التعديلات</button>
              <button onClick={() => setProdEdit(null)} style={{ background: "var(--bg)", color: "var(--text-2)", border: "1px solid var(--line)", borderRadius: r.md, padding: "13px 20px", fontWeight: 700, cursor: "pointer", fontFamily: "var(--font-body)" }}>إلغاء</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
