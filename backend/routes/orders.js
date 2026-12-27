const router = require("express").Router();
const rateLimit = require("express-rate-limit");
const crypto = require("crypto");
const { pool } = require("../db");
const { requireAuth, requireAdmin, verifyToken } = require("../middleware/auth");
const { v4: uuidv4 } = require("uuid");
const { sendOrderNotifications, sendStatusUpdate, sendInvoice } = require("../lib/orderNotify");
const { explainError } = require("../lib/mailer");
const referrals = require("../lib/referrals");
const stripe = require("../lib/stripe");
const { normalizePhone, isValidPhone } = require("../lib/phone");
const { parseZones } = require("../lib/shipping");
const { computeTotals } = require("../lib/pricing");
const { sanitizeLocation } = require("../lib/location");
const { lockOpenShare, ownerView } = require("../lib/sharedCart");
const { unitPriceWithOptions } = require("../lib/variantPrice");
const {
  findOrderRow, restoreStockForOrder, deductStockForOrder,
  reverseAccountingForOrder, reapplyAccountingForOrder,
} = require("../lib/orderLifecycle");

// Per-IP cap on order creation to prevent bot floods (real shoppers rarely place >10 orders/15min)
const createOrderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "عدد محاولات كبير لإنشاء طلبات، حاول لاحقاً" },
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Bundle discount tiers — must stay in sync with src/pages/BundlePage.jsx (BUNDLE_TIERS).
// Discount applies to orders where req.body.type === "BUNDLE".
const BUNDLE_TIERS = [
  { min: 2, pct: 10 },
  { min: 3, pct: 15 },
  { min: 4, pct: 20 },
];
function bundleTierFor(itemCount) {
  for (let i = BUNDLE_TIERS.length - 1; i >= 0; i--) {
    if (itemCount >= BUNDLE_TIERS[i].min) return BUNDLE_TIERS[i];
  }
  return null;
}

// Validate a coupon row and compute its discount given subtotal.
// Returns { discount, error }. Does NOT mutate the coupon (caller increments uses).
function evaluateCoupon(coupon, subtotal) {
  if (!coupon) return { discount: 0, error: "الكوبون غير موجود" };
  if (coupon.active === false) return { discount: 0, error: "الكوبون غير نشط" };
  if (coupon.expiry && Date.now() > new Date(coupon.expiry).getTime()) {
    return { discount: 0, error: "انتهت صلاحية الكوبون" };
  }
  if (coupon.maxUses && (coupon.uses || 0) >= coupon.maxUses) {
    return { discount: 0, error: "تم استنفاد الكوبون" };
  }
  const minOrder = Number(coupon.minOrder) || 0;
  if (minOrder > 0 && subtotal < minOrder) {
    return { discount: 0, error: `الحد الأدنى للطلب: ${minOrder}` };
  }
  const value = Number(coupon.value) || 0;
  let discount = 0;
  if (coupon.type === "percent" || coupon.type === "percentage") {
    discount = round2((subtotal * value) / 100);
  } else {
    discount = round2(value);
  }
  // Discount can't exceed subtotal
  discount = Math.min(discount, subtotal);
  return { discount, error: null };
}

