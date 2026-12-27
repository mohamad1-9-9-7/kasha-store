/*
 * Email templates. Every email shares one layout (header with the store
 * logo/name, white card, footer with contact + legal details), built with
 * tables and inline styles so Gmail, Outlook and Apple Mail all render it.
 */

const esc = (s) => String(s ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const money = (n) => `${(Number(n) || 0).toFixed(2)} د.إ`;

const FONT = "Tahoma,'Segoe UI',Arial,sans-serif";
const INK = "#141414";
const MUTED = "#8A857D";
const LINE = "#ECE9E4";
const BG = "#F6F5F2";

const PAY_LABEL = { cash: "الدفع عند الاستلام", bank: "تحويل بنكي", card: "بطاقة" };
const PAY_STATUS = {
  COD_PENDING: "يُدفع عند الاستلام", BANK_PENDING: "بانتظار التحويل", CARD_PENDING: "بانتظار الدفع",
  PAID: "مدفوع", CARD_PAID: "مدفوع", FAILED: "فشل الدفع", REFUNDED: "مسترجع",
};

function button(href, label) {
  if (!href) return "";
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px auto 0"><tr><td style="background:${INK};border-radius:10px">
    <a href="${esc(href)}" style="display:inline-block;padding:13px 26px;color:#fff;text-decoration:none;font-weight:700;font-size:14px;font-family:${FONT}">${esc(label)}</a>
  </td></tr></table>`;
}

/** Shared shell. `store` is the settings row. */
function layout(store = {}, { title = "", preheader = "", body = "" } = {}) {
  const name = store.storeName || "المتجر";
  const logo = store.logoUrl
    ? `<img src="${esc(store.logoUrl)}" alt="${esc(name)}" height="40" style="height:40px;max-width:180px;display:block;margin:0 auto;border:0">`
    : `<div style="font-size:22px;font-weight:800;letter-spacing:.5px;color:${INK}">${esc(name)}</div>`;

  const contact = [
    store.contactEmail && `<a href="mailto:${esc(store.contactEmail)}" style="color:${MUTED}">${esc(store.contactEmail)}</a>`,
    store.whatsapp && `<a href="https://wa.me/${esc(String(store.whatsapp).replace(/\D/g, ""))}" style="color:${MUTED}">واتساب ${esc(store.whatsapp)}</a>`,
  ].filter(Boolean).join(" · ");
  const legal = [store.legalName, store.storeAddress, store.tradeLicense && `رخصة ${store.tradeLicense}`, store.trn && `TRN ${store.trn}`]
    .filter(Boolean).map(esc).join(" · ");
  const note = store.emailFooterNote ? `<div style="margin-bottom:8px;color:#5C5751">${esc(store.emailFooterNote)}</div>` : "";

  return `<!DOCTYPE html>
<html dir="rtl" lang="ar"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:${BG};font-family:${FONT};color:${INK}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BG}"><tr><td align="center" style="padding:28px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px">
    <tr><td align="center" style="padding:0 0 20px">${logo}</td></tr>
    <tr><td style="background:#fff;border:1px solid ${LINE};border-radius:16px;padding:32px 28px" dir="rtl">${body}</td></tr>
    <tr><td align="center" style="padding:20px 12px;font-size:12px;line-height:1.8;color:${MUTED}">
      ${note}${contact ? `<div>${contact}</div>` : ""}${legal ? `<div>${legal}</div>` : ""}
      <div style="margin-top:6px">© ${new Date().getFullYear()} ${esc(name)}</div>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

function itemRows(items = []) {
  return items.map((it) => {
    const variants = (it.variantSummary || []).map((v) => `${esc(v.group)}: ${esc(v.value)}`).join(" · ");
    const qty = Number(it.qty) || 1;
    const img = it.image
      ? `<img src="${esc(String(it.image).trim())}" width="52" height="52" alt="" style="width:52px;height:52px;border-radius:8px;object-fit:cover;display:block;border:0">`
      : "";
    return `<tr>
      <td style="padding:12px 0;border-bottom:1px solid ${LINE};width:60px;vertical-align:top">${img}</td>
      <td style="padding:12px 10px;border-bottom:1px solid ${LINE};vertical-align:top">
        <div style="font-weight:700;font-size:14px">${esc(it.name)}</div>
        ${variants ? `<div style="font-size:12px;color:${MUTED};margin-top:3px">${variants}</div>` : ""}
        <div style="font-size:12px;color:${MUTED};margin-top:3px">${qty} × ${money(it.price)}</div>
      </td>
      <td style="padding:12px 0;border-bottom:1px solid ${LINE};text-align:left;font-weight:700;white-space:nowrap;vertical-align:top">${money((Number(it.price) || 0) * qty)}</td>
    </tr>`;
  }).join("");
}

function totalsRows(t = {}) {
  const row = (label, val, strong) => `<tr>
    <td style="padding:5px 0;font-size:${strong ? 16 : 13}px;${strong ? "font-weight:800" : `color:#5C5751`}">${label}</td>
    <td style="padding:5px 0;text-align:left;font-size:${strong ? 18 : 13}px;${strong ? "font-weight:800" : ""};white-space:nowrap">${val}</td></tr>`;
  const out = [row("المجموع الفرعي", money(t.subtotal))];
  if (t.couponDiscount > 0) out.push(row(`خصم الكوبون${t.couponCode ? ` (${esc(t.couponCode)})` : ""}`, `−${money(t.couponDiscount)}`));
  if (t.bundleDiscount > 0) out.push(row(`خصم الباقة${t.bundleTier ? ` ${t.bundleTier}%` : ""}`, `−${money(t.bundleDiscount)}`));
  if (t.pointsDiscount > 0) out.push(row("خصم النقاط", `−${money(t.pointsDiscount)}`));
  out.push(row(`التوصيل${t.shippingZone ? ` (${esc(t.shippingZone)})` : ""}`, t.shippingFee > 0 ? money(t.shippingFee) : "مجاني"));
  if (t.vatPercent > 0) out.push(row(`ضريبة القيمة المضافة ${t.vatPercent}%${t.vatIncluded ? " (مشمولة)" : ""}`, money(t.vatAmount)));
  out.push(`<tr><td colspan="2" style="border-top:2px solid ${INK};padding-top:6px"></td></tr>`);
  out.push(row("الإجمالي", money(t.grandTotal), true));
  return out.join("");
}

function fmtDate(iso) {
  try {
    return new Date(iso || Date.now()).toLocaleString("ar-AE", {
      timeZone: "Asia/Dubai", year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit",
    });
  } catch { return String(iso || ""); }
}

/** Full invoice — sent on order and from the admin's "email invoice" button. */
function invoiceEmail(order, store = {}, { trackLink = "", intro } = {}) {
  const c = order.customer || {};
  const t = order.totals || {};
  const isTax = !!store.trn && t.vatPercent > 0;
  const docTitle = isTax ? "فاتورة ضريبية" : "فاتورة";
  const pay = order.payment || {};
  const greeting = intro ?? `أهلاً ${esc(c.name || "")}، شكراً لطلبك. هاي فاتورتك، ورح نتواصل معك لتأكيد موعد التوصيل.`;

  const bankBox = pay.method === "bank" && store.bankDetails
    ? `<div style="margin-top:20px;background:${BG};border-radius:10px;padding:14px 16px;font-size:13px;line-height:1.8">
        <div style="font-weight:700;margin-bottom:4px">بيانات التحويل</div>
        <div style="white-space:pre-line">${esc(store.bankDetails)}</div>
        <div style="color:${MUTED};margin-top:4px">اكتب رقم الطلب ${esc(order.id)} بملاحظة التحويل.</div>
      </div>` : "";

  const body = `
    <div style="font-size:24px;font-weight:800;margin:0 0 6px">${docTitle}</div>
    <div style="font-size:14px;color:#5C5751;line-height:1.8;margin-bottom:22px">${greeting}</div>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BG};border-radius:12px;font-size:13px">
      <tr>
        <td style="padding:14px 16px;vertical-align:top;width:50%">
          <div style="color:${MUTED};font-size:11px">رقم الفاتورة</div>
          <div style="font-weight:800;direction:ltr;text-align:right">${esc(order.id)}</div>
          <div style="color:${MUTED};font-size:11px;margin-top:10px">التاريخ</div>
          <div>${esc(fmtDate(order.createdAt))}</div>
          <div style="color:${MUTED};font-size:11px;margin-top:10px">الدفع</div>
          <div>${esc(PAY_LABEL[pay.method] || pay.method || "—")}${PAY_STATUS[pay.status] ? ` · ${esc(PAY_STATUS[pay.status])}` : ""}</div>
        </td>
        <td style="padding:14px 16px;vertical-align:top;width:50%">
          <div style="color:${MUTED};font-size:11px">إلى</div>
          <div style="font-weight:700">${esc(c.name || "")}</div>
          <div style="direction:ltr;text-align:right">${esc(c.phone || "")}</div>
          <div style="margin-top:4px;line-height:1.6">${esc([c.cityLabel || c.city, c.address].filter(Boolean).join("، "))}</div>
          ${order.deliveryDate ? `<div style="color:${MUTED};font-size:11px;margin-top:10px">موعد التوصيل</div><div>${esc(order.deliveryDate)} · ${esc(order.deliverySlot || "")}</div>` : ""}
        </td>
      </tr>
    </table>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px;font-size:14px">${itemRows(order.items)}</table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:14px">${totalsRows(t)}</table>
    ${bankBox}
    ${isTax ? `<div style="margin-top:18px;font-size:12px;color:${MUTED}">المورّد: ${esc(store.legalName || store.storeName || "")} · TRN ${esc(store.trn)}</div>` : ""}
    ${button(trackLink, "تتبّع طلبك")}`;

  return {
    subject: `${docTitle} ${order.id} — ${store.storeName || ""}`.trim(),
    html: layout(store, { title: `${docTitle} ${order.id}`, preheader: `طلبك ${order.id} · الإجمالي ${money(t.grandTotal)}`, body }),
  };
}

const STATUS_COPY = {
  PROCESSING: ["عم نجهّز طلبك", "بلّشنا نجهّز طلبك. رح نخبرك أول ما يطلع."],
  SHIPPED: ["طلبك بالطريق 🚚", "طلبك طلع مع المندوب وقريباً بيوصلك."],
  DELIVERED: ["وصل طلبك ✅", "نتمنى يعجبك. إذا عندك أي ملاحظة، رد على هالإيميل."],
  CANCELED: ["انلغى طلبك", "انلغى الطلب. إذا كان في خطأ، تواصل معنا."],
};

function statusEmail(order, store = {}, { trackLink = "" } = {}) {
  const copy = STATUS_COPY[order.status];
  if (!copy) return null;
  const [title, text] = copy;
  const shipping = order.trackingNumber
    ? `<div style="margin-top:16px;background:${BG};border-radius:10px;padding:12px 16px;font-size:13px">رقم الشحنة: <b style="direction:ltr">${esc(order.trackingNumber)}</b>${order.trackingUrl ? ` · <a href="${esc(order.trackingUrl)}" style="color:${INK}">تتبّع عند شركة الشحن</a>` : ""}</div>`
    : "";
  const body = `
    <div style="font-size:22px;font-weight:800;margin-bottom:8px">${esc(title)}</div>
    <div style="font-size:14px;color:#5C5751;line-height:1.8">${esc(text)}</div>
    <div style="margin-top:16px;font-size:13px;color:${MUTED}">رقم الطلب: <b style="color:${INK}">${esc(order.id)}</b></div>
    ${shipping}
    ${button(trackLink, "تتبّع طلبك")}`;
  return {
    subject: `${title} — ${order.id} | ${store.storeName || ""}`,
    html: layout(store, { title, preheader: text, body }),
  };
}

function testEmail(store = {}) {
  const body = `
    <div style="font-size:22px;font-weight:800;margin-bottom:8px">الإيميل شغّال ✅</div>
    <div style="font-size:14px;color:#5C5751;line-height:1.8">إذا وصلتك هالرسالة، يعني إعدادات الإيميل صحيحة، والفواتير والإشعارات رح توصل للزباين بهالشكل.</div>`;
  return { subject: `رسالة تجربة — ${store.storeName || ""}`, html: layout(store, { title: "رسالة تجربة", preheader: "إعدادات الإيميل صحيحة", body }) };
}

function otpEmail(code, store = {}) {
  const body = `
    <div style="font-size:20px;font-weight:800;margin-bottom:8px">رمز الدخول</div>
    <div style="font-size:14px;color:#5C5751">استعمل هالرمز لتسجّل دخولك. صالح 10 دقائق.</div>
    <div style="margin:22px 0;text-align:center;font-size:34px;font-weight:800;letter-spacing:10px;direction:ltr;background:${BG};border-radius:12px;padding:16px">${esc(code)}</div>
    <div style="font-size:12px;color:${MUTED}">إذا ما طلبت هالرمز، تجاهل الرسالة.</div>`;
  return { subject: `رمز الدخول ${code} — ${store.storeName || ""}`, html: layout(store, { title: "رمز الدخول", preheader: `رمزك ${code}`, body }) };
}

module.exports = { layout, invoiceEmail, statusEmail, testEmail, otpEmail, esc, money };
