import { ITruck, IGem, IReturn, IShield, IGift, IStar, IClock, IPhone, ITag, IWhatsApp } from "../components/ui/icons";

// Icons the owner can pick for the perks strip (Settings → Home page).
export const PERK_ICONS = { truck: ITruck, gem: IGem, return: IReturn, shield: IShield, gift: IGift, star: IStar, clock: IClock, phone: IPhone, tag: ITag, whatsapp: IWhatsApp };

/** Perks from settings; falls back to defaults that follow the shipping settings. */
export function perksFrom(settings = {}) {
  try {
    const list = JSON.parse(settings.homePerks || "[]");
    if (Array.isArray(list) && list.some((x) => x?.title)) return list.filter((x) => x?.title).slice(0, 4);
  } catch { /* fall through */ }
  const free = Number(settings.freeShipThreshold) || 0;
  return [
    { icon: "truck",  title: free ? `توصيل مجاني فوق ${free} درهم` : "توصيل سريع", sub: "لكل الإمارات",
      titleEn: free ? `Free delivery over AED ${free}` : "Fast delivery", subEn: "Across the UAE" },
    { icon: "gem",    title: "منتجات أصلية", sub: "مختارة بعناية", titleEn: "Authentic products", subEn: "Carefully chosen" },
    { icon: "return", title: "إرجاع سهل", sub: "خلال 7 أيام", titleEn: "Easy returns", subEn: "Within 7 days" },
    { icon: "shield", title: "دفع آمن", sub: "كاش عند الاستلام أو تحويل", titleEn: "Secure checkout", subEn: "Cash on delivery or transfer" },
  ];
}