// GET orders — admin: all, user: own orders (by phone in token).
// Pagination: ?page=1&limit=50 returns { items, page, limit, total, hasMore }.
// Without ?page, returns the most recent 200 orders as a flat array (legacy).
router.get("/", requireAuth, async (req, res) => {
  try {
    const { phone } = req.query;
    const paginated = req.query.page != null || req.query.limit != null;
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit) || 200));
    const page  = Math.max(1, parseInt(req.query.page) || 1);
    const offset = (page - 1) * limit;

    let whereSql = "";
    const params = [];
    if (req.user?.role === "admin") {
      if (phone) { whereSql = "WHERE data->'customer'->>'phone' = $1"; params.push(phone); }
    } else {
      const userPhone = req.user?.id;
      if (!userPhone) return res.status(401).json({ error: "غير مصرح" });
      if (phone && phone !== userPhone) return res.status(403).json({ error: "ممنوع" });
      // Own orders, plus orders paid through a shared cart this shopper created.
      whereSql = "WHERE (data->'customer'->>'phone' = $1 OR data->>'sharedCartOwnerId' = $1)";
      params.push(userPhone);
    }

    const { rows } = await pool.query(
      `SELECT data FROM orders ${whereSql} ORDER BY created_at DESC LIMIT $${params.length+1} OFFSET $${params.length+2}`,
      [...params, limit, offset]
    );
    // A shopper also sees orders paid through her shared carts, without the payer's details.
    const viewer = req.user?.role === "admin" ? null : req.user?.id;
    const items = rows.map((r) => ownerView(r.data, viewer));
    if (!paginated) return res.json(items);

    const { rows: cRows } = await pool.query(
      `SELECT COUNT(*)::int AS c FROM orders ${whereSql}`,
      params
    );
    res.json({ items, page, limit, total: cRows[0]?.c || 0, hasMore: offset + items.length < (cRows[0]?.c || 0) });
  } catch (e) {
    console.error("GET /orders:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// GET /track/:id?t=token — public, safe subset for the tracking page.
// No phone, address or email: anyone holding the link can see this.
const trackLimiter = rateLimit({ windowMs: 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false });
router.get("/track/:id", trackLimiter, async (req, res) => {
  try {
    const row = await findOrderRow(req.params.id);
    const o = row?.data;
    const t = String(req.query.t || "");
    const ok = o?.trackToken && t.length === o.trackToken.length &&
      crypto.timingSafeEqual(Buffer.from(t), Buffer.from(o.trackToken));
    if (!ok) return res.status(404).json({ error: "الطلب غير موجود" });
    res.json(publicTrackView(o));
  } catch (e) {
    console.error("GET /orders/track:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

function publicTrackView(o) {
  return {
    id: o.id,
    status: o.status,
    statusHistory: Array.isArray(o.statusHistory) ? o.statusHistory : [{ status: o.status, at: o.createdAt }],
    createdAt: o.createdAt,
    trackingNumber: o.trackingNumber || "",
    trackingUrl: o.trackingUrl || "",
    deliveryDate: o.deliveryDate || null,
    deliverySlot: o.deliverySlot || null,
    city: o.customer?.cityLabel || o.customer?.city || "",
    firstName: String(o.customer?.name || "").split(/\s+/)[0] || "",
    items: (o.items || []).map((it) => ({ id: it.id, name: it.name, nameEn: it.nameEn, qty: it.qty, image: it.image, variantSummary: it.variantSummary })),
    totals: { grandTotal: o.totals?.grandTotal, currency: o.totals?.currency || "AED" },
    payment: { method: o.payment?.method, status: o.payment?.status },
  };
}

// POST create order — supports both authenticated users AND guest checkout
router.post("/", createOrderLimiter, async (req, res) => {
  const client = await pool.connect();
  try {
    // Decode optional token (guest = no token)
    let user = null;
    const auth = req.headers.authorization;
    if (auth?.startsWith("Bearer ")) {
      try {
        user = verifyToken(auth.slice(7));
      } catch { /* invalid token → treat as guest */ }
    }

    // Always generate the order id server-side. Trusting client input here let
    // an attacker pick predictable / colliding ids (a real PRIMARY KEY collision
    // is rejected, but a unique id like "ADMIN-2024" or another customer's
    // order number could surface in receipts/emails and confuse support).
    const id = uuidv4();
    // Whitelist customer fields — guests submit arbitrary JSON otherwise,
    // and unrelated keys would persist into the order row forever.
    const c = req.body.customer || {};
    const customer = {
      name:      String(c.name      || "").slice(0, 100).trim(),
      phone:     String(c.phone     || "").slice(0, 20).trim(),
      email:     c.email ? String(c.email).slice(0, 254).trim() : "",
      city:      String(c.city      || "").slice(0, 100).trim(),
      cityLabel: String(c.cityLabel || "").slice(0, 100).trim(),
      address:   String(c.address   || "").slice(0, 300).trim(),
      note:      c.note    ? String(c.note).slice(0, 500).trim() : "",
      notes:     c.notes   ? String(c.notes).slice(0, 500).trim() : "",
    };
    // Optional GPS pin — admin uses this to navigate to the customer.
    // Validate strictly: lat/lng must parse as finite numbers in valid ranges,
    // otherwise drop the field entirely (don't persist garbage).
    if (c.location && typeof c.location === "object") {
      const lat = Number(c.location.lat);
      const lng = Number(c.location.lng);
      if (Number.isFinite(lat) && Number.isFinite(lng) &&
          lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        customer.location = {
          lat,
          lng,
          mapLink: c.location.mapLink ? String(c.location.mapLink).slice(0, 500) : "",
        };
      }
    }

    // Logged-in non-admin users must use their own phone; guests can set their own
    if (user && user.role !== "admin") {
      customer.phone = user.id || customer.phone;
    }

    // Guest validation: must have name, phone, city, address
    if (!user) {
      if (!customer.name || !customer.phone || !customer.city || !customer.address) {
        return res.status(400).json({ error: "البيانات ناقصة للطلب كزائر" });
      }
      const normalized = normalizePhone(customer.phone);
      if (!isValidPhone(normalized)) {
        return res.status(400).json({ error: "رقم الهاتف غير صالح" });
      }
      customer.phone = normalized;
    }

    // Optional email — if provided, must be syntactically valid
    if (customer.email != null && customer.email !== "") {
      const email = String(customer.email).trim().toLowerCase();
      if (!EMAIL_RE.test(email) || email.length > 254) {
        return res.status(400).json({ error: "البريد الإلكتروني غير صالح" });
      }
      customer.email = email;
    }

    // GPS pin: keep only two numbers in range. Any client-sent mapLink is dropped.
    customer.location = sanitizeLocation(customer.location);

    const orderItems = Array.isArray(req.body.items) ? req.body.items : [];
    if (!orderItems.length) return res.status(400).json({ error: "السلة فارغة" });
    // Hard cap to prevent DoS via massive carts that lock thousands of product rows
    const MAX_LINES = 50;
    const MAX_QTY_PER_LINE = 999;
    if (orderItems.length > MAX_LINES) {
      return res.status(400).json({ error: `الحد الأقصى ${MAX_LINES} منتج لكل طلب` });
    }
    for (const it of orderItems) {
      const q = Number(it?.qty) || 0;
      if (q > MAX_QTY_PER_LINE) {
        return res.status(400).json({ error: `الكمية القصوى لكل منتج ${MAX_QTY_PER_LINE}` });
      }
    }

    // Delivery date/slot — validated inside the transaction (needs settings + count).
    const deliveryDate = req.body.deliveryDate ? String(req.body.deliveryDate).slice(0, 10) : null;
    const deliverySlot = req.body.deliverySlot ? String(req.body.deliverySlot).slice(0, 40) : null;
    if ((deliveryDate && !deliverySlot) || (!deliveryDate && deliverySlot)) {
      return res.status(400).json({ error: "يجب اختيار كلٍ من تاريخ وموعد التوصيل" });
    }
    if (deliveryDate && !/^\d{4}-\d{2}-\d{2}$/.test(deliveryDate)) {
      return res.status(400).json({ error: "تاريخ التوصيل غير صالح" });
    }

    await client.query("BEGIN");

    // Shared cart (optional): lock the link, so two payers can't both use it.
    // Any failure below rolls the whole order back, and the link stays open.
    let sharedRow = null;
    if (req.body.sharedToken) {
      sharedRow = await lockOpenShare(client, req.body.sharedToken);
      if (!sharedRow) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "رابط السلة غير صالح أو انتهت صلاحيته أو استُخدم" });
      }
    }

    // Stock check + decrement, and rebuild authoritative item list from DB prices
    const verifiedItems = [];
    let computedSubtotal = 0;
    for (const it of orderItems) {
      const pid = String(it.id || "");
      const qty = Number(it.qty) || 1;
      if (!pid || qty < 1) continue;
      const { rows } = await client.query(
        "SELECT data FROM products WHERE id = $1 FOR UPDATE",
        [pid]
      );
      if (!rows.length) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: `منتج غير موجود: ${it.name || pid}` });
      }
      const prod = rows[0].data;
      if (Number.isFinite(prod.stock)) {
        if (prod.stock < qty) {
          await client.query("ROLLBACK");
          return res.status(409).json({
            error: `المخزون غير كافٍ لـ "${prod.name}" (المتاح: ${prod.stock})`,
          });
        }
        const updated = { ...prod, stock: prod.stock - qty };
        await client.query("UPDATE products SET data = $1 WHERE id = $2", [updated, pid]);
      }
      // Validate variantSummary against the product's variant schema
      const rawVariants = Array.isArray(it.variantSummary) ? it.variantSummary : [];
      const productVariants = Array.isArray(prod.variants) ? prod.variants : [];
      const verifiedVariants = [];
      for (const v of rawVariants) {
        const grpName = v?.group;
        const optLabel = v?.value;
        if (!grpName || !optLabel) continue;
        const grp = productVariants.find((g) => g?.name === grpName);
        if (!grp) {
          await client.query("ROLLBACK");
          return res.status(400).json({
            error: `الخيار "${grpName}" غير متوفر للمنتج "${prod.name}"`,
          });
        }
        const opt = (grp.options || []).find((o) => o?.label === optLabel);
        if (!opt) {
          await client.query("ROLLBACK");
          return res.status(400).json({
            error: `الخيار "${grpName}: ${optLabel}" غير متوفر للمنتج "${prod.name}"`,
          });
        }
        verifiedVariants.push({ group: grp.name, value: opt.label, hex: opt.hex });
      }

      // Unit price = product price + the chosen options' extra price (computed on the server only).
      const price = unitPriceWithOptions(prod, verifiedVariants);
      computedSubtotal += price * qty;

      verifiedItems.push({
        id: pid,
        name: prod.name,
        price,
        qty,
        weight: Number(prod.weight) || 0,
        image: it.image || prod.image || "",
        category: it.category || prod.category || "",
        variantSummary: verifiedVariants,
      });
    }

    // ════════════════════════════════════════════════════════════════
    // Server-authoritative money calculation. We DO NOT trust any of:
    //   req.body.totals.*       (subtotal, shippingFee, vatAmount, grandTotal,
    //                            couponDiscount, pointsDiscount, ...)
    //   req.body.loyaltyPoints  (earned, redeemed)
    // The client only supplies: items, customer, couponCode, redeemPoints.
    // Everything money-shaped is recomputed here from DB state.
    // ════════════════════════════════════════════════════════════════
    const subtotal = round2(computedSubtotal);

    // Load store settings (VAT, points, shipping zones) — single source of truth
    const { rows: sRows } = await client.query("SELECT data FROM settings WHERE id = 'main'");
    const settings = sRows[0]?.data || {};

    // ── Bundle discount (server-applied based on item COUNT, not client claim) ──
    const isBundle = req.body?.type === "BUNDLE";
    const itemCount = verifiedItems.reduce((s, it) => s + it.qty, 0);
    const bundleTier = isBundle ? bundleTierFor(itemCount) : null;
    const bundleDiscount = bundleTier ? round2((subtotal * bundleTier.pct) / 100) : 0;

    // ── Coupon (server-validated, locked + incremented in this same transaction) ──
    const couponCodeIn = String(req.body?.couponCode || req.body?.totals?.couponCode || "").trim().toUpperCase();
    let appliedCoupon = null;
    let couponDiscount = 0;
    if (couponCodeIn) {
      const { rows: cRows } = await client.query(
        "SELECT data FROM coupons WHERE id = $1 FOR UPDATE",
        [couponCodeIn]
      );
      const couponRow = cRows[0]?.data || null;
      const evald = evaluateCoupon(couponRow, subtotal);
      if (evald.error) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: evald.error });
      }

      // Per-phone usage cap: if the coupon defines maxUsesPerPhone, count how
      // many active (non-canceled) orders this phone has used the coupon on.
      // Prevents a single bot from exhausting a coupon by spamming guest orders.
      const maxPerPhone = Number(couponRow.maxUsesPerPhone) || 0;
      if (maxPerPhone > 0 && customer.phone) {
        const { rows: usageRows } = await client.query(
          `SELECT COUNT(*)::int AS c FROM orders
            WHERE data->'totals'->>'couponCode' = $1
              AND data->'customer'->>'phone'    = $2
              AND COALESCE(data->>'status', 'NEW') <> 'CANCELED'`,
          [couponCodeIn, customer.phone]
        );
        const used = usageRows[0]?.c || 0;
        if (used >= maxPerPhone) {
          await client.query("ROLLBACK");
          return res.status(400).json({
            error: `لقد استخدمت هذا الكوبون ${used} مرة (الحد ${maxPerPhone}).`,
          });
        }
      }

      couponDiscount = evald.discount;
      appliedCoupon = { code: couponRow.code, type: couponRow.type, value: couponRow.value };
      // Atomically bump usage count
      await client.query(
        "UPDATE coupons SET data = $1 WHERE id = $2",
        [{ ...couponRow, uses: (couponRow.uses || 0) + 1 }, couponCodeIn]
      );
    }

    // ── Customer row (locked) for points redemption + earning ──
    const wantRedeem = req.body?.redeemPoints === true || req.body?.redeemPoints === "true";
    let userRow = null;
    let userId = null;
    if (user && user.role !== "admin") {
      userId = user.id;
      const { rows: uRows } = await client.query(
        "SELECT data FROM users WHERE id = $1 FOR UPDATE",
        [userId]
      );
      userRow = uRows[0]?.data || null;
    }

    // ── Points, shipping, VAT, totals — lib/pricing.js (the cart uses the same function) ──
    const zones = parseZones(settings.shippingZones);
    const totalWeightKg = verifiedItems.reduce((s, it) => s + (Number(it.weight) || 0) * it.qty, 0);
    const totals = computeTotals({
      subtotal, couponDiscount, bundleDiscount, settings,
      pointsBalance: userRow ? Number(userRow.points) || 0 : 0,
      wantRedeem, zones, emirate: customer.city, weightKg: totalWeightKg,
    });
    const { pointsDiscount, pointsRedeemed, shippingFee, vatEnabled, vatPercent, vatIncluded, vatAmount, grandTotal, earned } = totals;
    const ship = { zoneName: totals.zoneName };

    // Minimum order check
    const minOrder = Number(settings.minOrderAmount) || 0;
    if (minOrder > 0 && subtotal < minOrder) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: `الحد الأدنى للطلب: ${minOrder}` });
    }

    // Apply points debit + earn credit to user row in this same transaction
    if (userRow) {
      const newBalance = Math.max(0, (Number(userRow.points) || 0) - pointsRedeemed) + earned;
      await client.query(
        "UPDATE users SET data = $1 WHERE id = $2",
        [{ ...userRow, points: newBalance }, userId]
      );
    }

    const serverTotals = {
      subtotal,
      couponCode: appliedCoupon?.code || null,
      couponDiscount,
      bundleDiscount,
      bundleTier: bundleTier?.pct || 0,
      pointsDiscount,
      shippingFee,
      shippingZone: ship.zoneName,
      totalWeightKg: round2(totalWeightKg),
      vatPercent: vatEnabled ? vatPercent : 0,
      vatIncluded,
      vatAmount,
      grandTotal,
      currency: "AED",
    };

    // Sanitize accepted payment method — never trust raw client value.
    // "card" is accepted only when Stripe keys are configured on the server.
    // Cash and bank transfer can each be switched off from Settings → Payments.
    const allowedPay = new Set([
      ...(settings.cashEnabled !== false ? ["cash"] : []),
      ...(settings.bankEnabled !== false ? ["bank"] : []),
      ...(stripe.isEnabled() ? ["card"] : []),
    ]);
    const payIn = req.body.payment || {};
    if (!allowedPay.has(payIn.method)) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: payIn.method === "card" ? "الدفع بالبطاقة غير متاح حالياً" : "طريقة الدفع هاي متوقفة حالياً" });
    }
    const method = payIn.method;
    const PAY_STATUS = { cash: "COD_PENDING", bank: "BANK_PENDING", card: "CARD_PENDING" };
    const payment = {
      method,
      transferRef: method === "bank" ? String(payIn.transferRef || "").slice(0, 200) : "",
      status: PAY_STATUS[method],
      // Secret for the public payment endpoints — order ids are guessable.
      ...(method === "card" ? { token: crypto.randomUUID() } : {}),
    };

    // Validate delivery slot (only after settings load — we already have it above)
    let validDate = null, validSlot = null;
    if (deliveryDate && deliverySlot) {
      if (!settings.deliverySlotsEnabled) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "خدمة اختيار الموعد غير متاحة حالياً" });
      }
      let slotsList = [];
      try { slotsList = typeof settings.deliverySlots === "string" ? JSON.parse(settings.deliverySlots) : (settings.deliverySlots || []); }
      catch { slotsList = []; }
      const picked = slotsList.find(s => s?.label === deliverySlot);
      if (!picked) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "موعد التوصيل غير متاح" });
      }
      // Capacity check — inside the transaction so concurrent orders are serialized
      const { rows: cRows } = await client.query(
        `SELECT COUNT(*)::int AS n FROM orders
          WHERE data->>'deliveryDate' = $1 AND data->>'deliverySlot' = $2`,
        [deliveryDate, deliverySlot]
      );
      const booked = cRows[0]?.n || 0;
      const max = Number(picked.maxOrdersPerDay) || 999;
      if (booked >= max) {
        await client.query("ROLLBACK");
        return res.status(409).json({ error: `موعد "${deliverySlot}" ممتلئ، اختر وقتاً آخر` });
      }
      validDate = deliveryDate;
      validSlot = deliverySlot;
    }

    const order = {
      id,
      type: isBundle ? "BUNDLE" : "STANDARD",
      customer,
      items: verifiedItems,
      totals: serverTotals,
      payment,
      loyaltyPoints: { earned, redeemed: pointsRedeemed },
      status: "NEW",
      statusHistory: [{ status: "NEW", at: new Date().toISOString() }],
      // Secret for the public tracking page (/track/:id?t=…) — ids are guessable
      trackToken: crypto.randomBytes(12).toString("base64url"),
      isGuest: !user,
      // Set when paid through a shared cart: the cart owner sees this order in her history.
      ...(sharedRow ? { sharedCartOwnerId: sharedRow.data.ownerId } : {}),
      deliveryDate: validDate,
      deliverySlot: validSlot,
      createdAt: new Date().toISOString(),
    };
    await client.query("INSERT INTO orders (id, data) VALUES ($1, $2)", [id, order]);
    if (sharedRow) {
      await client.query(
        "UPDATE shared_carts SET data = $2, updated_at = NOW() WHERE id = $1",
        [sharedRow.id, { ...sharedRow.data, orderId: id, orderedAt: new Date().toISOString() }]
      );
    }
    await client.query("COMMIT");

    // Clear the abandoned-cart record for this customer (fire-and-forget). Carts are keyed by
    // the canonical 05… phone, so normalize first. A logged-in shopper's phone is their token id.
    const cartKey = normalizePhone(customer.phone);
    if (cartKey) {
      pool.query("DELETE FROM abandoned_carts WHERE id = $1", [cartKey]).catch(() => {});
    }

    // 📢 إشعار الأدمن + إيميل الزبون. طلبات البطاقة بتستنى تأكيد الدفع
    // (routes/payments.js webhook) قبل ما نبعت أي إشعار.
    if (payment.method !== "card") sendOrderNotifications(order);

    res.json(order);
  } catch (e) {
    try { await client.query("ROLLBACK"); } catch {}
    console.error("POST /orders:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  } finally {
    client.release();
  }
});

