import React, { useState } from "react";
import { inputBase, focusIn, focusOut } from "../../Theme";
import { STORE_PAGES, PAGE_SETTING_KEYS } from "../../content/storePages";

/**
 * تعديل نصوص صفحات المتجر (الخصوصية، الشروط، الإرجاع، الأسئلة الشائعة).
 * الحقل الفاضي = الصفحة بتعرض النص الافتراضي. الحفظ تلقائي مع باقي الإعدادات.
 */
export default function StorePagesEditor({ settings, setSettings }) {
  const [slug, setSlug] = useState("returns");
  const [lang, setLang] = useState("ar");
  const page = STORE_PAGES[slug];
  const key = PAGE_SETTING_KEYS[slug][lang === "ar" ? 0 : 1];
  const value = settings[key] || "";
  const isCustom = !!value.trim();

  const set = (v) => setSettings((st) => ({ ...st, [key]: v }));
  const chip = (active) => ({
    border: "none", borderRadius: 999, padding: "6px 14px", fontSize: 12, fontWeight: 600, cursor: "pointer",
    fontFamily: "var(--font-body)", background: active ? "var(--ink)" : "var(--tint)", color: active ? "var(--on-ink)" : "var(--text)",
  });

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {Object.entries(STORE_PAGES).map(([k, p]) => (
          <button key={k} type="button" onClick={() => setSlug(k)} style={chip(slug === k)}>{p.titleAr}</button>
        ))}
        <span style={{ flex: 1 }} />
        <button type="button" onClick={() => setLang("ar")} style={chip(lang === "ar")}>عربي</button>
        <button type="button" onClick={() => setLang("en")} style={chip(lang === "en")}>English</button>
      </div>

      <div style={{ fontSize: 12, color: isCustom ? "var(--ok)" : "var(--warn)", fontWeight: 700 }}>
        {isCustom ? "نصك الخاص معروض على الموقع" : "النص الافتراضي معروض على الموقع — اكتب هون لتغييره"}
      </div>

      <textarea
        value={isCustom ? value : ""}
        placeholder={lang === "ar" ? page.ar : page.en}
        onChange={(e) => set(e.target.value)}
        rows={16}
        dir={lang === "ar" ? "rtl" : "ltr"}
        style={{ ...inputBase, fontSize: 13, lineHeight: 1.8, resize: "vertical", fontFamily: "inherit" }}
        onFocus={focusIn} onBlur={focusOut}
      />

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        {!isCustom && (
          <button type="button" onClick={() => set(lang === "ar" ? page.ar : page.en)} style={chip(false)}>ابدأ من النص الافتراضي
          </button>
        )}
        {isCustom && (
          <button type="button" onClick={() => set("")} style={chip(false)}>رجّع النص الافتراضي</button>
        )}
        <a href={`/page/${slug}`} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: "var(--text-2)" }}>معاينة الصفحة</a>
      </div>

      <div style={{ fontSize: 11, color: "var(--text-3)", lineHeight: 1.8 }}>
        التنسيق: <code>## عنوان</code> · <code>- نقطة</code> · سطر فاضي = فقرة جديدة.
        المتغيرات: <code>{"{store}"}</code> <code>{"{whatsapp}"}</code> <code>{"{email}"}</code> <code>{"{freeShip}"}</code>
      </div>
    </div>
  );
}
