import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { shadow, r, inputBase, btnPrimary, focusIn, focusOut, safeParse, fmt } from "../Theme";
import { uploadToCloudinary, isConfigured } from "../utils/cloudinary";
import { useToast } from "../context/ToastContext";
import { useCategories } from "../hooks/useCategories";
import { saveProduct } from "../hooks/useProducts";
import AdminLayout from "../components/AdminLayout";
import { isValidPaymentLink } from "../utils/paymentLink";

const lbl = { display: "block", marginBottom: 6, fontWeight: 700, fontSize: 14, color: "var(--text-2)" };

/* ── مجموعات الخيارات المسبقة ── */
const PRESET_TYPES = [
  { key: "size",   label: "قياس",  presets: ["XS","S","M","L","XL","XXL","XXXL"] },
  { key: "number", label: "مقاس",  presets: ["36","37","38","39","40","41","42","43","44","45"] },
  { key: "color",  label: "لون",   presets: [{ label:"أسود",hex:"#1A1A1A" },{ label:"أبيض",hex:"#FAF7F2" },{ label:"أحمر",hex:"var(--bad)" },{ label:"أزرق",hex:"var(--text-2)" },{ label:"أخضر",hex:"#22C55E" },{ label:"أصفر",hex:"#EAB308" },{ label:"وردي",hex:"var(--accent)" },{ label:"رمادي",hex:"var(--text-3)" },{ label:"بيج",hex:"#D4A574" },{ label:"بني",hex:"#92400E" }] },
  { key: "age",    label: "عمر",   presets: ["0-6 أشهر","6-12 شهر","1-2 سنة","2-4 سنة","4-6 سنة","6-8 سنة","8-10 سنة","10-12 سنة"] },
  { key: "custom", label: "مخصص", presets: [] },
];

const newGroup = (type) => ({
  id: Date.now() + Math.random(),
  name: PRESET_TYPES.find(t=>t.key===type)?.label || "خيار",
  type,
  required: true,
  options: [],
});

const newOption = (type, label = "", hex = "") => ({
  id: Date.now() + Math.random(),
  label,
  hex: type === "color" ? (hex || "#1A1A1A") : "",
  priceAdj: 0,
  stock: "",
});