// POST mark an online (card) order as paid by hand (admin) — after the owner
// receives the money through the payment link sent on WhatsApp.
router.post("/:id/mark-paid", requireAdmin, async (req, res) => {
  const client = await pool.connect();
  let updated = null;
  try {
    await client.query("BEGIN");
    const row = await findOrderRow(req.params.id, client, { lock: true });
    if (!row) { await client.query("ROLLBACK"); return res.status(404).json({ error: "الطلب غير موجود" }); }
    const o = row.data;
    if (o.payment?.method !== "card") {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "هذا الطلب مو دفع أونلاين" });
    }
    if (o.payment?.status === "PAID") {
      await client.query("ROLLBACK");
      return res.json(o); // already paid — nothing to do
    }
    if (o.status === "CANCELED") {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "الطلب ملغي، ما ينفع يتعلّم مدفوع" });
    }
    updated = {
      ...o,
      payment: {
        ...o.payment,
        status: "PAID",
        paidAt: new Date().toISOString(),
        paidBy: "manual",
        amountPaid: Number(o.totals?.grandTotal) || 0,
      },
    };
    await client.query("UPDATE orders SET data = $1 WHERE id = $2", [updated, row.id]);
    await client.query("COMMIT");
  } catch (e) {
    try { await client.query("ROLLBACK"); } catch {}
    console.error("POST /orders/mark-paid:", e);
    return res.status(500).json({ error: "خطأ في الخادم" });
  } finally {
    client.release();
  }
  // Card orders skip notifications at creation — send them now that the money is in.
  sendOrderNotifications(updated);
  res.json(updated);
});

