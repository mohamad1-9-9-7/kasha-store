// ===== نظام التصميم الموحد لمتجر كشخة =====

// نظام ألوان دافئ (terracotta + كريمي) — بعيد عن ألوان AI الكلاسيكية
export const C = {
  primary: "#8B3A2C",       // طوبي دافئ
  primaryDark: "#6B2B20",
  primaryLight: "#F5EBE6",  // وردي كريمي
  accent: "#B8935A",        // ذهبي مكتوم
  accentLight: "#F7F1E8",
  success: "#4A6B4A",       // أخضر زيتوني
  successLight: "#EEF2EC",
  danger: "#A83E2B",        // طوبي أعمق للتحذير
  dangerLight: "#FBEEE9",
  pink: "#B8655D",          // وردي ترابي
  pinkLight: "#F5EBE9",
  text: "#1A1A1A",          // فحمي (مش أسود صرف)
  textMuted: "#6B6B6B",
  textLight: "#999999",
  bg: "#FAF7F2",            // كريمي دافئ
  bgCard: "#FFFFFF",
  border: "var(--line)",        // بيج ناعم
  borderFocus: "var(--accent)",
};

// gradients محذوفة — نستخدم ألوان مسطحة فقط
// (الاسم محفوظ للتوافق مع الاستيرادات القديمة لكن القيمة لون مسطح)
export const grad = {
  primary: "#8B3A2C",
  accent: "#B8935A",
  pink: "#B8655D",
  hero: "#1A1A1A",
};

export const shadow = {
  sm: "0 1px 2px rgba(26,26,26,0.04)",
  md: "0 2px 6px rgba(26,26,26,0.06)",
  lg: "0 6px 18px rgba(26,26,26,0.08)",
  primary: "none",
  accent: "none",
};

export const r = {
  sm: 2,
  md: 4,
  lg: 6,
  xl: 8,
  full: 999,
};

export const card = {
  background: "var(--surface)",
  borderRadius: "var(--radius)",
  border: "1px solid var(--line)",
  boxShadow: "none",
  padding: "20px",
};

export const inputBase = {
  width: "100%",
  padding: "12px 14px",
  borderRadius: "var(--radius)",
  border: "1px solid var(--line)",
  fontSize: 15,
  color: "var(--text)",
  background: "var(--surface)",
  outline: "none",
  transition: "border-color 0.18s",
  boxSizing: "border-box",
};

export const btnPrimary = {
  background: "var(--ink)",
  color: "var(--on-ink)",
  border: "none",
  borderRadius: "var(--radius)",
  padding: "12px 24px",
  fontWeight: 600,
  fontSize: 14,
  letterSpacing: 0.3,
  cursor: "pointer",
  transition: "background 0.15s",
  fontFamily: "var(--font-body)",
};

export const btnSecondary = {
  background: "transparent",
  color: "var(--text)",
  border: "1px solid var(--text)",
  borderRadius: "var(--radius)",
  padding: "11px 22px",
  fontWeight: 600,
  fontSize: 14,
  letterSpacing: 0.3,
  cursor: "pointer",
  transition: "background 0.15s",
  fontFamily: "var(--font-body)",
};

export const btnDanger = {
  background: "transparent",
  color: "#A83E2B",
  border: "1px solid #A83E2B",
  borderRadius: "var(--radius)",
  padding: "10px 18px",
  fontWeight: 600,
  fontSize: 13,
  cursor: "pointer",
  fontFamily: "var(--font-body)",
};

export const navbarStyle = {
  background: "var(--surface)",
  borderBottom: "1px solid var(--line)",
  boxShadow: "none",
  padding: "14px 24px",
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  position: "sticky",
  top: 0,
  zIndex: 100,
};

export const logoStyle = {
  fontSize: 22,
  fontWeight: 700,
  letterSpacing: -0.5,
  color: "var(--text)",
};

export const safeParse = (k, fb = null) => {
  try { const raw = localStorage.getItem(k); return raw ? JSON.parse(raw) : fb; }
  catch { return fb; }
};

// Language fallback is "en", the same default as LanguageContext. A mismatch here showed
// Arabic names and "درهم" on the first paint for a first-time visitor.
export const fmt = (n) => {
  if (!Number.isFinite(+n)) return "—";
  const lang = localStorage.getItem("lang") || "en";
  return lang === "ar" ? `${(+n).toFixed(2)} درهم` : `${(+n).toFixed(2)} AED`;
};

// Apply VAT to a net price for storefront display.
// Reads vatEnabled / vatPercent / vatIncluded from the cached settings.
// vatIncluded=true → price already includes VAT, return as-is.
// vatIncluded=false → add VAT on top.
export const priceVat = (n) => {
  const raw = +n;
  if (!Number.isFinite(raw)) return raw;
  let cfg = null;
  try { cfg = JSON.parse(localStorage.getItem("kashkha_settings_cache") || "null"); } catch {}
  const enabled  = cfg?.vatEnabled !== false;
  const included = cfg?.vatIncluded !== false;
  const percent  = Number(cfg?.vatPercent) || 0;
  if (!enabled || included || !percent) return raw;
  return raw * (1 + percent / 100);
};

// Convenience: format a product price with VAT applied according to settings.
export const fmtPrice = (n) => fmt(priceVat(n));

export const slugify = (s) => {
  const str = String(s || "").trim().toLowerCase();
  // توحيد Unicode (NFC) + إزالة التشكيل + توحيد أشكال الألف والهمزة
  // يحل مشكلة "عالم الأطفال" بكتابات مختلفة (ا vs أ vs إ)
  const normalized = str
    .normalize("NFKC")
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "") // إزالة علامات التشكيل
    .replace(/[أإآ]/g, "ا")   // توحيد أشكال الألف
    .replace(/ى/g, "ي")        // توحيد الياء
    .replace(/ة/g, "ه");       // توحيد التاء المربوطة
  return normalized.replace(/\s+/g, "-");
};

// اسم القسم حسب اللغة
export const catName = (cat) => {
  if (!cat) return "";
  const lang = localStorage.getItem("lang") || "en";
  if (lang === "en" && cat.nameEn) return cat.nameEn;
  return cat.name || "";
};

// اسم المنتج حسب اللغة
export const prodName = (p) => {
  if (!p) return "";
  const lang = localStorage.getItem("lang") || "en";
  if (lang === "en" && p.nameEn) return p.nameEn;
  return p.name || "";
};

// وصف المنتج حسب اللغة
export const prodDesc = (p) => {
  if (!p) return "";
  const lang = localStorage.getItem("lang") || "en";
  if (lang === "en" && p.descriptionEn) return p.descriptionEn;
  return p.description || "";
};

export const focusIn = (e) => {
  e.target.style.borderColor = "var(--text)";
  e.target.style.boxShadow = "0 0 0 3px transparent";
};

export const focusOut = (e) => {
  e.target.style.borderColor = "var(--line)";
  e.target.style.boxShadow = "none";
};
