const router = require("express").Router();
const { pool } = require("../db");
const rateLimit = require("express-rate-limit");
const { requireAdmin, verifyToken } = require("../middleware/auth");
const mailer = require("../lib/mailer");
const { testEmail, invoiceEmail } = require("../lib/emailTemplates");

// Admin-only fields — never returned to non-admin clients.
// Leaking these lets attackers send fake admin notifications, hijack
// webhooks, impersonate the store on Telegram/WhatsApp, attempt offline
// cracking of the admin password, or harvest the owner's private email.
const ADMIN_ONLY_FIELDS = [
  "adminPasswordHash",
  "storeEmail",
  "adminWebhookUrl",
  "waCloudToken",
  "waCloudPhoneId",
  "waAdminPhone",
  "telegramBotToken",
  "telegramChatId",
  "smtpHost", "smtpPort", "smtpSecure", "smtpUser",
  "emailProvider", "emailFromAddress",
];

// Secrets the browser never gets back, not even the admin's. GET returns
// "<key>Set: true" instead; a PUT with "" keeps the stored value, and
// "__clear__" erases it.
const SECRET_FIELDS = ["smtpPass", "resendApiKey"];

function isAdminRequest(req) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return false;
  try {
    return verifyToken(header.slice(7))?.role === "admin";
  } catch {
    return false;
  }
}

function stripAdminOnly(data) {
  const out = { ...data };
  for (const k of [...ADMIN_ONLY_FIELDS, ...SECRET_FIELDS]) delete out[k];
  return out;
}

function maskSecrets(data) {
  const out = { ...data };
  for (const k of SECRET_FIELDS) { out[k + "Set"] = !!out[k]; out[k] = ""; }
  return out;
}

const DEFAULTS = {
  storeName: "كشخة",
  whatsapp: "971585446473",
  announcement: "توصيل مجاني للطلبات فوق 200 درهم",
  storeNameEn: "",       // English store name (empty → "Kashkha")
  announcementEn: "",    // English announcement (empty → the Arabic one)
  instagram: "",
  tiktok: "",
  facebook: "",
  twitter: "",
  storeEmail: "",
  contactEmail: "",   // public — shown on /contact (storeEmail stays private)
  legalName: "",      // company name as on the trade license (invoice + footer)
  trn: "",            // VAT registration number — makes the invoice a "tax invoice"
  tradeLicense: "",   // trade license number
  storeAddress: "",
  pointsEnabled: true,
  pointsPerAED: 1,
  pointsRedeemRate: 100,
  pointsRedeemValue: 10,
  freeShipThreshold: 200,
  minOrderAmount: 0,
  shippingFee: 15,
  vatEnabled: true,
  vatPercent: 5,
  vatIncluded: true,
  // Analytics pixels (paste IDs only)
  fbPixelId: "",         // e.g. 1234567890123456
  gaMeasurementId: "",   // e.g. G-XXXXXXX
  tiktokPixelId: "",     // e.g. ABCDEFGHIJ1234567890
  // Shipping zones: JSON string of [{ zone, emirates: [...], fee, freeOver, perKg }]
  shippingZones: "",
  // إشعارات الأدمن عند أي طلب جديد (اختياري — حط أي واحد أو كلهم)
  adminWebhookUrl: "",     // Zapier / Make / n8n / Discord / Slack
  waCloudToken: "",        // WhatsApp Cloud API — Access Token
  waCloudPhoneId: "",      // WhatsApp Cloud API — Phone Number ID
  waAdminPhone: "",        // رقم الأدمن (مع رمز الدولة)
  telegramBotToken: "",    // Telegram Bot Token
  telegramChatId: "",      // Telegram Chat ID

  // مواعيد التوصيل
  deliverySlotsEnabled: true,
  whatsappOrderEnabled: true, // "Or order on WhatsApp" button in the cart
  referralEnabled: true,      // "Invite a friend" on the profile page
  referralPoints: 200,        // points each side gets on the friend's first delivery
  // JSON string: [{ label, startHour, endHour, maxOrdersPerDay }]
  // startHour/endHour are 0-23 in store timezone (Asia/Dubai).
  deliverySlots: JSON.stringify([
    { label: "10 ص - 12 م", startHour: 10, endHour: 12, maxOrdersPerDay: 30 },
    { label: "12 م - 2 م",  startHour: 12, endHour: 14, maxOrdersPerDay: 30 },
    { label: "2 م - 4 م",   startHour: 14, endHour: 16, maxOrdersPerDay: 30 },
    { label: "4 م - 6 م",   startHour: 16, endHour: 18, maxOrdersPerDay: 30 },
    { label: "6 م - 8 م",   startHour: 18, endHour: 20, maxOrdersPerDay: 30 },
    { label: "8 م - 10 م",  startHour: 20, endHour: 22, maxOrdersPerDay: 20 },
  ]),
  // Today's slot stops accepting new orders this many hours before slot start.
  // e.g. 2 means "3-5 PM slot closes for today at 1 PM".
  deliveryCutoffHours: 2,
  // How many days ahead a customer can schedule.
  deliveryDaysAhead: 7,

  // صفحات المتجر (سياسة الخصوصية، الشروط، الإرجاع، الأسئلة الشائعة).
  // فاضية = الواجهة بتعرض النص الافتراضي من src/content/storePages.js
  pagePrivacy: "", pagePrivacyEn: "",
  pageTerms: "",   pageTermsEn: "",
  pageReturns: "", pageReturnsEn: "",
  pageFaq: "",     pageFaqEn: "",

  // ── الإيميل (حساب الإرسال + شو بينبعت) ──
  emailProvider: "smtp",      // smtp | resend
  smtpHost: "", smtpPort: 465, smtpSecure: true, smtpUser: "", smtpPass: "",
  resendApiKey: "",
  emailFromName: "",          // empty → storeName
  emailFromAddress: "",       // empty → smtpUser
  emailInvoiceOnOrder: true,  // email the invoice when an order is placed
  emailStatusUpdates: true,   // email the customer when the order status changes
  emailAdminOnOrder: false,   // also email the owner (storeEmail) a copy of each new order
  emailFooterNote: "",        // short line at the bottom of every email
  logoUrl: "",                // shown at the top of emails

  // ── الصفحة الرئيسية ──
  // Empty text → the storefront's built-in wording.
  homeHeroTitle: "", homeHeroTitleEn: "",
  homeHeroText: "",  homeHeroTextEn: "",
  homeHeroImage: "",      // wide photo for the top of the home page (empty → product slider / text only)
  homeHeroImageDark: "",  // optional version for dark mode
  homeBundleImage: "",    // photo beside "build your bundle"
  homePerks: "",          // JSON: [{ icon, title, sub, titleEn, subEn }] — empty → defaults
  homeShowSale: true,
  homeShowBundle: true,
  homeShowNew: true,
  homeShowRecent: true,

  // ── طرق الدفع ──
  cashEnabled: true,
  bankEnabled: true,
  bankDetails: "",            // multi-line: bank, account name, IBAN
};

