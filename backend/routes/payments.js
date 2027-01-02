const express = require("express");
const router = express.Router();
const { pool } = require("../db");
const stripe = require("../lib/stripe");
const mamo = require("../lib/mamo");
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
  res.json({ card: stripe.isEnabled() || mamo.isEnabled() });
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
    const successUrl = `${base}/payment/success?order=${encodeURIComponent(order.id)}&t=${order.payment.token}`;
    const cancelUrl = `${base}/payment/cancel?order=${encodeURIComponent(order.id)}&t=${order.payment.token}`;

    // The provider is fixed when the order is placed (POST /orders).
    if (order.payment.provider === "mamo") {
      if (!mamo.isEnabled()) return res.status(400).json({ error: "الدفع بالبطاقة غير متاح حالياً" });
      // Same order asked again (double click, reload): reuse the link, don't make a second one.
      if (order.payment.mamoUrl) return res.json({ url: order.payment.mamoUrl });
      // A failed card attempt must NOT cancel the order: the customer can retry on the same
      // link. Its own page (/payment/failed) does not call /cancel; the sweeper handles unpaid orders.
      const failedUrl = `${base}/payment/failed?order=${encodeURIComponent(order.id)}&t=${order.payment.token}`;
      const link = await mamo.createPaymentLink({
        order,
        returnUrl: successUrl,
        failureReturnUrl: failedUrl,
        lang: req.body?.lang,
      });
      const withLink = { ...order, payment: { ...order.payment, mamoLinkId: link.id, mamoUrl: link.payment_url } };
      await pool.query("UPDATE orders SET data = $1 WHERE id = $2", [withLink, row.id]);
      return res.json({ url: link.payment_url });
    }

    if (!stripe.isEnabled()) return res.status(400).json({ error: "الدفع بالبطاقة غير متاح حالياً" });
    const session = await stripe.createCheckoutSession({ order, successUrl, cancelUrl });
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

// ── Mamo ──────────────────────────────────────────────────────────────

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Marks a Mamo order paid only after Mamo confirms the payment itself. The webhook
// body is never trusted on its own: the payment is fetched again by its id.
async function settleMamoPayment(paymentId) {
  const payment = await mamo.getPayment(paymentId);
  const orderId = String(payment.external_id || "");
  if (!orderId || payment.status !== "captured") return; // not paid (yet)

  const client = await pool.connect();
  let paidOrder = null;
  try {
    await client.query("BEGIN");
    const row = await findOrderRow(orderId, client, { lock: true });
    if (!row) { await client.query("ROLLBACK"); console.error("mamo webhook: unknown order", orderId); return; }
    const order = row.data;
    if (/^PAID/.test(order.payment?.status || "")) { await client.query("ROLLBACK"); return; } // duplicate delivery

    if (!mamo.paymentMatchesOrder(payment, order)) {
      // Never fulfil a mismatch. Keep it and flag it for the owner to check.
      console.error("mamo webhook: mismatch", orderId, paymentId);
      const flagged = {
        ...order,
        payment: { ...order.payment, status: "REVIEW_MISMATCH", paymentRef: paymentId, amountPaid: round2(payment.amount) },
      };
      await client.query("UPDATE orders SET data = $1 WHERE id = $2", [flagged, row.id]);
      await client.query("COMMIT");
      return;
    }

    // Paid after the order was auto-canceled: keep it canceled and flag it for the owner.
    const status = order.status === "CANCELED" ? "PAID_AFTER_CANCEL" : "PAID";
    paidOrder = {
      ...order,
      payment: { ...order.payment, status, paymentRef: paymentId, paidAt: new Date().toISOString(), amountPaid: round2(payment.amount) },
    };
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

// Mamo → us. Mounted in server.js with express.raw BEFORE express.json, because
// the signature is computed over the exact raw bytes.
async function mamoWebhookHandler(req, res) {
  let event;
  try { event = JSON.parse(req.body.toString("utf8")); } catch { return res.sendStatus(400); }
  if (!event || typeof event !== "object") return res.sendStatus(400);

  // Registration ping: unsigned, so acknowledge it and do nothing else.
  if (event.ping === "pong" && Object.keys(event).length === 1) return res.sendStatus(200);

  if (!mamo.authHeaderOk(req.get("Authorization")) || !mamo.verifySignature(req.body, req.get("Mamo-Signature"))) {
    return res.sendStatus(401);
  }
  try {
    if (event.event_type === "payment.succeeded") await settleMamoPayment(event.id);
    // payment.failed: no cancel here. The customer may retry on the same link; unpaid
    // orders are canceled by sweepUnpaidMamoOrders.
    res.sendStatus(200);
  } catch (e) {
    console.error("mamo webhook handler:", e.message);
    res.sendStatus(500); // Mamo retries on non-2xx
  }
}

// Mamo sends no "session expired" event, so an unpaid Mamo order is canceled here
// after 30 minutes, which frees its stock. Stripe does this through its own webhook.
async function sweepUnpaidMamoOrders() {
  const cutoff = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  const { rows } = await pool.query(
    `SELECT id FROM orders
      WHERE data->'payment'->>'provider' = 'mamo'
        AND data->'payment'->>'status' = 'CARD_PENDING'
        AND data->>'createdAt' < $1
      LIMIT 50`,
    [cutoff]
  );
  for (const r of rows) await markExpired(r.id, "CARD_EXPIRED");
  return rows.length;
}

module.exports = { router, webhookHandler, mamoWebhookHandler, sweepUnpaidMamoOrders };
