import React, { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, useSortable, rectSortingStrategy, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { inputBase, focusIn, focusOut, slugify } from "../Theme";
import {
  useCategories,
  addCategory,
  updateCategory,
  deleteCategory,
  reorderCategories,
  moveProductsBetweenCategories,
} from "../hooks/useCategories";
import { useProducts } from "../hooks/useProducts";
import { uploadToCloudinary, compressImage, isConfigured, cldOptimize } from "../utils/cloudinary";
import AdminLayout from "../components/AdminLayout";
import DangerConfirm from "../components/DangerConfirm";

const S = {
  card: { background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", padding: 18 },
  lbl: { display: "block", marginBottom: 6, fontWeight: 600, fontSize: 13, color: "var(--text-2)" },
  pill: { display: "inline-flex", alignItems: "center", padding: "3px 9px", borderRadius: 999, background: "var(--tint)", color: "var(--text-2)", fontSize: 12, fontWeight: 600 },
  iconBtn: { width: 28, height: 28, display: "inline-flex", alignItems: "center", justifyContent: "center", background: "var(--surface)", color: "var(--text-2)", border: "1px solid var(--line)", borderRadius: 3, cursor: "pointer", padding: 0 },
  switch: (on) => ({
    position: "relative", width: 38, height: 22, borderRadius: 999, cursor: "pointer",
    background: on ? "var(--ink)" : "var(--line)", transition: "background .18s", border: "none", padding: 0,
  }),
  switchKnob: (on) => ({
    position: "absolute", top: 2, insetInlineStart: on ? 18 : 2, width: 18, height: 18, borderRadius: "50%",
    background: "#fff", transition: "inset-inline-start .18s", boxShadow: "0 1px 2px rgba(0,0,0,.2)",
  }),
};

function Icon({ d, size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}
const IconUp    = (p) => <Icon {...p} d="M18 15l-6-6-6 6" />;
const IconDown  = (p) => <Icon {...p} d="M6 9l6 6 6-6" />;
const IconEye   = (p) => <svg width={p.size||16} height={p.size||16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>;
const IconEyeOff = (p) => <svg width={p.size||16} height={p.size||16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a19.77 19.77 0 0 1 4.22-5.19M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 8 11 8a19.86 19.86 0 0 1-4 4.84M1 1l22 22M14.12 14.12a3 3 0 1 1-4.24-4.24"/></svg>;
const IconStar  = (p) => <svg width={p.size||16} height={p.size||16} viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>;
const IconStarO = (p) => <svg width={p.size||16} height={p.size||16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>;

/* One draggable grid cell. The inner card keeps its own buttons (they still click). */
function SortableCat({ id, children }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <div ref={setNodeRef} {...attributes} {...listeners}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.6 : 1, zIndex: isDragging ? 2 : undefined, position: "relative", cursor: "grab", touchAction: "manipulation" }}>
      {children}
    </div>
  );
}

export default function ManageCategories() {
  const navigate = useNavigate();
  const { categories, loading, refresh } = useCategories();
  const { products } = useProducts();

  const [name, setName]           = useState("");
  const [nameEn, setNameEn]       = useState("");
  const [image, setImage]         = useState("");
  const [banner, setBanner]       = useState("");
  const [description, setDescription] = useState("");
  const [slug, setSlug]           = useState("");
  const [hidden, setHidden]       = useState(false);
  const [featured, setFeatured]   = useState(false);
  const [metaTitle, setMetaTitle] = useState("");
  const [metaDesc, setMetaDesc]   = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [editId, setEditId]       = useState(null);
  const [saving, setSaving]       = useState(false);
  const [uploadThumb, setUploadThumb] = useState(0);
  const [uploadBanner, setUploadBanner] = useState(0);
  const [search, setSearch]       = useState("");

  const [confirmCat, setConfirmCat] = useState(null);
  const [blockDel, setBlockDel]   = useState(null);
  const [moveFrom, setMoveFrom]   = useState(null);

  const thumbRef  = useRef(null);
  const bannerRef = useRef(null);

  // Drag a card onto another to reorder. Pointer only: the up/down buttons
  // already cover the keyboard. The distance limit keeps plain clicks working.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const counts = useMemo(() => {
    const map = new Map();
    for (const p of products) {
      const k = String(p.category || "").trim();
      if (k) map.set(k, (map.get(k) || 0) + 1);
    }
    return map;
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((c) =>
      String(c.name || "").toLowerCase().includes(q) ||
      String(c.nameEn || "").toLowerCase().includes(q) ||
      String(c.slug || "").toLowerCase().includes(q)
    );
  }, [categories, search]);

  const totalProducts = products.length;
  const empty = !loading && categories.length === 0;
  const hiddenCount   = categories.filter((c) => c.hidden).length;
  const featuredCount = categories.filter((c) => c.featured).length;

  const reset = () => {
    setName(""); setNameEn(""); setImage(""); setBanner(""); setDescription("");
    setSlug(""); setHidden(false); setFeatured(false); setMetaTitle(""); setMetaDesc("");
    setEditId(null); setShowAdvanced(false);
  };

  const handleSave = async () => {
    if (!name.trim()) return alert("أدخل اسم القسم بالعربي");
    try {
      setSaving(true);
      const payload = {
        name: name.trim(),
        nameEn: nameEn.trim(),
        image: image.trim(),
        banner: banner.trim(),
        description: description.trim(),
        slug: slug.trim() || slugify(nameEn.trim() || name.trim()),
        hidden: !!hidden,
        featured: !!featured,
        metaTitle: metaTitle.trim(),
        metaDescription: metaDesc.trim(),
      };
      if (editId !== null) await updateCategory(editId, payload);
      else await addCategory(payload);
      reset();
      await refresh();
    } catch (e) {
      alert("فشل الحفظ: " + (e.message || "خطأ غير معروف"));
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (cat) => {
    setName(cat.name || "");
    setNameEn(cat.nameEn || "");
    setImage(cat.image || "");
    setBanner(cat.banner || "");
    setDescription(cat.description || "");
    setSlug(cat.slug || "");
    setHidden(!!cat.hidden);
    setFeatured(!!cat.featured);
    setMetaTitle(cat.metaTitle || "");
    setMetaDesc(cat.metaDescription || "");
    setEditId(cat.id);
    setShowAdvanced(!!(cat.metaTitle || cat.metaDescription || cat.slug || cat.banner || cat.description));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const tryDelete = async (cat) => {
    const n = counts.get(cat.name) || 0;
    if (n > 0) { setBlockDel({ cat, count: n }); return; }
    setConfirmCat(cat);
  };

  const doDelete = async () => {
    if (!confirmCat) return;
    try {
      await deleteCategory(confirmCat.id);
      setConfirmCat(null);
      if (editId === confirmCat.id) reset();
      await refresh();
    } catch (e) {
      alert("فشل الحذف: " + (e.message || "خطأ غير معروف"));
    }
  };

  const doMoveAndDelete = async (toName) => {
    if (!blockDel) return;
    try {
      await moveProductsBetweenCategories(blockDel.cat.name, toName);
      await deleteCategory(blockDel.cat.id, { force: true });
      if (editId === blockDel.cat.id) reset();
      setBlockDel(null);
      await refresh();
    } catch (e) {
      alert("فشل العملية: " + (e.message || "خطأ"));
    }
  };

  const move = async (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= categories.length) return;
    const ids = categories.map((c) => c.id);
    [ids[idx], ids[target]] = [ids[target], ids[idx]];
    try {
      await reorderCategories(ids);
      await refresh();
    } catch (e) {
      alert("فشل تغيير الترتيب: " + (e.message || "خطأ"));
    }
  };

  const onDragEnd = async ({ active, over }) => {
    if (!over || active.id === over.id) return;
    const from = categories.findIndex((c) => c.id === active.id);
    const to = categories.findIndex((c) => c.id === over.id);
    if (from < 0 || to < 0) return;
    try {
      await reorderCategories(arrayMove(categories.map((c) => c.id), from, to));
      await refresh();
    } catch (e) {
      alert("فشل تغيير الترتيب: " + (e.message || "خطأ"));
    }
  };

  const toggleField = async (cat, field) => {
    try {
      await updateCategory(cat.id, { [field]: !cat[field] });
      await refresh();
    } catch (e) {
      alert("فشل التحديث: " + (e.message || "خطأ"));
    }
  };

  const doMoveProducts = async (toName) => {
    if (!moveFrom) return;
    try {
      const r = await moveProductsBetweenCategories(moveFrom.name, toName);
      setMoveFrom(null);
      await refresh();
      alert(`تم نقل ${r?.moved ?? 0} منتج إلى "${toName}"`);
    } catch (e) {
      alert("فشل النقل: " + (e.message || "خطأ"));
    }
  };

  const handlePickImage = async (file, setter, setPct) => {
    if (!file) return;
    if (!isConfigured()) return alert("رفع الصور غير مُعدّ — أضف مفاتيح Cloudinary");
    try {
      setPct(1);
      const c = await compressImage(file, 1600, 0.85);
      const url = await uploadToCloudinary(c, (p) => setPct(Math.max(1, p)));
      setter(url);
    } catch (e) {
      alert("فشل رفع الصورة: " + (e.message || "خطأ"));
    } finally {
      setPct(0);
    }
  };

  const slugPreview = slug.trim() || slugify(nameEn.trim() || name.trim() || "");

  return (
    <AdminLayout title="الأقسام" desc="رتّب أقسام المتجر، غيّر صورها، أخفِها، وأدِر منتجاتها.">
      <style>{`
        @keyframes fadeUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}
        .cat-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px}
        .cat-card{position:relative;background:var(--surface);border:1px solid var(--line);border-radius:var(--radius-lg);overflow:hidden;transition:transform .18s ease,border-color .18s ease,opacity .18s ease}
        .cat-card:hover{transform:translateY(-2px);border-color:var(--text-3)}
        .cat-card.active{border-color:var(--ink);box-shadow:0 0 0 2px var(--ink) inset}
        .cat-card.off{opacity:.6}
        .cat-cover{position:relative;aspect-ratio:16/10;background:var(--tint);overflow:hidden}
        .cat-cover img{width:100%;height:100%;object-fit:cover;display:block}
        .cat-cover .ph{width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:var(--text-3);font-size:12px;font-weight:600}
        .cat-ribbon{position:absolute;top:8px;insetInlineStart:8px;display:flex;gap:6px}
        .ribbon{padding:3px 8px;border-radius:999px;background:rgba(0,0,0,.6);color:#fff;font-size:11px;font-weight:600;letter-spacing:.3px}
        .cat-body{padding:12px 14px 12px}
        .cat-actions{display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin-top:10px}
        .cat-btn{padding:8px 10px;border:1px solid var(--line);background:var(--surface);color:var(--text);border-radius:var(--radius);font-weight:600;font-size:13px;cursor:pointer;font-family:var(--font-body);transition:background .15s;text-align:center}
        .cat-btn:hover{background:var(--tint)}
        .cat-btn.danger{color:var(--bad);border-color:transparent;background:var(--bad-bg)}
        .layout{display:grid;grid-template-columns:380px 1fr;gap:18px;align-items:start}
        @media (max-width:960px){.layout{grid-template-columns:1fr}}
        .stat-row{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:14px}
        @media (max-width:720px){.stat-row{grid-template-columns:repeat(2,1fr)}}
        .stat{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius-lg);padding:14px 16px}
        .stat .k{font-size:12px;color:var(--text-3);font-weight:600;margin-bottom:4px}
        .stat .v{font-size:22px;color:var(--text);font-weight:700}
        .toolbar{position:absolute;top:8px;insetInlineEnd:8px;display:flex;gap:4px}
        .modal-shade{position:fixed;inset:0;background:rgba(15,23,42,.6);z-index:1100;display:flex;align-items:center;justify-content:center;padding:16px}
        .modal{background:var(--surface);border-radius: 3px;padding:20px;max-width:440px;width:100%;border:1px solid var(--line)}
        .row-switch{display:flex;align-items:center;justify-content:space-between;padding:10px 12px;background:var(--tint);border-radius:var(--radius);gap:12px}
      `}</style>

      <div style={{ animation: "fadeUp .35s ease both" }}>
        <div className="stat-row">
          <div className="stat"><div className="k">الأقسام</div><div className="v">{categories.length}</div></div>
          <div className="stat"><div className="k">إجمالي المنتجات</div><div className="v">{totalProducts}</div></div>
          <div className="stat"><div className="k">مخفية</div><div className="v">{hiddenCount}</div></div>
          <div className="stat"><div className="k">مميزة</div><div className="v">{featuredCount}</div></div>
        </div>

        <div className="layout">
          <aside style={{ ...S.card, position: "sticky", top: 16 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
              <h3 style={{ fontWeight: 700, fontSize: 16, color: "var(--text)", margin: 0 }}>
                {editId !== null ? "تعديل القسم" : "قسم جديد"}
              </h3>
              {editId !== null && (
                <button onClick={reset} style={{ background: "transparent", color: "var(--text-3)", border: "none", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
                  إعادة تعيين
                </button>
              )}
            </div>

            <div style={{ display: "grid", gap: 12 }}>
              <div>
                <label style={S.lbl}>الاسم (عربي) <span style={{ color: "var(--bad)" }}>*</span></label>
                <input value={name} onChange={e => setName(e.target.value)} placeholder="مثال: عطور" style={inputBase} onFocus={focusIn} onBlur={focusOut} />
              </div>

              <div>
                <label style={S.lbl}>Name (English) <span style={{ color: "var(--text-3)", fontWeight: 500 }}>(اختياري)</span></label>
                <input value={nameEn} onChange={e => setNameEn(e.target.value)} placeholder="e.g. Perfumes" style={{ ...inputBase, direction: "ltr" }} onFocus={focusIn} onBlur={focusOut} />
              </div>

              <div>
                <label style={S.lbl}>الصورة المصغّرة</label>
                {image ? (
                  <div style={{ position: "relative", aspectRatio: "16/10", borderRadius: "var(--radius)", overflow: "hidden", border: "1px solid var(--line)", marginBottom: 8 }}>
                    <img src={cldOptimize(image, { w: 480 })} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    <button onClick={() => setImage("")} style={{ position: "absolute", top: 6, insetInlineEnd: 6, background: "rgba(0,0,0,.55)", color: "#fff", border: "none", borderRadius: 999, width: 26, height: 26, cursor: "pointer", fontWeight: 700 }}>×</button>
                  </div>
                ) : (
                  <div style={{ aspectRatio: "16/10", borderRadius: "var(--radius)", border: "1px dashed var(--line)", background: "var(--tint)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-3)", fontSize: 12, fontWeight: 600, marginBottom: 8 }}>
                    لا توجد صورة
                  </div>
                )}
                <input ref={thumbRef} type="file" accept="image/*" style={{ display: "none" }} onChange={e => { handlePickImage(e.target.files?.[0], setImage, setUploadThumb); e.target.value=""; }} />
                <button onClick={() => thumbRef.current?.click()} disabled={!!uploadThumb} style={{ width: "100%", padding: "10px", background: "var(--surface)", color: "var(--text)", border: "1px solid var(--line)", borderRadius: "var(--radius)", fontWeight: 600, fontSize: 13, cursor: uploadThumb ? "wait" : "pointer", fontFamily: "var(--font-body)" }}>
                  {uploadThumb ? `جاري الرفع ${uploadThumb}%` : "رفع صورة مصغّرة"}
                </button>
              </div>

              <div style={{ display: "grid", gap: 10 }}>
                <div className="row-switch">
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text)" }}>إخفاء من المتجر</div>
                    <div style={{ fontSize: 11, color: "var(--text-3)" }}>العميل ما يشوفه، المنتجات تبقى.</div>
                  </div>
                  <button onClick={() => setHidden(v => !v)} style={S.switch(hidden)}><span style={S.switchKnob(hidden)} /></button>
                </div>
                <div className="row-switch">
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text)" }}>مميز بالرئيسية</div>
                    <div style={{ fontSize: 11, color: "var(--text-3)" }}>يظهر أعلى الأقسام.</div>
                  </div>
                  <button onClick={() => setFeatured(v => !v)} style={S.switch(featured)}><span style={S.switchKnob(featured)} /></button>
                </div>
              </div>

              <button onClick={() => setShowAdvanced(v => !v)} style={{ background: "transparent", border: "none", color: "var(--text-2)", fontSize: 13, fontWeight: 700, cursor: "pointer", textAlign: "start", padding: 0 }}>
                {showAdvanced ? "إخفاء الخيارات المتقدمة" : "خيارات متقدمة (وصف، بانر، SEO)"}
              </button>

              {showAdvanced && (
                <div style={{ display: "grid", gap: 10, paddingTop: 6, borderTop: "1px dashed var(--line)" }}>
                  <div>
                    <label style={S.lbl}>وصف قصير</label>
                    <textarea value={description} onChange={e => setDescription(e.target.value)} rows={2} placeholder="يظهر أعلى صفحة القسم للعميل." style={{ ...inputBase, resize: "vertical", minHeight: 60 }} onFocus={focusIn} onBlur={focusOut} />
                  </div>
                  <div>
                    <label style={S.lbl}>الرابط (slug)</label>
                    <input value={slug} onChange={e => setSlug(e.target.value)} placeholder="auto" style={{ ...inputBase, direction: "ltr" }} onFocus={focusIn} onBlur={focusOut} />
                    <div style={{ fontSize: 11, color: "var(--text-3)", marginTop: 4, direction: "ltr" }}>/category/{slugPreview || "…"}</div>
                  </div>
                  <div>
                    <label style={S.lbl}>بانر صفحة القسم</label>
                    {banner ? (
                      <div style={{ position: "relative", aspectRatio: "21/8", borderRadius: "var(--radius)", overflow: "hidden", border: "1px solid var(--line)", marginBottom: 8 }}>
                        <img src={cldOptimize(banner, { w: 800 })} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                        <button onClick={() => setBanner("")} style={{ position: "absolute", top: 6, insetInlineEnd: 6, background: "rgba(0,0,0,.55)", color: "#fff", border: "none", borderRadius: 999, width: 26, height: 26, cursor: "pointer", fontWeight: 700 }}>×</button>
                      </div>
                    ) : null}
                    <input ref={bannerRef} type="file" accept="image/*" style={{ display: "none" }} onChange={e => { handlePickImage(e.target.files?.[0], setBanner, setUploadBanner); e.target.value=""; }} />
                    <button onClick={() => bannerRef.current?.click()} disabled={!!uploadBanner} style={{ width: "100%", padding: "9px", background: "var(--surface)", color: "var(--text)", border: "1px solid var(--line)", borderRadius: "var(--radius)", fontWeight: 600, fontSize: 13, cursor: uploadBanner ? "wait" : "pointer" }}>
                      {uploadBanner ? `جاري الرفع ${uploadBanner}%` : (banner ? "استبدال البانر" : "رفع بانر")}
                    </button>
                  </div>
                  <div>
                    <label style={S.lbl}>Meta title (SEO)</label>
                    <input value={metaTitle} onChange={e => setMetaTitle(e.target.value)} placeholder="عنوان Google (اختياري)" style={inputBase} onFocus={focusIn} onBlur={focusOut} />
                  </div>
                  <div>
                    <label style={S.lbl}>Meta description (SEO)</label>
                    <textarea value={metaDesc} onChange={e => setMetaDesc(e.target.value)} rows={2} placeholder="وصف الصفحة بمحركات البحث." style={{ ...inputBase, resize: "vertical", minHeight: 60 }} onFocus={focusIn} onBlur={focusOut} />
                  </div>
                </div>
              )}

              <button onClick={handleSave} disabled={saving || !name.trim()}
                style={{ padding: "13px", background: "var(--ink)", color: "var(--on-ink)", border: "none", borderRadius: "var(--radius)", fontWeight: 700, fontSize: 14, cursor: (saving || !name.trim()) ? "not-allowed" : "pointer", opacity: (saving || !name.trim()) ? 0.55 : 1, marginTop: 4 }}>
                {saving ? "جاري الحفظ..." : (editId !== null ? "حفظ التعديلات" : "حفظ القسم")}
              </button>
            </div>
          </aside>

          <section>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
              <h3 style={{ fontWeight: 700, fontSize: 16, color: "var(--text)", margin: 0 }}>
                قائمة الأقسام <span style={{ color: "var(--text-3)", fontWeight: 500, fontSize: 13 }}>({filtered.length})</span>
              </h3>
              <div style={{ flex: 1 }} />
              {categories.length > 0 && (
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="ابحث..." style={{ ...inputBase, maxWidth: 220, padding: "9px 12px", fontSize: 13 }} onFocus={focusIn} onBlur={focusOut} />
              )}
            </div>

            {loading ? (
              <div style={{ ...S.card, textAlign: "center", color: "var(--text-3)", padding: 40 }}>جاري التحميل...</div>
            ) : empty ? (
              <div style={{ ...S.card, textAlign: "center", padding: "56px 20px" }}>
                <div style={{ fontWeight: 700, color: "var(--text)", marginBottom: 6 }}>لا توجد أقسام بعد</div>
                <div style={{ color: "var(--text-3)", fontSize: 13 }}>ابدأ بإضافة أول قسم من النموذج الجانبي.</div>
              </div>
            ) : filtered.length === 0 ? (
              <div style={{ ...S.card, textAlign: "center", padding: 40, color: "var(--text-3)" }}>لا نتائج مطابقة.</div>
            ) : (
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={filtered.map((c) => c.id)} strategy={rectSortingStrategy}>
              <div className="cat-grid">
                {filtered.map((cat) => {
                  const idx = categories.findIndex(x => x.id === cat.id);
                  const n = counts.get(cat.name) || 0;
                  const active = editId === cat.id;
                  return (
                    <SortableCat key={cat.id} id={cat.id}>
                    <div className={`cat-card${active ? " active" : ""}${cat.hidden ? " off" : ""}`}>
                      <div className="cat-cover">
                        {cat.image ? (
                          <img src={cldOptimize(cat.image, { w: 600 })} alt="" onError={e => { e.currentTarget.style.display = "none"; e.currentTarget.nextSibling.style.display = "flex"; }} />
                        ) : null}
                        <div className="ph" style={{ display: cat.image ? "none" : "flex" }}>بدون صورة</div>
                        <div className="cat-ribbon">
                          {cat.hidden   && <span className="ribbon">مخفي</span>}
                          {cat.featured && <span className="ribbon" style={{ background: "var(--ink)" }}>مميز</span>}
                        </div>
                        <div className="toolbar">
                          <button title="أعلى" onClick={() => move(idx, -1)} disabled={idx === 0} style={{ ...S.iconBtn, opacity: idx === 0 ? .4 : 1 }}><IconUp /></button>
                          <button title="أسفل" onClick={() => move(idx, +1)} disabled={idx === categories.length - 1} style={{ ...S.iconBtn, opacity: idx === categories.length - 1 ? .4 : 1 }}><IconDown /></button>
                        </div>
                      </div>
                      <div className="cat-body">
                        <div style={{ fontWeight: 700, fontSize: 15, color: "var(--text)", marginBottom: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{cat.name}</div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 20, marginBottom: 2 }}>
                          {cat.nameEn
                            ? <span style={{ fontSize: 12, color: "var(--text-3)", direction: "ltr", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{cat.nameEn}</span>
                            : <span style={{ fontSize: 11, color: "var(--bad)", fontWeight: 600 }}>ترجمة ناقصة</span>}
                          <div style={{ flex: 1 }} />
                          <span style={S.pill}>{n} منتج</span>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
                          <button title={cat.hidden ? "إظهار" : "إخفاء"} onClick={() => toggleField(cat, "hidden")} style={S.iconBtn}>
                            {cat.hidden ? <IconEyeOff /> : <IconEye />}
                          </button>
                          <button title={cat.featured ? "إلغاء التمييز" : "جعله مميزًا"} onClick={() => toggleField(cat, "featured")} style={S.iconBtn}>
                            {cat.featured ? <IconStar /> : <IconStarO />}
                          </button>
                          <div style={{ flex: 1 }} />
                          <button onClick={() => setMoveFrom(cat)} disabled={!n} style={{ fontSize: 12, fontWeight: 600, color: n ? "var(--text-2)" : "var(--text-3)", background: "transparent", border: "none", cursor: n ? "pointer" : "not-allowed", padding: 0 }}>
                            نقل المنتجات
                          </button>
                        </div>

                        <div className="cat-actions">
                          <button className="cat-btn" onClick={() => { try { sessionStorage.setItem("admin:prodFilterCat", cat.name); } catch {} navigate(`/admin-dashboard?tab=products`); }}>
                            عرض المنتجات
                          </button>
                          <button className="cat-btn" onClick={() => startEdit(cat)}>{active ? "يتم التعديل" : "تعديل"}</button>
                        </div>
                        <button className="cat-btn danger" style={{ marginTop: 6, width: "100%" }} onClick={() => tryDelete(cat)}>حذف</button>
                      </div>
                    </div>
                    </SortableCat>
                  );
                })}
              </div>
              </SortableContext>
              </DndContext>
            )}
          </section>
        </div>
      </div>

      <DangerConfirm
        open={!!confirmCat}
        title="حذف القسم"
        message={confirmCat ? `سيتم حذف قسم "${confirmCat.name}". اكتب "حذف" للتأكيد.` : ""}
        requiredText="حذف"
        onConfirm={doDelete}
        onCancel={() => setConfirmCat(null)}
      />

      {blockDel && (
        <MoveOrDelete
          cat={blockDel.cat}
          count={blockDel.count}
          otherCategories={categories.filter((c) => c.id !== blockDel.cat.id)}
          onCancel={() => setBlockDel(null)}
          onMoveAndDelete={doMoveAndDelete}
        />
      )}

      {moveFrom && (
        <MoveProducts
          cat={moveFrom}
          count={counts.get(moveFrom.name) || 0}
          otherCategories={categories.filter((c) => c.id !== moveFrom.id)}
          onCancel={() => setMoveFrom(null)}
          onMove={doMoveProducts}
        />
      )}
    </AdminLayout>
  );
}

function MoveOrDelete({ cat, count, otherCategories, onCancel, onMoveAndDelete }) {
  const [target, setTarget] = useState(otherCategories[0]?.name || "");
  return (
    <div className="modal-shade" onClick={onCancel}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3 style={{ fontSize: 17, fontWeight: 700, color: "var(--text)", margin: 0, marginBottom: 6 }}>لا يمكن حذف القسم</h3>
        <p style={{ color: "var(--text-2)", fontSize: 14, lineHeight: 1.7, marginTop: 0 }}>
          قسم <b>"{cat.name}"</b> فيه <b>{count}</b> منتج. انقل المنتجات لقسم آخر أولاً ثم احذف القسم.
        </p>
        {otherCategories.length === 0 ? (
          <div style={{ padding: 12, background: "var(--tint)", borderRadius: 3, color: "var(--text-2)", fontSize: 13 }}>
            لا يوجد قسم آخر لنقل المنتجات إليه. أنشئ قسمًا ثم أعد المحاولة.
          </div>
        ) : (
          <div style={{ display: "grid", gap: 10, marginTop: 8 }}>
            <label style={{ fontSize: 13, fontWeight: 600, color: "var(--text-2)" }}>انقل المنتجات إلى</label>
            <select value={target} onChange={(e) => setTarget(e.target.value)} style={{ ...inputBase, padding: "11px 12px" }}>
              {otherCategories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
            </select>
          </div>
        )}
        <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
          <button onClick={onCancel} style={{ flex: 1, padding: "11px", background: "var(--surface)", color: "var(--text)", border: "1px solid var(--line)", borderRadius: "var(--radius)", fontWeight: 600, cursor: "pointer" }}>إلغاء</button>
          <button
            onClick={() => target && onMoveAndDelete(target)}
            disabled={!target}
            style={{ flex: 1, padding: "11px", background: "var(--ink)", color: "var(--on-ink)", border: "none", borderRadius: "var(--radius)", fontWeight: 700, cursor: target ? "pointer" : "not-allowed", opacity: target ? 1 : .5 }}
          >
            نقل ثم حذف
          </button>
        </div>
      </div>
    </div>
  );
}

function MoveProducts({ cat, count, otherCategories, onCancel, onMove }) {
  const [target, setTarget] = useState(otherCategories[0]?.name || "");
  return (
    <div className="modal-shade" onClick={onCancel}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3 style={{ fontSize: 17, fontWeight: 700, color: "var(--text)", margin: 0, marginBottom: 6 }}>نقل منتجات</h3>
        <p style={{ color: "var(--text-2)", fontSize: 14, lineHeight: 1.7, marginTop: 0 }}>
          انقل <b>{count}</b> منتج من قسم <b>"{cat.name}"</b> إلى قسم آخر.
        </p>
        {otherCategories.length === 0 ? (
          <div style={{ padding: 12, background: "var(--tint)", borderRadius: 3, color: "var(--text-2)", fontSize: 13 }}>
            لا يوجد قسم آخر للنقل إليه.
          </div>
        ) : (
          <div style={{ display: "grid", gap: 10, marginTop: 8 }}>
            <select value={target} onChange={(e) => setTarget(e.target.value)} style={{ ...inputBase, padding: "11px 12px" }}>
              {otherCategories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
            </select>
          </div>
        )}
        <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
          <button onClick={onCancel} style={{ flex: 1, padding: "11px", background: "var(--surface)", color: "var(--text)", border: "1px solid var(--line)", borderRadius: "var(--radius)", fontWeight: 600, cursor: "pointer" }}>إلغاء</button>
          <button onClick={() => target && onMove(target)} disabled={!target} style={{ flex: 1, padding: "11px", background: "var(--ink)", color: "var(--on-ink)", border: "none", borderRadius: "var(--radius)", fontWeight: 700, cursor: target ? "pointer" : "not-allowed", opacity: target ? 1 : .5 }}>
            انقل
          </button>
        </div>
      </div>
    </div>
  );
}
