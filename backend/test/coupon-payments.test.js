// Coupons and sitemap slugs. Run: npm test (from backend/)
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret"; // middleware/auth needs one to load
const test = require("node:test");
const assert = require("node:assert/strict");
const { evaluateCoupon } = require("../routes/orders");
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

test("sitemap slug matches the storefront's category URLs", () => {
  assert.equal(slugify("عالم الأطفال"), "عالم-الاطفال");
  assert.equal(slugify("  Car Accessories "), "car-accessories");
  assert.equal(slugify("إكسسوارات"), "اكسسوارات");
});
