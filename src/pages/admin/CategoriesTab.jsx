import React, { useState } from "react";
import { shadow, r, inputBase, btnPrimary, focusIn, focusOut, fmt } from "../../Theme";
import { IconHome, IconFolder, IconTag, IconStar, IconCart, IconCog, IconBox, IconPlus, IconDownload, IconTicket, IconUsers, IconBell, IconStore, IconTruck, IconPin, IconReceipt, IconShare, IconChart, IconMail, IconDisk, IconLock, IconAlert } from "./icons";
import { addCategory, updateCategory, deleteCategory } from "../../hooks/useCategories";
import { CARD, lbl, handleImageUpload } from "./shared";

/* تبويب الأقسام — إضافة / تعديل / حذف */
export default function CategoriesTab({ categories, refreshCategories }) {
  const [catForm,  setCatForm]  = useState({ name: "", nameEn: "", image: "" });
  const [catEdit,  setCatEdit]  = useState(null);
  const [catUploading, setCatUploading] = useState(false);

  /* ── أقسام: حفظ ── */
  const saveCat = async () => {
    if (!catForm.name.trim()) return alert("أدخل اسم القسم");
    try {
      const payload = {
        name: catForm.name.trim(),
        nameEn: (catForm.nameEn || "").trim(),
        image: catForm.image,
      };
      if (catEdit !== null) {
        await updateCategory(catEdit, payload);
      } else {
        await addCategory(payload);
      }
      setCatForm({ name: "", nameEn: "", image: "" }); setCatEdit(null);
      await refreshCategories();
    } catch (e) {
      alert("فشل الحفظ: " + (e.message || ""));
    }
  };

  return (
    <div style={{ display: "grid", gap: 22, animation: "fadeUp .4s ease both" }}>
    
      {/* فورم الإضافة/التعديل */}
      <div style={CARD}>
        <h2 style={{ fontWeight: 600, fontSize: 17, color: "var(--text)", marginBottom: 20 }}>
          {catEdit !== null ? "تعديل القسم" : "إضافة قسم جديد"}
        </h2>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 12 }}>
          <div>
            <label style={lbl}>اسم القسم (عربي) <span style={{ color: "var(--bad)" }}>*</span></label>
            <input placeholder="مثال: عطور" value={catForm.name} onChange={e => setCatForm(f => ({ ...f, name: e.target.value }))} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
          </div>
          <div>
            <label style={lbl}>Name (English) <span style={{ fontSize: 11, color: "var(--text-3)", fontWeight: 600 }}>(اختياري)</span></label>
            <input placeholder="e.g. Perfumes" value={catForm.nameEn} onChange={e => setCatForm(f => ({ ...f, nameEn: e.target.value }))} style={{ ...inputBase, direction: "ltr", textAlign: "left" }} onFocus={focusIn} onBlur={focusOut} />
          </div>
        </div>
        <div style={{ marginBottom: 18 }}>
          <label style={lbl}>صورة القسم</label>
          <div style={{ display: "flex", gap: 8 }}>
            <input placeholder="https://..." value={catForm.image} onChange={e => setCatForm(f => ({ ...f, image: e.target.value }))} style={{ ...inputBase, flex: 1 }} onFocus={focusIn} onBlur={focusOut} />
            <label style={{ background: "var(--tint)", color: "var(--text)", border: "1px solid var(--text)", borderRadius: r.md, padding: "10px 14px", fontWeight: 700, cursor: catUploading ? "wait" : "pointer", fontSize: 13, whiteSpace: "nowrap", opacity: catUploading ? 0.6 : 1 }}>
              {catUploading ? "جاري الرفع..." : "رفع صورة"}
              <input type="file" accept="image/*" disabled={catUploading} style={{ display: "none" }} onChange={async e => { const f = e.target.files?.[0]; if (f) { const url = await handleImageUpload(f, setCatUploading); if (url) setCatForm(fr => ({ ...fr, image: url })); e.target.value = ""; } }} />
            </label>
          </div>
        </div>
        {catForm.image && <img src={catForm.image} alt="معاينة" style={{ width: 100, height: 80, objectFit: "cover", borderRadius: r.md, marginBottom: 16, border: "1px solid var(--line)" }} onError={e => e.currentTarget.style.display = "none"} />}
        <div style={{ display: "flex", gap: 10 }}>
          <button onClick={saveCat} style={{ ...btnPrimary, padding: "11px 24px" }}>{catEdit !== null ? "تحديث القسم" : "حفظ القسم"}</button>
          {catEdit !== null && <button onClick={() => { setCatEdit(null); setCatForm({ name: "", nameEn: "", image: "" }); }} style={{ background: "var(--bg)", color: "var(--text-2)", border: "1px solid var(--line)", borderRadius: r.md, padding: "11px 20px", fontWeight: 700, cursor: "pointer", fontFamily: "var(--font-body)" }}>إلغاء</button>}
        </div>
      </div>
    
      {/* قائمة الأقسام */}
      <div style={CARD}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
          <h2 style={{ fontWeight: 600, fontSize: 17, color: "var(--text)" }}>قائمة الأقسام</h2>
          <span style={{ background: "var(--tint)", color: "var(--text)", borderRadius: 999, padding: "4px 14px", fontSize: 13, fontWeight: 700 }}>{categories.length} قسم</span>
        </div>
        {categories.length === 0 ? (
          <div style={{ textAlign: "center", padding: "40px", color: "var(--text-3)", background: "var(--bg)", borderRadius: "var(--radius-lg)", border: "2px dashed var(--line)" }}>لا توجد أقسام بعد. أضف أول قسم!</div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(240px,1fr))", gap: 14 }}>
            {categories.map((cat) => (
              <div key={cat.id} style={{ border: "1px solid var(--line)", borderRadius: "var(--radius-lg)", padding: "14px 16px", display: "grid", gridTemplateColumns: "56px 1fr", gap: 12, alignItems: "center", background: "var(--bg)" }}>
                <div style={{ width: 56, height: 56, borderRadius: "var(--radius)", background: "var(--tint)", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                  {cat.image ? <img src={cat.image} alt={cat.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} onError={e => e.currentTarget.style.display = "none"} /> : <span style={{ color: "var(--text-3)", display: "flex" }}><IconFolder size={24} /></span>}
                </div>
                <div>
                  <div style={{ fontWeight: 700, color: "var(--text)", marginBottom: 8 }}>{cat.name}</div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button className="icon-btn" onClick={() => { setCatEdit(cat.id); setCatForm({ name: cat.name || "", nameEn: cat.nameEn || "", image: cat.image || "" }); }} style={{ background: "var(--tint)", color: "var(--text)", borderRadius: "var(--radius)", padding: "5px 10px", fontSize: 12, fontWeight: 700, fontFamily: "var(--font-body)" }}>تعديل</button>
                    <button className="icon-btn" onClick={async () => {
                      if (!window.confirm(`حذف "${cat.name}"؟`)) return;
                      // Wait for the server, then reload the list. A failed delete (for example, a category that still has products) is shown.
                      try { await deleteCategory(cat.id); await refreshCategories(); }
                      catch (e) { alert("فشل الحذف: " + (e.message || "")); }
                    }} style={{ background: "var(--bad-bg)", color: "var(--bad)", borderRadius: "var(--radius)", padding: "5px 10px", fontSize: 12, fontWeight: 700, fontFamily: "var(--font-body)" }}>حذف</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