// PUT update order status (admin) — whitelist allowed fields + auto-restore stock
const ORDER_UPDATABLE = ["status", "note", "trackingNumber", "trackingUrl", "paymentStatus"];
router.put("/:id", requireAdmin, async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const row = await findOrderRow(req.params.id, client, { lock: true });
    if (!row) { await client.query("ROLLBACK"); return res.status(404).json({ error: "الطلب غير موجود" }); }

    const patch = {};
    for (const k of ORDER_UPDATABLE) {
      if (k in req.body) patch[k] = req.body[k];
    }
    // Validate status against whitelist (don't accept arbitrary strings)
    if ("status" in patch && !ORDER_STATUS_WHITELIST.has(patch.status)) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "حالة الطلب غير صالحة" });
    }
    // paymentStatus lives inside `payment.status`, not at the top level.
    // Apply it as a nested merge so admins can update it without nuking
    // the rest of the payment object (transferRef, method).
    let paymentPatch = null;
    if ("paymentStatus" in req.body) {
      const ps = String(req.body.paymentStatus || "");
      if (!PAYMENT_STATUS_WHITELIST.has(ps)) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "حالة الدفع غير صالحة" });
      }
      paymentPatch = { ...(row.data.payment || {}), status: ps };
    }

    if ("trackingUrl" in patch) {
      const u = String(patch.trackingUrl || "").trim().slice(0, 500);
      patch.trackingUrl = /^https?:\/\//i.test(u) ? u : ""; // only real links reach the public page
    }

    let updated = { ...row.data, ...patch };
    const statusChanged = patch.status && patch.status !== row.data.status;
    if (statusChanged) {
      const hist = Array.isArray(row.data.statusHistory) ? row.data.statusHistory : [{ status: row.data.status, at: row.data.createdAt }];
      updated.statusHistory = [...hist, { status: patch.status, at: new Date().toISOString() }].slice(-30);
    }
    // Older orders have no tracking token yet — give them one on first edit
    if (!updated.trackToken) updated.trackToken = crypto.randomBytes(12).toString("base64url");

    // 📦 إدارة المخزون + المحاسبة (الكوبون والنقاط) حسب تغيير الحالة
    const oldStatus = row.data.status;
    const newStatus = updated.status;
    if (oldStatus !== "CANCELED" && newStatus === "CANCELED") {
      // الطلب اتلغى → رجّع المخزون + ارجع الكوبون + النقاط
      updated = await restoreStockForOrder(client, updated);
      updated = await reverseAccountingForOrder(client, updated);
    } else if (oldStatus === "CANCELED" && newStatus && newStatus !== "CANCELED") {
      // رجّعوه من الإلغاء → اخصم المخزون + اعد تطبيق الكوبون والنقاط
      updated = await deductStockForOrder(client, updated);
      updated = await reapplyAccountingForOrder(client, updated);
    }

    // First delivered order of an invited friend → both get referral points
    if (statusChanged && newStatus === "DELIVERED") {
      const { rows: st } = await client.query("SELECT data FROM settings WHERE id = 'main'");
      if (await referrals.rewardOnDelivery(client, updated, st[0]?.data || {})) updated.referralPaid = true;
    }

    await client.query("UPDATE orders SET data = $1 WHERE id = $2", [updated, row.id]);
    await client.query("COMMIT");
    if (statusChanged) sendStatusUpdate(updated); // customer email, fire-and-forget
    res.json(updated);
  } catch (e) {
    try { await client.query("ROLLBACK"); } catch {}
    console.error("PUT /orders:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  } finally {
    client.release();
  }
});

