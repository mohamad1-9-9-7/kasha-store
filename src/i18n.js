import ar from "./locales/ar.js";
import en from "./locales/en.js";

// كل لغة بملف لحالها داخل src/locales — أضف المفتاح بالملفين.
export const T = { ar, en };

export const useT = (lang) => (key) => T[lang]?.[key] ?? T.ar[key] ?? key;
