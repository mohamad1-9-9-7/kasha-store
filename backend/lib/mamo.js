const crypto = require("crypto");

// Mamo Business API client over REST — no SDK dependency.
// Enabled only when MAMO_API_KEY is set; everything else stays dormant.
//   MAMO_API_KEY                  Bearer key from the Mamo Developer page
//   MAMO_BASE_URL                 optional; defaults to the SANDBOX base URL
//   MAMO_WEBHOOK_SIGNING_SECRET   returned once when the webhook is created
//   MAMO_WEBHOOK_AUTH_HEADER      the auth_header we set when creating the webhook
// Production is used only when MAMO_BASE_URL is set to the live URL explicitly.

const SANDBOX_BASE = "https://sandbox.dev.business.mamopay.com/manage_api/v1";

const apiKey = () => process.env.MAMO_API_KEY || "";
const isEnabled = () => !!apiKey();
const baseUrl = () => (process.env.MAMO_BASE_URL || SANDBOX_BASE).replace(/\/+$/, "");

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

async function call(method, path, body, { idempotencyKey } = {}) {
  const headers = { Authorization: `Bearer ${apiKey()}`, Accept: "application/json" };
  if (body) headers["Content-Type"] = "application/json";
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  const res = await fetch(`${baseUrl()}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json?.message || json?.error || `Mamo HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return json;
}

/**
 * Hosted payment link for one order. The amount comes from the order's
 * server-computed grandTotal, never from the client. external_id is our order
 * number, so the paid payment can be matched back to the order.
 */
function createPaymentLink({ order, returnUrl, failureReturnUrl, lang }) {
  const amount = round2(order.totals?.grandTotal);
  if (amount < 2) throw new Error("Mamo minimum amount is 2 AED");
  return call(
    "POST",
    "/links",
    {
      title: `Order ${order.id}`.slice(0, 50),
      amount,
      amount_currency: "AED",
      external_id: String(order.id),
      capacity: 1, // one payment per order link
      return_url: returnUrl,
      failure_return_url: failureReturnUrl,
      lang: lang === "en" ? "en" : "ar",
      send_customer_comms: false, // our own emails go out instead
    },
    { idempotencyKey: `order-${order.id}` }
  );
}

function getPayment(paymentId) {
  return call("GET", `/payments/${encodeURIComponent(paymentId)}`);
}

// Mamo-Signature = hex HMAC-SHA256 of the raw request body, keyed with the signing secret.
function verifySignature(rawBody, signature) {
  const secret = process.env.MAMO_WEBHOOK_SIGNING_SECRET || "";
  if (!secret || !signature) return false;
  const expected = Buffer.from(crypto.createHmac("sha256", secret).update(rawBody).digest("hex"));
  const got = Buffer.from(String(signature));
  return got.length === expected.length && crypto.timingSafeEqual(got, expected);
}

// The Authorization header Mamo sends must equal the auth_header we registered.
function authHeaderOk(header) {
  const expected = process.env.MAMO_WEBHOOK_AUTH_HEADER || "";
  if (!expected) return false;
  const a = Buffer.from(String(header || ""));
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Mark-as-paid gate. Every check must pass before an order is fulfilled:
 * captured status, same payment link, same order number, same amount and currency.
 */
function paymentMatchesOrder(payment, order) {
  return (
    payment?.status === "captured" &&
    !!order?.payment?.mamoLinkId &&
    payment.payment_link_id === order.payment.mamoLinkId &&
    String(payment.external_id) === String(order.id) &&
    round2(payment.amount) === round2(order.totals?.grandTotal) &&
    payment.amount_currency === "AED"
  );
}

module.exports = {
  isEnabled,
  baseUrl,
  createPaymentLink,
  getPayment,
  verifySignature,
  authHeaderOk,
  paymentMatchesOrder,
  SANDBOX_BASE,
};
