const crypto = require("crypto");

// Minimal Stripe client over the REST API — no SDK dependency.
// Enabled only when STRIPE_SECRET_KEY is set; everything else stays dormant.
//   STRIPE_SECRET_KEY      sk_test_... / sk_live_...
//   STRIPE_WEBHOOK_SECRET  whsec_...  (from the Stripe dashboard webhook endpoint)

const API = "https://api.stripe.com/v1";

const secretKey = () => process.env.STRIPE_SECRET_KEY || "";
const isEnabled = () => !!secretKey();

// Stripe wants application/x-www-form-urlencoded with bracketed nested keys.
function encodeForm(obj, prefix = "", out = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === "object") encodeForm(v, key, out);
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
  }
  return out.join("&");
}

async function call(method, path, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${secretKey()}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body ? encodeForm(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json?.error?.message || `Stripe HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return json;
}

/**
 * Hosted Checkout page for one order. The amount comes from the order's
 * server-computed grandTotal (AED → fils), never from the client.
 */
function createCheckoutSession({ order, successUrl, cancelUrl }) {
  const amount = Math.round((Number(order.totals?.grandTotal) || 0) * 100);
  return call("POST", "/checkout/sessions", {
    mode: "payment",
    success_url: successUrl,
    cancel_url: cancelUrl,
    client_reference_id: order.id,
    customer_email: order.customer?.email || undefined,
    // Unpaid sessions expire → webhook cancels the order and frees stock.
    // Stripe rejects expires_at under 30 min away. Use 31 min so the request's own
    // latency can't push it under that floor.
    expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
    metadata: { orderId: order.id },
    payment_intent_data: { metadata: { orderId: order.id } },
    line_items: {
      0: {
        quantity: 1,
        price_data: {
          currency: "aed",
          unit_amount: amount,
          product_data: { name: `Order ${order.id}` },
        },
      },
    },
  });
}

/**
 * Verify the Stripe-Signature header (HMAC-SHA256 over "t.payload") and
 * return the parsed event. Throws on a bad or stale signature.
 */
function verifyWebhook(rawBody, sigHeader, toleranceSec = 300) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET || "";
  if (!secret) throw new Error("STRIPE_WEBHOOK_SECRET not set");
  const parts = Object.fromEntries(
    String(sigHeader || "").split(",").map((p) => p.split("=")).filter((p) => p.length === 2)
  );
  const sigs = String(sigHeader || "").split(",").filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  const t = Number(parts.t);
  if (!t || !sigs.length) throw new Error("bad signature header");
  if (Math.abs(Date.now() / 1000 - t) > toleranceSec) throw new Error("stale signature");
  const expected = crypto.createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  const ok = sigs.some((s) =>
    s.length === expected.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(expected))
  );
  if (!ok) throw new Error("signature mismatch");
  return JSON.parse(rawBody);
}

module.exports = { isEnabled, createCheckoutSession, verifyWebhook, encodeForm };