// POST email the invoice (admin) — to the customer, or to another address
router.post("/:id/send-invoice", requireAdmin, async (req, res) => {
  try {
    const row = await findOrderRow(req.params.id);
    if (!row) return res.status(404).json({ error: "الطلب غير موجود" });
    const to = String(req.body?.to || row.data.customer?.email || "").trim();
    if (!EMAIL_RE.test(to)) return res.status(400).json({ error: "ما في إيميل للزبون. اكتب إيميل." });
    const r = await sendInvoice(row.data, to);
    if (r.skipped) return res.status(400).json({ error: "اضبط حساب الإيميل من الإعدادات ← الإيميل" });
    if (!r.ok) return res.status(502).json({ error: explainError(r.error) });
    await pool.query("UPDATE orders SET data = data || $1::jsonb WHERE id = $2",
      [{ invoiceSentAt: new Date().toISOString(), invoiceSentTo: to }, row.id]);
    res.json({ ok: true, sentTo: to });
  } catch (e) {
    console.error("POST /orders/:id/send-invoice:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// DELETE order (admin) — يرجّع المخزون إذا لسا مخصوم
router.delete("/:id", requireAdmin, async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const row = await findOrderRow(req.params.id, client, { lock: true });
    if (!row) { await client.query("ROLLBACK"); return res.status(404).json({ error: "الطلب غير موجود" }); }

    // إذا الطلب مش ملغي → رجّع المخزون + الكوبون + النقاط قبل الحذف
    if (row.data.status !== "CANCELED") {
      const restored = await restoreStockForOrder(client, row.data);
      await reverseAccountingForOrder(client, restored);
    }

    await client.query("DELETE FROM orders WHERE id = $1", [row.id]);
    await client.query("COMMIT");
    res.json({ ok: true });
  } catch (e) {
    try { await client.query("ROLLBACK"); } catch {}
    console.error("DELETE /orders:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  } finally {
    client.release();
  }
});

module.exports = router;
module.exports.evaluateCoupon = evaluateCoupon; // for tests
module.exports.publicTrackView = publicTrackView;
