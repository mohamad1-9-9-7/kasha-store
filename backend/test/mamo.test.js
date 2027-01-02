// Mamo card payments: signature, auth header, paid-check, link creation, webhook gate.
// Run: npm test (from backend/)
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const mamo = require("../lib/mamo");
const { mamoWebhookHandler } = require("../routes/payments");

// Set env vars for one async step, then restore exactly what was there before.
async function withEnv(vars, fn) {
  const saved = {};
  for (const k of Object.keys(vars)) {
    saved[k] = process.env[k];
    if (vars[k] === undefined) delete process.env[k];
    else process.env[k] = vars[k];
  }
  try {
    return await fn();
  } finally {
    for (const k of Object.keys(saved)) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
}

const hmac = (body, secret) => crypto.createHmac("sha256", secret).update(body).digest("hex");

test("mamo is off without a key; sandbox is the default base URL", async () => {
  await withEnv({ MAMO_API_KEY: undefined, MAMO_BASE_URL: undefined }, () => {
    assert.equal(mamo.isEnabled(), false);
    assert.equal(mamo.baseUrl(), mamo.SANDBOX_BASE);
    assert.match(mamo.baseUrl(), /sandbox/);
  });
  await withEnv({ MAMO_API_KEY: "k", MAMO_BASE_URL: undefined }, () => {
    assert.equal(mamo.isEnabled(), true);
  });
});

test("webhook signature: valid accepted; tampered, wrong secret, missing rejected", async () => {
  await withEnv({ MAMO_WEBHOOK_SIGNING_SECRET: "sec-1" }, () => {
    const body = Buffer.from('{"event_type":"payment.succeeded","id":"PAY-1"}');
    assert.equal(mamo.verifySignature(body, hmac(body, "sec-1")), true);
    assert.equal(mamo.verifySignature(Buffer.from(body + " "), hmac(body, "sec-1")), false);
    assert.equal(mamo.verifySignature(body, hmac(body, "other")), false);
    assert.equal(mamo.verifySignature(body, undefined), false);
  });
  await withEnv({ MAMO_WEBHOOK_SIGNING_SECRET: undefined }, () => {
    // No secret configured: fail closed.
    assert.equal(mamo.verifySignature(Buffer.from("{}"), hmac("{}", "anything")), false);
  });
});

test("auth header must equal the registered value; fails closed when unset", async () => {
  await withEnv({ MAMO_WEBHOOK_AUTH_HEADER: "Bearer abc123" }, () => {
    assert.equal(mamo.authHeaderOk("Bearer abc123"), true);
    assert.equal(mamo.authHeaderOk("Bearer nope"), false);
    assert.equal(mamo.authHeaderOk(undefined), false);
  });
  await withEnv({ MAMO_WEBHOOK_AUTH_HEADER: undefined }, () => {
    assert.equal(mamo.authHeaderOk(""), false);
  });
});

test("paymentMatchesOrder: every check must pass", () => {
  const order = { id: "ORD-1", totals: { grandTotal: 119.99 }, payment: { mamoLinkId: "MB-LINK-1" } };
  const good = { status: "captured", payment_link_id: "MB-LINK-1", external_id: "ORD-1", amount: 119.99, amount_currency: "AED" };
  assert.equal(mamo.paymentMatchesOrder(good, order), true);
  assert.equal(mamo.paymentMatchesOrder({ ...good, status: "authorized" }, order), false);
  assert.equal(mamo.paymentMatchesOrder({ ...good, payment_link_id: "MB-LINK-2" }, order), false);
  assert.equal(mamo.paymentMatchesOrder({ ...good, external_id: "ORD-2" }, order), false);
  assert.equal(mamo.paymentMatchesOrder({ ...good, amount: 10 }, order), false);
  assert.equal(mamo.paymentMatchesOrder({ ...good, amount_currency: "USD" }, order), false);
  // Order without a stored link can never match.
  assert.equal(mamo.paymentMatchesOrder(good, { ...order, payment: {} }), false);
});

test("createPaymentLink: one link per order, server amount, external_id, capacity 1", async () => {
  const realFetch = globalThis.fetch;
  let seen = null;
  globalThis.fetch = async (url, opts) => {
    seen = { url, opts };
    return new Response(JSON.stringify({ id: "MB-LINK-9", payment_url: "https://pay.mamopay.com/x", status: "active" }), {
      status: 201,
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    await withEnv({ MAMO_API_KEY: "test-key", MAMO_BASE_URL: undefined }, async () => {
      const link = await mamo.createPaymentLink({
        order: { id: "ORD-9", totals: { grandTotal: 119.9 } },
        returnUrl: "https://shop.test/payment/success",
        failureReturnUrl: "https://shop.test/payment/cancel",
        lang: "ar",
      });
      assert.equal(link.id, "MB-LINK-9");
    });
  } finally {
    globalThis.fetch = realFetch;
  }
  const body = JSON.parse(seen.opts.body);
  assert.equal(seen.url, `${mamo.SANDBOX_BASE}/links`);
  assert.equal(seen.opts.method, "POST");
  assert.equal(seen.opts.headers.Authorization, "Bearer test-key");
  assert.equal(seen.opts.headers["Idempotency-Key"], "order-ORD-9");
  assert.equal(body.external_id, "ORD-9");
  assert.equal(body.amount, 119.9);
  assert.equal(body.amount_currency, "AED");
  assert.equal(body.capacity, 1);
  assert.equal(body.send_customer_comms, false);
  assert.equal(body.return_url, "https://shop.test/payment/success");
  assert.equal(body.failure_return_url, "https://shop.test/payment/cancel");
});

test("createPaymentLink refuses amounts under Mamo's 2 AED minimum", () => {
  assert.throws(() => mamo.createPaymentLink({ order: { id: "ORD-1", totals: { grandTotal: 1 } } }));
});

// ── webhook gate (no database needed: these all stop before any order lookup) ──

function fakeRes() {
  return { code: null, sendStatus(c) { this.code = c; return this; } };
}
function fakeReq(body, headers = {}) {
  return { body: Buffer.from(body), get: (h) => headers[h.toLowerCase()] };
}

test("webhook: registration ping is acknowledged without a signature", async () => {
  const res = fakeRes();
  await mamoWebhookHandler(fakeReq('{"ping":"pong"}'), res);
  assert.equal(res.code, 200);
});

test("webhook: wrong auth header is rejected", async () => {
  await withEnv({ MAMO_WEBHOOK_AUTH_HEADER: "Bearer good", MAMO_WEBHOOK_SIGNING_SECRET: "sec" }, async () => {
    const body = '{"event_type":"payment.succeeded","id":"PAY-1"}';
    const res = fakeRes();
    await mamoWebhookHandler(fakeReq(body, { authorization: "Bearer bad", "mamo-signature": hmac(body, "sec") }), res);
    assert.equal(res.code, 401);
  });
});

test("webhook: right auth but bad signature is rejected", async () => {
  await withEnv({ MAMO_WEBHOOK_AUTH_HEADER: "Bearer good", MAMO_WEBHOOK_SIGNING_SECRET: "sec" }, async () => {
    const body = '{"event_type":"payment.succeeded","id":"PAY-1"}';
    const res = fakeRes();
    await mamoWebhookHandler(fakeReq(body, { authorization: "Bearer good", "mamo-signature": hmac(body, "wrong") }), res);
    assert.equal(res.code, 401);
  });
});

test("webhook: malformed JSON is a 400", async () => {
  const res = fakeRes();
  await mamoWebhookHandler(fakeReq("not json"), res);
  assert.equal(res.code, 400);
});