// key → type
const FIELD_TYPES = {
  storeName: "string", whatsapp: "string", announcement: "string", storeNameEn: "string", announcementEn: "string",
  instagram: "string", tiktok: "string", facebook: "string", twitter: "string",
  storeEmail: "string", contactEmail: "string", legalName: "string", trn: "string", tradeLicense: "string", storeAddress: "string",
  pointsEnabled: "bool",
  pointsPerAED: "number", pointsRedeemRate: "number", pointsRedeemValue: "number",
  freeShipThreshold: "number", minOrderAmount: "number", shippingFee: "number",
  vatEnabled: "bool", vatPercent: "number", vatIncluded: "bool",
  fbPixelId: "string", gaMeasurementId: "string", tiktokPixelId: "string",
  shippingZones: "string",
  adminWebhookUrl: "string", waCloudToken: "string", waCloudPhoneId: "string",
  waAdminPhone: "string", telegramBotToken: "string", telegramChatId: "string",
  deliverySlotsEnabled: "bool",
  whatsappOrderEnabled: "bool",
  referralEnabled: "bool",
  referralPoints: "number",
  deliverySlots: "string",
  deliveryCutoffHours: "number",
  deliveryDaysAhead: "number",
  pagePrivacy: "text", pagePrivacyEn: "text",
  pageTerms: "text",   pageTermsEn: "text",
  pageReturns: "text", pageReturnsEn: "text",
  pageFaq: "text",     pageFaqEn: "text",
  emailProvider: "string", smtpHost: "string", smtpPort: "number", smtpSecure: "bool",
  smtpUser: "string", smtpPass: "secret", resendApiKey: "secret",
  emailFromName: "string", emailFromAddress: "string",
  emailInvoiceOnOrder: "bool", emailStatusUpdates: "bool", emailAdminOnOrder: "bool",
  emailFooterNote: "string", logoUrl: "string",
  cashEnabled: "bool", bankEnabled: "bool", bankDetails: "string",
  homeHeroTitle: "string", homeHeroTitleEn: "string", homeHeroText: "string", homeHeroTextEn: "string",
  homeHeroImage: "string", homeHeroImageDark: "string", homeBundleImage: "string",
  homePerks: "string", homeShowSale: "bool", homeShowBundle: "bool", homeShowNew: "bool", homeShowRecent: "bool",
};

function coerce(val, type) {
  if (type === "bool")   return val === true || val === "true" || val === 1 || val === "1";
  if (type === "number") { const n = Number(val); return Number.isFinite(n) ? n : 0; }
  if (type === "text")   return String(val ?? "").slice(0, 30000); // long page content
  if (type === "secret") return String(val ?? "").trim().slice(0, 500);
  return String(val ?? "").slice(0, 20000);
}

