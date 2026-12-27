import React, { useState, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import readXlsxFile from "read-excel-file";
import { shadow, inputBase, btnPrimary } from "../Theme";
import { csvToObjects, objectsToCSV } from "../utils/csvParser";
import { matrixToObjects, normalizeObjects } from "../utils/productImportMap";
import { uploadToCloudinary, isConfigured as cloudinaryReady } from "../utils/cloudinary";
import { apiFetch } from "../api";
import { useToast } from "../context/ToastContext";
import { useCategories } from "../hooks/useCategories";
import AdminLayout from "../components/AdminLayout";

const CARD = { background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", padding: "24px" };

const HEADERS = [
  "name", "nameEn", "price", "oldPrice", "costPrice", "priceWithoutTax", "category", "brand",
  "stock", "weight", "packageWeight", "volumetricWeight",
  "productDimensions", "packageDimensions",
  "targetGender", "recommendedAge", "color", "material", "returns",
  "description", "descriptionEn", "badges",
  "image", "images", "metaTitle", "metaDescription", "sku",
];

const SAMPLE = [
  {
    name: "سماعات لاسلكية",
    nameEn: "Wireless Headphones",
    price: "199",
    oldPrice: "249",
    costPrice: "120",
    priceWithoutTax: "189",
    category: "إلكترونيات",
    brand: "Sony",
    stock: "25",
    weight: "0.3",
    packageWeight: "0.4",
    volumetricWeight: "0.5",
    productDimensions: "20 x 15 x 8",
    packageDimensions: "25 x 18 x 10",
    targetGender: "Unisex",
    recommendedAge: "12+",
    color: "أسود",
    material: "بلاستيك",
    returns: "Returnable",
    description: "سماعات عالية الجودة مع عزل للضوضاء",
    descriptionEn: "High quality headphones with noise cancellation",
    badges: "جديد,الأكثر مبيعاً",
    image: "https://example.com/headphones.jpg",
    images: "https://example.com/h1.jpg,https://example.com/h2.jpg",
    metaTitle: "سماعات Sony لاسلكية",
    metaDescription: "أفضل سماعات لاسلكية من سوني",
    sku: "KSH-HEAD-001",
  },
];

export default function BulkImport() {
  const navigate = useNavigate();
  const toast = useToast();
  const { categories } = useCategories();
  const [rows, setRows] = useState([]);
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [translate, setTranslate] = useState(true);
  const [targetCategory, setTargetCategory] = useState("");
  const [markFeatured, setMarkFeatured] = useState(true);

  React.useEffect(() => {
    if (localStorage.getItem("isAdmin") !== "true") navigate("/user-login");
  }, []);

  const existingCatNames = categories
    .map((c) => typeof c === "string" ? c : c?.name)
    .filter(Boolean);

  const handleFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f);
    setResult(null);
    try {
      const isExcel = /\.xlsx$/i.test(f.name);
      let data = [];
      if (isExcel) {
        // read-excel-file returns a 2D array of cell values, with empty cells
        // as null. matrixToObjects expects empty cells to be "" (the old XLSX
        // sheet_to_json defval), so coerce here.
        const matrix = (await readXlsxFile(f)).map((row) =>
          row.map((cell) => (cell == null ? "" : cell))
        );
        data = matrixToObjects(matrix);
      } else {
        const text = await f.text();
        const raw = csvToObjects(text);
        data = normalizeObjects(raw);
      }
      setRows(data);
      if (!data.length) toast("الملف فارغ أو بصيغة غير متوقعة", "error");
      else toast(`تمت قراءة ${data.length} صف`, "success");
    } catch (err) {
      console.error(err);
      toast("فشل قراءة الملف", "error");
    }
  };

  const downloadTemplate = () => {
    const csv = objectsToCSV(SAMPLE, HEADERS);
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "products-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const submit = async () => {
    if (!rows.length) return toast("لا توجد منتجات للرفع", "error");
    const cat = targetCategory.trim();
    if (!cat) return toast("اختر أو اكتب اسم القسم أولاً", "error");
    setLoading(true);
    try {
      const params = new URLSearchParams({
        translate: translate ? "1" : "0",
        targetCategory: cat,
        markFeatured: markFeatured ? "1" : "0",
      });
      const res = await apiFetch(`/api/products/bulk?${params}`, {
        method: "POST",
        body: { products: rows },
      });
      setResult(res);
      toast(`تم: ${res.inserted} جديد، ${res.updated} محدّث، ${res.skipped} متخطّى`, "success");
    } catch (e) {
      toast("فشل الرفع: " + e.message, "error");
    } finally {
      setLoading(false);
    }
  };

  // ─── per-row image management ───
  const fileInputRefs = useRef({});

  // Replace a row's images, keeping the rest of the row intact.
  const setRowImages = (idx, urls) => {
    setRows((prev) => prev.map((r, i) => {
      if (i !== idx) return r;
      const arr = (urls || []).filter(Boolean);
      return { ...r, images: arr.join(","), image: arr[0] || "" };
    }));
  };

  // Upload selected files for a specific row → append URLs to that row.
  const handleRowImageFiles = async (idx, files) => {
    const arr = Array.from(files || []);
    if (!arr.length) return;
    if (!cloudinaryReady()) {
      toast("Cloudinary غير مُعدّ — أضف المفاتيح في .env.local", "error");
      return;
    }
    const existing = (rows[idx]?.images || "").split(",").map((s) => s.trim()).filter(Boolean);
    try {
      const uploaded = [];
      for (const f of arr) {
        const url = await uploadToCloudinary(f);
        uploaded.push(url);
      }
      setRowImages(idx, [...existing, ...uploaded]);
      toast(`تم رفع ${uploaded.length} صورة للمنتج`, "success");
    } catch (err) {
      console.error(err);
      toast("فشل رفع بعض الصور", "error");
    }
  };

  const removeRowImage = (rowIdx, imgIdx) => {
    const list = (rows[rowIdx]?.images || "").split(",").map((s) => s.trim()).filter(Boolean);
    list.splice(imgIdx, 1);
    setRowImages(rowIdx, list);
  };

  const removeRow = (idx) => {
    setRows((prev) => prev.filter((_, i) => i !== idx));
  };

  return (
    <AdminLayout title="استيراد منتجات" desc="ارفع ملف CSV أو Excel لتضيف منتجات كتير مرة وحدة.">
      <div style={{ display: "grid", gap: 22 }}>

        <div style={CARD}>
          <h2 style={{ fontSize: 17, fontWeight: 600, color: "var(--text)", marginBottom: 8 }}>استيراد منتجات (CSV / Excel)</h2>
          <p style={{ fontSize: 13, color: "var(--text-2)", marginBottom: 14, lineHeight: 1.8 }}>
            ارفع ملف <b>CSV</b> أو <b>Excel (.xlsx)</b>. الحد الأدنى: <b>اسم المنتج</b> و<b>السعر</b>.
            <br />
            <span style={{ fontSize: 11, color: "var(--text-3)" }}>ملاحظة: صيغة <code>.xls</code> القديمة ما عاد مدعومة — حوّل ملفك لـ <code>.xlsx</code> من Excel.</span>
            <br />
            يدعم تلقائياً ملفات الموردين (أعمدة مثل <code style={{ background: "var(--surface-2)", padding: "1px 5px", borderRadius: 4, fontSize: 12 }}>Product Name</code>, <code style={{ background: "var(--surface-2)", padding: "1px 5px", borderRadius: 4, fontSize: 12 }}>Vendor Sku</code>, <code style={{ background: "var(--surface-2)", padding: "1px 5px", borderRadius: 4, fontSize: 12 }}>Price Without Tax</code>).
          </p>

          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
            <button onClick={downloadTemplate} style={{ background: "var(--tint)", color: "var(--text)", border: "1px solid var(--accent)", borderRadius: "var(--radius)", padding: "10px 18px", fontWeight: 600, fontSize: 14, cursor: "pointer", fontFamily: "var(--font-body)" }}>تحميل قالب CSV
            </button>

            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "var(--surface)", border: "1.5px dashed var(--text)", borderRadius: "var(--radius)", padding: "10px 18px", cursor: "pointer", fontWeight: 600, fontSize: 14, color: "var(--text)" }}>اختر ملف (CSV / Excel)
              <input type="file" accept=".csv,.xlsx,text/csv" onChange={handleFile} style={{ display: "none" }} />
            </label>
            {file && <span style={{ fontSize: 13, color: "var(--text-2)" }}>{file.name} — {rows.length} صف</span>}
          </div>

          <div style={{ background: "var(--warn-bg)", border: "1px solid #FCD34D", borderRadius: "var(--radius-lg)", padding: "14px 16px", marginBottom: 14 }}>
            <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--warn)", marginBottom: 6 }}>القسم اللي رح تتخزن فيه كل المنتجات <span style={{ color: "var(--bad)" }}>*</span>
            </label>
            {existingCatNames.length === 0 ? (
              <>
                <div style={{ fontSize: 12, color: "var(--warn)", marginBottom: 6 }}>
                  ما في أقسام محفوظة. <Link to="/manage-categories" style={{ color: "var(--warn)", fontWeight: 600, textDecoration: "underline" }}>روح أضف قسم أولاً</Link>.
                </div>
              </>
            ) : (
              <select
                value={targetCategory}
                onChange={(e) => setTargetCategory(e.target.value)}
                style={{ ...inputBase, background: "var(--surface)", cursor: "pointer" }}
              >
                <option value="">-- اختر قسم --</option>
                {existingCatNames.map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            )}
            <div style={{ fontSize: 11, color: "var(--warn)", marginTop: 6, opacity: 0.8 }}>
              كل المنتجات بهاد الاستيراد رح تتحط بهاد القسم.
            </div>
          </div>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "10px 14px", background: "var(--ok-bg)", border: "1px solid var(--ok)", borderRadius: "var(--radius)", cursor: "pointer" }}>
              <input type="checkbox" checked={translate} onChange={(e) => setTranslate(e.target.checked)} style={{ accentColor: "var(--ok)" }} />
              <span style={{ fontSize: 13, fontWeight: 700, color: "var(--ok)" }}>ترجم تلقائياً للعربية</span>
            </label>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "10px 14px", background: "var(--surface-2)", border: "1px solid var(--warn)", borderRadius: "var(--radius)", cursor: "pointer" }}>
              <input type="checkbox" checked={markFeatured} onChange={(e) => setMarkFeatured(e.target.checked)} style={{ accentColor: "var(--warn)" }} />
              <span style={{ fontSize: 13, fontWeight: 700, color: "#A16207" }}>اعرضهم كمنتجات مميزة بالصفحة الرئيسية</span>
            </label>
          </div>

          {rows.length > 0 && (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text)" }}>
                  المنتجات الجاهزة للحفظ ({rows.length})
                </div>
                <div style={{ fontSize: 12, color: "var(--text-2)" }}>
                  اضغط <b>صور</b> لإرفاق صور كل منتج قبل الحفظ
                </div>
              </div>

              <div style={{ maxHeight: 560, overflow: "auto", border: "1px solid var(--line)", borderRadius: "var(--radius)", marginBottom: 16, background: "var(--bg)", padding: 12, display: "grid", gap: 10 }}>
                {rows.map((r, i) => {
                  const imgList = String(r.images || "").split(",").map((s) => s.trim()).filter(Boolean);
                  const hasImages = imgList.length > 0;
                  return (
                    <div key={i} style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "var(--radius)", padding: "12px 14px", display: "grid", gridTemplateColumns: "auto 1fr auto", gap: 14, alignItems: "center" }}>
                      <div style={{ minWidth: 30, fontWeight: 600, color: "var(--text-3)", fontSize: 13 }}>#{i + 1}</div>

                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 4 }}>
                          <span style={{ fontWeight: 600, color: "var(--text)", fontSize: 14 }}>
                            {r.nameEn || r.name || "(بدون اسم)"}
                          </span>
                          {r.name && r.nameEn && (
                            <span style={{ fontSize: 12, color: "var(--text-2)" }}>— {r.name}</span>
                          )}
                        </div>
                        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 11, color: "var(--text-2)" }}>
                          {r.vendorSku && (
                            <span style={{ background: "var(--tint)", color: "var(--text)", padding: "2px 8px", borderRadius: "var(--radius)", fontWeight: 700 }}>
                              Vendor SKU: <b>{r.vendorSku}</b>
                            </span>
                          )}
                          {(r.price || r.priceWithoutTax) && (
                            <span>{r.price || r.priceWithoutTax} AED</span>
                          )}
                          {r.brand && <span>{r.brand}</span>}
                          {r.color && <span>{r.color}</span>}
                        </div>

                        {hasImages && (
                          <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                            {imgList.map((url, j) => (
                              <div key={j} style={{ position: "relative", width: 50, height: 50, borderRadius: "var(--radius)", overflow: "hidden", border: "1px solid var(--line)" }}>
                                <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                                <button
                                  onClick={() => removeRowImage(i, j)}
                                  title="حذف"
                                  style={{ position: "absolute", top: 2, right: 2, width: 18, height: 18, borderRadius: "50%", background: "rgba(220,38,38,.9)", color: "#fff", border: "none", cursor: "pointer", fontSize: 11, lineHeight: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}
                                >×</button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        <input
                          ref={(el) => { fileInputRefs.current[i] = el; }}
                          type="file"
                          accept="image/*"
                          multiple
                          onChange={(e) => { handleRowImageFiles(i, e.target.files); e.target.value = ""; }}
                          style={{ display: "none" }}
                        />
                        <button
                          onClick={() => fileInputRefs.current[i]?.click()}
                          style={{
                            background: hasImages ? "var(--ok-bg)" : "var(--tint)",
                            color: hasImages ? "var(--ok)" : "var(--text)",
                            border: `1px solid ${hasImages ? "var(--ok)" : "var(--accent)"}`,
                            borderRadius: "var(--radius)", padding: "8px 12px", fontWeight: 600, fontSize: 12, cursor: "pointer", fontFamily: "var(--font-body)", whiteSpace: "nowrap"
                          }}
                        >
                          {hasImages ? `صور (${imgList.length})` : "صور"}
                        </button>
                        <button
                          onClick={() => removeRow(i)}
                          title="حذف من القائمة"
                          style={{ background: "var(--bad-bg)", color: "var(--bad)", border: "1px solid var(--bad)", borderRadius: "var(--radius)", width: 32, height: 32, fontSize: 14, cursor: "pointer" }}
                        >×</button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button onClick={submit} disabled={loading} style={{ ...btnPrimary, padding: "13px 30px", fontSize: 15, opacity: loading ? 0.6 : 1 }}>
                {loading ? (translate ? "جاري الترجمة والرفع..." : "جاري الرفع...") : `رفع ${rows.length} منتج`}
              </button>
            </>
          )}

          {result && (
            <div style={{ marginTop: 20, padding: "16px 20px", background: "var(--ok-bg)", border: "1px solid var(--ok)", borderRadius: "var(--radius-lg)" }}>
              <div style={{ fontWeight: 600, color: "var(--ok)", fontSize: 15, marginBottom: 8 }}>تم الاستيراد</div>
              <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 13, color: "var(--ok)" }}>
                <span>جديد: <b>{result.inserted}</b></span>
                <span>محدّث: <b>{result.updated}</b></span>
                {result.skipped > 0 && <span>متخطّى: <b>{result.skipped}</b></span>}
                {result.translated > 0 && <span>مُترجَم: <b>{result.translated}</b></span>}
              </div>
              {result.errors?.length > 0 && (
                <details style={{ marginTop: 12, fontSize: 12, color: "var(--warn)" }}>
                  <summary style={{ cursor: "pointer", fontWeight: 700 }}>أخطاء ({result.errors.length})</summary>
                  <ul style={{ paddingRight: 20, marginTop: 6 }}>
                    {result.errors.slice(0, 10).map((er, i) => (
                      <li key={i}>صف {er.row}: {er.error}</li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          )}
        </div>

        <div style={CARD}>
          <h3 style={{ fontSize: 15, fontWeight: 600, color: "var(--text)", marginBottom: 10 }}>دليل سريع</h3>
          <ul style={{ paddingRight: 20, fontSize: 13, color: "var(--text-2)", lineHeight: 2 }}>
            <li><b>الحقول الأساسية:</b> اسم المنتج والسعر — باقي الحقول اختيارية</li>
            <li><b>سعر التكلفة (costPrice):</b> يظهر للأدمن فقط — العميل يشوف سعر البيع</li>
            <li><b>الترجمة التلقائية:</b> لو المنتج باسم/وصف إنكليزي فقط، يترجمها للعربي عند الرفع</li>
            <li><b>ملفات الموردين:</b> يتعرف تلقائياً على أعمدة مثل Product Name / Vendor Sku / Cost Price</li>
            <li><b>الصور:</b> بعد قراءة الملف، اضغط <b>صور</b> بجانب كل منتج لرفع صوره من جهازك قبل الحفظ</li>
            <li><b>Vendor SKU:</b> يُحفظ ويظهر للأدمن فقط (ما يظهر للعميل) — يساعدك تطابق الصور مع المنتجات</li>
            <li>إذا كان هناك منتج بنفس <b>sku</b> فسيتم تحديثه بدل إضافته</li>
          </ul>
        </div>
      </div>
    </AdminLayout>
  );
}
