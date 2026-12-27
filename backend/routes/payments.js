const express = require("express");
const router = express.Router();
const { pool } = require("../db");
const stripe = require("../lib/stripe");
const { findOrderRow, cancelOrderInTx } = require("../lib/orderLifecycle");
const { sendOrderNotifications } = require("../lib/orderNotify");

// Card payments through Stripe Checkout.
// Flow: POST /api/orders (payment.method "card") reserves stock and returns the
// order → POST /api/payments/checkout returns a Stripe URL → customer pays →
// Stripe calls /api/payments/webhook → order marked PAID and notifications go out.
// An unpaid session expires after 30 min → order is canceled and stock freed.

const LOCALHOST_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

// Where Stripe sends the customer back. Only our own frontends, never an
// arbitrary Origin header.
function frontendBase(req) {
  const allowed = (process.env.FRONTEND_URL || "http://localhost:5173")
    .split(",").map((s) => s.trim()).filter(Boolean);
  const origin = req.get("origin");
  if (origin && (allowed.includes(origin) || LOCALHOST_RE.test(origin))) return origin;
  return allowed[0];
}

// Public: lets the cart show or hide the card option.
router.get("/config", (req, res) => {
  res.json({ card: stripe.isEnabled() });
});

// Order ids are guessable (ORD-<time>), so every public payment endpoint also
// needs payment.token, which only the customer who placed the order received.
function tokenOk(order, token) {
  const a = String(order?.payment?.token || ""), b = String(token || "");
  return !!a && a.length === b.length && require("crypto").timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

// Public + token: create the hosted checkout page.
router.post("/checkout", async (req, res) => {
  try {
    if (!stripe.isEnabled()) return res.status(400).json({ error: "الدفع بالبطاقة غير متاح حالياً" });
    const orderId = String(req.body?.orderId || "");
    if (!orderId) return res.status(400).json({ error: "رقم الطلب مطلوب" });

    const row = await findOrderRow(orderId);
    if (!row) return res.status(404).json({ error: "الطلب غير موجود" });
    const order = row.data;
    if (!tokenOk(order, req.body?.token)) return res.status(404).json({ error: "الطلب غير موجود" });
    if (order.payment?.method !== "card") return res.status(400).json({ error: "هذا الطلب ليس دفعاً بالبطاقة" });
    if (order.status === "CANCELED") return res.status(409).json({ error: "الطلب ملغي" });
    if (order.payment?.status !== "CARD_PENDING") return res.status(409).json({ error: "الطلب مدفوع مسبقاً" });

    const base = frontendBase(req);
    const session = await stripe.createCheckoutSession({
      order,
      successUrl: `${base}/payment/success?order=${encodeURIComponent(order.id)}&t=${order.payment.token}`,
      cancelUrl: `${base}/payment/cancel?order=${encodeURIComponent(order.id)}&t=${order.payment.token}`,
    });

    const updated = { ...order, payment: { ...order.payment, sessionId: session.id } };
    await pool.query("UPDATE orders SET data = $1 WHERE id = $2", [updated, row.id]);
    res.json({ url: session.url });
  } catch (e) {
    console.error("POST /payments/checkout:", e.message);
    res.status(502).json({ error: "تعذّر بدء الدفع، حاول مرة ثانية" });
  }
});

// Public + token: payment result page polls this.
router.get("/status/:orderId", async (req, res) => {
  try {
    const row = await findOrderRow(String(req.params.orderId));
    if (!row || !tokenOk(row.data, req.query.t)) return res.status(404).json({ error: "الطلب غير موجود" });
    const o = row.data;
    res.json({
      id: o.id,
      paymentStatus: o.payment?.status || null,
      orderStatus: o.status,
      grandTotal: o.totals?.grandTotal ?? null,
    });
  } catch (e) {
    console.error("GET /payments/status:", e.message);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// Public + token: customer left the Stripe page without paying. Cancel now
// instead of waiting 30 min for the session to expire, so stock is freed.
router.post("/cancel", async (req, res) => {
  try {
    const row = await findOrderRow(String(req.body?.orderId || ""));
    if (!row || !tokenOk(row.data, req.body?.token)) return res.status(404).json({ error: "الطلب غير موجود" });
    await markExpired(row.data.id, "CARD_CANCELED");
    res.json({ ok: true });
  } catch (e) {
    console.error("POST /payments/cancel:", e.message);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

async function markPaid(orderId, session) {
  const client = await pool.connect();
  let paidOrder = null;
  try {
    await client.query("BEGIN");
    const row = await findOrderRow(orderId, client, { lock: true });
    if (!row) { await client.query("ROLLBACK"); return; }
    const order = row.data;
    if (order.payment?.status === "PAID") { await client.query("ROLLBACK"); return; } // duplicate event

    const expected = Math.round((Number(order.totals?.grandTotal) || 0) * 100);
    const amountOk = Number(session.amount_total) === expected && String(session.currency).toLowerCase() === "aed";
    const payment = {
      ...order.payment,
      sessionId: session.id,
      paymentIntent: session.payment_intent || null,
      status: amountOk ? "PAID" : "PAID_AMOUNT_MISMATCH",
      paidAt: new Date().toISOString(),
      amountPaid: (Number(session.amount_total) || 0) / 100,
    };
    // Paid after the order was auto-canceled (late payment): keep it canceled
    // and flag it so the admin refunds or reactivates it by hand.
    if (order.status === "CANCELED") payment.status = "PAID_AFTER_CANCEL";

    paidOrder = { ...order, payment };
    await client.query("UPDATE orders SET data = $1 WHERE id = $2", [paidOrder, row.id]);
    await client.query("COMMIT");
  } catch (e) {
    try { await client.query("ROLLBACK"); } catch {}
    throw e;
  } finally {
    client.release();
  }
  if (paidOrder) sendOrderNotifications(paidOrder);
}

async function markExpired(orderId, newStatus = "CARD_EXPIRED") {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const row = await findOrderRow(orderId, client, { lock: true });
    if (!row || row.data.payment?.status !== "CARD_PENDING") { await client.query("ROLLBACK"); return; }
    const canceled = await cancelOrderInTx(client, row.data, {
      payment: { ...row.data.payment, status: newStatus },
    });
    await client.query("UPDATE orders SET data = $1 WHERE id = $2", [canceled, row.id]);
    await client.query("COMMIT");
  } catch (e) {
    try { await client.query("ROLLBACK"); } catch {}
    throw e;
  } finally {
    client.release();
  }
}

// Stripe → us. Mounted in server.js with express.raw BEFORE express.json,
// because the signature is computed over the exact raw bytes.
async function webhookHandler(req, res) {
  let event;
  try {
    event = stripe.verifyWebhook(req.body.toString("utf8"), req.get("stripe-signature"));
  } catch (e) {
    console.error("stripe webhook rejected:", e.message);
    return res.status(400).send("bad signature");
  }
  try {
    const session = event.data?.object || {};
    const orderId = session.metadata?.orderId || session.client_reference_id;
    if (orderId) {
      if (event.type === "checkout.session.completed" && session.payment_status === "paid") await markPaid(orderId, session);
      else if (event.type === "checkout.session.async_payment_succeeded") await markPaid(orderId, session);
      else if (event.type === "checkout.session.expired" || event.type === "checkout.session.async_payment_failed") await markExpired(orderId);
    }
    res.json({ received: true });
  } catch (e) {
    console.error("stripe webhook handler:", e.message);
    res.status(500).json({ error: "retry" }); // Stripe retries on non-2xx
  }
}

module.exports = { router, webhookHandler };
