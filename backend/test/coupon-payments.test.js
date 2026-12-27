// Coupons, Stripe signature checks, sitemap slugs. Run: npm test (from backend/)
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret"; // middleware/auth needs one to load
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const { evaluateCoupon } = require("../routes/orders");
const stripe = require("../lib/stripe");
const { slugify } = require("../routes/seo");

test("percent coupon", () => {
  assert.deepEqual(evaluateCoupon({ type: "percent", value: 10 }, 250), { discount: 25, error: null });
});

test("fixed coupon can't exceed the subtotal", () => {
  assert.equal(evaluateCoupon({ type: "fixed", value: 100 }, 60).discount, 60);
});

test("coupon rules: inactive, expired, used up, minimum order", () => {
  assert.ok(evaluateCoupon(null, 100).error);
  assert.ok(evaluateCoupon({ active: false, value: 5 }, 100).error);
  assert.ok(evaluateCoupon({ value: 5, expiry: "2000-01-01" }, 100).error);
  assert.ok(evaluateCoupon({ value: 5, maxUses: 3, uses: 3 }, 100).error);
  assert.ok(evaluateCoupon({ value: 5, minOrder: 200 }, 100).error);
  assert.equal(evaluateCoupon({ value: 5, minOrder: 200 }, 200).error, null);
});

function sign(payload, secret, t = Math.floor(Date.now() / 1000)) {
  const sig = crypto.createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex");
  return `t=${t},v1=${sig}`;
}

test("stripe webhook: valid signature is accepted", () => {
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
  const body = JSON.stringify({ type: "checkout.session.completed", data: { object: { id: "cs_1" } } });
  const evt = stripe.verifyWebhook(body, sign(body, "whsec_test"));
  assert.equal(evt.type, "checkout.session.completed");
});

test("stripe webhook: tampered body, wrong secret and stale timestamp are rejected", () => {
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
  const body = JSON.stringify({ type: "x" });
  assert.throws(() => stripe.verifyWebhook(body + " ", sign(body, "whsec_test")));
  assert.throws(() => stripe.verifyWebhook(body, sign(body, "whsec_other")));
  assert.throws(() => stripe.verifyWebhook(body, sign(body, "whsec_test", Math.floor(Date.now() / 1000) - 3600)));
  assert.throws(() => stripe.verifyWebhook(body, ""));
});

test("stripe is off without a key", () => {
  const prev = process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_SECRET_KEY;
  assert.equal(stripe.isEnabled(), false);
  process.env.STRIPE_SECRET_KEY = "sk_test_x";
  assert.equal(stripe.isEnabled(), true);
  if (prev === undefined) delete process.env.STRIPE_SECRET_KEY; else process.env.STRIPE_SECRET_KEY = prev;
});

test("stripe form encoding handles nested line items", () => {
  const s = stripe.encodeForm({ mode: "payment", line_items: { 0: { quantity: 1, price_data: { currency: "aed", unit_amount: 1500 } } } });
  assert.match(s, /line_items%5B0%5D%5Bprice_data%5D%5Bunit_amount%5D=1500/);
  assert.match(s, /mode=payment/);
});

test("sitemap slug matches the storefront's category URLs", () => {
  assert.equal(slugify("عالم الأطفال"), "عالم-الاطفال");
  assert.equal(slugify("  Car Accessories "), "car-accessories");
  assert.equal(slugify("إكسسوارات"), "اكسسوارات");
});