// GET settings — public, but admin-only fields are stripped for non-admins.
// adminPasswordHash is always stripped (even from admin) — it has no UI use
// and shouldn't travel over the wire after every page load.
router.get("/", async (req, res) => {
  try {
    const { rows } = await pool.query("SELECT data FROM settings WHERE id = 'main'");
    const merged = rows.length ? { ...DEFAULTS, ...rows[0].data } : DEFAULTS;
    // The password hash never leaves the server, not even to the admin.
    const { adminPasswordHash: _h, ...safe } = merged;
    // emailReady lets the login page offer "email me a code" only when it can.
    const emailReady = await mailer.isConfigured().catch(() => false);
    res.json({ ...(isAdminRequest(req) ? maskSecrets(safe) : stripAdminOnly(safe)), emailReady });
  } catch (e) {
    console.error("GET /settings:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// Internal fields stored alongside settings but NOT user-editable through this
// endpoint. We must preserve them across writes — otherwise an innocent
// "save settings" click wipes the admin's password hash and silently reverts
// to the bootstrap hash from .env (locking the admin out).
const PRESERVED_INTERNAL_FIELDS = ["adminPasswordHash"];

// PUT update settings (admin) — whitelist keys with typed coercion
router.put("/", requireAdmin, async (req, res) => {
  try {
    const sanitized = {};
    for (const [k, type] of Object.entries(FIELD_TYPES)) {
      if (k in (req.body || {})) sanitized[k] = coerce(req.body[k], type);
    }
    // Merge onto what is stored (not onto the defaults), so a partial save
    // only changes the fields it sends and never wipes the rest.
    const { rows } = await pool.query("SELECT data FROM settings WHERE id = 'main'");
    const stored = {};
    for (const k of Object.keys(FIELD_TYPES)) if (rows[0]?.data && k in rows[0].data) stored[k] = rows[0].data[k];
    for (const k of SECRET_FIELDS) {
      if (!(k in sanitized)) continue;
      if (sanitized[k] === "") delete sanitized[k];             // blank = keep stored
      else if (sanitized[k] === "__clear__") sanitized[k] = ""; // explicit erase
    }
    const data = { ...DEFAULTS, ...stored, ...sanitized };
    // adminPasswordHash is written only by /api/auth (password change) and is
    // not an editable field. Carry it over, or every settings save would wipe it
    // and silently revert the admin password to the bootstrap one from env.
    const storedHash = rows[0]?.data?.adminPasswordHash;
    if (storedHash) data.adminPasswordHash = storedHash;
    await pool.query(
      "INSERT INTO settings (id, data) VALUES ('main', $1) ON CONFLICT (id) DO UPDATE SET data = $1",
      [data]
    );
    mailer.invalidate();
    const { adminPasswordHash: _omit, ...publicData } = data;
    res.json(maskSecrets(publicData));
  } catch (e) {
    console.error("PUT /settings:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// ── Email: status + test send (admin) ──
const testLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false,
  message: { error: "جرّبت كتير، استنى شوي" },
});

router.get("/email/status", requireAdmin, async (_req, res) => {
  const cfg = await mailer.getConfig();
  res.json({ configured: !!cfg, provider: cfg?.provider || null, from: cfg?.fromEmail || null });
});

// Sample invoice with the saved settings, so the owner sees what customers get.
router.get("/email/preview", requireAdmin, async (_req, res) => {
  mailer.invalidate();
  const store = { ...DEFAULTS, ...(await mailer.loadSettings()) };
  const vat = store.vatEnabled ? Number(store.vatPercent) || 0 : 0;
  const grand = 179;
  const order = {
    id: "KSH-1001", createdAt: new Date().toISOString(),
    customer: { name: "أحمد محمد", phone: "0501234567", cityLabel: "دبي", address: "البرشاء، شارع 12، فيلا 4" },
    items: [
      { name: "منتج تجريبي", qty: 2, price: 45, variantSummary: [{ group: "اللون", value: "أسود" }] },
      { name: "منتج تاني", qty: 1, price: 89 },
    ],
    totals: { subtotal: 179, shippingFee: 0, vatPercent: vat, vatIncluded: true, vatAmount: vat ? Math.round((grand * vat / (100 + vat)) * 100) / 100 : 0, grandTotal: grand },
    payment: { method: store.bankEnabled !== false ? "bank" : "cash", status: store.bankEnabled !== false ? "BANK_PENDING" : "COD_PENDING" },
  };
  res.json(invoiceEmail(order, store, { trackLink: "#" }));
});

router.post("/email/test", requireAdmin, testLimiter, async (req, res) => {
  const to = String(req.body?.to || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return res.status(400).json({ error: "اكتب إيميل صحيح" });
  mailer.invalidate();
  if (!(await mailer.isConfigured())) return res.status(400).json({ error: "عبّي بيانات حساب الإيميل أول" });
  const { subject, html } = testEmail(await mailer.loadSettings());
  const r = await mailer.sendMail({ to, subject, html });
  if (r.ok) return res.json({ ok: true });
  res.status(502).json({ error: mailer.explainError(r.error), raw: r.error });
});

module.exports = router;
