// رابط دفع خارجي اختياري للمنتج (يتولّد من بوابة الدفع ويُلصق من لوحة الأدمن).
// نقبل https فقط حتى لا يُحفظ رابط مثل javascript: أو غيره.
export function isValidPaymentLink(raw) {
  if (typeof raw !== "string") return false;
  const v = raw.trim();
  if (!v) return false;
  try {
    return new URL(v).protocol === "https:";
  } catch {
    return false;
  }
}