export default function AddProduct() {
  const navigate = useNavigate();
  const toast    = useToast();
  const { categories: rawCats } = useCategories();
  const categories = rawCats.map(c => typeof c === "string" ? c : c?.name).filter(Boolean);
  const [form, setForm] = useState({
    name: "", nameEn: "", price: "", oldPrice: "", costPrice: "", priceWithoutTax: "", paymentLink: "",
    category: "", brand: "", stock: "", weight: "",
    packageWeight: "", volumetricWeight: "", productDimensions: "", packageDimensions: "",
    targetGender: "", recommendedAge: "", color: "", material: "", returns: "",
    description: "", descriptionEn: "", badges: "", metaTitle: "", metaDescription: "", featured: false,
  });

  // صور متعددة: [{ url, uploading, progress }]
  const [images, setImages]     = useState([]);
  const [mainIdx, setMainIdx]   = useState(0);
  const [uploading, setUploading] = useState(false);

  // مجموعات الخيارات
  const [variantGroups, setVarGroups] = useState([]);

  useEffect(() => {
    if (localStorage.getItem("isAdmin") !== "true") { navigate("/user-login"); return; }
  }, []);

  useEffect(() => {
    if (categories.length) setForm(f => f.category ? f : { ...f, category: categories[0] });
  }, [categories]);

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const pct = useMemo(() => {
    const p = parseFloat(form.price), o = parseFloat(form.oldPrice);
    return (Number.isFinite(p) && Number.isFinite(o) && o > p) ? Math.round(100 - (p / o) * 100) : null;
  }, [form.price, form.oldPrice]);

  // رفع صور
  const handleImageFiles = async (files) => {
    const arr = Array.from(files).slice(0, 8 - images.length);
    if (!arr.length) return;

    if (!isConfigured()) {
      toast("Cloudinary غير مُعدّ — راجع المشرف", "error");
      return;
    }

    setUploading(true);
    const newImgs = arr.map(f => ({ url: "", uploading: true, progress: 0, name: f.name }));
    setImages(prev => [...prev, ...newImgs]);
    const startIdx = images.length;

    for (let i = 0; i < arr.length; i++) {
      const file = arr[i];
      try {
        const url = await uploadToCloudinary(file, (prog) => {
          setImages(prev => prev.map((img, idx) => idx === startIdx + i ? { ...img, progress: prog } : img));
        });
        setImages(prev => prev.map((img, idx) => idx === startIdx + i ? { ...img, url, uploading: false, progress: 100 } : img));
      } catch {
        setImages(prev => prev.map((img, idx) => idx === startIdx + i ? { ...img, uploading: false, error: true } : img));
        toast(`فشل رفع ${file.name}`, "error");
      }
    }
    setUploading(false);
  };

  const removeImage = (idx) => {
    setImages(prev => prev.filter((_, i) => i !== idx));
    if (mainIdx >= idx && mainIdx > 0) setMainIdx(mainIdx - 1);
  };

  const payLinkEmpty = !form.paymentLink.trim();
  const payLinkOk = payLinkEmpty || isValidPaymentLink(form.paymentLink);
  const canSubmit = form.name.trim() && form.price && form.category && form.description.trim() && payLinkOk && !uploading;

  /* ── helpers للمتغيرات ── */
  const addGroup = (type) => setVarGroups(g => [...g, newGroup(type)]);
  const removeGroup = (gid) => setVarGroups(g => g.filter(x => x.id !== gid));
  const updateGroup = (gid, key, val) => setVarGroups(g => g.map(x => x.id === gid ? { ...x, [key]: val } : x));
  const addOption = (gid, label = "", hex = "") => {
    setVarGroups(g => g.map(x => x.id === gid ? { ...x, options: [...x.options, newOption(x.type, label, hex)] } : x));
  };
  const removeOption = (gid, oid) => setVarGroups(g => g.map(x => x.id === gid ? { ...x, options: x.options.filter(o => o.id !== oid) } : x));
  const updateOption = (gid, oid, key, val) => setVarGroups(g => g.map(x => x.id === gid ? { ...x, options: x.options.map(o => o.id === oid ? { ...o, [key]: val } : o) } : x));
  const addPresets = (gid, type) => {
    const pt = PRESET_TYPES.find(t => t.key === type);
    if (!pt) return;
    pt.presets.forEach(p => {
      if (typeof p === "object") addOption(gid, p.label, p.hex);
      else addOption(gid, p);
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const readyImgs = images.filter(img => img.url && !img.error);
    const mainImage = readyImgs[mainIdx]?.url || readyImgs[0]?.url || "";
    const sku = "KSH-" + Math.random().toString(36).toUpperCase().slice(2, 9);
    // تنظيف مجموعات الخيارات
    const cleanVariants = variantGroups
      .filter(g => g.options.length > 0)
      .map(g => ({
        id: String(g.id),
        name: g.name,
        type: g.type,
        required: g.required,
        options: g.options
          .filter(o => o.label.trim())
          .map(o => ({
            id: String(o.id),
            label: o.label.trim(),
            hex: o.hex || "",
            priceAdj: Number(o.priceAdj) || 0,
            stock: o.stock !== "" ? parseInt(o.stock) : null,
          })),
      }))
      .filter(g => g.options.length > 0);

    const newP = {
      id: Date.now(),
      sku,
      name: form.name.trim(),
      nameEn: form.nameEn.trim(),
      price: parseFloat(form.price),
      oldPrice: form.oldPrice ? parseFloat(form.oldPrice) : undefined,
      costPrice: form.costPrice ? parseFloat(form.costPrice) : undefined,
      priceWithoutTax: form.priceWithoutTax ? parseFloat(form.priceWithoutTax) : undefined,
      paymentLink: payLinkEmpty ? undefined : form.paymentLink.trim(),
      currency: "AED",
      category: form.category,
      brand: form.brand.trim(),
      stock: form.stock ? parseInt(form.stock) : 0,
      weight: form.weight !== "" ? Number(form.weight) : undefined,
      packageWeight: form.packageWeight !== "" ? Number(form.packageWeight) : undefined,
      volumetricWeight: form.volumetricWeight !== "" ? Number(form.volumetricWeight) : undefined,
      productDimensions: form.productDimensions.trim(),
      packageDimensions: form.packageDimensions.trim(),
      targetGender: form.targetGender,
      recommendedAge: form.recommendedAge.trim(),
      color: form.color.trim(),
      material: form.material.trim(),
      returns: form.returns,
      description: form.description.trim(),
      descriptionEn: form.descriptionEn.trim(),
      badges: form.badges.split(",").map(b => b.trim()).filter(Boolean),
      image: mainImage,
      images: readyImgs.map(img => img.url),
      featured: form.featured,
      variants: cleanVariants,
      metaTitle: form.metaTitle.trim(),
      metaDescription: form.metaDescription.trim(),
      createdAt: new Date().toISOString(),
    };
    try {
      await saveProduct(newP);
      toast("تم إضافة المنتج!", "success");
      navigate("/admin-dashboard");
    } catch {
      toast("فشل حفظ المنتج، حاول مجدداً", "error");
    }
  };

  const mainImage = images.filter(img => img.url)[mainIdx]?.url || images.find(img => img.url)?.url || "";

  return (
    <AdminLayout title="منتج جديد" desc="عبّي المعلومات الأساسية، والمعاينة على الجنب بتوريك كيف رح يطلع بالمتجر.">
      <style>{`
        @keyframes shimmer{0%{background-position:200% center}100%{background-position:-200% center}}
        @keyframes fadeUp{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:translateY(0)}}
        @media(max-width:700px){
          .ap-grid    { grid-template-columns: 1fr !important; }
          .ap-2col    { grid-template-columns: 1fr !important; }
          .ap-preview { position: static !important; }
        }
      `}</style>

      <div style={{ animation: "fadeUp .45s ease both" }}>
        <form onSubmit={handleSubmit}>
          <div className="ap-grid" style={{ display: "grid", gridTemplateColumns: "1fr 320px", gap: 22, alignItems: "start" }}>

            {/* النموذج */}
            <div style={{ background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", padding: "28px", display: "grid", gap: 18 }}>
              <div>
                <label style={lbl}>اسم المنتج (عربي) *</label>
                <input placeholder="مثال: سماعات لاسلكية" value={form.name} onChange={set("name")} required style={inputBase} onFocus={focusIn} onBlur={focusOut} />
              </div>
              <div>
                <label style={lbl}>Product Name (English) <span style={{ color: "var(--text)", fontSize: 12 }}>مهم للترجمة</span></label>
                <input placeholder="e.g. Wireless Headphones" value={form.nameEn} onChange={set("nameEn")} style={{ ...inputBase, direction: "ltr" }} onFocus={focusIn} onBlur={focusOut} />
              </div>

              <div className="ap-2col" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                <div>
                  <label style={lbl}>السعر (درهم) *</label>
                  <input type="number" min="0" step="0.01" placeholder="0.00" value={form.price} onChange={set("price")} required style={inputBase} onFocus={focusIn} onBlur={focusOut} />
                </div>
                <div>
                  <label style={lbl}>
                    السعر القديم
                    {pct && <span style={{ background: "var(--bad-bg)", color: "var(--bad)", borderRadius: 999, padding: "2px 8px", fontSize: 11, fontWeight: 600, marginRight: 6 }}>- {pct}%</span>}
                  </label>
                  <input type="number" min="0" step="0.01" placeholder="0.00" value={form.oldPrice} onChange={set("oldPrice")} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
                </div>
              </div>

              {/* رابط الدفع — اختياري، يفتح زر "ادفع الآن" بصفحة المنتج */}
              <div style={{ border: "1px solid var(--tint)", borderRadius: "var(--radius-lg)", padding: "16px 18px", background: "var(--bg)" }}>
                <label style={lbl}>رابط الدفع <span style={{ color: "var(--text-3)", fontSize: 11, fontWeight: 600 }}>(اختياري)</span></label>
                <input type="url" dir="ltr" placeholder="https://..." value={form.paymentLink} onChange={set("paymentLink")} style={{ ...inputBase, direction: "ltr" }} onFocus={focusIn} onBlur={focusOut} />
                <div style={{ fontSize: 12, color: payLinkOk ? "var(--text-3)" : "var(--bad)", marginTop: 6 }}>
                  {payLinkOk
                    ? "إذا تعبّاه، الزبون يشوف زر \"ادفع الآن\" يوديه للرابط مباشرة. لازم يبدأ بـ https://"
                    : "الرابط غير صحيح — لازم يبدأ بـ https://"}
                </div>
              </div>

              {/* الأسعار الخاصة — للأدمن فقط */}
              <div style={{ border: "1px solid var(--warn)", borderRadius: "var(--radius-lg)", padding: "16px 18px", background: "var(--warn-bg)" }}>
                <div style={{ fontWeight: 600, fontSize: 14, color: "var(--warn)", marginBottom: 10, display: "flex", alignItems: "center", gap: 6 }}>أسعار داخلية للأدمن فقط
                  <span style={{ fontSize: 11, color: "var(--warn)", fontWeight: 600 }}>(لا تظهر للزبون)</span>
                </div>
                <div className="ap-2col" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                  <div>
                    <label style={lbl}>سعر التكلفة بدون ضريبة</label>
                    <input type="number" min="0" step="0.01" placeholder="0.00" value={form.costPrice} onChange={set("costPrice")} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
                  </div>
                  <div>
                    <label style={lbl}>السعر بدون ضريبة</label>
                    <input type="number" min="0" step="0.01" placeholder="0.00" value={form.priceWithoutTax} onChange={set("priceWithoutTax")} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
                  </div>
                </div>
              </div>

              <div className="ap-2col" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14 }}>
                <div>
                  <label style={lbl}>القسم *</label>
                  <select value={form.category} onChange={set("category")} required style={{ ...inputBase, cursor: "pointer" }} onFocus={focusIn} onBlur={focusOut}>
                    {categories.map(cat => <option key={cat}>{cat}</option>)}
                  </select>
                </div>
                <div>
                  <label style={lbl}>المخزون</label>
                  <input type="number" min="0" placeholder="0" value={form.stock} onChange={set("stock")} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
                </div>
                <div>
                  <label style={lbl}>الوزن (كغ) <span style={{ color: "var(--text-3)", fontSize: 11 }}>للشحن</span></label>
                  <input type="number" min="0" step="0.01" placeholder="0.5" value={form.weight} onChange={set("weight")} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
                </div>
              </div>

              <div>
                <label style={lbl}>اسم الماركة</label>
                <input placeholder="مثال: Nike, Samsung, Chanel..." value={form.brand} onChange={set("brand")} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
              </div>

              {/* معلومات تفصيلية — تظهر للزبون كجدول مواصفات */}
              <div style={{ border: "1px solid var(--tint)", borderRadius: "var(--radius-lg)", padding: "20px", background: "var(--bg)" }}>
                <div style={{ fontWeight: 600, fontSize: 15, color: "var(--text)", marginBottom: 4 }}>معلومات تفصيلية</div>
                <div style={{ fontSize: 12, color: "var(--text-2)", marginBottom: 14 }}>تظهر بجدول المواصفات أسفل الوصف بصفحة المنتج</div>

                <div className="ap-2col" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                  <div>
                    <label style={lbl}>سياسة الإرجاع</label>
                    <select value={form.returns} onChange={set("returns")} style={{ ...inputBase, cursor: "pointer" }} onFocus={focusIn} onBlur={focusOut}>
                      <option value="">-- اختر --</option>
                      <option value="Returnable">قابل للإرجاع</option>
                      <option value="Non-Returnable">غير قابل للإرجاع</option>
                    </select>
                  </div>
                  <div>
                    <label style={lbl}>الجنس المستهدف</label>
                    <select value={form.targetGender} onChange={set("targetGender")} style={{ ...inputBase, cursor: "pointer" }} onFocus={focusIn} onBlur={focusOut}>
                      <option value="">-- اختر --</option>
                      <option value="Unisex">للجنسين</option>
                      <option value="Male">ذكر</option>
                      <option value="Female">أنثى</option>
                    </select>
                  </div>
                  <div>
                    <label style={lbl}>العمر الموصى به</label>
                    <input placeholder="مثال: 1 Year+" value={form.recommendedAge} onChange={set("recommendedAge")} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
                  </div>
                  <div>
                    <label style={lbl}>اللون</label>
                    <input placeholder="مثال: بني، أسود..." value={form.color} onChange={set("color")} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
                  </div>
                  <div>
                    <label style={lbl}>المادة</label>
                    <input placeholder="مثال: بلاستيك، قطن..." value={form.material} onChange={set("material")} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
                  </div>
                  <div>
                    <label style={lbl}>وزن العبوة (كغ)</label>
                    <input type="number" min="0" step="0.01" placeholder="0.00" value={form.packageWeight} onChange={set("packageWeight")} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
                  </div>
                  <div>
                    <label style={lbl}>الوزن الحجمي (كغ)</label>
                    <input type="number" min="0" step="0.01" placeholder="0.00" value={form.volumetricWeight} onChange={set("volumetricWeight")} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
                  </div>
                  <div></div>
                  <div>
                    <label style={lbl}>أبعاد المنتج</label>
                    <input placeholder="مثال: 257 × 198 × 110" value={form.productDimensions} onChange={set("productDimensions")} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
                  </div>
                  <div>
                    <label style={lbl}>أبعاد العبوة</label>
                    <input placeholder="مثال: 110 × 39 × 65" value={form.packageDimensions} onChange={set("packageDimensions")} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
                  </div>
                </div>
              </div>

              <div>
                <label style={lbl}>الوصف (عربي) *</label>
                <textarea placeholder="وصف مختصر وجذاب للمنتج..." value={form.description} onChange={set("description")} required rows={4} style={{ ...inputBase, resize: "vertical" }} onFocus={focusIn} onBlur={focusOut} />
              </div>
              <div>
                <label style={lbl}>Description (English) <span style={{ color: "var(--text)", fontSize: 12 }}>مهم للترجمة</span></label>
                <textarea placeholder="Short and attractive product description..." value={form.descriptionEn} onChange={set("descriptionEn")} rows={3} style={{ ...inputBase, resize: "vertical", direction: "ltr" }} onFocus={focusIn} onBlur={focusOut} />
              </div>

              <div>
                <label style={lbl}>الشارات التسويقية (مفصولة بفاصلة)</label>
                <input placeholder="الأكثر مبيعاً, شحن سريع, ضمان سنة" value={form.badges} onChange={set("badges")} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
              </div>

              {/* SEO */}
              <div style={{ border: "1px solid var(--tint)", borderRadius: "var(--radius-lg)", padding: "16px 18px", background: "var(--bg)" }}>
                <div style={{ fontWeight: 600, fontSize: 14, color: "var(--text)", marginBottom: 4 }}>إعدادات SEO (اختياري)</div>
                <div style={{ fontSize: 12, color: "var(--text-2)", marginBottom: 14 }}>تظهر في محركات البحث ومشاركات السوشيال ميديا</div>
                <div style={{ display: "grid", gap: 12 }}>
                  <div>
                    <label style={lbl}>Meta Title <span style={{ color: "var(--text-3)", fontSize: 11 }}>(60 حرف تقريباً)</span></label>
                    <input value={form.metaTitle} onChange={set("metaTitle")} maxLength={70} placeholder={form.name || "عنوان المنتج لمحركات البحث"} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
                    <div style={{ fontSize: 11, color: (form.metaTitle || "").length > 60 ? "var(--bad)" : "var(--text-3)", marginTop: 3 }}>{(form.metaTitle || "").length}/70</div>
                  </div>
                  <div>
                    <label style={lbl}>Meta Description <span style={{ color: "var(--text-3)", fontSize: 11 }}>(160 حرف تقريباً)</span></label>
                    <textarea value={form.metaDescription} onChange={set("metaDescription")} maxLength={170} rows={2} placeholder={form.description?.slice(0, 150) || "وصف المنتج لمحركات البحث..."} style={{ ...inputBase, resize: "vertical" }} onFocus={focusIn} onBlur={focusOut} />
                    <div style={{ fontSize: 11, color: (form.metaDescription || "").length > 160 ? "var(--bad)" : "var(--text-3)", marginTop: 3 }}>{(form.metaDescription || "").length}/170</div>
                  </div>
                </div>
              </div>

              {/* ═══ الخيارات والمتغيرات ═══ */}
              <div style={{ border: "1px solid var(--tint)", borderRadius: "var(--radius-lg)", padding: "20px", background: "var(--bg)" }}>
                <div style={{ fontWeight: 600, fontSize: 15, color: "var(--text)", marginBottom: 4 }}>الخيارات والمتغيرات</div>
                <div style={{ fontSize: 13, color: "var(--text-2)", marginBottom: 16 }}>أضف قياسات، ألوان، أعمار، أو أي خيارات مخصصة</div>

                {/* زر إضافة مجموعة */}
                {variantGroups.length < 5 && (
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: variantGroups.length > 0 ? 16 : 0 }}>
                    {PRESET_TYPES.map(pt => (
                      <button key={pt.key} type="button" onClick={() => addGroup(pt.key)}
                        style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 14px", background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "var(--radius)", fontSize: 13, fontWeight: 700, color: "var(--text-2)", cursor: "pointer", fontFamily: "var(--font-body)", transition: "all .15s" }}
                        onMouseOver={e => { e.currentTarget.style.borderColor = "var(--text)"; e.currentTarget.style.color = "var(--text)"; e.currentTarget.style.background = "var(--tint)"; }}
                        onMouseOut={e => { e.currentTarget.style.borderColor = "var(--line)"; e.currentTarget.style.color = "var(--text-2)"; e.currentTarget.style.background = "var(--surface)"; }}>
                        + {pt.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* مجموعات الخيارات */}
                {variantGroups.map((grp, gi) => (
                  <div key={grp.id} style={{ background: "var(--surface)", border: "1px solid var(--tint)", borderRadius: "var(--radius-lg)", padding: "16px", marginBottom: 12 }}>
                    {/* رأس المجموعة */}
                    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
                      <input value={grp.name} onChange={e => updateGroup(grp.id, "name", e.target.value)}
                        style={{ flex: 1, border: "1px solid var(--line)", borderRadius: "var(--radius)", padding: "8px 12px", fontSize: 14, fontWeight: 700, fontFamily: "var(--font-body)", color: "var(--text)", outline: "none" }}
                        onFocus={e => e.target.style.borderColor = "var(--text)"} onBlur={e => e.target.style.borderColor = "var(--line)"} />
                      <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--text-2)", cursor: "pointer", whiteSpace: "nowrap" }}>
                        <input type="checkbox" checked={grp.required} onChange={e => updateGroup(grp.id, "required", e.target.checked)} style={{ accentColor: "var(--text)" }} />
                        إجباري
                      </label>
                      <button type="button" onClick={() => removeGroup(grp.id)}
                        style={{ background: "var(--bad-bg)", color: "var(--bad)", border: "none", borderRadius: "var(--radius)", width: 32, height: 32, cursor: "pointer", fontSize: 14, display: "flex", alignItems: "center", justifyContent: "center" }}>✕</button>
                    </div>

                    {/* أزرار قيم مسبقة */}
                    {PRESET_TYPES.find(t=>t.key===grp.type)?.presets?.length > 0 && grp.options.length === 0 && (
                      <button type="button" onClick={() => addPresets(grp.id, grp.type)}
                        style={{ marginBottom: 12, padding: "7px 14px", background: "var(--tint)", color: "var(--text)", border: "1.5px dashed var(--accent)", borderRadius: "var(--radius)", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "var(--font-body)" }}>أضف القيم الشائعة تلقائياً
                      </button>
                    )}

                    {/* قائمة الخيارات */}
                    {grp.options.length > 0 && (
                      <div style={{ display: "grid", gap: 8, marginBottom: 10 }}>
                        {/* ترويسة */}
                        <div style={{ display: "grid", gridTemplateColumns: grp.type === "color" ? "30px 1fr 1fr 80px 80px 28px" : "1fr 80px 80px 28px", gap: 8, fontSize: 11, color: "var(--text-3)", fontWeight: 700, paddingBottom: 4 }}>
                          {grp.type === "color" && <span>لون</span>}
                          <span>الاسم</span>
                          <span>سعر إضافي</span>
                          <span>مخزون</span>
                          <span></span>
                        </div>
                        {grp.options.map(opt => (
                          <div key={opt.id} style={{ display: "grid", gridTemplateColumns: grp.type === "color" ? "30px 1fr 80px 80px 28px" : "1fr 80px 80px 28px", gap: 8, alignItems: "center" }}>
                            {grp.type === "color" && (
                              <div style={{ position: "relative", width: 30, height: 30 }}>
                                <div style={{ width: 30, height: 30, borderRadius: "var(--radius)", background: opt.hex, border: "2px solid var(--line)", cursor: "pointer", overflow: "hidden", position: "relative" }}>
                                  <input type="color" value={opt.hex} onChange={e => updateOption(grp.id, opt.id, "hex", e.target.value)}
                                    style={{ position: "absolute", inset: 0, opacity: 0, width: "100%", height: "100%", cursor: "pointer", border: "none" }} />
                                </div>
                              </div>
                            )}
                            <input value={opt.label} onChange={e => updateOption(grp.id, opt.id, "label", e.target.value)}
                              placeholder="مثال: XL" style={{ border: "1px solid var(--line)", borderRadius: "var(--radius)", padding: "7px 10px", fontSize: 13, fontFamily: "var(--font-body)", color: "var(--text)", outline: "none" }}
                              onFocus={e => e.target.style.borderColor = "var(--text)"} onBlur={e => e.target.style.borderColor = "var(--line)"} />
                            <input type="number" value={opt.priceAdj} onChange={e => updateOption(grp.id, opt.id, "priceAdj", e.target.value)}
                              placeholder="+0" style={{ border: "1px solid var(--line)", borderRadius: "var(--radius)", padding: "7px 10px", fontSize: 13, fontFamily: "var(--font-body)", color: "var(--text)", outline: "none" }}
                              onFocus={e => e.target.style.borderColor = "var(--text)"} onBlur={e => e.target.style.borderColor = "var(--line)"} />
                            <input type="number" min="0" value={opt.stock} onChange={e => updateOption(grp.id, opt.id, "stock", e.target.value)}
                              placeholder="∞" style={{ border: "1px solid var(--line)", borderRadius: "var(--radius)", padding: "7px 10px", fontSize: 13, fontFamily: "var(--font-body)", color: "var(--text)", outline: "none" }}
                              onFocus={e => e.target.style.borderColor = "var(--text)"} onBlur={e => e.target.style.borderColor = "var(--line)"} />
                            <button type="button" onClick={() => removeOption(grp.id, opt.id)}
                              style={{ background: "var(--bad-bg)", color: "var(--bad)", border: "none", borderRadius: "var(--radius)", width: 28, height: 28, cursor: "pointer", fontSize: 12, display: "flex", alignItems: "center", justifyContent: "center" }}>✕</button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* زر إضافة خيار */}
                    <button type="button" onClick={() => addOption(grp.id)}
                      style={{ padding: "7px 14px", background: "var(--bg)", border: "1.5px dashed var(--line-strong)", borderRadius: "var(--radius)", fontSize: 13, fontWeight: 700, color: "var(--text-2)", cursor: "pointer", fontFamily: "var(--font-body)" }}>
                      + إضافة خيار
                    </button>
                  </div>
                ))}

                {variantGroups.length === 0 && (
                  <div style={{ textAlign: "center", padding: "20px", color: "var(--text-3)", fontSize: 13, background: "var(--surface)", borderRadius: "var(--radius)", border: "1.5px dashed var(--line)" }}>
                    لا يوجد خيارات — اضغط أحد الأزرار أعلاه لإضافة خيارات للمنتج
                  </div>
                )}
              </div>

              {/* منتج مميز */}
              <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", background: "var(--bg)", borderRadius: "var(--radius)", padding: "12px 14px", border: "1px solid var(--line)" }}>
                <input type="checkbox" checked={form.featured} onChange={set("featured")} style={{ width: 18, height: 18, accentColor: "var(--text)", cursor: "pointer" }} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14, color: "var(--text-2)" }}>منتج مميز</div>
                  <div style={{ fontSize: 12, color: "var(--text-3)" }}>سيظهر في قسم "المنتجات المميزة" في الصفحة الرئيسية</div>
                </div>
              </label>

              {/* رفع الصور */}
              <div>
                <label style={lbl}>
                  صور المنتج
                  <span style={{ fontSize: 12, color: "var(--text-3)", fontWeight: 600, marginRight: 8 }}>({images.length}/8) — اضغط الصورة لجعلها رئيسية</span>
                </label>

                {/* منطقة الرفع */}
                <label style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, height: 110, border: "2px dashed var(--accent)", borderRadius: "var(--radius-lg)", background: "var(--tint)", cursor: "pointer", transition: "border-color .2s, background .2s" }}
                  onMouseOver={e => { e.currentTarget.style.background = "var(--tint)"; e.currentTarget.style.borderColor = "var(--text)"; }}
                  onMouseOut={e => { e.currentTarget.style.background = "var(--tint)"; e.currentTarget.style.borderColor = "var(--accent)"; }}>
                  <span style={{ fontSize: 14, fontWeight: 700, color: "var(--text)" }}>اضغط لرفع صور (حتى 8)</span>
                  <span style={{ fontSize: 12, color: "var(--text-3)" }}>JPG, PNG, WEBP — حتى 5 ميغابايت للصورة</span>
                  <input type="file" accept="image/*" multiple style={{ display: "none" }} onChange={e => { handleImageFiles(e.target.files); e.target.value = ""; }} disabled={images.length >= 8} />
                </label>

                {/* معرض الصور */}
                {images.length > 0 && (
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
                    {images.map((img, i) => (
                      <div key={i} onClick={() => !img.uploading && setMainIdx(i)}
                        style={{ position: "relative", width: 80, height: 80, borderRadius: "var(--radius)", overflow: "hidden", border: `2.5px solid ${mainIdx === i ? "var(--text)" : "var(--line)"}`, cursor: img.uploading ? "default" : "pointer", flexShrink: 0 }}>
                        {img.uploading ? (
                          <div style={{ width: "100%", height: "100%", background: "var(--surface-2)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                            <div style={{ fontSize: 11, color: "var(--text)", fontWeight: 600 }}>{img.progress}%</div>
                          </div>
                        ) : img.error ? (
                          <div style={{ width: "100%", height: "100%", background: "var(--bad-bg)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--bad)", fontWeight: 700, fontSize: 18 }}>×</div>
                        ) : (
                          <img src={img.url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                        )}
                        {mainIdx === i && !img.uploading && !img.error && (
                          <div style={{ position: "absolute", top: 3, right: 3, background: "var(--ink)", borderRadius: 999, width: 18, height: 18, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, color: "var(--on-ink)", fontWeight: 700 }}>✓</div>
                        )}
                        <button type="button" onClick={e => { e.stopPropagation(); removeImage(i); }}
                          style={{ position: "absolute", top: 3, left: 3, background: "rgba(239,68,68,.85)", color: "#fff", border: "none", borderRadius: 999, width: 18, height: 18, fontSize: 10, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", lineHeight: 1 }}>✕</button>
                      </div>
                    ))}
                  </div>
                )}

              </div>

              <button type="submit" disabled={!canSubmit}
                style={{ ...btnPrimary, width: "100%", padding: "14px", fontSize: 16, opacity: canSubmit ? 1 : .45, cursor: canSubmit ? "pointer" : "not-allowed" }}>
                {uploading ? "جاري رفع الصور..." : "إضافة المنتج"}
              </button>
            </div>

            {/* معاينة */}
            <div className="ap-preview" style={{ background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", padding: "22px", position: "sticky", top: 80 }}>
              <div style={{ fontWeight: 600, color: "var(--text)", marginBottom: 16, fontSize: 15 }}>معاينة المنتج</div>
              <div style={{ borderRadius: "var(--radius-lg)", overflow: "hidden", border: "1px solid var(--line)", marginBottom: 14, height: 200, background: "var(--bg)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                {mainImage ? (
                  <img src={mainImage} alt="معاينة" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                ) : (
                  <span style={{ fontSize: 13, color: "var(--text-3)", fontWeight: 700 }}>لا توجد صورة</span>
                )}
              </div>
              {images.filter(img => img.url).length > 1 && (
                <div style={{ display: "flex", gap: 6, overflowX: "auto", marginBottom: 14 }}>
                  {images.filter(img => img.url).map((img, i) => (
                    <img key={i} src={img.url} alt="" onClick={() => setMainIdx(i)} style={{ width: 44, height: 44, objectFit: "cover", borderRadius: "var(--radius)", cursor: "pointer", border: `2px solid ${mainIdx === i ? "var(--text)" : "var(--line)"}`, flexShrink: 0 }} />
                  ))}
                </div>
              )}
              <div style={{ fontWeight: 600, fontSize: 16, color: "var(--text)", marginBottom: 2 }}>{form.name || "اسم المنتج"}</div>
              {form.nameEn && <div style={{ fontSize: 13, color: "var(--text)", fontWeight: 600, direction: "ltr", marginBottom: 6 }}>{form.nameEn}</div>}
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                <span style={{ fontWeight: 700, fontSize: 18, color: "var(--text)" }}>{form.price ? `${form.price} درهم` : "السعر"}</span>
                {pct && <span style={{ background: "var(--bad-bg)", color: "var(--bad)", borderRadius: 999, padding: "2px 8px", fontSize: 12, fontWeight: 600 }}>- {pct}%</span>}
              </div>
              {form.description && (
                <p style={{ fontSize: 13, color: "var(--text-2)", lineHeight: 1.7, borderTop: "1px solid var(--line)", paddingTop: 10, marginBottom: 0 }}>
                  {form.description.substring(0, 120)}{form.description.length > 120 ? "..." : ""}
                </p>
              )}
              {form.descriptionEn && (
                <p style={{ fontSize: 12, color: "var(--text-3)", lineHeight: 1.6, direction: "ltr", marginTop: 4 }}>
                  {form.descriptionEn.substring(0, 120)}{form.descriptionEn.length > 120 ? "..." : ""}
                </p>
              )}
              {form.badges && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
                  {form.badges.split(",").map((b, i) => b.trim() && (
                    <span key={i} style={{ background: "var(--warn-bg)", color: "var(--warn)", borderRadius: 999, padding: "3px 10px", fontSize: 11, fontWeight: 700 }}>{b.trim()}</span>
                  ))}
                </div>
              )}
              {form.category && (
                <div style={{ marginTop: 12, padding: "8px 12px", background: "var(--tint)", borderRadius: "var(--radius)", fontSize: 13, color: "var(--text)", fontWeight: 700 }}>{form.category}</div>
              )}
              {form.brand && (
                <div style={{ marginTop: 8, padding: "8px 12px", background: "var(--ok-bg)", borderRadius: "var(--radius)", fontSize: 13, color: "var(--ok)", fontWeight: 700 }}>{form.brand}</div>
              )}
              {form.featured && <div style={{ marginTop: 8, padding: "8px 12px", background: "var(--surface-2)", borderRadius: "var(--radius)", fontSize: 13, color: "var(--warn)", fontWeight: 700 }}>منتج مميز</div>}
            </div>
          </div>
        </form>
      </div>
    </AdminLayout>
  );
}
